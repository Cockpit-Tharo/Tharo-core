'use client';

import React, { useState } from 'react';
import { WidgetCategory, WidgetDefinition, WidgetSize } from './WidgetRegistry';
import {
  Calendar,
  Users,
  FileText,
  Banknote,
  Activity,
  Smile,
  TrendingUp,
  PieChart,
  ShieldAlert,
  ShieldCheck,
  Shield,
  Building,
  Building2,
  Receipt,
  Clock,
  Scissors,
  Package,
  PackageCheck,
  Layers,
  HardHat,
  Briefcase,
  CheckCircle2,
  FileSpreadsheet,
  Sparkles,
  Award,
  Target,
  ArrowUpRight,
  CreditCard,
  ClipboardList,
  ClipboardCheck,
  Stethoscope,
  HeartPulse,
  BarChart3,
  Repeat,
  Star,
  Ticket,
  Wrench,
  KeyRound,
  MessageCircle,
  Copy,
  Check,
  Settings
} from 'lucide-react';
import styles from './WidgetGlass.module.css';

export interface SalonWaitlistItem {
  id: string;
  clientName: string;
  clientPhone: string;
  service: string;
  stylist: string;
  waitTime: string;
}

export interface WidgetPayload {
  formatted?: string | number;
  amount?: number | null;
  total?: number | string;
  totalAvailable?: number;
  activeChairsCount?: number;
  dueCount?: number;
  pendingOrders?: number;
  totalVisits?: number;
  scheduledShowings?: number;
  activeBrokers?: number;
  lowStockCount?: number;
  totalPayoutsDue?: number;
  designatedBalance?: string | number;
  tokenedGrossValue?: string | number;
  percentage?: number | string;
  payoutClearancePercent?: number;
  completionRate?: string | number;
  conversionRate?: string | number;
  utilizationRate?: string | number;
  avgMinutes?: number;
  change?: string;
  realizationRate?: string;
  chairIntakeRate?: string;
  onTimeRate?: string;
  absorptionRate?: string;
  occupancyRate?: string;
  occupancyLabel?: string;
  velocity?: string;
  avgSla?: string;
  percentOfGross?: string;
  margin?: string;
  peakHour?: string;
  peakLabel?: string;
  avgOccupancy?: string;
  topSpecialty?: string;
  serviceSplit?: string;
  retailSplit?: string;
  avgWaitTime?: string;
  currentlyWaiting?: number;
  pendingAmount?: number;
  activeClaimsCount?: number;
  expectedToday?: number;
  contactedToday?: number;
  confirmed?: number;
  clearedThisMonth?: string;
  retentionPercent?: string;
  complianceScore?: string;
  status?: string;
  breakdown?: { done: number; inChair: number; pending?: number; cancelled?: number };
  serviceAmount?: number;
  retailAmount?: number;
  avgCaseValue?: number;
  channels?: string;
  seatingTarget?: string;
  inUse?: number;
  totalStations?: number;
  inChairCount?: number;
  totalDoctors?: number;
  booked?: number;
  totalInventory?: number;
  confirmedToday?: number;
  avgTokenSize?: string;
  upcomingNext?: string;
  bestChannel?: string;
  totalBalanceAtRisk?: string;
  signedToday?: number;
  readyForKeys?: number;
  rentArrearsCount?: number;
  clearedCount?: number;
  reviewCount?: string | number;
  rating?: string | number;
  directFiveStar?: string | number;
  interceptedCount?: string;
  invitesSent?: string;
  conversionLabel?: string;
  totalRev?: number;
  newPct?: number;
  recallPct?: number;
  newCount?: number;
  recallCount?: number;
  doctors?: Array<{
    name?: string;
    specialization?: string;
    status?: string;
    completedToday?: number | string;
    split?: string;
    activePatient?: { name?: string; reason?: string } | null;
  }>;
  stylists?: Array<{
    name?: string;
    station?: string;
    servicesDone?: number;
    status?: string;
    revenue?: string;
  }>;
  leads?: Array<{ name?: string; requirement?: string; stage?: string; budget?: string }>;
  deals?: Array<{
    project?: string;
    propertyOrUnitTitle?: string;
    dealNumber?: string;
    buyer?: string;
    clientName?: string;
    stage?: string;
    value?: string;
    offer?: string;
    commission?: string;
  }>;
  units?: Array<{
    unit?: string;
    type?: string;
    sqft?: number | string;
    floor?: number | string;
    status?: string;
    price?: string;
  }>;
  claims?: Array<{ patient?: string; insurer?: string; status?: string; amount?: string }>;
  services?: Array<{ name?: string; count?: number; revenue?: string; pct?: number }>;
  items?: Array<{
    id?: string;
    _id?: string;
    name?: string;
    patient?: string;
    client?: string;
    milestone?: string;
    unit?: string;
    property?: string;
    deal?: string;
    patientName?: string;
    customerId?: string;
    patientPhone?: string;
    doctorName?: string;
    reasonForVisit?: string;
    toothNumbers?: Array<string | number>;
    clientName?: string;
    clientPhone?: string;
    service?: string;
    stylist?: string;
    station?: string;
    price?: number | string;
    waitTime?: string;
    status?: string;
    procedure?: string;
    form?: string;
    package?: string;
    alert?: string;
    issue?: string;
    doc?: string;
    tenant?: string;
    category?: string;
    raised?: string;
    expires?: string;
    inStock?: number;
    collected?: string;
    rent?: string;
    remaining?: string;
    time?: string;
    elapsed?: string;
  }>;
  queue?: Array<{ name?: string; procedure?: string; doctor?: string; status?: string }>;
  insights?: Array<{ label?: string; detail?: string }>;
  topPartnerBookings?: Array<{ agency?: string; bookings?: number; tokenedValue?: string }>;
  picks?: Array<{ project?: string; unit?: string; payoutSpeed?: string; commission?: string }>;
  agents?: Array<{ name?: string; closed?: number; conversion?: string; commission?: string }>;
  branches?: Array<{ name?: string; visits?: number; status?: string; production?: number }>;
  outlets?: Array<{ name?: string; bookings?: number; occupancy?: string; revenue?: number }>;
  projects?: Array<{ name?: string; location?: string; unitsLeft?: number; value?: string }>;
  offices?: Array<{ city?: string; activeDeals?: number; revenue?: string }>;
  chairs?: Array<{
    id: string;
    room?: string;
    name: string;
    status?: string;
    statusLabel?: string;
    doctor?: string;
    patient?: string;
    procedure?: string;
    utilization?: number;
    activeAppt?: { patientName?: string; reasonForVisit?: string } | null;
  }>;
  stations?: Array<{ station: string | number; remaining?: string; stylist?: string; service?: string }>;
  tenders?: Array<{ label: string; amount: string | number; pct: number; color?: string }>;
  slices?: Array<{ id: string; name: string; pctRevenue: number; color: string; cases?: number }>;
  points?: Array<{
    label: string;
    billed?: number;
    collected?: number;
    revenue?: number;
    expenses?: number;
    visits?: number;
    bookings?: number;
  }>;
  slots?: Array<{ time: string; occupancy: number; patients?: number }>;
  cohorts?: Array<{ cohort: string; pct: number }>;
  patients?: Array<{
    customerId?: string;
    name: string;
    phone?: string;
    primaryDoctor?: string;
    activePlan?: string;
    totalBilled?: number;
    pendingDue: number;
  }>;
}

export interface WidgetInteractionHandlers {
  onNavigateSubTab?: (subTab: string) => void;
  onUpdateSalonApptStatus?: (id: string, nextStatus: 'checked_in' | 'in_chair' | 'completed') => void;
  onSeatSalonWaitlist?: (item: SalonWaitlistItem) => void;
  onSelectDentalChartPatient?: (patient: {
    customerId: string;
    patientName: string;
    patientPhone: string;
    doctorName?: string;
  }) => void;
  onOpenInAppChat?: (person: { customerId?: string; name: string; phone: string }) => void;
  onOpenGoogleConfig?: () => void;
  onCopyReviewLink?: () => void;
  copiedReviewLink?: boolean;
}

interface WidgetCardContentProps {
  definition: WidgetDefinition;
  size: WidgetSize;
  data: unknown;
  handlers?: WidgetInteractionHandlers;
  isDarkMode?: boolean;
  isPreview?: boolean;
}

const CATEGORY_SQUIRCLE_COLORS: Record<WidgetCategory, string> = {
  pulse: 'bg-teal-600 text-white',
  operations: 'bg-sky-600 text-white',
  financials: 'bg-emerald-600 text-white',
  analytics: 'bg-indigo-600 text-white',
  compliance: 'bg-amber-500 text-white'
};

export function renderWidgetIcon(name: string, className = 'w-4 h-4') {
  switch (name) {
    case 'Calendar': return <Calendar className={className} />;
    case 'Users': return <Users className={className} />;
    case 'FileText': return <FileText className={className} />;
    case 'Banknote': return <Banknote className={className} />;
    case 'Activity': return <Activity className={className} />;
    case 'Smile': return <Smile className={className} />;
    case 'TrendingUp': return <TrendingUp className={className} />;
    case 'PieChart': return <PieChart className={className} />;
    case 'ShieldAlert': return <ShieldAlert className={className} />;
    case 'ShieldCheck': return <ShieldCheck className={className} />;
    case 'Shield': return <Shield className={className} />;
    case 'Building': return <Building className={className} />;
    case 'Building2': return <Building2 className={className} />;
    case 'Receipt': return <Receipt className={className} />;
    case 'Clock': return <Clock className={className} />;
    case 'Scissors': return <Scissors className={className} />;
    case 'Package': return <Package className={className} />;
    case 'PackageCheck': return <PackageCheck className={className} />;
    case 'Layers': return <Layers className={className} />;
    case 'HardHat': return <HardHat className={className} />;
    case 'Briefcase': return <Briefcase className={className} />;
    case 'CheckCircle2': return <CheckCircle2 className={className} />;
    case 'FileSpreadsheet': return <FileSpreadsheet className={className} />;
    case 'Sparkles': return <Sparkles className={className} />;
    case 'Award': return <Award className={className} />;
    case 'Target': return <Target className={className} />;
    case 'CreditCard': return <CreditCard className={className} />;
    case 'ClipboardList': return <ClipboardList className={className} />;
    case 'ClipboardCheck': return <ClipboardCheck className={className} />;
    case 'Stethoscope': return <Stethoscope className={className} />;
    case 'HeartPulse': return <HeartPulse className={className} />;
    case 'BarChart3': return <BarChart3 className={className} />;
    case 'Repeat': return <Repeat className={className} />;
    case 'Star': return <Star className={className} />;
    case 'Ticket': return <Ticket className={className} />;
    case 'Wrench': return <Wrench className={className} />;
    case 'KeyRound': return <KeyRound className={className} />;
    default: return <Activity className={className} />;
  }
}

function extractPrimaryValue(d: WidgetPayload | null | undefined): string {
  if (!d) return '0';
  if (d.formatted) return String(d.formatted);
  if (d.amount !== undefined && d.amount !== null) {
    if (d.amount >= 10000000) return `₹ ${(d.amount / 10000000).toFixed(2)} Cr`;
    if (d.amount >= 100000) return `₹ ${(d.amount / 100000).toFixed(2)} L`;
    return `₹ ${Number(d.amount).toLocaleString('en-IN')}`;
  }
  if (d.total !== undefined) return `${d.total}`;
  if (d.totalAvailable !== undefined) return `${d.totalAvailable} Avail`;
  if (d.activeChairsCount !== undefined) return `${d.activeChairsCount} Chairs`;
  if (d.dueCount !== undefined) return `${d.dueCount} Due`;
  if (d.pendingOrders !== undefined) return `${d.pendingOrders} Orders`;
  if (d.totalVisits !== undefined) return `${d.totalVisits} Tours`;
  if (d.scheduledShowings !== undefined) return `${d.scheduledShowings} Showings`;
  if (d.activeBrokers !== undefined) return `${d.activeBrokers} Brokers`;
  if (d.lowStockCount !== undefined) return `${d.lowStockCount} Low`;
  if (d.totalPayoutsDue !== undefined) return `₹ ${Number(d.totalPayoutsDue).toLocaleString('en-IN')}`;
  if (d.designatedBalance !== undefined) return String(d.designatedBalance);
  if (d.tokenedGrossValue !== undefined) return `₹ ${d.tokenedGrossValue}`;
  if (d.percentage !== undefined) return `${d.percentage}%`;
  if (d.payoutClearancePercent !== undefined) return `${d.payoutClearancePercent}%`;
  if (d.completionRate !== undefined) return String(d.completionRate);
  if (d.conversionRate !== undefined) return String(d.conversionRate);
  if (d.utilizationRate !== undefined) return String(d.utilizationRate);
  if (d.avgMinutes !== undefined) return `${d.avgMinutes} Mins`;
  return '0';
}

function extractSecondaryLine(d: WidgetPayload | null | undefined, def: WidgetDefinition): string {
  if (!d) return def.sublabel;
  if (d.change) return String(d.change);
  if (d.realizationRate) return String(d.realizationRate);
  if (d.chairIntakeRate) return `${d.chairIntakeRate} chair intake`;
  if (d.onTimeRate) return String(d.onTimeRate);
  if (d.absorptionRate) return String(d.absorptionRate);
  if (d.occupancyRate) return String(d.occupancyRate);
  if (d.utilizationRate) return String(d.utilizationRate);
  if (d.occupancyLabel) return String(d.occupancyLabel);
  if (d.velocity) return String(d.velocity);
  if (d.avgSla) return String(d.avgSla);
  if (d.percentOfGross) return `${d.percentOfGross} of gross`;
  if (d.margin) return `${d.margin} margin`;
  if (d.peakHour) return `Peak ${d.peakHour}`;
  if (d.topSpecialty) return String(d.topSpecialty);
  if (d.serviceSplit && d.retailSplit) return `${d.serviceSplit} · ${d.retailSplit}`;
  if (d.avgWaitTime) return `Avg wait ${d.avgWaitTime}`;
  if (d.currentlyWaiting !== undefined) return `${d.currentlyWaiting} in lobby`;
  if (d.pendingAmount !== undefined) return `${d.activeClaimsCount ?? 0} active claims`;
  if (d.expectedToday !== undefined) return `${d.expectedToday} arriving today`;
  if (d.contactedToday !== undefined) return `${d.contactedToday} contacted · ${d.confirmed ?? 0} booked`;
  if (d.clearedThisMonth) return `${d.clearedThisMonth} cleared`;
  if (d.retentionPercent) return `${d.retentionPercent} · ${d.complianceScore || ''}`.trim();
  if (d.status) return String(d.status);
  return def.sublabel;
}

function extractSmallFooter(d: WidgetPayload | null | undefined, def: WidgetDefinition): string {
  if (!d) return def.sublabel;
  if (d.breakdown) return `${d.breakdown.done} done · ${d.breakdown.inChair} in chair`;
  if (d.serviceAmount !== undefined && d.retailAmount !== undefined) {
    return `Svc ₹${Math.round(d.serviceAmount / 1000)}k · Retail ₹${Math.round(d.retailAmount / 1000)}k`;
  }
  if (d.avgCaseValue !== undefined) return `Avg case ₹${Number(d.avgCaseValue).toLocaleString('en-IN')}`;
  if (d.channels) return String(d.channels);
  if (d.seatingTarget) return `Target ${d.seatingTarget}`;
  if (d.avgWaitTime) return `Wait ${d.avgWaitTime}`;
  if (d.inUse !== undefined && d.totalStations !== undefined) return `${d.inUse} of ${d.totalStations} busy`;
  if (d.inChairCount !== undefined && d.totalDoctors !== undefined) return `${d.inChairCount} in chair`;
  if (d.booked !== undefined && d.totalInventory !== undefined) return `${d.booked} of ${d.totalInventory} booked`;
  if (d.confirmedToday !== undefined) return `${d.confirmedToday} confirmed today`;
  if (d.avgTokenSize) return String(d.avgTokenSize);
  if (d.upcomingNext) return String(d.upcomingNext);
  if (d.bestChannel) return String(d.bestChannel);
  if (d.totalBalanceAtRisk) return `${d.totalBalanceAtRisk} value due`;
  if (d.signedToday !== undefined) return `${d.signedToday} signed today`;
  if (d.readyForKeys !== undefined) return `${d.readyForKeys} ready for keys`;
  if (d.rentArrearsCount !== undefined) return `${d.rentArrearsCount} rent overdue`;
  if (d.clearedCount !== undefined) return `${d.clearedCount} verified deals`;
  if (d.reviewCount !== undefined) return `${d.reviewCount} Google reviews`;
  return def.sublabel;
}

function normalizeListItems(
  d: WidgetPayload | null | undefined
): Array<{ primary: string; secondary?: string; badge?: string; right?: string }> {
  if (!d) return [];
  if (Array.isArray(d.doctors)) {
    return d.doctors.map((doc) => ({
      primary: doc.name || '',
      secondary: doc.activePatient ? `${doc.activePatient.name || ''} · ${doc.activePatient.reason || ''}` : doc.specialization,
      badge: doc.status === 'in_chair' ? 'In Chair' : 'Available',
      right: doc.completedToday !== undefined ? `${doc.completedToday} today` : doc.split
    }));
  }
  if (Array.isArray(d.stylists)) {
    return d.stylists.map((s) => ({
      primary: s.name || '',
      secondary: `${s.station || ''} · ${s.servicesDone ?? 0} done`,
      badge: s.status === 'in_chair' ? 'In Chair' : s.status === 'available' ? 'Open' : 'Break',
      right: s.revenue
    }));
  }
  if (Array.isArray(d.leads)) {
    return d.leads.map((l) => ({
      primary: l.name || '',
      secondary: l.requirement,
      badge: l.stage,
      right: l.budget
    }));
  }
  if (Array.isArray(d.deals)) {
    return d.deals.map((dl) => ({
      primary: dl.project || dl.propertyOrUnitTitle || dl.dealNumber || '',
      secondary: dl.buyer || dl.clientName,
      badge: dl.stage,
      right: dl.value || dl.offer || dl.commission
    }));
  }
  if (Array.isArray(d.units)) {
    return d.units.map((u) => ({
      primary: u.unit || '',
      secondary: `${u.type || ''} · ${u.sqft ?? ''} sqft · Fl ${u.floor ?? ''}`,
      badge: u.status,
      right: u.price
    }));
  }
  if (Array.isArray(d.claims)) {
    return d.claims.map((c) => ({
      primary: c.patient || '',
      secondary: c.insurer,
      badge: c.status,
      right: c.amount
    }));
  }
  if (Array.isArray(d.services)) {
    return d.services.map((s) => ({
      primary: s.name || '',
      secondary: `${s.count ?? 0} sessions`,
      right: `${s.revenue || ''} (${s.pct ?? 0}%)`
    }));
  }
  if (Array.isArray(d.items)) {
    return d.items.map((it) => ({
      primary: it.name || it.patient || it.client || it.milestone || it.unit || it.property || it.deal || it.patientName || '',
      secondary: it.procedure || it.form || it.package || it.alert || it.issue || it.doc || it.service || it.tenant || it.category || it.raised,
      badge: it.status || it.waitTime || it.expires,
      right: it.inStock !== undefined ? `${it.inStock} left` : it.collected || it.rent || it.remaining || it.time || it.elapsed
    }));
  }
  if (Array.isArray(d.queue)) {
    return d.queue.map((q) => ({
      primary: q.name || '',
      secondary: `${q.procedure || ''}${q.doctor ? ` · ${q.doctor}` : ''}`,
      badge: q.status
    }));
  }
  if (Array.isArray(d.insights)) {
    return d.insights.map((ins) => ({
      primary: ins.label || '',
      secondary: ins.detail
    }));
  }
  if (Array.isArray(d.topPartnerBookings)) {
    return d.topPartnerBookings.map((cp) => ({
      primary: cp.agency || '',
      secondary: `${cp.bookings ?? 0} bookings`,
      right: cp.tokenedValue
    }));
  }
  if (Array.isArray(d.picks)) {
    return d.picks.map((p) => ({
      primary: p.project || '',
      secondary: `${p.unit || ''} · ${p.payoutSpeed || ''}`,
      right: p.commission
    }));
  }
  if (Array.isArray(d.agents)) {
    return d.agents.map((a) => ({
      primary: a.name || '',
      secondary: `${a.closed ?? 0} closed · ${a.conversion || ''} win`,
      right: a.commission
    }));
  }
  if (Array.isArray(d.branches)) {
    return d.branches.map((b) => ({
      primary: b.name || '',
      secondary: `${b.visits ?? 0} visits`,
      badge: b.status,
      right: `₹ ${Number(b.production ?? 0).toLocaleString('en-IN')}`
    }));
  }
  if (Array.isArray(d.outlets)) {
    return d.outlets.map((o) => ({
      primary: o.name || '',
      secondary: `${o.bookings ?? 0} bookings · ${o.occupancy || ''}`,
      right: `₹ ${Number(o.revenue ?? 0).toLocaleString('en-IN')}`
    }));
  }
  if (Array.isArray(d.projects)) {
    return d.projects.map((pr) => ({
      primary: pr.name || '',
      secondary: `${pr.location || ''} · ${pr.unitsLeft ?? 0} left`,
      right: pr.value
    }));
  }
  if (Array.isArray(d.offices)) {
    return d.offices.map((of) => ({
      primary: of.city || '',
      secondary: `${of.activeDeals ?? 0} active deals`,
      right: of.revenue
    }));
  }
  return [];
}

export const WidgetCardContent: React.FC<WidgetCardContentProps> = ({
  definition,
  size,
  data,
  handlers,
  isDarkMode = false,
  isPreview = false
}) => {
  const [chartMode, setChartMode] = useState<'primary' | 'secondary'>('primary');
  const [selectedPointIdx, setSelectedPointIdx] = useState<number | null>(null);
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);
  const [salonQueueFilter, setSalonQueueFilter] = useState<string>('all');

  const d: WidgetPayload = (data && typeof data === 'object' ? data : {}) as WidgetPayload;
  const primaryValue = extractPrimaryValue(d);
  const secondaryLine = extractSecondaryLine(d, definition);
  const squircleColor = CATEGORY_SQUIRCLE_COLORS[definition.category];
  const subTileClass = isDarkMode ? styles.subTileDark : styles.subTileLight;

  const renderOpenAction = (label = 'Open') => {
    if (isPreview || !definition.targetSubTab || !handlers?.onNavigateSubTab) return null;
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handlers.onNavigateSubTab?.(definition.targetSubTab!);
        }}
        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer shrink-0 pr-7"
      >
        <span>{label}</span>
        <ArrowUpRight className="w-3 h-3" />
      </button>
    );
  };

  // ───────────────────────────────────────────────────────────────────────────
  // 1. SMALL FOOTPRINT (1x1 Compact Apple Widget)
  // ───────────────────────────────────────────────────────────────────────────
  if (size === 'sm') {
    return (
      <div className="h-full flex flex-col justify-between min-w-0">
        <div className="flex items-center gap-2 min-w-0 pr-5">
          <div className={`w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0 ${squircleColor}`}>
            {renderWidgetIcon(definition.iconName, 'w-3.5 h-3.5')}
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="text-[12.5px] font-semibold text-slate-900 dark:text-white leading-tight truncate">
              {definition.title}
            </h4>
          </div>
        </div>

        <div className="my-auto py-1 min-w-0">
          <div className="text-[22px] font-semibold tracking-normal tabular-nums text-slate-900 dark:text-white leading-tight truncate">
            {primaryValue}
          </div>
          <div className="text-[11.5px] font-medium text-[#008069] dark:text-emerald-400 mt-1 truncate">
            {secondaryLine}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200/60 dark:border-white/8 text-[11px] text-slate-500 dark:text-zinc-400 truncate">
          {extractSmallFooter(d, definition)}
        </div>
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 2. MEDIUM FOOTPRINT (2x1 Wide Glanceable & Split Telemetry)
  // ───────────────────────────────────────────────────────────────────────────
  if (size === 'md') {
    const listRows = normalizeListItems(d);

    return (
      <div className="h-full flex flex-col justify-between min-w-0">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0 ${squircleColor}`}>
              {renderWidgetIcon(definition.iconName, 'w-3.5 h-3.5')}
            </div>
            <div className="min-w-0">
              <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white leading-tight truncate">
                {definition.title}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-tight truncate">
                {definition.sublabel}
              </p>
            </div>
          </div>
          {renderOpenAction()}
        </div>

        {/* Specialized Medium Body Layouts */}
        {Array.isArray(d.chairs) ? (
          <div className="grid grid-cols-4 gap-1.5 pt-2">
            {d.chairs.slice(0, 4).map((chair) => {
              const st = chair.statusLabel || chair.status;
              const isBusy = st === 'in_procedure';
              const isCleanOrWait = st === 'cleaning' || st === 'patient_waiting';
              return (
                <div key={chair.id} className={`p-2 rounded-xl text-center min-w-0 ${subTileClass}`}>
                  <div className="text-[11px] font-semibold text-slate-800 dark:text-zinc-100 truncate">
                    {chair.room || chair.name}
                  </div>
                  <div
                    className={`text-[10.5px] font-medium mt-0.5 truncate ${
                      isBusy
                        ? 'text-amber-600 dark:text-amber-400'
                        : isCleanOrWait
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {isBusy ? 'In Chair' : st === 'patient_waiting' ? 'Waiting' : st === 'cleaning' ? 'Cleaning' : 'Free'}
                  </div>
                </div>
              );
            })}
          </div>
        ) : Array.isArray(d.stations) ? (
          <div className="grid grid-cols-6 gap-1.5 pt-2">
            {d.stations.slice(0, 6).map((st) => (
              <div key={st.station} className={`p-1.5 rounded-xl text-center min-w-0 ${subTileClass}`}>
                <div className="text-[11px] font-semibold text-slate-800 dark:text-zinc-100 truncate">
                  St {st.station}
                </div>
                <div
                  className={`text-[10px] font-medium mt-0.5 truncate tabular-nums ${
                    st.remaining === 'Ready' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {st.remaining}
                </div>
              </div>
            ))}
          </div>
        ) : d.breakdown ? (
          <div className="flex items-center justify-between gap-4 my-auto pt-1">
            <div className="min-w-0">
              <div className="text-[22px] font-semibold tabular-nums text-slate-900 dark:text-white leading-tight">
                {primaryValue}
              </div>
              <div className="text-[11px] font-medium text-[#008069] dark:text-emerald-400 mt-0.5">
                {secondaryLine}
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2 shrink-0">
              {[
                { label: 'Done', val: d.breakdown.done, cls: 'text-emerald-600 dark:text-emerald-400' },
                { label: 'Chair', val: d.breakdown.inChair, cls: 'text-amber-600 dark:text-amber-400' },
                { label: 'Wait', val: d.breakdown.pending, cls: 'text-sky-600 dark:text-sky-400' },
                { label: 'Canc', val: d.breakdown.cancelled, cls: 'text-rose-600 dark:text-rose-400' }
              ].map((cell) => (
                <div key={cell.label} className={`px-2.5 py-1.5 rounded-xl text-center ${subTileClass}`}>
                  <div className={`text-[13px] font-semibold tabular-nums ${cell.cls}`}>{cell.val}</div>
                  <div className="text-[10px] text-slate-500 dark:text-zinc-400">{cell.label}</div>
                </div>
              ))}
            </div>
          </div>
        ) : Array.isArray(d.tenders) ? (
          <div className="space-y-1.5 my-auto pt-1">
            <div className="flex items-baseline justify-between">
              <span className="text-[18px] font-semibold tabular-nums text-slate-900 dark:text-white">
                {primaryValue}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                {d.serviceSplit} · {d.retailSplit}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {d.tenders.map((t) => (
                <div key={t.label} className={`p-1.5 rounded-xl ${subTileClass}`}>
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-medium text-slate-700 dark:text-zinc-200 truncate">{t.label}</span>
                    <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{t.pct}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-white/10 mt-1 overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${t.pct}%`, backgroundColor: t.color || '#0d9488' }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : Array.isArray(d.slices) ? (
          <div className="flex items-center gap-4 my-auto pt-1">
            <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                {(() => {
                  const r = 36;
                  const c = 2 * Math.PI * r;
                  let offset = 0;
                  return d.slices.map((sl) => {
                    const dash = (sl.pctRevenue / 100) * c;
                    const currOffset = offset;
                    offset += dash;
                    return (
                      <circle
                        key={sl.id}
                        cx="50"
                        cy="50"
                        r={r}
                        fill="transparent"
                        stroke={sl.color}
                        strokeWidth="14"
                        strokeDasharray={`${dash} ${c}`}
                        strokeDashoffset={-currOffset}
                      />
                    );
                  });
                })()}
              </svg>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 flex-1 min-w-0">
              {d.slices.slice(0, 4).map((sl) => (
                <div key={sl.id} className="flex items-center justify-between text-[11px] min-w-0">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2 h-2 rounded-xs shrink-0" style={{ backgroundColor: sl.color }} />
                    <span className="text-slate-700 dark:text-zinc-200 truncate">{sl.name}</span>
                  </span>
                  <span className="font-semibold tabular-nums text-slate-900 dark:text-white ml-1 shrink-0">
                    {sl.pctRevenue}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : Array.isArray(d.points) ? (
          <div className="flex items-end justify-between gap-4 my-auto pt-2 h-24">
            <div className="min-w-0 pb-1">
              <div className="text-[20px] font-semibold tabular-nums text-slate-900 dark:text-white leading-tight">
                {primaryValue}
              </div>
              <div className="text-[11px] text-[#008069] dark:text-emerald-400 font-medium mt-0.5 truncate">
                {d.peakLabel ? `Peak ${d.peakLabel}` : secondaryLine}
              </div>
            </div>
            <div className="flex items-end gap-1.5 h-20 flex-1 max-w-[240px]">
              {d.points.slice(0, 7).map((pt, i: number) => {
                const maxV = Math.max(...(d.points ?? []).map((x) => Number(x.billed ?? x.revenue ?? 100)), 1);
                const val1 = Number(pt.billed ?? pt.revenue ?? 0);
                const val2 = Number(pt.collected ?? pt.expenses ?? 0);
                const h1 = Math.max(16, Math.round((val1 / maxV) * 100));
                const h2 = Math.max(10, Math.round((val2 / maxV) * 100));
                return (
                  <div key={i} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                    <div className="w-full flex items-end justify-center gap-0.5 h-14">
                      <div style={{ height: `${h1}%` }} className="w-2 rounded-t-xs bg-[#008069] dark:bg-emerald-500" />
                      <div style={{ height: `${h2}%` }} className="w-2 rounded-t-xs bg-slate-300 dark:bg-zinc-600" />
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-zinc-400 truncate max-w-full">
                      {pt.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : Array.isArray(d.slots) ? (
          <div className="space-y-1.5 my-auto pt-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-800 dark:text-zinc-100">{d.peakHour || 'Peak Load'}</span>
              <span className="text-slate-500 dark:text-zinc-400">{d.avgOccupancy}</span>
            </div>
            <div className="space-y-1.5">
              {d.slots.slice(0, 3).map((sl) => (
                <div key={sl.time} className="flex items-center gap-2 text-[11px]">
                  <span className="w-16 text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">{sl.time}</span>
                  <div className="flex-1 h-2 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                    <div
                      style={{ width: `${sl.occupancy}%` }}
                      className={`h-full rounded-full ${
                        sl.occupancy >= 85 ? 'bg-rose-500' : sl.occupancy >= 60 ? 'bg-amber-500' : 'bg-[#008069]'
                      }`}
                    />
                  </div>
                  <span className="w-10 text-right font-semibold tabular-nums text-slate-800 dark:text-zinc-200">
                    {sl.occupancy}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : Array.isArray(d.cohorts) ? (
          <div className="space-y-2 my-auto pt-1">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="font-semibold text-slate-800 dark:text-zinc-100">New vs Recall Retention</span>
              <span className="tabular-nums text-slate-500 dark:text-zinc-400">
                {d.newPct}% New · {d.recallPct}% Recall
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-200/80 dark:bg-white/10 flex overflow-hidden">
              <div style={{ width: `${d.newPct}%` }} className="h-full bg-[#008069]" />
              <div style={{ width: `${d.recallPct}%` }} className="h-full bg-indigo-500" />
            </div>
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              {d.cohorts.slice(0, 2).map((c) => (
                <div key={c.cohort} className={`px-2.5 py-1 rounded-lg flex items-center justify-between text-[11px] ${subTileClass}`}>
                  <span className="text-slate-600 dark:text-zinc-300 truncate">{c.cohort}</span>
                  <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{c.pct}%</span>
                </div>
              ))}
            </div>
          </div>
        ) : definition.id === 'salon_google_reputation' ? (
          <div className="grid grid-cols-3 gap-2 my-auto pt-1">
            <div className={`p-2 rounded-xl ${subTileClass}`}>
              <div className="flex items-center gap-1 text-[16px] font-semibold tabular-nums text-slate-900 dark:text-white">
                <Star className="w-4 h-4 fill-amber-500 text-amber-500 shrink-0" />
                <span>{d.rating || '4.9'}</span>
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">{d.reviewCount} reviews</div>
            </div>
            <div className={`p-2 rounded-xl ${subTileClass}`}>
              <div className="text-[15px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {d.directFiveStar || '142'}
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Direct Google</div>
            </div>
            <div className={`p-2 rounded-xl ${subTileClass}`}>
              <div className="text-[15px] font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                {d.interceptedCount || '8'}
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Private Recovery</div>
            </div>
          </div>
        ) : listRows.length > 0 ? (
          <div className="space-y-1.5 my-auto pt-1">
            {listRows.slice(0, 2).map((row, idx) => (
              <div
                key={idx}
                className={`px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-[11.5px] ${subTileClass}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-900 dark:text-white truncate">{row.primary}</div>
                  {row.secondary && (
                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">{row.secondary}</div>
                  )}
                </div>
                <div className="text-right shrink-0">
                  {row.right && (
                    <div className="font-semibold tabular-nums text-slate-900 dark:text-white">{row.right}</div>
                  )}
                  {row.badge && (
                    <div className="text-[10.5px] font-medium text-[#008069] dark:text-emerald-400">{row.badge}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 my-auto pt-1">
            <div className={`p-2.5 rounded-xl ${subTileClass}`}>
              <div className="text-[20px] font-semibold tabular-nums text-slate-900 dark:text-white leading-tight">
                {primaryValue}
              </div>
              <div className="text-[11px] font-medium text-[#008069] dark:text-emerald-400 mt-0.5 truncate">
                {secondaryLine}
              </div>
            </div>
            <div className={`p-2.5 rounded-xl flex flex-col justify-center ${subTileClass}`}>
              <div className="text-[12px] font-semibold text-slate-900 dark:text-white truncate">
                {extractSmallFooter(d, definition)}
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                {d.complianceScore || d.rating || d.seatingTarget || d.status || definition.sublabel}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 3. LARGE (2x2) & EXTRA-LARGE (4x2) FOOTPRINTS
  // ───────────────────────────────────────────────────────────────────────────
  return (
    <div className="h-full flex flex-col justify-between min-w-0">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-slate-200/60 dark:border-white/8 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0 ${squircleColor}`}>
            {renderWidgetIcon(definition.iconName, 'w-4 h-4')}
          </div>
          <div className="min-w-0">
            <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-tight truncate">
              {definition.title}
            </h3>
            <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 truncate">
              {definition.sublabel}
            </p>
          </div>
        </div>
        {renderOpenAction('Open View')}
      </div>

      {/* Contextual Rich Body by Widget Archetype */}
      <div className="flex-1 min-h-0 flex flex-col justify-between pt-3 overflow-y-auto [scrollbar-width:thin]">
        {/* A. MULTI-SERIES VERTICAL BAR CHART (Clinic Production Trend / Salon Revenue vs Expense) */}
        {Array.isArray(d.points) ? (
          <div className="h-full flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div className="text-[18px] font-semibold tabular-nums text-slate-900 dark:text-white leading-none">
                  {primaryValue}
                </div>
                {d.peakLabel && (
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                    Peak: <span className="font-semibold text-amber-600 dark:text-amber-400">{d.peakLabel}</span>
                  </div>
                )}
              </div>

              <div
                className={`inline-flex p-0.5 rounded-full text-[11px] ${
                  isDarkMode ? styles.segmentedTrackDark : styles.segmentedTrackLight
                }`}
              >
                <button
                  type="button"
                  onClick={() => setChartMode('primary')}
                  className={`px-2.5 py-0.5 rounded-full font-medium transition-colors cursor-pointer ${
                    chartMode === 'primary'
                      ? 'bg-white dark:bg-zinc-700 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  Revenue
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('secondary')}
                  className={`px-2.5 py-0.5 rounded-full font-medium transition-colors cursor-pointer ${
                    chartMode === 'secondary'
                      ? 'bg-white dark:bg-zinc-700 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  Volume
                </button>
              </div>
            </div>

            <div className="flex items-end gap-1.5 sm:gap-2.5 h-36 pt-2">
              {d.points.map((pt, idx: number) => {
                const isSelected = selectedPointIdx === idx;
                const pts = d.points ?? [];
                const maxRev = Math.max(...pts.map((p) => Number(p.billed ?? p.revenue ?? 100)), 1);
                const maxVol = Math.max(...pts.map((p) => Number(p.visits ?? p.bookings ?? 10)), 1);
                const valA = Number(pt.billed ?? pt.revenue ?? 0);
                const valB = Number(pt.collected ?? pt.expenses ?? 0);
                const vol = Number(pt.visits ?? pt.bookings ?? 0);
                const hA = Math.max(14, Math.round((valA / maxRev) * 100));
                const hB = Math.max(10, Math.round((valB / maxRev) * 100));
                const hV = Math.max(14, Math.round((vol / maxVol) * 100));

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedPointIdx(isSelected ? null : idx)}
                    className={`flex-1 flex flex-col items-center justify-end h-full p-1 rounded-xl transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#008069]/10 ring-1 ring-[#008069]' : 'hover:bg-slate-900/4 dark:hover:bg-white/6'
                    }`}
                  >
                    <span className="text-[10px] font-medium tabular-nums text-slate-500 dark:text-zinc-400 mb-1 truncate max-w-full">
                      {chartMode === 'primary' ? `₹${Math.round(valA / 1000)}k` : `${vol}`}
                    </span>
                    <div className="w-full flex items-end justify-center gap-1 h-24">
                      {chartMode === 'primary' ? (
                        <>
                          <div style={{ height: `${hA}%` }} className="w-2.5 rounded-t-sm bg-[#008069] dark:bg-emerald-500" />
                          <div style={{ height: `${hB}%` }} className="w-2.5 rounded-t-sm bg-slate-300 dark:bg-zinc-600" />
                        </>
                      ) : (
                        <div style={{ height: `${hV}%` }} className="w-3.5 rounded-t-sm bg-sky-600 dark:bg-sky-500" />
                      )}
                    </div>
                    <span className="text-[10.5px] font-medium text-slate-700 dark:text-zinc-200 mt-1.5 truncate max-w-full">
                      {pt.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedPointIdx !== null && d.points[selectedPointIdx] ? (
              <div className={`px-3 py-1.5 rounded-xl flex items-center justify-between text-[11px] tabular-nums ${subTileClass}`}>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {d.points[selectedPointIdx].label}
                </span>
                <span className="text-slate-600 dark:text-zinc-300">
                  Gross ₹{Number(d.points[selectedPointIdx].billed ?? d.points[selectedPointIdx].revenue ?? 0).toLocaleString('en-IN')} ·{' '}
                  {d.points[selectedPointIdx].collected !== undefined
                    ? `Collected ₹${Number(d.points[selectedPointIdx].collected).toLocaleString('en-IN')}`
                    : `Expenses ₹${Number(d.points[selectedPointIdx].expenses ?? 0).toLocaleString('en-IN')}`}
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 pt-1">
                <span>Click any interval column to inspect figures</span>
                <span className="font-medium tabular-nums text-slate-700 dark:text-zinc-300">
                  {d.points.length} intervals
                </span>
              </div>
            )}
          </div>
        ) : Array.isArray(d.slices) ? (
          /* B. CLINICAL SPECIALTY DONUT CHART */
          <div className="h-full flex flex-col justify-between gap-3">
            <div className="flex items-center gap-5 my-auto">
              <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                  {(() => {
                    const r = 38;
                    const c = 2 * Math.PI * r;
                    let offset = 0;
                    return d.slices.map((sl) => {
                      const dash = (sl.pctRevenue / 100) * c;
                      const currOffset = offset;
                      offset += dash;
                      const active = hoveredSlice === sl.name;
                      return (
                        <circle
                          key={sl.id}
                          cx="50"
                          cy="50"
                          r={r}
                          fill="transparent"
                          stroke={sl.color}
                          strokeWidth={active ? 14 : 11}
                          strokeDasharray={`${dash} ${c}`}
                          strokeDashoffset={-currOffset}
                          className="cursor-pointer transition-all duration-150"
                          onMouseEnter={() => setHoveredSlice(sl.name)}
                          onMouseLeave={() => setHoveredSlice(null)}
                        />
                      );
                    });
                  })()}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-[13px] font-semibold tabular-nums text-slate-900 dark:text-white">
                    ₹{Math.round((d.totalRev || 0) / 1000)}k
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-zinc-400">
                    {hoveredSlice ? hoveredSlice.split(' ')[0] : 'Total'}
                  </span>
                </div>
              </div>

              <div className="flex-1 space-y-2 min-w-0">
                {d.slices.map((sl) => (
                  <div
                    key={sl.id}
                    onMouseEnter={() => setHoveredSlice(sl.name)}
                    onMouseLeave={() => setHoveredSlice(null)}
                    className={`px-2.5 py-1.5 rounded-xl flex items-center justify-between text-[11.5px] cursor-pointer ${
                      hoveredSlice === sl.name ? 'bg-slate-900/6 dark:bg-white/10' : subTileClass
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: sl.color }} />
                      <span className="font-medium text-slate-800 dark:text-zinc-100 truncate">{sl.name}</span>
                    </span>
                    <span className="font-semibold tabular-nums text-slate-900 dark:text-white ml-2 shrink-0">
                      {sl.pctRevenue}% <span className="text-slate-500 dark:text-zinc-400 font-normal">({sl.cases})</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : Array.isArray(d.slots) ? (
          /* C. HOURLY OPERATORY DENSITY CURVE */
          <div className="h-full flex flex-col justify-between gap-2">
            <div className="space-y-2">
              {d.slots.slice(0, 6).map((sl) => (
                <div key={sl.time} className="flex items-center gap-2.5 text-[11.5px]">
                  <span className="w-16 text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">{sl.time}</span>
                  <div className="flex-1 h-2.5 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                    <div
                      style={{ width: `${sl.occupancy}%` }}
                      className={`h-full rounded-full ${
                        sl.occupancy >= 85 ? 'bg-rose-500' : sl.occupancy >= 60 ? 'bg-amber-500' : 'bg-[#008069]'
                      }`}
                    />
                  </div>
                  <span className="w-20 text-right tabular-nums text-slate-700 dark:text-zinc-200 shrink-0">
                    {sl.patients} pts · <strong>{sl.occupancy}%</strong>
                  </span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 pt-2 border-t border-slate-200/60 dark:border-white/8">
              <span>Normal (&lt;60%) · High (60–85%) · Peak (&gt;85%)</span>
              <span className="font-semibold text-slate-800 dark:text-zinc-200">{d.peakHour}</span>
            </div>
          </div>
        ) : Array.isArray(d.cohorts) ? (
          /* D. PATIENT DEMOGRAPHICS & RETENTION COHORTS */
          <div className="h-full flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-slate-800 dark:text-zinc-100">New Intake vs Routine Recall</span>
                <span className="tabular-nums text-slate-500 dark:text-zinc-400">
                  {d.newPct}% New ({d.newCount}) · {d.recallPct}% Recall ({d.recallCount})
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-slate-200/80 dark:bg-white/10 flex overflow-hidden">
                <div style={{ width: `${d.newPct}%` }} className="h-full bg-[#008069]" />
                <div style={{ width: `${d.recallPct}%` }} className="h-full bg-indigo-500" />
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200/60 dark:border-white/8">
              {d.cohorts.map((c) => (
                <div key={c.cohort} className="space-y-1">
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="text-slate-700 dark:text-zinc-300 font-medium">{c.cohort}</span>
                    <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{c.pct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                    <div style={{ width: `${c.pct}%` }} className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : Array.isArray(d.chairs) ? (
          /* E. OPERATORY CHAIRS MATRIX (LARGE / XL) */
          <div className={`grid gap-2.5 ${size === 'xl' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2'}`}>
            {d.chairs.map((chair) => {
              const st = chair.statusLabel || chair.status;
              const isBusy = st === 'in_procedure';
              const isWait = st === 'patient_waiting' || st === 'cleaning';
              return (
                <div key={chair.id} className={`p-3 rounded-2xl flex flex-col justify-between gap-2 ${subTileClass}`}>
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[12.5px] font-semibold text-slate-900 dark:text-white truncate">
                        {chair.name}
                      </span>
                      <span
                        className={`text-[10.5px] font-semibold ${
                          isBusy
                            ? 'text-amber-600 dark:text-amber-400'
                            : isWait
                            ? 'text-sky-600 dark:text-sky-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {isBusy ? 'In Chair' : st === 'patient_waiting' ? 'Waiting' : st === 'cleaning' ? 'Cleaning' : 'Free'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                      {chair.doctor}
                    </div>
                    <div className="text-[11.5px] font-medium text-slate-800 dark:text-zinc-200 truncate mt-1.5">
                      {chair.activeAppt?.patientName || chair.patient || 'Ready for intake'}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
                      {chair.activeAppt?.reasonForVisit || chair.procedure}
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                      <span>Utilization</span>
                      <span className="font-semibold text-slate-800 dark:text-zinc-200">{chair.utilization ?? 75}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-white/10 mt-1 overflow-hidden">
                      <div style={{ width: `${chair.utilization ?? 75}%` }} className="h-full rounded-full bg-[#008069]" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : definition.id === 'clinic_live_queue' && Array.isArray(d.items) ? (
          /* F. CLINIC LIVE QUEUE (INTERACTIVE WITH ODONTOGRAM & CHAT) */
          <div className="space-y-2">
            {d.items.slice(0, size === 'xl' ? 5 : 4).map((appt) => (
              <div
                key={appt.id || appt._id}
                className={`p-2.5 rounded-xl flex items-center justify-between gap-3 text-[12px] ${subTileClass}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white truncate">{appt.patientName}</span>
                    <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">{appt.time}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                    {appt.doctorName} · {appt.reasonForVisit}
                    {appt.toothNumbers?.length ? ` · #${appt.toothNumbers.join(', #')}` : ''}
                  </div>
                </div>

                {!isPreview && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {handlers?.onSelectDentalChartPatient && (
                      <button
                        type="button"
                        onClick={() => {
                          handlers.onSelectDentalChartPatient?.({
                            customerId: appt.customerId || `cust_${appt.id}`,
                            patientName: appt.patientName || "",
                            patientPhone: appt.patientPhone || '',
                            doctorName: appt.doctorName
                          });
                          handlers.onNavigateSubTab?.('odontogram');
                        }}
                        className="px-2 py-1 rounded-lg text-[11px] font-medium bg-[#008069]/12 text-[#008069] dark:text-emerald-400 hover:bg-[#008069]/20 transition-colors cursor-pointer"
                      >
                        Chart
                      </button>
                    )}
                    {handlers?.onOpenInAppChat && (
                      <button
                        type="button"
                        onClick={() =>
                          handlers.onOpenInAppChat?.({
                            customerId: appt.customerId,
                            name: appt.patientName || "",
                            phone: appt.patientPhone || ''
                          })
                        }
                        className="p-1.5 rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/12 transition-colors cursor-pointer"
                        title="Open WhatsApp conversation"
                        aria-label={`Chat with ${appt.patientName}`}
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : definition.id === 'clinic_high_value_patients' && Array.isArray(d.patients) ? (
          /* G. HIGH-VALUE PATIENTS TREATMENT PLANS */
          <div className="space-y-2">
            {d.patients.slice(0, size === 'xl' ? 5 : 4).map((pat, idx: number) => (
              <div
                key={`${pat.name}-${idx}`}
                className={`p-2.5 rounded-xl flex items-center justify-between gap-3 text-[12px] ${subTileClass}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white truncate">{pat.name}</span>
                    <span className="text-[11px] text-slate-500 dark:text-zinc-400 shrink-0">{pat.primaryDoctor}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                    {pat.activePlan}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-semibold tabular-nums text-slate-900 dark:text-white">
                    ₹{Number(pat.totalBilled).toLocaleString('en-IN')}
                  </div>
                  <div
                    className={`text-[10.5px] font-medium tabular-nums ${
                      pat.pendingDue > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {pat.pendingDue > 0 ? `Due ₹${Number(pat.pendingDue).toLocaleString('en-IN')}` : 'Settled'}
                  </div>
                </div>
                {!isPreview && (
                  <div className="flex items-center gap-1 shrink-0">
                    {handlers?.onSelectDentalChartPatient && (
                      <button
                        type="button"
                        onClick={() => {
                          handlers.onSelectDentalChartPatient?.({
                            customerId: pat.customerId || `cust_${idx}`,
                            patientName: pat.name,
                            patientPhone: pat.phone || '',
                            doctorName: pat.primaryDoctor
                          });
                          handlers.onNavigateSubTab?.('odontogram');
                        }}
                        className="px-2 py-1 rounded-lg text-[11px] font-medium bg-[#008069]/12 text-[#008069] dark:text-emerald-400 cursor-pointer"
                      >
                        Chart
                      </button>
                    )}
                    {handlers?.onOpenInAppChat && (
                      <button
                        type="button"
                        onClick={() =>
                          handlers.onOpenInAppChat?.({
                            customerId: pat.customerId,
                            name: pat.name,
                            phone: pat.phone || ''
                          })
                        }
                        className="p-1.5 rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/12 cursor-pointer"
                        aria-label={`Chat with ${pat.name}`}
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : definition.id === 'salon_live_floor_queue' && Array.isArray(d.items) ? (
          /* H. SALON LIVE FLOOR QUEUE WITH FILTER & ACTIONABLE BUTTONS */
          <div className="h-full flex flex-col justify-between gap-2.5">
            <div
              className={`inline-flex p-0.5 rounded-full text-[11px] self-start ${
                isDarkMode ? styles.segmentedTrackDark : styles.segmentedTrackLight
              }`}
            >
              {[
                { id: 'all', label: 'All' },
                { id: 'in_chair', label: 'In Chair' },
                { id: 'checked_in', label: 'Checked In' },
                { id: 'confirmed', label: 'Confirmed' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSalonQueueFilter(t.id)}
                  className={`px-2.5 py-0.5 rounded-full font-medium transition-colors cursor-pointer ${
                    salonQueueFilter === t.id
                      ? 'bg-white dark:bg-zinc-700 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="space-y-2 flex-1">
              {d.items
                .filter((q) => salonQueueFilter === 'all' || q.status === salonQueueFilter)
                .slice(0, 4)
                .map((q) => (
                  <div
                    key={q.id}
                    className={`p-2.5 rounded-xl flex items-center justify-between gap-3 text-[12px] ${subTileClass}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">{q.clientName}</div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                        {q.service} · {q.stylist} ({q.station})
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="font-semibold text-slate-900 dark:text-white">₹{q.price}</div>
                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">{q.time}</div>
                    </div>
                    {!isPreview && (
                      <div className="shrink-0">
                        {q.status === 'in_chair' ? (
                          <button
                            type="button"
                            onClick={() => handlers?.onNavigateSubTab?.('pos')}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white cursor-pointer"
                          >
                            Bill in POS
                          </button>
                        ) : q.status === 'checked_in' ? (
                          <button
                            type="button"
                            onClick={() => q.id && handlers?.onUpdateSalonApptStatus?.(q.id, 'in_chair')}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-sky-500/12 text-sky-700 dark:text-sky-300 cursor-pointer"
                          >
                            Seat in Chair
                          </button>
                        ) : q.status === 'confirmed' ? (
                          <button
                            type="button"
                            onClick={() => q.id && handlers?.onUpdateSalonApptStatus?.(q.id, 'checked_in')}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-900/8 dark:bg-white/10 text-slate-700 dark:text-zinc-200 cursor-pointer"
                          >
                            Check In
                          </button>
                        ) : (
                          <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">Settled</span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </div>
        ) : definition.id === 'salon_walkin_waitlist' && Array.isArray(d.items) ? (
          /* I. SALON WALK-IN WAITLIST */
          <div className="space-y-2">
            {d.items.slice(0, 4).map((w) => (
              <div
                key={w.id || w.clientName}
                className={`p-2.5 rounded-xl flex items-center justify-between gap-2 text-[12px] ${subTileClass}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white truncate">{w.clientName}</span>
                    <span className="text-[10.5px] font-medium text-amber-600 dark:text-amber-400 tabular-nums">
                      {w.waitTime}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                    {w.service} · {w.stylist}
                  </div>
                </div>
                {!isPreview && handlers?.onSeatSalonWaitlist && (
                  <button
                    type="button"
                    onClick={() => handlers.onSeatSalonWaitlist?.({ id: w.id || "", clientName: w.clientName || "", clientPhone: w.clientPhone || "", service: w.service || "", stylist: w.stylist || "", waitTime: w.waitTime || "" })}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#008069] hover:bg-[#006e5a] text-white cursor-pointer shrink-0"
                  >
                    Seat in Chair
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : definition.id === 'salon_google_reputation' ? (
          /* J. SALON GOOGLE REPUTATION & REVIEW INTERCEPTOR */
          <div className="h-full flex flex-col justify-between gap-3">
            <div className={`grid gap-2.5 ${size === 'xl' ? 'grid-cols-4' : 'grid-cols-2'}`}>
              <div className={`p-3 rounded-xl ${subTileClass}`}>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Average Rating</div>
                <div className="flex items-center gap-1.5 text-[20px] font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  <Star className="w-4 h-4 fill-amber-500 text-amber-500 shrink-0" />
                  <span>{d.rating || '4.9'} / 5.0</span>
                </div>
                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">{d.reviewCount} reviews</div>
              </div>
              <div className={`p-3 rounded-xl ${subTileClass}`}>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Direct Google 5-Star</div>
                <div className="text-[20px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {d.directFiveStar || '142'}
                </div>
                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Attributed via chat</div>
              </div>
              <div className={`p-3 rounded-xl ${subTileClass}`}>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Private Interceptions</div>
                <div className="text-[20px] font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                  {d.interceptedCount || '8'}
                </div>
                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Recovered privately</div>
              </div>
              <div className={`p-3 rounded-xl ${subTileClass}`}>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">WhatsApp Invites</div>
                <div className="text-[20px] font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {d.invitesSent || '248'}
                </div>
                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">{d.conversionLabel || '68% conversion'}</div>
              </div>
            </div>

            {!isPreview && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handlers?.onOpenGoogleConfig?.()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] font-medium bg-amber-500/12 text-amber-700 dark:text-amber-300 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Configure Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlers?.onCopyReviewLink?.()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] font-semibold bg-[#008069] text-white cursor-pointer"
                >
                  {handlers?.copiedReviewLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{handlers?.copiedReviewLink ? 'Copied' : 'Copy Review Link'}</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          /* K. ALL OTHER LARGE / XL WIDGETS (LIST ROWS / PROGRESS / SUMMARY) */
          (() => {
            const listRows = normalizeListItems(d);
            if (Array.isArray(d.stations)) {
              return (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 my-auto">
                  {d.stations.map((st) => (
                    <div key={st.station} className={`p-2.5 rounded-xl ${subTileClass}`}>
                      <div className="flex items-center justify-between text-[12px] font-semibold text-slate-900 dark:text-white">
                        <span>Station {st.station}</span>
                        <span className="text-[11px] font-medium text-[#008069] dark:text-emerald-400">{st.remaining}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-1">{st.stylist}</div>
                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">{st.service}</div>
                    </div>
                  ))}
                </div>
              );
            }
            if (Array.isArray(d.tenders)) {
              return (
                <div className="space-y-3 my-auto">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[22px] font-semibold tabular-nums text-slate-900 dark:text-white">{primaryValue}</span>
                    <span className="text-[11.5px] text-slate-500 dark:text-zinc-400">{d.serviceSplit} · {d.retailSplit}</span>
                  </div>
                  <div className="space-y-2.5">
                    {d.tenders.map((t) => (
                      <div key={t.label} className={`p-2.5 rounded-xl ${subTileClass}`}>
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="font-medium text-slate-800 dark:text-zinc-100">{t.label}</span>
                          <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                            {t.amount} ({t.pct}%)
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-white/10 mt-1.5 overflow-hidden">
                          <div style={{ width: `${t.pct}%`, backgroundColor: t.color || '#0d9488' }} className="h-full rounded-full" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            }
            if (listRows.length > 0) {
              return (
                <div className="space-y-2">
                  {listRows.slice(0, 5).map((row, i) => (
                    <div
                      key={i}
                      className={`px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 text-[12px] ${subTileClass}`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">{row.primary}</div>
                        {row.secondary && (
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">{row.secondary}</div>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        {row.right && (
                          <div className="font-semibold tabular-nums text-slate-900 dark:text-white">{row.right}</div>
                        )}
                        {row.badge && (
                          <div className="text-[10.5px] font-medium text-[#008069] dark:text-emerald-400">{row.badge}</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              );
            }
            return (
              <div className="h-full flex flex-col justify-center gap-3">
                <div className={`p-4 rounded-2xl grid grid-cols-2 gap-4 ${subTileClass}`}>
                  <div>
                    <div className="text-[11.5px] text-slate-500 dark:text-zinc-400">{definition.sublabel}</div>
                    <div className="text-[26px] font-semibold tabular-nums text-slate-900 dark:text-white mt-1 leading-none">
                      {primaryValue}
                    </div>
                  </div>
                  <div className="border-l border-slate-200/70 dark:border-white/10 pl-4 flex flex-col justify-center">
                    <div className="text-[14px] font-semibold text-[#008069] dark:text-emerald-400">{secondaryLine}</div>
                    <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-1">
                      {extractSmallFooter(d, definition)}
                    </div>
                  </div>
                </div>
                {d.percentage !== undefined && (
                  <div className={`p-3 rounded-xl space-y-1.5 ${subTileClass}`}>
                    <div className="flex justify-between text-[11.5px]">
                      <span className="text-slate-600 dark:text-zinc-300">Progress Benchmark</span>
                      <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{d.percentage}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                      <div style={{ width: `${Math.min(100, Number(d.percentage))}%` }} className="h-full rounded-full bg-[#008069]" />
                    </div>
                  </div>
                )}
              </div>
            );
          })()
        )}
      </div>
    </div>
  );
};
