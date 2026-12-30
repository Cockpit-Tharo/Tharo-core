'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import {
  BedDouble,
  Clock,
  Eye,
  Lock,
  Moon,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { WEDDING_API_BASE } from '@/weds/lib/apiClient';
import { useWeddingLocale } from '@/components/weds/WeddingLocaleProvider';
import { LocalePillSwitcher } from '@/components/weds/LocalePillSwitcher';

interface HotelDeskGuest {
  memberId: string;
  fullName: string;
  ageGroup: string;
  age?: number | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  carrierCode: string;
  arrivalTime: string | null;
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
  visibility: string;
  keyHandedOver: boolean;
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
  stats?: {
    assignedRooms: number;
    totalRooms: number;
    totalGuests: number;
    earlyCheckIns: number;
    verifiedIds: number;
  };
  rooms?: HotelDeskRoomRow[];
}

function formatCoupleHeadline(
  coupleNames?: string | { partner1?: string; partner2?: string },
  fallbackTitle?: string
): string {
  if (typeof coupleNames === 'string' && coupleNames.trim()) return coupleNames.trim();
  if (coupleNames && typeof coupleNames === 'object') {
    const joined = [coupleNames.partner1, coupleNames.partner2].filter(Boolean).join(' & ').trim();
    if (joined) return joined;
  }
  return fallbackTitle || 'Wedding Hotel Sheet';
}

export default function LiveHotelDeskPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const slug = String(params?.slug || '');
  const token = searchParams.get('t') || '';
  const { t } = useWeddingLocale();

  const [data, setData] = useState<HotelDeskPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [nightMode, setNightMode] = useState(false);
  const [search, setSearch] = useState('');

  // Optional 4-digit PIN gate
  const [pinInput, setPinInput] = useState('');
  const [activePin, setActivePin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [updatingHamperRoomId, setUpdatingHamperRoomId] = useState<string | null>(null);
  const [hamperUpdateError, setHamperUpdateError] = useState<string | null>(null);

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

  const fetchSheet = useCallback(
    async (isManualRefresh = false, overridePin?: string) => {
      if (!slug || !token) {
        setError('Invalid or missing hotel desk link token.');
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
          } else {
            setError(json?.error || 'This hotel desk sheet is paused or invalid.');
            setData(null);
          }
        } else {
          const json = (await res.json()) as HotelDeskPayload;
          setData(json);
          setError(null);
          setPinError(null);
        }
      } catch {
        setError('Unable to reach server. Retrying shortly.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [slug, token, activePin, t]
  );

  useEffect(() => {
    void fetchSheet(false);
    const id = setInterval(() => {
      if (!previewGuest) void fetchSheet(false);
    }, 30_000);
    return () => clearInterval(id);
  }, [fetchSheet, previewGuest]);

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

  const formatShortDate = (iso: string | null | undefined, tz: string) => {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: tz || 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
      }).format(new Date(iso));
    } catch {
      return new Date(iso).toLocaleDateString('en-IN');
    }
  };

  const formatArrivalTime = (iso: string | null | undefined, tz: string) => {
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: tz || 'Asia/Kolkata',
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

  const formatUpdatedClock = (iso: string, tz: string) => {
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: tz || 'Asia/Kolkata',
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

  const filteredRooms = useMemo(() => {
    const rooms = data?.rooms || [];
    const q = search.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter(
      (r) =>
        r.roomNumber.toLowerCase().includes(q) ||
        r.wing.toLowerCase().includes(q) ||
        (r.householdName || '').toLowerCase().includes(q) ||
        r.guests.some((g) => g.fullName.toLowerCase().includes(q) || g.carrierCode.toLowerCase().includes(q))
    );
  }, [data?.rooms, search]);

  const headline = formatCoupleHeadline(data?.coupleNames, data?.weddingTitle);
  const tz = data?.venueTimezone || 'Asia/Kolkata';

  const pageBgCls = nightMode
    ? 'bg-[#131316] text-zinc-100 print:bg-white print:text-slate-950'
    : 'bg-slate-50 text-slate-900 print:bg-white print:text-slate-950';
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
    if (!slug || !token || updatingHamperRoomId) return;
    setUpdatingHamperRoomId(roomId);
    setHamperUpdateError(null);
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
      setHamperUpdateError(err?.message || 'Unable to update hamper status.');
    } finally {
      setUpdatingHamperRoomId(null);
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
            <div
              className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider ${
                nightMode ? 'text-emerald-300 print:text-teal-800' : 'text-teal-700'
              }`}
            >
              <BedDouble className="w-3.5 h-3.5 shrink-0" />
              <span>{t('title_hotel_desk')}</span>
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
              onClick={() => setNightMode((v) => !v)}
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
              onClick={() => typeof window !== 'undefined' && window.print()}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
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
              className="min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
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
            {/* KPI Summary Row (Rooms, Guests, Early Check-Ins, Verified IDs, Keys Issued, Welcome Hampers) */}
            <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 tabular-nums">
              {[
                {
                  label: t('label_assigned_rooms'),
                  value: `${data.stats?.assignedRooms || 0}/${data.stats?.totalRooms || 0}`,
                  accent: nightMode ? 'text-[#80ef80]' : 'text-teal-700',
                },
                { label: t('label_total_guests'), value: data.stats?.totalGuests || 0, accent: '' },
                {
                  label: t('label_early_checkins'),
                  value: data.stats?.earlyCheckIns || 0,
                  accent: nightMode ? 'text-amber-300' : 'text-amber-700',
                },
                {
                  label: t('label_verified_ids'),
                  value: `${data.stats?.verifiedIds || 0}/${data.stats?.totalGuests || 0}`,
                  accent: nightMode ? 'text-emerald-300' : 'text-emerald-700',
                },
                {
                  label: t('label_keys_handed_over'),
                  value: `${keysHandedOverCount}/${data.stats?.assignedRooms || data.stats?.totalRooms || 0}`,
                  accent: nightMode ? 'text-sky-300' : 'text-sky-700',
                },
                {
                  label: t('label_hampers_ready'),
                  value: hampersPlacedCount,
                  sub: `${hampersPendingCount} ${t('label_hampers_pending')}`,
                  accent: nightMode ? 'text-[#80ef80]' : 'text-teal-700',
                },
              ].map((stat) => (
                <div key={stat.label} className={`rounded-2xl border p-4 ${cardCls}`}>
                  <div className={`text-xs font-semibold ${mutedTextCls}`}>{stat.label}</div>
                  <div className={`text-2xl font-bold mt-1 ${stat.accent} print:text-slate-950`}>
                    {stat.value}
                  </div>
                  {'sub' in stat && stat.sub && (
                    <div className={`text-[11px] font-medium mt-0.5 ${mutedTextCls}`}>{stat.sub}</div>
                  )}
                </div>
              ))}
            </section>

            {hamperUpdateError && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  nightMode
                    ? 'bg-rose-950/60 border-rose-500/35 text-rose-200'
                    : 'bg-rose-50 border-rose-300 text-rose-900'
                }`}
              >
                {hamperUpdateError}
              </div>
            )}

            {/* Search Filter */}
            <div className="print:hidden relative max-w-md">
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

            {filteredRooms.length === 0 ? (
              <div className={`rounded-2xl border p-8 text-center text-sm ${cardCls} ${mutedTextCls}`}>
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
                            <span className={`ml-2 text-xs font-normal capitalize ${mutedTextCls}`}>
                              {r.unitType}
                            </span>
                          </div>
                          <p className={`text-xs ${mutedTextCls}`}>
                            {[r.wing, r.floor].filter(Boolean).join(' · ') || 'Main Wing'}
                          </p>
                        </div>
                        <div className="flex flex-wrap justify-end gap-1">
                          {r.earlyArrivalReserved && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                                nightMode ? 'bg-amber-500/15 text-amber-300' : 'bg-amber-500/15 text-amber-700'
                              }`}
                            >
                              {t('label_early_arrival_tag')}
                            </span>
                          )}
                          {r.keyHandedOver && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                                nightMode ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-500/15 text-emerald-700'
                              }`}
                            >
                              {t('label_key_handed')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className={`text-xs flex items-center gap-1.5 tabular-nums ${mutedTextCls}`}>
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {formatShortDate(r.checkInDate, tz)} → {formatShortDate(r.checkOutDate, tz)}
                        </span>
                      </div>

                      {/* Welcome Hamper Live Control */}
                      {r.householdName && (
                        <div className="flex items-center justify-between gap-2 print:hidden">
                          <span className={`text-xs font-semibold ${mutedTextCls}`}>
                            {t('label_welcome_hamper')}
                          </span>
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
                        </div>
                      )}

                      {r.householdName ? (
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
                                {(g.idNumber || g.idMaskedLast4) && (
                                  <div className={`text-[11px] tabular-nums ${mutedTextCls}`}>
                                    {g.idNumber || `XXXX-${g.idMaskedLast4}`}
                                  </div>
                                )}
                                {(g.carrierCode || g.arrivalTime) && (
                                  <div className={`text-[11px] tabular-nums ${mutedTextCls}`}>
                                    {[g.carrierCode, formatArrivalTime(g.arrivalTime, tz)].filter(Boolean).join(' · ')}
                                  </div>
                                )}
                              </div>
                              {g.hasIdDoc ? (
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
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className={`text-xs italic ${mutedTextCls}`}>{t('label_unassigned')}</p>
                      )}
                    </article>
                  ))}
                </div>

                {/* Desktop Table (lg+ and Print) */}
                <div className={`hidden lg:block print:block overflow-x-auto rounded-2xl border ${cardCls}`}>
                  <table className="w-full text-left text-xs tabular-nums min-w-[780px]">
                    <thead
                      className={
                        nightMode
                          ? 'bg-[#17181b] text-zinc-200 print:bg-slate-100 print:text-slate-900'
                          : 'bg-slate-100 text-slate-700'
                      }
                    >
                      <tr>
                        <th className="px-4 py-3 font-semibold">{t('label_room_unit')}</th>
                        <th className="px-4 py-3 font-semibold">{t('label_household_guests')}</th>
                        <th className="px-4 py-3 font-semibold">{t('label_checkin_checkout')}</th>
                        <th className="px-4 py-3 font-semibold">{t('label_arrival_flight')}</th>
                        <th className="px-4 py-3 font-semibold print:hidden">{t('label_welcome_hamper')}</th>
                        <th className="px-4 py-3 font-semibold text-right print:hidden">{t('label_id_status')}</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${nightMode ? 'divide-white/10 print:divide-slate-200' : 'divide-slate-200'}`}>
                      {filteredRooms.map((r) => (
                        <tr key={r.roomId} className={nightMode ? 'hover:bg-[#1c1c22]' : 'hover:bg-slate-50/70'}>
                          <td className="px-4 py-3 align-top">
                            <div className="font-bold text-sm">{r.roomNumber}</div>
                            <div className={`text-[11px] ${mutedTextCls}`}>
                              {[r.wing, r.floor].filter(Boolean).join(' · ') || 'Main'}
                            </div>
                            <div className="flex flex-wrap gap-1 mt-1">
                              {r.earlyArrivalReserved && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    nightMode ? 'bg-amber-500/15 text-amber-300' : 'bg-amber-500/15 text-amber-700'
                                  }`}
                                >
                                  {t('label_early_arrival_tag')}
                                </span>
                              )}
                              {r.lateCheckoutReserved && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    nightMode ? 'bg-sky-500/15 text-sky-300' : 'bg-sky-500/15 text-sky-700'
                                  }`}
                                >
                                  {t('label_late_checkout_tag')}
                                </span>
                              )}
                              {r.keyHandedOver && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    nightMode ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-500/15 text-emerald-700'
                                  }`}
                                >
                                  {t('label_key_handed')}
                                </span>
                              )}
                            </div>
                          </td>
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
                                      {g.idNumber
                                        ? ` · ${g.idNumber}`
                                        : g.idMaskedLast4
                                        ? ` · XXXX-${g.idMaskedLast4}`
                                        : ''}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ) : (
                              <span className={mutedTextCls}>{t('label_unassigned')}</span>
                            )}
                          </td>
                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            <div>{formatShortDate(r.checkInDate, tz)}</div>
                            <div className={`text-[11px] ${mutedTextCls}`}>→ {formatShortDate(r.checkOutDate, tz)}</div>
                          </td>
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
                          <td className="px-4 py-3 align-top print:hidden">
                            {r.householdName ? (
                              <select
                                aria-label={`${t('label_welcome_hamper')} · ${r.roomNumber}`}
                                disabled={updatingHamperRoomId === r.roomId}
                                value={r.hamperStatus || (r.hamperPlaced ? 'placed_in_room' : 'not_needed')}
                                onChange={(e) => void handleUpdateHamperStatus(r.roomId, e.target.value)}
                                className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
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
                              <span className={mutedTextCls}>—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 align-top text-right print:hidden">
                            <div className="flex flex-col items-end gap-1.5">
                              {r.guests.map((g) =>
                                g.hasIdDoc ? (
                                  <button
                                    key={g.memberId}
                                    type="button"
                                    onClick={() => void openGuestIdPreview(r, g)}
                                    className={`min-h-[44px] px-3 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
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

      {/* Press-and-Hold Watermarked Guest ID Proof Preview Modal */}
      {previewGuest && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 print:hidden"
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
