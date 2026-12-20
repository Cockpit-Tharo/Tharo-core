'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { buildWeddingThemeCssVars, isDarkHexColor } from '@/weds/lib/themeEngine';
import { getFontFamilyForScript } from '@/weds/lib/fontLoader';
import { useWeddingTheme } from '../WeddingThemeProvider';
import { useWeddingLocale } from '../WeddingLocaleProvider';

export interface GuestBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: 'md' | 'lg' | 'xl';
  hasUnsavedChanges?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
  ariaLabel?: string;
}

/**
 * Shared consumer-luxury modal bottom sheet (mobile-anchored) / centered dialog (sm+)
 * portaled to document.body at z-[120] with pointer swipe-to-dismiss, visualViewport
 * keyboard-inset clearance, isolated `--wed-*` variable inheritance, and Hindi discard guard.
 */
export function GuestBottomSheet({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'lg',
  hasUnsavedChanges = false,
  footer,
  children,
  ariaLabel,
}: GuestBottomSheetProps) {
  const { tokens } = useWeddingTheme();
  const { dict, activeScript, largeText } = useWeddingLocale();
  const [mounted, setMounted] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const dragStartRef = useRef<{ y: number; time: number } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const requestClose = useCallback(() => {
    if (hasUnsavedChanges && !confirmDiscard) {
      setConfirmDiscard(true);
      setDragY(0);
      return;
    }
    setConfirmDiscard(false);
    setDragY(0);
    onClose();
  }, [hasUnsavedChanges, confirmDiscard, onClose]);

  useEffect(() => {
    if (!open) {
      setConfirmDiscard(false);
      setDragY(0);
      setIsDragging(false);
      setKeyboardInset(0);
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (hasUnsavedChanges && !confirmDiscard) {
          setConfirmDiscard(true);
        } else {
          setConfirmDiscard(false);
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const vv = window.visualViewport;
    const updateViewportInset = () => {
      if (!vv) {
        setKeyboardInset(0);
        return;
      }
      const overlap = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      setKeyboardInset(overlap > 40 ? overlap : 0);
    };
    updateViewportInset();
    vv?.addEventListener('resize', updateViewportInset);
    vv?.addEventListener('scroll', updateViewportInset);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      vv?.removeEventListener('resize', updateViewportInset);
      vv?.removeEventListener('scroll', updateViewportInset);
    };
  }, [open, hasUnsavedChanges, confirmDiscard, onClose]);

  const themeVars = useMemo(() => buildWeddingThemeCssVars(tokens), [tokens]);
  const isDark = useMemo(() => isDarkHexColor(tokens.background), [tokens.background]);
  const dictRecord = dict as unknown as Record<string, string | undefined>;
  const closeLabel = dictRecord.btn_close || 'Close';
  const unsavedPrompt = dictRecord.msg_unsaved_changes_prompt || 'You have unsaved changes. Discard them?';
  const keepEditingLabel = dictRecord.btn_keep_editing || 'Keep Editing';
  const discardLabel = dictRecord.btn_discard || 'Discard';

  if (!open || !mounted) return null;

  const widthClass =
    maxWidth === 'md' ? 'sm:max-w-md' : maxWidth === 'xl' ? 'sm:max-w-xl' : 'sm:max-w-lg';

  const handleGrabberPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartRef.current = { y: e.clientY, time: Date.now() };
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
  };

  const handleGrabberPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const delta = Math.max(0, e.clientY - dragStartRef.current.y);
    setDragY(delta);
  };

  const handleGrabberPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const elapsed = Math.max(1, Date.now() - dragStartRef.current.time);
    const delta = Math.max(0, e.clientY - dragStartRef.current.y);
    const velocity = delta / elapsed;
    dragStartRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (delta >= 96 || (delta >= 40 && velocity >= 0.45)) {
      requestClose();
    } else {
      setDragY(0);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel || title}
      onClick={requestClose}
      data-wed-dark={isDark ? 'true' : 'false'}
      style={{
        ...themeVars,
        fontFamily: getFontFamilyForScript(activeScript),
      }}
      className={`weds-theme-root ${largeText ? 'weds-large-text' : ''} fixed inset-0 z-[120] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          ['--keyboard-inset' as string]: `${keyboardInset}px`,
          transform: dragY > 0 ? `translate3d(0, ${dragY}px, 0)` : undefined,
          transition: isDragging ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className={`weds-sheet-panel w-full ${widthClass} max-h-[92dvh] sm:max-h-[88dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[color:var(--wed-bg)] border-t sm:border border-[color:var(--wed-accent)]/35 shadow-2xl overflow-hidden text-[color:var(--wed-ink)]`}
      >
        {/* Mobile grabber handle with native pointer swipe-to-dismiss */}
        <div
          onPointerDown={handleGrabberPointerDown}
          onPointerMove={handleGrabberPointerMove}
          onPointerUp={handleGrabberPointerEnd}
          onPointerCancel={handleGrabberPointerEnd}
          className="sm:hidden flex justify-center pt-3 pb-1.5 shrink-0 touch-none cursor-grab active:cursor-grabbing"
          aria-hidden="true"
        >
          <span className="w-11 h-1.5 rounded-full bg-[color:var(--wed-muted-ink)]/35" />
        </div>

        {/* Sticky Sheet Header */}
        <div className="px-4 sm:px-5 pt-2 sm:pt-4 pb-3 border-b border-[color:var(--wed-accent)]/20 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1 space-y-0.5">
            <h3 className="weds-editorial-heading text-lg sm:text-xl font-semibold text-[color:var(--wed-ink)] leading-snug">
              {title}
            </h3>
            {subtitle && (
              <p className="text-sm text-[color:var(--wed-muted-ink)] leading-snug">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label={`${closeLabel} ${title}`}
            className="min-w-[44px] min-h-[44px] rounded-full border border-[color:var(--wed-accent)]/30 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-[color:var(--wed-accent)]/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Unsaved edits confirmation strip */}
        {confirmDiscard && (
          <div className="px-4 sm:px-5 py-3 bg-[color:var(--wed-badge-warn-bg)] border-b border-[color:var(--wed-accent)]/30 flex flex-wrap items-center justify-between gap-3 shrink-0 text-[color:var(--wed-badge-warn-ink)]">
            <p className="text-sm font-medium leading-snug">{unsavedPrompt}</p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-bg)] text-sm font-semibold text-[color:var(--wed-ink)] cursor-pointer"
              >
                {keepEditingLabel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  onClose();
                }}
                className="min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold cursor-pointer"
              >
                {discardLabel}
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Sheet Body */}
        <div
          className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4 ${
            !footer ? 'pb-[calc(max(1rem,env(safe-area-inset-bottom))+var(--keyboard-inset,0px))]' : ''
          }`}
        >
          {children}
        </div>

        {/* Safe-area Sticky Footer */}
        {footer && (
          <div className="px-4 sm:px-5 pt-3 pb-[calc(max(0.875rem,env(safe-area-inset-bottom))+var(--keyboard-inset,0px))] border-t border-[color:var(--wed-accent)]/20 bg-[color:var(--wed-surface)]/95 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
