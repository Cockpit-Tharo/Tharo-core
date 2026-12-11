'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface ActiveTooltipState {
  label: string;
  anchorRect: {
    top: number;
    left: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };
  isDark: boolean;
}

const TAHOE_PILL_LIGHT_STYLE: React.CSSProperties = {
  backgroundColor: 'rgba(255, 255, 255, 0.96)',
  color: '#0f172a',
  border: '1px solid rgba(15, 23, 42, 0.1)',
  boxShadow:
    'inset 0 1px 0 0 rgba(255, 255, 255, 0.98), 0 6px 18px rgba(15, 23, 42, 0.12)',
};

const TAHOE_PILL_DARK_STYLE: React.CSSProperties = {
  backgroundColor: 'rgba(36, 36, 42, 0.96)',
  color: 'rgba(255, 255, 255, 0.95)',
  border: '1px solid rgba(255, 255, 255, 0.16)',
  boxShadow:
    'inset 0 1px 0 0 rgba(255, 255, 255, 0.16), 0 8px 22px rgba(0, 0, 0, 0.45)',
};

const MANAGED_SCOPE_SELECTOR =
  '#tharo-bento-viewport, #salon-os-workspace, #broadcast-workspace, #contacts-workspace, #templates-workspace, #connectors-workspace, .dental-os-root, #dental-os-workspace, [data-paged-form-root="true"], [data-tahoe-tooltip-scope="true"], [role="dialog"], [role="menu"], [role="region"], header, aside';

const INTERACTIVE_SELECTOR = 'button, a[href], [role="button"], [role="tab"]';

function restoreNativeTitle(el: HTMLElement | null) {
  if (!el) return;
  const saved = el.getAttribute('data-tahoe-saved-title');
  if (saved !== null) {
    if (!el.hasAttribute('title')) {
      el.setAttribute('title', saved);
    }
    el.removeAttribute('data-tahoe-saved-title');
  }
}

function suppressNativeTitle(el: HTMLElement | null, suppressedList: HTMLElement[]) {
  let cur: HTMLElement | null = el;
  for (let i = 0; cur && i < 6; i++) {
    if (cur.hasAttribute('title')) {
      const nativeTitle = cur.getAttribute('title') || '';
      if (!cur.hasAttribute('data-tahoe-saved-title')) {
        cur.setAttribute('data-tahoe-saved-title', nativeTitle);
      }
      cur.removeAttribute('title');
      if (!suppressedList.includes(cur)) suppressedList.push(cur);
    }
    cur = cur.parentElement;
  }
}

function readExplicitLabel(el: HTMLElement | null, includeAria = true): string {
  if (!el) return '';
  const raw =
    el.getAttribute('data-full-text') ||
    el.getAttribute('data-tahoe-tooltip') ||
    el.getAttribute('data-tahoe-saved-title') ||
    el.getAttribute('title') ||
    (includeAria ? el.getAttribute('aria-label') : '');
  return (raw || '').replace(/\s+/g, ' ').trim();
}

function isNodeVisuallyHidden(el: HTMLElement, stopAt: HTMLElement | null): boolean {
  let cur: HTMLElement | null = el;
  while (cur) {
    const cs = window.getComputedStyle(cur);
    if (
      cs.display === 'none' ||
      cs.visibility === 'hidden' ||
      parseFloat(cs.opacity || '1') <= 0.05
    ) {
      return true;
    }
    if (cur.classList.contains('sr-only')) return true;
    if (cs.overflow === 'hidden' || cs.overflowX === 'hidden') {
      const rect = cur.getBoundingClientRect();
      if (rect.width <= 1.5 || rect.height <= 1.5) return true;
    }
    if (cur === stopAt) break;
    cur = cur.parentElement;
  }
  return false;
}

function getVisibleTextInfo(container: HTMLElement): { text: string; hasLetters: boolean } {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const raw = (node.nodeValue || '').trim();
    if (!raw) continue;
    const parent = node.parentElement;
    if (!parent) continue;
    if (parent.closest('svg, style, script, .sr-only, [aria-hidden="true"], [hidden]')) continue;
    if (isNodeVisuallyHidden(parent, container)) continue;
    parts.push(raw);
  }
  const text = parts.join(' ').replace(/\s+/g, ' ').trim();
  if (!text) return { text: '', hasLetters: false };
  return { text, hasLetters: /\p{L}/u.test(text) };
}

function isElementTruncated(el: HTMLElement): boolean {
  const tag = el.tagName;
  if (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    tag === 'OPTION' ||
    tag === 'SVG' ||
    tag === 'PATH'
  ) {
    return false;
  }
  if (el.closest('svg')) return false;
  const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
  if (!text || text.length < 3) return false;

  const cs = window.getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') <= 0.05) {
    return false;
  }

  const singleLineOverflow =
    cs.textOverflow === 'ellipsis' &&
    (cs.overflowX === 'hidden' ||
      cs.overflowX === 'clip' ||
      cs.overflow === 'hidden' ||
      cs.overflow === 'clip') &&
    el.clientWidth > 0 &&
    el.scrollWidth > el.clientWidth + 1.5;

  if (singleLineOverflow) return true;

  const lineClamp = cs.webkitLineClamp || cs.getPropertyValue('-webkit-line-clamp');
  const clampOverflow =
    Boolean(lineClamp && lineClamp !== 'none' && lineClamp !== '0') &&
    el.clientHeight > 0 &&
    (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 1.5);

  if (clampOverflow) return true;

  if (text.endsWith('...') || text.endsWith('…')) {
    const explicit = readExplicitLabel(el, false);
    if (explicit && explicit !== text && explicit.length > text.length) {
      return true;
    }
  }

  return false;
}

function findTruncatedTarget(target: HTMLElement): { el: HTMLElement; label: string } | null {
  let cur: HTMLElement | null = target;
  for (let i = 0; cur && i < 5; i++) {
    const tag = cur.tagName;
    if (
      tag === 'BODY' ||
      tag === 'HTML' ||
      tag === 'TR' ||
      tag === 'TBODY' ||
      tag === 'TABLE' ||
      cur.getAttribute('role') === 'dialog' ||
      cur.getAttribute('role') === 'menu'
    ) {
      break;
    }
    if (isElementTruncated(cur)) {
      const explicit = readExplicitLabel(cur, false);
      const fallback = (cur.innerText || cur.textContent || '').replace(/\s+/g, ' ').trim();
      const label = explicit && !explicit.endsWith('...') && !explicit.endsWith('…') ? explicit : fallback;
      if (label) return { el: cur, label };
    }
    cur = cur.parentElement;
  }
  return null;
}

function resolveDynamicTooltip(
  target: HTMLElement
): { trigger: HTMLElement; label: string } | null {
  const truncated = findTruncatedTarget(target);
  if (truncated) {
    return { trigger: truncated.el, label: truncated.label };
  }

  const interactive = target.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
  if (interactive) {
    if (interactive.hasAttribute('data-no-tahoe-pill')) return null;

    const { hasLetters } = getVisibleTextInfo(interactive);
    const forceAlways = interactive.hasAttribute('data-tahoe-always');

    if (!hasLetters || forceAlways) {
      const label = readExplicitLabel(interactive, true);
      if (label) return { trigger: interactive, label };
    }

    const innerAnnotated = target.closest(
      '[data-tahoe-tooltip], [data-tahoe-saved-title], [title]'
    ) as HTMLElement | null;
    if (innerAnnotated && innerAnnotated !== interactive && interactive.contains(innerAnnotated)) {
      const subText = getVisibleTextInfo(innerAnnotated);
      if (!subText.hasLetters) {
        const subLabel = readExplicitLabel(innerAnnotated, true);
        if (subLabel) return { trigger: innerAnnotated, label: subLabel };
      }
    }

    return null;
  }

  const iconHost = target.closest(
    '[data-tahoe-tooltip], [data-tahoe-saved-title], [title], [aria-label]'
  ) as HTMLElement | null;
  if (iconHost && !iconHost.hasAttribute('data-no-tahoe-pill')) {
    const tag = iconHost.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return null;

    const hasSvg = tag === 'SVG' || tag === 'svg' || Boolean(iconHost.querySelector('svg'));
    if (!hasSvg && !iconHost.hasAttribute('data-tahoe-always')) return null;

    const { hasLetters } = getVisibleTextInfo(iconHost);
    if (!hasLetters || iconHost.hasAttribute('data-tahoe-always')) {
      const label = readExplicitLabel(iconHost, true);
      if (label) return { trigger: iconHost, label };
    }
  }

  return null;
}

let activeTahoeTooltipOwner: symbol | null = null;

/**
 * Delegated instant macOS Tahoe floating pill tooltip controller (Image 8 style).
 * Replaces slow native ~1s browser `title` popups dynamically across Salon OS, Top Bar,
 * Settings, Profile, Audits, Drawers, Notifications, Pipo, and Clinic OS:
 * - Shows pills for pure icon controls & standalone indicator icons.
 * - Suppresses redundant tooltips whenever explanatory text is already visible next to the icon.
 * - Dynamically detects truncated (`...` / `-webkit-line-clamp`) text and shows the full sentence.
 */
export const TahoeDelegatedTooltips: React.FC = () => {
  const [tooltip, setTooltip] = useState<ActiveTooltipState | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number; ready: boolean }>({
    left: 0,
    top: 0,
    ready: false,
  });
  const pillRef = useRef<HTMLDivElement>(null);
  const activeElRef = useRef<HTMLElement | null>(null);
  const suppressedElsRef = useRef<HTMLElement[]>([]);
  const showTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (activeTahoeTooltipOwner !== null) return;
    const ownerToken = Symbol('tahoe-tooltip-owner');
    activeTahoeTooltipOwner = ownerToken;
    const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches ?? true;
    if (!finePointer) {
      if (activeTahoeTooltipOwner === ownerToken) activeTahoeTooltipOwner = null;
      return;
    }

    const clearPendingTimer = () => {
      if (showTimerRef.current !== null) {
        window.clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
    };

    const restoreSuppressedTitles = () => {
      for (const el of suppressedElsRef.current) {
        restoreNativeTitle(el);
      }
      suppressedElsRef.current = [];
    };

    const dismiss = () => {
      clearPendingTimer();
      restoreSuppressedTitles();
      activeElRef.current = null;
      setTooltip(null);
    };

    const handlePointerOver = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      const target = e.target as HTMLElement | null;
      if (!target) return;

      if (target.closest('[data-no-tahoe-pill]')) {
        if (activeElRef.current) dismiss();
        return;
      }

      const inManagedScope = Boolean(
        target.closest(MANAGED_SCOPE_SELECTOR) || target.closest('[data-tahoe-tooltip]')
      );
      if (!inManagedScope) {
        if (activeElRef.current) dismiss();
        return;
      }

      // Suppress native ~1s browser tooltips inside managed surfaces so redundant
      // visible-text controls never fall back to OS native popups.
      restoreSuppressedTitles();
      suppressNativeTitle(target, suppressedElsRef.current);

      const resolved = resolveDynamicTooltip(target);
      if (!resolved) {
        clearPendingTimer();
        activeElRef.current = null;
        setTooltip(null);
        return;
      }

      const { trigger, label } = resolved;
      if (activeElRef.current === trigger) return;

      clearPendingTimer();
      activeElRef.current = trigger;
      const rect = trigger.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      const isDark = Boolean(
        trigger.closest('.dark') || document.documentElement.classList.contains('dark')
      );

      showTimerRef.current = window.setTimeout(() => {
        showTimerRef.current = null;
        if (activeElRef.current !== trigger || !document.contains(trigger)) return;
        const freshRect = trigger.getBoundingClientRect();
        setCoords({ left: freshRect.left + freshRect.width / 2, top: freshRect.top, ready: false });
        setTooltip({
          label,
          anchorRect: {
            top: freshRect.top,
            left: freshRect.left,
            right: freshRect.right,
            bottom: freshRect.bottom,
            width: freshRect.width,
            height: freshRect.height,
          },
          isDark,
        });
      }, 55);
    };

    const handlePointerOut = (e: PointerEvent) => {
      const related = e.relatedTarget as HTMLElement | null;
      const current = activeElRef.current;
      if (!current) {
        if (
          suppressedElsRef.current.length > 0 &&
          (!related || !suppressedElsRef.current.some((el) => el.contains(related)))
        ) {
          restoreSuppressedTitles();
        }
        return;
      }
      if (related && current.contains(related)) return;
      dismiss();
    };

    document.addEventListener('pointerover', handlePointerOver, true);
    document.addEventListener('pointerout', handlePointerOut, true);
    window.addEventListener('pointerdown', dismiss, true);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('blur', dismiss);

    return () => {
      clearPendingTimer();
      restoreSuppressedTitles();
      document.removeEventListener('pointerover', handlePointerOver, true);
      document.removeEventListener('pointerout', handlePointerOut, true);
      window.removeEventListener('pointerdown', dismiss, true);
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('blur', dismiss);
      activeTahoeTooltipOwner = null;
    };
  }, []);

  useLayoutEffect(() => {
    if (!tooltip || !pillRef.current || typeof window === 'undefined') return;
    const pillRect = pillRef.current.getBoundingClientRect();
    const { anchorRect } = tooltip;
    const margin = 8;

    let left = anchorRect.left + anchorRect.width / 2 - pillRect.width / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - pillRect.width - margin));

    let top = anchorRect.top - pillRect.height - 8;
    if (top < margin) {
      top = Math.min(
        window.innerHeight - pillRect.height - margin,
        anchorRect.bottom + 8
      );
    }

    setCoords({ left: Math.round(left), top: Math.round(top), ready: true });
  }, [tooltip]);

  if (!tooltip || typeof document === 'undefined') return null;

  const isMultiline = tooltip.label.length > 44;

  return createPortal(
    <div
      ref={pillRef}
      role="tooltip"
      aria-hidden="true"
      style={{
        position: 'fixed',
        left: `${coords.left}px`,
        top: `${coords.top}px`,
        zIndex: 320,
        opacity: coords.ready ? 1 : 0,
        transition: 'opacity 110ms ease-out',
        ...(tooltip.isDark ? TAHOE_PILL_DARK_STYLE : TAHOE_PILL_LIGHT_STYLE),
      }}
      className={
        isMultiline
          ? 'pointer-events-none select-none rounded-2xl px-3.5 py-2 text-[12px] font-medium leading-[1.35] whitespace-normal break-words max-w-[360px] text-left backdrop-blur-xl'
          : 'pointer-events-none select-none rounded-full px-3 py-1 text-[12px] font-medium leading-[1.25] whitespace-nowrap max-w-[280px] truncate backdrop-blur-xl'
      }
    >
      {tooltip.label}
    </div>,
    document.body
  );
};
