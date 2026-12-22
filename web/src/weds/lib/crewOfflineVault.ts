'use client';

export type CrewOfflineActionType =
  | 'pickup_picked_up'
  | 'pickup_dropped'
  | 'room_checked_in'
  | 'hamper_placed'
  | 'room_published'
  | 'gate_checked_in'
  | 'driver_waiting_ping';

export interface QueuedCrewAction {
  clientActionId: string;
  actionType: CrewOfflineActionType;
  targetId: string;
  expectedVersion: number;
  clientTimestamp: string;
  label?: string;
  driverName?: string;
  vehicleLabel?: string;
  driverPhoneE164?: string;
  gateNote?: string;
}

export interface CrewSyncReceipt {
  clientActionId: string;
  actionType: CrewOfflineActionType;
  label: string;
  status: 'synced' | 'conflict';
  clientTimestamp: string;
  syncedAt: string;
}

export interface CachedCrewManifest {
  passToken: string;
  weddingId: string;
  cachedAt: string;
  pinSha256?: string;
  manifest: any;
}

export async function hashCrewPinClient(passToken: string, pin: string): Promise<string> {
  const input = `tharo_crew_pin_v1:${passToken}:${pin.trim()}`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const buf = new TextEncoder().encode(input);
    const digest = await window.crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

const STORE_MANIFEST = 'crew_manifest';
const STORE_QUEUE = 'crew_queue';
const STORE_RECEIPTS = 'crew_receipts';
const DB_VERSION = 2;

function openCrewDb(weddingId: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const dbName = `weds_crew_${weddingId || 'default'}`;
    const req = window.indexedDB.open(dbName, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MANIFEST)) {
        db.createObjectStore(STORE_MANIFEST, { keyPath: 'passToken' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'clientActionId' });
      }
      if (!db.objectStoreNames.contains(STORE_RECEIPTS)) {
        db.createObjectStore(STORE_RECEIPTS, { keyPath: 'clientActionId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open Crew IndexedDB'));
  });
}

export async function saveCrewManifest(
  weddingId: string,
  passToken: string,
  manifest: any,
  pinSha256?: string
): Promise<void> {
  let effectivePinHash = pinSha256;
  if (!effectivePinHash) {
    const existing = await readCrewManifest(weddingId, passToken).catch(() => null);
    if (existing?.pinSha256) effectivePinHash = existing.pinSha256;
  }

  const record: CachedCrewManifest = {
    passToken,
    weddingId,
    cachedAt: new Date().toISOString(),
    ...(effectivePinHash ? { pinSha256: effectivePinHash } : {}),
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

export async function recordCrewSyncReceipts(
  weddingId: string,
  receipts: CrewSyncReceipt[]
): Promise<void> {
  if (receipts.length === 0) return;
  try {
    const db = await openCrewDb(weddingId);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_RECEIPTS, 'readwrite');
      const store = tx.objectStore(STORE_RECEIPTS);
      for (const r of receipts) {
        store.put(r);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try {
      const key = `weds_crew_receipts_${weddingId}`;
      const existing: CrewSyncReceipt[] = JSON.parse(window.localStorage.getItem(key) || '[]');
      const merged = [...receipts, ...existing].slice(0, 50);
      window.localStorage.setItem(key, JSON.stringify(merged));
    } catch {
      // ignore
    }
  }
}

export async function readCrewSyncReceipts(weddingId: string): Promise<CrewSyncReceipt[]> {
  try {
    const db = await openCrewDb(weddingId);
    const items = await new Promise<CrewSyncReceipt[]>((resolve, reject) => {
      const tx = db.transaction(STORE_RECEIPTS, 'readonly');
      const req = tx.objectStore(STORE_RECEIPTS).getAll();
      req.onsuccess = () => resolve((req.result as CrewSyncReceipt[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items
      .sort((a, b) => b.syncedAt.localeCompare(a.syncedAt))
      .slice(0, 50);
  } catch {
    try {
      const raw = window.localStorage.getItem(`weds_crew_receipts_${weddingId}`);
      return raw ? (JSON.parse(raw) as CrewSyncReceipt[]) : [];
    } catch {
      return [];
    }
  }
}

/**
 * DPDP Crew Vault Wipe: clears cached manifest, queued actions & sync receipts
 * from IndexedDB and localStorage immediately on 401/403 revocation or 72-hour pass expiry.
 */
export async function clearCrewVault(weddingId: string, passToken: string): Promise<void> {
  try {
    const db = await openCrewDb(weddingId);
    await new Promise<void>((resolve, reject) => {
      const stores = [STORE_MANIFEST, STORE_QUEUE, STORE_RECEIPTS].filter((s) =>
        db.objectStoreNames.contains(s)
      );
      const tx = db.transaction(stores, 'readwrite');
      if (db.objectStoreNames.contains(STORE_MANIFEST)) tx.objectStore(STORE_MANIFEST).delete(passToken);
      if (db.objectStoreNames.contains(STORE_QUEUE)) tx.objectStore(STORE_QUEUE).clear();
      if (db.objectStoreNames.contains(STORE_RECEIPTS)) tx.objectStore(STORE_RECEIPTS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore IndexedDB wipe errors
  }
  try {
    window.localStorage.removeItem(`weds_crew_manifest_${passToken}`);
    window.localStorage.removeItem(`weds_crew_queue_${weddingId}`);
    window.localStorage.removeItem(`weds_crew_receipts_${weddingId}`);
  } catch {
    // ignore
  }
}
