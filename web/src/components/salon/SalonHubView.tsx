'use client';

import React, { useState, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { DM_Sans, Plus_Jakarta_Sans } from 'next/font/google';
import { Customer, Tenant } from '@/types';
import { SalonSubTab } from '@/types/salon';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import {
  AuthOperatorProfile,
  SalonGreetingBenchmarksPayload,
  buildFallbackGreetingBenchmarks,
  buildSalonGreetingSequence,
  computeSalonClockPhase,
  getIsolatedUsageStorageKey,
  getPhaseArrivalStorageKey,
  resolveSalonActorIdentity,
} from '@/lib/salonDashboardGreeting';
import { DashboardWidgetGrid } from '@/components/widgets/DashboardWidgetGrid';
import { SalonDashboardHero } from '@/components/widgets/SalonDashboardHero';
import bentoStyles from '@/components/widgets/SalonBento.module.css';
import {
  CalendarDays,
  CreditCard,
  Users,
  Clock,
  Scissors,
  RefreshCw,
  Star,
  UserCheck,
  ClipboardList,
  Receipt,
  FileText,
  Check,
  Link2,
  Globe,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  LayoutGrid,
  FileDown,
  AlertCircle
} from 'lucide-react';
import { SalonServicesView } from './services/SalonServicesView';
import {
  SalonDrilldownPayload,
  SalonDrilldownTarget,
  nextDrilldownNonce,
} from './shared/salonDrilldown';
import { SalonSplitInspector } from './shared/SalonSplitInspector';
import { SalonDatePicker } from './shared/SalonDatePicker';
import { SalonSegmentedControl } from './shared/SalonSegmentedControl';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { useAdaptiveWorkspaceLayout } from '@/hooks/useAdaptiveWorkspaceLayout';
import { SalonClientsView } from './clients/SalonClientsView';
import { SalonScheduleView } from './schedule/SalonScheduleView';
import { SalonStaffView } from './staff/SalonStaffView';
import { SalonPayrollView } from './payroll/SalonPayrollView';
import { SalonPOSView } from './pos/SalonPOSView';
import { SalonInvoicesView } from './invoices/SalonInvoicesView';
import { SalonInventoryView } from './inventory/SalonInventoryView';
import { SalonExpensesView } from './expenses/SalonExpensesView';
import { SalonWaitlistView } from './waitlist/SalonWaitlistView';
import { SalonLoyaltyView } from './loyalty/SalonLoyaltyView';
import { SalonFormsView } from './forms/SalonFormsView';
import { VerticalReportModal } from '@/components/reports/VerticalReportModal';
import { invalidateSalonCache, prefetchSalonCoreData } from './shared/salonDataCache';

interface SalonHubViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  controlledSubTab?: string;
  onSubTabChange?: (subTab: string) => void;
  onSelectCustomer?: (customer: Customer) => void;
  onNavigateToChats?: (phone?: string, clientName?: string) => void;
  onOpenSettings?: (section?: string) => void;
}

export type SalonTimeScope = 'day' | 'week' | 'month' | 'quarter' | 'year';
export type SalonChartMetricView = 'revenue_expense' | 'bookings_wait';

export interface SalonChartPoint {
  label: string;
  subLabel: string;
  revenue: number;
  expenses: number;
  bookings: number;
  waitMins: number;
  isPeak?: boolean;
  note?: string;
}

export interface SalonScopeData {
  scopeTitle: string;
  rangeLabel: string;
  scopeSubtitle: string;
  revenue: string;
  revenueRaw: number;
  servicesRev: string;
  retailRev: string;
  revGrowth: string;
  expenses: string;
  expensesRaw: number;
  expenseDetails: string;
  expenseRatio: string;
  netProfit: string;
  netProfitRaw: number;
  marginPct: string;
  marginBadge: string;
  bookings: string;
  bookingsRaw: number;
  bookingsDetail: string;
  bookingsFulfillment: string;
  avgWaitMins: string;
  avgWaitDetail: string;
  avgWaitStatus: string;
  recommendationTitle: string;
  recommendationIdea: string;
  points: SalonChartPoint[];
}

const SALON_WIDGETS_VISIBLE_STORAGE_KEY = 'tharo_salon_widgets_visible_v2';
const SALON_WIDGETS_STORAGE_EVENT = 'tharo-salon-widgets-visible-change';
const SALON_MODULE_DESCRIPTIONS: Record<string, string> = {
  schedule: 'Manage stylist chair bookings, walk-ins, live status, and turnarounds across stations',
  waitlist: 'Track queued walk-in requests, send instant WhatsApp openings, and seat guests',
  clients: 'Review client profiles, treatment history, color formulas, allergies, and lifetime spend',
  loyalty: 'Configure membership tiers, reward balances, prepaid session passes, and redemptions',
  forms: 'Capture digital client intake signatures, patch-test alerts, and treatment consents',
  services: 'Organize salon services, treatment durations, category pricing, and direct booking links',
  pos: 'Checkout completed visits, retail bundles, split payments, and automated GST billing',
  invoices: 'Audit tax invoices, payment settlements, discounts, receipts, and client billing ledgers',
  expenses: 'Log salon supplies, utilities, vendor payouts, and monthly store expenditure',
  staff: 'Manage stylist shifts, daily punch attendance, overtime compliance, and chair assignments',
  payroll: 'Calculate base wages, service and retail commissions, statutory deductions, and payouts',
  inventory: 'Monitor retail and backbar stock levels, vendor restock thresholds, and product margins',
  reviews: 'Monitor client feedback ratings and Google Business review links across branches',
};
const salonGreetingDisplayFont = DM_Sans({
  subsets: ['latin'],
  weight: ['500', '600'],
});
const salonGreetingBodyFont = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500'],
});
const subscribeWidgetsStorage = (callback: () => void) => {
  if (typeof window === 'undefined') return () => { };
  window.addEventListener('storage', callback);
  window.addEventListener(SALON_WIDGETS_STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(SALON_WIDGETS_STORAGE_EVENT, callback);
  };
};

const SALON_WIDGETS_MEM_CACHE = new Map<string, Record<string, Record<string, unknown>>>();

function buildSalonWidgetsCacheKey(parts: {
  tenantId?: string | null;
  branchId?: string | null;
  timeScope: string;
  selectedDate?: string | null;
  roleId?: string | null;
  staffId?: string | null;
}): string {
  return [
    'tharo_salon_widgets_swr_v1',
    parts.tenantId || 'default',
    parts.branchId || 'main',
    parts.timeScope || 'day',
    parts.selectedDate || 'today',
    parts.roleId || 'owner',
    parts.staffId || 'all',
  ].join(':');
}

function readCachedSalonWidgets(cacheKey: string): Record<string, Record<string, unknown>> | null {
  const mem = SALON_WIDGETS_MEM_CACHE.get(cacheKey);
  if (mem) return mem;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, Record<string, unknown>>;
    if (parsed && typeof parsed === 'object') {
      SALON_WIDGETS_MEM_CACHE.set(cacheKey, parsed);
      return parsed;
    }
  } catch {
    // Ignore cache read failures
  }
  return null;
}

function writeCachedSalonWidgets(cacheKey: string, telemetry: Record<string, Record<string, unknown>>): void {
  SALON_WIDGETS_MEM_CACHE.set(cacheKey, telemetry);
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(cacheKey, JSON.stringify(telemetry));
  } catch {
    // Ignore quota errors
  }
}

export const SalonHubView: React.FC<SalonHubViewProps> = ({
  tenant,
  isDarkMode,
  controlledSubTab = 'dashboard',
  onSubTabChange,
  onSelectCustomer,
  onNavigateToChats,
  onOpenSettings,
}) => {
  const currentSubTab = (controlledSubTab || 'dashboard') as SalonSubTab;
  const showKpiWidgets = useSyncExternalStore(
    subscribeWidgetsStorage,
    () => {
      try {
        return window.localStorage.getItem(SALON_WIDGETS_VISIBLE_STORAGE_KEY) !== 'false';
      } catch {
        return true;
      }
    },
    () => true
  );
  const toggleKpiWidgets = () => {
    const next = !showKpiWidgets;
    try {
      window.localStorage.setItem(SALON_WIDGETS_VISIBLE_STORAGE_KEY, String(next));
      window.dispatchEvent(new Event(SALON_WIDGETS_STORAGE_EVENT));
    } catch {
      // Ignore storage access restrictions
    }
  };
  const localTodayIso = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }, []);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  });
  const isHeaderFutureAllowed = currentSubTab === 'schedule';
  const effectiveHeaderDate =
    !isHeaderFutureAllowed && selectedDate > localTodayIso ? localTodayIso : selectedDate;
  const isNextHeaderDateDisabled =
    !isHeaderFutureAllowed && effectiveHeaderDate >= localTodayIso;

  const updateHeaderDate = (nextIso: string) => {
    if (!nextIso) return;
    if (!isHeaderFutureAllowed && nextIso > localTodayIso) {
      setSelectedDate(localTodayIso);
      return;
    }
    setSelectedDate(nextIso);
  };

  const [scheduleScale, setScheduleScale] = useState<'day' | 'week' | 'month'>('day');
  const [schedulePrefillClient, setSchedulePrefillClient] = useState<{
    id?: string;
    name: string;
    phone: string;
  } | null>(null);

  const handleShiftHeaderDate = (direction: 'prev' | 'next') => {
    if (direction === 'next' && isNextHeaderDateDisabled) return;
    const factor = direction === 'prev' ? -1 : 1;
    const [y, m, day] = effectiveHeaderDate.split('-').map(Number);
    const d = !Number.isNaN(y) && !Number.isNaN(m) && !Number.isNaN(day) ? new Date(y, m - 1, day) : new Date();
    if (currentSubTab === 'schedule' && scheduleScale === 'week') {
      d.setDate(d.getDate() + factor * 7);
    } else if (currentSubTab === 'schedule' && scheduleScale === 'month') {
      d.setMonth(d.getMonth() + factor);
    } else {
      d.setDate(d.getDate() + factor);
    }
    const ny = d.getFullYear();
    const nm = String(d.getMonth() + 1).padStart(2, '0');
    const nd = String(d.getDate()).padStart(2, '0');
    const nextIso = `${ny}-${nm}-${nd}`;
    updateHeaderDate(nextIso);
  };
  const [copiedReviewLink, setCopiedReviewLink] = useState(false);
  const [pendingDrilldown, setPendingDrilldown] = useState<SalonDrilldownPayload | null>(null);
  const [payrollInitialStaffFilter, setPayrollInitialStaffFilter] = useState<{
    staffId?: string;
    staffName: string;
  } | null>(null);

  // Time Horizon State (Salon Dashboard)
  const [timeScope, setTimeScope] = useState<SalonTimeScope>('day');
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);

  // Dynamic Metrics and Comparative Chart Telemetry by Time Horizon
  const currentScopeData: SalonScopeData = useMemo(() => {
    switch (timeScope) {
      case 'day':
        return {
          scopeTitle: "Today's Salon Pulse & Operations",
          rangeLabel: "Today • Live Telemetry",
          scopeSubtitle: "Real-time earnings, station expenses, appointments flow & queue wait times",
          revenue: '₹18,450',
          revenueRaw: 18450,
          servicesRev: '₹14,850',
          retailRev: '₹3,600',
          revGrowth: '+14.2% vs yesterday',
          expenses: '₹4,200',
          expensesRaw: 4200,
          expenseDetails: 'Supplies: ₹2,100 • Utilities: ₹1,400 • Laundry: ₹700',
          expenseRatio: '22.8% of Gross',
          netProfit: '₹14,250',
          netProfitRaw: 14250,
          marginPct: '77.2%',
          marginBadge: 'High Net Margin',
          bookings: '12 Bookings',
          bookingsRaw: 12,
          bookingsDetail: '8 Completed • 3 In Chair • 1 Next',
          bookingsFulfillment: '92% On-time Rate',
          avgWaitMins: '14 Mins',
          avgWaitDetail: 'Check-in to chair seating',
          avgWaitStatus: '4 clients waiting now',
          recommendationTitle: 'Afternoon Peak Chair Turnaround',
          recommendationIdea: 'Peak salon chair turnover occurs between 5:00 PM – 7:00 PM (generating ₹5,100, 27.6% of day). Recommended: Pre-sanitize Station 2 and prep color bowls by 4:45 PM to compress client waiting times below 10 mins.',
          points: [
            { label: '9 - 11 AM', subLabel: 'Morning Open', revenue: 2400, expenses: 600, bookings: 2, waitMins: 10, note: 'Blowouts & cuts' },
            { label: '11 - 1 PM', subLabel: 'Midday Wave', revenue: 4800, expenses: 1100, bookings: 3, waitMins: 16, note: 'Hair spa & colors' },
            { label: '1 - 3 PM', subLabel: 'Post Lunch', revenue: 2150, expenses: 500, bookings: 2, waitMins: 12, note: 'Beard trim & quick styling' },
            { label: '3 - 5 PM', subLabel: 'Afternoon Intake', revenue: 3200, expenses: 700, bookings: 2, waitMins: 14, note: 'Facials & root touchups' },
            { label: '5 - 7 PM', subLabel: 'Peak Rush', revenue: 5100, expenses: 900, bookings: 3, waitMins: 18, isPeak: true, note: 'Balayage & full treatments' },
            { label: '7 - 9 PM', subLabel: 'Evening Winddown', revenue: 800, expenses: 400, bookings: 0, waitMins: 8, note: 'Walk-in consultations' }
          ]
        };

      case 'week':
        return {
          scopeTitle: 'Weekly Revenue Velocity & Expense Ratio',
          rangeLabel: 'This Week (Mon - Sun)',
          scopeSubtitle: 'Mon-to-Sun revenue velocity, supplies consumption, and station throughput',
          revenue: '₹1,28,400',
          revenueRaw: 128400,
          servicesRev: '₹1,02,200',
          retailRev: '₹26,200',
          revGrowth: '+12.4% vs last week',
          expenses: '₹29,800',
          expensesRaw: 29800,
          expenseDetails: 'Supplies: ₹17,200 • Power & Overheads: ₹8,600 • Laundry: ₹4,000',
          expenseRatio: '23.2% of Gross',
          netProfit: '₹98,600',
          netProfitRaw: 98600,
          marginPct: '76.8%',
          marginBadge: 'Strong Profitability',
          bookings: '84 Bookings',
          bookingsRaw: 84,
          bookingsDetail: '76 Served • 8 Walk-Ins Queued',
          bookingsFulfillment: '91% Show Rate',
          avgWaitMins: '15 Mins',
          avgWaitDetail: 'Weekly average across 8 chairs',
          avgWaitStatus: 'Weekend surge peaked at 21m',
          recommendationTitle: 'Weekend Surge & Off-Peak Midweek Glow',
          recommendationIdea: 'Friday through Sunday delivers 54.7% of weekly earnings (₹70,200) with an 81% net margin. Recommended: Introduce a Tue-Wed "Midweek Glow" bundle at 15% off to lift Tuesday chair utilization by 22%.',
          points: [
            { label: 'Mon', subLabel: '2 Nov', revenue: 12400, expenses: 3200, bookings: 8, waitMins: 11, note: 'Steady walk-ins' },
            { label: 'Tue', subLabel: '3 Nov', revenue: 14100, expenses: 3400, bookings: 9, waitMins: 12, note: 'Midweek touch-ups' },
            { label: 'Wed', subLabel: '4 Nov', revenue: 16500, expenses: 3800, bookings: 11, waitMins: 14, note: 'Spa & facial packages' },
            { label: 'Thu', subLabel: '5 Nov', revenue: 15200, expenses: 3500, bookings: 10, waitMins: 13, note: 'Pre-weekend prep' },
            { label: 'Fri', subLabel: '6 Nov', revenue: 22800, expenses: 5100, bookings: 15, waitMins: 18, note: 'Evening styling surge' },
            { label: 'Sat', subLabel: '7 Nov', revenue: 26500, expenses: 5900, bookings: 18, waitMins: 21, isPeak: true, note: 'Bridal & full coloring rush' },
            { label: 'Sun', subLabel: '8 Nov', revenue: 20900, expenses: 4900, bookings: 13, waitMins: 16, note: 'Family grooming & packages' }
          ]
        };

      case 'month':
        return {
          scopeTitle: 'Monthly Cash Flow, Inventory Burn & Margin',
          rangeLabel: 'This Month (November 2026)',
          scopeSubtitle: '30-day performance trends, retail take-home margin, and client retention',
          revenue: '₹5,48,000',
          revenueRaw: 548000,
          servicesRev: '₹4,36,000',
          retailRev: '₹1,12,000',
          revGrowth: '+15.8% vs last month',
          expenses: '₹1,22,500',
          expensesRaw: 122500,
          expenseDetails: 'Color & Chemicals: ₹64,000 • Rent & Power: ₹46,500 • Misc: ₹12,000',
          expenseRatio: '22.3% of Gross',
          netProfit: '₹4,25,500',
          netProfitRaw: 425500,
          marginPct: '77.6%',
          marginBadge: 'Healthy Operating Margin',
          bookings: '364 Bookings',
          bookingsRaw: 364,
          bookingsDetail: '342 Completed • 22 Rescheduled',
          bookingsFulfillment: '94% Client Turnout',
          avgWaitMins: '15 Mins',
          avgWaitDetail: 'Consistent across 4 working weeks',
          avgWaitStatus: 'Well managed queue buffer',
          recommendationTitle: 'Retail Product Margin Leverage',
          recommendationIdea: 'Retail haircare (MoroccanOil, Shampoos) contributed ₹1,12,000 (20.4% of total earnings) with zero added labor cost. Recommended: Set an optional 5% retail commission on select shampoos & serums in Inventory to boost upsells past 25%.',
          points: [
            { label: 'Week 1', subLabel: 'Days 1-7', revenue: 124000, expenses: 28500, bookings: 82, waitMins: 14, note: 'Solid month start' },
            { label: 'Week 2', subLabel: 'Days 8-14', revenue: 132500, expenses: 30000, bookings: 88, waitMins: 15, note: 'Color re-touches' },
            { label: 'Week 3', subLabel: 'Days 15-21', revenue: 138000, expenses: 31200, bookings: 92, waitMins: 16, note: 'Pre-festive bookings' },
            { label: 'Week 4', subLabel: 'Days 22-30', revenue: 153500, expenses: 32800, bookings: 102, waitMins: 16, isPeak: true, note: 'Festive bridal peak' }
          ]
        };

      case 'quarter':
        return {
          scopeTitle: 'Quarterly Performance, Seasonal Trends & Growth',
          rangeLabel: 'Current Quarter (Q4: Oct - Dec)',
          scopeSubtitle: '90-day macro velocity, inventory procurement cycles, and seasonal bridal trends',
          revenue: '₹16,95,000',
          revenueRaw: 1695000,
          servicesRev: '₹13,50,000',
          retailRev: '₹3,45,000',
          revGrowth: '+18.2% vs Q3',
          expenses: '₹3,78,000',
          expensesRaw: 378000,
          expenseDetails: 'Bulk Stock Reorders: ₹2,02,000 • Overheads: ₹1,44,000 • Equipment: ₹32,000',
          expenseRatio: '22.3% of Gross',
          netProfit: '₹13,17,000',
          netProfitRaw: 1317000,
          marginPct: '77.7%',
          marginBadge: 'Exceptional Cash Yield',
          bookings: '1,126 Bookings',
          bookingsRaw: 1126,
          bookingsDetail: '1,065 Fulfilled • 61 No-shows',
          bookingsFulfillment: '94.6% Fulfillment',
          avgWaitMins: '15 Mins',
          avgWaitDetail: 'Fast chair turnaround maintained',
          avgWaitStatus: 'Queue buffer stable',
          recommendationTitle: 'Bridal Season Advance Slot Reservation',
          recommendationIdea: 'Q4 wedding and festive demand expanded average invoice size by 18.2% (₹2,850 avg ticket). Recommended: Secure early December wedding bookings with a 20% advance token to prevent weekend slot hogging.',
          points: [
            { label: 'Oct (M1)', subLabel: 'Festival Intake', revenue: 515000, expenses: 116000, bookings: 344, waitMins: 15, note: 'Diwali rush surge' },
            { label: 'Nov (M2)', subLabel: 'Current Month', revenue: 548000, expenses: 122500, bookings: 364, waitMins: 15, note: 'Post-festive maintenance' },
            { label: 'Dec (M3)', subLabel: 'Bridal Peak (Est)', revenue: 632000, expenses: 139500, bookings: 418, waitMins: 16, isPeak: true, note: 'Wedding season apex' }
          ]
        };

      case 'year':
        return {
          scopeTitle: 'Annual Salon Growth, Profitability & Expansion',
          rangeLabel: 'Fiscal Year (2026 - 2027)',
          scopeSubtitle: '12-month consolidated revenue, annual product consumption, and chair utilization',
          revenue: '₹68,40,000',
          revenueRaw: 6840000,
          servicesRev: '₹54,20,000',
          retailRev: '₹14,20,000',
          revGrowth: '+22.4% YoY Growth',
          expenses: '₹14,90,000',
          expensesRaw: 1490000,
          expenseDetails: 'Chemicals & Supplies: ₹7,95,000 • Facility & Rent: ₹5,55,000 • Maintenance: ₹1,40,000',
          expenseRatio: '21.8% of Gross',
          netProfit: '₹53,50,000',
          netProfitRaw: 5350000,
          marginPct: '78.2%',
          marginBadge: 'Elite Net Margin',
          bookings: '4,490 Bookings',
          bookingsRaw: 4490,
          bookingsDetail: '4,280 Served • 210 Rescheduled',
          bookingsFulfillment: '95.3% Client Retention',
          avgWaitMins: '15.5 Mins',
          avgWaitDetail: 'Target benchmark < 18 mins achieved',
          avgWaitStatus: 'Zero client walk-outs',
          recommendationTitle: 'Annual Capacity & Weekend Expansion Horizon',
          recommendationIdea: 'Annual revenue crossed ₹68.4L with 80% average chair utilization. Weekend demand is saturated at 92%. Recommended: Add 2 auxiliary styling stations or extend Friday-Saturday hours to 10:00 PM to capture ₹9.5L in latent demand.',
          points: [
            { label: 'Apr', subLabel: 'M1', revenue: 480000, expenses: 112000, bookings: 320, waitMins: 14, note: 'Spring salon intake' },
            { label: 'May', subLabel: 'M2', revenue: 510000, expenses: 118000, bookings: 335, waitMins: 15, note: 'Summer hair care rush' },
            { label: 'Jun', subLabel: 'M3', revenue: 460000, expenses: 108000, bookings: 310, waitMins: 14, note: 'Monsoon scalp treatments' },
            { label: 'Jul', subLabel: 'M4', revenue: 490000, expenses: 114000, bookings: 325, waitMins: 14, note: 'Spa treatments & therapies' },
            { label: 'Aug', subLabel: 'M5', revenue: 540000, expenses: 120000, bookings: 355, waitMins: 15, note: 'Festive season kickoff' },
            { label: 'Sep', subLabel: 'M6', revenue: 560000, expenses: 122000, bookings: 370, waitMins: 15, note: 'Pre-wedding bookings' },
            { label: 'Oct', subLabel: 'M7', revenue: 580000, expenses: 125000, bookings: 385, waitMins: 16, note: 'Diwali festive surge' },
            { label: 'Nov', subLabel: 'M8', revenue: 610000, expenses: 129000, bookings: 405, waitMins: 16, note: 'Peak wedding schedules' },
            { label: 'Dec', subLabel: 'M9', revenue: 690000, expenses: 142000, bookings: 460, waitMins: 18, isPeak: true, note: 'Annual bridal peak' },
            { label: 'Jan', subLabel: 'M10', revenue: 550000, expenses: 120000, bookings: 365, waitMins: 15, note: 'New year glowups' },
            { label: 'Feb', subLabel: 'M11', revenue: 570000, expenses: 124000, bookings: 375, waitMins: 15, note: 'Valentine styling packages' },
            { label: 'Mar', subLabel: 'M12', revenue: 600000, expenses: 128000, bookings: 395, waitMins: 16, note: 'Fiscal year close' }
          ]
        };
    }
  }, [timeScope]);

  // Google Profile & Live Review Sync State
  const [isGoogleConfigOpen, setIsGoogleConfigOpen] = useState(false);

  const handleWidgetSubTabNavigate = (tab: string) => {
    if (tab === 'reviews') {
      setIsGoogleConfigOpen(true);
      return;
    }
    onSubTabChange?.(tab);
  };

  useEffect(() => {
    const resolveFallbackDrilldown = (
      widgetId?: string,
      targetSubTab?: string
    ): SalonDrilldownTarget | null => {
      switch (widgetId) {
        case 'salon_unbilled_pending_dues':
          return { tab: 'schedule', statusFilter: 'unbilled', label: 'Unbilled Visits' };
        case 'salon_live_floor_queue':
          return { tab: 'schedule', statusFilter: 'in_chair', label: 'In Chair' };
        case 'salon_avg_waiting_time':
        case 'salon_walkin_waitlist':
          return { tab: 'waitlist', status: 'Waiting', label: 'Waiting Lounge' };
        case 'salon_chair_utilization':
          return { tab: 'schedule', viewMode: 'calendar', calendarScale: 'day', label: 'Live Chair Matrix' };
        case 'salon_total_bookings':
          return { tab: 'schedule', statusFilter: 'all', label: 'Appointments' };
        case 'salon_daily_revenue':
          return { tab: 'invoices', status: 'paid', label: 'Settled Invoices' };
        case 'salon_top_treatments':
          return { tab: 'services', status: 'active', label: 'Active Services' };
        case 'salon_rebook_retention_prompt':
          return { tab: 'clients', segment: 'At-Risk', label: 'At-Risk VIPs' };
        case 'salon_stylist_leaderboard':
          return { tab: 'staff', subTab: 'roster', floorStatus: 'on_duty', label: 'On-Duty Stylists' };
        case 'salon_payroll_statutory_pulse':
          return { tab: 'payroll', status: 'all', label: 'Monthly Payroll' };
        case 'salon_retail_product_depletion':
          return {
            tab: 'inventory',
            subPage: 'catalog',
            stockFilter: 'risk',
            openWatchlist: true,
            label: 'Stock Alerts',
          };
        case 'salon_loyalty_expiries':
        case 'salon_client_packages':
        case 'salon_loyalty_passes':
          return {
            tab: 'loyalty',
            subTab: 'active_packages',
            passStatus: 'expiring_soon',
            label: 'Expiring Passes',
          };
        case 'salon_consultation_alerts':
          return {
            tab: 'forms',
            subTab: 'allergies',
            status: 'flagged',
            label: 'Consent & Allergies',
          };
        default:
          return targetSubTab ? ({ tab: targetSubTab } as SalonDrilldownTarget) : null;
      }
    };

    const handleWidgetDrilldown = (event: Event) => {
      const customEvent = event as CustomEvent<{
        vertical?: string;
        widgetId?: string;
        targetSubTab?: string;
        payload?: SalonDrilldownTarget & { nonce?: number };
      }>;
      const detail = customEvent.detail;
      if (!detail || (detail.vertical && detail.vertical !== 'salon')) return;
      customEvent.preventDefault();

      if (detail.widgetId === 'salon_google_reputation' || detail.targetSubTab === 'reviews') {
        setIsGoogleConfigOpen(true);
        return;
      }

      const resolved = detail.payload?.tab
        ? detail.payload
        : resolveFallbackDrilldown(detail.widgetId, detail.targetSubTab);

      if (!resolved?.tab) return;

      if (resolved.tab === 'inventory' && resolved.openWatchlist) {
        try {
          window.sessionStorage.setItem('tharo_salon_open_inventory_alerts', 'true');
        } catch {}
      }

      setPendingDrilldown({
        ...resolved,
        nonce:
          'nonce' in resolved && typeof resolved.nonce === 'number'
            ? resolved.nonce
            : nextDrilldownNonce(),
      } as SalonDrilldownPayload);
      onSubTabChange?.(resolved.tab);
    };

    window.addEventListener('tharo:widget-drilldown', handleWidgetDrilldown);
    return () => window.removeEventListener('tharo:widget-drilldown', handleWidgetDrilldown);
  }, [onSubTabChange]);
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');
  const [googleReviewUrl, setGoogleReviewUrl] = useState('');
  const [googleBusinessName, setGoogleBusinessName] = useState(tenant?.name || 'Salon Branch');
  const [googleRating, setGoogleRating] = useState('0.0');
  const [googleReviewCount, setGoogleReviewCount] = useState('0');
  const [directReviewsCount, setDirectReviewsCount] = useState('0');
  const [isSyncing, setIsSyncing] = useState(false);
  const [isFetchingGoogle, setIsFetchingGoogle] = useState(false);
  const [syncSuccessMsg, setSyncSuccessMsg] = useState<{ text: string; isError?: boolean } | null>(null);
  const googleAutoFetchTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (googleAutoFetchTimerRef.current !== null) {
        window.clearTimeout(googleAutoFetchTimerRef.current);
      }
    };
  }, []);
  const [fetchedPlaceInfo, setFetchedPlaceInfo] = useState<{
    placeId?: string;
    businessName?: string;
    rating?: number;
    reviewCount?: number;
    directCount?: number;
  } | null>(null);

  // Live Salon Operations Cockpit State (demo seed items gated strictly behind tharo-demo)
  const [stationQueue, setStationQueue] = useState(() =>
    tenant?.slug === 'tharo-demo'
      ? [
          {
            id: 'appt_1',
            clientName: 'Kavita Sundaram',
            clientPhone: '+91 98201 11223',
            service: 'French Balayage & Hair Spa',
            stylist: 'Simran K.',
            station: 'Station 2',
            time: '11:30 AM',
            price: 4500,
            status: 'in_chair',
            isVip: true
          },
          {
            id: 'appt_2',
            clientName: 'Rohan Deshmukh',
            clientPhone: '+91 98192 33445',
            service: 'Beard Sculpt & Charcoal Steam',
            stylist: 'Rahul M.',
            station: 'Station 1',
            time: '12:00 PM',
            price: 850,
            status: 'checked_in',
            isVip: false
          },
          {
            id: 'appt_3',
            clientName: 'Ananya Sharma',
            clientPhone: '+91 98334 55667',
            service: 'Hydra-Oxygen Glow Facial',
            stylist: 'Priya N.',
            station: 'Spa Room 1',
            time: '12:30 PM',
            price: 2800,
            status: 'confirmed',
            isVip: true
          },
          {
            id: 'appt_4',
            clientName: 'Vikram Malhotra',
            clientPhone: '+91 98920 44556',
            service: 'Precision Hair Cut & Style',
            stylist: 'Rahul M.',
            station: 'Station 1',
            time: '10:00 AM',
            price: 650,
            status: 'completed',
            isVip: false
          }
        ]
      : []
  );

  const [stylists] = useState(() =>
    tenant?.slug === 'tharo-demo'
      ? [
          { id: 'sty_1', name: 'Rahul M.', role: 'Senior Stylist', station: 'Station 1', status: 'in_chair', rating: 4.9, completedToday: 4, revenue: '₹3,400' },
          { id: 'sty_2', name: 'Simran K.', role: 'Color Specialist', station: 'Station 2', status: 'in_chair', rating: 4.95, completedToday: 3, revenue: '₹6,800' },
          { id: 'sty_3', name: 'Priya N.', role: 'Skin Aesthetician', station: 'Spa Room 1', status: 'available', rating: 4.9, completedToday: 2, revenue: '₹4,500' },
          { id: 'sty_4', name: 'Arjun P.', role: 'Stylist & Grooming', station: 'Station 3', status: 'available', rating: 4.8, completedToday: 3, revenue: '₹2,100' },
          { id: 'sty_5', name: 'Meera T.', role: 'Keratin & Blowout', station: 'Station 4', status: 'break', rating: 4.85, completedToday: 2, revenue: '₹1,650' }
        ]
      : []
  );

  const [hubActionError, setHubActionError] = useState<string | null>(null);

  const handleUpdateApptStatus = async (id: string, newStatus: string) => {
    const normalizedStatus = newStatus.toLowerCase();
    const prevQueue = stationQueue;
    const prevWidgets = liveSalonWidgets;

    setHubActionError(null);
    setStationQueue(prev => prev.map(item => (item.id === id ? { ...item, status: normalizedStatus } : item)));
    setLiveSalonWidgets(prev => {
      if (!prev?.salon_live_floor_queue) return prev;
      const items = (prev.salon_live_floor_queue.items as Array<Record<string, unknown>> | undefined) || [];
      return {
        ...prev,
        salon_live_floor_queue: {
          ...prev.salon_live_floor_queue,
          items: items.map(it => (it.id === id ? { ...it, status: normalizedStatus } : it)),
        },
      };
    });

    // Persist real Mongo ObjectIds to backend with lowercase canonical statuses
    if (/^[0-9a-fA-F]{24}$/.test(id)) {
      try {
        await apiClient(`/api/salon/appointments/${id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: normalizedStatus }),
        });
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      } catch (err: unknown) {
        setStationQueue(prevQueue);
        setLiveSalonWidgets(prevWidgets);
        setHubActionError(err instanceof Error ? err.message : 'Failed to update appointment status');
      }
    }
  };

  // Active Lobby Walk-ins for real-time seat assignment
  const [activeWaitlist, setActiveWaitlist] = useState<Array<{
    id: string;
    clientName: string;
    clientPhone: string;
    service: string;
    stylist: string;
    waitTime: string;
  }>>([]);

  const handleSeatWaitlistClient = async (item: typeof activeWaitlist[0]) => {
    const prevWaitlist = activeWaitlist;
    const prevWidgets = liveSalonWidgets;
    setHubActionError(null);
    setActiveWaitlist(prev => prev.filter(w => w.id !== item.id));
    setLiveSalonWidgets(prev => {
      if (!prev?.salon_walkin_waitlist) return prev;
      const items = (prev.salon_walkin_waitlist.items as Array<Record<string, unknown>> | undefined) || [];
      const nextItems = items.filter(w => w.id !== item.id);
      return {
        ...prev,
        salon_walkin_waitlist: {
          ...prev.salon_walkin_waitlist,
          items: nextItems,
          currentlyWaiting: nextItems.length,
          formatted: `${nextItems.length} Waiting`,
        },
      };
    });

    if (/^[0-9a-fA-F]{24}$/.test(item.id)) {
      try {
        const apptRes = await apiClient<{ success: boolean; appointment?: { _id: string } }>(
          '/api/salon/appointments',
          {
            method: 'POST',
            body: JSON.stringify({
              clientName: item.clientName,
              clientPhone: item.clientPhone,
              serviceName: item.service,
              stylistName: item.stylist.includes('(') ? item.stylist.split('(')[0].trim() : item.stylist,
              scheduledTime: new Date().toISOString(),
              status: 'in_chair',
              notes: 'Seated from live lobby waitlist',
            }),
          }
        );
        await apiClient(`/api/salon/waitlist/${item.id}/status`, {
          method: 'PUT',
          body: JSON.stringify({
            status: 'Booked',
            bookedAppointmentId: apptRes?.appointment?._id,
          }),
        });
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      } catch (err: unknown) {
        setActiveWaitlist(prevWaitlist);
        setLiveSalonWidgets(prevWidgets);
        setHubActionError(err instanceof Error ? err.message : 'Could not seat waitlist client');
      }
    }
  };

  const [lowStockProducts, setLowStockProducts] = useState<Array<{
    _id: string;
    name: string;
    category: string;
    stockLevel: number;
    lowStockThreshold: number;
    volume?: string;
  }>>([]);

  useEffect(() => {
    const loadDashboardInventoryAlerts = () => {
      apiClient<{
        success: boolean;
        products: Array<{
          _id: string;
          name: string;
          category: string;
          stockLevel: number;
          lowStockThreshold: number;
          volume?: string;
        }>;
      }>('/api/salon/products')
        .then(res => {
          if (res?.products) {
            const low = res.products
              .filter(p => Number(p.stockLevel ?? 0) <= Number(p.lowStockThreshold ?? 5))
              .sort((a, b) => Number(a.stockLevel ?? 0) - Number(b.stockLevel ?? 0));
            setLowStockProducts(low);
          }
        })
        .catch(() => { });
    };
    loadDashboardInventoryAlerts();
    window.addEventListener('salon-inventory-updated', loadDashboardInventoryAlerts);
    return () => window.removeEventListener('salon-inventory-updated', loadDashboardInventoryAlerts);
  }, [tenant?.id]);

  // Load saved Google reputation profile from DB
  useEffect(() => {
    let active = true;
    apiClient<{
      success: boolean;
      reputation?: {
        mapsUrl?: string;
        googleMapsUrl?: string;
        reviewUrl?: string;
        businessName?: string;
        rating?: number;
        reviewCount?: number;
        directCount?: number;
        placeId?: string;
      };
      googleProfile?: {
        mapsUrl?: string;
        googleMapsUrl?: string;
        reviewUrl?: string;
        businessName?: string;
        rating?: number;
        reviewCount?: number;
        directCount?: number;
        placeId?: string;
      };
    }>('/api/salon/reputation')
      .then(res => {
        const gp = res?.reputation || res?.googleProfile;
        if (!active || !gp) return;
        const resolvedUrl = gp.mapsUrl || gp.googleMapsUrl;
        if (resolvedUrl) setGoogleMapsUrl(resolvedUrl);
        if (gp.reviewUrl) setGoogleReviewUrl(gp.reviewUrl);
        setGoogleBusinessName(gp.businessName || tenant?.name || 'Salon Branch');
        setGoogleRating(String(gp.rating ?? 0));
        setGoogleReviewCount(String(gp.reviewCount ?? 0));
        setDirectReviewsCount(String(gp.directCount ?? 0));
        if (gp.placeId) {
          setFetchedPlaceInfo({
            placeId: gp.placeId,
            businessName: gp.businessName,
            rating: gp.rating,
            reviewCount: gp.reviewCount,
            directCount: gp.directCount,
          });
        }
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [tenant?.id, tenant?.name]);

  const handleAutoFetchGoogleData = async (urlOverride?: string) => {
    const targetUrl = (urlOverride || googleMapsUrl).trim();
    if (!targetUrl) return;

    setIsFetchingGoogle(true);
    try {
      const data = await apiClient<{
        success: boolean;
        placeId?: string;
        businessName?: string;
        rating?: number;
        reviewCount?: number;
        directCount?: number;
        googleMapsUrl?: string;
        reviewUrl?: string;
      }>('/api/salon/reputation/resolve-link', {
        method: 'POST',
        body: JSON.stringify({ url: targetUrl })
      });

      if (data && data.success) {
        const resolvedName = data.businessName || tenant?.name || '';
        if (resolvedName) setGoogleBusinessName(resolvedName);
        if (data.rating !== undefined) setGoogleRating(String(data.rating));
        if (data.reviewCount !== undefined) setGoogleReviewCount(String(data.reviewCount));
        if (data.directCount !== undefined) setDirectReviewsCount(String(data.directCount));
        if (data.reviewUrl) setGoogleReviewUrl(data.reviewUrl);
        setFetchedPlaceInfo({
          placeId: data.placeId,
          businessName: resolvedName,
          rating: data.rating,
          reviewCount: data.reviewCount,
          directCount: data.directCount ?? 0
        });
      }
    } catch {
      // Preserve current fields when metadata link could not be unfurled
    } finally {
      setIsFetchingGoogle(false);
    }
  };

  const handleSaveGoogleProfile = async () => {
    setIsSyncing(true);
    try {
      const trimmedMaps = googleMapsUrl.trim();
      const trimmedReview = googleReviewUrl.trim() || trimmedMaps;
      await apiClient('/api/salon/reputation', {
        method: 'PUT',
        body: JSON.stringify({
          mapsUrl: trimmedMaps,
          googleMapsUrl: trimmedMaps,
          reviewUrl: trimmedReview,
          businessName: googleBusinessName.trim() || tenant?.name || 'Salon Branch',
          rating: Number(googleRating) || 0,
          reviewCount: Number(googleReviewCount) || 0,
          directCount: Number(directReviewsCount) || 0,
          placeId: fetchedPlaceInfo?.placeId,
        }),
      });
      if (trimmedReview) setGoogleReviewUrl(trimmedReview);
      setSyncSuccessMsg({ text: 'Google Business Profile saved and synced', isError: false });
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
      setTimeout(() => {
        setSyncSuccessMsg(null);
        setIsGoogleConfigOpen(false);
      }, 1100);
    } catch (err: unknown) {
      setSyncSuccessMsg({
        text: err instanceof Error ? err.message : 'Could not save Google profile',
        isError: true,
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCopyReviewLink = () => {
    const slug = tenant?.slug || tenant?.id || 'salon';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const linkToCopy = googleReviewUrl.trim() || googleMapsUrl.trim() || `${origin}/book/${encodeURIComponent(slug)}`;
    navigator.clipboard?.writeText(linkToCopy);
    setCopiedReviewLink(true);
    setTimeout(() => setCopiedReviewLink(false), 2500);
  };

  const {
    isSuperAdmin,
    isMultiBranch,
    currentBranch,
    selectedPersona,
    staff,
    activeDemoSize,
    salonPersona,
    isExplicitSalonPersona,
    hasSalonFeature,
    openUpgradeModal,
  } = useBranch();
  const { isToolbarCompact: isHubCompact, isPipoOpen } = useAdaptiveWorkspaceLayout('salon-os-workspace');
  const [liveSalonWidgets, setLiveSalonWidgets] = useState<Record<string, Record<string, unknown>> | null>(null);
  const [isTelemetryLoading, setIsTelemetryLoading] = useState<boolean>(true);
  const [authOperator, setAuthOperator] = useState<AuthOperatorProfile | null>(null);
  const [greetingNow, setGreetingNow] = useState<Date>(() => new Date());
  const [usageTick, setUsageTick] = useState(0);
  const [scenarioCycle, setScenarioCycle] = useState<{ key: string; step: number }>({
    key: '',
    step: 0,
  });

  useEffect(() => {
    let active = true;
    const loadOperator = () => {
      apiClient<{ user?: AuthOperatorProfile }>('/api/agents/me')
        .then((res) => {
          if (active && res?.user) {
            setAuthOperator(res.user);
          }
        })
        .catch(() => { });
    };
    loadOperator();
    window.addEventListener('tharo:auth_changed', loadOperator);
    window.addEventListener('tharo:branch_changed', loadOperator);
    return () => {
      active = false;
      window.removeEventListener('tharo:auth_changed', loadOperator);
      window.removeEventListener('tharo:branch_changed', loadOperator);
    };
  }, [tenant?.id]);

  const resolvedIdentity = useMemo(
    () =>
      resolveSalonActorIdentity({
        tenantId: tenant?.id,
        branch: currentBranch,
        selectedPersona,
        staffList: staff,
        authUser: authOperator,
      }),
    [tenant?.id, currentBranch, selectedPersona, staff, authOperator]
  );

  // Maintain 60s live wall-clock updates & strictly isolated per-user/per-branch usage duration while on Dashboard.
  useEffect(() => {
    if (currentSubTab !== 'dashboard') return;
    const storageKey = getIsolatedUsageStorageKey(resolvedIdentity.isolationKey, localTodayIso);

    try {
      const existing = Number(window.localStorage.getItem(storageKey) || '0');
      if (!Number.isFinite(existing) || existing < 1) {
        window.localStorage.setItem(storageKey, '1');
      }
    } catch { }

    const intervalId = window.setInterval(() => {
      setGreetingNow(new Date());
      if (document.visibilityState === 'visible') {
        try {
          const prev = Number(window.localStorage.getItem(storageKey) || '1');
          const next = (Number.isFinite(prev) ? prev : 1) + 1;
          window.localStorage.setItem(storageKey, String(next));
          setUsageTick((t) => t + 1);
        } catch { }
      }
    }, 60_000);

    return () => window.clearInterval(intervalId);
  }, [currentSubTab, resolvedIdentity.isolationKey, localTodayIso]);

  const isolatedUsageMinutes = useMemo(() => {
    void usageTick;
    if (typeof window === 'undefined') return 1;
    try {
      const storageKey = getIsolatedUsageStorageKey(resolvedIdentity.isolationKey, localTodayIso);
      const val = Number(window.localStorage.getItem(storageKey) || '1');
      return Number.isFinite(val) && val > 0 ? val : 1;
    } catch {
      return 1;
    }
  }, [resolvedIdentity.isolationKey, localTodayIso, usageTick]);

  const telemetryCacheKey = useMemo(
    () =>
      buildSalonWidgetsCacheKey({
        tenantId: tenant?.id,
        branchId: currentBranch?.id,
        timeScope,
        selectedDate: effectiveHeaderDate,
        roleId: resolvedIdentity.roleId,
        staffId: resolvedIdentity.staffId,
      }),
    [tenant?.id, currentBranch?.id, timeScope, effectiveHeaderDate, resolvedIdentity.roleId, resolvedIdentity.staffId]
  );

  useEffect(() => {
    let active = true;
    const cached = readCachedSalonWidgets(telemetryCacheKey);
    if (cached) {
      setLiveSalonWidgets(cached);
      setIsTelemetryLoading(false);
    } else {
      setIsTelemetryLoading(true);
    }

    const loadTelemetry = () => {
      const params = new URLSearchParams();
      params.set('timeScope', timeScope);
      if (currentBranch?.id) params.set('branchId', currentBranch.id);
      if (currentBranch?.name) params.set('branchName', currentBranch.name);
      if (effectiveHeaderDate) params.set('selectedDate', effectiveHeaderDate);
      if (resolvedIdentity.roleId) params.set('roleId', resolvedIdentity.roleId);
      if (resolvedIdentity.personaRole) params.set('personaRole', resolvedIdentity.personaRole);
      if (resolvedIdentity.staffId) params.set('staffId', resolvedIdentity.staffId);
      if (resolvedIdentity.fullName) params.set('staffName', resolvedIdentity.fullName);
      if (resolvedIdentity.email) params.set('staffEmail', resolvedIdentity.email);

      apiClient<{ success?: boolean; telemetry?: Record<string, Record<string, unknown>> }>(
        `/api/salon/widgets-telemetry?${params.toString()}`
      )
        .then((res) => {
          if (active && res?.success && res.telemetry) {
            writeCachedSalonWidgets(telemetryCacheKey, res.telemetry);
            setLiveSalonWidgets(res.telemetry);
          }
        })
        .catch(() => { })
        .finally(() => {
          if (active) setIsTelemetryLoading(false);
        });
    };
    loadTelemetry();
    const tenantKey = tenant?.id || tenant?.slug || '';
    if (tenantKey) {
      prefetchSalonCoreData({
        tenantId: tenantKey,
        branchId: currentBranch?.id,
        todayIso: effectiveHeaderDate,
      });
    }
    const handleDataInvalidation = () => {
      invalidateSalonCache();
      loadTelemetry();
    };
    window.addEventListener('salon-data-updated', handleDataInvalidation);
    window.addEventListener('salon-inventory-updated', handleDataInvalidation);
    window.addEventListener('tharo:branch_changed', loadTelemetry);
    window.addEventListener('tharo:auth_changed', loadTelemetry);
    return () => {
      active = false;
      window.removeEventListener('salon-data-updated', handleDataInvalidation);
      window.removeEventListener('salon-inventory-updated', handleDataInvalidation);
      window.removeEventListener('tharo:branch_changed', loadTelemetry);
      window.removeEventListener('tharo:auth_changed', loadTelemetry);
    };
  }, [
    currentSubTab,
    telemetryCacheKey,
    timeScope,
    tenant?.id,
    currentBranch?.id,
    currentBranch?.name,
    effectiveHeaderDate,
    resolvedIdentity.roleId,
    resolvedIdentity.personaRole,
    resolvedIdentity.staffId,
    resolvedIdentity.fullName,
    resolvedIdentity.email,
    activeDemoSize,
  ]);

  const isDemoTenant = tenant?.slug === 'tharo-demo';
  const canAccessSalonReports =
    isSuperAdmin ||
    resolvedIdentity.roleScope === 'super_admin' ||
    resolvedIdentity.roleScope === 'branch_manager' ||
    (isExplicitSalonPersona && salonPersona === 'accountant');

  // Pure live MongoDB telemetry — zero hardcoded demo fallback arrays so no_data renders honest empty charts
  const salonLiveData = useMemo(() => {
    const emptyFloor = {
      formatted: '0 In Chair',
      occupancyLabel: '0% Load',
      unbilledCompletedCount: 0,
      breakdown: { done: 0, inChair: 0, pending: 0, cancelled: 0 },
      items: []
    };
    const emptyWaitlist = {
      formatted: `${activeWaitlist.length} Waiting`,
      currentlyWaiting: activeWaitlist.length,
      fillRatePct: 0,
      standbyValue: 0,
      aging: { safe: 0, watch: 0, risk: 0 },
      items: activeWaitlist
    };
    const fallbackStock = {
      lowStockCount: lowStockProducts.length,
      outOfStockCount: lowStockProducts.filter((item) => item.stockLevel <= 0).length,
      backbarLowCount: lowStockProducts.filter((item) => item.category === 'Professional_Supply').length,
      retailLowCount: lowStockProducts.filter((item) => item.category !== 'Professional_Supply').length,
      expiringSoonCount: 0,
      expiredCount: 0,
      overduePoCount: 0,
      openAuditCount: 0,
      auditVarianceUnits: 0,
      healthyCount: 0,
      totalProducts: lowStockProducts.length,
      formatted: lowStockProducts.length > 0 ? `${lowStockProducts.length} Low` : '0 SKUs',
      expiringItems: [],
      overduePos: [],
      items: lowStockProducts.map((item) => ({
        name: item.name,
        category: item.category === 'Professional_Supply' ? 'Backbar Supply' : 'Retail Product',
        inStock: item.stockLevel,
        threshold: item.lowStockThreshold || 5,
        status: item.stockLevel === 0 ? 'Out of Stock' : undefined
      }))
    };

    const backendStock = liveSalonWidgets?.salon_retail_product_depletion as
      | Record<string, unknown>
      | undefined;

    return {
      ...(liveSalonWidgets || {}),
      salon_unbilled_pending_dues: liveSalonWidgets?.salon_unbilled_pending_dues || {
        formatted: '₹0',
        totalAtRiskAmount: 0,
        unbilledCount: 0,
        unbilledAmount: 0,
        pendingInvoiceCount: 0,
        pendingInvoiceAmount: 0,
        items: []
      },
      salon_total_bookings: liveSalonWidgets?.salon_total_bookings || {
        total: 0,
        formatted: '0',
        onTimeRate: '0% fulfilled',
        conversionPct: 0,
        whatsappConfirmedCount: 0,
        onlineBookedCount: 0,
        unbilledCompletedCount: 0,
        lostCancelValue: 0,
        cancelledCount: 0,
        noShowCount: 0,
        breakdown: { done: 0, inChair: 0, pending: 0, cancelled: 0 },
        funnelStages: [],
        dailyIntensity: [],
        points: []
      },
      salon_avg_waiting_time: liveSalonWidgets?.salon_avg_waiting_time || {
        avgMinutes: 0,
        formatted: '0m',
        currentlyWaiting: activeWaitlist.length,
        slaBreachCount: 0,
        seatingTarget: '15m SLA',
        peakSlotLabel: 'None',
        vsPrevDelta: '0',
        dotBuckets: [],
        percentage: 0
      },
      salon_gross_earnings: liveSalonWidgets?.salon_gross_earnings || {
        amount: 0,
        formatted: '₹0',
        serviceAmount: 0,
        retailAmount: 0,
        packageAmount: 0,
        pendingDuesAmount: 0,
        pendingDuesCount: 0,
        avgTicket: 0,
        growthPct: 0,
        change: '0 bills',
        percentage: 0,
        points: []
      },
      salon_operating_expenses: liveSalonWidgets?.salon_operating_expenses || {
        amount: 0,
        formatted: '₹0',
        percentOfGross: '0%',
        backbarBurnPct: 0,
        pendingExpensesAmount: 0,
        pendingExpensesCount: 0,
        expenseGrowthPct: 0,
        categories: [],
        percentage: 0,
        points: []
      },
      salon_net_profit: liveSalonWidgets?.salon_net_profit || {
        amount: 0,
        formatted: '₹0',
        isDeficit: false,
        expenseCoverPct: 0,
        healthScore: 0,
        margin: '0% margin',
        marginNum: 0,
        rating: '0% margin',
        totalLeakage: 0,
        leakagePct: 0,
        leakageItems: [],
        percentage: 0,
        points: []
      },
      salon_live_floor_queue: liveSalonWidgets?.salon_live_floor_queue || emptyFloor,
      salon_walkin_waitlist: liveSalonWidgets?.salon_walkin_waitlist || emptyWaitlist,
      salon_stylist_leaderboard: liveSalonWidgets?.salon_stylist_leaderboard || {
        formatted: '0 Active',
        activeCount: 0,
        totalCommissionsDue: 0,
        stylists: []
      },
      salon_retail_product_depletion:
        backendStock && (Array.isArray(backendStock.items) || typeof backendStock.lowStockCount === 'number')
          ? backendStock
          : fallbackStock,
      salon_revenue_expense_trend: liveSalonWidgets?.salon_revenue_expense_trend || {
        formatted: '0%',
        netMargin: '0%',
        totalBilled: 0,
        totalCollected: 0,
        netProfit: 0,
        peakLabel: 'No revenue yet',
        points: []
      },
      salon_google_reputation: (liveSalonWidgets?.salon_google_reputation as Record<string, unknown> | undefined) || {
        formatted: `${googleRating}`,
        rating: googleRating,
        reviewCount: Number(googleReviewCount) || 0,
        directFiveStar: Number(directReviewsCount) || 0,
        interceptedCount: '0',
        invitesSent: '0',
        starDistribution: []
      }
    };
  }, [
    liveSalonWidgets,
    activeWaitlist,
    lowStockProducts,
    googleRating,
    googleReviewCount,
    directReviewsCount
  ]);

  const resolvedGreetingBenchmarks = useMemo<SalonGreetingBenchmarksPayload>(() => {
    const apiBenchmarks = liveSalonWidgets?.salon_greeting_benchmarks as
      | SalonGreetingBenchmarksPayload
      | undefined;
    if (apiBenchmarks && apiBenchmarks.roleScope === resolvedIdentity.roleScope) {
      return apiBenchmarks;
    }

    const totalStations = Number(currentBranch?.stationsCount ?? currentBranch?.unitsCount ?? 6) || 6;
    const doneCount = stationQueue.filter((q) => q.status === 'completed').length;
    const inChairCount = stationQueue.filter((q) => q.status === 'in_chair').length;
    const pendingCount = stationQueue.filter(
      (q) => q.status === 'checked_in' || q.status === 'confirmed'
    ).length;

    return buildFallbackGreetingBenchmarks({
      identity: resolvedIdentity,
      timeScope,
      allowDemoFallback: isDemoTenant && activeDemoSize !== 'no_data' && !liveSalonWidgets,
      totalStations,
      lowStockCount: lowStockProducts.length,
      bookingsTotal: currentScopeData.bookingsRaw,
      doneCount,
      inChairCount,
      pendingCount,
      waitlistCount: activeWaitlist.length,
      avgWaitMins: parseInt(currentScopeData.avgWaitMins, 10) || 0,
      activeStylistsCount: stylists.length,
      grossAmount: currentScopeData.revenueRaw,
      expensesAmount: currentScopeData.expensesRaw,
      workedMinutesToday: isolatedUsageMinutes,
    });
  }, [
    liveSalonWidgets,
    resolvedIdentity,
    currentBranch?.stationsCount,
    currentBranch?.unitsCount,
    stationQueue,
    timeScope,
    isDemoTenant,
    activeDemoSize,
    lowStockProducts.length,
    currentScopeData.bookingsRaw,
    currentScopeData.avgWaitMins,
    currentScopeData.revenueRaw,
    currentScopeData.expensesRaw,
    activeWaitlist.length,
    stylists.length,
    isolatedUsageMinutes,
  ]);

  const currentClockPhase = useMemo(
    () =>
      computeSalonClockPhase({
        now: greetingNow,
        shiftEnd: resolvedGreetingBenchmarks.personContext.shiftEnd,
        completedCount: resolvedGreetingBenchmarks.today.completedCount,
        remainingCount: resolvedGreetingBenchmarks.today.remainingCount,
        inChairCount: resolvedGreetingBenchmarks.today.inChairCount,
      }),
    [
      greetingNow,
      resolvedGreetingBenchmarks.personContext.shiftEnd,
      resolvedGreetingBenchmarks.today.completedCount,
      resolvedGreetingBenchmarks.today.remainingCount,
      resolvedGreetingBenchmarks.today.inChairCount,
    ]
  );

  // Persist first-seen arrival timestamp per isolated user & time phase so "Good morning/afternoon/evening" stays for 30 minutes.
  useEffect(() => {
    if (currentSubTab !== 'dashboard') return;
    const phaseKey = getPhaseArrivalStorageKey(
      resolvedIdentity.isolationKey,
      localTodayIso,
      currentClockPhase
    );
    try {
      const existing = Number(window.localStorage.getItem(phaseKey) || '0');
      if (!Number.isFinite(existing) || existing <= 0) {
        window.localStorage.setItem(phaseKey, String(Date.now()));
      }
    } catch { }
  }, [currentSubTab, resolvedIdentity.isolationKey, localTodayIso, currentClockPhase]);

  const phaseElapsedMs = useMemo(() => {
    void usageTick;
    if (typeof window === 'undefined') return 0;
    try {
      const phaseKey = getPhaseArrivalStorageKey(
        resolvedIdentity.isolationKey,
        localTodayIso,
        currentClockPhase
      );
      const startedAt = Number(window.localStorage.getItem(phaseKey) || '0');
      if (!Number.isFinite(startedAt) || startedAt <= 0) return 0;
      return Math.max(0, greetingNow.getTime() - startedAt);
    } catch {
      return 0;
    }
  }, [resolvedIdentity.isolationKey, localTodayIso, currentClockPhase, greetingNow, usageTick]);

  const greetingSequence = useMemo(
    () =>
      buildSalonGreetingSequence({
        now: greetingNow,
        identity: resolvedIdentity,
        benchmarks: resolvedGreetingBenchmarks,
        timeScope,
        selectedDate: effectiveHeaderDate,
        localTodayIso,
        localUsageMinutes: isolatedUsageMinutes,
        phaseElapsedMs,
      }),
    [
      greetingNow,
      resolvedIdentity,
      resolvedGreetingBenchmarks,
      timeScope,
      effectiveHeaderDate,
      localTodayIso,
      isolatedUsageMinutes,
      phaseElapsedMs,
    ]
  );

  const greetingCycleKey = `${resolvedIdentity.isolationKey}::${timeScope}::${effectiveHeaderDate}::${greetingSequence.phase}::${greetingSequence.isGreetingWindowActive}`;
  const activeScenarioStep =
    scenarioCycle.key === greetingCycleKey && greetingSequence.slides.length > 0
      ? scenarioCycle.step % greetingSequence.slides.length
      : 0;

  // Smoothly cycle across the active phase's greeting & task slides every 16 seconds.
  useEffect(() => {
    if (currentSubTab !== 'dashboard') return;
    if (greetingSequence.slides.length <= 1) return;

    const totalSlides = greetingSequence.slides.length;
    const timerId = window.setTimeout(() => {
      setScenarioCycle((prev) => {
        const currentStep = prev.key === greetingCycleKey ? prev.step : 0;
        return { key: greetingCycleKey, step: (currentStep + 1) % totalSlides };
      });
    }, 16_000);

    return () => window.clearTimeout(timerId);
  }, [
    currentSubTab,
    greetingCycleKey,
    activeScenarioStep,
    greetingSequence.slides.length,
  ]);

  const activeGreetingSlide =
    greetingSequence.slides[activeScenarioStep] || greetingSequence.slides[0];

  // Measure floating Dashboard matte-glass header height so the scroll canvas starts cleanly below it at y=0
  const dashboardHeaderRef = useRef<HTMLElement>(null);
  const [dashboardHeaderHeight, setDashboardHeaderHeight] = useState<number>(84);

  useEffect(() => {
    if (currentSubTab !== 'dashboard') return;
    const headerEl = dashboardHeaderRef.current;
    if (!headerEl) return;
    const syncHeight = () => {
      const nextHeight = Math.ceil(headerEl.getBoundingClientRect().height);
      if (nextHeight > 0) setDashboardHeaderHeight(nextHeight);
    };
    syncHeight();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(syncHeight);
    observer.observe(headerEl);
    return () => observer.disconnect();
  }, [currentSubTab, isPipoOpen, activeGreetingSlide.id]);

  const widgetHandlers = useMemo(
    () => ({
      onNavigateSubTab: handleWidgetSubTabNavigate,
      onUpdateSalonApptStatus: handleUpdateApptStatus,
      onSeatSalonWaitlist: handleSeatWaitlistClient,
      onOpenGoogleConfig: () => setIsGoogleConfigOpen((prev) => !prev),
      onCopyReviewLink: handleCopyReviewLink,
      copiedReviewLink,
    }),
    [
      handleWidgetSubTabNavigate,
      handleUpdateApptStatus,
      handleSeatWaitlistClient,
      handleCopyReviewLink,
      copiedReviewLink,
    ]
  );

  return (
    <div
      data-tahoe-tooltip-scope="true"
      className="relative flex-1 flex flex-col h-full min-w-0 overflow-hidden salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans"
    >
      <TahoeDelegatedTooltips />
      {/* ── UNIFIED SALON ACTION HEADER BAR (Floating Sequoia Matte Vibrancy Overlay on Dashboard; Classic Header on Sub-Modules) ── */}
      <header
        ref={dashboardHeaderRef}
        className={
          currentSubTab === 'dashboard'
            ? 'absolute top-0 left-0 right-0 z-[35] px-3 sm:px-6 py-3 sm:py-3.5 salon-tahoe-header flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3 min-w-0 shrink-0'
            : 'px-3 sm:px-6 py-2.5 bg-transparent flex flex-wrap md:flex-nowrap items-center justify-between gap-2 sm:gap-3 min-w-0 shrink-0'
        }
      >
        {/* Left: Greeting Hero on Dashboard, Active Module Identity on Sub-Modules */}
        <div className="min-w-0 flex-1 py-0.5">
          {currentSubTab === 'dashboard' ? (
            <div className="min-w-0 max-w-2xl">
              <MotionConfig reducedMotion="user">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={activeGreetingSlide.id}
                    initial={isHubCompact ? { opacity: 0, y: 6 } : { opacity: 0, y: 8, filter: 'blur(4px)' }}
                    animate={isHubCompact ? { opacity: 1, y: 0 } : { opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={isHubCompact ? { opacity: 0, y: -4 } : { opacity: 0, y: -6, filter: 'blur(4px)' }}
                    transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <h1
                      className={`${salonGreetingDisplayFont.className} text-[20px] sm:text-[26px] font-semibold text-slate-900 dark:text-white leading-[1.2]`}
                    >
                      {activeGreetingSlide.headline}
                    </h1>
                    <motion.p
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.32, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
                      className={`${salonGreetingBodyFont.className} text-[13.5px] sm:text-[15px] font-medium text-slate-500 dark:text-zinc-400 mt-1 leading-snug line-clamp-2 sm:line-clamp-none mobile-landscape-hide`}
                    >
                      {activeGreetingSlide.subtitle}
                    </motion.p>
                  </motion.div>
                </AnimatePresence>
              </MotionConfig>
            </div>
          ) : (
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-semibold sm:font-bold tracking-tight text-slate-900 dark:text-white leading-tight truncate">
                {currentSubTab === 'services' && 'Treatment Menu & Catalog'}
                {currentSubTab === 'clients' && 'Client CRM & Dossier'}
                {currentSubTab === 'schedule' && (
                  <>
                    <span className="md:hidden">Stylist Schedule</span>
                    <span className="hidden md:inline">Stylist Schedule & Appointments</span>
                  </>
                )}
                {currentSubTab === 'staff' && 'Staff Roster, Shifts & Attendance'}
                {currentSubTab === 'payroll' && 'Payroll, Commissions & Payslips'}
                {currentSubTab === 'pos' && 'Point of Sale (POS)'}
                {currentSubTab === 'invoices' && 'Invoices & GST Billing'}
                {currentSubTab === 'expenses' && 'Operating Expenses'}
                {currentSubTab === 'waitlist' && 'Client Waitlist & Fast Call'}
                {currentSubTab === 'loyalty' && 'Loyalty Points & Passes'}
                {currentSubTab === 'reviews' && 'Reputation & Reviews'}
                {currentSubTab === 'forms' && 'Consultation & Consent'}
                {currentSubTab === 'inventory' && 'Inventory & Stock'}
              </h1>
              {SALON_MODULE_DESCRIPTIONS[currentSubTab] && (
                <p className="hidden sm:block mobile-landscape-hide text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
                  {SALON_MODULE_DESCRIPTIONS[currentSubTab]}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Right: Date Stepper, Dashboard Time Horizon Switcher & Sub-Module Widgets Toggle */}
        <div
          className={
            currentSubTab === 'dashboard'
              ? 'flex items-center flex-wrap gap-1.5 sm:gap-2 shrink-0'
              : 'contents md:flex md:items-center md:gap-2 shrink-0'
          }
        >
          {currentSubTab === 'dashboard' && (
            <SalonSegmentedControl
              layoutId="salon-hub-time-scope"
              ariaLabel="Dashboard time horizon"
              compact={isHubCompact}
              className="shrink-0 max-w-full overflow-x-auto scrollbar-none"
              buttonClassName="px-3"
              value={timeScope}
              onChange={setTimeScope}
              options={[
                { value: 'day', label: 'Day' },
                { value: 'week', label: 'Week' },
                { value: 'month', label: 'Month' },
                { value: 'quarter', label: 'Quarter' },
                { value: 'year', label: 'Year' },
              ]}
            />
          )}

          {/* Unified Header Date Stepper + Picker (strictly on Dashboard & Schedule where header date drives view data) */}
          {['dashboard', 'schedule'].includes(currentSubTab) && (
          <div
            className={
              currentSubTab === 'schedule'
                ? 'order-3 w-full md:order-none md:w-auto flex items-center gap-1.5'
                : 'flex items-center gap-1.5'
            }
          >
            <div className="flex items-center gap-2 lg:gap-0.5 px-1.5 lg:px-1 py-1 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200">
              <button
                type="button"
                onClick={() => handleShiftHeaderDate('prev')}
                title={
                  currentSubTab === 'schedule' && scheduleScale === 'month'
                    ? 'Previous Month'
                    : currentSubTab === 'schedule' && scheduleScale === 'week'
                      ? 'Previous Week'
                      : 'Previous Day'
                }
                aria-label="Previous date"
                className="tahoe-touch-target relative w-6 h-6 flex items-center justify-center rounded-lg text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <SalonDatePicker
                value={effectiveHeaderDate}
                max={isHeaderFutureAllowed ? undefined : localTodayIso}
                allowClear={false}
                onChange={e => updateHeaderDate(e.target.value)}
                showIcon={false}
                align="center"
                aria-label="Selected date"
                leadingIcon={
                  <CalendarDays className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 hidden sm:block pointer-events-none" />
                }
                className="px-1.5 py-0.5 rounded-lg hover:bg-slate-50 dark:hover:bg-white/[0.06] bg-transparent text-xs font-semibold tabular-nums text-slate-800 dark:text-zinc-100 transition cursor-pointer"
              />

              <button
                type="button"
                disabled={isNextHeaderDateDisabled}
                onClick={() => handleShiftHeaderDate('next')}
                title={
                  isNextHeaderDateDisabled
                    ? 'Future dates are only available on Schedule'
                    : currentSubTab === 'schedule' && scheduleScale === 'month'
                      ? 'Next Month'
                      : currentSubTab === 'schedule' && scheduleScale === 'week'
                        ? 'Next Week'
                        : 'Next Day'
                }
                aria-label="Next date"
                className="tahoe-touch-target relative w-6 h-6 flex items-center justify-center rounded-lg text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent transition cursor-pointer shrink-0"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          )}

          {/* Dashboard Period Report CTA (Super Admins & Managers only; exclusively on Dashboard Week/Month/Quarter/Year; omitted on Day) */}
          {currentSubTab === 'dashboard' && timeScope !== 'day' && canAccessSalonReports && (
            <button
              type="button"
              onClick={() => {
                if (!hasSalonFeature('periodReportsPdf')) {
                  openUpgradeModal('Period Financial Reports & PDF Exports require Salon Pro or higher.');
                  return;
                }
                setIsReportModalOpen(true);
              }}
              data-tahoe-tooltip={
                timeScope === 'week'
                  ? 'Download Weekly Report'
                  : timeScope === 'month'
                    ? 'Download Monthly Report'
                    : timeScope === 'quarter'
                      ? 'Download Quarterly Report'
                      : 'Download Annual Report'
              }
              aria-label="Open Period Report"
              className="tahoe-touch-target relative h-8 px-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0"
            >
              <FileDown className="w-3.5 h-3.5 shrink-0" />
              {!isPipoOpen && (
                <span className="hidden md:inline whitespace-nowrap">
                  {timeScope === 'week'
                    ? 'Weekly Report'
                    : timeScope === 'month'
                      ? 'Monthly Report'
                      : timeScope === 'quarter'
                        ? 'Quarterly Report'
                        : 'Annual Report'}
                </span>
              )}
            </button>
          )}

          {/* Contextual Action (Widgets Toggle when on sub-modules) */}
          {currentSubTab !== 'dashboard' && (() => {
            const tabHasKpiWidgets = [
              'services',
              'clients',
              'schedule',
              'staff',
              'payroll',
              'pos',
              'invoices',
              'inventory',
              'expenses',
              'waitlist',
              'loyalty',
              'forms',
            ].includes(currentSubTab);
            const widgetTooltipLabel = !tabHasKpiWidgets
              ? 'No summary widgets on this view'
              : showKpiWidgets
                ? 'Hide Widgets'
                : 'Show Widgets';
            return (
              <button
                type="button"
                disabled={!tabHasKpiWidgets}
                aria-disabled={!tabHasKpiWidgets || undefined}
                onClick={() => {
                  if (tabHasKpiWidgets) toggleKpiWidgets();
                }}
                aria-pressed={tabHasKpiWidgets ? showKpiWidgets : undefined}
                data-tahoe-tooltip={widgetTooltipLabel}
                title={widgetTooltipLabel}
                aria-label={widgetTooltipLabel}
                className={`tahoe-touch-target relative px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shrink-0 ${!tabHasKpiWidgets
                  ? 'border border-slate-200/75 dark:border-white/[0.06] bg-slate-100/75 dark:bg-white/[0.03] text-slate-400 dark:text-zinc-500 opacity-50 cursor-not-allowed'
                  : showKpiWidgets
                    ? 'salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 cursor-pointer'
                    : 'salon-tahoe-control-pill ring-1 ring-slate-900/12 dark:ring-white/20 text-slate-900 dark:text-white cursor-pointer'
                  }`}
              >
                <LayoutGrid
                  className={`w-3.5 h-3.5 shrink-0 ${!tabHasKpiWidgets
                    ? 'text-slate-400 dark:text-zinc-500'
                    : showKpiWidgets
                      ? 'text-slate-600 dark:text-slate-300'
                      : 'text-teal-600 dark:text-teal-400'
                    }`}
                />
                {!isPipoOpen && (
                  <span className="hidden md:inline whitespace-nowrap">
                    {!tabHasKpiWidgets || showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
                  </span>
                )}
                {tabHasKpiWidgets && showKpiWidgets ? (
                  <ChevronUp className="w-3.5 h-3.5 shrink-0 opacity-75" />
                ) : (
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 ${tabHasKpiWidgets ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400 dark:text-zinc-500'
                      }`}
                  />
                )}
              </button>
            );
          })()}
        </div>
      </header>

      {/* ── SALON WORKSPACE ROOT + SCROLLABLE BODY (Matches #dental-os-workspace for floating inspectors) ── */}
      <div
        id="salon-os-workspace"
        className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden"
      >
        <div
          className={
            currentSubTab !== 'dashboard'
              ? 'flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden lg:overflow-hidden lg:flex lg:flex-col px-3 sm:px-5 pt-2.5 sm:pt-3 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-4 space-y-3 lg:space-y-0 scrollbar-none'
              : 'flex-1 overflow-y-auto overflow-x-hidden min-w-0 px-3 sm:px-5 pb-[calc(6.25rem+env(safe-area-inset-bottom))] lg:pb-5 space-y-3 scrollbar-none'
          }
          style={
            currentSubTab === 'dashboard'
              ? { paddingTop: `${dashboardHeaderHeight + 16}px` }
              : undefined
          }
        >
          {/* Subtab: Dashboard */}
          {currentSubTab === 'dashboard' && (
            <div className="flex items-start min-w-0">
              <div className="flex-1 min-w-0 space-y-4 animate-in fade-in duration-200">
                {/* ── SIGNATURE 4-CARD TACTILE FINTECH BENTO HERO COMMAND CLUSTER ── */}
                <SalonDashboardHero
                  liveData={salonLiveData}
                  handlers={widgetHandlers}
                  isSuperAdmin={isSuperAdmin}
                  timeScope={timeScope}
                  isDarkMode={isDarkMode}
                  isLoading={isTelemetryLoading}
                />

                {/* ── MODULAR SUPPORTING OPERATIONAL WIDGET GRID (S/M/L/XL, STACKS & GALLERY) ── */}
                <DashboardWidgetGrid
                  vertical="salon"
                  isSuperAdmin={isSuperAdmin}
                  branchId={currentBranch?.id}
                  isMultiBranch={isMultiBranch}
                  timeScope={timeScope}
                  isDarkMode={isDarkMode}
                  liveData={salonLiveData}
                  handlers={widgetHandlers}
                />
              </div>

              {/* ── GOOGLE MAPS LINK & LIVE STATS INSPECTOR / MOBILE SHEET ── */}
              <SalonSplitInspector
                isOpen={isGoogleConfigOpen}
                panelKey="google-business-config"
                onClose={() => setIsGoogleConfigOpen(false)}
                surface="glass"
                ariaLabel="Connect Google Business Profile"
              >
                <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
                  {/* Modal Header */}
                  <div className="p-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/80 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <Globe className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Connect Google Business Profile
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Add your Google Maps link to view live reviews & stats on the dashboard
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsGoogleConfigOpen(false)}
                      aria-label="Close Google Business Profile"
                      className="tahoe-touch-target relative w-9 h-9 lg:w-7 lg:h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Modal Body */}
                  <div className="p-4 space-y-4 overflow-y-auto overscroll-contain scrollbar-none flex-1">
                    {hubActionError && (
                      <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                          <span className="truncate">{hubActionError}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setHubActionError(null)}
                          className="text-rose-500 hover:text-rose-700 cursor-pointer shrink-0"
                          aria-label="Dismiss error"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    {syncSuccessMsg && (
                      <div
                        className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 animate-in fade-in ${
                          syncSuccessMsg.isError
                            ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                            : 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                        }`}
                      >
                        {syncSuccessMsg.isError ? (
                          <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                        ) : (
                          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                        <span>{syncSuccessMsg.text}</span>
                      </div>
                    )}

                    {/* Google Maps Link Input & Live Auto-Fetch Action */}
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Link2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                          <span>Google Business Link or Shortlink</span>
                        </span>
                        <span className="text-[10px] text-teal-600 dark:text-teal-400 font-semibold">
                          Auto-Detects Reviews
                        </span>
                      </label>
                      <div className="flex flex-wrap sm:flex-nowrap gap-2">
                        <input
                          type="url"
                          value={googleMapsUrl}
                          onChange={(e) => {
                            const val = e.target.value;
                            setGoogleMapsUrl(val);
                            if (syncSuccessMsg?.isError) setSyncSuccessMsg(null);
                            if (googleAutoFetchTimerRef.current !== null) {
                              window.clearTimeout(googleAutoFetchTimerRef.current);
                              googleAutoFetchTimerRef.current = null;
                            }
                            if (val.trim().length > 15) {
                              googleAutoFetchTimerRef.current = window.setTimeout(() => {
                                void handleAutoFetchGoogleData(val);
                              }, 500);
                            }
                          }}
                          placeholder="Paste link here (e.g. https://maps.app.goo.gl/... or https://g.page/r/...)"
                          className="flex-1 min-w-0 min-h-[44px] lg:min-h-0 px-3 py-2 text-base lg:text-xs rounded-xl bg-slate-50 dark:bg-[#181920] border border-slate-200 dark:border-white/[0.09] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-400"
                        />
                        <button
                          type="button"
                          onClick={() => handleAutoFetchGoogleData()}
                          disabled={isFetchingGoogle || !googleMapsUrl.trim()}
                          className="min-h-[44px] sm:min-h-0 px-3 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white transition flex items-center gap-1.5 shrink-0 shadow-2xs cursor-pointer disabled:opacity-40"
                        >
                          {isFetchingGoogle ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              <span>Fetching...</span>
                            </>
                          ) : (
                            <>
                              <Globe className="w-3.5 h-3.5" />
                              <span>Auto-Fetch</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Supports <code>maps.app.goo.gl</code>, <code>g.page/r/...</code>, or <code>share.google</code> links.
                      </p>
                    </div>

                    {/* Direct Customer Review Link (used in post-visit WhatsApp messages) */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                        Direct Google Review Link
                      </label>
                      <input
                        type="url"
                        value={googleReviewUrl}
                        onChange={(e) => setGoogleReviewUrl(e.target.value)}
                        placeholder="https://g.page/r/your-salon/review or https://search.google.com/local/writereview?placeid=..."
                        className="w-full min-h-[44px] lg:min-h-0 px-3 py-2 text-base lg:text-xs rounded-xl bg-slate-50 dark:bg-[#181920] border border-slate-200 dark:border-white/[0.09] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-400"
                      />
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Automatically included in completed-visit Thank You &amp; Review WhatsApp messages.
                      </p>
                    </div>

                    {/* Automatic Live Detection Card */}
                    {(fetchedPlaceInfo || isFetchingGoogle || googleBusinessName) && (
                      <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/80 space-y-2.5 animate-in fade-in duration-200">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            <span className="text-xs font-bold text-emerald-900 dark:text-emerald-100">
                              Live Google Business Profile
                            </span>
                          </div>
                          {fetchedPlaceInfo?.placeId && (
                            <span className="text-[10px] tabular-nums text-emerald-700 dark:text-emerald-300 bg-white/80 dark:bg-black/40 px-2 py-0.5 rounded-md border border-emerald-300 dark:border-emerald-800">
                              {fetchedPlaceInfo.placeId}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-center">
                          <div className="p-2 rounded-lg bg-white/80 dark:bg-[#181920]/85 border border-emerald-200/60 dark:border-emerald-800/60">
                            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                              Business
                            </div>
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">
                              {googleBusinessName}
                            </div>
                          </div>

                          <div className="p-2 rounded-lg bg-white/80 dark:bg-[#181920]/85 border border-emerald-200/60 dark:border-emerald-800/60">
                            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                              Live Rating
                            </div>
                            <div className="text-xs font-black text-amber-500 flex items-center justify-center gap-0.5 mt-0.5">
                              <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                              <span>{googleRating}</span>
                            </div>
                          </div>

                          <div className="p-2 rounded-lg bg-white/80 dark:bg-[#181920]/85 border border-emerald-200/60 dark:border-emerald-800/60">
                            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                              Total Reviews
                            </div>
                            <div className="text-xs font-black tabular-nums text-emerald-700 dark:text-emerald-300 mt-0.5">
                              {googleReviewCount} Reviews
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Modal Footer */}
                  <div className="p-4 lg:p-4 pb-3 lg:pb-4 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-end gap-2 bg-slate-50/50 dark:bg-white/[0.04] shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsGoogleConfigOpen(false)}
                      className="min-h-[44px] lg:min-h-0 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveGoogleProfile}
                      disabled={isSyncing}
                      className="min-h-[44px] lg:min-h-0 px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white transition flex items-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-50"
                    >
                      {isSyncing ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Syncing...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Save & Sync Dashboard</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </SalonSplitInspector>
            </div>
          )}

          {/* Subtab: Services (Module 1) */}
          {currentSubTab === 'services' && (
            <SalonServicesView
              key={`services-${currentBranch?.id || 'main'}`}
              tenant={tenant}
              isDarkMode={isDarkMode}
              showKpiWidgets={showKpiWidgets}
              drilldown={pendingDrilldown?.tab === 'services' ? pendingDrilldown : null}
              onConsumeDrilldown={() =>
                setPendingDrilldown((prev) => (prev?.tab === 'services' ? null : prev))
              }
              onNavigateToSchedule={() => onSubTabChange?.('schedule')}
              onNavigateToChats={onNavigateToChats}
              onNavigateToInventory={() => onSubTabChange?.('inventory')}
            />
          )}

          {/* Subtab: Clients CRM (Module 2) */}
          {currentSubTab === 'clients' && (
            <SalonClientsView
              key={`clients-${currentBranch?.id || 'main'}`}
              tenant={tenant}
              isDarkMode={isDarkMode}
              showKpiWidgets={showKpiWidgets}
              drilldown={pendingDrilldown?.tab === 'clients' ? pendingDrilldown : null}
              onConsumeDrilldown={() =>
                setPendingDrilldown((prev) => (prev?.tab === 'clients' ? null : prev))
              }
              onNavigateToChats={onNavigateToChats}
              onNavigateToSchedule={(client) => {
                if (client) setSchedulePrefillClient(client);
                onSubTabChange?.('schedule');
              }}
            />
          )}

          {/* Subtab: Schedule & Stylist Stations (Module 3) */}
          {currentSubTab === 'schedule' && (
            <SalonScheduleView
              key={`schedule-${currentBranch?.id || 'main'}`}
              tenant={tenant}
              isDarkMode={isDarkMode}
              showKpiWidgets={showKpiWidgets}
              selectedDate={selectedDate}
              onDateChange={setSelectedDate}
              calendarScale={scheduleScale}
              onCalendarScaleChange={setScheduleScale}
              prefillClient={schedulePrefillClient}
              onConsumePrefillClient={() => setSchedulePrefillClient(null)}
              drilldown={pendingDrilldown?.tab === 'schedule' ? pendingDrilldown : null}
              onConsumeDrilldown={() =>
                setPendingDrilldown((prev) => (prev?.tab === 'schedule' ? null : prev))
              }
              onNavigateToChats={onNavigateToChats}
              onOpenAppointmentInPOS={(appt) => {
                try {
                  sessionStorage.setItem('tharo_salon_pos_prefill_appointment', JSON.stringify(appt));
                } catch {}
                onSubTabChange?.('pos');
              }}
            />
          )}

          {/* Subtab: Staff & Shifts (Module 4) */}
          {currentSubTab === 'staff' && (
            <SalonStaffView
              key={`staff-${currentBranch?.id || 'main'}`}
              tenant={tenant}
              isDarkMode={isDarkMode}
              showKpiWidgets={showKpiWidgets}
              drilldown={pendingDrilldown?.tab === 'staff' ? pendingDrilldown : null}
              onConsumeDrilldown={() =>
                setPendingDrilldown((prev) => (prev?.tab === 'staff' ? null : prev))
              }
              onNavigateToPayroll={(staff) => {
                setPayrollInitialStaffFilter(
                  staff ? { staffId: staff._id, staffName: staff.name } : null
                );
                onSubTabChange?.('payroll');
              }}
            />
          )}

          {/* Subtab: Payroll & Commissions (Dedicated Operation) */}
          {currentSubTab === 'payroll' && (
            <SalonPayrollView
              key={`payroll-${currentBranch?.id || 'main'}`}
              tenant={tenant}
              isDarkMode={isDarkMode}
              showKpiWidgets={showKpiWidgets}
              initialStaffFilter={payrollInitialStaffFilter}
              onConsumeInitialStaffFilter={() => setPayrollInitialStaffFilter(null)}
              drilldown={pendingDrilldown?.tab === 'payroll' ? pendingDrilldown : null}
              onConsumeDrilldown={() =>
                setPendingDrilldown((prev) => (prev?.tab === 'payroll' ? null : prev))
              }
              onNavigateToStaff={() => onSubTabChange?.('staff')}
              onNavigateToExpenses={() => onSubTabChange?.('expenses')}
            />
          )}

          {/* Subtab: Point of Sale (POS) Checkout (Module 5) */}
          {currentSubTab === 'pos' && (
            <SalonPOSView
              key={`pos-${currentBranch?.id || 'main'}`}
              tenant={tenant}
              isDarkMode={isDarkMode}
              showKpiWidgets={showKpiWidgets}
              drilldown={pendingDrilldown?.tab === 'pos' ? pendingDrilldown : null}
              onConsumeDrilldown={() =>
                setPendingDrilldown((prev) => (prev?.tab === 'pos' ? null : prev))
              }
              onNavigateToChats={onNavigateToChats}
              onOpenSettings={onOpenSettings}
            />
          )}

          {/* Subtab: Invoices, Receipts & GST Billing (Module 6) */}
          {currentSubTab === 'invoices' && (
            <SalonInvoicesView
              key={`invoices-${currentBranch?.id || 'main'}`}
              tenant={tenant}
              isDarkMode={isDarkMode}
              showKpiWidgets={showKpiWidgets}
              drilldown={pendingDrilldown?.tab === 'invoices' ? pendingDrilldown : null}
              onConsumeDrilldown={() =>
                setPendingDrilldown((prev) => (prev?.tab === 'invoices' ? null : prev))
              }
              onNavigateToPOS={(packageId?: string) => {
                if (packageId) {
                  try {
                    sessionStorage.setItem('tharo_salon_pos_preselect_package', packageId);
                  } catch { }
                }
                onSubTabChange?.('pos');
              }}
              onNavigateToChats={onNavigateToChats}
            />
          )}

          {/* Subtab: Inventory & Product Stock (Module 7) */}
          {currentSubTab === 'inventory' && (
            <SalonInventoryView
              key={`inventory-${currentBranch?.id || 'main'}`}
              tenant={tenant}
              isDarkMode={isDarkMode}
              showKpiWidgets={showKpiWidgets}
              drilldown={pendingDrilldown?.tab === 'inventory' ? pendingDrilldown : null}
              onConsumeDrilldown={() =>
                setPendingDrilldown((prev) => (prev?.tab === 'inventory' ? null : prev))
              }
              onNavigateToPOS={(product) => {
                if (product?._id) {
                  try {
                    sessionStorage.setItem('tharo_salon_pos_preselect_product', product._id);
                  } catch { }
                }
                onSubTabChange?.('pos');
              }}
              onNavigateToExpenses={() => onSubTabChange?.('expenses')}
            />
          )}

          {/* Subtab: Operational Expenses & Cash Flow (Module 8) */}
          {currentSubTab === 'expenses' && (
            <SalonExpensesView
              key={`expenses-${currentBranch?.id || 'main'}`}
              tenant={tenant}
              isDarkMode={isDarkMode}
              showKpiWidgets={showKpiWidgets}
              drilldown={pendingDrilldown?.tab === 'expenses' ? pendingDrilldown : null}
              onConsumeDrilldown={() =>
                setPendingDrilldown((prev) => (prev?.tab === 'expenses' ? null : prev))
              }
            />
          )}

          {/* Subtab: Waitlist & Slot Openings (Module 9) */}
          {currentSubTab === 'waitlist' && (
            <SalonWaitlistView
              key={`waitlist-${currentBranch?.id || 'main'}`}
              tenant={tenant}
              isDarkMode={isDarkMode}
              showKpiWidgets={showKpiWidgets}
              drilldown={pendingDrilldown?.tab === 'waitlist' ? pendingDrilldown : null}
              onConsumeDrilldown={() =>
                setPendingDrilldown((prev) => (prev?.tab === 'waitlist' ? null : prev))
              }
              onNavigateToChats={onNavigateToChats}
              onNavigateToSchedule={() => onSubTabChange?.('schedule')}
            />
          )}

          {/* Subtab: Loyalty & Packages (Module 10) */}
          {currentSubTab === 'loyalty' && (
            <SalonLoyaltyView
              key={`loyalty-${currentBranch?.id || 'main'}`}
              tenant={tenant}
              isDarkMode={isDarkMode}
              showKpiWidgets={showKpiWidgets}
              drilldown={pendingDrilldown?.tab === 'loyalty' ? pendingDrilldown : null}
              onConsumeDrilldown={() =>
                setPendingDrilldown((prev) => (prev?.tab === 'loyalty' ? null : prev))
              }
              onNavigateToPOS={(packageId?: string) => {
                if (packageId) {
                  try {
                    sessionStorage.setItem('tharo_salon_pos_preselect_package', packageId);
                  } catch { }
                }
                onSubTabChange?.('pos');
              }}
              onNavigateToChats={onNavigateToChats}
            />
          )}

          {/* Subtab: Digital Forms & Consultations (Module 11) */}
          {currentSubTab === 'forms' && (
            <SalonFormsView
              key={`forms-${currentBranch?.id || 'main'}`}
              tenant={tenant}
              isDarkMode={isDarkMode}
              showKpiWidgets={showKpiWidgets}
              drilldown={pendingDrilldown?.tab === 'forms' ? pendingDrilldown : null}
              onConsumeDrilldown={() =>
                setPendingDrilldown((prev) => (prev?.tab === 'forms' ? null : prev))
              }
              onNavigateToChats={onNavigateToChats}
              onNavigateToSchedule={() => onSubTabChange?.('schedule')}
            />
          )}

          {/* Other Subtabs Placeholder (Governance & System Logs) */}
          {currentSubTab !== 'dashboard' &&
            currentSubTab !== 'services' &&
            currentSubTab !== 'clients' &&
            currentSubTab !== 'schedule' &&
            currentSubTab !== 'staff' &&
            currentSubTab !== 'payroll' &&
            currentSubTab !== 'pos' &&
            currentSubTab !== 'invoices' &&
            currentSubTab !== 'inventory' &&
            currentSubTab !== 'expenses' &&
            currentSubTab !== 'waitlist' &&
            currentSubTab !== 'loyalty' &&
            currentSubTab !== 'forms' && (
              <div className="flex-1 flex flex-col items-center justify-center p-12 text-center salon-tahoe-table-shell rounded-2xl">
                <div className="w-14 h-14 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-600 dark:text-teal-400 flex items-center justify-center mb-4 shadow-2xs">
                  <Scissors className="w-7 h-7" />
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white capitalize">
                  {currentSubTab} Module
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
                  Module scaffolded cleanly inside the Salon adapter. Next up in our module implementation queue.
                </p>
                <button
                  type="button"
                  onClick={() => onSubTabChange?.('dashboard')}
                  className="mt-4 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-[#22242c] border border-slate-200 dark:border-white/[0.12] text-slate-700 dark:text-slate-200 hover:bg-slate-100 transition shadow-2xs cursor-pointer"
                >
                  Return to Dashboard
                </button>
              </div>
            )}
        </div>
      </div>

      {canAccessSalonReports && (
        <VerticalReportModal
          isOpen={isReportModalOpen}
          onClose={() => setIsReportModalOpen(false)}
          endpointPath="/api/salon/reports/summary"
          initialScope={timeScope !== 'day' ? timeScope : 'week'}
          anchorDate={effectiveHeaderDate}
          branchId={currentBranch?.id}
          branchName={currentBranch?.name || tenant?.name}
          isDarkMode={isDarkMode}
        />
      )}
    </div>
  );
};

export default SalonHubView;
