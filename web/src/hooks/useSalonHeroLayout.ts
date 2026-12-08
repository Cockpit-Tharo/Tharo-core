'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';

export type SalonHeroCardId =
  | 'hero_booking_funnel'
  | 'hero_earnings_margin'
  | 'hero_live_floor'
  | 'hero_revenue_rescue';

export type SalonHeroCardSize = 'half' | 'full';

export interface SalonHeroCardMeta {
  id: SalonHeroCardId;
  title: string;
  sublabel: string;
  adminTitle?: string;
  staffTitle?: string;
}

export const HERO_CARD_REGISTRY: Record<SalonHeroCardId, SalonHeroCardMeta> = {
  hero_booking_funnel: {
    id: 'hero_booking_funnel',
    title: 'Booking-to-Bill Conversion',
    sublabel: '5-stage funnel & unbilled alerts'
  },
  hero_earnings_margin: {
    id: 'hero_earnings_margin',
    title: 'Gross Earnings & Margin',
    adminTitle: 'Gross Earnings & Margin',
    staffTitle: 'Chair Load & Shift Pulse',
    sublabel: 'Tactile arc gauge & ticket yield'
  },
  hero_live_floor: {
    id: 'hero_live_floor',
    title: 'Live Floor & Walk-In Queue',
    sublabel: 'Active chair & lounge tickets'
  },
  hero_revenue_rescue: {
    id: 'hero_revenue_rescue',
    title: 'Revenue Rescue & Ops Spotlight',
    sublabel: '4-slide rescue & trend pipeline'
  }
};

export interface SalonHeroCardConfig {
  id: SalonHeroCardId;
  size: SalonHeroCardSize;
  stackId?: string;
  stackOrder?: number;
  hidden?: boolean;
}

export const DEFAULT_SALON_HERO_LAYOUT: SalonHeroCardConfig[] = [
  { id: 'hero_booking_funnel', size: 'half' },
  { id: 'hero_live_floor', size: 'half' },
  { id: 'hero_earnings_margin', size: 'half' },
  { id: 'hero_revenue_rescue', size: 'half' }
];

const HERO_STORAGE_KEY = 'tharo_salon_hero_v1';
const HERO_EVENT_NAME = 'tharo:salon-hero-updated';
export const MAX_HERO_STACK_CARDS = 4;

function normalizeHeroConfigs(raw: unknown): SalonHeroCardConfig[] {
  if (!Array.isArray(raw)) return DEFAULT_SALON_HERO_LAYOUT.map((c) => ({ ...c }));
  const seen = new Set<SalonHeroCardId>();
  const valid: SalonHeroCardConfig[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const id = (item as { id?: string }).id as SalonHeroCardId;
    if (!id || !HERO_CARD_REGISTRY[id] || seen.has(id)) continue;
    seen.add(id);
    const sz = (item as { size?: string }).size === 'full' ? 'full' : 'half';
    valid.push({
      id,
      size: sz,
      stackId: typeof (item as { stackId?: unknown }).stackId === 'string'
        ? (item as { stackId: string }).stackId
        : undefined,
      stackOrder: typeof (item as { stackOrder?: unknown }).stackOrder === 'number'
        ? (item as { stackOrder: number }).stackOrder
        : undefined,
      hidden: Boolean((item as { hidden?: unknown }).hidden)
    });
  }
  // Ensure every registered Hero card exists in config so nothing is ever lost
  for (const def of DEFAULT_SALON_HERO_LAYOUT) {
    if (!seen.has(def.id)) {
      valid.push({ ...def });
    }
  }
  // Ensure at least one Hero card remains visible
  if (valid.every((c) => c.hidden)) {
    valid[0].hidden = false;
  }
  return valid;
}

export function useSalonHeroLayout() {
  const [configs, setConfigs] = useState<SalonHeroCardConfig[]>(() =>
    DEFAULT_SALON_HERO_LAYOUT.map((c) => ({ ...c }))
  );
  const configsRef = useRef<SalonHeroCardConfig[]>(configs);
  const isInternalRef = useRef(false);

  const loadFromStorage = useCallback((): SalonHeroCardConfig[] => {
    try {
      if (typeof window !== 'undefined') {
        const raw = window.localStorage.getItem(HERO_STORAGE_KEY);
        if (raw) {
          return normalizeHeroConfigs(JSON.parse(raw));
        }
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SALON_HERO_LAYOUT.map((c) => ({ ...c }));
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => {
      const initial = loadFromStorage();
      configsRef.current = initial;
      setConfigs(initial);
    });
  }, [loadFromStorage]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleSync = () => {
      if (isInternalRef.current) return;
      const fresh = loadFromStorage();
      configsRef.current = fresh;
      setConfigs(fresh);
    };
    window.addEventListener(HERO_EVENT_NAME, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener(HERO_EVENT_NAME, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, [loadFromStorage]);

  const persist = useCallback((next: SalonHeroCardConfig[]) => {
    const normalized = normalizeHeroConfigs(next);
    configsRef.current = normalized;
    setConfigs(normalized);
    try {
      if (typeof window !== 'undefined') {
        isInternalRef.current = true;
        window.localStorage.setItem(HERO_STORAGE_KEY, JSON.stringify(normalized));
        queueMicrotask(() => {
          window.dispatchEvent(new CustomEvent(HERO_EVENT_NAME));
          setTimeout(() => {
            isInternalRef.current = false;
          }, 40);
        });
      }
    } catch {
      isInternalRef.current = false;
    }
  }, []);

  const setHeroCardSize = useCallback(
    (cardId: SalonHeroCardId, newSize: SalonHeroCardSize) => {
      const prev = configsRef.current;
      const targetStackId = prev.find((c) => c.id === cardId)?.stackId;
      const next = prev.map((c) => {
        if (c.id === cardId || (targetStackId && c.stackId === targetStackId)) {
          return { ...c, size: newSize };
        }
        return c;
      });
      persist(next);
    },
    [persist]
  );

  const stackHeroCards = useCallback(
    (sourceId: SalonHeroCardId, targetId: SalonHeroCardId) => {
      if (sourceId === targetId) return;
      if (!HERO_CARD_REGISTRY[sourceId] || !HERO_CARD_REGISTRY[targetId]) return;

      const prev = configsRef.current;
      const source = prev.find((c) => c.id === sourceId);
      const target = prev.find((c) => c.id === targetId);
      if (!source || !target) return;
      if (source.stackId && source.stackId === target.stackId) return;

      const targetStackId = target.stackId || `hero_stack_${Date.now()}`;
      const existingTargetItems = target.stackId
        ? prev.filter((c) => c.stackId === target.stackId && !c.hidden)
        : [target];
      if (existingTargetItems.length >= MAX_HERO_STACK_CARDS) return;

      const nextOrder =
        existingTargetItems.reduce((mx, it) => Math.max(mx, it.stackOrder ?? 0), -1) + 1;
      const oldSourceStackId = source.stackId;

      let next = prev.map((c) => {
        if (c.id === targetId) {
          return { ...c, hidden: false, stackId: targetStackId, stackOrder: c.stackOrder ?? 0 };
        }
        if (c.id === sourceId) {
          return {
            ...c,
            hidden: false,
            stackId: targetStackId,
            stackOrder: nextOrder,
            size: target.size
          };
        }
        return c;
      });

      if (oldSourceStackId) {
        const remainingOld = next.filter((c) => c.stackId === oldSourceStackId && !c.hidden);
        if (remainingOld.length <= 1) {
          next = next.map((c) =>
            c.stackId === oldSourceStackId
              ? { ...c, stackId: undefined, stackOrder: undefined }
              : c
          );
        }
      }

      persist(next);
    },
    [persist]
  );

  const unstackHeroCard = useCallback(
    (cardId: SalonHeroCardId) => {
      const prev = configsRef.current;
      const target = prev.find((c) => c.id === cardId);
      if (!target?.stackId) return;
      const stackId = target.stackId;
      let next = prev.map((c) =>
        c.id === cardId ? { ...c, stackId: undefined, stackOrder: undefined } : c
      );
      const remaining = next.filter((c) => c.stackId === stackId && !c.hidden);
      if (remaining.length <= 1) {
        next = next.map((c) =>
          c.stackId === stackId ? { ...c, stackId: undefined, stackOrder: undefined } : c
        );
      }
      persist(next);
    },
    [persist]
  );

  const toggleHeroCardVisibility = useCallback(
    (cardId: SalonHeroCardId) => {
      const prev = configsRef.current;
      const target = prev.find((c) => c.id === cardId);
      if (!target) return;
      const visibleCount = prev.filter((c) => !c.hidden).length;
      if (!target.hidden && visibleCount <= 1) return; // keep at least 1 Hero card visible

      const becomingHidden = !target.hidden;
      let next = prev.map((c) =>
        c.id === cardId
          ? {
              ...c,
              hidden: becomingHidden,
              stackId: becomingHidden ? undefined : c.stackId,
              stackOrder: becomingHidden ? undefined : c.stackOrder
            }
          : c
      );

      if (becomingHidden && target.stackId) {
        const remaining = next.filter((c) => c.stackId === target.stackId && !c.hidden);
        if (remaining.length <= 1) {
          next = next.map((c) =>
            c.stackId === target.stackId ? { ...c, stackId: undefined, stackOrder: undefined } : c
          );
        }
      }
      persist(next);
    },
    [persist]
  );

  const moveHeroUnit = useCallback(
    (unitId: string, direction: 'up' | 'down') => {
      const prev = configsRef.current;
      const hidden = prev.filter((c) => c.hidden);
      const visible = prev.filter((c) => !c.hidden);

      const groups: Array<{ key: string; items: SalonHeroCardConfig[] }> = [];
      const seenStacks = new Set<string>();
      visible.forEach((c) => {
        if (c.stackId) {
          if (!seenStacks.has(c.stackId)) {
            seenStacks.add(c.stackId);
            groups.push({
              key: c.stackId,
              items: visible
                .filter((x) => x.stackId === c.stackId)
                .sort((a, b) => (a.stackOrder || 0) - (b.stackOrder || 0))
            });
          }
        } else {
          groups.push({ key: c.id, items: [c] });
        }
      });

      const idx = groups.findIndex((g) => g.key === unitId);
      if (idx === -1) return;
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= groups.length) return;

      const reordered = [...groups];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(swapIdx, 0, moved);
      persist([...reordered.flatMap((g) => g.items), ...hidden]);
    },
    [persist]
  );

  const resetHeroDefaults = useCallback(() => {
    persist(DEFAULT_SALON_HERO_LAYOUT.map((c) => ({ ...c })));
  }, [persist]);

  const heroRenderUnits = useMemo(() => {
    const visible = configs.filter((c) => !c.hidden);
    const units: Array<{
      type: 'single' | 'stack';
      id: string;
      size: SalonHeroCardSize;
      items: SalonHeroCardConfig[];
    }> = [];
    const seenStacks = new Set<string>();

    visible.forEach((c) => {
      if (c.stackId) {
        if (!seenStacks.has(c.stackId)) {
          seenStacks.add(c.stackId);
          const stackItems = visible
            .filter((x) => x.stackId === c.stackId)
            .sort((a, b) => (a.stackOrder || 0) - (b.stackOrder || 0));
          units.push({
            type: stackItems.length > 1 ? 'stack' : 'single',
            id: stackItems.length > 1 ? c.stackId : stackItems[0].id,
            size: c.size,
            items: stackItems
          });
        }
      } else {
        units.push({
          type: 'single',
          id: c.id,
          size: c.size,
          items: [c]
        });
      }
    });

    return units;
  }, [configs]);

  return {
    heroConfigs: configs,
    heroRenderUnits,
    setHeroCardSize,
    stackHeroCards,
    unstackHeroCard,
    toggleHeroCardVisibility,
    moveHeroUnit,
    resetHeroDefaults
  };
}
