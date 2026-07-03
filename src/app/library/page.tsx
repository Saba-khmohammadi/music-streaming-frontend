'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import AlbumCard from '@/components/AlbumCard';
import AppShell from '@/components/AppShell';
import Modal from '@/components/Modal';
import PageHeader from '@/components/PageHeader';
import TrackCard from '@/components/TrackCard';
import { useAuth } from '@/context/AuthContext';
import { getPublicAlbums, getPublicTracks, syncExpiredEarlyAccess } from '@/lib/earlyAccess';
import { filterAlbums, filterTracks, sortAlbums, sortTracks, type SortMode } from '@/lib/search';
import { getCollection, setCollection } from '@/lib/storage';
import type { Album, Artist, Playlist, Track } from '@/types/domain';

export default function LibraryPage() {
  const { currentUser } = useAuth();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortMode>('listeners');
  const [selectedTrack, setSelectedTrack] = useState<Track | null>(null);
  const [playlists, setPlaylists] = useState<Playlist[]>(getCollection('playlists'));
  const [targetPlaylistId, setTargetPlaylistId] = useState<string | null>(null);
  const [playlistMessage, setPlaylistMessage] = useState('');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    syncExpiredEarlyAccess();
    const timer = window.setInterval(() => {
      syncExpiredEarlyAccess();
      setNow(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setTargetPlaylistId(new URLSearchParams(window.location.search).get('playlistId'));
  }, []);

  const artists = getCollection('artists') as Artist[];
  const tracks = getCollection('tracks') as Track[];
  const albums = getCollection('albums') as Album[];

  const publicAlbums = useMemo(() => getPublicAlbums(albums, now), [albums, now]);
  const publicTracks = useMemo(() => getPublicTracks(tracks, albums, now), [albums, now, tracks]);

  const visibleTracks = useMemo(
    () => sortTracks(filterTracks(publicTracks, artists, query), sort),
    [artists, publicTracks, query, sort]
  );
  const visibleAlbums = useMemo(
    () => sortAlbums(filterAlbums(publicAlbums, artists, query), sort, publicTracks),
    [artists, publicAlbums, publicTracks, query, sort]
  );

  const myPlaylists = currentUser ? playlists.filter((playlist) => playlist.ownerId === currentUser.id) : [];
  const targetPlaylist = targetPlaylistId ? myPlaylists.find((playlist) => playlist.id === targetPlaylistId) : undefined;

  const persistPlaylists = (next: Playlist[]) => {
    setPlaylists(next);
    setCollection('playlists', next);
  };

  const showPlaylistMessage = (message: string) => {
    setPlaylistMessage(message);
    window.setTimeout(() => setPlaylistMessage(''), 2500);
  };

  const addTrackToTargetPlaylist = (track: Track) => {
    if (!targetPlaylist || !currentUser) {
      setSelectedTrack(track);
      return;
    }

    if (targetPlaylist.trackIds.includes(track.id)) {
      showPlaylistMessage(`"${track.title}" is already in "${targetPlaylist.title}".`);
      return;
    }

    const next = playlists.map((playlist) =>
      playlist.id === targetPlaylist.id && playlist.ownerId === currentUser.id
        ? { ...playlist, trackIds: [...playlist.trackIds, track.id], updatedAt: new Date().toISOString() }
        : playlist
    );

    persistPlaylists(next);
    showPlaylistMessage(`"${track.title}" added to "${targetPlaylist.title}".`);
  };

  const addToPlaylist = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTrack || !currentUser) return;
    const form = new FormData(event.currentTarget);
    const ids = form.getAll('playlistIds').map(String);
    const next = playlists.map((playlist) =>
      playlist.ownerId === currentUser.id && ids.includes(playlist.id) && !playlist.trackIds.includes(selectedTrack.id)
        ? { ...playlist, trackIds: [...playlist.trackIds, selectedTrack.id], updatedAt: new Date().toISOString() }
        : playlist
    );
    persistPlaylists(next);
    setSelectedTrack(null);
  };

  return (
    <AppShell>
      <PageHeader
        title="Albums and Singles"
        description="Search public releases by title, artist name, or genre. New uploads stay in Early Access for Gold users for the first two minutes."
      />

      {targetPlaylist ? (
        <section className="card" style={{ marginBottom: 16 }}>
          <strong><i className="fas fa-plus"></i> Adding tracks to {targetPlaylist.title}</strong>
          <p className="muted" style={{ marginTop: 6 }}>Use the Add button on any track to send it directly to this playlist.</p>
          {playlistMessage ? <p className="muted" style={{ marginTop: 8 }}>{playlistMessage}</p> : null}
        </section>
      ) : null}

      <section className="card form-grid" style={{ marginBottom: 24 }}>
        <div className="form-row"><label className="label">Search</label><input className="input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Track, album, or artist name" /></div>
        <div className="form-row"><label className="label">Sort by</label><select className="select" value={sort} onChange={(event) => setSort(event.target.value as SortMode)}><option value="listeners">Listener count</option><option value="releaseDate">Release date</option></select></div>
      </section>

      <div className="section-title"><h2>Albums</h2></div>
      <div className="grid cols-4">
        {visibleAlbums.map((album) => <AlbumCard key={album.id} album={album} artist={artists.find((artist) => artist.id === album.artistId)} />)}
      </div>

      <div className="section-title"><h2>Singles and Tracks</h2></div>
      <div className="grid">
        {visibleTracks.map((track) => (
          <TrackCard
            key={track.id}
            track={track}
            queueIds={visibleTracks.map((item) => item.id)}
            action={
              <button className="btn secondary" onClick={() => addTrackToTargetPlaylist(track)}>
                <i className="fas fa-plus"></i> {targetPlaylist ? `Add to ${targetPlaylist.title}` : 'Add to playlist'}
              </button>
            }
          />
        ))}
      </div>

      {selectedTrack ? (
        <Modal title={`Add "${selectedTrack.title}" to playlist`} onClose={() => setSelectedTrack(null)}>
          <form className="form" onSubmit={addToPlaylist}>
            {myPlaylists.length ? myPlaylists.map((playlist) => (
              <label key={playlist.id} className="card" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <input type="checkbox" name="playlistIds" value={playlist.id} />
                <span>{playlist.title}</span>
                <span className="muted">{playlist.trackIds.length} tracks</span>
              </label>
            )) : <p className="muted">Create a playlist on the Playlists page first.</p>}
            <button className="btn primary" disabled={!myPlaylists.length}>Save</button>
          </form>
        </Modal>
      ) : null}
    </AppShell>
  );
}
