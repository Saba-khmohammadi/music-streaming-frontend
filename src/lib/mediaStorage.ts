import type { Track } from '@/types/domain';

const DB_NAME = 'phase1-music-en-media';
const DB_VERSION = 1;
const STORE_NAME = 'files';
const MEDIA_REFERENCE_PREFIX = 'indexeddb-media:';

type MediaKind = 'audio' | 'image' | 'other';

interface StoredMediaRecord {
  id: string;
  kind: MediaKind;
  name: string;
  mimeType: string;
  size: number;
  createdAt: string;
  blob: Blob;
}

const canUseIndexedDb = () => typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';

const createMediaId = (kind: MediaKind) =>
  `${kind}-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;

export const isStoredMediaReference = (value?: string | null): value is string =>
  Boolean(value && value.startsWith(MEDIA_REFERENCE_PREFIX));

const toReference = (id: string) => `${MEDIA_REFERENCE_PREFIX}${id}`;
const fromReference = (reference: string) => reference.replace(MEDIA_REFERENCE_PREFIX, '');

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!canUseIndexedDb()) {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open media storage.'));
  });
}

export async function saveMediaBlob(blob: Blob, kind: MediaKind, name = 'media'): Promise<string> {
  const db = await openMediaDb();
  const id = createMediaId(kind);
  const record: StoredMediaRecord = {
    id,
    kind,
    name,
    mimeType: blob.type,
    size: blob.size,
    createdAt: new Date().toISOString(),
    blob
  };

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put(record);
    transaction.oncomplete = () => {
      db.close();
      resolve(toReference(id));
    };
    transaction.onerror = () => {
      db.close();
      reject(transaction.error ?? new Error('Could not save media file.'));
    };
  });
}

export function saveMediaFile(file: File, kind: MediaKind): Promise<string> {
  return saveMediaBlob(file, kind, file.name || 'media');
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, encoded] = dataUrl.split(',');
  const mimeType = header.match(/data:(.*?)(;base64)?$/)?.[1] ?? 'application/octet-stream';
  const isBase64 = header.includes(';base64');
  const binary = isBase64 ? atob(encoded) : decodeURIComponent(encoded);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  return new Blob([bytes], { type: mimeType });
}

export async function saveDataUrlAsMedia(dataUrl: string, kind: MediaKind, name = 'media'): Promise<string> {
  return saveMediaBlob(dataUrlToBlob(dataUrl), kind, name);
}

export async function getStoredMediaBlob(reference: string): Promise<Blob | null> {
  if (!isStoredMediaReference(reference)) return null;

  const db = await openMediaDb();
  const id = fromReference(reference);

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const request = transaction.objectStore(STORE_NAME).get(id);

    request.onsuccess = () => {
      const record = request.result as StoredMediaRecord | undefined;
      resolve(record?.blob ?? null);
    };

    request.onerror = () => reject(request.error ?? new Error('Could not read media file.'));

    transaction.oncomplete = () => db.close();
    transaction.onerror = () => {
      db.close();
      reject(transaction.error ?? new Error('Could not read media file.'));
    };
  });
}

export async function getMediaUrl(source?: string | null): Promise<string> {
  if (!source) return '';
  if (!isStoredMediaReference(source)) return source;

  const blob = await getStoredMediaBlob(source);
  return blob ? URL.createObjectURL(blob) : '';
}

export async function deleteStoredMedia(reference?: string | null): Promise<void> {
  if (!isStoredMediaReference(reference)) return;

  const db = await openMediaDb();
  const id = fromReference(reference);

  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).delete(id);
    transaction.oncomplete = () => {
      db.close();
      resolve();
    };
    transaction.onerror = () => {
      db.close();
      reject(transaction.error ?? new Error('Could not delete media file.'));
    };
  });
}

export async function migrateTrackAudioToIndexedDb(items: Track[]): Promise<{ tracks: Track[]; changed: boolean }> {
  let changed = false;

  const tracks = await Promise.all(
    items.map(async (track) => {
      if (!track.audioUrl?.startsWith('data:audio/')) return track;

      try {
        const audioUrl = await saveDataUrlAsMedia(track.audioUrl, 'audio', `${track.title || track.id}.audio`);
        changed = true;
        return { ...track, audioUrl };
      } catch {
        return track;
      }
    })
  );

  return { tracks, changed };
}
