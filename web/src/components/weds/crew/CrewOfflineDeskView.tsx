'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  KeyRound,
  Car,
  BedDouble,
  Gift,
  Unlock,
  CheckCircle2,
  Camera,
  CloudUpload,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { registerWeddingServiceWorker, useWeddingOnlineStatus } from '@/weds/lib/offlineVault';
import {
  CrewOfflineActionType,
  enqueueCrewAction,
  QueuedCrewAction,
  readCrewManifest,
  readCrewQueue,
  removeSyncedCrewActions,
  saveCrewManifest,
} from '@/weds/lib/crewOfflineVault';

interface CrewOfflineDeskViewProps {
  slug: string;
  passToken: string;
}

export function CrewOfflineDeskView({ slug, passToken }: CrewOfflineDeskViewProps) {
  const isOffline = useWeddingOnlineStatus();
  const [pin, setPin] = useState('');
  const [unlockedPin, setUnlockedPin] = useState<string | null>(null);
  const [manifest, setManifest] = useState<any | null>(null);
  const [weddingId, setWeddingId] = useState<string>('default');
  const [queue, setQueue] = useState<QueuedCrewAction[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // BTS uploader state
  const [btsCaption, setBtsCaption] = useState('');
  const [btsUploading, setBtsUploading] = useState(false);

  useEffect(() => {
    registerWeddingServiceWorker();
  }, []);

  const refreshQueue = useCallback(async (wid: string) => {
    const items = await readCrewQueue(wid);
    setQueue(items);
    return items;
  }, []);

  const fetchManifest = useCallback(
    async (usePin: string) => {
      setLoading(true);
      setError(null);
      try {
        const data = await weddingApiFetch(`/crew/${encodeURIComponent(passToken)}/manifest`, {
          method: 'POST',
          body: JSON.stringify({ pin: usePin }),
        });
        const wid = String(data?.wedding?._id || slug);
        setWeddingId(wid);
        setManifest(data);
        setUnlockedPin(usePin);
        await saveCrewManifest(wid, passToken, data);
        await refreshQueue(wid);
      } catch (err: any) {
        // Offline fallback from IndexedDB
        const cached = await readCrewManifest(weddingId === 'default' ? slug : weddingId, passToken);
        if (cached?.manifest) {
          setManifest(cached.manifest);
          setWeddingId(cached.weddingId);
          setUnlockedPin(usePin);
          await refreshQueue(cached.weddingId);
          setStatusBanner('Loaded offline cached checklist. Actions will sync automatically when online.');
        } else {
          setError(err?.message || 'Invalid PIN or expired 72-hour crew pass.');
        }
      } finally {
        setLoading(false);
      }
    },
    [passToken, slug, weddingId, refreshQueue]
  );

  const syncPendingActions = useCallback(
    async (explicitPin?: string, explicitWid?: string) => {
      const activePin = explicitPin || unlockedPin;
      const wid = explicitWid || weddingId;
      if (!activePin || isOffline) return;

      const pending = await readCrewQueue(wid);
      if (pending.length === 0) return;

      setSyncing(true);
      try {
        const res = await weddingApiFetch(`/crew/${encodeURIComponent(passToken)}/sync`, {
          method: 'POST',
          body: JSON.stringify({
            pin: activePin,
            actions: pending.map((p) => ({
              clientActionId: p.clientActionId,
              actionType: p.actionType,
              targetId: p.targetId,
              expectedVersion: p.expectedVersion,
              clientTimestamp: p.clientTimestamp,
            })),
          }),
        });

        const completedIds: string[] = [];
        let conflicts = 0;
        for (const r of res.results || []) {
          if (r.status === 'applied' || r.status === 'deduped') {
            completedIds.push(r.clientActionId);
          } else if (r.status === 'conflict') {
            conflicts++;
            completedIds.push(r.clientActionId);
          }
        }
        await removeSyncedCrewActions(wid, completedIds);
        await refreshQueue(wid);
        setStatusBanner(
          conflicts > 0
            ? `Synced ${completedIds.length - conflicts} actions (${conflicts} updated by another desk — refreshed).`
            : `Synced ${completedIds.length} offline checklist tap(s) cleanly!`
        );
        await fetchManifest(activePin);
      } catch (err: any) {
        setStatusBanner(err?.message || 'Still offline — queued actions remain safely stored on device.');
      } finally {
        setSyncing(false);
      }
    },
    [unlockedPin, weddingId, isOffline, passToken, refreshQueue, fetchManifest]
  );

  // Automatic replay whenever device regains network connectivity
  useEffect(() => {
    if (!isOffline && unlockedPin && queue.length > 0) {
      syncPendingActions();
    }
  }, [isOffline, unlockedPin, queue.length, syncPendingActions]);

  const handleCrewTap = async (
    actionType: CrewOfflineActionType,
    targetId: string,
    expectedVersion: number,
    label: string
  ) => {
    const clientActionId = `crew_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const item: QueuedCrewAction = {
      clientActionId,
      actionType,
      targetId,
      expectedVersion: expectedVersion || 1,
      clientTimestamp: new Date().toISOString(),
      label,
    };

    // Optimistic local UI update
    setManifest((prev: any) => {
      if (!prev) return prev;
      const nextBatches = (prev.batches || []).map((b: any) => {
        if (String(b._id) !== targetId) return b;
        if (actionType === 'pickup_picked_up') return { ...b, status: 'picked_up', version: (b.version || 1) + 1 };
        if (actionType === 'pickup_dropped') return { ...b, status: 'dropped', version: (b.version || 1) + 1 };
        return b;
      });
      const nextRooms = (prev.rooms || []).map((r: any) => {
        if (String(r._id) !== targetId) return r;
        if (actionType === 'room_checked_in') return { ...r, visibility: 'checked_in', version: (r.version || 1) + 1 };
        if (actionType === 'hamper_placed') return { ...r, hamperPlaced: true, version: (r.version || 1) + 1 };
        if (actionType === 'room_published') return { ...r, visibility: 'published', version: (r.version || 1) + 1 };
        return r;
      });
      return { ...prev, batches: nextBatches, rooms: nextRooms };
    });

    await enqueueCrewAction(weddingId, item);
    await refreshQueue(weddingId);

    if (isOffline) {
      setStatusBanner(`Saved offline: "${label}". Will auto-sync when signal returns.`);
    } else {
      await syncPendingActions();
    }
  };

  const handleBtsUpload = async (file: File) => {
    if (!unlockedPin) return;
    setBtsUploading(true);
    setStatusBanner(null);
    try {
      const signed = await weddingApiFetch(`/crew/${encodeURIComponent(passToken)}/bts/upload-url`, {
        method: 'POST',
        body: JSON.stringify({
          pin: unlockedPin,
          fileName: file.name,
          mimeType: file.type || 'image/jpeg',
        }),
      });
      if (signed.uploadUrl && signed.uploadUrl.startsWith('http')) {
        await fetch(signed.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          body: file,
        }).catch(() => {});
      }
      await weddingApiFetch(`/crew/${encodeURIComponent(passToken)}/bts/publish`, {
        method: 'POST',
        body: JSON.stringify({
          pin: unlockedPin,
          storageKey: signed.storageKey,
          mimeType: file.type || 'image/jpeg',
          mediaType: file.type.startsWith('video/') ? 'reel' : 'photo',
          caption: btsCaption.trim() || 'Official BTS Moment',
        }),
      });
      setBtsCaption('');
      setStatusBanner('Official BTS moment published live to Guest Moments!');
    } catch (err: any) {
      setStatusBanner(err?.message || 'BTS upload requires active network.');
    } finally {
      setBtsUploading(false);
    }
  };

  // PIN Unlock Screen
  if (!manifest) {
    return (
      <div className="min-h-[100dvh] bg-slate-950 text-white flex items-center justify-center p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchManifest(pin.trim());
          }}
          className="w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-700 p-6 space-y-5 shadow-2xl"
        >
          <div className="space-y-1 text-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold">
              <KeyRound className="w-3.5 h-3.5" />
              72-Hour Offline Crew Pass
            </span>
            <h1 className="text-xl font-bold pt-2">Enter Desk PIN</h1>
            <p className="text-xs text-slate-400">
              Unlocks your high-contrast runner checklist with offline IndexedDB sync.
            </p>
          </div>

          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            required
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            placeholder="••••"
            className="w-full h-14 rounded-2xl bg-slate-950 border border-slate-700 text-center text-2xl font-mono tracking-[0.45em] text-white focus:outline-none focus:border-emerald-400"
          />

          {error && <p className="text-xs text-rose-400 text-center">{error}</p>}

          <button
            type="submit"
            disabled={loading || pin.length < 4}
            className="w-full h-12 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Unlocking Desk...' : 'Unlock Crew Checklist'}
          </button>
        </form>
      </div>
    );
  }

  const pass = manifest.pass || {};
  const wedding = manifest.wedding || {};
  const batches: any[] = manifest.batches || [];
  const rooms: any[] = manifest.rooms || [];

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-slate-50 pb-12">
      {/* High-Contrast Sticky Offline/Sync Header */}
      <header className="sticky top-0 z-30 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 px-4 py-3 space-y-2">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              {String(pass.role || 'crew').replace('_', ' ')} · {pass.label}
            </p>
            <h1 className="text-sm font-bold text-white truncate">
              {wedding.coupleNames?.partner1} &amp; {wedding.coupleNames?.partner2} ({wedding.venueCity})
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                isOffline
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
              }`}
            >
              {isOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              {isOffline ? 'Offline' : 'Online'}
            </span>

            <button
              type="button"
              disabled={syncing || isOffline}
              onClick={() => (queue.length > 0 ? syncPendingActions() : fetchManifest(unlockedPin!))}
              className="h-9 px-3 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {queue.length > 0 ? `Sync (${queue.length})` : 'Refresh'}
            </button>
          </div>
        </div>

        {statusBanner && (
          <div className="max-w-2xl mx-auto rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-3 py-2 text-xs font-medium text-emerald-200">
            {statusBanner}
          </div>
        )}
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-5">
        {/* Official BTS Uploader Lane */}
        {pass.role === 'bts_uploader' && (
          <section className="rounded-3xl bg-slate-900 border border-slate-700 p-5 space-y-4">
            <h2 className="text-base font-bold flex items-center gap-2">
              <Camera className="w-5 h-5 text-emerald-400" />
              Official BTS Content Creator Upload Lane
            </h2>
            <p className="text-xs text-slate-400">
              Uploads stream directly to private R2 storage and auto-publish to Guest Moments.
            </p>
            <input
              type="text"
              value={btsCaption}
              onChange={(e) => setBtsCaption(e.target.value)}
              placeholder="Caption (e.g. Baraat entry ready!)"
              className="w-full h-11 rounded-xl bg-slate-950 border border-slate-700 px-3 text-sm text-white"
            />
            <label className="w-full min-h-[52px] rounded-2xl bg-emerald-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer">
              <CloudUpload className="w-5 h-5" />
              <span>{btsUploading ? 'Uploading...' : 'Select Photo or Reel to Publish'}</span>
              <input
                type="file"
                accept="image/*,video/*"
                disabled={btsUploading}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleBtsUpload(f);
                }}
                className="hidden"
              />
            </label>
          </section>
        )}

        {/* Airport & Rail Pickup Checklist */}
        {batches.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <Car className="w-4 h-4 text-emerald-400" />
              Pickup Batches ({batches.length})
            </h2>
            {batches.map((b) => (
              <article
                key={String(b._id)}
                className="rounded-3xl bg-slate-900 border border-slate-700 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-white">{b.batchLabel}</h3>
                    <p className="text-xs text-slate-400 tabular-nums mt-0.5">
                      {b.vehiclePlate || b.vehicleLabel} · Driver: {b.driverName || 'TBA'} · Gate:{' '}
                      {b.pickupGate || 'Main Gate'}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-800 text-emerald-300 capitalize">
                    {b.status}
                  </span>
                </div>

                <div className="rounded-2xl bg-slate-950/70 p-3 text-xs text-slate-300 space-y-1">
                  {(b.memberStops || []).map((s: any, idx: number) => (
                    <p key={idx}>
                      • <strong>{s.memberName || s.householdName}</strong> ({s.paxCount || 1} pax)
                    </p>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleCrewTap(
                        'pickup_picked_up',
                        String(b._id),
                        b.version || 1,
                        `Picked Up: ${b.batchLabel}`
                      )
                    }
                    className={`min-h-[48px] rounded-2xl text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      b.status === 'picked_up' || b.status === 'dropped'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-500 text-slate-950'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Picked Up
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleCrewTap(
                        'pickup_dropped',
                        String(b._id),
                        b.version || 1,
                        `Dropped at Hotel: ${b.batchLabel}`
                      )
                    }
                    className={`min-h-[48px] rounded-2xl text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      b.status === 'dropped'
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-800 text-white border border-slate-600'
                    }`}
                  >
                    Dropped at Hotel
                  </button>
                </div>
              </article>
            ))}
          </section>
        )}

        {/* Hotel Check-In, Hamper & Room Reveal Checklist */}
        {rooms.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <BedDouble className="w-4 h-4 text-emerald-400" />
              Hotel Rooms &amp; Hampers ({rooms.length})
            </h2>
            {rooms.map((r) => (
              <article
                key={String(r._id)}
                className="rounded-3xl bg-slate-900 border border-slate-700 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-white tabular-nums">
                      Room {r.roomNumber} · Floor {r.floor}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {r.hotelName} · {r.wing} wing · {r.roomType}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-800 text-emerald-300 capitalize">
                    {String(r.visibility || '').replace('_', ' ')}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleCrewTap(
                        'room_checked_in',
                        String(r._id),
                        r.version || 1,
                        `Checked In Room ${r.roomNumber}`
                      )
                    }
                    className={`min-h-[46px] rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      r.visibility === 'checked_in'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-500 text-slate-950'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Check-In
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleCrewTap(
                        'hamper_placed',
                        String(r._id),
                        r.version || 1,
                        `Hamper Placed Room ${r.roomNumber}`
                      )
                    }
                    className={`min-h-[46px] rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      r.hamperPlaced
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-white border border-slate-600'
                    }`}
                  >
                    <Gift className="w-4 h-4" />
                    {r.hamperPlaced ? 'Hamper Done' : 'Mark Hamper'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleCrewTap(
                        'room_published',
                        String(r._id),
                        r.version || 1,
                        `Published Room ${r.roomNumber}`
                      )
                    }
                    className="min-h-[46px] rounded-2xl bg-slate-800 text-white border border-slate-600 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Unlock className="w-4 h-4" />
                    Publish Room
                  </button>
                </div>
              </article>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
