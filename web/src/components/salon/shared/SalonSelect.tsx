'use client';

import React, {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useMemo,
  useCallback,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, X } from 'lucide-react';
import { TAHOE_GLASS_MENU_SURFACE } from '@/components/shared/ToolbarCompactContext';

export interface SalonSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  group?: string;
}

export interface SalonSelectProps {
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (e: { target: { value: string } }) => void;
  onValueChange?: (value: string) => void;
  children?: React.ReactNode;
  className?: string;
  menuClassName?: string;
  menuZIndex?: number;
  onOpenChange?: (open: boolean) => void;
  hoverHighlightTone?: 'default' | 'mint';
  searchable?: boolean;
  searchPlaceholder?: string;
  structuredOptionLayout?: boolean;
  disabled?: boolean;
  required?: boolean;
  title?: string;
  id?: string;
  name?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

function parseStructuredOptionLabel(rawLabel: string): {
  primary: string;
  secondary?: string;
  status?: string;
} | null {
  const m = rawLabel.match(/^([^(·]+?)(?:\s*\(([^)]+)\))?(?:\s*·\s*(.+))?$/);
  if (!m) return null;
  const primary = (m[1] || '').trim();
  const secondary = m[2]?.trim();
  const status = m[3]?.trim();
  if (!secondary && !status) return null;
  return { primary, secondary, status };
}

function extractText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return '';
}

function parseOptions(
  children: React.ReactNode,
  currentGroup?: string
): SalonSelectOption[] {
  const result: SalonSelectOption[] = [];

  React.Children.forEach(children, (child) => {
    if (!child) return;

    if (Array.isArray(child)) {
      result.push(...parseOptions(child, currentGroup));
      return;
    }

    if (!React.isValidElement<Record<string, unknown>>(child)) return;

    if (child.type === React.Fragment) {
      result.push(
        ...parseOptions(child.props.children as React.ReactNode, currentGroup)
      );
      return;
    }

    if (child.type === 'optgroup') {
      const groupLabel = String(child.props.label || '');
      result.push(
        ...parseOptions(child.props.children as React.ReactNode, groupLabel)
      );
      return;
    }

    if (child.type === 'option') {
      const label = extractText(child.props.children as React.ReactNode).trim();
      const rawVal =
        child.props.value !== undefined && child.props.value !== null
          ? String(child.props.value)
          : label;
      result.push({
        value: rawVal,
        label: label || rawVal,
        disabled: Boolean(child.props.disabled),
        group: currentGroup,
      });
    }
  });

  return result;
}

function normalizeTriggerClass(cls?: string, isOpen = false): string {
  const base = (cls || '')
    .replace(/\b(md:|sm:|lg:|xl:)?block\b/g, (m, prefix) =>
      prefix ? `${prefix}flex` : 'flex'
    )
    .replace(/\bh-(?:7|8|9|10)\b/g, 'h-auto min-h-[36px] py-1.5')
    .replace(/\bwhitespace-nowrap\b/g, 'whitespace-normal')
    .replace(
      /\b(?:dark:)?focus:(?:outline-none|ring-(?:0|1|2|indigo-\d+|sky-\d+|slate-\d+|teal-\d+(?:\/\d+)?|emerald-\d+|\[#008069\]|\[#00a884\])|border-(?:indigo-\d+|sky-\d+|slate-\d+|teal-\d+|emerald-\d+|\[#008069\]|\[#00a884\]))\b/g,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();
  const needsFlex = !/\b(inline-)?flex\b/.test(base);
  const focusClasses = isOpen
    ? 'ring-1 ring-slate-400 dark:ring-slate-500'
    : 'focus:outline-none focus:ring-1 focus:ring-slate-400 dark:focus:ring-slate-500';
  return `${needsFlex ? 'inline-flex ' : ''}flex-nowrap items-center justify-between gap-2 overflow-hidden text-left select-none [@media(pointer:coarse)]:min-h-[44px] ${base} ${focusClasses}`.trim();
}

export const SalonSelect: React.FC<SalonSelectProps> = ({
  value,
  defaultValue,
  onChange,
  onValueChange,
  children,
  className = '',
  menuClassName = '',
  menuZIndex,
  onOpenChange,
  hoverHighlightTone,
  searchable = false,
  searchPlaceholder,
  structuredOptionLayout = false,
  disabled = false,
  required = false,
  title,
  id,
  name,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}) => {
  const [internalValue, setInternalValue] = useState<string>(
    defaultValue !== undefined ? String(defaultValue) : ''
  );
  const [isOpen, setIsOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [autoMintScope, setAutoMintScope] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState<number>(-1);
  const [searchQuery, setSearchQuery] = useState('');
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    minWidth: number;
    maxWidth: number;
    maxHeight: number;
    openUp: boolean;
  } | null>(null);

  const triggerDivRef = useRef<HTMLDivElement>(null);
  const triggerBtnRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listboxId = React.useId();
  const typeaheadRef = useRef<{ query: string; timer?: ReturnType<typeof setTimeout> }>({
    query: '',
  });

  const options = useMemo(() => parseOptions(children), [children]);

  const controlled = value !== undefined;
  const activeValue = controlled ? String(value ?? '') : internalValue;

  const selectedIndex = useMemo(() => {
    const idx = options.findIndex((o) => o.value === activeValue);
    return idx >= 0 ? idx : options.length > 0 ? 0 : -1;
  }, [options, activeValue]);

  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const filteredOptions = useMemo(() => {
    if (!searchable || !searchQuery.trim()) return options;
    const tokens = searchQuery.trim().toLowerCase().split(/\s+/);
    return options.filter((o) => {
      if (o.value === '') return false;
      const haystack = o.label.toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }, [options, searchable, searchQuery]);

  const getTriggerEl = useCallback(
    (): HTMLElement | null => (searchable ? triggerDivRef.current : triggerBtnRef.current),
    [searchable]
  );

  const computeAlignedLeft = useCallback((rect: DOMRect, menuWidth: number) => {
    const margin = 12;
    const vw = window.visualViewport?.width || window.innerWidth;
    if (rect.left + menuWidth <= vw - margin) {
      return Math.max(margin, rect.left);
    }
    const rightAligned = rect.right - menuWidth;
    if (rightAligned >= margin) {
      return Math.min(rightAligned, vw - menuWidth - margin);
    }
    return Math.max(margin, vw - menuWidth - margin);
  }, []);

  const updateMenuPosition = useCallback(() => {
    const btn = getTriggerEl();
    if (!btn || typeof window === 'undefined') return;
    const rect = btn.getBoundingClientRect();
    const vvH = window.visualViewport?.height || window.innerHeight;
    const vvW = window.visualViewport?.width || window.innerWidth;
    const vvOffsetTop = window.visualViewport?.offsetTop || 0;
    const groupCount = new Set(options.map((o) => o.group).filter(Boolean)).size;
    const estHeight = Math.min(340, options.length * 34 + groupCount * 28 + 16);
    const spaceBelow = vvH + vvOffsetTop - rect.bottom - 12;
    const spaceAbove = rect.top - vvOffsetTop - 12;
    const openUp = spaceBelow < estHeight && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(340, openUp ? spaceAbove : spaceBelow));

    // Allow the menu to expand wider than narrow triggers so option labels fit cleanly;
    // cap generously (460px or trigger width) and wrap paragraph-length options neatly.
    const viewportMax = Math.max(200, vvW - 24);
    const minWidth = Math.min(viewportMax, Math.max(rect.width, 190));
    const maxWidth = Math.min(viewportMax, Math.max(460, rect.width));

    const longestChars = options.reduce(
      (max, o) => Math.max(max, o.label.length, o.group?.length || 0),
      0
    );
    const measuredWidth = menuRef.current?.getBoundingClientRect().width;
    const targetWidth =
      measuredWidth && measuredWidth > 0
        ? Math.min(maxWidth, Math.max(minWidth, measuredWidth))
        : Math.min(maxWidth, Math.max(minWidth, Math.ceil(longestChars * 7.2 + 56)));

    const left = computeAlignedLeft(rect, targetWidth);

    setMenuPosition({
      ...(openUp
        ? { bottom: window.innerHeight - rect.top + 4 }
        : { top: rect.bottom + 4 }),
      left,
      minWidth,
      maxWidth,
      maxHeight,
      openUp,
    });
  }, [options, computeAlignedLeft, getTriggerEl]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updateMenuPosition();
  }, [isOpen, updateMenuPosition]);

  useLayoutEffect(() => {
    const triggerEl = getTriggerEl();
    if (!isOpen || !menuPosition || !menuRef.current || !triggerEl) return;
    const triggerRect = triggerEl.getBoundingClientRect();
    const menuRect = menuRef.current.getBoundingClientRect();
    const nextLeft = computeAlignedLeft(triggerRect, menuRect.width);
    const vvH = window.visualViewport?.height || window.innerHeight;
    const vvOffsetTop = window.visualViewport?.offsetTop || 0;
    const spaceBelow = vvH + vvOffsetTop - triggerRect.bottom - 12;
    const spaceAbove = triggerRect.top - vvOffsetTop - 12;
    const shouldOpenUp = spaceBelow < menuRect.height && spaceAbove > spaceBelow;
    const nextMaxHeight = Math.max(120, Math.min(340, shouldOpenUp ? spaceAbove : spaceBelow));

    if (
      Math.abs(nextLeft - menuPosition.left) >= 1 ||
      shouldOpenUp !== menuPosition.openUp ||
      Math.abs(nextMaxHeight - menuPosition.maxHeight) >= 1
    ) {
      setMenuPosition((prev) =>
        prev
          ? {
            ...prev,
            top: shouldOpenUp ? undefined : triggerRect.bottom + 4,
            bottom: shouldOpenUp ? window.innerHeight - triggerRect.top + 4 : undefined,
            left: nextLeft,
            maxHeight: nextMaxHeight,
            openUp: shouldOpenUp,
          }
          : prev
      );
    }
  }, [isOpen, menuPosition, computeAlignedLeft, getTriggerEl]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent | PointerEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (
        getTriggerEl()?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
      setSearchQuery('');
    };

    const handleScroll = (e: Event) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) {
        return;
      }
      updateMenuPosition();
    };

    const handleResize = () => updateMenuPosition();

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('mousedown', handlePointerDown, true);
    document.addEventListener('touchstart', handlePointerDown, { capture: true, passive: true });
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);
    window.visualViewport?.addEventListener('scroll', handleResize);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('mousedown', handlePointerDown, true);
      document.removeEventListener('touchstart', handlePointerDown, true);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('scroll', handleResize);
    };
  }, [isOpen, updateMenuPosition, getTriggerEl]);

  useEffect(() => {
    if (!isOpen || !menuRef.current) return;
    const targetIdx = highlightedIdx >= 0 ? highlightedIdx : selectedIndex;
    if (targetIdx < 0) return;
    const activeEl = menuRef.current.querySelector(
      `[data-option-index="${targetIdx}"]`
    ) as HTMLElement | null;
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen, highlightedIdx, selectedIndex]);

  useEffect(() => {
    onOpenChange?.(isOpen);
  }, [isOpen, onOpenChange]);

  const commitSelection = useCallback(
    (opt: SalonSelectOption) => {
      if (opt.disabled) return;
      if (!controlled) {
        setInternalValue(opt.value);
      }
      onChange?.({ target: { value: opt.value } });
      onValueChange?.(opt.value);
      setSearchQuery('');
      setIsOpen(false);
    },
    [controlled, onChange, onValueChange]
  );

  const effectiveHoverTone: 'default' | 'mint' =
    hoverHighlightTone ?? (autoMintScope ? 'mint' : 'default');

  const openMenu = useCallback(
    (fromKeyboard = false) => {
      if (disabled || options.length === 0) return;
      const triggerEl = getTriggerEl();
      const darkDetected = Boolean(
        triggerEl?.closest('.dark') ||
        (typeof document !== 'undefined' && document.documentElement.classList.contains('dark'))
      );
      const inMintScope = Boolean(
        triggerEl?.closest(
          '#salon-os-workspace, [aria-label="Workspace Settings"], [aria-label="Personal Profile"], [data-salon-mint-selects="true"]'
        ) ||
          (typeof window !== 'undefined' &&
            (window.localStorage.getItem('tharo_active_vertical') === 'salon' ||
              window.location.pathname.startsWith('/book') ||
              window.location.pathname.startsWith('/pay/salon') ||
              window.location.pathname.startsWith('/forms') ||
              window.location.pathname.startsWith('/consent') ||
              window.location.pathname.startsWith('/p/')))
      );
      const resolvedTone = hoverHighlightTone ?? (inMintScope ? 'mint' : 'default');
      setIsDark(darkDetected);
      setAutoMintScope(inMintScope);
      setHighlightedIdx(
        fromKeyboard || resolvedTone === 'default'
          ? selectedIndex >= 0
            ? selectedIndex
            : 0
          : -1
      );
      setIsOpen(true);
    },
    [disabled, options.length, selectedIndex, hoverHighlightTone, getTriggerEl]
  );

  const moveHighlight = useCallback(
    (delta: number) => {
      const list = filteredOptions;
      if (list.length === 0) return;
      const startIdx = highlightedIdx >= 0 ? highlightedIdx : -1;
      let next = startIdx;
      for (let i = 0; i < list.length; i++) {
        next = (next + delta + list.length) % list.length;
        if (!list[next].disabled) {
          setHighlightedIdx(next);
          return;
        }
      }
    },
    [filteredOptions, highlightedIdx]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (disabled) return;

    if (!isOpen) {
      if (
        e.key === 'Enter' ||
        (!searchable && e.key === ' ') ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowUp'
      ) {
        e.preventDefault();
        openMenu(true);
      }
      return;
    }

    switch (e.key) {
      case 'Escape':
      case 'Tab':
        if (e.key === 'Escape') e.preventDefault();
        setSearchQuery('');
        setIsOpen(false);
        break;
      case 'ArrowDown':
        e.preventDefault();
        moveHighlight(1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        moveHighlight(-1);
        break;
      case 'Home': {
        if (searchable) return;
        e.preventDefault();
        const firstIdx = filteredOptions.findIndex((o) => !o.disabled);
        if (firstIdx >= 0) setHighlightedIdx(firstIdx);
        break;
      }
      case 'End': {
        if (searchable) return;
        e.preventDefault();
        for (let i = filteredOptions.length - 1; i >= 0; i--) {
          if (!filteredOptions[i].disabled) {
            setHighlightedIdx(i);
            break;
          }
        }
        break;
      }
      case 'Enter':
      case ' ':
        if (searchable && e.key === ' ') return;
        e.preventDefault();
        if (highlightedIdx >= 0 && filteredOptions[highlightedIdx]) {
          commitSelection(filteredOptions[highlightedIdx]);
        } else if (searchable && e.key === 'Enter' && filteredOptions.length > 0) {
          const firstEnabled = filteredOptions.find((o) => !o.disabled && o.value !== '');
          if (firstEnabled) commitSelection(firstEnabled);
        }
        break;
      default:
        if (!searchable && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          if (typeaheadRef.current.timer) {
            clearTimeout(typeaheadRef.current.timer);
          }
          typeaheadRef.current.query += e.key.toLowerCase();
          const q = typeaheadRef.current.query;
          const matchIdx = filteredOptions.findIndex(
            (o) => !o.disabled && o.label.toLowerCase().startsWith(q)
          );
          if (matchIdx >= 0) setHighlightedIdx(matchIdx);
          typeaheadRef.current.timer = setTimeout(() => {
            typeaheadRef.current.query = '';
          }, 500);
        }
        break;
    }
  };

  // Group contiguous options while preserving order
  const renderedEntries = useMemo(() => {
    const entries: Array<
      | { kind: 'group'; label: string; isFirst: boolean; key: string }
      | { kind: 'option'; option: SalonSelectOption; index: number; key: string }
    > = [];
    let lastGroup: string | undefined;
    let groupSeen = 0;

    filteredOptions.forEach((opt, index) => {
      if (opt.group && opt.group !== lastGroup) {
        entries.push({
          kind: 'group',
          label: opt.group,
          isFirst: groupSeen === 0,
          key: `grp-${opt.group}-${index}`,
        });
        groupSeen += 1;
        lastGroup = opt.group;
      } else if (!opt.group) {
        lastGroup = undefined;
      }
      entries.push({
        kind: 'option',
        option: opt,
        index,
        key: `opt-${opt.value}-${index}`,
      });
    });

    return entries;
  }, [filteredOptions]);

  const emptyPlaceholder = useMemo(() => {
    const emptyOpt = options.find((o) => o.value === '');
    return searchPlaceholder || emptyOpt?.label || 'Type to search';
  }, [options, searchPlaceholder]);

  const triggerButton = searchable ? (
    <div
      ref={triggerDivRef}
      id={id}
      data-salon-select="true"
      title={title || selectedOption?.label}
      onClick={() => {
        if (disabled) return;
        if (!isOpen) openMenu(false);
        requestAnimationFrame(() => searchInputRef.current?.focus());
      }}
      className={normalizeTriggerClass(className, isOpen)}
    >
      {isOpen || isInputFocused || !activeValue ? (
        <input
          ref={searchInputRef}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-controls={listboxId}
          name={name}
          disabled={disabled}
          aria-label={ariaLabel || emptyPlaceholder}
          aria-labelledby={ariaLabelledBy}
          aria-expanded={isOpen}
          value={searchQuery}
          placeholder={
            activeValue && selectedOption
              ? selectedOption.label
              : emptyPlaceholder
          }
          onFocus={() => {
            setIsInputFocused(true);
            if (!isOpen && !disabled) openMenu(false);
          }}
          onBlur={() => setIsInputFocused(false)}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setHighlightedIdx(0);
            if (!isOpen && !disabled) openMenu(false);
          }}
          onKeyDown={handleKeyDown}
          className="flex-1 min-w-0 bg-transparent border-0 p-0 text-inherit font-inherit placeholder:font-normal placeholder:text-slate-400 dark:placeholder:text-zinc-500 !outline-none !ring-0 !shadow-none focus:!outline-none focus-visible:!outline-none focus:!ring-0 focus:!shadow-none"
        />
      ) : (() => {
        const structuredTrigger = structuredOptionLayout && selectedOption?.label
          ? parseStructuredOptionLabel(selectedOption.label)
          : null;
        if (structuredTrigger) {
          return (
            <span className="flex-1 min-w-0 flex flex-col gap-0.5 text-left leading-snug">
              <span className="flex items-center gap-1.5 min-w-0">
                <span className="font-semibold truncate">{structuredTrigger.primary}</span>
                {structuredTrigger.status && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0 whitespace-nowrap ${
                      /absent|off/i.test(structuredTrigger.status)
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : 'bg-teal-500/15 text-teal-800 dark:text-teal-300'
                    }`}
                  >
                    {structuredTrigger.status}
                  </span>
                )}
              </span>
              {structuredTrigger.secondary && (
                <span className="text-[11px] font-normal opacity-75 truncate">
                  {structuredTrigger.secondary}
                </span>
              )}
            </span>
          );
        }
        return (
          <span className="flex-1 min-w-0 text-left whitespace-normal break-words leading-snug">
            {selectedOption?.label ?? ''}
          </span>
        );
      })()}
      {searchQuery && (
        <button
          type="button"
          aria-label="Clear search"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            setSearchQuery('');
            searchInputRef.current?.focus();
          }}
          className="w-4 h-4 rounded-full bg-slate-300/75 hover:bg-slate-400/90 dark:bg-white/16 dark:hover:bg-white/28 text-slate-700 dark:text-zinc-100 flex items-center justify-center shrink-0 transition cursor-pointer"
        >
          <X className="w-2.5 h-2.5 stroke-[2.5]" />
        </button>
      )}
      <ChevronDown
        onClick={(e) => {
          e.stopPropagation();
          if (disabled) return;
          if (isOpen) {
            setSearchQuery('');
            setIsOpen(false);
          } else {
            openMenu(false);
            requestAnimationFrame(() => searchInputRef.current?.focus());
          }
        }}
        className={`w-3.5 h-3.5 shrink-0 opacity-65 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
      />
    </div>
  ) : (
    <button
      ref={triggerBtnRef}
      id={id}
      name={name}
      type="button"
      data-salon-select="true"
      disabled={disabled}
      title={title || selectedOption?.label}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-haspopup="listbox"
      aria-expanded={isOpen}
      onClick={() => (isOpen ? setIsOpen(false) : openMenu(false))}
      onKeyDown={handleKeyDown}
      className={normalizeTriggerClass(className, isOpen)}
    >
      <span className="flex-1 min-w-0 text-left whitespace-normal break-words leading-snug">
        {selectedOption?.label ?? ''}
      </span>
      <ChevronDown
        className={`w-3.5 h-3.5 shrink-0 opacity-65 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''
          }`}
      />
    </button>
  );

  const portalMenu =
    isOpen &&
    menuPosition &&
    typeof document !== 'undefined' &&
    createPortal(
      <div className={isDark ? 'dark' : ''}>
        <div
          ref={menuRef}
          id={listboxId}
          role="listbox"
          data-tahoe-popover-child="true"
          aria-label={ariaLabel || title || 'Options'}
          style={{
            position: 'fixed',
            ...(menuPosition.top !== undefined ? { top: `${menuPosition.top}px` } : {}),
            ...(menuPosition.bottom !== undefined
              ? { bottom: `${menuPosition.bottom}px` }
              : {}),
            left: `${menuPosition.left}px`,
            width: 'max-content',
            minWidth: `${menuPosition.minWidth}px`,
            maxWidth: `${menuPosition.maxWidth}px`,
            maxHeight: `${menuPosition.maxHeight}px`,
            ...(menuZIndex !== undefined ? { zIndex: menuZIndex } : {}),
          }}
          onMouseLeave={() => setHighlightedIdx(-1)}
          className={`z-[220] rounded-2xl p-1.5 overflow-y-auto overscroll-contain ${TAHOE_GLASS_MENU_SURFACE} select-none space-y-0.5 animate-in fade-in zoom-in-95 duration-100 ${menuClassName}`}
        >
          {renderedEntries.length === 0 ? (
            <div className="px-2.5 py-2 text-xs text-slate-400 dark:text-zinc-500">
              No matching options
            </div>
          ) : renderedEntries.map((entry) => {
            if (entry.kind === 'group') {
              return (
                <div
                  key={entry.key}
                  className={`px-2.5 pb-1 text-[11px] font-semibold text-slate-400 dark:text-zinc-500 select-none leading-snug ${entry.isFirst
                    ? 'pt-1'
                    : 'mt-1 pt-2 border-t border-slate-200/70 dark:border-white/10'
                    }`}
                >
                  {entry.label}
                </div>
              );
            }

            const { option, index } = entry;
            const isSelected = option.value === activeValue;
            const isHighlighted = index === highlightedIdx;
            const structured = structuredOptionLayout
              ? parseStructuredOptionLabel(option.label)
              : null;

            return (
              <button
                key={entry.key}
                type="button"
                role="option"
                title={option.label}
                aria-selected={isSelected}
                disabled={option.disabled}
                data-option-index={index}
                onMouseEnter={() => {
                  if (!option.disabled) setHighlightedIdx(index);
                }}
                onClick={() => {
                  commitSelection(option);
                  if (!searchable) {
                    triggerBtnRef.current?.focus();
                  }
                }}
                className={`w-full [@media(pointer:coarse)]:min-h-[44px] flex items-start justify-between gap-3 px-2.5 py-2 rounded-xl text-xs leading-snug text-left transition-colors select-none ${
                  option.disabled
                    ? 'opacity-40 cursor-not-allowed text-slate-400 dark:text-zinc-500'
                    : effectiveHoverTone === 'mint'
                    ? isHighlighted
                      ? `bg-[#80ef80] text-slate-950 ${isSelected ? 'font-semibold' : 'font-medium'} cursor-pointer`
                      : isSelected
                      ? 'bg-slate-900/[0.05] dark:bg-white/[0.08] text-slate-950 dark:text-white font-semibold cursor-pointer'
                      : 'text-slate-700 dark:text-zinc-200 font-medium cursor-pointer'
                    : isSelected
                    ? 'bg-slate-900/[0.07] dark:bg-white/[0.11] text-slate-950 dark:text-white font-semibold cursor-pointer'
                    : isHighlighted
                    ? 'bg-slate-900/[0.04] dark:bg-white/[0.06] text-slate-900 dark:text-zinc-100 font-medium cursor-pointer'
                    : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] font-medium cursor-pointer'
                }`}
              >
                {structured ? (
                  <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <span className="flex items-center justify-between gap-2 min-w-0">
                      <span className="font-semibold truncate">{structured.primary}</span>
                      {structured.status && (
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0 whitespace-nowrap ${
                            /absent|off/i.test(structured.status)
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : 'bg-teal-500/15 text-teal-800 dark:text-teal-300'
                          }`}
                        >
                          {structured.status}
                        </span>
                      )}
                    </span>
                    {structured.secondary && (
                      <span className="text-[11px] font-normal opacity-75 truncate">
                        {structured.secondary}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="flex-1 min-w-0 whitespace-normal break-words">{option.label}</span>
                )}
                {isSelected && (
                  <Check
                    className={`w-3.5 h-3.5 mt-[1px] shrink-0 ${
                      effectiveHoverTone === 'mint' && isHighlighted
                        ? 'text-slate-950'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>,
      document.body
    );

  if (required) {
    return (
      <div className="relative w-full">
        <input
          tabIndex={-1}
          data-salon-proxy-input="true"
          data-field-label={ariaLabel || undefined}
          required
          value={activeValue}
          onChange={() => {}}
          className="opacity-0 pointer-events-none absolute inset-0 w-full h-full -z-10"
        />
        {triggerButton}
        {portalMenu}
      </div>
    );
  }

  return (
    <>
      {triggerButton}
      {portalMenu}
    </>
  );
};

export default SalonSelect;
