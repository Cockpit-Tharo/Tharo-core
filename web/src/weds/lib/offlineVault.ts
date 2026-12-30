'use client';

import { useEffect, useState } from 'react';

const STORE_NAME = 'guest_pass';

function openWeddingDb(weddingId: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const dbName = `weds_offline_${weddingId}`;
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export interface OfflineGuestPassSnapshot {
  savedAt: string;
  weddingId: string;
  slug: string;
  payload: any;
}

/**
 * Persists timetable, venues, dress codes, family roster, familyInviteCode,
 * published room, and pickup driver inside IndexedDB namespaced strictly as `weds_offline_<weddingId>`.
 */
export async function saveOfflineGuestPass(weddingId: string, slug: string, payload: any): Promise<void> {
  if (!weddingId) return;
  try {
    const db = await openWeddingDb(weddingId);
    const snapshot: OfflineGuestPassSnapshot = {
      savedAt: new Date().toISOString(),
      weddingId,
      slug,
      payload,
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(snapshot, 'latest');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Gracefully ignore in private browsing modes with strict storage quotas
  }
}

export async function readOfflineGuestPass(weddingId: string): Promise<OfflineGuestPassSnapshot | null> {
  if (!weddingId) return null;
  try {
    const db = await openWeddingDb(weddingId);
    const result = await new Promise<OfflineGuestPassSnapshot | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get('latest');
      req.onsuccess = () => resolve((req.result as OfflineGuestPassSnapshot) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function clearOfflineGuestPass(weddingId?: string): Promise<void> {
  if (!weddingId) return;
  try {
    const db = await openWeddingDb(weddingId);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete('latest');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore storage errors
  }
}

/**
 * Thoroughly purges client-side offline caches on Host / Guest sign-out:
 * - Deletes `weds_offline_<weddingId>` IndexedDB store (or all `weds_offline_*` databases if supported)
 * - Removes `tharo-weds-*` Service Worker CacheStorage entries
 * - Clears Wedding draft/token keys in `sessionStorage`
 */
export async function purgeAllWeddingClientCaches(weddingId?: string): Promise<void> {
  if (typeof window === 'undefined') return;
  if (weddingId) {
    await clearOfflineGuestPass(weddingId);
    try {
      indexedDB?.deleteDatabase?.(`weds_offline_${weddingId}`);
    } catch {
      // ignore IndexedDB delete errors
    }
  } else if (typeof indexedDB !== 'undefined' && typeof (indexedDB as any).databases === 'function') {
    try {
      const dbs: Array<{ name?: string }> = await (indexedDB as any).databases();
      for (const db of dbs || []) {
        if (db?.name?.startsWith('weds_offline_')) {
          indexedDB.deleteDatabase(db.name);
        }
      }
    } catch {
      // ignore browsers without indexedDB.databases()
    }
  }

  try {
    if ('caches' in window) {
      const cacheKeys = await caches.keys();
      await Promise.all(
        cacheKeys.filter((k) => k.startsWith('tharo-weds-')).map((k) => caches.delete(k))
      );
    }
  } catch {
    // ignore CacheStorage errors
  }

  try {
    if (window.sessionStorage) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i += 1) {
        const key = window.sessionStorage.key(i);
        if (key && key.startsWith('wed_')) keysToRemove.push(key);
      }
      keysToRemove.forEach((k) => window.sessionStorage.removeItem(k));
    }
  } catch {
    // ignore sessionStorage errors
  }
}

export function useWeddingOnlineStatus() {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOffline(!navigator.onLine);
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  return isOffline;
}

export function registerWeddingServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/weds-sw.js', { scope: '/' }).catch(() => {});
}
