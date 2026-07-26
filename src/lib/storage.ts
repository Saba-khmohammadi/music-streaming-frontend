import type {
  Album,
  AppNotification,
  Artist,
  AuditRow,
  Playlist,
  SubscriptionPricing,
  Ticket,
  Track,
  User,
} from '@/types/domain';

/**
 * Transitional in-memory view cache used by the original Phase-1 UI.
 * The Django API remains the only persistent source of truth. Nothing in this
 * module is written to LocalStorage or IndexedDB.
 */
export interface AppData {
  users: User[];
  artists: Artist[];
  albums: Album[];
  tracks: Track[];
  playlists: Playlist[];
  notifications: AppNotification[];
  tickets: Ticket[];
  auditRows: AuditRow[];
  pricing: SubscriptionPricing;
}

const empty: AppData = {
  users: [],
  artists: [],
  albums: [],
  tracks: [],
  playlists: [],
  notifications: [],
  tickets: [],
  auditRows: [],
  pricing: { silver: 0, gold: 0 },
};

const cache: AppData = { ...empty };

function emit(key: keyof AppData | 'reset') {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('storage-update', { detail: { key } }));
  }
}

export function getCollection<K extends keyof AppData>(key: K): AppData[K] {
  return cache[key];
}

export function setCollection<K extends keyof AppData>(key: K, value: AppData[K]): void {
  cache[key] = value;
  emit(key);
}

export function hydrateCollections(values: Partial<AppData>): void {
  (Object.keys(values) as Array<keyof AppData>).forEach((key) => {
    const value = values[key];
    if (value !== undefined) (cache as unknown as Record<string, unknown>)[key] = value;
  });
  emit('reset');
}

export function clearCollections(): void {
  (Object.keys(empty) as Array<keyof AppData>).forEach((key) => {
    const value = empty[key];
    (cache as unknown as Record<string, unknown>)[key] = Array.isArray(value) ? [] : { ...value };
  });
  emit('reset');
}

// Kept only for compatibility with old helper modules. These values are memory-only.
const transient = new Map<string, unknown>();
export function readStore<T>(key: string, fallback: T): T {
  return (transient.has(key) ? transient.get(key) : fallback) as T;
}
export function writeStore<T>(key: string, value: T): void {
  transient.set(key, value);
}
export function getCurrentUserId(): string | null {
  return readStore<string | null>('currentUserId', null);
}
export function setCurrentUserId(id: string | null): void {
  writeStore('currentUserId', id);
}
export const newId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
