'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  X,
  ArrowRight,
  Check,
  ChevronRight,
  ChevronUp,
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
import { Customer, TabType } from '@/types';
import {
  dispatchStudioCommand,
  StudioCommandPayload,
  SuggestionCategory,
  SuggestionItem,
} from './useSuggestionsEngine';
import type { PageGuideEntry } from './pageGuidanceCatalog';
import type { PageFrictionSignal } from './usePageFrictionDetector';
import styles from './NextStepPopup.module.css';

export interface SuggestionNavigationTarget {
  targetTab?: TabType;
  verticalSubTab?: string;
  weddingSubTab?: string;
  openSettingsSection?: 'integrations' | 'billing';
  externalUrl?: string;
  customer?: Customer | null;
  studioCommand?: StudioCommandPayload;
}

interface NextStepPopupProps {
  isVisible: boolean;
  isDarkMode?: boolean;
  activeTab?: TabType;
  activeVertical?: string;
  isMobileChat?: boolean;
  suggestions: SuggestionItem[];
  pageGuide?: PageGuideEntry;
  frictionSignal?: PageFrictionSignal | null;
  onDismissPopup: (dismissedItem: SuggestionItem) => void;
  onDismissFriction?: (signal: PageFrictionSignal) => void;
  onMutePageGuide?: (pageKey: string) => void;
  onMarkStepDone: (id: string) => void;
  onSnoozeStep?: (id: string, durationMs?: number) => void;
  onNavigateTab: (tab: TabType) => void;
  onSelectCustomer?: (customer: Customer | null) => void;
  onExecuteTarget?: (target: SuggestionNavigationTarget) => void;
}

function getAnchorVisuals(category: SuggestionCategory): {
  squircleClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (category) {
    case 'Chats':
      return {
        squircleClass: 'bg-[#25D366] text-white shadow-[0_2px_6px_rgba(37,211,102,0.28)]',
        Icon: MessageSquare,
      };
    case 'Automate':
      return {
        squircleClass: 'bg-[#008069] text-white shadow-[0_2px_6px_rgba(0,128,105,0.28)]',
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

export const NextStepPopup: React.FC<NextStepPopupProps> = ({
  isVisible,
  activeTab,
  activeVertical,
  isMobileChat = false,
  suggestions,
  pageGuide,
  frictionSignal = null,
  onDismissPopup,
  onDismissFriction,
  onMutePageGuide,
  onMarkStepDone,
  onSnoozeStep,
  onNavigateTab,
  onSelectCustomer,
  onExecuteTarget,
}) => {
  const [studioRightOccupied, setStudioRightOccupied] = useState(false);
  const [splitInspectorOccupied, setSplitInspectorOccupied] = useState(false);
  const [posCartBarVisible, setPosCartBarVisible] = useState(false);
  const [isMobileExpanded, setIsMobileExpanded] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePosCartBar = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ visible?: boolean }>;
      setPosCartBarVisible(Boolean(customEvt.detail?.visible));
    };
    window.addEventListener('tharo:pos_cart_bar_visibility', handlePosCartBar);
    return () => window.removeEventListener('tharo:pos_cart_bar_visibility', handlePosCartBar);
  }, []);
  const currentPageKey = frictionSignal?.pageKey ?? pageGuide?.key ?? String(activeTab || '');
  const currentSignalId = frictionSignal?.id ?? null;
  const [manualGuideState, setManualGuideState] = useState<{
    pageKey: string;
    signalId: string | null;
    open: boolean;
  } | null>(null);

  const isGuideMode =
    manualGuideState &&
    manualGuideState.pageKey === currentPageKey &&
    manualGuideState.signalId === currentSignalId
      ? manualGuideState.open
      : Boolean(frictionSignal);

  const setShowGuideMode = useCallback(
    (open: boolean) => {
      setManualGuideState({
        pageKey: currentPageKey,
        signalId: currentSignalId,
        open,
      });
    },
    [currentPageKey, currentSignalId]
  );

  useEffect(() => {
    const onPanelState = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ occupied?: boolean }>;
      setStudioRightOccupied(Boolean(customEvt.detail?.occupied));
    };
    window.addEventListener('tharo:studio_right_panel', onPanelState);
    return () => window.removeEventListener('tharo:studio_right_panel', onPanelState);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    let debounceTimer: number | null = null;
    let rafId = 0;

    const measureSplitInspector = () => {
      const candidates = document.querySelectorAll<HTMLElement>(
        '[data-paged-form-root="true"], [data-adaptive-right-inspector="true"], [data-wedding-right-drawer="true"]'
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
        rafId = window.requestAnimationFrame(measureSplitInspector);
      }, 120);
    };

    measureSplitInspector();
    const observer = new MutationObserver(scheduleSync);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', scheduleSync);
    window.addEventListener('tharo:right-drawer-state', scheduleSync);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('tharo:right-drawer-state', scheduleSync);
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [activeTab]);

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
      if (target.customer && onSelectCustomer) {
        onSelectCustomer(target.customer);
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
      if (target.studioCommand) {
        dispatchStudioCommand(target.studioCommand);
      }
    },
    [onExecuteTarget, onSelectCustomer, onNavigateTab]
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

  const shouldYieldStudioPanel = activeTab === 'automation' && studioRightOccupied;
  const shouldYieldRightPanel = shouldYieldStudioPanel || splitInspectorOccupied;
  const showGuideView = isGuideMode && Boolean(pageGuide);
  const shouldRender = isVisible && (activeItem !== null || (Boolean(frictionSignal) && Boolean(pageGuide)));

  const isSalonMobileMode = activeVertical === 'salon';

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {shouldRender && (activeItem !== null || (Boolean(frictionSignal) && Boolean(pageGuide))) && (
          <motion.aside
            key="next-step-popup"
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
            className={`fixed z-30 select-none transform-gpu will-change-transform transition-[right,bottom] duration-200 ${
              isSalonMobileMode
                ? shouldYieldRightPanel
                  ? `left-3 right-3 ${posCartBarVisible ? 'bottom-[calc(62px+max(0.75rem,env(safe-area-inset-bottom))+78px)]' : 'bottom-[calc(62px+max(0.75rem,env(safe-area-inset-bottom))+10px)]'} md:left-auto md:w-[372px] md:right-5 md:bottom-24 lg:bottom-5 lg:right-[436px] xl:right-[440px] block`
                  : isMobileChat
                    ? 'hidden xl:block xl:bottom-5 xl:right-5 xl:w-[372px]'
                    : `left-3 right-3 ${posCartBarVisible ? 'bottom-[calc(62px+max(0.75rem,env(safe-area-inset-bottom))+78px)]' : 'bottom-[calc(62px+max(0.75rem,env(safe-area-inset-bottom))+10px)]'} md:left-auto md:w-[372px] md:right-5 md:bottom-24 lg:bottom-5 lg:right-5 block`
                : `w-[372px] max-w-[calc(100vw-2rem)] ${
                    shouldYieldRightPanel
                      ? 'bottom-24 right-4 sm:right-5 lg:bottom-5 lg:right-[436px] xl:right-[440px] block'
                      : isMobileChat
                        ? 'hidden xl:block xl:bottom-5 xl:right-5'
                        : 'bottom-24 right-4 sm:right-5 lg:bottom-5 lg:right-5 block'
                  }`
              }`}
          >
            {isSalonMobileMode && showGuideView && pageGuide && (
              <div className="md:hidden mobile-keyboard-hide">
                {isMobileExpanded && (
                  <div className={`${styles.surfaceGlass} mb-1.5 rounded-2xl p-3 space-y-2.5 max-h-[42dvh] overflow-y-auto overscroll-contain shadow-xl`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <span className="text-[11px] font-semibold text-[#008069] dark:text-[#00a884]">
                          Page Guide · {pageGuide.pageLabel}
                        </span>
                        <h3 className="text-[13px] font-semibold leading-snug text-slate-900 dark:text-zinc-50 whitespace-normal break-words">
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
                          className="h-6 px-2 rounded-full text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.1] shrink-0 cursor-pointer"
                        >
                          Back
                        </button>
                      )}
                    </div>

                    <p className="text-[11.5px] leading-snug text-slate-600 dark:text-zinc-300">
                      {frictionSignal ? frictionSignal.detail : pageGuide.whenStuckHint}
                    </p>

                    <div className="space-y-1.5">
                      {pageGuide.steps.slice(0, 3).map((step, idx) => (
                        <div
                          key={step.id}
                          className="rounded-xl bg-black/[0.035] dark:bg-white/[0.05] px-2.5 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-[11.5px] font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words tabular-nums">
                              {idx + 1}. {step.title}
                            </div>
                          </div>
                          {step.actionLabel && (
                            <button
                              type="button"
                              onClick={() => {
                                setIsMobileExpanded(false);
                                dispatchTarget({
                                  targetTab: step.targetTab,
                                  verticalSubTab: step.verticalSubTab,
                                  weddingSubTab: step.weddingSubTab,
                                  openSettingsSection: step.openSettingsSection,
                                  studioCommand: step.studioCommand,
                                });
                              }}
                              className="h-7 px-2.5 rounded-lg bg-white/90 dark:bg-white/10 text-[11px] font-semibold text-[#008069] dark:text-[#00a884] shrink-0 cursor-pointer"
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
                        onClick={() => {
                          setIsMobileExpanded(false);
                          onNavigateTab('suggestions');
                        }}
                        className="h-7 px-3 rounded-full bg-[#008069] hover:bg-[#00705b] dark:bg-[#00a884] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Compass className="w-3 h-3" />
                        <span>All Steps</span>
                      </button>
                      <div className="flex items-center gap-1">
                        {onMutePageGuide && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsMobileExpanded(false);
                              onMutePageGuide(currentPageKey);
                              if (frictionSignal && onDismissFriction) onDismissFriction(frictionSignal);
                              setShowGuideMode(false);
                            }}
                            className="h-7 px-2.5 rounded-full text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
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
                            className="h-7 px-2.5 rounded-full text-[11px] font-medium text-slate-700 dark:text-zinc-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                          >
                            Next Step
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div
                  className={`${styles.surfaceGlass} h-[54px] max-h-[58px] px-2.5 rounded-2xl flex items-center justify-between gap-2 shadow-lg`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div
                      className="w-7 h-7 rounded-lg shrink-0 flex items-center justify-center bg-[#008069]/12 text-[#008069] dark:bg-[#00a884]/20 dark:text-[#00a884]"
                      aria-hidden="true"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsMobileExpanded((prev) => !prev)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                      title={frictionSignal ? frictionSignal.headline : pageGuide.headline}
                    >
                      <div className="text-[12px] font-semibold text-slate-900 dark:text-zinc-50 truncate">
                        <span className="text-[#008069] dark:text-[#00a884] mr-1">
                          Guide ·
                        </span>
                        <span>{frictionSignal ? frictionSignal.headline : pageGuide.headline}</span>
                      </div>
                    </button>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsMobileExpanded((prev) => !prev)}
                      className="h-7 px-2.5 rounded-full bg-[#008069] hover:bg-[#00705b] dark:bg-[#00a884] text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{isMobileExpanded ? 'Hide' : 'Guide'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsMobileExpanded((prev) => !prev)}
                      aria-label={isMobileExpanded ? 'Collapse page guide' : 'Expand page guide'}
                      aria-expanded={isMobileExpanded}
                      className="w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.1] cursor-pointer shrink-0"
                    >
                      <ChevronUp
                        className={`w-3.5 h-3.5 transition-transform duration-150 ${
                          isMobileExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={handleCloseCard}
                      aria-label="Dismiss page guide"
                      className="w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.1] cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {isSalonMobileMode && activeItem && !showGuideView && (
              <div className="md:hidden mobile-keyboard-hide">
                {isMobileExpanded && (
                  <div className={`${styles.surfaceGlass} mb-1.5 rounded-2xl p-2.5 space-y-2 shadow-xl`}>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                      <span className="truncate">{activeItem.contextLabel}</span>
                      {suggestions.length > 1 && (
                        <span className="shrink-0 tabular-nums">
                          {safeIndex + 1} of {suggestions.length}
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] leading-snug text-slate-700 dark:text-zinc-200">
                      {activeItem.description}
                    </p>
                    <div className="flex items-center flex-wrap gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsMobileExpanded(false);
                          onMarkStepDone(activeItem.id);
                        }}
                        className={`${styles.subtleAction} h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 text-slate-700 dark:text-zinc-200 cursor-pointer`}
                      >
                        <Check className="w-3 h-3 shrink-0" />
                        <span>Done</span>
                      </button>
                      {onSnoozeStep && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsMobileExpanded(false);
                            onSnoozeStep(activeItem.id, 2 * 60 * 60 * 1000);
                          }}
                          className="h-7 px-2 rounded-full text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>2h</span>
                        </button>
                      )}
                      {pageGuide && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsMobileExpanded(true);
                            setShowGuideMode(true);
                          }}
                          className="h-7 px-2 rounded-full text-[11px] font-medium text-slate-700 dark:text-zinc-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1 cursor-pointer"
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
                          className="h-7 px-2 rounded-full text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <span>Next</span>
                          <ChevronRight className="w-3 h-3 shrink-0" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setIsMobileExpanded(false);
                          onNavigateTab('suggestions');
                        }}
                        className="h-7 px-2 rounded-full text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Compass className="w-3 h-3 shrink-0" />
                        <span>All</span>
                      </button>
                    </div>
                  </div>
                )}

                {(() => {
                  const { squircleClass, Icon } = getAnchorVisuals(activeItem.category);
                  const compactPrefix = /sla/i.test(activeItem.contextLabel)
                    ? 'SLA'
                    : activeItem.contextLabel;
                  return (
                    <div
                      className={`${styles.surfaceGlass} h-[54px] max-h-[58px] px-2.5 rounded-2xl flex items-center justify-between gap-2 shadow-lg`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <div
                          className={`w-7 h-7 rounded-lg shrink-0 flex items-center justify-center ${squircleClass}`}
                          aria-hidden="true"
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsMobileExpanded((prev) => !prev)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                          title={activeItem.title}
                        >
                          <div className="text-[12px] font-semibold text-slate-900 dark:text-zinc-50 truncate">
                            <span
                              className={
                                activeItem.phase === 'urgent'
                                  ? 'text-rose-600 dark:text-rose-400 mr-1'
                                  : 'text-[#008069] dark:text-[#00a884] mr-1'
                              }
                            >
                              {compactPrefix} ·
                            </span>
                            <span>{activeItem.title}</span>
                          </div>
                        </button>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={handlePrimaryAction}
                          className="h-7 px-2.5 rounded-full bg-[#008069] hover:bg-[#00705b] dark:bg-[#00a884] text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <span>{activeItem.actionLabel}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsMobileExpanded((prev) => !prev)}
                          aria-label={isMobileExpanded ? 'Collapse details' : 'Expand controls'}
                          aria-expanded={isMobileExpanded}
                          className="w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.1] cursor-pointer shrink-0"
                        >
                          <ChevronUp
                            className={`w-3.5 h-3.5 transition-transform duration-150 ${
                              isMobileExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={handleCloseCard}
                          aria-label="Dismiss notification"
                          className="w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.1] cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            <div className={`${styles.popupWrapper} ${isSalonMobileMode ? 'hidden md:block' : ''}`}>
              {/* Stationary Top-Left Specular Glass Dismiss Button (zero hover scale/shift) */}
              <button
                type="button"
                onClick={handleCloseCard}
                title={frictionSignal ? 'Close Guide' : 'Move to Notifications'}
                aria-label={frictionSignal ? 'Close page guide' : 'Dismiss suggestion to Notifications'}
                data-testid="next-step-dismiss"
                className={`${styles.cornerDismiss} ${styles.pillGlass} absolute -top-2 -left-2 z-30 w-[22px] h-[22px] rounded-full flex items-center justify-center cursor-pointer text-slate-700 hover:text-slate-900 dark:text-amber-100/90 dark:hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] dark:focus-visible:ring-[#00a884]`}
              >
                <X className="w-3 h-3" strokeWidth={2.5} />
              </button>

              {/* Floating Optical Liquid Glass Card Surface */}
              <div
                className={`${styles.surfaceGlass} relative z-10 rounded-[20px] p-3.5 space-y-3 transition-colors duration-150`}
              >
                {showGuideView && pageGuide ? (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <span className="text-[11px] font-semibold text-[#008069] dark:text-[#00a884]">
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
                          className="h-6 px-2 rounded-full text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-black/[0.06] dark:hover:bg-white/[0.1] shrink-0 cursor-pointer"
                        >
                          Back
                        </button>
                      )}
                    </div>

                    <p className="text-[12px] leading-relaxed text-slate-600 dark:text-zinc-300">
                      {frictionSignal ? frictionSignal.detail : pageGuide.whenStuckHint}
                    </p>

                    <div className="space-y-1.5 max-h-44 overflow-y-auto overscroll-contain scrollbar-none">
                      {pageGuide.steps.slice(0, 3).map((step, idx) => (
                        <div
                          key={step.id}
                          className="rounded-xl bg-black/[0.035] dark:bg-white/[0.05] px-2.5 py-2 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-[11.5px] font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words tabular-nums">
                              {idx + 1}. {step.title}
                            </div>
                            <div className="text-[11px] leading-snug text-slate-600 dark:text-zinc-400">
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
                              className="h-6 px-2 rounded-lg bg-white/85 dark:bg-white/10 text-[10.5px] font-semibold text-[#008069] dark:text-[#00a884] shrink-0 cursor-pointer hover:bg-white"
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
                        className="h-7 px-3 rounded-full bg-[#008069] hover:bg-[#00705b] dark:bg-[#00a884] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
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
                            title="Don't auto-open page guide here"
                            className="h-7 px-2.5 rounded-full text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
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
                            className="h-7 px-2.5 rounded-full text-[11.5px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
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
                                className={`text-[11.5px] font-medium truncate ${activeItem.phase === 'urgent'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : activeItem.phase === 'after'
                                      ? 'text-[#008069] dark:text-[#00a884]'
                                      : 'text-slate-500 dark:text-zinc-400'
                                  }`}
                              >
                                {activeItem.contextLabel}
                              </span>
                              {suggestions.length > 1 && (
                                <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 shrink-0 tabular-nums">
                                  {safeIndex + 1} of {suggestions.length}
                                </span>
                              )}
                            </div>

                            <h3 className="text-[13.5px] font-semibold leading-snug text-slate-900 dark:text-zinc-50 whitespace-normal break-words">
                              {activeItem.title}
                            </h3>

                            <p className="text-[12.5px] leading-[1.4] text-slate-600 dark:text-zinc-300 max-h-14 overflow-y-auto scrollbar-none">
                              {activeItem.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-1.5 pt-0.5 flex-wrap">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={handlePrimaryAction}
                              className="h-7 px-3 rounded-full bg-[#008069] hover:bg-[#00705b] dark:bg-[#00a884] dark:hover:bg-[#009474] text-white text-[12px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors active:scale-[0.98] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] dark:focus-visible:ring-[#00a884]"
                            >
                              <span>{activeItem.actionLabel}</span>
                              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                            </button>

                            <button
                              type="button"
                              onClick={() => onMarkStepDone(activeItem.id)}
                              title="Mark step completed"
                              className={`${styles.subtleAction} h-7 px-2.5 rounded-full text-[11.5px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-slate-700 hover:text-slate-900 dark:text-zinc-200 dark:hover:text-white transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069]`}
                            >
                              <Check className="w-3 h-3 shrink-0" />
                              <span>Done</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {onSnoozeStep && (
                              <button
                                type="button"
                                onClick={() => onSnoozeStep(activeItem.id, 2 * 60 * 60 * 1000)}
                                title="Snooze this suggestion for 2 hours"
                                className="h-7 px-2 rounded-full text-[11px] font-medium text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                              >
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>2h</span>
                              </button>
                            )}

                            {pageGuide && (
                              <button
                                type="button"
                                onClick={() => setShowGuideMode(true)}
                                title={`Confused on ${pageGuide.pageLabel}? View step guide`}
                                className="h-7 px-2 rounded-full text-[11.5px] font-medium text-slate-700 hover:text-slate-900 dark:text-zinc-200 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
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
                                title="Show next recommendation"
                                className="h-7 px-2 rounded-full text-[11.5px] font-medium text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069]"
                              >
                                <span>Next</span>
                                <ChevronRight className="w-3 h-3 shrink-0" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => onNavigateTab('suggestions')}
                              title="Open full Suggestions hub"
                              aria-label="All suggestions"
                              className="h-7 px-2 rounded-full text-[11.5px] font-medium text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069]"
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
