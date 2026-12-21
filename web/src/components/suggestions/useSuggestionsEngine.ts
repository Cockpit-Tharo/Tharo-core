'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { apiClient } from '@/lib/api';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { Customer, MetaTemplate, TabType, Tenant } from '@/types';
import { IndustryVerticalId } from '@/config/verticals/types';
import { resolvePageGuidance, type PageGuideEntry } from './pageGuidanceCatalog';

export type WorkspaceActionType =
  | 'workflow_saved'
  | 'workflow_activated'
  | 'workflow_tested'
  | 'workflow_duplicated'
  | 'workflow_deleted'
  | 'run_retried'
  | 'run_cancelled'
  | 'template_created'
  | 'template_deleted'
  | 'templates_synced'
  | 'contacts_labeled'
  | 'contacts_imported'
  | 'contacts_enrolled_workflow'
  | 'campaign_launched'
  | 'message_sent'
  | 'salon_appointment_booked'
  | 'salon_appointment_updated'
  | 'salon_invoice_settled'
  | 'salon_po_created'
  | 'salon_po_received'
  | 'salon_payroll_updated'
  | 'salon_form_submitted'
  | 'salon_service_saved'
  | 'team_invite_sent'
  | 'whatsapp_channel_linked'
  | 'vertical_record_saved';

export interface WorkspaceActionEvent {
  type: WorkspaceActionType;
  timestamp: number;
  detail?: {
    targetName?: string;
    workflowId?: string;
    nodeId?: string;
    runId?: string;
    count?: number;
    enabled?: boolean;
    passed?: boolean;
    tags?: string;
  };
}

export interface StudioCommandPayload {
  command: 'open_simulator' | 'open_logs' | 'open_library' | 'open_node' | 'open_workflow';
  workflowId?: string;
  runId?: string;
  nodeId?: string;
  templateId?: string;
}

export interface WorkflowHealthItem {
  _id: string;
  name: string;
  enabled: boolean;
  triggerType: string;
  failedLast24h: number;
  lastFailedRunId: string | null;
  lastFailedAt: string | null;
  lastFailedNodeId: string | null;
  lastFailedNodeLabel: string | null;
  lastFailedMessage: string | null;
  activeWaitingRuns: number;
  stuckWaitingRuns: number;
  validatorErrorCount: number;
  validatorFirstErrorNodeId: string | null;
  validatorFirstErrorMessage: string | null;
}

export interface CustomersSummaryTelemetry {
  total: number;
  optedOut: number;
  tagged: number;
  unlabeled: number;
  awaiting: number;
  slaBreached: number;
}

export interface WorkflowHealthSummaryTelemetry {
  totalWorkflows: number;
  activeWorkflows: number;
  pausedWorkflows: number;
  failedLast24hTotal: number;
  activeWaitingTotal: number;
  stuckWaitingTotal: number;
  validatorErrorWorkflows: number;
}

export interface CampaignTelemetrySummary {
  _id: string;
  name: string;
  status: string;
  pauseReason?: string;
}

export interface ChannelHealthFlag {
  channelId: string;
  label: string;
  displayPhoneNumber: string;
  issue: 'billing_131042' | 'needs_reauth' | 'red_quality' | 'coex_14d' | 'coex_11d' | 'history_sync';
  daysInactive?: number;
  historySyncStatus?: string;
}

export interface ChannelsHealthTelemetry {
  totalChannels: number;
  coexChannelsCount: number;
  needsReauthCount: number;
  billingIssueCount: number;
  redQualityCount: number;
  coexWarning11dCount: number;
  coexCritical14dCount: number;
  pendingHistorySyncCount: number;
  flaggedChannels: ChannelHealthFlag[];
}

export interface TeamOnboardingTelemetry {
  pendingInvitesCount: number;
  membersWithoutLineCount: number;
}

export interface SalonVerticalTelemetry {
  vertical: 'salon';
  todayUnconfirmedAppointments: number;
  todayInChairCount: number;
  overdueAppointmentsCount: number;
  completedUnbilledCount: number;
  waitingWaitlistCount: number;
  lowStockCount: number;
  lowStockTopNames: string[];
  outOfStockCount: number;
  openPurchaseOrdersCount: number;
  pendingInvoicesCount: number;
  draftPayrollsCount: number;
  flaggedOrPendingFormsCount: number;
  servicesCount: number;
  staffCount: number;
  activePackagesCount: number;
}

export interface DentalVerticalTelemetry {
  vertical: 'dental';
  todayUnconfirmedAppointments: number;
  pendingLabOrdersCount: number;
  pendingInvoicesCount: number;
}

export interface RealEstateVerticalTelemetry {
  vertical: 'broker_os' | 'real_estate' | 'developer_os';
  overdueOrTodaySiteVisits: number;
  submittedLeadsCount: number;
  openRequirementsCount?: number;
  delayedMilestonesCount?: number;
}

export type VerticalOperationalTelemetry =
  | SalonVerticalTelemetry
  | DentalVerticalTelemetry
  | RealEstateVerticalTelemetry
  | { vertical: string };

export interface WeddingTelemetryMetrics {
  weddingId?: string;
  weddingTitle: string;
  isDemo: boolean;
  householdsCount: number;
  confirmedRsvp: number;
  pendingRsvp: number;
  roomsTotal: number;
  draftRooms: number;
  publishedRooms: number;
  audioPending: number;
  textPending: number;
  unlinkedNums: number;
  hostESignPending: boolean;
  pendingHostDesign: boolean;
  prepEnabled: boolean;
  wabaMode: string;
  wabaBrand: string;
  coExEnabled: boolean;
  approvedTemplatesCount: number;
  campaignsCount: number;
}

export interface WorkspaceStatusTelemetry {
  billingStatus: string;
  subscriptionStatus: string;
  allowMemberSelfConnectWhatsapp: boolean;
  canSelfConnectOwnLine: boolean;
  isAdminCaller: boolean;
  role: string;
}

export interface TelemetrySnapshot {
  customers: Customer[];
  customersSummary: CustomersSummaryTelemetry;
  workflowHealth: WorkflowHealthItem[];
  workflowSummary: WorkflowHealthSummaryTelemetry;
  templates: MetaTemplate[];
  campaigns: CampaignTelemetrySummary[];
  channelsSummary?: ChannelsHealthTelemetry;
  teamSummary?: TeamOnboardingTelemetry;
  workspaceStatus?: WorkspaceStatusTelemetry;
  verticalMetrics?: VerticalOperationalTelemetry;
  weddingMetrics?: WeddingTelemetryMetrics;
  fetchedAt: number;
  hadPartialError: boolean;
}

export type SuggestionCategory =
  | 'Chats'
  | 'Automate'
  | 'Templates'
  | 'Contacts'
  | 'Campaigns'
  | 'Account';

export interface SuggestionItem {
  id: string;
  phase: 'after' | 'urgent' | 'before' | 'opportunity';
  contextLabel: string;
  category: SuggestionCategory;
  title: string;
  description: string;
  actionLabel: string;
  targetTab: TabType;
  verticalSubTab?: string;
  weddingSubTab?: string;
  openSettingsSection?: 'integrations' | 'billing';
  externalUrl?: string;
  customer?: Customer;
  studioCommand?: StudioCommandPayload;
  relevantTabs: TabType[];
  relevantSubTabs?: string[];
  priorityScore: number;
}

export interface ReadinessItem {
  id: string;
  label: string;
  statusText: string;
  isReady: boolean;
  targetTab: TabType;
  verticalSubTab?: string;
  weddingSubTab?: string;
  openSettingsSection?: 'integrations' | 'billing';
}

export interface PlaybookStep {
  id: string;
  stage: 'Before' | 'During' | 'After';
  title: string;
  detail: string;
  actionLabel: string;
  targetTab: TabType;
  verticalSubTab?: string;
  weddingSubTab?: string;
  openSettingsSection?: 'integrations' | 'billing';
  studioCommand?: StudioCommandPayload;
  isSatisfied: boolean;
}

export interface VerticalPlaybook {
  id: 'lead_flow' | 'broadcast_cycle' | 'automation_cycle' | 'delivery_health';
  title: string;
  subtitle: string;
  steps: PlaybookStep[];
}

export interface ActiveWorkflowGuidance {
  tone: 'error' | 'warning' | 'ready' | 'live';
  summary: string;
  actionLabel: string;
  actionKind: 'focus_node' | 'save' | 'open_logs' | 'open_simulator' | 'activate' | 'open_contacts';
  nodeId?: string;
  runId?: string;
}

interface PersistedSuggestionsState {
  dismissedIds: string[];
  completedIds: string[];
  snoozedUntilById: Record<string, number>;
  autoSurfaceAfterActions: boolean;
  popupSuppressed: boolean;
  autoGuideWhenStuck: boolean;
  mutedGuidePages: string[];
}

const TELEMETRY_TTL_MS = 20_000;
const ACTION_EVENT_NAME = 'tharo:action_completed';
const PREFS_UPDATED_EVENT = 'tharo:suggestions_prefs_updated';
const STUDIO_COMMAND_EVENT_NAME = 'tharo:automation_command';

const telemetryCache = new Map<string, TelemetrySnapshot>();
const inFlightTelemetry = new Map<string, Promise<TelemetrySnapshot>>();

let lastRecordedAction: WorkspaceActionEvent | null = null;
let actionCounter = 0;
let pendingStudioCommand: StudioCommandPayload | null = null;

const DEFAULT_PERSISTED_STATE: PersistedSuggestionsState = {
  dismissedIds: [],
  completedIds: [],
  snoozedUntilById: {},
  autoSurfaceAfterActions: true,
  popupSuppressed: false,
  autoGuideWhenStuck: true,
  mutedGuidePages: [],
};

function getStorageKey(tenantId: string): string {
  return `tharo_suggestions_state_v1_${tenantId}`;
}

function readPersistedState(tenantId: string | undefined): PersistedSuggestionsState {
  if (!tenantId || typeof window === 'undefined') return DEFAULT_PERSISTED_STATE;
  try {
    const raw = localStorage.getItem(getStorageKey(tenantId));
    if (!raw) return DEFAULT_PERSISTED_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedSuggestionsState>;
    return {
      dismissedIds: Array.isArray(parsed.dismissedIds) ? parsed.dismissedIds : [],
      completedIds: Array.isArray(parsed.completedIds) ? parsed.completedIds : [],
      snoozedUntilById:
        parsed.snoozedUntilById && typeof parsed.snoozedUntilById === 'object'
          ? parsed.snoozedUntilById
          : {},
      autoSurfaceAfterActions:
        typeof parsed.autoSurfaceAfterActions === 'boolean' ? parsed.autoSurfaceAfterActions : true,
      popupSuppressed:
        typeof parsed.popupSuppressed === 'boolean' ? parsed.popupSuppressed : false,
      autoGuideWhenStuck:
        typeof parsed.autoGuideWhenStuck === 'boolean' ? parsed.autoGuideWhenStuck : true,
      mutedGuidePages: Array.isArray(parsed.mutedGuidePages) ? parsed.mutedGuidePages : [],
    };
  } catch {
    return DEFAULT_PERSISTED_STATE;
  }
}

function writePersistedState(tenantId: string | undefined, state: PersistedSuggestionsState): void {
  if (!tenantId || typeof window === 'undefined') return;
  try {
    localStorage.setItem(getStorageKey(tenantId), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
  window.dispatchEvent(new CustomEvent(PREFS_UPDATED_EVENT, { detail: { tenantId, state } }));
}

export function emitWorkspaceAction(
  type: WorkspaceActionType,
  detail?: WorkspaceActionEvent['detail']
): void {
  const eventPayload: WorkspaceActionEvent = {
    type,
    timestamp: Date.now(),
    detail,
  };
  lastRecordedAction = eventPayload;
  actionCounter += 1;

  if (type !== 'message_sent') {
    telemetryCache.clear();
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ACTION_EVENT_NAME, { detail: eventPayload }));
  }
}

export function dispatchStudioCommand(payload: StudioCommandPayload): void {
  pendingStudioCommand = payload;
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(STUDIO_COMMAND_EVENT_NAME, { detail: payload }));
}

export function consumePendingStudioCommand(): StudioCommandPayload | null {
  const cmd = pendingStudioCommand;
  pendingStudioCommand = null;
  return cmd;
}

export function getActiveWorkflowNextStep(params: {
  workflowId: string;
  enabled: boolean;
  dirty: boolean;
  errorCount: number;
  firstErrorNodeId?: string;
  firstErrorMessage?: string;
  testedPassed?: boolean;
  health?: WorkflowHealthItem;
}): ActiveWorkflowGuidance {
  if (params.errorCount > 0) {
    return {
      tone: 'error',
      summary:
        params.firstErrorMessage ||
        `${params.errorCount} step configuration ${params.errorCount === 1 ? 'issue needs' : 'issues need'} attention before activation`,
      actionLabel: params.firstErrorNodeId ? 'Inspect Step' : 'Check Issues',
      actionKind: 'focus_node',
      nodeId: params.firstErrorNodeId,
    };
  }
  if (params.dirty) {
    return {
      tone: 'warning',
      summary: 'Unsaved canvas changes. Save before testing or switching tabs',
      actionLabel: 'Save Flow',
      actionKind: 'save',
    };
  }
  if (params.health && params.health.failedLast24h > 0) {
    return {
      tone: 'error',
      summary: `${params.health.failedLast24h} run${params.health.failedLast24h === 1 ? '' : 's'} failed in last 24h`,
      actionLabel: 'Inspect Failure',
      actionKind: 'open_logs',
      runId: params.health.lastFailedRunId || undefined,
    };
  }
  if (!params.enabled && params.testedPassed) {
    return {
      tone: 'ready',
      summary: 'Simulation passed cleanly. Ready to turn Live',
      actionLabel: 'Activate Flow',
      actionKind: 'activate',
    };
  }
  if (!params.enabled) {
    return {
      tone: 'warning',
      summary: 'Draft is paused. Run a dry simulation before turning it Live',
      actionLabel: 'Run Test',
      actionKind: 'open_simulator',
    };
  }
  return {
    tone: 'live',
    summary: 'Workflow is Live. Enroll saved contacts or watch incoming runs',
    actionLabel: 'Enroll Contacts',
    actionKind: 'open_contacts',
  };
}

async function fetchWeddingTelemetrySnapshot(): Promise<TelemetrySnapshot> {
  const emptySnapshot: TelemetrySnapshot = {
    customers: [],
    customersSummary: { total: 0, optedOut: 0, tagged: 0, unlabeled: 0, awaiting: 0, slaBreached: 0 },
    workflowHealth: [],
    workflowSummary: {
      totalWorkflows: 4,
      activeWorkflows: 4,
      pausedWorkflows: 0,
      failedLast24hTotal: 0,
      activeWaitingTotal: 0,
      stuckWaitingTotal: 0,
      validatorErrorWorkflows: 0,
    },
    templates: [],
    campaigns: [],
    fetchedAt: Date.now(),
    hadPartialError: false,
  };

  try {
    interface WeddingSummaryRaw {
      _id?: string;
      title?: string;
      isDemo?: boolean;
      hostESign?: { approved?: boolean };
      eSignApproval?: { approved?: boolean };
      hostDesignRequest?: { status?: string };
      rsvpConfig?: { prepReminderEnabled?: boolean };
    }
    interface WeddingsListRes {
      weddings?: WeddingSummaryRaw[];
      demoWedding?: WeddingSummaryRaw | null;
    }
    interface WeddingRoomRaw {
      visibility?: string;
    }
    interface WeddingReplyItemRaw {
      hasUnreviewedReply?: boolean;
    }
    interface WeddingTriageRes {
      audioReplies?: WeddingReplyItemRaw[];
      textReplies?: WeddingReplyItemRaw[];
      unlinkedNumbers?: unknown[];
    }
    interface WeddingHouseholdRaw {
      rsvpStatus?: string;
    }
    interface WeddingWabaConfigRes {
      mode?: string;
      brandName?: string;
      coExEnabled?: boolean;
    }
    interface WeddingTemplateRaw {
      status?: string;
    }

    let weddingsRes: WeddingsListRes;
    try {
      weddingsRes = await weddingApiFetch<WeddingsListRes>('/planner/weddings');
    } catch {
      await weddingApiFetch('/auth/dev-bootstrap', { method: 'POST' }).catch(() => null);
      weddingsRes = await weddingApiFetch<WeddingsListRes>('/planner/weddings');
    }
    const list: WeddingSummaryRaw[] = weddingsRes?.weddings || [];
    const demo: WeddingSummaryRaw | null = weddingsRes?.demoWedding || null;
    const allKnown = demo ? [...list, demo] : list;
    const activeId =
      (typeof window !== 'undefined' && window.localStorage.getItem('tharo_wedding_active_id')) ||
      String((list.find((w) => !w.isDemo) || list[0] || demo)?._id || '');
    const selected = allKnown.find((w) => String(w._id) === activeId) || list[0] || demo || null;
    if (!selected?._id) return emptySnapshot;

    const wid = encodeURIComponent(String(selected._id));
    const [hhRes, rmRes, trRes, wbRes, tplRes, cmpRes] = await Promise.allSettled([
      weddingApiFetch<{ households?: WeddingHouseholdRaw[] }>(`/planner/weddings/${wid}/households`),
      weddingApiFetch<{ rooms?: WeddingRoomRaw[] }>(`/planner/weddings/${wid}/rooms`),
      weddingApiFetch<WeddingTriageRes>(`/planner/weddings/${wid}/replies/triage`),
      weddingApiFetch<WeddingWabaConfigRes>('/planner/waba-config'),
      weddingApiFetch<{ templates?: WeddingTemplateRaw[] }>('/planner/templates'),
      weddingApiFetch<{ campaigns?: unknown[] }>(`/planner/weddings/${wid}/campaigns`),
    ]);

    const hadPartialError = [hhRes, rmRes, trRes, wbRes, tplRes, cmpRes].some((r) => r.status === 'rejected');
    const households: WeddingHouseholdRaw[] = hhRes.status === 'fulfilled' ? hhRes.value.households || [] : [];
    const rooms: WeddingRoomRaw[] = rmRes.status === 'fulfilled' ? rmRes.value.rooms || [] : [];
    const triage: WeddingTriageRes = trRes.status === 'fulfilled' ? trRes.value : {};
    const waba: WeddingWabaConfigRes = wbRes.status === 'fulfilled' ? wbRes.value : {};
    const tpls: WeddingTemplateRaw[] = tplRes.status === 'fulfilled' ? tplRes.value.templates || [] : [];
    const cmps = cmpRes.status === 'fulfilled' ? cmpRes.value.campaigns || [] : [];

    const draftRooms = rooms.filter((r) => r.visibility === 'draft_assigned').length;
    const publishedRooms = rooms.filter(
      (r) => r.visibility === 'published' || r.visibility === 'checked_in'
    ).length;
    const audioPending = (triage?.audioReplies || []).filter((x) => x.hasUnreviewedReply).length;
    const textPending = (triage?.textReplies || []).filter((x) => x.hasUnreviewedReply).length;
    const unlinkedNums = (triage?.unlinkedNumbers || []).length;
    const pendingRsvp = households.filter((h) => h.rsvpStatus === 'pending').length;
    const confirmedRsvp = households.filter(
      (h) => h.rsvpStatus === 'confirmed' || h.rsvpStatus === 'partial'
    ).length;

    return {
      ...emptySnapshot,
      hadPartialError,
      weddingMetrics: {
        weddingId: String(selected._id),
        weddingTitle: selected.title || 'Wedding Studio',
        isDemo: Boolean(selected.isDemo),
        householdsCount: households.length,
        confirmedRsvp,
        pendingRsvp,
        roomsTotal: rooms.length,
        draftRooms,
        publishedRooms,
        audioPending,
        textPending,
        unlinkedNums,
        hostESignPending: !(selected.hostESign?.approved || selected.eSignApproval?.approved),
        pendingHostDesign: selected.hostDesignRequest?.status === 'pending',
        prepEnabled: selected.rsvpConfig?.prepReminderEnabled !== false,
        wabaMode: waba?.mode || 'platform_shared',
        wabaBrand: waba?.mode === 'agency_waba' ? waba.brandName || 'Own WABA' : 'Wedding Invite',
        coExEnabled: waba?.coExEnabled !== false,
        approvedTemplatesCount: tpls.filter((t) => t.status === 'APPROVED').length,
        campaignsCount: cmps.length,
      },
      fetchedAt: Date.now(),
    };
  } catch {
    return { ...emptySnapshot, hadPartialError: true };
  }
}

async function fetchTenantTelemetry(
  tenant: Tenant,
  force = false,
  activeVertical?: IndustryVerticalId | string,
  branchId?: string
): Promise<TelemetrySnapshot> {
  let weddingSuffix = '';
  if (activeVertical === 'wedding_os' && typeof window !== 'undefined') {
    try {
      weddingSuffix = `:${window.localStorage.getItem('tharo_wedding_active_id') || 'default'}`;
    } catch {
      weddingSuffix = ':default';
    }
  }
  const verticalKey = activeVertical || tenant.vertical || 'general';
  const branchKey = branchId || 'main';
  const userScope =
    typeof window !== 'undefined'
      ? ((window.localStorage.getItem('tharo_user_email') ||
          window.localStorage.getItem('tharo_user_name') ||
          window.localStorage.getItem('tharo_user_role') ||
          'anon')
          .trim()
          .toLowerCase() || 'anon')
      : 'anon';
  const cacheKey =
    verticalKey === 'wedding_os'
      ? `${tenant.id}:wedding_os:${userScope}${weddingSuffix}`
      : `${tenant.id}:${verticalKey}:${branchKey}:${userScope}`;

  const cached = telemetryCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.fetchedAt < TELEMETRY_TTL_MS) {
    return cached;
  }

  const existingPromise = inFlightTelemetry.get(cacheKey);
  if (!force && existingPromise) {
    return existingPromise;
  }

  if (verticalKey === 'wedding_os') {
    const wedPromise = fetchWeddingTelemetrySnapshot().then((snap) => {
      telemetryCache.set(cacheKey, snap);
      return snap;
    });
    inFlightTelemetry.set(cacheKey, wedPromise);
    try {
      return await wedPromise;
    } finally {
      inFlightTelemetry.delete(cacheKey);
    }
  }

  const loadPromise = (async (): Promise<TelemetrySnapshot> => {
    try {
      const qs = new URLSearchParams();
      if (verticalKey) qs.set('vertical', String(verticalKey));
      if (branchKey) qs.set('branchId', branchKey);
      if (force) qs.set('force', '1');

      const unified = await apiClient<{
        customers?: Customer[];
        customersSummary?: CustomersSummaryTelemetry;
        workflowHealth?: WorkflowHealthItem[];
        workflowSummary?: WorkflowHealthSummaryTelemetry;
        templates?: MetaTemplate[];
        campaigns?: CampaignTelemetrySummary[];
        channels?: ChannelsHealthTelemetry;
        team?: TeamOnboardingTelemetry;
        workspace?: WorkspaceStatusTelemetry;
        verticalMetrics?: VerticalOperationalTelemetry;
      }>(`/api/suggestions/telemetry?${qs.toString()}`);

      const wfHealthList = Array.isArray(unified?.workflowHealth) ? unified.workflowHealth : [];
      const wfSummary: WorkflowHealthSummaryTelemetry = unified?.workflowSummary ?? {
        totalWorkflows: wfHealthList.length,
        activeWorkflows: wfHealthList.filter((w) => w.enabled).length,
        pausedWorkflows: wfHealthList.filter((w) => !w.enabled).length,
        failedLast24hTotal: wfHealthList.reduce((acc, w) => acc + w.failedLast24h, 0),
        activeWaitingTotal: wfHealthList.reduce((acc, w) => acc + w.activeWaitingRuns, 0),
        stuckWaitingTotal: wfHealthList.reduce((acc, w) => acc + w.stuckWaitingRuns, 0),
        validatorErrorWorkflows: wfHealthList.filter((w) => w.validatorErrorCount > 0).length,
      };

      const snapshot: TelemetrySnapshot = {
        customers: Array.isArray(unified?.customers) ? unified.customers : [],
        customersSummary: unified?.customersSummary ?? {
          total: 0,
          optedOut: 0,
          tagged: 0,
          unlabeled: 0,
          awaiting: 0,
          slaBreached: 0,
        },
        workflowHealth: wfHealthList,
        workflowSummary: wfSummary,
        templates: Array.isArray(unified?.templates) ? unified.templates : [],
        campaigns: Array.isArray(unified?.campaigns) ? unified.campaigns : [],
        channelsSummary: unified?.channels,
        teamSummary: unified?.team,
        workspaceStatus: unified?.workspace,
        verticalMetrics: unified?.verticalMetrics,
        fetchedAt: Date.now(),
        hadPartialError: false,
      };

      telemetryCache.set(cacheKey, snapshot);
      return snapshot;
    } catch {
      // Safe fallback to legacy granular endpoints if telemetry aggregator is temporarily unreachable
      const results = await Promise.allSettled([
        apiClient(`/api/customers?tenantId=${tenant.id}&limit=25`),
        apiClient(`/api/customers/summary?tenantId=${tenant.id}`),
        apiClient('/api/workflows/health'),
        apiClient(`/api/tenants/${tenant.slug}/templates`),
        apiClient('/api/campaigns'),
      ]);

      const customersRes =
        results[0].status === 'fulfilled'
          ? (results[0].value as { customers?: Customer[]; total?: number })
          : null;
      const summaryRes =
        results[1].status === 'fulfilled'
          ? (results[1].value as { summary?: CustomersSummaryTelemetry })
          : null;
      const wfHealthRes =
        results[2].status === 'fulfilled'
          ? (results[2].value as { summary?: WorkflowHealthSummaryTelemetry; workflows?: WorkflowHealthItem[] })
          : null;
      const templatesRes =
        results[3].status === 'fulfilled'
          ? (results[3].value as { templates?: MetaTemplate[] })
          : null;
      const campaignsRes =
        results[4].status === 'fulfilled'
          ? (results[4].value as { campaigns?: CampaignTelemetrySummary[] })
          : null;

      const customers = Array.isArray(customersRes?.customers) ? customersRes.customers : [];
      const wfHealthList = Array.isArray(wfHealthRes?.workflows) ? wfHealthRes.workflows : [];
      const snapshot: TelemetrySnapshot = {
        customers,
        customersSummary: summaryRes?.summary ?? {
          total: typeof customersRes?.total === 'number' ? customersRes.total : customers.length,
          optedOut: customers.filter((c) => c.optOut).length,
          tagged: customers.filter((c) => !c.optOut && Array.isArray(c.tags) && c.tags.length > 0).length,
          unlabeled: customers.filter((c) => !c.optOut && (!Array.isArray(c.tags) || c.tags.length === 0)).length,
          awaiting: customers.filter((c) => !c.optOut && (c.slaBreached || c.chatStatus === 'awaiting_reply')).length,
          slaBreached: customers.filter((c) => !c.optOut && c.slaBreached).length,
        },
        workflowHealth: wfHealthList,
        workflowSummary: wfHealthRes?.summary ?? {
          totalWorkflows: wfHealthList.length,
          activeWorkflows: wfHealthList.filter((w) => w.enabled).length,
          pausedWorkflows: wfHealthList.filter((w) => !w.enabled).length,
          failedLast24hTotal: wfHealthList.reduce((acc, w) => acc + w.failedLast24h, 0),
          activeWaitingTotal: wfHealthList.reduce((acc, w) => acc + w.activeWaitingRuns, 0),
          stuckWaitingTotal: wfHealthList.reduce((acc, w) => acc + w.stuckWaitingRuns, 0),
          validatorErrorWorkflows: wfHealthList.filter((w) => w.validatorErrorCount > 0).length,
        },
        templates: Array.isArray(templatesRes?.templates) ? templatesRes.templates : [],
        campaigns: Array.isArray(campaignsRes?.campaigns) ? campaignsRes.campaigns : [],
        fetchedAt: Date.now(),
        hadPartialError: true,
      };
      telemetryCache.set(cacheKey, snapshot);
      return snapshot;
    }
  })();

  inFlightTelemetry.set(cacheKey, loadPromise);
  try {
    return await loadPromise;
  } finally {
    inFlightTelemetry.delete(cacheKey);
  }
}

function getVerticalDomainCopy(vertical: IndustryVerticalId | string | undefined): {
  workspaceLabel: string;
  leadNoun: string;
  leadPlural: string;
  leadPluralTitle: string;
  bookingNoun: string;
  verticalTab: TabType;
  verticalTabLabel: string;
  starterLeadTemplateId: string;
} {
  switch (vertical) {
    case 'dental':
      return {
        workspaceLabel: 'Dental Clinic',
        leadNoun: 'patient',
        leadPlural: 'patients',
        leadPluralTitle: 'Patients',
        bookingNoun: 'chair consultation',
        verticalTab: 'dental',
        verticalTabLabel: 'Dental Clinic',
        starterLeadTemplateId: 'starter_dental_recall',
      };
    case 'salon':
      return {
        workspaceLabel: 'Salon & Spa',
        leadNoun: 'client',
        leadPlural: 'clients',
        leadPluralTitle: 'Clients',
        bookingNoun: 'appointment booking',
        verticalTab: 'salon',
        verticalTabLabel: 'Salon & Spa',
        starterLeadTemplateId: 'starter_salon_booking_intake',
      };
    case 'developer_os':
      return {
        workspaceLabel: 'Property Developer',
        leadNoun: 'prospect',
        leadPlural: 'prospects',
        leadPluralTitle: 'Prospects',
        bookingNoun: 'site visit booking',
        verticalTab: 'developer_os',
        verticalTabLabel: 'Developer OS',
        starterLeadTemplateId: 'starter_re_site_visit',
      };
    case 'broker_os':
      return {
        workspaceLabel: 'Channel Partner',
        leadNoun: 'buyer lead',
        leadPlural: 'buyer leads',
        leadPluralTitle: 'Buyer Leads',
        bookingNoun: 'site visit',
        verticalTab: 'broker_os',
        verticalTabLabel: 'Broker OS',
        starterLeadTemplateId: 'starter_re_site_visit',
      };
    case 'real_estate':
      return {
        workspaceLabel: 'Real Estate',
        leadNoun: 'buyer lead',
        leadPlural: 'buyer leads',
        leadPluralTitle: 'Buyer Leads',
        bookingNoun: 'site visit',
        verticalTab: 'real_estate',
        verticalTabLabel: 'Properties',
        starterLeadTemplateId: 'starter_re_site_visit',
      };
    case 'wedding_os':
      return {
        workspaceLabel: 'Event Planner OS',
        leadNoun: 'household',
        leadPlural: 'households',
        leadPluralTitle: 'Households',
        bookingNoun: 'ceremony & stay',
        verticalTab: 'wedding_os',
        verticalTabLabel: 'Planner Cockpit',
        starterLeadTemplateId: 'tharo_wedding_invite_v1',
      };
    default:
      return {
        workspaceLabel: 'Business Workspace',
        leadNoun: 'customer',
        leadPlural: 'customers',
        leadPluralTitle: 'Customers',
        bookingNoun: 'follow-up session',
        verticalTab: 'calendar',
        verticalTabLabel: 'Calendar',
        starterLeadTemplateId: 'starter_ctwa_concierge',
      };
  }
}

function getRemainingWindowHours(lastMessageAt: string | undefined, referenceMs: number): number | null {
  if (!lastMessageAt) return null;
  const elapsedMs = referenceMs - new Date(lastMessageAt).getTime();
  if (Number.isNaN(elapsedMs) || elapsedMs < 0) return null;
  const remaining = (24 * 3600 * 1000 - elapsedMs) / (3600 * 1000);
  if (remaining <= 0) return 0;
  return Math.max(1, Math.round(remaining));
}

function buildPostActionSuggestion(
  event: WorkspaceActionEvent,
  domainCopy: ReturnType<typeof getVerticalDomainCopy>,
  hasApprovedTemplates: boolean
): SuggestionItem | null {
  const targetName = event.detail?.targetName ? `"${event.detail.targetName}"` : 'your workflow';
  const workflowId = event.detail?.workflowId;
  switch (event.type) {
    case 'workflow_saved':
      return {
        id: 'post_workflow_saved_test',
        phase: 'after',
        contextLabel: 'After saving workflow',
        category: 'Automate',
        title: event.detail?.enabled ? `Test ${targetName}` : `Test ${targetName} Before Activating`,
        description: event.detail?.enabled
          ? 'Your changes are saved live. Run a dry simulation trace or monitor incoming runs.'
          : 'Simulate an inbound reply in Studio first so every branch behaves as intended.',
        actionLabel: 'Test Workflow',
        targetTab: 'automation',
        studioCommand: { command: 'open_simulator', workflowId },
        relevantTabs: ['automation', 'contacts', 'chats'],
        priorityScore: 95,
      };
    case 'workflow_tested':
      if (event.detail?.passed === false) {
        return {
          id: 'post_workflow_tested_fix',
          phase: 'urgent',
          contextLabel: 'Simulation blocked',
          category: 'Automate',
          title: `Fix Failing Step in ${targetName}`,
          description: 'Review highlighted diagnostic errors on the canvas before activating live traffic.',
          actionLabel: 'Inspect Step',
          targetTab: 'automation',
          studioCommand: { command: 'open_workflow', workflowId },
          relevantTabs: ['automation'],
          priorityScore: 97,
        };
      }
      return {
        id: 'post_workflow_tested_enroll',
        phase: 'after',
        contextLabel: 'Simulation passed',
        category: 'Contacts',
        title: `Enroll ${domainCopy.leadPluralTitle} Into ${targetName}`,
        description: 'Dry simulation completed cleanly. Toggle the workflow Live in Studio, then enroll selected contacts.',
        actionLabel: 'Open Contacts',
        targetTab: 'contacts',
        relevantTabs: ['automation', 'contacts'],
        priorityScore: 93,
      };
    case 'workflow_activated':
      return {
        id: 'post_workflow_activated_contacts',
        phase: 'after',
        contextLabel: 'Workflow now live',
        category: 'Contacts',
        title: `Run ${targetName} on Existing Contacts`,
        description: 'New matching events now fire automatically. Select tagged contacts to trigger this flow right away.',
        actionLabel: 'Enroll Contacts',
        targetTab: 'contacts',
        relevantTabs: ['automation', 'contacts'],
        priorityScore: 94,
      };
    case 'workflow_duplicated':
      return {
        id: 'post_workflow_duplicated',
        phase: 'after',
        contextLabel: 'After duplicating workflow',
        category: 'Automate',
        title: `Customize Copy ${targetName} and Test`,
        description: 'Review trigger keywords or tags so the copy does not conflict with existing flows, then save and test.',
        actionLabel: 'Open Studio',
        targetTab: 'automation',
        studioCommand: { command: 'open_simulator', workflowId },
        relevantTabs: ['automation'],
        priorityScore: 90,
      };
    case 'run_retried':
      return {
        id: 'post_run_retried',
        phase: 'after',
        contextLabel: 'After retrying run',
        category: 'Automate',
        title: 'Verify Recovered Run Output',
        description: 'Confirm the retried execution completed its remaining steps cleanly in Execution History.',
        actionLabel: 'Inspect Run Logs',
        targetTab: 'automation',
        studioCommand: { command: 'open_logs', workflowId, runId: event.detail?.runId },
        relevantTabs: ['automation'],
        priorityScore: 91,
      };
    case 'template_created':
    case 'templates_synced':
      return {
        id: 'post_template_segment_contacts',
        phase: 'after',
        contextLabel: 'After updating templates',
        category: 'Contacts',
        title: 'Prepare Recipient Labels for Dispatch',
        description: hasApprovedTemplates
          ? 'Approved templates are ready. Confirm contact tags before scheduling a campaign or flow.'
          : 'While Meta reviews your submission, group destination contacts cleanly in Contacts.',
        actionLabel: 'Open Contacts',
        targetTab: 'contacts',
        relevantTabs: ['templates', 'contacts', 'broadcast'],
        priorityScore: 92,
      };
    case 'contacts_imported':
    case 'contacts_labeled':
      return {
        id: 'post_contacts_labeled_broadcast',
        phase: 'after',
        contextLabel:
          event.type === 'contacts_imported' ? 'After importing contacts' : 'After tagging contacts',
        category: 'Campaigns',
        title: 'Launch Campaign or Workflow for Tagged Group',
        description: `${event.detail?.count ? `${event.detail.count} contact(s) updated. ` : ''}Schedule a paced broadcast or enroll these contacts in Studio.`,
        actionLabel: hasApprovedTemplates ? 'Create Campaign' : 'Check Templates',
        targetTab: hasApprovedTemplates ? 'broadcast' : 'templates',
        relevantTabs: ['contacts', 'broadcast', 'templates', 'automation'],
        priorityScore: 93,
      };
    case 'contacts_enrolled_workflow':
      return {
        id: 'post_enrolled_check_logs',
        phase: 'after',
        contextLabel: 'After enrolling contacts',
        category: 'Automate',
        title: 'Inspect Live Execution Run Logs',
        description: `${event.detail?.count ? `${event.detail.count} contact(s) enrolled. ` : ''}Verify dispatched steps and confirm zero node errors.`,
        actionLabel: 'Open Run Logs',
        targetTab: 'automation',
        studioCommand: { command: 'open_logs', workflowId },
        relevantTabs: ['contacts', 'automation'],
        priorityScore: 94,
      };
    case 'campaign_launched':
      return {
        id: 'post_campaign_watch_chats',
        phase: 'after',
        contextLabel: 'After launching broadcast',
        category: 'Chats',
        title: 'Handle Incoming Campaign Replies',
        description: 'Replies open a free 24-hour conversation window. Respond promptly in Chats to convert leads.',
        actionLabel: 'Open Chats',
        targetTab: 'chats',
        relevantTabs: ['broadcast', 'chats'],
        priorityScore: 94,
      };
    case 'message_sent':
      return {
        id: 'post_message_next_booking',
        phase: 'after',
        contextLabel: 'After replying to lead',
        category: 'Account',
        title: `Update ${domainCopy.bookingNoun} or Tag Contact`,
        description: `Once a ${domainCopy.leadNoun} confirms timing, record the schedule in ${domainCopy.verticalTabLabel}.`,
        actionLabel: `Open ${domainCopy.verticalTabLabel}`,
        targetTab: domainCopy.verticalTab,
        verticalSubTab: domainCopy.verticalTab === 'salon' ? 'schedule' : undefined,
        relevantTabs: ['chats'],
        relevantSubTabs: ['schedule', 'appointments', 'site_visits'],
        priorityScore: 72,
      };
    case 'salon_appointment_booked':
      return {
        id: 'post_salon_appt_booked',
        phase: 'after',
        contextLabel: 'Appointment scheduled',
        category: 'Account',
        title: 'Verify Digital Consent or Prep Confirmation',
        description: 'Ensure chemical or skin allergy patch forms are signed before chair time, or assign walk-ins.',
        actionLabel: 'Check Forms',
        targetTab: 'salon',
        verticalSubTab: 'forms',
        relevantTabs: ['salon'],
        relevantSubTabs: ['schedule', 'waitlist', 'forms'],
        priorityScore: 88,
      };
    case 'salon_appointment_updated':
      return {
        id: 'post_salon_appt_updated',
        phase: 'after',
        contextLabel: 'Visit status updated',
        category: 'Account',
        title: 'Proceed to POS Checkout When Chair Finishes',
        description: 'Open POS Checkout to bill services, retail add-ons, GST split tenders, and stylist commissions together.',
        actionLabel: 'Open POS Checkout',
        targetTab: 'salon',
        verticalSubTab: 'pos',
        relevantTabs: ['salon'],
        relevantSubTabs: ['schedule', 'pos'],
        priorityScore: 86,
      };
    case 'salon_invoice_settled':
      return {
        id: 'post_salon_invoice_settled',
        phase: 'after',
        contextLabel: 'Invoice settled',
        category: 'Account',
        title: 'Review Retail Stock & Monthly Commissions',
        description: 'Settled GST bills deduct retail stock and accrue stylist commissions automatically.',
        actionLabel: 'View Invoices',
        targetTab: 'salon',
        verticalSubTab: 'invoices',
        relevantTabs: ['salon'],
        relevantSubTabs: ['pos', 'invoices', 'inventory', 'payroll'],
        priorityScore: 84,
      };
    case 'salon_po_created':
      return {
        id: 'post_salon_po_created',
        phase: 'after',
        contextLabel: 'Purchase order staged',
        category: 'Account',
        title: 'Receive Stock via GRN When Delivery Arrives',
        description: 'Once supplier cartons arrive, record received quantities and batch expiry inside Inventory.',
        actionLabel: 'Open Inventory',
        targetTab: 'salon',
        verticalSubTab: 'inventory',
        relevantTabs: ['salon'],
        relevantSubTabs: ['inventory', 'expenses'],
        priorityScore: 85,
      };
    case 'salon_po_received':
      return {
        id: 'post_salon_po_received',
        phase: 'after',
        contextLabel: 'Stock & GRN received',
        category: 'Account',
        title: 'Confirm Supplier Expense Entry',
        description: 'Verify vendor payment and GST input credit recorded cleanly inside Salon Expenses.',
        actionLabel: 'Open Expenses',
        targetTab: 'salon',
        verticalSubTab: 'expenses',
        relevantTabs: ['salon'],
        relevantSubTabs: ['inventory', 'expenses'],
        priorityScore: 83,
      };
    case 'salon_payroll_updated':
      return {
        id: 'post_salon_payroll_updated',
        phase: 'after',
        contextLabel: 'Payroll draft updated',
        category: 'Account',
        title: 'Disburse Staff Payout & Record Expense',
        description: 'Verify attendance deductions and POS commissions before finalizing monthly staff payouts.',
        actionLabel: 'Open Payroll',
        targetTab: 'salon',
        verticalSubTab: 'payroll',
        relevantTabs: ['salon'],
        relevantSubTabs: ['payroll', 'staff', 'expenses'],
        priorityScore: 84,
      };
    case 'team_invite_sent':
      return {
        id: 'post_team_invite_sent',
        phase: 'after',
        contextLabel: 'Team invite sent',
        category: 'Account',
        title: 'Monitor Personal WhatsApp Linking',
        description: 'When your rep accepts the invite, they can link their own WhatsApp Business number via CoEx QR inside Settings.',
        actionLabel: 'Manage Team Channels',
        targetTab: 'connectors',
        openSettingsSection: 'integrations',
        relevantTabs: ['connectors', domainCopy.verticalTab],
        priorityScore: 89,
      };
    case 'whatsapp_channel_linked':
      return {
        id: 'post_whatsapp_channel_linked',
        phase: 'after',
        contextLabel: 'WhatsApp number connected',
        category: 'Templates',
        title: 'Sync WABA Templates & Verify 24h History Import',
        description: 'Meta templates are scoped per WABA. Pull existing templates or clone workspace templates onto this line.',
        actionLabel: 'Open Templates',
        targetTab: 'templates',
        relevantTabs: ['connectors', 'templates', 'chats'],
        priorityScore: 94,
      };
    default:
      return null;
  }
}

export function useSuggestionsEngine({
  tenant,
  activeTab,
  activeVertical,
  currentSubTab = 'dashboard',
  currentBranchId = 'main',
}: {
  tenant: Tenant | null;
  activeTab: TabType;
  activeVertical?: IndustryVerticalId | string;
  currentSubTab?: string;
  currentBranchId?: string;
}) {
  const tenantId = tenant?.id;
  const effectiveVertical = activeVertical || tenant?.vertical || 'general';
  const branchScope = currentBranchId || 'main';
  const [userScope, setUserScope] = useState<string>(() => {
    if (typeof window === 'undefined') return 'anon';
    try {
      return (
        (
          window.localStorage.getItem('tharo_user_email') ||
          window.localStorage.getItem('tharo_user_name') ||
          window.localStorage.getItem('tharo_user_role') ||
          'anon'
        )
          .trim()
          .toLowerCase() || 'anon'
      );
    } catch {
      return 'anon';
    }
  });
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncUser = () => {
      try {
        const nextScope =
          (
            window.localStorage.getItem('tharo_user_email') ||
            window.localStorage.getItem('tharo_user_name') ||
            window.localStorage.getItem('tharo_user_role') ||
            'anon'
          )
            .trim()
            .toLowerCase() || 'anon';
        setUserScope(nextScope);
      } catch {}
    };
    window.addEventListener('tharo:auth_changed', syncUser);
    return () => window.removeEventListener('tharo:auth_changed', syncUser);
  }, []);
  const [weddingScope, setWeddingScope] = useState<string>(() => {
    if (typeof window === 'undefined') return 'default';
    try {
      return window.localStorage.getItem('tharo_wedding_active_id') || 'default';
    } catch {
      return 'default';
    }
  });
  useEffect(() => {
    if (typeof window === 'undefined' || effectiveVertical !== 'wedding_os') return;
    const onWeddingChanged = () => {
      try {
        const nextWedId = window.localStorage.getItem('tharo_wedding_active_id') || 'default';
        setWeddingScope(nextWedId);
      } catch {
        setWeddingScope('default');
      }
      telemetryCache.clear();
    };
    window.addEventListener('tharo:wedding-active-changed', onWeddingChanged);
    return () => window.removeEventListener('tharo:wedding-active-changed', onWeddingChanged);
  }, [effectiveVertical]);
  const cacheKey = tenantId
    ? effectiveVertical === 'wedding_os'
      ? `${tenantId}:wedding_os:${userScope}:${weddingScope}`
      : `${tenantId}:${effectiveVertical}:${branchScope}:${userScope}`
    : undefined;

  const [telemetryState, setTelemetryState] = useState<{
    tenantId: string;
    snapshot: TelemetrySnapshot;
  } | null>(() => {
    const cached = cacheKey ? telemetryCache.get(cacheKey) : undefined;
    return cacheKey && cached ? { tenantId: cacheKey, snapshot: cached } : null;
  });

  const telemetry = useMemo(() => {
    if (!cacheKey) return null;
    if (telemetryState && telemetryState.tenantId === cacheKey) return telemetryState.snapshot;
    return telemetryCache.get(cacheKey) ?? null;
  }, [cacheKey, telemetryState]);

  const [isFetching, setIsFetching] = useState<boolean>(false);
  const isReady = Boolean(cacheKey) && telemetry !== null;
  const isLoading = Boolean(tenant && cacheKey) && (isFetching || !telemetry);
  const domainCopy = useMemo(() => getVerticalDomainCopy(effectiveVertical), [effectiveVertical]);
  const telemetryRef = useRef<TelemetrySnapshot | null>(telemetry);
  useEffect(() => {
    telemetryRef.current = telemetry;
  }, [telemetry]);

  const [persistedEnvelope, setPersistedEnvelope] = useState<{
    tenantId?: string;
    state: PersistedSuggestionsState;
  }>(() => ({
    tenantId: tenant?.id,
    state: readPersistedState(tenant?.id),
  }));

  const persistedState = useMemo(() => {
    if (persistedEnvelope.tenantId === tenantId) {
      return persistedEnvelope.state;
    }
    return readPersistedState(tenantId);
  }, [persistedEnvelope, tenantId]);

  const [recentAction, setRecentAction] = useState<WorkspaceActionEvent | null>(
    () => lastRecordedAction
  );
  const [actionRevision, setActionRevision] = useState<number>(() => actionCounter);
  const [clockMs, setClockMs] = useState<number>(() => Date.now());

  const refreshTelemetry = useCallback(
    async (force = false, silent = false) => {
      if (!tenant || !cacheKey) {
        setIsFetching(false);
        return;
      }
      if (!silent && (force || !telemetryCache.get(cacheKey))) {
        setIsFetching(true);
      }
      try {
        const snap = await fetchTenantTelemetry(tenant, force, effectiveVertical, branchScope);
        setTelemetryState({ tenantId: cacheKey, snapshot: snap });
      } finally {
        setIsFetching(false);
      }
    },
    [tenant, cacheKey, effectiveVertical, branchScope]
  );

  useEffect(() => {
    let cancelled = false;
    if (!tenant || !cacheKey) {
      return;
    }
    fetchTenantTelemetry(tenant, false, effectiveVertical, branchScope)
      .then((snap) => {
        if (!cancelled) {
          setTelemetryState({ tenantId: cacheKey, snapshot: snap });
          setIsFetching(false);
        }
      })
      .catch(() => {
        if (!cancelled) setIsFetching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tenant, cacheKey, effectiveVertical, branchScope]);

  useEffect(() => {
    const timer = window.setInterval(() => setClockMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onPrefsUpdated = (evt: Event) => {
      const customEvt = evt as CustomEvent<{
        tenantId: string;
        state: PersistedSuggestionsState;
      }>;
      if (!customEvt.detail || customEvt.detail.tenantId !== tenantId) return;
      setPersistedEnvelope({ tenantId, state: customEvt.detail.state });
    };
    window.addEventListener(PREFS_UPDATED_EVENT, onPrefsUpdated);
    return () => window.removeEventListener(PREFS_UPDATED_EVENT, onPrefsUpdated);
  }, [tenantId]);

  useEffect(() => {
    const onActionCompleted = (evt: Event) => {
      const customEvt = evt as CustomEvent<WorkspaceActionEvent>;
      if (!customEvt.detail) return;
      setRecentAction(customEvt.detail);
      setClockMs(customEvt.detail.timestamp || Date.now());
      setActionRevision((n) => n + 1);
      if (customEvt.detail.type !== 'message_sent') {
        void refreshTelemetry(true, true);
      }
    };
    window.addEventListener(ACTION_EVENT_NAME, onActionCompleted);
    return () => window.removeEventListener(ACTION_EVENT_NAME, onActionCompleted);
  }, [refreshTelemetry]);

  // Real-time SSE listener: auto-refresh telemetry with a smooth 400ms debounce
  useEffect(() => {
    if (typeof window === 'undefined' || !tenantId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const scheduleSilentRefresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void refreshTelemetry(true, Boolean(telemetryRef.current));
      }, 400);
    };

    const onRealtime = (evt: Event) => {
      const customEvt = evt as CustomEvent<{ eventName?: string }>;
      const name = customEvt.detail?.eventName || '';
      if (name === 'presence:viewing' || name === 'message:typing') return;
      scheduleSilentRefresh();
    };

    window.addEventListener('tharo:realtime', onRealtime);
    window.addEventListener('tharo:metadata_updated', scheduleSilentRefresh);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('tharo:realtime', onRealtime);
      window.removeEventListener('tharo:metadata_updated', scheduleSilentRefresh);
    };
  }, [tenantId, refreshTelemetry]);

  const updatePersisted = useCallback(
    (updater: (prev: PersistedSuggestionsState) => PersistedSuggestionsState) => {
      const current = readPersistedState(tenantId);
      const next = updater(current);
      setPersistedEnvelope({ tenantId, state: next });
      writePersistedState(tenantId, next);
    },
    [tenantId]
  );

  const dismissSuggestion = useCallback(
    (id: string) => {
      updatePersisted((prev) => ({
        ...prev,
        dismissedIds: prev.dismissedIds.includes(id) ? prev.dismissedIds : [...prev.dismissedIds, id],
      }));
    },
    [updatePersisted]
  );

  const snoozeSuggestion = useCallback(
    (id: string, durationMs = 2 * 60 * 60 * 1000) => {
      const until = Date.now() + durationMs;
      updatePersisted((prev) => ({
        ...prev,
        snoozedUntilById: {
          ...(prev.snoozedUntilById || {}),
          [id]: until,
        },
      }));
    },
    [updatePersisted]
  );

  const markSuggestionDone = useCallback(
    (id: string) => {
      updatePersisted((prev) => ({
        ...prev,
        completedIds: prev.completedIds.includes(id) ? prev.completedIds : [...prev.completedIds, id],
        dismissedIds: prev.dismissedIds.filter((item) => item !== id),
      }));
    },
    [updatePersisted]
  );

  const restoreSuggestion = useCallback(
    (id: string) => {
      updatePersisted((prev) => {
        const nextSnoozed = { ...(prev.snoozedUntilById || {}) };
        delete nextSnoozed[id];
        return {
          ...prev,
          dismissedIds: prev.dismissedIds.filter((item) => item !== id),
          completedIds: prev.completedIds.filter((item) => item !== id),
          snoozedUntilById: nextSnoozed,
        };
      });
    },
    [updatePersisted]
  );

  const restoreAllDismissed = useCallback(() => {
    updatePersisted((prev) => ({
      ...prev,
      dismissedIds: [],
      snoozedUntilById: {},
    }));
  }, [updatePersisted]);

  const toggleAutoSurfaceAfterActions = useCallback(() => {
    updatePersisted((prev) => ({
      ...prev,
      autoSurfaceAfterActions: !prev.autoSurfaceAfterActions,
    }));
  }, [updatePersisted]);

  const suppressPopup = useCallback(() => {
    updatePersisted((prev) =>
      prev.popupSuppressed ? prev : { ...prev, popupSuppressed: true }
    );
  }, [updatePersisted]);

  const resetPopupSuppression = useCallback(() => {
    updatePersisted((prev) =>
      !prev.popupSuppressed ? prev : { ...prev, popupSuppressed: false }
    );
  }, [updatePersisted]);

  const toggleAutoGuideWhenStuck = useCallback(() => {
    updatePersisted((prev) => ({
      ...prev,
      autoGuideWhenStuck: !prev.autoGuideWhenStuck,
    }));
  }, [updatePersisted]);

  const muteGuideForPage = useCallback(
    (pageKey: string) => {
      if (!pageKey) return;
      updatePersisted((prev) => ({
        ...prev,
        mutedGuidePages: prev.mutedGuidePages.includes(pageKey)
          ? prev.mutedGuidePages
          : [...prev.mutedGuidePages, pageKey],
      }));
    },
    [updatePersisted]
  );

  const resetMutedGuidePages = useCallback(() => {
    updatePersisted((prev) => ({
      ...prev,
      mutedGuidePages: [],
    }));
  }, [updatePersisted]);

  const metrics = useMemo(() => {
    const customers = telemetry?.customers ?? [];
    const summary = telemetry?.customersSummary ?? {
      total: customers.length,
      optedOut: 0,
      tagged: 0,
      unlabeled: 0,
      awaiting: 0,
      slaBreached: 0,
    };
    const workflowHealth = telemetry?.workflowHealth ?? [];
    const wfSummary = telemetry?.workflowSummary ?? {
      totalWorkflows: workflowHealth.length,
      activeWorkflows: workflowHealth.filter((w) => w.enabled).length,
      pausedWorkflows: workflowHealth.filter((w) => !w.enabled).length,
      failedLast24hTotal: 0,
      activeWaitingTotal: 0,
      stuckWaitingTotal: 0,
      validatorErrorWorkflows: 0,
    };
    const templates = telemetry?.templates ?? [];
    const campaigns = telemetry?.campaigns ?? [];
    const channelsSummary = telemetry?.channelsSummary;
    const teamSummary = telemetry?.teamSummary;
    const workspaceStatus = telemetry?.workspaceStatus;

    const awaitingCustomers = customers.filter(
      (c) => !c.optOut && (c.slaBreached || c.chatStatus === 'awaiting_reply')
    );
    const approvedTemplates = templates.filter((t) => t.status === 'APPROVED');
    const pendingTemplates = templates.filter((t) => t.status === 'PENDING');
    const rejectedTemplates = templates.filter((t) => t.status === 'REJECTED');

    const recentFailingWorkflows = workflowHealth.filter((w) => w.failedLast24h > 0);
    const invalidWorkflows = workflowHealth.filter((w) => w.validatorErrorCount > 0);
    const stuckWorkflows = workflowHealth.filter((w) => w.stuckWaitingRuns > 0);
    const activeCampaigns = campaigns.filter(
      (c) => c.status === 'scheduled' || c.status === 'running' || c.status === 'processing'
    );

    const hasInactivityFlow = workflowHealth.some(
      (w) =>
        w.triggerType === 'inactivity_recall' ||
        w.name.toLowerCase().includes('inactivity') ||
        w.name.toLowerCase().includes('win-back')
    );
    const hasPaymentFlow = workflowHealth.some(
      (w) =>
        w.triggerType === 'payment_received' ||
        w.name.toLowerCase().includes('payment') ||
        w.name.toLowerCase().includes('deposit')
    );

    const walletBalance = tenant?.walletBalance ?? 0;
    const channelsCount =
      channelsSummary?.totalChannels ?? tenant?.channelsCount ?? tenant?.channels?.length ?? 0;

    return {
      customersTotal: summary.total,
      awaitingCustomers,
      awaitingCount: summary.awaiting,
      slaBreachedCount: summary.slaBreached,
      labeledCustomersCount: summary.tagged,
      unlabeledCustomersCount: summary.unlabeled,
      approvedTemplatesCount: approvedTemplates.length,
      pendingTemplatesCount: pendingTemplates.length,
      rejectedTemplates,
      workflowHealth,
      workflowsTotal: wfSummary.totalWorkflows,
      activeWorkflowsCount: wfSummary.activeWorkflows,
      pausedWorkflowsCount: wfSummary.pausedWorkflows,
      recentFailingWorkflows,
      failedLast24hTotal: wfSummary.failedLast24hTotal,
      invalidWorkflows,
      stuckWorkflows,
      activeWaitingTotal: wfSummary.activeWaitingTotal,
      hasInactivityFlow,
      hasPaymentFlow,
      campaignsTotal: campaigns.length,
      activeCampaignsCount: activeCampaigns.length,
      walletBalance,
      channelsCount,
      channelsSummary,
      teamSummary,
      workspaceStatus,
      verticalMetrics: telemetry?.verticalMetrics,
      weddingMetrics: telemetry?.weddingMetrics,
    };
  }, [telemetry, tenant]);

  const currentPageGuide: PageGuideEntry = useMemo(
    () =>
      resolvePageGuidance({
        activeTab,
        activeVertical: effectiveVertical,
        currentSubTab,
      }),
    [activeTab, effectiveVertical, currentSubTab]
  );

  const readinessItems: ReadinessItem[] = useMemo(() => {
    if (effectiveVertical === 'wedding_os') {
      const wm = telemetry?.weddingMetrics;
      const triageCount = (wm?.audioPending ?? 0) + (wm?.textPending ?? 0);
      return [
        {
          id: 'wed_ready_waba',
          label: 'WhatsApp Sender',
          statusText: wm?.wabaBrand || 'Wedding Invite',
          isReady: Boolean(wm),
          targetTab: 'connectors',
        },
        {
          id: 'wed_ready_hh',
          label: 'Households Imported',
          statusText: `${wm?.householdsCount ?? 0} families · ${wm?.confirmedRsvp ?? 0} confirmed`,
          isReady: (wm?.householdsCount ?? 0) > 0,
          targetTab: 'wedding_os',
          weddingSubTab: 'households',
        },
        {
          id: 'wed_ready_rooms',
          label: 'Room Visibility',
          statusText:
            (wm?.draftRooms ?? 0) > 0
              ? `${wm?.draftRooms} hidden from guests`
              : 'All visible to guests',
          isReady: (wm?.draftRooms ?? 0) === 0,
          targetTab: 'wedding_os',
          weddingSubTab: 'rooms',
        },
        {
          id: 'wed_ready_triage',
          label: 'Guest Replies',
          statusText: triageCount > 0 ? `${triageCount} waiting` : 'Queue clear',
          isReady: triageCount === 0,
          targetTab: 'chats',
        },
        {
          id: 'wed_ready_templates',
          label: 'Meta Templates',
          statusText: `${wm?.approvedTemplatesCount ?? 0} approved`,
          isReady: (wm?.approvedTemplatesCount ?? 0) > 0,
          targetTab: 'templates',
        },
      ];
    }

    const chSum = metrics.channelsSummary;
    const hasChannelWarning =
      (chSum?.billingIssueCount ?? 0) > 0 ||
      (chSum?.needsReauthCount ?? 0) > 0 ||
      (chSum?.redQualityCount ?? 0) > 0 ||
      (chSum?.coexCritical14dCount ?? 0) > 0;

    return [
      {
        id: 'ready_channel',
        label: 'WhatsApp & CoEx',
        statusText:
          metrics.channelsCount === 0
            ? 'Connect number'
            : hasChannelWarning
              ? 'Attention needed'
              : `${metrics.channelsCount} ${metrics.channelsCount === 1 ? 'line active' : 'lines active'}`,
        isReady: metrics.channelsCount > 0 && !hasChannelWarning,
        targetTab: 'connectors',
        openSettingsSection: 'integrations',
      },
      {
        id: 'ready_templates',
        label: 'Meta Templates',
        statusText:
          metrics.approvedTemplatesCount > 0
            ? `${metrics.approvedTemplatesCount} approved`
            : metrics.pendingTemplatesCount > 0
              ? `${metrics.pendingTemplatesCount} pending review`
              : 'Create template',
        isReady: metrics.approvedTemplatesCount > 0,
        targetTab: 'templates',
      },
      {
        id: 'ready_workflows',
        label: 'Automation Studio',
        statusText:
          metrics.activeWorkflowsCount > 0
            ? `${metrics.activeWorkflowsCount} live flow${metrics.activeWorkflowsCount === 1 ? '' : 's'}`
            : metrics.workflowsTotal > 0
              ? `${metrics.workflowsTotal} paused draft${metrics.workflowsTotal === 1 ? '' : 's'}`
              : 'Build workflow',
        isReady: metrics.activeWorkflowsCount > 0 && metrics.failedLast24hTotal === 0,
        targetTab: 'automation',
      },
      {
        id: 'ready_contacts',
        label: 'Segmented Contacts',
        statusText:
          metrics.labeledCustomersCount > 0
            ? `${metrics.labeledCustomersCount} tagged of ${metrics.customersTotal}`
            : metrics.customersTotal > 0
              ? 'Tag contacts'
              : 'Import contacts',
        isReady: metrics.labeledCustomersCount > 0,
        targetTab: 'contacts',
      },
      {
        id: 'ready_wallet',
        label: 'Meta Direct Billing',
        statusText:
          (chSum?.billingIssueCount ?? 0) > 0
            ? 'Card needed (131042)'
            : metrics.channelsCount > 0
              ? 'Billed via Meta'
              : 'Connect WABA',
        isReady: metrics.channelsCount > 0 && (chSum?.billingIssueCount ?? 0) === 0,
        targetTab: 'connectors',
        openSettingsSection: 'integrations',
      },
    ];
  }, [effectiveVertical, telemetry?.weddingMetrics, metrics]);

  const allSuggestions: SuggestionItem[] = useMemo(() => {
    if (effectiveVertical === 'wedding_os') {
      const wm = telemetry?.weddingMetrics;
      if (!wm) return [];
      const wedItems: SuggestionItem[] = [];

      if (wm.audioPending + wm.textPending + wm.unlinkedNums > 0) {
        wedItems.push({
          id: 'wed_triage',
          phase: 'urgent',
          contextLabel: 'Inbound Guest Replies Waiting',
          category: 'Chats',
          title: `Review ${wm.audioPending} Voice & ${wm.textPending} Text Replies${wm.unlinkedNums > 0 ? ` (${wm.unlinkedNums} unlinked)` : ''}`,
          description: 'Open in Wedding WhatsApp Chats cleanly without server audio downloads and apply official RSVPs.',
          actionLabel: 'Open Reply Inbox',
          targetTab: 'chats',
          relevantTabs: ['wedding_os', 'chats', 'suggestions'],
          relevantSubTabs: ['dashboard'],
          priorityScore: 98,
        });
      }

      if (wm.draftRooms > 0) {
        wedItems.push({
          id: 'wed_rooms_lock',
          phase: 'before',
          contextLabel: 'Hidden from Guests',
          category: 'Contacts',
          title: `Show Assigned Rooms to Guests (${wm.draftRooms} Draft Suite${wm.draftRooms === 1 ? '' : 's'})`,
          description: 'Rooms assigned in draft stay hidden from guest portals until you publish them to checked-in/arriving families.',
          actionLabel: 'Open Rooms Studio',
          targetTab: 'wedding_os',
          weddingSubTab: 'rooms',
          relevantTabs: ['wedding_os', 'suggestions'],
          relevantSubTabs: ['dashboard', 'rooms'],
          priorityScore: 92,
        });
      }

      if (wm.pendingHostDesign) {
        wedItems.push({
          id: 'wed_host_design_review',
          phase: 'urgent',
          contextLabel: 'Host Review Requested',
          category: 'Templates',
          title: 'Approve Host Theme & Stationery Request',
          description: 'The host family requested a stationery theme or crest update inside Theme & Design Studio.',
          actionLabel: 'Review Theme',
          targetTab: 'wedding_os',
          weddingSubTab: 'theme_design',
          relevantTabs: ['wedding_os', 'suggestions'],
          relevantSubTabs: ['dashboard', 'theme_design'],
          priorityScore: 91,
        });
      }

      if (wm.pendingRsvp > 0) {
        wedItems.push({
          id: 'wed_nudge_pending',
          phase: 'opportunity',
          contextLabel: 'RSVP Follow-Up Opportunity',
          category: 'Campaigns',
          title: `Follow Up With ${wm.pendingRsvp} Undecided Household${wm.pendingRsvp === 1 ? '' : 's'}`,
          description: `Send a targeted Gate-filtered reminder via ${wm.wabaBrand} in Broadcast Studio.`,
          actionLabel: 'Open Broadcast',
          targetTab: 'broadcast',
          relevantTabs: ['broadcast', 'wedding_os', 'chats'],
          relevantSubTabs: ['households', 'dashboard'],
          priorityScore: 86,
        });
      }

      if (wm.hostESignPending) {
        wedItems.push({
          id: 'wed_host_esign_pending',
          phase: 'before',
          contextLabel: 'Pre-Broadcast Governance',
          category: 'Account',
          title: 'Collect Host E-Sign Approval Before Full Launch',
          description: 'Share the Host Portal link from Live Control so hosts sign off prior to large invite broadcasts.',
          actionLabel: 'Open Live Control',
          targetTab: 'wedding_os',
          weddingSubTab: 'live_control',
          relevantTabs: ['broadcast', 'wedding_os'],
          relevantSubTabs: ['live_control', 'dashboard'],
          priorityScore: 83,
        });
      }

      if (!wm.prepEnabled) {
        wedItems.push({
          id: 'wed_enable_prep_reminders',
          phase: 'before',
          contextLabel: 'Ceremony Prep Automation Paused',
          category: 'Automate',
          title: 'Re-Enable Automated Ceremony Prep Reminders',
          description: 'Automated T-2h ceremony reminders are currently paused for this wedding.',
          actionLabel: 'Open Automate',
          targetTab: 'automation',
          relevantTabs: ['automation', 'wedding_os'],
          priorityScore: 80,
        });
      }

      wedItems.push({
        id: 'wed_sender_connectors_check',
        phase: 'after',
        contextLabel: `Sender: ${wm.wabaBrand}`,
        category: 'Account',
        title: 'Configure Host CoEx QR or Branded WABA Sender',
        description: 'Connect couple/host WhatsApp Business App via Meta v5 QR so automated invites show their own Name & DP.',
        actionLabel: 'Open Connectors',
        targetTab: 'connectors',
        relevantTabs: ['connectors', 'broadcast', 'templates', 'chats'],
        priorityScore: 68,
      });

      return wedItems.sort((a, b) => b.priorityScore - a.priorityScore);
    }

    const items: SuggestionItem[] = [];

    // 0A. Workspace Subscription Lapsed Guard
    const subStatus = String(
      metrics.workspaceStatus?.subscriptionStatus || tenant?.subscriptionStatus || tenant?.billingStatus || 'active'
    ).toLowerCase();
    if (['past_due', 'cancelled', 'paused'].includes(subStatus)) {
      items.push({
        id: 'workspace_sub_lapsed',
        phase: 'urgent',
        contextLabel: 'Subscription Attention Required',
        category: 'Account',
        title: `Renew Workspace Plan (${subStatus.replace('_', ' ')})`,
        description: 'Automated outbound WhatsApp dispatches and broadcasts are paused cleanly until subscription billing resumes.',
        actionLabel: 'Manage Plan',
        targetTab: 'connectors',
        openSettingsSection: 'billing',
        relevantTabs: ['chats', 'broadcast', 'automation', domainCopy.verticalTab],
        priorityScore: 100,
      });
    }

    // 0B. Live Meta Channel & CoEx Health Alerts (131042, 190 needs_reauth, RED quality, 14d inactivity)
    const chFlags = metrics.channelsSummary?.flaggedChannels || [];
    for (const flag of chFlags) {
      if (flag.issue === 'billing_131042') {
        items.push({
          id: `ch_billing_131042_${flag.channelId}`,
          phase: 'urgent',
          contextLabel: 'Meta Direct Billing Error (131042)',
          category: 'Account',
          title: `Add Payment Method for ${flag.label} (${flag.displayPhoneNumber})`,
          description: 'Meta paused template sends on this number because no valid billing card is attached in Meta Business Manager.',
          actionLabel: 'Open Meta Billing',
          targetTab: 'connectors',
          externalUrl: 'https://business.facebook.com/billing_hub/payment_settings',
          relevantTabs: ['chats', 'broadcast', 'templates', 'connectors'],
          priorityScore: 100,
        });
      } else if (flag.issue === 'needs_reauth') {
        items.push({
          id: `ch_reauth_190_${flag.channelId}`,
          phase: 'urgent',
          contextLabel: 'Meta Session Expired (190)',
          category: 'Account',
          title: `Re-authenticate ${flag.label} (${flag.displayPhoneNumber})`,
          description: 'OAuth token expired or was revoked. Launch Meta Embedded Signup v5 to reconnect cleanly in-place.',
          actionLabel: 'Reconnect Number',
          targetTab: 'connectors',
          openSettingsSection: 'integrations',
          relevantTabs: ['chats', 'broadcast', 'connectors', domainCopy.verticalTab],
          priorityScore: 99,
        });
      } else if (flag.issue === 'coex_14d') {
        items.push({
          id: `ch_coex_14d_${flag.channelId}`,
          phase: 'urgent',
          contextLabel: `CoEx App Inactive ${flag.daysInactive}d`,
          category: 'Account',
          title: `Open WhatsApp Business App on ${flag.label}`,
          description: 'Meta disconnects Coexistence bridges if the mobile app stays unopened for 14+ days. Open WhatsApp Business on that phone now.',
          actionLabel: 'View CoEx Line',
          targetTab: 'connectors',
          openSettingsSection: 'integrations',
          relevantTabs: ['chats', 'connectors', domainCopy.verticalTab],
          priorityScore: 98,
        });
      } else if (flag.issue === 'red_quality') {
        items.push({
          id: `ch_quality_red_${flag.channelId}`,
          phase: 'urgent',
          contextLabel: 'Meta Quality Rating RED',
          category: 'Campaigns',
          title: `Pause Promotional Sends on ${flag.label}`,
          description: 'Meta flagged this line RED due to high block/spam rates. Switch to strictly opted-in Utility messages until GREEN.',
          actionLabel: 'Review Templates',
          targetTab: 'templates',
          relevantTabs: ['broadcast', 'templates', 'chats'],
          priorityScore: 97,
        });
      } else if (flag.issue === 'coex_11d') {
        items.push({
          id: `ch_coex_11d_${flag.channelId}`,
          phase: 'before',
          contextLabel: `CoEx Reminder (${flag.daysInactive}/14 days)`,
          category: 'Account',
          title: `Keep ${flag.label} Active in Mobile App`,
          description: 'Open WhatsApp Business App on the linked phone within the next 2–3 days so Meta keeps CoEx history sync alive.',
          actionLabel: 'Inspect Channel',
          targetTab: 'connectors',
          openSettingsSection: 'integrations',
          relevantTabs: ['chats', 'connectors'],
          priorityScore: 89,
        });
      } else if (flag.issue === 'history_sync') {
        items.push({
          id: `ch_hist_sync_${flag.channelId}`,
          phase: 'before',
          contextLabel: 'Within 24h Onboarding Window',
          category: 'Account',
          title: `Complete CoEx Chat History Import for ${flag.label}`,
          description: 'Meta allows triggering Contacts & Chat History Sync only inside the first 24 hours after linking.',
          actionLabel: 'Retry History Sync',
          targetTab: 'connectors',
          openSettingsSection: 'integrations',
          relevantTabs: ['chats', 'connectors'],
          priorityScore: 84,
        });
      }
    }

    // 0C. Self-Serve Rep / Host Onboarding Alert
    if (metrics.workspaceStatus?.canSelfConnectOwnLine) {
      items.push({
        id: 'member_self_connect_own_wa',
        phase: 'before',
        contextLabel: 'Personal WhatsApp Setup',
        category: 'Account',
        title: 'Connect Your Personal WhatsApp Business App (CoEx QR)',
        description: 'Scan the Meta v5 QR inside Settings to sync leads & replies under your own WhatsApp number directly into your CRM inbox.',
        actionLabel: 'Connect My WhatsApp',
        targetTab: 'connectors',
        openSettingsSection: 'integrations',
        relevantTabs: ['chats', 'connectors', domainCopy.verticalTab],
        priorityScore: 95,
      });
    } else if ((metrics.teamSummary?.membersWithoutLineCount ?? 0) > 0 && metrics.workspaceStatus?.isAdminCaller) {
      const cnt = metrics.teamSummary!.membersWithoutLineCount;
      items.push({
        id: 'team_members_without_line',
        phase: 'before',
        contextLabel: 'Team Multi-Number Onboarding',
        category: 'Account',
        title: `${cnt} Invited Team Member${cnt === 1 ? ' Needs' : 's Need'} Own WhatsApp Linked`,
        description: 'Ask invited reps/hosts to open Settings -> WhatsApp & scan their CoEx QR, or bind a number for them in CoEx Hub.',
        actionLabel: 'Manage Team Numbers',
        targetTab: 'connectors',
        openSettingsSection: 'integrations',
        relevantTabs: ['connectors', 'chats', domainCopy.verticalTab],
        priorityScore: 83,
      });
    }

    // 1. Fresh post-action milestone guidance (active for 10 minutes unless dismissed)
    if (recentAction && clockMs - recentAction.timestamp < 10 * 60_000) {
      const postItem = buildPostActionSuggestion(
        recentAction,
        domainCopy,
        metrics.approvedTemplatesCount > 0
      );
      if (postItem) items.push(postItem);
    }

    // 2. Vertical Operational Live Signals (Elaborate for Salon OS + Clean for Dental / Real Estate)
    const vm = metrics.verticalMetrics;
    if (effectiveVertical === 'salon' && vm && vm.vertical === 'salon') {
      const salonVm = vm as SalonVerticalTelemetry;
      if (salonVm.completedUnbilledCount > 0) {
        items.push({
          id: 'salon_completed_unbilled',
          phase: 'urgent',
          contextLabel: 'Salon Revenue Leakage Check',
          category: 'Account',
          title: `Bill ${salonVm.completedUnbilledCount} Completed Salon Visit${salonVm.completedUnbilledCount === 1 ? '' : 's'} in POS`,
          description: 'Finished chair sessions still need POS GST settlement so stylist commissions, package redemptions, and stock deductions record cleanly.',
          actionLabel: 'Open POS Checkout',
          targetTab: 'salon',
          verticalSubTab: 'pos',
          relevantTabs: ['salon', 'chats'],
          relevantSubTabs: ['dashboard', 'schedule', 'pos', 'invoices'],
          priorityScore: 93,
        });
      }

      if (salonVm.todayUnconfirmedAppointments > 0) {
        items.push({
          id: 'salon_unconfirmed_today',
          phase: 'urgent',
          contextLabel: 'Today’s Salon Chair Schedule',
          category: 'Chats',
          title: `Confirm ${salonVm.todayUnconfirmedAppointments} Unconfirmed Booking${salonVm.todayUnconfirmedAppointments === 1 ? '' : 's'} Today`,
          description:
            salonVm.overdueAppointmentsCount > 0
              ? `${salonVm.overdueAppointmentsCount} slot(s) are already past check-in time. Confirm clients on WhatsApp or release free chairs to Waitlist.`
              : 'Send WhatsApp confirmations early so stylists stay booked cleanly with minimal no-shows.',
          actionLabel: 'Open Schedule',
          targetTab: 'salon',
          verticalSubTab: 'schedule',
          relevantTabs: ['salon', 'chats'],
          relevantSubTabs: ['dashboard', 'schedule', 'waitlist'],
          priorityScore: salonVm.overdueAppointmentsCount > 0 ? 94 : 90,
        });
      }

      if (salonVm.flaggedOrPendingFormsCount > 0) {
        items.push({
          id: 'salon_forms_attention',
          phase: 'before',
          contextLabel: 'Consultation & Patch-Test Safety',
          category: 'Contacts',
          title: `Review ${salonVm.flaggedOrPendingFormsCount} Pending or Allergy-Flagged Form${salonVm.flaggedOrPendingFormsCount === 1 ? '' : 's'}`,
          description: 'Verify chemical/skin allergy notes and client digital signatures prior to starting Hair Color, Keratin, or Facial chairs.',
          actionLabel: 'Open Digital Forms',
          targetTab: 'salon',
          verticalSubTab: 'forms',
          relevantTabs: ['salon', 'chats'],
          relevantSubTabs: ['dashboard', 'schedule', 'clients', 'forms'],
          priorityScore: 87,
        });
      }

      if (salonVm.lowStockCount > 0) {
        const sampleNames =
          salonVm.lowStockTopNames?.length > 0
            ? ` (${salonVm.lowStockTopNames.slice(0, 2).join(', ')})`
            : '';
        items.push({
          id: 'salon_low_stock',
          phase: salonVm.outOfStockCount > 0 ? 'urgent' : 'before',
          contextLabel: salonVm.outOfStockCount > 0 ? `${salonVm.outOfStockCount} SKU Out of Stock` : 'Below Par Level',
          category: 'Account',
          title: `Restock ${salonVm.lowStockCount} Low Retail / Backbar Item${salonVm.lowStockCount === 1 ? '' : 's'}${sampleNames}`,
          description: 'Raise a Draft Purchase Order directly to your vendor and record GRN arrival to update batch expiry & Expense records.',
          actionLabel: 'Open Inventory',
          targetTab: 'salon',
          verticalSubTab: 'inventory',
          relevantTabs: ['salon'],
          relevantSubTabs: ['dashboard', 'inventory', 'pos', 'expenses'],
          priorityScore: salonVm.outOfStockCount > 0 ? 91 : 86,
        });
      }

      if (salonVm.openPurchaseOrdersCount > 0) {
        items.push({
          id: 'salon_open_pos',
          phase: 'before',
          contextLabel: 'Supplier Orders Pending Receipt',
          category: 'Account',
          title: `Receive or Update ${salonVm.openPurchaseOrdersCount} Open Purchase Order${salonVm.openPurchaseOrdersCount === 1 ? '' : 's'}`,
          description: 'When stock arrives from suppliers, click Receive Goods (GRN) to update batch inventory, weighted cost, and Expense bills automatically.',
          actionLabel: 'Inspect POs',
          targetTab: 'salon',
          verticalSubTab: 'inventory',
          relevantTabs: ['salon'],
          relevantSubTabs: ['inventory', 'expenses'],
          priorityScore: 81,
        });
      }

      if (salonVm.waitingWaitlistCount > 0) {
        items.push({
          id: 'salon_waitlist',
          phase: 'opportunity',
          contextLabel: 'Walk-In & Cancellation Recovery',
          category: 'Chats',
          title: `Notify ${salonVm.waitingWaitlistCount} Waiting Waitlist Client${salonVm.waitingWaitlistCount === 1 ? '' : 's'}`,
          description: 'Fill open afternoon or cancellation bands immediately with one-tap WhatsApp slot availability alerts.',
          actionLabel: 'Open Waitlist',
          targetTab: 'salon',
          verticalSubTab: 'waitlist',
          relevantTabs: ['salon', 'chats'],
          relevantSubTabs: ['schedule', 'waitlist', 'dashboard'],
          priorityScore: 84,
        });
      }

      if (salonVm.draftPayrollsCount > 0) {
        items.push({
          id: 'salon_draft_payroll',
          phase: 'before',
          contextLabel: 'Payroll Pending Approval',
          category: 'Account',
          title: `Review & Approve ${salonVm.draftPayrollsCount} Draft Payroll Run${salonVm.draftPayrollsCount === 1 ? '' : 's'}`,
          description: 'Verify shift hours + POS service/retail commissions, apply any manual bonus or deduction, then Approve to mark Paid.',
          actionLabel: 'Open Payroll',
          targetTab: 'salon',
          verticalSubTab: 'payroll',
          relevantTabs: ['salon'],
          relevantSubTabs: ['dashboard', 'staff', 'payroll'],
          priorityScore: 83,
        });
      }

      if (salonVm.pendingInvoicesCount > 0) {
        items.push({
          id: 'salon_pending_invoices',
          phase: 'opportunity',
          contextLabel: 'Pending Online / Unpaid Bills',
          category: 'Account',
          title: `Collect ${salonVm.pendingInvoicesCount} Pending Salon Invoice${salonVm.pendingInvoicesCount === 1 ? '' : 's'}`,
          description: 'Open Pending invoices to resend WhatsApp GST payment links or settle counter payments.',
          actionLabel: 'Open Invoices',
          targetTab: 'salon',
          verticalSubTab: 'invoices',
          relevantTabs: ['salon', 'chats'],
          relevantSubTabs: ['pos', 'invoices', 'dashboard'],
          priorityScore: 82,
        });
      }
    } else if (effectiveVertical === 'dental' && vm && vm.vertical === 'dental') {
      const denVm = vm as DentalVerticalTelemetry;
      if (denVm.todayUnconfirmedAppointments > 0) {
        items.push({
          id: 'dental_unconfirmed',
          phase: 'urgent',
          contextLabel: 'Today’s Clinic Chairs',
          category: 'Chats',
          title: `Confirm ${denVm.todayUnconfirmedAppointments} Unconfirmed Patient Appointment${denVm.todayUnconfirmedAppointments === 1 ? '' : 's'}`,
          description: 'Confirm chair bookings over WhatsApp early to prevent empty doctor slots.',
          actionLabel: 'Open Appointments',
          targetTab: 'dental',
          verticalSubTab: 'appointments',
          relevantTabs: ['dental', 'chats'],
          relevantSubTabs: ['dashboard', 'appointments'],
          priorityScore: 90,
        });
      }
      if (denVm.pendingLabOrdersCount > 0) {
        items.push({
          id: 'dental_lab',
          phase: 'before',
          contextLabel: 'Prosthetics & Aligners',
          category: 'Account',
          title: `Track ${denVm.pendingLabOrdersCount} Pending Dental Lab Case${denVm.pendingLabOrdersCount === 1 ? '' : 's'}`,
          description: 'Confirm expected delivery dates before scheduled crown/aligner fitting visits.',
          actionLabel: 'Open Dental Lab',
          targetTab: 'dental',
          verticalSubTab: 'lab_tracker',
          relevantTabs: ['dental'],
          relevantSubTabs: ['lab_tracker', 'appointments', 'dashboard'],
          priorityScore: 84,
        });
      }
      if (denVm.pendingInvoicesCount > 0) {
        items.push({
          id: 'dental_inv',
          phase: 'opportunity',
          contextLabel: 'Patient Collections',
          category: 'Account',
          title: `Follow Up ${denVm.pendingInvoicesCount} Pending / Partial Clinic Bill${denVm.pendingInvoicesCount === 1 ? '' : 's'}`,
          description: 'Collect remaining treatment plan installments cleanly in Billing & Finance.',
          actionLabel: 'Open Billing',
          targetTab: 'dental',
          verticalSubTab: 'invoices',
          relevantTabs: ['dental'],
          relevantSubTabs: ['pos', 'invoices'],
          priorityScore: 81,
        });
      }
    } else if (
      (effectiveVertical === 'broker_os' || effectiveVertical === 'real_estate' || effectiveVertical === 'developer_os') &&
      vm &&
      'submittedLeadsCount' in vm
    ) {
      const reVm = vm as RealEstateVerticalTelemetry;
      if (reVm.overdueOrTodaySiteVisits > 0) {
        items.push({
          id: 're_site_visits',
          phase: 'urgent',
          contextLabel: 'Site Visit Pipeline',
          category: 'Chats',
          title: `Confirm ${reVm.overdueOrTodaySiteVisits} Scheduled Site Visit${reVm.overdueOrTodaySiteVisits === 1 ? '' : 's'} Due Today`,
          description: 'Dispatch cab pickup & project location details via WhatsApp before tour time.',
          actionLabel: 'Open Site Visits',
          targetTab: domainCopy.verticalTab,
          verticalSubTab: 'site_visits',
          relevantTabs: [domainCopy.verticalTab, 'chats'],
          relevantSubTabs: ['dashboard', 'site_visits'],
          priorityScore: 91,
        });
      }
      if (reVm.submittedLeadsCount > 0) {
        items.push({
          id: 're_submitted_leads',
          phase: 'urgent',
          contextLabel: 'New Buyer Inquiries',
          category: 'Contacts',
          title: `Qualify ${reVm.submittedLeadsCount} New Submitted Lead${reVm.submittedLeadsCount === 1 ? '' : 's'}`,
          description: 'Respond promptly on advisor WhatsApp lines and tag budget/BHK requirements before leads cool down.',
          actionLabel: 'Open Clients',
          targetTab: domainCopy.verticalTab,
          verticalSubTab: 'leads',
          relevantTabs: [domainCopy.verticalTab, 'chats', 'contacts'],
          relevantSubTabs: ['dashboard', 'leads'],
          priorityScore: 90,
        });
      }
      if ((reVm.delayedMilestonesCount ?? 0) > 0) {
        items.push({
          id: 'dev_delayed_milestones',
          phase: 'before',
          contextLabel: 'Construction Schedule Alert',
          category: 'Account',
          title: `Update ${reVm.delayedMilestonesCount} Delayed Construction Milestone${reVm.delayedMilestonesCount === 1 ? '' : 's'}`,
          description: 'Keep demand letters and buyer possession timelines synchronized inside Construction.',
          actionLabel: 'Open Construction',
          targetTab: 'developer_os',
          verticalSubTab: 'construction',
          relevantTabs: ['developer_os'],
          relevantSubTabs: ['construction', 'dashboard'],
          priorityScore: 85,
        });
      }
    }

    // 3. Recent 24h failed workflow runs
    for (const failingWf of metrics.recentFailingWorkflows.slice(0, 2)) {
      items.push({
        id: `fix_recent_fail_${failingWf._id}_${failingWf.lastFailedRunId || 'none'}`,
        phase: 'urgent',
        contextLabel: 'Failed in last 24h',
        category: 'Automate',
        title: `Inspect ${failingWf.failedLast24h} Failed Run${failingWf.failedLast24h === 1 ? '' : 's'} in "${failingWf.name}"`,
        description:
          failingWf.lastFailedMessage ||
          `Failed${failingWf.lastFailedNodeLabel ? ` at "${failingWf.lastFailedNodeLabel}"` : ''}. Open Run Logs to retry or inspect the step trace.`,
        actionLabel: 'Inspect Failure',
        targetTab: 'automation',
        studioCommand: {
          command: 'open_logs',
          workflowId: failingWf._id,
          runId: failingWf.lastFailedRunId || undefined,
        },
        relevantTabs: ['automation', 'chats', 'suggestions'],
        priorityScore: 96,
      });
    }

    // 4. Draft or broken workflows caught by static pre-flight validator
    if (metrics.invalidWorkflows.length > 0) {
      const broken = metrics.invalidWorkflows[0];
      items.push({
        id: `fix_validator_${broken._id}`,
        phase: 'before',
        contextLabel: 'Workflow validation error',
        category: 'Automate',
        title: `Fix ${broken.validatorErrorCount} Configuration Error${broken.validatorErrorCount === 1 ? '' : 's'} in "${broken.name}"`,
        description:
          broken.validatorFirstErrorMessage ||
          'Open Studio to configure missing required step fields before activating.',
        actionLabel: 'Fix in Studio',
        targetTab: 'automation',
        studioCommand: {
          command: broken.validatorFirstErrorNodeId ? 'open_node' : 'open_workflow',
          workflowId: broken._id,
          nodeId: broken.validatorFirstErrorNodeId || undefined,
        },
        relevantTabs: ['automation', 'suggestions'],
        priorityScore: 92,
      });
    }

    // 5. Urgent awaiting / SLA breached conversations
    if (metrics.awaitingCustomers.length > 0) {
      const lead = metrics.awaitingCustomers[0];
      const leadLabel = lead.name?.trim() || lead.whatsappName?.trim() || lead.phone;
      const hoursLeft = getRemainingWindowHours(lead.lastMessageReceivedAt, clockMs);
      const windowDetail =
        hoursLeft !== null && hoursLeft > 0
          ? `${hoursLeft}h remaining in free 24h window.`
          : 'Reply promptly or send an approved template if the 24h window closed.';
      items.push({
        id: `reply_lead_${lead._id}`,
        phase: 'urgent',
        contextLabel: metrics.slaBreachedCount > 0 ? 'SLA Breached Reply' : 'Awaiting Reply',
        category: 'Chats',
        title: `Reply to ${leadLabel}`,
        description: `${metrics.awaitingCount} conversation${metrics.awaitingCount === 1 ? ' is' : 's are'} waiting for a response. ${windowDetail}`,
        actionLabel: 'Open Chat',
        targetTab: 'chats',
        customer: lead,
        relevantTabs: ['chats', 'contacts', domainCopy.verticalTab],
        relevantSubTabs: ['dashboard', 'schedule', 'leads'],
        priorityScore: metrics.slaBreachedCount > 0 ? 95 : 88,
      });
    }

    // 6. Stuck waiting/delayed workflow runs (> 24h old)
    if (metrics.stuckWorkflows.length > 0) {
      const stuck = metrics.stuckWorkflows[0];
      items.push({
        id: `stuck_runs_${stuck._id}`,
        phase: 'before',
        contextLabel: 'Waiting runs older than 24h',
        category: 'Automate',
        title: `Review ${stuck.stuckWaitingRuns} Paused Wait Run${stuck.stuckWaitingRuns === 1 ? '' : 's'} in "${stuck.name}"`,
        description: 'Some leads are still waiting on a reply or timed resume. Cancel stale runs or check timing rules.',
        actionLabel: 'Review Runs',
        targetTab: 'automation',
        studioCommand: { command: 'open_logs', workflowId: stuck._id },
        relevantTabs: ['automation'],
        priorityScore: 86,
      });
    }

    // 7. Connect first WhatsApp number when 0 channels connected
    if (metrics.channelsCount === 0 && !metrics.workspaceStatus?.canSelfConnectOwnLine) {
      items.push({
        id: 'connect_first_whatsapp_channel',
        phase: 'before',
        contextLabel: 'Before Dispatching Messages',
        category: 'Account',
        title: 'Connect Business WhatsApp & Meta Direct Billing',
        description: 'Scan QR or complete Meta Embedded Signup v5 so inbound messages, CoEx phone echoes, and approved templates go live.',
        actionLabel: 'Connect Number',
        targetTab: 'connectors',
        openSettingsSection: 'integrations',
        relevantTabs: ['broadcast', 'templates', 'automation', 'chats', domainCopy.verticalTab],
        priorityScore: 91,
      });
    }

    // 8. Approved or rejected template checks
    if (metrics.approvedTemplatesCount === 0) {
      items.push({
        id: 'create_first_template',
        phase: 'before',
        contextLabel: 'Before Outbound Messaging',
        category: 'Templates',
        title: 'Create or Sync an Approved Meta Template',
        description:
          metrics.pendingTemplatesCount > 0
            ? `${metrics.pendingTemplatesCount} template(s) are pending approval. Sync status from Meta or submit a greeting template.`
            : 'At least one approved template is required to initiate messages outside the 24-hour window.',
        actionLabel: 'Open Templates',
        targetTab: 'templates',
        relevantTabs: ['templates', 'broadcast', 'automation', 'contacts'],
        priorityScore: 89,
      });
    } else if (metrics.rejectedTemplates.length > 0) {
      items.push({
        id: 'fix_rejected_template',
        phase: 'before',
        contextLabel: 'Template Rejected',
        category: 'Templates',
        title: `Revise "${metrics.rejectedTemplates[0].name}" Template`,
        description: `${metrics.rejectedTemplates.length} template(s) were rejected by Meta. Adjust placeholders and resubmit.`,
        actionLabel: 'Review Templates',
        targetTab: 'templates',
        relevantTabs: ['templates', 'broadcast'],
        priorityScore: 85,
      });
    }

    // 9. Studio coverage recommendations tailored to workspace workflows & vertical
    if (metrics.workflowsTotal === 0) {
      items.push({
        id: 'coverage_starter_qualifier',
        phase: 'opportunity',
        contextLabel: 'Automation Coverage',
        category: 'Automate',
        title: `Add ${domainCopy.workspaceLabel} Lead Auto-Qualifier`,
        description: `Use a prebuilt starter flow to respond automatically within seconds to new ${domainCopy.leadPlural}.`,
        actionLabel: 'Open Library',
        targetTab: 'automation',
        studioCommand: {
          command: 'open_library',
          templateId: domainCopy.starterLeadTemplateId,
        },
        relevantTabs: ['automation', 'chats', domainCopy.verticalTab],
        priorityScore: 85,
      });
    } else if (metrics.activeWorkflowsCount === 0 && metrics.pausedWorkflowsCount > 0) {
      items.push({
        id: 'activate_draft_workflow',
        phase: 'before',
        contextLabel: 'Drafts Waiting to Go Live',
        category: 'Automate',
        title: `Test and Activate ${metrics.pausedWorkflowsCount} Paused Flow${metrics.pausedWorkflowsCount === 1 ? '' : 's'}`,
        description: 'Run a dry trace simulation in Studio and switch at least one workflow Live.',
        actionLabel: 'Test Workflow',
        targetTab: 'automation',
        studioCommand: {
          command: 'open_simulator',
          workflowId: metrics.workflowHealth[0]?._id,
        },
        relevantTabs: ['automation', 'contacts'],
        priorityScore: 86,
      });
    } else if (!metrics.hasInactivityFlow) {
      items.push({
        id: 'coverage_inactivity_recall',
        phase: 'opportunity',
        contextLabel: 'Automation Coverage Gap',
        category: 'Automate',
        title: `Add Dormant ${domainCopy.leadPluralTitle} Re-Engagement Flow`,
        description: `No workflow currently follows up with quiet ${domainCopy.leadPlural}. Add the Inactivity Recall template from Library.`,
        actionLabel: 'Open Library',
        targetTab: 'automation',
        studioCommand: { command: 'open_library', templateId: 'starter_inactive_winback' },
        relevantTabs: ['automation', 'contacts'],
        priorityScore: 76,
      });
    } else if (!metrics.hasPaymentFlow) {
      items.push({
        id: 'coverage_payment_recovery',
        phase: 'opportunity',
        contextLabel: 'Automation Coverage Gap',
        category: 'Automate',
        title: 'Automate Payment Confirmation & Follow-Up',
        description: 'Add a Payment Received or Deposit Recovery starter flow to update stages and notify staff automatically.',
        actionLabel: 'Open Library',
        targetTab: 'automation',
        studioCommand: { command: 'open_library', templateId: 'starter_deposit_recovery' },
        relevantTabs: ['automation', 'broadcast'],
        priorityScore: 73,
      });
    }

    // 10. Unlabeled contacts check
    if (metrics.unlabeledCustomersCount > 0) {
      items.push({
        id: 'tag_unlabeled_contacts',
        phase: 'before',
        contextLabel: 'Before Running Campaigns',
        category: 'Contacts',
        title: `Tag ${metrics.unlabeledCustomersCount} Unlabeled Contact${metrics.unlabeledCustomersCount === 1 ? '' : 's'}`,
        description: 'Unlabeled contacts cannot be targeted cleanly in segmented campaigns or label workflows.',
        actionLabel: 'Label Contacts',
        targetTab: 'contacts',
        relevantTabs: ['contacts', 'broadcast'],
        priorityScore: 78,
      });
    }

    // 11. Ready campaign opportunity
    if (
      metrics.approvedTemplatesCount > 0 &&
      metrics.labeledCustomersCount > 0 &&
      metrics.activeCampaignsCount === 0
    ) {
      items.push({
        id: 'launch_ready_campaign',
        phase: 'opportunity',
        contextLabel: 'Ready to Launch',
        category: 'Campaigns',
        title: `Schedule Broadcast to ${metrics.labeledCustomersCount} Tagged ${domainCopy.leadPluralTitle}`,
        description: `You have ${metrics.approvedTemplatesCount} approved template(s) and segmented recipients ready for a paced send.`,
        actionLabel: 'Open Campaigns',
        targetTab: 'broadcast',
        relevantTabs: ['broadcast', 'contacts', 'templates'],
        priorityScore: 79,
      });
    }

    return items.sort((a, b) => b.priorityScore - a.priorityScore);
  }, [effectiveVertical, telemetry?.weddingMetrics, recentAction, clockMs, domainCopy, metrics, tenant?.billingStatus, tenant?.subscriptionStatus]);

  const activeSuggestions = useMemo(
    () =>
      allSuggestions.filter((item) => {
        if (persistedState.dismissedIds.includes(item.id)) return false;
        if (persistedState.completedIds.includes(item.id)) return false;
        const snoozeUntil = persistedState.snoozedUntilById?.[item.id];
        if (typeof snoozeUntil === 'number' && snoozeUntil > clockMs) return false;
        return true;
      }),
    [allSuggestions, persistedState, clockMs]
  );

  const completedSuggestions = useMemo(
    () => allSuggestions.filter((item) => persistedState.completedIds.includes(item.id)),
    [allSuggestions, persistedState.completedIds]
  );

  const dismissedSuggestions = useMemo(
    () =>
      allSuggestions.filter((item) => {
        if (persistedState.dismissedIds.includes(item.id)) return true;
        const snoozeUntil = persistedState.snoozedUntilById?.[item.id];
        return typeof snoozeUntil === 'number' && snoozeUntil > clockMs;
      }),
    [allSuggestions, persistedState, clockMs]
  );

  const popupQueue = useMemo(() => {
    const scored = [...activeSuggestions].sort((a, b) => {
      const aSubMatch = a.relevantSubTabs?.includes(currentSubTab) ? 1 : 0;
      const bSubMatch = b.relevantSubTabs?.includes(currentSubTab) ? 1 : 0;
      if (aSubMatch !== bSubMatch) return bSubMatch - aSubMatch;
      const aMatch = a.relevantTabs.includes(activeTab) ? 1 : 0;
      const bMatch = b.relevantTabs.includes(activeTab) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return b.priorityScore - a.priorityScore;
    });
    return scored.slice(0, 6);
  }, [activeSuggestions, activeTab, currentSubTab]);

  const playbooks: VerticalPlaybook[] = useMemo(() => {
    if (effectiveVertical === 'wedding_os') {
      const wm = telemetry?.weddingMetrics;
      const wabaReady = Boolean(wm);
      const tplsReady = (wm?.approvedTemplatesCount ?? 0) > 0;
      const hhReady = (wm?.householdsCount ?? 0) > 0;
      const rsvpActive = (wm?.confirmedRsvp ?? 0) > 0;
      const triageClear = (wm?.audioPending ?? 0) + (wm?.textPending ?? 0) === 0;
      const roomsPublished = (wm?.publishedRooms ?? 0) > 0 && (wm?.draftRooms ?? 0) === 0;

      return [
        {
          id: 'lead_flow',
          title: 'Pre-Wedding Setup & WABA Sender',
          subtitle: 'Lock your WhatsApp sender identity, approved invite templates, and family roster.',
          steps: [
            {
              id: 'wed_pb_1',
              stage: 'Before',
              title: 'Configure Our Number or Host Own CoEx QR',
              detail: `Active sender: ${wm?.wabaBrand || 'Wedding Invite'}. Tokens are encrypted at rest via AES-256-GCM.`,
              actionLabel: 'Open Connectors',
              targetTab: 'connectors',
              isSatisfied: wabaReady,
            },
            {
              id: 'wed_pb_2',
              stage: 'Before',
              title: 'Approve official invite & hospitality templates',
              detail: 'Verify Header, Footer, and interactive buttons before launching family broadcasts.',
              actionLabel: 'Open Templates',
              targetTab: 'templates',
              isSatisfied: tplsReady,
            },
            {
              id: 'wed_pb_3',
              stage: 'During',
              title: 'Import families & assign Invite Tiers',
              detail: `${wm?.householdsCount ?? 0} households staged in ${wm?.weddingTitle || 'Studio'}.`,
              actionLabel: 'Open Households',
              targetTab: 'wedding_os',
              weddingSubTab: 'households',
              isSatisfied: hhReady,
            },
          ],
        },
        {
          id: 'broadcast_cycle',
          title: 'RSVP, Ceremony Rules & Room Visibility Cycle',
          subtitle: 'Collect split ceremony RSVPs, resolve WhatsApp replies, and lift room privacy locks.',
          steps: [
            {
              id: 'wed_rc_1',
              stage: 'Before',
              title: 'Schedule Gate-filtered invite & RSVP broadcasts',
              detail: `${wm?.pendingRsvp ?? 0} households awaiting RSVP confirmation.`,
              actionLabel: 'Open Broadcast',
              targetTab: 'broadcast',
              isSatisfied: rsvpActive,
            },
            {
              id: 'wed_rc_2',
              stage: 'During',
              title: 'Triage WhatsApp voice notes & direct family chats',
              detail: 'Apply planner RSVP updates and private coordinator desk notes across all devices.',
              actionLabel: 'Open Chats',
              targetTab: 'chats',
              isSatisfied: triageClear,
            },
            {
              id: 'wed_rc_3',
              stage: 'After',
              title: 'Make assigned rooms visible to guests',
              detail: `${wm?.publishedRooms ?? 0} visible to guests · ${wm?.draftRooms ?? 0} hidden in draft.`,
              actionLabel: 'Open Rooms',
              targetTab: 'wedding_os',
              weddingSubTab: 'rooms',
              isSatisfied: roomsPublished,
            },
          ],
        },
      ];
    }

    const templateReady = metrics.approvedTemplatesCount > 0;
    const flowLive = metrics.activeWorkflowsCount > 0;
    const contactsReady = metrics.labeledCustomersCount > 0;
    const campaignDone = metrics.campaignsTotal > 0;
    const channelReady =
      metrics.channelsCount > 0 && (metrics.channelsSummary?.billingIssueCount ?? 0) === 0;

    const salonVm =
      effectiveVertical === 'salon' && metrics.verticalMetrics?.vertical === 'salon'
        ? (metrics.verticalMetrics as SalonVerticalTelemetry)
        : null;

    const leadFlowPlaybook: VerticalPlaybook = salonVm
      ? {
          id: 'lead_flow',
          title: 'Salon Daily Floor & Cashflow Cycle',
          subtitle: 'Move every chair visit smoothly from booking -> digital patch test -> POS GST settlement -> inventory & payroll.',
          steps: [
            {
              id: 'sal_lf_1',
              stage: 'Before',
              title: 'Confirm today’s Schedule & review Forms',
              detail: `${salonVm.todayUnconfirmedAppointments} unconfirmed booking(s) today · ${salonVm.flaggedOrPendingFormsCount} pending/flagged form(s).`,
              actionLabel: 'Open Schedule',
              targetTab: 'salon',
              verticalSubTab: 'schedule',
              isSatisfied:
                salonVm.todayUnconfirmedAppointments === 0 && salonVm.flaggedOrPendingFormsCount === 0,
            },
            {
              id: 'sal_lf_2',
              stage: 'During',
              title: 'Fill empty slots from Waitlist & check in chairs',
              detail: `${salonVm.todayInChairCount} currently checked in/in chair · ${salonVm.waitingWaitlistCount} waiting in queue.`,
              actionLabel: 'Open Waitlist',
              targetTab: 'salon',
              verticalSubTab: 'waitlist',
              isSatisfied: salonVm.waitingWaitlistCount === 0,
            },
            {
              id: 'sal_lf_3',
              stage: 'During',
              title: 'Settle completed visits & packages in POS',
              detail: `${salonVm.completedUnbilledCount} completed visit(s) waiting for bill · ${salonVm.pendingInvoicesCount} unpaid invoice(s).`,
              actionLabel: 'Open POS',
              targetTab: 'salon',
              verticalSubTab: 'pos',
              isSatisfied:
                salonVm.completedUnbilledCount === 0 && salonVm.pendingInvoicesCount === 0,
            },
            {
              id: 'sal_lf_4',
              stage: 'After',
              title: 'Restock POs & finalize Stylist Payroll drafts',
              detail: `${salonVm.lowStockCount} low-stock SKU(s) · ${salonVm.draftPayrollsCount} payroll draft(s) waiting.`,
              actionLabel: 'Open Inventory',
              targetTab: 'salon',
              verticalSubTab: 'inventory',
              isSatisfied: salonVm.lowStockCount === 0 && salonVm.draftPayrollsCount === 0,
            },
          ],
        }
      : {
          id: 'lead_flow',
          title: `${domainCopy.workspaceLabel} Inquiry Flow`,
          subtitle: `Capture inbound leads, qualify automatically, and schedule every ${domainCopy.bookingNoun}.`,
          steps: [
            {
              id: 'lf_1',
              stage: 'Before',
              title: 'Approve greeting and booking templates',
              detail: 'Ensure at least one Meta-approved template is available for out-of-window confirmations.',
              actionLabel: 'Open Templates',
              targetTab: 'templates',
              isSatisfied: templateReady,
            },
            {
              id: 'lf_2',
              stage: 'During',
              title: 'Turn on auto-qualification workflow',
              detail: `Respond within seconds when a new ${domainCopy.leadNoun} messages and collect key details.`,
              actionLabel: 'Open Studio',
              targetTab: 'automation',
              isSatisfied: flowLive,
            },
            {
              id: 'lf_3',
              stage: 'During',
              title: 'Resolve active conversations in Chats',
              detail: 'Reply inside the 24-hour customer window with zero Meta template fee.',
              actionLabel: 'Open Chats',
              targetTab: 'chats',
              isSatisfied: metrics.awaitingCount === 0,
            },
            {
              id: 'lf_4',
              stage: 'After',
              title: `Track confirmed schedule in ${domainCopy.verticalTabLabel}`,
              detail: `Confirm attendance and send follow-up reminders after the ${domainCopy.bookingNoun}.`,
              actionLabel: `Open ${domainCopy.verticalTabLabel}`,
              targetTab: domainCopy.verticalTab,
              isSatisfied: false,
            },
          ],
        };

    return [
      leadFlowPlaybook,
      {
        id: 'broadcast_cycle',
        title: 'Targeted Broadcast Cycle',
        subtitle: 'Prepare segments and Meta WABA billing first, dispatch safely, and convert replies.',
        steps: [
          {
            id: 'bc_1',
            stage: 'Before',
            title: 'Label audience contacts cleanly',
            detail: 'Exclude opted-out numbers and apply targeted audience labels before launching.',
            actionLabel: 'Open Contacts',
            targetTab: 'contacts',
            isSatisfied: contactsReady,
          },
          {
            id: 'bc_2',
            stage: 'Before',
            title: 'Confirm Meta Direct Billing card is active',
            detail: 'WhatsApp template charges bill directly in Meta Business Manager with zero Tharo markup.',
            actionLabel: 'Check Channels',
            targetTab: 'connectors',
            openSettingsSection: 'integrations',
            isSatisfied: channelReady,
          },
          {
            id: 'bc_3',
            stage: 'During',
            title: 'Schedule paced campaign batch',
            detail: 'Tharo OS paces outbound templates safely for both CoEx (15/s) and Cloud API (80/s) numbers.',
            actionLabel: 'Create Campaign',
            targetTab: 'broadcast',
            isSatisfied: campaignDone,
          },
          {
            id: 'bc_4',
            stage: 'After',
            title: 'Follow up with campaign respondents',
            detail: 'Inbound replies appear immediately in Chats and open a free 24-hour window.',
            actionLabel: 'Open Chats',
            targetTab: 'chats',
            isSatisfied: false,
          },
        ],
      },
      {
        id: 'automation_cycle',
        title: 'Automation Studio Build-to-Live',
        subtitle: 'Test visually with zero Meta spend before enrolling live contacts.',
        steps: [
          {
            id: 'ac_1',
            stage: 'Before',
            title: 'Select or assemble workflow nodes',
            detail: 'Connect a trigger, interactive prompt or condition, and final action step cleanly.',
            actionLabel: 'Open Library',
            targetTab: 'automation',
            studioCommand: { command: 'open_library' },
            isSatisfied: metrics.workflowsTotal > 0,
          },
          {
            id: 'ac_2',
            stage: 'During',
            title: 'Run dry simulation test',
            detail: 'Verify branch matching, wait outcomes, and variables without sending live messages.',
            actionLabel: 'Run Test',
            targetTab: 'automation',
            studioCommand: {
              command: 'open_simulator',
              workflowId: metrics.workflowHealth[0]?._id,
            },
            isSatisfied: recentAction?.type === 'workflow_tested' || flowLive,
          },
          {
            id: 'ac_3',
            stage: 'During',
            title: 'Switch workflow toggle Live',
            detail: 'Enable live execution once pre-flight diagnostics show zero graph errors.',
            actionLabel: 'Open Studio',
            targetTab: 'automation',
            isSatisfied: flowLive,
          },
          {
            id: 'ac_4',
            stage: 'After',
            title: 'Enroll contacts and inspect Run Logs',
            detail: 'Enroll contacts from Contacts and trace executed steps in Run Logs.',
            actionLabel: 'Open Run Logs',
            targetTab: 'automation',
            studioCommand: {
              command: 'open_logs',
              workflowId: metrics.workflowHealth[0]?._id,
            },
            isSatisfied: metrics.failedLast24hTotal === 0 && flowLive,
          },
        ],
      },
      {
        id: 'delivery_health',
        title: 'Meta Delivery & CoEx Health',
        subtitle: 'Keep CoEx bridges alive every 14 days, clear Meta 190/131042 alerts, and monitor errors.',
        steps: [
          {
            id: 'dh_1',
            stage: 'Before',
            title: 'Verify CoEx QR bridge, 190 auth & Meta billing',
            detail: 'Confirm all team numbers show active quality and have no 131042 payment blocks.',
            actionLabel: 'Open Settings',
            targetTab: 'connectors',
            openSettingsSection: 'integrations',
            isSatisfied:
              channelReady &&
              (metrics.channelsSummary?.needsReauthCount ?? 0) === 0 &&
              (metrics.channelsSummary?.coexCritical14dCount ?? 0) === 0,
          },
          {
            id: 'dh_2',
            stage: 'Before',
            title: 'Eliminate rejected templates',
            detail: 'Keep templates categorized accurately between Utility, Marketing, and Auth.',
            actionLabel: 'Open Templates',
            targetTab: 'templates',
            isSatisfied: metrics.rejectedTemplates.length === 0 && templateReady,
          },
          {
            id: 'dh_3',
            stage: 'After',
            title: 'Resolve failed runs from last 24h',
            detail: 'Inspect failed step traces, retry recovered runs, and clear invalid inputs.',
            actionLabel: 'Inspect Logs',
            targetTab: 'automation',
            studioCommand: {
              command: 'open_logs',
              workflowId: metrics.recentFailingWorkflows[0]?._id || metrics.workflowHealth[0]?._id,
              runId: metrics.recentFailingWorkflows[0]?.lastFailedRunId || undefined,
            },
            isSatisfied: metrics.failedLast24hTotal === 0,
          },
        ],
      },
    ];
  }, [effectiveVertical, telemetry?.weddingMetrics, domainCopy, metrics, recentAction]);

  const triggerRefreshTelemetry = useCallback(
    () => refreshTelemetry(true, false),
    [refreshTelemetry]
  );

  return useMemo(
    () => ({
      isLoading,
      isReady,
      hadPartialError: telemetry?.hadPartialError ?? false,
      metrics,
      currentPageGuide,
      readinessItems,
      allSuggestions,
      activeSuggestions,
      completedSuggestions,
      dismissedSuggestions,
      popupQueue,
      playbooks,
      domainCopy,
      recentAction,
      actionRevision,
      autoSurfaceAfterActions: persistedState.autoSurfaceAfterActions,
      isPopupSuppressed: persistedState.popupSuppressed,
      autoGuideWhenStuck: persistedState.autoGuideWhenStuck,
      mutedGuidePages: persistedState.mutedGuidePages,
      refreshTelemetry: triggerRefreshTelemetry,
      dismissSuggestion,
      snoozeSuggestion,
      markSuggestionDone,
      restoreSuggestion,
      restoreAllDismissed,
      toggleAutoSurfaceAfterActions,
      suppressPopup,
      resetPopupSuppression,
      toggleAutoGuideWhenStuck,
      muteGuideForPage,
      resetMutedGuidePages,
    }),
    [
      isLoading,
      isReady,
      telemetry?.hadPartialError,
      metrics,
      currentPageGuide,
      readinessItems,
      allSuggestions,
      activeSuggestions,
      completedSuggestions,
      dismissedSuggestions,
      popupQueue,
      playbooks,
      domainCopy,
      recentAction,
      actionRevision,
      persistedState.autoSurfaceAfterActions,
      persistedState.popupSuppressed,
      persistedState.autoGuideWhenStuck,
      persistedState.mutedGuidePages,
      triggerRefreshTelemetry,
      dismissSuggestion,
      snoozeSuggestion,
      markSuggestionDone,
      restoreSuggestion,
      restoreAllDismissed,
      toggleAutoSurfaceAfterActions,
      suppressPopup,
      resetPopupSuppression,
      toggleAutoGuideWhenStuck,
      muteGuideForPage,
      resetMutedGuidePages,
    ]
  );
}

export type SuggestionsEngineResult = ReturnType<typeof useSuggestionsEngine>;
