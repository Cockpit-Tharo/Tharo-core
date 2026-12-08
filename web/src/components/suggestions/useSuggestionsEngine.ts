'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { apiClient } from '@/lib/api';
import { Customer, MetaTemplate, TabType, Tenant } from '@/types';
import { IndustryVerticalId } from '@/config/verticals/types';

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
  | 'message_sent';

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
}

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
  approvedTemplatesCount: number;
  campaignsCount: number;
}

export interface TelemetrySnapshot {
  customers: Customer[];
  customersSummary: CustomersSummaryTelemetry;
  workflowHealth: WorkflowHealthItem[];
  workflowSummary: WorkflowHealthSummaryTelemetry;
  templates: MetaTemplate[];
  campaigns: CampaignTelemetrySummary[];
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
  weddingSubTab?: string;
  customer?: Customer;
  studioCommand?: StudioCommandPayload;
  relevantTabs: TabType[];
  priorityScore: number;
}

export interface ReadinessItem {
  id: string;
  label: string;
  statusText: string;
  isReady: boolean;
  targetTab: TabType;
}

export interface PlaybookStep {
  id: string;
  stage: 'Before' | 'During' | 'After';
  title: string;
  detail: string;
  actionLabel: string;
  targetTab: TabType;
  weddingSubTab?: string;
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
  autoSurfaceAfterActions: boolean;
  popupSuppressed: boolean;
}

const TELEMETRY_TTL_MS = 60_000;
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
  autoSurfaceAfterActions: true,
  popupSuppressed: false,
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
      autoSurfaceAfterActions:
        typeof parsed.autoSurfaceAfterActions === 'boolean' ? parsed.autoSurfaceAfterActions : true,
      popupSuppressed:
        typeof parsed.popupSuppressed === 'boolean' ? parsed.popupSuppressed : false,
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

/**
 * Broadcasts a completed user milestone so the Suggestions engine and cross-page popup
 * refresh telemetry and surface the exact next step.
 */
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

/**
 * Queues a targeted Automation Studio command so even if AutomationView mounts asynchronously
 * after switching tabs, it still consumes and opens the exact workflow, node, log, or library template.
 */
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

/**
 * Computes one quiet, contextual Next Step strip state for the currently active workflow in Studio.
 */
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
    const wedFetch = async (path: string) => {
      const r = await fetch(`/api/wedding${path}`, { credentials: 'include' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    };
    let weddingsRes: any;
    try {
      weddingsRes = await wedFetch('/planner/weddings');
    } catch {
      await fetch('/api/wedding/auth/dev-bootstrap', { method: 'POST', credentials: 'include' }).catch(() => null);
      weddingsRes = await wedFetch('/planner/weddings');
    }
    const list: any[] = weddingsRes?.weddings || [];
    const activeId =
      (typeof window !== 'undefined' && window.localStorage.getItem('tharo_wedding_active_id')) ||
      String((list.find((w) => !w.isDemo) || list[0])?._id || '');
    const selected = list.find((w) => String(w._id) === activeId) || list[0] || null;
    if (!selected?._id) return emptySnapshot;

    const wid = encodeURIComponent(String(selected._id));
    const [hhRes, rmRes, trRes, wbRes, tplRes, cmpRes] = await Promise.allSettled([
      wedFetch(`/planner/weddings/${wid}/households`),
      wedFetch(`/planner/weddings/${wid}/rooms`),
      wedFetch(`/planner/weddings/${wid}/replies/triage`),
      wedFetch('/planner/waba-config'),
      wedFetch('/planner/templates'),
      wedFetch(`/planner/weddings/${wid}/campaigns`),
    ]);

    const households = hhRes.status === 'fulfilled' ? hhRes.value.households || [] : [];
    const rooms = rmRes.status === 'fulfilled' ? rmRes.value.rooms || [] : [];
    const triage = trRes.status === 'fulfilled' ? trRes.value : {};
    const waba = wbRes.status === 'fulfilled' ? wbRes.value : {};
    const tpls = tplRes.status === 'fulfilled' ? tplRes.value.templates || [] : [];
    const cmps = cmpRes.status === 'fulfilled' ? cmpRes.value.campaigns || [] : [];

    const draftRooms = rooms.filter((r: any) => r.visibility === 'draft_assigned').length;
    const publishedRooms = rooms.filter(
      (r: any) => r.visibility === 'published' || r.visibility === 'checked_in'
    ).length;
    const audioPending = (triage?.audioReplies || []).filter((x: any) => x.hasUnreviewedReply).length;
    const textPending = (triage?.textReplies || []).filter((x: any) => x.hasUnreviewedReply).length;
    const unlinkedNums = (triage?.unlinkedNumbers || []).length;
    const pendingRsvp = households.filter((h: any) => h.rsvpStatus === 'pending').length;
    const confirmedRsvp = households.filter(
      (h: any) => h.rsvpStatus === 'confirmed' || h.rsvpStatus === 'partial'
    ).length;

    return {
      ...emptySnapshot,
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
        approvedTemplatesCount: tpls.filter((t: any) => t.status === 'APPROVED').length,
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
  activeVertical?: IndustryVerticalId | string
): Promise<TelemetrySnapshot> {
  let weddingSuffix = '';
  if (activeVertical === 'wedding_os' && typeof window !== 'undefined') {
    try {
      weddingSuffix = `:${window.localStorage.getItem('tharo_wedding_active_id') || 'default'}`;
    } catch {
      weddingSuffix = ':default';
    }
  }
  const cacheKey = activeVertical === 'wedding_os' ? `${tenant.id}:wedding_os${weddingSuffix}` : tenant.id;
  const cached = telemetryCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.fetchedAt < TELEMETRY_TTL_MS) {
    return cached;
  }

  const existingPromise = inFlightTelemetry.get(cacheKey);
  if (!force && existingPromise) {
    return existingPromise;
  }

  if (activeVertical === 'wedding_os') {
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
    const results = await Promise.allSettled([
      apiClient(`/api/customers?tenantId=${tenant.id}&limit=25`),
      apiClient(`/api/customers/summary?tenantId=${tenant.id}`),
      apiClient('/api/workflows/health'),
      apiClient(`/api/tenants/${tenant.slug}/templates`),
      apiClient('/api/campaigns'),
    ]);

    let hadPartialError = false;

    const customersRes =
      results[0].status === 'fulfilled'
        ? (results[0].value as { customers?: Customer[]; total?: number })
        : null;
    if (results[0].status === 'rejected') hadPartialError = true;

    const summaryRes =
      results[1].status === 'fulfilled'
        ? (results[1].value as { summary?: CustomersSummaryTelemetry })
        : null;
    if (results[1].status === 'rejected') hadPartialError = true;

    const wfHealthRes =
      results[2].status === 'fulfilled'
        ? (results[2].value as {
            summary?: WorkflowHealthSummaryTelemetry;
            workflows?: WorkflowHealthItem[];
          })
        : null;
    if (results[2].status === 'rejected') hadPartialError = true;

    const templatesRes =
      results[3].status === 'fulfilled'
        ? (results[3].value as { templates?: MetaTemplate[] })
        : null;
    if (results[3].status === 'rejected') hadPartialError = true;

    const campaignsRes =
      results[4].status === 'fulfilled'
        ? (results[4].value as { campaigns?: CampaignTelemetrySummary[] })
        : null;
    if (results[4].status === 'rejected') hadPartialError = true;

    const customers = Array.isArray(customersRes?.customers) ? customersRes.customers : [];
    const fallbackSummary: CustomersSummaryTelemetry = {
      total: typeof customersRes?.total === 'number' ? customersRes.total : customers.length,
      optedOut: customers.filter((c) => c.optOut).length,
      tagged: customers.filter((c) => !c.optOut && Array.isArray(c.tags) && c.tags.length > 0).length,
      unlabeled: customers.filter(
        (c) => !c.optOut && (!Array.isArray(c.tags) || c.tags.length === 0)
      ).length,
      awaiting: customers.filter((c) => !c.optOut && (c.slaBreached || c.chatStatus === 'awaiting_reply'))
        .length,
      slaBreached: customers.filter((c) => !c.optOut && c.slaBreached).length,
    };

    const wfHealthList = Array.isArray(wfHealthRes?.workflows) ? wfHealthRes.workflows : [];
    const wfSummary: WorkflowHealthSummaryTelemetry = wfHealthRes?.summary ?? {
      totalWorkflows: wfHealthList.length,
      activeWorkflows: wfHealthList.filter((w) => w.enabled).length,
      pausedWorkflows: wfHealthList.filter((w) => !w.enabled).length,
      failedLast24hTotal: wfHealthList.reduce((acc, w) => acc + w.failedLast24h, 0),
      activeWaitingTotal: wfHealthList.reduce((acc, w) => acc + w.activeWaitingRuns, 0),
      stuckWaitingTotal: wfHealthList.reduce((acc, w) => acc + w.stuckWaitingRuns, 0),
      validatorErrorWorkflows: wfHealthList.filter((w) => w.validatorErrorCount > 0).length,
    };

    const snapshot: TelemetrySnapshot = {
      customers,
      customersSummary: summaryRes?.summary ?? fallbackSummary,
      workflowHealth: wfHealthList,
      workflowSummary: wfSummary,
      templates: Array.isArray(templatesRes?.templates) ? templatesRes.templates : [],
      campaigns: Array.isArray(campaignsRes?.campaigns) ? campaignsRes.campaigns : [],
      fetchedAt: Date.now(),
      hadPartialError,
    };

    telemetryCache.set(cacheKey, snapshot);
    return snapshot;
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
        verticalTabLabel: 'Dental Hub',
        starterLeadTemplateId: 'starter_ctwa_concierge',
      };
    case 'salon':
      return {
        workspaceLabel: 'Salon & Spa',
        leadNoun: 'client',
        leadPlural: 'clients',
        leadPluralTitle: 'Clients',
        bookingNoun: 'appointment slot',
        verticalTab: 'salon',
        verticalTabLabel: 'Salon Hub',
        starterLeadTemplateId: 'starter_salon_booking_intake',
      };
    case 'developer_os':
      return {
        workspaceLabel: 'Developer Projects',
        leadNoun: 'buyer inquiry',
        leadPlural: 'buyer inquiries',
        leadPluralTitle: 'Buyer Inquiries',
        bookingNoun: 'project site visit',
        verticalTab: 'developer_os',
        verticalTabLabel: 'Developer OS',
        starterLeadTemplateId: 'starter_re_site_visit',
      };
    case 'broker_os':
      return {
        workspaceLabel: 'Channel Partner Desk',
        leadNoun: 'prospect',
        leadPlural: 'prospects',
        leadPluralTitle: 'Prospects',
        bookingNoun: 'property walkthrough',
        verticalTab: 'broker_os',
        verticalTabLabel: 'Channel Partner OS',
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
        priorityScore: 100,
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
          priorityScore: 100,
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
        priorityScore: 98,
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
        priorityScore: 99,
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
        priorityScore: 92,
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
        priorityScore: 94,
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
        priorityScore: 95,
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
        priorityScore: 96,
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
        priorityScore: 99,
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
        priorityScore: 97,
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
        relevantTabs: ['chats'],
        priorityScore: 72,
      };
    default:
      return null;
  }
}

export function useSuggestionsEngine({
  tenant,
  activeTab,
  activeVertical,
}: {
  tenant: Tenant | null;
  activeTab: TabType;
  activeVertical?: IndustryVerticalId | string;
}) {
  const tenantId = tenant?.id;
  const effectiveVertical = activeVertical || tenant?.vertical || 'general';
  const cacheKey = tenantId
    ? effectiveVertical === 'wedding_os'
      ? `${tenantId}:wedding_os`
      : tenantId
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
  const [isLoading, setIsLoading] = useState<boolean>(!telemetry);
  const isReady = Boolean(cacheKey) && telemetry !== null;
  const domainCopy = useMemo(() => getVerticalDomainCopy(effectiveVertical), [effectiveVertical]);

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
    async (force = false) => {
      if (!tenant || !cacheKey) {
        setIsLoading(false);
        return;
      }
      if (force || !telemetryCache.get(cacheKey)) {
        setIsLoading(true);
      }
      try {
        const snap = await fetchTenantTelemetry(tenant, force, effectiveVertical);
        setTelemetryState({ tenantId: cacheKey, snapshot: snap });
      } finally {
        setIsLoading(false);
      }
    },
    [tenant, cacheKey, effectiveVertical]
  );

  useEffect(() => {
    let cancelled = false;
    if (!tenant || !cacheKey) return;
    fetchTenantTelemetry(tenant, false, effectiveVertical)
      .then((snap) => {
        if (!cancelled) {
          setTelemetryState({ tenantId: cacheKey, snapshot: snap });
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tenant, cacheKey, effectiveVertical]);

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
        void refreshTelemetry(true);
      }
    };
    window.addEventListener(ACTION_EVENT_NAME, onActionCompleted);
    return () => window.removeEventListener(ACTION_EVENT_NAME, onActionCompleted);
  }, [refreshTelemetry]);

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
      updatePersisted((prev) => ({
        ...prev,
        dismissedIds: prev.dismissedIds.filter((item) => item !== id),
        completedIds: prev.completedIds.filter((item) => item !== id),
      }));
    },
    [updatePersisted]
  );

  const restoreAllDismissed = useCallback(() => {
    updatePersisted((prev) => ({
      ...prev,
      dismissedIds: [],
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
    const channelsCount = tenant?.channelsCount ?? tenant?.channels?.length ?? 0;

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
    };
  }, [telemetry, tenant]);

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
        },
        {
          id: 'wed_ready_rooms',
          label: 'Reveal Lock Status',
          statusText: (wm?.draftRooms ?? 0) > 0 ? `${wm?.draftRooms} suites locked` : 'All revealed',
          isReady: (wm?.draftRooms ?? 0) === 0,
          targetTab: 'wedding_os',
        },
        {
          id: 'wed_ready_triage',
          label: 'Reply Triage',
          statusText: triageCount > 0 ? `${triageCount} waiting` : 'Queue clear',
          isReady: triageCount === 0,
          targetTab: 'wedding_os',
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
    return [
      {
        id: 'ready_channel',
        label: 'WhatsApp Line',
        statusText:
          metrics.channelsCount > 0
            ? `${metrics.channelsCount} ${metrics.channelsCount === 1 ? 'line connected' : 'lines connected'}`
            : 'Connect channel',
        isReady: metrics.channelsCount > 0,
        targetTab: 'connectors',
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
        statusText: metrics.channelsCount > 0 ? 'Billed via Meta' : 'Connect WABA',
        isReady: metrics.channelsCount > 0,
        targetTab: 'connectors',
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
          id: `wed_triage_${wm.audioPending}_${wm.textPending}_${wm.unlinkedNums}`,
          phase: 'urgent',
          contextLabel: 'Inbound Guest Replies Waiting',
          category: 'Chats',
          title: `Review ${wm.audioPending} Voice & ${wm.textPending} Text Replies${wm.unlinkedNums > 0 ? ` (${wm.unlinkedNums} unlinked)` : ''}`,
          description: 'Open in Wedding WhatsApp Chats cleanly without server audio downloads and apply official RSVPs.',
          actionLabel: 'Open Reply Triage',
          targetTab: 'wedding_os',
          weddingSubTab: 'triage',
          relevantTabs: ['wedding_os', 'chats', 'suggestions'],
          priorityScore: 98,
        });
      }

      if (wm.draftRooms > 0) {
        wedItems.push({
          id: `wed_rooms_lock_${wm.draftRooms}`,
          phase: 'before',
          contextLabel: 'Reveal Lock Active',
          category: 'Contacts',
          title: `Publish Reveal Lock on ${wm.draftRooms} Draft Resort Suite${wm.draftRooms === 1 ? '' : 's'}`,
          description: 'Rooms assigned in draft stay hidden from guest portals until you publish them to checked-in/arriving families.',
          actionLabel: 'Open Rooms Studio',
          targetTab: 'wedding_os',
          weddingSubTab: 'rooms',
          relevantTabs: ['wedding_os', 'suggestions'],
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
          priorityScore: 91,
        });
      }

      if (wm.pendingRsvp > 0) {
        wedItems.push({
          id: `wed_nudge_pending_${wm.pendingRsvp}`,
          phase: 'opportunity',
          contextLabel: 'RSVP Follow-Up Opportunity',
          category: 'Campaigns',
          title: `Follow Up With ${wm.pendingRsvp} Undecided Household${wm.pendingRsvp === 1 ? '' : 's'}`,
          description: `Send a targeted Gate-filtered reminder via ${wm.wabaBrand} in Broadcast Studio.`,
          actionLabel: 'Open Broadcast',
          targetTab: 'broadcast',
          relevantTabs: ['broadcast', 'wedding_os', 'chats'],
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
          priorityScore: 83,
        });
      }

      if (!wm.prepEnabled) {
        wedItems.push({
          id: 'wed_enable_prep_reminders',
          phase: 'before',
          contextLabel: 'Gate 0–3 Prep Automation Paused',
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
        title: `Configure Our Number vs Own Branded Number & CoEx`,
        description: 'Inspect encrypted WABA credentials, Meta webhook URL, and live calendar (.ics) subscription status.',
        actionLabel: 'Open Connectors',
        targetTab: 'connectors',
        relevantTabs: ['connectors', 'broadcast', 'templates', 'chats'],
        priorityScore: 68,
      });

      return wedItems.sort((a, b) => b.priorityScore - a.priorityScore);
    }

    const items: SuggestionItem[] = [];

    // 1. Fresh post-action milestone guidance (active for 10 minutes unless dismissed)
    if (recentAction && clockMs - recentAction.timestamp < 10 * 60_000) {
      const postItem = buildPostActionSuggestion(
        recentAction,
        domainCopy,
        metrics.approvedTemplatesCount > 0
      );
      if (postItem) items.push(postItem);
    }

    // 2. Recent 24h failed workflow runs (clears automatically once resolved without new 24h failures)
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

    // 3. Draft or broken workflows caught by static pre-flight validator
    if (metrics.invalidWorkflows.length > 0) {
      const broken = metrics.invalidWorkflows[0];
      items.push({
        id: `fix_validator_${broken._id}_${broken.validatorErrorCount}`,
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
        priorityScore: 93,
      });
    }

    // 4. Urgent awaiting / SLA breached conversations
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
        description: `${metrics.awaitingCount} conversation${metrics.awaitingCount === 1 ? ' is' : 's are'} waiting for an agent response. ${windowDetail}`,
        actionLabel: 'Open Chat',
        targetTab: 'chats',
        customer: lead,
        relevantTabs: [
          'chats',
          'contacts',
          'dental',
          'salon',
          'developer_os',
          'broker_os',
          'real_estate',
        ],
        priorityScore: metrics.slaBreachedCount > 0 ? 94 : 88,
      });
    }

    // 5. Stuck waiting/delayed workflow runs (> 24h old)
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
        priorityScore: 87,
      });
    }

    // 6. Meta Direct Billing setup reminder when no channel connected
    if (metrics.channelsCount === 0) {
      items.push({
        id: 'wallet_low_balance',
        phase: 'before',
        contextLabel: 'Before Dispatching Templates',
        category: 'Account',
        title: 'Link Payment Method in Meta Business Manager',
        description: 'WhatsApp template charges are billed directly by Meta to your WABA payment card with zero Tharo markup.',
        actionLabel: 'Open Connectors',
        targetTab: 'connectors',
        relevantTabs: ['broadcast', 'templates', 'automation'],
        priorityScore: 91,
      });
    }

    // 7. Approved or rejected template checks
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
        priorityScore: 90,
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

    // 8. Studio coverage recommendations tailored to workspace workflows & vertical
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
        priorityScore: 86,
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
        priorityScore: 87,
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
        priorityScore: 77,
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
        priorityScore: 74,
      });
    }

    // 9. Unlabeled contacts check using real backend summary count
    if (metrics.unlabeledCustomersCount > 0) {
      items.push({
        id: 'tag_unlabeled_contacts',
        phase: 'before',
        contextLabel: 'Before Running Campaigns',
        category: 'Contacts',
        title: `Tag ${metrics.unlabeledCustomersCount} Unlabeled Contact${metrics.unlabeledCustomersCount === 1 ? '' : 's'}`,
        description: `Unlabeled contacts cannot be targeted cleanly in segmented campaigns or label workflows.`,
        actionLabel: 'Label Contacts',
        targetTab: 'contacts',
        relevantTabs: ['contacts', 'broadcast'],
        priorityScore: 79,
      });
    }

    // 10. Ready campaign opportunity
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
        priorityScore: 80,
      });
    }

    // 11. Page-grounded workspace & webhook checks
    items.push({
      id: `vertical_hub_check_${domainCopy.verticalTab}`,
      phase: 'opportunity',
      contextLabel: `${domainCopy.workspaceLabel} Overview`,
      category: 'Account',
      title: `Review ${domainCopy.workspaceLabel} Bookings & Pipeline`,
      description: `Check today's ${domainCopy.bookingNoun} schedule and trigger post-visit follow-ups directly inside Tharo.`,
      actionLabel: `Open ${domainCopy.verticalTabLabel}`,
      targetTab: domainCopy.verticalTab,
      relevantTabs: ['chats', 'calendar', domainCopy.verticalTab, 'connectors'],
      priorityScore: 60,
    });

    items.push({
      id: 'verify_webhook_connectors',
      phase: 'before',
      contextLabel: 'System Setup Check',
      category: 'Account',
      title: 'Confirm Webhook Signature and Number Health',
      description: 'Inspect Meta quality rating, messaging tier limits, and webhook delivery health.',
      actionLabel: 'Check Connectors',
      targetTab: 'connectors',
      relevantTabs: ['connectors', 'broadcast', 'templates'],
      priorityScore: 55,
    });

    return items.sort((a, b) => b.priorityScore - a.priorityScore);
  }, [effectiveVertical, telemetry?.weddingMetrics, recentAction, clockMs, domainCopy, metrics]);

  const activeSuggestions = useMemo(
    () =>
      allSuggestions.filter(
        (item) =>
          !persistedState.dismissedIds.includes(item.id) &&
          !persistedState.completedIds.includes(item.id)
      ),
    [allSuggestions, persistedState]
  );

  const completedSuggestions = useMemo(
    () => allSuggestions.filter((item) => persistedState.completedIds.includes(item.id)),
    [allSuggestions, persistedState.completedIds]
  );

  const dismissedSuggestions = useMemo(
    () => allSuggestions.filter((item) => persistedState.dismissedIds.includes(item.id)),
    [allSuggestions, persistedState.dismissedIds]
  );

  const popupQueue = useMemo(() => {
    const scored = [...activeSuggestions].sort((a, b) => {
      const aMatch = a.relevantTabs.includes(activeTab) ? 1 : 0;
      const bMatch = b.relevantTabs.includes(activeTab) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return b.priorityScore - a.priorityScore;
    });
    return scored.slice(0, 5);
  }, [activeSuggestions, activeTab]);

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
              title: 'Configure Our Number or Own WABA & CoEx',
              detail: `Active sender: ${wm?.wabaBrand || 'Wedding Invite'}. Tokens are encrypted at rest via AES-256-GCM.`,
              actionLabel: 'Open Connectors',
              targetTab: 'connectors',
              isSatisfied: wabaReady,
            },
            {
              id: 'wed_pb_2',
              stage: 'Before',
              title: 'Approve official invite & hospitality templates',
              detail: 'Verify Header, Footer, and interactive buttons with Meta Oct 2026 cost preview.',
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
          title: 'RSVP, Gate 0–3 & Room Reveal Cycle',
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
              title: 'Lift Reveal Lock & confirm arrivals in Rooms Studio',
              detail: `${wm?.publishedRooms ?? 0} published · ${wm?.draftRooms ?? 0} held in Reveal Lock.`,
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
    const walletReady = metrics.channelsCount > 0;
    const channelReady = metrics.channelsCount > 0;

    return [
      {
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
      },
      {
        id: 'broadcast_cycle',
        title: 'Targeted Broadcast Cycle',
        subtitle: 'Prepare segments and wallet credit first, dispatch safely, and convert replies.',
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
            title: 'Keep wallet safety buffer funded',
            detail: 'Maintain ₹500 or more so upfront template charges never interrupt a large batch.',
            actionLabel: 'Review Campaigns',
            targetTab: 'broadcast',
            isSatisfied: walletReady,
          },
          {
            id: 'bc_3',
            stage: 'During',
            title: 'Schedule paced campaign batch',
            detail: 'Tharo OS paces outbound templates to protect quality rating.',
            actionLabel: 'Create Campaign',
            targetTab: 'broadcast',
            isSatisfied: campaignDone,
          },
          {
            id: 'bc_4',
            stage: 'After',
            title: 'Follow up with campaign respondents',
            detail: 'Inbound replies appear immediately in Chats and can trigger Studio follow-ups.',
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
        title: 'Meta Delivery & Account Health',
        subtitle: 'Keep phone line quality green and resolve recent template or flow errors.',
        steps: [
          {
            id: 'dh_1',
            stage: 'Before',
            title: 'Verify Meta number and webhook status',
            detail: 'Confirm your WhatsApp Business API phone line and HMAC signature checks.',
            actionLabel: 'Open Connectors',
            targetTab: 'connectors',
            isSatisfied: channelReady,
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

  return {
    isLoading,
    isReady,
    hadPartialError: telemetry?.hadPartialError ?? false,
    metrics,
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
    refreshTelemetry: () => refreshTelemetry(true),
    dismissSuggestion,
    markSuggestionDone,
    restoreSuggestion,
    restoreAllDismissed,
    toggleAutoSurfaceAfterActions,
    suppressPopup,
    resetPopupSuppression,
  };
}
