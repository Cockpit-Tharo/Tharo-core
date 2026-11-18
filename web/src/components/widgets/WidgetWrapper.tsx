'use client';

import React, { useState, useRef, useEffect } from 'react';
import { WidgetDefinition, WidgetSize } from './WidgetRegistry';
import {
  MoreHorizontal,
  X,
  Layers,
  SlidersHorizontal,
  ArrowUpRight,
  Check
} from 'lucide-react';
import styles from './WidgetGlass.module.css';

interface WidgetWrapperProps {
  definition: WidgetDefinition;
  size: WidgetSize;
  onSetSize: (newSize: WidgetSize) => void;
  onRemove: () => void;
  onAddToStack?: () => void;
  onOpenLibrary?: () => void;
  onNavigateSubTab?: (subTab: string) => void;
  children: React.ReactNode;
  isDarkMode?: boolean;
  isInStack?: boolean;
}

const SIZE_LABELS: Record<WidgetSize, string> = {
  sm: 'S',
  md: 'M',
  lg: 'L',
  xl: 'XL'
};

export const WidgetWrapper: React.FC<WidgetWrapperProps> = ({
  definition,
  size,
  onSetSize,
  onRemove,
  onAddToStack,
  onOpenLibrary,
  onNavigateSubTab,
  children,
  isDarkMode = false,
  isInStack = false
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  const handleTouchStart = () => {
    longPressTimer.current = setTimeout(() => {
      setIsMenuOpen(true);
    }, 450);
  };

  const handleTouchEnd = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const sizeClasses = isInStack
    ? 'w-full h-full'
    : size === 'xl'
    ? 'col-span-1 sm:col-span-2 lg:col-span-4 row-span-2 min-h-[388px]'
    : size === 'lg'
    ? 'col-span-1 sm:col-span-2 row-span-2 h-[388px] min-h-[388px]'
    : size === 'md'
    ? 'col-span-1 sm:col-span-2 h-[186px] min-h-[186px]'
    : 'col-span-1 h-[186px] min-h-[186px]';

  const cardSurfaceClass = isDarkMode ? styles.widgetCardDark : styles.widgetCardLight;
  const availableSizeChoices = (['sm', 'md', 'lg', ...(definition.supportedSizes.includes('xl') ? ['xl'] : [])] as WidgetSize[]);

  return (
    <div
      onDoubleClick={() => setIsMenuOpen(true)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`${styles.widgetHost} relative rounded-[22px] p-4 select-none flex flex-col justify-between border border-slate-900/[0.06] dark:border-white/[0.08] shadow-[0_1px_3px_rgba(15,23,42,0.03)] ${sizeClasses} ${cardSurfaceClass}`}
    >
      {/* Stationary Corner Options Trigger */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsMenuOpen((prev) => !prev);
        }}
        className={`${styles.cornerOptionBtn} ${styles.cornerHoverOnly} ${
          isMenuOpen ? styles.cornerHoverOpen : ''
        } absolute top-3 right-3 z-20 w-6 h-6 rounded-full flex items-center justify-center cursor-pointer ${
          isMenuOpen
            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
            : isDarkMode
            ? `${styles.pillGlassDark} text-white/75 hover:text-white`
            : `${styles.pillGlassLight} text-slate-500 hover:text-slate-900`
        }`}
        title="Widget options"
        aria-label={`Options for ${definition.title}`}
      >
        <MoreHorizontal className="w-3.5 h-3.5" />
      </button>

      {/* Floating Tahoe Context Popover Menu */}
      {isMenuOpen && (
        <div
          ref={menuRef}
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-10 right-3 z-40 w-56 rounded-[18px] p-2.5 text-slate-800 dark:text-zinc-100 ${
            isDarkMode ? styles.popoverGlassDark : styles.popoverGlassLight
          }`}
        >
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200/70 dark:border-white/10 px-1">
            <span className="text-[12px] font-semibold text-slate-700 dark:text-zinc-200 truncate">
              {definition.title}
            </span>
            <button
              type="button"
              onClick={() => setIsMenuOpen(false)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              aria-label="Close widget menu"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mb-2.5">
            <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 px-1 mb-1">
              Widget Size
            </div>
            <div
              className={`grid gap-1 p-1 rounded-xl ${
                availableSizeChoices.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
              } ${isDarkMode ? styles.segmentedTrackDark : styles.segmentedTrackLight}`}
            >
              {availableSizeChoices.map((s) => {
                const isSupported = definition.supportedSizes.includes(s);
                const isCurrent = size === s;
                return (
                  <button
                    key={s}
                    type="button"
                    disabled={!isSupported}
                    onClick={() => {
                      onSetSize(s);
                      setIsMenuOpen(false);
                    }}
                    className={`py-1 rounded-lg text-[11px] font-semibold transition-colors flex items-center justify-center gap-0.5 ${
                      !isSupported
                        ? 'opacity-30 cursor-not-allowed text-slate-400'
                        : isCurrent
                        ? 'bg-white dark:bg-zinc-700 text-[#008069] dark:text-emerald-400 shadow-2xs cursor-pointer'
                        : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer'
                    }`}
                  >
                    <span>{SIZE_LABELS[s]}</span>
                    {isCurrent && <Check className="w-2.5 h-2.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-0.5 text-[12px]">
            {definition.targetSubTab && onNavigateSubTab && (
              <button
                type="button"
                onClick={() => {
                  setIsMenuOpen(false);
                  onNavigateSubTab(definition.targetSubTab!);
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/8 font-medium transition-colors cursor-pointer text-left"
              >
                <ArrowUpRight className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                <span>Open in Workspace</span>
              </button>
            )}

            {onAddToStack && (
              <button
                type="button"
                onClick={() => {
                  setIsMenuOpen(false);
                  onAddToStack();
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/8 font-medium transition-colors cursor-pointer text-left"
              >
                <Layers className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>Add to Smart Stack</span>
              </button>
            )}

            {onOpenLibrary && (
              <button
                type="button"
                onClick={() => {
                  setIsMenuOpen(false);
                  onOpenLibrary();
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/8 font-medium transition-colors cursor-pointer text-left"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Customize in Gallery</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setIsMenuOpen(false);
                onRemove();
              }}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 font-medium transition-colors cursor-pointer text-left"
            >
              <X className="w-3.5 h-3.5" />
              <span>Remove Widget</span>
            </button>
          </div>
        </div>
      )}

      {children}
    </div>
  );
};
