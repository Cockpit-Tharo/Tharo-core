'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Search,
  MessageSquare,
  Users,
  FileText,
  Calendar,
  Megaphone,
  Workflow,
  Settings,
  ArrowRight,
  CornerDownLeft,
  Sparkles,
  Phone,
  Truck,
  KeyRound,
  ShieldCheck,
  User,
  Moon,
  Sun,
  X,
  Compass,
  Loader2,
  Building2,
  Clock,
  Wallet,
  Lock,
  Headphones,
  Utensils,
} from 'lucide-react';
import { TabType } from '@/types';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';
import type { WeddingSettingsSectionId } from './WeddingProfileSettingsModal';

interface WeddingSearchItem {
  id: string;
  category:
    | 'Recommended Features'
    | 'Navigation & Tools'
    | 'Households & Families'
    | 'Ceremonies & Rooms'
    | 'System & Settings';
  title: string;
  subtitle: string;
  badge?: string;
  icon: React.ReactNode;
  iconContainerClass: string;
  action: () => void;
  tags?: string[];
}

interface WeddingCommandSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTabChange: (tab: TabType) => void;
  onNavigateWeddingSubTab: (subTab: string) => void;
  onToggleWorkspace?: () => void;
  onToggleDarkMode?: () => void;
  isDarkMode?: boolean;
  onOpenProfile?: () => void;
  onOpenSettings?: (section?: WeddingSettingsSectionId | null, options?: { anchorId?: string | null }) => void;
  externalQuery?: string;
  onExternalQueryChange?: (q: string) => void;
  hideInternalInput?: boolean;
  anchorEl?: HTMLElement | null;
}

const WEDDING_SETTINGS_LINKS: Array<{
  id: WeddingSettingsSectionId;
  title: string;
  subtitle: string;
  tags: string[];
  icon: React.ReactNode;
}> = [
  {
    id: 'agency',
    title: 'Agency Identity & White-Labeling',
    subtitle: 'Agency name, GSTIN, letterhead logo, WhatsApp footer & custom domain',
    tags: ['agency', 'legal name', 'gstin', 'logo', 'custom domain'],
    icon: <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
  },
  {
    id: 'team',
    title: 'Team & Per-Wedding RBAC',
    subtitle: 'Super Admin, Event Leads, per-wedding roles & granular module toggles',
    tags: ['team', 'staff', 'roles', 'rbac', 'permissions', 'invite'],
    icon: <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
  },
  {
    id: 'governance',
    title: 'Agency Governance Defaults',
    subtitle: 'Default ID auto-purge days, gallery window, quiet hours & host guardrails',
    tags: ['governance', 'retention', 'purge', 'quiet hours', 'host permissions'],
    icon: <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
  },
  {
    id: 'waba',
    title: 'WhatsApp & WABA Compliance',
    subtitle: 'Shared-WABA collision policy, fallback language, retries & opt-out registry',
    tags: ['whatsapp', 'waba', 'meta', 'collision', 'opt out'],
    icon: <MessageSquare className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
  },
  {
    id: 'catalogs',
    title: 'Dietary, Beverage & Invite Catalogs',
    subtitle: 'Reusable meal tags, bar options, default invite tiers & RSVP presets',
    tags: ['dietary', 'jain', 'veg', 'beverage', 'bar', 'invite tier'],
    icon: <Utensils className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
  },
  {
    id: 'billing',
    title: 'Billing, Event Credits & Meta Spend',
    subtitle: 'Event credit packs, GST invoices, credit ledger & per-wedding Meta spend',
    tags: ['billing', 'plan', 'event credits', 'ledger', 'cashfree', 'gst'],
    icon: <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
  },
  {
    id: 'security',
    title: 'Security & Studio Session',
    subtitle: 'Active wedding planner session status, logout & access controls',
    tags: ['security', 'session', 'logout', 'access'],
    icon: <Lock className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
  },
  {
    id: 'help_support',
    title: 'Help & Contact Support',
    subtitle: 'Reach Tharo wedding operations support or open setup docs',
    tags: ['help', 'support', 'contact', 'ticket'],
    icon: <Headphones className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />,
  },
];

export const WeddingCommandSearchModal: React.FC<WeddingCommandSearchModalProps> = ({
  isOpen,
  onClose,
  onTabChange,
  onNavigateWeddingSubTab,
  onToggleWorkspace,
  onToggleDarkMode,
  isDarkMode = false,
  onOpenProfile,
  onOpenSettings,
  externalQuery,
  onExternalQueryChange,
  hideInternalInput = false,
  anchorEl,
}) => {
  const [internalQuery, setInternalQuery] = useState('');
  const query = externalQuery !== undefined ? externalQuery : internalQuery;
  const setQuery = (val: string) => {
    setInternalQuery(val);
    onExternalQueryChange?.(val);
  };

  const [householdItems, setHouseholdItems] = useState<WeddingSearchItem[]>([]);
  const [ceremonyRoomItems, setCeremonyRoomItems] = useState<WeddingSearchItem[]>([]);
  const [isLoadingRecords, setIsLoadingRecords] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const datasetCacheRef = useRef<{
    weddingId: string;
    households: any[];
    ceremonies: any[];
    rooms: any[];
  } | null>(null);

  const selectWeddingRecord = useCallback(
    (
      payload: { type: 'household' | 'ceremony' | 'room'; id: string; query?: string },
      targetTab: TabType,
      subTab?: string
    ) => {
      try {
        window.sessionStorage.setItem('tharo_wedding_search_target', JSON.stringify(payload));
        window.dispatchEvent(new CustomEvent('tharo:wedding-search-select', { detail: payload }));
      } catch {}
      onTabChange(targetTab);
      if (subTab) onNavigateWeddingSubTab(subTab);
      onClose();
    },
    [onTabChange, onNavigateWeddingSubTab, onClose]
  );

  const loadWeddingRecords = useCallback(
    async (searchStr: string, showSpinner = true) => {
      const applyFilter = (dataset: { households: any[]; ceremonies: any[]; rooms: any[] }) => {
        const q = searchStr.trim().toLowerCase();
        const matchedHouseholds: WeddingSearchItem[] = dataset.households
          .filter((h: any) => {
            if (!q) return true;
            const inMember = (h.members || []).some((m: any) =>
              String(m.fullName || '').toLowerCase().includes(q)
            );
            return (
              inMember ||
              String(h.householdName || '').toLowerCase().includes(q) ||
              String(h.primaryPhoneE164 || '').toLowerCase().includes(q) ||
              String(h.familyInviteCode || '').toLowerCase().includes(q) ||
              String(h.side || '').toLowerCase().includes(q)
            );
          })
          .slice(0, 8)
          .map((h: any) => ({
            id: `hh-${h._id}`,
            category: 'Households & Families',
            title: `${h.salutation ? `${h.salutation} ` : ''}${h.householdName}`,
            subtitle: `${h.side || 'bride'} side · ${h.rsvpStatus || 'pending'} · Code ${h.familyInviteCode || ''}`,
            iconContainerClass: 'bg-emerald-500/10',
            icon: (
              <span className="font-bold text-xs text-[#008069] dark:text-emerald-300">
                {h.householdName ? String(h.householdName).charAt(0).toUpperCase() : <User className="w-3.5 h-3.5" />}
              </span>
            ),
            tags: [h.primaryPhoneE164 || '', h.familyInviteCode || '', h.rsvpStatus || ''],
            action: () =>
              selectWeddingRecord(
                { type: 'household', id: String(h._id), query: h.householdName },
                'wedding_os',
                'households'
              ),
          }));

        const matchedCeremonies: WeddingSearchItem[] = dataset.ceremonies
          .filter((c: any) => {
            if (!q) return false;
            return (
              String(c.title || '').toLowerCase().includes(q) ||
              String(c.venueName || '').toLowerCase().includes(q) ||
              String(c.backupVenueName || '').toLowerCase().includes(q) ||
              String(c.dressCode || '').toLowerCase().includes(q) ||
              String(c.phaseKey || '').toLowerCase().includes(q)
            );
          })
          .slice(0, 4)
          .map((c: any) => ({
            id: `wed-ceremony-${c._id}`,
            category: 'Ceremonies & Rooms',
            title: c.title,
            badge: c.isPrivate ? 'Private' : 'Ceremony',
            subtitle: `${c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName || 'Venue'} · ${c.dressCode || 'Festive'}`,
            icon: <Calendar className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
            iconContainerClass: 'bg-amber-500/10',
            tags: [c.title, c.venueName || '', c.phaseKey || ''],
            action: () =>
              selectWeddingRecord(
                { type: 'ceremony', id: String(c._id), query: c.title },
                'wedding_os',
                'ceremonies'
              ),
          }));

        const matchedRooms: WeddingSearchItem[] = dataset.rooms
          .filter((r: any) => {
            if (!q) return false;
            return (
              String(r.hotelName || '').toLowerCase().includes(q) ||
              String(r.roomNumber || '').toLowerCase().includes(q) ||
              String(r.wing || '').toLowerCase().includes(q)
            );
          })
          .slice(0, 4)
          .map((r: any) => ({
            id: `wed-room-${r._id}`,
            category: 'Ceremonies & Rooms',
            title: `${r.hotelName} · Room #${r.roomNumber}`,
            badge: r.visibility || 'Room',
            subtitle: `${r.wing || 'Standard'} wing · ${r.roomType || 'Suite'}`,
            icon: <KeyRound className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
            iconContainerClass: 'bg-purple-500/10',
            tags: [r.hotelName || '', r.roomNumber || '', r.wing || ''],
            action: () =>
              selectWeddingRecord(
                { type: 'room', id: String(r._id), query: r.roomNumber || r.hotelName },
                'wedding_os',
                'rooms'
              ),
          }));

        setHouseholdItems(matchedHouseholds);
        setCeremonyRoomItems([...matchedCeremonies, ...matchedRooms]);
      };

      const storedActiveId =
        (typeof window !== 'undefined' && window.localStorage.getItem('tharo_wedding_active_id')) || '';
      if (
        datasetCacheRef.current &&
        (!storedActiveId || datasetCacheRef.current.weddingId === storedActiveId)
      ) {
        applyFilter(datasetCacheRef.current);
        return;
      }

      if (showSpinner) setIsLoadingRecords(true);
      try {
        let weddingsRes: any;
        try {
          weddingsRes = await weddingApiFetch('/planner/weddings');
        } catch {
          await weddingApiFetch('/auth/dev-bootstrap', { method: 'POST' }).catch(() => null);
          weddingsRes = await weddingApiFetch('/planner/weddings').catch(() => ({ weddings: [] }));
        }
        const wList: any[] = weddingsRes?.weddings || [];
        const demoWed = weddingsRes?.demoWedding || null;
        const allWeds = demoWed ? [...wList, demoWed] : wList;
        const resolvedId =
          storedActiveId && allWeds.some((w) => String(w._id) === storedActiveId)
            ? storedActiveId
            : String((wList.find((w) => !w.isDemo) || wList[0] || demoWed)?._id || '');
        if (!resolvedId) {
          setHouseholdItems([]);
          setCeremonyRoomItems([]);
          return;
        }
        const encodedWid = encodeURIComponent(resolvedId);
        const [hhJson, ovJson, rmJson] = await Promise.all([
          weddingApiFetch<{ households?: any[] }>(`/planner/weddings/${encodedWid}/households`).catch(() => ({
            households: [],
          })),
          weddingApiFetch<{ ceremonies?: any[] }>(`/planner/weddings/${encodedWid}/overview`).catch(() => ({
            ceremonies: [],
          })),
          weddingApiFetch<{ rooms?: any[] }>(`/planner/weddings/${encodedWid}/rooms`).catch(() => ({
            rooms: [],
          })),
        ]);

        const cachedDataset = {
          weddingId: resolvedId,
          households: hhJson.households || [],
          ceremonies: ovJson.ceremonies || [],
          rooms: rmJson.rooms || [],
        };
        datasetCacheRef.current = cachedDataset;
        applyFilter(cachedDataset);
      } catch {
        setHouseholdItems([]);
        setCeremonyRoomItems([]);
      } finally {
        setIsLoadingRecords(false);
      }
    },
    [selectWeddingRecord]
  );

  const lastFetchKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const initialQuery = externalQuery ?? '';
      lastFetchKeyRef.current = initialQuery;
      const focusTimer = !hideInternalInput ? setTimeout(() => inputRef.current?.focus(), 50) : null;
      void Promise.resolve().then(() => {
        if (externalQuery === undefined) setInternalQuery('');
        setSelectedIndex(0);
        void loadWeddingRecords(initialQuery, false);
      });
      return () => {
        if (focusTimer) clearTimeout(focusTimer);
      };
    } else {
      lastFetchKeyRef.current = null;
      datasetCacheRef.current = null;
    }
  }, [isOpen, hideInternalInput, externalQuery, loadWeddingRecords]);

  useEffect(() => {
    if (!isOpen || externalQuery === undefined) return;
    if (lastFetchKeyRef.current === externalQuery) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      lastFetchKeyRef.current = externalQuery;
      void loadWeddingRecords(externalQuery);
    }, 200);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [externalQuery, isOpen, loadWeddingRecords]);

  const handleQueryChange = (val: string) => {
    setQuery(val);
    setSelectedIndex(0);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void loadWeddingRecords(val);
    }, 200);
  };

  const navigateSub = useCallback(
    (subTab: string) => {
      onNavigateWeddingSubTab(subTab);
      onClose();
    },
    [onNavigateWeddingSubTab, onClose]
  );

  const navigateTop = useCallback(
    (tab: TabType) => {
      onTabChange(tab);
      onClose();
    },
    [onTabChange, onClose]
  );

  const weddingFeatures: WeddingSearchItem[] = useMemo(
    () => [
      {
        id: 'wed-dashboard',
        category: 'Navigation & Tools',
        title: 'Event Planner Cockpit',
        badge: 'Wedding OS',
        subtitle: 'Live readiness radar, confirmed pax, room visibility & ceremony pulse',
        icon: <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        iconContainerClass: 'bg-emerald-500/10',
        tags: ['dashboard', 'cockpit', 'wedding', 'readiness', 'overview'],
        action: () => navigateSub('dashboard'),
      },
      {
        id: 'wed-weddings',
        category: 'Navigation & Tools',
        title: 'All Weddings & Demo Hub',
        badge: 'Portfolio',
        subtitle: 'Switch client weddings, event credits & Udaipur Demo sandbox',
        icon: <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
        iconContainerClass: 'bg-indigo-500/10',
        tags: ['weddings', 'demo', 'portfolio', 'credits', 'sandbox'],
        action: () => navigateSub('weddings'),
      },
      {
        id: 'wed-live-control',
        category: 'Navigation & Tools',
        title: 'Live Control',
        badge: 'Live Day',
        subtitle: 'Cascade ceremony delays, switch contingency venues & alert guests',
        icon: <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
        iconContainerClass: 'bg-amber-500/10',
        tags: ['live', 'control', 'delay', 'contingency', 'alerts'],
        action: () => navigateSub('live_control'),
      },
      {
        id: 'wed-households',
        category: 'Navigation & Tools',
        title: 'Households & CSV Staging',
        badge: 'Guest Graph',
        subtitle: 'Family guest lists, RSVP edits, invite codes & caterer/hotel exports',
        icon: <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
        iconContainerClass: 'bg-teal-500/10',
        tags: ['households', 'guests', 'csv', 'rsvp', 'invite code'],
        action: () => navigateSub('households'),
      },
      {
        id: 'wed-ceremonies',
        category: 'Navigation & Tools',
        title: 'Ceremonies & Timetable',
        badge: 'Timetable',
        subtitle: 'Haldi, Mehendi, Sangeet, Baraat & Pheras + Dress Codes',
        icon: <Calendar className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
        iconContainerClass: 'bg-amber-500/10',
        tags: ['ceremonies', 'haldi', 'mehendi', 'sangeet', 'pheras', 'venue'],
        action: () => navigateSub('ceremonies'),
      },
      {
        id: 'wed-rooms',
        category: 'Navigation & Tools',
        title: 'Rooms & Keys',
        badge: 'Hospitality',
        subtitle: 'Hotel room allotment, swap engine & guest visibility control',
        icon: <KeyRound className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
        iconContainerClass: 'bg-purple-500/10',
        tags: ['rooms', 'hotel', 'visibility', 'suites', 'keys'],
        action: () => navigateSub('rooms'),
      },
      {
        id: 'wed-pickups',
        category: 'Navigation & Tools',
        title: 'Pickups & Vehicles',
        badge: 'Logistics',
        subtitle: 'Airport/rail pickup batches, drivers & offline Ground Crew passes',
        icon: <Truck className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />,
        iconContainerClass: 'bg-cyan-500/10',
        tags: ['pickups', 'crew', 'airport', 'flight', 'train', 'transfer'],
        action: () => navigateSub('pickups'),
      },
      {
        id: 'wed-details',
        category: 'Navigation & Tools',
        title: 'Details & Privacy',
        badge: 'Setup',
        subtitle: 'Parents, helpdesk contacts, dietary presets & Guest ID privacy',
        icon: <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
        iconContainerClass: 'bg-teal-500/10',
        tags: ['details', 'privacy', 'rsvp config', 'dietary', 'timezone'],
        action: () => navigateSub('wedding_setup'),
      },
      {
        id: 'wed-team-hosts',
        category: 'Navigation & Tools',
        title: 'Team & Hosts',
        badge: 'Access',
        subtitle: 'Assign planners, delegate lead control & invite family hosts',
        icon: <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
        iconContainerClass: 'bg-indigo-500/10',
        tags: ['team', 'hosts', 'permissions', 'lead', 'delegation'],
        action: () => navigateSub('team_hosts'),
      },
      {
        id: 'wed-theme',
        category: 'Navigation & Tools',
        title: 'Theme & Invite Card',
        badge: '9 Themes',
        subtitle: 'Cultural stationery presets, sacred crests & designer overrides',
        icon: <Sparkles className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
        iconContainerClass: 'bg-rose-500/10',
        tags: ['theme', 'design', 'crest', 'stationery', 'invite'],
        action: () => navigateSub('theme_design'),
      },
      {
        id: 'wed-retention',
        category: 'Navigation & Tools',
        title: 'Memories & Archive',
        badge: 'Vault',
        subtitle: 'ID purge policy, keepsake photo gallery & ceremony ZIP exports',
        icon: <ShieldCheck className="w-4 h-4 text-slate-600 dark:text-zinc-300" />,
        iconContainerClass: 'bg-slate-500/10',
        tags: ['retention', 'archive', 'zip', 'memories', 'privacy'],
        action: () => navigateSub('retention'),
      },
      {
        id: 'wed-chats',
        category: 'Navigation & Tools',
        title: 'WhatsApp Family Chats',
        badge: 'Inbox',
        subtitle: 'Live guest conversations, voice notes, coordinator notes & Cloud replies',
        icon: <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        iconContainerClass: 'bg-emerald-500/10',
        tags: ['chats', 'whatsapp', 'inbox', 'messages', 'replies'],
        action: () => navigateTop('chats'),
      },
      {
        id: 'wed-broadcast',
        category: 'Navigation & Tools',
        title: 'Wedding Broadcast Studio',
        badge: 'Campaigns',
        subtitle: 'Ceremony-filtered broadcasts, invite blasts & dry-run previews',
        icon: <Megaphone className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
        iconContainerClass: 'bg-teal-500/10',
        tags: ['broadcast', 'campaign', 'bulk', 'whatsapp', 'invite'],
        action: () => navigateTop('broadcast'),
      },
      {
        id: 'wed-contacts',
        category: 'Navigation & Tools',
        title: 'Agency Contacts',
        badge: 'Phonebook',
        subtitle: 'Agency-wide phonebook (.vcf / CSV / Excel), family tags & promote to wedding',
        icon: <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        iconContainerClass: 'bg-emerald-500/10',
        tags: ['contacts', 'phonebook', 'vcf', 'csv', 'promote'],
        action: () => navigateTop('contacts'),
      },
      {
        id: 'wed-templates',
        category: 'Navigation & Tools',
        title: 'WhatsApp Templates',
        badge: 'Utility & Invite',
        subtitle: 'Curated & custom Wedding WhatsApp templates with variables',
        icon: <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
        iconContainerClass: 'bg-blue-500/10',
        tags: ['templates', 'whatsapp', 'utility', 'marketing'],
        action: () => navigateTop('templates'),
      },
      {
        id: 'wed-automations',
        category: 'Navigation & Tools',
        title: 'Wedding Automate Studio',
        badge: 'Workflows',
        subtitle: 'Visual n8n-style workflows, T-2h reminders & quick rules',
        icon: <Workflow className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
        iconContainerClass: 'bg-purple-500/10',
        tags: ['automations', 'workflows', 'reminders', 'prep', 'canvas'],
        action: () => navigateTop('automation'),
      },
      {
        id: 'wed-connectors',
        category: 'Navigation & Tools',
        title: 'WhatsApp Connectors (CoEx QR)',
        badge: 'Connectors',
        subtitle: 'Connect agency/host numbers with CoEx QR or Cloud API',
        icon: <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        iconContainerClass: 'bg-emerald-500/10',
        tags: ['connectors', 'sender', 'waba', 'coex', 'whatsapp'],
        action: () => navigateTop('connectors'),
      },
    ],
    [navigateSub, navigateTop]
  );

  const systemFeatures: WeddingSearchItem[] = useMemo(
    () => [
      ...weddingFeatures,
      ...WEDDING_SETTINGS_LINKS.map((item) => ({
        id: `tool-settings-${item.id}`,
        category: 'System & Settings' as const,
        title: item.title,
        badge: 'Settings',
        subtitle: item.subtitle,
        icon: item.icon,
        iconContainerClass:
          'bg-slate-100/80 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60',
        tags: item.tags,
        action: () => {
          onClose();
          onOpenSettings?.(item.id);
        },
      })),
      {
        id: 'tool-action-profile',
        category: 'System & Settings',
        title: 'Agency & Planner Profile',
        subtitle: 'Inspect planner session identity & agency details',
        icon: <User className="w-4 h-4 text-slate-600 dark:text-zinc-300" />,
        iconContainerClass:
          'bg-slate-100/80 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60',
        tags: ['profile', 'planner', 'account'],
        action: () => {
          onClose();
          onOpenProfile?.();
        },
      },
      {
        id: 'tool-action-workspace-hub',
        category: 'System & Settings',
        title: 'Open Navigation Drawer',
        subtitle: 'Show all Event Planner operations and communication modules',
        icon: <Settings className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        iconContainerClass:
          'bg-slate-100/80 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60',
        tags: ['workspace', 'menu', 'drawer'],
        action: () => {
          onClose();
          onToggleWorkspace?.();
        },
      },
      {
        id: 'tool-action-dark-mode',
        category: 'System & Settings',
        title: isDarkMode ? 'Switch to Daylight Theme' : 'Switch to Dark Night Theme',
        subtitle: 'Toggle tactile daylight studio and obsidian dark contrast theme',
        icon: isDarkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-indigo-500" />,
        iconContainerClass:
          'bg-amber-50/80 dark:bg-amber-950/50 border border-amber-200/60 dark:border-amber-800/60',
        tags: ['theme', 'dark mode', 'light mode', 'appearance'],
        action: () => {
          onToggleDarkMode?.();
          onClose();
        },
      },
    ],
    [weddingFeatures, onClose, onOpenSettings, onOpenProfile, onToggleWorkspace, onToggleDarkMode, isDarkMode]
  );

  const recommendedItems: WeddingSearchItem[] = useMemo(
    () =>
      weddingFeatures.slice(0, 5).map((item) => ({
        ...item,
        id: `rec-${item.id}`,
        category: 'Recommended Features',
      })),
    [weddingFeatures]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return [...recommendedItems, ...householdItems.slice(0, 2)];
    }
    const matchesQuery = (item: WeddingSearchItem) =>
      item.title.toLowerCase().includes(q) ||
      item.subtitle.toLowerCase().includes(q) ||
      (item.badge && item.badge.toLowerCase().includes(q)) ||
      item.tags?.some((t) => t.toLowerCase().includes(q));

    return [...systemFeatures.filter(matchesQuery), ...ceremonyRoomItems, ...householdItems];
  }, [query, recommendedItems, systemFeatures, ceremonyRoomItems, householdItems]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (filteredItems.length ? (prev + 1) % filteredItems.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filteredItems.length ? (prev - 1 + filteredItems.length) % filteredItems.length : 0
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filteredItems[selectedIndex]) filteredItems[selectedIndex].action();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredItems, selectedIndex, onClose]);

  useEffect(() => {
    if (listRef.current) {
      const activeEl = listRef.current.querySelector('[data-selected="true"]');
      if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  if (!isOpen) return null;

  const categories: {
    name: WeddingSearchItem['category'];
    items: { item: WeddingSearchItem; globalIdx: number }[];
  }[] = [];
  filteredItems.forEach((item, idx) => {
    let group = categories.find((c) => c.name === item.category);
    if (!group) {
      group = { name: item.category, items: [] };
      categories.push(group);
    }
    group.items.push({ item, globalIdx: idx });
  });

  return (
    <TahoeAnchoredPopover
      open={isOpen}
      onClose={onClose}
      anchorEl={anchorEl}
      preferredPlacement="bottom-end"
      width={400}
      maxHeight={520}
      mobileMode="popover"
      showArrow={false}
      closeOnEscape={false}
      zIndex={265}
      ariaLabel="Search Event Planner Studio"
      className="p-3 flex flex-col overflow-hidden"
    >
      <div className="flex items-center justify-between px-1.5 pb-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
          <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
            Search &amp; Navigator
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-400 dark:text-zinc-500">⌘K</span>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
            aria-label="Close search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!hideInternalInput && (
        <div className="relative flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-slate-100/90 dark:bg-white/6 border border-slate-200/70 dark:border-white/10 mb-2 shrink-0 focus-within:bg-white dark:focus-within:bg-white/10 focus-within:border-slate-300 dark:focus-within:border-white/20 transition-colors duration-150">
          <Search className="w-4 h-4 text-slate-400 dark:text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Search wedding tools, families, guests, ceremonies, rooms"
            className="flex-1 bg-transparent text-base md:text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
          />

          {isLoadingRecords && <Loader2 className="w-3.5 h-3.5 text-slate-400 animate-spin shrink-0" />}

          {query && (
            <button
              type="button"
              onClick={() => handleQueryChange('')}
              className="p-0.5 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-slate-200/60 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
              title="Clear search query"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      <div ref={listRef} className="overflow-y-auto space-y-3 flex-1 pr-0.5">
        {filteredItems.length === 0 ? (
          <div className="py-8 text-center text-slate-400 dark:text-slate-500">
            <Search className="w-7 h-7 mx-auto mb-2 text-slate-300 dark:text-slate-600 opacity-60" />
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              No matching features or wedding records
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
              Try searching by family name, guest phone, invite code, Haldi/Sangeet, room, or WhatsApp chats
            </p>
          </div>
        ) : (
          categories.map((group) => (
            <div key={group.name} className="space-y-1">
              <div className="px-2 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                {group.name}
              </div>
              <div className="space-y-0.5">
                {group.items.map(({ item, globalIdx }) => {
                  const isSelected = globalIdx === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-selected={isSelected ? 'true' : 'false'}
                      onMouseEnter={() => setSelectedIndex(globalIdx)}
                      onClick={item.action}
                      className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900/7 dark:bg-white/10'
                          : 'hover:bg-slate-900/4 dark:hover:bg-white/5'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${item.iconContainerClass}`}>
                          {item.icon}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {item.title}
                          </div>
                          {item.subtitle && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {item.subtitle}
                            </p>
                          )}
                        </div>
                      </div>
                      {isSelected ? (
                        <CornerDownLeft className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-300 shrink-0" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="pt-2.5 mt-1.5 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 px-1 select-none shrink-0 font-medium">
        <div className="flex items-center gap-3">
          <span>Arrows to navigate</span>
          <span>Enter to open</span>
        </div>
        <span>Esc to dismiss</span>
      </div>
    </TahoeAnchoredPopover>
  );
};
