export type SalonBentoStatusTheme = {
  label: string;
  cardGradientClass: string;
  monthStripClass: string;
  badgeClass: string;
  innerChipClass: string;
  secondaryTextClass: string;
};

const TRANSLUCENT_INNER_CHIP =
  'bg-white/55 text-current border-current/20 dark:bg-white/[0.10] dark:text-current dark:border-white/20';

const TRANSLUCENT_GLASS_SURFACE_LIGHT =
  'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.68),0_1px_2px_rgba(15,23,42,0.04)]';

const TRANSLUCENT_GLASS_SURFACE_DARK =
  'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(0,0,0,0.22)]';

const TRANSLUCENT_GLASS_SURFACE_BASE =
  'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.68),0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(0,0,0,0.22)]';

export const SALON_STATUS_BADGE_BASE =
  'inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 whitespace-nowrap backdrop-blur-xs';

export const SALON_BENTO_STATUS_SURFACES_LIGHT = {
  cancelled: `${TRANSLUCENT_GLASS_SURFACE_LIGHT} bg-[linear-gradient(125deg,rgba(255,163,163,0.18)_0%,rgba(255,102,102,0.22)_60%,rgba(242,82,82,0.16)_100%)] text-[#991b1b] border-[#ef4444]/35`,
  obsidian: `${TRANSLUCENT_GLASS_SURFACE_LIGHT} bg-[linear-gradient(125deg,rgba(63,63,70,0.08)_0%,rgba(24,24,27,0.15)_60%,rgba(9,9,11,0.11)_100%)] text-zinc-900 border-zinc-900/22`,
  pastelYellow: `${TRANSLUCENT_GLASS_SURFACE_LIGHT} bg-[linear-gradient(125deg,rgba(253,253,150,0.28)_0%,rgba(247,232,100,0.24)_58%,rgba(234,204,64,0.18)_100%)] text-[#785305] border-[#d4b029]/45`,
  cerulean: `${TRANSLUCENT_GLASS_SURFACE_LIGHT} bg-[linear-gradient(125deg,rgba(56,189,248,0.12)_0%,rgba(0,123,167,0.18)_58%,rgba(0,102,140,0.13)_100%)] text-[#005473] border-[#007BA7]/32`,
  sage: `${TRANSLUCENT_GLASS_SURFACE_LIGHT} bg-[linear-gradient(125deg,rgba(163,222,199,0.22)_0%,rgba(124,193,167,0.24)_55%,rgba(87,154,130,0.16)_100%)] text-[#165b44] border-[#4d8e77]/35`,
  mint: `${TRANSLUCENT_GLASS_SURFACE_LIGHT} bg-[linear-gradient(125deg,rgba(212,238,214,0.28)_0%,rgba(200,230,202,0.24)_58%,rgba(175,215,179,0.18)_100%)] text-[#1d5e2a] border-[#6fb176]/35`,
  teal: `${TRANSLUCENT_GLASS_SURFACE_LIGHT} bg-[linear-gradient(125deg,rgba(45,212,191,0.14)_0%,rgba(15,118,110,0.18)_58%,rgba(17,94,89,0.13)_100%)] text-[#0f5b55] border-[#0f766e]/32`,
  slate: `${TRANSLUCENT_GLASS_SURFACE_LIGHT} bg-[linear-gradient(125deg,rgba(241,245,249,0.55)_0%,rgba(226,232,240,0.48)_58%,rgba(203,213,225,0.38)_100%)] text-slate-700 border-slate-300/80`,
  lavender: `${TRANSLUCENT_GLASS_SURFACE_LIGHT} bg-[linear-gradient(125deg,rgba(233,227,255,0.28)_0%,rgba(183,162,250,0.22)_58%,rgba(159,133,247,0.16)_100%)] text-[#5232a8] border-[#8b6ff0]/32`,
} as const;

export const SALON_BENTO_STATUS_SURFACES_DARK = {
  cancelled: `${TRANSLUCENT_GLASS_SURFACE_DARK} bg-[linear-gradient(125deg,rgba(255,130,130,0.18)_0%,rgba(255,102,102,0.24)_60%,rgba(220,38,38,0.16)_100%)] text-[#fecaca] border-[#ff8a8a]/35`,
  obsidian: `${TRANSLUCENT_GLASS_SURFACE_DARK} bg-[linear-gradient(125deg,rgba(244,244,245,0.14)_0%,rgba(161,161,170,0.18)_60%,rgba(113,113,122,0.12)_100%)] text-zinc-100 border-white/28`,
  pastelYellow: `${TRANSLUCENT_GLASS_SURFACE_DARK} bg-[linear-gradient(125deg,rgba(253,253,150,0.16)_0%,rgba(250,224,90,0.20)_58%,rgba(234,179,8,0.14)_100%)] text-[#fef08a] border-[#fde047]/35`,
  cerulean: `${TRANSLUCENT_GLASS_SURFACE_DARK} bg-[linear-gradient(125deg,rgba(56,189,248,0.16)_0%,rgba(0,123,167,0.24)_58%,rgba(14,116,144,0.18)_100%)] text-[#bae6fd] border-[#38bdf8]/35`,
  sage: `${TRANSLUCENT_GLASS_SURFACE_DARK} bg-[linear-gradient(125deg,rgba(124,193,167,0.18)_0%,rgba(87,154,130,0.22)_55%,rgba(52,211,153,0.14)_100%)] text-[#a7f3d0] border-[#6ee7b7]/32`,
  mint: `${TRANSLUCENT_GLASS_SURFACE_DARK} bg-[linear-gradient(125deg,rgba(134,239,172,0.15)_0%,rgba(74,222,128,0.18)_58%,rgba(34,197,94,0.12)_100%)] text-[#bbf7d0] border-[#86efac]/30`,
  teal: `${TRANSLUCENT_GLASS_SURFACE_DARK} bg-[linear-gradient(125deg,rgba(45,212,191,0.16)_0%,rgba(15,118,110,0.24)_58%,rgba(13,148,136,0.16)_100%)] text-[#99f6e4] border-[#2dd4bf]/35`,
  slate: `${TRANSLUCENT_GLASS_SURFACE_DARK} bg-[linear-gradient(125deg,rgba(148,163,184,0.15)_0%,rgba(100,116,139,0.18)_58%,rgba(71,85,105,0.14)_100%)] text-slate-200 border-white/20`,
  lavender: `${TRANSLUCENT_GLASS_SURFACE_DARK} bg-[linear-gradient(125deg,rgba(196,181,253,0.18)_0%,rgba(167,139,250,0.22)_58%,rgba(139,92,246,0.15)_100%)] text-[#ddd6fe] border-[#c4b5fd]/32`,
} as const;

export type SalonBentoStatusToneKey = keyof typeof SALON_BENTO_STATUS_SURFACES_LIGHT;

export function getSalonBentoStatusSurface(
  key: SalonBentoStatusToneKey,
  isDarkSurface = false
): string {
  return isDarkSurface
    ? SALON_BENTO_STATUS_SURFACES_DARK[key]
    : SALON_BENTO_STATUS_SURFACES_LIGHT[key];
}

export const SALON_BENTO_STATUS_SURFACES = {
  cancelled: `${TRANSLUCENT_GLASS_SURFACE_BASE} bg-[linear-gradient(125deg,rgba(255,163,163,0.18)_0%,rgba(255,102,102,0.22)_60%,rgba(242,82,82,0.16)_100%)] text-[#991b1b] border-[#ef4444]/35 dark:bg-[linear-gradient(125deg,rgba(255,130,130,0.18)_0%,rgba(255,102,102,0.24)_60%,rgba(220,38,38,0.16)_100%)] dark:text-[#fecaca] dark:border-[#ff8a8a]/35`,
  obsidian: `${TRANSLUCENT_GLASS_SURFACE_BASE} bg-[linear-gradient(125deg,rgba(63,63,70,0.08)_0%,rgba(24,24,27,0.15)_60%,rgba(9,9,11,0.11)_100%)] text-zinc-900 border-zinc-900/22 dark:bg-[linear-gradient(125deg,rgba(244,244,245,0.14)_0%,rgba(161,161,170,0.18)_60%,rgba(113,113,122,0.12)_100%)] dark:text-zinc-100 dark:border-white/28`,
  pastelYellow: `${TRANSLUCENT_GLASS_SURFACE_BASE} bg-[linear-gradient(125deg,rgba(253,253,150,0.28)_0%,rgba(247,232,100,0.24)_58%,rgba(234,204,64,0.18)_100%)] text-[#785305] border-[#d4b029]/45 dark:bg-[linear-gradient(125deg,rgba(253,253,150,0.16)_0%,rgba(250,224,90,0.20)_58%,rgba(234,179,8,0.14)_100%)] dark:text-[#fef08a] dark:border-[#fde047]/35`,
  cerulean: `${TRANSLUCENT_GLASS_SURFACE_BASE} bg-[linear-gradient(125deg,rgba(56,189,248,0.12)_0%,rgba(0,123,167,0.18)_58%,rgba(0,102,140,0.13)_100%)] text-[#005473] border-[#007BA7]/32 dark:bg-[linear-gradient(125deg,rgba(56,189,248,0.16)_0%,rgba(0,123,167,0.24)_58%,rgba(14,116,144,0.18)_100%)] dark:text-[#bae6fd] dark:border-[#38bdf8]/35`,
  sage: `${TRANSLUCENT_GLASS_SURFACE_BASE} bg-[linear-gradient(125deg,rgba(163,222,199,0.22)_0%,rgba(124,193,167,0.24)_55%,rgba(87,154,130,0.16)_100%)] text-[#165b44] border-[#4d8e77]/35 dark:bg-[linear-gradient(125deg,rgba(124,193,167,0.18)_0%,rgba(87,154,130,0.22)_55%,rgba(52,211,153,0.14)_100%)] dark:text-[#a7f3d0] dark:border-[#6ee7b7]/32`,
  mint: `${TRANSLUCENT_GLASS_SURFACE_BASE} bg-[linear-gradient(125deg,rgba(212,238,214,0.28)_0%,rgba(200,230,202,0.24)_58%,rgba(175,215,179,0.18)_100%)] text-[#1d5e2a] border-[#6fb176]/35 dark:bg-[linear-gradient(125deg,rgba(134,239,172,0.15)_0%,rgba(74,222,128,0.18)_58%,rgba(34,197,94,0.12)_100%)] dark:text-[#bbf7d0] dark:border-[#86efac]/30`,
  teal: `${TRANSLUCENT_GLASS_SURFACE_BASE} bg-[linear-gradient(125deg,rgba(45,212,191,0.14)_0%,rgba(15,118,110,0.18)_58%,rgba(17,94,89,0.13)_100%)] text-[#0f5b55] border-[#0f766e]/32 dark:bg-[linear-gradient(125deg,rgba(45,212,191,0.16)_0%,rgba(15,118,110,0.24)_58%,rgba(13,148,136,0.16)_100%)] dark:text-[#99f6e4] dark:border-[#2dd4bf]/35`,
  slate: `${TRANSLUCENT_GLASS_SURFACE_BASE} bg-[linear-gradient(125deg,rgba(241,245,249,0.55)_0%,rgba(226,232,240,0.48)_58%,rgba(203,213,225,0.38)_100%)] text-slate-700 border-slate-300/80 dark:bg-[linear-gradient(125deg,rgba(148,163,184,0.15)_0%,rgba(100,116,139,0.18)_58%,rgba(71,85,105,0.14)_100%)] dark:text-slate-200 dark:border-white/20`,
  lavender: `${TRANSLUCENT_GLASS_SURFACE_BASE} bg-[linear-gradient(125deg,rgba(233,227,255,0.28)_0%,rgba(183,162,250,0.22)_58%,rgba(159,133,247,0.16)_100%)] text-[#5232a8] border-[#8b6ff0]/32 dark:bg-[linear-gradient(125deg,rgba(196,181,253,0.18)_0%,rgba(167,139,250,0.22)_58%,rgba(139,92,246,0.15)_100%)] dark:text-[#ddd6fe] dark:border-[#c4b5fd]/32`,
} as const;

const buildBentoStatusTheme = (
  label: string,
  bentoSurfaceClass: string
): SalonBentoStatusTheme => ({
  label,
  cardGradientClass: bentoSurfaceClass,
  monthStripClass: bentoSurfaceClass,
  badgeClass: bentoSurfaceClass,
  innerChipClass: TRANSLUCENT_INNER_CHIP,
  secondaryTextClass: 'text-current opacity-85',
});

export const SCHEDULE_STATUS_THEMES: Record<string, SalonBentoStatusTheme> = {
  cancelled: buildBentoStatusTheme('Cancelled', SALON_BENTO_STATUS_SURFACES.cancelled),
  in_chair: buildBentoStatusTheme('In Chair', SALON_BENTO_STATUS_SURFACES.obsidian),
  pending: buildBentoStatusTheme('Pending', SALON_BENTO_STATUS_SURFACES.pastelYellow),
  booked: buildBentoStatusTheme('Booked', SALON_BENTO_STATUS_SURFACES.pastelYellow),
  no_show: buildBentoStatusTheme('No Show', SALON_BENTO_STATUS_SURFACES.cerulean),
  confirmed: buildBentoStatusTheme('Confirmed', SALON_BENTO_STATUS_SURFACES.sage),
  completed: buildBentoStatusTheme('Completed', SALON_BENTO_STATUS_SURFACES.mint),
  checked_in: buildBentoStatusTheme('Checked In', SALON_BENTO_STATUS_SURFACES.teal),
};

export function getScheduleStatusTheme(status?: string): SalonBentoStatusTheme {
  const key = String(status || 'pending').toLowerCase();
  return SCHEDULE_STATUS_THEMES[key] || SCHEDULE_STATUS_THEMES.pending;
}

export function formatScheduleStatusLabel(status?: string): string {
  const key = String(status || 'pending').toLowerCase();
  if (SCHEDULE_STATUS_THEMES[key]) return SCHEDULE_STATUS_THEMES[key].label;
  return key
    .split('_')
    .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : ''))
    .join(' ');
}

const WAITLIST_SURFACE_MAP: Record<string, string> = {
  waiting: SALON_BENTO_STATUS_SURFACES.pastelYellow,
  notified: SALON_BENTO_STATUS_SURFACES.cerulean,
  booked: SALON_BENTO_STATUS_SURFACES.sage,
  cancelled: SALON_BENTO_STATUS_SURFACES.cancelled,
};

export function getWaitlistStatusBadgeClass(status?: string): string {
  const key = String(status || 'waiting').toLowerCase();
  const surface = WAITLIST_SURFACE_MAP[key] || SALON_BENTO_STATUS_SURFACES.pastelYellow;
  return `${SALON_STATUS_BADGE_BASE} ${surface}`;
}

export type SalonBentoStatusMeta = {
  label: string;
  badgeClass: string;
};

const makeStatusMeta = (label: string, surface: string): SalonBentoStatusMeta => ({
  label,
  badgeClass: `${SALON_STATUS_BADGE_BASE} ${surface}`,
});

const INVOICE_STATUS_MAP: Record<string, SalonBentoStatusMeta> = {
  paid: makeStatusMeta('Paid', SALON_BENTO_STATUS_SURFACES.sage),
  pending: makeStatusMeta('Pending Online', SALON_BENTO_STATUS_SURFACES.pastelYellow),
  draft: makeStatusMeta('Draft', SALON_BENTO_STATUS_SURFACES.slate),
  refunded: makeStatusMeta('Refunded', SALON_BENTO_STATUS_SURFACES.cancelled),
  cancelled: makeStatusMeta('Cancelled', SALON_BENTO_STATUS_SURFACES.slate),
};

export function getInvoiceStatusMeta(status?: string): SalonBentoStatusMeta {
  const key = String(status || 'paid').toLowerCase();
  const formattedFallback = key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return INVOICE_STATUS_MAP[key] || makeStatusMeta(formattedFallback || 'Unknown', SALON_BENTO_STATUS_SURFACES.slate);
}

const EXPENSE_STATUS_MAP: Record<string, SalonBentoStatusMeta> = {
  paid: makeStatusMeta('Paid', SALON_BENTO_STATUS_SURFACES.sage),
  pending: makeStatusMeta('Pending', SALON_BENTO_STATUS_SURFACES.pastelYellow),
  cancelled: makeStatusMeta('Cancelled', SALON_BENTO_STATUS_SURFACES.cancelled),
};

export function getExpenseStatusMeta(status?: string): SalonBentoStatusMeta {
  const key = String(status || 'pending').toLowerCase();
  return EXPENSE_STATUS_MAP[key] || makeStatusMeta(status || 'Pending', SALON_BENTO_STATUS_SURFACES.slate);
}

export function getInventoryStockBadgeClass(tier: 'out' | 'low' | 'healthy'): string {
  if (tier === 'out') return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cancelled}`;
  if (tier === 'low') return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.pastelYellow}`;
  return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.sage}`;
}

const PO_STATUS_MAP: Record<string, SalonBentoStatusMeta> = {
  received: makeStatusMeta('Completed', SALON_BENTO_STATUS_SURFACES.sage),
  partially_received: makeStatusMeta('Partial GRN', SALON_BENTO_STATUS_SURFACES.cerulean),
  ordered: makeStatusMeta('Sent', SALON_BENTO_STATUS_SURFACES.pastelYellow),
  cancelled: makeStatusMeta('Cancelled', SALON_BENTO_STATUS_SURFACES.cancelled),
  draft: makeStatusMeta('Draft', SALON_BENTO_STATUS_SURFACES.slate),
};

export function getInventoryPoStatusMeta(status?: string): SalonBentoStatusMeta {
  const key = String(status || 'draft').toLowerCase();
  return PO_STATUS_MAP[key] || PO_STATUS_MAP.draft;
}

const AUDIT_STATUS_MAP: Record<string, SalonBentoStatusMeta> = {
  completed: makeStatusMeta('Finalized', SALON_BENTO_STATUS_SURFACES.mint),
  in_progress: makeStatusMeta('In Progress', SALON_BENTO_STATUS_SURFACES.obsidian),
  cancelled: makeStatusMeta('Cancelled', SALON_BENTO_STATUS_SURFACES.cancelled),
};

export function getInventoryAuditStatusMeta(status?: string): SalonBentoStatusMeta {
  const key = String(status || 'in_progress').toLowerCase();
  return AUDIT_STATUS_MAP[key] || AUDIT_STATUS_MAP.in_progress;
}

export function getStaffFloorStatusBadgeClass(status?: string): string {
  switch (status) {
    case 'in_chair':
      return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.obsidian}`;
    case 'available':
      return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.sage}`;
    case 'break':
      return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.lavender}`;
    case 'off_duty':
    default:
      return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`;
  }
}

export function getAttendanceStatusBadgeClass(status?: string): string {
  switch (status) {
    case 'Present':
      return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.sage}`;
    case 'Late':
      return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.pastelYellow}`;
    case 'Half_Day':
    case 'On_Leave':
      return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.lavender}`;
    case 'Weekly_Off':
      return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cerulean}`;
    case 'Absent':
    default:
      return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cancelled}`;
  }
}

const PAYROLL_STATUS_MAP: Record<string, SalonBentoStatusMeta> = {
  paid: makeStatusMeta('Paid', SALON_BENTO_STATUS_SURFACES.sage),
  approved: makeStatusMeta('Approved', SALON_BENTO_STATUS_SURFACES.cerulean),
  draft: makeStatusMeta('Draft', SALON_BENTO_STATUS_SURFACES.slate),
};

export function getPayrollStatusMeta(status?: string): SalonBentoStatusMeta {
  const key = String(status || 'draft').toLowerCase();
  return PAYROLL_STATUS_MAP[key] || PAYROLL_STATUS_MAP.draft;
}

export function getFormSubmissionStatusMeta(status?: string, hasAllergies?: boolean): SalonBentoStatusMeta {
  if (status === 'flagged' || hasAllergies) {
    return makeStatusMeta('Allergy Flagged', SALON_BENTO_STATUS_SURFACES.cancelled);
  }
  if (status === 'signed') {
    return makeStatusMeta('E-Signed', SALON_BENTO_STATUS_SURFACES.sage);
  }
  return makeStatusMeta('Pending', SALON_BENTO_STATUS_SURFACES.pastelYellow);
}

export function getLoyaltyPassStatusMeta(active: boolean, expired: boolean, exhausted: boolean): SalonBentoStatusMeta {
  if (active) return makeStatusMeta('Active Pass', SALON_BENTO_STATUS_SURFACES.sage);
  if (expired && !exhausted) return makeStatusMeta('Expired', SALON_BENTO_STATUS_SURFACES.pastelYellow);
  return makeStatusMeta('Exhausted', SALON_BENTO_STATUS_SURFACES.slate);
}

const COUPON_STATUS_MAP: Record<string, SalonBentoStatusMeta> = {
  active: makeStatusMeta('Active', SALON_BENTO_STATUS_SURFACES.sage),
  scheduled: makeStatusMeta('Scheduled', SALON_BENTO_STATUS_SURFACES.lavender),
  expired: makeStatusMeta('Expired', SALON_BENTO_STATUS_SURFACES.pastelYellow),
  exhausted: makeStatusMeta('Limit Reached', SALON_BENTO_STATUS_SURFACES.cancelled),
  inactive: makeStatusMeta('Paused', SALON_BENTO_STATUS_SURFACES.slate),
};

export function getCouponStatusMeta(status?: string): SalonBentoStatusMeta {
  const key = String(status || 'active').toLowerCase();
  return COUPON_STATUS_MAP[key] || COUPON_STATUS_MAP.active;
}

export type SalonBentoSurfaceKey = keyof typeof SALON_BENTO_STATUS_SURFACES;

const SALON_BENTO_SURFACE_LIGHT: Record<SalonBentoSurfaceKey, string> = {
  cancelled:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.68),0_1px_2px_rgba(15,23,42,0.04)] bg-[linear-gradient(125deg,rgba(255,163,163,0.22)_0%,rgba(255,102,102,0.24)_60%,rgba(242,82,82,0.18)_100%)] text-[#991b1b] border-[#ef4444]/35',
  obsidian:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.68),0_1px_2px_rgba(15,23,42,0.04)] bg-[linear-gradient(125deg,rgba(63,63,70,0.09)_0%,rgba(24,24,27,0.16)_60%,rgba(9,9,11,0.12)_100%)] text-zinc-900 border-zinc-900/22',
  pastelYellow:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.68),0_1px_2px_rgba(15,23,42,0.04)] bg-[linear-gradient(125deg,rgba(253,253,150,0.34)_0%,rgba(247,232,100,0.28)_58%,rgba(234,204,64,0.20)_100%)] text-[#785305] border-[#d4b029]/45',
  cerulean:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.68),0_1px_2px_rgba(15,23,42,0.04)] bg-[linear-gradient(125deg,rgba(56,189,248,0.14)_0%,rgba(0,123,167,0.19)_58%,rgba(0,102,140,0.14)_100%)] text-[#005473] border-[#007BA7]/32',
  sage:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.68),0_1px_2px_rgba(15,23,42,0.04)] bg-[linear-gradient(125deg,rgba(163,222,199,0.24)_0%,rgba(124,193,167,0.25)_55%,rgba(87,154,130,0.18)_100%)] text-[#165b44] border-[#4d8e77]/35',
  mint:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.68),0_1px_2px_rgba(15,23,42,0.04)] bg-[linear-gradient(125deg,rgba(212,238,214,0.30)_0%,rgba(200,230,202,0.26)_58%,rgba(175,215,179,0.20)_100%)] text-[#1d5e2a] border-[#6fb176]/35',
  teal:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.68),0_1px_2px_rgba(15,23,42,0.04)] bg-[linear-gradient(125deg,rgba(45,212,191,0.16)_0%,rgba(15,118,110,0.19)_58%,rgba(17,94,89,0.14)_100%)] text-[#0f5b55] border-[#0f766e]/32',
  slate:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.68),0_1px_2px_rgba(15,23,42,0.04)] bg-[linear-gradient(125deg,rgba(241,245,249,0.62)_0%,rgba(226,232,240,0.52)_58%,rgba(203,213,225,0.42)_100%)] text-slate-700 border-slate-300/80',
  lavender:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.68),0_1px_2px_rgba(15,23,42,0.04)] bg-[linear-gradient(125deg,rgba(233,227,255,0.34)_0%,rgba(183,162,250,0.24)_58%,rgba(159,133,247,0.18)_100%)] text-[#5232a8] border-[#8b6ff0]/32',
};

const SALON_BENTO_SURFACE_DARK: Record<SalonBentoSurfaceKey, string> = {
  cancelled:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(0,0,0,0.22)] bg-[linear-gradient(125deg,rgba(255,130,130,0.18)_0%,rgba(255,102,102,0.24)_60%,rgba(220,38,38,0.16)_100%)] text-[#fecaca] border-[#ff8a8a]/35',
  obsidian:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(0,0,0,0.22)] bg-[linear-gradient(125deg,rgba(244,244,245,0.14)_0%,rgba(161,161,170,0.18)_60%,rgba(113,113,122,0.12)_100%)] text-zinc-100 border-white/28',
  pastelYellow:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(0,0,0,0.22)] bg-[linear-gradient(125deg,rgba(253,253,150,0.16)_0%,rgba(250,224,90,0.20)_58%,rgba(234,179,8,0.14)_100%)] text-[#fef08a] border-[#fde047]/35',
  cerulean:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(0,0,0,0.22)] bg-[linear-gradient(125deg,rgba(56,189,248,0.16)_0%,rgba(0,123,167,0.24)_58%,rgba(14,116,144,0.18)_100%)] text-[#bae6fd] border-[#38bdf8]/35',
  sage:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(0,0,0,0.22)] bg-[linear-gradient(125deg,rgba(124,193,167,0.18)_0%,rgba(87,154,130,0.22)_55%,rgba(52,211,153,0.14)_100%)] text-[#a7f3d0] border-[#6ee7b7]/32',
  mint:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(0,0,0,0.22)] bg-[linear-gradient(125deg,rgba(134,239,172,0.15)_0%,rgba(74,222,128,0.18)_58%,rgba(34,197,94,0.12)_100%)] text-[#bbf7d0] border-[#86efac]/30',
  teal:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(0,0,0,0.22)] bg-[linear-gradient(125deg,rgba(45,212,191,0.16)_0%,rgba(15,118,110,0.24)_58%,rgba(13,148,136,0.16)_100%)] text-[#99f6e4] border-[#2dd4bf]/35',
  slate:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(0,0,0,0.22)] bg-[linear-gradient(125deg,rgba(148,163,184,0.15)_0%,rgba(100,116,139,0.18)_58%,rgba(71,85,105,0.14)_100%)] text-slate-200 border-white/20',
  lavender:
    'backdrop-blur-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(0,0,0,0.22)] bg-[linear-gradient(125deg,rgba(196,181,253,0.18)_0%,rgba(167,139,250,0.22)_58%,rgba(139,92,246,0.15)_100%)] text-[#ddd6fe] border-[#c4b5fd]/32',
};

const TONE_TO_SURFACE_KEY: Record<string, SalonBentoSurfaceKey> = {
  coral: 'cancelled',
  rose: 'cancelled',
  cancelled: 'cancelled',
  amber: 'pastelYellow',
  pastelYellow: 'pastelYellow',
  emerald: 'sage',
  mint: 'mint',
  sage: 'sage',
  teal: 'teal',
  blue: 'cerulean',
  sky: 'cerulean',
  cerulean: 'cerulean',
  purple: 'lavender',
  indigo: 'lavender',
  pink: 'lavender',
  lavender: 'lavender',
  charcoal: 'obsidian',
  obsidian: 'obsidian',
  slate: 'slate',
  neutral: 'slate',
};

/**
 * Returns dotless translucent Bento status pill classes matching Waitlist/Schedule/Invoices badges
 * while preserving the caller's semantic color and adapting safely for fixed light/dark widget cards.
 */
export function getSalonBentoToneBadgeClass(
  tone?: string,
  surfaceVariant: 'adaptive' | 'light' | 'dark' = 'adaptive'
): string {
  const key: SalonBentoSurfaceKey = TONE_TO_SURFACE_KEY[tone || 'slate'] || 'slate';
  if (surfaceVariant === 'light') {
    return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_SURFACE_LIGHT[key]}`;
  }
  if (surfaceVariant === 'dark') {
    return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_SURFACE_DARK[key]}`;
  }
  return `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES[key]}`;
}
