'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BedDouble,
  CalendarDays,
  Camera,
  Car,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Headphones,
  HeartHandshake,
  Home,
  MapPin,
  MessageCircle,
  Palette,
  PauseCircle,
  Phone,
  PlaneLanding,
  PlayCircle,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  UserRound,
  Users,
  Utensils,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingAbsoluteUrl, buildWeddingHref, copyTextSafe } from '@/weds/lib/routing';
import { getThemeCatalogEntry } from '@/weds/lib/themeEngine';
import { useWeddingTheme } from '../WeddingThemeProvider';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { LocalePillSwitcher } from '../LocalePillSwitcher';
import { GuestCeremonyDetailSheet } from '../guest/GuestCeremonyDetailSheet';
import { GuestBottomSheet } from '../guest/GuestBottomSheet';
import {
  HostMyPassSheet,
  HostPlannerConciergeSheet,
  HostRequestVipSheet,
  HostRoomNoteSheet,
  HostThemeConfirmSheet,
} from './HostConciergeSheets';
import { HostCoupleStorySheet } from './HostCoupleStorySheet';
import {
  buildWhatsAppHref,
  formatCeremonyTimeRange,
  formatOriginLabel,
  formatShortVenueTime,
  formatUnitLabel,
  getCountdownBadgeLabel,
  getWeddingParentsLine,
  groupCeremoniesByDay,
  isLocalGuestOrigin,
  resolveCeremonyDressSwatches,
} from '../shared/consumerHelpers';

type HostTab = 'home' | 'guests' | 'stays' | 'events';
type HostGuestPill = 'all' | 'confirmed' | 'maybe' | 'pending' | 'outstation';
type HostStaysSubTab = 'arrivals' | 'rooms';
type HostEventsSubTab = 'schedule' | 'moments';

interface HostCelebrationViewProps {
  slug: string;
  host: string;
  isPlannerPreview?: boolean;
}

/**
 * Phase 3A Luxury 5-Slot Host Lounge:
 * - Same calm, editorial mobile & desktop rhythm as the Guest app
 * - 5-slot bottom bar: `Home | Guests | [Planner] | Stays & Travel | Events & Moments`
 * - Minimal frosted top bar: Couple + Parents left, single `My Pass & Info` trigger right
 * - 100% `--wed-*` theme-token driven (zero hardcoded theme colors, zero raw HTML checkboxes)
 * - Preserves `NEXT_PUBLIC_API_URL` `EventSource` SSE wiring intact
 */
export function HostCelebrationView({
  slug,
  host,
  isPlannerPreview = false,
}: HostCelebrationViewProps) {
  const { setThemeTokens } = useWeddingTheme();
  const { activeLocale, largeText, toggleLargeText, t } = useWeddingLocale();

  const [activeTab, setActiveTab] = useState<HostTab>('home');
  const [guestPill, setGuestPill] = useState<HostGuestPill>('all');
  const [guestSearch, setGuestSearch] = useState('');
  const [guestTagFilter, setGuestTagFilter] = useState<string>('');
  const [selectedFamily, setSelectedFamily] = useState<any | null>(null);
  const [copiedTableQr, setCopiedTableQr] = useState(false);
  const [staysSubTab, setStaysSubTab] = useState<HostStaysSubTab>('arrivals');
  const [eventsSubTab, setEventsSubTab] = useState<HostEventsSubTab>('schedule');
  const [selectedDayKey, setSelectedDayKey] = useState<string>('');

  const [loading, setLoading] = useState(true);
  const [coexGuideOpen, setCoexGuideOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [weddingId, setWeddingId] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<any | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [photosVisibleCount, setPhotosVisibleCount] = useState(18);
  const [blessingsVisibleCount, setBlessingsVisibleCount] = useState(12);
  const [mediaFetchLimit, setMediaFetchLimit] = useState(80);
  const [blessingsFetchLimit, setBlessingsFetchLimit] = useState(100);

  // Calm Tactile Sheets
  const [myPassOpen, setMyPassOpen] = useState(false);
  const [plannerSheetOpen, setPlannerSheetOpen] = useState(false);
  const [vipRequestOpen, setVipRequestOpen] = useState(false);
  const [vipRequestError, setVipRequestError] = useState<string | null>(null);
  const [themeSheetOpen, setThemeSheetOpen] = useState(false);
  const [storySheetOpen, setStorySheetOpen] = useState(false);
  const [detailCeremony, setDetailCeremony] = useState<any | null>(null);
  const [roomNoteTarget, setRoomNoteTarget] = useState<{
    roomId?: string;
    householdName: string;
    primaryPhoneE164?: string;
    roomLabel?: string;
    existingNote?: string;
  } | null>(null);

  const loadHostDashboard = useCallback(async () => {
    try {
      const lookup = await weddingApiFetch(`/host/weddings/by-slug/${encodeURIComponent(slug)}`);
      const wid = lookup.weddingId;
      setWeddingId(wid);

      const data = await weddingApiFetch(
        `/host/weddings/${encodeURIComponent(wid)}/dashboard?mediaLimit=${mediaFetchLimit}&blessingsLimit=${blessingsFetchLimit}`
      );
      setDashboard(data);
      if (data?.wedding?.baseThemeTokens) {
        setThemeTokens(
          {
            ...data.wedding.baseThemeTokens,
            ...(data.wedding.customPaletteOverrides || {}),
          },
          data.wedding.themePresetKey
        );
      }
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to load Family Host Lounge.');
    } finally {
      setLoading(false);
    }
  }, [slug, setThemeTokens, mediaFetchLimit, blessingsFetchLimit]);

  useEffect(() => {
    loadHostDashboard();
  }, [loadHostDashboard]);

  // Live SSE updates across Host, Guest & Planner changes (Preserved NEXT_PUBLIC_API_URL wiring + backoff reconnect)
  useEffect(() => {
    if (!weddingId || typeof EventSource === 'undefined') {
      setSseConnected(false);
      return;
    }
    const streamUrl = `/api/wedding/host/weddings/${encodeURIComponent(weddingId)}/events/stream`;
    let closed = false;
    let es: EventSource | null = null;
    let retryTimer: number | null = null;
    let debounceTimer: number | null = null;
    let retryDelayMs = 2000;
    const refresh = () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        void loadHostDashboard();
      }, 400);
    };

    const connect = () => {
      if (closed) return;
      es = new EventSource(streamUrl, { withCredentials: true });
      es.onopen = () => {
        retryDelayMs = 2000;
        setSseConnected(true);
      };
      es.onerror = () => {
        setSseConnected(false);
        es?.close();
        es = null;
        if (!closed) {
          retryTimer = window.setTimeout(() => {
            retryDelayMs = Math.min(15000, retryDelayMs * 2);
            connect();
          }, retryDelayMs);
        }
      };
      es.addEventListener('family_member_joined', refresh);
      es.addEventListener('ceremony.status_changed', refresh);
      es.addEventListener('wedding.theme_published', refresh);
      es.addEventListener('wedding.theme_updated', refresh);
      es.addEventListener('rsvp.updated', refresh);
      es.addEventListener('room.published', refresh);
      es.addEventListener('room.updated', refresh);
      es.addEventListener('pickup.updated', refresh);
      es.addEventListener('host.guest_request_reviewed', refresh);
      es.addEventListener('guest.blessing_posted', refresh);
      es.addEventListener('media.moderated', refresh);
    };

    connect();
    return () => {
      closed = true;
      setSseConnected(false);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      es?.close();
    };
  }, [weddingId, loadHostDashboard]);

  const handleConfirmTheme = async (themeKey?: string) => {
    if (!weddingId) return;
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(`/host/weddings/${encodeURIComponent(weddingId)}/confirm-theme`, {
        method: 'POST',
        body: JSON.stringify(themeKey ? { themeKey } : {}),
      });
      setThemeSheetOpen(false);
      setNotice('Invitation theme & palette confirmed for guests.');
      await loadHostDashboard();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to confirm theme right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveProof = async () => {
    if (!weddingId) return;
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(`/host/weddings/${encodeURIComponent(weddingId)}/approve-proof`, {
        method: 'POST',
      });
      setNotice('Invitation proof approved — your planner can now send invites.');
      await loadHostDashboard();
    } catch (err: any) {
      setNotice(err?.message || 'Could not approve proof.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitVipRequest = async (payload: {
    householdName: string;
    primaryPhoneE164: string;
    side: 'bride' | 'groom' | 'both' | 'vip';
    estimatedSeats: number;
    notes: string;
  }) => {
    if (!weddingId) return;
    setBusy(true);
    setVipRequestError(null);
    try {
      await weddingApiFetch(`/host/weddings/${encodeURIComponent(weddingId)}/guest-requests`, {
        method: 'POST',
        body: JSON.stringify({
          householdName: payload.householdName,
          primaryPhoneE164: payload.primaryPhoneE164,
          side: payload.side,
          estimatedSeats: payload.estimatedSeats,
          notes: payload.notes || undefined,
        }),
      });
      setVipRequestOpen(false);
      setNotice('Special request sent to your Wedding Planner.');
      await loadHostDashboard();
    } catch (err: any) {
      setVipRequestError(err?.message || 'Unable to send request.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRoomNote = async (noteText: string) => {
    if (!weddingId || !roomNoteTarget) return;
    setBusy(true);
    setNotice(null);
    try {
      if (roomNoteTarget.roomId) {
        await weddingApiFetch(
          `/host/weddings/${encodeURIComponent(weddingId)}/rooms/${encodeURIComponent(roomNoteTarget.roomId)}/note`,
          {
            method: 'POST',
            body: JSON.stringify({ note: noteText }),
          }
        );
        setNotice(`Room note sent to Planner for ${roomNoteTarget.householdName}.`);
      } else {
        // Family has no assigned room yet: open WhatsApp to Lead Planner with prefilled note, or notify cleanly
        const plannerPhone =
          dashboard?.wedding?.hospitalityDirectory?.plannerConciergePhone ||
          dashboard?.wedding?.leadPartnerPhoneE164 ||
          dashboard?.wedding?.hospitalityDeskPhoneE164;
        if (plannerPhone) {
          const wa = buildWhatsAppHref(
            plannerPhone,
            `Host Room Request for ${roomNoteTarget.householdName}: ${noteText}`
          );
          if (wa) window.open(wa, '_blank', 'noopener,noreferrer');
          setNotice(`Opened WhatsApp to your Planner with the note for ${roomNoteTarget.householdName}.`);
        } else {
          setNotice(`Noted for ${roomNoteTarget.householdName}. Ask your planner to assign their room first.`);
        }
      }
      setRoomNoteTarget(null);
      await loadHostDashboard();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to save room note.');
    } finally {
      setBusy(false);
    }
  };

  const handleModeratePhoto = async (postId: string, moderationStatus: 'published' | 'hidden') => {
    if (!weddingId) return;
    setBusy(true);
    try {
      await weddingApiFetch(
        `/host/weddings/${encodeURIComponent(weddingId)}/media/${encodeURIComponent(postId)}/moderation`,
        {
          method: 'PATCH',
          body: JSON.stringify({ moderationStatus }),
        }
      );
      setNotice(moderationStatus === 'published' ? 'Photo published to Moments.' : 'Photo hidden from feed.');
      await loadHostDashboard();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update photo.');
    } finally {
      setBusy(false);
    }
  };

  const handleModerateBlessing = async (blessingId: string, nextStatus: 'published' | 'hidden') => {
    if (!weddingId) return;
    setBusy(true);
    try {
      await weddingApiFetch(
        `/host/weddings/${encodeURIComponent(weddingId)}/blessings/${encodeURIComponent(blessingId)}/moderation`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      setNotice(nextStatus === 'hidden' ? 'Blessing hidden.' : 'Blessing restored.');
      await loadHostDashboard();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update blessing.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    await weddingApiFetch(`/${encodeURIComponent(slug)}/session/logout`, {
      method: 'POST',
      body: JSON.stringify({ clearPlanner: false }),
    }).catch(() => { });
    window.location.href = buildWeddingHref(host, slug, '');
  };

  const wedding = dashboard?.wedding;
  const venueTz = wedding?.venueTimezone || 'Asia/Kolkata';
  const catering = dashboard?.catering || {};
  const cateringBreakdown = dashboard?.cateringBreakdown || null;
  const ceremonies: any[] = dashboard?.ceremonies || [];
  const households: any[] = dashboard?.households || [];
  const rooms: any[] = dashboard?.roomsOverview || [];
  const pickups: any[] = dashboard?.pickupTracker || [];
  const liveFeed: any[] = dashboard?.liveFeed || [];
  const guestRequests: any[] = dashboard?.guestRequests || [];
  const guestCamPhotos: any[] = dashboard?.guestCamPhotos || [];
  const blessings: any[] = dashboard?.blessingsFeed || [];
  const pendingMediaCount = Number(
    dashboard?.pendingMediaCount ??
    guestCamPhotos.filter((p) => p.moderationStatus === 'pending_review').length
  );

  const confirmedHouseholds = useMemo(
    () => households.filter((h) => h.rsvpStatus === 'confirmed' || h.rsvpStatus === 'partial'),
    [households]
  );
  const maybeHouseholds = useMemo(
    () => households.filter((h) => h.rsvpStatus === 'maybe'),
    [households]
  );
  const pendingHouseholds = useMemo(
    () => households.filter((h) => h.rsvpStatus === 'pending'),
    [households]
  );
  const outstationHouseholds = useMemo(
    () => households.filter((h) => !isLocalGuestOrigin(h)),
    [households]
  );

  const distinctGuestTags = useMemo(() => {
    const s = new Set<string>();
    for (const hh of households) {
      for (const t of hh.customTags || []) {
        const clean = String(t || '').trim();
        if (clean) s.add(clean);
      }
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [households]);

  const filteredHouseholds = useMemo(() => {
    let list = households;
    if (guestPill === 'confirmed') list = confirmedHouseholds;
    else if (guestPill === 'maybe') list = maybeHouseholds;
    else if (guestPill === 'pending') list = pendingHouseholds;
    else if (guestPill === 'outstation') list = outstationHouseholds;

    if (guestTagFilter) {
      list = list.filter((hh: any) => Array.isArray(hh.customTags) && hh.customTags.includes(guestTagFilter));
    }

    const q = guestSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((hh: any) => {
      if (String(hh.householdName || '').toLowerCase().includes(q)) return true;
      if (String(hh.primaryPhoneE164 || '').toLowerCase().includes(q)) return true;
      if (String(hh.city || '').toLowerCase().includes(q)) return true;
      if (Array.isArray(hh.customTags) && hh.customTags.some((t: string) => t.toLowerCase().includes(q))) return true;
      return (hh.members || []).some((m: any) => String(m.fullName || '').toLowerCase().includes(q));
    });
  }, [guestPill, guestTagFilter, guestSearch, households, confirmedHouseholds, maybeHouseholds, pendingHouseholds, outstationHouseholds]);

  const handleToggleTableQr = async () => {
    if (!weddingId) return;
    setBusy(true);
    setNotice(null);
    try {
      const nextEnabled = wedding?.tableQrEnabled === false;
      await weddingApiFetch(`/host/weddings/${encodeURIComponent(weddingId)}/table-qr`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      setNotice(nextEnabled ? 'Table QR uploads resumed.' : 'Table QR uploads paused.');
      await loadHostDashboard();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to update Table QR status right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyTableQrUrl = async () => {
    if (!wedding?.tableQrToken) return;
    const url = buildWeddingAbsoluteUrl(
      slug,
      `upload?t=${encodeURIComponent(String(wedding.tableQrToken))}`,
      host
    );
    if (await copyTextSafe(url)) {
      setCopiedTableQr(true);
      setNotice('Table QR camera upload link copied.');
      window.setTimeout(() => setCopiedTableQr(false), 1800);
    }
  };

  const roomsByHouseholdId = useMemo(() => {
    const map = new Map<string, any>();
    for (const r of rooms) {
      if (r.assignedHouseholdId) {
        map.set(String(r.assignedHouseholdId), r);
      }
    }
    return map;
  }, [rooms]);

  const pickupLookup = useMemo(() => {
    const byHouseholdId = new Map<string, any>();
    const byHouseholdName = new Map<string, any>();
    for (const batch of pickups) {
      for (const stop of batch.memberStops || []) {
        if (stop.householdId) {
          byHouseholdId.set(String(stop.householdId), batch);
        }
        if (stop.householdName) {
          byHouseholdName.set(String(stop.householdName).toLowerCase(), batch);
        }
      }
    }
    return { byHouseholdId, byHouseholdName };
  }, [pickups]);

  const outstationArrivals = useMemo(() => {
    const items: Array<{
      id: string;
      householdName: string;
      originLabel: string;
      memberName: string;
      mode: string;
      carrierCode?: string;
      arrivalTime?: string;
      driverBatch?: any;
    }> = [];
    for (const hh of outstationHouseholds) {
      const batch =
        pickupLookup.byHouseholdId.get(String(hh._id)) ||
        pickupLookup.byHouseholdName.get(String(hh.householdName || '').toLowerCase());
      const legsFound: any[] = [];
      for (const m of hh.members || []) {
        for (const arr of m.travelLegs || []) {
          if (arr && arr.direction !== 'departure') {
            legsFound.push({ memberName: m.fullName, leg: arr });
          }
        }
      }
      if (legsFound.length > 0) {
        for (let i = 0; i < legsFound.length; i++) {
          const entry = legsFound[i];
          items.push({
            id: `${String(hh._id)}-arr-${i}`,
            householdName: hh.householdName,
            originLabel: formatOriginLabel(hh.guestOrigin),
            memberName: entry.memberName,
            mode: entry.leg.mode || 'flight',
            carrierCode: entry.leg.carrierCode,
            arrivalTime: entry.leg.arrivalTime,
            driverBatch: batch,
          });
        }
      } else {
        items.push({
          id: `${String(hh._id)}-pending`,
          householdName: hh.householdName,
          originLabel: formatOriginLabel(hh.guestOrigin),
          memberName: `${(hh.members || []).length || 1} Guests`,
          mode: 'pending',
          driverBatch: batch,
        });
      }
    }
    return items.sort(
      (a, b) =>
        new Date(a.arrivalTime || '2099-01-01').getTime() -
        new Date(b.arrivalTime || '2099-01-01').getTime()
    );
  }, [outstationHouseholds, pickupLookup]);

  const dayGroups = useMemo(() => groupCeremoniesByDay(ceremonies, venueTz), [ceremonies, venueTz]);

  useEffect(() => {
    if (dayGroups.length > 0 && !dayGroups.some((g) => g.dateKey === selectedDayKey)) {
      setSelectedDayKey(dayGroups[0].dateKey);
    }
  }, [dayGroups, selectedDayKey]);

  const activeCeremony = useMemo(() => {
    const now = Date.now();
    const live = ceremonies.find((c) => {
      const s = new Date(c.startTime).getTime();
      const e = new Date(c.endTime || c.startTime).getTime() + (c.delayMinutes || 0) * 60000;
      return s <= now && now <= e;
    });
    if (live) return live;
    return ceremonies.find((c) => new Date(c.startTime).getTime() >= now) || ceremonies[0] || null;
  }, [ceremonies]);

  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center p-6 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)]">
        <div className="weds-ornamental-card rounded-3xl px-6 py-4 text-sm text-[color:var(--wed-muted-ink)]">
          {t('msg_opening_host_lounge')}
        </div>
      </div>
    );
  }

  if (error || !wedding) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center p-6 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)]">
        <div className="weds-ornamental-card max-w-md rounded-3xl p-6 text-center space-y-3">
          <p className="text-sm font-semibold">{error || t('msg_unable_host_lounge')}</p>
          <Link
            href={buildWeddingHref(host, slug)}
            className="inline-flex min-h-[44px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold items-center"
          >
            {t('cta_return_invitation')}
          </Link>
        </div>
      </div>
    );
  }

  const coupleTitle = `${wedding.coupleNames?.partner1 || ''} & ${wedding.coupleNames?.partner2 || ''}`.trim();
  const parentsLine = getWeddingParentsLine(wedding);
  const countdownLabel = getCountdownBadgeLabel(
    wedding.startDate,
    wedding.endDate,
    wedding.status,
    venueTz
  );
  const assignedRoomsCount = rooms.filter((r) => Boolean(r.assignedHouseholdId)).length;
  const activeThemeEntry = getThemeCatalogEntry(wedding.themePresetKey);
  const activeDayGroup = dayGroups.find((g) => g.dateKey === selectedDayKey) || dayGroups[0] || null;
  const isViewOnlyHost = wedding.myAccess === 'view';
  const canApproveThemes = !isViewOnlyHost && wedding.hostPermissions?.canApproveThemes !== false;
  const canManageGuestRequests =
    !isViewOnlyHost && wedding.hostPermissions?.canManageGuestRequests !== false;
  const canModerateMoments = !isViewOnlyHost && wedding.hostPermissions?.canModerateMoments !== false;
  const totalBlessingsAvailable = Math.max(blessings.length, Number(dashboard?.totalBlessingsCount || 0));

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)]">
      {/* Minimal Frosted Host Top Bar (Matches Guest Shell) */}
      <header
        className="sticky top-0 z-30 border-b border-[color:var(--wed-border-subtle)] backdrop-blur-md"
        style={{ backgroundColor: 'var(--wed-glass-bg)' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Left: Couple + Host Lounge Subtitle */}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="weds-editorial-heading text-base sm:text-lg font-semibold truncate block leading-tight">
                {coupleTitle}
              </span>
              <span
                title={sseConnected ? t('label_live_sync') : t('label_syncing')}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0 ${
                  sseConnected
                    ? 'bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)]'
                    : 'bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)]'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${sseConnected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`} />
                <span className="hidden sm:inline">{sseConnected ? t('badge_live') : t('label_syncing')}</span>
              </span>
            </div>
            <p className="text-xs text-[color:var(--wed-muted-ink)] truncate leading-tight mt-0.5">
              {parentsLine || t('label_family_host_lounge')}
            </p>
          </div>

          {/* Center Desktop 5-Slot Navigation (lg+ so iPad Portrait stays uncluttered with floating pill dock) */}
          <nav aria-label="Host navigation" className="hidden lg:flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className={`px-3 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${activeTab === 'home'
                ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
                }`}
            >
              <Home className="w-4 h-4" />
              <span>{t('nav_home')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('guests')}
              className={`px-3 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${activeTab === 'guests'
                ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
                }`}
            >
              <Users className="w-4 h-4" />
              <span>{t('nav_guests')}</span>
            </button>
            <button
              type="button"
              onClick={() => setPlannerSheetOpen(true)}
              className="px-3 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 text-[color:var(--wed-primary)] bg-[color:var(--wed-primary)]/10 hover:bg-[color:var(--wed-primary)]/18 transition-colors cursor-pointer"
            >
              <Headphones className="w-4 h-4" />
              <span>{t('nav_planner_short')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('stays')}
              className={`px-3 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${activeTab === 'stays'
                ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
                }`}
            >
              <BedDouble className="w-4 h-4" />
              <span>{t('nav_stays_travel')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('events')}
              className={`px-3 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${activeTab === 'events'
                ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
                }`}
            >
              <CalendarDays className="w-4 h-4" />
              <span>{t('nav_events_moments')}</span>
            </button>
          </nav>

          {/* Right: Elder Aa Toggle, Locale Pill & My Pass & Info */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleLargeText}
              aria-pressed={largeText}
              aria-label={largeText ? 'Standard text size' : 'Larger easy-read text'}
              className={`min-h-[44px] min-w-[44px] px-2.5 rounded-full border text-xs font-bold transition-colors cursor-pointer ${largeText
                ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                : 'border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] hover:bg-[color:var(--wed-accent)]/12'
                }`}
            >
              Aa
            </button>

            <div>
              <LocalePillSwitcher />
            </div>

            <button
              type="button"
              onClick={() => setMyPassOpen(true)}
              className="min-h-[44px] px-3 sm:px-3.5 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer hover:bg-[color:var(--wed-accent)]/12 transition-colors"
            >
              <UserRound className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
              <span className="hidden sm:inline">{t('label_my_pass_info')}</span>
              <span className="sm:hidden">{t('btn_pass_short')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-28 lg:pb-12 space-y-5">
        {isViewOnlyHost && (
          <div className="rounded-2xl px-4 py-3 bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)] text-xs sm:text-sm font-medium flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{t('msg_host_view_only')}</span>
          </div>
        )}

        {notice && (
          <div className="rounded-2xl px-4 py-3 bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)] text-xs sm:text-sm font-semibold flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs underline cursor-pointer shrink-0"
            >
              {t('cta_dismiss')}
            </button>
          </div>
        )}

        {/* ====================================================================
         * TAB 1: HOME — Live Wedding Pulse & Approvals
         * ================================================================== */}
        {activeTab === 'home' && (
          <div className="space-y-5">
            {/* Calm Welcome Hero */}
            <section className="weds-ornamental-card rounded-[28px] p-5 sm:p-7 text-center space-y-2">
              <div className="flex justify-center">
                <span className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] weds-tabular">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{countdownLabel}</span>
                </span>
              </div>
              <h1 className="weds-editorial-heading text-2xl sm:text-4xl font-semibold tracking-tight">
                {wedding.coupleNames?.partner1}{' '}
                <span className="italic text-[color:var(--wed-accent)]">&amp;</span>{' '}
                {wedding.coupleNames?.partner2}
              </h1>
              {parentsLine && (
                <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">{parentsLine}</p>
              )}
            </section>

            {/* Our Story & Family Editor / Viewer Launcher */}
            <button
              type="button"
              onClick={() => setStorySheetOpen(true)}
              className="w-full text-left weds-ornamental-card rounded-[24px] p-4 sm:p-5 flex items-center justify-between gap-3.5 cursor-pointer hover:border-[color:var(--wed-primary)]/45 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-2xl bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] inline-flex items-center justify-center shrink-0">
                  <HeartHandshake className="w-5 h-5" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-accent)]">
                      {t('label_our_story_family')}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        wedding?.coupleStory?.enabled
                          ? 'bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)]'
                          : 'bg-[color:var(--wed-badge-neutral-bg)] text-[color:var(--wed-badge-neutral-ink)]'
                      }`}
                    >
                      {wedding?.coupleStory?.enabled ? t('badge_active') : t('badge_paused')}
                    </span>
                  </div>
                  <p className="weds-editorial-heading text-lg font-semibold text-[color:var(--wed-ink)] truncate">
                    {wedding?.coupleStory?.headline?.trim() || coupleTitle}
                  </p>
                  <p className="text-xs text-[color:var(--wed-muted-ink)] truncate weds-tabular">
                    {wedding?.coupleStory?.milestones?.length || 0} {t('tab_our_story')} ·{' '}
                    {wedding?.coupleStory?.keyPeople?.length || 0} {t('tab_meet_families')}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[color:var(--wed-muted-ink)] shrink-0" />
            </button>

            {/* Host Lounge CoEx Companion Card (strictly shown when senderMode === 'host_coex') */}
            {dashboard?.senderStatus?.senderMode === 'host_coex' && (
              <section className="weds-ornamental-card rounded-[24px] p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <MessageCircle className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
                      <h2 className="text-sm sm:text-base font-semibold text-[color:var(--wed-ink)]">
                        {t('title_coex_companion')}
                      </h2>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          dashboard.senderStatus.connectionStatus === 'offboarded_reconnecting'
                            ? 'bg-[color:var(--wed-badge-danger-bg)] text-[color:var(--wed-badge-danger-ink)]'
                            : 'bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)]'
                        }`}
                      >
                        {dashboard.senderStatus.connectionStatus === 'offboarded_reconnecting'
                          ? t('badge_coex_offboarded')
                          : t('badge_coex_connected')}
                      </span>
                      {dashboard.senderStatus.coexHeartbeatLevel === 'urgent' && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[color:var(--wed-badge-danger-bg)] text-[color:var(--wed-badge-danger-ink)]">
                          {t('badge_coex_heartbeat_urgent')}
                        </span>
                      )}
                      {dashboard.senderStatus.coexHeartbeatLevel === 'warning' && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)]">
                          {t('badge_coex_heartbeat_warn')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[color:var(--wed-muted-ink)] leading-relaxed">
                      {t('subtitle_coex_companion')}
                      {dashboard.senderStatus.displayPhoneNumber
                        ? ` (${dashboard.senderStatus.displayPhoneNumber})`
                        : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCoexGuideOpen((v) => !v)}
                    className="min-h-[44px] px-3.5 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-bg)] text-xs font-semibold text-[color:var(--wed-ink)] inline-flex items-center gap-1.5 cursor-pointer shrink-0 hover:border-[color:var(--wed-primary)]"
                  >
                    <ShieldCheck className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
                    <span>
                      {coexGuideOpen ? t('cta_hide_guide') : t('cta_coex_disconnect_guide')}
                    </span>
                  </button>
                </div>

                {(dashboard.senderStatus.coexHeartbeatLevel === 'warning' ||
                  dashboard.senderStatus.coexHeartbeatLevel === 'urgent' ||
                  dashboard.senderStatus.connectionStatus === 'offboarded_reconnecting') && (
                  <div className="rounded-2xl px-3.5 py-2.5 bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)] text-xs font-medium flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{t('msg_coex_heartbeat_warning')}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="rounded-2xl border border-[color:var(--wed-accent)]/20 bg-[color:var(--wed-bg)]/60 px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-xs text-[color:var(--wed-muted-ink)]">
                      {t('label_coex_last_active')}
                    </span>
                    <span className="text-xs font-semibold text-[color:var(--wed-ink)] weds-tabular">
                      {typeof dashboard.senderStatus.coexDaysSinceActivity === 'number'
                        ? `${dashboard.senderStatus.coexDaysSinceActivity} ${t('label_coex_days_ago')}`
                        : t('label_coex_never_synced')}
                    </span>
                  </div>
                  <div className="rounded-2xl border border-[color:var(--wed-accent)]/20 bg-[color:var(--wed-bg)]/60 px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-xs text-[color:var(--wed-muted-ink)]">
                      {t('label_coex_free_replies')}
                    </span>
                    <span className="text-xs font-semibold text-[color:var(--wed-ink)] weds-tabular">
                      {Number(dashboard.senderStatus.monthlyServiceReplyCount || 0)} /{' '}
                      {Number(dashboard.senderStatus.monthlyFreeServiceLimit || 1000)}
                    </span>
                  </div>
                </div>

                {coexGuideOpen && (
                  <div className="rounded-2xl border border-[color:var(--wed-accent)]/25 bg-[color:var(--wed-bg)] px-3.5 py-3 text-xs text-[color:var(--wed-ink)] leading-relaxed">
                    {t('msg_coex_disconnect_steps')}
                  </div>
                )}
              </section>
            )}

            {/* Glanceable 3-KPI Strip — concise mobile labels so 360px phones & Aa large-text stay crisp */}
            <section className="grid grid-cols-3 gap-2 sm:gap-4">
              <button
                type="button"
                onClick={() => {
                  setGuestPill('confirmed');
                  setActiveTab('guests');
                }}
                className="min-w-0 weds-ornamental-card rounded-[20px] sm:rounded-[22px] p-2.5 sm:p-5 text-center space-y-1 cursor-pointer hover:border-[color:var(--wed-primary)]/45 transition-colors"
              >
                <p className="text-[10.5px] sm:text-xs font-semibold sm:uppercase sm:tracking-wider text-[color:var(--wed-muted-ink)] leading-tight">
                  <span className="sm:hidden">{t('label_rsvps_short')}</span>
                  <span className="hidden sm:inline">{t('label_confirmed_rsvps')}</span>
                </p>
                <p className="weds-editorial-heading text-xl sm:text-3xl font-bold text-[color:var(--wed-primary)] weds-tabular">
                  {catering.totalAttendingPax ?? catering.totalConfirmedPax ?? confirmedHouseholds.length}
                </p>
                <p className="text-[10.5px] sm:text-[11px] text-[color:var(--wed-muted-ink)] weds-tabular truncate">
                  {confirmedHouseholds.length}/{households.length} {t('label_families')}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStaysSubTab('rooms');
                  setActiveTab('stays');
                }}
                className="min-w-0 weds-ornamental-card rounded-[20px] sm:rounded-[22px] p-2.5 sm:p-5 text-center space-y-1 cursor-pointer hover:border-[color:var(--wed-primary)]/45 transition-colors"
              >
                <p className="text-[10.5px] sm:text-xs font-semibold sm:uppercase sm:tracking-wider text-[color:var(--wed-muted-ink)] leading-tight">
                  <span className="sm:hidden">{t('label_rooms_short')}</span>
                  <span className="hidden sm:inline">{t('label_rooms_assigned')}</span>
                </p>
                <p className="weds-editorial-heading text-xl sm:text-3xl font-bold text-[color:var(--wed-primary)] weds-tabular">
                  {assignedRoomsCount}
                </p>
                <p className="text-[10.5px] sm:text-[11px] text-[color:var(--wed-muted-ink)] weds-tabular truncate">
                  {assignedRoomsCount}/{rooms.length} {t('label_of_total')}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStaysSubTab('arrivals');
                  setActiveTab('stays');
                }}
                className="min-w-0 weds-ornamental-card rounded-[20px] sm:rounded-[22px] p-2.5 sm:p-5 text-center space-y-1 cursor-pointer hover:border-[color:var(--wed-primary)]/45 transition-colors"
              >
                <p className="text-[10.5px] sm:text-xs font-semibold sm:uppercase sm:tracking-wider text-[color:var(--wed-muted-ink)] leading-tight">
                  <span className="sm:hidden">{t('label_pickups_short')}</span>
                  <span className="hidden sm:inline">{t('label_pickups_scheduled')}</span>
                </p>
                <p className="weds-editorial-heading text-xl sm:text-3xl font-bold text-[color:var(--wed-primary)] weds-tabular">
                  {pickups.length}
                </p>
                <p className="text-[10.5px] sm:text-[11px] text-[color:var(--wed-muted-ink)] weds-tabular truncate">
                  {outstationHouseholds.length} {t('label_outstation')}
                </p>
              </button>
            </section>

            {/* Desktop 2-Col Split: Ceremony + Theme Approval Left, Live Updates Right */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 space-y-5">
                {/* Active / Upcoming Ceremony Card */}
                {activeCeremony && (
                  <section className="weds-ornamental-card rounded-[26px] p-5 space-y-3.5">
                    {(activeCeremony.delayMinutes > 0 || activeCeremony.usingBackupVenue) && (
                      <div className="rounded-2xl px-3.5 py-2.5 bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)] text-xs font-semibold flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          {activeCeremony.usingBackupVenue
                            ? `${t('label_venue_updated_to')} ${activeCeremony.backupVenueName}`
                            : `${t('label_delayed_by')} ${activeCeremony.delayMinutes} ${t('label_minutes')}`}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('label_next_ceremony')}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setDetailCeremony(activeCeremony)}
                        className="text-xs font-semibold text-[color:var(--wed-primary)] inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <span>{t('cta_details')}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="space-y-1">
                      <h2 className="weds-editorial-heading text-2xl font-semibold">
                        {activeCeremony.localizedTitle?.[activeLocale] || activeCeremony.title}
                      </h2>
                      {(() => {
                        const fmt = formatCeremonyTimeRange(
                          activeCeremony.startTime,
                          activeCeremony.endTime,
                          activeCeremony.delayMinutes || 0,
                          venueTz
                        );
                        const activeVenue =
                          activeCeremony.usingBackupVenue && activeCeremony.backupVenueName
                            ? activeCeremony.backupVenueName
                            : activeCeremony.venueName;
                        return (
                          <p className="text-sm text-[color:var(--wed-muted-ink)] weds-tabular">
                            {fmt.dayLabel} · {fmt.rangeLabel} · {activeVenue}
                          </p>
                        );
                      })()}
                    </div>
                  </section>
                )}

                {/* 1-Tap Invitation Theme & Design Confirmation Card */}
                <section className="weds-ornamental-card rounded-[26px] p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-accent)]">
                        <Palette className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
                        <span>{t('label_invite_theme_design')}</span>
                      </div>
                      <h2 className="weds-editorial-heading text-xl font-semibold">
                        {activeThemeEntry.name}
                      </h2>
                      <p className="text-xs text-[color:var(--wed-muted-ink)]">
                        {activeThemeEntry.tradition}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold shrink-0 ${wedding.themeConfirmedByHost
                        ? 'bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)]'
                        : 'bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)]'
                        }`}
                    >
                      {wedding.themeConfirmedByHost ? t('label_rsvp_confirmed') : t('badge_pending_approval')}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {canApproveThemes && !wedding.themeConfirmedByHost && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleConfirmTheme()}
                        className="min-h-[44px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{t('cta_confirm_theme')}</span>
                      </button>
                    )}

                    {canApproveThemes && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setThemeSheetOpen(true)}
                        className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] text-xs sm:text-sm font-semibold cursor-pointer"
                      >
                        {wedding.themeConfirmedByHost ? t('cta_change_theme') : t('cta_explore_themes')}
                      </button>
                    )}

                    {!isViewOnlyHost && !wedding.eSignApproval?.approved && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleApproveProof}
                        className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                        <span>{t('cta_approve_proof')}</span>
                      </button>
                    )}

                    {!canApproveThemes && (
                      <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium bg-[color:var(--wed-badge-neutral-bg)] text-[color:var(--wed-badge-neutral-ink)]">
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('msg_managed_by_planner')}</span>
                      </span>
                    )}
                  </div>
                </section>
              </div>

              {/* Planner & Family Updates Feed */}
              <div className="lg:col-span-5">
                <section className="weds-ornamental-card rounded-[26px] p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="weds-editorial-heading text-lg font-semibold">{t('label_recent_updates')}</h2>
                  </div>

                  {liveFeed.length === 0 ? (
                    <p className="text-sm text-[color:var(--wed-muted-ink)]">
                      {t('msg_recent_updates_empty')}
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {liveFeed.slice(0, 6).map((item: any, idx: number) => (
                        <div
                          key={String(item._id || idx)}
                          className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 px-3.5 py-3 space-y-1"
                        >
                          <p className="text-sm text-[color:var(--wed-ink)] leading-snug">
                            {item.summary}
                          </p>
                          <p className="text-[11px] text-[color:var(--wed-muted-ink)] weds-tabular">
                            {item.actorName ? `${item.actorName} · ` : ''}
                            {formatShortVenueTime(item.createdAt, venueTz)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          </div>
        )}

        {/* ====================================================================
         * TAB 2: GUESTS — RSVP & Family Pulse + Key Host Controls
         * ================================================================== */}
        {activeTab === 'guests' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h1 className="weds-editorial-heading text-2xl sm:text-3xl font-semibold">
                  {t('title_guests_rsvps')}
                </h1>
                <p className="text-sm text-[color:var(--wed-muted-ink)]">
                  {t('msg_guests_rsvps_sub')}
                </p>
              </div>
              {canManageGuestRequests ? (
                <button
                  type="button"
                  onClick={() => {
                    setVipRequestError(null);
                    setVipRequestOpen(true);
                  }}
                  className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <UserPlus className="w-4 h-4 shrink-0" />
                  <span>{t('cta_request_vip_note')}</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium bg-[color:var(--wed-badge-neutral-bg)] text-[color:var(--wed-badge-neutral-ink)] shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('msg_managed_by_planner')}</span>
                </span>
              )}
            </div>

            {/* Catering & Dietary Snapshot Card */}
            {cateringBreakdown && (
              <section className="weds-ornamental-card rounded-[24px] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Utensils className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
                    <h2 className="weds-editorial-heading text-lg font-semibold">
                      {t('label_catering_dietary')}
                    </h2>
                  </div>
                  <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)] weds-tabular">
                    {cateringBreakdown.totalAttendingGuests} {t('label_attending_guests')}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-center weds-tabular">
                  {[
                    { label: t('label_diet_veg'), val: cateringBreakdown.vegCount ?? 0 },
                    { label: t('label_diet_jain'), val: cateringBreakdown.jainCount ?? 0 },
                    { label: t('label_chauvihar'), val: cateringBreakdown.chauviharCount ?? 0 },
                    { label: t('label_diet_nonveg'), val: cateringBreakdown.nonVegCount ?? 0 },
                    { label: t('label_diet_kids'), val: cateringBreakdown.kidsCount ?? 0 },
                    { label: t('label_diet_bar'), val: cateringBreakdown.barGuestsCount ?? 0 },
                    { label: t('pill_maybe_short'), val: cateringBreakdown.maybePax ?? catering.totalMaybePax ?? 0 },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 px-3 py-2.5"
                    >
                      <p className="text-lg font-bold text-[color:var(--wed-ink)]">{item.val}</p>
                      <p className="text-[11px] font-medium text-[color:var(--wed-muted-ink)]">{item.label}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Search Bar + Status Pills (`All | Confirmed | Maybe | Pending | Outstation/NRI`) */}
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[color:var(--wed-muted-ink)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={guestSearch}
                  onChange={(e) => setGuestSearch(e.target.value)}
                  placeholder={t('ph_search_guest_family')}
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-full bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-sm text-[color:var(--wed-ink)] placeholder:text-[color:var(--wed-muted-ink)]/75 focus:outline-none focus:border-[color:var(--wed-primary)]"
                />
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
                {(
                  [
                    { key: 'all', label: `${t('pill_all')} (${households.length})` },
                    { key: 'confirmed', label: `${t('label_rsvp_confirmed')} (${confirmedHouseholds.length})` },
                    { key: 'maybe', label: `${t('pill_maybe')} (${maybeHouseholds.length})` },
                    { key: 'pending', label: `${t('label_rsvp_pending')} (${pendingHouseholds.length})` },
                    { key: 'outstation', label: `${t('pill_outstation_nri')} (${outstationHouseholds.length})` },
                  ] as Array<{ key: HostGuestPill; label: string }>
                ).map((pill) => {
                  const active = guestPill === pill.key;
                  return (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => setGuestPill(pill.key)}
                      className={`min-h-[44px] px-4 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer weds-tabular ${active
                        ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                        : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                        }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>
              {distinctGuestTags.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setGuestTagFilter('')}
                    className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer border ${
                      !guestTagFilter
                        ? 'bg-[color:var(--wed-ink)] text-[color:var(--wed-bg)] border-transparent'
                        : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-muted-ink)] border-[color:var(--wed-accent)]/25'
                    }`}
                  >
                    {t('pill_all_subtags')}
                  </button>
                  {distinctGuestTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setGuestTagFilter((prev) => (prev === tag ? '' : tag))}
                      className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer border ${
                        guestTagFilter === tag
                          ? 'bg-[color:var(--wed-accent)] text-[color:var(--wed-accent-ink)] border-transparent'
                          : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/25'
                      }`}
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Clean Family Cards (Click to open full Family Detail Sheet) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredHouseholds.map((hh) => {
                const headcount = (hh.members || []).length || hh.invitedSeatCap || 1;
                const originLabel = formatOriginLabel(hh.guestOrigin);
                const isPending = hh.rsvpStatus === 'pending';
                const ticketCount = Array.isArray(hh.ticketAttachments) ? hh.ticketAttachments.length : 0;
                const personalUrl = hh.accessToken
                  ? buildWeddingAbsoluteUrl(slug, `g/${hh.accessToken}`, host)
                  : buildWeddingAbsoluteUrl(slug, '', host);
                const reminderText = `Namaste ${hh.salutation ? `${hh.salutation} ` : ''}${hh.householdName}! We warmly look forward to celebrating ${coupleTitle}'s wedding with you. Please confirm your attendance here: ${personalUrl}`;
                const waHref = buildWhatsAppHref(hh.primaryPhoneE164, reminderText);

                return (
                  <article
                    key={String(hh._id)}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedFamily(hh)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedFamily(hh);
                      }
                    }}
                    className="weds-ornamental-card rounded-[24px] p-4 flex flex-col gap-3 cursor-pointer hover:border-[color:var(--wed-primary)]/45 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <p className="text-base font-semibold text-[color:var(--wed-ink)] leading-snug">
                          {hh.salutation ? `${hh.salutation} ` : ''}
                          {hh.householdName}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[color:var(--wed-muted-ink)] weds-tabular">
                          <span>
                            {headcount} {headcount === 1 ? t('label_guest_singular') : t('label_guests_plural')}
                          </span>
                          <span>·</span>
                          <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[color:var(--wed-badge-neutral-bg)] text-[color:var(--wed-badge-neutral-ink)]">
                            {originLabel}
                          </span>
                          {ticketCount > 0 && (
                            <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)]">
                              {ticketCount} {ticketCount === 1 ? t('label_ticket_singular') : t('label_tickets_plural')}
                            </span>
                          )}
                          {(hh.customTags || []).slice(0, 2).map((tag: string) => (
                            <span key={tag} className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold bg-[color:var(--wed-primary)]/10 text-[color:var(--wed-primary)]">
                              #{tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize shrink-0 ${isPending
                          ? 'bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)]'
                          : hh.rsvpStatus === 'declined'
                            ? 'bg-[color:var(--wed-badge-neutral-bg)] text-[color:var(--wed-badge-neutral-ink)]'
                            : 'bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)]'
                          }`}
                      >
                        {isPending
                          ? t('label_rsvp_pending')
                          : hh.rsvpStatus === 'confirmed'
                            ? t('label_rsvp_confirmed')
                            : hh.rsvpStatus === 'declined'
                              ? t('label_rsvp_declined')
                              : hh.rsvpStatus === 'maybe'
                                ? t('pill_maybe')
                                : hh.rsvpStatus}
                      </span>
                    </div>

                    {isPending && hh.primaryPhoneE164 && (
                      <div className="mt-auto flex flex-wrap gap-2 pt-1">
                        {waHref && (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="flex-1 min-h-[44px] px-3.5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                          >
                            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{t('cta_whatsapp_reminder')}</span>
                          </a>
                        )}
                        <a
                          href={`tel:${hh.primaryPhoneE164}`}
                          onClick={(e) => e.stopPropagation()}
                          className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                        >
                          <Phone className="w-3.5 h-3.5 shrink-0" />
                          <span>{t('cta_call')}</span>
                        </a>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Submitted Host Requests Tracker */}
            {guestRequests.length > 0 && (
              <section className="weds-ornamental-card rounded-[24px] p-5 space-y-3">
                <h2 className="weds-editorial-heading text-lg font-semibold">
                  {t('label_sent_to_planner')} ({guestRequests.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {guestRequests.map((reqItem: any) => (
                    <div
                      key={String(reqItem._id)}
                      className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 p-3.5 space-y-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-[color:var(--wed-ink)]">
                          {reqItem.householdName}
                        </p>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${reqItem.status === 'approved'
                            ? 'bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)]'
                            : reqItem.status === 'declined'
                              ? 'bg-[color:var(--wed-badge-danger-bg)] text-[color:var(--wed-badge-danger-ink)]'
                              : 'bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)]'
                            }`}
                        >
                          {String(reqItem.status || 'pending').replace('_', ' ')}
                        </span>
                      </div>
                      {reqItem.notes && (
                        <p className="text-xs text-[color:var(--wed-muted-ink)]">{reqItem.notes}</p>
                      )}
                      {reqItem.plannerNote && (
                        <p className="text-xs text-[color:var(--wed-primary)] font-medium">
                          {t('label_planner_note')}: &ldquo;{reqItem.plannerNote}&rdquo;
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {/* ====================================================================
         * TAB 3: STAYS & TRAVEL — Live Outstation Visibility + Special Request
         * ================================================================== */}
        {activeTab === 'stays' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-0.5">
                <h1 className="weds-editorial-heading text-2xl sm:text-3xl font-semibold">
                  {t('nav_stays_travel')}
                </h1>
                <p className="text-sm text-[color:var(--wed-muted-ink)]">
                  {t('msg_stays_travel_sub')}
                </p>
              </div>

              <div className="inline-flex self-start rounded-full p-1 bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25">
                <button
                  type="button"
                  onClick={() => setStaysSubTab('arrivals')}
                  className={`min-h-[44px] px-4 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${staysSubTab === 'arrivals'
                    ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                    : 'text-[color:var(--wed-ink)]/80'
                    }`}
                >
                  {t('pill_arrivals_pickups')}
                </button>
                <button
                  type="button"
                  onClick={() => setStaysSubTab('rooms')}
                  className={`min-h-[44px] px-4 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${staysSubTab === 'rooms'
                    ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                    : 'text-[color:var(--wed-ink)]/80'
                    }`}
                >
                  {t('pill_rooms_stays')}
                </button>
              </div>
            </div>

            {staysSubTab === 'arrivals' ? (
              outstationArrivals.length === 0 ? (
                <div className="weds-ornamental-card rounded-[26px] p-8 text-center text-sm text-[color:var(--wed-muted-ink)]">
                  {t('msg_no_outstation_arrivals')}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {outstationArrivals.map((item) => (
                    <article
                      key={item.id}
                      className="weds-ornamental-card rounded-[24px] p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-base font-semibold text-[color:var(--wed-ink)]">
                            {item.householdName}
                          </p>
                          <p className="text-xs text-[color:var(--wed-muted-ink)]">
                            {item.memberName} · {item.originLabel}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${item.driverBatch
                            ? 'bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)]'
                            : 'bg-[color:var(--wed-badge-neutral-bg)] text-[color:var(--wed-badge-neutral-ink)]'
                            }`}
                        >
                          {item.driverBatch ? t('badge_driver_assigned') : t('badge_awaiting_driver')}
                        </span>
                      </div>

                      <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 px-3.5 py-2.5 text-xs space-y-1">
                        <p className="inline-flex items-center gap-1.5 font-medium text-[color:var(--wed-ink)] weds-tabular">
                          <PlaneLanding className="w-3.5 h-3.5 text-[color:var(--wed-primary)] shrink-0" />
                          <span>
                            {item.carrierCode
                              ? `${item.mode.toUpperCase()} ${item.carrierCode}`
                              : t('msg_arrival_pending_family')}
                            {item.arrivalTime ? ` · ${formatShortVenueTime(item.arrivalTime, venueTz)}` : ''}
                          </span>
                        </p>
                        {item.driverBatch && (
                          <p className="inline-flex items-center gap-1.5 text-[color:var(--wed-muted-ink)]">
                            <Car className="w-3.5 h-3.5 text-[color:var(--wed-accent)] shrink-0" />
                            <span>
                              {[item.driverBatch.driverName, item.driverBatch.vehicleLabel]
                                .filter(Boolean)
                                .join(' · ') || item.driverBatch.batchLabel}
                            </span>
                          </p>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )
            ) : outstationHouseholds.length === 0 ? (
              <div className="weds-ornamental-card rounded-[26px] p-8 text-center text-sm text-[color:var(--wed-muted-ink)]">
                {t('msg_no_outstation_rooms')}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {outstationHouseholds.map((hh) => {
                  const assignedRoom = roomsByHouseholdId.get(String(hh._id)) || null;
                  const roomLabel = assignedRoom ? formatUnitLabel(assignedRoom) : '';
                  return (
                    <article
                      key={String(hh._id)}
                      className="weds-ornamental-card rounded-[24px] p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-base font-semibold text-[color:var(--wed-ink)]">
                            {hh.salutation ? `${hh.salutation} ` : ''}
                            {hh.householdName}
                          </p>
                          <p className="text-xs text-[color:var(--wed-muted-ink)]">
                            {formatOriginLabel(hh.guestOrigin)} · {(hh.members || []).length || 1} {t('label_guests_plural')}
                            {hh.earlyArrivalRequested ? ` · ${t('label_early_arrival_req')}` : ''}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold shrink-0 weds-tabular ${assignedRoom
                            ? 'bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)]'
                            : 'bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)]'
                            }`}
                        >
                          {assignedRoom ? roomLabel : t('badge_unassigned')}
                        </span>
                      </div>

                      {assignedRoom && (
                        <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 px-3.5 py-2.5 text-xs space-y-1">
                          <p className="font-semibold text-[color:var(--wed-ink)]">
                            {assignedRoom.hotelName || wedding.venueName || t('label_celebration_venue')}
                          </p>
                          <p className="text-[color:var(--wed-muted-ink)]">
                            {[assignedRoom.wing, assignedRoom.floor].filter(Boolean).join(' · ') || 'Main Wing'} ·{' '}
                            {assignedRoom.visibility === 'published' || assignedRoom.visibility === 'checked_in'
                              ? t('label_visible_to_guest')
                              : t('label_locked_until_checkin')}
                          </p>
                          {assignedRoom.hostPreferenceNote && (
                            <p className="text-[color:var(--wed-primary)] font-medium pt-0.5">
                              {assignedRoom.hostPreferenceNote}
                            </p>
                          )}
                        </div>
                      )}

                      {canManageGuestRequests ? (
                        <button
                          type="button"
                          onClick={() =>
                            setRoomNoteTarget({
                              roomId: assignedRoom ? String(assignedRoom._id) : undefined,
                              householdName: hh.householdName,
                              primaryPhoneE164: hh.primaryPhoneE164,
                              roomLabel: roomLabel || undefined,
                              existingNote: assignedRoom?.hostPreferenceNote || '',
                            })
                          }
                          className="mt-auto min-h-[44px] px-4 rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-bg)] text-[color:var(--wed-primary)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <BedDouble className="w-3.5 h-3.5 shrink-0" />
                          <span>{t('cta_request_room_note')}</span>
                        </button>
                      ) : (
                        <p className="mt-auto text-[11px] font-medium text-[color:var(--wed-muted-ink)] pt-1">
                          {t('msg_managed_by_planner')}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ====================================================================
         * TAB 4: EVENTS & MOMENTS — Schedule + Moments & Blessings
         * ================================================================== */}
        {activeTab === 'events' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-0.5">
                <h1 className="weds-editorial-heading text-2xl sm:text-3xl font-semibold">
                  {t('nav_events_moments')}
                </h1>
                <p className="text-sm text-[color:var(--wed-muted-ink)]">
                  {t('msg_events_moments_sub')}
                </p>
              </div>

              <div className="inline-flex self-start rounded-full p-1 bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25">
                <button
                  type="button"
                  onClick={() => setEventsSubTab('schedule')}
                  className={`min-h-[44px] px-4 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${eventsSubTab === 'schedule'
                    ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                    : 'text-[color:var(--wed-ink)]/80'
                    }`}
                >
                  {t('pill_schedule')}
                </button>
                <button
                  type="button"
                  onClick={() => setEventsSubTab('moments')}
                  className={`min-h-[44px] px-4 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${eventsSubTab === 'moments'
                    ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                    : 'text-[color:var(--wed-ink)]/80'
                    }`}
                >
                  {t('pill_moments_blessings')}
                </button>
              </div>
            </div>

            {eventsSubTab === 'schedule' ? (
              <div className="space-y-4">
                {dayGroups.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
                    {dayGroups.map((g) => {
                      const active = g.dateKey === activeDayGroup?.dateKey;
                      return (
                        <button
                          key={g.dateKey}
                          type="button"
                          onClick={() => setSelectedDayKey(g.dateKey)}
                          className={`min-h-[44px] px-4 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 border cursor-pointer weds-tabular ${active
                            ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                            : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                            }`}
                        >
                          {g.pillLabel}
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeDayGroup ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {activeDayGroup.ceremonies.map((c) => {
                      const cid = String(c._id);
                      const counts =
                        (catering.perCeremony || []).find((pc: any) => String(pc.ceremonyId) === cid) || {};
                      const fmt = formatCeremonyTimeRange(c.startTime, c.endTime, c.delayMinutes || 0, venueTz);
                      const swatches = resolveCeremonyDressSwatches(c);
                      const activeVenue =
                        c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName;
                      const isInProp = c.venueMode === 'in_property';

                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => setDetailCeremony(c)}
                          className="weds-ornamental-card w-full text-left rounded-[24px] p-4 sm:p-5 flex items-center justify-between gap-3 cursor-pointer hover:border-[color:var(--wed-primary)]/45 transition-colors"
                        >
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[color:var(--wed-primary)] weds-tabular">
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                <span>{fmt.rangeLabel}</span>
                              </span>
                              <span className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[color:var(--wed-badge-neutral-bg)] text-[color:var(--wed-badge-neutral-ink)] weds-tabular">
                                {counts.attendingCount ?? counts.confirmedPax ?? 0} {t('label_attending')}
                              </span>
                            </div>

                            <h3 className="weds-editorial-heading text-lg sm:text-xl font-semibold text-[color:var(--wed-ink)]">
                              {c.localizedTitle?.[activeLocale] || c.title}
                            </h3>

                            {(c.delayMinutes > 0 || c.usingBackupVenue) && (
                              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)]">
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                <span>
                                  {c.usingBackupVenue ? `${t('label_moved_to')} ${c.backupVenueName}` : `+${c.delayMinutes}m`}
                                </span>
                              </span>
                            )}

                            <div className="flex items-center justify-between gap-2 pt-0.5">
                              <span className="inline-flex items-center gap-1.5 text-xs text-[color:var(--wed-muted-ink)] min-w-0">
                                {isInProp ? (
                                  <Compass className="w-3.5 h-3.5 shrink-0 text-[color:var(--wed-accent)]" />
                                ) : (
                                  <MapPin className="w-3.5 h-3.5 shrink-0 text-[color:var(--wed-accent)]" />
                                )}
                                <span className="truncate">{activeVenue}</span>
                              </span>
                              <span className="inline-flex items-center gap-1 shrink-0">
                                {swatches.slice(0, 4).map((sw, idx) => (
                                  <span
                                    key={`${sw.hex}-${idx}`}
                                    className="w-3 h-3 rounded-full border border-black/15"
                                    style={{ backgroundColor: sw.hex }}
                                  />
                                ))}
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="w-5 h-5 text-[color:var(--wed-muted-ink)] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="weds-ornamental-card rounded-[26px] p-8 text-center text-sm text-[color:var(--wed-muted-ink)]">
                    {t('msg_ceremonies_scheduled_empty')}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-5">
                {/* Official Photographer Album Luxury Card */}
                {wedding.officialAlbumUrl && (
                  <section className="weds-ornamental-card rounded-[26px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-accent)]">
                        {t('label_official_photography')}
                      </p>
                      <h2 className="weds-editorial-heading text-xl font-semibold">
                        {wedding.officialAlbumLabel || t('label_official_album')}
                      </h2>
                    </div>
                    {wedding.officialAlbumUrl && /^https:\/\//i.test(String(wedding.officialAlbumUrl).trim()) && (
                    <a
                      href={String(wedding.officialAlbumUrl).trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
                    >
                      <span>{t('cta_open_album')}</span>
                      <ExternalLink className="w-4 h-4 shrink-0" />
                    </a>
                    )}
                  </section>
                )}

                {/* Dining Table QR Instant Camera Control Card */}
                {wedding?.tableQrToken && (
                  <section className="weds-ornamental-card rounded-[26px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <QrCode className="w-4 h-4 text-[color:var(--wed-primary)]" />
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-accent)]">
                          {t('label_table_qr_camera')}
                        </p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${wedding.tableQrEnabled === false
                            ? 'bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)]'
                            : 'bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)]'
                            }`}
                        >
                          {wedding.tableQrEnabled === false ? t('badge_paused') : t('badge_active')}
                        </span>
                      </div>
                      <h2 className="weds-editorial-heading text-lg font-semibold">
                        {t('label_zero_otp_drop')}
                      </h2>
                      <p className="text-xs text-[color:var(--wed-muted-ink)]">
                        {t('msg_zero_otp_drop_desc')}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleCopyTableQrUrl}
                        className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedTableQr ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedTableQr ? t('cta_copied') : t('cta_copy_qr_link')}</span>
                      </button>
                      {canModerateMoments ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleToggleTableQr}
                          className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {wedding.tableQrEnabled === false ? (
                            <>
                              <PlayCircle className="w-3.5 h-3.5" />
                              <span>{t('cta_resume_uploads')}</span>
                            </>
                          ) : (
                            <>
                              <PauseCircle className="w-3.5 h-3.5" />
                              <span>{t('cta_pause_qr')}</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium bg-[color:var(--wed-badge-neutral-bg)] text-[color:var(--wed-badge-neutral-ink)]">
                          {t('msg_managed_by_planner')}
                        </span>
                      )}
                    </div>
                  </section>
                )}

                {/* Guest Photos & Videos Moderation Feed */}
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="weds-editorial-heading text-xl font-semibold">
                      {t('label_guest_photos_videos')} ({guestCamPhotos.length})
                    </h2>
                    {pendingMediaCount > 0 && (
                      <span className="rounded-full px-3 py-1 text-xs font-semibold bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)] weds-tabular">
                        {pendingMediaCount} {t('label_awaiting_review')}
                      </span>
                    )}
                  </div>

                  {guestCamPhotos.length === 0 ? (
                    <div className="weds-ornamental-card rounded-[24px] p-6 text-center text-sm text-[color:var(--wed-muted-ink)]">
                      {t('msg_guest_photos_empty')}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        {guestCamPhotos.slice(0, photosVisibleCount).map((p: any) => {
                        const isPendingPhoto = p.moderationStatus === 'pending_review';
                        const isVideo = Boolean(p.mimeType?.startsWith('video/'));
                        return (
                          <article
                            key={String(p._id)}
                            className="weds-ornamental-card rounded-[22px] overflow-hidden flex flex-col"
                          >
                            <div className="aspect-[4/3] bg-[color:var(--wed-bg)] flex items-center justify-center overflow-hidden">
                              {p.signedUrl && isVideo ? (
                                <video
                                  src={p.signedUrl}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  className="w-full h-full object-cover"
                                />
                              ) : p.signedUrl && p.mimeType?.startsWith('image/') ? (
                                <img
                                  src={p.signedUrl}
                                  alt={p.caption || p.authorName}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Camera className="w-7 h-7 text-[color:var(--wed-muted-ink)]" />
                              )}
                            </div>
                            <div className="p-3.5 space-y-2.5 flex-1 flex flex-col">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold truncate">{p.authorName}</span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize shrink-0 ${p.moderationStatus === 'published'
                                    ? 'bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)]'
                                    : isPendingPhoto
                                      ? 'bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)]'
                                      : 'bg-[color:var(--wed-badge-neutral-bg)] text-[color:var(--wed-badge-neutral-ink)]'
                                    }`}
                                >
                                  {String(p.moderationStatus || '').replace('_', ' ')}
                                </span>
                              </div>
                              {p.caption && (
                                <p className="text-xs text-[color:var(--wed-muted-ink)] leading-snug">
                                  {p.caption}
                                </p>
                              )}
                              {canModerateMoments && (
                                <div className="mt-auto flex gap-2 pt-1">
                                  {p.moderationStatus !== 'published' && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleModeratePhoto(String(p._id), 'published')}
                                      className="flex-1 min-h-[44px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>{t('cta_approve')}</span>
                                    </button>
                                  )}
                                  {p.moderationStatus !== 'hidden' && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleModeratePhoto(String(p._id), 'hidden')}
                                      className="flex-1 min-h-[44px] rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                                    >
                                      <EyeOff className="w-3.5 h-3.5" />
                                      <span>{t('cta_hide')}</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </article>
                        );
                      })}
                      </div>
                      {(guestCamPhotos.length > photosVisibleCount || (dashboard?.totalMediaCount || 0) > guestCamPhotos.length) && (
                        <div className="text-center pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setPhotosVisibleCount((c) => c + 18);
                              if (photosVisibleCount + 18 >= guestCamPhotos.length && (dashboard?.totalMediaCount || 0) > mediaFetchLimit) {
                                setMediaFetchLimit((l) => Math.min(300, l + 80));
                              }
                            }}
                            className="min-h-[44px] px-5 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)] text-xs font-semibold text-[color:var(--wed-ink)] cursor-pointer"
                          >
                            {t('cta_show_more_photos')} ({Math.max(0, Math.max(guestCamPhotos.length, dashboard?.totalMediaCount || 0) - photosVisibleCount)} {t('label_remaining')})
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* Couple Blessings Preview */}
                <section className="space-y-3">
                  <div className="flex items-center gap-2">
                    <HeartHandshake className="w-4 h-4 text-[color:var(--wed-primary)]" />
                    <h2 className="weds-editorial-heading text-xl font-semibold">
                      {t('pill_blessings')} ({totalBlessingsAvailable})
                    </h2>
                  </div>

                  {blessings.length === 0 ? (
                    <div className="weds-ornamental-card rounded-[24px] p-6 text-center text-sm text-[color:var(--wed-muted-ink)]">
                      {t('msg_blessings_empty')}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {blessings.slice(0, blessingsVisibleCount).map((b: any) => (
                        <article
                          key={b.blessingId}
                          className="weds-ornamental-card rounded-[22px] p-4 space-y-2.5 flex flex-col"
                        >
                          <p className="text-sm text-[color:var(--wed-ink)] leading-relaxed">
                            &ldquo;{b.message || b.blessingNote}&rdquo;
                          </p>
                          <div className="mt-auto flex items-center justify-between gap-2 pt-1 text-xs">
                            <span className="font-semibold text-[color:var(--wed-primary)]">
                              — {b.authorName || b.householdName}
                            </span>
                            {canModerateMoments && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleModerateBlessing(
                                    b.blessingId,
                                    b.status === 'hidden' ? 'published' : 'hidden'
                                  )
                                }
                                className="min-h-[44px] px-3.5 rounded-full border border-[color:var(--wed-accent)]/30 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] text-[11px] font-semibold cursor-pointer"
                              >
                                {b.status === 'hidden' ? t('cta_restore') : t('cta_hide')}
                              </button>
                            )}
                          </div>
                        </article>
                      ))}
                      </div>
                      {(blessings.length > blessingsVisibleCount || Number(dashboard?.totalBlessingsCount || 0) > blessings.length) && (
                        <div className="text-center pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setBlessingsVisibleCount((c) => c + 12);
                              if (
                                blessingsVisibleCount + 12 >= blessings.length &&
                                Number(dashboard?.totalBlessingsCount || 0) > blessingsFetchLimit
                              ) {
                                setBlessingsFetchLimit((l) => Math.min(500, l + 100));
                              }
                            }}
                            className="min-h-[44px] px-5 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)] text-xs font-semibold text-[color:var(--wed-ink)] cursor-pointer"
                          >
                            {t('cta_show_more_blessings')} ({Math.max(0, totalBlessingsAvailable - blessingsVisibleCount)} {t('label_remaining')})
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Apple Floating Rounded Pill Mobile & Tablet Bottom Dock (< lg): Home | Guests | [Planner] | Stays | Events */}
      <nav
        aria-label="Mobile host navigation"
        className="lg:hidden fixed left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-full sm:max-w-[440px] bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 rounded-full weds-floating-pill-dock px-1.5 py-1.5 select-none"
      >
        <div className="grid grid-cols-5 items-center gap-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className={`min-h-[48px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold cursor-pointer transition-colors ${activeTab === 'home'
              ? 'bg-[color:var(--wed-primary)]/14 text-[color:var(--wed-primary)]'
              : 'text-[color:var(--wed-muted-ink)]'
              }`}
          >
            <Home className="w-[19px] h-[19px]" />
            <span>{t('nav_home')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('guests')}
            className={`min-h-[48px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold cursor-pointer transition-colors ${activeTab === 'guests'
              ? 'bg-[color:var(--wed-primary)]/14 text-[color:var(--wed-primary)]'
              : 'text-[color:var(--wed-muted-ink)]'
              }`}
          >
            <Users className="w-[19px] h-[19px]" />
            <span>{t('nav_guests_short')}</span>
          </button>

          {/* Center Elevated [Planner] Concierge Capsule */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setPlannerSheetOpen(true)}
              aria-label="Open Planner Concierge & VIP Pass"
              className="w-full min-h-[48px] px-2 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] shadow-md flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer active:scale-95 transition-transform"
            >
              <Headphones className="w-4 h-4" />
              <span>{t('nav_planner_short')}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('stays')}
            aria-label="Stays and Travel"
            className={`min-h-[48px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold cursor-pointer transition-colors ${activeTab === 'stays'
              ? 'bg-[color:var(--wed-primary)]/14 text-[color:var(--wed-primary)]'
              : 'text-[color:var(--wed-muted-ink)]'
              }`}
          >
            <BedDouble className="w-[19px] h-[19px]" />
            <span>{t('nav_stays_short')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('events')}
            aria-label="Events and Moments"
            className={`min-h-[48px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold cursor-pointer transition-colors ${activeTab === 'events'
              ? 'bg-[color:var(--wed-primary)]/14 text-[color:var(--wed-primary)]'
              : 'text-[color:var(--wed-muted-ink)]'
              }`}
          >
            <CalendarDays className="w-[19px] h-[19px]" />
            <span>{t('nav_events_short')}</span>
          </button>
        </div>
      </nav>

      {/* Tactile Host Sheets */}
      <HostPlannerConciergeSheet
        open={plannerSheetOpen}
        onClose={() => setPlannerSheetOpen(false)}
        slug={slug}
        host={host}
        wedding={wedding}
      />

      <HostMyPassSheet
        open={myPassOpen}
        onClose={() => setMyPassOpen(false)}
        slug={slug}
        host={host}
        weddingId={weddingId}
        wedding={wedding}
        ceremonies={ceremonies}
        senderStatus={dashboard?.senderStatus || null}
        canEditHostSettings={!isViewOnlyHost}
        onRefreshDashboard={loadHostDashboard}
        isPlannerPreview={isPlannerPreview}
        onSignOut={handleSignOut}
      />

      <HostRequestVipSheet
        open={vipRequestOpen}
        onClose={() => setVipRequestOpen(false)}
        onSubmit={handleSubmitVipRequest}
        submitting={busy}
        error={vipRequestError}
      />

      <HostRoomNoteSheet
        target={roomNoteTarget}
        onClose={() => setRoomNoteTarget(null)}
        onSave={handleSaveRoomNote}
        saving={busy}
      />

      <HostThemeConfirmSheet
        open={themeSheetOpen}
        onClose={() => setThemeSheetOpen(false)}
        currentThemeKey={wedding.themePresetKey}
        onConfirmTheme={handleConfirmTheme}
        saving={busy}
      />

      {weddingId && (
        <HostCoupleStorySheet
          open={storySheetOpen}
          onClose={() => setStorySheetOpen(false)}
          weddingId={weddingId}
          wedding={wedding}
          coupleLabel={coupleTitle}
          canEdit={!isViewOnlyHost}
          onSaved={loadHostDashboard}
        />
      )}

      <GuestCeremonyDetailSheet
        ceremony={detailCeremony}
        onClose={() => setDetailCeremony(null)}
        slug={slug}
        wedding={wedding}
      />

      <GuestBottomSheet
        open={Boolean(selectedFamily)}
        onClose={() => setSelectedFamily(null)}
        title={selectedFamily?.householdName || t('label_family_details')}
        subtitle={
          selectedFamily
            ? `${selectedFamily.members?.length || 0} ${t('label_guests_plural')} · ${formatOriginLabel(selectedFamily.guestOrigin)}`
            : undefined
        }
      >
        {selectedFamily && (
          <div className="space-y-4">
            {Array.isArray(selectedFamily.customTags) && selectedFamily.customTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedFamily.customTags.map((tag: string) => (
                  <span
                    key={tag}
                    className="rounded-full px-2.5 py-1 text-xs font-semibold bg-[color:var(--wed-primary)]/10 text-[color:var(--wed-primary)]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            <div className="space-y-2.5">
              {(selectedFamily.members || []).map((m: any, idx: number) => (
                <div
                  key={String(m._id || idx)}
                  className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 p-3 space-y-1.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm text-[color:var(--wed-ink)]">{m.fullName}</p>
                      <p className="text-[color:var(--wed-muted-ink)] capitalize">
                        {[m.relationLabel, m.age !== undefined ? `${m.age}y` : null, m.ageGroup]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${
                        m.hasIdDoc
                          ? 'bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)]'
                          : 'bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)]'
                      }`}
                    >
                      {t('label_guest_id_proof')}: {m.hasIdDoc ? t('label_uploaded') : t('label_rsvp_pending')}
                    </span>
                  </div>
                  {Array.isArray(m.dietaryTags) && m.dietaryTags.length > 0 && (
                    <p className="text-[color:var(--wed-muted-ink)]">{t('label_meal')}: {m.dietaryTags.join(', ')}</p>
                  )}
                </div>
              ))}
            </div>

            {Array.isArray(selectedFamily.ticketAttachments) && selectedFamily.ticketAttachments.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-[color:var(--wed-accent)]/15 text-xs">
                <p className="font-semibold text-[color:var(--wed-ink)]">
                  {t('label_tickets_uploaded')} ({selectedFamily.ticketAttachments.length})
                </p>
                {selectedFamily.ticketAttachments.map((att: any) => (
                  <div
                    key={String(att._id)}
                    className="rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="truncate font-medium text-[color:var(--wed-ink)]">{att.fileName}</span>
                    <span className="capitalize text-[color:var(--wed-muted-ink)] shrink-0">{att.direction}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </GuestBottomSheet>
    </div>
  );
}
