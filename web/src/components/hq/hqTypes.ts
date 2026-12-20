export interface HqOwnerInfo {
  userId: string;
  email: string;
  name: string;
  role: 'PLATFORM_OWNER';
  totpVerified: boolean;
}

export interface HqOverview {
  totalTenants: number;
  activeTenants: number;
  activeHqSessions: number;
  uptimeSeconds: number;
  timestamp: string;
}

export type PlatformDowntimeMode = 'operational' | 'banner' | 'read_only' | 'maintenance';
export type PlatformDowntimeScope = 'global' | 'verticals' | 'tenants';
export type PlatformVerticalStatus = 'live' | 'beta' | 'maintenance' | 'hidden';
export type AnnouncementSeverity = 'info' | 'warn' | 'critical';

export interface VerticalControlEntry {
  enabled: boolean;
  status: PlatformVerticalStatus;
  disabledPages: string[];
  readOnlyPages: string[];
  maintenanceMessage?: string;
}

export interface PlatformRuntimeConfigData {
  downtime: {
    mode: PlatformDowntimeMode;
    scope: PlatformDowntimeScope;
    targetVerticals: string[];
    targetTenantIds: string[];
    title: string;
    message: string;
    etaText: string;
    startsAt?: string | null;
    endsAt?: string | null;
    allowFounderBypass: boolean;
    updatedBy?: string;
    updatedAt?: string;
  };
  announcement: {
    enabled: boolean;
    severity: AnnouncementSeverity;
    text: string;
    linkLabel: string;
    linkUrl: string;
    dismissible: boolean;
    updatedAt?: string;
  };
  verticalControls: Record<string, VerticalControlEntry>;
  globalDisabledPages: string[];
  globalReadOnlyPages: string[];
  updatedBy?: string;
  updatedAt?: string;
}

export interface VerticalPageCatalogEntry {
  label: string;
  pages: Array<{ id: string; label: string; category: string }>;
}

export interface HqWorkspaceRow {
  tenantId: string;
  name: string;
  slug: string;
  vertical: string;
  planTier: 'basic' | 'pro' | 'ultra' | 'custom' | 'standard_pro' | 'enterprise';
  billingStatus: string;
  subscriptionStatus: string;
  active: boolean;
  suspendedReason: string;
  hqNotes: string;
  supportAccessAllowed: boolean;
  walletBalanceInr: number;
  pipoCreditsRemaining: number;
  callingCreditsRemaining: number;
  channelsCount: number;
  channels: Array<{
    channelId: string;
    label: string;
    displayPhoneNumber: string;
    connectionMode: string;
    qualityRating: string;
    coexStatus: string;
    healthStatus: string;
    isDefault: boolean;
  }>;
  entitlements: {
    maxWhatsAppNumbers: number;
    maxAgentSeats: number;
    maxBranches?: number;
    maxRosterStaff?: number;
    hasMultiBranchRouting: boolean;
    hasCustomDomainAdapter: boolean;
    hasVoiceTranscription: boolean;
    disabledPages: string[];
    readOnlyPages: string[];
  };
  multiNumberEnabled: boolean;
  seatsCount: number;
  healthStatus: 'healthy' | 'degraded' | 'critical';
  lastActiveLoginAt?: string | null;
  createdAt?: string;
}

export interface HqOpsOverview {
  runtime: {
    nodeVersion: string;
    environment: string;
    uptimeSeconds: number;
    rssMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
    mongoConnected: boolean;
    redisAvailable: boolean;
    bullmqEnabled: boolean;
  };
  deadletters: {
    pending: number;
    unresolvable: number;
    replayed: number;
  };
  queues: {
    pending: number;
    processing: number;
    failed: number;
  };
  timestamp: string;
}

export interface HqDeadLetterItem {
  _id: string;
  tenantId: string | null;
  source: string;
  incomingPhoneNumberId: string;
  status: 'pending_replay' | 'processing' | 'replayed' | 'unresolvable';
  errorMessage: string;
  retryCount: number;
  maxRetries: number;
  createdAt: string;
  lastRetryAt?: string | null;
  resolvedAt?: string | null;
  payloadPreview: string;
}

export interface HqQueueJobItem {
  _id: string;
  tenantId: string;
  jobType: string;
  recipientPhone?: string;
  recipientBsuid?: string;
  channelPhoneNumberId?: string;
  status: 'pending' | 'processing' | 'sent' | 'failed' | 'cancelled';
  attempts: number;
  lastError?: string;
  scheduledAt: string;
  executedAt?: string;
  createdAt: string;
}

export function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatUptime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const days = Math.floor(s / 86400);
  const hrs = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (days > 0) return `${days}d ${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}
