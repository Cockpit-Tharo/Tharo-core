'use client';

export type CrewOfflineActionType =
  | 'pickup_picked_up'
  | 'pickup_dropped'
  | 'room_checked_in'
  | 'hamper_placed'
  | 'room_published';

export interface QueuedCrewAction {
  clientActionId: string;
  actionType: CrewOfflineActionType;
  targetId: string;
  expectedVersion: number;
  clientTimestamp: string;
  label?: string;
}

export interface CachedCrewManifest {
  passToken: string;
  weddingId: string;
  cachedAt: string;
  manifest: any;
}

const STORE_MANIFEST = 'crew_manifest';
const STORE_QUEUE = 'crew_queue';

function openCrewDb(weddingId: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const dbName = `weds_crew_${weddingId || 'default'}`;
    const req = window.indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MANIFEST)) {
        db.createObjectStore(STORE_MANIFEST, { keyPath: 'passToken' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'clientActionId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open Crew IndexedDB'));
  });
}

export async function saveCrewManifest(weddingId: string, passToken: string, manifest: any): Promise<void> {
  const record: CachedCrewManifest = {
    passToken,
    weddingId,
    cachedAt: new Date().toISOString(),
    manifest,
  };
  try {
    const db = await openCrewDb(weddingId);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MANIFEST, 'readwrite');
      tx.objectStore(STORE_MANIFEST).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try {
      window.localStorage.setItem(`weds_crew_manifest_${passToken}`, JSON.stringify(record));
    } catch {
      // ignore
    }
  }
}

export async function readCrewManifest(weddingId: string, passToken: string): Promise<CachedCrewManifest | null> {
  try {
    const db = await openCrewDb(weddingId);
    const rec = await new Promise<CachedCrewManifest | null>((resolve, reject) => {
      const tx = db.transaction(STORE_MANIFEST, 'readonly');
      const req = tx.objectStore(STORE_MANIFEST).get(passToken);
      req.onsuccess = () => resolve((req.result as CachedCrewManifest) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rec;
  } catch {
    try {
      const raw = window.localStorage.getItem(`weds_crew_manifest_${passToken}`);
      return raw ? (JSON.parse(raw) as CachedCrewManifest) : null;
    } catch {
      return null;
    }
  }
}

export async function enqueueCrewAction(weddingId: string, action: QueuedCrewAction): Promise<void> {
  try {
    const db = await openCrewDb(weddingId);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).put(action);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try {
      const key = `weds_crew_queue_${weddingId}`;
      const existing: QueuedCrewAction[] = JSON.parse(window.localStorage.getItem(key) || '[]');
      existing.push(action);
      window.localStorage.setItem(key, JSON.stringify(existing));
    } catch {
      // ignore
    }
  }
}

export async function readCrewQueue(weddingId: string): Promise<QueuedCrewAction[]> {
  try {
    const db = await openCrewDb(weddingId);
    const items = await new Promise<QueuedCrewAction[]>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => resolve((req.result as QueuedCrewAction[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items.sort((a, b) => a.clientTimestamp.localeCompare(b.clientTimestamp));
  } catch {
    try {
      const raw = window.localStorage.getItem(`weds_crew_queue_${weddingId}`);
      return raw ? (JSON.parse(raw) as QueuedCrewAction[]) : [];
    } catch {
      return [];
    }
  }
}

export async function removeSyncedCrewActions(weddingId: string, actionIds: string[]): Promise<void> {
  if (actionIds.length === 0) return;
  try {
    const db = await openCrewDb(weddingId);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_QUEUE);
      for (const id of actionIds) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try {
      const key = `weds_crew_queue_${weddingId}`;
      const existing: QueuedCrewAction[] = JSON.parse(window.localStorage.getItem(key) || '[]');
      const idSet = new Set(actionIds);
      window.localStorage.setItem(key, JSON.stringify(existing.filter((x) => !idSet.has(x.clientActionId))));
    } catch {
      // ignore
    }
  }
}
