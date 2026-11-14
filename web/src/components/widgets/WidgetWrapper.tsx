'use client';

import React, { useState, useRef, useEffect } from 'react';
import { WidgetDefinition, WidgetSize } from './WidgetRegistry';
import {
  MoreHorizontal,
  X,
  Layers,
  SlidersHorizontal,
  Maximize2,
  Check
} from 'lucide-react';

interface WidgetWrapperProps {
  definition: WidgetDefinition;
  size: WidgetSize;
  onSetSize: (newSize: WidgetSize) => void;
  onRemove: () => void;
  onAddToStack?: () => void;
  onOpenLibrary?: () => void;
  children: React.ReactNode;
  isDarkMode?: boolean;
  isInStack?: boolean;
}

export const WidgetWrapper: React.FC<WidgetWrapperProps> = ({
  definition,
  size,
  onSetSize,
  onRemove,
  onAddToStack,
  onOpenLibrary,
  children,
  isDarkMode,
  isInStack = false
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const longPressTimer = useRef<NodeJS.Timeout | null>(null);

  // Close context popover on outside click
  useEffect(() => {
    if (!isMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMenuOpen]);

  // Touch handlers for mobile long-press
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

  // Consistent macOS Widget Dimensions:
  // Height is strictly locked and uniform (h-[180px]) across both 'sm' and 'md'.
  // Only the WIDTH increases when changing from Small to Medium.
  // Height increases ONLY when size is 'lg' (min-h-[340px]) to accommodate many parameters.
  const sizeClasses = isInStack
    ? 'w-full h-full'
    : size === 'lg'
    ? 'col-span-1 sm:col-span-2 lg:col-span-4 min-h-[340px]'
    : size === 'md'
    ? 'col-span-1 sm:col-span-2 h-[180px] min-h-[180px]'
    : 'col-span-1 h-[180px] min-h-[180px]';

  return (
    <div
      onDoubleClick={() => setIsMenuOpen(true)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`group/widget relative rounded-2xl p-4 sm:p-5 border transition-all duration-200 select-none flex flex-col justify-between ${sizeClasses} bg-white dark:bg-[#0f172a]/95 hover:bg-slate-50/50 dark:hover:bg-[#152033] border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_-2px_rgba(15,23,42,0.06)] dark:shadow-[0_4px_20px_-2px_rgba(0,0,0,0.5)] backdrop-blur-2xl hover:-translate-y-0.5 active:translate-y-0`}
    >
      {/* ── 3-DOTS ACTION TRIGGER PILL (Hover on Desktop / Persistent on Mobile) ── */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsMenuOpen((prev) => !prev);
        }}
        className={`absolute top-2.5 right-2.5 z-20 w-6 h-6 rounded-full flex items-center justify-center transition-all cursor-pointer backdrop-blur-xl border active:scale-90 ${
          isMenuOpen
            ? 'bg-slate-800 text-white border-slate-700 opacity-100'
            : 'bg-slate-100/80 dark:bg-slate-800/80 text-slate-400 hover:text-slate-800 dark:hover:text-white border-slate-200/60 dark:border-white/10 opacity-0 group-hover/widget:opacity-100 sm:opacity-0 max-sm:opacity-80'
        }`}
        title="Double-click or click for widget options"
        aria-label="Widget options"
      >
        <MoreHorizontal className="w-3.5 h-3.5" />
      </button>

      {/* ── MACOS FLOATING CONTEXT POPOVER MENU ── */}
      {isMenuOpen && (
        <div
          ref={menuRef}
          onClick={(e) => e.stopPropagation()}
          className="absolute top-10 right-2 z-40 w-56 rounded-2xl p-2.5 bg-white/95 dark:bg-[#151e28]/95 border border-slate-200/80 dark:border-white/10 shadow-2xl backdrop-blur-3xl animate-in fade-in zoom-in-95 duration-150 text-slate-800 dark:text-slate-100"
        >
          {/* Popover Header */}
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 dark:border-white/10 px-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-400 truncate">
              {definition.title}
            </span>
            <button
              type="button"
              onClick={() => setIsMenuOpen(false)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
            >
              <X className="w-3 h-3" />
            </button>
          </div>

          {/* Size Morphing Selector (Small | Medium | Large) */}
          <div className="mb-2">
            <div className="text-[10px] font-bold text-slate-400 dark:text-slate-400 px-1 mb-1">
              WIDGET SIZE
            </div>
            <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-white/5 p-1 rounded-xl">
              {(['sm', 'md', 'lg'] as WidgetSize[]).map((s) => {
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
                    className={`py-1 rounded-lg text-[10.5px] font-bold transition flex items-center justify-center gap-1 ${
                      !isSupported
                        ? 'opacity-30 cursor-not-allowed'
                        : isCurrent
                        ? 'bg-white dark:bg-slate-800 text-[#008069] dark:text-emerald-400 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-white/10'
                    }`}
                  >
                    <span>{s === 'sm' ? 'S' : s === 'md' ? 'M' : 'L'}</span>
                    {isCurrent && <Check className="w-2.5 h-2.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action List */}
          <div className="space-y-0.5 text-xs">
            {onAddToStack && (
              <button
                type="button"
                onClick={() => {
                  setIsMenuOpen(false);
                  onAddToStack();
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 font-medium transition cursor-pointer text-left"
              >
                <Layers className="w-3.5 h-3.5 text-emerald-500" />
                <span>Add to Stack</span>
              </button>
            )}

            {onOpenLibrary && (
              <button
                type="button"
                onClick={() => {
                  setIsMenuOpen(false);
                  onOpenLibrary();
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 font-medium transition cursor-pointer text-left"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-500" />
                <span>Customize in Library</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setIsMenuOpen(false);
                onRemove();
              }}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 font-medium transition cursor-pointer text-left"
            >
              <X className="w-3.5 h-3.5" />
              <span>Remove Widget</span>
            </button>
          </div>
        </div>
      )}

      {/* Widget Content Body */}
      {children}
    </div>
  );
};
