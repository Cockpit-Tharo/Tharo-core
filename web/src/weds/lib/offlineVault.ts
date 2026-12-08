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
