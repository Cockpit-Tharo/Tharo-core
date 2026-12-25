'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Activity,
  Building2,
  Calendar,
  LayoutGrid,
  MessageCircle,
  PieChart,
  ShieldCheck,
  Sparkles,
  Ticket,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  DashboardLayoutPreset,
  SmartStackPreset,
  UserWidgetConfig,
  WidgetCategory,
  WidgetDefinition,
  WidgetSectionMeta,
  WidgetSize,
} from '@/components/widgets/WidgetRegistry';

export const MAX_WEDDING_SMART_STACK_WIDGETS = 4;

export const WEDDING_WIDGET_SECTIONS: WidgetSectionMeta[] = [
  {
    id: 'all',
    label: 'All Widgets',
    shortLabel: 'All',
    description: 'Complete modular widget catalog for Event Planner OS',
    iconName: 'LayoutGrid',
    squircleBg: 'bg-slate-700 text-white',
  },
  {
    id: 'pulse',
    label: 'Daily Pulse',
    shortLabel: 'Pulse',
    description: 'Confirmed guest headcounts, RSVP flow, and live photo feed',
    iconName: 'Activity',
    squircleBg: 'bg-teal-600 text-white',
  },
  {
    id: 'operations',
    label: 'Hospitality & Crew',
    shortLabel: 'Logistics',
    description: 'Room readiness, ceremony schedule, airport shuttles, and Ground Crew passes',
    iconName: 'Layers',
    squircleBg: 'bg-sky-600 text-white',
  },
  {
    id: 'analytics',
    label: 'Catering & Delivery',
    shortLabel: 'Analytics',
    description: 'Dietary plate splits and WhatsApp campaign delivery velocity',
    iconName: 'TrendingUp',
    squircleBg: 'bg-indigo-600 text-white',
  },
  {
    id: 'compliance',
    label: 'Alerts & Readiness',
    shortLabel: 'Alerts',
    description: 'Readiness blockers, guest replies, Host E-Sign, and ID Proofs',
    iconName: 'ShieldCheck',
    squircleBg: 'bg-amber-500 text-white',
  },
];

export const WEDDING_WIDGET_REGISTRY: Record<string, WidgetDefinition> = {
  wedding_confirmed_guests: {
    id: 'wedding_confirmed_guests',
    title: 'Confirmed Guests',
    sublabel: 'Live RSVP & household headcount',
    category: 'pulse',
    vertical: 'wedding_os',
    iconName: 'Users',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'households',
    description: 'Track confirmed family headcounts, pending invites, and declined blessings across the active wedding.',
    sizeSummaries: {
      sm: 'Total confirmed guests and active households count',
      md: 'Confirmed guests paired with RSVP status breakdown',
      lg: 'Full RSVP velocity breakdown with direct Households shortcut',
    },
  },
  wedding_room_readiness: {
    id: 'wedding_room_readiness',
    title: 'Rooms & Visibility',
    sublabel: 'Allotted, hidden draft & published suites',
    category: 'operations',
    vertical: 'wedding_os',
    iconName: 'Building2',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'rooms',
    description: 'Monitor room assignment progress, Hidden from Guests draft counts, and confirmed families awaiting rooms.',
    sizeSummaries: {
      sm: 'Published vs. total rooms and hidden draft count',
      md: 'Visible to Guests ratio with unassigned family alert',
      lg: 'Floor & wing allocation overview with room visibility shortcut',
    },
  },
  wedding_reply_triage: {
    id: 'wedding_reply_triage',
    title: 'WhatsApp Inbox',
    sublabel: 'Inbound voice metadata & text RSVPs',
    category: 'compliance',
    vertical: 'wedding_os',
    iconName: 'MessageCircle',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'chats',
    description: 'Review unreviewed WhatsApp voice-note metadata (zero audio download), text replies, and unlinked numbers.',
    sizeSummaries: {
      sm: 'Pending unreviewed inbound reply count',
      md: 'Audio, text, and unlinked number triage breakdown',
      lg: 'Live WhatsApp inbox summary with 1-click Chats jump',
    },
  },
  wedding_ceremony_pulse: {
    id: 'wedding_ceremony_pulse',
    title: 'Ceremony & Venue Pulse',
    sublabel: 'Schedule state, delays & rain backup',
    category: 'operations',
    vertical: 'wedding_os',
    iconName: 'Calendar',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'live_control',
    description: 'Monitor active and upcoming wedding ceremonies, delay cascade minutes, and indoor rain swap readiness.',
    sizeSummaries: {
      sm: 'Scheduled ceremonies count and active override state',
      md: 'Current ceremony pulse with delay and venue status',
      lg: 'Full ceremony lineup with timings, privacy, and live override shortcut',
    },
  },
  wedding_readiness_radar: {
    id: 'wedding_readiness_radar',
    title: 'Readiness Radar',
    sublabel: 'Pre-event hospitality blockers',
    category: 'compliance',
    vertical: 'wedding_os',
    iconName: 'ShieldCheck',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'lg',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'households',
    description: 'Surface unassigned rooms, missing flight arrivals, Host E-Sign approval, and Host theme requests.',
    sizeSummaries: {
      md: 'Top readiness items requiring immediate planner action',
      lg: 'Complete pre-wedding hospitality audit checklist with drilldowns',
    },
  },
  wedding_catering_dietary: {
    id: 'wedding_catering_dietary',
    title: 'Catering & Dietary Splits',
    sublabel: 'Jain, Vegetarian & age group counts',
    category: 'analytics',
    vertical: 'wedding_os',
    iconName: 'PieChart',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'ceremonies',
    description: 'Real-time catering counts split by Jain, Vegetarian, Kids, and Elder accessibility needs.',
    sizeSummaries: {
      sm: 'Total plates confirmed and Jain meal share',
      md: 'Dietary and age-group count tiles for catering teams',
      lg: 'Ceremony-by-ceremony plate headcount matrix',
    },
  },
  wedding_pickup_batches: {
    id: 'wedding_pickup_batches',
    title: 'Pickups & 72h Crew Passes',
    sublabel: 'Airport shuttles & offline runner desks',
    category: 'operations',
    vertical: 'wedding_os',
    iconName: 'Activity',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'pickups',
    description: 'Track auto-clustered airport/rail shuttle cars and active PIN-protected offline Ground Crew passes.',
    sizeSummaries: {
      sm: 'Active pickup batches and issued crew passes count',
      md: 'Driver dispatch status and active runner desks',
      lg: 'Full airport/rail batch schedule with Crew PWA links',
    },
  },
  wedding_host_approvals: {
    id: 'wedding_host_approvals',
    title: 'Host Sign-Off & Theme',
    sublabel: 'E-Sign proof, invite draft & stationery',
    category: 'compliance',
    vertical: 'wedding_os',
    iconName: 'Sparkles',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'theme_design',
    description: 'Monitor Host Pre-Broadcast E-Sign status, Host custom invite drafts, and active Shaadi theme preset.',
    sizeSummaries: {
      sm: 'Host E-Sign state and active theme name',
      md: 'E-Sign, invite draft, and pending Host design request status',
      lg: 'Complete Host collaboration summary with Theme Studio link',
    },
  },
  wedding_id_and_tickets_tracker: {
    id: 'wedding_id_and_tickets_tracker',
    title: 'Guest ID Proof & Tickets',
    sublabel: 'Aadhaar/passport vault & travel uploads',
    category: 'compliance',
    vertical: 'wedding_os',
    iconName: 'Ticket',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: false,
    targetSubTab: 'households',
    description: 'Track outstation Guest ID Proof verification and mapped flight/rail ticket PDFs before arrival.',
    sizeSummaries: {
      sm: 'Uploaded ID proofs ratio and ticket count',
      md: 'ID verification vs pending outstation guests & tickets',
      lg: 'Household-by-household ID Proof and ticket checklist',
    },
  },
  wedding_ground_crew_roster: {
    id: 'wedding_ground_crew_roster',
    title: 'Ground Crew & Desk Roster',
    sublabel: '72h runner passes & live availability',
    category: 'operations',
    vertical: 'wedding_os',
    iconName: 'Users',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: false,
    targetSubTab: 'pickups',
    description: 'Live status across Airport Runners, Hotel Desks, BTS Uploaders, and waiting airport pickups.',
    sizeSummaries: {
      sm: 'Active 72h crew passes and Free/Busy split',
      md: 'Live availability counts plus waiting airport arrivals',
      lg: 'Active Ground Crew pass roster with role & shift expiry',
    },
  },
  wedding_moments_and_table_qr: {
    id: 'wedding_moments_and_table_qr',
    title: 'Moments & Table QR Feed',
    sublabel: 'Guest photo moderation & archive window',
    category: 'pulse',
    vertical: 'wedding_os',
    iconName: 'Sparkles',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: false,
    targetSubTab: 'retention',
    description: 'Moderation queue for dining Table QR guest uploads, published feed count, and keepsake lock days.',
    sizeSummaries: {
      sm: 'Approved photos and pending moderation badge',
      md: 'Approved, pending review, hidden counts & Table QR state',
      lg: 'Moderation health breakdown with Archive & Retention link',
    },
  },
  wedding_whatsapp_delivery_health: {
    id: 'wedding_whatsapp_delivery_health',
    title: 'WhatsApp Delivery Health',
    sublabel: '24h dispatch velocity, queue & opt-outs',
    category: 'analytics',
    vertical: 'wedding_os',
    iconName: 'MessageCircle',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: false,
    targetSubTab: 'weddings',
    description: 'Monitor 24-hour Meta WhatsApp dispatches, scheduled pipeline jobs, failed deliveries, and opt-outs.',
    sizeSummaries: {
      sm: 'Messages sent in 24h and queued job count',
      md: 'Sent today, queued 24h, failed alerts & DND opt-outs',
      lg: 'Full messaging funnel readiness with approved Meta templates',
    },
  },
};

export const WEDDING_DEFAULT_LAYOUT: UserWidgetConfig[] = [
  { id: 'wedding_confirmed_guests', size: 'sm' },
  { id: 'wedding_room_readiness', size: 'sm' },
  { id: 'wedding_reply_triage', size: 'md' },
  { id: 'wedding_readiness_radar', size: 'lg' },
  { id: 'wedding_ceremony_pulse', size: 'md' },
  { id: 'wedding_catering_dietary', size: 'md' },
  { id: 'wedding_pickup_batches', size: 'md' },
  { id: 'wedding_host_approvals', size: 'md' },
];

export const WEDDING_SMART_STACK_PRESETS: SmartStackPreset[] = [
  {
    id: 'wedding_stack_guest_catering',
    title: 'Guest & Catering Pulse',
    subtitle: 'Confirmed RSVPs · Dietary Splits · Guest ID Proofs',
    size: 'md',
    widgetIds: ['wedding_confirmed_guests', 'wedding_catering_dietary', 'wedding_id_and_tickets_tracker'],
  },
  {
    id: 'wedding_stack_hospitality',
    title: 'Rooms, Arrivals & Crew',
    subtitle: 'Hotel Matrix · Airport Shuttles · Ground Crew Roster',
    size: 'md',
    widgetIds: ['wedding_room_readiness', 'wedding_pickup_batches', 'wedding_ground_crew_roster'],
  },
  {
    id: 'wedding_stack_comms_moments',
    title: 'WhatsApp, Triage & Moments',
    subtitle: 'Reply Triage · Delivery Health · Table QR Feed',
    size: 'md',
    widgetIds: ['wedding_reply_triage', 'wedding_whatsapp_delivery_health', 'wedding_moments_and_table_qr'],
  },
];

export const WEDDING_LAYOUT_PRESETS: DashboardLayoutPreset[] = [
  {
    id: 'wedding_command_center',
    label: 'Wedding Command Center',
    description: 'Balanced 4×4 operational Bento covering RSVPs, rooms, triage & ceremonies (Default)',
    widgets: WEDDING_DEFAULT_LAYOUT,
  },
  {
    id: 'wedding_arrival_hospitality',
    label: 'Arrival & Hospitality Desk',
    description: 'Hotel allocation, Guest ID Proofs, airport pickups & 72h Ground Crew desks',
    widgets: [
      { id: 'wedding_room_readiness', size: 'sm' },
      { id: 'wedding_id_and_tickets_tracker', size: 'sm' },
      { id: 'wedding_pickup_batches', size: 'md' },
      { id: 'wedding_readiness_radar', size: 'lg' },
      { id: 'wedding_ground_crew_roster', size: 'md' },
      { id: 'wedding_catering_dietary', size: 'md' },
      { id: 'wedding_confirmed_guests', size: 'md' },
      { id: 'wedding_host_approvals', size: 'md' },
    ],
  },
  {
    id: 'wedding_live_event_day',
    label: 'Live Event Day Focus',
    description: 'Run-of-show pulse, WhatsApp health, reply triage & live Table QR moderation',
    widgets: [
      { id: 'wedding_ceremony_pulse', size: 'sm' },
      { id: 'wedding_reply_triage', size: 'sm' },
      { id: 'wedding_whatsapp_delivery_health', size: 'md' },
      { id: 'wedding_readiness_radar', size: 'lg' },
      { id: 'wedding_moments_and_table_qr', size: 'md' },
      { id: 'wedding_catering_dietary', size: 'md' },
      { id: 'wedding_pickup_batches', size: 'md' },
      { id: 'wedding_ground_crew_roster', size: 'md' },
    ],
  },
];

const WEDDING_WIDGET_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutGrid,
  Layers: Building2,
  TrendingUp,
  Users,
  Building2,
  MessageCircle,
  Calendar,
  ShieldCheck,
  PieChart,
  Sparkles,
  Ticket,
  Activity,
};

export function renderWeddingWidgetIcon(name: string, className = 'w-4 h-4'): React.ReactNode {
  const Icon = WEDDING_WIDGET_ICON_MAP[name] ?? Activity;
  return React.createElement(Icon, { className });
}

export function getWeddingCategoryBadgeClass(category: WidgetCategory): string {
  switch (category) {
    case 'pulse':
      return 'bg-teal-600 text-white';
    case 'operations':
      return 'bg-sky-600 text-white';
    case 'financials':
      return 'bg-emerald-600 text-white';
    case 'analytics':
      return 'bg-indigo-600 text-white';
    case 'compliance':
      return 'bg-amber-500 text-white';
  }
}

function resolveCompatibleStackSize(widgetIds: string[], preferredSize: WidgetSize): WidgetSize {
  const defs = widgetIds.map((id) => WEDDING_WIDGET_REGISTRY[id]).filter(Boolean);
  if (defs.length === 0) return preferredSize;
  if (defs.every((d) => d.supportedSizes.includes(preferredSize))) {
    return preferredSize;
  }
  const preferenceOrder: WidgetSize[] = ['lg', 'md', 'sm', 'xl'];
  return preferenceOrder.find((sz) => defs.every((d) => d.supportedSizes.includes(sz))) || preferredSize;
}

export function useWeddingWidgets({
  weddingId,
  timeScope = 'event',
  skipTelemetryFetch = false,
}: {
  weddingId?: string;
  timeScope?: string;
  skipTelemetryFetch?: boolean;
}) {
  const [liveWeddingId, setLiveWeddingId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.localStorage.getItem('tharo_wedding_active_id') || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncActiveWedding = () => {
      try {
        setLiveWeddingId(window.localStorage.getItem('tharo_wedding_active_id') || '');
      } catch {
        setLiveWeddingId('');
      }
    };
    syncActiveWedding();
    window.addEventListener('tharo:wedding-active-changed', syncActiveWedding);
    return () => window.removeEventListener('tharo:wedding-active-changed', syncActiveWedding);
  }, []);

  const resolvedWeddingId = weddingId || liveWeddingId || '';
  const weddingUserId =
    typeof window !== 'undefined'
      ? window.localStorage.getItem('tharo_user_id') || 'default'
      : 'default';

  const storageKey = `tharo_widgets_v3_wedding_os:${weddingUserId}:${resolvedWeddingId || 'default'}`;

  const [widgets, setWidgets] = useState<UserWidgetConfig[]>([]);
  const [telemetry, setTelemetry] = useState<Record<string, unknown>>({});
  const [isLoading, setIsLoading] = useState<boolean>(!skipTelemetryFetch);
  const [isInitialized, setIsInitialized] = useState<boolean>(false);
  const isInternalUpdateRef = useRef(false);
  const widgetsRef = useRef<UserWidgetConfig[]>([]);

  useEffect(() => {
    widgetsRef.current = widgets;
  }, [widgets]);

  const verticalWidgetIds = useMemo(() => Object.keys(WEDDING_WIDGET_REGISTRY), []);

  const loadWidgetsFromStorage = useCallback((): UserWidgetConfig[] => {
    try {
      if (typeof window !== 'undefined') {
        const stored = localStorage.getItem(storageKey);
        if (stored) {
          const parsed: UserWidgetConfig[] = JSON.parse(stored);
          const valid = parsed
            .filter((w) => !!WEDDING_WIDGET_REGISTRY[w.id])
            .map((w) => {
              const def = WEDDING_WIDGET_REGISTRY[w.id];
              const normalizedSize = def.supportedSizes.includes(w.size) ? w.size : def.defaultSize;
              return normalizedSize === w.size ? w : { ...w, size: normalizedSize };
            });
          if (valid.length > 0) return valid;
        }
      }
    } catch {
      // Fallback cleanly to defaults
    }
    return WEDDING_DEFAULT_LAYOUT.map((w) => ({ ...w }));
  }, [storageKey]);

  useEffect(() => {
    void Promise.resolve().then(() => {
      const initial = loadWidgetsFromStorage();
      widgetsRef.current = initial;
      setWidgets(initial);
      setIsInitialized(true);
    });
  }, [loadWidgetsFromStorage]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleWidgetsUpdated = (e: Event) => {
      if (isInternalUpdateRef.current) return;
      const customEvent = e as CustomEvent<{ vertical?: string }>;
      if (!customEvent.detail || customEvent.detail.vertical === 'wedding_os') {
        const fresh = loadWidgetsFromStorage();
        queueMicrotask(() => {
          widgetsRef.current = fresh;
          setWidgets(fresh);
        });
      }
    };
    window.addEventListener('tharo:widgets-updated', handleWidgetsUpdated);
    window.addEventListener('storage', handleWidgetsUpdated);
    return () => {
      window.removeEventListener('tharo:widgets-updated', handleWidgetsUpdated);
      window.removeEventListener('storage', handleWidgetsUpdated);
    };
  }, [loadWidgetsFromStorage]);

  const persistAndBroadcast = useCallback(
    (newWidgets: UserWidgetConfig[]) => {
      widgetsRef.current = newWidgets;
      setWidgets(newWidgets);
      try {
        if (typeof window !== 'undefined') {
          isInternalUpdateRef.current = true;
          localStorage.setItem(storageKey, JSON.stringify(newWidgets));
          queueMicrotask(() => {
            window.dispatchEvent(
              new CustomEvent('tharo:widgets-updated', { detail: { vertical: 'wedding_os' } })
            );
            setTimeout(() => {
              isInternalUpdateRef.current = false;
            }, 50);
          });
        }
      } catch {
        isInternalUpdateRef.current = false;
      }
    },
    [storageKey]
  );

  const fetchTelemetry = useCallback(async () => {
    if (skipTelemetryFetch || !verticalWidgetIds.length) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('tharo_jwt_token') : null;
      const tenantId = typeof window !== 'undefined' ? localStorage.getItem('tharo_tenant_id') : null;
      const res = await fetch('/api/widgets/telemetry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(tenantId ? { 'x-tenant-id': tenantId } : {}),
        },
        body: JSON.stringify({
          vertical: 'wedding_os',
          ...(resolvedWeddingId ? { weddingId: resolvedWeddingId } : {}),
          widgetIds: verticalWidgetIds,
          timeScope,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.data) setTelemetry(json.data);
      }
    } catch {
      // Ignore background telemetry polling errors
    } finally {
      setIsLoading(false);
    }
  }, [skipTelemetryFetch, resolvedWeddingId, verticalWidgetIds, timeScope]);

  useEffect(() => {
    if (isInitialized && !skipTelemetryFetch) {
      void Promise.resolve().then(() => fetchTelemetry());
    }
  }, [isInitialized, skipTelemetryFetch, fetchTelemetry, timeScope]);

  const addWidget = useCallback(
    (widgetId: string, size?: WidgetSize) => {
      const def = WEDDING_WIDGET_REGISTRY[widgetId];
      if (!def) return;
      const prev = widgetsRef.current;
      if (prev.some((w) => w.id === widgetId)) return;
      persistAndBroadcast([...prev, { id: widgetId, size: size || def.defaultSize }]);
    },
    [persistAndBroadcast]
  );

  const removeWidget = useCallback(
    (widgetId: string) => {
      const prev = widgetsRef.current;
      const target = prev.find((w) => w.id === widgetId);
      const filtered = prev.filter((w) => w.id !== widgetId);
      let updated = filtered;
      if (target?.stackId) {
        const remainingInStack = filtered.filter((w) => w.stackId === target.stackId);
        if (remainingInStack.length === 1) {
          updated = filtered.map((w) =>
            w.stackId === target.stackId ? { ...w, stackId: undefined, stackOrder: undefined } : w
          );
        }
      }
      persistAndBroadcast(updated);
    },
    [persistAndBroadcast]
  );

  const setWidgetSize = useCallback(
    (widgetId: string, newSize: WidgetSize) => {
      const prev = widgetsRef.current;
      const targetStackId = prev.find((item) => item.id === widgetId)?.stackId;
      const updated = prev.map((w) => {
        if (w.id === widgetId) return { ...w, size: newSize };
        if (targetStackId && w.stackId === targetStackId) return { ...w, size: newSize };
        return w;
      });
      persistAndBroadcast(updated);
    },
    [persistAndBroadcast]
  );

  const addToStack = useCallback(
    (sourceWidgetId: string, targetWidgetId: string) => {
      if (sourceWidgetId === targetWidgetId) return;
      const prev = widgetsRef.current;
      const source = prev.find((w) => w.id === sourceWidgetId);
      const target = prev.find((w) => w.id === targetWidgetId);
      if (!source || !target) return;
      if (source.stackId && source.stackId === target.stackId) return;

      const targetStackId = target.stackId || `stack_${Date.now()}`;
      const existingTargetItems = target.stackId
        ? prev.filter((w) => w.stackId === target.stackId)
        : [target];

      if (existingTargetItems.length >= MAX_WEDDING_SMART_STACK_WIDGETS) return;

      const oldSourceStackId = source.stackId;
      const memberIds = Array.from(new Set([...existingTargetItems.map((i) => i.id), sourceWidgetId]));
      const commonSize = resolveCompatibleStackSize(memberIds, target.size);
      const nextOrder =
        existingTargetItems.reduce((mx, item) => Math.max(mx, item.stackOrder ?? 0), -1) + 1;

      let updated = prev.map((w) => {
        if (w.id === targetWidgetId) {
          return { ...w, stackId: targetStackId, stackOrder: w.stackOrder ?? 0, size: commonSize };
        }
        if (existingTargetItems.some((item) => item.id === w.id)) {
          return { ...w, stackId: targetStackId, size: commonSize };
        }
        if (w.id === sourceWidgetId) {
          return { ...w, stackId: targetStackId, stackOrder: nextOrder, size: commonSize };
        }
        return w;
      });

      if (oldSourceStackId) {
        const remainingOld = updated.filter((w) => w.stackId === oldSourceStackId);
        if (remainingOld.length === 1) {
          updated = updated.map((w) =>
            w.stackId === oldSourceStackId ? { ...w, stackId: undefined, stackOrder: undefined } : w
          );
        }
      }

      persistAndBroadcast(updated);
    },
    [persistAndBroadcast]
  );

  const removeFromStack = useCallback(
    (widgetId: string) => {
      const prev = widgetsRef.current;
      const target = prev.find((w) => w.id === widgetId);
      if (!target || !target.stackId) return;
      const stackId = target.stackId;
      const filtered = prev.map((w) =>
        w.id === widgetId ? { ...w, stackId: undefined, stackOrder: undefined } : w
      );
      const remaining = filtered.filter((w) => w.stackId === stackId);
      const updated =
        remaining.length === 1
          ? filtered.map((w) =>
              w.stackId === stackId ? { ...w, stackId: undefined, stackOrder: undefined } : w
            )
          : filtered;
      persistAndBroadcast(updated);
    },
    [persistAndBroadcast]
  );

  const resetToDefaults = useCallback(() => {
    persistAndBroadcast(WEDDING_DEFAULT_LAYOUT.map((w) => ({ ...w })));
  }, [persistAndBroadcast]);

  const moveRenderUnit = useCallback(
    (unitId: string, direction: 'up' | 'down') => {
      const prev = widgetsRef.current;
      const groups: Array<{ key: string; items: UserWidgetConfig[] }> = [];
      const seenStacks = new Set<string>();
      prev.forEach((w) => {
        if (w.stackId) {
          if (!seenStacks.has(w.stackId)) {
            seenStacks.add(w.stackId);
            groups.push({ key: w.stackId, items: prev.filter((x) => x.stackId === w.stackId) });
          }
        } else {
          groups.push({ key: w.id, items: [w] });
        }
      });

      const idx = groups.findIndex((g) => g.key === unitId);
      if (idx === -1) return;
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= groups.length) return;

      const reordered = [...groups];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(swapIdx, 0, moved);
      persistAndBroadcast(reordered.flatMap((g) => g.items));
    },
    [persistAndBroadcast]
  );

  const applySmartStackPreset = useCallback(
    (widgetIds: string[], preferredSize: WidgetSize = 'md') => {
      const validIds = widgetIds
        .filter((id) => Boolean(WEDDING_WIDGET_REGISTRY[id]))
        .slice(0, MAX_WEDDING_SMART_STACK_WIDGETS);
      if (validIds.length < 2) return;

      const commonSize = resolveCompatibleStackSize(validIds, preferredSize);
      const newStackId = `stack_preset_${Date.now()}`;
      const idSet = new Set(validIds);

      const remaining = widgetsRef.current.filter((w) => !idSet.has(w.id));
      const stackCounts = new Map<string, number>();
      remaining.forEach((w) => {
        if (w.stackId) stackCounts.set(w.stackId, (stackCounts.get(w.stackId) || 0) + 1);
      });
      const cleanedRemaining = remaining.map((w) =>
        w.stackId && (stackCounts.get(w.stackId) || 0) < 2
          ? { ...w, stackId: undefined, stackOrder: undefined }
          : w
      );

      const stackedMembers: UserWidgetConfig[] = validIds.map((id, idx) => ({
        id,
        size: commonSize,
        stackId: newStackId,
        stackOrder: idx,
      }));

      persistAndBroadcast([...stackedMembers, ...cleanedRemaining]);
    },
    [persistAndBroadcast]
  );

  const applyLayoutPreset = useCallback(
    (configs: UserWidgetConfig[]) => {
      const valid = configs
        .filter((c) => Boolean(WEDDING_WIDGET_REGISTRY[c.id]))
        .map((c) => {
          const def = WEDDING_WIDGET_REGISTRY[c.id];
          return {
            ...c,
            size: def.supportedSizes.includes(c.size) ? c.size : def.defaultSize,
          };
        });
      if (valid.length > 0) persistAndBroadcast(valid);
    },
    [persistAndBroadcast]
  );

  const renderUnits = useMemo(() => {
    const units: Array<{
      type: 'single' | 'stack';
      id: string;
      size: WidgetSize;
      items: UserWidgetConfig[];
    }> = [];
    const processedStackIds = new Set<string>();
    widgets.forEach((w) => {
      if (w.stackId) {
        if (!processedStackIds.has(w.stackId)) {
          processedStackIds.add(w.stackId);
          const stackItems = widgets
            .filter((item) => item.stackId === w.stackId)
            .sort((a, b) => (a.stackOrder || 0) - (b.stackOrder || 0))
            .slice(0, MAX_WEDDING_SMART_STACK_WIDGETS);
          units.push({ type: 'stack', id: w.stackId, size: w.size, items: stackItems });
        }
      } else {
        units.push({ type: 'single', id: w.id, size: w.size, items: [w] });
      }
    });
    return units;
  }, [widgets]);

  return {
    widgets,
    renderUnits,
    telemetry,
    isLoading: skipTelemetryFetch ? false : isLoading,
    isInitialized,
    activeWidgetsCount: widgets.length,
    addWidget,
    removeWidget,
    setWidgetSize,
    addToStack,
    removeFromStack,
    moveRenderUnit,
    applySmartStackPreset,
    applyLayoutPreset,
    resetToDefaults,
    refreshTelemetry: fetchTelemetry,
  };
}
