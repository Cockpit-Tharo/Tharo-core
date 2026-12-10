'use client';

import React from 'react';
import { Mail, Phone } from 'lucide-react';

/**
 * Formats Indian and standard Salon phone numbers with a clean single-space
 * separator between the `+91` country code and the 10-digit subscriber number
 * (e.g. `+919820002002` or `+91 98200 02002` -> `+91 9820002002`).
 */
export function formatSalonPhone(raw?: string | null, fallback = '—'): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return fallback;

  const compactIndian = trimmed.match(/^\+?91[\s-]*(\d{5})[\s-]*(\d{5})$/);
  if (compactIndian) {
    return `+91 ${compactIndian[1]}${compactIndian[2]}`;
  }

  const tenDigits = trimmed.match(/^(\d{10})$/);
  if (tenDigits) {
    return `+91 ${tenDigits[1]}`;
  }

  return trimmed;
}

interface SalonPhoneInlineProps {
  phone?: string | null;
  fallback?: string;
  className?: string;
  iconClassName?: string;
}

/**
 * Shared inline phone readout pairing a leading phone icon with tabular
 * `+91 XXXXXXXXXX` formatting across Salon OS grid cards.
 */
export function SalonPhoneInline({
  phone,
  fallback = '—',
  className = '',
  iconClassName = 'w-3 h-3 text-slate-400 dark:text-zinc-500 shrink-0',
}: SalonPhoneInlineProps) {
  const formatted = formatSalonPhone(phone, fallback);
  const hasPhone = Boolean(String(phone ?? '').trim());

  return (
    <span className={`inline-flex items-center gap-1 tabular-nums whitespace-nowrap min-w-0 ${className}`}>
      {hasPhone && <Phone className={iconClassName} aria-hidden="true" />}
      <span className="truncate">{formatted}</span>
    </span>
  );
}

interface SalonEmailInlineProps {
  email?: string | null;
  className?: string;
  iconClassName?: string;
}

/**
 * Shared inline email readout pairing a leading Mail icon with wrapped or
 * truncated email addresses across Salon OS grid stacks.
 */
export function SalonEmailInline({
  email,
  className = '',
  iconClassName = 'w-3 h-3 text-slate-400 dark:text-zinc-500 shrink-0',
}: SalonEmailInlineProps) {
  const cleanEmail = String(email ?? '').trim();
  if (!cleanEmail) return null;

  return (
    <span className={`inline-flex items-center gap-1 min-w-0 ${className}`} title={cleanEmail}>
      <Mail className={iconClassName} aria-hidden="true" />
      <span className="truncate">{cleanEmail}</span>
    </span>
  );
}
