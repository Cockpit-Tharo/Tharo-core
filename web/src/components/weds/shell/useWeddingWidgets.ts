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

export const WEDDING_ADMIN_ONLY_WIDGET_KEYS = new Set<string>(['wedding_whatsapp_delivery_health']);

export const WEDDING_WIDGET_REGISTRY: Record<string, WidgetDefinition> = {
  wedding_confirmed_guests: {
    id: 'wedding_confirmed_guests',
    title: 'RSVP Overview',
    sublabel: 'Attending, maybe, pending & declined',
    category: 'pulse',
    vertical: 'wedding_os',
    iconName: 'Users',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'households',
    description: 'Track attending, maybe, pending, and declined families plus total confirmed headcount.',
    sizeSummaries: {
      sm: 'Confirmed headcount and RSVP progress ring',
      md: '4-status RSVP donut across families and headcount',
      lg: 'Full RSVP breakdown with direct Households shortcut',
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
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'ceremonies',
    description: 'Highlights what is happening now, today, or next up in the wedding venue timezone.',
    sizeSummaries: {
      sm: 'Current or next ceremony title and local time',
      md: 'Chronological ceremony timeline with live/delay tags',
      lg: 'Full lineup with venues, timing, and Ceremonies shortcut',
    },
  },
  wedding_reply_triage: {
    id: 'wedding_reply_triage',
    title: 'Pending Replies & WhatsApp Inbox',
    sublabel: 'Unread replies & 1-tap pending nudge',
    category: 'compliance',
    vertical: 'wedding_os',
    iconName: 'MessageCircle',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'chats',
    description: 'Preview top unread guest replies and nudge pending non-opted-out families in one tap.',
    sizeSummaries: {
      sm: 'Top unread replies count and inbox jump',
      md: 'Top-2 unread replies with Nudge Pending Families CTA',
      lg: 'Full WhatsApp inbox preview with quick Broadcast nudge',
    },
  },
  wedding_room_readiness: {
    id: 'wedding_room_readiness',
    title: 'Rooms, Check-In & Hampers',
    sublabel: 'Allotted, needs-room, keys & hampers',
    category: 'operations',
    vertical: 'wedding_os',
    iconName: 'Building2',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'rooms',
    description: 'Track allotted rooms, Domestic & NRI families needing rooms, handed-over keys, and delivered hampers.',
    sizeSummaries: {
      sm: 'Allotted ratio, keys handed over, and hampers placed',
      md: 'Concentric room readiness rings with key & hamper counts',
      lg: 'Complete room, check-in, and welcome hamper overview',
    },
  },
  wedding_pickup_batches: {
    id: 'wedding_pickup_batches',
    title: "Today's Arrivals & Pickups",
    sublabel: 'Picked up, assigned, awaiting & pending',
    category: 'operations',
    vertical: 'wedding_os',
    iconName: 'Activity',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'pickups',
    description: 'Chronological arrivals breakdown across Picked Up, Driver Assigned, Awaiting Driver, and Details Pending.',
    sizeSummaries: {
      sm: 'Upcoming arrival and pickup dispatch count',
      md: 'Mutually exclusive arrival statuses with shuttle progress',
      lg: 'Full arrivals schedule with Pickups & Vehicles shortcut',
    },
  },
  wedding_catering_dietary: {
    id: 'wedding_catering_dietary',
    title: 'Catering & Dietary Headcount',
    sublabel: 'Confirmed RSVP food & drink plates',
    category: 'analytics',
    vertical: 'wedding_os',
    iconName: 'PieChart',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'ceremonies',
    description: 'Proportional meal and drink counts for the next or selected ceremony synced to dietary configuration.',
    sizeSummaries: {
      sm: 'Confirmed plates with proportional dietary bar',
      md: 'Dynamic food and drink plate distribution',
      lg: 'Detailed dietary matrix with Ceremonies shortcut',
    },
  },
  wedding_host_approvals: {
    id: 'wedding_host_approvals',
    title: 'Host Sign-Off & Theme',
    sublabel: 'Invite draft, approval & active theme',
    category: 'compliance',
    vertical: 'wedding_os',
    iconName: 'Sparkles',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: false,
    targetSubTab: 'theme_design',
    description: 'Monitor Host approval status, Host custom invite drafts, and active invitation theme.',
    sizeSummaries: {
      sm: 'Host approval state and active theme name',
      md: 'Approval, invite draft, and theme request status',
      lg: 'Complete Host collaboration summary with Theme Studio link',
    },
  },
  wedding_id_and_tickets_tracker: {
    id: 'wedding_id_and_tickets_tracker',
    title: 'Guest ID Proof & Tickets',
    sublabel: 'Verified IDs & uploaded travel tickets',
    category: 'compliance',
    vertical: 'wedding_os',
    iconName: 'Ticket',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: false,
    targetSubTab: 'households',
    description: 'Track Domestic & NRI Guest ID Proof uploads and mapped flight or train tickets before arrival.',
    sizeSummaries: {
      sm: 'Uploaded ID proofs ratio and ticket count',
      md: 'ID verification vs pending Domestic & NRI guests & tickets',
      lg: 'Household ID Proof and ticket checklist',
    },
  },
  wedding_whatsapp_delivery_health: {
    id: 'wedding_whatsapp_delivery_health',
    title: 'WhatsApp Delivery Health',
    sublabel: '24h sent, queued, failed & opt-outs',
    category: 'analytics',
    vertical: 'wedding_os',
    iconName: 'MessageCircle',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'broadcast',
    description: 'Monitor 24-hour Meta WhatsApp dispatches, scheduled jobs, failed deliveries, and opt-outs.',
    sizeSummaries: {
      sm: 'Messages sent in 24h and queued job count',
      md: 'Sent today, queued 24h, failed alerts & opt-outs',
      lg: 'Full messaging funnel readiness with approved templates',
    },
  },
  wedding_guest_issues: {
    id: 'wedding_guest_issues',
    title: 'Guest Issues',
    sublabel: 'Open, in progress, urgent & resolved',
    category: 'compliance',
    vertical: 'wedding_os',
    iconName: 'ShieldCheck',
    supportedSizes: ['sm', 'md', 'lg', 'xl'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'issues',
    description: 'Track live room, travel, dietary, medical, and RSVP requests with quick status actions.',
    sizeSummaries: {
      sm: 'Live open count, urgent dot & 3-segment status bar',
      md: 'All / Open / Urgent filter + top 2 priority issues',
      lg: 'Category mini-bars, top 4 issues & hover quick-actions',
      xl: '2-column command view with status ring & scrollable feed',
    },
  },
};

export const WEDDING_DEFAULT_LAYOUT: UserWidgetConfig[] = [
  { id: 'wedding_confirmed_guests', size: 'md' },
  { id: 'wedding_ceremony_pulse', size: 'md' },
  { id: 'wedding_reply_triage', size: 'md' },
  { id: 'wedding_room_readiness', size: 'md' },
  { id: 'wedding_pickup_batches', size: 'md' },
  { id: 'wedding_catering_dietary', size: 'md' },
  { id: 'wedding_guest_issues', size: 'md' },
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
    description: '6 high-signal live widgets: RSVP, Ceremony, Inbox, Rooms/Hampers, Arrivals & Catering (Default)',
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
              const normalizedSize = def.supportedSizes.includes(w.size) ? w.size : def.defaultSize;
              return normalizedSize === w.size ? w : { ...w, size: normalizedSize };
            });
          if (valid.length > 0) {
            const migKey = `${storageKey}:migrated_issues_v1`;
            if (!valid.some((w) => w.id === 'wedding_guest_issues') && !localStorage.getItem(migKey)) {
              const migrated = [...valid, { id: 'wedding_guest_issues', size: 'md' as WidgetSize }];
              try {
                localStorage.setItem(migKey, '1');
                localStorage.setItem(storageKey, JSON.stringify(migrated));
              } catch {}
              return migrated;
            }
            if (!localStorage.getItem(migKey)) {
              try {
                localStorage.setItem(migKey, '1');
              } catch {}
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
