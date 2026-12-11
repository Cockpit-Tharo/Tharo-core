'use client';

import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle } from 'lucide-react';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface SalonValidationError {
  anchorEl: HTMLElement | null;
  fieldLabel: string;
  message: string;
  blockId?: string;
}

function resolveFieldLabel(el: HTMLElement): string {
  const explicit = el.getAttribute('data-field-label') || el.getAttribute('aria-label');
  if (explicit) return explicit.replace(/\*/g, '').trim();

  const container = el.closest('div, label') || el.parentElement;
  const labelNode =
    container?.querySelector('label') ||
    container?.parentElement?.querySelector(':scope > label') ||
    el.parentElement?.previousElementSibling;
  if (labelNode?.textContent) {
    const raw = labelNode.textContent.replace(/\*/g, '').trim();
    if (raw && raw.length <= 60) return raw;
  }

  const placeholder = el.getAttribute('placeholder');
  if (placeholder) return placeholder.replace(/^e\.g\.\s*/i, '').slice(0, 40).trim();
  return 'This field';
}

function isPhoneInput(el: HTMLElement, label: string): boolean {
  if (el.getAttribute('data-salon-phone') === 'true') return true;
  if ((el as HTMLInputElement).type === 'tel') return true;
  const nameAttr = (el.getAttribute('name') || '').toLowerCase();
  const labelLower = label.toLowerCase();
  return nameAttr.includes('phone') || labelLower.includes('phone') || labelLower.includes('whatsapp') || labelLower.includes('mobile');
}

function isElementVisible(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  if (el.closest('[aria-hidden="true"]')) return false;
  return true;
}

/**
 * Validates all inputs/selects/textareas inside a DOM container without triggering
 * browser-native OS tooltips. Returns the first invalid field with clean macOS Tahoe copy.
 */
export function validateSalonFormContainer(
  container: HTMLElement,
  opts?: { checkHiddenMeasured?: boolean }
): SalonValidationError | null {
  const controls = Array.from(
    container.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea')
  );

  for (const field of controls) {
    if (field.disabled || field.getAttribute('data-skip-validate') === 'true') continue;
    if ((field as HTMLInputElement).type === 'hidden') continue;
    if (!opts?.checkHiddenMeasured && !isElementVisible(field)) continue;

    const isProxyInput = field.getAttribute('data-salon-proxy-input') === 'true';
    const anchorEl: HTMLElement = isProxyInput
      ? field.parentElement?.querySelector<HTMLElement>(
          '[data-date-picker-trigger="true"], [data-salon-select="true"], button'
        ) ?? field
      : field;
    const label = resolveFieldLabel(field);
    const val = (field.value || '').trim();
    const isSelect = field.tagName === 'SELECT' || isProxyInput;
    const phoneField = !isProxyInput && field.tagName === 'INPUT' && isPhoneInput(field, label);

    if (field.required) {
      if (!val || (phoneField && val === '+91')) {
        return {
          anchorEl,
          fieldLabel: label,
          message: isSelect ? `Select ${label}` : `Enter ${label}`,
        };
      }
    }

    if (phoneField && val && (field.required || val !== '+91')) {
      const digits = val.replace(/\D/g, '');
      const tenDigitCore = digits.startsWith('91') && digits.length >= 12 ? digits.slice(2) : digits;
      if (tenDigitCore.length < 10) {
        return {
          anchorEl: field,
          fieldLabel: label,
          message: 'Enter a valid 10-digit phone number',
        };
      }
    }

    if (!field.checkValidity()) {
      const v = field.validity;
      let message = `Check ${label}`;
      if (v.valueMissing) {
        message = isSelect ? `Select ${label}` : `Enter ${label}`;
      } else if (v.typeMismatch) {
        const typeAttr = (field as HTMLInputElement).type;
        message = typeAttr === 'email' ? 'Enter a valid email address' : typeAttr === 'url' ? 'Enter a valid link URL' : `Enter a valid ${label}`;
      } else if (v.rangeUnderflow) {
        message = `${label} must be at least ${(field as HTMLInputElement).min || '0'}`;
      } else if (v.rangeOverflow) {
        message = `${label} cannot exceed ${(field as HTMLInputElement).max || ''}`.trim();
      } else if (v.tooShort) {
        message = `${label} is too short`;
      } else if (v.patternMismatch) {
        message = `Enter a valid ${label}`;
      }
      return {
        anchorEl: field,
        fieldLabel: label,
        message,
      };
    }
  }

  return null;
}

interface SalonValidationPopoverProps {
  error: SalonValidationError | null;
  onDismiss: () => void;
}

/**
 * macOS Tahoe / Liquid Glass validation callout rendered cleanly above or below
 * the invalid control via portal (replaces Chrome/Edge orange native tooltips).
 */
export const SalonValidationPopover: React.FC<SalonValidationPopoverProps> = ({ error, onDismiss }) => {
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    arrowLeft: number;
    placement: 'above' | 'below';
  } | null>(null);

  useIsomorphicLayoutEffect(() => {
    const anchor = error?.anchorEl;
    if (!error || !anchor || typeof window === 'undefined') {
      return;
    }

    anchor.setAttribute('data-salon-invalid', 'true');

    const updatePosition = () => {
      const rect = anchor.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setCoords(null);
        return;
      }
      const vvW = window.visualViewport?.width || window.innerWidth;
      const vvH = window.visualViewport?.height || window.innerHeight;
      const popoverWidth = Math.min(256, Math.max(200, vvW - 24));
      const margin = 12;
      const anchorCenterX = rect.left + Math.min(rect.width * 0.35, 110);
      const clampedLeft = Math.max(
        margin,
        Math.min(anchorCenterX - popoverWidth / 2, vvW - popoverWidth - margin)
      );
      const arrowLeft = Math.max(18, Math.min(anchorCenterX - clampedLeft, popoverWidth - 18));
      const preferBelow = rect.bottom + 76 < vvH || rect.top < 84;
      setCoords({
        top: preferBelow ? rect.bottom + 8 : rect.top - 8,
        left: clampedLeft,
        arrowLeft,
        placement: preferBelow ? 'below' : 'above',
      });
    };

    updatePosition();

    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onDismiss();
    };
    const handleFieldEdit = () => onDismiss();
    const handlePointerDown = (ev: PointerEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      if (anchor.contains(target)) return;
      const el = target as HTMLElement;
      if (el?.closest?.('[data-salon-validation-popover="true"]')) return;
      if (el?.closest?.('[data-paged-form-footer="true"] button')) return;
      onDismiss();
    };

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    window.visualViewport?.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('scroll', updatePosition);
    window.addEventListener('keydown', handleKey);
    anchor.addEventListener('input', handleFieldEdit);
    anchor.addEventListener('change', handleFieldEdit);
    const handleTriggerClick = () => {
      if (anchor.tagName === 'BUTTON') onDismiss();
    };
    anchor.addEventListener('click', handleTriggerClick);
    const timer = window.setTimeout(() => {
      document.addEventListener('pointerdown', handlePointerDown);
    }, 60);

    return () => {
      anchor.removeAttribute('data-salon-invalid');
      window.clearTimeout(timer);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      window.visualViewport?.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('scroll', updatePosition);
      window.removeEventListener('keydown', handleKey);
      anchor.removeEventListener('input', handleFieldEdit);
      anchor.removeEventListener('change', handleFieldEdit);
      anchor.removeEventListener('click', handleTriggerClick);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [error, onDismiss]);

  const activeCoords = error?.anchorEl ? coords : null;
  if (!error || !activeCoords || typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-salon-validation-popover="true"
      role="alert"
      aria-live="polite"
      style={{
        position: 'fixed',
        top: activeCoords.top,
        left: activeCoords.left,
        width: 'min(256px, calc(100vw - 24px))',
        transform: activeCoords.placement === 'above' ? 'translateY(-100%)' : 'translateY(0)',
        zIndex: 9999,
      }}
      className="pointer-events-auto animate-in fade-in zoom-in-95 duration-150"
    >
      <div className="relative rounded-2xl border border-slate-200/90 dark:border-white/15 bg-white/95 dark:bg-[#16171e]/95 backdrop-blur-xl px-3.5 py-2.5 shadow-[0_12px_32px_rgba(15,23,42,0.14)] text-slate-900 dark:text-slate-100">
        <div
          style={{ left: activeCoords.arrowLeft }}
          className={`absolute w-2.5 h-2.5 -translate-x-1/2 rotate-45 bg-white/95 dark:bg-[#16171e]/95 border-slate-200/90 dark:border-white/15 ${
            activeCoords.placement === 'below'
              ? '-top-[6px] border-l border-t'
              : '-bottom-[6px] border-r border-b'
          }`}
        />
        <div className="relative flex items-start gap-2.5">
          <div className="w-5 h-5 rounded-full bg-rose-500/12 dark:bg-rose-500/20 flex items-center justify-center shrink-0 mt-0.5">
            <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold text-slate-900 dark:text-white leading-tight truncate">
              {error.message}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
              Required for {error.fieldLabel}
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
