// src/app/artist/manage/page.tsx

'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import EmptyState from '@/components/EmptyState';
import PageHeader from '@/components/PageHeader';
import TrackCard from '@/components/TrackCard';
import { useAuth } from '@/context/AuthContext';
import { canManageWorks, canSeeAnalytics } from '@/lib/rules';
import { getCollection, newId, setCollection } from '@/lib/storage';
import { deleteStoredMedia, getMediaUrl, migrateTrackAudioToIndexedDb, saveMediaFile } from '@/lib/mediaStorage';
import { formatCurrency, formatNumber } from '@/lib/format';
import { createEarlyAccessMeta, syncExpiredEarlyAccess } from '@/lib/earlyAccess';
import { canReceiveNotification, registerNotification } from '@/lib/notifications';
import { processReleaseNotifications } from '@/lib/releaseNotifications';
import type { Album, Artist, Track, AppNotification, User } from '@/types/domain';
const createEarlyAccessNotifications = (
  artistId: string,
  title: string,
  trackId: string
) => {
  const users = getCollection("users") as User[];
  const notifications = getCollection("notifications") as AppNotification[];

  const goldFollowers = users.filter(
    user =>
      user.subscription === "gold" &&
      user.followedArtistIds?.includes(artistId)
  );

  const newNotifications: AppNotification[] = goldFollowers
    .filter(canReceiveNotification)
    .map((user) => {
      registerNotification(user.id);

      return {
        id: newId("notification"),
        role: "listener" as const,
        userId: user.id,
        title: "🔥 Early Access",
        message: `"${title}" is now available in Early Access.`,
        link: `/tracks/${trackId}`,
        isRead: false,
        createdAt: new Date().toISOString()
      };
    });

  let nextNotifications = [
    ...notifications,
    ...newNotifications
  ];

  goldFollowers.forEach(user => {
    const limit = user.preferences.notificationLimit;

    const userNotifications = nextNotifications
      .filter(n => n.userId === user.id)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() -
          new Date(a.createdAt).getTime()
      );

    if (userNotifications.length > limit) {
      const removeIds = new Set(
        userNotifications
          .slice(limit)
          .map(n => n.id)
      );

      nextNotifications = nextNotifications.filter(
        n => !removeIds.has(n.id)
      );
    }
  });

  setCollection(
    "notifications",
    nextNotifications
  );
};

export default function ArtistManagePage() {
  const { currentUser } = useAuth();
  
  const [mounted, setMounted] = useState(false);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [releaseType, setReleaseType] = useState<'single' | 'album'>('single');

  const [albumTracks, setAlbumTracks] = useState([
    {
      title: '',
      genre: '',
      lyrics: '',
      collaborators: '',
      audio: null as File | null,
      cover: null as File | null,
      releaseDate: ''
    }
  ]);

  const refreshData = async () => {
    const storedTracks = getCollection('tracks') as Track[];
    const migratedTracks = await migrateTrackAudioToIndexedDb(storedTracks);

    if (migratedTracks.changed) {
      setCollection('tracks', migratedTracks.tracks);
    }

    setTracks(migratedTracks.tracks);
    setAlbums(getCollection('albums') as Album[]);
    setArtists(getCollection('artists') as Artist[]);
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;

    const syncReleases = async () => {
      // 1. Early Access sync
      const synced = syncExpiredEarlyAccess();

      // 2. ✅ پردازش Release Notifications
      processReleaseNotifications();

      // 3. ذخیره و به‌روزرسانی state
      const migratedTracks = await migrateTrackAudioToIndexedDb(synced.tracks as Track[]);

      if (migratedTracks.changed) {
        setCollection('tracks', migratedTracks.tracks);
      }

      setTracks(migratedTracks.tracks);
      setAlbums(synced.albums);
      setArtists(getCollection('artists') as Artist[]);
    };

    void refreshData();
    void syncReleases();

    const timer = window.setInterval(() => void syncReleases(), 30000);
    return () => window.clearInterval(timer);
  }, [mounted]);

  useEffect(() => {
    if (!mounted) return;

    const handleStorageUpdate = (event: CustomEvent) => {
      const { key } = event.detail;
      if (key === 'tracks' || key === 'albums' || key === 'artists' || key === 'reset') {
        void refreshData();
      }
    };

    window.addEventListener('storage-update', handleStorageUpdate as EventListener);

    return () => {
      window.removeEventListener('storage-update', handleStorageUpdate as EventListener);
    };
  }, [mounted]);

  const artist = currentUser?.artistId
    ? artists.find((item) => item.id === currentUser.artistId)
    : null;

  const artistTracks = useMemo(
    () => (artist ? tracks.filter((track) => track.artistId === artist.id) : []),
    [artist, tracks]
  );
  
  const addAlbumTrack = () => {
    setAlbumTracks((prev) => [
      ...prev,
      {
        title: '',
        genre: '',
        lyrics: '',
        collaborators: '',
        audio: null,
        cover: null,
        releaseDate: ''
      }
    ]);
  };
  
  const totalStreams = artistTracks.reduce((sum, track) => sum + track.streams, 0);
  const totalListeners = artistTracks.reduce((sum, track) => sum + track.listeners, 0);
  const mockIncome = totalStreams * 900;
  const showAnalytics = currentUser
  ? canSeeAnalytics(
      currentUser.role,
      currentUser.subscription
    )
  : false;

  const editTrack = (track: Track) => {
    setEditingTrack(track);
  };

  if (!mounted) {
    return <AppShell><div /></AppShell>;
  }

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

    if (!artist) return;

    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    const type = String(form.get('type')) as 'album' | 'single';
    const earlyAccessMeta = createEarlyAccessMeta();

    const fileToDataUrl = (file: File): Promise<string> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
      });

    const getAudioDuration = async (source: string): Promise<number> => {
      const url = await getMediaUrl(source);
      const shouldRevoke = url.startsWith('blob:');

      return new Promise((resolve) => {
        const audio = new Audio(url);
        audio.onloadedmetadata = () => {
          if (shouldRevoke) URL.revokeObjectURL(url);
          resolve(Math.round(audio.duration));
        };
        audio.onerror = () => {
          if (shouldRevoke) URL.revokeObjectURL(url);
          resolve(0);
        };
      });
    };

    if (editingTrack) {
      const title = String(form.get('title'));
      const genre = String(form.get('genre'));
      const lyrics = String(form.get('lyrics'));
      const collaborators = String(form.get('collaborators'))
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      const releaseDate = String(form.get('releaseDate')) || new Date().toISOString().slice(0, 16);
      const audioFile = form.get('audio');
      const coverFile = form.get('cover');

      let newCoverUrl = editingTrack.coverUrl;
      let newAudioUrl = editingTrack.audioUrl;
      let newDuration = editingTrack.duration;

      if (coverFile instanceof File && coverFile.size > 0) {
        newCoverUrl = await fileToDataUrl(coverFile);
      }

      if (audioFile instanceof File && audioFile.size > 0) {
        newAudioUrl = await saveMediaFile(audioFile, 'audio');
        newDuration = await getAudioDuration(newAudioUrl);
      }

      const updatedTracks = tracks.map((t) =>
        t.id === editingTrack.id
          ? {
              ...t,
              title,
              genre,
              lyrics,
              collaborators,
              releaseDate,
              coverUrl: newCoverUrl,
              audioUrl: newAudioUrl,
              duration: newDuration,
            }
          : t
      );

      setTracks(updatedTracks);
      setCollection("tracks", updatedTracks);

      if (newAudioUrl !== editingTrack.audioUrl) {
        void deleteStoredMedia(editingTrack.audioUrl);
      }

      setEditingTrack(null);
      formElement.reset();
      return;
    }
    
    if (type === "album") {
      const albumId = newId("album");
      const albumTitle = String(form.get('albumTitle'));
      const albumGenre = String(form.get('albumGenre'));
      const albumReleaseDate = String(form.get('albumReleaseDate')) || new Date().toISOString().slice(0, 16);
      const albumCoverFile = form.get('albumCover');
      const albumCoverUrl = albumCoverFile instanceof File && albumCoverFile.size > 0 ? await fileToDataUrl(albumCoverFile) : "";

      const createdTracks: Track[] = [];

      for (let i = 0; i < albumTracks.length; i++) {
        const trackTitle = String(form.get(`trackTitle-${i}`));
        const trackGenre = String(form.get(`trackGenre-${i}`));
        const trackLyrics = String(form.get(`trackLyrics-${i}`));

        const trackCollaborators = String(
          form.get(`trackCollaborators-${i}`)
        )
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean);

        const trackReleaseDate =
          String(form.get(`trackReleaseDate-${i}`)) ||
          albumReleaseDate;

        const audio = form.get(`trackAudio-${i}`);
        const cover = form.get(`trackCover-${i}`);

        let trackAudioUrl = "";

        if (audio instanceof File && audio.size > 0) {
          trackAudioUrl = await saveMediaFile(audio, 'audio');
        }

        const trackDuration =
          trackAudioUrl
            ? await getAudioDuration(trackAudioUrl)
            : 0;

        const trackCoverUrl =
          cover instanceof File && cover.size > 0
            ? await fileToDataUrl(cover)
            : albumCoverUrl;

        createdTracks.push({
          id: newId("track"),
          albumId,
          artistId: artist.id,
          title: trackTitle,
          genre: trackGenre,
          lyrics: trackLyrics,
          collaborators: trackCollaborators,
          coverUrl: trackCoverUrl,
          audioUrl: trackAudioUrl,
          duration: trackDuration,
          releaseDate: trackReleaseDate,
          releaseDateTime: trackReleaseDate,
          earlyAccessNotified: false,
          releaseNotified: false,
          releaseNotifiedUserIds: [],
          ...earlyAccessMeta,
          listeners: 0,
          streams: 0
        });
      }

      const album: Album = {
        id: albumId,
        title: albumTitle,
        artistId: artist.id,
        coverUrl: albumCoverUrl,
        releaseDate: albumReleaseDate,
        releaseDateTime: albumReleaseDate,
        earlyAccessNotified: false,
        releaseNotified: false,
        ...earlyAccessMeta,
        genre: albumGenre,
        type: "album",
        trackIds: createdTracks.map((t) => t.id)
      };

      const nextTracks = [...tracks, ...createdTracks];
      const nextAlbums = [...albums, album];

      setTracks(nextTracks);
      setAlbums(nextAlbums);

      setCollection("tracks", nextTracks);
      setCollection("albums", nextAlbums);

      createdTracks.forEach(track => {
        createEarlyAccessNotifications(
          artist.id,
          track.title,
          track.id
        );
      });

      formElement.reset();
      setAlbumTracks([
        {
          title: "",
          genre: "",
          lyrics: "",
          collaborators: "",
          audio: null,
          cover: null,
          releaseDate: ""
        }
      ]);

      return;
    }
    
    const title = String(form.get('title'));
    const genre = String(form.get('genre'));
    const lyrics = String(form.get('lyrics'));
    const collaborators = String(form.get('collaborators'))
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    const releaseDate = String(form.get('releaseDate')) || new Date().toISOString().slice(0, 16);
    const audioFile = form.get('audio');
    const coverFile = form.get('cover');

    let audioUrl = "";

    if (audioFile instanceof File && audioFile.size > 0) {
      audioUrl = await saveMediaFile(audioFile, 'audio');
    }

    const duration = audioUrl ? await getAudioDuration(audioUrl) : 0;
    const coverUrl = coverFile instanceof File && coverFile.size > 0 ? await fileToDataUrl(coverFile) : "";

    const track: Track = {
      id: newId('track'),
      title,
      artistId: artist.id,
      coverUrl,
      audioUrl,
      duration,
      releaseDate,
      releaseDateTime: releaseDate,
      earlyAccessNotified: false,
      releaseNotified: false,
      releaseNotifiedUserIds: [],
      ...earlyAccessMeta,
      listeners: 0,
      streams: 0,
      lyrics,
      genre,
      collaborators,
    };
      
    const nextTracks = [...tracks, track];

    setTracks(nextTracks);
    setCollection('tracks', nextTracks);

    createEarlyAccessNotifications(
      artist.id,
      track.title,
      track.id
    );

    formElement.reset();
    setEditingTrack(null);
  };

  const removeTrack = (trackId: string) => {
    const removedTrack = tracks.find((t) => t.id === trackId);
    const nextTracks = tracks.filter((t) => t.id !== trackId);

    void deleteStoredMedia(removedTrack?.audioUrl);

    const nextAlbums = albums
      .map((album) => ({
        ...album,
        trackIds: album.trackIds.filter((id) => id !== trackId),
      }))
      .filter((album) => album.trackIds.length > 0);

    setTracks(nextTracks);
    setAlbums(nextAlbums);
    setCollection('tracks', nextTracks);
    setCollection('albums', nextAlbums);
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

        <form className="form" onSubmit={publish}>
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
                    defaultValue={editingTrack?.collaborators?.join(', ') ?? ''}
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

          <button className="btn primary" style={{ marginTop: 20 }}>
            {editingTrack ? "Save changes" : "Publish"}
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