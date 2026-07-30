'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { authorizePlayback, getTrack, listTracks } from '@/lib/api/tracks';
import { ApiError } from '@/lib/api/types';
import type { RepeatMode, Track } from '@/types/domain';

interface PlayerContextValue {
  tracks: Track[];
  currentTrack: Track | null;
  queue: Track[];
  isPlaying: boolean;
  volume: number;
  progress: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  playbackNotice: string;
  playTrack: (trackId: string, queueIds?: string[]) => Promise<void>;
  togglePlay: () => void;
  next: () => void;
  previous: () => void;
  setVolume: (value: number) => void;
  seek: (value: number) => void;
  setRepeatMode: (mode: RepeatMode) => void;
  toggleShuffle: () => void;
  addToQueue: (trackId: string) => void;
  removeFromQueue: (trackId: string) => void;
  clearPlaybackNotice: () => void;
  refreshTracks: () => Promise<void>;
}

interface SavedPlayerState {
  currentTrackId?: string;
  queueIds: string[];
  volume: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
}

const STORAGE_KEY = 'music-player-state';
const PlayerContext = createContext<PlayerContextValue | undefined>(undefined);

function readSavedState(): SavedPlayerState {
  if (typeof window === 'undefined') return { queueIds: [], volume: 75, repeatMode: 'off', shuffle: false };
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}') as Partial<SavedPlayerState>;
    return {
      currentTrackId: parsed.currentTrackId,
      queueIds: Array.isArray(parsed.queueIds) ? parsed.queueIds : [],
      volume: typeof parsed.volume === 'number' ? parsed.volume : 75,
      repeatMode: parsed.repeatMode === 'all' || parsed.repeatMode === 'one' ? parsed.repeatMode : 'off',
      shuffle: Boolean(parsed.shuffle),
    };
  } catch {
    return { queueIds: [], volume: 75, repeatMode: 'off', shuffle: false };
  }
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const { currentUser } = useAuth();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [currentTrackId, setCurrentTrackId] = useState<string | undefined>();
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [isPlaying, setPlaying] = useState(false);
  const [volume, setPlayerVolume] = useState(75);
  const [progress, setProgress] = useState(0);
  const [repeatMode, setRepeat] = useState<RepeatMode>('off');
  const [shuffle, setShuffle] = useState(false);
  const [playbackNotice, setPlaybackNotice] = useState('');

  const currentTrack = tracks.find((track) => track.id === currentTrackId) ?? null;
  const queue = queueIds.map((id) => tracks.find((track) => track.id === id)).filter(Boolean) as Track[];

  const refreshTracks = useCallback(async () => {
    if (!currentUser) {
      setTracks([]);
      return;
    }
    const nextTracks = await listTracks({ ordering: '-release_at' });
    setTracks(nextTracks);
    setQueueIds((ids) => ids.filter((id) => nextTracks.some((track) => track.id === id)));
  }, [currentUser]);

  useEffect(() => {
    const audio = new Audio();
    audio.crossOrigin = 'use-credentials';
    audioRef.current = audio;
    const onTime = () => setProgress(audio.currentTime || 0);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onError = () => setPlaybackNotice('The audio stream could not be loaded.');
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('error', onError);
    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('error', onError);
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const saved = readSavedState();
    setCurrentTrackId(saved.currentTrackId);
    setQueueIds(saved.queueIds);
    setPlayerVolume(saved.volume);
    setRepeat(saved.repeatMode);
    setShuffle(saved.shuffle);
  }, []);

  useEffect(() => {
    if (currentUser) void refreshTracks();
    else {
      audioRef.current?.pause();
      setTracks([]);
      setCurrentTrackId(undefined);
      setQueueIds([]);
    }
  }, [currentUser?.id, refreshTracks]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = Math.max(0, Math.min(1, volume / 100));
  }, [volume]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved: SavedPlayerState = { currentTrackId, queueIds, volume, repeatMode, shuffle };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  }, [currentTrackId, queueIds, volume, repeatMode, shuffle]);

  const playTrack = useCallback(async (trackId: string, requestedQueue: string[] = []) => {
    if (!audioRef.current) return;
    setPlaybackNotice('');
    try {
      let track = tracks.find((item) => item.id === trackId);
      let availableTracks = tracks;
      if (!track) {
        track = await getTrack(trackId);
        availableTracks = [track, ...tracks.filter((item) => item.id !== trackId)];
        setTracks(availableTracks);
      }
      const authorization = await authorizePlayback(trackId);
      const nextQueue = requestedQueue.length ? requestedQueue : queueIds.length ? queueIds : availableTracks.map((item) => item.id);
      setQueueIds(nextQueue.includes(trackId) ? nextQueue : [trackId, ...nextQueue]);
      setCurrentTrackId(trackId);
      setProgress(0);
      audioRef.current.src = authorization.streamUrl;
      audioRef.current.currentTime = 0;
      await audioRef.current.play();
    } catch (reason) {
      if (reason instanceof ApiError && (reason.status === 403 || reason.status === 429)) {
        setPlaybackNotice(reason.message || 'Your current subscription does not allow this playback.');
      } else {
        setPlaybackNotice(reason instanceof Error ? reason.message : 'Playback failed.');
      }
      setPlaying(false);
    }
  }, [queueIds, tracks]);

  const next = useCallback(() => {
    if (!queueIds.length) return;
    if (shuffle && queueIds.length > 1) {
      const alternatives = queueIds.filter((id) => id !== currentTrackId);
      const randomId = alternatives[Math.floor(Math.random() * alternatives.length)];
      void playTrack(randomId, queueIds);
      return;
    }
    const index = Math.max(0, queueIds.indexOf(currentTrackId || ''));
    const nextIndex = index + 1;
    if (nextIndex < queueIds.length) void playTrack(queueIds[nextIndex], queueIds);
    else if (repeatMode === 'all') void playTrack(queueIds[0], queueIds);
    else setPlaying(false);
  }, [currentTrackId, playTrack, queueIds, repeatMode, shuffle]);

  const previous = useCallback(() => {
    if (!queueIds.length) return;
    if ((audioRef.current?.currentTime || 0) > 4) {
      if (audioRef.current) audioRef.current.currentTime = 0;
      setProgress(0);
      return;
    }
    const index = Math.max(0, queueIds.indexOf(currentTrackId || ''));
    const previousIndex = index > 0 ? index - 1 : repeatMode === 'all' ? queueIds.length - 1 : 0;
    void playTrack(queueIds[previousIndex], queueIds);
  }, [currentTrackId, playTrack, queueIds, repeatMode]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => {
      if (repeatMode === 'one' && currentTrackId) void playTrack(currentTrackId, queueIds);
      else next();
    };
    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, [currentTrackId, next, playTrack, queueIds, repeatMode]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrackId) return;
    if (audio.paused) void audio.play().catch(() => setPlaybackNotice('The audio stream could not resume.'));
    else audio.pause();
  }, [currentTrackId]);

  const setVolume = useCallback((value: number) => setPlayerVolume(Math.max(0, Math.min(100, value))), []);
  const seek = useCallback((value: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = Math.max(0, value);
    setProgress(Math.max(0, value));
  }, []);
  const setRepeatMode = useCallback((mode: RepeatMode) => setRepeat(mode), []);
  const toggleShuffle = useCallback(() => setShuffle((value) => !value), []);
  const addToQueue = useCallback((trackId: string) => setQueueIds((ids) => ids.includes(trackId) ? ids : [...ids, trackId]), []);
  const removeFromQueue = useCallback((trackId: string) => setQueueIds((ids) => ids.filter((id) => id !== trackId)), []);
  const clearPlaybackNotice = useCallback(() => setPlaybackNotice(''), []);

  const value = useMemo<PlayerContextValue>(() => ({
    tracks,
    currentTrack,
    queue,
    isPlaying,
    volume,
    progress,
    repeatMode,
    shuffle,
    playbackNotice,
    playTrack,
    togglePlay,
    next,
    previous,
    setVolume,
    seek,
    setRepeatMode,
    toggleShuffle,
    addToQueue,
    removeFromQueue,
    clearPlaybackNotice,
    refreshTracks,
  }), [
    addToQueue,
    clearPlaybackNotice,
    currentTrack,
    isPlaying,
    next,
    playTrack,
    playbackNotice,
    previous,
    progress,
    queue,
    refreshTracks,
    removeFromQueue,
    repeatMode,
    seek,
    setRepeatMode,
    setVolume,
    shuffle,
    togglePlay,
    toggleShuffle,
    tracks,
    volume,
  ]);

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer() {
  const context = useContext(PlayerContext);
  if (!context) throw new Error('usePlayer must be used within PlayerProvider');
  return context;
}
