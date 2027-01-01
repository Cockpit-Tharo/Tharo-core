'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import {
  BedDouble,
  Clock,
  Eye,
  KeyRound,
  Lock,
  Moon,
  Printer,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { WEDDING_API_BASE } from '@/weds/lib/apiClient';
import { useWeddingLocale } from '@/components/weds/WeddingLocaleProvider';
import { LocalePillSwitcher } from '@/components/weds/LocalePillSwitcher';
import {
  DEFAULT_HOSPITALITY_CONFIG,
  HOSPITALITY_ROW_SCOPE_OPTIONS,
  HospitalityColumnsConfig,
  HospitalityRowScope,
  HospitalitySheetConfig,
  mergeHospitalityConfig,
} from '@/weds/lib/hospitalityConfig';
import {
  buildColumnsForPrintPreset,
  HotelDeskPrintModal,
  HotelPrintPreferences,
} from './HotelDeskPrintModal';

interface HotelDeskGuest {
  memberId: string;
  fullName: string;
  ageGroup: string;
  age?: number | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  carrierCode: string;
  arrivalTime: string | null;
  departureCarrier?: string;
  departureTime?: string | null;
  dietaryTags?: string[];
  hasIdDoc: boolean;
  idDocumentType: string | null;
  idMaskedOnServer: boolean;
  idMaskedLast4: string | null;
  idNumber?: string | null;
}

interface HotelDeskRoomRow {
  roomId: string;
  roomNumber: string;
  wing: string;
  floor: string;
  unitType: string;
  roomType?: string;
  capacity?: number;
  elderFriendly?: boolean;
  isAccessible?: boolean;
  visibility: string;
  keyHandedOver: boolean;
  keyHandedOverAt?: string | null;
  hamperPlaced?: boolean;
  hamperStatus?: 'not_needed' | 'pending' | 'packed' | 'placed_in_room' | 'handed_over';
  hamperTier?: string;
  hamperNotes?: string;
  earlyArrivalReserved: boolean;
  lateCheckoutReserved: boolean;
  checkInDate: string | null;
  checkOutDate: string | null;
  householdName: string | null;
  guests: HotelDeskGuest[];
}

interface HotelDeskPayload {
  pinRequired: boolean;
  weddingTitle: string;
  coupleNames?: string | { partner1?: string; partner2?: string };
  hotelName: string;
  venueTimezone?: string;
  generatedAt?: string;
  config?: HospitalitySheetConfig;
  stats?: {
    assignedRooms: number;
    totalRooms: number;
    totalGuests: number;
    earlyCheckIns: number;
    verifiedIds: number;
  };
  rooms?: HotelDeskRoomRow[];
}

const NIGHT_MODE_STORAGE_KEY = 'tharo_hotel_desk_night_v1';
const PRINT_PREFS_STORAGE_KEY = 'tharo_hotel_desk_print_v1';

function formatCoupleHeadline(
  coupleNames?: string | { partner1?: string; partner2?: string },
  fallbackTitle?: string
): string {
  if (typeof coupleNames === 'string' && coupleNames.trim()) return coupleNames.trim();
  if (coupleNames && typeof coupleNames === 'object') {
    const joined = [coupleNames.partner1, coupleNames.partner2].filter(Boolean).join(' & ').trim();
    if (joined) return joined;
  }
  return fallbackTitle || 'Wedding Hospitality Sheet';
}

function clampColumnsToAllowed(
  raw: Partial<HospitalityColumnsConfig> | undefined,
  allowed: HospitalityColumnsConfig
): HospitalityColumnsConfig {
  const src = raw || {};
  return {
    roomDetails: allowed.roomDetails && src.roomDetails !== false,
    guestDetails: allowed.guestDetails && src.guestDetails !== false,
    stayAndArrival: allowed.stayAndArrival && src.stayAndArrival !== false,
    welcomeHamper: allowed.welcomeHamper && src.welcomeHamper !== false,
    hamperDetails: allowed.hamperDetails && src.hamperDetails !== false,
    keyHandover: allowed.keyHandover && src.keyHandover !== false,
    idProofKyc: allowed.idProofKyc && src.idProofKyc !== false,
    accessibility: allowed.accessibility && src.accessibility !== false,
    dietaryAndAllergy: allowed.dietaryAndAllergy && Boolean(src.dietaryAndAllergy),
    departureFlight: allowed.departureFlight && Boolean(src.departureFlight),
  };
}

function filterRoomsByRowScope(
  rooms: HotelDeskRoomRow[],
  scope: HospitalityRowScope
): HotelDeskRoomRow[] {
  if (scope === 'assigned') return rooms.filter((r) => Boolean(r.householdName));
  if (scope === 'early_checkin') return rooms.filter((r) => Boolean(r.earlyArrivalReserved));
  if (scope === 'hampers_pending') {
    return rooms.filter(
      (r) =>
        Boolean(r.householdName) &&
        (r.hamperStatus === 'pending' || r.hamperStatus === 'packed')
    );
  }
  if (scope === 'keys_pending') {
    return rooms.filter((r) => Boolean(r.householdName) && !r.keyHandedOver);
  }
  if (scope === 'missing_id') {
    return rooms.filter(
      (r) => Boolean(r.householdName) && r.guests.some((g) => !g.hasIdDoc)
    );
  }
  return rooms;
}

export default function LiveHotelDeskPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const slug = String(params?.slug || '');
  const token = searchParams.get('t') || '';
  const { t } = useWeddingLocale();

  const [data, setData] = useState<HotelDeskPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revoked, setRevoked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [nightMode, setNightMode] = useState(false);
  const [search, setSearch] = useState('');
  const [rowScope, setRowScope] = useState<HospitalityRowScope>('all');
  const initializedScopeRef = useRef(false);

  // Optional 4-digit PIN gate (persisted in sessionStorage per slug+token)
  const pinStorageKey = slug && token ? `tharo_hotel_pin_${slug}_${token.slice(0, 12)}` : '';
  const [pinInput, setPinInput] = useState('');
  const [activePin, setActivePin] = useState('');
  const [pinHydrated, setPinHydrated] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  const [updatingHamperRoomId, setUpdatingHamperRoomId] = useState<string | null>(null);
  const [updatingKeyRoomId, setUpdatingKeyRoomId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Print Configurator state
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printPrefs, setPrintPrefs] = useState<HotelPrintPreferences>({
    scope: 'current',
    preset: 'default',
    columns: { ...DEFAULT_HOSPITALITY_CONFIG.columns },
    includeSignatureLine: false,
  });

  // Press-and-hold watermarked ID preview modal (never downloads raw bytes)
  const [previewGuest, setPreviewGuest] = useState<{
    memberId: string;
    fullName: string;
    householdName: string;
    roomNumber: string;
    idMaskedLast4: string | null;
  } | null>(null);
  const [previewRevealed, setPreviewRevealed] = useState(false);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewMime, setPreviewMime] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Hydrate nightMode + PIN from storage once
  useEffect(() => {
    try {
      if (window.localStorage.getItem(NIGHT_MODE_STORAGE_KEY) === 'dark') {
        setNightMode(true);
      }
      if (pinStorageKey) {
        const storedPin = window.sessionStorage.getItem(pinStorageKey) || '';
        if (/^\d{4}$/.test(storedPin)) setActivePin(storedPin);
      }
    } catch {
      // Ignore storage failures
    } finally {
      setPinHydrated(true);
    }
  }, [pinStorageKey]);

  const toggleNightMode = () => {
    setNightMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(NIGHT_MODE_STORAGE_KEY, next ? 'dark' : 'light');
      } catch {
        // Ignore storage failures
      }
      return next;
    });
  };

  const fetchSheet = useCallback(
    async (isManualRefresh = false, overridePin?: string) => {
      if (!slug || !token) {
        setError('Invalid or missing hospitality desk link token.');
        setRevoked(true);
        setLoading(false);
        return;
      }
      if (isManualRefresh) setRefreshing(true);
      const pinToUse = overridePin !== undefined ? overridePin : activePin;
      try {
        const headers: Record<string, string> = {};
        if (pinToUse) headers['x-hotel-pin'] = pinToUse;
        const res = await fetch(
          `${WEDDING_API_BASE}/${encodeURIComponent(slug)}/hotel-desk?t=${encodeURIComponent(token)}`,
          { cache: 'no-store', headers }
        );
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          if (res.status === 403 && json?.code === 'INVALID_HOTEL_PIN') {
            setPinError(t('msg_invalid_hotel_pin'));
            setActivePin('');
            try {
              if (pinStorageKey) window.sessionStorage.removeItem(pinStorageKey);
            } catch {
              // ignore
            }
          } else if (res.status === 401 || res.status === 403 || res.status === 404) {
            setError(
              json?.error ||
                'This hospitality desk link has expired or been paused — ask the planner for an updated link.'
            );
            setRevoked(true);
            setData(null);
            setLiveConnected(false);
          } else {
            setError(json?.error || 'Could not load hospitality desk sheet.');
          }
        } else {
          const json = (await res.json()) as HotelDeskPayload;
          setData(json);
          setError(null);
          setRevoked(false);
          setPinError(null);
          if (pinToUse && !json.pinRequired && pinStorageKey) {
            try {
              window.sessionStorage.setItem(pinStorageKey, pinToUse);
            } catch {
              // ignore
            }
          }
        }
      } catch {
        setError('Unable to reach server. Click Refresh to retry.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [slug, token, activePin, pinStorageKey, t]
  );

  // Initial load after sessionStorage PIN hydration
  useEffect(() => {
    if (!pinHydrated) return;
    void fetchSheet(false);
  }, [pinHydrated, fetchSheet]);

  // Apply planner's defaultRowScope + restore saved print preferences once config arrives
  const effectiveConfig = useMemo(
    () => mergeHospitalityConfig(DEFAULT_HOSPITALITY_CONFIG, data?.config),
    [data?.config]
  );
  const cols = effectiveConfig.columns;

  useEffect(() => {
    if (!data || data.pinRequired) return;
    if (!initializedScopeRef.current) {
      initializedScopeRef.current = true;
      if (data.config?.defaultRowScope) {
        setRowScope(data.config.defaultRowScope);
      }
    }
    try {
      const savedRaw = window.localStorage.getItem(PRINT_PREFS_STORAGE_KEY);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as Partial<HotelPrintPreferences>;
        const preset = parsed.preset || 'default';
        setPrintPrefs({
          scope: parsed.scope || 'current',
          preset,
          columns:
            preset === 'custom'
              ? clampColumnsToAllowed(parsed.columns, cols)
              : buildColumnsForPrintPreset(preset, cols),
          includeSignatureLine: Boolean(parsed.includeSignatureLine),
        });
      } else {
        setPrintPrefs({
          scope: 'current',
          preset: 'default',
          columns: { ...cols },
          includeSignatureLine: false,
        });
      }
    } catch {
      setPrintPrefs({
        scope: 'current',
        preset: 'default',
        columns: { ...cols },
        includeSignatureLine: false,
      });
    }
  }, [data?.config, data?.pinRequired]);

  // Live SSE + gentle 45s fallback ONLY while authorized and unrevoked
  useEffect(() => {
    if (!pinHydrated || !slug || !token || revoked || data?.pinRequired) {
      setLiveConnected(false);
      return;
    }

    const pinQuery = activePin ? `&pin=${encodeURIComponent(activePin)}` : '';
    const streamUrl = `${WEDDING_API_BASE}/${encodeURIComponent(slug)}/hotel-desk/stream?t=${encodeURIComponent(token)}${pinQuery}`;
    let es: EventSource | null = null;
    try {
      es = new EventSource(streamUrl);
      es.addEventListener('connected', () => setLiveConnected(true));
      es.addEventListener('desk_sync', () => {
        if (!previewGuest) void fetchSheet(false);
      });
      es.onerror = () => {
        setLiveConnected(false);
      };
    } catch {
      setLiveConnected(false);
    }

    const intervalId = window.setInterval(() => {
      if (!previewGuest && !revoked && !data?.pinRequired) {
        void fetchSheet(false);
      }
    }, 45_000);

    return () => {
      if (es) es.close();
      window.clearInterval(intervalId);
    };
  }, [pinHydrated, slug, token, activePin, revoked, data?.pinRequired, previewGuest, fetchSheet]);

  useEffect(() => {
    return () => {
      if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
    };
  }, [previewBlobUrl]);

  const closePreview = () => {
    setPreviewGuest(null);
    setPreviewRevealed(false);
    setPreviewError(null);
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl(null);
    }
    setPreviewMime('');
  };

  const openGuestIdPreview = async (room: HotelDeskRoomRow, guest: HotelDeskGuest) => {
    if (!cols.idProofKyc) return;
    setPreviewGuest({
      memberId: guest.memberId,
      fullName: guest.fullName,
      householdName: room.householdName || '',
      roomNumber: room.roomNumber,
      idMaskedLast4: guest.idMaskedLast4,
    });
    setPreviewRevealed(false);
    setPreviewError(null);
    setPreviewLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (activePin) headers['x-hotel-pin'] = activePin;
      const res = await fetch(
        `${WEDDING_API_BASE}/${encodeURIComponent(slug)}/hotel-desk/id-preview/${encodeURIComponent(
          guest.memberId
        )}?t=${encodeURIComponent(token)}`,
        { cache: 'no-store', headers }
      );
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || 'Could not load watermarked ID preview.');
      }
      const contentType = res.headers.get('content-type') || 'application/octet-stream';
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setPreviewMime(contentType);
      setPreviewBlobUrl(url);
    } catch (err: any) {
      setPreviewError(err?.message || 'Unable to load preview.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const formatShortDate = (iso: string | null | undefined, tzVal: string) => {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: tzVal || 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
      }).format(new Date(iso));
    } catch {
      return new Date(iso).toLocaleDateString('en-IN');
    }
  };

  const formatArrivalTime = (iso: string | null | undefined, tzVal: string) => {
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: tzVal || 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(new Date(iso));
    } catch {
      return '';
    }
  };

  const formatUpdatedClock = (iso: string, tzVal: string) => {
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: tzVal || 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(new Date(iso));
    } catch {
      return new Date(iso).toLocaleTimeString('en-IN');
    }
  };

  const searchFilteredRooms = useMemo(() => {
    const rooms = data?.rooms || [];
    const q = search.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter(
      (r) =>
        r.roomNumber.toLowerCase().includes(q) ||
        r.wing.toLowerCase().includes(q) ||
        (r.roomType || '').toLowerCase().includes(q) ||
        (r.householdName || '').toLowerCase().includes(q) ||
        r.guests.some(
          (g) =>
            g.fullName.toLowerCase().includes(q) ||
            (g.carrierCode || '').toLowerCase().includes(q) ||
            (g.dietaryTags || []).some((d) => d.toLowerCase().includes(q))
        )
    );
  }, [data?.rooms, search]);

  const filteredRooms = useMemo(
    () => filterRoomsByRowScope(searchFilteredRooms, rowScope),
    [searchFilteredRooms, rowScope]
  );

  // Print dataset derives strictly from Print Configurator selection
  const printRooms = useMemo(() => {
    if (printPrefs.scope === 'current') return filteredRooms;
    return filterRoomsByRowScope(data?.rooms || [], printPrefs.scope);
  }, [printPrefs.scope, filteredRooms, data?.rooms]);

  const printCols = useMemo(
    () => clampColumnsToAllowed(printPrefs.columns, cols),
    [printPrefs.columns, cols]
  );

  const handlePrintPrefsChange = (next: HotelPrintPreferences) => {
    setPrintPrefs(next);
    try {
      window.localStorage.setItem(PRINT_PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleConfirmPrint = () => {
    setPrintModalOpen(false);
    window.setTimeout(() => {
      if (typeof window !== 'undefined') window.print();
    }, 60);
  };

  const headline = formatCoupleHeadline(data?.coupleNames, data?.weddingTitle);
  const tz = data?.venueTimezone || 'Asia/Kolkata';

  const pageBgCls = nightMode
    ? 'bg-[#0a0a0c] text-zinc-100 print:bg-white print:text-slate-950'
    : 'bg-[#f8f9fb] text-slate-900 print:bg-white print:text-slate-950';
  const cardCls = nightMode
    ? 'bg-[#14151a] border-white/10 text-zinc-100 print:bg-white print:border-slate-300 print:text-slate-950'
    : 'bg-white border-slate-200 text-slate-900 shadow-xs print:shadow-none print:border-slate-300';
  const mutedTextCls = nightMode ? 'text-zinc-400 print:text-slate-600' : 'text-slate-600';

  const keysHandedOverCount = useMemo(
    () => (data?.rooms || []).filter((r) => Boolean(r.keyHandedOver)).length,
    [data?.rooms]
  );
  const hampersPlacedCount = useMemo(
    () =>
      (data?.rooms || []).filter(
        (r) =>
          r.hamperStatus === 'placed_in_room' ||
          r.hamperStatus === 'handed_over' ||
          r.hamperPlaced
      ).length,
    [data?.rooms]
  );
  const hampersPendingCount = useMemo(
    () =>
      (data?.rooms || []).filter(
        (r) =>
          Boolean(r.householdName) &&
          (r.hamperStatus === 'pending' || r.hamperStatus === 'packed')
      ).length,
    [data?.rooms]
  );

  const handleUpdateHamperStatus = async (roomId: string, hamperStatus: string) => {
    if (!slug || !token || updatingHamperRoomId || !effectiveConfig.allowDeskHamperEdit) return;
    setUpdatingHamperRoomId(roomId);
    setActionError(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (activePin) headers['x-hotel-pin'] = activePin;
      const res = await fetch(
        `${WEDDING_API_BASE}/${encodeURIComponent(slug)}/hotel-desk/rooms/${encodeURIComponent(roomId)}/hamper?t=${encodeURIComponent(token)}`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ hamperStatus }),
        }
      );
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || 'Could not update welcome hamper status.');
      }
      const nextPlaced = hamperStatus === 'placed_in_room' || hamperStatus === 'handed_over';
      setData((prev) =>
        prev
          ? {
              ...prev,
              rooms: (prev.rooms || []).map((r) =>
                r.roomId === roomId
                  ? { ...r, hamperStatus: hamperStatus as any, hamperPlaced: nextPlaced }
                  : r
              ),
            }
          : prev
      );
    } catch (err: any) {
      setActionError(err?.message || 'Unable to update hamper status.');
    } finally {
      setUpdatingHamperRoomId(null);
    }
  };

  const handleToggleKeyHandover = async (room: HotelDeskRoomRow) => {
    if (!slug || !token || updatingKeyRoomId || !effectiveConfig.allowDeskKeyHandover) return;
    const nextHandedOver = !room.keyHandedOver;
    setUpdatingKeyRoomId(room.roomId);
    setActionError(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (activePin) headers['x-hotel-pin'] = activePin;
      const res = await fetch(
        `${WEDDING_API_BASE}/${encodeURIComponent(slug)}/hotel-desk/rooms/${encodeURIComponent(
          room.roomId
        )}/key-handover?t=${encodeURIComponent(token)}`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ keyHandedOver: nextHandedOver }),
        }
      );
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || 'Could not update key handover status.');
      }
      const json = await res.json();
      setData((prev) =>
        prev
          ? {
              ...prev,
              rooms: (prev.rooms || []).map((r) =>
                r.roomId === room.roomId
                  ? {
                      ...r,
                      keyHandedOver: Boolean(json.keyHandedOver),
                      keyHandedOverAt: json.keyHandedOverAt || null,
                      visibility: json.visibility || r.visibility,
                    }
                  : r
              ),
            }
          : prev
      );
    } catch (err: any) {
      setActionError(err?.message || 'Unable to update key handover status.');
    } finally {
      setUpdatingKeyRoomId(null);
    }
  };

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.trim();
    if (!/^\d{4}$/.test(cleaned)) {
      setPinError('Please enter a 4-digit PIN.');
      return;
    }
    setActivePin(cleaned);
    void fetchSheet(true, cleaned);
  };

  return (
    <main className={`min-h-[100dvh] px-4 py-6 sm:px-8 transition-colors ${pageBgCls}`}>
      <div className="max-w-6xl mx-auto space-y-5">
        <header
          className={`flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b pb-4 ${
            nightMode ? 'border-white/10 print:border-slate-300' : 'border-slate-200'
          }`}
        >
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <div
                className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider ${
                  nightMode ? 'text-emerald-300 print:text-teal-800' : 'text-teal-700'
                }`}
              >
                <BedDouble className="w-3.5 h-3.5 shrink-0" />
                <span>{t('title_hotel_desk')}</span>
              </div>
              {data && !data.pinRequired && !revoked && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold print:hidden ${
                    liveConnected
                      ? nightMode
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-emerald-500/12 text-emerald-700'
                      : nightMode
                      ? 'bg-white/10 text-zinc-400'
                      : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  <Radio className={`w-3 h-3 ${liveConnected ? 'animate-pulse' : ''}`} />
                  <span>{liveConnected ? 'Live Sync' : 'Auto Sync'}</span>
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {data?.hotelName ? `${data.hotelName}` : headline}
            </h1>
            {data && (
              <p className={`text-xs inline-flex flex-wrap items-center gap-1.5 ${mutedTextCls}`}>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  {headline} · {t('msg_hotel_desk_privacy_bar')} · {tz}
                </span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
            <LocalePillSwitcher />
            <button
              type="button"
              onClick={toggleNightMode}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                nightMode
                  ? 'bg-[#17181b] hover:bg-white/10 border-white/10 text-zinc-100'
                  : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
              }`}
            >
              {nightMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{nightMode ? t('label_light_view') : t('label_dark_view')}</span>
            </button>
            <button
              type="button"
              disabled={!data || data.pinRequired}
              onClick={() => setPrintModalOpen(true)}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 ${
                nightMode
                  ? 'bg-[#17181b] hover:bg-white/10 border-white/10 text-zinc-100'
                  : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t('cta_print_sheet')}</span>
            </button>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void fetchSheet(true)}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                nightMode
                  ? 'bg-[#17181b] hover:bg-white/10 border-white/10 text-zinc-100'
                  : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? t('label_refreshing') : t('cta_refresh')}</span>
            </button>
          </div>
        </header>

        {loading && !data ? (
          <div className={`rounded-2xl border p-8 text-center text-sm ${cardCls} ${mutedTextCls}`}>
            {t('msg_loading_hotel_desk')}
          </div>
        ) : error ? (
          <div
            className={`rounded-2xl border p-6 text-center text-sm font-medium ${
              nightMode
                ? 'bg-rose-950/60 border-rose-500/35 text-rose-200'
                : 'bg-rose-50 border-rose-300 text-rose-900'
            }`}
          >
            {error}
          </div>
        ) : data?.pinRequired ? (
          <form
            onSubmit={handlePinSubmit}
            className={`max-w-sm mx-auto rounded-2xl border p-6 space-y-4 text-center ${cardCls}`}
          >
            <div
              className={`w-11 h-11 mx-auto rounded-full bg-teal-500/15 inline-flex items-center justify-center ${
                nightMode ? 'text-[#80ef80]' : 'text-teal-600'
              }`}
            >
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold">{data.hotelName}</h2>
              <p className={`text-xs ${mutedTextCls}`}>{t('label_hotel_pin_prompt')}</p>
            </div>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder={t('ph_enter_4digit_pin')}
              className={`w-full min-h-[46px] rounded-xl border px-3 text-center text-lg tracking-[0.4em] font-semibold tabular-nums ${
                nightMode ? 'bg-[#17181b] border-white/15 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
              }`}
            />
            {pinError && <p className="text-xs font-semibold text-rose-500">{pinError}</p>}
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold cursor-pointer"
            >
              {t('cta_unlock_hotel_desk')}
            </button>
          </form>
        ) : data ? (
          <>
            {/* Interactive Clickable KPI Summary Cards */}
            <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 tabular-nums print:hidden">
              {[
                {
                  scopeKey: 'assigned' as HospitalityRowScope,
                  label: t('label_assigned_rooms'),
                  value: `${data.stats?.assignedRooms || 0}/${data.stats?.totalRooms || 0}`,
                  accent: nightMode ? 'text-[#80ef80]' : 'text-teal-700',
                },
                {
                  scopeKey: 'all' as HospitalityRowScope,
                  label: t('label_total_guests'),
                  value: data.stats?.totalGuests || 0,
                  accent: '',
                },
                {
                  scopeKey: 'early_checkin' as HospitalityRowScope,
                  label: t('label_early_checkins'),
                  value: data.stats?.earlyCheckIns || 0,
                  accent: nightMode ? 'text-amber-300' : 'text-amber-700',
                },
                {
                  scopeKey: 'missing_id' as HospitalityRowScope,
                  label: cols.idProofKyc ? t('label_verified_ids') : 'Accessibility Priority',
                  value: cols.idProofKyc
                    ? `${data.stats?.verifiedIds || 0}/${data.stats?.totalGuests || 0}`
                    : (data.rooms || []).filter((r) => r.elderFriendly || r.isAccessible).length,
                  accent: nightMode ? 'text-emerald-300' : 'text-emerald-700',
                },
                {
                  scopeKey: 'keys_pending' as HospitalityRowScope,
                  label: t('label_keys_handed_over'),
                  value: `${keysHandedOverCount}/${data.stats?.assignedRooms || data.stats?.totalRooms || 0}`,
                  accent: nightMode ? 'text-sky-300' : 'text-sky-700',
                },
                {
                  scopeKey: 'hampers_pending' as HospitalityRowScope,
                  label: t('label_hampers_ready'),
                  value: hampersPlacedCount,
                  sub: `${hampersPendingCount} ${t('label_hampers_pending')}`,
                  accent: nightMode ? 'text-[#80ef80]' : 'text-teal-700',
                },
              ].map((stat) => {
                const selected = rowScope === stat.scopeKey;
                return (
                  <button
                    key={stat.label}
                    type="button"
                    onClick={() =>
                      setRowScope((prev) => (prev === stat.scopeKey ? 'all' : stat.scopeKey))
                    }
                    className={`rounded-2xl border p-4 text-left transition-all cursor-pointer ${cardCls} ${
                      selected
                        ? nightMode
                          ? 'ring-2 ring-teal-400/70 bg-[#1c1c22]'
                          : 'ring-2 ring-teal-700/60'
                        : 'hover:opacity-95'
                    }`}
                  >
                    <div className={`text-xs font-semibold ${mutedTextCls}`}>{stat.label}</div>
                    <div className={`text-2xl font-bold mt-1 ${stat.accent}`}>
                      {stat.value}
                    </div>
                    {'sub' in stat && stat.sub && (
                      <div className={`text-[11px] font-medium mt-0.5 ${mutedTextCls}`}>{stat.sub}</div>
                    )}
                  </button>
                );
              })}
            </section>

            {actionError && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium print:hidden ${
                  nightMode
                    ? 'bg-rose-950/60 border-rose-500/35 text-rose-200'
                    : 'bg-rose-50 border-rose-300 text-rose-900'
                }`}
              >
                {actionError}
              </div>
            )}

            {/* Search + Horizontal Row Filter Chips */}
            <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative w-full sm:max-w-xs">
                <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${mutedTextCls}`} />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('label_search_room_or_guest')}
                  className={`w-full min-h-[44px] rounded-xl border pl-9 pr-3 text-base md:text-xs ${
                    nightMode
                      ? 'bg-[#17181b] border-white/10 text-zinc-100 placeholder:text-zinc-500'
                      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                  }`}
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
                {HOSPITALITY_ROW_SCOPE_OPTIONS.filter(
                  (opt) => opt.value !== 'missing_id' || cols.idProofKyc
                ).map((opt) => {
                  const active = rowScope === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setRowScope(opt.value)}
                      className={`min-h-[44px] sm:min-h-[34px] px-3 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        active
                          ? 'bg-teal-700 text-white border-teal-700'
                          : nightMode
                          ? 'bg-[#17181b] border-white/10 text-zinc-300 hover:bg-white/10'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredRooms.length === 0 ? (
              <div className={`rounded-2xl border p-8 text-center text-sm print:hidden ${cardCls} ${mutedTextCls}`}>
                {t('msg_no_matching_rooms')}
              </div>
            ) : (
              <>
                {/* Mobile & Tablet Cards (< lg) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden print:hidden">
                  {filteredRooms.map((r) => (
                    <article key={r.roomId} className={`rounded-2xl border p-4 space-y-3 ${cardCls}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-base font-bold tabular-nums">
                            {r.roomNumber}
                            {cols.roomDetails && (
                              <span className={`ml-2 text-xs font-normal capitalize ${mutedTextCls}`}>
                                {[r.roomType || r.unitType, r.capacity ? `${r.capacity} pax` : null]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            )}
                          </div>
                          {cols.roomDetails && (
                            <p className={`text-xs ${mutedTextCls}`}>
                              {[r.wing, r.floor].filter(Boolean).join(' · ') || 'Main Wing'}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap justify-end gap-1">
                          {cols.stayAndArrival && r.earlyArrivalReserved && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                                nightMode ? 'bg-amber-500/15 text-amber-300' : 'bg-amber-500/15 text-amber-700'
                              }`}
                            >
                              {t('label_early_arrival_tag')}
                            </span>
                          )}
                          {cols.accessibility && (r.elderFriendly || r.isAccessible) && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                                nightMode ? 'bg-sky-500/15 text-sky-300' : 'bg-sky-500/15 text-sky-700'
                              }`}
                            >
                              {r.elderFriendly ? 'Elder-Friendly' : 'Accessible'}
                            </span>
                          )}
                        </div>
                      </div>

                      {cols.stayAndArrival && (
                        <div className={`text-xs flex items-center gap-1.5 tabular-nums ${mutedTextCls}`}>
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {formatShortDate(r.checkInDate, tz)} → {formatShortDate(r.checkOutDate, tz)}
                          </span>
                        </div>
                      )}

                      {/* Key Handover + Welcome Hamper Live Controls */}
                      {r.householdName && (cols.keyHandover || cols.welcomeHamper) && (
                        <div className="space-y-2">
                          {cols.keyHandover && (
                            <div className="flex items-center justify-between gap-2">
                              <span className={`text-xs font-semibold ${mutedTextCls}`}>
                                Key Handover
                              </span>
                              {effectiveConfig.allowDeskKeyHandover ? (
                                <button
                                  type="button"
                                  disabled={updatingKeyRoomId === r.roomId}
                                  onClick={() => void handleToggleKeyHandover(r)}
                                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55 ${
                                    r.keyHandedOver
                                      ? nightMode
                                        ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                                        : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                      : nightMode
                                      ? 'bg-[#17181b] border-white/15 text-zinc-200'
                                      : 'bg-slate-50 border-slate-300 text-slate-800'
                                  }`}
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                  <span>{r.keyHandedOver ? t('label_key_handed') : 'Mark Key Given'}</span>
                                </button>
                              ) : (
                                <span className={`text-xs font-semibold ${mutedTextCls}`}>
                                  {r.keyHandedOver ? t('label_key_handed') : 'Pending'}
                                </span>
                              )}
                            </div>
                          )}

                          {cols.welcomeHamper && (
                            <div className="flex items-center justify-between gap-2">
                              <span className={`text-xs font-semibold ${mutedTextCls}`}>
                                {t('label_welcome_hamper')}
                              </span>
                              {effectiveConfig.allowDeskHamperEdit ? (
                                <select
                                  aria-label={`${t('label_welcome_hamper')} · ${r.roomNumber}`}
                                  disabled={updatingHamperRoomId === r.roomId}
                                  value={r.hamperStatus || (r.hamperPlaced ? 'placed_in_room' : 'not_needed')}
                                  onChange={(e) => void handleUpdateHamperStatus(r.roomId, e.target.value)}
                                  className={`min-h-[44px] px-2.5 rounded-xl border text-base md:text-xs font-semibold cursor-pointer ${
                                    nightMode
                                      ? 'bg-[#17181b] border-white/15 text-zinc-100'
                                      : 'bg-slate-50 border-slate-300 text-slate-900'
                                  }`}
                                >
                                  <option value="not_needed">{t('hamper_not_needed')}</option>
                                  <option value="pending">{t('hamper_pending')}</option>
                                  <option value="packed">{t('hamper_packed')}</option>
                                  <option value="placed_in_room">{t('hamper_placed_in_room')}</option>
                                  <option value="handed_over">{t('hamper_handed_over')}</option>
                                </select>
                              ) : (
                                <span className="text-xs font-semibold capitalize">
                                  {(r.hamperStatus || 'not_needed').replace(/_/g, ' ')}
                                </span>
                              )}
                            </div>
                          )}

                          {cols.welcomeHamper && cols.hamperDetails && (r.hamperTier || r.hamperNotes) && (
                            <p className={`text-[11px] ${mutedTextCls}`}>
                              {[r.hamperTier, r.hamperNotes].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                      )}

                      {cols.guestDetails && (
                        r.householdName ? (
                          <div
                            className={`space-y-2 pt-2 border-t ${
                              nightMode ? 'border-white/10' : 'border-slate-200/70'
                            }`}
                          >
                            <div className="text-xs font-semibold">{r.householdName}</div>
                            {r.guests.map((g) => (
                              <div
                                key={g.memberId}
                                className={`rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                                  nightMode ? 'bg-[#17181b]' : 'bg-slate-50'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold">
                                    {g.fullName}
                                    {(g.age !== null && g.age !== undefined) || g.gender ? (
                                      <span className={`font-normal text-[11px] ml-1.5 ${mutedTextCls}`}>
                                        ({[
                                          g.age !== null && g.age !== undefined ? `${g.age}y` : null,
                                          g.gender ? g.gender[0].toUpperCase() : null,
                                        ]
                                          .filter(Boolean)
                                          .join(' / ')})
                                      </span>
                                    ) : null}
                                  </div>
                                  {cols.idProofKyc && (g.idNumber || g.idMaskedLast4) && (
                                    <div className={`text-[11px] tabular-nums ${mutedTextCls}`}>
                                      {[g.idDocumentType, g.idNumber || `XXXX-${g.idMaskedLast4}`]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </div>
                                  )}
                                  {cols.stayAndArrival && (g.carrierCode || g.arrivalTime) && (
                                    <div className={`text-[11px] tabular-nums ${mutedTextCls}`}>
                                      Arrival: {[g.carrierCode, formatArrivalTime(g.arrivalTime, tz)].filter(Boolean).join(' · ')}
                                    </div>
                                  )}
                                  {cols.departureFlight && (g.departureCarrier || g.departureTime) && (
                                    <div className={`text-[11px] tabular-nums ${mutedTextCls}`}>
                                      Dept: {[g.departureCarrier, formatArrivalTime(g.departureTime, tz)].filter(Boolean).join(' · ')}
                                    </div>
                                  )}
                                  {cols.dietaryAndAllergy && (g.dietaryTags || []).length > 0 && (
                                    <div className={`text-[11px] ${mutedTextCls}`}>
                                      Diet: {(g.dietaryTags || []).join(', ')}
                                    </div>
                                  )}
                                </div>
                                {cols.idProofKyc && (
                                  g.hasIdDoc ? (
                                    <button
                                      type="button"
                                      onClick={() => void openGuestIdPreview(r, g)}
                                      className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                        nightMode
                                          ? 'bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                                          : 'bg-teal-700/12 text-teal-800 hover:bg-teal-700/20'
                                      }`}
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>{t('cta_hold_view_id')}</span>
                                    </button>
                                  ) : (
                                    <span className={`text-[11px] font-medium ${mutedTextCls}`}>
                                      {t('label_id_pending')}
                                    </span>
                                  )
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className={`text-xs italic ${mutedTextCls}`}>{t('label_unassigned')}</p>
                        )
                      )}
                    </article>
                  ))}
                </div>

                {/* Desktop Table (lg+ interactive screen view) */}
                <div className={`hidden lg:block print:hidden overflow-x-auto rounded-2xl border ${cardCls}`}>
                  <table className="w-full text-left text-xs tabular-nums min-w-[780px]">
                    <thead
                      className={
                        nightMode
                          ? 'bg-[#17181b] text-zinc-200'
                          : 'bg-slate-100 text-slate-700'
                      }
                    >
                      <tr>
                        {cols.roomDetails && <th className="px-4 py-3 font-semibold">{t('label_room_unit')}</th>}
                        {cols.guestDetails && <th className="px-4 py-3 font-semibold">{t('label_household_guests')}</th>}
                        {cols.stayAndArrival && <th className="px-4 py-3 font-semibold">{t('label_checkin_checkout')}</th>}
                        {cols.stayAndArrival && <th className="px-4 py-3 font-semibold">{t('label_arrival_flight')}</th>}
                        {cols.departureFlight && <th className="px-4 py-3 font-semibold">Departure</th>}
                        {cols.dietaryAndAllergy && <th className="px-4 py-3 font-semibold">Dietary</th>}
                        {cols.keyHandover && <th className="px-4 py-3 font-semibold">Key Handover</th>}
                        {cols.welcomeHamper && <th className="px-4 py-3 font-semibold">{t('label_welcome_hamper')}</th>}
                        {cols.idProofKyc && <th className="px-4 py-3 font-semibold text-right">{t('label_id_status')}</th>}
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${nightMode ? 'divide-white/10' : 'divide-slate-200'}`}>
                      {filteredRooms.map((r) => (
                        <tr key={r.roomId} className={nightMode ? 'hover:bg-[#1c1c22]' : 'hover:bg-slate-50/70'}>
                          {cols.roomDetails && (
                            <td className="px-4 py-3 align-top">
                              <div className="font-bold text-sm">{r.roomNumber}</div>
                              <div className={`text-[11px] ${mutedTextCls}`}>
                                {[r.wing, r.floor].filter(Boolean).join(' · ') || 'Main'}
                              </div>
                              <div className={`text-[10.5px] capitalize ${mutedTextCls}`}>
                                {[r.roomType || r.unitType, r.capacity ? `${r.capacity} pax` : null]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {cols.stayAndArrival && r.earlyArrivalReserved && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                      nightMode ? 'bg-amber-500/15 text-amber-300' : 'bg-amber-500/15 text-amber-700'
                                    }`}
                                  >
                                    {t('label_early_arrival_tag')}
                                  </span>
                                )}
                                {cols.stayAndArrival && r.lateCheckoutReserved && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                      nightMode ? 'bg-sky-500/15 text-sky-300' : 'bg-sky-500/15 text-sky-700'
                                    }`}
                                  >
                                    {t('label_late_checkout_tag')}
                                  </span>
                                )}
                                {cols.accessibility && (r.elderFriendly || r.isAccessible) && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                      nightMode ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-500/15 text-emerald-700'
                                    }`}
                                  >
                                    {r.elderFriendly ? 'Elder-Friendly' : 'Accessible'}
                                  </span>
                                )}
                              </div>
                            </td>
                          )}

                          {cols.guestDetails && (
                            <td className="px-4 py-3 align-top">
                              {r.householdName ? (
                                <div className="space-y-1">
                                  <div className="font-semibold">{r.householdName}</div>
                                  <ul className="space-y-0.5">
                                    {r.guests.map((g) => (
                                      <li key={g.memberId} className={`text-[11px] ${mutedTextCls}`}>
                                        {g.fullName}
                                        {(g.age !== null && g.age !== undefined) || g.gender
                                          ? ` (${[
                                              g.age !== null && g.age !== undefined ? `${g.age}y` : null,
                                              g.gender ? g.gender[0].toUpperCase() : null,
                                            ]
                                              .filter(Boolean)
                                              .join('/')})`
                                          : ''}
                                        {cols.idProofKyc && (g.idNumber || g.idMaskedLast4)
                                          ? ` · ${g.idNumber || `XXXX-${g.idMaskedLast4}`}`
                                          : ''}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ) : (
                                <span className={mutedTextCls}>{t('label_unassigned')}</span>
                              )}
                            </td>
                          )}

                          {cols.stayAndArrival && (
                            <td className="px-4 py-3 align-top whitespace-nowrap">
                              <div>{formatShortDate(r.checkInDate, tz)}</div>
                              <div className={`text-[11px] ${mutedTextCls}`}>→ {formatShortDate(r.checkOutDate, tz)}</div>
                            </td>
                          )}

                          {cols.stayAndArrival && (
                            <td className="px-4 py-3 align-top">
                              <div className="space-y-1">
                                {r.guests
                                  .filter((g) => g.carrierCode || g.arrivalTime)
                                  .slice(0, 3)
                                  .map((g) => (
                                    <div key={g.memberId} className="text-[11px]">
                                      <span className="font-semibold">{g.carrierCode || 'Arrival'}</span>
                                      {g.arrivalTime && (
                                        <span className={`block ${mutedTextCls}`}>
                                          {formatArrivalTime(g.arrivalTime, tz)}
                                        </span>
                                      )}
                                    </div>
                                  ))}
                                {r.guests.every((g) => !g.carrierCode && !g.arrivalTime) && (
                                  <span className={mutedTextCls}>—</span>
                                )}
                              </div>
                            </td>
                          )}

                          {cols.departureFlight && (
                            <td className="px-4 py-3 align-top">
                              <div className="space-y-1">
                                {r.guests
                                  .filter((g) => g.departureCarrier || g.departureTime)
                                  .slice(0, 3)
                                  .map((g) => (
                                    <div key={g.memberId} className="text-[11px]">
                                      <span className="font-semibold">{g.departureCarrier || 'Departure'}</span>
                                      {g.departureTime && (
                                        <span className={`block ${mutedTextCls}`}>
                                          {formatArrivalTime(g.departureTime, tz)}
                                        </span>
                                      )}
                                    </div>
                                  ))}
                                {r.guests.every((g) => !g.departureCarrier && !g.departureTime) && (
                                  <span className={mutedTextCls}>—</span>
                                )}
                              </div>
                            </td>
                          )}

                          {cols.dietaryAndAllergy && (
                            <td className="px-4 py-3 align-top">
                              {r.householdName ? (
                                <span className={`text-[11px] ${mutedTextCls}`}>
                                  {Array.from(
                                    new Set(r.guests.flatMap((g) => g.dietaryTags || []))
                                  ).join(', ') || '—'}
                                </span>
                              ) : (
                                <span className={mutedTextCls}>—</span>
                              )}
                            </td>
                          )}

                          {cols.keyHandover && (
                            <td className="px-4 py-3 align-top">
                              {r.householdName ? (
                                effectiveConfig.allowDeskKeyHandover ? (
                                  <button
                                    type="button"
                                    disabled={updatingKeyRoomId === r.roomId}
                                    onClick={() => void handleToggleKeyHandover(r)}
                                    className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-55 whitespace-nowrap ${
                                      r.keyHandedOver
                                        ? nightMode
                                          ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                                          : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                        : nightMode
                                        ? 'bg-[#17181b] border-white/15 text-zinc-200 hover:bg-white/10'
                                        : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                                    }`}
                                  >
                                    <KeyRound className="w-3 h-3 shrink-0" />
                                    <span>{r.keyHandedOver ? t('label_key_handed') : 'Mark Key Given'}</span>
                                  </button>
                                ) : (
                                  <span className={`text-[11px] font-semibold ${mutedTextCls}`}>
                                    {r.keyHandedOver ? t('label_key_handed') : 'Pending'}
                                  </span>
                                )
                              ) : (
                                <span className={mutedTextCls}>—</span>
                              )}
                            </td>
                          )}

                          {cols.welcomeHamper && (
                            <td className="px-4 py-3 align-top">
                              {r.householdName ? (
                                <div className="space-y-1">
                                  {effectiveConfig.allowDeskHamperEdit ? (
                                    <select
                                      aria-label={`${t('label_welcome_hamper')} · ${r.roomNumber}`}
                                      disabled={updatingHamperRoomId === r.roomId}
                                      value={r.hamperStatus || (r.hamperPlaced ? 'placed_in_room' : 'not_needed')}
                                      onChange={(e) => void handleUpdateHamperStatus(r.roomId, e.target.value)}
                                      className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                                        nightMode
                                          ? 'bg-[#17181b] border-white/15 text-zinc-100'
                                          : 'bg-slate-50 border-slate-300 text-slate-900'
                                      }`}
                                    >
                                      <option value="not_needed">{t('hamper_not_needed')}</option>
                                      <option value="pending">{t('hamper_pending')}</option>
                                      <option value="packed">{t('hamper_packed')}</option>
                                      <option value="placed_in_room">{t('hamper_placed_in_room')}</option>
                                      <option value="handed_over">{t('hamper_handed_over')}</option>
                                    </select>
                                  ) : (
                                    <span className="text-xs font-semibold capitalize">
                                      {(r.hamperStatus || 'not_needed').replace(/_/g, ' ')}
                                    </span>
                                  )}
                                  {cols.hamperDetails && (r.hamperTier || r.hamperNotes) && (
                                    <div className={`text-[10.5px] ${mutedTextCls}`}>
                                      {[r.hamperTier, r.hamperNotes].filter(Boolean).join(' · ')}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className={mutedTextCls}>—</span>
                              )}
                            </td>
                          )}

                          {cols.idProofKyc && (
                            <td className="px-4 py-3 align-top text-right">
                              <div className="flex flex-col items-end gap-1.5">
                                {r.guests.map((g) =>
                                  g.hasIdDoc ? (
                                    <button
                                      key={g.memberId}
                                      type="button"
                                      onClick={() => void openGuestIdPreview(r, g)}
                                      className={`min-h-[36px] px-2.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                                        nightMode
                                          ? 'bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                                          : 'bg-teal-700/12 text-teal-800 hover:bg-teal-700/20'
                                      }`}
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>{g.fullName.split(' ')[0]} · {t('label_id_masked')}</span>
                                    </button>
                                  ) : (
                                    <span key={g.memberId} className={`text-[11px] ${mutedTextCls}`}>
                                      {g.fullName.split(' ')[0]} · {t('label_id_pending')}
                                    </span>
                                  )
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Dedicated Printable B&W Sheet (strictly controlled by HotelDeskPrintModal) */}
                <div className="hidden print:block border border-slate-400 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-[11px] text-slate-950 border-collapse tabular-nums">
                    <thead className="bg-slate-100 border-b border-slate-400">
                      <tr>
                        {printCols.roomDetails && <th className="px-2.5 py-2 border-r border-slate-300 font-bold">Room</th>}
                        {printCols.guestDetails && <th className="px-2.5 py-2 border-r border-slate-300 font-bold">Family &amp; Guests</th>}
                        {printCols.stayAndArrival && <th className="px-2.5 py-2 border-r border-slate-300 font-bold">Check-In / Out &amp; Arrival</th>}
                        {printCols.departureFlight && <th className="px-2.5 py-2 border-r border-slate-300 font-bold">Departure</th>}
                        {printCols.accessibility && <th className="px-2.5 py-2 border-r border-slate-300 font-bold">Notes / Access</th>}
                        {printCols.dietaryAndAllergy && <th className="px-2.5 py-2 border-r border-slate-300 font-bold">Dietary</th>}
                        {printCols.welcomeHamper && <th className="px-2.5 py-2 border-r border-slate-300 font-bold">Hamper</th>}
                        {printCols.keyHandover && <th className="px-2.5 py-2 border-r border-slate-300 font-bold">Key</th>}
                        {printCols.idProofKyc && <th className="px-2.5 py-2 border-r border-slate-300 font-bold">ID KYC</th>}
                        {printPrefs.includeSignatureLine && <th className="px-2.5 py-2 font-bold">Guest Sign</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300">
                      {printRooms.map((r) => (
                        <tr key={`print-${r.roomId}`}>
                          {printCols.roomDetails && (
                            <td className="px-2.5 py-2 align-top border-r border-slate-300">
                              <div className="font-bold">{r.roomNumber}</div>
                              <div className="text-[10px] text-slate-600">
                                {[r.wing, r.floor, r.roomType || r.unitType].filter(Boolean).join(' · ')}
                              </div>
                            </td>
                          )}
                          {printCols.guestDetails && (
                            <td className="px-2.5 py-2 align-top border-r border-slate-300">
                              <div className="font-semibold">{r.householdName || 'Vacant'}</div>
                              {r.guests.map((g) => (
                                <div key={g.memberId} className="text-[10px]">
                                  {g.fullName}
                                  {g.age !== null && g.age !== undefined ? ` (${g.age}y)` : ''}
                                </div>
                              ))}
                            </td>
                          )}
                          {printCols.stayAndArrival && (
                            <td className="px-2.5 py-2 align-top border-r border-slate-300">
                              <div>
                                {formatShortDate(r.checkInDate, tz)} → {formatShortDate(r.checkOutDate, tz)}
                              </div>
                              {r.earlyArrivalReserved && <div className="text-[10px] font-bold">Early Check-In</div>}
                              {r.guests
                                .filter((g) => g.carrierCode || g.arrivalTime)
                                .slice(0, 2)
                                .map((g) => (
                                  <div key={g.memberId} className="text-[10px]">
                                    {[g.carrierCode, formatArrivalTime(g.arrivalTime, tz)].filter(Boolean).join(' · ')}
                                  </div>
                                ))}
                            </td>
                          )}
                          {printCols.departureFlight && (
                            <td className="px-2.5 py-2 align-top border-r border-slate-300">
                              {r.guests
                                .filter((g) => g.departureCarrier || g.departureTime)
                                .slice(0, 2)
                                .map((g) => (
                                  <div key={g.memberId} className="text-[10px]">
                                    {[g.departureCarrier, formatArrivalTime(g.departureTime, tz)].filter(Boolean).join(' · ')}
                                  </div>
                                ))}
                            </td>
                          )}
                          {printCols.accessibility && (
                            <td className="px-2.5 py-2 align-top border-r border-slate-300 text-[10px]">
                              {[
                                r.elderFriendly ? 'Elder-Friendly' : '',
                                r.isAccessible ? 'Accessible' : '',
                              ]
                                .filter(Boolean)
                                .join(', ') || '—'}
                            </td>
                          )}
                          {printCols.dietaryAndAllergy && (
                            <td className="px-2.5 py-2 align-top border-r border-slate-300 text-[10px]">
                              {Array.from(new Set(r.guests.flatMap((g) => g.dietaryTags || []))).join(', ') || '—'}
                            </td>
                          )}
                          {printCols.welcomeHamper && (
                            <td className="px-2.5 py-2 align-top border-r border-slate-300 text-[10px]">
                              <div className="capitalize font-semibold">
                                {(r.hamperStatus || 'not_needed').replace(/_/g, ' ')}
                              </div>
                              {printCols.hamperDetails && (r.hamperTier || r.hamperNotes) && (
                                <div>{[r.hamperTier, r.hamperNotes].filter(Boolean).join(' · ')}</div>
                              )}
                            </td>
                          )}
                          {printCols.keyHandover && (
                            <td className="px-2.5 py-2 align-top border-r border-slate-300 text-[10px] font-semibold">
                              {r.householdName ? (r.keyHandedOver ? 'Given' : 'Pending') : '—'}
                            </td>
                          )}
                          {printCols.idProofKyc && (
                            <td className="px-2.5 py-2 align-top border-r border-slate-300 text-[10px]">
                              {r.guests.length === 0
                                ? '—'
                                : r.guests.map((g) => (
                                    <div key={g.memberId}>
                                      {g.fullName.split(' ')[0]}:{' '}
                                      {g.hasIdDoc ? g.idNumber || `XXXX-${g.idMaskedLast4 || 'OK'}` : 'Pending'}
                                    </div>
                                  ))}
                            </td>
                          )}
                          {printPrefs.includeSignatureLine && (
                            <td className="px-2.5 py-2 align-bottom min-w-[88px]">
                              <div className="border-b border-slate-400 h-5" />
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {data.generatedAt && (
              <p className={`text-[11px] text-right tabular-nums ${mutedTextCls}`}>
                {t('label_last_updated')}: {formatUpdatedClock(data.generatedAt, tz)} ({tz})
              </p>
            )}
          </>
        ) : null}
      </div>

      <HotelDeskPrintModal
        open={printModalOpen}
        nightMode={nightMode}
        hotelName={data?.hotelName || 'Hospitality Desk'}
        allowedColumns={cols}
        prefs={printPrefs}
        roomCountForSelection={printRooms.length}
        onChangePrefs={handlePrintPrefsChange}
        onClose={() => setPrintModalOpen(false)}
        onConfirmPrint={handleConfirmPrint}
      />

      {/* Press-and-Hold Watermarked Guest ID Proof Preview Modal */}
      {previewGuest && (
        <div
          className="fixed inset-0 z-50 bg-black/[0.65] flex items-center justify-center p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className={`w-full max-w-lg rounded-2xl border p-4 space-y-3 ${cardCls}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">{previewGuest.fullName}</h3>
                <p className={`text-[11px] ${mutedTextCls}`}>
                  Room {previewGuest.roomNumber} · {previewGuest.householdName}
                  {previewGuest.idMaskedLast4 ? ` · XXXX-${previewGuest.idMaskedLast4}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={closePreview}
                aria-label="Close ID preview"
                className={`min-w-[44px] min-h-[44px] rounded-xl inline-flex items-center justify-center cursor-pointer ${
                  nightMode ? 'hover:bg-[#202227]' : 'hover:bg-slate-100'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className={`text-[11px] flex items-center gap-1.5 ${mutedTextCls}`}>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>{t('msg_hold_preview_watermark')}</span>
            </p>

            {previewLoading ? (
              <div
                className={`h-56 rounded-xl flex items-center justify-center text-xs ${
                  nightMode ? 'bg-[#1c1c22]' : 'bg-slate-100'
                }`}
              >
                Loading watermarked preview...
              </div>
            ) : previewError ? (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-4 text-xs text-rose-500">
                {previewError}
              </div>
            ) : (
              <div
                className={`relative rounded-xl overflow-hidden min-h-[240px] flex items-center justify-center select-none ${
                  nightMode ? 'bg-black/60' : 'bg-black/15'
                }`}
                onPointerDown={() => setPreviewRevealed(true)}
                onPointerUp={() => setPreviewRevealed(false)}
                onPointerLeave={() => setPreviewRevealed(false)}
                onPointerCancel={() => setPreviewRevealed(false)}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    setPreviewRevealed(true);
                  }
                }}
                onKeyUp={() => setPreviewRevealed(false)}
                tabIndex={0}
              >
                {previewBlobUrl &&
                  (previewMime.includes('pdf') ? (
                    <iframe
                      src={`${previewBlobUrl}#toolbar=0&navpanes=0`}
                      title="Watermarked Guest ID Proof"
                      className={`w-full h-72 border-0 transition ${previewRevealed ? 'blur-none' : 'blur-xl pointer-events-none'}`}
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewBlobUrl}
                      alt="Watermarked Guest ID Proof"
                      draggable={false}
                      className={`max-h-72 w-auto object-contain transition ${previewRevealed ? 'blur-none' : 'blur-xl'}`}
                    />
                  ))}
                {!previewRevealed && (
                  <button
                    type="button"
                    className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/30 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Eye className="w-5 h-5" />
                    <span>{t('cta_hold_view_id')}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
