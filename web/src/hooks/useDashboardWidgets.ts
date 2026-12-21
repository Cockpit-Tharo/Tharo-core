'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { IndustryVerticalId } from '@/config/verticals/types';
import { apiClient } from '@/lib/api';
import {
  WIDGET_REGISTRY,
  UserWidgetConfig,
  WidgetSize,
  getDefaultWidgetsForVertical
} from '@/components/widgets/WidgetRegistry';

export const MAX_SMART_STACK_WIDGETS = 4;

interface UseDashboardWidgetsProps {
  vertical: IndustryVerticalId;
  isSuperAdmin?: boolean;
  branchId?: string;
  weddingId?: string;
  isMultiBranch?: boolean;
  timeScope?: string;
  skipTelemetryFetch?: boolean;
}

function resolveCompatibleStackSize(
  widgetIds: string[],
  preferredSize: WidgetSize
): WidgetSize {
  const defs = widgetIds.map((id) => WIDGET_REGISTRY[id]).filter(Boolean);
  if (defs.length === 0) return preferredSize;
  if (defs.every((d) => d.supportedSizes.includes(preferredSize))) {
    return preferredSize;
  }
  const preferenceOrder: WidgetSize[] = ['lg', 'md', 'sm', 'xl'];
  const common = preferenceOrder.find((sz) => defs.every((d) => d.supportedSizes.includes(sz)));
  return common || preferredSize;
}

export function useDashboardWidgets({
  vertical,
  isSuperAdmin = false,
  branchId,
  weddingId,
  timeScope = 'week',
  skipTelemetryFetch = false
}: UseDashboardWidgetsProps) {
  const [liveWeddingId, setLiveWeddingId] = useState<string>(() => {
    if (vertical !== 'wedding_os' || typeof window === 'undefined') return '';
    return window.localStorage.getItem('tharo_wedding_active_id') || '';
  });

  useEffect(() => {
    if (vertical !== 'wedding_os' || typeof window === 'undefined') return;
    const syncActiveWedding = () => {
      setLiveWeddingId(window.localStorage.getItem('tharo_wedding_active_id') || '');
    };
    syncActiveWedding();
    window.addEventListener('tharo:wedding-active-changed', syncActiveWedding);
    return () => window.removeEventListener('tharo:wedding-active-changed', syncActiveWedding);
  }, [vertical]);

  const resolvedWeddingId = vertical === 'wedding_os' ? (weddingId || liveWeddingId || '') : undefined;
  const weddingUserId =
    vertical === 'wedding_os' && typeof window !== 'undefined'
      ? window.localStorage.getItem('tharo_user_id') || 'default'
      : '';
  const storageKey =
    vertical === 'salon'
      ? 'tharo_widgets_v7_salon'
      : vertical === 'wedding_os'
      ? `tharo_widgets_v3_wedding_os:${weddingUserId}:${resolvedWeddingId || 'default'}`
      : `tharo_widgets_v3_${vertical}`;

  const [widgets, setWidgets] = useState<UserWidgetConfig[]>([]);
  const [telemetry, setTelemetry] = useState<Record<string, unknown>>({});
  const [isLoading, setIsLoading] = useState<boolean>(!skipTelemetryFetch);
  const [isInitialized, setIsInitialized] = useState<boolean>(false);
  const isInternalUpdateRef = useRef(false);
  const widgetsRef = useRef<UserWidgetConfig[]>([]);

  useEffect(() => {
    widgetsRef.current = widgets;
  }, [widgets]);

  const verticalWidgetIds = useMemo(
    () =>
      Object.values(WIDGET_REGISTRY)
        .filter((w) => w.vertical === vertical)
        .map((w) => w.id),
    [vertical]
  );

  // 1. Helper to load layout from localStorage or fall back to defaults
  const loadWidgetsFromStorage = useCallback(() => {
    try {
      if (typeof window !== 'undefined') {
        const stored = localStorage.getItem(storageKey);
        if (stored) {
          const parsed: UserWidgetConfig[] = JSON.parse(stored);
          const valid = parsed
            .filter((w) => !!WIDGET_REGISTRY[w.id] && WIDGET_REGISTRY[w.id].vertical === vertical)
            .map((w) => {
              const def = WIDGET_REGISTRY[w.id];
              const normalizedSize = def.supportedSizes.includes(w.size) ? w.size : def.defaultSize;
              return normalizedSize === w.size ? w : { ...w, size: normalizedSize };
            });
          if (valid.length > 0) {
            return valid;
          }
        }
      }
    } catch (e) {
      console.warn('[useDashboardWidgets] Failed to read from localStorage:', e);
    }
    return getDefaultWidgetsForVertical(vertical, isSuperAdmin);
  }, [vertical, isSuperAdmin, storageKey]);

  // Initial load
  useEffect(() => {
    void Promise.resolve().then(() => {
      const initial = loadWidgetsFromStorage();
      widgetsRef.current = initial;
      setWidgets(initial);
      setIsInitialized(true);
    });
  }, [loadWidgetsFromStorage]);

  // Listen to cross-component widget update events (synchronizes modal HUD and visible dashboard simultaneously)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleWidgetsUpdated = (e: Event) => {
      if (isInternalUpdateRef.current) return;
      const customEvent = e as CustomEvent<{ vertical: IndustryVerticalId }>;
      if (!customEvent.detail || customEvent.detail.vertical === vertical) {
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
  }, [vertical, loadWidgetsFromStorage]);

  // Helper to persist and broadcast changes cleanly outside any React state updater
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
              new CustomEvent('tharo:widgets-updated', { detail: { vertical } })
            );
            setTimeout(() => {
              isInternalUpdateRef.current = false;
            }, 50);
          });
        }
      } catch (e) {
        isInternalUpdateRef.current = false;
        console.warn('[useDashboardWidgets] Failed to save/broadcast:', e);
      }
    },
    [storageKey, vertical]
  );

  // 2. Batch Telemetry Fetcher (loads live MongoDB telemetry for Salon so Gallery & Grid match 1:1 across no_data/medium/large)
  const fetchTelemetry = useCallback(async () => {
    if (!verticalWidgetIds.length) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      if (vertical === 'salon') {
        const params = new URLSearchParams();
        params.set('timeScope', timeScope);
        if (branchId) params.set('branchId', branchId);
        const res = await apiClient<{ success?: boolean; telemetry?: Record<string, unknown> }>(
          `/api/salon/widgets-telemetry?${params.toString()}`
        );
        if (res?.success && res.telemetry) {
          setTelemetry(res.telemetry);
        }
        return;
      }

      const token = typeof window !== 'undefined' ? localStorage.getItem('tharo_jwt_token') : null;
      const tenantId = typeof window !== 'undefined' ? localStorage.getItem('tharo_tenant_id') : null;
      const res = await fetch('/api/widgets/telemetry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(tenantId ? { 'x-tenant-id': tenantId } : {})
        },
        body: JSON.stringify({
          vertical,
          branchId,
          ...(resolvedWeddingId ? { weddingId: resolvedWeddingId } : {}),
          isSuperAdmin,
          widgetIds: verticalWidgetIds,
          timeScope
        })
      });

      if (res.ok) {
        const json = await res.json();
        if (json.data) {
          setTelemetry(json.data);
        }
      }
    } catch (err) {
      console.warn('[useDashboardWidgets] Telemetry fetch error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [vertical, branchId, resolvedWeddingId, isSuperAdmin, verticalWidgetIds, timeScope]);

  // Fetch telemetry on init or when timeScope / widgets change (skipped when parent supplies liveData)
  useEffect(() => {
    if (isInitialized && !skipTelemetryFetch) {
      void Promise.resolve().then(() => fetchTelemetry());
    }
  }, [isInitialized, skipTelemetryFetch, fetchTelemetry, timeScope]);

  // Keep Gallery telemetry synced immediately when Salon data, inventory, or demo presets change
  useEffect(() => {
    if (typeof window === 'undefined' || !isInitialized || skipTelemetryFetch || vertical !== 'salon') {
      return;
    }
    const handleRefresh = () => {
      void fetchTelemetry();
    };
    window.addEventListener('salon-data-updated', handleRefresh);
    window.addEventListener('salon-inventory-updated', handleRefresh);
    window.addEventListener('tharo:branch_changed', handleRefresh);
    return () => {
      window.removeEventListener('salon-data-updated', handleRefresh);
      window.removeEventListener('salon-inventory-updated', handleRefresh);
      window.removeEventListener('tharo:branch_changed', handleRefresh);
    };
  }, [isInitialized, skipTelemetryFetch, vertical, fetchTelemetry]);

  // 30-Second Heartbeat Refresh (paused automatically when tab is hidden or parent manages liveData)
  useEffect(() => {
    if (!isInitialized || skipTelemetryFetch) return;
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        fetchTelemetry();
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [isInitialized, skipTelemetryFetch, fetchTelemetry]);

  // 3. Widget Action: Add Widget
  const addWidget = useCallback(
    (widgetId: string, size?: WidgetSize) => {
      const def = WIDGET_REGISTRY[widgetId];
      if (!def) return;

      const prev = widgetsRef.current;
      if (prev.some((w) => w.id === widgetId)) return;
      const updated = [
        ...prev,
        {
          id: widgetId,
          size: size || def.defaultSize
        }
      ];
      persistAndBroadcast(updated);
    },
    [persistAndBroadcast]
  );

  // 4. Widget Action: Remove Widget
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
            w.stackId === target.stackId
              ? { ...w, stackId: undefined, stackOrder: undefined }
              : w
          );
        }
      }
      persistAndBroadcast(updated);
    },
    [persistAndBroadcast]
  );

  // 5. Widget Action: Set Widget Size (sm | md | lg | xl)
  const setWidgetSize = useCallback(
    (widgetId: string, newSize: WidgetSize) => {
      const prev = widgetsRef.current;
      const targetStackId = prev.find((item) => item.id === widgetId)?.stackId;
      const updated = prev.map((w) => {
        if (w.id === widgetId) {
          return { ...w, size: newSize };
        }
        if (targetStackId && w.stackId === targetStackId) {
          return { ...w, size: newSize };
        }
        return w;
      });
      persistAndBroadcast(updated);
    },
    [persistAndBroadcast]
  );

  // 6. Widget Action: Add to Stack (Apple Smart Stack Grouping, strictly max 4 widgets)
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

      if (existingTargetItems.length >= MAX_SMART_STACK_WIDGETS) {
        return;
      }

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

      // Dissolve former stack if moving source left only 1 widget behind
      if (oldSourceStackId) {
        const remainingOld = updated.filter((w) => w.stackId === oldSourceStackId);
        if (remainingOld.length === 1) {
          updated = updated.map((w) =>
            w.stackId === oldSourceStackId
              ? { ...w, stackId: undefined, stackOrder: undefined }
              : w
          );
        }
      }

      persistAndBroadcast(updated);
    },
    [persistAndBroadcast]
  );

  // 7. Widget Action: Remove from Stack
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

      let updated = filtered;
      if (remaining.length === 1) {
        updated = filtered.map((w) =>
          w.stackId === stackId ? { ...w, stackId: undefined, stackOrder: undefined } : w
        );
      }
      persistAndBroadcast(updated);
    },
    [persistAndBroadcast]
  );

  // 8. Reset to Factory Defaults
  const resetToDefaults = useCallback(() => {
    const defaults = getDefaultWidgetsForVertical(vertical, isSuperAdmin);
    persistAndBroadcast(defaults);
  }, [vertical, isSuperAdmin, persistAndBroadcast]);

  // 8b. Move an active render unit (single widget or entire Smart Stack) up or down
  const moveRenderUnit = useCallback(
    (unitId: string, direction: 'up' | 'down') => {
      const prev = widgetsRef.current;
      // Group into ordered units
      const groups: Array<{ key: string; items: UserWidgetConfig[] }> = [];
      const seenStacks = new Set<string>();
      prev.forEach((w) => {
        if (w.stackId) {
          if (!seenStacks.has(w.stackId)) {
            seenStacks.add(w.stackId);
            groups.push({
              key: w.stackId,
              items: prev.filter((x) => x.stackId === w.stackId)
            });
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

  // 8c. Apply a curated Smart Stack preset (adds missing widgets & stacks them together cleanly)
  const applySmartStackPreset = useCallback(
    (widgetIds: string[], preferredSize: WidgetSize = 'md') => {
      const validIds = widgetIds
        .filter((id) => {
          const def = WIDGET_REGISTRY[id];
          if (!def || def.vertical !== vertical) return false;
          if (def.isSuperAdminOnly && !isSuperAdmin) return false;
          return true;
        })
        .slice(0, MAX_SMART_STACK_WIDGETS);
      if (validIds.length < 2) return;

      const commonSize = resolveCompatibleStackSize(validIds, preferredSize);
      const newStackId = `stack_preset_${Date.now()}`;
      const idSet = new Set(validIds);

      // Remove these IDs from any existing positions/stacks, dissolving orphaned 1-item stacks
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
        stackOrder: idx
      }));

      persistAndBroadcast([...stackedMembers, ...cleanedRemaining]);
    },
    [vertical, isSuperAdmin, persistAndBroadcast]
  );

  // 8d. Apply a full dashboard layout preset (respects role access & valid sizes)
  const applyLayoutPreset = useCallback(
    (configs: UserWidgetConfig[]) => {
      const valid = configs
        .filter((c) => {
          const def = WIDGET_REGISTRY[c.id];
          if (!def || def.vertical !== vertical) return false;
          if (def.isSuperAdminOnly && !isSuperAdmin) return false;
          return true;
        })
        .map((c) => {
          const def = WIDGET_REGISTRY[c.id];
          return {
            ...c,
            size: def.supportedSizes.includes(c.size) ? c.size : def.defaultSize
          };
        });
      if (valid.length > 0) {
        persistAndBroadcast(valid);
      }
    },
    [vertical, isSuperAdmin, persistAndBroadcast]
  );

  // 9. Processed Render Units (Independent Widgets & Stacks)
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
            .slice(0, MAX_SMART_STACK_WIDGETS);
          units.push({
            type: 'stack',
            id: w.stackId,
            size: w.size,
            items: stackItems
          });
        }
      } else {
        units.push({
          type: 'single',
          id: w.id,
          size: w.size,
          items: [w]
        });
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
    refreshTelemetry: fetchTelemetry
  };
}
