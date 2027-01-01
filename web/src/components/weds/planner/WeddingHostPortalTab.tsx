'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  GripVertical,
  Headphones,
  Hotel,
  LayoutDashboard,
  Loader2,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingAbsoluteUrl, copyTextSafe } from '@/weds/lib/routing';
import { openWeddingPreviewTab } from '@/weds/lib/weddingLifecycle';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';
import { reorderListItems } from '@/weds/lib/rsvpFieldPolicy';
import {
  WeddingTahoeToggle,
  WEDDING_SLATE_INPUT_CLASS,
} from './WeddingFormControls';
import {
  WeddingSectionScrollRail,
  useSectionHighlightPulse,
  type WeddingScrollRailSection,
} from './WeddingSectionScrollRail';
import { HostPortalMobilePreviewFrame } from './HostPortalMobilePreviewFrame';
import {
  WeddingLiveSyncPill,
  type SharedPhoneStageSlots,
} from './WeddingSharedPhoneStage';
import previewGlassStyles from './WeddingPreviewCanvasGlass.module.css';

const HOST_PORTAL_SECTIONS: WeddingScrollRailSection[] = [
  { id: 'host-sec-authorized', indexLabel: '01', title: 'Authorized Family Hosts', tier: 'major' },
  { id: 'host-vis-dashboard', indexLabel: '02', title: 'Visibility · Dashboard' },
  { id: 'host-vis-guests', indexLabel: '03', title: 'Visibility · Guests' },
  { id: 'host-vis-sojourn', indexLabel: '04', title: 'Visibility · Sojourn' },
  { id: 'host-vis-events', indexLabel: '05', title: 'Visibility · Events' },
  { id: 'host-vis-support', indexLabel: '06', title: 'Visibility · Support' },
  { id: 'host-sec-directory', indexLabel: '07', title: 'Host Support Directory', tier: 'major' },
];

const DEFAULT_HOST_SECTION_ORDER = ['authorized', 'visibility', 'directory'] as const;
type HostSectionKey = (typeof DEFAULT_HOST_SECTION_ORDER)[number];
const HOST_SECTION_KEY_SET = new Set<string>(DEFAULT_HOST_SECTION_ORDER);

function resolveHostSectionOrder(raw: unknown): HostSectionKey[] {
  const seen = new Set<HostSectionKey>();
  const out: HostSectionKey[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const k = String(item || '').trim() as HostSectionKey;
      if (HOST_SECTION_KEY_SET.has(k) && !seen.has(k)) {
        seen.add(k);
        out.push(k);
      }
    }
  }
  for (const fb of DEFAULT_HOST_SECTION_ORDER) {
    if (!seen.has(fb)) {
      seen.add(fb);
      out.push(fb);
    }
  }
  return out;
}

function readStoredHostSectionOrder(weddingId?: string): HostSectionKey[] {
  if (typeof window === 'undefined' || !weddingId) return [...DEFAULT_HOST_SECTION_ORDER];
  try {
    const raw = window.localStorage.getItem(`tharo:weds:host-section-order:${weddingId}`);
    if (!raw) return [...DEFAULT_HOST_SECTION_ORDER];
    return resolveHostSectionOrder(JSON.parse(raw));
  } catch {
    return [...DEFAULT_HOST_SECTION_ORDER];
  }
}

const HOST_SECTION_ID_SET = new Set(HOST_PORTAL_SECTIONS.map((s) => s.id));
const HOST_SECTION_SELECTOR = HOST_PORTAL_SECTIONS.map((s) => `#${s.id}`).join(',');
const HOST_TAB_TO_SECTION_ID: Record<
  'dashboard' | 'guests' | 'stay_travel' | 'events' | 'support',
  string
> = {
  dashboard: 'host-vis-dashboard',
  guests: 'host-vis-guests',
  stay_travel: 'host-vis-sojourn',
  events: 'host-vis-events',
  support: 'host-vis-support',
};

export interface HostViewVisibilityPermissions {
  showDashboardRsvpKpis: boolean;
  showDashboardRoomsKpi: boolean;
  showDashboardArrivalsKpi: boolean;
  showDashboardLiveCeremony: boolean;
  showDashboardRecentUpdates: boolean;
  showGuestsTab: boolean;
  allowHostCallPrimaryContact: boolean;
  showGuestDietary: boolean;
  showGuestTierAndTags: boolean;
  showGuestArrivalRoomBadges: boolean;
  showSojournArrivals: boolean;
  showSojournDriverCall: boolean;
  showSojournRooms: boolean;
  showSojournCheckInKey: boolean;
  showSojournHamper: boolean;
  showEventsTab: boolean;
  showEventsHeadcount: boolean;
  showEventsDressCodeWayfinding: boolean;
  showSupportTab: boolean;
  showSupportGuestIssues: boolean;
  allowHostLogIssue: boolean;
}

const DEFAULT_VISIBILITY_PERMS: HostViewVisibilityPermissions = {
  showDashboardRsvpKpis: true,
  showDashboardRoomsKpi: true,
  showDashboardArrivalsKpi: true,
  showDashboardLiveCeremony: true,
  showDashboardRecentUpdates: true,
  showGuestsTab: true,
  allowHostCallPrimaryContact: true,
  showGuestDietary: true,
  showGuestTierAndTags: true,
  showGuestArrivalRoomBadges: true,
  showSojournArrivals: true,
  showSojournDriverCall: true,
  showSojournRooms: true,
  showSojournCheckInKey: true,
  showSojournHamper: true,
  showEventsTab: true,
  showEventsHeadcount: true,
  showEventsDressCodeWayfinding: true,
  showSupportTab: true,
  showSupportGuestIssues: true,
  allowHostLogIssue: false,
};

type VisibilityKey = keyof HostViewVisibilityPermissions;

const VISIBILITY_GROUPS: Array<{
  id: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  items: Array<{ key: VisibilityKey; label: string; description: string }>;
}> = [
    {
      id: 'dashboard',
      title: 'Dashboard',
      subtitle: 'Top-level celebration counts and live updates',
      icon: <LayoutDashboard className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      items: [
        { key: 'showDashboardRsvpKpis', label: 'RSVP Totals', description: 'Show confirmed, pending, and declined counts' },
        { key: 'showDashboardRoomsKpi', label: 'Room Readiness Count', description: 'Show assigned, checked-in, and pending rooms' },
        { key: 'showDashboardArrivalsKpi', label: 'Today’s Arrivals Count', description: 'Show arrivals scheduled for today' },
        { key: 'showDashboardLiveCeremony', label: 'Current / Next Ceremony Card', description: 'Show the active or upcoming ceremony banner' },
        { key: 'showDashboardRecentUpdates', label: 'Recent Updates Feed', description: 'Show latest host-visible activity entries' },
      ],
    },
    {
      id: 'guests',
      title: 'Guests',
      subtitle: 'Family list, meal preferences, and room tags',
      icon: <Users className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
      items: [
        { key: 'showGuestsTab', label: 'Show Guests Tab', description: 'Allow hosts to browse the invited family list' },
        { key: 'allowHostCallPrimaryContact', label: 'Call Primary Family Contact', description: 'Show one-tap phone button on family cards' },
        { key: 'showGuestDietary', label: 'Meal Preferences', description: 'Display Veg, Jain, or configured meal tags' },
        { key: 'showGuestTierAndTags', label: 'Function Group & Family Tags', description: 'Display function group and family tags' },
        { key: 'showGuestArrivalRoomBadges', label: 'Arrival & Room Badges', description: 'Show quick stay and arrival status chips' },
      ],
    },
    {
      id: 'sojourn',
      title: 'Sojourn',
      subtitle: 'Hotel check-ins, hampers, and guest pickups',
      icon: <Hotel className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      items: [
        { key: 'showSojournArrivals', label: 'Arrivals & Pickups List', description: 'Show incoming flights, trains, and pickup batches' },
        { key: 'showSojournDriverCall', label: 'Driver Contact Button', description: 'Allow hosts to call assigned pickup drivers' },
        { key: 'showSojournRooms', label: 'Hotel Room Allocations', description: 'Show room numbers and guest family mapping' },
        { key: 'showSojournCheckInKey', label: 'Check-In & Key Status', description: 'Show room check-in and key handover status' },
        { key: 'showSojournHamper', label: 'Welcome Hamper Status', description: 'Show whether welcome hampers are placed' },
      ],
    },
    {
      id: 'events',
      title: 'Events',
      subtitle: 'Ceremony timetable, counts, and venue guidance',
      icon: <CalendarDays className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      items: [
        { key: 'showEventsTab', label: 'Show Events Tab', description: 'Allow hosts to view the ceremony schedule' },
        { key: 'showEventsHeadcount', label: 'Ceremony Headcounts', description: 'Show confirmed guest totals per event' },
        { key: 'showEventsDressCodeWayfinding', label: 'Dress Code & Venue Directions', description: 'Display attire notes and map directions' },
      ],
    },
    {
      id: 'support',
      title: 'Support',
      subtitle: 'Helpdesk contacts and open guest requests',
      icon: <Headphones className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
      items: [
        { key: 'showSupportTab', label: 'Show Support Tab', description: 'Allow hosts to open the Support directory tab' },
        { key: 'showSupportGuestIssues', label: 'View Guest Issues', description: 'Show open and resolved hospitality issues' },
        { key: 'allowHostLogIssue', label: 'Allow Host to Log New Issue', description: 'Off by default — lets hosts submit support items' },
      ],
    },
  ];

interface SupportDirectoryEntry {
  id: string;
  name: string;
  responsibilityTag: string;
  propertyScope: string;
  phoneE164: string;
}

const PHONE_VALIDATION_RE = /^\+?[0-9\s\-()]{7,20}$/;

function pickVisibilityPerms(raw?: Record<string, any> | null): HostViewVisibilityPermissions {
  const next = { ...DEFAULT_VISIBILITY_PERMS };
  if (!raw || typeof raw !== 'object') return next;
  for (const key of Object.keys(DEFAULT_VISIBILITY_PERMS) as VisibilityKey[]) {
    if (typeof raw[key] === 'boolean') next[key] = raw[key];
  }
  return next;
}

function normalizeDirectoryEntries(raw?: any[]): SupportDirectoryEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 20).map((entry, idx) => ({
    id: String(entry?.id || `dir-${idx + 1}`),
    name: String(entry?.name || ''),
    responsibilityTag: String(entry?.responsibilityTag || 'Support'),
    propertyScope: String(entry?.propertyScope || ''),
    phoneE164: String(entry?.phoneE164 || ''),
  }));
}

function validateSupportDirectoryEntries(
  entries: SupportDirectoryEntry[],
  onInvalid: (message: string) => void
): SupportDirectoryEntry[] | null {
  const cleaned: SupportDirectoryEntry[] = [];
  for (const row of entries) {
    const name = row.name.trim();
    const phone = row.phoneE164.trim();
    if (!name && !phone) continue;
    if (!name) {
      onInvalid('Please enter a contact name for every support directory row.');
      return null;
    }
    if (!PHONE_VALIDATION_RE.test(phone)) {
      onInvalid(`Enter a valid phone number for ${name} (e.g. +91 98200 11223).`);
      return null;
    }
    cleaned.push({
      id: row.id,
      name,
      responsibilityTag: row.responsibilityTag.trim() || 'Support',
      propertyScope: row.propertyScope.trim(),
      phoneE164: phone,
    });
  }
  return cleaned;
}

export interface WeddingHostPortalTabProps {
  wedding: any;
  host: string;
  isSetupReadOnly: boolean;
  isRefreshing?: boolean;
  headerWidgetSlot?: HTMLDivElement | null;
  rightPreviewSlot?: HTMLDivElement | null;
  sharedPhoneStage?: SharedPhoneStageSlots | null;
  isFullHeightRightSlot?: boolean;
  liveSyncEnabled?: boolean;
  onToggleLiveSync?: () => void;
  onRequestLeadControl?: () => Promise<void> | void;
  onRefresh: () => Promise<void> | void;
}

export function WeddingHostPortalTab({
  wedding,
  host,
  isSetupReadOnly,
  isRefreshing = false,
  headerWidgetSlot = null,
  rightPreviewSlot = null,
  sharedPhoneStage = null,
  isFullHeightRightSlot = false,
  liveSyncEnabled,
  onToggleLiveSync,
  onRequestLeadControl,
  onRefresh,
}: WeddingHostPortalTabProps) {
  const [localLiveSyncEnabled, setLocalLiveSyncEnabled] = useState<boolean>(true);
  const effectiveLiveSync = liveSyncEnabled ?? localLiveSyncEnabled;
  const handleToggleLiveSync = useCallback(() => {
    if (onToggleLiveSync) {
      onToggleLiveSync();
    } else {
      setLocalLiveSyncEnabled((prev) => !prev);
    }
  }, [onToggleLiveSync]);
  const [localRefreshing, setLocalRefreshing] = useState(false);
  const [syncVersion, setSyncVersion] = useState(0);
  const splitGridRef = useRef<HTMLDivElement | null>(null);
  const [isSplitDesktop, setIsSplitDesktop] = useState<boolean>(true);
  const useEmbeddedSharedStage = Boolean(isFullHeightRightSlot && sharedPhoneStage);
  const useFullHeightExternalSlot = Boolean(
    isFullHeightRightSlot && (sharedPhoneStage || rightPreviewSlot)
  );

  useEffect(() => {
    const el = splitGridRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateSplit = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setIsSplitDesktop(w >= 740);
    };
    updateSplit();
    const obs = new ResizeObserver(updateSplit);
    obs.observe(el);
    return () => obs.disconnect();
  }, [useFullHeightExternalSlot]);
  const weddingId = String(wedding?._id || '');
  const hostPortalUrl = wedding?.subdomainSlug
    ? buildWeddingAbsoluteUrl(String(wedding.subdomainSlug), 'host')
    : '';

  const [hosts, setHosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [copiedPortal, setCopiedPortal] = useState(false);
  const [copiedHostId, setCopiedHostId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    id?: string;
    message: string;
    tone?: 'info' | 'success' | 'error';
  } | null>(null);

  const hostScrollRef = useRef<HTMLDivElement | null>(null);
  const { pulsedId, pulseSection } = useSectionHighlightPulse();
  const [previewScrollRequest, setPreviewScrollRequest] = useState<{
    sectionId: string;
    seq: number;
  } | null>(null);
  const lastManualSyncRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });

  useEffect(() => {
    if (!effectiveLiveSync) {
      setPreviewScrollRequest(null);
    }
  }, [effectiveLiveSync]);

  const emitManualHostPreviewScroll = useCallback(
    (sectionId: string) => {
      if (!effectiveLiveSync) return;
      const now = Date.now();
      if (lastManualSyncRef.current.key === sectionId && now - lastManualSyncRef.current.at < 140) {
        return;
      }
      lastManualSyncRef.current = { key: sectionId, at: now };
      setPreviewScrollRequest((prev) => ({
        sectionId,
        seq: (prev?.seq || 0) + 1,
      }));
    },
    [effectiveLiveSync]
  );

  const handlePreviewTabSelected = useCallback(
    (tab: 'dashboard' | 'guests' | 'stay_travel' | 'events' | 'support') => {
      if (!effectiveLiveSync) return;
      const sectionId = HOST_TAB_TO_SECTION_ID[tab];
      if (!sectionId) return;
      pulseSection(sectionId);
      window.setTimeout(() => {
        const target = document.getElementById(sectionId);
        const container = hostScrollRef.current;
        if (target && container && container.scrollHeight > container.clientHeight + 8) {
          const elRect = target.getBoundingClientRect();
          const cRect = container.getBoundingClientRect();
          const targetTop = Math.max(0, elRect.top - cRect.top + container.scrollTop - 8);
          container.scrollTo({ top: targetTop, behavior: 'smooth' });
        } else {
          target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 40);
    },
    [effectiveLiveSync, pulseSection]
  );

  // Portal access toggles
  const [hostPortalEnabled, setHostPortalEnabled] = useState<boolean>(
    () => wedding?.hostPortalEnabled !== false
  );
  const [hostOtpRequired, setHostOtpRequired] = useState<boolean>(
    () => wedding?.hostOtpRequired !== false
  );
  const [hostSideIsolation, setHostSideIsolation] = useState<boolean>(
    () => Boolean(wedding?.hostSideIsolationEnabled ?? wedding?.hostSideIsolation)
  );
  const [hidePendingGuestNames, setHidePendingGuestNames] = useState<boolean>(
    () => Boolean(wedding?.hidePendingGuestNames)
  );

  // 21 view-only permissions
  const [visibilityPerms, setVisibilityPerms] = useState<HostViewVisibilityPermissions>(() =>
    pickVisibilityPerms(wedding?.hostPermissions)
  );
  const [savedVisibilityJson, setSavedVisibilityJson] = useState(() =>
    JSON.stringify(pickVisibilityPerms(wedding?.hostPermissions))
  );

  // Support directory
  const [directoryEntries, setDirectoryEntries] = useState<SupportDirectoryEntry[]>(() =>
    normalizeDirectoryEntries(wedding?.hostSupportDirectory)
  );
  const [directoryDirty, setDirectoryDirty] = useState(false);

  // Add host drawer/form state
  const [showAddHost, setShowAddHost] = useState(false);
  const [hostName, setHostName] = useState('');
  const [hostPhone, setHostPhone] = useState('');
  const [hostEmail, setHostEmail] = useState('');
  const [hostSide, setHostSide] = useState<'bride' | 'groom' | 'both'>('both');

  // Edit host state
  const [editingHostId, setEditingHostId] = useState<string | null>(null);
  const [editHostName, setEditHostName] = useState('');
  const [editHostPhone, setEditHostPhone] = useState('');
  const [editHostEmail, setEditHostEmail] = useState('');
  const [editHostSide, setEditHostSide] = useState<'bride' | 'groom' | 'both'>('both');

  // Revoke confirm popover
  const [revokeTarget, setRevokeTarget] = useState<{
    id: string;
    name: string;
    anchorEl: HTMLElement | null;
  } | null>(null);

  useEffect(() => {
    setHostPortalEnabled(wedding?.hostPortalEnabled !== false);
    setHostOtpRequired(wedding?.hostOtpRequired !== false);
    setHostSideIsolation(Boolean(wedding?.hostSideIsolationEnabled ?? wedding?.hostSideIsolation));
    setHidePendingGuestNames(Boolean(wedding?.hidePendingGuestNames));
    const nextPerms = pickVisibilityPerms(wedding?.hostPermissions);
    setVisibilityPerms(nextPerms);
    setSavedVisibilityJson(JSON.stringify(nextPerms));
    setDirectoryEntries(normalizeDirectoryEntries(wedding?.hostSupportDirectory));
    setDirectoryDirty(false);
    setShowAddHost(false);
    setEditingHostId(null);
  }, [wedding?._id]);

  const loadHosts = useCallback(async () => {
    if (!weddingId) return;
    setLoading(true);
    try {
      const res = await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/hosts`);
      setHosts(Array.isArray(res?.hosts) ? res.hosts : []);
      if (res?.hostPermissions) {
        const nextPerms = pickVisibilityPerms(res.hostPermissions);
        setVisibilityPerms(nextPerms);
        setSavedVisibilityJson(JSON.stringify(nextPerms));
      }
    } catch (err: any) {
      setNotice({
        id: String(Date.now()),
        message: err?.message || 'Could not load authorized family hosts.',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [weddingId]);

  useEffect(() => {
    void loadHosts();
  }, [loadHosts]);

  const notify = (message: string, tone: 'info' | 'success' | 'error' = 'success') => {
    setNotice({ id: String(Date.now()), message, tone });
  };

  const visibilityDirty = useMemo(
    () => JSON.stringify(visibilityPerms) !== savedVisibilityJson,
    [visibilityPerms, savedVisibilityJson]
  );

  const handleCopyPortalLink = async () => {
    if (!hostPortalUrl) {
      notify('Publish or assign a wedding link first.', 'error');
      return;
    }
    const ok = await copyTextSafe(hostPortalUrl);
    if (ok) {
      setCopiedPortal(true);
      notify('Host Portal link copied.');
      window.setTimeout(() => setCopiedPortal(false), 1800);
    } else {
      notify('Unable to copy automatically — please copy from Preview as Host.', 'error');
    }
  };

  const handlePatchFlag = async (
    key: 'hostPortalEnabled' | 'hostOtpRequired' | 'hostSideIsolationEnabled' | 'hidePendingGuestNames',
    nextVal: boolean,
    prevVal: boolean,
    setter: (v: boolean) => void,
    successMsg: string
  ) => {
    if (isSetupReadOnly || !weddingId) return;
    setter(nextVal);
    setBusyKey(`flag-${key}`);
    try {
      const payload =
        key === 'hostSideIsolationEnabled'
          ? { hostSideIsolation: nextVal, hostSideIsolationEnabled: nextVal }
          : { [key]: nextVal };
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      notify(successMsg);
      await onRefresh();
      setSyncVersion((v) => v + 1);
    } catch (err: any) {
      setter(prevVal);
      notify(err?.message || 'Unable to update host portal setting.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveVisibility = async () => {
    if (isSetupReadOnly || !weddingId) return;
    setBusyKey('save-visibility');
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ hostPermissions: visibilityPerms }),
      });
      setSavedVisibilityJson(JSON.stringify(visibilityPerms));
      notify('Saved Host Portal visibility settings.');
      await onRefresh();
      setSyncVersion((v) => v + 1);
    } catch (err: any) {
      notify(err?.message || 'Could not save visibility toggles.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleInviteHost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSetupReadOnly || !weddingId) return;
    if (!hostName.trim() || (!hostPhone.trim() && !hostEmail.trim())) {
      notify('Enter the host name and a WhatsApp phone or email.', 'error');
      return;
    }
    setBusyKey('invite-host');
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/hosts/invite`, {
        method: 'POST',
        body: JSON.stringify({
          name: hostName.trim(),
          phone: hostPhone.trim() || undefined,
          email: hostEmail.trim() || undefined,
          hostSide,
        }),
      });
      setHostName('');
      setHostPhone('');
      setHostEmail('');
      setHostSide('both');
      setShowAddHost(false);
      notify('Family Host authorized.');
      await Promise.all([loadHosts(), onRefresh()]);
      setSyncVersion((v) => v + 1);
    } catch (err: any) {
      notify(err?.message || 'Unable to authorize host.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveEditHost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSetupReadOnly || !weddingId || !editingHostId || !editHostName.trim()) return;
    setBusyKey(`edit-host-${editingHostId}`);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(weddingId)}/hosts/${encodeURIComponent(editingHostId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: editHostName.trim(),
            phone: editHostPhone.trim(),
            email: editHostEmail.trim(),
            hostSide: editHostSide,
          }),
        }
      );
      setEditingHostId(null);
      notify('Host details updated.');
      await Promise.all([loadHosts(), onRefresh()]);
      setSyncVersion((v) => v + 1);
    } catch (err: any) {
      notify(err?.message || 'Unable to update host.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmRevokeHost = async () => {
    if (isSetupReadOnly || !revokeTarget || !weddingId) return;
    setBusyKey(`revoke-${revokeTarget.id}`);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(weddingId)}/hosts/${encodeURIComponent(revokeTarget.id)}`,
        { method: 'DELETE' }
      );
      setRevokeTarget(null);
      notify('Host access revoked.');
      await Promise.all([loadHosts(), onRefresh()]);
      setSyncVersion((v) => v + 1);
    } catch (err: any) {
      notify(err?.message || 'Unable to revoke host access.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleShareMagicLink = async (h: any, mode: 'copy' | 'whatsapp') => {
    if (!weddingId) return;
    const id = String(h._id);
    setBusyKey(`share-${mode}-${id}`);
    try {
      let shareUrl = hostPortalUrl;
      if (!isSetupReadOnly && wedding?.subdomainSlug) {
        const res = await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(weddingId)}/hosts/${encodeURIComponent(id)}/magic-link`,
          { method: 'POST', body: JSON.stringify({ ttlHours: 72 }) }
        );
        if (typeof res?.magicToken === 'string' && res.magicToken) {
          shareUrl = buildWeddingAbsoluteUrl(
            String(wedding.subdomainSlug),
            `host?magic=${encodeURIComponent(res.magicToken)}`
          );
        }
      }
      if (!shareUrl) {
        notify('Host portal link is not available yet.', 'error');
        return;
      }
      const digits = String(h.phoneE164 || '').replace(/\D/g, '');
      if (mode === 'whatsapp' && digits.length >= 7) {
        const text = `Namaste ${h.name} ji! Here is your private Family Host Portal link for ${wedding?.title || 'the wedding'} (valid 72 hours): ${shareUrl}`;
        await copyTextSafe(shareUrl);
        window.open(`https://wa.me/${digits}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
        notify('One-time link ready and opened in WhatsApp.');
      } else {
        const ok = await copyTextSafe(shareUrl);
        if (ok) {
          setCopiedHostId(id);
          notify('Personal Host Portal link copied (valid 72 hours).');
          window.setTimeout(() => setCopiedHostId((p) => (p === id ? null : p)), 1800);
        } else {
          notify('Could not copy link automatically.', 'error');
        }
      }
    } catch (err: any) {
      notify(err?.message || 'Unable to generate Host Portal link.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddDirectoryRow = () => {
    if (isSetupReadOnly || directoryEntries.length >= 20) return;
    setDirectoryEntries((prev) => [
      ...prev,
      {
        id: `dir-${Date.now()}-${prev.length + 1}`,
        name: '',
        responsibilityTag: 'Hospitality Desk',
        propertyScope: '',
        phoneE164: '',
      },
    ]);
    setDirectoryDirty(true);
  };

  const handleSaveDirectory = async () => {
    if (isSetupReadOnly || !weddingId) return;
    const cleaned = validateSupportDirectoryEntries(directoryEntries, (msg) => notify(msg, 'error'));
    if (!cleaned) return;
    setBusyKey('save-directory');
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ hostSupportDirectory: cleaned }),
      });
      setDirectoryEntries(cleaned);
      setDirectoryDirty(false);
      notify('Saved Host Support Directory.');
      await onRefresh();
      setSyncVersion((v) => v + 1);
    } catch (err: any) {
      notify(err?.message || 'Unable to save Host Support Directory.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handlePublishHostPortal = async () => {
    if (isSetupReadOnly || !weddingId) return;
    const cleaned = validateSupportDirectoryEntries(directoryEntries, (msg) => notify(msg, 'error'));
    if (!cleaned) return;
    setBusyKey('publish-host-portal');
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(weddingId)}/host-portal/publish`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            hostPortalEnabled,
            hostOtpRequired,
            hostSideIsolation,
            hostSideIsolationEnabled: hostSideIsolation,
            hidePendingGuestNames,
            hostPermissions: visibilityPerms,
            hostSupportDirectory: cleaned,
          }),
        }
      );
      setDirectoryEntries(cleaned);
      setDirectoryDirty(false);
      setSavedVisibilityJson(JSON.stringify(visibilityPerms));
      notify(
        hostPortalEnabled
          ? 'Host Portal settings, visibility, and directory published live.'
          : 'Host Portal settings saved and published (portal paused for family sign-ins).'
      );
      await Promise.all([loadHosts(), Promise.resolve(onRefresh())]);
      setSyncVersion((v) => v + 1);
    } catch (err: any) {
      notify(err?.message || 'Unable to publish Host Portal settings.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const sideBadgeLabel = (side?: string) =>
    side === 'bride' ? 'Bride Side' : side === 'groom' ? 'Groom Side' : 'Both Sides';

  const highlightCard = (sectionId: string) =>
    pulsedId === sectionId
      ? 'ring-2 ring-teal-600/60 dark:ring-teal-400/60 bg-teal-50/20 dark:bg-[#172322]'
      : '';

  const [hostSectionOrder, setHostSectionOrder] = useState<HostSectionKey[]>(() =>
    readStoredHostSectionOrder(weddingId)
  );
  const hostSectionOrderRef = useRef<HostSectionKey[]>(hostSectionOrder);
  hostSectionOrderRef.current = hostSectionOrder;
  const pendingHostFollowIdRef = useRef<string | null>(null);
  const [draggingHostIdx, setDraggingHostIdx] = useState<number | null>(null);
  const [dragOverHostIdx, setDragOverHostIdx] = useState<number | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<HostSectionKey, boolean>>({
    authorized: false,
    visibility: false,
    directory: false,
  });

  useEffect(() => {
    setHostSectionOrder(readStoredHostSectionOrder(weddingId));
    setCollapsedSections({ authorized: false, visibility: false, directory: false });
  }, [weddingId]);

  useEffect(() => {
    const targetId = pendingHostFollowIdRef.current;
    if (!targetId) return;
    pendingHostFollowIdRef.current = null;
    pulseSection(targetId);
    if (typeof window === 'undefined') return;
    const rafId = window.requestAnimationFrame(() => {
      const container = hostScrollRef.current;
      const el = document.getElementById(targetId);
      if (!container || !el) return;
      const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
      if (maxScroll <= 0) return;
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      if (eRect.top >= cRect.top + 4 && eRect.top <= cRect.bottom - 56) return;
      const nextTop = Math.min(
        maxScroll,
        Math.max(0, eRect.top - cRect.top + container.scrollTop - 10)
      );
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      container.scrollTo({ top: nextTop, behavior: reduced ? 'auto' : 'smooth' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [hostSectionOrder, pulseSection]);

  const toggleSectionCollapsed = useCallback((key: HostSectionKey) => {
    setCollapsedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const moveHostSection = useCallback(
    (fromIdx: number, toIdx: number) => {
      const cur = resolveHostSectionOrder(hostSectionOrderRef.current);
      if (
        fromIdx === toIdx ||
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= cur.length ||
        toIdx >= cur.length
      ) {
        return;
      }
      const movedKey = cur[fromIdx];
      const next = reorderListItems(cur, fromIdx, toIdx);
      hostSectionOrderRef.current = next;
      pendingHostFollowIdRef.current =
        movedKey === 'authorized'
          ? 'host-sec-authorized'
          : movedKey === 'directory'
            ? 'host-sec-directory'
            : 'host-sec-visibility';
      setHostSectionOrder(next);
      if (typeof window !== 'undefined' && weddingId) {
        try {
          window.localStorage.setItem(
            `tharo:weds:host-section-order:${weddingId}`,
            JSON.stringify(next)
          );
        } catch {
          // ignore storage quota / private mode
        }
      }
    },
    [weddingId]
  );

  const areAllHostSectionsCollapsed = useMemo(
    () => hostSectionOrder.every((key) => Boolean(collapsedSections[key])),
    [hostSectionOrder, collapsedSections]
  );

  const getHostDragProps = (secIdx: number): React.HTMLAttributes<HTMLElement> => {
    const isDragging = draggingHostIdx === secIdx;
    const isDragTarget =
      dragOverHostIdx === secIdx && draggingHostIdx !== null && draggingHostIdx !== secIdx;
    return {
      onDragOver: (e) => {
        if (draggingHostIdx === null) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (dragOverHostIdx !== secIdx) setDragOverHostIdx(secIdx);
      },
      onDrop: (e) => {
        if (draggingHostIdx === null) return;
        e.preventDefault();
        if (draggingHostIdx !== secIdx) {
          moveHostSection(draggingHostIdx, secIdx);
        }
        setDraggingHostIdx(null);
        setDragOverHostIdx(null);
      },
      onDragEnd: () => {
        setDraggingHostIdx(null);
        setDragOverHostIdx(null);
      },
      style: { overflowAnchor: 'none' },
      className: `${isDragging ? 'opacity-50' : ''} ${
        isDragTarget ? 'ring-2 ring-teal-500/55 border-teal-500/60' : ''
      }`.trim(),
    };
  };

  const renderHostSectionGrip = (key: HostSectionKey, secIdx: number, label: string) => (
    <span
      role="button"
      tabIndex={0}
      draggable
      data-no-preview-jump="true"
      data-tahoe-tooltip="Drag to reorder section (or press ↑ / ↓)"
      aria-label={`Reorder ${label}. Drag or press Up and Down arrows.`}
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          moveHostSection(secIdx, secIdx - 1);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          moveHostSection(secIdx, secIdx + 1);
        }
      }}
      onDragStart={(e) => {
        e.stopPropagation();
        const card = e.currentTarget.closest('[data-host-section-card="true"]') as HTMLElement | null;
        if (card && e.dataTransfer.setDragImage) {
          const rect = card.getBoundingClientRect();
          const offsetX = Math.max(12, Math.min(48, e.clientX - rect.left));
          const offsetY = Math.max(12, Math.min(36, e.clientY - rect.top));
          e.dataTransfer.setDragImage(card, offsetX, offsetY);
        }
        setDraggingHostIdx(secIdx);
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', key);
      }}
      onDragEnd={() => {
        setDraggingHostIdx(null);
        setDragOverHostIdx(null);
      }}
      className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-grab active:cursor-grabbing shrink-0 select-none inline-flex items-center p-0.5 -m-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/45"
    >
      <GripVertical className="w-4 h-4" strokeWidth={1.75} />
    </span>
  );

  const renderSectionCollapseBtn = (key: HostSectionKey, label: string) => {
    const isCollapsed = collapsedSections[key];
    return (
      <button
        type="button"
        data-no-preview-jump="true"
        aria-expanded={!isCollapsed}
        aria-label={isCollapsed ? `Expand ${label}` : `Collapse ${label}`}
        data-tahoe-tooltip={isCollapsed ? 'Expand section' : 'Collapse section'}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          toggleSectionCollapsed(key);
        }}
        className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center justify-center cursor-pointer transition-colors motion-reduce:transition-none shrink-0"
      >
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-150 motion-reduce:transition-none ${
            isCollapsed ? '' : 'rotate-180'
          }`}
          strokeWidth={1.75}
        />
      </button>
    );
  };

  const isSplitInlineDesktop = !useFullHeightExternalSlot && isSplitDesktop;
  const railSections = useMemo(() => {
    const ordered: WeddingScrollRailSection[] = [];
    for (const key of hostSectionOrder) {
      if (key === 'authorized') {
        ordered.push(HOST_PORTAL_SECTIONS[0]);
      } else if (key === 'visibility') {
        ordered.push(...HOST_PORTAL_SECTIONS.slice(1, 6));
      } else if (key === 'directory') {
        ordered.push(HOST_PORTAL_SECTIONS[6]);
      }
    }
    const indexed = ordered.map((sec, idx) => ({
      ...sec,
      indexLabel: String(idx + 1).padStart(2, '0'),
    }));
    if (useFullHeightExternalSlot || isSplitDesktop) return indexed;
    return [
      ...indexed,
      {
        id: 'host-sec-preview',
        indexLabel: String(indexed.length + 1).padStart(2, '0'),
        title: 'Live Preview',
        tier: 'major' as const,
      },
    ];
  }, [hostSectionOrder, useFullHeightExternalSlot, isSplitDesktop]);

  const renderHostPreviewFrame = () => (
    <HostPortalMobilePreviewFrame
      weddingId={weddingId}
      slug={String(wedding?.subdomainSlug || '')}
      host={host}
      hostPortalEnabled={hostPortalEnabled}
      hostSideIsolation={hostSideIsolation}
      hidePendingGuestNames={hidePendingGuestNames}
      visibilityPerms={visibilityPerms}
      directoryEntries={directoryEntries}
      syncVersion={syncVersion}
      liveSyncEnabled={effectiveLiveSync}
      scrollRequest={effectiveLiveSync ? previewScrollRequest : null}
      onPreviewTabSelected={handlePreviewTabSelected}
      fitToContainer={useFullHeightExternalSlot || isSplitDesktop}
      maxScale={useFullHeightExternalSlot ? 1.18 : 1.04}
      sharedStage={useEmbeddedSharedStage ? sharedPhoneStage : null}
      onPreviewAsHost={
        wedding?.subdomainSlug
          ? () => void openWeddingPreviewTab(wedding, host, 'host')
          : undefined
      }
      inlineHeaderTitle={
        <WeddingLiveSyncPill
          enabled={effectiveLiveSync}
          onToggle={handleToggleLiveSync}
        />
      }
    />
  );

  const renderHostPreviewPanel = () => (
    <aside
      data-testid="host-live-preview-pane"
      className={`${previewGlassStyles.previewCanvasGlass} ${useFullHeightExternalSlot || isSplitDesktop
        ? 'min-w-0 h-full min-h-0 flex flex-col rounded-2xl p-2.5 sm:p-3 gap-1.5 overflow-hidden'
        : 'min-w-0 flex flex-col rounded-2xl p-3 gap-2 overflow-hidden'
        }`}
    >
      {renderHostPreviewFrame()}
    </aside>
  );

  const headerIconActions = (
    <div className="flex items-center justify-end gap-1.5 shrink-0">
      <button
        type="button"
        aria-label="Refresh host portal data"
        data-tahoe-tooltip="Refresh"
        onClick={async () => {
          setLocalRefreshing(true);
          try {
            await Promise.all([loadHosts(), Promise.resolve(onRefresh())]);
            setSyncVersion((v) => v + 1);
          } finally {
            setLocalRefreshing(false);
          }
        }}
        className="tahoe-touch-target relative h-9 w-9 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/90 hover:bg-white dark:bg-[#17181b] dark:hover:bg-[#22242c] text-slate-600 hover:text-slate-950 dark:text-zinc-300 dark:hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
      >
        <RefreshCw
          className={`w-4 h-4 ${isRefreshing || localRefreshing || loading ? 'animate-spin' : ''
            }`}
          strokeWidth={1.75}
        />
      </button>
      <button
        type="button"
        data-testid="host-copy-link-btn"
        disabled={!hostPortalUrl}
        aria-label={copiedPortal ? 'Host link copied' : 'Copy Host Link'}
        data-tahoe-tooltip={copiedPortal ? 'Link Copied' : 'Copy Host Link'}
        onClick={() => void handleCopyPortalLink()}
        className={`tahoe-touch-target relative h-9 w-9 rounded-xl border inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45 shrink-0 ${copiedPortal
          ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
          : 'border-slate-200/85 dark:border-white/12 bg-white/90 hover:bg-white dark:bg-[#17181b] dark:hover:bg-[#22242c] text-slate-600 hover:text-slate-950 dark:text-zinc-300 dark:hover:text-white'
          }`}
      >
        {copiedPortal ? (
          <Check className="w-4 h-4" strokeWidth={1.75} />
        ) : (
          <Copy className="w-4 h-4" strokeWidth={1.75} />
        )}
      </button>
      <button
        type="button"
        data-testid="host-publish-portal-btn"
        data-wedding-mutating="true"
        disabled={isSetupReadOnly || busyKey === 'publish-host-portal'}
        aria-label={busyKey === 'publish-host-portal' ? 'Publishing host portal...' : 'Publish Live'}
        data-tahoe-tooltip={busyKey === 'publish-host-portal' ? 'Publishing...' : 'Publish Live'}
        onClick={() => void handlePublishHostPortal()}
        className="tahoe-touch-target relative h-9 w-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white inline-flex items-center justify-center transition-colors motion-reduce:transition-none cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
      >
        <Send
          className={`w-4 h-4 ${busyKey === 'publish-host-portal' ? 'animate-pulse motion-reduce:animate-none' : ''}`}
          strokeWidth={1.75}
        />
      </button>
    </div>
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {headerWidgetSlot ? createPortal(headerIconActions, headerWidgetSlot) : null}

      {useEmbeddedSharedStage
        ? renderHostPreviewFrame()
        : useFullHeightExternalSlot && rightPreviewSlot
          ? createPortal(renderHostPreviewPanel(), rightPreviewSlot)
          : null}

      {!headerWidgetSlot && (
        <div className="shrink-0 mb-2 ml-3.5 flex items-center justify-end">
          {headerIconActions}
        </div>
      )}

      <div
        ref={splitGridRef}
        data-testid="host-portal-split-grid"
        className={
          isSplitInlineDesktop
            ? 'flex-1 min-h-0 grid grid-cols-[minmax(0,1fr)_clamp(272px,33%,380px)] grid-rows-[minmax(0,1fr)] gap-3 items-stretch overflow-hidden'
            : 'flex-1 min-h-0 flex items-stretch gap-0.5 overflow-hidden'
        }
      >
        <div
          className={
            isSplitInlineDesktop
              ? 'min-w-0 min-h-0 flex items-stretch gap-0.5 overflow-hidden'
              : 'flex-1 min-w-0 min-h-0 flex items-stretch gap-0.5 overflow-hidden'
          }
        >
          {areAllHostSectionsCollapsed ? (
            <div aria-hidden="true" className="w-3 shrink-0" />
          ) : (
            <WeddingSectionScrollRail
              sections={railSections}
              scrollContainerRef={hostScrollRef}
              externalActiveId={pulsedId}
              onJumpToSection={(sectionId) => {
                if (sectionId === 'host-sec-authorized') {
                  setCollapsedSections((p) => (p.authorized ? { ...p, authorized: false } : p));
                } else if (sectionId.startsWith('host-vis-')) {
                  setCollapsedSections((p) => (p.visibility ? { ...p, visibility: false } : p));
                } else if (sectionId === 'host-sec-directory') {
                  setCollapsedSections((p) => (p.directory ? { ...p, directory: false } : p));
                }
                pulseSection(sectionId);
                emitManualHostPreviewScroll(sectionId);
              }}
            />
          )}
          <div
            ref={hostScrollRef}
            data-testid="host-portal-scroll-pane"
            style={{ overflowAnchor: 'none' }}
            onClickCapture={(e) => {
              const target = e.target as HTMLElement | null;
              if (!target || target.closest('[data-no-preview-jump="true"]')) return;
              const secEl = target?.closest(HOST_SECTION_SELECTOR) as HTMLElement | null;
              if (secEl?.id && HOST_SECTION_ID_SET.has(secEl.id)) {
                emitManualHostPreviewScroll(secEl.id);
              }
            }}
            className="flex-1 min-w-0 min-h-0 overflow-y-auto scrollbar-none pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-6 space-y-4 pr-0.5"
          >
            {isSetupReadOnly && (
              <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.08] dark:bg-amber-500/[0.11] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  <span className="font-semibold">View-only mode.</span>{' '}
                  Only the studio owner or assigned lead planner can invite hosts, change visibility rules, or update support contacts.
                </div>
                {onRequestLeadControl && (
                  <button
                    type="button"
                    onClick={() => void onRequestLeadControl()}
                    className="tahoe-touch-target min-h-[36px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Request Edit Access
                  </button>
                )}
              </div>
            )}

            {/* Section 1: Portal Access & Authorized Family Hosts */}
            <section
              id="host-sec-authorized"
              className={`rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-4 sm:p-5 space-y-4 transition-shadow ${highlightCard('host-sec-authorized')}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    <span>Authorized Family Hosts</span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#1c1c22] text-slate-600 dark:text-zinc-300 tabular-nums">
                      {hosts.length}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Give parents and key family members read-only access to track guest progress comfortably.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isSetupReadOnly}
                  onClick={() => setShowAddHost((prev) => !prev)}
                  className="tahoe-touch-target h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{showAddHost ? 'Close Form' : '+ Authorize Host'}</span>
                </button>
              </div>

      {(() => {
        const hostSectionBlocks: Record<HostSectionKey, (secIdx: number) => React.ReactNode> = {
          authorized: (secIdx) => {
            const dragProps = getHostDragProps(secIdx);
            const isCollapsed = collapsedSections.authorized;
            return (
      <section
        id="host-sec-authorized"
        data-host-section-card="true"
        onDragOver={dragProps.onDragOver}
        onDrop={dragProps.onDrop}
        onDragEnd={dragProps.onDragEnd}
        style={dragProps.style}
        className={`rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-4 sm:p-5 ${isCollapsed ? '' : 'space-y-4'} transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${highlightCard('host-sec-authorized')} ${dragProps.className || ''}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <div className="pt-0.5 shrink-0">
              {renderHostSectionGrip('authorized', secIdx, 'Authorized Family Hosts')}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>Authorized Family Hosts</span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#1c1c22] text-slate-600 dark:text-zinc-300 tabular-nums">
                  {hosts.length}
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Give parents and key family members read-only access to track guest progress comfortably.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-no-preview-jump="true"
              disabled={isSetupReadOnly}
              onClick={() => setShowAddHost((prev) => !prev)}
              className="tahoe-touch-target h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{showAddHost ? 'Close Form' : '+ Authorize Host'}</span>
            </button>
            {renderSectionCollapseBtn('authorized', 'Authorized Family Hosts')}
          </div>
        </div>

        {!isCollapsed && (
        <>

        {/* 4 Portal Access Switches */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <WeddingTahoeToggle
            compact
            disabled={isSetupReadOnly || busyKey === 'flag-hostPortalEnabled'}
            checked={hostPortalEnabled}
            onChange={(v) =>
              void handlePatchFlag(
                'hostPortalEnabled',
                v,
                hostPortalEnabled,
                setHostPortalEnabled,
                v ? 'Host Portal enabled.' : 'Host Portal paused.'
              )
            }
            label="Host Portal Enabled"
            description="Turn off to temporarily pause family host sign-ins."
          />
          <WeddingTahoeToggle
            compact
            disabled={isSetupReadOnly || busyKey === 'flag-hostOtpRequired'}
            checked={hostOtpRequired}
            onChange={(v) =>
              void handlePatchFlag(
                'hostOtpRequired',
                v,
                hostOtpRequired,
                setHostOtpRequired,
                v ? 'Hosts must verify with a one-time code.' : 'Direct host link sign-in enabled.'
              )
            }
            label="Require One-Time Code (OTP)"
            description="Recommended for privacy on shared family phones."
          />
          <WeddingTahoeToggle
            compact
            disabled={isSetupReadOnly || busyKey === 'flag-hostSideIsolationEnabled'}
            checked={hostSideIsolation}
            onChange={(v) =>
              void handlePatchFlag(
                'hostSideIsolationEnabled',
                v,
                hostSideIsolation,
                setHostSideIsolation,
                v
                  ? 'Bride & Groom sides now see only their side plus shared guests.'
                  : 'All hosts can now view both sides together.'
              )
            }
            label="Separate Bride & Groom Sides"
            description="Restrict Bride hosts to Bride + Common and Groom hosts to Groom + Common."
          />
          <WeddingTahoeToggle
            compact
            disabled={isSetupReadOnly || busyKey === 'flag-hidePendingGuestNames'}
            checked={hidePendingGuestNames}
            onChange={(v) =>
              void handlePatchFlag(
                'hidePendingGuestNames',
                v,
                hidePendingGuestNames,
                setHidePendingGuestNames,
                v ? 'Pending guest names are hidden from hosts.' : 'Pending guest names are visible to hosts.'
              )
            }
            label="Hide Pending Guest Names"
            description="Show pending totals only until families confirm their RSVP."
          />
        </div>

        {/* Inline Authorize Host Form */}
        {showAddHost && !isSetupReadOnly && (
          <form
            onSubmit={handleInviteHost}
            className="rounded-2xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                Authorize Family Host
              </span>
              <button
                type="button"
                onClick={() => setShowAddHost(false)}
                className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Full Name</span>
                <input
                  required
                  type="text"
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                  placeholder="e.g. Rajesh Mehta"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
                <WeddingTahoeToggle
                  compact
                  disabled={isSetupReadOnly || busyKey === 'flag-hostOtpRequired'}
                  checked={hostOtpRequired}
                  onChange={(v) =>
                    void handlePatchFlag(
                      'hostOtpRequired',
                      v,
                      hostOtpRequired,
                      setHostOtpRequired,
                      v ? 'Hosts must verify with a one-time code.' : 'Direct host link sign-in enabled.'
                    )
                  }
                  label="Require One-Time Code (OTP)"
                  description="Recommended for privacy on shared family phones."
                />
                <WeddingTahoeToggle
                  compact
                  disabled={isSetupReadOnly || busyKey === 'flag-hostSideIsolationEnabled'}
                  checked={hostSideIsolation}
                  onChange={(v) =>
                    void handlePatchFlag(
                      'hostSideIsolationEnabled',
                      v,
                      hostSideIsolation,
                      setHostSideIsolation,
                      v
                        ? 'Bride & Groom sides now see only their side plus shared guests.'
                        : 'All hosts can now view both sides together.'
                    )
                  }
                  label="Separate Bride & Groom Sides"
                  description="Restrict Bride hosts to Bride + Common and Groom hosts to Groom + Common."
                />
                <WeddingTahoeToggle
                  compact
                  disabled={isSetupReadOnly || busyKey === 'flag-hidePendingGuestNames'}
                  checked={hidePendingGuestNames}
                  onChange={(v) =>
                    void handlePatchFlag(
                      'hidePendingGuestNames',
                      v,
                      hidePendingGuestNames,
                      setHidePendingGuestNames,
                      v ? 'Pending guest names are hidden from hosts.' : 'Pending guest names are visible to hosts.'
                    )
                  }
                  label="Hide Pending Guest Names"
                  description="Show pending totals only until families confirm their RSVP."
                />
              </div>

              {/* Inline Authorize Host Form */}
              {showAddHost && !isSetupReadOnly && (
                <form
                  onSubmit={handleInviteHost}
                  className="rounded-2xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Authorize Family Host
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAddHost(false)}
                      className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                    <label className="flex flex-col gap-1">
                      <span className="font-semibold text-slate-700 dark:text-zinc-300">Full Name</span>
                      <input
                        required
                        type="text"
                        value={hostName}
                        onChange={(e) => setHostName(e.target.value)}
                        placeholder="e.g. Rajesh Mehta"
                        className={WEDDING_SLATE_INPUT_CLASS}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-semibold text-slate-700 dark:text-zinc-300">WhatsApp Phone</span>
                      <input
                        type="tel"
                        value={hostPhone}
                        onChange={(e) => setHostPhone(e.target.value)}
                        placeholder="+91 98200 11223"
                        className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-semibold text-slate-700 dark:text-zinc-300">Email (Optional)</span>
                      <input
                        type="email"
                        value={hostEmail}
                        onChange={(e) => setHostEmail(e.target.value)}
                        placeholder="host@example.com"
                        className={WEDDING_SLATE_INPUT_CLASS}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-semibold text-slate-700 dark:text-zinc-300">Family Side</span>
                      <SalonSelect
                        value={hostSide}
                        onChange={(e) => setHostSide(e.target.value as 'bride' | 'groom' | 'both')}
                        className="w-full min-h-[44px] md:min-h-0 h-11 md:h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs text-slate-900 dark:text-white"
                      >
                        <option value="both">Both Sides</option>
                        <option value="bride">Bride Side</option>
                        <option value="groom">Groom Side</option>
                      </SalonSelect>
                    </label>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busyKey === 'invite-host'}
                      className="tahoe-touch-target h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {busyKey === 'invite-host' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <UserPlus className="w-3.5 h-3.5" />
                      )}
                      <span>Authorize Host</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Hosts List */}
              {loading ? (
                <div className="p-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
                  <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                  <span>Loading authorized hosts</span>
                </div>
              ) : hosts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50/70 dark:bg-[#17181b] p-6 text-center space-y-1.5">
                  <p className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                    No family hosts authorized yet
                  </p>
                  <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
                    Tap + Authorize Host to give parents or close coordinators read-only access.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {hosts.map((h) => {
                    const id = String(h._id);
                    const isEditing = editingHostId === id;
                    return (
                      <div
                        key={id}
                        className="rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                              <span>{h.name}</span>
                              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-slate-200/80 dark:bg-[#23252b] text-slate-700 dark:text-zinc-200">
                                {sideBadgeLabel(h.hostSide)}
                              </span>
                              {h.lastLoginAt && (
                                <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Signed in</span>
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5 break-all">
                              {[h.phoneE164, h.email].filter(Boolean).join(' · ') || 'No phone or email'}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={busyKey === `share-whatsapp-${id}` || !h.phoneE164}
                              onClick={() => void handleShareMagicLink(h, 'whatsapp')}
                              className="tahoe-touch-target h-8 px-2.5 rounded-lg bg-emerald-600/12 hover:bg-emerald-600/20 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                              title="Send Host Link via WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Send on WhatsApp</span>
                            </button>

                            <button
                              type="button"
                              disabled={busyKey === `share-copy-${id}`}
                              onClick={() => void handleShareMagicLink(h, 'copy')}
                              aria-label={`Copy personal Host Portal link for ${h.name}`}
                              className="tahoe-touch-target w-8 h-8 rounded-lg salon-tahoe-control-pill text-slate-600 dark:text-zinc-300 flex items-center justify-center cursor-pointer disabled:opacity-45"
                            >
                              {copiedHostId === id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={isSetupReadOnly}
                              onClick={() => {
                                if (isEditing) {
                                  setEditingHostId(null);
                                } else {
                                  setEditingHostId(id);
                                  setEditHostName(String(h.name || ''));
                                  setEditHostPhone(String(h.phoneE164 || ''));
                                  setEditHostEmail(String(h.email || ''));
                                  setEditHostSide(
                                    h.hostSide === 'bride' || h.hostSide === 'groom' ? h.hostSide : 'both'
                                  );
                                }
                              }}
                              aria-label={`Edit ${h.name}`}
                              className="tahoe-touch-target w-8 h-8 rounded-lg salon-tahoe-control-pill text-slate-600 dark:text-zinc-300 flex items-center justify-center cursor-pointer disabled:opacity-45"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              disabled={isSetupReadOnly || busyKey === `revoke-${id}`}
                              onClick={(e) =>
                                setRevokeTarget({ id, name: String(h.name || 'Host'), anchorEl: e.currentTarget })
                              }
                              aria-label={`Revoke access for ${h.name}`}
                              className="tahoe-touch-target w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/35 flex items-center justify-center cursor-pointer disabled:opacity-45"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isEditing && !isSetupReadOnly && (
                          <form
                            onSubmit={handleSaveEditHost}
                            className="pt-2.5 border-t border-slate-200/80 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs"
                          >
                            <input
                              required
                              type="text"
                              value={editHostName}
                              onChange={(e) => setEditHostName(e.target.value)}
                              placeholder="Full Name"
                              className={WEDDING_SLATE_INPUT_CLASS}
                            />
                            <input
                              type="tel"
                              value={editHostPhone}
                              onChange={(e) => setEditHostPhone(e.target.value)}
                              placeholder="+91 98200 11223"
                              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                            />
                            <input
                              type="email"
                              value={editHostEmail}
                              onChange={(e) => setEditHostEmail(e.target.value)}
                              placeholder="Email (optional)"
                              className={WEDDING_SLATE_INPUT_CLASS}
                            />
                            <div className="flex items-center gap-1.5">
                              <SalonSelect
                                value={editHostSide}
                                onChange={(e) => setEditHostSide(e.target.value as 'bride' | 'groom' | 'both')}
                                className="flex-1 min-h-[44px] md:min-h-0 h-11 md:h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs text-slate-900 dark:text-white"
                              >
                                <option value="both">Both Sides</option>
                                <option value="bride">Bride Side</option>
                                <option value="groom">Groom Side</option>
                              </SalonSelect>
                              <button
                                type="submit"
                                disabled={busyKey === `edit-host-${id}`}
                                className="tahoe-touch-target h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
                              >
                                Save
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
        </>
        )}
      </section>
            );
          },

          visibility: (secIdx) => {
            const dragProps = getHostDragProps(secIdx);
            const isCollapsed = collapsedSections.visibility;
            return (
      <section
        id="host-sec-visibility"
        data-host-section-card="true"
        onDragOver={dragProps.onDragOver}
        onDrop={dragProps.onDrop}
        onDragEnd={dragProps.onDragEnd}
        style={dragProps.style}
        className={`rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-4 sm:p-5 ${isCollapsed ? '' : 'space-y-4'} transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${highlightCard('host-sec-visibility')} ${dragProps.className || ''}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <div className="pt-0.5 shrink-0">
              {renderHostSectionGrip('visibility', secIdx, 'What Family Hosts Can See')}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                What Family Hosts Can See (5 Tabs)
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Customize every read-only detail shown inside the Host Portal without affecting planner controls.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-no-preview-jump="true"
              disabled={isSetupReadOnly}
              onClick={() => setVisibilityPerms({ ...DEFAULT_VISIBILITY_PERMS })}
              className="tahoe-touch-target h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>
            <button
              type="button"
              data-no-preview-jump="true"
              disabled={isSetupReadOnly || !visibilityDirty || busyKey === 'save-visibility'}
              onClick={() => void handleSaveVisibility()}
              className="tahoe-touch-target h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              {busyKey === 'save-visibility' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{visibilityDirty ? 'Save Visibility' : 'Saved'}</span>
            </button>
            {renderSectionCollapseBtn('visibility', 'What Family Hosts Can See')}
          </div>
        </div>

        {!isCollapsed && (
            {/* Section 2: 21 View-Only Visibility Controls */}
            <section className="rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    What Family Hosts Can See (5 Tabs)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Customize every read-only detail shown inside the Host Portal without affecting planner controls.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isSetupReadOnly}
                    onClick={() => setVisibilityPerms({ ...DEFAULT_VISIBILITY_PERMS })}
                    className="tahoe-touch-target h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Defaults</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSetupReadOnly || !visibilityDirty || busyKey === 'save-visibility'}
                    onClick={() => void handleSaveVisibility()}
                    className="tahoe-touch-target h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                  >
                    {busyKey === 'save-visibility' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>{visibilityDirty ? 'Save Visibility' : 'Saved'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 @[880px]:grid-cols-2 gap-4">
                {VISIBILITY_GROUPS.map((group) => (
                  <div
                    key={group.id}
                    id={`host-vis-${group.id}`}
                    className={`rounded-2xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3.5 space-y-2.5 transition-shadow ${highlightCard(`host-vis-${group.id}`)}`}
                  >
                    <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200/70 dark:border-white/10">
                      <div className="w-8 h-8 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 flex items-center justify-center shrink-0">
                        {group.icon}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-xs font-semibold text-slate-900 dark:text-white">{group.title}</h4>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">{group.subtitle}</p>
                      </div>
                    </div>
                    <div className="space-y-2">
                      {group.items.map((item) => (
                        <WeddingTahoeToggle
                          key={item.key}
                          compact
                          disabled={isSetupReadOnly}
                          checked={visibilityPerms[item.key]}
                          onChange={(nextVal) =>
                            setVisibilityPerms((prev) => ({
                              ...prev,
                              [item.key]: nextVal,
                            }))
                          }
                          label={item.label}
                          description={item.description}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        )}
      </section>
            );
          },

          directory: (secIdx) => {
            const dragProps = getHostDragProps(secIdx);
            const isCollapsed = collapsedSections.directory;
            return (
      <section
        id="host-sec-directory"
        data-host-section-card="true"
        onDragOver={dragProps.onDragOver}
        onDrop={dragProps.onDrop}
        onDragEnd={dragProps.onDragEnd}
        style={dragProps.style}
        className={`rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-4 sm:p-5 ${isCollapsed ? '' : 'space-y-4'} transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${highlightCard('host-sec-directory')} ${dragProps.className || ''}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <div className="pt-0.5 shrink-0">
              {renderHostSectionGrip('directory', secIdx, 'Host Support Directory')}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Phone className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>Host Support Directory</span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#1c1c22] text-slate-600 dark:text-zinc-300 tabular-nums">
                  {directoryEntries.length}/20
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                One-tap numbers shown inside the Host Support tab for hotel, transport, and on-ground contacts.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-no-preview-jump="true"
              disabled={isSetupReadOnly || directoryEntries.length >= 20}
              onClick={handleAddDirectoryRow}
              className="tahoe-touch-target h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Contact</span>
            </button>
            <button
              type="button"
              data-no-preview-jump="true"
              disabled={isSetupReadOnly || !directoryDirty || busyKey === 'save-directory'}
              onClick={() => void handleSaveDirectory()}
              className="tahoe-touch-target h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              {busyKey === 'save-directory' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{directoryDirty ? 'Save Directory' : 'Saved'}</span>
            </button>
            {renderSectionCollapseBtn('directory', 'Host Support Directory')}
          </div>
        </div>

        {!isCollapsed && (
        <>

        {directoryEntries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50/70 dark:bg-[#17181b] p-5 text-center text-xs text-slate-500 dark:text-zinc-400">
            No support contacts added yet. Add key contacts like Hotel Front Desk, Transport Head, or Venue Lead.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {directoryEntries.map((entry, idx) => (
              <div
                key={entry.id}
                className="rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
                    Contact #{idx + 1}
                  </span>
                  <button
                    type="button"
                    disabled={isSetupReadOnly || directoryEntries.length >= 20}
                    onClick={handleAddDirectoryRow}
                    className="tahoe-touch-target h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Contact</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSetupReadOnly || !directoryDirty || busyKey === 'save-directory'}
                    onClick={() => void handleSaveDirectory()}
                    className="tahoe-touch-target h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                  >
                    {busyKey === 'save-directory' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>{directoryDirty ? 'Save Directory' : 'Saved'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        </>
        )}
      </section>
            );
          },
        };

        return hostSectionOrder.map((key, secIdx) => (
          <React.Fragment key={key}>{hostSectionBlocks[key](secIdx)}</React.Fragment>
        ));
      })()}

              {directoryEntries.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50/70 dark:bg-[#17181b] p-5 text-center text-xs text-slate-500 dark:text-zinc-400">
                  No support contacts added yet. Add key contacts like Hotel Front Desk, Transport Head, or Venue Lead.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {directoryEntries.map((entry, idx) => (
                    <div
                      key={entry.id}
                      className="rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
                          Contact #{idx + 1}
                        </span>
                        <button
                          type="button"
                          disabled={isSetupReadOnly}
                          aria-label={`Remove contact ${entry.name || idx + 1}`}
                          onClick={() => {
                            setDirectoryEntries((prev) => prev.filter((_, i) => i !== idx));
                            setDirectoryDirty(true);
                          }}
                          className="tahoe-touch-target w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/35 flex items-center justify-center cursor-pointer disabled:opacity-45"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Name</span>
                          <input
                            type="text"
                            disabled={isSetupReadOnly}
                            value={entry.name}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDirectoryEntries((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, name: val } : item))
                              );
                              setDirectoryDirty(true);
                            }}
                            placeholder="e.g. Vikram Sharma"
                            className={WEDDING_SLATE_INPUT_CLASS}
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Role / Desk</span>
                          <input
                            type="text"
                            disabled={isSetupReadOnly}
                            value={entry.responsibilityTag}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDirectoryEntries((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, responsibilityTag: val } : item))
                              );
                              setDirectoryDirty(true);
                            }}
                            placeholder="e.g. Transport Head"
                            className={WEDDING_SLATE_INPUT_CLASS}
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            Phone Number
                          </span>
                          <input
                            type="tel"
                            disabled={isSetupReadOnly}
                            value={entry.phoneE164}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDirectoryEntries((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, phoneE164: val } : item))
                              );
                              setDirectoryDirty(true);
                            }}
                            placeholder="+91 98200 11223"
                            className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            Hotel / Zone (Optional)
                          </span>
                          <input
                            type="text"
                            disabled={isSetupReadOnly}
                            value={entry.propertyScope}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDirectoryEntries((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, propertyScope: val } : item))
                              );
                              setDirectoryDirty(true);
                            }}
                            placeholder="e.g. Taj Lake Palace"
                            className={WEDDING_SLATE_INPUT_CLASS}
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {!useFullHeightExternalSlot && !isSplitDesktop && (
              <div id="host-sec-preview" className="pt-1">
                {renderHostPreviewPanel()}
              </div>
            )}
          </div>
        </div>
        {isSplitInlineDesktop ? renderHostPreviewPanel() : null}
      </div>

      <TahoeConfirmPopover
        open={Boolean(revokeTarget)}
        anchorEl={revokeTarget?.anchorEl || null}
        title="Revoke Host Access?"
        description={
          revokeTarget
            ? `Remove ${revokeTarget.name} from the Family Host Portal immediately.`
            : undefined
        }
        confirmLabel="Revoke Access"
        tone="danger"
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => void handleConfirmRevokeHost()}
      />

      <SalonNoticeToast
        notice={notice}
        onDismiss={() => setNotice(null)}
      />
    </div>
  );
}
