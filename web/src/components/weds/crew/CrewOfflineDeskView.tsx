'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  KeyRound,
  Car,
  BedDouble,
  Gift,
  Lock,
  Unlock,
  CheckCircle2,
  Camera,
  CloudUpload,
  ShieldCheck,
  ShieldAlert,
  Eye,
  X,
} from 'lucide-react';
import { weddingApiFetch, WeddingApiError, WEDDING_API_BASE } from '@/weds/lib/apiClient';
import { registerWeddingServiceWorker, useWeddingOnlineStatus } from '@/weds/lib/offlineVault';
import {
  clearCrewVault,
  CrewOfflineActionType,
  enqueueCrewAction,
  hashCrewPinClient,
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

  // Online-only audited watermarked ID viewer (disabled unless planner enables it)
  const [idModalTarget, setIdModalTarget] = useState<{
    memberId: string;
    fullName: string;
    roomNumber?: string;
  } | null>(null);
  const [idViewLoading, setIdViewLoading] = useState(false);
  const [idViewError, setIdViewError] = useState<string | null>(null);
  const [idViewReady, setIdViewReady] = useState(false);
  const [idViewRevealed, setIdViewRevealed] = useState(false);
  const idCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    registerWeddingServiceWorker();
  }, []);

  // Re-blur watermarked ID immediately whenever crew switches tabs or locks phone
  useEffect(() => {
    const onBlurOrHide = () => setIdViewRevealed(false);
    document.addEventListener('visibilitychange', onBlurOrHide);
    window.addEventListener('blur', onBlurOrHide);
    return () => {
      document.removeEventListener('visibilitychange', onBlurOrHide);
      window.removeEventListener('blur', onBlurOrHide);
    };
  }, []);

  // Auto-wipe local crew vault if active pass expires
  useEffect(() => {
    const exp = manifest?.pass?.expiresAt ? new Date(manifest.pass.expiresAt).getTime() : null;
    if (!exp || Number.isNaN(exp)) return;
    const checkExpiry = async () => {
      if (Date.now() >= exp) {
        await clearCrewVault(weddingId, passToken);
        setManifest(null);
        setUnlockedPin(null);
        setQueue([]);
        setError('This 72-hour crew pass has expired. Offline cache has been cleared.');
      }
    };
    void checkExpiry();
    const timer = window.setInterval(() => void checkExpiry(), 30000);
    return () => window.clearInterval(timer);
  }, [manifest?.pass?.expiresAt, weddingId, passToken]);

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
        const expMs = data?.pass?.expiresAt ? new Date(data.pass.expiresAt).getTime() : null;
        if (expMs && Date.now() >= expMs) {
          await clearCrewVault(String(data?.wedding?._id || slug), passToken);
          setManifest(null);
          setUnlockedPin(null);
          setError('This 72-hour crew pass has expired.');
          return;
        }
        const wid = String(data?.wedding?._id || slug);
        const pinHash = await hashCrewPinClient(passToken, usePin);
        setWeddingId(wid);
        setManifest(data);
        setUnlockedPin(usePin);
        await saveCrewManifest(wid, passToken, data, pinHash);
        await refreshQueue(wid);
      } catch (err: any) {
        // Security safeguard: NEVER fall back to IndexedDB on HTTP 401/403 (revoked/expired/wrong PIN)!
        if (err instanceof WeddingApiError && (err.status === 401 || err.status === 403)) {
          await clearCrewVault(weddingId === 'default' ? slug : weddingId, passToken);
          setManifest(null);
          setUnlockedPin(null);
          setQueue([]);
          setError(err.message || 'Invalid PIN or revoked/expired crew pass. Local cache cleared.');
          return;
        }
        // Offline / network failure fallback (strictly verifies stored SHA-256 PIN hash & 72h TTL)
        const cached = await readCrewManifest(weddingId === 'default' ? slug : weddingId, passToken);
        const cachedExp = cached?.manifest?.pass?.expiresAt
          ? new Date(cached.manifest.pass.expiresAt).getTime()
          : null;
        const candidateHash = await hashCrewPinClient(passToken, usePin);
        const pinMatchesOffline = Boolean(cached?.pinSha256 && cached.pinSha256 === candidateHash);
        if (cached?.manifest && (!cachedExp || Date.now() < cachedExp)) {
          if (!pinMatchesOffline) {
            setError('Incorrect offline PIN. Please enter the 4-digit PIN for this crew pass.');
            return;
          }
          setManifest(cached.manifest);
          setWeddingId(cached.weddingId);
          setUnlockedPin(usePin);
          await refreshQueue(cached.weddingId);
          setStatusBanner('Loaded offline checklist. Taps will sync automatically once online.');
        } else {
          if (cachedExp && Date.now() >= cachedExp) {
            await clearCrewVault(cached?.weddingId || slug, passToken);
          }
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
        if (err instanceof WeddingApiError && (err.status === 401 || err.status === 403)) {
          await clearCrewVault(wid, passToken);
          setManifest(null);
          setUnlockedPin(null);
          setQueue([]);
          setError(err.message || 'Crew pass revoked or expired. Local cache cleared.');
          return;
        }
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

  const loadWatermarkedGuestId = useCallback(
    async (target: { memberId: string; fullName: string; roomNumber?: string }) => {
      if (!unlockedPin) return;
      setIdModalTarget(target);
      setIdViewLoading(true);
      setIdViewError(null);
      setIdViewReady(false);
      setIdViewRevealed(false);

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 9000);
      let objectUrl: string | null = null;

      try {
        const res = await fetch(
          `${WEDDING_API_BASE}/crew/${encodeURIComponent(passToken)}/members/${encodeURIComponent(target.memberId)}/id-view`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-crew-pin': unlockedPin,
            },
            body: JSON.stringify({ pin: unlockedPin }),
            cache: 'no-store',
            signal: controller.signal,
          }
        );
        window.clearTimeout(timeoutId);

        if (res.status === 401 || res.status === 403) {
          const j = await res.json().catch(() => ({}));
          if (res.status === 401) {
            await clearCrewVault(weddingId, passToken);
            setManifest(null);
            setUnlockedPin(null);
            setIdModalTarget(null);
            setError(j?.error || 'Crew pass expired or revoked.');
            return;
          }
          throw new Error(j?.error || 'Watermarked ID viewing is disabled for this pass.');
        }
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j?.error || `Could not load ID (${res.status}).`);
        }

        const watermarkText =
          res.headers.get('X-Watermark-Text') ||
          `${manifest?.pass?.label || 'Hotel Desk'} · ${new Date().toLocaleTimeString('en-IN')}`;
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);

        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Could not decode ID image.'));
          el.src = objectUrl!;
        });

        const canvas = idCanvasRef.current;
        if (canvas) {
          const maxEdge = 1200;
          const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          const w = Math.max(1, Math.round((img.naturalWidth || 600) * scale));
          const h = Math.max(1, Math.round((img.naturalHeight || 400) * scale));
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, w, h);
            ctx.save();
            ctx.translate(w / 2, h / 2);
            ctx.rotate(-Math.PI / 6);
            ctx.fillStyle = 'rgba(220, 38, 38, 0.34)';
            ctx.font = `700 ${Math.max(14, Math.round(w / 28))}px ui-sans-serif, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            for (let y = -h; y <= h; y += Math.max(64, Math.round(h / 5))) {
              ctx.fillText(watermarkText, 0, y);
            }
            ctx.restore();
          }
        }
        setIdViewReady(true);
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          setIdViewError('Weak signal — preview timed out after 9 seconds. Tap Retry or collect physical ID at desk.');
        } else {
          setIdViewError(err?.message || 'Unable to load online ID preview.');
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        setIdViewLoading(false);
      }
    },
    [unlockedPin, passToken, weddingId, manifest?.pass?.label]
  );

  const closeIdViewer = () => {
    setIdViewRevealed(false);
    setIdViewReady(false);
    setIdViewError(null);
    setIdModalTarget(null);
    const canvas = idCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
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
              Unlocks your high-contrast runner checklist with automatic offline sync.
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
              className="min-h-[44px] px-3 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {queue.length > 0 ? `Sync (${queue.length})` : 'Refresh'}
            </button>

            <button
              type="button"
              onClick={async () => {
                await clearCrewVault(weddingId, passToken);
                setManifest(null);
                setUnlockedPin(null);
                setPin('');
                setQueue([]);
                setStatusBanner(null);
              }}
              aria-label="Lock desk and clear local cache"
              title="Lock Desk"
              className="min-h-[44px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lock</span>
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
              Photos and reels upload directly to your secure wedding vault and appear in Guest Moments.
            </p>
            <input
              type="text"
              value={btsCaption}
              onChange={(e) => setBtsCaption(e.target.value)}
              placeholder="Caption (e.g. Baraat entry ready!)"
              className="w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3 text-base text-white"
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
                    {String(b.status || 'scheduled').replace(/_/g, ' ')}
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

                {/* DPDP ID Status-Only Indicators (Zero ID files cached offline) */}
                {Array.isArray(r.guestIdStatus) && r.guestIdStatus.length > 0 && (
                  <div className="rounded-2xl bg-slate-950/75 border border-slate-800 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-300">
                      <span>{r.assignedHouseholdName || 'Assigned Guests'}</span>
                      <span className="tabular-nums text-emerald-300">
                        IDs: {r.idUploadedCount ?? 0}/{r.idTotalMembers ?? r.guestIdStatus.length}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {r.guestIdStatus.map((g: any) => (
                        <div
                          key={g.memberId}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-medium text-white">{g.fullName}</span>
                          <div className="flex items-center gap-2">
                            {g.hasIdDoc ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>ID Uploaded</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                                <span>ID Missing (Collect at Desk)</span>
                              </span>
                            )}
                            {Boolean(manifest.allowCrewWatermarkedIdView) &&
                              pass.role === 'hotel_desk' &&
                              g.hasIdDoc &&
                              !isOffline && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    loadWatermarkedGuestId({
                                      memberId: g.memberId,
                                      fullName: g.fullName,
                                      roomNumber: r.roomNumber,
                                    })
                                  }
                                  className="min-h-[34px] px-2.5 rounded-xl bg-slate-800 border border-slate-600 text-[11px] font-semibold text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Verify ID</span>
                                </button>
                              )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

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

      {/* Online-Only Audited Press-and-Hold Watermarked ID Verification Sheet */}
      {idModalTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Watermarked check-in ID verification"
          className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={closeIdViewer}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-slate-900 border border-slate-700 p-4 sm:p-5 space-y-4 text-white max-h-[92dvh] flex flex-col"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  Audited Online Check-In Preview
                </p>
                <h3 className="text-base font-bold">
                  {idModalTarget.fullName}
                  {idModalTarget.roomNumber ? ` · Room ${idModalTarget.roomNumber}` : ''}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Watermarked &amp; never cached offline. Hold button below to view briefly.
                </p>
              </div>
              <button
                type="button"
                onClick={closeIdViewer}
                className="min-w-[44px] min-h-[44px] rounded-full bg-slate-800 border border-slate-700 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative rounded-2xl bg-slate-950 border border-slate-800 p-3 flex items-center justify-center min-h-[220px] overflow-hidden">
              <canvas
                ref={idCanvasRef}
                className={`max-w-full max-h-[48dvh] w-auto h-auto rounded-lg select-none transition-all duration-150 ${
                  idViewReady ? (idViewRevealed ? 'blur-0 opacity-100' : 'blur-xl opacity-45') : 'hidden'
                }`}
              />
              {idViewLoading && (
                <p className="text-xs text-slate-300">Fetching audited ID preview (9s timeout)...</p>
              )}
              {idViewError && (
                <div className="text-center space-y-3 p-2">
                  <p className="text-xs text-rose-300">{idViewError}</p>
                  <button
                    type="button"
                    onClick={() => loadWatermarkedGuestId(idModalTarget)}
                    className="min-h-[44px] px-4 rounded-xl bg-slate-800 border border-slate-600 text-xs font-bold text-white cursor-pointer"
                  >
                    Retry Online Preview
                  </button>
                </div>
              )}
              {idViewReady && !idViewRevealed && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <span className="px-3.5 py-2 rounded-full bg-slate-900/90 border border-slate-600 text-xs font-bold text-white">
                    Protected — Press &amp; Hold Below to Reveal
                  </span>
                </div>
              )}
            </div>

            {idViewReady && (
              <button
                type="button"
                onPointerDown={() => setIdViewRevealed(true)}
                onPointerUp={() => setIdViewRevealed(false)}
                onPointerLeave={() => setIdViewRevealed(false)}
                onPointerCancel={() => setIdViewRevealed(false)}
                style={{ touchAction: 'none' }}
                className="w-full min-h-[50px] rounded-2xl bg-emerald-500 active:bg-emerald-400 text-slate-950 font-bold text-sm select-none cursor-pointer"
              >
                {idViewRevealed ? 'Showing Watermarked ID (Release to Hide)' : 'Press & Hold to Reveal ID'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
