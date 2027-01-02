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
    description: 'Confirmed guest headcounts and RSVP momentum',
    iconName: 'Activity',
    squircleBg: 'bg-teal-600 text-white',
  },
  {
    id: 'operations',
    label: 'Hospitality & Ops',
    shortLabel: 'Operations',
    description: 'Rooms, keys, welcome hampers, ceremony schedule, and arrivals',
    iconName: 'Layers',
    squircleBg: 'bg-sky-600 text-white',
  },
  {
    id: 'analytics',
    label: 'Catering & Messaging',
    shortLabel: 'Analytics',
    description: 'Dietary plate splits and WhatsApp delivery health',
    iconName: 'TrendingUp',
    squircleBg: 'bg-indigo-600 text-white',
  },
  {
    id: 'compliance',
    label: 'Inbox & Setup',
    shortLabel: 'Alerts',
    description: 'Unread WhatsApp replies, host sign-off, and guest ID proofs',
    iconName: 'ShieldCheck',
    squircleBg: 'bg-amber-500 text-white',
  },
];

export const WEDDING_ADMIN_ONLY_WIDGET_KEYS = new Set<string>();

export const WEDDING_WIDGET_REGISTRY: Record<string, WidgetDefinition> = {
  wedding_confirmed_guests: {
    id: 'wedding_confirmed_guests',
    title: 'RSVP Overview',
    sublabel: 'Confirmed, pending & declined',
    category: 'pulse',
    vertical: 'wedding_os',
    iconName: 'Users',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'households',
    description: 'Track confirmed, pending, and declined families plus side and geography breakdowns.',
    sizeSummaries: {
      sm: 'Compact donut ring with 3-state breakdown',
      md: 'Split donut view with rich breakdown cards',
      lg: 'Executive strip across Status, Side & Geography',
    },
  },
  wedding_ceremony_pulse: {
    id: 'wedding_ceremony_pulse',
    title: 'Happening Now / Next Ceremony',
    sublabel: 'Clock-driven schedule in venue timezone',
    category: 'operations',
    vertical: 'wedding_os',
    iconName: 'Calendar',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'ceremonies',
    description: 'Highlights what is happening now, today, or next up in the wedding venue timezone.',
    sizeSummaries: {
      sm: 'Spotlight tile with compact upcoming list',
      md: 'Spotlight pane plus scrollable upcoming timeline',
      lg: 'Full-width spotlight and 2-column schedule grid',
    },
  },
  wedding_reply_triage: {
    id: 'wedding_reply_triage',
    title: 'WhatsApp Inbox',
    sublabel: 'Searchable replies & 1-tap pending nudge',
    category: 'compliance',
    vertical: 'wedding_os',
    iconName: 'MessageCircle',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'chats',
    description: 'Search live guest replies and nudge pending non-opted-out families in one tap.',
    sizeSummaries: {
      sm: 'Compact search with 4 live queue counters',
      md: 'Queue counters plus live searchable reply feed',
      lg: 'Full-width inbox with 2-column thread stream',
    },
  },
  wedding_room_readiness: {
    id: 'wedding_room_readiness',
    title: 'Rooms & Hampers',
    sublabel: 'Checked-in, assigned, open & hampers',
    category: 'operations',
    vertical: 'wedding_os',
    iconName: 'Building2',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'rooms',
    description: 'Track checked-in rooms, assigned awaiting key, open rooms, and placed hampers.',
    sizeSummaries: {
      sm: 'Segmented bar with 3 KPIs and Rooms & Keys action',
      md: 'Bar & KPIs left, scrollable room list right',
      lg: 'Full-width readiness bar and 2-column room feed',
    },
  },
  wedding_pickup_batches: {
    id: 'wedding_pickup_batches',
    title: 'Arrivals & Pickups',
    sublabel: 'Real vehicle batches & arrival progress',
    category: 'operations',
    vertical: 'wedding_os',
    iconName: 'Activity',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'pickups',
    description: 'Real arrival and pickup batches across Picked Up and Scheduled pax.',
    sizeSummaries: {
      sm: 'Dual KPIs with compact stacked batch bars',
      md: 'Wide stacked chart left, batch list right',
      lg: 'Full-width chart and 2-column vehicle grid',
    },
  },
  wedding_catering_dietary: {
    id: 'wedding_catering_dietary',
    title: 'Catering & Plates',
    sublabel: 'Confirmed RSVP food & meal counts',
    category: 'analytics',
    vertical: 'wedding_os',
    iconName: 'PieChart',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'ceremonies',
    description: 'Food plate distribution scoped strictly to ceremonies serving food.',
    sizeSummaries: {
      sm: 'Stacked dietary bars with ceremony meal selector',
      md: 'Dietary bars left, per-ceremony plates right',
      lg: 'Full-width bars and 2-column ceremony meal grid',
    },
  },
  wedding_host_approvals: {
    id: 'wedding_host_approvals',
    title: 'Host Approvals',
    sublabel: 'Invite draft, approval & active theme',
    category: 'compliance',
    vertical: 'wedding_os',
    iconName: 'Sparkles',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'theme_design',
    description: 'Monitor Host approval status, Host custom invite drafts, and active invitation theme.',
    sizeSummaries: {
      sm: 'Host approval ratio and gate checklist',
      md: 'Progress panel left, gate cards right',
      lg: 'Summary panel and 3-column gate strip',
    },
  },
  wedding_id_and_tickets_tracker: {
    id: 'wedding_id_and_tickets_tracker',
    title: 'ID Proofs & Tickets',
    sublabel: 'Verified IDs & uploaded travel tickets',
    category: 'compliance',
    vertical: 'wedding_os',
    iconName: 'Ticket',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'households',
    description: 'Track Domestic & NRI Guest ID Proof uploads and mapped flight or train tickets before arrival.',
    sizeSummaries: {
      sm: 'Uploaded ID proofs ratio and ticket count',
      md: 'ID & ticket bars left, checklist right',
      lg: '3-column vault, ticket & compliance strip',
    },
  },
  wedding_whatsapp_delivery_health: {
    id: 'wedding_whatsapp_delivery_health',
    title: 'WhatsApp Health',
    sublabel: '24h sent, queued, failed & opt-outs',
    category: 'analytics',
    vertical: 'wedding_os',
    iconName: 'MessageCircle',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'broadcast',
    description: 'Monitor 24-hour Meta WhatsApp dispatches, scheduled jobs, failed deliveries, and opt-outs.',
    sizeSummaries: {
      sm: 'Sent today, queued 24h, failed & opt-outs',
      md: 'Stat tiles left, delivery details right',
      lg: '4-column messaging funnel & templates strip',
    },
  },
  wedding_guest_issues: {
    id: 'wedding_guest_issues',
    title: 'Guest Issues',
    sublabel: 'Open, in progress, urgent & resolved',
    category: 'compliance',
    vertical: 'wedding_os',
    iconName: 'ShieldCheck',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'issues',
    description: 'Track live room, travel, dietary, medical, and RSVP requests with quick status actions.',
    sizeSummaries: {
      sm: 'Compact card with tabs, count & bar chart',
      md: 'Category chart left, live issue list right',
      lg: 'Full-width chart and 2-column issue feed',
    },
  },
};

/* Exact 9-slot horizontal row-by-row default layout (ALL 10 widgets visible, zero hidden):
   Row 1 (12 cols): [RSVP Overview + Happening Now] Smart Stack (S, 4) · Guest Issues (M, 8)
   Row 2 (12 cols): Arrivals & Pickups (M, 8) · ID Proofs & Tickets (S, 4)
   Row 3 (12 cols): Rooms & Hampers (M, 8) · Catering & Plates (S, 4)
   Row 4 (12 cols): Host Approvals (S, 4) · WhatsApp Inbox (S, 4) · WhatsApp Health (S, 4) */
export const WEDDING_DEFAULT_LAYOUT: UserWidgetConfig[] = [
  { id: 'wedding_confirmed_guests', size: 'sm', stackId: 'stack_rsvp_ceremony', stackOrder: 0 },
  { id: 'wedding_ceremony_pulse', size: 'sm', stackId: 'stack_rsvp_ceremony', stackOrder: 1 },
  { id: 'wedding_guest_issues', size: 'md' },
  { id: 'wedding_pickup_batches', size: 'md' },
  { id: 'wedding_id_and_tickets_tracker', size: 'sm' },
  { id: 'wedding_room_readiness', size: 'md' },
  { id: 'wedding_catering_dietary', size: 'sm' },
  { id: 'wedding_host_approvals', size: 'sm' },
  { id: 'wedding_reply_triage', size: 'sm' },
  { id: 'wedding_whatsapp_delivery_health', size: 'sm' },
];

export const WEDDING_SMART_STACK_PRESETS: SmartStackPreset[] = [
  {
    id: 'wedding_stack_guest_catering',
    title: 'Guest & Catering Pulse',
    subtitle: 'RSVP Overview · Dietary Splits · Guest ID Proofs',
    size: 'md',
    widgetIds: ['wedding_confirmed_guests', 'wedding_catering_dietary', 'wedding_id_and_tickets_tracker'],
  },
  {
    id: 'wedding_stack_hospitality',
    title: 'Rooms & Arrivals',
    subtitle: 'Rooms & Hampers · Today’s Arrivals',
    size: 'md',
    widgetIds: ['wedding_room_readiness', 'wedding_pickup_batches'],
  },
];

export const WEDDING_LAYOUT_PRESETS: DashboardLayoutPreset[] = [
  {
    id: 'wedding_command_center',
    label: 'Event Planner Cockpit',
    description: 'All 10 live Event Planner OS widgets packed cleanly across 4 uniform rows (Default)',
    widgets: WEDDING_DEFAULT_LAYOUT,
  },
  {
    id: 'wedding_arrival_hospitality',
    label: 'Hospitality & Arrivals Focus',
    description: 'Rooms, keys, welcome hampers, ID proofs, arrivals & catering headcount',
    widgets: [
      { id: 'wedding_room_readiness', size: 'md' },
      { id: 'wedding_pickup_batches', size: 'md' },
      { id: 'wedding_id_and_tickets_tracker', size: 'md' },
      { id: 'wedding_catering_dietary', size: 'md' },
      { id: 'wedding_confirmed_guests', size: 'md' },
      { id: 'wedding_ceremony_pulse', size: 'md' },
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
      ? window.localStorage.getItem('tharo_wedding_user_id') || 'default'
      : 'default';

  const storageKey = `tharo_widgets_v4_wedding_os:${weddingUserId}:${resolvedWeddingId || 'default'}`;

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
              const mappedSize: WidgetSize = w.size === 'xl' ? 'lg' : w.size;
              const normalizedSize = def.supportedSizes.includes(mappedSize) ? mappedSize : def.defaultSize;
              return normalizedSize === w.size ? w : { ...w, size: normalizedSize };
            });
          if (valid.length > 0) {
            const auraMigKey = `${storageKey}:migrated_aura_v6`;
            if (!localStorage.getItem(auraMigKey)) {
              const defaults = WEDDING_DEFAULT_LAYOUT.map((w) => ({ ...w }));
              try {
                localStorage.setItem(auraMigKey, '1');
                localStorage.setItem(storageKey, JSON.stringify(defaults));
              } catch { }
              return defaults;
            }
            return valid;
          }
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
      const res = await fetch('/api/widgets/telemetry', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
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

  const reorderRenderUnits = useCallback(
    (sourceUnitId: string, targetUnitId: string) => {
      if (!sourceUnitId || !targetUnitId || sourceUnitId === targetUnitId) return;
      const prev = widgetsRef.current;
      const groups: Array<{ key: string; items: UserWidgetConfig[] }> = [];
      const seenStacks = new Set<string>();
      prev.forEach((w) => {
        if (w.stackId) {
          if (!seenStacks.has(w.stackId)) {
            seenStacks.add(w.stackId);
            groups.push({
              key: w.stackId,
              items: prev
                .filter((x) => x.stackId === w.stackId)
                .sort((a, b) => (a.stackOrder || 0) - (b.stackOrder || 0)),
            });
          }
        } else {
          groups.push({ key: w.id, items: [w] });
        }
      });

      const fromIdx = groups.findIndex((g) => g.key === sourceUnitId);
      const toIdx = groups.findIndex((g) => g.key === targetUnitId);
      if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

      const reordered = [...groups];
      const [moved] = reordered.splice(fromIdx, 1);
      reordered.splice(toIdx, 0, moved);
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
    reorderRenderUnits,
    applySmartStackPreset,
    applyLayoutPreset,
    resetToDefaults,
    refreshTelemetry: fetchTelemetry,
  };
}
