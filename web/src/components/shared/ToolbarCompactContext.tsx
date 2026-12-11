'use client';

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Layers } from 'lucide-react';

export const TAHOE_GLASS_MENU_SURFACE =
  'scrollbar-none bg-white/75 dark:bg-[#1C1C22]/75 backdrop-blur-2xl backdrop-saturate-180 border border-slate-200/80 dark:border-white/15 shadow-[0_16px_40px_rgba(15,23,42,0.16),0_2px_8px_rgba(15,23,42,0.06)] dark:shadow-[0_20px_48px_rgba(0,0,0,0.62)]';

interface ToolbarCompactContextValue {
  isCompact: boolean;
  onSearchExpandedChange?: (expanded: boolean) => void;
}

const ToolbarCompactContext = createContext<ToolbarCompactContextValue>({ isCompact: false });

export const ToolbarCompactProvider = ToolbarCompactContext.Provider;

export function useToolbarCompact(): boolean {
  return useContext(ToolbarCompactContext).isCompact;
}

export function useToolbarCompactContext(): ToolbarCompactContextValue {
  return useContext(ToolbarCompactContext);
}

export interface CompactSegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  title?: string;
  ariaLabel?: string;
  activeTextClassName?: string;
  onDoubleClick?: () => void;
}

interface CompactSegmentedLayersButtonProps<T extends string> {
  options: CompactSegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

/**
 * Compact Image-6 Layers sub-page switcher button:
 * - Single-click: opens macOS Tahoe dropdown menu with active checkmark.
 * - Double-click: closes menu and cycles directly to the next sub-page in order.
 */
export function CompactSegmentedLayersButton<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
}: CompactSegmentedLayersButtonProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{
    left: number;
    top: number;
    maxHeight: number;
    isDark: boolean;
    useMint: boolean;
  }>({
    left: 0,
    top: 0,
    maxHeight: 280,
    isDark: false,
    useMint: false,
  });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const clickTimerRef = useRef<number | null>(null);

  const activeIdx = Math.max(0, options.findIndex((o) => o.value === value));
  const activeOption = options[activeIdx] || options[0];
  const activeTextLabel =
    activeOption?.title ||
    activeOption?.ariaLabel ||
    (typeof activeOption?.label === 'string' ? activeOption.label : ariaLabel);

  useEffect(() => {
    return () => {
      if (clickTimerRef.current !== null) {
        window.clearTimeout(clickTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (btnRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    const handleScroll = () => setIsOpen(false);
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [isOpen]);

  const computeAndOpen = () => {
    if (!btnRef.current || typeof window === 'undefined') return;
    const rect = btnRef.current.getBoundingClientRect();
    const isDark = Boolean(
      btnRef.current.closest('.dark') || document.documentElement.classList.contains('dark')
    );
    const useMint = Boolean(
      btnRef.current.closest(
        '#salon-os-workspace, [aria-label="Workspace Settings"], [aria-label="Personal Profile"], [data-salon-mint-selects="true"]'
      ) || window.localStorage.getItem('tharo_active_vertical') === 'salon'
    );
    const estWidth = 200;
    const vvH = window.visualViewport?.height || window.innerHeight;
    const vvW = window.visualViewport?.width || window.innerWidth;
    const left = Math.max(8, Math.min(rect.left, vvW - estWidth - 8));
    const preferredTop = rect.bottom + 6;
    const maxBelow = vvH - preferredTop - 12;
    const top =
      maxBelow >= 140
        ? preferredTop
        : Math.max(12, Math.min(vvH - 160, rect.top - Math.min(220, rect.top - 12)));
    const maxHeight = Math.max(140, vvH - top - 12);
    setCoords({ left, top, maxHeight, isDark, useMint });
    setIsOpen(true);
  };

  const handleClick = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      computeAndOpen();
      return;
    }
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current);
    }
    clickTimerRef.current = window.setTimeout(() => {
      clickTimerRef.current = null;
      computeAndOpen();
    }, 200);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
    setIsOpen(false);
    if (options.length > 1) {
      const nextIdx = (activeIdx + 1) % options.length;
      onChange(options[nextIdx].value);
    }
  };

  const tooltipLabel = `${activeTextLabel} · Click for menu, double-click to switch`;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        aria-label={tooltipLabel}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        data-tahoe-tooltip={tooltipLabel}
        data-compact-layers-switcher="true"
        className={`tahoe-touch-target relative h-8 w-8 rounded-xl border inline-flex items-center justify-center transition-colors duration-150 shrink-0 select-none cursor-pointer ${
          isOpen
            ? 'bg-[#eef1f6] dark:bg-white/[0.15] border-slate-300/95 dark:border-white/25 text-slate-900 dark:text-white shadow-2xs'
            : 'bg-[#f1f4f9]/90 hover:bg-[#e5eaf2] dark:bg-white/[0.08] dark:hover:bg-white/[0.13] border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-zinc-200'
        } ${className}`}
      >
        <Layers className="w-4 h-4 shrink-0" />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className={coords.isDark ? 'dark' : ''}>
            <div
              ref={menuRef}
              role="menu"
              aria-label={ariaLabel}
              data-tahoe-popover-child="true"
              style={{
                position: 'fixed',
                left: `${coords.left}px`,
                top: `${coords.top}px`,
                maxHeight: `${coords.maxHeight}px`,
                zIndex: 260,
              }}
              className={`min-w-[184px] max-w-[calc(100vw-16px)] sm:max-w-[260px] overflow-y-auto overscroll-contain rounded-2xl p-1.5 ${TAHOE_GLASS_MENU_SURFACE} text-xs space-y-0.5 select-none animate-in fade-in zoom-in-95 duration-120`}
            >
              {options.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                    }}
                    className={`group w-full [@media(pointer:coarse)]:min-h-[44px] px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? `bg-slate-900/[0.055] dark:bg-white/[0.1] font-semibold ${
                            opt.activeTextClassName || 'text-[#0f766e] dark:text-teal-300'
                          }${coords.useMint ? ' hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950' : ''}`
                        : coords.useMint
                        ? 'font-medium text-slate-700 dark:text-zinc-200 hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950'
                        : 'font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0 truncate">
                      {opt.label}
                    </span>
                    {isSelected && (
                      <Check
                        className={`w-3.5 h-3.5 shrink-0 text-[#0f766e] dark:text-teal-300 ${
                          coords.useMint ? 'group-hover:text-slate-950 dark:group-hover:text-slate-950' : ''
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
