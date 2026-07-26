'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import AlbumCard from '@/components/AlbumCard';
import AppShell from '@/components/AppShell';
import Modal from '@/components/Modal';
import PageHeader from '@/components/PageHeader';
import TrackCard from '@/components/TrackCard';
import { useAuth } from '@/context/AuthContext';
import { filterAlbums, filterTracks, sortAlbums, sortTracks, type SortMode } from '@/lib/search';
import { listAlbums } from '@/lib/api/albums';
import { listTracks } from '@/lib/api/tracks';
import { addTracks, listPlaylists } from '@/lib/api/playlists';
import type { Album, Playlist, Track } from '@/types/domain';

export default function LibraryPage() {
  const { currentUser, artists } = useAuth();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortMode>('listeners');
  const [selectedTrack, setSelectedTrack] = useState<Track | null>(null);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [targetPlaylistId, setTargetPlaylistId] = useState<string | null>(null);
  const [playlistMessage, setPlaylistMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setTargetPlaylistId(new URLSearchParams(window.location.search).get('playlistId'));
    void Promise.all([listAlbums(), listTracks(), listPlaylists()])
      .then(([nextAlbums, nextTracks, nextPlaylists]) => {
        setAlbums(nextAlbums);
        setTracks(nextTracks);
        setPlaylists(nextPlaylists);
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load library.'));
  }, []);

  const visibleTracks = useMemo(
    () => sortTracks(filterTracks(tracks, artists, query), sort),
    [artists, tracks, query, sort]
  );
  const visibleAlbums = useMemo(
    () => sortAlbums(filterAlbums(albums, artists, query), sort, tracks),
    [artists, albums, tracks, query, sort]
  );

  const myPlaylists = currentUser ? playlists.filter((playlist) => playlist.ownerId === currentUser.id) : [];
  const targetPlaylist = targetPlaylistId ? myPlaylists.find((playlist) => playlist.id === targetPlaylistId) : undefined;

  const showPlaylistMessage = (message: string) => {
    setPlaylistMessage(message);
    window.setTimeout(() => setPlaylistMessage(''), 2500);
  };

  const addTrackToTargetPlaylist = async (track: Track) => {
    if (!targetPlaylist || !currentUser) {
      setSelectedTrack(track);
      return;
    }
    if (targetPlaylist.trackIds.includes(track.id)) {
      showPlaylistMessage(`"${track.title}" is already in "${targetPlaylist.title}".`);
      return;
    }
    try {
      const updated = await addTracks(targetPlaylist.id, [track.id]);
      setPlaylists((items) => items.map((playlist) => playlist.id === updated.id ? updated : playlist));
      showPlaylistMessage(`"${track.title}" added to "${targetPlaylist.title}".`);
    } catch (reason) {
      showPlaylistMessage(reason instanceof Error ? reason.message : 'Could not add the track.');
    }
  };

  const addToPlaylist = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTrack || !currentUser) return;
    const form = new FormData(event.currentTarget);
    const ids = form.getAll('playlistIds').map(String);
    try {
      const updated = await Promise.all(ids.map((id) => addTracks(id, [selectedTrack.id])));
      setPlaylists((items) => items.map((playlist) => updated.find((item) => item.id === playlist.id) ?? playlist));
      setSelectedTrack(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update playlists.');
    }
  };

  return (
    <AppShell>
      <PageHeader
        title="Albums and Singles"
        description="Search public releases by title, artist name, or genre. New uploads stay in Early Access for Gold users before public release."
      />

      {error ? <div className="card" style={{ borderColor: 'rgba(239,68,68,.45)', marginBottom: 16 }}>{error}</div> : null}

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
              <button className="btn secondary" onClick={() => void addTrackToTargetPlaylist(track)}>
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
