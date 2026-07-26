'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as authApi from '@/lib/api/auth';
import * as artistApi from '@/lib/api/artists';
import * as userApi from '@/lib/api/users';
import * as albumApi from '@/lib/api/albums';
import * as trackApi from '@/lib/api/tracks';
import * as playlistApi from '@/lib/api/playlists';
import * as notificationApi from '@/lib/api/notifications';
import * as ticketApi from '@/lib/api/tickets';
import * as subscriptionApi from '@/lib/api/subscriptions';
import * as reportApi from '@/lib/api/reports';
import { clearCollections, hydrateCollections } from '@/lib/storage';
import { ApiError } from '@/lib/api/types';
import type { Artist, User, UserPreferences } from '@/types/domain';

interface RegisterListenerPayload {
  displayName: string;
  email: string;
  password: string;
  passwordConfirm: string;
  birthDate: string;
  gender: string;
  privacyAccepted: boolean;
}

interface RegisterArtistPayload {
  email: string;
  password: string;
  passwordConfirm: string;
  artistName: string;
  biography: string;
  sampleWorks: File[];
}

interface AuthContextValue {
  currentUser: User | null;
  users: User[];
  artists: Artist[];
  isReady: boolean;
  error: string;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  registerListener: (payload: RegisterListenerPayload) => Promise<User>;
  registerArtist: (payload: RegisterArtistPayload) => Promise<User>;
  updateCurrentUser: (changes: { displayName?: string; birthDate?: string | null; gender?: string; avatar?: File | null }) => Promise<User>;
  updatePreferences: (changes: Partial<UserPreferences>) => Promise<void>;
  deleteCurrentAccount: () => Promise<void>;
  toggleFollowUser: (targetUserId: string) => Promise<void>;
  refreshUsers: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [isReady, setReady] = useState(false);
  const [error, setError] = useState('');

  const applyLanguage = useCallback((user: User | null) => {
    if (!user || typeof document === 'undefined') return;
    document.documentElement.lang = user.preferences.language;
    document.documentElement.dir = user.preferences.language === 'fa' ? 'rtl' : 'ltr';
  }, []);

  const hydrateFrontend = useCallback(async (user: User) => {
    const requests = await Promise.allSettled([
      userApi.listUsers(),
      artistApi.listArtists(),
      albumApi.listAlbums(),
      trackApi.listTracks(),
      playlistApi.listPlaylists(),
      notificationApi.listNotifications(),
      ticketApi.listTickets(),
      subscriptionApi.listPlans(),
      user.role === 'admin' ? reportApi.listPayouts() : Promise.resolve([]),
    ]);

    const value = <T,>(index: number, fallback: T): T =>
      requests[index].status === 'fulfilled' ? (requests[index] as PromiseFulfilledResult<T>).value : fallback;

    const nextUsers = value<User[]>(0, []);
    const nextArtists = value<Artist[]>(1, []);
    const plans = value<import('@/types/domain').SubscriptionPlan[]>(7, []);
    setUsers(nextUsers);
    setArtists(nextArtists);
    hydrateCollections({
      users: nextUsers,
      artists: nextArtists,
      albums: value(2, []),
      tracks: value(3, []),
      playlists: value(4, []),
      notifications: value(5, []),
      tickets: value(6, []),
      auditRows: value(8, []),
      pricing: {
        silver: plans.find((plan) => plan.code === 'silver')?.monthlyPrice ?? 0,
        gold: plans.find((plan) => plan.code === 'gold')?.monthlyPrice ?? 0,
      },
    });
  }, []);

  const refreshUsers = useCallback(async () => {
    if (!currentUser) {
      setUsers([]);
      setArtists([]);
      clearCollections();
      return;
    }
    await hydrateFrontend(currentUser);
  }, [currentUser, hydrateFrontend]);

  const refreshSession = useCallback(async () => {
    try {
      const user = await authApi.currentUser();
      await hydrateFrontend(user);
      setCurrentUser(user);
      applyLanguage(user);
      setError('');
    } catch (reason) {
      if (reason instanceof ApiError && reason.status !== 401) setError(reason.message);
      setCurrentUser(null);
      setUsers([]);
      setArtists([]);
      clearCollections();
    }
  }, [applyLanguage, hydrateFrontend]);

  useEffect(() => {
    void (async () => {
      await refreshSession();
      setReady(true);
    })();
  }, [refreshSession]);


  const login = useCallback(async (email: string, password: string) => {
    try {
      const user = await authApi.login(email, password);
      await hydrateFrontend(user);
      setCurrentUser(user);
      applyLanguage(user);
      setError('');
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Login failed.');
      return false;
    }
  }, [applyLanguage, hydrateFrontend]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setCurrentUser(null);
      setUsers([]);
      setArtists([]);
      clearCollections();
    }
  }, []);

  const registerListener = useCallback(async (payload: RegisterListenerPayload) => {
    const user = await authApi.registerListener(payload);
    setCurrentUser(user);
    applyLanguage(user);
    await hydrateFrontend(user);
    return user;
  }, [applyLanguage, hydrateFrontend]);

  const registerArtist = useCallback(async (payload: RegisterArtistPayload) => {
    const user = await authApi.registerArtist(payload);
    setCurrentUser(user);
    applyLanguage(user);
    await hydrateFrontend(user);
    return user;
  }, [applyLanguage, hydrateFrontend]);

  const updateCurrentUser = useCallback(async (changes: { displayName?: string; birthDate?: string | null; gender?: string; avatar?: File | null }) => {
    const user = await userApi.updateMe(changes);
    setCurrentUser(user);
    applyLanguage(user);
    await hydrateFrontend(user);
    return user;
  }, [applyLanguage, hydrateFrontend]);

  const updatePreferences = useCallback(async (changes: Partial<UserPreferences>) => {
    const preferences = await userApi.updatePreferences(changes);
    setCurrentUser((user) => user ? { ...user, preferences: { ...user.preferences, ...preferences } } : user);
    if (currentUser) applyLanguage({ ...currentUser, preferences: { ...currentUser.preferences, ...preferences } });
  }, [applyLanguage, currentUser]);

  const deleteCurrentAccount = useCallback(async () => {
    await userApi.deleteMe();
    setCurrentUser(null);
    setUsers([]);
    setArtists([]);
    clearCollections();
  }, []);

  const toggleFollowUser = useCallback(async (targetUserId: string) => {
    if (!currentUser) return;
    const isFollowing = currentUser.followedUserIds?.includes(targetUserId) ?? false;
    if (isFollowing) await userApi.unfollowUser(targetUserId);
    else await userApi.followUser(targetUserId);
    await refreshSession();
    await refreshUsers();
  }, [currentUser, refreshSession, refreshUsers]);

  const value = useMemo<AuthContextValue>(() => ({
    currentUser,
    users,
    artists,
    isReady,
    error,
    login,
    logout,
    registerListener,
    registerArtist,
    updateCurrentUser,
    updatePreferences,
    deleteCurrentAccount,
    toggleFollowUser,
    refreshUsers,
    refreshSession,
  }), [
    artists,
    currentUser,
    deleteCurrentAccount,
    error,
    isReady,
    login,
    logout,
    refreshSession,
    refreshUsers,
    registerArtist,
    registerListener,
    toggleFollowUser,
    updateCurrentUser,
    updatePreferences,
    users,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
