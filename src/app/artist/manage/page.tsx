// src/app/artist/manage/page.tsx

'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import EmptyState from '@/components/EmptyState';
import PageHeader from '@/components/PageHeader';
import TrackCard from '@/components/TrackCard';
import { useAuth } from '@/context/AuthContext';
import { usePlayer } from '@/context/PlayerContext';
import { canManageWorks, canSeeAnalytics } from '@/lib/rules';
import { formatCurrency, formatNumber } from '@/lib/format';
import { createAlbum, deleteAlbum, listAlbums } from '@/lib/api/albums';
import { getMyArtist, listArtists } from '@/lib/api/artists';
import { getArtistReport } from '@/lib/api/reports';
import { createTrack, deleteTrack, listTracks, updateTrack } from '@/lib/api/tracks';
import type { Album, Artist, ArtistReport, Track } from '@/types/domain';

type Feedback = { type: 'success' | 'error'; text: string } | null;

type AlbumTrackDraft = {
  title: string;
  genre: string;
  lyrics: string;
  collaborators: string;
  audio: File | null;
  cover: File | null;
  releaseDate: string;
};

const emptyAlbumTrack = (): AlbumTrackDraft => ({
  title: '',
  genre: '',
  lyrics: '',
  collaborators: '',
  audio: null,
  cover: null,
  releaseDate: '',
});

const toIsoDateTime = (value: FormDataEntryValue | null, fallback = new Date()): string => {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return fallback.toISOString();
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? fallback.toISOString() : parsed.toISOString();
};

const getAudioDuration = (file: File): Promise<number> =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio(url);
    const finish = (duration: number) => {
      URL.revokeObjectURL(url);
      resolve(Math.max(0, Math.round(duration)));
    };
    audio.onloadedmetadata = () => finish(Number.isFinite(audio.duration) ? audio.duration : 0);
    audio.onerror = () => finish(0);
  });

const fileFrom = (value: FormDataEntryValue | null): File | null =>
  value instanceof File && value.size > 0 ? value : null;

export default function ArtistManagePage() {
  const { currentUser, refreshSession } = useAuth();
  const { refreshTracks } = usePlayer();
  const [mounted, setMounted] = useState(false);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [artist, setArtist] = useState<Artist | null>(null);
  const [report, setReport] = useState<ArtistReport | null>(null);
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [releaseType, setReleaseType] = useState<'single' | 'album'>('single');
  const [albumTracks, setAlbumTracks] = useState<AlbumTrackDraft[]>([emptyAlbumTrack()]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const refreshData = useCallback(async () => {
    if (!currentUser || !canManageWorks(currentUser)) return;
    try {
      const [myArtist, ownedTracks, ownedAlbums, publicArtists, artistReport] = await Promise.all([
        getMyArtist(),
        listTracks({ owned: true }),
        listAlbums({ owned: true }),
        listArtists(),
        getArtistReport().catch(() => null),
      ]);
      setArtist(myArtist);
      setTracks(ownedTracks);
      setAlbums(ownedAlbums);
      setArtists(publicArtists);
      setReport(artistReport);
    } catch (error) {
      setFeedback({ type: 'error', text: error instanceof Error ? error.message : 'Could not load artist data.' });
    }
  }, [currentUser]);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (mounted && currentUser?.role === 'artist') void refreshSession();
  }, [currentUser?.id, currentUser?.role, mounted, refreshSession]);
  useEffect(() => { if (mounted) void refreshData(); }, [mounted, refreshData]);

  const artistTracks = useMemo(
    () => (artist ? tracks.filter((track) => track.artistId === artist.id) : tracks),
    [artist, tracks]
  );

  const addAlbumTrack = () => setAlbumTracks((prev) => [...prev, emptyAlbumTrack()]);

  const totalStreams = report?.streams ?? artistTracks.reduce((sum, track) => sum + track.streams, 0);
  const totalListeners = report?.uniqueListeners ?? artistTracks.reduce((sum, track) => sum + track.listeners, 0);
  const mockIncome = report?.reward ?? 0;
  const showAnalytics = currentUser ? canSeeAnalytics(currentUser.role, currentUser.subscription) : false;

  const collaboratorIds = (raw: string): string[] => {
    const names = raw.split(',').map((item) => item.trim().toLocaleLowerCase()).filter(Boolean);
    return names.map((name) => artists.find((candidate) => candidate.name.toLocaleLowerCase() === name)?.id)
      .filter((id): id is string => Boolean(id));
  };

  const addCollaborators = (payload: FormData, raw: string) => {
    collaboratorIds(raw).forEach((id) => payload.append('collaborators', id));
  };

  const addReleaseTiming = (payload: FormData, releaseDate: string) => {
    payload.set('releaseDate', releaseDate);
    const releaseTime = new Date(releaseDate).getTime();
    if (releaseTime > Date.now()) payload.set('earlyAccessStartedAt', new Date().toISOString());
  };

  const editTrack = (track: Track) => {
    setReleaseType('single');
    setEditingTrack(track);
    setFeedback(null);
    window.setTimeout(() => document.querySelector('form.form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };

  if (!mounted) return <AppShell><div /></AppShell>;
  if (!currentUser) return <AppShell><div /></AppShell>;

  if (!canManageWorks(currentUser)) {
    return (
      <AppShell>
        <PageHeader title="Work Management" description="This section is only available to verified artists." />
        <EmptyState title="Access is not active" description="Your artist account must be approved by support or the system admin." />
      </AppShell>
    );
  }

  const publish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!artist || submitting) return;

    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const type = String(form.get('type') || releaseType) as 'album' | 'single';
    setSubmitting(true);
    setFeedback(null);

    try {
      if (editingTrack) {
        const payload = new FormData();
        const title = String(form.get('title') || '').trim();
        if (!title) throw new Error('Track title is required.');
        payload.set('title', title);
        payload.set('genre', String(form.get('genre') || '').trim());
        payload.set('lyrics', String(form.get('lyrics') || ''));
        payload.set('publicationState', 'published');
        addCollaborators(payload, String(form.get('collaborators') || ''));

        const releaseDate = toIsoDateTime(form.get('releaseDate'), new Date(editingTrack.releaseDate));
        addReleaseTiming(payload, releaseDate);
        const cover = fileFrom(form.get('cover'));
        const audio = fileFrom(form.get('audio'));
        if (cover) payload.set('cover', cover);
        if (audio) {
          payload.set('audio', audio);
          payload.set('duration', String(await getAudioDuration(audio)));
        }

        await updateTrack(editingTrack.id, payload);
        setEditingTrack(null);
        setFeedback({ type: 'success', text: 'Track changes were saved.' });
      } else if (type === 'single') {
        const audio = fileFrom(form.get('audio'));
        const title = String(form.get('title') || '').trim();
        if (!title) throw new Error('Track title is required.');
        if (!audio) throw new Error('Please select an audio file.');

        const payload = new FormData();
        payload.set('title', title);
        payload.set('genre', String(form.get('genre') || '').trim());
        payload.set('lyrics', String(form.get('lyrics') || ''));
        payload.set('audio', audio);
        payload.set('duration', String(await getAudioDuration(audio)));
        payload.set('publicationState', 'published');
        addCollaborators(payload, String(form.get('collaborators') || ''));
        addReleaseTiming(payload, toIsoDateTime(form.get('releaseDate')));
        const cover = fileFrom(form.get('cover'));
        if (cover) payload.set('cover', cover);
        await createTrack(payload);
        setFeedback({ type: 'success', text: 'The single was published successfully.' });
      } else {
        const albumTitle = String(form.get('albumTitle') || '').trim();
        if (!albumTitle) throw new Error('Album title is required.');
        const albumReleaseDate = toIsoDateTime(form.get('albumReleaseDate'));
        const albumPayload = new FormData();
        albumPayload.set('title', albumTitle);
        albumPayload.set('genre', String(form.get('albumGenre') || '').trim());
        albumPayload.set('releaseDate', albumReleaseDate);
        albumPayload.set('type', 'album');
        albumPayload.set('publicationState', 'published');
        const albumCover = fileFrom(form.get('albumCover'));
        if (albumCover) albumPayload.set('cover', albumCover);

        const createdAlbum = await createAlbum(albumPayload);
        const createdTrackIds: string[] = [];
        try {
          for (let index = 0; index < albumTracks.length; index += 1) {
            const title = String(form.get(`trackTitle-${index}`) || '').trim();
            const audio = fileFrom(form.get(`trackAudio-${index}`));
            if (!title) throw new Error(`Track ${index + 1} needs a title.`);
            if (!audio) throw new Error(`Track ${index + 1} needs an audio file.`);
            const payload = new FormData();
            payload.set('title', title);
            payload.set('albumId', createdAlbum.id);
            payload.set('genre', String(form.get(`trackGenre-${index}`) || form.get('albumGenre') || '').trim());
            payload.set('lyrics', String(form.get(`trackLyrics-${index}`) || ''));
            payload.set('audio', audio);
            payload.set('duration', String(await getAudioDuration(audio)));
            payload.set('publicationState', 'published');
            addCollaborators(payload, String(form.get(`trackCollaborators-${index}`) || ''));
            addReleaseTiming(payload, toIsoDateTime(form.get(`trackReleaseDate-${index}`), new Date(albumReleaseDate)));
            const cover = fileFrom(form.get(`trackCover-${index}`));
            if (cover) payload.set('cover', cover);
            const createdTrack = await createTrack(payload);
            createdTrackIds.push(createdTrack.id);
          }
        } catch (error) {
          await Promise.allSettled(createdTrackIds.map((id) => deleteTrack(id)));
          await deleteAlbum(createdAlbum.id).catch(() => undefined);
          throw error;
        }
        setAlbumTracks([emptyAlbumTrack()]);
        setFeedback({ type: 'success', text: 'The album and its tracks were published successfully.' });
      }

      formElement.reset();
      setReleaseType('single');
      await Promise.allSettled([refreshData(), refreshTracks()]);
    } catch (error) {
      setFeedback({ type: 'error', text: error instanceof Error ? error.message : 'The release could not be saved.' });
    } finally {
      setSubmitting(false);
    }
  };

  const removeTrack = async (trackId: string) => {
    if (!window.confirm('Delete or unpublish this track?')) return;
    try {
      await deleteTrack(trackId);
      setFeedback({ type: 'success', text: 'The track was deleted.' });
      await Promise.allSettled([refreshData(), refreshTracks()]);
    } catch (error) {
      setFeedback({ type: 'error', text: error instanceof Error ? error.message : 'The track could not be deleted.' });
    }
  };

  return (
    <AppShell>
      <PageHeader
        title="Artist Work Management"
        description="Dedicated panel for publishing albums or singles, adding lyrics, metadata, cover art, and viewing stats for each release."
      />

      <section className="stats">
        <div className="stat">
          <strong>{formatNumber(artistTracks.length)}</strong>
          <span className="muted">Total works</span>
        </div>

        <div className="stat">
          <strong>
            {showAnalytics ? formatNumber(totalListeners) : 'Gold only'}
          </strong>
          <span className="muted">Total listeners</span>
        </div>

        <div className="stat">
          <strong>
            {showAnalytics ? formatNumber(totalStreams) : 'Gold only'}
          </strong>
          <span className="muted">Total streams</span>
        </div>

        <div className="stat">
          <strong>
            {showAnalytics ? formatCurrency(mockIncome) : 'Gold only'}
          </strong>
          <span className="muted">Estimated income</span>
        </div>
      </section>

      <section className="card" style={{ marginTop: 22 }}>
        <h2>Publish a new release</h2>

        {feedback ? <p className={feedback.type === "error" ? "error-text" : "success-text"}>{feedback.text}</p> : null}

        <form key={`${editingTrack?.id ?? "new"}-${releaseType}`} className="form" onSubmit={publish}>
          <div className="form-grid">
            <div className="form-row">
              <label className="label">Album / Single title</label>
              <input className="input" name="albumTitle" />
            </div>

            <div className="form-row">
              <label className="label">Release type</label>
              <select
                className="select"
                name="type"
                value={releaseType}
                onChange={(e) =>
                  setReleaseType(e.target.value as 'single' | 'album')
                }
              >
                <option value="single">Single</option>
                <option value="album">Album</option>
              </select>
            </div>

            {releaseType === 'single' ? (
              <>
                <div className="form-row">
                  <label className="label">Track title</label>
                  <input
                    className="input"
                    name="title"
                    defaultValue={editingTrack?.title}
                  />
                </div>

                <div className="form-row">
                  <label className="label">Genre</label>
                  <input
                    className="input"
                    name="genre"
                    defaultValue={editingTrack?.genre}
                  />
                </div>

                <div className="form-row">
                  <label className="label">Release date & time</label>
                  <input 
                    className="input" 
                    name="releaseDate" 
                    type="datetime-local" 
                  />
                </div>

                <div className="form-row">
                  <label className="label">Cover image</label>
                  <input
                    className="input"
                    name="cover"
                    type="file"
                    accept="image/*"
                  />
                </div>

                <div className="form-row">
                  <label className="label">Audio file</label>
                  <input
                    className="input"
                    name="audio"
                    type="file"
                    accept="audio/*"
                  />
                </div>

                <div className="form-row">
                  <label className="label">Lyrics</label>
                  <textarea
                    className="textarea"
                    name="lyrics"
                    defaultValue={editingTrack?.lyrics}
                  />
                </div>

                <div className="form-row">
                  <label className="label">Collaborators</label>
                  <input
                    className="input"
                    name="collaborators"
                    defaultValue={editingTrack?.collaboratorNames?.join(', ') ?? ''}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="form-row">
                  <label className="label">Genre</label>
                  <input
                    className="input"
                    name="albumGenre"
                    defaultValue={editingTrack?.genre}
                  />
                </div>

                <div className="form-row">
                  <label className="label">Release date & time</label>
                  <input 
                    className="input" 
                    name="albumReleaseDate" 
                    type="datetime-local" 
                  />
                </div>

                <div className="form-row">
                  <label className="label">Album Cover</label>
                  <input
                    className="input"
                    name="albumCover"
                    type="file"
                    accept="image/*"
                  />
                </div>

                <h3 style={{ marginTop: 20 }}>Tracks</h3>

                {albumTracks.map((track, index) => (
                  <div
                    key={index}
                    className="card"
                    style={{ marginBottom: 20 }}
                  >
                    <h4>Track {index + 1}</h4>

                    <div className="form-grid">
                      <div className="form-row">
                        <label className="label">Title</label>
                        <input
                          className="input"
                          name={`trackTitle-${index}`}
                        />
                      </div>

                      <div className="form-row">
                        <label className="label">Genre</label>
                        <input
                          className="input"
                          name={`trackGenre-${index}`}
                        />
                      </div>

                      <div className="form-row">
                        <label className="label">Release date & time</label>
                        <input
                          className="input"
                          type="datetime-local"
                          name={`trackReleaseDate-${index}`}
                        />
                      </div>

                      <div className="form-row">
                        <label className="label">Collaborators</label>
                        <input
                          className="input"
                          name={`trackCollaborators-${index}`}
                        />
                      </div>

                      <div className="form-row">
                        <label className="label">Lyrics</label>
                        <textarea
                          className="textarea"
                          name={`trackLyrics-${index}`}
                        />
                      </div>

                      <div className="form-row">
                        <label className="label">Audio file</label>
                        <input
                          className="input"
                          type="file"
                          accept="audio/*"
                          name={`trackAudio-${index}`}
                        />
                      </div>

                      <div className="form-row">
                        <label className="label">Track Cover</label>
                        <input
                          className="input"
                          type="file"
                          accept="image/*"
                          name={`trackCover-${index}`}
                        />
                      </div>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  className="btn"
                  onClick={addAlbumTrack}
                >
                  + Add Track
                </button>
              </>
            )}
          </div>

          <button className="btn primary" style={{ marginTop: 20 }} disabled={submitting}>
            {submitting ? "Saving..." : editingTrack ? "Save changes" : "Publish"}
          </button>
        </form>
      </section>

      <div className="section-title">
        <h2>Published works</h2>
      </div>

      <div className="grid">
        {artistTracks.length ? (
          artistTracks.map((track) => (
            <TrackCard
              key={track.id}
              track={track}
              queueIds={artistTracks.map((item) => item.id)}
              action={
                <>
                  <button
                    className="btn"
                    onClick={() => editTrack(track)}
                  >
                    Edit
                  </button>

                  <button
                    className="btn danger"
                    onClick={() => removeTrack(track.id)}
                  >
                    Delete / unpublish
                  </button>
                </>
              }
            />
          ))
        ) : (
          <EmptyState title="No works have been published yet" />
        )}
      </div>
    </AppShell>
  );
}
