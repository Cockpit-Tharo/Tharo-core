'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { IndustryVerticalId } from '@/config/verticals/types';
import {
  WIDGET_REGISTRY,
  UserWidgetConfig,
  WidgetSize,
  WidgetDefinition,
  getDefaultWidgetsForVertical
} from '@/components/widgets/WidgetRegistry';

interface UseDashboardWidgetsProps {
  vertical: IndustryVerticalId;
  isSuperAdmin?: boolean;
  branchId?: string;
  isMultiBranch?: boolean;
}

export function useDashboardWidgets({
  vertical,
  isSuperAdmin = false,
  branchId,
  isMultiBranch = false
}: UseDashboardWidgetsProps) {
  const storageKey = `tharo_widgets_v2_${vertical}`;

  const [widgets, setWidgets] = useState<UserWidgetConfig[]>([]);
  const [telemetry, setTelemetry] = useState<Record<string, any>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isInitialized, setIsInitialized] = useState<boolean>(false);

  // 1. Load layout from localStorage or fall back to defaults
  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        const stored = localStorage.getItem(storageKey);
        if (stored) {
          const parsed: UserWidgetConfig[] = JSON.parse(stored);
          // Validate that the stored widgets exist in WIDGET_REGISTRY and belong strictly to this vertical
          const valid = parsed.filter(w => !!WIDGET_REGISTRY[w.id] && WIDGET_REGISTRY[w.id].vertical === vertical);
          if (valid.length > 0) {
            setWidgets(valid);
            setIsInitialized(true);
            return;
          }
        }
      }
    } catch (e) {
      console.warn('[useDashboardWidgets] Failed to read from localStorage:', e);
    }

    // Default Fallback
    const defaults = getDefaultWidgetsForVertical(vertical, isSuperAdmin);
    setWidgets(defaults);
    setIsInitialized(true);
  }, [vertical, isSuperAdmin, storageKey]);

  // 2. Persist to localStorage whenever widgets layout changes
  useEffect(() => {
    if (!isInitialized) return;
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(storageKey, JSON.stringify(widgets));
      }
    } catch (e) {
      console.warn('[useDashboardWidgets] Failed to save to localStorage:', e);
    }
  }, [widgets, isInitialized, storageKey]);

  // 3. Batch Telemetry Fetcher
  const fetchTelemetry = useCallback(async () => {
    if (!widgets.length) return;
    try {
      const widgetIds = widgets.map(w => w.id);
      const res = await fetch('/api/widgets/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vertical,
          branchId,
          isSuperAdmin,
          widgetIds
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
  }, [vertical, branchId, isSuperAdmin, widgets]);

  useEffect(() => {
    if (isInitialized) {
      fetchTelemetry();
    }
  }, [isInitialized, fetchTelemetry]);

  // 4. Widget Action: Add Widget
  const addWidget = useCallback((widgetId: string, size?: WidgetSize) => {
    const def = WIDGET_REGISTRY[widgetId];
    if (!def) return;

    setWidgets(prev => {
      if (prev.some(w => w.id === widgetId)) return prev; // Avoid duplicate
      return [
        ...prev,
        {
          id: widgetId,
          size: size || def.defaultSize
        }
      ];
    });
  }, []);

  // 5. Widget Action: Remove Widget
  const removeWidget = useCallback((widgetId: string) => {
    setWidgets(prev => {
      const target = prev.find(w => w.id === widgetId);
      // If part of a stack, handle stack cleanup
      const filtered = prev.filter(w => w.id !== widgetId);
      if (target?.stackId) {
        const remainingInStack = filtered.filter(w => w.stackId === target.stackId);
        if (remainingInStack.length === 1) {
          // Dissolve stack if only 1 remains
          return filtered.map(w => w.stackId === target.stackId ? { ...w, stackId: undefined, stackOrder: undefined } : w);
        }
      }
      return filtered;
    });
  }, []);

  // 6. Widget Action: Set Widget Size (sm | md | lg)
  const setWidgetSize = useCallback((widgetId: string, newSize: WidgetSize) => {
    setWidgets(prev =>
      prev.map(w => {
        if (w.id === widgetId) {
          // If part of stack, update the stack members to match size for uniform grid fit
          if (w.stackId) {
            return { ...w, size: newSize };
          }
          return { ...w, size: newSize };
        }
        if (w.stackId && prev.find(item => item.id === widgetId)?.stackId === w.stackId) {
          return { ...w, size: newSize };
        }
        return w;
      })
    );
  }, []);

  // 7. Widget Action: Add to Stack (Apple Smart Stack Grouping)
  const addToStack = useCallback((sourceWidgetId: string, targetWidgetId: string) => {
    if (sourceWidgetId === targetWidgetId) return;

    setWidgets(prev => {
      const source = prev.find(w => w.id === sourceWidgetId);
      const target = prev.find(w => w.id === targetWidgetId);
      if (!source || !target) return prev;

      const stackId = target.stackId || `stack_${Date.now()}`;
      const commonSize = target.size; // Stack inherits target size

      return prev.map(w => {
        if (w.id === targetWidgetId) {
          return { ...w, stackId, stackOrder: 0, size: commonSize };
        }
        if (w.id === sourceWidgetId) {
          return { ...w, stackId, stackOrder: 1, size: commonSize };
        }
        return w;
      });
    });
  }, []);

  // 8. Widget Action: Remove from Stack
  const removeFromStack = useCallback((widgetId: string) => {
    setWidgets(prev => {
      const target = prev.find(w => w.id === widgetId);
      if (!target || !target.stackId) return prev;

      const stackId = target.stackId;
      const filtered = prev.map(w => (w.id === widgetId ? { ...w, stackId: undefined, stackOrder: undefined } : w));
      const remaining = filtered.filter(w => w.stackId === stackId);

      if (remaining.length === 1) {
        return filtered.map(w => (w.stackId === stackId ? { ...w, stackId: undefined, stackOrder: undefined } : w));
      }
      return filtered;
    });
  }, []);

  // 9. Reset to Factory Defaults
  const resetToDefaults = useCallback(() => {
    const defaults = getDefaultWidgetsForVertical(vertical, isSuperAdmin);
    setWidgets(defaults);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(storageKey, JSON.stringify(defaults));
      }
    } catch {}
  }, [vertical, isSuperAdmin, storageKey]);

  // 10. Processed Render Units (Independent Widgets & Stacks)
  const renderUnits = useMemo(() => {
    const units: Array<{
      type: 'single' | 'stack';
      id: string;
      size: WidgetSize;
      items: UserWidgetConfig[];
    }> = [];

    const processedStackIds = new Set<string>();

    widgets.forEach(w => {
      if (w.stackId) {
        if (!processedStackIds.has(w.stackId)) {
          processedStackIds.add(w.stackId);
          const stackItems = widgets.filter(item => item.stackId === w.stackId).sort((a, b) => (a.stackOrder || 0) - (b.stackOrder || 0));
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
    isLoading,
    isInitialized,
    activeWidgetsCount: widgets.length,
    addWidget,
    removeWidget,
    setWidgetSize,
    addToStack,
    removeFromStack,
    resetToDefaults,
    refreshTelemetry: fetchTelemetry
  };
}
