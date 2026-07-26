'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import EmptyState from '@/components/EmptyState';
import Modal from '@/components/Modal';
import TrackCard from '@/components/TrackCard';
import { useAuth } from '@/context/AuthContext';
import { canCreatePlaylist, playlistLimit } from '@/lib/rules';
import { createPlaylist as createPlaylistApi, deletePlaylist as deletePlaylistApi, listPlaylists, removeTrack as removeTrackApi, renamePlaylist as renamePlaylistApi } from '@/lib/api/playlists';
import { listTracks } from '@/lib/api/tracks';
import { formatDate } from '@/lib/format';
import type { Playlist, Track } from '@/types/domain';

export default function PlaylistsPage() {
  const { currentUser } = useAuth();
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [editing, setEditing] = useState<Playlist | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    void Promise.all([listPlaylists(), listTracks()])
      .then(([nextPlaylists, nextTracks]) => { setPlaylists(nextPlaylists); setTracks(nextTracks); })
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load playlists.'));
  }, []);

  if (!currentUser) return <AppShell><div /></AppShell>;
  const myPlaylists = playlists.filter((playlist) => playlist.ownerId === currentUser.id);
  const limit = playlistLimit(currentUser.subscription);
  const canCreate = canCreatePlaylist(currentUser.subscription, myPlaylists.length);

  const createPlaylist = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canCreate) return;
    const form = new FormData(event.currentTarget);
    try {
      const created = await createPlaylistApi(String(form.get('title')));
      setPlaylists((items) => [...items, created]);
      event.currentTarget.reset();
      setError('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not create playlist.'); }
  };

  const renamePlaylist = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    const form = new FormData(event.currentTarget);
    try {
      const updated = await renamePlaylistApi(editing.id, String(form.get('title')));
      setPlaylists((items) => items.map((playlist) => playlist.id === updated.id ? updated : playlist));
      setEditing(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not rename playlist.'); }
  };

  const deletePlaylist = async (id: string) => {
    try {
      await deletePlaylistApi(id);
      setPlaylists((items) => items.filter((playlist) => playlist.id !== id));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not delete playlist.'); }
  };

  const removeTrack = async (playlistId: string, trackId: string) => {
    try {
      const updated = await removeTrackApi(playlistId, trackId);
      setPlaylists((items) => items.map((playlist) => playlist.id === updated.id ? updated : playlist));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not remove track.'); }
  };

  return (
    <AppShell>
      {error ? <div className="card" style={{ borderColor: 'rgba(239,68,68,.45)', marginBottom: 16 }}>{error}</div> : null}

      <section className="premium-playlist-creator-card">
        {!canCreate && (
          <div className="premium-limit-alert">
            <i className="fas fa-exclamation-triangle alert-icon-neon"></i>
            <span>You have reached the maximum limit of {limit} playlists for your current subscription. Please upgrade your plan to create more.</span>
          </div>
        )}

        <form className="premium-form-grid" onSubmit={createPlaylist}>
          <div className="premium-input-wrapper">
            <label className="premium-label">New playlist name</label>
            <input className="premium-glass-input" name="title" placeholder="" required disabled={!canCreate} />
          </div>
          <button className="premium-action-submit-btn" disabled={!canCreate}><i className="fas fa-plus"></i></button>
        </form>
      </section>

      {!myPlaylists.length ? (
        <EmptyState title="You do not have any playlists yet" description="Use the button above to create your first playlist." />
      ) : (
        <div className="premium-playlists-layout">
          {myPlaylists.map((playlist) => {
            const playlistTracks = playlist.trackIds.map((id) => tracks.find((track) => track.id === id)).filter(Boolean) as Track[];
            return (
              <article className="premium-playlist-card" key={playlist.id}>
                <div className="premium-playlist-hero">
                  <div className="premium-playlist-cover-container">
                    <img src={playlist.coverUrl || '/icons/icon-192.svg'} alt={playlist.title} className="premium-playlist-img" />
                  </div>
                  <div className="premium-playlist-details">
                    <h2 className="premium-playlist-title">{playlist.title}</h2>
                    <p className="premium-playlist-meta"><i className="fas fa-music"></i> {playlistTracks.length} tracks <span className="meta-dot">·</span> <i className="fas fa-calendar-alt"></i> updated {formatDate(playlist.updatedAt)}</p>
                  </div>
                  <div className="premium-playlist-actions">
                    <Link className="premium-row-btn add-track-btn" href={`/library?playlistId=${encodeURIComponent(playlist.id)}`} title="Add tracks"><i className="fas fa-plus"></i></Link>
                    <button className="premium-row-btn rename-btn" onClick={() => setEditing(playlist)} title="Rename"><i className="fas fa-edit"></i></button>
                    <button className="premium-row-btn delete-btn" onClick={() => void deletePlaylist(playlist.id)} title="Delete"><i className="fas fa-trash-alt"></i></button>
                  </div>
                </div>
                <div className="premium-playlist-tracks-zone">
                  {playlistTracks.length ? playlistTracks.map((track) => (
                    <TrackCard key={track.id} track={track} queueIds={playlistTracks.map((item) => item.id)} action={<button className="premium-track-remove-btn" onClick={() => void removeTrack(playlist.id, track.id)}><i className="fas fa-minus-circle"></i> Remove</button>} />
                  )) : (
                    <div className="premium-empty-inside"><i className="fas fa-compact-disc fa-spin"></i><p>This playlist is still empty. Add tracks from the Albums and Singles page.</p></div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editing ? (
        <Modal title="Rename playlist" onClose={() => setEditing(null)}>
          <form className="premium-modal-form" onSubmit={renamePlaylist}>
            <div className="premium-input-wrapper"><label className="premium-label">New name</label><input className="premium-glass-input" name="title" defaultValue={editing.title} required /></div>
            <button className="premium-action-submit-btn modal-btn">Save Changes</button>
          </form>
        </Modal>
      ) : null}
    </AppShell>
  );
}
