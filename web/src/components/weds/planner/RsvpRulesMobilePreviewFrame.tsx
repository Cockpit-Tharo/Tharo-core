'use client';

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  GripVertical,
  RotateCcw,
} from 'lucide-react';
import { IPhone18ProFrame } from '../themes/IPhone18ProFrame';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { InviteRsvpScrollableSection } from './InviteRsvpScrollableSection';
import {
  DEFAULT_FRONTEND_GUEST_SECTION_ORDER,
  type FrontendGuestRsvpSectionKey,
  reorderListItems,
  resolveFrontendGuestSectionOrder,
} from '@/weds/lib/rsvpFieldPolicy';
import {
  SmoothPreviewSwap,
  type SharedPhoneStageSlots,
} from './WeddingSharedPhoneStage';
import previewGlassStyles from './WeddingPreviewCanvasGlass.module.css';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface RsvpRulesMobilePreviewFrameProps {
  wedding: any;
  ceremonies: any[];
  functionGroups: any[];
  guestSectionOrder?: FrontendGuestRsvpSectionKey[];
  onReorderGuestSections?: (nextOrder: FrontendGuestRsvpSectionKey[]) => void;
  onResetDefaultOrder?: () => void;
  isReadOnly?: boolean;
  isDirty?: boolean;
  liveSyncEnabled?: boolean;
  scrollRequest?: {
    sectionId: string;
    targetKey?: FrontendGuestRsvpSectionKey;
    seq: number;
  } | null;
  sharedStage?: SharedPhoneStageSlots | null;
  inlineHeaderTitle?: React.ReactNode;
  maxScale?: number;
}

const GUEST_SECTION_META: Record<
  FrontendGuestRsvpSectionKey,
  { label: string; hint: string }
> = {
  ceremonies: {
    label: 'Ceremonies Attendance',
    hint: 'Attending / Declined per event',
  },
  meals: {
    label: 'Meals & Drinks',
    hint: 'Dietary choices, bar & allergies',
  },
  stay_travel: {
    label: 'Hotel Stay, Travel & ID',
    hint: 'Accommodation, pickup & ID check',
  },
  questions: {
    label: 'Custom Questions',
    hint: 'Planner RSVP questionnaire',
  },
  extras: {
    label: 'Care & Extras',
    hint: '+1 seats, song, dance & accessibility',
  },
  gift_helpdesk: {
    label: 'Gift Policy & Shagun',
    hint: 'Shagun rules, registry & helpdesk contacts',
  },
  general: {
    label: 'General RSVP Notes',
    hint: 'Additional family note box',
  },
};

const SECTION_TARGET_MAP: Record<string, string[]> = {
  'section-meals-drinks': ['meals', 'ceremonies'],
  'section-rsvp-questions': ['questions', 'extras', 'gift_helpdesk', 'general', 'ceremonies'],
  'section-function-groups': ['ceremonies'],
  'section-travel-privacy': ['stay_travel', 'gift_helpdesk'],
};

function formatDateRangeLabel(startIso?: string, endIso?: string, timeZone?: string): string {
  if (!startIso) return 'Dates TBA';
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return 'Dates TBA';
  const tz = timeZone && timeZone.trim() ? timeZone.trim() : 'Asia/Kolkata';
  const fmt = (dt: Date) => {
    try {
      return dt.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: tz,
      });
    } catch {
      return dt.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
  };
  if (!endIso) return fmt(start);
  const end = new Date(endIso);
  if (Number.isNaN(end.getTime())) return fmt(start);
  const startStr = fmt(start);
  const endStr = fmt(end);
  return startStr === endStr ? startStr : `${startStr} – ${endStr}`;
}

/**
 * Live interactive iPhone 18 Pro RSVP & Rules preview sharing the exact persistent
 * frosted squared-pixel glass stage (`WeddingSharedPhoneStage`) used by `Design & Preview`
 * and `Host Portal`. Streams unsaved planner edits straight into `InviteRsvpScrollableSection`.
 */
export const RsvpRulesMobilePreviewFrame: React.FC<RsvpRulesMobilePreviewFrameProps> = ({
  wedding,
  ceremonies,
  functionGroups,
  guestSectionOrder,
  onReorderGuestSections,
  onResetDefaultOrder,
  isReadOnly = false,
  isDirty = false,
  liveSyncEnabled = true,
  scrollRequest = null,
  sharedStage = null,
  inlineHeaderTitle,
  maxScale = 1.18,
}) => {
  const [audienceKey, setAudienceKey] = useState<string>('default');
  const [selectedOrigin, setSelectedOrigin] = useState<'local' | 'outstation' | 'nri'>('outstation');
  const [orderOpen, setOrderOpen] = useState(false);
  const [draggedSectionIdx, setDraggedSectionIdx] = useState<number | null>(null);
  const [dragOverSectionIdx, setDragOverSectionIdx] = useState<number | null>(null);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number; width: number }>({
    top: 120,
    left: 16,
    width: 276,
  });
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const phoneMeasureRef = useRef<HTMLDivElement | null>(null);
  const orderBtnRef = useRef<HTMLButtonElement | null>(null);
  const orderPopoverRef = useRef<HTMLDivElement | null>(null);
  const prevWeddingIdRef = useRef<string>(String(wedding?._id || ''));

  const [fitMetrics, setFitMetrics] = useState<{
    scale: number;
    width: number;
    height: number;
  }>({
    scale: 1,
    width: 294,
    height: 628,
  });

  // Reset selected group when switching weddings or if selected group was deleted.
  useEffect(() => {
    const wid = String(wedding?._id || '');
    if (prevWeddingIdRef.current !== wid) {
      prevWeddingIdRef.current = wid;
      setAudienceKey('default');
      return;
    }
    if (audienceKey.startsWith('fg:')) {
      const targetId = audienceKey.slice(3);
      const stillExists = functionGroups.some(
        (g) => String(g?.groupId || g?.tierId || '') === targetId
      );
      if (!stillExists) setAudienceKey('default');
    }
  }, [wedding?._id, functionGroups, audienceKey]);

  // Always render the RSVP guest phone screen in authentic light parchment mode (no dark mode).
  useEffect(() => {
    if (!sharedStage) return;
    sharedStage.setChrome({
      statusTone: 'dark',
      statusBarClassName: '',
      screenClassName: 'h-[600px] bg-[#FAF6EE] text-[#2E1402]',
    });
  }, [sharedStage]);

  // Proportional scaling strictly for standalone (mobile / narrow < 840px) fallback.
  useIsomorphicLayoutEffect(() => {
    if (sharedStage) return;
    const stageEl = stageRef.current;
    const contentEl = phoneMeasureRef.current;
    if (!stageEl || !contentEl) return;

    const recompute = () => {
      const availW = Math.max(120, stageEl.clientWidth - 28);
      const natW = contentEl.offsetWidth || 294;
      if (natW <= 0) return;

      const scaleX = availW / natW;
      const nextScale = Math.max(0.45, Math.min(Math.max(1, maxScale), 1.0, scaleX));
      const nextWidth = Math.max(1, Math.floor(natW * nextScale));
      const natH = contentEl.offsetHeight || 628;
      const nextHeight = Math.max(1, Math.floor(natH * nextScale));

      setFitMetrics((prev) =>
        Math.abs(prev.scale - nextScale) < 0.004 &&
        prev.width === nextWidth &&
        prev.height === nextHeight
          ? prev
          : { scale: nextScale, width: nextWidth, height: nextHeight }
      );
    };

    recompute();
    const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(recompute) : null;
    obs?.observe(stageEl);
    obs?.observe(contentEl);
    return () => obs?.disconnect();
  }, [sharedStage, maxScale]);

  // Click-only preview jump sync (never fires on editor scroll; respects `Live` toggle).
  useEffect(() => {
    if (!liveSyncEnabled || !scrollRequest?.sectionId) return;
    if (typeof window === 'undefined') return;
    let highlightTimer: number | undefined;
    let highlightedEl: HTMLElement | null = null;
    const rafId = window.requestAnimationFrame(() => {
      const scroller = scrollRef.current;
      if (!scroller) return;
      const fallbackList = SECTION_TARGET_MAP[scrollRequest.sectionId] || [];
      const candidates = scrollRequest.targetKey
        ? [scrollRequest.targetKey, ...fallbackList.filter((k) => k !== scrollRequest.targetKey)]
        : fallbackList;
      let targetEl: HTMLElement | null = null;
      for (const key of candidates) {
        const found = scroller.querySelector<HTMLElement>(
          `[data-rsvp-preview-section="${key}"]`
        );
        if (found) {
          targetEl = found;
          break;
        }
      }
      if (!targetEl) {
        scroller.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const scrollerRect = scroller.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      const scale = scroller.clientHeight > 0 ? scrollerRect.height / scroller.clientHeight : 1;
      const deltaY = (targetRect.top - scrollerRect.top) / (scale || 1);
      const top = Math.max(0, scroller.scrollTop + deltaY - 8);
      scroller.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
      highlightedEl = targetEl;
      highlightedEl.classList.add('ring-2', 'ring-teal-500/60');
      highlightTimer = window.setTimeout(() => {
        highlightedEl?.classList.remove('ring-2', 'ring-teal-500/60');
      }, 950);
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      if (highlightTimer) window.clearTimeout(highlightTimer);
      highlightedEl?.classList.remove('ring-2', 'ring-teal-500/60');
    };
  }, [liveSyncEnabled, scrollRequest?.seq, scrollRequest?.sectionId, scrollRequest?.targetKey]);

  const activeFunctionGroupId = audienceKey.startsWith('fg:') ? audienceKey.slice(3) : null;
  const activeGroup = useMemo(
    () =>
      activeFunctionGroupId
        ? functionGroups.find(
            (g) => String(g?.groupId || g?.tierId || '') === activeFunctionGroupId
          ) || null
        : null,
    [functionGroups, activeFunctionGroupId]
  );

  const coupleLabel =
    [wedding?.coupleNames?.partner1, wedding?.coupleNames?.partner2]
      .filter(Boolean)
      .join(' & ') ||
    String(wedding?.title || 'Wedding Celebration');

  const dateRangeLabel = useMemo(
    () => formatDateRangeLabel(wedding?.startDate, wedding?.endDate, wedding?.venueTimezone),
    [wedding?.startDate, wedding?.endDate, wedding?.venueTimezone]
  );

  const venueCity = String(wedding?.venueCity || 'Venue City');
  const sacredCrest = String(wedding?.toneCopy?.default?.blessingHeader || '').trim() || undefined;
  const greetingLine = String(wedding?.toneCopy?.default?.welcomeLine || '').trim() || undefined;

  const resolvedGuestOrder = useMemo(
    () =>
      resolveFrontendGuestSectionOrder(
        guestSectionOrder ?? wedding?.rsvpConfig?.guestSectionOrder
      ),
    [guestSectionOrder, wedding?.rsvpConfig?.guestSectionOrder]
  );

  const isCustomGuestOrder = useMemo(
    () =>
      resolvedGuestOrder.some(
        (key, idx) => key !== DEFAULT_FRONTEND_GUEST_SECTION_ORDER[idx]
      ),
    [resolvedGuestOrder]
  );

  const canReorder = Boolean(onReorderGuestSections) && !isReadOnly;

  const previewWeddingWithOrder = useMemo(() => {
    if (!wedding) return wedding;
    return {
      ...wedding,
      rsvpConfig: {
        ...(wedding.rsvpConfig || {}),
        guestSectionOrder: resolvedGuestOrder,
      },
    };
  }, [wedding, resolvedGuestOrder]);

  const updatePopoverPosition = useCallback(() => {
    if (typeof window === 'undefined' || !orderBtnRef.current) return;
    const rect = orderBtnRef.current.getBoundingClientRect();
    const popWidth = Math.min(284, Math.max(236, window.innerWidth - 24));
    const maxLeft = Math.max(12, window.innerWidth - popWidth - 12);
    const left = Math.max(12, Math.min(rect.left, maxLeft));
    const estHeight = 408;
    const belowTop = rect.bottom + 8;
    const top =
      belowTop + estHeight <= window.innerHeight - 12
        ? belowTop
        : Math.max(12, window.innerHeight - estHeight - 12);
    setPopoverPos({ top, left, width: popWidth });
  }, []);

  useEffect(() => {
    if (!orderOpen) return;
    updatePopoverPosition();
    const handlePointerDown = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      if (orderBtnRef.current?.contains(target)) return;
      if (orderPopoverRef.current?.contains(target)) return;
      setOrderOpen(false);
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOrderOpen(false);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updatePopoverPosition);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updatePopoverPosition);
    };
  }, [orderOpen, updatePopoverPosition]);

  const handleMoveGuestSection = useCallback(
    (fromIdx: number, toIdx: number) => {
      if (!canReorder || !onReorderGuestSections) return;
      const next = reorderListItems(resolvedGuestOrder, fromIdx, toIdx);
      onReorderGuestSections(next);
    },
    [canReorder, onReorderGuestSections, resolvedGuestOrder]
  );

  const orderTriggerButton = onReorderGuestSections ? (
    <button
      ref={orderBtnRef}
      type="button"
      data-testid="rsvp-guest-section-order-trigger"
      aria-expanded={orderOpen}
      aria-haspopup="dialog"
      data-tahoe-tooltip="Reorder guest RSVP sections & reset ascending default"
      onClick={() => {
        if (!orderOpen) updatePopoverPosition();
        setOrderOpen((prev) => !prev);
      }}
      className={`tahoe-touch-target h-7 px-2 rounded-[9px] inline-flex items-center gap-1 text-[11.5px] font-medium tracking-[-0.01em] whitespace-nowrap shrink-0 cursor-pointer select-none transition-all duration-150 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/45 ${
        orderOpen
          ? 'bg-slate-900 text-white border border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white'
          : 'bg-white/90 dark:bg-[#17181b]/95 border border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-[#1f2026]'
      }`}
    >
      <ArrowUpDown className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
      <span>Order</span>
      {isCustomGuestOrder ? (
        <span
          aria-label="Custom section order active"
          className="w-1.5 h-1.5 rounded-full bg-teal-600 dark:bg-[#80ef80] shrink-0"
        />
      ) : null}
    </button>
  ) : null;

  const orderPopoverPortal =
    orderOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={orderPopoverRef}
            role="dialog"
            aria-label="Guest RSVP section order"
            data-testid="rsvp-guest-section-order-popover"
            style={{
              top: `${popoverPos.top}px`,
              left: `${popoverPos.left}px`,
              width: `${popoverPos.width}px`,
            }}
            className="fixed z-[120] rounded-2xl border border-slate-200/90 dark:border-white/12 bg-white/95 dark:bg-[#14151a]/95 backdrop-blur-xl shadow-2xl p-2.5 text-slate-900 dark:text-slate-100"
          >
            <div className="flex items-center justify-between gap-2 px-1 pb-2 border-b border-slate-200/75 dark:border-white/10">
              <div className="min-w-0">
                <p className="text-[12px] font-semibold tracking-[-0.01em] truncate">
                  Guest Phone Section Order
                </p>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                  Syncs live preview &amp; guest portal
                </p>
              </div>
              {onResetDefaultOrder ? (
                <button
                  type="button"
                  data-testid="rsvp-guest-order-reset-btn"
                  disabled={!canReorder || !isCustomGuestOrder}
                  onClick={() => {
                    if (!canReorder) return;
                    onResetDefaultOrder();
                  }}
                  className="shrink-0 h-6 px-2 rounded-lg inline-flex items-center gap-1 text-[10.5px] font-medium border border-slate-200/85 dark:border-white/12 bg-slate-50 dark:bg-[#17181b] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors motion-reduce:transition-none"
                  title="Reset Ascending Default"
                >
                  <RotateCcw className="w-3 h-3" strokeWidth={1.75} />
                  <span>Reset</span>
                </button>
              ) : null}
            </div>

            <div className="mt-1.5 divide-y divide-slate-200/70 dark:divide-white/8 max-h-[300px] overflow-y-auto overscroll-contain">
              {resolvedGuestOrder.map((key, idx) => {
                const meta = GUEST_SECTION_META[key];
                const isDropTarget =
                  dragOverSectionIdx === idx &&
                  draggedSectionIdx !== null &&
                  draggedSectionIdx !== idx;
                return (
                  <div
                    key={key}
                    draggable={canReorder}
                    onDragStart={(ev) => {
                      if (!canReorder) return;
                      setDraggedSectionIdx(idx);
                      setDragOverSectionIdx(idx);
                      ev.dataTransfer.effectAllowed = 'move';
                      ev.dataTransfer.setData('text/plain', key);
                    }}
                    onDragOver={(ev) => {
                      if (!canReorder || draggedSectionIdx === null) return;
                      ev.preventDefault();
                      ev.dataTransfer.dropEffect = 'move';
                      if (dragOverSectionIdx !== idx) setDragOverSectionIdx(idx);
                    }}
                    onDrop={(ev) => {
                      if (!canReorder || draggedSectionIdx === null) return;
                      ev.preventDefault();
                      if (draggedSectionIdx !== idx) {
                        handleMoveGuestSection(draggedSectionIdx, idx);
                      }
                      setDraggedSectionIdx(null);
                      setDragOverSectionIdx(null);
                    }}
                    onDragEnd={() => {
                      setDraggedSectionIdx(null);
                      setDragOverSectionIdx(null);
                    }}
                    className={`flex items-center gap-1.5 py-1.5 px-1 rounded-lg transition-colors motion-reduce:transition-none ${
                      isDropTarget
                        ? 'bg-teal-50/90 dark:bg-teal-500/15 ring-1 ring-teal-500/50'
                        : ''
                    } ${draggedSectionIdx === idx ? 'opacity-55' : ''}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`shrink-0 inline-flex items-center justify-center w-5 h-6 rounded text-slate-400 dark:text-slate-500 ${
                        canReorder ? 'cursor-grab active:cursor-grabbing hover:text-slate-700 dark:hover:text-slate-200' : 'opacity-40'
                      }`}
                    >
                      <GripVertical className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </span>
                    <span className="shrink-0 w-4 text-[10.5px] font-semibold tabular-nums text-slate-400 dark:text-slate-500">
                      {idx + 1}.
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11.5px] font-medium leading-tight truncate">
                        {meta.label}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                        {meta.hint}
                      </p>
                    </div>
                    <div className="shrink-0 flex items-center gap-0.5">
                      <button
                        type="button"
                        aria-label={`Move ${meta.label} up`}
                        disabled={!canReorder || idx === 0}
                        onClick={() => handleMoveGuestSection(idx, idx - 1)}
                        className="w-6 h-6 rounded-md inline-flex items-center justify-center text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors motion-reduce:transition-none"
                      >
                        <ArrowUp className="w-3 h-3" strokeWidth={1.85} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${meta.label} down`}
                        disabled={!canReorder || idx === resolvedGuestOrder.length - 1}
                        onClick={() => handleMoveGuestSection(idx, idx + 1)}
                        className="w-6 h-6 rounded-md inline-flex items-center justify-center text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors motion-reduce:transition-none"
                      >
                        <ArrowDown className="w-3 h-3" strokeWidth={1.85} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {isReadOnly ? (
              <p className="mt-1.5 px-1 text-[10px] text-slate-500 dark:text-slate-400">
                Read-only role — section order cannot be modified.
              </p>
            ) : null}
          </div>,
          document.body
        )
      : null;

  const headerControls = (
    <div className="flex items-center justify-end gap-1.5 min-w-0 flex-1">
      <div
        className={
          inlineHeaderTitle || sharedStage
            ? 'flex-1 min-w-[104px] max-w-[205px] ml-auto'
            : 'flex-1 min-w-0'
        }
      >
        <SalonSelect
          aria-label="Preview RSVP by function group"
          value={audienceKey}
          onChange={(e) => setAudienceKey(e.target.value)}
          className="h-7 w-full rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-[11.5px] font-medium"
        >
          <option value="default">All Ceremonies (Draft)</option>
          {functionGroups.map((g, idx) => {
            const gid = String(g?.groupId || g?.tierId || `fg_${idx + 1}`);
            return (
              <option key={gid} value={`fg:${gid}`}>
                Group: {g?.label || `Group ${idx + 1}`}
              </option>
            );
          })}
        </SalonSelect>
      </div>
    </div>
  );

  const bannerContent =
    activeGroup || isDirty ? (
      <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-teal-500/10 border border-teal-500/25 text-[11px] text-teal-800 dark:text-teal-200">
        <span className="font-semibold truncate">
          {activeGroup
            ? `${activeGroup.label} · ${Array.isArray(activeGroup.ceremonyIds) ? activeGroup.ceremonyIds.length : 0} ceremonies`
            : 'Live Draft · Unsaved edits shown'}
        </span>
        <span className="shrink-0 font-medium">
          {isDirty && activeGroup ? 'Unsaved' : 'RSVP Preview'}
        </span>
      </div>
    ) : null;

  const rsvpScreenBody = (
    <div
      ref={scrollRef}
      data-testid="rsvp-rules-preview-scroll"
      className="relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain scrollbar-none"
    >
      <InviteRsvpScrollableSection
        wedding={previewWeddingWithOrder}
        ceremonies={ceremonies}
        activeFunctionGroupId={activeFunctionGroupId}
        coupleLabel={coupleLabel}
        dateRangeLabel={dateRangeLabel}
        venueCity={venueCity}
        sacredCrest={sacredCrest}
        greetingLine={greetingLine}
        selectedOrigin={selectedOrigin}
        onChangeOrigin={setSelectedOrigin}
      />
    </div>
  );

  if (sharedStage) {
    return (
      <>
        {sharedStage.headerLeadingSlot && orderTriggerButton
          ? createPortal(orderTriggerButton, sharedStage.headerLeadingSlot)
          : null}
        {sharedStage.headerControlsSlot
          ? createPortal(
              <SmoothPreviewSwap fadeKey="rsvp-hdr" className="w-full flex items-center justify-end">
                {headerControls}
              </SmoothPreviewSwap>,
              sharedStage.headerControlsSlot
            )
          : null}
        {sharedStage.bannerSlot && bannerContent
          ? createPortal(bannerContent, sharedStage.bannerSlot)
          : null}
        {sharedStage.screenSlot
          ? createPortal(
              <SmoothPreviewSwap
                fadeKey="rsvp-screen"
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
              >
                {rsvpScreenBody}
              </SmoothPreviewSwap>,
              sharedStage.screenSlot
            )
          : null}
        {orderPopoverPortal}
      </>
    );
  }

  return (
    <aside
      data-testid="rsvp-rules-live-preview-pane"
      className={`${previewGlassStyles.previewCanvasGlass} min-w-0 flex flex-col rounded-2xl p-3 gap-2 overflow-hidden`}
    >
      <div className="shrink-0 space-y-1.5">
        <div className="h-8 flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0 shrink-0">
            {inlineHeaderTitle}
            {orderTriggerButton}
          </div>
          {headerControls}
        </div>
        {bannerContent}
      </div>

      <div
        ref={stageRef}
        data-testid="rsvp-rules-preview-phone-stage"
        className="w-full flex items-start justify-center overflow-visible py-4 px-3"
      >
        <div
          style={{
            width: `${fitMetrics.width}px`,
            height: `${fitMetrics.height}px`,
          }}
          className="relative shrink-0 overflow-visible"
        >
          <div
            ref={phoneMeasureRef}
            style={{
              width: '294px',
              transform: `scale(${fitMetrics.scale})`,
              transformOrigin: 'top left',
            }}
            className="w-[294px]"
          >
            <IPhone18ProFrame
              maxWidthClass="max-w-[294px]"
              statusTone="dark"
              screenClassName="h-[600px] bg-[#FAF6EE] text-[#2E1402]"
            >
              {rsvpScreenBody}
            </IPhone18ProFrame>
          </div>
        </div>
      </div>
      {orderPopoverPortal}
    </aside>
  );
};
