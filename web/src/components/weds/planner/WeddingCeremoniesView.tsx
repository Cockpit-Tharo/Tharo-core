'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  ExternalLink,
  LayoutGrid,
  List,
  Loader2,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  PanelLeftClose,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { weddingApiDownload, weddingApiFetch } from '@/weds/lib/apiClient';
import { readWeddingFunctionGroupsClient } from '@/weds/lib/functionGroups';
import { useWeddingToolbarLayout } from './WeddingToolbarPrimitives';
import { WeddingNoticeToast } from './WeddingNoticeToast';
import {
  paginateSalonItems,
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonAdaptiveFilterDrawer,
  SalonEmptyState,
  SalonFilterDisclosureSection,
  SalonFilterSortSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonSortableHeader,
  SalonToolbarBar,
  SalonToolbarIconButton,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import {
  SalonAtlasFilterSection,
  SalonSemanticAtlas,
  SalonZoomCanvas,
  appendAtlasViewOption,
  useSalonAnchorPage,
  useSalonAtlasReturnPulse,
  useSalonGridZoomGesture,
  useSalonScrollSelectedIntoView,
} from '@/components/salon/shared/SalonSemanticAtlas';
import {
  getSalonTableIconBtnClass,
  SalonDrawerActionsMenu,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
} from '@/components/salon/shared/SalonInspectorPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { WeddingSplitInspector } from './WeddingSplitInspector';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { WeddingPagedForm, type WeddingPagedFormBlock } from './WeddingPagedForm';
import { WeddingAnchoredPopover } from '../shell/WeddingAnchoredPopover';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { CeremonyAttireSwatches } from '../themes/sharedPrimitives';
import {
  type DressColorSwatchItem,
  WEDDING_SLATE_INPUT_CLASS,
  WEDDING_SLATE_TEXTAREA_CLASS,
  WeddingDressSwatchesEditor,
  WeddingTahoeToggle,
  getDressSwatchSurfaceStyle,
  pluralize,
  resolveBasicDressSwatch,
} from './WeddingFormControls';
import {
  getCeremonyStatusLabel,
  getCeremonyStatusTone,
  getWeddingStatusClass,
  WEDDING_STATUS_TONE_CLASSES,
} from './WeddingStatusTheme';
import { useWeddingLocale } from '../WeddingLocaleProvider';

interface WeddingCeremoniesViewProps {
  wedding: any;
  ceremonies: any[];
  households?: any[];
  catering: any;
  headerWidgetSlot?: HTMLDivElement | null;
  isReadOnly?: boolean;
  isRefreshing?: boolean;
  onRefresh: () => Promise<void> | void;
}

const CEREMONY_PHASE_LABELS: Record<string, string> = {
  haldi: 'Haldi / Pithi',
  mehendi: 'Mehendi',
  sangeet: 'Sangeet / Cocktail',
  pheras: 'Pheras / Vows',
  reception: 'Reception Gala',
  pre_wedding: 'Pre-Wedding',
  custom: 'Custom Celebration',
};

function formatPhaseLabel(raw?: string): string {
  const k = String(raw || 'custom').trim().toLowerCase();
  return (
    CEREMONY_PHASE_LABELS[k] ||
    k.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase())
  );
}

function resolveSafeTimeZone(rawTz?: string): string {
  const candidate = String(rawTz || '').trim() || 'Asia/Kolkata';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return candidate;
  } catch {
    return 'Asia/Kolkata';
  }
}

function getVenueTzOffsetMs(utcDate: Date, timeZone: string): number {
  const safeTz = resolveSafeTimeZone(timeZone);
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = dtf.formatToParts(utcDate);
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  const hour = map.hour === 24 ? 0 : map.hour;
  const asUtcMs = Date.UTC(map.year, map.month - 1, map.day, hour, map.minute, map.second);
  const baseMs = utcDate.getTime() - (utcDate.getTime() % 1000);
  return asUtcMs - baseMs;
}

function toVenueDatetimeLocalValue(raw: string | Date | undefined, timeZone: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  const safeTz = resolveSafeTimeZone(timeZone);
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: safeTz,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    const map: Record<string, string> = {};
    for (const p of dtf.formatToParts(d)) {
      if (p.type !== 'literal') map[p.type] = p.value;
    }
    const hh = map.hour === '24' ? '00' : map.hour;
    return `${map.year}-${map.month}-${map.day}T${hh}:${map.minute}`;
  } catch {
    return '';
  }
}

function fromVenueDatetimeLocalValue(localValue: string, timeZone: string): string | undefined {
  const m = String(localValue || '')
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) {
    const fallback = new Date(localValue);
    return Number.isNaN(fallback.getTime()) ? undefined : fallback.toISOString();
  }
  const safeTz = resolveSafeTimeZone(timeZone);
  const wallUtcMs = Date.UTC(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4]),
    Number(m[5]),
    0,
    0
  );
  const off1 = getVenueTzOffsetMs(new Date(wallUtcMs), safeTz);
  const guess1 = wallUtcMs - off1;
  const off2 = getVenueTzOffsetMs(new Date(guess1), safeTz);
  return new Date(wallUtcMs - off2).toISOString();
}

function shiftDateOnlyString(ymd: string, deltaDays: number): string {
  const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return ymd;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays));
  return d.toISOString().slice(0, 10);
}

function formatInVenueTz(
  raw: string | Date | undefined,
  timeZone: string,
  options: Intl.DateTimeFormatOptions
): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '—';
  const safeTz = resolveSafeTimeZone(timeZone);
  try {
    return new Intl.DateTimeFormat('en-IN', { ...options, timeZone: safeTz }).format(d);
  } catch {
    return d.toLocaleString('en-IN', options);
  }
}

export function WeddingCeremoniesView({
  wedding,
  ceremonies,
  households = [],
  catering,
  headerWidgetSlot,
  isReadOnly = false,
  isRefreshing = false,
  onRefresh,
}: WeddingCeremoniesViewProps) {
  const { t } = useWeddingLocale();
  const [localRefreshing, setLocalRefreshing] = useState(false);
  const venueTimezone = String(wedding?.venueTimezone || 'Asia/Kolkata');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [privacyFilter, setPrivacyFilter] = useState<'all' | 'public' | 'private'>('all');
  const [phaseFilter, setPhaseFilter] = useState<string>('all');
  const [stateFilter, setStateFilter] = useState<'all' | 'scheduled' | 'live' | 'completed'>('all');
  const [sortBy, setSortBy] = useState<'chronological' | 'title' | 'attendance'>('chronological');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [viewMode, setViewMode] = useState<'table' | 'grid' | 'atlas'>('table');
  const [currentPage, setCurrentPage] = useState(1);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [phaseOpen, setPhaseOpen] = useState(false);
  const [stateOpen, setStateOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [highlightedCeremonyId, triggerCeremonyPulse] = useSalonAtlasReturnPulse();

  // Inline live control states
  const [delayPanelOpen, setDelayPanelOpen] = useState(false);
  const [delayMinutesInput, setDelayMinutesInput] = useState('30');
  const [delayShiftLater, setDelayShiftLater] = useState(false);
  const [delayNotifyGuests, setDelayNotifyGuests] = useState(false);
  const [delayNote, setDelayNote] = useState('');
  const [liveConfirmTarget, setLiveConfirmTarget] = useState<{
    ceremonyId: string;
    title: string;
    action: 'live' | 'completed' | 'delay' | 'rain_venue_swap' | 'restore_primary';
    anchorEl: HTMLElement;
    label: string;
    description: string;
    tone: 'danger' | 'primary';
    delayMinutes?: number;
    shiftLaterCeremonies?: boolean;
    notifyAttendingGuests?: boolean;
    customNote?: string;
  } | null>(null);
  const [catererBusy, setCatererBusy] = useState(false);
  const [catererDownloading, setCatererDownloading] = useState(false);
  const [catererCopied, setCatererCopied] = useState(false);
  const [catererLinkState, setCatererLinkState] = useState<{
    enabled: boolean;
    token: string;
    sharePath: string;
  } | null>(null);
  const [catererMenuAnchorEl, setCatererMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [catererConfirmTarget, setCatererConfirmTarget] = useState<{
    action: 'rotate' | 'disable';
    anchorEl: HTMLElement;
  } | null>(null);
  const catererChevronRef = useRef<HTMLButtonElement | null>(null);
  const catererCopyTimerRef = useRef<number | null>(null);
  const catererDownloadLockRef = useRef(false);
  const [householdPickerQuery, setHouseholdPickerQuery] = useState('');

  const [drawerMode, setDrawerMode] = useState<'view' | 'create' | 'edit' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showBackupVenue, setShowBackupVenue] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    title: string;
    anchorEl: HTMLElement;
    confirmedGuestCount?: number;
    loadingImpact?: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  // Ceremony form fields
  const [title, setTitle] = useState('');
  const [phaseKey, setPhaseKey] = useState('haldi');
  const [venueMode, setVenueMode] = useState<'in_property' | 'external_map'>('in_property');
  const [venueName, setVenueName] = useState('');
  const [wayfindingNote, setWayfindingNote] = useState('');
  const [backupVenueName, setBackupVenueName] = useState('');
  const [dressCode, setDressCode] = useState('');
  const [dressColorSwatches, setDressColorSwatches] = useState<DressColorSwatchItem[]>([]);
  const [isPrivate, setIsPrivate] = useState(false);
  const [isSolemnRitual, setIsSolemnRitual] = useState(false);
  const [programNotes, setProgramNotes] = useState('');
  const [poeticSubtitle, setPoeticSubtitle] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [subRituals, setSubRituals] = useState<Array<{ label: string; time: string }>>([]);
  const [hostContactName, setHostContactName] = useState('');
  const [hostContactPhone, setHostContactPhone] = useState('');
  const [mediaKeys, setMediaKeys] = useState<string[]>([]);
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [uploadingCerPhoto, setUploadingCerPhoto] = useState(false);
  const [layoutStyle, setLayoutStyle] = useState<'' | 'arch' | 'silk_scroll'>('');
  const [startTimeInput, setStartTimeInput] = useState('');
  const [endTimeInput, setEndTimeInput] = useState('');
  const [venueMapUrl, setVenueMapUrl] = useState('');
  const [pureVegOnly, setPureVegOnly] = useState(false);
  const [servesFood, setServesFood] = useState(true);
  const [servesBar, setServesBar] = useState(false);
  const [skipRsvp, setSkipRsvp] = useState(false);
  const [strictStartTime, setStrictStartTime] = useState(false);
  const [customPrepLeadMinutes, setCustomPrepLeadMinutes] = useState('');
  const [invitedHouseholdIds, setInvitedHouseholdIds] = useState<string[]>([]);
  const [contingencies, setContingencies] = useState<
    Array<{
      planId: string;
      label: string;
      category?: string;
      venueName?: string;
      venueMapUrl?: string;
      delayMinutes?: number;
      guestNoticeTemplate?: string;
    }>
  >([]);
  const [contingencySuggestions, setContingencySuggestions] = useState<any[]>([]);
  const [contingenciesOpen, setContingenciesOpen] = useState(false);
  const actionsMenuWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (wedding?.catererLinkToken && wedding?.subdomainSlug) {
      setCatererLinkState({
        enabled: Boolean(wedding.catererLinkEnabled),
        token: String(wedding.catererLinkToken),
        sharePath: `/weds/${encodeURIComponent(String(wedding.subdomainSlug))}/caterer?t=${encodeURIComponent(String(wedding.catererLinkToken))}`,
      });
    } else {
      setCatererLinkState(null);
    }
  }, [wedding?._id, wedding?.catererLinkEnabled, wedding?.catererLinkToken, wedding?.subdomainSlug]);

  useEffect(() => {
    setDrawerMode(null);
    setEditingId(null);
    setCatererMenuAnchorEl(null);
    setCatererConfirmTarget(null);
    setCatererCopied(false);
    if (catererCopyTimerRef.current) {
      window.clearTimeout(catererCopyTimerRef.current);
      catererCopyTimerRef.current = null;
    }
    setDeleteTarget(null);
    setLiveConfirmTarget(null);
    setDelayPanelOpen(false);
    setNotice(null);
  }, [wedding?._id]);

  useEffect(() => {
    return () => {
      if (catererCopyTimerRef.current) {
        window.clearTimeout(catererCopyTimerRef.current);
        catererCopyTimerRef.current = null;
      }
    };
  }, []);

  const fullCatererUrl = useMemo(() => {
    if (!catererLinkState?.enabled || !catererLinkState?.sharePath) return '';
    if (typeof window === 'undefined') return catererLinkState.sharePath;
    return `${window.location.origin}${catererLinkState.sharePath}`;
  }, [catererLinkState]);

  const catererWhatsAppHref = useMemo(() => {
    if (!fullCatererUrl) return '';
    const titleLabel = String(wedding?.title || 'Wedding Celebration').trim();
    const message = `${titleLabel} — Live Kitchen & Meal Count Sheet (read-only, auto-updates every 30s): ${fullCatererUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  }, [fullCatererUrl, wedding?.title]);

  const cateringPerCeremonyById = useMemo(() => {
    const m = new Map<string, any>();
    for (const pc of catering?.perCeremony || []) {
      m.set(String(pc.ceremonyId), pc);
    }
    return m;
  }, [catering]);

  const ceremonyIndexMeta = useMemo(() => {
    const invitedFamsMap = new Map<string, any[]>();
    const invitedMembersMap = new Map<string, number>();
    for (const hh of households) {
      const members = Array.isArray(hh.members) ? hh.members : [];
      const seenForHh = new Set<string>();
      for (const m of members) {
        for (const id of m.invitedCeremonyIds || []) {
          const cid = String(id);
          seenForHh.add(cid);
          invitedMembersMap.set(cid, (invitedMembersMap.get(cid) || 0) + 1);
        }
      }
      seenForHh.forEach((cid) => {
        const list = invitedFamsMap.get(cid);
        if (list) list.push(hh);
        else invitedFamsMap.set(cid, [hh]);
      });
    }

    const startMsById = new Map<string, number>();
    const confirmedById = new Map<string, number>();
    const titleLowerById = new Map<string, string>();
    for (const c of ceremonies) {
      const cid = String(c._id);
      const tMs = new Date(c.startTime || 0).getTime();
      startMsById.set(cid, Number.isNaN(tMs) ? 0 : tMs);
      const hc = cateringPerCeremonyById.get(cid);
      confirmedById.set(cid, Number(hc?.attendingCount ?? hc?.confirmedPax ?? 0));
      titleLowerById.set(cid, String(c.title || '').toLowerCase());
    }
    return { invitedFamsMap, invitedMembersMap, startMsById, confirmedById, titleLowerById };
  }, [ceremonies, households, cateringPerCeremonyById]);

  useEffect(() => {
    if (
      (drawerMode !== 'create' && drawerMode !== 'edit') ||
      !contingenciesOpen ||
      contingencySuggestions.length > 0
    ) {
      return;
    }
    let active = true;
    weddingApiFetch<{ contingencyPresets?: any[] }>('/planner/rsvp-suggestions')
      .then((res) => {
        if (active && Array.isArray(res.contingencyPresets)) {
          setContingencySuggestions(res.contingencyPresets);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [drawerMode, contingenciesOpen, contingencySuggestions.length]);

  const availablePhases = useMemo(() => {
    const map = new Map<string, number>();
    ceremonies.forEach((c) => {
      const k = String(c.phaseKey || 'custom');
      map.set(k, (map.get(k) || 0) + 1);
    });
    return Array.from(map.entries()).map(([key, count]) => ({
      key,
      label: formatPhaseLabel(key),
      count,
    }));
  }, [ceremonies]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 180);
    return () => window.clearTimeout(t);
  }, [search]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = ceremonies.filter((c) => {
      if (privacyFilter === 'private' && !c.isPrivate) return false;
      if (privacyFilter === 'public' && c.isPrivate) return false;
      if (phaseFilter !== 'all' && String(c.phaseKey || 'custom') !== phaseFilter) return false;
      if (stateFilter !== 'all') {
        const rawSt = String(c.state || 'scheduled').toLowerCase();
        const st =
          rawSt === 'ended' || rawSt === 'completed'
            ? 'completed'
            : rawSt === 'live' || rawSt === 'ongoing' || rawSt === 'in_progress'
            ? 'live'
            : 'scheduled';
        if (stateFilter === 'scheduled' && st !== 'scheduled') return false;
        if (stateFilter === 'live' && st !== 'live') return false;
        if (stateFilter === 'completed' && st !== 'completed') return false;
      }
      if (!q) return true;
      return (
        String(c.title || '').toLowerCase().includes(q) ||
        String(c.venueName || '').toLowerCase().includes(q) ||
        String(c.dressCode || '').toLowerCase().includes(q) ||
        String(c.phaseKey || '').toLowerCase().includes(q) ||
        formatPhaseLabel(c.phaseKey).toLowerCase().includes(q)
      );
    });
    const mult = sortDir === 'asc' ? 1 : -1;
    const { startMsById, confirmedById, titleLowerById } = ceremonyIndexMeta;
    return [...list].sort((a, b) => {
      const ida = String(a._id);
      const idb = String(b._id);
      if (sortBy === 'title') {
        return (titleLowerById.get(ida) || '').localeCompare(titleLowerById.get(idb) || '') * mult;
      }
      if (sortBy === 'attendance') {
        return ((confirmedById.get(ida) || 0) - (confirmedById.get(idb) || 0)) * mult;
      }
      return ((startMsById.get(ida) || 0) - (startMsById.get(idb) || 0)) * mult;
    });
  }, [ceremonies, debouncedSearch, privacyFilter, phaseFilter, stateFilter, sortBy, sortDir, ceremonyIndexMeta]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, privacyFilter, phaseFilter, stateFilter, sortBy, sortDir]);

  const toggleSort = useCallback(
    (col: 'chronological' | 'title' | 'attendance') => {
      if (sortBy === col) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortBy(col);
        setSortDir(col === 'attendance' ? 'desc' : 'asc');
      }
    },
    [sortBy]
  );

  const runLiveOverride = useCallback(
    async (payload: {
      ceremonyId: string;
      action: 'live' | 'completed' | 'delay' | 'rain_venue_swap' | 'restore_primary';
      delayMinutes?: number;
      shiftLaterCeremonies?: boolean;
      notifyAttendingGuests?: boolean;
      customNote?: string;
    }) => {
      if (isReadOnly || !wedding?._id) return;
      setBusy(true);
      setNotice(null);
      try {
        await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/ceremonies/override`,
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        );
        const labelMap: Record<typeof payload.action, string> = {
          live: 'Marked ceremony as Live.',
          completed: 'Marked ceremony as Completed.',
          delay: `Delayed ceremony by +${payload.delayMinutes || 30} min${
            payload.notifyAttendingGuests ? ' and queued guest alerts.' : '.'
          }`,
          rain_venue_swap: 'Switched ceremony to Backup Venue.',
          restore_primary: 'Restored Primary Venue.',
        };
        setNotice(labelMap[payload.action]);
        setDelayPanelOpen(false);
        setDelayNote('');
        setLiveConfirmTarget(null);
        await onRefresh();
      } catch (err: any) {
        setNotice(err?.message || 'Unable to update ceremony status.');
      } finally {
        setBusy(false);
      }
    },
    [isReadOnly, onRefresh, wedding?._id]
  );

  const markCatererCopied = useCallback(() => {
    setCatererCopied(true);
    if (catererCopyTimerRef.current) {
      window.clearTimeout(catererCopyTimerRef.current);
    }
    catererCopyTimerRef.current = window.setTimeout(() => {
      setCatererCopied(false);
      catererCopyTimerRef.current = null;
    }, 1800);
  }, []);

  const mutateCatererLink = useCallback(
    async (opts: { enabled?: boolean; rotateToken?: boolean; copyAfter?: boolean }) => {
      if (!wedding?._id || isReadOnly) return;
      setCatererBusy(true);
      setNotice(null);
      try {
        const res = await weddingApiFetch<{
          enabled?: boolean;
          token?: string;
          sharePath?: string;
        }>(`/planner/weddings/${encodeURIComponent(wedding._id)}/caterer-link`, {
          method: 'POST',
          body: JSON.stringify({
            ...(typeof opts.enabled === 'boolean' ? { enabled: opts.enabled } : {}),
            ...(opts.rotateToken ? { rotateToken: true } : {}),
          }),
        });
        if (typeof res?.enabled === 'boolean' || (res?.token && res?.sharePath)) {
          setCatererLinkState((prev) =>
            res?.token && res?.sharePath
              ? {
                  enabled: Boolean(res.enabled),
                  token: String(res.token),
                  sharePath: String(res.sharePath),
                }
              : prev
              ? { ...prev, enabled: Boolean(res?.enabled) }
              : null
          );
        }
        const fullUrl = res?.sharePath
          ? `${window.location.origin}${res.sharePath}`
          : '';
        if (opts.copyAfter && fullUrl) {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(fullUrl).catch(() => {});
            markCatererCopied();
            setNotice(
              opts.rotateToken
                ? 'Caterer link rotated and copied to clipboard'
                : 'Caterer live meal-count link copied to clipboard'
            );
          } else {
            setNotice(`Caterer link ready: ${fullUrl}`);
          }
        } else if (opts.rotateToken) {
          setNotice('Previous caterer link expired and a new link was issued');
        } else if (opts.enabled === false) {
          setNotice('Live caterer link disabled — previous link will stop syncing immediately');
        } else {
          setNotice('Live caterer link enabled');
        }
        setCatererConfirmTarget(null);
        await onRefresh();
      } catch (err: any) {
        setNotice(err?.message || 'Unable to update caterer link');
      } finally {
        setCatererBusy(false);
      }
    },
    [isReadOnly, markCatererCopied, onRefresh, wedding?._id]
  );

  const copyActiveCatererLink = useCallback(async () => {
    if (!fullCatererUrl) {
      if (!isReadOnly) {
        await mutateCatererLink({ enabled: true, copyAfter: true });
      }
      return;
    }
    setNotice(null);
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(fullCatererUrl);
        markCatererCopied();
        setNotice('Caterer live meal-count link copied to clipboard');
      } catch {
        setNotice(`Caterer link ready: ${fullCatererUrl}`);
      }
    } else {
      setNotice(`Caterer link ready: ${fullCatererUrl}`);
    }
  }, [fullCatererUrl, isReadOnly, markCatererCopied, mutateCatererLink]);

  const handleDownloadCatererXlsx = useCallback(async () => {
    if (!wedding?._id || catererDownloadLockRef.current) return;
    catererDownloadLockRef.current = true;
    setCatererDownloading(true);
    setNotice(null);
    const slugSafe =
      String(wedding?.subdomainSlug || wedding?.title || 'wedding')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-|-$/g, '') || 'wedding';
    try {
      await weddingApiDownload(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/exports/caterer?format=xlsx`,
        `${slugSafe}-caterer-sheet.xlsx`
      );
      setNotice(t('msg_caterer_xlsx_downloaded'));
      setCatererMenuAnchorEl(null);
    } catch (err: any) {
      setNotice(err?.message || t('msg_sheet_download_failed'));
    } finally {
      catererDownloadLockRef.current = false;
      setCatererDownloading(false);
    }
  }, [t, wedding?._id, wedding?.subdomainSlug, wedding?.title]);

  useEffect(() => {
    const applySearchSelection = (detail?: { type?: string; id?: string; query?: string }) => {
      if (!detail || detail.type !== 'ceremony') return;
      const match = ceremonies.find((c) => String(c._id) === String(detail.id));
      if (match) {
        openView(match);
      } else if (detail.query) {
        setSearch(detail.query);
      }
    };
    const handler = (e: Event) => {
      applySearchSelection((e as CustomEvent<any>).detail);
    };
    try {
      const pendingRaw = window.sessionStorage.getItem('tharo_wedding_search_target');
      if (pendingRaw) {
        const parsed = JSON.parse(pendingRaw);
        if (parsed?.type === 'ceremony') {
          applySearchSelection(parsed);
          window.sessionStorage.removeItem('tharo_wedding_search_target');
        }
      }
    } catch {}
    window.addEventListener('tharo:wedding-search-select', handler);
    return () => window.removeEventListener('tharo:wedding-search-select', handler);
  }, [ceremonies]);

  const openView = (ceremony: any) => {
    setEditingId(String(ceremony._id));
    setDelayPanelOpen(false);
    setDrawerMode('view');
  };

  const requestDeleteCeremony = async (ceremony: any, anchorEl: HTMLElement) => {
    const cid = String(ceremony._id);
    setDeleteTarget({
      id: cid,
      title: String(ceremony.title || 'this ceremony'),
      anchorEl,
      loadingImpact: true,
    });
    try {
      const impact = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/ceremonies/${encodeURIComponent(cid)}/delete-impact`
      );
      setDeleteTarget((prev) =>
        prev && prev.id === cid
          ? {
              ...prev,
              confirmedGuestCount: Number(impact?.confirmedGuestCount || 0),
              loadingImpact: false,
            }
          : prev
      );
    } catch {
      setDeleteTarget((prev) => (prev && prev.id === cid ? { ...prev, loadingImpact: false } : prev));
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setTitle('');
    setPhaseKey('mehendi');
    setVenueMode('in_property');
    setVenueName('');
    setWayfindingNote('');
    setBackupVenueName('');
    setShowBackupVenue(false);
    setDressCode('');
    setDressColorSwatches([]);
    setIsPrivate(false);
    setIsSolemnRitual(false);
    setProgramNotes('');
    setPoeticSubtitle('');
    setFullAddress('');
    setSubRituals([]);
    setHostContactName('');
    setHostContactPhone('');
    setMediaKeys([]);
    setMediaUrls([]);
    setLayoutStyle('');
    const startBase = wedding?.startDate ? new Date(wedding.startDate) : new Date();
    const defaultStartLocal = toVenueDatetimeLocalValue(startBase, venueTimezone);
    const defaultStartDateOnly = defaultStartLocal.slice(0, 10) || new Date().toISOString().slice(0, 10);
    setStartTimeInput(`${defaultStartDateOnly}T16:00`);
    setEndTimeInput(`${defaultStartDateOnly}T20:00`);
    setVenueMapUrl('');
    setPureVegOnly(false);
    setServesFood(true);
    setServesBar(false);
    setSkipRsvp(false);
    setStrictStartTime(false);
    setCustomPrepLeadMinutes('');
    setHouseholdPickerQuery('');
    setInvitedHouseholdIds(households.map((h) => String(h._id)));
    setContingencies([]);
    setDrawerMode('create');
  };

  const openEdit = (ceremony: any) => {
    const cid = String(ceremony._id);
    setEditingId(cid);
    setTitle(ceremony.title || '');
    setPhaseKey(ceremony.phaseKey || 'custom');
    setVenueMode(ceremony.venueMode === 'external_map' ? 'external_map' : 'in_property');
    setVenueName(ceremony.venueName || '');
    setWayfindingNote(ceremony.wayfindingNote || '');
    setBackupVenueName(ceremony.backupVenueName || '');
    setShowBackupVenue(Boolean(ceremony.backupVenueName));
    setDressCode(ceremony.dressCode || '');
    setDressColorSwatches(
      Array.isArray(ceremony.dressColorSwatches)
        ? ceremony.dressColorSwatches
            .filter((s: any) => s && (s.hex || s.label))
            .map((s: any, idx: number) => {
              const resolved = resolveBasicDressSwatch(s, idx);
              return { label: resolved.label, hex: resolved.hex };
            })
        : []
    );
    setIsPrivate(Boolean(ceremony.isPrivate));
    setIsSolemnRitual(Boolean(ceremony.isSolemnRitual));
    setProgramNotes(ceremony.programNotes || '');
    setPoeticSubtitle(ceremony.poeticSubtitle || '');
    setFullAddress(ceremony.fullAddress || '');
    setSubRituals(Array.isArray(ceremony.subRituals) ? ceremony.subRituals : []);
    setHostContactName(ceremony.hostContact?.name || '');
    setHostContactPhone(ceremony.hostContact?.phone || '');
    setMediaKeys(Array.isArray(ceremony.mediaKeys) ? ceremony.mediaKeys : []);
    setMediaUrls(Array.isArray(ceremony.mediaUrls) ? ceremony.mediaUrls : []);
    setLayoutStyle(
      ceremony.layoutStyle === 'arch' || ceremony.layoutStyle === 'silk_scroll'
        ? ceremony.layoutStyle
        : ''
    );
    setStartTimeInput(toVenueDatetimeLocalValue(ceremony.startTime, venueTimezone));
    setEndTimeInput(toVenueDatetimeLocalValue(ceremony.endTime, venueTimezone));
    setVenueMapUrl(ceremony.venueMapUrl || '');
    setPureVegOnly(Boolean(ceremony.rsvpOverrides?.pureVegOnly));
    setServesFood(ceremony.servesFood !== false);
    const derivedServesBar =
      typeof ceremony.servesBar === 'boolean'
        ? ceremony.servesBar && !Boolean(ceremony.rsvpOverrides?.barDisabled)
        : !Boolean(ceremony.rsvpOverrides?.barDisabled) &&
          ['sangeet', 'reception'].includes(String(ceremony.phaseKey || '')) &&
          !Boolean(ceremony.isSolemnRitual);
    setServesBar(derivedServesBar);
    setSkipRsvp(Boolean(ceremony.rsvpOverrides?.skipRsvp));
    setStrictStartTime(Boolean(ceremony.strictStartTime));
    setCustomPrepLeadMinutes(
      ceremony.customPrepLeadMinutes !== undefined && ceremony.customPrepLeadMinutes !== null
        ? String(ceremony.customPrepLeadMinutes)
        : ''
    );
    setContingencies(Array.isArray(ceremony.contingencies) ? ceremony.contingencies : []);
    setHouseholdPickerQuery('');
    const invitedFams = ceremonyIndexMeta.invitedFamsMap.get(cid) || [];
    setInvitedHouseholdIds(invitedFams.map((h) => String(h._id)));
    setDrawerMode('edit');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setNotice('Please enter a ceremony title');
      return;
    }
    if (!venueName.trim()) {
      setNotice('Please enter a venue name');
      return;
    }
    const resolvedStartIso = startTimeInput
      ? fromVenueDatetimeLocalValue(startTimeInput, venueTimezone)
      : undefined;
    const resolvedEndIso = endTimeInput
      ? fromVenueDatetimeLocalValue(endTimeInput, venueTimezone)
      : undefined;
    if (resolvedStartIso && resolvedEndIso) {
      const sMs = new Date(resolvedStartIso).getTime();
      const eMs = new Date(resolvedEndIso).getTime();
      if (!Number.isNaN(sMs) && !Number.isNaN(eMs) && eMs <= sMs) {
        setNotice(
          'Ceremony end time must be after start time — for events running past midnight, select the next morning end date'
        );
        return;
      }
    }
    setBusy(true);
    setNotice(null);
    try {
      const parsedLead =
        customPrepLeadMinutes.trim() && Number.isFinite(Number(customPrepLeadMinutes))
          ? Math.max(15, Math.min(360, Number(customPrepLeadMinutes)))
          : null;
      const cleanedContingencies = contingencies
        .filter((p) => p && String(p.label || '').trim())
        .map((p, idx) => ({
          planId: String(p.planId || `plan_${idx + 1}`).trim(),
          label: String(p.label).trim(),
          category: p.category || 'custom',
          ...(p.venueName?.trim() ? { venueName: p.venueName.trim() } : {}),
          ...(p.venueMapUrl?.trim() ? { venueMapUrl: p.venueMapUrl.trim() } : {}),
          delayMinutes: Number(p.delayMinutes || 0),
          ...(p.guestNoticeTemplate?.trim() ? { guestNoticeTemplate: p.guestNoticeTemplate.trim() } : {}),
        }));
      const payload = {
        title: title.trim(),
        phaseKey,
        startTime: resolvedStartIso,
        endTime: resolvedEndIso,
        venueMode,
        venueName: venueName.trim(),
        wayfindingNote: wayfindingNote.trim() || undefined,
        backupVenueName: backupVenueName.trim() || undefined,
        venueMapUrl: venueMode === 'external_map' ? venueMapUrl.trim() || undefined : '',
        dressCode: dressCode.trim(),
        dressColorSwatches,
        isPrivate,
        isSolemnRitual,
        strictStartTime,
        customPrepLeadMinutes: parsedLead,
        programNotes: programNotes.trim() || undefined,
        poeticSubtitle: poeticSubtitle.trim() || undefined,
        fullAddress: fullAddress.trim() || undefined,
        subRituals: subRituals
          .map((r) => ({ label: r.label.trim(), time: r.time.trim() }))
          .filter((r) => r.label && r.time),
        hostContact:
          hostContactName.trim() || hostContactPhone.trim()
            ? { name: hostContactName.trim(), phone: hostContactPhone.trim() }
            : null,
        mediaKeys,
        layoutStyle: layoutStyle || null,
        servesFood,
        servesBar,
        rsvpOverrides: { pureVegOnly, barDisabled: !servesBar, skipRsvp },
        contingencies: cleanedContingencies,
      };

      if (drawerMode === 'create') {
        await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/ceremonies`, {
          method: 'POST',
          body: JSON.stringify({
            ...payload,
            ...(households.length > 0 ? { invitedHouseholdIds } : {}),
          }),
        });
        setNotice(`Added ceremony "${title.trim()}"`);
      } else if (drawerMode === 'edit' && editingId) {
        await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/ceremonies/${encodeURIComponent(editingId)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              ...payload,
              ...(households.length > 0 ? { invitedHouseholdIds } : {}),
            }),
          }
        );
        setNotice(`Updated ceremony "${title.trim()}" — synced live to guest timetables`);
      }
      setDrawerMode(null);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to save ceremony');
    } finally {
      setBusy(false);
    }
  };

  const filterController = useSalonFilterController(
    'tharo_wedding_ceremonies_filters_open',
    false,
    drawerMode !== null,
    'wedding-os-workspace'
  );

  useSalonGridZoomGesture({
    containerRef: listContainerRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });

  const ceremoniesToolbar = useWeddingToolbarLayout(filterController, 820);

  const pageSize = useSalonDynamicPageSize({
    layoutKey: 'wedding-ceremonies',
    viewMode: viewMode === 'table' ? 'table' : 'grid',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    rightInspectorSize: 'standard',
    deterministicTransition: true,
    hasKpiRow: false,
    tableRowHeight: 62,
    gridCardHeight: 215,
    mobileCardHeight: 165,
    maxGridCols: 3,
    containerRef: listContainerRef,
  });

  const { pagedItems: pagedCeremonies, safePage } = useMemo(
    () => paginateSalonItems(filtered, currentPage, pageSize),
    [filtered, currentPage, pageSize]
  );

  useSalonAnchorPage({
    items: filtered,
    getItemId: (item) => String(item._id),
    activeId: editingId,
    pageSize,
    currentPage: safePage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });

  useSalonScrollSelectedIntoView(
    listContainerRef,
    editingId,
    drawerMode !== null && viewMode !== 'atlas'
  );

  const atlasCeremonyItems = useMemo(
    () =>
      filtered.map((c, index) => {
        const statusTone = getCeremonyStatusTone(c.state);
        return {
          id: String(c._id),
          index,
          title: c.title,
          subtitle: c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName,
          metric: formatInVenueTz(c.startTime, venueTimezone, { day: 'numeric', month: 'short' }),
          statusLabel: getCeremonyStatusLabel(c.state),
          statusBadgeClass: getWeddingStatusClass(statusTone),
          secondaryBadge: c.isPrivate ? 'Selected Families' : 'All Guests',
          domainGroup: formatPhaseLabel(c.phaseKey),
          dateValue: c.startTime,
          isSelected: (drawerMode === 'view' || drawerMode === 'edit') && String(c._id) === editingId,
        };
      }),
    [filtered, drawerMode, editingId, venueTimezone]
  );

  const activeFiltersCount =
    (privacyFilter !== 'all' ? 1 : 0) +
    (phaseFilter !== 'all' ? 1 : 0) +
    (stateFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'chronological' || sortDir !== 'asc' ? 1 : 0);

  const resetAllFilters = () => {
    setPrivacyFilter('all');
    setPhaseFilter('all');
    setStateFilter('all');
    setSortBy('chronological');
    setSortDir('asc');
    setSearch('');
    setDebouncedSearch('');
    setCurrentPage(1);
  };

  const viewCerMeta = useMemo(() => {
    if (drawerMode !== 'view' || !editingId) return null;
    const viewCer = ceremonies.find((x) => String(x._id) === editingId);
    if (!viewCer) return null;
    const cid = String(viewCer._id);
    const headcount = cateringPerCeremonyById.get(cid);
    const invitedFams = ceremonyIndexMeta.invitedFamsMap.get(cid) || [];
    const invitedMembersCount = ceremonyIndexMeta.invitedMembersMap.get(cid) || 0;
    const matchingGroups = readWeddingFunctionGroupsClient(wedding).filter((g) =>
      (g.ceremonyIds || []).some((id: any) => String(id) === cid)
    );
    return { viewCer, cid, headcount, invitedFams, invitedMembersCount, matchingGroups };
  }, [drawerMode, editingId, ceremonies, cateringPerCeremonyById, ceremonyIndexMeta, wedding]);

  const ceremonyFormBlocks: WeddingPagedFormBlock[] = useMemo(() => [
    {
      id: 'cer-title',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Ceremony Title</span>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Sunset Mehendi & Folk Hi-Tea"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'cer-type-layout',
      content: (
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Ceremony Type
            </span>
            <SalonSelect
              value={phaseKey}
              onChange={(e) => setPhaseKey(e.target.value)}
              className="h-9 w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              <option value="haldi">Haldi / Pithi</option>
              <option value="mehendi">Mehendi</option>
              <option value="sangeet">Sangeet / Cocktail</option>
              <option value="pheras">Pheras / Vows / Nikah</option>
              <option value="reception">Reception Gala</option>
              <option value="custom">Custom Celebration</option>
            </SalonSelect>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Card Layout
            </span>
            <SalonSelect
              value={layoutStyle}
              onChange={(e) => setLayoutStyle(e.target.value as '' | 'arch' | 'silk_scroll')}
              className="h-9 w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              <option value="">Auto Default</option>
              <option value="arch">Sandstone Arch</option>
              <option value="silk_scroll">Silk Scroll</option>
            </SalonSelect>
          </div>
        </div>
      ),
    },
    {
      id: 'cer-poetic',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
            Poetic Subtitle (Optional)
          </span>
          <input
            type="text"
            value={poeticSubtitle}
            onChange={(e) => setPoeticSubtitle(e.target.value)}
            placeholder="e.g. A Ritual of Faith, Joy & Devotion"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'cer-start-dt',
      content: (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Start Date &amp; Time</span>
            <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">{venueTimezone}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <SalonDatePicker
              value={startTimeInput.slice(0, 10)}
              onChange={(e) => {
                const nextDate = e.target.value;
                const t = startTimeInput.slice(11, 16) || '16:00';
                setStartTimeInput(`${nextDate}T${t}`);
                const endDatePart = endTimeInput.slice(0, 10);
                const endTimePart = endTimeInput.slice(11, 16) || '20:00';
                if (!endDatePart || endDatePart < nextDate) {
                  setEndTimeInput(
                    `${endTimePart <= t ? shiftDateOnlyString(nextDate, 1) : nextDate}T${endTimePart}`
                  );
                }
              }}
              className="h-9 w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2 text-base md:text-xs tabular-nums"
            />
            <SalonTimePicker
              value={startTimeInput.slice(11, 16) || '16:00'}
              onChange={(e) => {
                const val = e.target.value;
                const d = startTimeInput.slice(0, 10) || new Date().toISOString().slice(0, 10);
                setStartTimeInput(`${d}T${val}`);
              }}
              className="h-9 w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2 text-base md:text-xs tabular-nums"
            />
          </div>
        </div>
      ),
    },
    {
      id: 'cer-end-dt',
      content: (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">End Date &amp; Time</span>
            {startTimeInput.slice(0, 10) &&
              endTimeInput.slice(0, 10) &&
              endTimeInput.slice(0, 10) > startTimeInput.slice(0, 10) && (
                <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                  Next Day (Overnight)
                </span>
              )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <SalonDatePicker
              value={endTimeInput.slice(0, 10)}
              onChange={(e) => {
                const t = endTimeInput.slice(11, 16) || '20:00';
                setEndTimeInput(`${e.target.value}T${t}`);
              }}
              className="h-9 w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2 text-base md:text-xs tabular-nums"
            />
            <SalonTimePicker
              value={endTimeInput.slice(11, 16) || '20:00'}
              onChange={(e) => {
                const val = e.target.value;
                const startD = startTimeInput.slice(0, 10) || new Date().toISOString().slice(0, 10);
                const startT = startTimeInput.slice(11, 16) || '16:00';
                const currentEndD = endTimeInput.slice(0, 10) || startD;
                const nextEndD =
                  currentEndD === startD && val <= startT
                    ? shiftDateOnlyString(startD, 1)
                    : currentEndD;
                setEndTimeInput(`${nextEndD}T${val}`);
              }}
              className="h-9 w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2 text-base md:text-xs tabular-nums"
            />
          </div>
        </div>
      ),
    },
    {
      id: 'cer-venue-mode',
      content: (
        <div className="flex flex-col gap-1">
          <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Venue Location Mode</span>
          <SalonSegmentedControl
            layoutId="ceremony-venue-mode"
            ariaLabel="Ceremony venue mode"
            value={venueMode}
            onChange={(v) => setVenueMode(v as 'in_property' | 'external_map')}
            options={[
              { value: 'in_property', label: 'In-Property Hall / Lawn' },
              { value: 'external_map', label: 'External Venue (Map)' },
            ]}
          />
        </div>
      ),
    },
    {
      id: 'cer-venue-name',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
            {venueMode === 'in_property' ? 'Hall, Courtyard or Lawn Name' : 'External Venue Name'}
          </span>
          <input
            type="text"
            required
            value={venueName}
            onChange={(e) => setVenueName(e.target.value)}
            placeholder={
              venueMode === 'in_property'
                ? 'e.g. Lily Pond Courtyard, Heritage Wing'
                : 'e.g. City Palace Zenana Mahal, Udaipur'
            }
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'cer-venue-address',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
            Full Venue Street Address (Optional)
          </span>
          <input
            type="text"
            value={fullAddress}
            onChange={(e) => setFullAddress(e.target.value)}
            placeholder="e.g. Pichola Palace Road, Udaipur, Rajasthan 313001"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'cer-wayfinding-or-map',
      content: venueMode === 'in_property' ? (
        <label className="flex flex-col gap-1">
          <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
            Floor, Wing &amp; Lift Wayfinding
          </span>
          <input
            type="text"
            value={wayfindingNote}
            onChange={(e) => setWayfindingNote(e.target.value)}
            placeholder="e.g. Take South Lift to Poolside Level, turn right past Lobby"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ) : (
        <label className="flex flex-col gap-1">
          <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
            External Google Maps Link
          </span>
          <input
            type="url"
            value={venueMapUrl}
            onChange={(e) => setVenueMapUrl(e.target.value)}
            placeholder="https://maps.google.com"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'cer-backup-venue',
      content: (
        <div className="rounded-xl bg-white/75 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowBackupVenue((v) => !v)}
            className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
          >
            <span>Optional Backup / Rain Venue {backupVenueName ? `(${backupVenueName})` : ''}</span>
            {showBackupVenue ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {showBackupVenue && (
            <div className="px-3 pb-3 pt-1 border-t border-slate-200/60 dark:border-white/[0.06]">
              <input
                type="text"
                value={backupVenueName}
                onChange={(e) => setBackupVenueName(e.target.value)}
                placeholder="Leave blank if not needed (e.g. Crystal AC Ballroom)"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'cer-contingencies',
      content: (
        <div className="rounded-xl bg-white/75 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 overflow-hidden">
          <button
            type="button"
            onClick={() => setContingenciesOpen((v) => !v)}
            className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
          >
            <span>Contingency Plans ({contingencies.length})</span>
            {contingenciesOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {contingenciesOpen && (
            <div className="px-3 pb-3 pt-2 border-t border-slate-200/60 dark:border-white/[0.06] space-y-2.5">
              {contingencySuggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {contingencySuggestions.map((preset: any) => {
                    const already = contingencies.some(
                      (c) => c.label.toLowerCase() === String(preset.label || '').toLowerCase()
                    );
                    return (
                      <button
                        key={preset.planId || preset.label}
                        type="button"
                        disabled={already}
                        onClick={() =>
                          setContingencies((prev) => [
                            ...prev,
                            {
                              planId: preset.planId || `plan_${Date.now()}`,
                              label: String(preset.label || 'Backup Plan'),
                              category: preset.category || 'custom',
                              venueName: preset.venueName || backupVenueName || '',
                              delayMinutes: Number(preset.delayMinutes || 0),
                              guestNoticeTemplate: preset.guestNoticeTemplate || '',
                            },
                          ])
                        }
                        className="tahoe-touch-target relative h-8 px-2.5 rounded-lg border border-slate-200/80 dark:border-white/12 bg-white dark:bg-[#14151a] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 hover:border-teal-400 disabled:opacity-45 cursor-pointer"
                      >
                        + {preset.label}
                      </button>
                    );
                  })}
                </div>
              )}
              {contingencies.map((plan, pIdx) => (
                <div
                  key={plan.planId || pIdx}
                  className="rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#14151a] p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={plan.label}
                      onChange={(e) =>
                        setContingencies((prev) =>
                          prev.map((item, idx) => (idx === pIdx ? { ...item, label: e.target.value } : item))
                        )
                      }
                      placeholder="Plan label (e.g. Rain Backup Ballroom)"
                      className="flex-1 h-9 rounded-lg bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setContingencies((prev) => prev.filter((_, idx) => idx !== pIdx))}
                      aria-label="Remove contingency plan"
                      className="tahoe-touch-target relative w-8 h-8 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <SalonSelect
                      value={plan.category || 'custom'}
                      onChange={(e) =>
                        setContingencies((prev) =>
                          prev.map((item, idx) => (idx === pIdx ? { ...item, category: e.target.value } : item))
                        )
                      }
                      className="h-9 rounded-lg bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                    >
                      <option value="weather">Weather / Rain</option>
                      <option value="heat">Heat / Shade</option>
                      <option value="curfew">Sound Curfew</option>
                      <option value="timing">Timing Delay</option>
                      <option value="overflow">Crowd Overflow</option>
                      <option value="custom">Custom</option>
                    </SalonSelect>
                    <input
                      type="number"
                      min={0}
                      max={360}
                      value={plan.delayMinutes ?? 0}
                      onChange={(e) =>
                        setContingencies((prev) =>
                          prev.map((item, idx) =>
                            idx === pIdx ? { ...item, delayMinutes: Number(e.target.value) || 0 } : item
                          )
                        )
                      }
                      placeholder="Delay (mins)"
                      className="h-9 rounded-lg bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs tabular-nums"
                    />
                  </div>
                  <input
                    type="text"
                    value={plan.venueName || ''}
                    onChange={(e) =>
                      setContingencies((prev) =>
                        prev.map((item, idx) => (idx === pIdx ? { ...item, venueName: e.target.value } : item))
                      )
                    }
                    placeholder="Override venue for this plan (optional)"
                    className="w-full h-9 rounded-lg bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setContingencies((prev) => [
                    ...prev,
                    {
                      planId: `plan_${Date.now()}_${prev.length + 1}`,
                      label: '',
                      category: 'weather',
                      venueName: backupVenueName || '',
                      delayMinutes: 0,
                    },
                  ])
                }
                className="tahoe-touch-target relative w-full h-9 rounded-lg border border-dashed border-slate-300 dark:border-white/20 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/8 cursor-pointer"
              >
                + Add Custom Contingency Plan
              </button>
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'cer-dress-code',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
            Dress Code Name
          </span>
          <input
            type="text"
            value={dressCode}
            onChange={(e) => setDressCode(e.target.value)}
            placeholder="e.g. Yellow & Cream"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'cer-swatches',
      content: (
        <div className="space-y-1">
          <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
            Dress Code Color Swatches
          </span>
          <WeddingDressSwatchesEditor
            swatches={dressColorSwatches}
            onChange={setDressColorSwatches}
          />
        </div>
      ),
    },
    {
      id: 'cer-program-notes',
      content: (
        <label className="flex flex-col gap-1">
          <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
            Program Highlights &amp; Notes
          </span>
          <textarea
            rows={2}
            value={programNotes}
            onChange={(e) => setProgramNotes(e.target.value)}
            placeholder="Live folk music, bridal entry at 7:30 PM, chilled thandai bar"
            className={WEDDING_SLATE_TEXTAREA_CLASS}
          />
        </label>
      ),
    },
    {
      id: 'cer-sub-rituals',
      content: (
        <div className="space-y-1.5 rounded-xl bg-white/75 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
              Sub-Ritual Timings ({subRituals.length}/8)
            </span>
            <button
              type="button"
              onClick={() =>
                subRituals.length < 8 &&
                setSubRituals((prev) => [...prev, { label: '', time: '' }])
              }
              className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 cursor-pointer"
            >
              + Add Ritual
            </button>
          </div>
          {subRituals.map((r, rIdx) => (
            <div key={rIdx} className="grid grid-cols-5 gap-1.5 items-center">
              <input
                type="text"
                value={r.label}
                onChange={(e) =>
                  setSubRituals((prev) =>
                    prev.map((item, idx) =>
                      idx === rIdx ? { ...item, label: e.target.value } : item
                    )
                  )
                }
                placeholder="Ritual (e.g. Varmala)"
                className="col-span-3 h-8 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
              />
              <input
                type="text"
                value={r.time}
                onChange={(e) =>
                  setSubRituals((prev) =>
                    prev.map((item, idx) =>
                      idx === rIdx ? { ...item, time: e.target.value } : item
                    )
                  )
                }
                placeholder="4:00 PM"
                className="col-span-1 h-8 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-1.5 text-base md:text-xs tabular-nums"
              />
              <button
                type="button"
                aria-label="Remove sub-ritual"
                onClick={() => setSubRituals((prev) => prev.filter((_, idx) => idx !== rIdx))}
                className="tahoe-touch-target relative text-[11px] font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      ),
    },
    {
      id: 'cer-poc',
      content: (
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={hostContactName}
            onChange={(e) => setHostContactName(e.target.value)}
            placeholder="Event RSVP Contact"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
          <input
            type="text"
            value={hostContactPhone}
            onChange={(e) => setHostContactPhone(e.target.value)}
            placeholder="Contact Phone"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </div>
      ),
    },
    {
      id: 'cer-photos',
      content: (
        <div className="space-y-1.5 rounded-xl bg-white/75 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
              Ceremony Photos ({mediaKeys.length}/3)
            </span>
            {mediaKeys.length < 3 && (
              <label className="tahoe-touch-target relative h-8 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold inline-flex items-center cursor-pointer">
                <span>{uploadingCerPhoto ? 'Uploading…' : '+ Upload Photo'}</span>
                <input
                  type="file"
                  accept="image/webp,image/png,image/jpeg"
                  className="hidden"
                  disabled={uploadingCerPhoto}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.currentTarget.value = '';
                    if (!f) return;
                    setUploadingCerPhoto(true);
                    try {
                      const mimeType = f.type || 'image/webp';
                      const meta = await weddingApiFetch<{ uploadUrl: string; storageKey: string }>(
                        `/planner/weddings/${encodeURIComponent(wedding._id)}/theme-artwork/upload-url`,
                        {
                          method: 'POST',
                          body: JSON.stringify({
                            slot: 'ceremony_photo',
                            fileName: f.name,
                            mimeType,
                            fileSizeBytes: f.size,
                          }),
                        }
                      );
                      const putRes = await fetch(meta.uploadUrl, {
                        method: 'PUT',
                        headers: { 'Content-Type': mimeType },
                        body: f,
                      });
                      if (!putRes.ok) throw new Error('Ceremony image upload failed');
                      setMediaKeys((prev) => [...prev, meta.storageKey]);
                      setMediaUrls((prev) => [...prev, URL.createObjectURL(f)]);
                    } catch (err: any) {
                      setNotice(err?.message || 'Unable to upload ceremony photo.');
                    } finally {
                      setUploadingCerPhoto(false);
                    }
                  }}
                />
              </label>
            )}
          </div>
          {mediaUrls.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {mediaUrls.map((u, idx) => (
                <div key={idx} className="relative w-12 h-12 rounded-lg overflow-hidden border border-slate-200 dark:border-white/15">
                  <img src={u} alt={`Ceremony ${idx + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    aria-label={`Remove photo ${idx + 1}`}
                    onClick={() => {
                      setMediaUrls((prev) => prev.filter((_, i) => i !== idx));
                      setMediaKeys((prev) => prev.filter((_, i) => i !== idx));
                    }}
                    className="tahoe-touch-target absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'cer-toggle-private',
      content: (
        <WeddingTahoeToggle
          compact
          checked={isPrivate}
          onChange={setIsPrivate}
          label="Selected Families Only"
          description="Hidden from uninvited families across schedule and calendar"
        />
      ),
    },
    {
      id: 'cer-toggle-solemn',
      content: (
        <WeddingTahoeToggle
          compact
          checked={isSolemnRitual}
          onChange={setIsSolemnRitual}
          label="Quiet Ceremony Mode"
          description="Flags this ceremony as a quiet or sacred ritual window"
        />
      ),
    },
    {
      id: 'cer-toggle-strict',
      content: (
        <WeddingTahoeToggle
          compact
          checked={strictStartTime}
          onChange={setStrictStartTime}
          label="Strict Start Time (Muhurat / Baraat)"
          description="Require guest arrival before start time in travel filters"
        />
      ),
    },
    {
      id: 'cer-custom-lead',
      content: (
        <div className="rounded-xl bg-white/80 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-3 py-2 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
            Custom Reminder Lead (mins)
          </span>
          <input
            type="number"
            min={15}
            max={360}
            value={customPrepLeadMinutes}
            onChange={(e) => setCustomPrepLeadMinutes(e.target.value)}
            placeholder="Inherit"
            className="w-24 h-8 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs tabular-nums text-slate-900 dark:text-white"
          />
        </div>
      ),
    },
    {
      id: 'cer-toggle-serves-food',
      content: (
        <WeddingTahoeToggle
          compact
          checked={servesFood}
          onChange={setServesFood}
          label="Serves Food & Dining"
          description="Shows food meal preferences for guests on this ceremony"
        />
      ),
    },
    ...(servesFood
      ? [
          {
            id: 'cer-toggle-veg',
            content: (
              <WeddingTahoeToggle
                compact
                checked={pureVegOnly}
                onChange={setPureVegOnly}
                label="Pure Veg Only"
                description="Limits meal counts to Veg / Jain for this event"
              />
            ),
          } satisfies WeddingPagedFormBlock,
        ]
      : []),
    {
      id: 'cer-toggle-serves-bar',
      content: (
        <WeddingTahoeToggle
          compact
          checked={servesBar}
          onChange={setServesBar}
          label="Serves Bar & Drinks"
          description="Shows drink & bar preferences on the Kitchen Sheet for this event"
        />
      ),
    },
    {
      id: 'cer-toggle-skip',
      content: (
        <WeddingTahoeToggle
          compact
          checked={skipRsvp}
          onChange={setSkipRsvp}
          label="Informational Only (Skip RSVP)"
          description="Displays timing without per-person RSVP toggle"
        />
      ),
    },
    ...(households.length > 0
      ? [
          {
            id: 'ceremony-invited-households',
            content: (
              <div className="salon-tahoe-inset-well rounded-xl p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
                    Invited Households ({invitedHouseholdIds.length}/{households.length})
                  </span>
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                    <button
                      type="button"
                      onClick={() => setInvitedHouseholdIds(households.map((h) => String(h._id)))}
                      className="tahoe-touch-target relative px-1.5 py-0.5 hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvitedHouseholdIds([])}
                      className="tahoe-touch-target relative px-1.5 py-0.5 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                {households.length > 6 && (
                  <input
                    type="text"
                    value={householdPickerQuery}
                    onChange={(e) => setHouseholdPickerQuery(e.target.value)}
                    placeholder="Filter households by name or side"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                )}
                <div className="max-h-56 overflow-y-auto space-y-1 scrollbar-none">
                  {households
                    .filter((hh) => {
                      const q = householdPickerQuery.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        String(hh.householdName || '').toLowerCase().includes(q) ||
                        String(hh.side || '').toLowerCase().includes(q)
                      );
                    })
                    .map((hh) => {
                      const id = String(hh._id);
                      const checked = invitedHouseholdIds.includes(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() =>
                            setInvitedHouseholdIds((prev) =>
                              checked ? prev.filter((x) => x !== id) : [...prev, id]
                            )
                          }
                          className={`tahoe-touch-target relative w-full min-h-[38px] lg:min-h-0 px-2.5 py-1.5 rounded-lg border text-left flex items-center justify-between gap-2 text-[11px] cursor-pointer transition ${
                            checked
                              ? 'bg-teal-50/85 dark:bg-teal-950/35 border-teal-500/40 text-slate-900 dark:text-white'
                              : 'bg-white/80 dark:bg-[#17181b] border-slate-200/75 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <span
                              className={`w-4 h-4 rounded-md inline-flex items-center justify-center shrink-0 ${
                                checked
                                  ? 'bg-teal-700 text-white'
                                  : 'border border-slate-300 dark:border-white/20 bg-white dark:bg-transparent'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                            <span className="truncate font-medium">{hh.householdName}</span>
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-zinc-400 capitalize shrink-0">{hh.side}</span>
                        </button>
                      );
                    })}
                </div>
              </div>
            ),
          } satisfies WeddingPagedFormBlock,
        ]
      : []),
  ], [
    title,
    phaseKey,
    poeticSubtitle,
    layoutStyle,
    venueTimezone,
    startTimeInput,
    endTimeInput,
    venueMode,
    venueName,
    fullAddress,
    wayfindingNote,
    venueMapUrl,
    showBackupVenue,
    backupVenueName,
    contingenciesOpen,
    contingencies,
    contingencySuggestions,
    dressCode,
    dressColorSwatches,
    programNotes,
    subRituals,
    hostContactName,
    hostContactPhone,
    mediaKeys,
    mediaUrls,
    uploadingCerPhoto,
    wedding._id,
    isPrivate,
    isSolemnRitual,
    strictStartTime,
    customPrepLeadMinutes,
    servesFood,
    pureVegOnly,
    servesBar,
    skipRsvp,
    households,
    invitedHouseholdIds,
    householdPickerQuery,
  ]);

  const isCatererHeaderPopoverOpen = Boolean(
    catererMenuAnchorEl && catererChevronRef.current && catererMenuAnchorEl === catererChevronRef.current
  );

  const catererStatusBadgeClass = `inline-flex items-center justify-center rounded-md px-2 py-0.5 text-[10.5px] font-semibold border whitespace-nowrap shrink-0 leading-tight ${
    WEDDING_STATUS_TONE_CLASSES[fullCatererUrl ? 'emerald' : 'neutral']
  }`;

  const catererHeaderSplitPill = (
    <div
      data-testid="ceremonies-caterer-split-pill"
      className="inline-flex items-stretch max-w-full rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/90 dark:border-white/[0.11] shadow-[0_1px_3px_rgba(15,23,42,0.05)] dark:shadow-none"
    >
      {fullCatererUrl ? (
        <a
          href={fullCatererUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setCatererMenuAnchorEl(null)}
          data-testid="ceremonies-caterer-open-btn"
          data-tahoe-tooltip={t('cta_open_caterer_sheet')}
          className="tahoe-touch-target relative focus:z-10 h-9 px-3 rounded-l-xl inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-zinc-100 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] active:bg-slate-900/[0.07] dark:active:bg-white/[0.10] transition-colors whitespace-nowrap min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60"
        >
          <UtensilsCrossed className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300 shrink-0" />
          <span className="truncate">{t('cta_open_caterer_sheet')}</span>
          <ExternalLink className="w-3 h-3 text-slate-400 dark:text-zinc-400 shrink-0" />
        </a>
      ) : (
        <button
          type="button"
          data-tahoe-popover-child={isCatererHeaderPopoverOpen ? 'true' : undefined}
          onClick={() => {
            const trigger = catererChevronRef.current;
            if (!trigger) return;
            setCatererMenuAnchorEl((prev) => (prev === trigger ? null : trigger));
          }}
          data-testid="ceremonies-caterer-open-btn"
          data-tahoe-tooltip={t('msg_caterer_link_disabled_hint')}
          className="tahoe-touch-target relative focus:z-10 h-9 px-3 rounded-l-xl inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 dark:text-zinc-500 hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.04] transition-colors whitespace-nowrap min-w-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60"
        >
          <UtensilsCrossed className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
          <span className="truncate">{t('cta_open_caterer_sheet')}</span>
          <ExternalLink className="w-3 h-3 opacity-50 shrink-0" />
        </button>
      )}
      <div
        aria-hidden="true"
        className="w-px self-stretch bg-slate-200/85 dark:bg-white/[0.10] shrink-0"
      />
      <button
        ref={catererChevronRef}
        type="button"
        disabled={catererBusy}
        aria-haspopup="menu"
        aria-expanded={isCatererHeaderPopoverOpen}
        aria-controls={isCatererHeaderPopoverOpen ? 'ceremonies-caterer-popover-menu' : undefined}
        aria-label={t('tooltip_caterer_link_actions')}
        data-tahoe-tooltip={t('tooltip_caterer_link_actions')}
        data-testid="ceremonies-caterer-chevron-btn"
        onClick={() => {
          const trigger = catererChevronRef.current;
          if (!trigger) return;
          setCatererMenuAnchorEl((prev) => (prev === trigger ? null : trigger));
        }}
        className={`tahoe-touch-target relative focus:z-10 h-9 w-9 [@media(pointer:coarse)]:min-w-[44px] rounded-r-xl inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60 ${
          isCatererHeaderPopoverOpen
            ? 'bg-slate-900/[0.07] dark:bg-white/[0.12] text-slate-950 dark:text-white'
            : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white'
        }`}
      >
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-150 ${
            isCatererHeaderPopoverOpen ? 'rotate-180' : ''
          }`}
        />
      </button>
    </div>
  );

  const headerSplitPillPortal =
    headerWidgetSlot === undefined ? (
      <div className="flex justify-end pb-1 shrink-0">{catererHeaderSplitPill}</div>
    ) : headerWidgetSlot ? (
      createPortal(catererHeaderSplitPill, headerWidgetSlot)
    ) : null;

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:overflow-hidden">
      {headerSplitPillPortal}
      <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
        <SalonAdaptiveFilterDrawer
          mode={filterController.mode}
          isDockedOpen={filterController.isDockedOpen}
          isOverlayOpen={filterController.isOverlayOpen}
          onCloseOverlay={filterController.closeOverlay}
          width={252}
        >
          <div className="flex flex-col h-full min-h-0 overflow-hidden">
            <div className="p-3 pb-2 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">Filters</span>
              <div className="flex items-center gap-1 shrink-0">
                {(activeFiltersCount > 0 || search.trim() !== '') && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="tahoe-touch-target relative text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                {filterController.mode !== 'overlay' && (
                  <button
                    type="button"
                    onClick={filterController.mode === 'docked' ? filterController.toggleFilters : filterController.closeOverlay}
                    aria-label="Hide filters"
                    data-tahoe-tooltip={filterController.mode === 'docked' ? 'Hide Filters' : 'Close Filters'}
                    className="tahoe-touch-target relative w-8 h-8 lg:w-7 lg:h-7 rounded-xl text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center justify-center cursor-pointer"
                  >
                    {filterController.mode === 'docked' ? (
                      <PanelLeftClose className="w-3.5 h-3.5" />
                    ) : (
                      <X className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="px-3 pt-2 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
              <SalonAtlasFilterSection
                layoutId="wedding-ceremonies-atlas"
                domainLabel="Phase"
                hasDateValues
                isVisible={viewMode === 'atlas'}
              />

              <SalonFilterDisclosureSection
                title="Ceremony Phase"
                isOpen={phaseOpen}
                onToggle={() => setPhaseOpen((v) => !v)}
                summary={
                  phaseFilter === 'all'
                    ? 'All'
                    : availablePhases.find((p) => p.key === phaseFilter)?.label || formatPhaseLabel(phaseFilter)
                }
              >
                <button
                  type="button"
                  onClick={() => setPhaseFilter('all')}
                  className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                    phaseFilter === 'all'
                      ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <span>All Phases</span>
                  <span className="text-[11px] tabular-nums opacity-75">{ceremonies.length}</span>
                </button>
                {availablePhases.map((ph) => (
                  <button
                    key={ph.key}
                    type="button"
                    onClick={() => setPhaseFilter(ph.key)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      phaseFilter === ph.key
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="truncate">{ph.label}</span>
                    <span className="text-[11px] tabular-nums opacity-75">{ph.count}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Privacy & Access"
                isOpen={privacyOpen}
                onToggle={() => setPrivacyOpen((v) => !v)}
                summary={
                  privacyFilter === 'all'
                    ? 'All'
                    : privacyFilter === 'public'
                    ? 'All Guests'
                    : 'Selected Families'
                }
              >
                {(
                  [
                    { value: 'all', label: 'All Events' },
                    { value: 'public', label: 'All Guests' },
                    { value: 'private', label: 'Selected Families' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setPrivacyFilter(opt.value)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      privacyFilter === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{opt.label}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Live Status"
                isOpen={stateOpen}
                onToggle={() => setStateOpen((v) => !v)}
                summary={
                  stateFilter === 'all'
                    ? 'All'
                    : stateFilter === 'scheduled'
                    ? 'Upcoming'
                    : stateFilter === 'live'
                    ? 'Live'
                    : 'Completed'
                }
              >
                {[
                  { value: 'all' as const, label: 'All States' },
                  { value: 'scheduled' as const, label: 'Upcoming' },
                  { value: 'live' as const, label: 'Live' },
                  { value: 'completed' as const, label: 'Completed' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStateFilter(opt.value)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      stateFilter === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{opt.label}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>

              <SalonFilterSortSection
                title="Sort By"
                isOpen={sortOpen}
                onToggle={() => setSortOpen((v) => !v)}
                activeValue={sortBy}
                activeDirection={sortDir}
                defaultValue="chronological"
                options={[
                  { value: 'chronological', label: 'Start Time', direction: sortBy === 'chronological' ? sortDir : 'asc' },
                  { value: 'title', label: 'Ceremony Name', direction: sortBy === 'title' ? sortDir : 'asc' },
                  { value: 'attendance', label: 'Confirmed Headcount', direction: sortBy === 'attendance' ? sortDir : 'desc' },
                ]}
                onSelect={(val) => toggleSort(val as 'chronological' | 'title' | 'attendance')}
              />
            </div>
          </div>
        </SalonAdaptiveFilterDrawer>

        <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3">
          <SalonToolbarBar
            workspaceId="wedding-os-workspace"
            compact={ceremoniesToolbar.isCompact}
            nowrap={ceremoniesToolbar.useSingleRow}
            onWidthChange={ceremoniesToolbar.setToolbarWidth}
          >
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                  compact={ceremoniesToolbar.isCompact}
                  onClick={filterController.toggleFilters}
                  activeCount={activeFiltersCount}
                />
              )}
              <SalonToolbarSearch
                value={search}
                onChange={setSearch}
                placeholder="Search ceremony, venue, dress code"
                compact={ceremoniesToolbar.isCompact}
                className="flex-1 min-w-0 max-w-[320px]"
              />
              {privacyFilter !== 'all' && (
                <span className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl bg-teal-500/12 text-teal-800 dark:text-teal-200 text-xs font-semibold shrink-0 max-w-[140px]">
                  <span className="truncate">{privacyFilter === 'public' ? 'All Guests' : 'Selected Families'}</span>
                  <button
                    type="button"
                    onClick={() => setPrivacyFilter('all')}
                    aria-label="Clear privacy filter"
                    className="tahoe-touch-target relative w-4 h-4 rounded-full hover:bg-teal-500/20 inline-flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0 max-w-full shrink-0 ml-auto">
              <SalonListPagination
                totalItems={filtered.length}
                currentPage={safePage}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onOpenAtlas={() => setViewMode('atlas')}
              />
              <SalonToolbarIconButton
                icon={
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      isRefreshing || localRefreshing ? 'animate-spin' : ''
                    }`}
                  />
                }
                label="Refresh ceremonies"
                title="Refresh ceremonies"
                onClick={async () => {
                  setLocalRefreshing(true);
                  try {
                    await Promise.resolve(onRefresh());
                  } finally {
                    setLocalRefreshing(false);
                  }
                }}
              />
              <SalonToolbarOverflowMenu
                compact={ceremoniesToolbar.isOverflowCompact}
                viewToggle={{
                  layoutId: 'wedding-ceremonies-view',
                  ariaLabel: 'Ceremonies layout',
                  value: viewMode,
                  onChange: (next) => setViewMode(next as 'table' | 'grid' | 'atlas'),
                  options: appendAtlasViewOption([
                    { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                    { value: 'grid', label: 'Card Grid', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                  ]),
                }}
                items={[]}
              />
              {!isReadOnly && drawerMode !== 'create' && (
                <SalonToolbarPrimaryButton
                  label="Add Ceremony"
                  mobileLabel="Add"
                  compact={ceremoniesToolbar.isCompact}
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => openCreate()}
                />
              )}
            </div>
          </SalonToolbarBar>

          <div
            ref={listContainerRef}
            data-salon-scroll-canvas="true"
            className={`flex-1 min-w-0 lg:min-h-0 pb-24 lg:pb-2 @container ${
              viewMode === 'table' && pagedCeremonies.length > 0
                ? 'lg:flex lg:flex-col lg:overflow-hidden'
                : `lg:overflow-y-auto overscroll-contain scrollbar-none ${
                    filtered.length > 0 && (viewMode === 'grid' || viewMode === 'atlas')
                      ? 'salon-grid-shadow-canvas'
                      : ''
                  }`
            }`}
          >
            {filtered.length === 0 ? (
              <SalonEmptyState
                icon={<Users className="w-5 h-5" />}
                title={ceremonies.length === 0 ? 'No ceremonies added yet' : 'No matching ceremonies'}
                hint={
                  ceremonies.length === 0
                    ? 'Add your wedding events, venues, dress codes, and contingency plans.'
                    : 'Try adjusting your phase, privacy, or search filters.'
                }
                actionLabel={ceremonies.length === 0 && !isReadOnly ? 'Add Ceremony' : undefined}
                onAction={ceremonies.length === 0 && !isReadOnly ? () => openCreate() : undefined}
                secondaryLabel={ceremonies.length > 0 ? 'Clear Filters' : undefined}
                onSecondaryAction={ceremonies.length > 0 ? resetAllFilters : undefined}
              />
            ) : viewMode === 'atlas' ? (
              <SalonSemanticAtlas
                layoutId="wedding-ceremonies-atlas"
                domainLabel="Phase"
                gridPageSize={pageSize}
                items={atlasCeremonyItems}
                onSelectItem={(item, targetPage) => {
                  const target = filtered[item.index];
                  setCurrentPage(targetPage);
                  setViewMode('grid');
                  triggerCeremonyPulse(item.id);
                  if (target) openView(target);
                }}
                onFocusGroup={(groupKey) => {
                  const matched = availablePhases.find((p) => p.label === groupKey);
                  if (matched) {
                    setPhaseFilter(matched.key);
                    setCurrentPage(1);
                  }
                  setViewMode('grid');
                }}
                onExitAtlas={() => setViewMode('grid')}
              />
            ) : (
              <>
                {viewMode === 'table' && (
                  <div className="@container hidden lg:flex h-fit max-h-full flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
                    <div className="overflow-x-auto overscroll-x-contain flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                      <table data-tahoe-grid-table="true" className="w-full border-collapse text-xs">
                        <thead className="sticky top-0 z-10">
                          <tr>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              <SalonSortableHeader
                                label="Ceremony & Schedule"
                                active={sortBy === 'chronological' || sortBy === 'title'}
                                direction={sortBy === 'chronological' || sortBy === 'title' ? sortDir : null}
                                onClick={() => toggleSort('chronological')}
                              />
                            </th>
                            <th className="hidden @[740px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Venue &amp; Backup
                            </th>
                            <th className="hidden @[920px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Attire &amp; Palette Swatches
                            </th>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              <SalonSortableHeader
                                label="Access / State"
                                active={sortBy === 'attendance'}
                                direction={sortBy === 'attendance' ? sortDir : null}
                                onClick={() => toggleSort('attendance')}
                              />
                            </th>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {pagedCeremonies.map((c) => {
                            const headcount = cateringPerCeremonyById.get(String(c._id));
                            const isSelected = (drawerMode === 'view' || drawerMode === 'edit') && String(c._id) === editingId;
                            return (
                              <tr
                                key={String(c._id)}
                                data-salon-selected={isSelected ? 'true' : undefined}
                                onClick={() => openView(c)}
                                className={`cursor-pointer ${
                                  isSelected ? 'salon-row-selected' : ''
                                }`}
                              >
                                <td className="py-3 px-3 align-middle text-left">
                                  <p className="font-semibold text-slate-950 dark:text-white whitespace-normal break-words">
                                    {c.title}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                                    {formatInVenueTz(c.startTime, venueTimezone, {
                                      day: 'numeric',
                                      month: 'short',
                                      hour: 'numeric',
                                      minute: '2-digit',
                                      hour12: true,
                                    })}
                                    {Number(c.delayMinutes) > 0 ? ` (+${c.delayMinutes}m)` : ''}
                                    {headcount ? ` · ${headcount.attendingCount ?? headcount.confirmedPax ?? 0} confirmed` : ''}
                                  </p>
                                </td>
                                <td className="hidden @[740px]:table-cell py-3 px-3 align-middle text-center">
                                  <p className="font-medium text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                                    {c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 max-h-10 overflow-y-auto scrollbar-none">
                                    {c.venueMode === 'external_map'
                                      ? 'External Venue · Maps Pin'
                                      : c.wayfindingNote || 'In-Property Hall / Lawn'}
                                  </p>
                                  {c.backupVenueName && (
                                    <p className="text-[11px] text-slate-400 dark:text-zinc-500">
                                      Backup: {c.backupVenueName}
                                    </p>
                                  )}
                                </td>
                                <td className="hidden @[920px]:table-cell py-3 px-3 align-middle text-center">
                                  <p className="text-slate-800 dark:text-zinc-200 font-medium">
                                    {c.dressCode || 'Festive Traditional'}
                                  </p>
                                  {Array.isArray(c.dressColorSwatches) && c.dressColorSwatches.length > 0 ? (
                                    <div className="flex items-center justify-center gap-1 mt-1">
                                      {c.dressColorSwatches.slice(0, 5).map((sw: any, sIdx: number) => {
                                        const resolved = resolveBasicDressSwatch(sw, sIdx);
                                        return (
                                          <span
                                            key={`${resolved.hex}-${sIdx}`}
                                            data-tahoe-tooltip={resolved.label}
                                            data-tahoe-always="true"
                                            className="w-3.5 h-3.5 rounded-full border border-black/15 dark:border-white/25"
                                            style={getDressSwatchSurfaceStyle(resolved)}
                                          />
                                        );
                                      })}
                                    </div>
                                  ) : (
                                    <div className="flex justify-center">
                                      <CeremonyAttireSwatches dressCode={c.dressCode} phaseKey={c.phaseKey} />
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-3 align-middle text-center">
                                  <div className="inline-flex flex-col items-center gap-1">
                                    <span className={getWeddingStatusClass(getCeremonyStatusTone(c.state))}>
                                      {getCeremonyStatusLabel(c.state)}
                                    </span>
                                    <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                                      {c.isPrivate ? 'Selected Families' : 'All Guests'}
                                      {c.isSolemnRitual ? ' · Quiet' : ''}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-3 px-3 align-middle text-center">
                                  <div className="inline-flex items-center justify-center gap-1.5">
                                    <SalonViewActionButton
                                      isSelected={isSelected}
                                      label={`View ${c.title}`}
                                      tooltip="View Ceremony"
                                      onClick={() => openView(c)}
                                    />
                                    {!isReadOnly && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void requestDeleteCeremony(c, e.currentTarget);
                                        }}
                                        data-tahoe-tooltip="Delete Ceremony"
                                        aria-label={`Delete ${c.title}`}
                                        className={getSalonTableIconBtnClass('rose')}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <SalonZoomCanvas modeKey="wedding-ceremonies-grid" className={viewMode === 'table' ? 'lg:hidden' : ''}>
                  <div className={viewMode === 'grid' ? SALON_STANDARD_GRID_COLS_CLASS : SALON_MOBILE_CARD_GRID_CLASS}>
                    {pagedCeremonies.map((c) => {
                      const headcount = cateringPerCeremonyById.get(String(c._id));
                      const isSelected = (drawerMode === 'view' || drawerMode === 'edit') && String(c._id) === editingId;
                      return (
                        <div
                          key={String(c._id)}
                          data-salon-selected={isSelected ? 'true' : undefined}
                          onClick={() => openView(c)}
                          className={`h-full flex flex-col justify-between salon-tahoe-grid-card rounded-2xl p-4 cursor-pointer ${
                            isSelected ? 'salon-card-selected' : ''
                          } ${highlightedCeremonyId === String(c._id) ? 'salon-atlas-target-ring' : ''}`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                  {c.title}
                                </h3>
                                <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                                  {formatInVenueTz(c.startTime, venueTimezone, {
                                    day: 'numeric',
                                    month: 'short',
                                    hour: 'numeric',
                                    minute: '2-digit',
                                    hour12: true,
                                  })}
                                  {Number(c.delayMinutes) > 0 ? ` (+${c.delayMinutes}m)` : ''}
                                </p>
                              </div>
                              <span className={`${getWeddingStatusClass(getCeremonyStatusTone(c.state))} shrink-0`}>
                                {getCeremonyStatusLabel(c.state)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-zinc-300 whitespace-normal break-words">
                              {c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName}
                            </p>
                            <div className="pt-0.5">
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                                {c.dressCode || 'Festive Traditional'}
                              </p>
                              {Array.isArray(c.dressColorSwatches) && c.dressColorSwatches.length > 0 ? (
                                <div className="flex items-center gap-1">
                                  {c.dressColorSwatches.slice(0, 5).map((sw: any, sIdx: number) => {
                                    const resolved = resolveBasicDressSwatch(sw, sIdx);
                                    return (
                                      <span
                                        key={`${resolved.hex}-${sIdx}`}
                                        data-tahoe-tooltip={resolved.label}
                                        data-tahoe-always="true"
                                        className="w-3.5 h-3.5 rounded-full border border-black/15 dark:border-white/25"
                                        style={getDressSwatchSurfaceStyle(resolved)}
                                      />
                                    );
                                  })}
                                </div>
                              ) : (
                                <CeremonyAttireSwatches dressCode={c.dressCode} phaseKey={c.phaseKey} />
                              )}
                            </div>
                          </div>

                          <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2 text-xs">
                            <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                              {c.isPrivate ? 'Selected Families' : 'All Guests'}
                              {headcount ? ` · ${headcount.attendingCount ?? headcount.confirmedPax ?? 0} confirmed` : ''}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <SalonViewActionButton
                                isSelected={isSelected}
                                label={`View ${c.title}`}
                                tooltip="View Ceremony"
                                onClick={() => openView(c)}
                              />
                              {!isReadOnly && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void requestDeleteCeremony(c, e.currentTarget);
                                  }}
                                  aria-label={`Delete ${c.title}`}
                                  data-tahoe-tooltip="Delete Ceremony"
                                  className={getSalonTableIconBtnClass('rose')}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </SalonZoomCanvas>
              </>
            )}
          </div>
        </div>

        <WeddingSplitInspector
          isOpen={drawerMode !== null}
          panelKey={`${drawerMode}-${editingId || 'new'}`}
          onClose={() => setDrawerMode(null)}
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel="Ceremony Inspector"
        >
          {drawerMode === 'view' ? (() => {
            if (!viewCerMeta) return null;
            const { viewCer, headcount, invitedFams, invitedMembersCount, matchingGroups } = viewCerMeta;
            return (
              <div className="flex flex-col flex-1 min-h-0">
                <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm font-semibold text-slate-950 dark:text-white whitespace-normal break-words">
                        {viewCer.title}
                      </h3>
                      <span className={getWeddingStatusClass(getCeremonyStatusTone(viewCer.state))}>
                        {getCeremonyStatusLabel(viewCer.state)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                      {formatInVenueTz(viewCer.startTime, venueTimezone, {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        hour: 'numeric',
                        minute: '2-digit',
                        hour12: true,
                      })}{' '}
                      · {venueTimezone}
                      {Number(viewCer.delayMinutes) > 0 ? ` (+${viewCer.delayMinutes}m delay)` : ''}
                    </p>
                  </div>
                  <div ref={actionsMenuWrapRef} className="flex items-center gap-1 shrink-0">
                    {!isReadOnly && (
                      <SalonDrawerActionsMenu
                        ariaLabel="Ceremony actions"
                        actions={[
                          {
                            id: 'edit-ceremony',
                            label: 'Edit Ceremony',
                            icon: <Pencil className="w-3.5 h-3.5" />,
                            onSelect: () => openEdit(viewCer),
                          },
                          {
                            id: 'delete-ceremony',
                            label: 'Delete Ceremony',
                            icon: <Trash2 className="w-3.5 h-3.5" />,
                            tone: 'danger',
                            onSelect: () => {
                              void requestDeleteCeremony(
                                viewCer,
                                actionsMenuWrapRef.current || document.body
                              );
                            },
                          },
                        ]}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => setDrawerMode(null)}
                      aria-label="Close"
                      data-tahoe-tooltip="Close"
                      className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none px-4 py-3 space-y-3 text-xs">
                  <SalonInspectorOverviewCard title="Ceremony Overview" className="dark:!bg-[#17181b]">
                    <SalonInspectorKvRow label="Status" value={getCeremonyStatusLabel(viewCer.state)} emphasis />
                    <SalonInspectorKvRow
                      label={viewCer.usingBackupVenue && viewCer.backupVenueName ? 'Active Venue' : 'Venue'}
                      value={viewCer.usingBackupVenue && viewCer.backupVenueName ? `${viewCer.backupVenueName} (Backup Active)` : viewCer.venueName}
                    />
                    {viewCer.usingBackupVenue && viewCer.backupVenueName && viewCer.venueName && (
                      <SalonInspectorKvRow label="Primary Venue" value={viewCer.venueName} />
                    )}
                    <SalonInspectorKvRow label="Wayfinding" value={viewCer.wayfindingNote} />
                    <SalonInspectorKvRow label="Backup Venue" value={viewCer.backupVenueName} />
                    <SalonInspectorKvRow label="Access" value={viewCer.isPrivate ? 'Selected Families Only' : 'All Guests'} />
                    <SalonInspectorKvRow label="Dress Code" value={viewCer.dressCode || 'Festive Traditional'} />
                    {viewCer.poeticSubtitle && (
                      <SalonInspectorKvRow label="Subtitle" value={viewCer.poeticSubtitle} />
                    )}
                    {viewCer.fullAddress && (
                      <SalonInspectorKvRow label="Address" value={viewCer.fullAddress} />
                    )}
                    {(viewCer.hostContact?.name || viewCer.hostContact?.phone) && (
                      <SalonInspectorKvRow
                        label="Event Contact"
                        value={[viewCer.hostContact?.name, viewCer.hostContact?.phone].filter(Boolean).join(' · ')}
                      />
                    )}
                    {(viewCer.servesFood === false || viewCer.servesBar === true || viewCer.rsvpOverrides?.pureVegOnly || viewCer.rsvpOverrides?.barDisabled || viewCer.rsvpOverrides?.skipRsvp || viewCer.strictStartTime || viewCer.customPrepLeadMinutes) && (
                      <SalonInspectorKvRow
                        label="Rules"
                        value={[
                          viewCer.servesFood === false ? 'No Catering' : '',
                          viewCer.servesFood !== false && viewCer.rsvpOverrides?.pureVegOnly ? 'Pure Veg Only' : '',
                          viewCer.servesBar === true && !viewCer.rsvpOverrides?.barDisabled ? 'Bar Active' : 'Dry Ceremony',
                          viewCer.rsvpOverrides?.skipRsvp ? 'Informational Only' : '',
                          viewCer.strictStartTime ? 'Strict Start Time' : '',
                          viewCer.customPrepLeadMinutes ? `${viewCer.customPrepLeadMinutes}m Lead` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      />
                    )}
                    <SalonInspectorKvRow
                      label="Confirmed"
                      tabular
                      value={`${headcount ? headcount.attendingCount ?? headcount.confirmedPax ?? 0 : 0} ${pluralize(headcount ? headcount.attendingCount ?? headcount.confirmedPax ?? 0 : 0, 'guest')}`}
                    />
                    <SalonInspectorKvRow
                      label="Invited"
                      tabular
                      value={`${invitedFams.length} ${pluralize(invitedFams.length, 'family', 'families')} (${invitedMembersCount} ${pluralize(invitedMembersCount, 'guest')})`}
                    />
                  </SalonInspectorOverviewCard>

                  <div className="rounded-2xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Live Caterer Kitchen Sheet
                      </span>
                      <span className={catererStatusBadgeClass}>
                        {fullCatererUrl ? t('label_caterer_link_on') : t('label_caterer_link_off')}
                      </span>
                    </div>
                    {fullCatererUrl ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-1.5">
                          <a
                            href={fullCatererUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="tahoe-touch-target relative h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-[11px] font-semibold text-teal-800 dark:text-teal-300 inline-flex items-center justify-center gap-1"
                          >
                            <span>Open Caterer Sheet</span>
                            <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
                          </a>
                          <button
                            type="button"
                            onClick={() => void copyActiveCatererLink()}
                            className="tahoe-touch-target relative h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-[11px] font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3 shrink-0" />
                            <span>Copy Link</span>
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <a
                            href={catererWhatsAppHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="tahoe-touch-target relative h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/12 bg-slate-50 dark:bg-[#14151a] text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5"
                          >
                            <MessageCircle className="w-3 h-3 shrink-0" />
                            <span>Share on WhatsApp</span>
                          </a>
                          {!isReadOnly && (
                            <button
                              type="button"
                              disabled={catererBusy}
                              onClick={(e) => {
                                const target = e.currentTarget;
                                setCatererMenuAnchorEl((prev) => (prev === target ? null : target));
                              }}
                              className="tahoe-touch-target relative h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/12 bg-slate-50 dark:bg-[#14151a] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <MoreHorizontal className="w-3.5 h-3.5" />
                              <span>Manage</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                          Generate a private zero-PII link for kitchen teams
                        </span>
                        {!isReadOnly && (
                          <button
                            type="button"
                            disabled={catererBusy}
                            onClick={() => void mutateCatererLink({ enabled: true, copyAfter: true })}
                            className="tahoe-touch-target relative h-8 px-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            <UtensilsCrossed className="w-3 h-3" />
                            <span>Enable Link</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {!isReadOnly && (
                    <div className="rounded-2xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                          Quick Live Actions
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {String(viewCer.state || '').toLowerCase() !== 'live' &&
                          String(viewCer.state || '').toLowerCase() !== 'completed' &&
                          String(viewCer.state || '').toLowerCase() !== 'ended' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runLiveOverride({
                                ceremonyId: String(viewCer._id),
                                action: 'live',
                              })
                            }
                            className="tahoe-touch-target relative h-8 px-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>Start Live</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setDelayPanelOpen((v) => !v)}
                          className="tahoe-touch-target relative h-8 px-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>{delayPanelOpen ? 'Cancel Delay' : 'Delay'}</span>
                        </button>
                        {viewCer.backupVenueName && !viewCer.usingBackupVenue && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={(e) =>
                              setLiveConfirmTarget({
                                ceremonyId: String(viewCer._id),
                                title: viewCer.title,
                                action: 'rain_venue_swap',
                                anchorEl: e.currentTarget,
                                label: 'Switch Venue',
                                description: `Switch "${viewCer.title}" to backup venue "${viewCer.backupVenueName}"? Attending guests will see the updated venue immediately.`,
                                tone: 'primary',
                              })
                            }
                            className="tahoe-touch-target relative h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/12 bg-slate-50 dark:bg-[#14151a] text-slate-800 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>Use Backup Venue</span>
                          </button>
                        )}
                        {viewCer.usingBackupVenue && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runLiveOverride({
                                ceremonyId: String(viewCer._id),
                                action: 'restore_primary',
                              })
                            }
                            className="tahoe-touch-target relative h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/12 bg-slate-50 dark:bg-[#14151a] text-slate-800 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restore Primary</span>
                          </button>
                        )}
                        {String(viewCer.state || '').toLowerCase() !== 'completed' &&
                          String(viewCer.state || '').toLowerCase() !== 'ended' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={(e) =>
                              setLiveConfirmTarget({
                                ceremonyId: String(viewCer._id),
                                title: viewCer.title,
                                action: 'completed',
                                anchorEl: e.currentTarget,
                                label: 'Mark Completed',
                                description: `Mark "${viewCer.title}" as completed across guest and host schedules?`,
                                tone: 'primary',
                              })
                            }
                            className="tahoe-touch-target relative h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/12 bg-slate-50 dark:bg-[#14151a] text-slate-800 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Mark Completed</span>
                          </button>
                        )}
                      </div>

                      {delayPanelOpen && (
                        <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.08] space-y-2">
                          <div className="flex items-center gap-1.5">
                            {['15', '30', '45', '60'].map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setDelayMinutesInput(m)}
                                className={`tahoe-touch-target relative h-8 px-2.5 rounded-lg text-[11px] font-semibold tabular-nums cursor-pointer border ${
                                  delayMinutesInput === m
                                    ? 'bg-amber-500/18 border-amber-500/40 text-amber-900 dark:text-amber-200'
                                    : 'bg-slate-50 dark:bg-[#14151a] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                                }`}
                              >
                                +{m}m
                              </button>
                            ))}
                            <input
                              type="number"
                              min={5}
                              max={360}
                              value={delayMinutesInput}
                              onChange={(e) => setDelayMinutesInput(e.target.value)}
                              aria-label="Custom delay minutes"
                              className="w-16 h-8 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/12 px-2 text-base md:text-xs tabular-nums text-slate-900 dark:text-white"
                            />
                          </div>
                          <WeddingTahoeToggle
                            compact
                            checked={delayShiftLater}
                            onChange={setDelayShiftLater}
                            label="Shift later same-day ceremonies"
                            description={`Only shifts events on the same day (${venueTimezone})`}
                          />
                          <WeddingTahoeToggle
                            compact
                            checked={delayNotifyGuests}
                            onChange={setDelayNotifyGuests}
                            label="Notify attending guests via WhatsApp"
                            description="Queues an instant timing update alert"
                          />
                          <input
                            type="text"
                            value={delayNote}
                            onChange={(e) => setDelayNote(e.target.value)}
                            placeholder="Optional short reason (e.g. Rain pause)"
                            className={WEDDING_SLATE_INPUT_CLASS}
                          />
                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={busy || !(Number(delayMinutesInput) > 0)}
                              onClick={(e) => {
                                const mins = Math.max(5, Math.min(360, Number(delayMinutesInput) || 30));
                                if (delayNotifyGuests) {
                                  setLiveConfirmTarget({
                                    ceremonyId: String(viewCer._id),
                                    title: viewCer.title,
                                    action: 'delay',
                                    anchorEl: e.currentTarget,
                                    label: 'Delay & Notify',
                                    description: `Delay "${viewCer.title}" by +${mins} min${delayShiftLater ? ' (shifting later same-day ceremonies)' : ''} and send WhatsApp alerts to attending guests?`,
                                    tone: 'danger',
                                    delayMinutes: mins,
                                    shiftLaterCeremonies: delayShiftLater,
                                    notifyAttendingGuests: true,
                                    customNote: delayNote.trim() || undefined,
                                  });
                                } else {
                                  void runLiveOverride({
                                    ceremonyId: String(viewCer._id),
                                    action: 'delay',
                                    delayMinutes: mins,
                                    shiftLaterCeremonies: delayShiftLater,
                                    notifyAttendingGuests: false,
                                    customNote: delayNote.trim() || undefined,
                                  });
                                }
                              }}
                              className="tahoe-touch-target relative h-8 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Apply Delay
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {Array.isArray(viewCer.dressColorSwatches) && viewCer.dressColorSwatches.length > 0 && (
                    <div className="rounded-2xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-1.5">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                        Attire Color Swatches
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {viewCer.dressColorSwatches.map((sw: any, idx: number) => {
                          const resolved = resolveBasicDressSwatch(sw, idx);
                          return (
                            <span
                              key={`${resolved.hex}-${idx}`}
                              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#14151a] text-[11px] font-medium text-slate-700 dark:text-zinc-200"
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-black/15 dark:border-white/25"
                                style={getDressSwatchSurfaceStyle(resolved)}
                              />
                              <span>{resolved.label}</span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {matchingGroups.length > 0 && (
                    <div className="rounded-2xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-1.5">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        Linked Function Groups
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {matchingGroups.map((g) => (
                            <span
                            key={g.groupId}
                            className="px-2 py-0.5 rounded-md bg-teal-500/12 text-teal-700 dark:text-teal-300 text-[11px] font-semibold"
                          >
                            {g.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {Array.isArray(viewCer.contingencies) && viewCer.contingencies.length > 0 && (
                    <div className="rounded-2xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-1.5">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                        Contingency Plans ({viewCer.contingencies.length})
                      </span>
                      <div className="space-y-1.5">
                        {viewCer.contingencies.map((plan: any, idx: number) => (
                          <div
                            key={plan.planId || idx}
                            className="rounded-lg bg-slate-50/90 dark:bg-[#14151a] border border-slate-200/70 dark:border-white/10 px-2.5 py-1.5 text-[11px]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-800 dark:text-zinc-100">{plan.label}</span>
                              <span className="text-[11px] text-teal-700 dark:text-teal-300 font-semibold">
                                {plan.category || 'custom'}
                              </span>
                            </div>
                            {(plan.venueName || Number(plan.delayMinutes) > 0) && (
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                                {[
                                  plan.venueName ? `Venue: ${plan.venueName}` : '',
                                  Number(plan.delayMinutes) > 0 ? `+${plan.delayMinutes}m delay` : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {Array.isArray(viewCer.subRituals) && viewCer.subRituals.length > 0 && (
                    <div className="rounded-2xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-1.5">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                        Sub-Ritual Timings ({viewCer.subRituals.length})
                      </span>
                      <div className="space-y-1">
                        {viewCer.subRituals.map((sr: any, idx: number) => (
                          <div
                            key={`${sr.label}-${idx}`}
                            className="flex items-center justify-between gap-2 text-[11px] text-slate-700 dark:text-zinc-200"
                          >
                            <span className="font-medium">{sr.label}</span>
                            <span className="text-slate-500 dark:text-zinc-400 tabular-nums">{sr.time}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {Array.isArray(viewCer.mediaUrls) && viewCer.mediaUrls.length > 0 && (
                    <div className="rounded-2xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-1.5">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                        Ceremony Photos ({viewCer.mediaUrls.length})
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {viewCer.mediaUrls.map((u: string, idx: number) => (
                          <img
                            key={idx}
                            src={u}
                            alt={`${viewCer.title} photo ${idx + 1}`}
                            className="w-12 h-12 rounded-lg object-cover border border-slate-200/80 dark:border-white/15"
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {viewCer.programNotes && (
                    <div className="rounded-2xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-1">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                        Program Notes
                      </span>
                      <p className="text-[11.5px] text-slate-700 dark:text-zinc-300 whitespace-normal break-words">
                        {viewCer.programNotes}
                      </p>
                    </div>
                  )}
                </div>

                {!isReadOnly && (
                  <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center justify-end gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(viewCer)}
                      className="tahoe-touch-target relative flex-1 h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit Ceremony</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })() : (
          <div className="flex flex-col flex-1 min-h-0">
            <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                  {drawerMode === 'create' ? 'Add Ceremony' : 'Edit Ceremony'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Changes ripple live to invited guest timetables
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {drawerMode === 'edit' && editingId && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={(e) => {
                      const target = ceremonies.find((x) => String(x._id) === editingId);
                      if (target) void requestDeleteCeremony(target, e.currentTarget);
                    }}
                    aria-label="Delete ceremony"
                    data-tahoe-tooltip="Delete Ceremony"
                    className="tahoe-touch-target relative h-7 px-2 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDrawerMode(null)}
                  aria-label="Close"
                  data-tahoe-tooltip="Close"
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <WeddingPagedForm
              resetKey={`${drawerMode}-${editingId || 'new'}`}
              blocks={ceremonyFormBlocks}
              onSubmit={handleSave}
              onCancel={() => setDrawerMode(null)}
              cancelLabel="Cancel"
              submitLabel={drawerMode === 'create' ? 'Create Ceremony' : 'Save Changes'}
              submittingLabel="Saving"
              isSubmitting={busy}
              submitDisabled={!title.trim()}
              bodyClassName="px-4 py-2"
              footerClassName="!bg-transparent !border-t-0 px-4 py-3"
            />
          </div>
          )}
        </WeddingSplitInspector>
        <WeddingAnchoredPopover
          open={Boolean(catererMenuAnchorEl)}
          anchorEl={catererMenuAnchorEl}
          onClose={() => setCatererMenuAnchorEl(null)}
          preferredPlacement="bottom-end"
          mobileMode="popover"
          showArrow
          width={296}
          maxHeight={420}
          zIndex={270}
          role="menu"
          ariaLabel={t('title_caterer_kitchen_link')}
        >
          <div id="ceremonies-caterer-popover-menu" className="p-2.5 space-y-1.5">
            <div className="px-2 pt-1 pb-2 flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-white/10">
              <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {t('title_caterer_kitchen_link')}
              </span>
              <span
                data-testid="ceremonies-caterer-status-badge"
                className={catererStatusBadgeClass}
              >
                {fullCatererUrl ? t('label_caterer_link_on') : t('label_caterer_link_off')}
              </span>
            </div>
            {fullCatererUrl ? (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void copyActiveCatererLink()}
                  data-testid="ceremonies-caterer-copy-btn"
                  className="tahoe-touch-target relative w-full min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-800 dark:text-zinc-100 hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    {catererCopied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span className={catererCopied ? 'text-emerald-700 dark:text-emerald-300' : ''}>
                      {catererCopied ? t('label_link_copied') : t('cta_copy_link')}
                    </span>
                  </span>
                </button>
                <a
                  href={catererWhatsAppHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  role="menuitem"
                  onClick={() => setCatererMenuAnchorEl(null)}
                  data-testid="ceremonies-caterer-whatsapp-link"
                  className="tahoe-touch-target relative w-full min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-center justify-between gap-2"
                >
                  <span className="inline-flex items-center gap-2">
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{t('cta_share_on_whatsapp')}</span>
                  </span>
                  <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
                <button
                  type="button"
                  role="menuitem"
                  disabled={catererDownloading}
                  data-testid="ceremonies-caterer-xlsx-btn"
                  onClick={() => void handleDownloadCatererXlsx()}
                  className="tahoe-touch-target relative w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-start gap-2.5 text-left cursor-pointer transition-colors disabled:opacity-55"
                >
                  {catererDownloading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-slate-700 dark:text-zinc-200 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                      {t('cta_download_caterer_xlsx')}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                      {catererDownloading
                        ? t('msg_downloading_sheet')
                        : t('sub_download_caterer_xlsx')}
                    </div>
                  </div>
                </button>
                {!isReadOnly ? (
                  <div className="pt-1 border-t border-slate-200/70 dark:border-white/10 space-y-1">
                    <button
                      type="button"
                      role="menuitem"
                      disabled={catererBusy}
                      data-wedding-mutating="true"
                      data-testid="ceremonies-caterer-rotate-btn"
                      onClick={() => {
                        const anchor =
                          catererMenuAnchorEl || catererChevronRef.current || document.body;
                        setCatererMenuAnchorEl(null);
                        setCatererConfirmTarget({ action: 'rotate', anchorEl: anchor });
                      }}
                      className="tahoe-touch-target relative w-full min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/10 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{t('cta_rotate_link')}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={catererBusy}
                      data-wedding-mutating="true"
                      data-testid="ceremonies-caterer-disable-btn"
                      onClick={() => {
                        const anchor =
                          catererMenuAnchorEl || catererChevronRef.current || document.body;
                        setCatererMenuAnchorEl(null);
                        setCatererConfirmTarget({ action: 'disable', anchorEl: anchor });
                      }}
                      className="tahoe-touch-target relative w-full min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>{t('cta_disable_link')}</span>
                    </button>
                  </div>
                ) : (
                  <p className="px-2 pt-1.5 border-t border-slate-200/70 dark:border-white/10 text-[11px] leading-relaxed text-slate-500 dark:text-zinc-400">
                    {t('msg_caterer_readonly_hint')}
                  </p>
                )}
              </>
            ) : (
              <div className="space-y-2 pt-0.5">
                <p className="px-2 text-[11.5px] leading-relaxed text-slate-500 dark:text-zinc-400">
                  {isReadOnly
                    ? t('msg_caterer_readonly_hint')
                    : t('msg_caterer_link_disabled_hint')}
                </p>
                <button
                  type="button"
                  role="menuitem"
                  disabled={catererDownloading}
                  data-testid="ceremonies-caterer-xlsx-btn"
                  onClick={() => void handleDownloadCatererXlsx()}
                  className="tahoe-touch-target relative w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/[0.08] flex items-start gap-2.5 text-left cursor-pointer transition-colors disabled:opacity-55"
                >
                  {catererDownloading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700 dark:text-teal-300 shrink-0 mt-0.5" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-slate-700 dark:text-zinc-200 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                      {t('cta_download_caterer_xlsx')}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                      {catererDownloading
                        ? t('msg_downloading_sheet')
                        : t('sub_download_caterer_xlsx')}
                    </div>
                  </div>
                </button>
                {!isReadOnly && (
                  <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/10">
                    <button
                      type="button"
                      role="menuitem"
                      disabled={catererBusy}
                      data-wedding-mutating="true"
                      data-testid="ceremonies-caterer-enable-btn"
                      onClick={() => void mutateCatererLink({ enabled: true })}
                      className="tahoe-touch-target relative w-full min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <UtensilsCrossed className="w-3.5 h-3.5" />
                      <span>{t('cta_enable_link')}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </WeddingAnchoredPopover>
        <TahoeConfirmPopover
          open={Boolean(catererConfirmTarget)}
          anchorEl={catererConfirmTarget?.anchorEl}
          preferredPlacement="bottom-end"
          title={
            catererConfirmTarget?.action === 'rotate'
              ? t('title_rotate_caterer_link')
              : t('title_disable_caterer_link')
          }
          description={
            catererConfirmTarget?.action === 'rotate'
              ? t('desc_rotate_caterer_link')
              : t('desc_disable_caterer_link')
          }
          confirmLabel={
            catererConfirmTarget?.action === 'rotate'
              ? t('cta_rotate_link')
              : t('cta_disable_link')
          }
          tone="danger"
          isBusy={catererBusy}
          onConfirm={() => {
            if (!catererConfirmTarget) return;
            if (catererConfirmTarget.action === 'rotate') {
              void mutateCatererLink({ enabled: true, rotateToken: true, copyAfter: true });
            } else {
              void mutateCatererLink({ enabled: false });
            }
          }}
          onCancel={() => setCatererConfirmTarget(null)}
        />
        <TahoeConfirmPopover
          open={Boolean(deleteTarget)}
          anchorEl={deleteTarget?.anchorEl}
          title={`Delete "${deleteTarget?.title || 'Ceremony'}"?`}
          description={
            deleteTarget?.loadingImpact
              ? 'Checking confirmed RSVPs linked to this ceremony'
              : `${deleteTarget?.confirmedGuestCount || 0} confirmed ${pluralize(
                  deleteTarget?.confirmedGuestCount || 0,
                  'guest RSVP'
                )} ${
                  deleteTarget?.confirmedGuestCount === 1 ? 'is' : 'are'
                } linked to this ceremony. Queued reminders for this event will be cancelled.`
          }
          confirmLabel="Delete Ceremony"
          tone="danger"
          isBusy={busy}
          onConfirm={async () => {
            if (!deleteTarget?.id) return;
            setBusy(true);
            try {
              await weddingApiFetch(
                `/planner/weddings/${encodeURIComponent(wedding._id)}/ceremonies/${encodeURIComponent(deleteTarget.id)}`,
                { method: 'DELETE' }
              );
              setDeleteTarget(null);
              if (editingId === deleteTarget.id) setDrawerMode(null);
              setNotice(`Deleted ceremony "${deleteTarget.title}"`);
              await onRefresh();
            } catch (err: any) {
              setNotice(err?.message || 'Unable to delete ceremony');
            } finally {
              setBusy(false);
            }
          }}
          onCancel={() => setDeleteTarget(null)}
        />
        <TahoeConfirmPopover
          open={Boolean(liveConfirmTarget)}
          anchorEl={liveConfirmTarget?.anchorEl}
          title={`${liveConfirmTarget?.label || 'Confirm'} — "${liveConfirmTarget?.title || 'Ceremony'}"?`}
          description={liveConfirmTarget?.description || ''}
          confirmLabel={liveConfirmTarget?.label || 'Confirm'}
          tone={liveConfirmTarget?.tone || 'primary'}
          isBusy={busy}
          onConfirm={() => {
            if (!liveConfirmTarget) return;
            void runLiveOverride({
              ceremonyId: liveConfirmTarget.ceremonyId,
              action: liveConfirmTarget.action,
              delayMinutes: liveConfirmTarget.delayMinutes,
              shiftLaterCeremonies: liveConfirmTarget.shiftLaterCeremonies,
              notifyAttendingGuests: liveConfirmTarget.notifyAttendingGuests,
              customNote: liveConfirmTarget.customNote,
            });
          }}
          onCancel={() => setLiveConfirmTarget(null)}
        />
        <WeddingNoticeToast notice={notice} onDismiss={() => setNotice(null)} />
      </div>
    </div>
  );
}
