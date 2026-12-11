'use client';

import React from 'react';
import { SalonClient } from '@/types/salon';

export type MembershipTierValue = SalonClient['membershipTier'] | string | undefined | null;

/**
 * Returns the canonical metallic gradient class behind client names for Gold, Silver,
 * and Platinum tiers, or `null` for plain/None standard profiles (pixel-matched to SalonClientsView).
 */
export function getClientTierNameClass(tier?: MembershipTierValue): string | null {
  if (tier === 'Gold') {
    return 'inline-block px-1.5 py-0.5 rounded-md bg-[linear-gradient(110deg,#f5df7b_0%,#fbf0a8_32%,#dfb142_68%,#f2d06b_100%)] text-[#1f1909] shadow-[inset_0_1px_0_rgba(255,255,255,0.72)] dark:bg-[linear-gradient(110deg,#edd15d_0%,#f8e38a_35%,#c9982c_70%,#e6bf4d_100%)] dark:text-[#171204]';
  }
  if (tier === 'Silver') {
    return 'inline-block px-1.5 py-0.5 rounded-md bg-[linear-gradient(90deg,#c5cbd3_0%,#f1f4f7_30%,#9ea6b2_56%,#eaeef2_82%,#bfc6cf_100%)] text-slate-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.78)] dark:bg-[linear-gradient(90deg,#9da5b1_0%,#e2e6ec_30%,#7d8591_56%,#cfd5de_82%,#9da5b1_100%)] dark:text-slate-950';
  }
  if (tier === 'Platinum') {
    return 'inline-block px-1.5 py-0.5 rounded-md bg-[linear-gradient(110deg,#1e293b_0%,#475569_36%,#0f172a_70%,#334155_100%)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] dark:bg-[linear-gradient(110deg,#334155_0%,#64748b_36%,#1e293b_70%,#475569_100%)] dark:text-white dark:ring-1 dark:ring-white/25';
  }
  return null;
}

/**
 * Formats membership tier display text cleanly without ever emitting literal "None Tier".
 */
export function getClientTierLabel(tier?: MembershipTierValue): string {
  if (tier === 'Gold' || tier === 'Silver' || tier === 'Platinum') {
    return tier;
  }
  return 'Standard';
}

/**
 * Tooltip label for tiered names (undefined for plain Standard/None members).
 */
export function getClientTierTooltip(tier?: MembershipTierValue): string | undefined {
  if (tier === 'Gold' || tier === 'Silver' || tier === 'Platinum') {
    return `${tier} Membership Tier`;
  }
  return undefined;
}

/**
 * Resolves a client's membership tier using an explicit tier if present, otherwise matching
 * clientId or last-10-digit phone number against a loaded CRM client list.
 */
export function resolveClientMembershipTier(
  clients: Pick<SalonClient, '_id' | 'phone' | 'membershipTier'>[],
  opts: {
    clientId?: string | null;
    clientPhone?: string | null;
    fallbackTier?: MembershipTierValue;
  }
): SalonClient['membershipTier'] {
  if (
    opts.fallbackTier === 'Gold' ||
    opts.fallbackTier === 'Silver' ||
    opts.fallbackTier === 'Platinum'
  ) {
    return opts.fallbackTier;
  }
  if (clients.length > 0) {
    if (opts.clientId) {
      const byId = clients.find((c) => c._id === opts.clientId);
      if (byId?.membershipTier) return byId.membershipTier;
    }
    const rawDigits = String(opts.clientPhone || '').replace(/\D/g, '');
    const lastTen = rawDigits.length >= 10 ? rawDigits.slice(-10) : rawDigits;
    if (lastTen) {
      const byPhone = clients.find((c) => {
        const d = String(c.phone || '').replace(/\D/g, '');
        return d.length >= 10 ? d.slice(-10) === lastTen : d === lastTen;
      });
      if (byPhone?.membershipTier) return byPhone.membershipTier;
    }
  }
  return 'None';
}

interface SalonClientTierNameProps {
  name: string;
  tier?: MembershipTierValue;
  variant?: 'card' | 'table' | 'drawer' | 'compact';
  className?: string;
}

/**
 * Renders a salon client's name with their membership tier metallic gradient box when Gold/Silver/Platinum,
 * or unadorned text when None/Standard.
 */
export const SalonClientTierName: React.FC<SalonClientTierNameProps> = ({
  name,
  tier,
  variant = 'card',
  className = '',
}) => {
  const tierCls = getClientTierNameClass(tier);
  const baseTextCls =
    variant === 'drawer'
      ? 'text-[15px] font-bold tracking-tight leading-snug'
      : variant === 'table'
      ? 'text-[12.5px] font-semibold leading-snug'
      : variant === 'compact'
      ? 'text-[11px] font-semibold leading-snug'
      : 'text-[13px] font-semibold leading-snug';
  const titleAttr = getClientTierTooltip(tier);

  if (!tierCls) {
    return (
      <span
        className={`${baseTextCls} text-slate-900 dark:text-white whitespace-normal break-words ${className}`.trim()}
      >
        {name}
      </span>
    );
  }

  return (
    <span
      title={titleAttr}
      className={`${baseTextCls} ${tierCls} whitespace-normal break-words align-baseline ${className}`.trim()}
    >
      {name}
    </span>
  );
};
