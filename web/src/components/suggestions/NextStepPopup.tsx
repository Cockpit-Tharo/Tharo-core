'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  X,
  ArrowRight,
  Check,
  ChevronRight,
  Compass,
  MessageSquare,
  Workflow,
  FileText,
  Users,
  Megaphone,
  ShieldCheck,
} from 'lucide-react';
import { Customer, TabType } from '@/types';
import {
  dispatchStudioCommand,
  SuggestionCategory,
  SuggestionItem,
} from './useSuggestionsEngine';
import styles from './NextStepPopup.module.css';

interface NextStepPopupProps {
  isVisible: boolean;
  isDarkMode?: boolean;
  activeTab?: TabType;
  isMobileChat?: boolean;
  suggestions: SuggestionItem[];
  onDismissPopup: (dismissedItem: SuggestionItem) => void;
  onMarkStepDone: (id: string) => void;
  onNavigateTab: (tab: TabType) => void;
  onSelectCustomer?: (customer: Customer | null) => void;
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
  isMobileChat = false,
  suggestions,
  onDismissPopup,
  onMarkStepDone,
  onNavigateTab,
  onSelectCustomer,
}) => {
  const [studioRightOccupied, setStudioRightOccupied] = useState(false);

  useEffect(() => {
    const onPanelState = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ occupied?: boolean }>;
      setStudioRightOccupied(Boolean(customEvt.detail?.occupied));
    };
    window.addEventListener('tharo:studio_right_panel', onPanelState);
    return () => window.removeEventListener('tharo:studio_right_panel', onPanelState);
  }, []);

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

  const handlePrimaryAction = useCallback(() => {
    if (!activeItem) return;
    if (activeItem.customer && onSelectCustomer) {
      onSelectCustomer(activeItem.customer);
    }
    if (activeItem.weddingSubTab && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('tharo:wedding-navigate', {
          detail: { tab: activeItem.targetTab, subTab: activeItem.weddingSubTab },
        })
      );
    } else {
      onNavigateTab(activeItem.targetTab);
    }
    if (activeItem.studioCommand) {
      dispatchStudioCommand(activeItem.studioCommand);
    }
  }, [activeItem, onSelectCustomer, onNavigateTab]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape' && activeItem) {
        e.stopPropagation();
        onDismissPopup(activeItem);
      }
    },
    [activeItem, onDismissPopup]
  );

  const shouldYieldStudioPanel = activeTab === 'automation' && studioRightOccupied;
  const shouldRender = isVisible && activeItem !== null;

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {shouldRender && activeItem && (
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
            className={`fixed z-30 w-[356px] max-w-[calc(100vw-2rem)] select-none transform-gpu will-change-transform transition-[right,bottom] duration-200 ${shouldYieldStudioPanel
                ? 'hidden xl:block xl:bottom-5 xl:right-[428px]'
                : isMobileChat
                  ? 'hidden xl:block xl:bottom-5 xl:right-5'
                  : 'bottom-24 right-4 sm:right-5 lg:bottom-5 lg:right-5 block'
              }`}
          >
            <div className={styles.popupWrapper}>
              {/* Stationary Top-Left Specular Glass Dismiss Button (zero hover scale/shift) */}
              <button
                type="button"
                onClick={() => onDismissPopup(activeItem)}
                title="Move to Notifications"
                aria-label="Dismiss suggestion to Notifications"
                data-testid="next-step-dismiss"
                className={`${styles.cornerDismiss} ${styles.pillGlass} absolute -top-2 -left-2 z-30 w-[22px] h-[22px] rounded-full flex items-center justify-center cursor-pointer text-slate-700 hover:text-slate-900 dark:text-amber-100/90 dark:hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] dark:focus-visible:ring-[#00a884]`}
              >
                <X className="w-3 h-3" strokeWidth={2.5} />
              </button>

              {/* Floating Optical Liquid Glass Card Surface */}
              <div
                className={`${styles.surfaceGlass} relative z-10 rounded-[20px] p-3.5 space-y-3 transition-colors duration-150`}
              >
                {(() => {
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

                          <h3 className="text-[13.5px] font-semibold leading-snug text-slate-900 dark:text-zinc-50">
                            {activeItem.title}
                          </h3>

                          <p className="text-[12.5px] leading-[1.4] text-slate-600 dark:text-zinc-300 line-clamp-2">
                            {activeItem.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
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
                })()}
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};

