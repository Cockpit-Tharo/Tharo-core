'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  X,
  ArrowRight,
  Check,
  ChevronRight,
  Compass,
  HelpCircle,
  MessageSquare,
  Workflow,
  FileText,
  Users,
  Megaphone,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { TabType } from '@/types';
import {
  SuggestionCategory,
  SuggestionItem,
} from '@/components/suggestions/useSuggestionsEngine';
import type { PageGuideEntry } from '@/components/suggestions/pageGuidanceCatalog';
import type { PageFrictionSignal } from '@/components/suggestions/usePageFrictionDetector';
import type { SuggestionNavigationTarget } from '@/components/suggestions/NextStepPopup';
import styles from './WeddingNextStepPopup.module.css';

interface WeddingNextStepPopupProps {
  isVisible: boolean;
  isDarkMode?: boolean;
  activeTab: TabType;
  isMobileChat?: boolean;
  isRightDrawerOccupied?: boolean;
  suggestions: SuggestionItem[];
  pageGuide?: PageGuideEntry;
  frictionSignal?: PageFrictionSignal | null;
  onDismissFriction?: (signal: PageFrictionSignal) => void;
  onMutePageGuide?: (pageKey: string) => void;
  onDismissPopup: (dismissedItem: SuggestionItem) => void;
  onMarkStepDone: (id: string) => void;
  onSnoozeStep?: (id: string, durationMs?: number) => void;
  onNavigateTab: (tab: TabType) => void;
  onExecuteTarget?: (target: SuggestionNavigationTarget) => void;
}

function getAnchorVisuals(category: SuggestionCategory) {
  switch (category) {
    case 'Chats':
      return {
        squircleClass: 'bg-emerald-600 text-white shadow-[0_2px_6px_rgba(5,150,105,0.28)]',
        Icon: MessageSquare,
      };
    case 'Automate':
      return {
        squircleClass: 'bg-teal-700 text-white shadow-[0_2px_6px_rgba(15,118,110,0.28)]',
        Icon: Workflow,
      };
    case 'Templates':
      return {
        squircleClass: 'bg-sky-600 text-white shadow-[0_2px_6px_rgba(2,132,199,0.28)]',
        Icon: FileText,
      };
    case 'Contacts':
      return {
        squircleClass: 'bg-amber-600 text-white shadow-[0_2px_6px_rgba(217,119,6,0.28)]',
        Icon: Users,
      };
    case 'Campaigns':
      return {
        squircleClass: 'bg-rose-600 text-white shadow-[0_2px_6px_rgba(225,29,72,0.28)]',
        Icon: Megaphone,
      };
    case 'Account':
    default:
      return {
        squircleClass: 'bg-zinc-700 text-white shadow-[0_2px_6px_rgba(63,63,70,0.28)]',
        Icon: ShieldCheck,
      };
  }
}

export const WeddingNextStepPopup: React.FC<WeddingNextStepPopupProps> = ({
  isVisible,
  isDarkMode = false,
  activeTab,
  isMobileChat = false,
  isRightDrawerOccupied = false,
  suggestions,
  pageGuide,
  frictionSignal,
  onDismissFriction,
  onMutePageGuide,
  onDismissPopup,
  onMarkStepDone,
  onSnoozeStep,
  onNavigateTab,
  onExecuteTarget,
}) => {
  const [splitInspectorOccupied, setSplitInspectorOccupied] = useState(false);
  const [manualGuideOpenForKey, setManualGuideOpenForKey] = useState<string | null>(null);
  const currentPageKey = pageGuide?.key ?? '';
  const isGuideMode = Boolean(frictionSignal) || manualGuideOpenForKey === currentPageKey;

  const setShowGuideMode = useCallback(
    (open: boolean) => {
      setManualGuideOpenForKey(open ? currentPageKey : null);
    },
    [currentPageKey]
  );

  useEffect(() => {
    if (typeof document === 'undefined' || !isVisible) return;
    let debounceTimer: number | null = null;
    let rafId = 0;

    const measureRightDrawers = () => {
      const candidates = document.querySelectorAll<HTMLElement>(
        '[data-adaptive-right-inspector="true"], [data-wedding-right-drawer="true"]'
      );
      if (candidates.length === 0) {
        setSplitInspectorOccupied(false);
        return;
      }
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      let occupied = false;
      for (const el of Array.from(candidates)) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 120 && rect.height > 120 && rect.right >= vw - 80 && rect.left >= vw * 0.35) {
          occupied = true;
          break;
        }
      }
      setSplitInspectorOccupied(occupied);
    };

    const scheduleSync = () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        if (rafId) window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(measureRightDrawers);
      }, 250);
    };

    measureRightDrawers();
    window.addEventListener('resize', scheduleSync);
    window.addEventListener('tharo:right-drawer-state', scheduleSync);
    return () => {
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('tharo:right-drawer-state', scheduleSync);
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [activeTab, isVisible]);

  const topId = suggestions[0]?.id;
  const [cursorState, setCursorState] = useState<{ topId: string | undefined; index: number }>({
    topId,
    index: 0,
  });

  const safeIndex =
    suggestions.length > 0 && cursorState.topId === topId
      ? cursorState.index % suggestions.length
      : 0;
  const activeItem = suggestions[safeIndex] ?? null;

  const dispatchTarget = useCallback(
    (target: SuggestionNavigationTarget) => {
      if (onExecuteTarget) {
        onExecuteTarget(target);
        return;
      }
      if (target.externalUrl && /^https?:\/\//i.test(target.externalUrl) && typeof window !== 'undefined') {
        window.open(target.externalUrl, '_blank', 'noopener,noreferrer');
        return;
      }
      if (target.weddingSubTab && typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('tharo:wedding-navigate', {
            detail: { tab: target.targetTab || 'wedding_os', subTab: target.weddingSubTab },
          })
        );
      } else if (target.targetTab) {
        onNavigateTab(target.targetTab);
      }
    },
    [onExecuteTarget, onNavigateTab]
  );

  const handlePrimaryAction = useCallback(() => {
    if (!activeItem) return;
    dispatchTarget({
      targetTab: activeItem.targetTab,
      verticalSubTab: activeItem.verticalSubTab,
      weddingSubTab: activeItem.weddingSubTab,
      openSettingsSection: activeItem.openSettingsSection,
      externalUrl: activeItem.externalUrl,
      customer: activeItem.customer,
      studioCommand: activeItem.studioCommand,
    });
  }, [activeItem, dispatchTarget]);

  const handleCloseCard = useCallback(() => {
    if (frictionSignal && onDismissFriction) {
      onDismissFriction(frictionSignal);
    }
    if (activeItem) {
      onDismissPopup(activeItem);
    }
  }, [frictionSignal, onDismissFriction, activeItem, onDismissPopup]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape' && (activeItem || frictionSignal)) {
        e.stopPropagation();
        handleCloseCard();
      }
    },
    [activeItem, frictionSignal, handleCloseCard]
  );

  const showGuideView = isGuideMode && Boolean(pageGuide);
  const rightSlotOccupied = isRightDrawerOccupied || splitInspectorOccupied;
  const shouldRender = isVisible && (activeItem !== null || (Boolean(frictionSignal) && Boolean(pageGuide)));

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {shouldRender && (activeItem !== null || (Boolean(frictionSignal) && Boolean(pageGuide))) && (
          <motion.aside
            key="wedding-next-step-popup"
            initial={{ x: '104%', opacity: 0.72, scale: 0.98 }}
            animate={{
              x: 0,
              opacity: 1,
              scale: 1,
              transition: {
                x: { type: 'spring', stiffness: 360, damping: 34, mass: 0.8 },
                opacity: { duration: 0.18, ease: 'easeOut' },
                scale: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
              },
            }}
            exit={{
              x: '104%',
              opacity: 0,
              scale: 0.98,
              transition: {
                x: { duration: 0.2, ease: [0.32, 0.72, 0, 1] },
                opacity: { duration: 0.15, ease: 'easeIn' },
                scale: { duration: 0.18, ease: [0.32, 0.72, 0, 1] },
              },
            }}
            onKeyDown={handleKeyDown}
            role="complementary"
            aria-label="Next step guide"
            data-testid="next-step-popup"
            className={`${isDarkMode ? 'dark ' : ''}fixed z-30 select-none transform-gpu will-change-transform transition-[right,bottom] duration-200 w-[368px] max-w-[calc(100vw-2rem)] ${
              rightSlotOccupied
                ? 'bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-4 sm:right-5 lg:bottom-5 lg:right-[396px] xl:right-[420px] 2xl:right-[436px] block'
                : isMobileChat
                ? 'hidden xl:block xl:bottom-5 xl:right-5'
                : 'bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-4 sm:right-5 lg:bottom-5 lg:right-5 block'
            }`}
          >
            <div className={styles.popupWrapper}>
              <button
                type="button"
                onClick={handleCloseCard}
                title={frictionSignal ? 'Close Guide' : 'Move to Notifications'}
                aria-label={frictionSignal ? 'Close page guide' : 'Dismiss suggestion to Notifications'}
                data-testid="next-step-dismiss"
                className={`${styles.cornerDismiss} ${styles.pillGlass} absolute -top-2 -left-2 z-30 w-[22px] h-[22px] rounded-full flex items-center justify-center cursor-pointer text-slate-700 hover:text-slate-950 dark:text-zinc-200 dark:hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] dark:focus-visible:ring-[#00a884]`}
              >
                <X className="w-3 h-3" strokeWidth={2.5} />
              </button>

              <div className={`${styles.surfaceGlass} relative z-10 rounded-[20px] p-3.5 space-y-3 transition-colors duration-150`}>
                {showGuideView && pageGuide ? (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <span className="text-[11px] font-semibold text-[#0f766e] dark:text-teal-300">
                          Page Guide · {pageGuide.pageLabel}
                        </span>
                        <h3 className="text-[13.5px] font-semibold leading-snug text-slate-900 dark:text-zinc-50 whitespace-normal break-words">
                          {frictionSignal ? frictionSignal.headline : pageGuide.headline}
                        </h3>
                      </div>
                      {activeItem && (
                        <button
                          type="button"
                          onClick={() => {
                            if (frictionSignal && onDismissFriction) onDismissFriction(frictionSignal);
                            setShowGuideMode(false);
                          }}
                          className="tahoe-touch-target relative h-7 sm:h-6 px-2.5 sm:px-2 rounded-full text-[11px] font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.1] shrink-0 cursor-pointer"
                        >
                          Back
                        </button>
                      )}
                    </div>

                    <p className="text-[12px] leading-relaxed text-slate-700 dark:text-zinc-300">
                      {frictionSignal ? frictionSignal.detail : pageGuide.whenStuckHint}
                    </p>

                    <div className="space-y-1.5 max-h-44 overflow-y-auto overscroll-contain scrollbar-none">
                      {pageGuide.steps.slice(0, 3).map((step, idx) => (
                        <div
                          key={step.id}
                          className={`${styles.stepCard} rounded-xl px-2.5 py-2 flex items-start justify-between gap-2`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-[11.5px] font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words tabular-nums">
                              {idx + 1}. {step.title}
                            </div>
                            <div className="text-[11px] leading-snug text-slate-700 dark:text-zinc-300/90">
                              {step.detail}
                            </div>
                          </div>
                          {step.actionLabel && (
                            <button
                              type="button"
                              onClick={() =>
                                dispatchTarget({
                                  targetTab: step.targetTab,
                                  verticalSubTab: step.verticalSubTab,
                                  weddingSubTab: step.weddingSubTab,
                                  openSettingsSection: step.openSettingsSection,
                                  studioCommand: step.studioCommand,
                                })
                              }
                              className="tahoe-touch-target relative h-7 sm:h-6 px-2.5 sm:px-2 rounded-lg bg-white/85 hover:bg-white dark:bg-[#17181b]/90 dark:hover:bg-[#23252c] border border-slate-900/[0.08] dark:border-white/[0.12] text-[10.5px] font-semibold text-[#008069] dark:text-[#34d399] shrink-0 cursor-pointer transition-colors"
                            >
                              {step.actionLabel}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-1.5 pt-0.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => onNavigateTab('suggestions')}
                        className="tahoe-touch-target relative h-8 sm:h-7 px-3 rounded-full bg-[#008069] hover:bg-[#006e5a] dark:bg-[#00a884] dark:hover:bg-[#009675] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        <span>All Steps</span>
                      </button>
                      <div className="flex items-center gap-1">
                        {onMutePageGuide && (
                          <button
                            type="button"
                            onClick={() => {
                              onMutePageGuide(currentPageKey);
                              if (frictionSignal && onDismissFriction) onDismissFriction(frictionSignal);
                              setShowGuideMode(false);
                            }}
                            className="tahoe-touch-target relative h-8 sm:h-7 px-2.5 rounded-full text-[11px] font-medium text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                          >
                            Mute page
                          </button>
                        )}
                        {activeItem && (
                          <button
                            type="button"
                            onClick={() => {
                              if (frictionSignal && onDismissFriction) onDismissFriction(frictionSignal);
                              setShowGuideMode(false);
                            }}
                            className={`${styles.subtleAction} tahoe-touch-target relative h-8 sm:h-7 px-2.5 rounded-full text-[11px] font-medium text-slate-800 dark:text-zinc-200 cursor-pointer`}
                          >
                            Next Step
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                ) : activeItem ? (
                  (() => {
                    const { squircleClass, Icon } = getAnchorVisuals(activeItem.category);
                    return (
                      <>
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-9 h-9 rounded-[9px] shrink-0 flex items-center justify-center mt-0.5 ${squircleClass}`}
                            aria-hidden="true"
                          >
                            <Icon className="w-4 h-4" />
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-[11.5px] font-medium truncate ${
                                  activeItem.phase === 'urgent'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : activeItem.phase === 'after'
                                    ? 'text-[#008069] dark:text-[#34d399]'
                                    : 'text-slate-600 dark:text-zinc-400'
                                }`}
                              >
                                {activeItem.contextLabel}
                              </span>
                              {suggestions.length > 1 && (
                                <span className="text-[11px] font-medium text-slate-700 dark:text-zinc-300 shrink-0 tabular-nums">
                                  {safeIndex + 1} of {suggestions.length}
                                </span>
                              )}
                            </div>

                            <h3 className="text-[13.5px] font-semibold leading-snug text-slate-900 dark:text-zinc-50 whitespace-normal break-words">
                              {activeItem.title}
                            </h3>

                            <p className="text-[12px] leading-relaxed text-slate-700 dark:text-zinc-300 line-clamp-3">
                              {activeItem.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-1.5 pt-0.5 flex-wrap">
                          <div className="flex items-center gap-1 flex-wrap">
                            <button
                              type="button"
                              onClick={handlePrimaryAction}
                              data-testid="next-step-primary-action"
                              className="tahoe-touch-target relative h-8 sm:h-7 px-3 rounded-full bg-[#008069] hover:bg-[#006e5a] dark:bg-[#00a884] dark:hover:bg-[#009675] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <span>{activeItem.actionLabel}</span>
                              <ArrowRight className="w-3 h-3 shrink-0" />
                            </button>

                            <button
                              type="button"
                              onClick={() => onMarkStepDone(activeItem.id)}
                              data-testid="next-step-mark-done"
                              className={`${styles.subtleAction} tahoe-touch-target relative h-8 sm:h-7 px-2.5 rounded-full text-[11px] font-medium text-slate-800 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer`}
                            >
                              <Check className="w-3 h-3 shrink-0" />
                              <span>Done</span>
                            </button>

                            {onSnoozeStep && (
                              <button
                                type="button"
                                onClick={() => onSnoozeStep(activeItem.id, 2 * 60 * 60 * 1000)}
                                className="tahoe-touch-target relative h-8 sm:h-7 px-2 rounded-full text-[11px] font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] inline-flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>2h</span>
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            {pageGuide && (
                              <button
                                type="button"
                                onClick={() => setShowGuideMode(true)}
                                className="tahoe-touch-target relative h-8 sm:h-7 px-2 rounded-full text-[11px] font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <HelpCircle className="w-3 h-3 shrink-0" />
                                <span>Guide</span>
                              </button>
                            )}

                            {suggestions.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCursorState((prev) => ({
                                    topId,
                                    index: ((prev.topId === topId ? prev.index : 0) + 1) % suggestions.length,
                                  }))
                                }
                                data-testid="next-step-next-btn"
                                className="tahoe-touch-target relative h-8 sm:h-7 px-2 rounded-full text-[11px] font-medium text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                <span>Next</span>
                                <ChevronRight className="w-3 h-3 shrink-0" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => onNavigateTab('suggestions')}
                              data-testid="next-step-all-link"
                              className="tahoe-touch-target relative h-8 sm:h-7 px-2 rounded-full text-[11px] font-medium text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Compass className="w-3 h-3 shrink-0" />
                              <span>All</span>
                            </button>
                          </div>
                        </div>
                      </>
                    );
                  })()
                ) : null}
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
