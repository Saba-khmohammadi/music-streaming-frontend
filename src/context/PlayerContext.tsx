"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "@/context/AuthContext";
import {
  getCollection,
  getCurrentUserId,
  readStore,
  writeStore,
  setCollection,
} from "@/lib/storage";
import { getMediaUrl, migrateTrackAudioToIndexedDb } from "@/lib/mediaStorage";
import type { RepeatMode, Track } from "@/types/domain";

interface PlayerContextValue {
  tracks: Track[];
  currentTrack: Track | null;
  queue: Track[];
  isPlaying: boolean;
  volume: number;
  progress: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  playTrack: (trackId: string, queueIds?: string[]) => void;
  togglePlay: () => void;
  next: () => void;
  previous: () => void;
  setVolume: (value: number) => void;
  seek: (value: number) => void;
  setRepeatMode: (mode: RepeatMode) => void;
  toggleShuffle: () => void;
  addToQueue: (trackId: string) => void;
  removeFromQueue: (trackId: string) => void;
}

const PlayerContext = createContext<PlayerContextValue | undefined>(undefined);

const getTodayKey = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const { currentUser, refreshUsers } = useAuth();
  const [tracks, setTracks] = useState<Track[]>([]);
  const [currentTrackId, setCurrentTrackId] = useState<string | undefined>();
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [isPlaying, setPlaying] = useState(false);
  const [volume, setPlayerVolume] = useState(75);
  const [progress, setProgress] = useState(0);
  const [repeatMode, setRepeat] = useState<RepeatMode>("off");
  const [shuffle, setShuffle] = useState(false);
  const [audioElement, setAudioElement] = useState<HTMLAudioElement | null>(
    null,
  );
  const countedPlaybackRef = useRef<{ trackId?: string; counted: boolean }>({
    counted: false,
  });

  const currentTrack =
    tracks.find((track) => track.id === currentTrackId) ?? null;
  const queue = queueIds
    .map((id) => tracks.find((track) => track.id === id))
    .filter(Boolean) as Track[];

  useEffect(() => {
    setAudioElement(new Audio());
  }, []);

  const loadTracks = useCallback(async () => {
    const storedTracks = getCollection("tracks") as Track[];
    const migratedTracks = await migrateTrackAudioToIndexedDb(storedTracks);

    if (migratedTracks.changed) {
      setCollection("tracks", migratedTracks.tracks);
    }

    setTracks(migratedTracks.tracks);
    return migratedTracks.tracks;
  }, []);

  useEffect(() => {
    const refreshTracks = () => {
      void loadTracks();
    };

    const handleStorageUpdate = (event: Event) => {
      const detail = (event as CustomEvent<{ key?: string }>).detail;
      if (!detail?.key || detail.key === "tracks" || detail.key === "reset")
        refreshTracks();
    };

    refreshTracks();

    window.addEventListener("focus", refreshTracks);
    window.addEventListener("storage-update", handleStorageUpdate);
    return () => {
      window.removeEventListener("focus", refreshTracks);
      window.removeEventListener("storage-update", handleStorageUpdate);
    };
  }, [loadTracks]);

  useEffect(() => {
    const restorePlayer = async () => {
      const allTracks = await loadTracks();
      const saved = readStore(
        "player",
        null as null | {
          currentTrackId?: string;
          queueIds: string[];
          volume: number;
          repeatMode: RepeatMode;
          shuffle: boolean;
        },
      );

      if (saved) {
        setCurrentTrackId(saved.currentTrackId);
        setQueueIds(saved.queueIds);
        setPlayerVolume(saved.volume);
        setRepeat(saved.repeatMode);
        setShuffle(saved.shuffle);
      } else if (allTracks[0]) {
        setCurrentTrackId(allTracks[0].id);
        setQueueIds(allTracks.map((item) => item.id));
      }
    };

    void restorePlayer();
  }, [loadTracks]);

  useEffect(() => {
    if (!audioElement) return;

    let cancelled = false;
    let objectUrl = "";

    const loadAudioSource = async () => {
      audioElement.pause();

      if (!currentTrack?.audioUrl) {
        audioElement.removeAttribute("src");
        audioElement.load();
        return;
      }

      const url = await getMediaUrl(currentTrack.audioUrl);

      if (cancelled) {
        if (url.startsWith("blob:")) URL.revokeObjectURL(url);
        return;
      }

      objectUrl = url.startsWith("blob:") ? url : "";
      audioElement.src = url;
      audioElement.load();

      if (isPlaying) {
        audioElement.play().catch(() => {});
      }
    };

    void loadAudioSource();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [audioElement, currentTrack?.audioUrl, currentTrack?.id]);

  useEffect(() => {
    if (!audioElement) return;

    if (isPlaying) {
      audioElement.play().catch(() => {});
    } else {
      audioElement.pause();
    }
  }, [audioElement, isPlaying]);

  useEffect(() => {
    if (!audioElement) return;

    const updateProgress = () => {
      setProgress(audioElement.currentTime);
    };

    audioElement.addEventListener("timeupdate", updateProgress);

    return () => {
      audioElement.removeEventListener("timeupdate", updateProgress);
    };
  }, [audioElement]);

  useEffect(() => {
    writeStore("player", {
      currentTrackId,
      queueIds,
      volume,
      repeatMode,
      shuffle,
    });
  }, [currentTrackId, queueIds, repeatMode, shuffle, volume]);

  const registerStream = useCallback(
    (trackId: string) => {
      const streamerId = getCurrentUserId() ?? currentUser?.id;
      const latestTracks = getCollection("tracks") as Track[];
      let trackFound = false;

      const updatedTracks = latestTracks.map((track) => {
        if (track.id !== trackId) return track;

        trackFound = true;
        const uniqueStreamerIds = track.uniqueStreamerIds ?? [];
        const shouldAddUniqueStreamer = Boolean(
          streamerId && !uniqueStreamerIds.includes(streamerId),
        );

        return {
          ...track,
          listeners: (track.listeners ?? 0) + 1,
          streams: (track.streams ?? 0) + 1,
          uniqueStreamerIds:
            shouldAddUniqueStreamer && streamerId
              ? [...uniqueStreamerIds, streamerId]
              : uniqueStreamerIds,
        };
      });

      if (!trackFound) {
        setTracks(latestTracks);
        return latestTracks;
      }

      setCollection("tracks", updatedTracks);
      setTracks(updatedTracks);

      if (streamerId) {
        const today = getTodayKey();
        const latestUsers = getCollection("users");
        const updatedUsers = latestUsers.map((user) => {
          if (user.id !== streamerId) return user;

          const currentDailyStreams =
            user.dailyStreamsDate === today
              ? Number(user.dailyStreams ?? 0)
              : 0;
          return {
            ...user,
            dailyStreams: currentDailyStreams + 1,
            dailyStreamsDate: today,
          };
        });

        setCollection("users", updatedUsers);
        refreshUsers();
      }

      return updatedTracks;
    },
    [currentUser?.id, refreshUsers],
  );

  const countStreamForTrack = useCallback(
    (trackId: string) => {
      registerStream(trackId);
      countedPlaybackRef.current = { trackId, counted: true };
    },
    [registerStream],
  );

  const playTrack = useCallback(
    (trackId: string, nextQueueIds?: string[]) => {
      countStreamForTrack(trackId);
      setCurrentTrackId(trackId);
      setQueueIds(
        nextQueueIds && nextQueueIds.length > 0
          ? nextQueueIds
          : (prev) => (prev.includes(trackId) ? prev : [trackId, ...prev]),
      );
      setProgress(0);
      setPlaying(true);
    },
    [countStreamForTrack],
  );

  const togglePlay = useCallback(() => {
    setPlaying((value) => {
      const shouldStart = !value;

      if (shouldStart && currentTrackId && audioElement) {
        const duration = audioElement.duration || currentTrack?.duration || 0;
        const currentTime = audioElement.currentTime || progress || 0;
        const isAtEnd = Boolean(
          duration && (audioElement.ended || currentTime >= duration - 0.5),
        );
        const isAtBeginning = currentTime <= 0.25;
        const alreadyCountedThisPlayback =
          countedPlaybackRef.current.trackId === currentTrackId &&
          countedPlaybackRef.current.counted;

        if (isAtEnd) {
          audioElement.currentTime = 0;
          setProgress(0);
          countStreamForTrack(currentTrackId);
        } else if (isAtBeginning && !alreadyCountedThisPlayback) {
          countStreamForTrack(currentTrackId);
        }
      }

      return !value;
    });
  }, [
    audioElement,
    countStreamForTrack,
    currentTrack?.duration,
    currentTrackId,
    progress,
  ]);

  const next = useCallback(() => {
    if (!queueIds.length || !currentTrackId) return;

    if (repeatMode === "one") {
      countStreamForTrack(currentTrackId);
      setProgress(0);
      if (audioElement) {
        audioElement.currentTime = 0;
        audioElement.play().catch(() => {});
      }
      setPlaying(true);
      return;
    }

    const index = queueIds.indexOf(currentTrackId);
    const nextIndex = shuffle
      ? Math.floor(Math.random() * queueIds.length)
      : index + 1;
    const nextTrackId =
      nextIndex >= queueIds.length
        ? repeatMode === "all"
          ? queueIds[0]
          : undefined
        : queueIds[nextIndex];

    if (!nextTrackId) {
      setPlaying(false);
      return;
    }

    countStreamForTrack(nextTrackId);
    setCurrentTrackId(nextTrackId);
    setProgress(0);
    setPlaying(true);
  }, [
    audioElement,
    countStreamForTrack,
    currentTrackId,
    queueIds,
    repeatMode,
    shuffle,
  ]);

  useEffect(() => {
    if (!audioElement) return;

    const handleEnded = () => {
      next();
    };

    audioElement.addEventListener("ended", handleEnded);

    return () => {
      audioElement.removeEventListener("ended", handleEnded);
    };
  }, [audioElement, next]);

  const previous = useCallback(() => {
    if (!queueIds.length || !currentTrackId) return;
    const index = queueIds.indexOf(currentTrackId);
    const previousTrackId = queueIds[Math.max(0, index - 1)];
    countStreamForTrack(previousTrackId);
    setCurrentTrackId(previousTrackId);
    setProgress(0);
    setPlaying(true);
  }, [countStreamForTrack, currentTrackId, queueIds]);

  const setVolume = useCallback(
    (value: number) => {
      const volumeValue = Math.max(0, Math.min(100, value));
      setPlayerVolume(volumeValue);
      if (audioElement) {
        audioElement.volume = volumeValue / 100;
      }
    },
    [audioElement],
  );

  const seek = useCallback(
    (value: number) => {
      const newTime = Math.max(0, value);
      setProgress(newTime);
      if (audioElement) {
        audioElement.currentTime = newTime;
      }
    },
    [audioElement],
  );

  const setRepeatMode = useCallback((mode: RepeatMode) => setRepeat(mode), []);
  const toggleShuffle = useCallback(() => setShuffle((value) => !value), []);
  const addToQueue = useCallback(
    (trackId: string) =>
      setQueueIds((prev) =>
        prev.includes(trackId) ? prev : [...prev, trackId],
      ),
    [],
  );
  const removeFromQueue = useCallback(
    (trackId: string) =>
      setQueueIds((prev) => prev.filter((item) => item !== trackId)),
    [],
  );

  const value = useMemo<PlayerContextValue>(
    () => ({
      tracks,
      currentTrack,
      queue,
      isPlaying,
      volume,
      progress,
      repeatMode,
      shuffle,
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
    }),
    [
      addToQueue,
      currentTrack,
      isPlaying,
      next,
      playTrack,
      previous,
      progress,
      queue,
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
    ],
  );

  return (
    <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>
  );
}

export function usePlayer() {
  const context = useContext(PlayerContext);
  if (!context) throw new Error("usePlayer must be used inside PlayerProvider");
  return context;
}
