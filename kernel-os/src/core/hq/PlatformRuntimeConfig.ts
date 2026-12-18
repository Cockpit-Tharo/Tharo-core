import mongoose, { Schema, Document } from 'mongoose';

export type PlatformDowntimeMode = 'operational' | 'banner' | 'read_only' | 'maintenance';
export type PlatformDowntimeScope = 'global' | 'verticals' | 'tenants';
export type PlatformVerticalStatus = 'live' | 'beta' | 'maintenance' | 'hidden';
export type AnnouncementSeverity = 'info' | 'warn' | 'critical';

export interface IVerticalControlEntry {
  enabled: boolean;
  status: PlatformVerticalStatus;
  disabledPages: string[];
  readOnlyPages: string[];
  maintenanceMessage?: string;
}

export interface IPlatformDowntimeConfig {
  mode: PlatformDowntimeMode;
  scope: PlatformDowntimeScope;
  targetVerticals: string[];
  targetTenantIds: string[];
  title: string;
  message: string;
  etaText: string;
  startsAt?: Date | null;
  endsAt?: Date | null;
  allowFounderBypass: boolean;
  updatedBy?: string;
  updatedAt: Date;
}

export interface IPlatformAnnouncement {
  enabled: boolean;
  severity: AnnouncementSeverity;
  text: string;
  linkLabel: string;
  linkUrl: string;
  dismissible: boolean;
  updatedAt: Date;
}

export interface IPlatformRuntimeConfig extends Document {
  key: 'global';
  downtime: IPlatformDowntimeConfig;
  announcement: IPlatformAnnouncement;
  verticalControls: Record<string, IVerticalControlEntry>;
  globalDisabledPages: string[];
  globalReadOnlyPages: string[];
  updatedBy?: string;
  updatedAt: Date;
}

export const CANONICAL_PLATFORM_VERTICALS = [
  'salon',
  'dental',
  'broker_os',
  'developer_os',
  'wedding',
] as const;

export const VERTICAL_PAGE_CATALOG: Record<
  string,
  { label: string; pages: Array<{ id: string; label: string; category: string }> }
> = {
  salon: {
    label: 'Salon & Spa OS',
    pages: [
      { id: 'dashboard', label: 'Dashboard & Reports', category: 'Core' },
      { id: 'schedule', label: 'Schedule & Chair Matrix', category: 'Core' },
      { id: 'waitlist', label: 'Walk-In Waitlist', category: 'Core' },
      { id: 'clients', label: 'Clients CRM', category: 'CRM' },
      { id: 'loyalty', label: 'Loyalty & Packages', category: 'CRM' },
      { id: 'forms', label: 'Digital Consent Forms', category: 'CRM' },
      { id: 'services', label: 'Service Menu', category: 'Catalog' },
      { id: 'pos', label: 'Point of Sale (POS)', category: 'Billing' },
      { id: 'invoices', label: 'Invoices & GST Ledger', category: 'Billing' },
      { id: 'expenses', label: 'Expenses', category: 'Finance' },
      { id: 'staff', label: 'Staff & Shifts', category: 'Workforce' },
      { id: 'payroll', label: 'Payroll & Payslips', category: 'Workforce' },
      { id: 'inventory', label: 'Inventory & FEFO', category: 'Supply' },
      { id: 'reports', label: 'Period Reports & PDF', category: 'Analytics' },
      { id: 'pipo_ai', label: 'Pipo AI Copilot', category: 'AI' },
      { id: 'broadcast', label: 'Broadcast Campaigns', category: 'Messaging' },
      { id: 'public_booking', label: 'Public Self-Booking', category: 'Public' },
      { id: 'public_forms', label: 'Public Consent QR Links', category: 'Public' },
    ],
  },
  dental: {
    label: 'Clinic & Dental OS',
    pages: [
      { id: 'dashboard', label: 'Dashboard', category: 'Core' },
      { id: 'appointments', label: 'Appointments', category: 'Core' },
      { id: 'patients', label: 'Patients', category: 'CRM' },
      { id: 'treatments', label: 'Procedures & Plans', category: 'Catalog' },
      { id: 'pos', label: 'Billing & Checkout', category: 'Billing' },
      { id: 'invoices', label: 'Invoices', category: 'Billing' },
      { id: 'expenses', label: 'Expenses', category: 'Finance' },
      { id: 'inventory', label: 'Pharmacy & Stock', category: 'Supply' },
      { id: 'lab', label: 'Dental Lab Orders', category: 'Clinical' },
      { id: 'insurance', label: 'Insurance Claims', category: 'Billing' },
      { id: 'pipo_ai', label: 'Pipo AI Copilot', category: 'AI' },
    ],
  },
  broker_os: {
    label: 'Channel Partner / Broker OS',
    pages: [
      { id: 'dashboard', label: 'Overview', category: 'Core' },
      { id: 'leads', label: 'Clients & Leads', category: 'CRM' },
      { id: 'properties', label: 'Properties', category: 'Inventory' },
      { id: 'projects', label: 'Mandated Projects', category: 'Inventory' },
      { id: 'inventory', label: 'Units & Pricing', category: 'Inventory' },
      { id: 'deals', label: 'Deals & Brokerage', category: 'Finance' },
      { id: 'site_visits', label: 'Site Visits', category: 'Core' },
      { id: 'commissions', label: 'Payouts', category: 'Finance' },
      { id: 'management', label: 'Rentals', category: 'Operations' },
      { id: 'deal_room', label: 'Documents & RERA', category: 'Compliance' },
      { id: 'pipo_ai', label: 'Pipo AI Copilot', category: 'AI' },
    ],
  },
  developer_os: {
    label: 'Real Estate Developer OS',
    pages: [
      { id: 'dashboard', label: 'Overview', category: 'Core' },
      { id: 'projects', label: 'Projects & Towers', category: 'Inventory' },
      { id: 'leads', label: 'Buyers & Leads', category: 'CRM' },
      { id: 'site_visits', label: 'Site Visits', category: 'Core' },
      { id: 'deals', label: 'Allotments & Demand', category: 'Finance' },
      { id: 'construction', label: 'Construction Stages', category: 'Operations' },
      { id: 'channel_partners', label: 'Channel Partners', category: 'Partners' },
      { id: 'deal_room', label: 'Documents & Escrow', category: 'Compliance' },
      { id: 'vastu_analyse', label: 'Floor Plan Studio', category: 'Tools' },
      { id: 'pipo_ai', label: 'Pipo AI Copilot', category: 'AI' },
    ],
  },
  wedding: {
    label: 'Wedding & Event OS',
    pages: [
      { id: 'dashboard', label: 'Overview', category: 'Core' },
      { id: 'weddings', label: 'Weddings', category: 'Core' },
      { id: 'live_control', label: 'Live Control', category: 'Operations' },
      { id: 'ceremonies', label: 'Ceremonies', category: 'Operations' },
      { id: 'households', label: 'Guest Households', category: 'CRM' },
      { id: 'rooms', label: 'Hospitality & Rooms', category: 'Logistics' },
      { id: 'pickups', label: 'Pickups & Fleet', category: 'Logistics' },
      { id: 'retention', label: 'Moments & Concierge', category: 'Guest' },
    ],
  },
};

export function normalizePlatformVerticalKey(raw?: string | null): string {
  const v = String(raw || '')
    .trim()
    .toLowerCase();
  if (!v) return 'salon';
  if (v === 'salon' || v === 'salon_os') return 'salon';
  if (v === 'dental' || v === 'clinic' || v === 'clinic_os') return 'dental';
  if (v === 'broker' || v === 'broker_os' || v === 'real_estate') return 'broker_os';
  if (v === 'developer' || v === 'developer_os') return 'developer_os';
  if (v === 'wedding' || v === 'wedding_os') return 'wedding';
  return v;
}

export function buildDefaultVerticalControls(): Record<string, IVerticalControlEntry> {
  const defaults: Record<string, IVerticalControlEntry> = {};
  for (const key of CANONICAL_PLATFORM_VERTICALS) {
    defaults[key] = {
      enabled: true,
      status: 'live',
      disabledPages: [],
      readOnlyPages: [],
      maintenanceMessage: '',
    };
  }
  return defaults;
}

const VerticalControlSchema = new Schema<IVerticalControlEntry>(
  {
    enabled: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ['live', 'beta', 'maintenance', 'hidden'],
      default: 'live',
    },
    disabledPages: { type: [String], default: [] },
    readOnlyPages: { type: [String], default: [] },
    maintenanceMessage: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const PlatformRuntimeConfigSchema = new Schema<IPlatformRuntimeConfig>(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    downtime: {
      mode: {
        type: String,
        enum: ['operational', 'banner', 'read_only', 'maintenance'],
        default: 'operational',
      },
      scope: {
        type: String,
        enum: ['global', 'verticals', 'tenants'],
        default: 'global',
      },
      targetVerticals: { type: [String], default: [] },
      targetTenantIds: { type: [String], default: [] },
      title: { type: String, trim: true, default: 'Scheduled Maintenance' },
      message: {
        type: String,
        trim: true,
        default: 'We are performing scheduled upgrades to improve performance. Your WhatsApp messages continue safely in the background.',
      },
      etaText: { type: String, trim: true, default: '' },
      startsAt: { type: Date, default: null },
      endsAt: { type: Date, default: null },
      allowFounderBypass: { type: Boolean, default: true },
      updatedBy: { type: String, trim: true, default: '' },
      updatedAt: { type: Date, default: Date.now },
    },
    announcement: {
      enabled: { type: Boolean, default: false },
      severity: { type: String, enum: ['info', 'warn', 'critical'], default: 'info' },
      text: { type: String, trim: true, default: '' },
      linkLabel: { type: String, trim: true, default: '' },
      linkUrl: { type: String, trim: true, default: '' },
      dismissible: { type: Boolean, default: true },
      updatedAt: { type: Date, default: Date.now },
    },
    verticalControls: {
      type: Map,
      of: VerticalControlSchema,
      default: () => buildDefaultVerticalControls(),
    },
    globalDisabledPages: { type: [String], default: [] },
    globalReadOnlyPages: { type: [String], default: [] },
    updatedBy: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

const PlatformRuntimeConfig =
  mongoose.models.PlatformRuntimeConfig ||
  mongoose.model<IPlatformRuntimeConfig>('PlatformRuntimeConfig', PlatformRuntimeConfigSchema);

export interface CachedPlatformRuntimeSnapshot {
  downtime: IPlatformDowntimeConfig;
  announcement: IPlatformAnnouncement;
  verticalControls: Record<string, IVerticalControlEntry>;
  globalDisabledPages: string[];
  globalReadOnlyPages: string[];
  updatedBy?: string;
  updatedAt: Date;
}

const RUNTIME_CACHE_TTL_MS = 10_000;
let runtimeCache: { value: CachedPlatformRuntimeSnapshot; expiresAt: number } | null = null;

function buildDefaultSnapshot(): CachedPlatformRuntimeSnapshot {
  const now = new Date();
  return {
    downtime: {
      mode: 'operational',
      scope: 'global',
      targetVerticals: [],
      targetTenantIds: [],
      title: 'Scheduled Maintenance',
      message:
        'We are performing scheduled upgrades to improve performance. Your WhatsApp messages continue safely in the background.',
      etaText: '',
      startsAt: null,
      endsAt: null,
      allowFounderBypass: true,
      updatedBy: '',
      updatedAt: now,
    },
    announcement: {
      enabled: false,
      severity: 'info',
      text: '',
      linkLabel: '',
      linkUrl: '',
      dismissible: true,
      updatedAt: now,
    },
    verticalControls: buildDefaultVerticalControls(),
    globalDisabledPages: [],
    globalReadOnlyPages: [],
    updatedBy: '',
    updatedAt: now,
  };
}

function normalizeSnapshot(rawDoc: any): CachedPlatformRuntimeSnapshot {
  const defaults = buildDefaultSnapshot();
  if (!rawDoc) return defaults;

  const vcRaw =
    rawDoc.verticalControls instanceof Map
      ? Object.fromEntries(rawDoc.verticalControls.entries())
      : rawDoc.verticalControls && typeof rawDoc.verticalControls === 'object'
        ? rawDoc.verticalControls
        : {};

  const mergedVerticals: Record<string, IVerticalControlEntry> = { ...defaults.verticalControls };
  for (const [k, v] of Object.entries(vcRaw)) {
    const key = normalizePlatformVerticalKey(k);
    const val = (v || {}) as Partial<IVerticalControlEntry>;
    mergedVerticals[key] = {
      enabled: val.enabled !== false,
      status: (val.status as PlatformVerticalStatus) || 'live',
      disabledPages: Array.isArray(val.disabledPages) ? val.disabledPages.map(String) : [],
      readOnlyPages: Array.isArray(val.readOnlyPages) ? val.readOnlyPages.map(String) : [],
      maintenanceMessage: typeof val.maintenanceMessage === 'string' ? val.maintenanceMessage : '',
    };
  }

  return {
    downtime: {
      mode: (rawDoc.downtime?.mode as PlatformDowntimeMode) || 'operational',
      scope: (rawDoc.downtime?.scope as PlatformDowntimeScope) || 'global',
      targetVerticals: Array.isArray(rawDoc.downtime?.targetVerticals)
        ? rawDoc.downtime.targetVerticals.map((s: any) => normalizePlatformVerticalKey(String(s)))
        : [],
      targetTenantIds: Array.isArray(rawDoc.downtime?.targetTenantIds)
        ? rawDoc.downtime.targetTenantIds.map(String)
        : [],
      title: String(rawDoc.downtime?.title || defaults.downtime.title),
      message: String(rawDoc.downtime?.message || defaults.downtime.message),
      etaText: String(rawDoc.downtime?.etaText || ''),
      startsAt: rawDoc.downtime?.startsAt ? new Date(rawDoc.downtime.startsAt) : null,
      endsAt: rawDoc.downtime?.endsAt ? new Date(rawDoc.downtime.endsAt) : null,
      allowFounderBypass: rawDoc.downtime?.allowFounderBypass !== false,
      updatedBy: String(rawDoc.downtime?.updatedBy || ''),
      updatedAt: rawDoc.downtime?.updatedAt ? new Date(rawDoc.downtime.updatedAt) : new Date(),
    },
    announcement: {
      enabled: Boolean(rawDoc.announcement?.enabled),
      severity: (rawDoc.announcement?.severity as AnnouncementSeverity) || 'info',
      text: String(rawDoc.announcement?.text || ''),
      linkLabel: String(rawDoc.announcement?.linkLabel || ''),
      linkUrl: String(rawDoc.announcement?.linkUrl || ''),
      dismissible: rawDoc.announcement?.dismissible !== false,
      updatedAt: rawDoc.announcement?.updatedAt ? new Date(rawDoc.announcement.updatedAt) : new Date(),
    },
    verticalControls: mergedVerticals,
    globalDisabledPages: Array.isArray(rawDoc.globalDisabledPages)
      ? rawDoc.globalDisabledPages.map(String)
      : [],
    globalReadOnlyPages: Array.isArray(rawDoc.globalReadOnlyPages)
      ? rawDoc.globalReadOnlyPages.map(String)
      : [],
    updatedBy: String(rawDoc.updatedBy || ''),
    updatedAt: rawDoc.updatedAt ? new Date(rawDoc.updatedAt) : new Date(),
  };
}

export function invalidatePlatformRuntimeConfigCache(): void {
  runtimeCache = null;
}

export async function getPlatformRuntimeConfig(forceRefresh = false): Promise<CachedPlatformRuntimeSnapshot> {
  if (!forceRefresh && runtimeCache && Date.now() < runtimeCache.expiresAt) {
    return runtimeCache.value;
  }

  if (mongoose.connection.readyState !== 1) {
    return buildDefaultSnapshot();
  }

  try {
    let doc = await PlatformRuntimeConfig.findOne({ key: 'global' }).lean();
    if (!doc) {
      doc = await PlatformRuntimeConfig.findOneAndUpdate(
        { key: 'global' },
        { $setOnInsert: { key: 'global', ...buildDefaultSnapshot() } },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean();
    }
    const snapshot = normalizeSnapshot(doc);
    runtimeCache = { value: snapshot, expiresAt: Date.now() + RUNTIME_CACHE_TTL_MS };
    return snapshot;
  } catch {
    return buildDefaultSnapshot();
  }
}

export default PlatformRuntimeConfig;
