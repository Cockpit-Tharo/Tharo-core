'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle } from 'lucide-react';

export interface DentalValidationError {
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
  if (el.getAttribute('data-dental-phone') === 'true') return true;
  if ((el as HTMLInputElement).type === 'tel') return true;
  const nameAttr = (el.getAttribute('name') || '').toLowerCase();
  const labelLower = label.toLowerCase();
  return (
    nameAttr.includes('phone') ||
    labelLower.includes('phone') ||
    labelLower.includes('whatsapp') ||
    labelLower.includes('mobile')
  );
}

function isElementVisible(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  if (el.closest('[aria-hidden="true"]')) return false;
  return true;
}

/**
 * Validates native inputs/selects/textareas plus required DentalSelect combobox buttons
 * inside a DOM container without triggering browser-native OS tooltips.
 */
export function validateDentalFormContainer(
  container: HTMLElement,
  opts?: { checkHiddenMeasured?: boolean }
): DentalValidationError | null {
  const controls = Array.from(
    container.querySelectorAll<HTMLElement>(
      'input, select, textarea, [data-dental-select-required="true"]'
    )
  );

  for (const field of controls) {
    if ((field as HTMLInputElement).disabled || field.getAttribute('data-skip-validate') === 'true') {
      continue;
    }
    if (field.tagName === 'INPUT' && (field as HTMLInputElement).type === 'hidden') continue;
    if (!opts?.checkHiddenMeasured && !isElementVisible(field)) continue;

    const label = resolveFieldLabel(field);

    // Custom DentalSelect combobox validation
    if (field.getAttribute('data-dental-select-required') === 'true') {
      const selectedVal = (field.getAttribute('data-dental-select-value') || '').trim();
      if (!selectedVal) {
        return {
          anchorEl: field,
          fieldLabel: label,
          message: `Select ${label}`,
        };
      }
      continue;
    }

    const nativeField = field as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    const val = (nativeField.value || '').trim();
    const isSelect = nativeField.tagName === 'SELECT';
    const phoneField = nativeField.tagName === 'INPUT' && isPhoneInput(nativeField, label);

    if (nativeField.required) {
      if (!val || (phoneField && val === '+91')) {
        return {
          anchorEl: nativeField,
          fieldLabel: label,
          message: isSelect ? `Select ${label}` : `Enter ${label}`,
        };
      }
    }

    if (phoneField && val && (nativeField.required || val !== '+91')) {
      const digits = val.replace(/\D/g, '');
      const tenDigitCore =
        digits.startsWith('91') && digits.length >= 12 ? digits.slice(2) : digits;
      if (tenDigitCore.length < 10) {
        return {
          anchorEl: nativeField,
          fieldLabel: label,
          message: 'Enter a valid 10-digit phone number',
        };
      }
    }

    if (!nativeField.checkValidity()) {
      const v = nativeField.validity;
      let message = `Check ${label}`;
      if (v.valueMissing) {
        message = isSelect ? `Select ${label}` : `Enter ${label}`;
      } else if (v.typeMismatch) {
        const typeAttr = (nativeField as HTMLInputElement).type;
        message =
          typeAttr === 'email'
            ? 'Enter a valid email address'
            : typeAttr === 'url'
            ? 'Enter a valid link URL'
            : `Enter a valid ${label}`;
      } else if (v.rangeUnderflow) {
        message = `${label} must be at least ${(nativeField as HTMLInputElement).min || '0'}`;
      } else if (v.rangeOverflow) {
        message = `${label} cannot exceed ${(nativeField as HTMLInputElement).max || ''}`.trim();
      } else if (v.tooShort) {
        message = `${label} is too short`;
      } else if (v.patternMismatch) {
        message = `Enter a valid ${label}`;
      }
      return {
        anchorEl: nativeField,
        fieldLabel: label,
        message,
      };
    }
  }

  return null;
}

interface DentalValidationPopoverProps {
  error: DentalValidationError | null;
  onDismiss: () => void;
}

/**
 * macOS Tahoe / Liquid Glass validation callout rendered cleanly above or below
 * the invalid control via portal.
 */
export const DentalValidationPopover: React.FC<DentalValidationPopoverProps> = ({
  error,
  onDismiss,
}) => {
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    arrowLeft: number;
    placement: 'above' | 'below';
  } | null>(null);

  useEffect(() => {
    const anchor = error?.anchorEl;
    if (!error || !anchor || typeof window === 'undefined') return;

    const updatePosition = () => {
      const rect = anchor.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setCoords(null);
        return;
      }
      const popoverWidth = 256;
      const margin = 12;
      const anchorCenterX = rect.left + Math.min(rect.width * 0.35, 110);
      const clampedLeft = Math.max(
        margin,
        Math.min(anchorCenterX - popoverWidth / 2, window.innerWidth - popoverWidth - margin)
      );
      const arrowLeft = Math.max(18, Math.min(anchorCenterX - clampedLeft, popoverWidth - 18));
      const preferBelow = rect.bottom + 76 < window.innerHeight || rect.top < 84;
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
    const handlePointerDown = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      if (anchor.contains(target)) return;
      if ((target as HTMLElement)?.closest?.('[data-dental-validation-popover="true"]')) return;
      onDismiss();
    };

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('keydown', handleKey);
    anchor.addEventListener('input', handleFieldEdit);
    anchor.addEventListener('change', handleFieldEdit);
    anchor.addEventListener('click', handleFieldEdit);
    const timer = window.setTimeout(() => {
      document.addEventListener('mousedown', handlePointerDown);
    }, 60);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('keydown', handleKey);
      anchor.removeEventListener('input', handleFieldEdit);
      anchor.removeEventListener('change', handleFieldEdit);
      anchor.removeEventListener('click', handleFieldEdit);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [error, onDismiss]);

  const activeCoords = error?.anchorEl ? coords : null;
  if (!error || !activeCoords || typeof document === 'undefined') return null;

  const isDark =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

  return createPortal(
    <div className={isDark ? 'dark' : ''}>
      <div
        data-dental-validation-popover="true"
        role="alert"
        aria-live="polite"
        style={{
          position: 'fixed',
          top: activeCoords.top,
          left: activeCoords.left,
          width: 256,
          transform: activeCoords.placement === 'above' ? 'translateY(-100%)' : 'translateY(0)',
          zIndex: 9999,
        }}
        className="pointer-events-auto animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="relative rounded-2xl salon-liquid-glass px-3.5 py-2.5 text-slate-900 dark:text-slate-100">
          <div
            style={{ left: activeCoords.arrowLeft }}
            className={`absolute w-2.5 h-2.5 -translate-x-1/2 rotate-45 bg-white/95 dark:bg-[#1C1C22]/95 border-slate-200/90 dark:border-white/15 ${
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
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">
                Required for {error.fieldLabel}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
