import { IndustryVerticalId } from '@/config/verticals/types';

export type WidgetSize = 'sm' | 'md' | 'lg' | 'xl';
export type WidgetCategory = 'pulse' | 'operations' | 'financials' | 'analytics' | 'compliance';

export interface WidgetSectionMeta {
  id: 'all' | WidgetCategory;
  label: string;
  shortLabel: string;
  description: string;
  iconName: string;
  squircleBg: string;
}

export const WIDGET_SECTIONS: WidgetSectionMeta[] = [
  {
    id: 'all',
    label: 'All Widgets',
    shortLabel: 'All',
    description: 'Complete modular widget catalog for this operating system',
    iconName: 'LayoutGrid',
    squircleBg: 'bg-slate-700 text-white'
  },
  {
    id: 'pulse',
    label: 'Daily Pulse',
    shortLabel: 'Pulse',
    description: 'Essential daily KPIs, appointment flow, and intake velocity',
    iconName: 'Activity',
    squircleBg: 'bg-teal-600 text-white'
  },
  {
    id: 'operations',
    label: 'Floor & Queues',
    shortLabel: 'Floor',
    description: 'Live chairs, stations, queues, waitlists, rosters, and units',
    iconName: 'Layers',
    squircleBg: 'bg-sky-600 text-white'
  },
  {
    id: 'financials',
    label: 'Billing & Payouts',
    shortLabel: 'Billing',
    description: 'Production, collections, tender splits, commissions, and escrow',
    iconName: 'Banknote',
    squircleBg: 'bg-emerald-600 text-white'
  },
  {
    id: 'analytics',
    label: 'Charts & Analytics',
    shortLabel: 'Analytics',
    description: 'Multi-period velocity curves, specialty mix, density, and AI insights',
    iconName: 'TrendingUp',
    squircleBg: 'bg-indigo-600 text-white'
  },
  {
    id: 'compliance',
    label: 'Alerts & Compliance',
    shortLabel: 'Alerts',
    description: 'Recalls, lab orders, stock alerts, reputation, snags, and legal rooms',
    iconName: 'ShieldCheck',
    squircleBg: 'bg-amber-500 text-white'
  }
];

export interface WidgetDefinition {
  id: string;
  title: string;
  sublabel: string;
  category: WidgetCategory;
  vertical: IndustryVerticalId;
  iconName: string;
  supportedSizes: WidgetSize[];
  defaultSize: WidgetSize;
  isStaffDefault: boolean;
  isSuperAdminOnly: boolean;
  isMultiBranchOnly?: boolean;
  isCustomPlanOnly?: boolean;
  description: string;
  targetSubTab?: string;
  sizeSummaries: Partial<Record<WidgetSize, string>>;
}

export interface UserWidgetConfig {
  id: string;
  size: WidgetSize;
  stackId?: string;
  stackOrder?: number;
}

export const WIDGET_REGISTRY: Record<string, WidgetDefinition> = {
  // ─────────────────────────────────────────────────────────────────────────────
  // 1. CLINIC OS (DENTAL & PRACTICE MANAGEMENT)
  // ─────────────────────────────────────────────────────────────────────────────
  clinic_visits_appointments: {
    id: 'clinic_visits_appointments',
    title: 'Visits & Appointments',
    sublabel: 'Scheduled patient flow',
    category: 'pulse',
    vertical: 'dental',
    iconName: 'Calendar',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'appointments',
    description: 'Monitor completed, in-chair, pending, and cancelled consultations across the active period.',
    sizeSummaries: {
      sm: 'Total scheduled visits, period growth delta, and completed count',
      md: 'Headline total plus Done, In-Chair, Pending, and Cancelled breakdown strip',
      lg: 'Period velocity breakdown with 7-interval flow bars and direct Scheduler shortcut'
    }
  },
  clinic_patient_checkins: {
    id: 'clinic_patient_checkins',
    title: 'Patient Check-Ins',
    sublabel: 'Reception intake flow',
    category: 'pulse',
    vertical: 'dental',
    iconName: 'Users',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'appointments',
    description: 'Track lobby arrivals, chair intake velocity, and average patient waiting durations.',
    sizeSummaries: {
      sm: 'Checked-in total, chair intake percentage, and average wait time',
      md: 'Intake rate metrics alongside top active lobby-to-chair arrivals',
      lg: 'Full front-desk arrival roster with procedure and doctor status rows'
    }
  },
  clinic_clinical_production: {
    id: 'clinic_clinical_production',
    title: 'Clinical Production',
    sublabel: 'Gross billable value',
    category: 'financials',
    vertical: 'dental',
    iconName: 'FileText',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'invoices',
    description: 'Review billed clinical treatment value and average invoice ticket against period pace.',
    sizeSummaries: {
      sm: 'Gross billed production amount and period growth percentage',
      md: 'Gross production paired with average case value and billing scope',
      lg: 'Executive production summary with interval progress gauge and ledger shortcut'
    }
  },
  clinic_collections_received: {
    id: 'clinic_collections_received',
    title: 'Collections Received',
    sublabel: 'Realized clinic cashflow',
    category: 'financials',
    vertical: 'dental',
    iconName: 'Banknote',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'invoices',
    description: 'Track cleared patient collections across UPI, cards, cash, and insurance settlements.',
    sizeSummaries: {
      sm: 'Cleared collections total, realization rate, and payment channel hint',
      md: 'Collected rupee figure side-by-side with realization ratio and settlement mix',
      lg: 'Cleared collections breakdown with realization bar and quick Invoices navigation'
    }
  },
  clinic_operatory_telemetry: {
    id: 'clinic_operatory_telemetry',
    title: 'Operatory Chairs Matrix',
    sublabel: 'Chairs 1–4 occupancy',
    category: 'operations',
    vertical: 'dental',
    iconName: 'Activity',
    supportedSizes: ['sm', 'md', 'lg', 'xl'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'appointments',
    description: 'Inspect real-time chair occupancy, assigned clinicians, active procedures, and utilization.',
    sizeSummaries: {
      sm: 'Active chair ratio and overall operatory occupancy percentage',
      md: 'Headline occupancy with 4-chair status strip showing room and current state',
      lg: '2×2 chair cards showing patient name, FDI procedure, doctor, and utilization bar',
      xl: 'Full-width 4-column operatory matrix matching the clinical floor layout'
    }
  },
  clinic_live_queue: {
    id: 'clinic_live_queue',
    title: 'Operatory Queue',
    sublabel: 'Active patient chair queue',
    category: 'operations',
    vertical: 'dental',
    iconName: 'ClipboardList',
    supportedSizes: ['md', 'lg', 'xl'],
    defaultSize: 'lg',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'appointments',
    description: 'Follow active clinical queue entries with one-click Odontogram chart and WhatsApp actions.',
    sizeSummaries: {
      md: 'Queued count summary plus top 2 upcoming chair patients with time & doctor',
      lg: 'Multi-row patient queue list with procedure, tooth index, Chart, and Chat triggers',
      xl: 'Expanded clinical queue table with full phone, time, doctor, procedure, and queue state'
    }
  },
  clinic_doctors_on_duty: {
    id: 'clinic_doctors_on_duty',
    title: 'Specialists On Duty',
    sublabel: 'Doctor roster & workload',
    category: 'operations',
    vertical: 'dental',
    iconName: 'Stethoscope',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'staff',
    description: 'See attending dental specialists, availability status, current chair patient, and daily completions.',
    sizeSummaries: {
      sm: 'Specialists on duty count and currently in-chair doctor tally',
      md: 'Roster summary with top specialists, availability state, and active procedures',
      lg: 'Full specialist window listing specialization, current patient, and completed count'
    }
  },
  clinic_production_trend: {
    id: 'clinic_production_trend',
    title: 'Production vs Collections',
    sublabel: 'Billed vs collected velocity',
    category: 'analytics',
    vertical: 'dental',
    iconName: 'TrendingUp',
    supportedSizes: ['md', 'lg', 'xl'],
    defaultSize: 'lg',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'invoices',
    description: 'Visualize billed clinical production against collected payments with Revenue and Visits toggles.',
    sizeSummaries: {
      md: 'Collection realization rate beside a compact multi-interval dual-bar chart',
      lg: 'Interactive multi-series bar visualizer with Revenue/Visits toggle and bar inspection',
      xl: 'Wide comparative timeline chart with peak marker, interval drilldown, and legend'
    }
  },
  clinic_specialty_donut: {
    id: 'clinic_specialty_donut',
    title: 'Clinical Specialty Mix',
    sublabel: 'Revenue share by line',
    category: 'analytics',
    vertical: 'dental',
    iconName: 'PieChart',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'lg',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'services',
    description: 'Examine treatment revenue concentration across Implants, Endodontics, Aligners, and Hygiene.',
    sizeSummaries: {
      sm: 'Leading clinical specialty share and total case revenue',
      md: 'Compact donut ring graphic next to top specialty percentage breakdown',
      lg: 'Full interactive SVG donut chart with hoverable slices and case count breakdown'
    }
  },
  clinic_hourly_density: {
    id: 'clinic_hourly_density',
    title: 'Hourly Operatory Density',
    sublabel: 'Chair load by hour',
    category: 'analytics',
    vertical: 'dental',
    iconName: 'Clock',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'appointments',
    description: 'Spot peak clinic intake hours and open scheduling windows across the operating day.',
    sizeSummaries: {
      md: 'Peak hour load callout alongside top 3 highest-traffic time slots',
      lg: 'Full daytime hourly occupancy curve (09:00 AM – 07:00 PM) with load color thresholds'
    }
  },
  clinic_patient_demographics: {
    id: 'clinic_patient_demographics',
    title: 'Patient Retention & Cohorts',
    sublabel: 'New vs recall ratio',
    category: 'analytics',
    vertical: 'dental',
    iconName: 'HeartPulse',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'patients',
    description: 'Compare new patient acquisition against returning recall retention and age groups.',
    sizeSummaries: {
      md: 'New vs Recall split meter paired with leading patient age bracket',
      lg: 'Complete retention ratio bar plus all 4 pediatric-to-senior age cohort distributions'
    }
  },
  clinic_high_value_patients: {
    id: 'clinic_high_value_patients',
    title: 'Clinical Treatment Plans',
    sublabel: 'High-value patient cases',
    category: 'operations',
    vertical: 'dental',
    iconName: 'Award',
    supportedSizes: ['lg', 'xl'],
    defaultSize: 'lg',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'patients',
    description: 'Track high-value restorative and orthodontic cases with pending balances, Chart, and Chat actions.',
    sizeSummaries: {
      lg: 'High-value case cards showing treatment plan, doctor, total billed, and due balance',
      xl: 'Full clinical table with age/sex, treatment stage, pending dues, Chart, and Chat triggers'
    }
  },
  clinic_doctor_split_payouts: {
    id: 'clinic_doctor_split_payouts',
    title: 'Associate Doctor Splits',
    sublabel: 'Commission liabilities',
    category: 'financials',
    vertical: 'dental',
    iconName: 'Briefcase',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'payroll',
    description: 'Monitor calculated payout commissions owed to associate dental consultants.',
    sizeSummaries: {
      sm: 'Total accrued specialist payouts and top consultant split share',
      md: 'Payout total beside consultant split list with gross production amounts',
      lg: 'Detailed doctor commission ledger showing split %, gross production, and payout due'
    }
  },
  clinic_hygiene_recalls: {
    id: 'clinic_hygiene_recalls',
    title: 'Hygiene & Recalls Radar',
    sublabel: '6-month preventive due',
    category: 'compliance',
    vertical: 'dental',
    iconName: 'Smile',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'patients',
    description: 'Identify patients due for 6-month scaling and preventive hygiene check-ups.',
    sizeSummaries: {
      sm: 'Overdue recall patient count and contacted-today tally',
      md: 'Due count paired with contacted vs confirmed recall conversion progress',
      lg: 'Preventive recall breakdown with confirmation rate and EMR roster shortcut'
    }
  },
  clinic_lab_cases_tracker: {
    id: 'clinic_lab_cases_tracker',
    title: 'Dental Lab Orders',
    sublabel: 'Crowns & aligners transit',
    category: 'compliance',
    vertical: 'dental',
    iconName: 'PackageCheck',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'lab_tracker',
    description: 'Track prosthetics in transit from DentCare and aligner labs with expected trial dates.',
    sizeSummaries: {
      sm: 'Open lab order count and expected arrivals today',
      md: 'Pending lab count alongside expected-today vs delayed summary',
      lg: 'Active prosthetic fabrication summary with vendor status and Lab Tracker link'
    }
  },
  clinic_post_op_care: {
    id: 'clinic_post_op_care',
    title: '24-Hour Post-Op Care',
    sublabel: 'Surgical healing checks',
    category: 'compliance',
    vertical: 'dental',
    iconName: 'ShieldCheck',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'appointments',
    description: 'Review automated 24-hour pain score and post-extraction healing check-ins.',
    sizeSummaries: {
      sm: 'Surgical follow-ups count and responded check-in status',
      md: 'Recent post-op patients with elapsed hours and symptom recovery status'
    }
  },
  clinic_tpa_claims: {
    id: 'clinic_tpa_claims',
    title: 'Insurance & TPA Claims',
    sublabel: 'Pre-auth claims ledger',
    category: 'compliance',
    vertical: 'dental',
    iconName: 'Shield',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'insurance',
    description: 'Track Star Health and TPA pre-authorization amounts under review and settled payouts.',
    sizeSummaries: {
      sm: 'Total claims amount under review and active count',
      md: 'Pending claims rupee total alongside latest insurer pre-auth statuses',
      lg: 'Full active TPA claim queue detailing insurer, claim value, and adjudication state'
    }
  },
  clinic_inventory_expiry: {
    id: 'clinic_inventory_expiry',
    title: 'Inventory & Expiry Watch',
    sublabel: 'Dental stock & expiries',
    category: 'compliance',
    vertical: 'dental',
    iconName: 'Package',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: false,
    targetSubTab: 'inventory',
    description: 'Flag composites, local anesthetics, and sterile consumables approaching reorder or expiry dates.',
    sizeSummaries: {
      sm: 'Total stock & near-expiry alert count with low-SKU summary',
      md: 'Alert summary alongside critical consumables needing immediate attention',
      lg: 'Watchlist of low-stock composites and expiring anesthetic batches with Inventory shortcut'
    }
  },
  clinic_consent_forms: {
    id: 'clinic_consent_forms',
    title: 'Digital Consent Queue',
    sublabel: 'Unsigned e-consent forms',
    category: 'compliance',
    vertical: 'dental',
    iconName: 'FileText',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: false,
    targetSubTab: 'forms',
    description: 'Spot upcoming surgical and prosthetic patients who still need to sign digital consent forms.',
    sizeSummaries: {
      sm: 'Pending unsigned consent count and signed-today tally',
      md: 'Upcoming chair patients awaiting digital signature with appointment time'
    }
  },
  clinic_cross_branch_leaderboard: {
    id: 'clinic_cross_branch_leaderboard',
    title: 'Multi-Branch Comparison',
    sublabel: 'Cross-clinic performance',
    category: 'analytics',
    vertical: 'dental',
    iconName: 'Building',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'lg',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    isMultiBranchOnly: true,
    targetSubTab: 'dashboard',
    description: 'Compare daily patient throughput and clinical production across all connected clinic branches.',
    sizeSummaries: {
      md: 'Active clinic branches count and leading branch comparison rows',
      lg: 'All branches ranked by patient visits, billed production, and capacity utilization'
    }
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. SALON OS (SALON, SPA & WELLNESS)
  // ─────────────────────────────────────────────────────────────────────────────
  salon_unbilled_pending_dues: {
    id: 'salon_unbilled_pending_dues',
    title: 'Unbilled Visits & Pending Dues',
    sublabel: 'Completed visits & unpaid bills',
    category: 'financials',
    vertical: 'salon',
    iconName: 'Receipt',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'pos',
    description: 'Catch silent revenue leakage from completed chair visits missing a POS invoice and unsettled pending bills.',
    sizeSummaries: {
      sm: 'Total rupees at risk across unbilled completed visits and pending invoices',
      md: 'Split cash-at-risk meter alongside top unbilled visits & unpaid invoices with 1-click jump',
      lg: 'Full actionable recovery ledger separating unbilled chair visits from pending invoice links'
    }
  },
  salon_operational_spotlight: {
    id: 'salon_operational_spotlight',
    title: 'Operational Spotlight',
    sublabel: 'Blind-spot radar & recovery',
    category: 'analytics',
    vertical: 'salon',
    iconName: 'Activity',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'lg',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'schedule',
    description: 'Cycles through 4 live operational blind spots: Revenue Rescue, Margin Guard, Chair Velocity, and Stock & Safety.',
    sizeSummaries: {
      md: 'Live hero recovery KPI with 2 frosted sub-tiles and 4-slide pager',
      lg: 'Editorial Terracotta/Obsidian hero spotlight with midline capsule bars & direct jump CTA'
    }
  },
  salon_total_bookings: {
    id: 'salon_total_bookings',
    title: 'Booking Flow Funnel',
    sublabel: 'Booked to billed conversion',
    category: 'pulse',
    vertical: 'salon',
    iconName: 'Calendar',
    supportedSizes: ['sm', 'md', 'lg', 'xl'],
    defaultSize: 'lg',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'schedule',
    description: 'Track conversion across Booked, Confirmed, Checked-In, In-Chair, and Completed/Billed stages with drop-off telemetry.',
    sizeSummaries: {
      sm: 'Total bookings, on-time start rate, and unbilled completed visit warning',
      md: 'Booked-to-billed ratio with compact conversion bars and cancellation loss readout',
      lg: '5-stage hatched waterfall funnel with stage conversion %, drop-off hover callout, and source pills',
      xl: 'Wide booking waterfall with full stage conversion telemetry and direct Schedule jump'
    }
  },
  salon_avg_waiting_time: {
    id: 'salon_avg_waiting_time',
    title: 'Lounge Waiting Time',
    sublabel: 'Check-in to chair SLA',
    category: 'pulse',
    vertical: 'salon',
    iconName: 'Clock',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'waitlist',
    description: 'Measure real check-in to chair wait durations, SLA breaches (>15m), and hourly lobby congestion spikes.',
    sizeSummaries: {
      sm: 'Average lounge wait duration, SLA breach count, and waiting guest tally',
      md: 'Wait duration paired with 7-slot stacked dot density chart, peak slot badge, and vs-last-period delta'
    }
  },
  salon_gross_earnings: {
    id: 'salon_gross_earnings',
    title: 'Gross Earnings',
    sublabel: 'Services, retail & packages',
    category: 'financials',
    vertical: 'salon',
    iconName: 'Banknote',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'invoices',
    description: 'Follow combined salon service billing, take-home retail merchandise, package sales, and pending dues.',
    sizeSummaries: {
      sm: 'Gross earnings total, period growth badge, and smooth trend spline with hover breakdown',
      md: 'Total earnings split with hatched progress tracks across Services, Retail, and Packages',
      lg: 'Complete earnings mix, average ticket, unpaid pending dues alert, and interval spline'
    }
  },
  salon_operating_expenses: {
    id: 'salon_operating_expenses',
    title: 'Operating Expenses',
    sublabel: 'Backbar, utilities & rent',
    category: 'financials',
    vertical: 'salon',
    iconName: 'Receipt',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'expenses',
    description: 'Track backbar chemical burn, facility overheads, marketing, and unpaid vendor bills against gross earnings.',
    sizeSummaries: {
      sm: 'Operating expense total, % of gross burn, and spline trend with hover inspection',
      md: 'Expense burn split across Backbar Supplies, Utilities & Rent, Marketing, and Misc with pending dues'
    }
  },
  salon_net_profit: {
    id: 'salon_net_profit',
    title: 'Net Profit & Leakage',
    sublabel: 'Margin & revenue leakage',
    category: 'financials',
    vertical: 'salon',
    iconName: 'TrendingUp',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'invoices',
    description: 'Evaluate net salon profitability alongside silent leakage from discounts, coupons, refunds, and no-shows.',
    sizeSummaries: {
      sm: 'Net profit amount, operating margin %, and spline curve with leakage callout on hover',
      md: 'Net margin readout paired with discount, refund, and cancellation leakage bars',
      lg: 'Profitability ledger exposing exact rupee leakage across discounts, refunds, cancellations, and unbilled visits'
    }
  },
  salon_payment_tender: {
    id: 'salon_payment_tender',
    title: 'Sales & Payment Tender',
    sublabel: 'UPI, card, cash & GST',
    category: 'financials',
    vertical: 'salon',
    iconName: 'CreditCard',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'invoices',
    description: 'Inspect checkout settlement mix across UPI/QR, Card POS, Cash, and Wallet/Links plus output GST collected.',
    sizeSummaries: {
      sm: 'Total settled sales, leading tender share, and GST collected readout',
      md: 'Settled sales with hatched distribution tracks for UPI, Card, Cash, and Wallet/Links',
      lg: 'Full tender audit with pending payment links alert, GST split, and Invoices jump'
    }
  },
  salon_chair_utilization: {
    id: 'salon_chair_utilization',
    title: 'Station Utilization',
    sublabel: 'Chair load & idle windows',
    category: 'operations',
    vertical: 'salon',
    iconName: 'Scissors',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'schedule',
    description: 'Expose occupied styling stations, peak rush windows, and idle chair-hours available for walk-ins or promos.',
    sizeSummaries: {
      sm: 'Station occupancy semi-donut gauge and active vs open chair ratio',
      md: 'Occupancy semi-donut paired with 6-window hourly load heatmap highlighting idle hours',
      lg: 'Complete station matrix with assigned stylist, active treatment, time left, and hourly heatmap'
    }
  },
  salon_live_floor_queue: {
    id: 'salon_live_floor_queue',
    title: 'Station & Chair Queue',
    sublabel: 'Floor appointments & POS',
    category: 'operations',
    vertical: 'salon',
    iconName: 'ClipboardList',
    supportedSizes: ['md', 'lg', 'xl'],
    defaultSize: 'lg',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'schedule',
    description: 'Manage seated, checked-in, confirmed, and unbilled completed clients with one-click Bill in POS and Seat actions.',
    sizeSummaries: {
      md: 'Active floor occupancy summary, unbilled completed warning, and top queued clients',
      lg: 'Filterable floor board (All / In Chair / Checked In / Confirmed) with instant Seat & Bill in POS CTAs',
      xl: 'Expanded floor dispatch list showing VIP tags, unbilled warnings, stylist, ticket, and workflow CTA'
    }
  },
  salon_walkin_waitlist: {
    id: 'salon_walkin_waitlist',
    title: 'Walk-In Lobby Waitlist',
    sublabel: 'Aging & standby revenue',
    category: 'operations',
    vertical: 'salon',
    iconName: 'Users',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'waitlist',
    description: 'Track walk-in guests by wait-aging risk (<10m / 10-20m / >20m), standby rupee value, and seat conversion rate.',
    sizeSummaries: {
      sm: 'Lobby waiting count, standby revenue value, and fill-rate readout',
      md: 'Aging risk bar (<10m / 10-20m / >20m) beside top waiting guests and quick Seat action',
      lg: 'Interactive lobby queue with wait aging heat, standby value, and instant Seat in Chair triggers'
    }
  },
  salon_stylist_leaderboard: {
    id: 'salon_stylist_leaderboard',
    title: 'Stylist Yield & Roster',
    sublabel: '₹/hr chair yield & commissions',
    category: 'operations',
    vertical: 'salon',
    iconName: 'Award',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'staff',
    description: 'Compare active stylists by revenue, ₹/hr chair yield, completed services, rating, and accrued commission.',
    sizeSummaries: {
      sm: 'Active floor stylists count and top performer ₹/hr yield',
      md: 'Interactive Revenue vs ₹/hr Yield lollipop comparison of leading floor stylists',
      lg: 'Complete stylist roster with live chair status, ₹/hr yield, rating, services done, and commission earned'
    }
  },
  salon_payroll_statutory_pulse: {
    id: 'salon_payroll_statutory_pulse',
    title: 'Payroll, Expenses & Staff Gaps',
    sublabel: 'Unpaid pool, KYC & attendance',
    category: 'financials',
    vertical: 'salon',
    iconName: 'Briefcase',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'payroll',
    description: 'Spot unpaid draft payroll, pending expense approvals, missing Aadhaar/PAN KYC, and unmarked daily staff attendance.',
    sizeSummaries: {
      sm: 'Monthly net payroll pool, disbursement % bar, and compliance gap count',
      md: 'Segmented disbursement meter beside Pending Expenses, KYC Missing, and Attendance Unmarked tiles',
      lg: 'Complete payroll, overtime, statutory EPF/ESIC/PT/TDS breakdown, and operational staff compliance gaps'
    }
  },
  salon_top_treatments: {
    id: 'salon_top_treatments',
    title: 'Top Treatments & Yield',
    sublabel: 'Revenue mix & ₹/min yield',
    category: 'analytics',
    vertical: 'salon',
    iconName: 'Award',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'services',
    description: 'Rank best-performing hair, facial, and grooming services by revenue share, volume, and ₹/min chair yield.',
    sizeSummaries: {
      sm: 'Top performing service name, share %, and ₹/min yield',
      md: 'Interactive SVG donut chart paired with hoverable top treatment share and ₹/min yield',
      lg: 'Complete service donut and yield breakdown across revenue share, bookings count, and ₹/min efficiency'
    }
  },
  salon_rebook_retention_prompt: {
    id: 'salon_rebook_retention_prompt',
    title: 'Retention & Churn Radar',
    sublabel: 'Repeat curve & 45d+ at-risk',
    category: 'analytics',
    vertical: 'salon',
    iconName: 'Repeat',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'lg',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'clients',
    description: 'Monitor repeat retention trajectory, same-day rebooking, and high-value clients overdue by 45+ days.',
    sizeSummaries: {
      sm: 'Repeat retention rate, same-day rebook %, and 45d+ at-risk guest count',
      md: 'Compact stepped retention skyline alongside VIP/Regular/At-Risk client segment counts',
      lg: 'Interactive stepped retention skyline with peak badge, at-risk spend exposure, and overdue client list'
    }
  },
  salon_revenue_expense_trend: {
    id: 'salon_revenue_expense_trend',
    title: 'Revenue vs Expense Trends',
    sublabel: 'Grouped P&L & margin curve',
    category: 'analytics',
    vertical: 'salon',
    iconName: 'BarChart3',
    supportedSizes: ['md', 'lg', 'xl'],
    defaultSize: 'lg',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'invoices',
    description: 'Analyze gross earnings against operating expenses with an overlaid net-margin curve across intervals.',
    sizeSummaries: {
      md: 'Net margin headline paired with compact grouped revenue vs expense columns',
      lg: 'Interactive grouped hatched columns with overlaid margin spline and hover breakdown per interval',
      xl: 'Full-width comparative P&L timeline with interval inspection, margin spline, and peak callout'
    }
  },
  salon_retail_product_depletion: {
    id: 'salon_retail_product_depletion',
    title: 'Inventory, Expiry & PO Radar',
    sublabel: 'Stockouts, batches & overdue POs',
    category: 'compliance',
    vertical: 'salon',
    iconName: 'Package',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'inventory',
    description: 'Catch out-of-stock backbar supplies, batches expiring within 30 days, overdue supplier POs, and open stock audits.',
    sizeSummaries: {
      sm: 'Total inventory alerts across stockouts, expiring batches, and overdue POs',
      md: '4-pillar health bar chart (Out, Low, Expiring ≤30d, Overdue POs) with top urgent SKUs & POs',
      lg: 'Expanded stockout, batch expiry, overdue PO, and stock audit watchlist'
    }
  },
  salon_google_reputation: {
    id: 'salon_google_reputation',
    title: 'Google Review Interceptor',
    sublabel: 'Rating & recovery gating',
    category: 'compliance',
    vertical: 'salon',
    iconName: 'Star',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'reviews',
    description: 'Track average Google Maps rating on a 5-point sentiment scale alongside direct 5-star redirects and private intercepts.',
    sizeSummaries: {
      sm: 'Average Google rating, sentiment scale bar, and review counts',
      md: 'Rating headline alongside 5-point sentiment scale and Copy Link / Config actions'
    }
  },
  salon_loyalty_expiries: {
    id: 'salon_loyalty_expiries',
    title: 'Expiring Passes & Credits',
    sublabel: 'Renewals & deferred liability',
    category: 'compliance',
    vertical: 'salon',
    iconName: 'Ticket',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'loyalty',
    description: 'Surface prepaid packages expiring within 15 days (valued at real package pricing) and unused wallet credits.',
    sizeSummaries: {
      sm: 'Prepaid balance at risk and ≤3d / ≤7d / ≤15d expiry urgency counts',
      md: 'Urgency runway timeline bar beside top expiring client passes & session counts',
      lg: 'Complete expiring pass renewal queue with real session value and wallet liability'
    }
  },
  salon_consultation_alerts: {
    id: 'salon_consultation_alerts',
    title: 'Consent, Allergies & Confirmations',
    sublabel: 'Waivers & 48h no-show guard',
    category: 'compliance',
    vertical: 'salon',
    iconName: 'ClipboardCheck',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'forms',
    description: 'Catch flagged client allergies, unsigned pre-chemical waivers, and upcoming 48h bookings still unconfirmed.',
    sizeSummaries: {
      sm: 'Pending waivers, allergy flags, and unconfirmed 48h bookings summary',
      md: 'Dual precision SVG compliance rings (Waivers Signed % & Bookings Confirmed %) + urgent alerts',
      lg: 'Full pre-chemical allergy watchlist paired with unconfirmed upcoming bookings'
    }
  },
  salon_cross_branch_footfall: {
    id: 'salon_cross_branch_footfall',
    title: 'Cross-Branch Salon Footfall',
    sublabel: 'Outlet bookings & revenue',
    category: 'analytics',
    vertical: 'salon',
    iconName: 'Building',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'lg',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    isMultiBranchOnly: true,
    targetSubTab: 'dashboard',
    description: 'Compare bookings, chair occupancy, and daily earnings across all salon branches.',
    sizeSummaries: {
      md: 'Outlet count summary with comparative branch revenue bars',
      lg: 'Branch-by-branch lollipop breakdown of bookings, occupancy %, and revenue totals'
    }
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // 3. DEVELOPER OS (REAL ESTATE DEVELOPERS & BUILDERS)
  // ─────────────────────────────────────────────────────────────────────────────
  dev_developer_units: {
    id: 'dev_developer_units',
    title: 'Developer Units Inventory',
    sublabel: 'Available vs booked inventory',
    category: 'pulse',
    vertical: 'developer_os',
    iconName: 'Building2',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'inventory',
    description: 'Track released, available, blocked, and booked residences across active towers.',
    sizeSummaries: {
      sm: 'Available units count and monthly absorption pace',
      md: 'Available vs Booked unit ratio alongside total released tower inventory',
      lg: 'Inventory summary across available, reserved, and sold tiers with Stacking Grid shortcut'
    }
  },
  dev_absorption_velocity: {
    id: 'dev_absorption_velocity',
    title: 'Monthly Absorption Rate',
    sublabel: 'Sell-through speed',
    category: 'pulse',
    vertical: 'developer_os',
    iconName: 'Activity',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'projects',
    description: 'Measure monthly unit absorption velocity against tower launch targets.',
    sizeSummaries: {
      sm: 'Monthly units sold rate and Tower A sell-through status',
      md: 'Absorption pace paired with phase sell-through gauge and construction status'
    }
  },
  dev_site_visits_tour: {
    id: 'dev_site_visits_tour',
    title: 'Site Visits & Model Tours',
    sublabel: 'Scheduled buyer tours',
    category: 'pulse',
    vertical: 'developer_os',
    iconName: 'Calendar',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'site_visits',
    description: 'Monitor scheduled site walkthroughs and visit-to-booking conversion velocity.',
    sizeSummaries: {
      sm: 'Monthly tour count and confirmed visits scheduled today',
      md: 'Site visits tally beside confirmed today and tour conversion percentage',
      lg: 'Tour pipeline breakdown comparing confirmed walkthroughs and conversion benchmark'
    }
  },
  dev_active_crm_inquiries: {
    id: 'dev_active_crm_inquiries',
    title: 'Active Buyer Inquiries',
    sublabel: 'High-intent buyer CRM',
    category: 'operations',
    vertical: 'developer_os',
    iconName: 'Users',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'lg',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'leads',
    description: 'Review qualified homeowner and NRI buyer inquiries with AI score, budget, and stage.',
    sizeSummaries: {
      sm: 'Active inquiry count and average response SLA',
      md: 'Lead volume summary alongside top 2 high-intent buyer requirements',
      lg: 'Live buyer CRM list showing score, preferred type, budget range, and stage'
    }
  },
  dev_recent_units_inventory_grid: {
    id: 'dev_recent_units_inventory_grid',
    title: 'Floor Plate Inventory Grid',
    sublabel: 'Unit availability & holds',
    category: 'operations',
    vertical: 'developer_os',
    iconName: 'Layers',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'inventory',
    description: 'Inspect floor-by-floor apartment availability, square footage, holds, and pricing.',
    sizeSummaries: {
      md: 'Count summary with compact unit tiles showing status and price',
      lg: 'Interactive 4-unit stacking cards with floor, BHK configuration, sqft, and hold state'
    }
  },
  dev_booking_deals_bba: {
    id: 'dev_booking_deals_bba',
    title: 'Bookings & BBA Pipeline',
    sublabel: 'Allotments & agreements',
    category: 'operations',
    vertical: 'developer_os',
    iconName: 'FileText',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'lg',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'deals',
    description: 'Monitor active booking forms, token clearances, and Builder-Buyer Agreement stages.',
    sizeSummaries: {
      sm: 'Active booking deals count and combined tokened deal value',
      md: 'Top 2 active allotments showing unit, buyer, value, and stage',
      lg: 'Multi-row BBA deal feed displaying deal number, residence, buyer, and agreement stage'
    }
  },
  dev_channel_partner_pipeline: {
    id: 'dev_channel_partner_pipeline',
    title: 'Channel Partner Network',
    sublabel: 'Empaneled brokerages',
    category: 'operations',
    vertical: 'developer_os',
    iconName: 'Briefcase',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'channel_partners',
    description: 'Track bookings sourced through verified Channel Partner brokerage agencies.',
    sizeSummaries: {
      sm: 'Active empaneled broker count and leading mandate agency bookings',
      md: 'Brokerage sourcing summary alongside top performing CP agencies',
      lg: 'Detailed Channel Partner leaderboard with bookings and tokened rupee volume'
    }
  },
  dev_total_pipeline_value: {
    id: 'dev_total_pipeline_value',
    title: 'Gross Booking Pipeline',
    sublabel: 'Valuation in negotiation',
    category: 'financials',
    vertical: 'developer_os',
    iconName: 'TrendingUp',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'deals',
    description: 'Track aggregated rupee value of units under active token negotiation.',
    sizeSummaries: {
      sm: 'Gross tokened pipeline valuation and active tokens count',
      md: 'Pipeline valuation beside average token deposit size and booking velocity',
      lg: 'Executive valuation overview with token counts and Deals module shortcut'
    }
  },
  dev_rera_escrow_balances: {
    id: 'dev_rera_escrow_balances',
    title: 'RERA Escrow & Compliance',
    sublabel: '70/30 regulatory reserve',
    category: 'financials',
    vertical: 'developer_os',
    iconName: 'ShieldCheck',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'deal_room',
    description: 'Monitor statutory RERA 70% retention balance and bank disbursement compliance.',
    sizeSummaries: {
      sm: 'Designated escrow reserve balance and compliance verification rate',
      md: 'Escrow balance alongside 70% retention rule status and DLD/RERA readiness',
      lg: 'Statutory reserve breakdown with compliance score and RERA Deal Room access'
    }
  },
  dev_demand_collections: {
    id: 'dev_demand_collections',
    title: 'Slab Demand Collections',
    sublabel: 'Milestone buyer dues',
    category: 'financials',
    vertical: 'developer_os',
    iconName: 'Banknote',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'deals',
    description: 'Track slab-linked buyer demand notes raised, realized receipts, and overdue accounts.',
    sizeSummaries: {
      sm: 'Outstanding slab demand dues and monthly collected amount',
      md: 'Total due vs collected this month with top milestone realization rate',
      lg: 'Slab-by-slab buyer demand collection breakdown with overdue alert indicators'
    }
  },
  dev_construction_milestone_meter: {
    id: 'dev_construction_milestone_meter',
    title: 'Construction Slabs Progress',
    sublabel: 'Civil work vs RERA date',
    category: 'analytics',
    vertical: 'developer_os',
    iconName: 'HardHat',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'construction',
    description: 'Measure RCC slab completions against statutory RERA possession deadlines.',
    sizeSummaries: {
      sm: 'Overall completion percentage and slabs completed count',
      md: 'Completion progress bar paired with slab fraction (24/32) and RERA target date',
      lg: 'Full milestone gauge showing completed slabs, possession timeline, and Civil link'
    }
  },
  dev_pipo_ai_insights: {
    id: 'dev_pipo_ai_insights',
    title: 'Pipo AI Absorption Copilot',
    sublabel: 'Pricing, SLA & snag radar',
    category: 'analytics',
    vertical: 'developer_os',
    iconName: 'Sparkles',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'leads',
    description: 'Synthesize inventory absorption, buyer SLA latency, and RERA snag health in one view.',
    sizeSummaries: {
      md: 'Key Pipo AI headline takeaway plus top 2 operational signals',
      lg: 'Three structured intelligence briefs (Inventory Velocity, Inquiry SLA, RERA Handover) with Pipo Studio button'
    }
  },
  dev_snag_handover: {
    id: 'dev_snag_handover',
    title: 'Quality Snags & Handover',
    sublabel: 'Inspection defects queue',
    category: 'compliance',
    vertical: 'developer_os',
    iconName: 'Wrench',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: false,
    targetSubTab: 'construction',
    description: 'Monitor open pre-possession unit defects and apartments cleared for key handover.',
    sizeSummaries: {
      sm: 'Open snag ticket count and apartments cleared for key delivery',
      md: 'Open snags vs ready-for-keys summary with top unresolved defects',
      lg: 'Detailed snag checklist showing tower unit, inspection defect, and resolution state'
    }
  },
  dev_multi_project_portfolio: {
    id: 'dev_multi_project_portfolio',
    title: 'Multi-Project Portfolio',
    sublabel: 'Enterprise SPV overview',
    category: 'analytics',
    vertical: 'developer_os',
    iconName: 'Building',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'lg',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    isCustomPlanOnly: true,
    targetSubTab: 'projects',
    description: 'Consolidated cockpit tracking remaining inventory and GDV across multiple developments.',
    sizeSummaries: {
      md: 'Active development sites count and remaining unit totals',
      lg: 'Project-by-project valuation, micro-market, and remaining unsold units list'
    }
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // 4. BROKER OS (CHANNEL PARTNER OS — REAL ESTATE AGENCIES & MANDATES)
  // ─────────────────────────────────────────────────────────────────────────────
  broker_active_leads: {
    id: 'broker_active_leads',
    title: 'Active Buyer Inquiries',
    sublabel: 'Qualified buyer & tenant CRM',
    category: 'pulse',
    vertical: 'broker_os',
    iconName: 'Users',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'leads',
    description: 'Track active buyer and tenant requirements with AI match scores, budget, and SLA.',
    sizeSummaries: {
      sm: 'Active inquiry count and average response time',
      md: 'Inquiry summary beside top 2 qualified buyers with budget and area preference',
      lg: 'Live CRM pipeline list displaying match score, property type, budget, and deal stage'
    }
  },
  broker_today_showings: {
    id: 'broker_today_showings',
    title: 'Site Visits & Showings',
    sublabel: 'Walkthroughs scheduled today',
    category: 'pulse',
    vertical: 'broker_os',
    iconName: 'Calendar',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'site_visits',
    description: 'Monitor confirmed property walkthroughs and mark scheduled site visits complete in 1 click.',
    sizeSummaries: {
      sm: 'Showings scheduled today and confirmed walkthrough count',
      md: 'Confirmed count alongside next scheduled property time & project',
      lg: 'Interactive walkthrough list with 1-click completion and Site Visits schedule link'
    }
  },
  broker_mandate_inventory_pulse: {
    id: 'broker_mandate_inventory_pulse',
    title: 'Mandated Project Stock',
    sublabel: 'Builder mandates & unit holds',
    category: 'pulse',
    vertical: 'broker_os',
    iconName: 'Building2',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'properties',
    description: 'Track available mandate units, active developer mandates, and unit holds across towers.',
    sizeSummaries: {
      sm: 'Available mandate units count and active developer mandates tally',
      md: 'Mandated stock ratio paired with active builder mandates and units booked',
      lg: 'Developer mandate inventory breakdown with absorption bar and Properties shortcut'
    }
  },
  broker_gross_brokerage_revenue: {
    id: 'broker_gross_brokerage_revenue',
    title: 'Gross Brokerage Revenue',
    sublabel: 'Monthly invoiced commission',
    category: 'financials',
    vertical: 'broker_os',
    iconName: 'Banknote',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'commissions',
    description: 'Measure gross agency commission billed across primary sales and resale mandates.',
    sizeSummaries: {
      sm: 'Total invoiced brokerage commission and clearance percentage',
      md: 'Brokerage earnings beside developer payout clearance progress bar',
      lg: 'Commission billing overview with clearance velocity and Payouts shortcut'
    }
  },
  broker_payout_clearances: {
    id: 'broker_payout_clearances',
    title: 'Developer Payout Clearance',
    sublabel: 'Cleared vs pending splits',
    category: 'financials',
    vertical: 'broker_os',
    iconName: 'CheckCircle2',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'commissions',
    description: 'Track percentage of earned developer commissions deposited into agency accounts.',
    sizeSummaries: {
      sm: 'Payout clearance rate and cleared amount',
      md: 'Cleared vs pending developer commission split with realization progress bar',
      lg: 'Full payout clearance breakdown with realization gauge and Payouts ledger link'
    }
  },
  broker_total_pipeline_value: {
    id: 'broker_total_pipeline_value',
    title: 'Total Deal Pipeline',
    sublabel: 'Gross property negotiation value',
    category: 'financials',
    vertical: 'broker_os',
    iconName: 'TrendingUp',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'deals',
    description: 'Follow aggregate capital value of active buy/lease mandates under negotiation.',
    sizeSummaries: {
      sm: 'Total active property value and deal velocity',
      md: 'Capital deal value alongside deals-in-flight count and collection rate',
      lg: 'Executive deal value card with active pipeline count and Deals navigation'
    }
  },
  broker_post_booking_collections: {
    id: 'broker_post_booking_collections',
    title: 'Demand Collections & Loans',
    sublabel: 'Builder demands & home loans',
    category: 'financials',
    vertical: 'broker_os',
    iconName: 'Receipt',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'deals',
    description: 'Monitor post-booking developer demand receivables and active home loan DSA files.',
    sizeSummaries: {
      sm: 'Pending demand collections total and home loans in progress',
      md: 'Receivables figure paired with loan DSA count and collection progress',
      lg: 'Post-booking demand and home loan desk summary with Deals shortcut'
    }
  },
  broker_tax_tds_ledger: {
    id: 'broker_tax_tds_ledger',
    title: 'Taxation, TDS 194H & Tally',
    sublabel: 'GST 18%, Form 26AS & DSA ledger',
    category: 'financials',
    vertical: 'broker_os',
    iconName: 'FileText',
    supportedSizes: ['sm', 'md', 'lg', 'xl'],
    defaultSize: 'lg',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'commissions',
    description: 'Track GST 18% output liability, TDS Section 194H credits, ancillary DSA income, and quick inspector tools.',
    sizeSummaries: {
      sm: 'GST output liability and TDS Form 26AS status',
      md: 'GST 18% split paired with TDS 194H credit and Ancillary DSA income',
      lg: '4-tile Taxation & DSA ledger with Tally XML, Split Lock, Brochure & WhatsApp Parser triggers',
      xl: 'Wide compliance & accounting ledger with instant right-inspector workflow triggers'
    }
  },
  broker_live_deal_negotiations: {
    id: 'broker_live_deal_negotiations',
    title: 'Live Deal Negotiations',
    sublabel: 'Token & agreement closings',
    category: 'operations',
    vertical: 'broker_os',
    iconName: 'FileSpreadsheet',
    supportedSizes: ['md', 'lg', 'xl'],
    defaultSize: 'lg',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'deals',
    description: 'Filter active deals by closing stage, advance tokens/agreements in 1 click, or lock co-broker splits.',
    sizeSummaries: {
      md: 'Active closing deals summary with bid/ask spread highlights',
      lg: 'Stage-filterable deal rows with 1-click stage progression and Split Lock trigger',
      xl: 'Wide deal closing board showing value, split %, stage advance CTA, and Split Lock'
    }
  },
  broker_inventory_hot_picks: {
    id: 'broker_inventory_hot_picks',
    title: 'Exclusive Mandates & Flyers',
    sublabel: 'High-commission inventory',
    category: 'operations',
    vertical: 'broker_os',
    iconName: 'Sparkles',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'properties',
    description: 'Surface exclusive mandates and open Branded Brochure or WhatsApp Parser inspectors.',
    sizeSummaries: {
      sm: 'Exclusive mandate count and top commission slab percentage',
      md: 'Mandates list highlighting project, unit class, commission %, and payout cycle',
      lg: 'Exclusive inventory showcase with Branded Brochure and WhatsApp Parser shortcuts'
    }
  },
  broker_handover_snags_assets: {
    id: 'broker_handover_snags_assets',
    title: 'Handover Snags & Assets',
    sublabel: 'Walkthrough snags & owner assets',
    category: 'operations',
    vertical: 'broker_os',
    iconName: 'Wrench',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'rental_mgmt',
    description: 'Track open pre-handover quality snags, managed investor assets, and service tickets.',
    sizeSummaries: {
      sm: 'Open handover snags count and managed owner assets tally',
      md: 'Snag and managed asset counters with top unresolved inspection tickets',
      lg: 'Full pre-handover snag & managed asset watchlist with Assets & Leases shortcut'
    }
  },
  broker_brokerage_velocity_trend: {
    id: 'broker_brokerage_velocity_trend',
    title: 'Brokerage & Deal Velocity',
    sublabel: 'Invoiced vs cleared commission',
    category: 'analytics',
    vertical: 'broker_os',
    iconName: 'BarChart3',
    supportedSizes: ['md', 'lg', 'xl'],
    defaultSize: 'xl',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'commissions',
    description: 'Analyze invoiced brokerage against cleared payouts or deal & visit volume across intervals.',
    sizeSummaries: {
      md: 'Clearance ratio readout with compact multi-interval bar preview',
      lg: 'Interactive interval bar visualizer with clickable columns and Brokerage/Volume toggle',
      xl: 'Full-width comparative trend visualizer with gross vs cleared totals and interval drilldown'
    }
  },
  broker_agent_closing_leaderboard: {
    id: 'broker_agent_closing_leaderboard',
    title: 'Advisor & Sub-Broker Roster',
    sublabel: 'Deals & commission rank',
    category: 'analytics',
    vertical: 'broker_os',
    iconName: 'Award',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'commissions',
    description: 'Rank property advisors and sub-brokers by closed transactions, brokerage earned, and conversion.',
    sizeSummaries: {
      sm: 'Active team count and top closer summary',
      md: 'Team count beside top 2 closing advisors and commission totals',
      lg: 'Full advisor ranking showing deals closed, commission earned, and close rate'
    }
  },
  broker_marketing_lead_roi: {
    id: 'broker_marketing_lead_roi',
    title: 'Portal Feed Syndication',
    sublabel: '99acres, MagicBricks & flyers',
    category: 'analytics',
    vertical: 'broker_os',
    iconName: 'Globe',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'marketing',
    description: 'Track live portal listings syndicated across 99acres and MagicBricks alongside auto-branded flyers.',
    sizeSummaries: {
      sm: 'Live syndicated portal listings and branded flyer collateral count',
      md: 'Conversion metric alongside top performing property portal feed',
      lg: 'Syndicated portal coverage breakdown with conversion rate and Portals shortcut'
    }
  },
  broker_pipo_ai_insights: {
    id: 'broker_pipo_ai_insights',
    title: 'Pipo AI Closer Insights',
    sublabel: 'Buyer matching & pipeline radar',
    category: 'analytics',
    vertical: 'broker_os',
    iconName: 'Sparkles',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'leads',
    description: 'Daily Pipo AI summary of high-probability buyer matches, token closings, and portal conversion.',
    sizeSummaries: {
      md: 'Match headline summary plus top 2 brokerage AI recommendations',
      lg: 'Three actionable closer insights covering Buyer Match, Velocity, and Portal Feeds'
    }
  },
  broker_overdue_tranches: {
    id: 'broker_overdue_tranches',
    title: 'Overdue Tranches & Splits',
    sublabel: 'Builder recovery & split locks',
    category: 'compliance',
    vertical: 'broker_os',
    iconName: 'ShieldAlert',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    targetSubTab: 'commissions',
    description: 'Spot overdue developer commission tranches and dispatch instant builder nudges or lock co-broker splits.',
    sizeSummaries: {
      sm: 'Overdue developer tranche count and total receivables at risk',
      md: 'Overdue receivables total alongside top delayed developer tranche',
      lg: 'Interactive recovery list with 1-click Send Builder Nudge and Split Lock actions'
    }
  },
  broker_rental_renewals: {
    id: 'broker_rental_renewals',
    title: 'Lease Renewals & Arrears',
    sublabel: 'Ejari expiries & rent dues',
    category: 'compliance',
    vertical: 'broker_os',
    iconName: 'KeyRound',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'rental_mgmt',
    description: 'Monitor tenancy agreements expiring within 30 days and overdue monthly rent ledgers.',
    sizeSummaries: {
      sm: 'Upcoming lease renewal count and overdue rent arrears alert',
      md: 'Summary beside top expiring tenancies and rent dues status',
      lg: 'Managed tenancy list with tenant, annual/monthly rent, and renewal/arrears status'
    }
  },
  broker_kyc_title_room: {
    id: 'broker_kyc_title_room',
    title: 'KYC & Title Clearance',
    sublabel: 'Legal room verification',
    category: 'compliance',
    vertical: 'broker_os',
    iconName: 'ShieldCheck',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'deals',
    description: 'Track buyer KYC attestations, society NOCs, and RERA & title clearances in review.',
    sizeSummaries: {
      sm: 'Documents pending verification vs cleared deal count',
      md: 'Pending KYC tally alongside latest property agreement checks',
      lg: 'Legal room checklist detailing project, document requirement, and sign-off status'
    }
  },
  broker_multi_office_network: {
    id: 'broker_multi_office_network',
    title: 'Multi-City Brokerage Network',
    sublabel: 'Enterprise regional hubs',
    category: 'analytics',
    vertical: 'broker_os',
    iconName: 'Building',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'lg',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    isCustomPlanOnly: true,
    targetSubTab: 'dashboard',
    description: 'Compare active transactions and brokerage fee realization across Mumbai and Dubai desks.',
    sizeSummaries: {
      md: 'Regional desk count beside active deals and fee totals',
      lg: 'Desk-by-desk breakdown comparing active mandates and monthly commission totals'
    }
  },
  // ─────────────────────────────────────────────────────────────────────────────
  // 5. EVENT PLANNER OS (WEDDING OS)
  // ─────────────────────────────────────────────────────────────────────────────
  wedding_confirmed_guests: {
    id: 'wedding_confirmed_guests',
    title: 'Confirmed Guests',
    sublabel: 'Live RSVP & household headcount',
    category: 'pulse',
    vertical: 'wedding_os',
    iconName: 'Users',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'households',
    description: 'Track confirmed family headcounts, pending invites, and declined blessings across the active wedding.',
    sizeSummaries: {
      sm: 'Total confirmed guests and active households count',
      md: 'Confirmed guests paired with RSVP status breakdown',
      lg: 'Full RSVP velocity breakdown with direct Households shortcut'
    }
  },
  wedding_room_readiness: {
    id: 'wedding_room_readiness',
    title: 'Rooms & Visibility',
    sublabel: 'Allotted, hidden draft & published suites',
    category: 'operations',
    vertical: 'wedding_os',
    iconName: 'Building2',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'rooms',
    description: 'Monitor room assignment progress, Hidden from Guests draft counts, and confirmed families awaiting rooms.',
    sizeSummaries: {
      sm: 'Published vs. total rooms and hidden draft count',
      md: 'Visible to Guests ratio with unassigned family alert',
      lg: 'Floor & wing allocation overview with room visibility shortcut'
    }
  },
  wedding_reply_triage: {
    id: 'wedding_reply_triage',
    title: 'WhatsApp Inbox',
    sublabel: 'Inbound voice metadata & text RSVPs',
    category: 'compliance',
    vertical: 'wedding_os',
    iconName: 'MessageCircle',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'chats',
    description: 'Review unreviewed WhatsApp voice-note metadata (zero audio download), text replies, and unlinked numbers.',
    sizeSummaries: {
      sm: 'Pending unreviewed inbound reply count',
      md: 'Audio, text, and unlinked number triage breakdown',
      lg: 'Live WhatsApp inbox summary with 1-click Chats jump'
    }
  },
  wedding_ceremony_pulse: {
    id: 'wedding_ceremony_pulse',
    title: 'Ceremony & Venue Pulse',
    sublabel: 'Schedule state, delays & rain backup',
    category: 'operations',
    vertical: 'wedding_os',
    iconName: 'Calendar',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'live_control',
    description: 'Monitor active and upcoming wedding ceremonies, delay cascade minutes, and indoor rain swap readiness.',
    sizeSummaries: {
      sm: 'Scheduled ceremonies count and active override state',
      md: 'Current ceremony pulse with delay and venue status',
      lg: 'Full ceremony lineup with timings, privacy, and live override shortcut'
    }
  },
  wedding_readiness_radar: {
    id: 'wedding_readiness_radar',
    title: 'Readiness Radar',
    sublabel: 'Pre-event hospitality blockers',
    category: 'compliance',
    vertical: 'wedding_os',
    iconName: 'ShieldCheck',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'lg',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'households',
    description: 'Surface unassigned rooms, missing flight arrivals, Host E-Sign approval, and Host theme requests.',
    sizeSummaries: {
      md: 'Top readiness items requiring immediate planner action',
      lg: 'Complete pre-wedding hospitality audit checklist with drilldowns'
    }
  },
  wedding_catering_dietary: {
    id: 'wedding_catering_dietary',
    title: 'Catering & Dietary Splits',
    sublabel: 'Jain, Vegetarian & age group counts',
    category: 'analytics',
    vertical: 'wedding_os',
    iconName: 'PieChart',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'ceremonies',
    description: 'Real-time catering counts split by Jain, Vegetarian, Kids, and Elder accessibility needs.',
    sizeSummaries: {
      sm: 'Total plates confirmed and Jain meal share',
      md: 'Dietary and age-group count tiles for catering teams',
      lg: 'Ceremony-by-ceremony plate headcount matrix'
    }
  },
  wedding_pickup_batches: {
    id: 'wedding_pickup_batches',
    title: 'Pickups & 72h Crew Passes',
    sublabel: 'Airport shuttles & offline runner desks',
    category: 'operations',
    vertical: 'wedding_os',
    iconName: 'Activity',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'pickups',
    description: 'Track auto-clustered airport/rail shuttle cars and active PIN-protected offline Ground Crew passes.',
    sizeSummaries: {
      sm: 'Active pickup batches and issued crew passes count',
      md: 'Driver dispatch status and active runner desks',
      lg: 'Full airport/rail batch schedule with Crew PWA links'
    }
  },
  wedding_host_approvals: {
    id: 'wedding_host_approvals',
    title: 'Host Sign-Off & Theme',
    sublabel: 'E-Sign proof, invite draft & stationery',
    category: 'compliance',
    vertical: 'wedding_os',
    iconName: 'Sparkles',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    targetSubTab: 'theme_design',
    description: 'Monitor Host Pre-Broadcast E-Sign status, Host custom invite drafts, and active Shaadi theme preset.',
    sizeSummaries: {
      sm: 'Host E-Sign state and active theme name',
      md: 'E-Sign, invite draft, and pending Host design request status',
      lg: 'Complete Host collaboration summary with Theme Studio link'
    }
  },
  wedding_id_and_tickets_tracker: {
    id: 'wedding_id_and_tickets_tracker',
    title: 'Guest ID Proof & Tickets',
    sublabel: 'Aadhaar/passport vault & travel uploads',
    category: 'compliance',
    vertical: 'wedding_os',
    iconName: 'Ticket',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: false,
    targetSubTab: 'households',
    description: 'Track outstation Guest ID Proof verification and mapped flight/rail ticket PDFs before arrival.',
    sizeSummaries: {
      sm: 'Uploaded ID proofs ratio and ticket count',
      md: 'ID verification vs pending outstation guests & tickets',
      lg: 'Household-by-household ID Proof and ticket checklist'
    }
  },
  wedding_ground_crew_roster: {
    id: 'wedding_ground_crew_roster',
    title: 'Ground Crew & Desk Roster',
    sublabel: '72h runner passes & live availability',
    category: 'operations',
    vertical: 'wedding_os',
    iconName: 'Users',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: false,
    targetSubTab: 'pickups',
    description: 'Live status across Airport Runners, Hotel Desks, BTS Uploaders, and waiting airport pickups.',
    sizeSummaries: {
      sm: 'Active 72h crew passes and Free/Busy split',
      md: 'Live availability counts plus waiting airport arrivals',
      lg: 'Active Ground Crew pass roster with role & shift expiry'
    }
  },
  wedding_moments_and_table_qr: {
    id: 'wedding_moments_and_table_qr',
    title: 'Moments & Table QR Feed',
    sublabel: 'Guest photo moderation & archive window',
    category: 'pulse',
    vertical: 'wedding_os',
    iconName: 'Sparkles',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: false,
    targetSubTab: 'retention_archive',
    description: 'Moderation queue for dining Table QR guest uploads, published feed count, and keepsake lock days.',
    sizeSummaries: {
      sm: 'Approved photos and pending moderation badge',
      md: 'Approved, pending review, hidden counts & Table QR state',
      lg: 'Moderation health breakdown with Archive & Retention link'
    }
  },
  wedding_whatsapp_delivery_health: {
    id: 'wedding_whatsapp_delivery_health',
    title: 'WhatsApp Delivery Health',
    sublabel: '24h dispatch velocity, queue & opt-outs',
    category: 'analytics',
    vertical: 'wedding_os',
    iconName: 'MessageCircle',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: false,
    targetSubTab: 'broadcast',
    description: 'Monitor 24-hour Meta WhatsApp dispatches, scheduled pipeline jobs, failed deliveries, and opt-outs.',
    sizeSummaries: {
      sm: 'Messages sent in 24h and queued job count',
      md: 'Sent today, queued 24h, failed alerts & DND opt-outs',
      lg: 'Full messaging funnel readiness with approved Meta templates'
    }
  }
};

// Exact 4×4 flush Bento rectangle matching Salon OS grid geometry (16 cells, zero trailing gaps)
const WEDDING_DEFAULT_LAYOUT: UserWidgetConfig[] = [
  // Row 1 (4×1): Confirmed Guests (1×1) + Rooms & Visibility (1×1) + WhatsApp Inbox (2×1)
  { id: 'wedding_confirmed_guests', size: 'sm' },
  { id: 'wedding_room_readiness', size: 'sm' },
  { id: 'wedding_reply_triage', size: 'md' },
  // Row 2–3 (4×2): Readiness Radar Hero Spotlight (2×2 left) + Ceremony Pulse & Catering Counts (2×1 stacked right)
  { id: 'wedding_readiness_radar', size: 'lg' },
  { id: 'wedding_ceremony_pulse', size: 'md' },
  { id: 'wedding_catering_dietary', size: 'md' },
  // Row 4 (4×1): Pickups & Crew PWA (2×1 left) + Host Sign-Off & Theme (2×1 right)
  { id: 'wedding_pickup_batches', size: 'md' },
  { id: 'wedding_host_approvals', size: 'md' }
];

const DENTAL_DEFAULT_WIDGET_IDS = new Set([
  'clinic_visits_appointments',
  'clinic_patient_checkins',
  'clinic_clinical_production',
  'clinic_collections_received',
  'clinic_operatory_telemetry',
  'clinic_live_queue',
  'clinic_production_trend'
]);

// Lean, zero-redundancy Blind-Spot Admin Layout (Exact 4×4 flush Bento rectangle + 1 Smart Stack)
const SALON_ADMIN_DEFAULT_LAYOUT: UserWidgetConfig[] = [
  // Row 1 (4×1): Cash Leakage (Unbilled Visits & Pending Dues) + Inventory, Expiry & PO Radar
  { id: 'salon_unbilled_pending_dues', size: 'md' },
  { id: 'salon_retail_product_depletion', size: 'md' },
  // Row 2–3 (4×2): Retention & At-Risk VIPs (2×2 left) + Consent/Allergies/Confirmations & Expiring Passes (right)
  { id: 'salon_rebook_retention_prompt', size: 'lg' },
  { id: 'salon_consultation_alerts', size: 'md' },
  { id: 'salon_loyalty_expiries', size: 'md' },
  // Row 4 (4×1): Payroll/Expense/KYC Gaps (left) + Curated Smart Stack: Tender / Stylist Yield / Top Treatments (right)
  { id: 'salon_payroll_statutory_pulse', size: 'md' },
  { id: 'salon_payment_tender', size: 'md', stackId: 'stack_salon_daily_yield', stackOrder: 0 },
  { id: 'salon_stylist_leaderboard', size: 'md', stackId: 'stack_salon_daily_yield', stackOrder: 1 },
  { id: 'salon_top_treatments', size: 'md', stackId: 'stack_salon_daily_yield', stackOrder: 2 }
];

// Lean Staff Blind-Spot Layout (Exact 4×3 flush Bento rectangle)
const SALON_STAFF_DEFAULT_LAYOUT: UserWidgetConfig[] = [
  // Row 1 (4×1): Consent/Allergies/Confirmations + Backbar Stock & Expiry
  { id: 'salon_consultation_alerts', size: 'md' },
  { id: 'salon_retail_product_depletion', size: 'md' },
  // Row 2–3 (4×2): Retention & At-Risk VIPs (left) + Expiring Passes & Stylist Yield (right)
  { id: 'salon_rebook_retention_prompt', size: 'lg' },
  { id: 'salon_loyalty_expiries', size: 'md' },
  { id: 'salon_stylist_leaderboard', size: 'md' }
];

export interface SmartStackPreset {
  id: string;
  title: string;
  subtitle: string;
  size: WidgetSize;
  widgetIds: string[];
  adminOnly?: boolean;
}

export const SALON_SMART_STACK_PRESETS: SmartStackPreset[] = [
  {
    id: 'stack_cash_guard',
    title: 'Cash & Leakage Guard',
    subtitle: 'Unbilled Visits · Payment Tender · Operating Expenses',
    size: 'md',
    widgetIds: ['salon_unbilled_pending_dues', 'salon_payment_tender', 'salon_operating_expenses'],
    adminOnly: true
  },
  {
    id: 'stack_inventory_safety',
    title: 'Inventory & Safety Shield',
    subtitle: 'Stock/Expiry/POs · Consent/Allergies · Expiring Passes',
    size: 'md',
    widgetIds: ['salon_retail_product_depletion', 'salon_consultation_alerts', 'salon_loyalty_expiries']
  },
  {
    id: 'stack_growth_yield',
    title: 'Growth & Chair Yield',
    subtitle: 'Retention Radar · Stylist Yield · Revenue vs Expense',
    size: 'lg',
    widgetIds: ['salon_rebook_retention_prompt', 'salon_stylist_leaderboard', 'salon_revenue_expense_trend'],
    adminOnly: true
  }
];

export interface DashboardLayoutPreset {
  id: string;
  label: string;
  description: string;
  adminOnly?: boolean;
  widgets: UserWidgetConfig[];
}

export const SALON_LAYOUT_PRESETS: DashboardLayoutPreset[] = [
  {
    id: 'blind_spots',
    label: 'Blind-Spot Radar',
    description: 'Lean 6-card operational radar + Yield Smart Stack (Default)',
    widgets: SALON_ADMIN_DEFAULT_LAYOUT
  },
  {
    id: 'executive_finance',
    label: 'Executive Finance',
    description: 'P&L trend, unbilled dues, tender mix, payroll & retention',
    adminOnly: true,
    widgets: [
      { id: 'salon_revenue_expense_trend', size: 'lg' },
      { id: 'salon_unbilled_pending_dues', size: 'md' },
      { id: 'salon_payment_tender', size: 'md' },
      { id: 'salon_payroll_statutory_pulse', size: 'md' },
      { id: 'salon_operating_expenses', size: 'md', stackId: 'stack_exec_ops', stackOrder: 0 },
      { id: 'salon_top_treatments', size: 'md', stackId: 'stack_exec_ops', stackOrder: 1 },
      { id: 'salon_rebook_retention_prompt', size: 'lg' },
      { id: 'salon_retail_product_depletion', size: 'md' },
      { id: 'salon_loyalty_expiries', size: 'md' }
    ]
  },
  {
    id: 'floor_ops',
    label: 'Floor Operations',
    description: 'Safety waivers, stock/POs, chair load, waitlist & stylist yield',
    widgets: [
      { id: 'salon_consultation_alerts', size: 'md' },
      { id: 'salon_retail_product_depletion', size: 'md' },
      { id: 'salon_stylist_leaderboard', size: 'lg' },
      { id: 'salon_chair_utilization', size: 'md' },
      { id: 'salon_walkin_waitlist', size: 'md' }
    ]
  }
];

export const WEDDING_SMART_STACK_PRESETS: SmartStackPreset[] = [
  {
    id: 'wedding_stack_guest_catering',
    title: 'Guest & Catering Pulse',
    subtitle: 'Confirmed RSVPs · Dietary Splits · Guest ID Proofs',
    size: 'md',
    widgetIds: ['wedding_confirmed_guests', 'wedding_catering_dietary', 'wedding_id_and_tickets_tracker']
  },
  {
    id: 'wedding_stack_hospitality',
    title: 'Rooms, Arrivals & Crew',
    subtitle: 'Hotel Matrix · Airport Shuttles · Ground Crew Roster',
    size: 'md',
    widgetIds: ['wedding_room_readiness', 'wedding_pickup_batches', 'wedding_ground_crew_roster']
  },
  {
    id: 'wedding_stack_comms_moments',
    title: 'WhatsApp, Triage & Moments',
    subtitle: 'Reply Triage · Delivery Health · Table QR Feed',
    size: 'md',
    widgetIds: ['wedding_reply_triage', 'wedding_whatsapp_delivery_health', 'wedding_moments_and_table_qr']
  }
];

export const WEDDING_LAYOUT_PRESETS: DashboardLayoutPreset[] = [
  {
    id: 'wedding_command_center',
    label: 'Wedding Command Center',
    description: 'Balanced 4×4 operational Bento covering RSVPs, rooms, triage & ceremonies (Default)',
    widgets: WEDDING_DEFAULT_LAYOUT
  },
  {
    id: 'wedding_arrival_hospitality',
    label: 'Arrival & Hospitality Desk',
    description: 'Hotel allocation, Guest ID Proofs, airport pickups & 72h Ground Crew desks',
    widgets: [
      { id: 'wedding_room_readiness', size: 'sm' },
      { id: 'wedding_id_and_tickets_tracker', size: 'sm' },
      { id: 'wedding_pickup_batches', size: 'md' },
      { id: 'wedding_readiness_radar', size: 'lg' },
      { id: 'wedding_ground_crew_roster', size: 'md' },
      { id: 'wedding_catering_dietary', size: 'md' },
      { id: 'wedding_confirmed_guests', size: 'md' },
      { id: 'wedding_host_approvals', size: 'md' }
    ]
  },
  {
    id: 'wedding_live_event_day',
    label: 'Live Event Day Focus',
    description: 'Run-of-show pulse, WhatsApp health, reply triage & live Table QR moderation',
    widgets: [
      { id: 'wedding_ceremony_pulse', size: 'sm' },
      { id: 'wedding_reply_triage', size: 'sm' },
      { id: 'wedding_whatsapp_delivery_health', size: 'md' },
      { id: 'wedding_readiness_radar', size: 'lg' },
      { id: 'wedding_moments_and_table_qr', size: 'md' },
      { id: 'wedding_catering_dietary', size: 'md' },
      { id: 'wedding_pickup_batches', size: 'md' },
      { id: 'wedding_ground_crew_roster', size: 'md' }
    ]
  }
];

export function getDefaultWidgetsForVertical(
  vertical: IndustryVerticalId,
  isSuperAdmin: boolean = false
): UserWidgetConfig[] {
  const allWidgets = Object.values(WIDGET_REGISTRY).filter((w) => w.vertical === vertical);

  if (vertical === 'dental') {
    return allWidgets
      .filter((w) => DENTAL_DEFAULT_WIDGET_IDS.has(w.id) && (isSuperAdmin || !w.isSuperAdminOnly))
      .map((w) => ({
        id: w.id,
        size: w.defaultSize
      }));
  }

  if (vertical === 'salon') {
    const layout = isSuperAdmin ? SALON_ADMIN_DEFAULT_LAYOUT : SALON_STAFF_DEFAULT_LAYOUT;
    return layout.filter((w) => !!WIDGET_REGISTRY[w.id]).map((w) => ({ ...w }));
  }

  if (vertical === 'wedding_os') {
    return WEDDING_DEFAULT_LAYOUT.filter((w) => !!WIDGET_REGISTRY[w.id]).map((w) => ({ ...w }));
  }

  const visibleDefaults = allWidgets.filter((w) => {
    if (w.isMultiBranchOnly || w.isCustomPlanOnly) return false;
    // Keep newly added optional compliance/enhancement widgets available in Gallery without overcrowding first load,
    // while keeping every migrated dashboard section mounted by default for zero functional regression.
    if (
      w.id === 'clinic_inventory_expiry' ||
      w.id === 'clinic_consent_forms' ||
      w.id === 'salon_loyalty_expiries' ||
      w.id === 'salon_consultation_alerts' ||
      w.id === 'dev_demand_collections' ||
      w.id === 'dev_snag_handover' ||
      w.id === 'broker_rental_renewals' ||
      w.id === 'broker_kyc_title_room'
    ) {
      return false;
    }
    if (!isSuperAdmin && w.isSuperAdminOnly) return false;
    return w.isStaffDefault || (isSuperAdmin && w.isSuperAdminOnly);
  });

  return visibleDefaults.map((w) => ({
    id: w.id,
    size: w.defaultSize
  }));
}

export function getAvailableWidgetsForVertical(
  vertical: IndustryVerticalId,
  isSuperAdmin: boolean = false
): WidgetDefinition[] {
  return Object.values(WIDGET_REGISTRY).filter((w) => {
    if (w.vertical !== vertical) return false;
    if (w.isSuperAdminOnly && !isSuperAdmin) return false;
    return true;
  });
}
