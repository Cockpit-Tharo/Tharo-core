'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BedDouble,
  CalendarDays,
  Camera,
  Car,
  CheckCircle2,
  Clock,
  CloudUpload,
  Eye,
  Gift,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { weddingApiFetch, WeddingApiError, WEDDING_API_BASE } from '@/weds/lib/apiClient';
import { registerWeddingServiceWorker, useWeddingOnlineStatus } from '@/weds/lib/offlineVault';
import {
  clearCrewVault,
  CrewOfflineActionType,
  CrewSyncReceipt,
  enqueueCrewAction,
  hashCrewPinClient,
  QueuedCrewAction,
  readCrewManifest,
  readCrewQueue,
  readCrewSyncReceipts,
  recordCrewSyncReceipts,
  removeSyncedCrewActions,
  saveCrewManifest,
} from '@/weds/lib/crewOfflineVault';
import {
  formatBytesCompact,
  prepareMediaForUpload,
  putFileWithProgress,
} from '@/weds/lib/mediaUploadHelpers';

interface CrewOfflineDeskViewProps {
  slug: string;
  passToken: string;
}

const ROLE_LABELS: Record<string, string> = {
  airport_desk: 'Airport Desk',
  hotel_desk: 'Hotel Desk',
  ceremony_runner: 'Ceremony Runner',
  bts_uploader: 'BTS Creator',
  family_helper: 'Family Helper',
};

function formatPassExpiryCountdown(expiresAt?: string | null, nowMs = Date.now()): string {
  if (!expiresAt) return '72h Pass';
  const expMs = new Date(expiresAt).getTime();
  if (Number.isNaN(expMs)) return '72h Pass';
  const remMs = Math.max(0, expMs - nowMs);
  if (remMs <= 0) return 'Expired';
  const totalMins = Math.floor(remMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hours}h ${mins}m left`;
}

function formatUnitHeading(room: any): string {
  const unitType = String(room.unitType || 'room').toLowerCase();
  const label =
    unitType === 'villa'
      ? 'Villa'
      : unitType === 'cottage'
      ? 'Cottage'
      : unitType === 'suite'
      ? 'Suite'
      : unitType === 'tent'
      ? 'Tent'
      : 'Room';
  return `${label} ${room.roomNumber}`;
}

function formatReceiptTime(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
}

/**
 * Phase 3B 72-Hour Ground Crew PWA:
 * - Fast, high-contrast, zero-lag field UI for hotel lobbies/basements (no heavy glass blur)
 * - Clean 2-Tab Task Architecture: `Active` vs `Completed`
 * - Minimal field header: Crew name, role/scope badges (`assignedHotelNames` / `assignedBatchIds`),
 *   online/offline sync status, and live 72-hour pass expiry countdown
 * - Graceful `403 CREW_ROOM_SCOPE_FORBIDDEN` handling in watermarked ID viewer
 * - IndexedDB offline queue + receipts auto-flushing on reconnect
 */
export function CrewOfflineDeskView({ slug, passToken }: CrewOfflineDeskViewProps) {
  const isOffline = useWeddingOnlineStatus();

  const [pin, setPin] = useState('');
  const [unlockedPin, setUnlockedPin] = useState<string | null>(null);
  const [manifest, setManifest] = useState<any | null>(null);
  const [weddingId, setWeddingId] = useState<string>('default');
  const [activeTab, setActiveTab] = useState<'active' | 'completed'>('active');

  const [queue, setQueue] = useState<QueuedCrewAction[]>([]);
  const [receipts, setReceipts] = useState<CrewSyncReceipt[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // BTS uploader state (with client-side compression + progress)
  const [btsCaption, setBtsCaption] = useState('');
  const [btsUploading, setBtsUploading] = useState(false);
  const [btsProgress, setBtsProgress] = useState(0);

  // Online-only audited watermarked ID viewer
  const [idModalTarget, setIdModalTarget] = useState<{
    memberId: string;
    fullName: string;
    roomNumber?: string;
  } | null>(null);
  const [idViewLoading, setIdViewLoading] = useState(false);
  const [idViewError, setIdViewError] = useState<{ code?: string; message: string } | null>(null);
  const [idViewReady, setIdViewReady] = useState(false);
  const [idViewRevealed, setIdViewRevealed] = useState(false);
  const [idViewMimeType, setIdViewMimeType] = useState<'image/png' | 'application/pdf'>('image/png');
  const [idViewPdfUrl, setIdViewPdfUrl] = useState<string | null>(null);
  const idCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const idPdfUrlRef = useRef<string | null>(null);

  useEffect(() => {
    registerWeddingServiceWorker();
  }, []);

  // Refresh 72h expiry countdown every 30s
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Re-blur watermarked ID immediately when switching tabs or locking phone
  useEffect(() => {
    const onBlurOrHide = () => setIdViewRevealed(false);
    document.addEventListener('visibilitychange', onBlurOrHide);
    window.addEventListener('blur', onBlurOrHide);
    return () => {
      document.removeEventListener('visibilitychange', onBlurOrHide);
      window.removeEventListener('blur', onBlurOrHide);
      if (idPdfUrlRef.current) {
        URL.revokeObjectURL(idPdfUrlRef.current);
        idPdfUrlRef.current = null;
      }
    };
  }, []);

  // Auto-wipe local crew vault if active 72h pass expires
  useEffect(() => {
    const exp = manifest?.pass?.expiresAt ? new Date(manifest.pass.expiresAt).getTime() : null;
    if (!exp || Number.isNaN(exp)) return;
    if (nowTick >= exp) {
      void (async () => {
        await clearCrewVault(weddingId, passToken);
        setManifest(null);
        setUnlockedPin(null);
        setQueue([]);
        setReceipts([]);
        setError('This 72-hour crew pass has expired. Offline cache has been cleared.');
      })();
    }
  }, [manifest?.pass?.expiresAt, nowTick, weddingId, passToken]);

  const refreshLocalState = useCallback(async (wid: string) => {
    const [q, rec] = await Promise.all([readCrewQueue(wid), readCrewSyncReceipts(wid)]);
    setQueue(q);
    setReceipts(rec);
    return q;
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
        await refreshLocalState(wid);
      } catch (err: any) {
        // Security safeguard: NEVER fall back to IndexedDB on HTTP 401/403 (revoked/expired/wrong PIN)
        if (err instanceof WeddingApiError && (err.status === 401 || err.status === 403)) {
          await clearCrewVault(weddingId === 'default' ? slug : weddingId, passToken);
          setManifest(null);
          setUnlockedPin(null);
          setQueue([]);
          setReceipts([]);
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
          await refreshLocalState(cached.weddingId);
          setStatusBanner('Offline mode active — taps are stored locally and auto-sync on reconnect.');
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
    [passToken, slug, weddingId, refreshLocalState]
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

        const pendingById = new Map(pending.map((p) => [p.clientActionId, p]));
        const completedIds: string[] = [];
        const newReceipts: CrewSyncReceipt[] = [];
        const syncedNow = new Date().toISOString();
        let conflicts = 0;

        for (const r of res.results || []) {
          if (r.status === 'applied' || r.status === 'deduped' || r.status === 'conflict') {
            completedIds.push(r.clientActionId);
            if (r.status === 'conflict') conflicts += 1;
            const src = pendingById.get(r.clientActionId);
            newReceipts.push({
              clientActionId: r.clientActionId,
              actionType: src?.actionType || 'room_checked_in',
              label: src?.label || r.clientActionId,
              status: r.status === 'conflict' ? 'conflict' : 'synced',
              clientTimestamp: src?.clientTimestamp || syncedNow,
              syncedAt: syncedNow,
            });
          }
        }

        await removeSyncedCrewActions(wid, completedIds);
        await recordCrewSyncReceipts(wid, newReceipts);
        await refreshLocalState(wid);

        setStatusBanner(
          conflicts > 0
            ? `Synced ${completedIds.length - conflicts} action(s); ${conflicts} updated by another desk.`
            : `Synced ${completedIds.length} field update(s) cleanly.`
        );
        await fetchManifest(activePin);
      } catch (err: any) {
        if (err instanceof WeddingApiError && (err.status === 401 || err.status === 403)) {
          await clearCrewVault(wid, passToken);
          setManifest(null);
          setUnlockedPin(null);
          setQueue([]);
          setReceipts([]);
          setError(err.message || 'Crew pass revoked or expired. Local cache cleared.');
          return;
        }
        setStatusBanner(err?.message || 'Signal weak — updates remain queued safely on device.');
      } finally {
        setSyncing(false);
      }
    },
    [unlockedPin, weddingId, isOffline, passToken, refreshLocalState, fetchManifest]
  );

  // Automatic flush whenever device regains network connectivity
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

    // Optimistic update persisted to both React state and local IndexedDB manifest
    let nextManifestSnapshot: any = null;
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
      nextManifestSnapshot = { ...prev, batches: nextBatches, rooms: nextRooms };
      return nextManifestSnapshot;
    });

    if (nextManifestSnapshot) {
      await saveCrewManifest(weddingId, passToken, nextManifestSnapshot);
    }
    await enqueueCrewAction(weddingId, item);
    await refreshLocalState(weddingId);

    if (isOffline) {
      setStatusBanner(`Saved offline: "${label}". Auto-syncs as soon as signal returns.`);
    } else {
      await syncPendingActions();
    }
  };

  const handleBtsUpload = async (rawFile: File) => {
    if (!unlockedPin) return;
    setBtsUploading(true);
    setBtsProgress(5);
    setStatusBanner(null);
    try {
      const prepared = await prepareMediaForUpload(rawFile);
      setBtsProgress(20);

      let thumbnailKey: string | undefined;
      if (prepared.thumbnailFile) {
        const thumbSigned = await weddingApiFetch<{ storageKey: string; uploadUrl: string }>(
          `/crew/${encodeURIComponent(passToken)}/bts/upload-url`,
          {
            method: 'POST',
            body: JSON.stringify({
              pin: unlockedPin,
              fileName: prepared.thumbnailFile.name,
              mimeType: 'image/jpeg',
              fileSizeBytes: prepared.thumbnailFile.size,
            }),
          }
        );
        if (thumbSigned.uploadUrl?.startsWith('http')) {
          await putFileWithProgress(thumbSigned.uploadUrl, prepared.thumbnailFile, 'image/jpeg');
        }
        thumbnailKey = thumbSigned.storageKey;
      }

      const signed = await weddingApiFetch<{ storageKey: string; uploadUrl: string }>(
        `/crew/${encodeURIComponent(passToken)}/bts/upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            pin: unlockedPin,
            fileName: prepared.file.name,
            mimeType: prepared.mimeType,
            fileSizeBytes: prepared.file.size,
          }),
        }
      );

      if (signed.uploadUrl?.startsWith('http')) {
        await putFileWithProgress(signed.uploadUrl, prepared.file, prepared.mimeType, (pct) => {
          setBtsProgress(25 + Math.round(pct * 0.65));
        });
      }

      setBtsProgress(95);
      await weddingApiFetch(`/crew/${encodeURIComponent(passToken)}/bts/publish`, {
        method: 'POST',
        body: JSON.stringify({
          pin: unlockedPin,
          storageKey: signed.storageKey,
          ...(thumbnailKey ? { thumbnailKey } : {}),
          mimeType: prepared.mimeType,
          mediaType: prepared.mediaType === 'reel' ? 'story_video' : 'photo',
          caption: btsCaption.trim() || 'Official BTS Moment',
        }),
      });
      setBtsProgress(100);
      setBtsCaption('');
      setStatusBanner(
        `Published BTS ${prepared.mediaType === 'reel' ? 'clip' : 'photo'} (${formatBytesCompact(prepared.finalBytes)}) live to Guest Moments.`
      );
    } catch (err: any) {
      setStatusBanner(err?.message || 'BTS upload requires active network.');
    } finally {
      setBtsUploading(false);
      setBtsProgress(0);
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
      setIdViewMimeType('image/png');
      if (idPdfUrlRef.current) {
        URL.revokeObjectURL(idPdfUrlRef.current);
        idPdfUrlRef.current = null;
      }
      setIdViewPdfUrl(null);

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 9000);
      let tempImageUrl: string | null = null;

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

        if (res.status === 401) {
          const j = await res.json().catch(() => ({}));
          await clearCrewVault(weddingId, passToken);
          setManifest(null);
          setUnlockedPin(null);
          setIdModalTarget(null);
          setError(j?.error || 'Crew pass expired or revoked.');
          return;
        }

        if (res.status === 403) {
          const j = await res.json().catch(() => ({}));
          const code = String(j?.code || '');
          if (code === 'CREW_ROOM_SCOPE_FORBIDDEN') {
            setIdViewError({
              code,
              message:
                'This guest belongs to a hotel or room outside your assigned pass scope. Ask the assigned hotel desk runner or Lead Planner to verify their ID.',
            });
            return;
          }
          if (code === 'CREW_ID_VIEW_DISABLED') {
            setIdViewError({
              code,
              message: 'Watermarked ID preview is turned off by the Planner for this wedding. Collect physical ID at desk.',
            });
            return;
          }
          setIdViewError({
            code,
            message: j?.error || 'ID verification is restricted for this crew pass.',
          });
          return;
        }

        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          setIdViewError({ message: j?.error || `Could not load ID (${res.status}).` });
          return;
        }

        const respContentType = String(res.headers.get('content-type') || '').toLowerCase();
        const blob = await res.blob();

        if (respContentType.includes('application/pdf')) {
          const pdfObjectUrl = URL.createObjectURL(blob);
          idPdfUrlRef.current = pdfObjectUrl;
          setIdViewMimeType('application/pdf');
          setIdViewPdfUrl(pdfObjectUrl);
          setIdViewReady(true);
          return;
        }

        const watermarkText =
          res.headers.get('X-Watermark-Text') ||
          `${manifest?.pass?.label || 'Hotel Desk'} · ${new Date().toLocaleTimeString('en-IN')}`;
        tempImageUrl = URL.createObjectURL(blob);
        setIdViewMimeType('image/png');

        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Could not decode ID image.'));
          el.src = tempImageUrl!;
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
            if (!respContentType.includes('image/png')) {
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
        }
        setIdViewReady(true);
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          setIdViewError({
            message: 'Weak signal — timed out after 9 seconds. Tap Retry or collect physical ID at desk.',
          });
        } else {
          setIdViewError({ message: err?.message || 'Unable to load online ID preview.' });
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (tempImageUrl) URL.revokeObjectURL(tempImageUrl);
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
    if (idPdfUrlRef.current) {
      URL.revokeObjectURL(idPdfUrlRef.current);
      idPdfUrlRef.current = null;
    }
    setIdViewPdfUrl(null);
    const canvas = idCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  const pass = manifest?.pass || {};
  const wedding = manifest?.wedding || {};
  const batches: any[] = manifest?.batches || [];
  const rooms: any[] = manifest?.rooms || [];
  const ceremonies: any[] = manifest?.ceremonies || [];

  const { activeBatches, completedBatches, activeRooms, completedRooms } = useMemo(() => {
    const aBatches = batches.filter((b) => b.status !== 'dropped');
    const cBatches = batches.filter((b) => b.status === 'dropped');
    const aRooms = rooms.filter((r) => r.visibility !== 'checked_in' || !r.hamperPlaced);
    const cRooms = rooms.filter((r) => r.visibility === 'checked_in' && Boolean(r.hamperPlaced));
    return {
      activeBatches: aBatches,
      completedBatches: cBatches,
      activeRooms: aRooms,
      completedRooms: cRooms,
    };
  }, [batches, rooms]);

  const activeCount = activeBatches.length + activeRooms.length;
  const completedCount = completedBatches.length + completedRooms.length;
  const canUploadBts = pass.role === 'bts_uploader' || pass.role === 'family_helper';

  const scopeBadges = useMemo(() => {
    const badges: string[] = [];
    if (Array.isArray(pass.assignedHotelNames) && pass.assignedHotelNames.length > 0) {
      badges.push(`Hotels: ${pass.assignedHotelNames.join(', ')}`);
    }
    if (Array.isArray(pass.assignedRoomIds) && pass.assignedRoomIds.length > 0) {
      badges.push(`${pass.assignedRoomIds.length} Assigned Rooms`);
    }
    if (Array.isArray(pass.assignedBatchIds) && pass.assignedBatchIds.length > 0) {
      badges.push(`${pass.assignedBatchIds.length} Assigned Batches`);
    }
    if (badges.length === 0) {
      badges.push('All Assigned Wedding Scope');
    }
    return badges;
  }, [pass.assignedHotelNames, pass.assignedRoomIds, pass.assignedBatchIds]);

  // PIN Unlock Screen (High-Contrast, Zero Glass Blur)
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
          <div className="space-y-1.5 text-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
              <KeyRound className="w-3.5 h-3.5" />
              <span>72-Hour Ground Crew Pass</span>
            </span>
            <h1 className="text-xl font-bold pt-1">Enter Crew PIN</h1>
            <p className="text-xs text-slate-400">
              High-contrast field desk with automatic offline queue &amp; sync.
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

          {error && <p className="text-xs text-rose-400 text-center font-medium">{error}</p>}

          <button
            type="submit"
            disabled={loading || pin.length < 4}
            className="w-full min-h-[48px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Unlocking Desk...' : 'Unlock Crew Desk'}
          </button>
        </form>
      </div>
    );
  }

  const expiryText = formatPassExpiryCountdown(pass.expiresAt, nowTick);

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-slate-50 pb-12">
      {/* Fast High-Contrast Field Header (Solid Surface, Zero Heavy Blur) */}
      <header className="sticky top-0 z-30 bg-slate-900 border-b border-slate-800 px-4 py-3 space-y-2.5">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 text-[11px] font-bold uppercase tracking-wider">
                {ROLE_LABELS[pass.role] || String(pass.role || 'Crew').replace(/_/g, ' ')}
              </span>
              <span className="text-sm font-bold text-white truncate">{pass.label}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              <span className="truncate font-medium text-slate-300">
                {wedding.coupleNames?.partner1} &amp; {wedding.coupleNames?.partner2}
              </span>
              {scopeBadges.map((b) => (
                <span
                  key={b}
                  className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200 font-semibold"
                >
                  {b}
                </span>
              ))}
              <span className="inline-flex items-center gap-1 text-amber-300 font-semibold tabular-nums">
                <Clock className="w-3 h-3 shrink-0" />
                <span>{expiryText}</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1 px-2.5 min-h-[36px] rounded-xl text-xs font-bold ${
                isOffline
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
              }`}
            >
              {isOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              <span>{isOffline ? 'Offline' : 'Online'}</span>
            </span>

            <button
              type="button"
              disabled={syncing || isOffline}
              onClick={() => (queue.length > 0 ? syncPendingActions() : fetchManifest(unlockedPin!))}
              className="min-h-[44px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 tabular-nums"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{queue.length > 0 ? `Sync (${queue.length})` : 'Refresh'}</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                await clearCrewVault(weddingId, passToken);
                setManifest(null);
                setUnlockedPin(null);
                setPin('');
                setQueue([]);
                setReceipts([]);
                setStatusBanner(null);
              }}
              aria-label="Lock desk and wipe offline cache"
              className="min-h-[44px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lock</span>
            </button>
          </div>
        </div>

        {/* Clean 2-Tab Bar: Active | Completed */}
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="grid grid-cols-2 gap-1.5 w-full sm:w-auto sm:inline-grid bg-slate-950 p-1 rounded-2xl border border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('active')}
              className={`min-h-[44px] px-5 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer tabular-nums ${
                activeTab === 'active'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Active ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('completed')}
              className={`min-h-[44px] px-5 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer tabular-nums ${
                activeTab === 'completed'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Completed ({completedCount + receipts.length})
            </button>
          </div>

          {queue.length > 0 && (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/35 text-amber-200 text-xs font-bold tabular-nums">
              {queue.length} queued offline
            </span>
          )}
        </div>

        {statusBanner && (
          <div className="max-w-5xl mx-auto rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-3.5 py-2 text-xs font-semibold text-emerald-200 flex items-center justify-between gap-2">
            <span>{statusBanner}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="text-emerald-300 underline cursor-pointer shrink-0"
            >
              OK
            </button>
          </div>
        )}
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-5 space-y-6">
        {/* ====================================================================
         * TAB 1: ACTIVE FIELD TASKS
         * ================================================================== */}
        {activeTab === 'active' && (
          <div className="space-y-6">
            {/* Official BTS Uploader Lane (When Role Permits) */}
            {canUploadBts && (
              <section className="rounded-3xl bg-slate-900 border border-slate-700 p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm sm:text-base font-bold flex items-center gap-2 text-white">
                    <Camera className="w-5 h-5 text-emerald-400 shrink-0" />
                    <span>Official BTS Upload Lane</span>
                  </h2>
                  <span className="text-[11px] font-semibold text-slate-400">
                    Auto-publishes to Moments
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={btsCaption}
                    onChange={(e) => setBtsCaption(e.target.value)}
                    placeholder="Caption (e.g. Baraat entry ready!)"
                    className="flex-1 min-h-[46px] rounded-xl bg-slate-950 border border-slate-700 px-3.5 text-base text-white"
                  />
                  <label className="min-h-[46px] px-5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shrink-0">
                    <CloudUpload className="w-4 h-4 shrink-0" />
                    <span>{btsUploading ? `Uploading ${btsProgress}%` : 'Upload Photo / Reel'}</span>
                    <input
                      type="file"
                      accept="image/*,video/mp4,video/quicktime,video/webm"
                      disabled={btsUploading || isOffline}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) handleBtsUpload(f);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
                {btsUploading && (
                  <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-200"
                      style={{ width: `${btsProgress}%` }}
                    />
                  </div>
                )}
              </section>
            )}

            {/* Active Pickup Batches */}
            {activeBatches.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <Car className="w-4 h-4 text-emerald-400" />
                  <span>Active Pickups &amp; Transfers ({activeBatches.length})</span>
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {activeBatches.map((b) => {
                    const isPickedUp = b.status === 'picked_up';
                    return (
                      <article
                        key={String(b._id)}
                        className="rounded-3xl bg-slate-900 border border-slate-700 p-4 space-y-3 flex flex-col"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-base font-bold text-white">{b.batchLabel}</h3>
                            <p className="text-xs text-slate-400 tabular-nums mt-0.5">
                              {b.vehiclePlate || b.vehicleLabel || 'Vehicle TBA'} · Driver:{' '}
                              {b.driverName || 'TBA'} · Gate: {b.pickupGate || 'Main'}
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 text-amber-300 capitalize shrink-0">
                            {String(b.status || 'scheduled').replace(/_/g, ' ')}
                          </span>
                        </div>

                        <div className="rounded-2xl bg-slate-950 p-3 text-xs text-slate-200 space-y-1">
                          {(b.memberStops || []).map((s: any, idx: number) => (
                            <p key={idx}>
                              • <strong>{s.memberName || s.householdName}</strong> ({s.paxCount || 1} pax)
                            </p>
                          ))}
                        </div>

                        <div className="mt-auto grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            disabled={isPickedUp}
                            onClick={() =>
                              handleCrewTap(
                                'pickup_picked_up',
                                String(b._id),
                                b.version || 1,
                                `Picked Up: ${b.batchLabel}`
                              )
                            }
                            className={`min-h-[48px] rounded-2xl text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                              isPickedUp
                                ? 'bg-slate-800 text-emerald-400 border border-emerald-500/35 cursor-default'
                                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                            }`}
                          >
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>{isPickedUp ? 'Picked Up ✓' : 'Picked Up'}</span>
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
                              isPickedUp
                                ? 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                                : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-600'
                            }`}
                          >
                            <span>Dropped at Hotel</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Active Hotel Rooms & Check-Ins */}
            {activeRooms.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <BedDouble className="w-4 h-4 text-emerald-400" />
                  <span>Active Hotel Check-Ins &amp; Hampers ({activeRooms.length})</span>
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {activeRooms.map((r) => {
                    const isCheckedIn = r.visibility === 'checked_in';
                    const isPublished = r.visibility === 'published' || isCheckedIn;
                    return (
                      <article
                        key={String(r._id)}
                        className="rounded-3xl bg-slate-900 border border-slate-700 p-4 space-y-3 flex flex-col"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-base font-bold text-white tabular-nums">
                              {formatUnitHeading(r)}
                              {r.floor ? ` · ${r.floor}` : ''}
                            </h3>
                            <p className="text-xs text-slate-400">
                              {[r.hotelName, r.wing, r.roomType].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 text-emerald-300 capitalize shrink-0">
                            {String(r.visibility || 'assigned').replace(/_/g, ' ')}
                          </span>
                        </div>

                        {/* Guest ID Verification Status (Status-Only Offline; Online Watermarked Verify) */}
                        {Array.isArray(r.guestIdStatus) && r.guestIdStatus.length > 0 && (
                          <div className="rounded-2xl bg-slate-950 border border-slate-800 p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-200">
                              <span>{r.assignedHouseholdName || 'Assigned Family'}</span>
                              <span className="tabular-nums text-emerald-400">
                                IDs: {r.idUploadedCount ?? 0}/{r.idTotalMembers ?? r.guestIdStatus.length}
                              </span>
                            </div>
                            <div className="space-y-2">
                              {r.guestIdStatus.map((g: any) => (
                                <div
                                  key={g.memberId}
                                  className="flex flex-wrap items-center justify-between gap-2 text-xs"
                                >
                                  <span className="font-medium text-white">{g.fullName}</span>
                                  <div className="flex items-center gap-2">
                                    {g.hasIdDoc ? (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                        <span>ID Ready</span>
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300">
                                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                                        <span>Collect at Desk</span>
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
                                          className="min-h-[38px] px-3 rounded-xl bg-slate-800 border border-slate-600 text-xs font-bold text-sky-300 inline-flex items-center gap-1 cursor-pointer"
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

                        <div className="mt-auto grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                          <button
                            type="button"
                            disabled={isCheckedIn}
                            onClick={() =>
                              handleCrewTap(
                                'room_checked_in',
                                String(r._id),
                                r.version || 1,
                                `Checked In ${formatUnitHeading(r)}`
                              )
                            }
                            className={`min-h-[46px] rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                              isCheckedIn
                                ? 'bg-slate-800 text-emerald-400 border border-emerald-500/35 cursor-default'
                                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                            }`}
                          >
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>{isCheckedIn ? 'Checked In ✓' : 'Check-In'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={Boolean(r.hamperPlaced)}
                            onClick={() =>
                              handleCrewTap(
                                'hamper_placed',
                                String(r._id),
                                r.version || 1,
                                `Hamper Placed ${formatUnitHeading(r)}`
                              )
                            }
                            className={`min-h-[46px] rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                              r.hamperPlaced
                                ? 'bg-slate-800 text-amber-300 border border-amber-500/35 cursor-default'
                                : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                            }`}
                          >
                            <Gift className="w-4 h-4 shrink-0" />
                            <span>{r.hamperPlaced ? 'Hamper ✓' : 'Mark Hamper'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isPublished}
                            onClick={() =>
                              handleCrewTap(
                                'room_published',
                                String(r._id),
                                r.version || 1,
                                `Published ${formatUnitHeading(r)}`
                              )
                            }
                            className={`min-h-[46px] rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                              isPublished
                                ? 'bg-slate-800 text-slate-400 border border-slate-700 cursor-default'
                                : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-600'
                            }`}
                          >
                            <Unlock className="w-4 h-4 shrink-0" />
                            <span>{isPublished ? 'Revealed' : 'Reveal Room'}</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Ceremony Runner Schedule Cards */}
            {ceremonies.length > 0 && pass.role === 'ceremony_runner' && (
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-emerald-400" />
                  <span>Assigned Ceremonies ({ceremonies.length})</span>
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {ceremonies.map((c: any) => (
                    <article
                      key={String(c._id)}
                      className="rounded-3xl bg-slate-900 border border-slate-700 p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold text-white">{c.title}</h3>
                        {c.delayMinutes > 0 && (
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-xs font-bold tabular-nums">
                            +{c.delayMinutes}m
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300">
                        {c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName}
                      </p>
                      {c.wayfindingNote && (
                        <p className="text-xs text-slate-400">{c.wayfindingNote}</p>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            )}

            {activeCount === 0 && !canUploadBts && ceremonies.length === 0 && (
              <div className="rounded-3xl bg-slate-900 border border-slate-800 p-8 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-400" />
                <p className="text-base font-bold text-white">All Assigned Tasks Complete</p>
                <p className="text-xs text-slate-400">
                  Switch to Completed to review finished pickups, check-ins, and sync receipts.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ====================================================================
         * TAB 2: COMPLETED TASKS & OFFLINE SYNC RECEIPTS
         * ================================================================== */}
        {activeTab === 'completed' && (
          <div className="space-y-6">
            {/* Pending Offline Queue + Synced Receipts */}
            {(queue.length > 0 || receipts.length > 0) && (
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Offline Queue &amp; Sync Receipts
                </h2>
                <div className="rounded-3xl bg-slate-900 border border-slate-800 divide-y divide-slate-800 overflow-hidden">
                  {queue.map((q) => (
                    <div
                      key={q.clientActionId}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {q.label || q.actionType}
                        </p>
                        <p className="text-xs text-slate-400 tabular-nums">
                          Queued {formatReceiptTime(q.clientTimestamp)}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 text-xs font-bold shrink-0">
                        Pending Sync
                      </span>
                    </div>
                  ))}
                  {receipts.slice(0, 20).map((rec) => (
                    <div
                      key={rec.clientActionId}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-200 truncate">{rec.label}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          Synced {formatReceiptTime(rec.syncedAt)}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                          rec.status === 'conflict'
                            ? 'bg-slate-800 text-slate-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {rec.status === 'conflict' ? 'Refreshed' : 'Synced ✓'}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Completed Pickup Batches (Muted Calm State — Zero Glowing Action Buttons) */}
            {completedBatches.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <Car className="w-4 h-4 text-slate-500" />
                  <span>Completed Pickups ({completedBatches.length})</span>
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {completedBatches.map((b) => (
                    <article
                      key={String(b._id)}
                      className="rounded-2xl bg-slate-900/70 border border-slate-800 p-4 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-200 truncate">{b.batchLabel}</p>
                        <p className="text-xs text-slate-400 truncate mt-0.5">
                          {(b.memberStops || []).length} guest stop(s) · {b.driverName || 'Assigned Driver'}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-emerald-400 text-xs font-bold shrink-0">
                        Dropped ✓
                      </span>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* Completed Hotel Check-Ins (Muted Calm State) */}
            {completedRooms.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <BedDouble className="w-4 h-4 text-slate-500" />
                  <span>Completed Check-Ins ({completedRooms.length})</span>
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {completedRooms.map((r) => (
                    <article
                      key={String(r._id)}
                      className="rounded-2xl bg-slate-900/70 border border-slate-800 p-4 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-200 tabular-nums">
                          {formatUnitHeading(r)} · {r.assignedHouseholdName || r.hotelName}
                        </p>
                        <p className="text-xs text-slate-400 truncate mt-0.5">
                          {[r.hotelName, r.wing, r.floor].filter(Boolean).join(' · ')} · Hamper Done
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-emerald-400 text-xs font-bold shrink-0">
                        Checked In ✓
                      </span>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {completedCount === 0 && queue.length === 0 && receipts.length === 0 && (
              <div className="rounded-3xl bg-slate-900 border border-slate-800 p-8 text-center text-sm text-slate-400">
                Completed pickups, verified check-ins, and offline sync receipts will appear here.
              </div>
            )}
          </div>
        )}
      </main>

      {/* Online-Only Audited Press-and-Hold Watermarked ID Verification Sheet */}
      {idModalTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Watermarked check-in ID verification"
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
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
                  Watermarked &amp; never cached offline. Press and hold below to inspect.
                </p>
              </div>
              <button
                type="button"
                onClick={closeIdViewer}
                aria-label="Close ID verification"
                className="min-w-[44px] min-h-[44px] rounded-full bg-slate-800 border border-slate-700 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative rounded-2xl bg-slate-950 border border-slate-800 p-3 flex items-center justify-center min-h-[220px] overflow-hidden">
              {idViewMimeType === 'application/pdf' && idViewPdfUrl ? (
                <iframe
                  src={`${idViewPdfUrl}#toolbar=0&navpanes=0`}
                  title="Watermarked Guest ID PDF"
                  className={`w-full h-[46dvh] rounded-lg bg-white select-none transition-all duration-150 ${
                    idViewReady
                      ? idViewRevealed
                        ? 'blur-0 opacity-100'
                        : 'blur-xl opacity-45 pointer-events-none'
                      : 'hidden'
                  }`}
                />
              ) : (
                <canvas
                  ref={idCanvasRef}
                  className={`max-w-full max-h-[48dvh] w-auto h-auto rounded-lg select-none transition-all duration-150 ${
                    idViewReady ? (idViewRevealed ? 'blur-0 opacity-100' : 'blur-xl opacity-45') : 'hidden'
                  }`}
                />
              )}
              {idViewLoading && (
                <p className="text-xs text-slate-300">Fetching audited ID preview (9s timeout)...</p>
              )}
              {idViewError && (
                <div className="text-center space-y-3 p-3 max-w-sm">
                  {idViewError.code === 'CREW_ROOM_SCOPE_FORBIDDEN' ? (
                    <div className="rounded-2xl bg-amber-500/15 border border-amber-400/35 p-3.5 space-y-1 text-left">
                      <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        Outside Assigned Hotel / Room Scope
                      </p>
                      <p className="text-xs text-amber-100 leading-relaxed">
                        {idViewError.message}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-rose-300 leading-relaxed">{idViewError.message}</p>
                  )}
                  {idViewError.code !== 'CREW_ROOM_SCOPE_FORBIDDEN' &&
                    idViewError.code !== 'CREW_ID_VIEW_DISABLED' && (
                      <button
                        type="button"
                        onClick={() => loadWatermarkedGuestId(idModalTarget)}
                        className="min-h-[44px] px-4 rounded-xl bg-slate-800 border border-slate-600 text-xs font-bold text-white cursor-pointer"
                      >
                        Retry Online Preview
                      </button>
                    )}
                </div>
              )}
              {idViewReady && !idViewRevealed && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <span className="px-3.5 py-2 rounded-full bg-slate-900 border border-slate-600 text-xs font-bold text-white">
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
