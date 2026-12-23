'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BedDouble,
  CalendarDays,
  Camera,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudUpload,
  Eye,
  FileText,
  Gift,
  KeyRound,
  Lock,
  Phone,
  PlaneLanding,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  Users,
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
  const [mainTab, setMainTab] = useState<'tasks' | 'arrivals' | 'schedule' | 'team'>('tasks');
  const [activeTab, setActiveTab] = useState<'active' | 'completed'>('active');
  const [taskSearch, setTaskSearch] = useState('');
  const [availability, setAvailability] = useState<'free' | 'busy' | 'break'>('free');
  const [conflictAlert, setConflictAlert] = useState<string | null>(null);
  const [gateCodeInput, setGateCodeInput] = useState('');
  const [gateResult, setGateResult] = useState<any | null>(null);
  const [gateBusy, setGateBusy] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [sseState, setSseState] = useState<'live' | 'reconnecting' | 'offline'>('offline');
  const [hasOfflineOtpVault, setHasOfflineOtpVault] = useState(false);
  const scannerVideoRef = useRef<HTMLVideoElement | null>(null);
  const scannerStreamRef = useRef<MediaStream | null>(null);
  const scannerRafRef = useRef<number | null>(null);
  const syncInFlightRef = useRef(false);
  const otpCheckedRef = useRef(false);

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
  const [idPdfPage, setIdPdfPage] = useState(1);
  const [idPdfNumPages, setIdPdfNumPages] = useState(1);
  const idCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const idPdfUrlRef = useRef<string | null>(null);
  const idPdfDocRef = useRef<any | null>(null);

  // Watermarked Travel Ticket Viewer Modal state (online-only, role- & scope-enforced)
  const [ticketModalTarget, setTicketModalTarget] = useState<{
    householdId: string;
    householdName: string;
    memberName?: string;
    tickets: Array<{
      ticketId: string;
      householdId?: string;
      label?: string;
      fileName?: string;
      legType?: string;
      mimeType?: string;
    }>;
  } | null>(null);
  const [activeTicketIndex, setActiveTicketIndex] = useState(0);
  const [ticketLoading, setTicketLoading] = useState(false);
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [ticketPdfPage, setTicketPdfPage] = useState(1);
  const [ticketPdfNumPages, setTicketPdfNumPages] = useState(1);
  const [ticketFallbackUrl, setTicketFallbackUrl] = useState<string | null>(null);
  const ticketCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ticketPdfDocRef = useRef<any | null>(null);
  const ticketFallbackUrlRef = useRef<string | null>(null);

  const [driverWaitingTarget, setDriverWaitingTarget] = useState<{
    householdId: string;
    householdName: string;
    memberName?: string;
    driverName: string;
    vehicleLabel: string;
    driverPhoneE164: string;
    gateNote: string;
  } | null>(null);
  const [driverWaitingBusy, setDriverWaitingBusy] = useState(false);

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
        await clearCrewVault(passToken, passToken);
        setManifest(null);
        setUnlockedPin(null);
        setQueue([]);
        setReceipts([]);
        setError('This 72-hour crew pass has expired. Offline cache has been cleared.');
      })();
    }
  }, [manifest?.pass?.expiresAt, nowTick, passToken]);

  const refreshLocalState = useCallback(async () => {
    const [q, rec] = await Promise.all([readCrewQueue(passToken), readCrewSyncReceipts(passToken)]);
    setQueue(q);
    setReceipts(rec);
    return q;
  }, [passToken]);

  const effectivePinHeader = useCallback(
    (rawPin?: string | null) => {
      const val = rawPin ?? unlockedPin ?? '';
      return val === '__OTP__' ? '' : val;
    },
    [unlockedPin]
  );

  const fetchManifest = useCallback(
    async (usePin: string, opts?: { silent?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      setError(null);
      const wirePin = usePin === '__OTP__' ? '' : usePin;
      try {
        const data = await weddingApiFetch(`/crew/${encodeURIComponent(passToken)}/manifest`, {
          method: 'POST',
          body: JSON.stringify({ pin: wirePin }),
        });
        const expMs = data?.pass?.expiresAt ? new Date(data.pass.expiresAt).getTime() : null;
        if (expMs && Date.now() >= expMs) {
          await clearCrewVault(passToken, passToken);
          setManifest(null);
          setUnlockedPin(null);
          setError('This 72-hour crew pass has expired.');
          return;
        }
        const wid = String(data?.wedding?._id || slug);
        const resolvedPinMarker = data?.pass?.authMode === 'otp_session' ? '__OTP__' : usePin;
        const pinHash = await hashCrewPinClient(passToken, resolvedPinMarker);
        setWeddingId(wid);
        setManifest(data);
        setAvailability(data?.pass?.availabilityStatus || 'free');
        setUnlockedPin(resolvedPinMarker);
        setHasOfflineOtpVault(resolvedPinMarker === '__OTP__');
        await saveCrewManifest(passToken, passToken, data, pinHash);
        await refreshLocalState();
      } catch (err: any) {
        if (opts?.silent) return;
        // Security safeguard: NEVER fall back to IndexedDB on HTTP 401/403 (revoked/expired/wrong PIN)
        if (err instanceof WeddingApiError && (err.status === 401 || err.status === 403)) {
          await clearCrewVault(passToken, passToken);
          setManifest(null);
          setUnlockedPin(null);
          setHasOfflineOtpVault(false);
          setQueue([]);
          setReceipts([]);
          setError(err.message || 'Invalid PIN or revoked/expired crew pass. Local cache cleared.');
          return;
        }
        // Offline / network failure fallback (keyed strictly by passToken)
        const cached = await readCrewManifest(passToken, passToken);
        const cachedExp = cached?.manifest?.pass?.expiresAt
          ? new Date(cached.manifest.pass.expiresAt).getTime()
          : null;
        const candidateHash = await hashCrewPinClient(passToken, usePin);
        const otpHash = await hashCrewPinClient(passToken, '__OTP__');
        const pinMatchesOffline = Boolean(
          cached?.pinSha256 &&
            (cached.pinSha256 === candidateHash ||
              (usePin === '__OTP__' &&
                (cached.pinSha256 === otpHash || cached.manifest?.pass?.authMode === 'otp_session')))
        );
        if (cached?.manifest && (!cachedExp || Date.now() < cachedExp)) {
          if (!pinMatchesOffline) {
            setError('Incorrect offline PIN. Please enter the 4-digit PIN for this crew pass.');
            return;
          }
          setManifest(cached.manifest);
          setWeddingId(cached.weddingId || String(cached.manifest?.wedding?._id || slug));
          setAvailability(cached.manifest?.pass?.availabilityStatus || 'free');
          setUnlockedPin(usePin);
          await refreshLocalState();
          setStatusBanner('Offline mode active — taps are stored locally and auto-sync on reconnect.');
        } else {
          if (cachedExp && Date.now() >= cachedExp) {
            await clearCrewVault(passToken, passToken);
            setHasOfflineOtpVault(false);
          }
          setError(err?.message || 'Invalid PIN or expired 72-hour crew pass.');
        }
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [passToken, slug, refreshLocalState]
  );

  const handleUnlockOfflineOtp = useCallback(async () => {
    const cached = await readCrewManifest(passToken, passToken);
    const cachedExp = cached?.manifest?.pass?.expiresAt
      ? new Date(cached.manifest.pass.expiresAt).getTime()
      : null;
    if (!cached?.manifest || (cachedExp && Date.now() >= cachedExp)) {
      if (cachedExp && Date.now() >= cachedExp) {
        await clearCrewVault(passToken, passToken);
      }
      setHasOfflineOtpVault(false);
      setError('No active cached OTP session found on this device. Please connect briefly to sign in.');
      return;
    }
    const otpHash = await hashCrewPinClient(passToken, '__OTP__');
    const isOtpSession =
      cached.pinSha256 === otpHash || cached.manifest?.pass?.authMode === 'otp_session';
    if (!isOtpSession) {
      setError('This pass requires its 4-digit Crew PIN to unlock offline.');
      return;
    }
    setManifest(cached.manifest);
    setWeddingId(cached.weddingId || String(cached.manifest?.wedding?._id || slug));
    setAvailability(cached.manifest?.pass?.availabilityStatus || 'free');
    setUnlockedPin('__OTP__');
    await refreshLocalState();
    setStatusBanner('Offline OTP cache unlocked — updates sync automatically on reconnect.');
  }, [passToken, slug, refreshLocalState]);

  // Silent OTP cookie auto-unlock online, or cached OTP resume offline when unexpired
  useEffect(() => {
    if (otpCheckedRef.current || manifest) return;
    otpCheckedRef.current = true;
    void (async () => {
      const cached = await readCrewManifest(passToken, passToken);
      const cachedExp = cached?.manifest?.pass?.expiresAt
        ? new Date(cached.manifest.pass.expiresAt).getTime()
        : null;
      const otpHash = await hashCrewPinClient(passToken, '__OTP__');
      const validOtpCache = Boolean(
        cached?.manifest &&
          (!cachedExp || Date.now() < cachedExp) &&
          (cached.pinSha256 === otpHash || cached.manifest?.pass?.authMode === 'otp_session')
      );
      setHasOfflineOtpVault(validOtpCache);
      if (isOffline) {
        if (validOtpCache) {
          await handleUnlockOfflineOtp();
        }
        return;
      }
      await fetchManifest('', { silent: true });
    })();
  }, [fetchManifest, handleUnlockOfflineOtp, isOffline, manifest, passToken]);

  const syncPendingActions = useCallback(
    async (explicitPin?: string) => {
      const activePin = explicitPin || unlockedPin;
      if (!activePin || isOffline || syncInFlightRef.current) return;

      const pending = await readCrewQueue(passToken);
      if (pending.length === 0) return;

      syncInFlightRef.current = true;
      setSyncing(true);
      try {
        const res = await weddingApiFetch(`/crew/${encodeURIComponent(passToken)}/sync`, {
          method: 'POST',
          body: JSON.stringify({
            pin: effectivePinHeader(activePin),
            actions: pending.map((p) => ({
              clientActionId: p.clientActionId,
              actionType: p.actionType,
              targetId: p.targetId,
              expectedVersion: p.expectedVersion,
              clientTimestamp: p.clientTimestamp,
              ...(p.driverName ? { driverName: p.driverName } : {}),
              ...(p.vehicleLabel ? { vehicleLabel: p.vehicleLabel } : {}),
              ...(p.driverPhoneE164 ? { driverPhoneE164: p.driverPhoneE164 } : {}),
              ...(p.gateNote ? { gateNote: p.gateNote } : {}),
            })),
          }),
        });

        const pendingById = new Map(pending.map((p) => [p.clientActionId, p]));
        const completedIds: string[] = [];
        const newReceipts: CrewSyncReceipt[] = [];
        const syncedNow = new Date().toISOString();
        let conflicts = 0;
        let rejected = 0;

        for (const r of res.results || []) {
          if (
            r.status === 'applied' ||
            r.status === 'deduped' ||
            r.status === 'conflict' ||
            r.status === 'forbidden' ||
            r.status === 'not_found'
          ) {
            completedIds.push(r.clientActionId);
            if (r.status === 'conflict') conflicts += 1;
            if (r.status === 'forbidden' || r.status === 'not_found') rejected += 1;
            const src = pendingById.get(r.clientActionId);
            newReceipts.push({
              clientActionId: r.clientActionId,
              actionType: src?.actionType || 'room_checked_in',
              label:
                r.status === 'forbidden'
                  ? `Blocked (outside scope): ${src?.label || r.clientActionId}`
                  : r.status === 'not_found'
                  ? `Removed on server: ${src?.label || r.clientActionId}`
                  : src?.label || r.clientActionId,
              status: r.status === 'applied' || r.status === 'deduped' ? 'synced' : 'conflict',
              clientTimestamp: src?.clientTimestamp || syncedNow,
              syncedAt: syncedNow,
            });
          }
        }

        await removeSyncedCrewActions(passToken, completedIds);
        await recordCrewSyncReceipts(passToken, newReceipts);
        await refreshLocalState();

        if (conflicts > 0 || rejected > 0) {
          setConflictAlert(
            `Sync alert: ${conflicts} conflict(s) updated by another desk${rejected > 0 ? `, ${rejected} action(s) outside scope/removed` : ''}. Tap Refresh Desk to inspect latest state.`
          );
        }
        setStatusBanner(
          conflicts > 0 || rejected > 0
            ? `Synced ${completedIds.length - conflicts - rejected} action(s); review sync alert above.`
            : `Synced ${completedIds.length} field update(s) cleanly.`
        );
        await fetchManifest(activePin, { silent: true });
      } catch (err: any) {
        if (err instanceof WeddingApiError && (err.status === 401 || err.status === 403)) {
          await clearCrewVault(passToken, passToken);
          setManifest(null);
          setUnlockedPin(null);
          setQueue([]);
          setReceipts([]);
          setError(err.message || 'Crew pass revoked or expired. Local cache cleared.');
          return;
        }
        setStatusBanner(err?.message || 'Signal weak — updates remain queued safely on device.');
      } finally {
        syncInFlightRef.current = false;
        setSyncing(false);
      }
    },
    [unlockedPin, isOffline, passToken, effectivePinHeader, refreshLocalState, fetchManifest]
  );

  // Live Crew SSE (`:crew`) + 30s fallback poll when unlocked and online
  useEffect(() => {
    if (!unlockedPin || isOffline) {
      setSseState('offline');
      return;
    }
    const wirePin = effectivePinHeader(unlockedPin);
    const qs = wirePin ? `?pin=${encodeURIComponent(wirePin)}` : '';
    let es: EventSource | null = null;
    try {
      if (typeof EventSource !== 'undefined') {
        setSseState('reconnecting');
        es = new EventSource(`${WEDDING_API_BASE}/crew/${encodeURIComponent(passToken)}/events/stream${qs}`, {
          withCredentials: true,
        });
        es.onopen = () => setSseState('live');
        es.onerror = () => setSseState('reconnecting');
        const refresh = () => void fetchManifest(unlockedPin, { silent: true });
        es.addEventListener('ceremony.status_changed', refresh);
        es.addEventListener('pickup.updated', refresh);
        es.addEventListener('room.updated', refresh);
        es.addEventListener('room.published', refresh);
        es.addEventListener('crew.availability_changed', refresh);
        es.addEventListener('crew.gate_checkin', refresh);
      } else {
        setSseState('reconnecting');
      }
    } catch {
      setSseState('reconnecting');
    }
    const pollId = window.setInterval(() => {
      void fetchManifest(unlockedPin, { silent: true });
    }, 30_000);
    return () => {
      es?.close();
      setSseState('offline');
      window.clearInterval(pollId);
    };
  }, [unlockedPin, isOffline, passToken, effectivePinHeader, fetchManifest]);

  // Automatic flush whenever device regains network connectivity
  useEffect(() => {
    if (!isOffline && unlockedPin && queue.length > 0) {
      void syncPendingActions();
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

    // Compute updated manifest synchronously BEFORE setManifest & saveCrewManifest (fixes React 18 batch race)
    if (manifest) {
      const nextBatches = (manifest.batches || []).map((b: any) => {
        if (String(b._id) !== targetId) return b;
        if (actionType === 'pickup_picked_up') return { ...b, status: 'picked_up', version: (b.version || 1) + 1 };
        if (actionType === 'pickup_dropped') return { ...b, status: 'dropped', version: (b.version || 1) + 1 };
        return b;
      });
      const nextRooms = (manifest.rooms || []).map((r: any) => {
        if (String(r._id) !== targetId) return r;
        if (actionType === 'room_checked_in') return { ...r, visibility: 'checked_in', version: (r.version || 1) + 1 };
        if (actionType === 'hamper_placed') return { ...r, hamperPlaced: true, version: (r.version || 1) + 1 };
        if (actionType === 'room_published') return { ...r, visibility: 'published', version: (r.version || 1) + 1 };
        return r;
      });
      const nextManifestSnapshot = { ...manifest, batches: nextBatches, rooms: nextRooms };
      setManifest(nextManifestSnapshot);
      await saveCrewManifest(passToken, passToken, nextManifestSnapshot);
    }
    await enqueueCrewAction(passToken, item);
    await refreshLocalState();

    if (isOffline) {
      setStatusBanner(`Saved offline: "${label}". Auto-syncs as soon as signal returns.`);
    } else {
      await syncPendingActions();
    }
  };

  const handleConfirmDriverWaiting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driverWaitingTarget?.householdId) return;
    const target = driverWaitingTarget;
    const clientActionId = `drv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const queueLabel = `Driver Waiting Ping — ${target.householdName}`;
    setDriverWaitingBusy(true);
    try {
      if (!isOffline) {
        try {
          const out = await weddingApiFetch<{
            queued?: boolean;
            deduped?: boolean;
            recipientCount?: number;
          }>(
            `/crew/${encodeURIComponent(passToken)}/arrivals/${encodeURIComponent(target.householdId)}/driver-waiting`,
            {
              method: 'POST',
              body: JSON.stringify({
                pin: effectivePinHeader(unlockedPin),
                clientActionId,
                driverName: target.driverName.trim() || undefined,
                vehicleLabel: target.vehicleLabel.trim() || undefined,
                driverPhoneE164: target.driverPhoneE164.trim() || undefined,
                gateNote: target.gateNote.trim() || undefined,
              }),
            }
          );
          setDriverWaitingTarget(null);
          setStatusBanner(
            out?.deduped
              ? `Driver alert already sent for ${target.householdName}.`
              : `Driver Waiting WhatsApp alert queued for ${target.householdName} (${out?.recipientCount || 1} phone${(out?.recipientCount || 1) === 1 ? '' : 's'}).`
          );
          return;
        } catch (err: any) {
          if (err instanceof WeddingApiError && (err.status === 401 || err.status === 403 || err.status === 404)) {
            setError(err.message);
            setDriverWaitingTarget(null);
            return;
          }
          // Network or transient error -> fall back to offline IndexedDB queue
        }
      }

      await enqueueCrewAction(passToken, {
        clientActionId,
        actionType: 'driver_waiting_ping',
        targetId: target.householdId,
        expectedVersion: 1,
        clientTimestamp: new Date().toISOString(),
        label: queueLabel,
        driverName: target.driverName.trim() || undefined,
        vehicleLabel: target.vehicleLabel.trim() || undefined,
        driverPhoneE164: target.driverPhoneE164.trim() || undefined,
        gateNote: target.gateNote.trim() || undefined,
      });
      await refreshLocalState();
      setDriverWaitingTarget(null);
      setStatusBanner(
        `Saved offline: "Driver Waiting" alert for ${target.householdName}. Will send automatically when online.`
      );
    } finally {
      setDriverWaitingBusy(false);
    }
  };

  const handleAvailabilityChange = async (next: 'free' | 'busy' | 'break') => {
    setAvailability(next);
    if (isOffline) return;
    try {
      await weddingApiFetch(`/crew/${encodeURIComponent(passToken)}/availability`, {
        method: 'PATCH',
        body: JSON.stringify({ pin: effectivePinHeader(unlockedPin), availabilityStatus: next }),
      });
      setStatusBanner(`Status updated to ${next.toUpperCase()}.`);
    } catch {
      // non-blocking
    }
  };

  const stopQrScanner = useCallback(() => {
    if (scannerRafRef.current !== null) {
      window.cancelAnimationFrame(scannerRafRef.current);
      scannerRafRef.current = null;
    }
    if (scannerStreamRef.current) {
      for (const track of scannerStreamRef.current.getTracks()) {
        track.stop();
      }
      scannerStreamRef.current = null;
    }
    if (scannerVideoRef.current) {
      scannerVideoRef.current.srcObject = null;
    }
    setScannerOpen(false);
  }, []);

  useEffect(() => {
    if (isOffline || mainTab !== 'tasks' || activeTab !== 'active') {
      stopQrScanner();
    }
  }, [isOffline, mainTab, activeTab, stopQrScanner]);

  useEffect(() => {
    return () => stopQrScanner();
  }, [stopQrScanner]);

  const handleVerifyGateCode = async (e?: React.FormEvent, overrideCode?: string) => {
    e?.preventDefault();
    const code = (overrideCode ?? gateCodeInput).trim();
    if (!code) return;
    setGateBusy(true);
    setGateResult(null);
    try {
      const res = await weddingApiFetch(`/crew/${encodeURIComponent(passToken)}/gate-verify`, {
        method: 'POST',
        body: JSON.stringify({ pin: effectivePinHeader(unlockedPin), code }),
      });
      setGateResult(res);
    } catch (err: any) {
      setGateResult({ valid: false, error: err?.message || 'Pass not found for this wedding.' });
    } finally {
      setGateBusy(false);
    }
  };

  const handleStartQrScanner = async () => {
    if (scannerOpen) {
      stopQrScanner();
      return;
    }
    setScannerError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setScannerError('Camera access is not available here — enter the family code manually below.');
      return;
    }
    const BarcodeDetectorCtor = (window as any).BarcodeDetector;
    if (typeof BarcodeDetectorCtor !== 'function') {
      setScannerError('Live QR scanning is not supported on this browser — enter the family code manually below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      scannerStreamRef.current = stream;
      setScannerOpen(true);

      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
      let detecting = false;

      window.setTimeout(() => {
        const video = scannerVideoRef.current;
        if (!video || !scannerStreamRef.current) return;
        video.srcObject = stream;
        void video.play().catch(() => null);

        const scanFrame = async () => {
          if (!scannerStreamRef.current || !scannerVideoRef.current) return;
          if (video.readyState >= 2 && !detecting) {
            detecting = true;
            try {
              const codes = await detector.detect(video);
              const raw = String(codes?.[0]?.rawValue || '').trim();
              if (raw) {
                stopQrScanner();
                setGateCodeInput(raw);
                void handleVerifyGateCode(undefined, raw);
                return;
              }
            } catch {
              // ignore transient frame read errors
            } finally {
              detecting = false;
            }
          }
          scannerRafRef.current = window.requestAnimationFrame(() => void scanFrame());
        };
        scannerRafRef.current = window.requestAnimationFrame(() => void scanFrame());
      }, 60);
    } catch {
      stopQrScanner();
      setScannerError('Could not open camera (permission denied or unavailable). Enter the family code below.');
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
              pin: effectivePinHeader(unlockedPin),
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
            pin: effectivePinHeader(unlockedPin),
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
          pin: effectivePinHeader(unlockedPin),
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
      setIdPdfPage(1);
      setIdPdfNumPages(1);
      idPdfDocRef.current = null;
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
              'x-crew-pin': effectivePinHeader(unlockedPin),
            },
            credentials: 'include',
            body: JSON.stringify({ pin: effectivePinHeader(unlockedPin) }),
            cache: 'no-store',
            signal: controller.signal,
          }
        );
        window.clearTimeout(timeoutId);

        if (res.status === 401) {
          const j = await res.json().catch(() => ({}));
          await clearCrewVault(passToken, passToken);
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
          try {
            const pdfjsLib: any = await import('pdfjs-dist');
            pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
            const arrayBuf = await blob.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: arrayBuf }).promise;
            idPdfDocRef.current = pdf;
            setIdPdfNumPages(Math.max(1, Number(pdf.numPages || 1)));
            setIdPdfPage(1);
            const page = await pdf.getPage(1);
            const vp = page.getViewport({ scale: 1.5 });
            const canvas = idCanvasRef.current;
            if (canvas) {
              canvas.width = vp.width;
              canvas.height = vp.height;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                await page.render({ canvasContext: ctx, viewport: vp }).promise;
                setIdViewMimeType('image/png');
                setIdViewReady(true);
                return;
              }
            }
          } catch {
            // Fall through to object URL iframe preview
          }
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

  const renderPdfPageToCanvas = useCallback(
    async (
      pdfDoc: any,
      pageNum: number,
      canvas: HTMLCanvasElement | null
    ): Promise<boolean> => {
      if (!pdfDoc || !canvas) return false;
      const clamped = Math.max(1, Math.min(pageNum, Number(pdfDoc.numPages || 1)));
      const page = await pdfDoc.getPage(clamped);
      const vp = page.getViewport({ scale: 1.5 });
      canvas.width = vp.width;
      canvas.height = vp.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      return true;
    },
    []
  );

  const handleChangeIdPdfPage = useCallback(
    async (nextPage: number) => {
      if (!idPdfDocRef.current) return;
      const maxPages = Math.max(1, Number(idPdfDocRef.current.numPages || 1));
      const clamped = Math.max(1, Math.min(nextPage, maxPages));
      setIdPdfPage(clamped);
      await renderPdfPageToCanvas(idPdfDocRef.current, clamped, idCanvasRef.current).catch(() => null);
    },
    [renderPdfPageToCanvas]
  );

  const loadWatermarkedTicket = useCallback(
    async (householdId: string, ticketId: string) => {
      setTicketLoading(true);
      setTicketError(null);
      setTicketPdfPage(1);
      setTicketPdfNumPages(1);
      ticketPdfDocRef.current = null;
      if (ticketFallbackUrlRef.current) {
        URL.revokeObjectURL(ticketFallbackUrlRef.current);
        ticketFallbackUrlRef.current = null;
      }
      setTicketFallbackUrl(null);
      const canvas = ticketCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 10000);
      let tempImgUrl: string | null = null;
      try {
        const headers: Record<string, string> = {};
        const pinHeader = effectivePinHeader(unlockedPin);
        if (pinHeader) headers['x-crew-pin'] = pinHeader;
        const res = await fetch(
          `${WEDDING_API_BASE}/crew/${encodeURIComponent(passToken)}/guests/${encodeURIComponent(householdId)}/tickets/${encodeURIComponent(ticketId)}/preview`,
          {
            method: 'GET',
            headers,
            credentials: 'include',
            cache: 'no-store',
            signal: controller.signal,
          }
        );
        window.clearTimeout(timeoutId);
        if (res.status === 401) {
          const j = await res.json().catch(() => ({}));
          await clearCrewVault(passToken, passToken);
          setManifest(null);
          setUnlockedPin(null);
          setTicketModalTarget(null);
          setError(j?.error || 'Crew pass expired or revoked.');
          return;
        }
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          setTicketError(j?.error || `Could not load watermarked ticket (${res.status}).`);
          return;
        }
        const ct = String(res.headers.get('content-type') || '').toLowerCase();
        const blob = await res.blob();
        if (ct.includes('application/pdf')) {
          try {
            const pdfjsLib: any = await import('pdfjs-dist');
            pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
            const buf = await blob.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
            ticketPdfDocRef.current = pdf;
            const totalPages = Math.max(1, Number(pdf.numPages || 1));
            setTicketPdfNumPages(totalPages);
            setTicketPdfPage(1);
            const ok = await renderPdfPageToCanvas(pdf, 1, ticketCanvasRef.current);
            if (ok) return;
          } catch {
            // Fall through to object URL iframe preview
          }
          const pdfObjUrl = URL.createObjectURL(blob);
          ticketFallbackUrlRef.current = pdfObjUrl;
          setTicketFallbackUrl(pdfObjUrl);
          return;
        }

        tempImgUrl = URL.createObjectURL(blob);
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Unable to render ticket image preview.'));
          el.src = tempImgUrl!;
        });
        const c = ticketCanvasRef.current;
        if (c) {
          const maxEdge = 1200;
          const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          const w = Math.max(1, Math.round((img.naturalWidth || 600) * scale));
          const h = Math.max(1, Math.round((img.naturalHeight || 400) * scale));
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          ctx?.drawImage(img, 0, 0, w, h);
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          setTicketError('Weak signal — ticket preview timed out. Tap Retry when signal improves.');
        } else {
          setTicketError(err?.message || 'Unable to load ticket preview.');
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (tempImgUrl) URL.revokeObjectURL(tempImgUrl);
        setTicketLoading(false);
      }
    },
    [passToken, unlockedPin, renderPdfPageToCanvas]
  );

  const openTicketModal = (target: {
    householdId: string;
    householdName: string;
    memberName?: string;
    tickets: Array<{
      ticketId: string;
      householdId?: string;
      label?: string;
      fileName?: string;
      legType?: string;
      mimeType?: string;
    }>;
  }) => {
    const firstTicketHouseholdId = String(target.tickets[0]?.householdId || target.householdId || '');
    if (!firstTicketHouseholdId || target.tickets.length === 0) return;
    setTicketModalTarget(target);
    setActiveTicketIndex(0);
    void loadWatermarkedTicket(firstTicketHouseholdId, target.tickets[0].ticketId);
  };

  const closeTicketModal = useCallback(() => {
    setTicketModalTarget(null);
    setTicketError(null);
    setTicketPdfPage(1);
    setTicketPdfNumPages(1);
    ticketPdfDocRef.current = null;
    if (ticketFallbackUrlRef.current) {
      URL.revokeObjectURL(ticketFallbackUrlRef.current);
      ticketFallbackUrlRef.current = null;
    }
    setTicketFallbackUrl(null);
  }, []);

  const handleChangeTicketPdfPage = useCallback(
    async (nextPage: number) => {
      if (!ticketPdfDocRef.current) return;
      const maxPages = Math.max(1, Number(ticketPdfDocRef.current.numPages || 1));
      const clamped = Math.max(1, Math.min(nextPage, maxPages));
      setTicketPdfPage(clamped);
      await renderPdfPageToCanvas(ticketPdfDocRef.current, clamped, ticketCanvasRef.current).catch(() => null);
    },
    [renderPdfPageToCanvas]
  );

  const closeIdViewer = useCallback(() => {
    setIdViewRevealed(false);
    setIdViewReady(false);
    setIdViewError(null);
    setIdModalTarget(null);
    setIdPdfPage(1);
    setIdPdfNumPages(1);
    idPdfDocRef.current = null;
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
  }, []);

  useEffect(() => {
    if (!idModalTarget && !ticketModalTarget) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (ticketModalTarget) closeTicketModal();
        else if (idModalTarget) closeIdViewer();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [idModalTarget, ticketModalTarget, closeIdViewer, closeTicketModal]);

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

  const searchQuery = taskSearch.trim().toLowerCase();
  const matchesBatchSearch = useCallback(
    (b: any) => {
      if (!searchQuery) return true;
      const hay = [
        b.batchLabel,
        b.vehiclePlate,
        b.vehicleLabel,
        b.driverName,
        b.pickupGate,
        ...(b.memberStops || []).map((s: any) => `${s.memberName || ''} ${s.householdName || ''}`),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(searchQuery);
    },
    [searchQuery]
  );

  const matchesRoomSearch = useCallback(
    (r: any) => {
      if (!searchQuery) return true;
      const hay = [
        formatUnitHeading(r),
        r.roomNumber,
        r.hotelName,
        r.wing,
        r.floor,
        r.roomType,
        r.assignedHouseholdName,
        ...(r.guestIdStatus || []).map((g: any) => g.fullName || ''),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(searchQuery);
    },
    [searchQuery]
  );

  const filteredActiveBatches = useMemo(() => activeBatches.filter(matchesBatchSearch), [activeBatches, matchesBatchSearch]);
  const filteredCompletedBatches = useMemo(() => completedBatches.filter(matchesBatchSearch), [completedBatches, matchesBatchSearch]);
  const filteredActiveRooms = useMemo(() => activeRooms.filter(matchesRoomSearch), [activeRooms, matchesRoomSearch]);
  const filteredCompletedRooms = useMemo(() => completedRooms.filter(matchesRoomSearch), [completedRooms, matchesRoomSearch]);
  const filteredCeremonies = useMemo(() => {
    if (!searchQuery) return ceremonies;
    return ceremonies.filter((c: any) =>
      [c.title, c.venueName, c.backupVenueName, c.wayfindingNote].filter(Boolean).join(' ').toLowerCase().includes(searchQuery)
    );
  }, [ceremonies, searchQuery]);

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

          {hasOfflineOtpVault && (
            <button
              type="button"
              onClick={() => void handleUnlockOfflineOtp()}
              className="w-full min-h-[48px] rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-emerald-300 font-bold text-xs cursor-pointer"
            >
              Resume Cached Offline Desk (OTP)
            </button>
          )}
        </form>
      </div>
    );
  }

  const expiryText = formatPassExpiryCountdown(pass.expiresAt, nowTick);

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-slate-50 pb-12">
      {/* Slim Sticky Field Header (Solid High-Contrast Slate, Zero Heavy Blur) */}
      <header className="sticky top-0 z-30 bg-slate-900 border-b border-slate-800 px-4 py-2.5 space-y-2">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 text-[11px] font-bold uppercase tracking-wider shrink-0">
              {ROLE_LABELS[pass.role] || String(pass.role || 'Crew').replace(/_/g, ' ')}
            </span>
            <span className="text-sm font-bold text-white truncate">{pass.label}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1 px-2.5 min-h-[44px] rounded-xl text-xs font-bold ${
                isOffline
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
              }`}
            >
              {isOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              <span className="hidden xs:inline sm:inline">{isOffline ? 'Offline' : 'Online'}</span>
            </span>

            {!isOffline && (
              <span
                title={sseState === 'live' ? 'Real-time updates active' : 'Reconnecting live sync'}
                className={`inline-flex items-center gap-1.5 px-2.5 min-h-[44px] rounded-xl text-[11px] font-bold border ${
                  sseState === 'live'
                    ? 'bg-slate-800 text-emerald-300 border-emerald-500/35'
                    : 'bg-slate-800 text-amber-300 border-amber-400/35'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    sseState === 'live' ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                  }`}
                />
                <span className="hidden sm:inline">{sseState === 'live' ? 'Live' : 'Syncing'}</span>
              </span>
            )}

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
                await clearCrewVault(passToken, passToken);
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

        {/* 4 High-Contrast Field Tabs: Tasks | Arrivals | Schedule | Team */}
        <div className="max-w-5xl mx-auto">
          <div className="grid grid-cols-4 gap-1 bg-slate-950 p-1 rounded-2xl border border-slate-800">
            {[
              { id: 'tasks', label: 'Tasks', count: activeCount },
              { id: 'arrivals', label: 'Arrivals', count: (manifest?.arrivals || []).length },
              { id: 'schedule', label: 'Schedule' },
              { id: 'team', label: 'Team' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMainTab(t.id as any)}
                className={`min-h-[44px] px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-sm font-bold transition cursor-pointer tabular-nums flex flex-col sm:flex-row items-center justify-center sm:gap-1 leading-tight ${
                  mainTab === t.id ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <span>{t.label}</span>
                {typeof t.count === 'number' && (
                  <span className="text-[10px] sm:text-xs opacity-80">({t.count})</span>
                )}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-4 space-y-5">
        {/* Scrollable Desk Context, Availability & Task Filters (keeps mobile sticky header slim) */}
        <section className="rounded-2xl bg-slate-900 border border-slate-800 p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-semibold text-slate-200">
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
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>{expiryText}</span>
              </span>
            </div>

            <div className="inline-flex rounded-xl bg-slate-950 border border-slate-700 p-0.5 text-xs font-bold">
              {(['free', 'busy', 'break'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => void handleAvailabilityChange(st)}
                  className={`min-h-[44px] px-3 rounded-lg capitalize cursor-pointer ${
                    availability === st
                      ? st === 'free'
                        ? 'bg-emerald-500 text-slate-950'
                        : st === 'busy'
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {mainTab === 'tasks' && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
              <div className="grid grid-cols-2 gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveTab('active')}
                  className={`min-h-[44px] px-4 rounded-lg text-xs font-bold cursor-pointer tabular-nums ${
                    activeTab === 'active' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Active ({activeCount})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('completed')}
                  className={`min-h-[44px] px-4 rounded-lg text-xs font-bold cursor-pointer tabular-nums ${
                    activeTab === 'completed' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Completed ({completedCount + receipts.length})
                </button>
              </div>
              <div className="relative flex-1 min-w-[180px] sm:max-w-xs">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                  placeholder="Filter guest, room, driver..."
                  className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-slate-950 border border-slate-700 text-base text-white"
                />
              </div>
            </div>
          )}
        </section>

        {conflictAlert && (
          <div className="rounded-xl bg-amber-500/20 border border-amber-400/50 px-3.5 py-2.5 text-xs font-semibold text-amber-100 flex flex-wrap items-center justify-between gap-2">
            <span>{conflictAlert}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setConflictAlert(null);
                  void fetchManifest(unlockedPin!, { silent: false });
                }}
                className="px-3.5 min-h-[44px] rounded-lg bg-amber-400 text-slate-950 font-bold cursor-pointer"
              >
                Refresh Desk
              </button>
              <button
                type="button"
                onClick={() => setConflictAlert(null)}
                className="min-h-[44px] px-2 underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {statusBanner && (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-3.5 py-2 text-xs font-semibold text-emerald-200 flex items-center justify-between gap-2">
            <span>{statusBanner}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="min-h-[44px] px-2 text-emerald-300 underline cursor-pointer shrink-0"
            >
              OK
            </button>
          </div>
        )}
        {/* TAB: ARRIVALS (Chronological Flight/Train List with Tap-to-Call) */}
        {mainTab === 'arrivals' && (
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <PlaneLanding className="w-4 h-4 text-emerald-400" />
              Chronological Arrivals ({(manifest?.arrivals || []).length})
            </h2>
            {(manifest?.arrivals || []).length === 0 ? (
              <div className="rounded-3xl bg-slate-900 border border-slate-800 p-8 text-center text-sm text-slate-400">
                No outstation/NRI arrival legs submitted yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {(manifest?.arrivals || []).map((arr: any) => (
                  <article key={arr.id} className="rounded-2xl bg-slate-900 border border-slate-700 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{arr.memberName}</p>
                        <p className="text-xs text-slate-400 truncate">{arr.householdName} · {arr.guestOrigin?.toUpperCase()}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-600 text-[11px] font-bold uppercase text-amber-300 shrink-0">
                        {arr.mode} {arr.carrierCode}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 tabular-nums">
                      {arr.arrivalTime ? new Date(arr.arrivalTime).toLocaleString('en-IN') : 'Time TBD'} · {arr.driverName ? `${arr.driverName} (${arr.vehicleLabel || 'Car'})` : 'Awaiting driver batch'}
                    </p>
                    {Array.isArray(arr.ticketAttachments) &&
                      arr.ticketAttachments.length > 0 &&
                      !isOffline &&
                      ['airport_desk', 'hotel_desk', 'family_helper'].includes(String(pass.role || '')) && (
                        <button
                          type="button"
                          onClick={() =>
                            openTicketModal({
                              householdId: String(arr.householdId || ''),
                              householdName: arr.householdName,
                              memberName: arr.memberName,
                              tickets: arr.ticketAttachments,
                            })
                          }
                          className="w-full min-h-[48px] rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-xs font-bold text-sky-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <FileText className="w-4 h-4 shrink-0" />
                          <span>View Ticket ({arr.ticketAttachments.length})</span>
                        </button>
                      )}
                    {arr.householdId &&
                      ['airport_desk', 'hotel_desk', 'family_helper'].includes(String(pass.role || '')) && (
                        <button
                          type="button"
                          onClick={() =>
                            setDriverWaitingTarget({
                              householdId: String(arr.householdId),
                              householdName: String(arr.householdName || 'Guest Family'),
                              memberName: arr.memberName ? String(arr.memberName) : undefined,
                              driverName: String(arr.driverName || ''),
                              vehicleLabel: String(arr.vehicleLabel || ''),
                              driverPhoneE164: String(arr.driverPhoneE164 || ''),
                              gateNote: '',
                            })
                          }
                          className="w-full min-h-[48px] rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-xs font-bold text-amber-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Car className="w-4 h-4 shrink-0" />
                          <span>Driver Waiting at Gate</span>
                        </button>
                      )}
                    <div className="grid grid-cols-2 gap-2">
                      {arr.guestPhoneE164 && (
                        <a
                          href={`tel:${arr.guestPhoneE164}`}
                          className="min-h-[48px] rounded-xl bg-slate-800 border border-slate-600 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5"
                        >
                          <Phone className="w-4 h-4 text-emerald-400" /> Call Guest
                        </a>
                      )}
                      {arr.driverPhoneE164 && (
                        <a
                          href={`tel:${arr.driverPhoneE164}`}
                          className="min-h-[48px] rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                        >
                          <Phone className="w-4 h-4" /> Call Driver
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB: SCHEDULE (Live Ceremony Timetable for ALL Crew Roles) */}
        {mainTab === 'schedule' && (
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-emerald-400" />
              Live Ceremony Schedule
            </h2>
            {(manifest?.schedule || []).length === 0 ? (
              <div className="rounded-3xl bg-slate-900 border border-slate-800 p-8 text-center text-sm text-slate-400">
                No ceremony timings published yet. Live schedule &amp; delay alerts will appear here automatically.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {(manifest?.schedule || []).map((cer: any) => (
                  <article key={String(cer._id)} className="rounded-2xl bg-slate-900 border border-slate-700 p-4 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-white">{cer.title}</h3>
                      <span className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${cer.state === 'live' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-300'}`}>
                        {cer.state}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 tabular-nums">
                      {new Date(new Date(cer.startTime).getTime() + (cer.delayMinutes || 0) * 60000).toLocaleString('en-IN')}
                      {cer.delayMinutes > 0 ? ` (+${cer.delayMinutes}m delay)` : ''}
                    </p>
                    <p className="text-xs text-slate-400">
                      Venue: <strong className="text-slate-200">{cer.usingBackupVenue && cer.backupVenueName ? cer.backupVenueName : cer.venueName}</strong>
                      {cer.usingBackupVenue ? ' (Backup Active)' : ''}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB: TEAM (Live Fellow Crew Roster + Escalation Desk) */}
        {mainTab === 'team' && (
          <div className="space-y-5">
            {(manifest?.escalationContacts || []).length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-amber-300">Escalation / Backup Desk</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {(manifest?.escalationContacts || []).map((c: any, idx: number) => (
                    <a
                      key={idx}
                      href={`tel:${c.phoneE164}`}
                      className="min-h-[52px] rounded-2xl bg-amber-500/15 border border-amber-400/40 px-4 py-3 flex items-center justify-between gap-2 text-xs font-bold text-amber-100"
                    >
                      <span className="truncate">{c.label}</span>
                      <Phone className="w-4 h-4 text-amber-300 shrink-0" />
                    </a>
                  ))}
                </div>
              </section>
            )}
            <section className="space-y-2.5">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-400" />
                On-Site Crew Roster ({(manifest?.team || []).length})
              </h2>
              {(manifest?.team || []).length === 0 ? (
                <div className="rounded-3xl bg-slate-900 border border-slate-800 p-8 text-center text-sm text-slate-400">
                  No fellow crew passes active right now. Lead Planner escalation numbers appear above when shared.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(manifest?.team || []).map((member: any) => (
                    <article key={String(member._id)} className="rounded-2xl bg-slate-900 border border-slate-700 p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{member.label}</p>
                        <p className="text-xs text-slate-400">{ROLE_LABELS[member.role] || member.role}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`px-2 py-1 rounded-lg text-[11px] font-bold capitalize ${
                          member.availabilityStatus === 'busy'
                            ? 'bg-amber-500/20 text-amber-300'
                            : member.availabilityStatus === 'break'
                            ? 'bg-sky-500/20 text-sky-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}>
                          {member.availabilityStatus || 'free'}
                        </span>
                        {member.phoneE164 && (
                          <a
                            href={`tel:${member.phoneE164}`}
                            aria-label={`Call ${member.label}`}
                            className="w-11 h-11 rounded-xl bg-slate-800 border border-slate-600 inline-flex items-center justify-center text-emerald-400"
                          >
                            <Phone className="w-4 h-4" />
                          </a>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ====================================================================
         * TAB 1: ACTIVE FIELD TASKS (+ Gate QR Pass Verifier)
         * ================================================================== */}
        {mainTab === 'tasks' && activeTab === 'active' && (
          <div className="space-y-6">
            {/* Built-in Gate QR Pass Scanner / Verifier */}
            <section className="rounded-3xl bg-slate-900 border border-slate-700 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-emerald-400" />
                  Gate QR Pass Check
                </h2>
                {!isOffline && (
                  <button
                    type="button"
                    onClick={() => void handleStartQrScanner()}
                    className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      scannerOpen
                        ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                        : 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    <Camera className="w-4 h-4 shrink-0" />
                    <span>{scannerOpen ? 'Close Camera' : 'Scan QR'}</span>
                  </button>
                )}
              </div>
              {scannerError && (
                <p className="text-xs font-medium text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-xl px-3 py-2">
                  {scannerError}
                </p>
              )}
              {scannerOpen && !isOffline && (
                <div className="rounded-2xl overflow-hidden bg-slate-950 border border-emerald-500/40 relative">
                  <video
                    ref={scannerVideoRef}
                    playsInline
                    muted
                    className="w-full max-h-60 object-cover"
                  />
                  <div className="px-3 py-1.5 text-[11px] font-semibold text-emerald-300 bg-slate-950/90 text-center">
                    Point rear camera at guest QR code
                  </div>
                </div>
              )}
              {isOffline ? (
                <div className="rounded-xl bg-amber-500/15 border border-amber-400/35 px-3.5 py-2.5 text-xs font-semibold text-amber-200">
                  Gate QR verification requires live signal. Check the Arrivals or Active Tasks list while offline.
                </div>
              ) : (
                <form onSubmit={handleVerifyGateCode} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={gateCodeInput}
                    onChange={(e) => setGateCodeInput(e.target.value)}
                    placeholder="Enter family code or QR URL"
                    className="flex-1 min-w-[180px] h-12 rounded-xl bg-slate-950 border border-slate-700 px-3 text-base text-white font-mono"
                  />
                  <button
                    type="submit"
                    disabled={gateBusy || !gateCodeInput.trim()}
                    className="min-h-[48px] px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {gateBusy ? 'Checking...' : 'Verify Pass'}
                  </button>
                </form>
              )}
              {gateResult && (
                <div className={`rounded-xl border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                  gateResult.valid
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                }`}>
                  {gateResult.valid ? (
                    <>
                      <span>
                        <strong>ALLOWED:</strong> {gateResult.householdName} ({gateResult.memberCount}/{gateResult.invitedSeatCap} seats · {gateResult.vipTier?.toUpperCase()})
                      </span>
                      {gateResult.householdId && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleCrewTap(
                              'gate_checked_in',
                              String(gateResult.householdId),
                              1,
                              `Gate check-in: ${gateResult.householdName}`
                            )
                          }
                          className="min-h-[44px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Check In at Gate</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <span><strong>CHECK REQUIRED:</strong> {gateResult.error || 'Not invited for selected event.'}</span>
                  )}
                </div>
              )}
            </section>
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
                    className="flex-1 min-h-[48px] rounded-xl bg-slate-950 border border-slate-700 px-3.5 text-base text-white"
                  />
                  <label className="min-h-[48px] px-5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shrink-0">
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
            {filteredActiveBatches.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <Car className="w-4 h-4 text-emerald-400" />
                  <span>Active Pickups &amp; Transfers ({filteredActiveBatches.length})</span>
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filteredActiveBatches.map((b) => {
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

                        {Array.isArray(b.ticketAttachments) &&
                          b.ticketAttachments.length > 0 &&
                          !isOffline &&
                          ['airport_desk', 'hotel_desk', 'family_helper'].includes(String(pass.role || '')) && (
                            <button
                              type="button"
                              onClick={() =>
                                openTicketModal({
                                  householdId: String(b.ticketAttachments[0].householdId || b.memberStops?.[0]?.householdId || ''),
                                  householdName: b.memberStops?.[0]?.householdName || b.batchLabel,
                                  tickets: b.ticketAttachments,
                                })
                              }
                              className="w-full min-h-[48px] rounded-2xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-xs font-bold text-sky-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <FileText className="w-4 h-4 shrink-0" />
                              <span>View Ticket ({b.ticketAttachments.length})</span>
                            </button>
                          )}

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
            {filteredActiveRooms.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <BedDouble className="w-4 h-4 text-emerald-400" />
                  <span>Active Hotel Check-Ins &amp; Hampers ({filteredActiveRooms.length})</span>
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filteredActiveRooms.map((r) => {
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
                              <div className="flex items-center gap-2">
                                {Array.isArray(r.ticketAttachments) &&
                                  r.ticketAttachments.length > 0 &&
                                  !isOffline &&
                                  ['airport_desk', 'hotel_desk', 'family_helper'].includes(String(pass.role || '')) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openTicketModal({
                                          householdId: String(r.assignedHouseholdId || r.ticketAttachments[0]?.householdId || ''),
                                          householdName: r.assignedHouseholdName || 'Assigned Family',
                                          tickets: r.ticketAttachments,
                                        })
                                      }
                                      className="min-h-[48px] px-3 rounded-xl bg-sky-500/20 border border-sky-400/45 text-xs font-bold text-sky-200 inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <FileText className="w-3.5 h-3.5 shrink-0" />
                                      <span>View Ticket ({r.ticketAttachments.length})</span>
                                    </button>
                                  )}
                                <span className="tabular-nums text-emerald-400">
                                  IDs: {r.idUploadedCount ?? 0}/{r.idTotalMembers ?? r.guestIdStatus.length}
                                </span>
                              </div>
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
                                          className="min-h-[44px] px-3 rounded-xl bg-slate-800 border border-slate-600 text-xs font-bold text-sky-300 inline-flex items-center gap-1 cursor-pointer"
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
                            className={`min-h-[48px] rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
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
                            className={`min-h-[48px] rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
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
                            className={`min-h-[48px] rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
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
            {filteredCeremonies.length > 0 && pass.role === 'ceremony_runner' && (
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-emerald-400" />
                  <span>Assigned Ceremonies ({filteredCeremonies.length})</span>
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filteredCeremonies.map((c: any) => (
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

            {filteredActiveBatches.length === 0 &&
              filteredActiveRooms.length === 0 &&
              (!canUploadBts || Boolean(searchQuery)) &&
              (pass.role !== 'ceremony_runner' || filteredCeremonies.length === 0) && (
                <div className="rounded-3xl bg-slate-900 border border-slate-800 p-8 text-center space-y-3">
                  <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-400" />
                  <p className="text-base font-bold text-white">
                    {searchQuery ? 'No matching active tasks' : 'All Assigned Tasks Complete'}
                  </p>
                  <p className="text-xs text-slate-400">
                    {searchQuery
                      ? 'Clear your search filter to inspect all pickups and hotel check-ins.'
                      : 'Switch to Completed to review finished pickups, check-ins, and sync receipts.'}
                  </p>
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setTaskSearch('')}
                      className="min-h-[44px] px-4 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-white cursor-pointer"
                    >
                      Clear search
                    </button>
                  )}
                </div>
              )}
          </div>
        )}

        {/* ====================================================================
         * TAB 2: COMPLETED TASKS & OFFLINE SYNC RECEIPTS
         * ================================================================== */}
        {mainTab === 'tasks' && activeTab === 'completed' && (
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
            {filteredCompletedBatches.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <Car className="w-4 h-4 text-slate-500" />
                  <span>Completed Pickups ({filteredCompletedBatches.length})</span>
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredCompletedBatches.map((b) => (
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
            {filteredCompletedRooms.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <BedDouble className="w-4 h-4 text-slate-500" />
                  <span>Completed Check-Ins ({filteredCompletedRooms.length})</span>
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredCompletedRooms.map((r) => (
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

            {filteredCompletedBatches.length === 0 &&
              filteredCompletedRooms.length === 0 &&
              queue.length === 0 &&
              receipts.length === 0 && (
                <div className="rounded-3xl bg-slate-900 border border-slate-800 p-8 text-center text-sm text-slate-400">
                  {searchQuery
                    ? 'No completed pickups or check-ins match your search.'
                    : 'Completed pickups, verified check-ins, and offline sync receipts will appear here.'}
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
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-slate-900 border border-slate-700 p-4 sm:p-5 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 text-white max-h-[92dvh] flex flex-col"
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

            {idViewReady && idPdfNumPages > 1 && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={idPdfPage <= 1}
                  onClick={() => void handleChangeIdPdfPage(idPdfPage - 1)}
                  className="min-h-[48px] px-4 rounded-xl bg-slate-800 border border-slate-600 text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" /> Prev Page
                </button>
                <span className="text-xs font-bold text-slate-300 tabular-nums">
                  Page {idPdfPage} / {idPdfNumPages}
                </span>
                <button
                  type="button"
                  disabled={idPdfPage >= idPdfNumPages}
                  onClick={() => void handleChangeIdPdfPage(idPdfPage + 1)}
                  className="min-h-[48px] px-4 rounded-xl bg-slate-800 border border-slate-600 text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  Next Page <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {idViewReady && (
              <button
                type="button"
                aria-pressed={idViewRevealed}
                onPointerDown={() => setIdViewRevealed(true)}
                onPointerUp={() => setIdViewRevealed(false)}
                onPointerLeave={() => setIdViewRevealed(false)}
                onPointerCancel={() => setIdViewRevealed(false)}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    setIdViewRevealed(true);
                  }
                }}
                onKeyUp={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    setIdViewRevealed(false);
                  }
                }}
                onBlur={() => setIdViewRevealed(false)}
                style={{ touchAction: 'none' }}
                className="w-full min-h-[50px] rounded-2xl bg-emerald-500 active:bg-emerald-400 text-slate-950 font-bold text-sm select-none cursor-pointer"
              >
                {idViewRevealed ? 'Showing Watermarked ID (Release to Hide)' : 'Press & Hold to Reveal ID'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Online-Only Watermarked Travel Ticket Viewer Modal (Solid Dark Slate, 48px Controls) */}
      {ticketModalTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Watermarked travel ticket preview"
          className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={closeTicketModal}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-slate-900 border border-slate-700 p-4 sm:p-5 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 text-white max-h-[92dvh] flex flex-col"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                  Watermarked Travel Ticket Preview
                </p>
                <h3 className="text-base font-bold truncate">
                  {ticketModalTarget.memberName || ticketModalTarget.householdName}
                </h3>
                <p className="text-[11px] text-slate-400 truncate">
                  {ticketModalTarget.householdName} · Online only (not cached)
                </p>
              </div>
              <button
                type="button"
                onClick={closeTicketModal}
                aria-label="Close ticket preview"
                className="min-w-[48px] min-h-[48px] rounded-full bg-slate-800 border border-slate-600 inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {ticketModalTarget.tickets.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {ticketModalTarget.tickets.map((tk, idx) => (
                  <button
                    key={tk.ticketId}
                    type="button"
                    onClick={() => {
                      setActiveTicketIndex(idx);
                      void loadWatermarkedTicket(
                        String(tk.householdId || ticketModalTarget.householdId),
                        tk.ticketId
                      );
                    }}
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer border ${
                      activeTicketIndex === idx
                        ? 'bg-sky-400 text-slate-950 border-transparent'
                        : 'bg-slate-800 text-slate-200 border-slate-600'
                    }`}
                  >
                    {tk.label || tk.fileName || `Ticket ${idx + 1}`}
                  </button>
                ))}
              </div>
            )}

            <div className="relative rounded-2xl bg-slate-950 border border-slate-800 p-3 flex items-center justify-center min-h-[240px] overflow-auto">
              {ticketFallbackUrl ? (
                <iframe
                  src={`${ticketFallbackUrl}#toolbar=0&navpanes=0`}
                  title="Watermarked Travel Ticket PDF"
                  className="w-full h-[48dvh] rounded-lg bg-white"
                />
              ) : (
                <canvas
                  ref={ticketCanvasRef}
                  className={`max-w-full max-h-[50dvh] w-auto h-auto rounded-lg ${
                    ticketLoading || ticketError ? 'hidden' : 'block'
                  }`}
                />
              )}
              {ticketLoading && (
                <p className="text-xs font-semibold text-slate-300">
                  Loading watermarked ticket...
                </p>
              )}
              {ticketError && (
                <div className="text-center space-y-3 p-3 max-w-sm">
                  <p className="text-xs text-rose-300 leading-relaxed">{ticketError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      const tk = ticketModalTarget.tickets[activeTicketIndex];
                      if (tk) {
                        void loadWatermarkedTicket(
                          String(tk.householdId || ticketModalTarget.householdId),
                          tk.ticketId
                        );
                      }
                    }}
                    className="min-h-[48px] px-5 rounded-xl bg-slate-800 border border-slate-600 text-xs font-bold text-white cursor-pointer"
                  >
                    Retry Ticket Preview
                  </button>
                </div>
              )}
            </div>

            {ticketPdfNumPages > 1 && !ticketError && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={ticketPdfPage <= 1}
                  onClick={() => void handleChangeTicketPdfPage(ticketPdfPage - 1)}
                  className="min-h-[48px] px-4 rounded-xl bg-slate-800 border border-slate-600 text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" /> Prev Page
                </button>
                <span className="text-xs font-bold text-slate-300 tabular-nums">
                  Page {ticketPdfPage} / {ticketPdfNumPages}
                </span>
                <button
                  type="button"
                  disabled={ticketPdfPage >= ticketPdfNumPages}
                  onClick={() => void handleChangeTicketPdfPage(ticketPdfPage + 1)}
                  className="min-h-[48px] px-4 rounded-xl bg-slate-800 border border-slate-600 text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  Next Page <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 1-Click Driver Waiting at Gate Modal (Solid High-Contrast Dark Slate, >=48px controls, offline-capable) */}
      {driverWaitingTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Send Driver Waiting at Gate Alert"
          className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => !driverWaitingBusy && setDriverWaitingTarget(null)}
        >
          <form
            onSubmit={handleConfirmDriverWaiting}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-slate-900 border border-slate-700 p-4 sm:p-5 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3.5 text-white"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  1-Click Arrival Alert
                </p>
                <h3 className="text-base font-bold truncate">
                  {driverWaitingTarget.householdName}
                </h3>
                {driverWaitingTarget.memberName && (
                  <p className="text-xs text-slate-300 truncate">{driverWaitingTarget.memberName}</p>
                )}
              </div>
              <button
                type="button"
                disabled={driverWaitingBusy}
                onClick={() => setDriverWaitingTarget(null)}
                aria-label="Close alert dialog"
                className="min-h-[48px] min-w-[48px] rounded-xl bg-slate-800 border border-slate-600 text-white inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-200">Driver Name</span>
                <input
                  type="text"
                  value={driverWaitingTarget.driverName}
                  onChange={(e) =>
                    setDriverWaitingTarget((prev) => (prev ? { ...prev, driverName: e.target.value } : prev))
                  }
                  placeholder="Ramesh Ji"
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-slate-800 border border-slate-600 text-base text-white focus:outline-none focus:border-amber-400"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-200">Car / Plate</span>
                  <input
                    type="text"
                    value={driverWaitingTarget.vehicleLabel}
                    onChange={(e) =>
                      setDriverWaitingTarget((prev) =>
                        prev ? { ...prev, vehicleLabel: e.target.value } : prev
                      )
                    }
                    placeholder="Innova #2"
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-slate-800 border border-slate-600 text-base text-white focus:outline-none focus:border-amber-400"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-200">Driver Phone</span>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={driverWaitingTarget.driverPhoneE164}
                    onChange={(e) =>
                      setDriverWaitingTarget((prev) =>
                        prev ? { ...prev, driverPhoneE164: e.target.value } : prev
                      )
                    }
                    placeholder="+91 98..."
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-slate-800 border border-slate-600 text-base text-white focus:outline-none focus:border-amber-400"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-200">Gate / Meeting Point</span>
                <input
                  type="text"
                  value={driverWaitingTarget.gateNote}
                  onChange={(e) =>
                    setDriverWaitingTarget((prev) => (prev ? { ...prev, gateNote: e.target.value } : prev))
                  }
                  placeholder="Exit Gate 2 · Pillar 4"
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-slate-800 border border-slate-600 text-base text-white focus:outline-none focus:border-amber-400"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={driverWaitingBusy}
                onClick={() => setDriverWaitingTarget(null)}
                className="min-h-[48px] rounded-xl bg-slate-800 border border-slate-600 text-sm font-bold text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={driverWaitingBusy}
                className="min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                {driverWaitingBusy
                  ? 'Sending…'
                  : isOffline
                  ? 'Queue Offline Ping'
                  : 'Send WhatsApp Alert'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
