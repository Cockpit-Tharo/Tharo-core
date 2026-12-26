import axios from 'axios';
import { safeAxiosRequest } from '../security/safeHttpClient';
import mongoose from 'mongoose';
import Workflow, { IWorkflow, IWorkflowEdge, IWorkflowNode } from './Workflow';
import WorkflowRun, { IWorkflowRun } from './WorkflowRun';
import CustomEvent from './CustomEvent';
import BroadcastGroup from '../campaign/BroadcastGroup';
import Customer, { ICustomer } from '../messaging/Customer';
import Message from '../messaging/Message';
import Tenant, { ITenant } from '../tenant/Tenant';
import { assertWorkspaceBillingActive, isWorkspaceBillingActive } from '../billing/subscriptionGuard';
import ScheduledMessage from '../queue/ScheduledMessage';
import { enqueueWorkflowDelayJob } from '../queue/bullmqQueues';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import { sanitizeMetaTemplateParam } from '../templates/salonTemplateLibrary';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { dispatchOutboundWebhook } from '../webhook/outboundWebhookService';
import { createRazorpayPaymentLink } from '../../connectors/payments/razorpayConnector';
import { createCashfreePaymentLink } from '../../connectors/payments/cashfreeConnector';
import { createStripePaymentLink } from '../../connectors/payments/stripeConnector';
import { generateUPIPaymentLink } from '../../connectors/payments/upiConnector';
import { generateAndStorePdfDocument } from '../../connectors/documents/pdfConnector';
import SalonAppointment from '../../models/salon/SalonAppointment';
import DentalAppointment from '../../models/dental/DentalAppointment';
import { sendMetaCAPIEvent } from '../../connectors/meta-ads/capiConnector';
import { handleAIAutoReply } from '../ai/aiReplyEngine';
import { pickRoundRobinHandoffAgent } from '../messaging/leadRoutingService';

function normalizeE164Phone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
}
import { decryptSecret } from '../security/secretCrypto';
import {
  assertSafeWebhookDns,
  isSafeExternalWebhookUrl,
  validateNodeConfig,
  validateWorkflowGraph
} from './workflowValidator';

const MAX_EXECUTION_STEPS = 40;
const MAX_LIFETIME_STEPS = 100;

export type WorkflowTriggerEvent =
  | 'ctwa_lead'
  | 'first_message'
  | 'keyword_match'
  | 'interactive_reply'
  | 'new_contact_created'
  | 'conversation_assigned'
  | 'tag_added'
  | 'payment_received'
  | 'appointment_booked'
  | 'appointment_confirmed'
  | 'appointment_rescheduled'
  | 'appointment_cancelled'
  | 'appointment_noshow'
  | 'appointment_completed'
  | 'followup_scheduled'
  | 'waitlist_slot_open'
  | 'client_created'
  | 'low_stock'
  | 'claim_overdue'
  | 'order_received'
  | 'attribute_changed'
  | 'conversation_opened'
  | 'conversation_closed'
  | 'first_daily_message'
  | 'no_keyword_match'
  | 'template_delivered'
  | 'sla_breached'
  | 'incoming_call'
  | 'flow_submitted'
  | 'google_sheets_row'
  | 'inbound_webhook'
  | 'custom_event'
  | 'repeat_weekly'
  | 'manual';

export interface WorkflowEventContext {
  incomingText?: string;
  interactiveId?: string;
  interactiveTitle?: string;
  addedTags?: string[];
  campaignName?: string;
  adSetName?: string;
  paymentAmount?: number;
  vertical?: 'dental' | 'salon' | 'developer_os' | 'broker_os' | string;
  [key: string]: any;
}

const BLOCKED_PATH_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function resolveNestedValue(source: any, rawPath: string): unknown {
  if (!source || typeof source !== 'object' || !rawPath) return undefined;
  const parts = rawPath.split('.').filter(Boolean);
  let cursor: any = source;
  for (const part of parts) {
    if (BLOCKED_PATH_KEYS.has(part)) return undefined;
    if (cursor === null || cursor === undefined) return undefined;
    if (cursor instanceof Map) {
      cursor = cursor.get(part);
    } else if (typeof cursor === 'object') {
      if (!Object.prototype.hasOwnProperty.call(cursor, part) && !Array.isArray(cursor)) {
        return undefined;
      }
      cursor = cursor[part];
    } else {
      return undefined;
    }
  }
  return cursor;
}

function resolveVariableExpression(
  rawExpr: string,
  customer: Partial<ICustomer>,
  vars: Record<string, any>
): unknown {
  const key = String(rawExpr || '').replace(/^\{\{\s*|\s*\}\}$/g, '').trim();
  if (!key) return undefined;
  const k = key.toLowerCase();
  const fullName = (customer.name || 'Customer').trim();
  const firstName = fullName.split(/\s+/)[0] || fullName;

  if (k === 'name') return fullName;
  if (k === 'first_name') return firstName;
  if (k === 'phone') return customer.phone || '';
  if (k === 'email') return customer.email || '';

  if (key.startsWith('customer.')) {
    const sub = key.slice('customer.'.length);
    if (sub.startsWith('customFields.')) {
      const cfKey = sub.slice('customFields.'.length);
      return customer.customFields instanceof Map
        ? customer.customFields.get(cfKey)
        : (customer.customFields as any)?.[cfKey];
    }
    return resolveNestedValue(customer, sub);
  }

  if (key.startsWith('customFields.')) {
    const cfKey = key.slice('customFields.'.length);
    return customer.customFields instanceof Map
      ? customer.customFields.get(cfKey)
      : (customer.customFields as any)?.[cfKey];
  }

  if (vars[key] !== undefined) return vars[key];
  if (vars[k] !== undefined) return vars[k];

  const nested = resolveNestedValue(vars, key);
  if (nested !== undefined) return nested;

  if (key.startsWith('vars.')) {
    const stripped = key.slice('vars.'.length);
    const strippedVal = resolveNestedValue(vars, stripped);
    if (strippedVal !== undefined) return strippedVal;
  }

  return undefined;
}

function interpolateText(template: string, customer: Partial<ICustomer>, vars: Record<string, any>): string {
  if (!template || typeof template !== 'string') return '';

  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_, key: string) => {
    const resolved = resolveVariableExpression(key, customer, vars);
    if (resolved === undefined || resolved === null) return `{{${key}}}`;
    if (typeof resolved === 'object' && !(resolved instanceof Date)) {
      try {
        return JSON.stringify(resolved);
      } catch {
        return String(resolved);
      }
    }
    return String(resolved);
  });
}

function interpolateJsonTemplate(rawJson: string, customer: Partial<ICustomer>, vars: Record<string, any>): any {
  const quotedReplaced = rawJson.replace(
    /"\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}"/g,
    (_, key: string) => {
      const resolved = resolveVariableExpression(key, customer, vars);
      if (resolved === undefined || resolved === null) return JSON.stringify('');
      const asStr =
        resolved instanceof Date
          ? resolved.toISOString()
          : typeof resolved === 'object'
            ? JSON.stringify(resolved)
            : String(resolved);
      return JSON.stringify(asStr);
    }
  );
  const fullReplaced = quotedReplaced.replace(
    /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g,
    (_, key: string) => {
      const resolved = resolveVariableExpression(key, customer, vars);
      if (resolved === undefined || resolved === null) return 'null';
      if (resolved instanceof Date) return JSON.stringify(resolved.toISOString());
      return JSON.stringify(resolved);
    }
  );
  return JSON.parse(fullReplaced);
}

async function saveCustomerIfPersisted(customer: ICustomer): Promise<void> {
  if (!customer || customer.isNew || (customer as any).__ephemeralSystemContext) {
    return;
  }
  await customer.save();
}

async function safeWorkflowSendWhatsApp(
  customer: ICustomer,
  options: Parameters<typeof sendWhatsAppSmartMessage>[0]
): Promise<boolean> {
  if (
    !customer ||
    !String(customer.phone || '').trim() ||
    (customer as any).__ephemeralSystemContext
  ) {
    return false;
  }
  await sendWhatsAppSmartMessage(options);
  return true;
}

function normalizeTag(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/^-+|-+$/g, '');
}

function findNextEdge(
  edges: IWorkflowEdge[],
  sourceNode: IWorkflowNode,
  preferredHandle?: string
): IWorkflowEdge | undefined {
  const outgoing = edges.filter((e) => e.source === sourceNode.id);
  if (outgoing.length === 0) return undefined;

  if (preferredHandle) {
    const hLower = preferredHandle.toLowerCase();
    const byHandle = outgoing.find((e) => (e.sourceHandle || '').toLowerCase() === hLower);
    if (byHandle) return byHandle;

    const byLabel = outgoing.find((e) => (e.label || '').toLowerCase() === hLower);
    if (byLabel) return byLabel;

    if (sourceNode.type === 'condition') {
      const wantFalse = hLower === 'false' || hLower === 'no';
      const byBoolean = outgoing.find((e) => {
        const lbl = (e.label || e.sourceHandle || '').toLowerCase();
        const isFalse = lbl.includes('false') || lbl.includes('unpaid') || lbl === 'no';
        return wantFalse ? isFalse : !isFalse;
      });
      if (byBoolean) return byBoolean;
    }
  }

  // Fallback to default handle or first edge if not strict condition mismatch
  if (preferredHandle && ['false', 'true', 'timeout'].includes(preferredHandle.toLowerCase())) {
    return outgoing.find((e) => !e.sourceHandle && !e.label);
  }

  return outgoing.find((e) => (e.sourceHandle || '').toLowerCase() === 'default') || outgoing[0];
}

function evaluateCondition(
  node: IWorkflowNode,
  customer: ICustomer,
  vars: Record<string, any>
): boolean {
  const cfg = node.config || {};
  const rule = String(cfg.conditionRule || cfg.field || '').toLowerCase();
  const op = String(cfg.operator || 'equals').toLowerCase();
  const expectedRaw = interpolateText(String(cfg.value ?? ''), customer, vars);
  const expected = expectedRaw.toLowerCase();

  if (rule === 'window_24h' || rule === 'session_open') {
    const lastInbound = customer.lastMessageReceivedAt
      ? new Date(customer.lastMessageReceivedAt).getTime()
      : 0;
    return Date.now() - lastInbound < 24 * 60 * 60 * 1000;
  }

  if (rule === 'has_tag' || rule === 'tags') {
    const targetTag = normalizeTag(String(cfg.tagName || cfg.value || ''));
    return (customer.tags || []).map((t) => t.toLowerCase()).includes(targetTag);
  }

  if (rule === 'advance_paid' || rule === 'paymentstatus') {
    const actual = String(vars.paymentStatus || customer.customFields?.get?.('paymentStatus') || '').toLowerCase();
    return actual === 'paid' || vars.paymentReceived === true;
  }

  if (rule === 'last_message' || rule === 'incomingtext') {
    const actualText = String(vars.incomingText || '').toLowerCase();
    if (op === 'contains') return actualText.includes(expected);
    if (op === 'not_contains') return !actualText.includes(expected);
    if (op === 'not_equals') return actualText !== expected;
    return actualText === expected;
  }

  if (rule === 'leadstage' || rule === 'lead_stage') {
    const actual = String(customer.leadStage || '').toLowerCase();
    if (op === 'contains') return actual.includes(expected);
    if (op === 'not_contains') return !actual.includes(expected);
    return op === 'not_equals' ? actual !== expected : actual === expected;
  }

  if (rule === 'chatstatus' || rule === 'chat_status') {
    const actual = String(customer.chatStatus || '').toLowerCase();
    if (op === 'contains') return actual.includes(expected);
    if (op === 'not_contains') return !actual.includes(expected);
    return op === 'not_equals' ? actual !== expected : actual === expected;
  }

  if (rule === 'chatqueue' || rule === 'chat_queue') {
    const actual = String(customer.chatQueue || '').toLowerCase();
    if (op === 'contains') return actual.includes(expected);
    if (op === 'not_contains') return !actual.includes(expected);
    return op === 'not_equals' ? actual !== expected : actual === expected;
  }

  if (rule === 'inactive_hours') {
    const hrs = Number(cfg.value || 24);
    const lastMs = customer.lastInteraction ? new Date(customer.lastInteraction).getTime() : 0;
    return Date.now() - lastMs >= hrs * 60 * 60 * 1000;
  }

  if (rule === 'time_of_day') {
    const tz = String(cfg.timezone || 'Asia/Kolkata').trim() || 'Asia/Kolkata';
    let startStr = String(cfg.startTime || '').trim();
    let endStr = String(cfg.endTime || '').trim();
    if ((!startStr || !endStr) && typeof cfg.value === 'string' && cfg.value.includes('-')) {
      const parts = cfg.value.split('-').map((p) => p.trim());
      if (parts.length === 2) {
        startStr = parts[0];
        endStr = parts[1];
      }
    }
    if (!/^\d{1,2}:\d{2}$/.test(startStr) || !/^\d{1,2}:\d{2}$/.test(endStr)) {
      return false;
    }
    const padHHMM = (raw: string) => {
      const [h, m] = raw.split(':');
      return `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
    };
    const startNorm = padHHMM(startStr);
    const endNorm = padHHMM(endStr);
    try {
      const current = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(new Date());
      // Support overnight ranges such as 18:00-09:00
      if (startNorm <= endNorm) {
        return current >= startNorm && current <= endNorm;
      }
      return current >= startNorm || current <= endNorm;
    } catch {
      return false;
    }
  }

  const rawField = String(cfg.field || cfg.variablePath || cfg.customFieldKey || cfg.conditionRule || '').trim();
  const fieldKey = rawField.replace(/^\{\{\s*|\s*\}\}$/g, '').trim();
  const resolvedVar = resolveVariableExpression(fieldKey, customer, vars);
  const customVal = customer.customFields?.get?.(fieldKey);
  const actualRaw = resolvedVar !== undefined ? resolvedVar : customVal;
  const actualVal = actualRaw !== undefined && actualRaw !== null ? String(actualRaw).toLowerCase() : '';

  if (op === 'contains') return actualVal.includes(expected);
  if (op === 'not_contains') return !actualVal.includes(expected);
  if (op === 'not_equals') return actualVal !== expected;
  if (op === 'exists') return actualRaw !== undefined && actualRaw !== null && actualVal !== '';
  if (op === 'in') {
    const list = expected.split(',').map((s) => s.trim()).filter(Boolean);
    return list.includes(actualVal);
  }
  if (op === 'gt' || op === '>') return Number(actualRaw) > Number(expectedRaw);
  if (op === 'gte' || op === '>=') return Number(actualRaw) >= Number(expectedRaw);
  if (op === 'lt' || op === '<') return Number(actualRaw) < Number(expectedRaw);
  if (op === 'lte' || op === '<=') return Number(actualRaw) <= Number(expectedRaw);
  return expected ? actualVal === expected : Boolean(actualVal);
}

function evaluateSwitchRoute(
  node: IWorkflowNode,
  incomingText: string,
  interactiveId?: string,
  customer?: Partial<ICustomer>,
  vars?: Record<string, any>
): string {
  const routes: Array<{ id?: string; keyword?: string; label?: string }> = Array.isArray(node.config?.routes)
    ? node.config.routes
    : [];
  const sourceExpr = String(
    node.config?.sourceVariable || node.config?.variable || node.config?.field || node.config?.expression || ''
  ).trim();
  let evaluatedSubject = incomingText || '';
  if (sourceExpr && vars) {
    const resolved = resolveVariableExpression(sourceExpr, customer || {}, vars);
    evaluatedSubject = resolved !== undefined && resolved !== null ? String(resolved) : '';
  }

  const textLower = evaluatedSubject.trim().toLowerCase();
  const idLower = (interactiveId || '').trim().toLowerCase();

  for (let idx = 0; idx < routes.length; idx++) {
    const route = routes[idx];
    const kw = (route.keyword || route.label || '').trim().toLowerCase();
    if (!kw) continue;
    const kwTerms = kw.split(',').map((k) => k.trim()).filter(Boolean);
    if (kwTerms.some((term) => textLower.includes(term) || (idLower && idLower === term))) {
      return route.id || `route_${idx}`;
    }
  }
  return 'default';
}

function isWithinWorkingHours(node: IWorkflowNode, tenant: ITenant): boolean {
  const startStr = node.config?.startTime || tenant.settings?.businessHours?.start || '09:00';
  const endStr = node.config?.endTime || tenant.settings?.businessHours?.end || '20:00';
  const tz = node.config?.timezone || tenant.settings?.businessHours?.timezone || 'Asia/Kolkata';
  const daysOfWeek: number[] | undefined = Array.isArray(node.config?.daysOfWeek)
    ? node.config.daysOfWeek
    : undefined;

  try {
    const now = new Date();
    if (daysOfWeek && daysOfWeek.length > 0) {
      const weekdayShort = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(now);
      const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      const dayNum = dayMap[weekdayShort];
      if (dayNum !== undefined && !daysOfWeek.includes(dayNum)) {
        return false;
      }
    }

    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    const current = formatter.format(now);
    return current >= startStr && current <= endStr;
  } catch {
    return true;
  }
}

function computeDelayDate(node: IWorkflowNode): Date {
  if (node.type === 'wait_till' && node.config?.targetDateTime) {
    const parsed = new Date(node.config.targetDateTime);
    if (!isNaN(parsed.getTime()) && parsed.getTime() > Date.now()) {
      return parsed;
    }
  }

  const rawDuration = Number(node.config?.duration ?? 15);
  const duration = isNaN(rawDuration) || rawDuration <= 0 ? 1 : rawDuration;
  const unit = String(node.config?.unit || 'minutes').toLowerCase();

  let multiplierMs = 60 * 1000;
  if (unit.startsWith('sec')) multiplierMs = 1000;
  else if (unit.startsWith('hour')) multiplierMs = 60 * 60 * 1000;
  else if (unit.startsWith('day')) multiplierMs = 24 * 60 * 60 * 1000;

  return new Date(Date.now() + duration * multiplierMs);
}

function matchesTriggerNode(
  node: IWorkflowNode,
  eventType: WorkflowTriggerEvent,
  context: WorkflowEventContext,
  workflow?: IWorkflow
): boolean {
  if (node.category !== 'trigger') return false;

  if (eventType === 'manual') return true;

  if (
    eventType === 'custom_event' &&
    (node.type === 'trigger_custom_event' || node.type === 'custom_event')
  ) {
    const configuredKey = String(
      node.config?.customEventKey ||
        node.config?.eventKey ||
        workflow?.triggerConfig?.customEventKey ||
        ''
    )
      .trim()
      .toLowerCase();
    const firedKey = String(context.customEventKey || context.eventKey || '').trim().toLowerCase();
    if (!configuredKey) return Boolean(firedKey);
    return configuredKey === firedKey;
  }

  if (node.type === 'trigger_ctwa' && eventType === 'ctwa_lead') {
    const adFilter = String(node.config?.adId || '').trim();
    if (adFilter && String(context.metaAdId || '') !== adFilter) return false;

    const filter = String(node.config?.campaign || '').trim().toLowerCase();
    if (!filter || filter === 'all' || filter === 'all campaigns') return true;
    return (context.campaignName || '').toLowerCase().includes(filter);
  }

  if (node.type === 'trigger_keyword' && (eventType === 'keyword_match' || eventType === 'first_message')) {
    const caseSensitive = Boolean(node.config?.caseSensitive);
    const rawText = (context.incomingText || '').trim();
    const text = caseSensitive ? rawText : rawText.toLowerCase();
    if (!text) return false;

    const excludeList = String(node.config?.excludeKeywords || '')
      .split(',')
      .map((k) => (caseSensitive ? k.trim() : k.trim().toLowerCase()))
      .filter(Boolean);
    if (excludeList.some((ex) => text.includes(ex))) return false;

    const rawKeywords = String(node.config?.keywords || '');
    const list = rawKeywords
      .split(',')
      .map((k) => (caseSensitive ? k.trim() : k.trim().toLowerCase()))
      .filter(Boolean);
    if (list.length === 0) return false;
    const mode = String(node.config?.matchMode || 'contains');
    return list.some((kw) => {
      if (mode === 'exact') return text === kw;
      if (mode === 'starts_with') return text.startsWith(kw);
      if (mode === 'word') {
        const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`(?:^|\\W)${escaped}(?:$|\\W)`, caseSensitive ? '' : 'i').test(rawText);
      }
      return text.includes(kw);
    });
  }

  if (node.type === 'trigger_interactive_reply' && eventType === 'interactive_reply') {
    const rawIds = String(node.config?.replyIds || '').trim();
    if (!rawIds) return Boolean(context.interactiveId || context.interactiveTitle);
    const allowed = rawIds
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const actualId = String(context.interactiveId || '').trim().toLowerCase();
    const actualTitle = String(context.interactiveTitle || '').trim().toLowerCase();
    return allowed.some((target) => target === actualId || target === actualTitle);
  }

  if (node.type === 'trigger_new_contact' && eventType === 'new_contact_created') {
    const filterChannel = String(node.config?.sourceChannel || 'all').trim().toLowerCase();
    if (!filterChannel || filterChannel === 'all') return true;
    return String(context.sourceChannel || '').trim().toLowerCase() === filterChannel;
  }

  if (node.type === 'trigger_conversation_assigned' && eventType === 'conversation_assigned') {
    const targetAgent = String(node.config?.assignedTo || '').trim();
    if (targetAgent && String(context.assignedTo || '').trim() !== targetAgent) return false;
    const targetQueue = String(node.config?.chatQueue || '').trim().toLowerCase();
    if (targetQueue && String(context.chatQueue || '').trim().toLowerCase() !== targetQueue) {
      return false;
    }
    return true;
  }

  if (node.type === 'trigger_message') {
    if (node.config?.onlyFirstMessage) {
      return eventType === 'first_message';
    }
    return eventType === 'first_message' || eventType === 'keyword_match';
  }

  if (node.type === 'trigger_tag_added' && eventType === 'tag_added') {
    const filterTag = normalizeTag(String(node.config?.tagName || ''));
    if (!filterTag) return true;
    return (context.addedTags || []).map(normalizeTag).includes(filterTag);
  }

  if (node.type === 'trigger_payment' && eventType === 'payment_received') {
    const minAmount = Number(node.config?.minAmount || 0);
    if (minAmount > 0 && Number(context.paymentAmount || 0) < minAmount) {
      return false;
    }
    return true;
  }

  if (node.type === 'trigger_conversation_opened' && eventType === 'conversation_opened') return true;
  if (node.type === 'trigger_conversation_closed' && eventType === 'conversation_closed') return true;
  if (node.type === 'trigger_first_daily_message' && eventType === 'first_daily_message') return true;
  if (node.type === 'trigger_no_keyword_match' && eventType === 'no_keyword_match') return true;
  if (node.type === 'trigger_sla_breached' && eventType === 'sla_breached') return true;
  if (node.type === 'trigger_incoming_call' && eventType === 'incoming_call') return true;
  if (node.type === 'trigger_order_received' && eventType === 'order_received') return true;
  if (node.type === 'trigger_inbound_webhook' && eventType === 'inbound_webhook') return true;
  if (node.type === 'trigger_attribute_changed' && eventType === 'attribute_changed') {
    const filterKey = String(node.config?.attributeKey || '').trim().toLowerCase();
    if (!filterKey) return true;
    const keys: string[] = Array.isArray(context.updatedKeys) ? context.updatedKeys : [];
    return keys.some((k) => String(k).toLowerCase() === filterKey);
  }
  if (node.type === 'trigger_template_delivered' && eventType === 'template_delivered') {
    const targetTpl = String(node.config?.templateName || '').trim().toLowerCase();
    if (!targetTpl) return true;
    return String(context.templateName || '').trim().toLowerCase() === targetTpl;
  }
  if (node.type === 'trigger_flow_submitted' && eventType === 'flow_submitted') {
    const targetFlow = String(node.config?.flowId || '').trim();
    if (!targetFlow) return true;
    return String(context.flowId || context.flowToken || '') === targetFlow;
  }
  if (node.type === 'trigger_google_sheets_row' && eventType === 'google_sheets_row') {
    const targetSheet = String(node.config?.spreadsheetId || '').trim();
    if (!targetSheet) return true;
    return String(context.spreadsheetId || '').trim() === targetSheet;
  }

  const verticalEvents: WorkflowTriggerEvent[] = [
    'appointment_booked',
    'appointment_confirmed',
    'appointment_rescheduled',
    'appointment_cancelled',
    'appointment_noshow',
    'appointment_completed',
    'followup_scheduled',
    'waitlist_slot_open',
    'client_created',
    'low_stock',
    'claim_overdue'
  ];
  if (verticalEvents.includes(eventType)) {
    const matchesEvent =
      node.type === `trigger_${eventType}` ||
      node.type === eventType ||
      ((node.type === 'trigger_dental_event' || node.type === 'trigger_salon_event') &&
        (node.config?.event === eventType ||
          node.config?.eventType === eventType ||
          node.config?.triggerEvent === eventType)) ||
      node.config?.triggerEvent === eventType;
    if (!matchesEvent) return false;
    const configuredBranchId = String(node.config?.branchId || '').trim();
    if (
      configuredBranchId &&
      configuredBranchId.toLowerCase() !== 'all' &&
      context.branchId &&
      configuredBranchId !== String(context.branchId).trim()
    ) {
      return false;
    }
    return true;
  }

  return false;
}

async function advanceWorkflowRun(
  workflow: IWorkflow,
  run: IWorkflowRun,
  startNodeId: string,
  tenant: ITenant,
  customer: ICustomer
): Promise<void> {
  if (customer.optOut) {
    run.status = 'cancelled';
    run.errorMessage = 'Customer opted out';
    run.completedAt = new Date();
    await run.save();
    return;
  }

  let currentNode = workflow.nodes.find((n) => n.id === startNodeId);
  if (!currentNode) {
    run.status = 'failed';
    run.errorMessage = 'Target step was removed while the workflow run was paused.';
    run.completedAt = new Date();
    await run.save();
    return;
  }

  let stepsExecuted = 0;
  let stepStartedMs = Date.now();
  const visitedSynchronousNodes = new Set<string>();

  try {
    while (
      currentNode &&
      stepsExecuted < MAX_EXECUTION_STEPS &&
      (run.totalStepsCount || 0) < MAX_LIFETIME_STEPS
    ) {
      stepStartedMs = Date.now();
      stepsExecuted += 1;
      run.totalStepsCount = (run.totalStepsCount || 0) + 1;
      visitedSynchronousNodes.add(currentNode.id);
      let preferredHandle: string | undefined = undefined;
      let stepDetail = `Executed ${currentNode.label}`;

      switch (currentNode.type) {
        case 'trigger_ctwa':
        case 'trigger_keyword':
        case 'trigger_message':
        case 'trigger_interactive_reply':
        case 'trigger_new_contact':
        case 'trigger_conversation_assigned':
        case 'trigger_tag_added':
        case 'trigger_payment':
        case 'trigger_inactive':
        case 'trigger_manual':
        case 'trigger_custom_event':
        case 'custom_event':
        case 'trigger_repeat_weekly':
        case 'repeat_weekly':
        case 'trigger_appointment_booked':
        case 'trigger_appointment_noshow':
        case 'trigger_appointment_completed':
        case 'trigger_low_stock':
        case 'trigger_claim_overdue':
        case 'trigger_dental_event':
        case 'trigger_salon_event':
        case 'appointment_booked':
        case 'appointment_confirmed':
        case 'appointment_noshow':
        case 'appointment_completed':
        case 'low_stock':
        case 'claim_overdue':
        case 'trigger_conversation_opened':
        case 'trigger_conversation_closed':
        case 'trigger_first_daily_message':
        case 'trigger_no_keyword_match':
        case 'trigger_attribute_changed':
        case 'trigger_template_delivered':
        case 'trigger_sla_breached':
        case 'trigger_incoming_call':
        case 'trigger_flow_submitted':
        case 'trigger_order_received':
        case 'trigger_google_sheets_row':
        case 'trigger_inbound_webhook': {
          stepDetail = `Triggered via ${run.triggerEvent}`;
          break;
        }

        case 'send_text': {
          const lastInboundMs = customer.lastMessageReceivedAt
            ? new Date(customer.lastMessageReceivedAt).getTime()
            : 0;
          const windowOpen = Date.now() - lastInboundMs < 24 * 60 * 60 * 1000;
          const fallbackTpl = String(currentNode.config?.fallbackTemplateName || '').trim();

          if (!windowOpen && fallbackTpl) {
            const sent = await safeWorkflowSendWhatsApp(customer, {
              tenantId: tenant._id.toString(),
              customerId: customer._id.toString(),
              channelId: currentNode.config?.channelId || undefined,
              templateName: fallbackTpl,
              templateLanguage: currentNode.config?.fallbackTemplateLanguage || 'en',
              templateParams: [customer.name || 'Customer']
            });
            stepDetail = sent
              ? `24h window closed — sent fallback template "${fallbackTpl}"`
              : 'Skipped WhatsApp send (no target phone on system event)';
          } else {
            // Coalesce consecutive linear `send_text` nodes into ONE WhatsApp bubble to avoid
            // multiplying per-message Meta API charges under Oct 2026 per-message billing.
            const parts: string[] = [
              interpolateText(
                currentNode.config?.message || currentNode.config?.text || 'Hello {{name}}, thanks for reaching out.',
                customer,
                run.variables
              ).trim()
            ];
            let cursorNode = currentNode;
            let coalescedCount = 1;

            while (coalescedCount < 6) {
              const outgoing = workflow.edges.filter((e) => e.source === cursorNode.id);
              if (outgoing.length !== 1) break;
              const nextCandidate = workflow.nodes.find((n) => n.id === outgoing[0].target);
              if (!nextCandidate || nextCandidate.type !== 'send_text') break;
              if (!windowOpen && String(nextCandidate.config?.fallbackTemplateName || '').trim()) break;

              const nextText = interpolateText(
                nextCandidate.config?.message || nextCandidate.config?.text || '',
                customer,
                run.variables
              ).trim();
              if (nextText) parts.push(nextText);

              run.steps.push({
                nodeId: cursorNode.id,
                nodeLabel: cursorNode.label,
                nodeType: cursorNode.type,
                status: 'executed',
                detail: 'Coalesced into combined WhatsApp message bubble',
                durationMs: 0,
                timestamp: new Date()
              });

              cursorNode = nextCandidate;
              coalescedCount += 1;
              stepsExecuted += 1;
            }

            currentNode = cursorNode;
            const coalescedText = parts.filter(Boolean).join('\n\n');
            const sent = await safeWorkflowSendWhatsApp(customer, {
              tenantId: tenant._id.toString(),
              customerId: customer._id.toString(),
              channelId: currentNode.config?.channelId || undefined,
              customText: coalescedText
            });
            stepDetail = !sent
              ? 'Skipped WhatsApp send (no target phone on system event)'
              : coalescedCount > 1
                ? `Sent ${coalescedCount} coalesced text steps as 1 bubble: "${coalescedText.slice(0, 80)}"`
                : `Sent text message: "${coalescedText.slice(0, 80)}"`;
          }
          break;
        }

        case 'send_media': {
          const mediaUrl = String(currentNode.config?.mediaUrl || '').trim();
          const mediaType = (currentNode.config?.mediaType || 'image') as 'image' | 'video' | 'document';
          const caption = interpolateText(currentNode.config?.caption || '', customer, run.variables);
          if (!mediaUrl) throw new Error('Media node is missing a Media URL.');
          const sentMedia = await safeWorkflowSendWhatsApp(customer, {
            tenantId: tenant._id.toString(),
            customerId: customer._id.toString(),
            channelId: currentNode.config?.channelId || undefined,
            mediaUrl,
            mediaType,
            customText: caption || undefined
          });
          stepDetail = sentMedia
            ? `Sent ${mediaType} attachment`
            : 'Skipped WhatsApp media (no target phone on system event)';
          break;
        }

        case 'send_template': {
          const tplName = String(currentNode.config?.templateName || '').trim();
          if (!tplName) throw new Error('Send Template node has no template selected.');
          const rawParams: string[] = Array.isArray(currentNode.config?.templateParams)
            ? currentNode.config.templateParams
            : currentNode.config?.param1
            ? [String(currentNode.config.param1)]
            : ['{{name}}'];
          const resolvedParams = rawParams.map((p, idx) => {
            const interpolated = interpolateText(String(p ?? ''), customer, run.variables)
              .replace(/\{\{\s*[a-zA-Z0-9_.-]+\s*\}\}/g, '')
              .trim();
            const fallback = idx === 0 ? customer.name || 'Valued Client' : tenant.name || 'N/A';
            return sanitizeMetaTemplateParam(interpolated, fallback);
          });

          const sentTpl = await safeWorkflowSendWhatsApp(customer, {
            tenantId: tenant._id.toString(),
            customerId: customer._id.toString(),
            channelId: currentNode.config?.channelId || undefined,
            templateName: tplName,
            templateLanguage: currentNode.config?.language || 'en',
            templateParams: resolvedParams
          });
          stepDetail = sentTpl
            ? `Dispatched template "${tplName}"`
            : 'Skipped WhatsApp template (no target phone on system event)';
          break;
        }

        case 'send_interactive': {
          const bodyText = interpolateText(
            currentNode.config?.bodyText || 'Please choose an option below:',
            customer,
            run.variables
          );
          const rawButtons: Array<{ id?: string; title?: string }> = Array.isArray(currentNode.config?.buttons)
            ? currentNode.config.buttons.slice(0, 3)
            : [
                { id: 'btn_0', title: 'Book Appointment' },
                { id: 'btn_1', title: 'View Pricing' }
              ];
          const buttons = rawButtons.map((b, idx) => ({
            id: b.id || `btn_${idx}`,
            title: String(b.title || `Option ${idx + 1}`).slice(0, 20)
          }));

          const sentButtons = await safeWorkflowSendWhatsApp(customer, {
            tenantId: tenant._id.toString(),
            customerId: customer._id.toString(),
            channelId: currentNode.config?.channelId || undefined,
            interactive: {
              type: 'button',
              headerText: currentNode.config?.headerText
                ? interpolateText(String(currentNode.config.headerText), customer, run.variables)
                : undefined,
              bodyText,
              footerText: currentNode.config?.footerText
                ? interpolateText(String(currentNode.config.footerText), customer, run.variables)
                : undefined,
              action: { buttons }
            }
          });

          stepDetail = sentButtons
            ? `Sent interactive buttons (${buttons.map((b) => b.title).join(', ')})`
            : 'Skipped WhatsApp buttons (no target phone on system event)';

          const hasButtonBranches = workflow.edges.some(
            (e) => e.source === currentNode!.id && Boolean(e.sourceHandle)
          );
          if (hasButtonBranches) {
            run.steps.push({
              nodeId: currentNode.id,
              nodeLabel: currentNode.label,
              nodeType: currentNode.type,
              status: 'waiting',
              detail: `${stepDetail} — waiting for customer button tap`,
              timestamp: new Date()
            });
            run.status = 'waiting_reply';
            run.currentNodeId = currentNode.id;
            await run.save();
            return;
          }
          const defaultEdge = workflow.edges.find(
            (e) => e.source === currentNode!.id && !e.sourceHandle
          );
          if (defaultEdge && visitedSynchronousNodes.has(defaultEdge.target)) {
            throw new Error(
              `Loop-break guard triggered on interactive node "${currentNode.label}": default edge loops without waiting for reply.`
            );
          }
          break;
        }

        case 'send_list': {
          const bodyText = interpolateText(
            currentNode.config?.bodyText || 'Explore our options:',
            customer,
            run.variables
          );
          const buttonTitle = String(currentNode.config?.buttonTitle || 'View Menu').slice(0, 20);
          const rows = (Array.isArray(currentNode.config?.rows) ? currentNode.config.rows : [
            { id: 'row_0', title: 'Consultation', description: 'Schedule a 1-on-1 visit' }
          ]).slice(0, 10);

          const sentList = await safeWorkflowSendWhatsApp(customer, {
            tenantId: tenant._id.toString(),
            customerId: customer._id.toString(),
            channelId: currentNode.config?.channelId || undefined,
            interactive: {
              type: 'list',
              headerText: currentNode.config?.headerText
                ? interpolateText(String(currentNode.config.headerText), customer, run.variables)
                : undefined,
              bodyText,
              footerText: currentNode.config?.footerText
                ? interpolateText(String(currentNode.config.footerText), customer, run.variables)
                : undefined,
              action: {
                buttonTitle,
                sections: [{ title: currentNode.config?.sectionTitle || 'Options', rows }]
              }
            }
          });
          stepDetail = sentList
            ? `Sent interactive list menu (${rows.length} options)`
            : 'Skipped WhatsApp list (no target phone on system event)';
          break;
        }

        case 'ai_reply':
        case 'ai_response': {
          const incomingText = String(run.variables.incomingText || 'Customer needs assistance.');
          const promptOverride = currentNode.config?.systemPrompt
            ? interpolateText(String(currentNode.config.systemPrompt), customer, run.variables)
            : '';
          const knowledgeOverride = currentNode.config?.knowledgeOverride
            ? interpolateText(String(currentNode.config.knowledgeOverride), customer, run.variables)
            : '';

          if (
            promptOverride ||
            knowledgeOverride ||
            currentNode.config?.model ||
            currentNode.config?.temperature !== undefined
          ) {
            const customTenant = tenant.toObject ? tenant.toObject() : { ...tenant };
            customTenant.aiConfig = {
              ...(customTenant.aiConfig || {}),
              enabled: true,
              systemPromptOverride: promptOverride || customTenant.aiConfig?.systemPromptOverride,
              knowledgeBaseText: knowledgeOverride || customTenant.aiConfig?.knowledgeBaseText,
              model: currentNode.config?.model || customTenant.aiConfig?.model || 'llama-3.3-70b-versatile',
              temperature:
                currentNode.config?.temperature !== undefined
                  ? Number(currentNode.config.temperature)
                  : customTenant.aiConfig?.temperature ?? 0.4,
              maxTokens:
                currentNode.config?.maxTokens !== undefined
                  ? Number(currentNode.config.maxTokens)
                  : customTenant.aiConfig?.maxTokens ?? 300
            };
            const aiRes = await handleAIAutoReply({
              tenant: customTenant as ITenant,
              customer,
              incomingText
            });
            if (!aiRes.replied && currentNode.config?.fallbackText) {
              const fb = interpolateText(String(currentNode.config.fallbackText), customer, run.variables);
              await safeWorkflowSendWhatsApp(customer, {
                tenantId: tenant._id.toString(),
                customerId: customer._id.toString(),
                customText: fb
              });
              stepDetail = `AI unavailable (${aiRes.reason}); sent fallback reply`;
            } else {
              stepDetail = aiRes.replied
                ? `AI replied: "${(aiRes.replyText || '').slice(0, 70)}"`
                : `AI skipped: ${aiRes.reason}`;
            }
          } else {
            const aiRes = await handleAIAutoReply({ tenant, customer, incomingText });
            stepDetail = aiRes.replied
              ? `AI replied: "${(aiRes.replyText || '').slice(0, 70)}"`
              : `AI skipped: ${aiRes.reason}`;
          }
          break;
        }

        case 'condition': {
          const passed = evaluateCondition(currentNode, customer, run.variables);
          preferredHandle = passed ? 'true' : 'false';
          stepDetail = `Condition evaluated to ${passed ? 'TRUE' : 'FALSE'}`;
          break;
        }

        case 'multi_switch': {
          const routeId = evaluateSwitchRoute(
            currentNode,
            String(run.variables.incomingText || ''),
            run.variables.interactiveId,
            customer,
            run.variables
          );
          preferredHandle = routeId;
          stepDetail = `Matched switch route "${routeId}"`;
          break;
        }

        case 'working_hours': {
          const open = isWithinWorkingHours(currentNode, tenant);
          preferredHandle = open ? 'true' : 'false';
          stepDetail = open ? 'Inside business hours (TRUE)' : 'Outside business hours (FALSE)';
          break;
        }

        case 'time_delay':
        case 'delay':
        case 'wait_till': {
          const nextEdge = findNextEdge(workflow.edges, currentNode);
          if (!nextEdge) {
            stepDetail = 'Delay reached end of path (no next node)';
            break;
          }
          const resumeAt = computeDelayDate(currentNode);
          const delayJob = await ScheduledMessage.create({
            tenantId: tenant._id,
            customerId: customer._id,
            recipientPhone: customer.phone,
            jobType: 'drip_nurture',
            priority: 3,
            scheduledAt: resumeAt,
            status: 'pending',
            payload: {
              workflowRunId: run._id.toString(),
              nextNodeId: nextEdge.target
            }
          });
          void enqueueWorkflowDelayJob(
            delayJob._id.toString(),
            Math.max(0, resumeAt.getTime() - Date.now())
          ).catch(() => {});

          run.steps.push({
            nodeId: currentNode.id,
            nodeLabel: currentNode.label,
            nodeType: currentNode.type,
            status: 'scheduled',
            detail: `Scheduled resume at ${resumeAt.toISOString()}`,
            timestamp: new Date()
          });
          run.status = 'scheduled_delay';
          run.currentNodeId = nextEdge.target;
          run.resumeAt = resumeAt;
          await run.save();
          return;
        }

        case 'wait_reply': {
          run.steps.push({
            nodeId: currentNode.id,
            nodeLabel: currentNode.label,
            nodeType: currentNode.type,
            status: 'waiting',
            detail: 'Paused waiting for next inbound customer message',
            timestamp: new Date()
          });
          run.status = 'waiting_reply';
          run.currentNodeId = currentNode.id;

          const timeoutEdge = findNextEdge(workflow.edges, currentNode, 'timeout');
          const timeoutMins = Number(currentNode.config?.timeoutMinutes || 0);
          if (timeoutEdge && timeoutMins > 0) {
            const timeoutAt = new Date(Date.now() + timeoutMins * 60 * 1000);
            run.resumeAt = timeoutAt;
            const timeoutJob = await ScheduledMessage.create({
              tenantId: tenant._id,
              customerId: customer._id,
              recipientPhone: customer.phone,
              jobType: 'custom',
              priority: 4,
              scheduledAt: timeoutAt,
              status: 'pending',
              payload: {
                workflowRunId: run._id.toString(),
                nextNodeId: timeoutEdge.target
              }
            });
            void enqueueWorkflowDelayJob(
              timeoutJob._id.toString(),
              Math.max(0, timeoutAt.getTime() - Date.now())
            ).catch(() => {});
          }

          await run.save();
          return;
        }

        case 'add_tag': {
          const mode = currentNode.config?.action === 'remove' ? 'remove' : 'add';
          const rawTags = interpolateText(
            String(currentNode.config?.tagName || currentNode.config?.tags || ''),
            customer,
            run.variables
          );
          const tagList = rawTags.split(/[,;]/).map(normalizeTag).filter(Boolean);
          if (tagList.length > 0) {
            const existing = new Set((customer.tags || []).map((t) => t.toLowerCase()));
            if (mode === 'add') {
              tagList.forEach((t) => existing.add(t));
              customer.tags = Array.from(existing);
            } else {
              const removeSet = new Set(tagList);
              customer.tags = (customer.tags || []).filter((t) => !removeSet.has(t.toLowerCase()));
            }
            await saveCustomerIfPersisted(customer);
            await broadcastRealtimeEvent(tenant._id.toString(), 'customer:updated', {
              customerId: customer._id,
              customer
            });
            stepDetail = `${mode === 'add' ? 'Applied' : 'Removed'} label(s): ${tagList.join(', ')}`;
          } else {
            stepDetail = 'No label specified';
          }
          break;
        }

        case 'remove_tag': {
          const rawTags = interpolateText(
            String(currentNode.config?.tagName || currentNode.config?.tags || currentNode.config?.tag || ''),
            customer,
            run.variables
          );
          const tagList = rawTags.split(/[,;]/).map(normalizeTag).filter(Boolean);
          if (tagList.length > 0) {
            const removeSet = new Set(tagList);
            customer.tags = (customer.tags || []).filter((t) => !removeSet.has(t.toLowerCase()));
            await saveCustomerIfPersisted(customer);
            await broadcastRealtimeEvent(tenant._id.toString(), 'customer:updated', {
              customerId: customer._id,
              customer
            });
            stepDetail = `Removed label(s): ${tagList.join(', ')}`;
          } else {
            stepDetail = 'No label specified';
          }
          break;
        }

        case 'update_custom_field': {
          const cfKey = String(
            currentNode.config?.customFieldKey || currentNode.config?.fieldKey || currentNode.config?.key || ''
          ).trim();
          if (!cfKey) {
            stepDetail = 'Custom field key missing';
            break;
          }
          const rawVal =
            currentNode.config?.customFieldValue ??
            currentNode.config?.fieldValue ??
            currentNode.config?.value ??
            '';
          const cfVal = typeof rawVal === 'string' ? interpolateText(rawVal, customer, run.variables) : rawVal;
          if (!customer.customFields) customer.customFields = new Map();
          customer.customFields.set(cfKey, cfVal);
          customer.markModified('customFields');
          await saveCustomerIfPersisted(customer);
          run.variables = {
            ...(run.variables || {}),
            [cfKey]: cfVal,
          };
          run.markModified('variables');
          await broadcastRealtimeEvent(tenant._id.toString(), 'customer:updated', {
            customerId: customer._id,
            customer
          });
          stepDetail = `Updated custom field ${cfKey}=${cfVal}`;
          break;
        }

        case 'add_to_broadcast_group': {
          const groupId = String(currentNode.config?.broadcastGroupId || currentNode.config?.groupId || '').trim();
          if (!groupId || !mongoose.Types.ObjectId.isValid(groupId)) {
            throw new Error('Add to Broadcast Group step requires a valid broadcastGroupId.');
          }
          const updatedGroup = await BroadcastGroup.findOneAndUpdate(
            { _id: new mongoose.Types.ObjectId(groupId), tenantId: tenant._id },
            { $addToSet: { customerIds: customer._id } },
            { new: true }
          );
          if (!updatedGroup) {
            throw new Error(`Broadcast group ${groupId} not found.`);
          }
          stepDetail = `Added contact to broadcast group "${updatedGroup.name}"`;
          break;
        }

        case 'close_conversation': {
          customer.chatStatus = 'resolved';
          customer.needsReply = false;
          customer.slaBreached = false;
          const nextLeadStage = String(currentNode.config?.leadStage || '').trim();
          if (nextLeadStage) customer.leadStage = nextLeadStage;
          await saveCustomerIfPersisted(customer);

          const resolutionNote = String(currentNode.config?.resolutionNote || currentNode.config?.note || '').trim();
          if (resolutionNote) {
            await Message.create({
              tenantId: tenant._id,
              customerId: customer._id,
              senderType: 'system',
              senderName: 'Automation Studio',
              direction: 'outbound',
              isInternalNote: true,
              messageType: 'text',
              status: 'sent',
              content: interpolateText(resolutionNote, customer, run.variables)
            });
          }
          await broadcastRealtimeEvent(tenant._id.toString(), 'customer:updated', {
            customerId: customer._id,
            customer
          });
          stepDetail = 'Closed conversation (status=resolved)';
          break;
        }

        case 'fire_custom_event': {
          const eventKey = interpolateText(
            String(currentNode.config?.customEventKey || currentNode.config?.eventKey || ''),
            customer,
            run.variables
          )
            .trim()
            .toLowerCase();
          if (!eventKey) {
            throw new Error('Fire Custom Event step requires an eventKey.');
          }
          const depth = Number(run.variables?._customEventDepth || 0);
          if (depth >= 3) {
            stepDetail = `Skipped firing "${eventKey}" (max nested custom event depth reached)`;
            break;
          }

          let eventProps: Record<string, any> = {};
          const rawProps = currentNode.config?.properties;
          if (rawProps && typeof rawProps === 'object' && !Array.isArray(rawProps)) {
            eventProps = { ...rawProps };
          } else if (typeof rawProps === 'string' && rawProps.trim()) {
            try {
              const parsed = JSON.parse(interpolateText(rawProps, customer, run.variables));
              if (parsed && typeof parsed === 'object') eventProps = parsed;
            } catch {
              // ignore malformed optional JSON properties
            }
          }

          const fireRes = await fireCustomEvent(tenant._id.toString(), eventKey, {
            customerId: customer._id.toString(),
            phone: customer.phone,
            properties: eventProps,
            vertical: workflow.vertical,
            _customEventDepth: depth + 1,
          });
          stepDetail = `Fired custom event "${eventKey}" (triggered ${fireRes.workflowsTriggered} workflow(s))`;
          break;
        }

        case 'update_status':
        case 'update_stage': {
          const updates: string[] = [];
          const nextStatus = currentNode.config?.chatStatus;
          if (nextStatus && ['open', 'awaiting_reply', 'resolved', 'expired'].includes(nextStatus)) {
            customer.chatStatus = nextStatus;
            updates.push(`status=${nextStatus}`);
          }
          const nextLeadStage = String(currentNode.config?.leadStage || '').trim();
          if (nextLeadStage) {
            customer.leadStage = nextLeadStage;
            updates.push(`stage=${nextLeadStage}`);
          }
          if (currentNode.config?.clearSlaBreach) {
            customer.slaBreached = false;
            updates.push('slaCleared');
          }
          const cfKey = String(currentNode.config?.customFieldKey || '').trim();
          if (cfKey) {
            const cfVal = interpolateText(
              String(currentNode.config?.customFieldValue ?? ''),
              customer,
              run.variables
            );
            if (!customer.customFields) customer.customFields = new Map();
            customer.customFields.set(cfKey, cfVal);
            updates.push(`${cfKey}=${cfVal}`);
          }
          if (updates.length > 0) {
            await saveCustomerIfPersisted(customer);
            await broadcastRealtimeEvent(tenant._id.toString(), 'customer:updated', {
              customerId: customer._id,
              customer
            });
          }
          stepDetail = updates.length > 0 ? `Updated CRM (${updates.join(', ')})` : 'No CRM changes specified';
          break;
        }

        case 'assign_agent': {
          const queueName = String(currentNode.config?.chatQueue || '').trim();
          const assignMode = String(currentNode.config?.assignMode || '').trim().toLowerCase();
          const agentId = String(currentNode.config?.assignedTo || '').trim();
          const muteMins = Number(currentNode.config?.botMuteMinutes || 0);
          const notes: string[] = [];

          if (queueName) {
            customer.chatQueue = queueName;
            notes.push(`queue "${queueName}"`);
          }
          if (assignMode === 'round_robin') {
            const rrAgent = await pickRoundRobinHandoffAgent(tenant);
            if (rrAgent) {
              customer.assignedTo = rrAgent._id;
              notes.push(`round-robin (${rrAgent.name})`);
            } else {
              notes.push('round-robin (no active staff found)');
            }
          } else if (assignMode !== 'queue_only' && agentId && mongoose.Types.ObjectId.isValid(agentId)) {
            customer.assignedTo = new mongoose.Types.ObjectId(agentId);
            notes.push(`agent ${agentId}`);
          }
          if (muteMins > 0) {
            customer.botMutedUntil = new Date(Date.now() + muteMins * 60 * 1000);
            notes.push(`bot muted ${muteMins}m`);
          }
          if (notes.length > 0) {
            await saveCustomerIfPersisted(customer);
            await broadcastRealtimeEvent(tenant._id.toString(), 'customer:updated', {
              customerId: customer._id,
              customer
            });
            stepDetail = `Assigned (${notes.join(', ')})`;
          } else {
            stepDetail = 'Agent/queue assignment skipped (unconfigured)';
          }
          break;
        }

        case 'internal_note': {
          const noteText = interpolateText(
            currentNode.config?.note || 'Automated workflow alert triggered for this contact.',
            customer,
            run.variables
          );
          await Message.create({
            tenantId: tenant._id,
            customerId: customer._id,
            senderType: 'system',
            senderName: 'Automation Studio',
            direction: 'outbound',
            isInternalNote: true,
            messageType: 'text',
            status: 'sent',
            content: noteText
          });
          stepDetail = `Logged internal staff note`;
          break;
        }

        case 'payment_razorpay':
        case 'payment_link': {
          const numericAmount =
            Number(String(currentNode.config?.amount || '1500').replace(/[^0-9.]/g, '')) || 1500;
          const desc = interpolateText(
            currentNode.config?.description || 'Consultation Advance',
            customer,
            run.variables
          );
          const expireInHours = Number(currentNode.config?.expireInHours || 48);
          const notifyViaWhatsApp = currentNode.config?.notifyViaWhatsApp !== false;
          try {
            const link = await createRazorpayPaymentLink({
              tenantId: tenant._id.toString(),
              customerId: customer._id.toString(),
              amount: numericAmount,
              description: desc,
              expireInHours: expireInHours > 0 ? expireInHours : 48,
              notifyViaWhatsApp
            });
            run.variables = { ...run.variables, lastPaymentLink: link.shortUrl };
            stepDetail = `Dispatched Razorpay link (${link.shortUrl})`;
          } catch (payErr: any) {
            if (notifyViaWhatsApp) {
              await safeWorkflowSendWhatsApp(customer, {
                tenantId: tenant._id.toString(),
                customerId: customer._id.toString(),
                customText: `Payment request for ${desc}: INR ${numericAmount.toFixed(2)}. Reply PAY to receive assistance.`
              });
            }
            stepDetail = `Razorpay unconfigured (${payErr.message}); sent manual payment notice`;
          }
          break;
        }

        case 'capi_milestone':
        case 'capi_event': {
          const eventName = (currentNode.config?.eventName || 'Lead') as any;
          const val = Number(currentNode.config?.value || 0);
          const currency = String(currentNode.config?.currency || 'INR').toUpperCase();
          const pixelId = tenant.integrations?.metaAds?.pixelId || process.env.META_PIXEL_ID;
          const capiToken =
            decryptSecret(tenant.integrations?.metaAds?.accessToken) ||
            process.env.META_SYSTEM_USER_TOKEN ||
            decryptSecret(tenant.channels?.[0]?.accessToken);
          const testEventCode = tenant.integrations?.metaAds?.testEventCode || undefined;
          if (pixelId && capiToken) {
            await sendMetaCAPIEvent({
              pixelId,
              accessToken: capiToken,
              eventName,
              userPhone: customer.phone || '',
              userEmail: customer.email,
              leadId: customer.metaLeadId,
              value: val,
              currency,
              testEventCode,
              customData: currentNode.config?.contentName
                ? { content_name: String(currentNode.config.contentName) }
                : undefined
            });
            stepDetail = `Sent Meta CAPI "${eventName}" event (${currency} ${val})`;
          } else {
            stepDetail = `Meta CAPI skipped (Pixel ID / Token not configured)`;
          }
          break;
        }

        case 'webhook_http': {
          const targetUrl = String(currentNode.config?.url || '').trim();
          if (!targetUrl) throw new Error('HTTP Webhook node has no URL.');
          if (!isSafeExternalWebhookUrl(targetUrl)) {
            throw new Error('Blocked unsafe, private, or local webhook URL.');
          }
          const validatedUrl = await assertSafeWebhookDns(targetUrl);
          const method = String(currentNode.config?.method || 'POST').toUpperCase();
          let extraHeaders: Record<string, string> = {};
          if (currentNode.config?.headersJson) {
            try {
              const parsed = JSON.parse(String(currentNode.config.headersJson));
              if (parsed && typeof parsed === 'object') {
                extraHeaders = parsed;
              }
            } catch {
              // Ignore invalid optional JSON headers
            }
          }

          let requestBody: any = (customer as any).__ephemeralSystemContext
            ? {
                event: 'workflow.webhook',
                workflowId: workflow._id,
                workflowName: workflow.name,
                variables: run.variables
              }
            : {
                event: 'workflow.webhook',
                workflowId: workflow._id,
                workflowName: workflow.name,
                customer: {
                  id: customer._id,
                  name: customer.name,
                  phone: customer.phone,
                  email: customer.email,
                  tags: customer.tags,
                  leadStage: customer.leadStage
                },
                variables: run.variables
              };

          if (currentNode.config?.customBodyJson && String(currentNode.config.customBodyJson).trim()) {
            try {
              requestBody = interpolateJsonTemplate(
                String(currentNode.config.customBodyJson),
                customer,
                run.variables
              );
            } catch (parseErr: any) {
              throw new Error(`Invalid custom webhook JSON body: ${parseErr?.message || 'JSON parse error'}`);
            }
          }

          const maxRetries = Math.min(2, Math.max(0, Number(currentNode.config?.retries) || 0));
          let response: any = null;
          let lastErr: unknown = null;

          for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
              response = await safeAxiosRequest(validatedUrl.toString(), {
                method: ['GET', 'POST', 'PUT', 'PATCH'].includes(method) ? (method as any) : 'POST',
                headers: extraHeaders,
                data: method === 'GET' ? undefined : requestBody,
                timeout: 6000,
                maxContentLength: 256 * 1024,
                maxBodyLength: 256 * 1024,
                allowHttp: process.env.NODE_ENV !== 'production'
              });
              lastErr = null;
              break;
            } catch (err: any) {
              lastErr = err;
              const statusCode = err?.response?.status;
              const retryable =
                !statusCode || statusCode === 429 || (statusCode >= 500 && statusCode <= 599);
              if (!retryable || attempt >= maxRetries) break;
              const delayMs = attempt === 0 ? 300 : 900;
              await new Promise((resolve) => setTimeout(resolve, delayMs));
            }
          }

          if (lastErr) {
            throw lastErr;
          }

          const rawData = response?.data;
          let parsedResponse: any = rawData;
          if (typeof rawData === 'string') {
            const trimmedRaw = rawData.trim();
            if (
              (trimmedRaw.startsWith('{') && trimmedRaw.endsWith('}')) ||
              (trimmedRaw.startsWith('[') && trimmedRaw.endsWith(']'))
            ) {
              try {
                parsedResponse = JSON.parse(trimmedRaw);
              } catch {
                parsedResponse = rawData.slice(0, 4000);
              }
            } else {
              parsedResponse = rawData.slice(0, 4000);
            }
          } else if (rawData !== undefined && rawData !== null) {
            try {
              const serialized = JSON.stringify(rawData);
              if (serialized.length > 16384) {
                parsedResponse = serialized.slice(0, 4000);
              }
            } catch {
              parsedResponse = String(rawData).slice(0, 4000);
            }
          }

          const rawResponseVar = String(
            (currentNode as any).data?.responseVariable ||
              currentNode.config?.responseVariable ||
              currentNode.config?.saveResponseAs ||
              'webhook'
          ).trim();
          const responseVarKey = /^[a-zA-Z_][a-zA-Z0-9_]{0,47}$/.test(rawResponseVar)
            ? rawResponseVar
            : 'webhook';
          const existingVarsMap =
            run.variables?.vars && typeof run.variables.vars === 'object' ? run.variables.vars : {};
          const legacySaveAs = String(currentNode.config?.saveResponseAs || '').trim();
          const validLegacySaveAs = /^[a-zA-Z_][a-zA-Z0-9_]{0,47}$/.test(legacySaveAs)
            ? legacySaveAs
            : '';

          run.variables = {
            ...(run.variables || {}),
            lastWebhookResponse: parsedResponse,
            vars: {
              ...existingVarsMap,
              [responseVarKey]: parsedResponse,
            },
            ...(validLegacySaveAs ? { [validLegacySaveAs]: parsedResponse } : {}),
          };
          run.markModified('variables');

          const retryNote = maxRetries > 0 ? ` (retries capped ${maxRetries})` : '';
          stepDetail = `${method} webhook delivered to ${validatedUrl.hostname} -> saved {{vars.${responseVarKey}}}${retryNote}`;
          break;
        }

        case 'stop_flow': {
          run.steps.push({
            nodeId: currentNode.id,
            nodeLabel: currentNode.label,
            nodeType: currentNode.type,
            status: 'executed',
            detail: 'Flow stopped by Exit node',
            timestamp: new Date()
          });
          currentNode = undefined;
          continue;
        }

        // ── PHASE 5 WHATSAPP RICH COMPONENTS & UTILITIES (ZERO EXTERNAL CRMs) ──
        case 'send_whatsapp_flow': {
          const flowId = interpolateText(String(currentNode.config?.flowId || ''), customer, run.variables);
          const flowBody = interpolateText(
            String(currentNode.config?.bodyText || currentNode.config?.message || 'Tap below to continue'),
            customer,
            run.variables
          );
          const flowCta = interpolateText(String(currentNode.config?.buttonTitle || 'Continue'), customer, run.variables).slice(0, 20);
          await safeWorkflowSendWhatsApp(customer, {
            tenantId: tenant._id.toString(),
            customerId: customer._id.toString(),
            channelId: currentNode.config?.channelId || undefined,
            interactive: {
              type: 'flow',
              bodyText: flowBody,
              action: {
                name: 'flow',
                parameters: {
                  flow_id: flowId || 'default_flow',
                  flow_cta: flowCta,
                  flow_action: 'navigate',
                },
              },
            },
          });
          stepDetail = `Sent WhatsApp Flow (${flowId || 'default'})`;
          break;
        }

        case 'send_carousel': {
          const bodyText = interpolateText(String(currentNode.config?.bodyText || 'Explore featured options'), customer, run.variables);
          const cards = Array.isArray(currentNode.config?.cards) ? currentNode.config.cards : [];
          await safeWorkflowSendWhatsApp(customer, {
            tenantId: tenant._id.toString(),
            customerId: customer._id.toString(),
            channelId: currentNode.config?.channelId || undefined,
            interactive: {
              type: 'carousel',
              bodyText,
              action: { cards },
            },
          });
          stepDetail = `Sent WhatsApp Carousel (${cards.length} cards)`;
          break;
        }

        case 'send_catalogue': {
          const bodyText = interpolateText(String(currentNode.config?.bodyText || 'Browse our catalog'), customer, run.variables);
          await safeWorkflowSendWhatsApp(customer, {
            tenantId: tenant._id.toString(),
            customerId: customer._id.toString(),
            channelId: currentNode.config?.channelId || undefined,
            interactive: {
              type: 'catalog_message',
              bodyText,
              action: currentNode.config?.thumbnailProductId
                ? { thumbnail_product_retailer_id: String(currentNode.config.thumbnailProductId) }
                : {},
            },
          });
          stepDetail = 'Sent Meta Catalog message';
          break;
        }

        case 'send_interactive_cta': {
          const bodyText = interpolateText(String(currentNode.config?.bodyText || currentNode.config?.message || 'Click below'), customer, run.variables);
          const ctaText = interpolateText(String(currentNode.config?.buttonTitle || 'Open Link'), customer, run.variables).slice(0, 20);
          const ctaUrl = interpolateText(String(currentNode.config?.url || 'https://app.tharo.tech'), customer, run.variables);
          await safeWorkflowSendWhatsApp(customer, {
            tenantId: tenant._id.toString(),
            customerId: customer._id.toString(),
            channelId: currentNode.config?.channelId || undefined,
            interactive: {
              type: 'cta_url',
              bodyText,
              action: { display_text: ctaText, url: ctaUrl },
            },
          });
          stepDetail = `Sent Interactive CTA (${ctaText})`;
          break;
        }

        case 'send_location': {
          const lat = Number(currentNode.config?.latitude ?? 19.076);
          const lng = Number(currentNode.config?.longitude ?? 72.8777);
          const locName = interpolateText(String(currentNode.config?.locationName || tenant.name || 'Location'), customer, run.variables);
          const locAddr = interpolateText(String(currentNode.config?.address || ''), customer, run.variables);
          await safeWorkflowSendWhatsApp(customer, {
            tenantId: tenant._id.toString(),
            customerId: customer._id.toString(),
            channelId: currentNode.config?.channelId || undefined,
            location: { latitude: lat, longitude: lng, name: locName, address: locAddr },
          });
          stepDetail = `Sent location pin (${locName})`;
          break;
        }

        case 'pass_tool_call_response': {
          const payloadText = interpolateText(
            String(currentNode.config?.responseTemplate || currentNode.config?.text || '{{vars.webhook}}'),
            customer,
            run.variables
          );
          const outKey = String(currentNode.config?.outputVar || 'toolResponse').trim() || 'toolResponse';
          run.variables = {
            ...(run.variables || {}),
            vars: { ...(run.variables?.vars || {}), [outKey]: payloadText },
          };
          run.markModified('variables');
          if (currentNode.config?.sendToCustomer !== false) {
            await safeWorkflowSendWhatsApp(customer, {
              tenantId: tenant._id.toString(),
              customerId: customer._id.toString(),
              customText: payloadText,
            });
          }
          stepDetail = `Passed tool call response -> {{vars.${outKey}}}`;
          break;
        }

        case 'format_date': {
          const rawInput = interpolateText(String(currentNode.config?.inputValue || ''), customer, run.variables) || new Date().toISOString();
          const parsedDate = new Date(rawInput);
          const fmt = String(currentNode.config?.format || 'DD-MM-YYYY');
          let formatted = rawInput;
          if (!Number.isNaN(parsedDate.getTime())) {
            const dd = String(parsedDate.getDate()).padStart(2, '0');
            const mm = String(parsedDate.getMonth() + 1).padStart(2, '0');
            const yyyy = parsedDate.getFullYear();
            formatted = fmt === 'YYYY-MM-DD' ? `${yyyy}-${mm}-${dd}` : fmt === 'ISO' ? parsedDate.toISOString() : `${dd}-${mm}-${yyyy}`;
          }
          const outKey = String(currentNode.config?.outputVar || 'formattedDate').trim() || 'formattedDate';
          run.variables = { ...(run.variables || {}), vars: { ...(run.variables?.vars || {}), [outKey]: formatted } };
          run.markModified('variables');
          stepDetail = `Formatted date -> ${formatted} ({{vars.${outKey}}})`;
          break;
        }

        case 'format_mobile_number': {
          const rawPhone = interpolateText(String(currentNode.config?.inputValue || customer.phone || ''), customer, run.variables);
          const normalized = normalizeE164Phone(rawPhone) || rawPhone.replace(/\D/g, '');
          const outKey = String(currentNode.config?.outputVar || 'formattedPhone').trim() || 'formattedPhone';
          run.variables = { ...(run.variables || {}), vars: { ...(run.variables?.vars || {}), [outKey]: normalized } };
          run.markModified('variables');
          stepDetail = `Formatted phone -> ${normalized} ({{vars.${outKey}}})`;
          break;
        }

        case 'google_sheets_action': {
          const operation = String(currentNode.config?.operation || 'append_row');
          const sheetName = String(currentNode.config?.sheetName || (tenant as any).ecosystemConnectors?.googleSheets?.sheetName || 'Sheet1');
          const rowPayloadRaw = interpolateText(String(currentNode.config?.rowJson || '{}'), customer, run.variables);
          let rowData: Record<string, any> = {
            timestamp: new Date().toISOString(),
            name: customer.name || '',
            phone: customer.phone,
            email: customer.email || '',
          };
          try {
            const parsed = JSON.parse(rowPayloadRaw);
            if (parsed && typeof parsed === 'object') rowData = { ...rowData, ...parsed };
          } catch {}
          const webhookUrl = String((tenant as any).ecosystemConnectors?.googleSheets?.webhookUrl || '').trim();
          let sheetDelivered = false;
          if (webhookUrl) {
            try {
              await safeAxiosRequest(webhookUrl, {
                method: 'POST',
                data: { operation, sheetName, row: rowData },
                timeout: 6000,
                allowHttp: process.env.NODE_ENV !== 'production',
              });
              sheetDelivered = true;
            } catch {
              sheetDelivered = false;
            }
          }
          const outKey = String(currentNode.config?.outputVar || 'sheetResult').trim() || 'sheetResult';
          run.variables = {
            ...(run.variables || {}),
            vars: { ...(run.variables?.vars || {}), [outKey]: { ok: sheetDelivered, operation, sheetName, row: rowData } },
          };
          run.markModified('variables');
          stepDetail = `Google Sheets (${operation}) on ${sheetName}`;
          break;
        }

        case 'ring_call': {
          const eligible = Boolean(tenant.settings?.whatsappCallingEligible) || Boolean(tenant.channels?.some((c: any) => c.whatsappCallingEligible));
          if (!eligible) {
            stepDetail = 'Skipped WhatsApp call (calling criterion is OFF for tenant)';
          } else {
            await Message.create({
              tenantId: tenant._id,
              customerId: customer._id,
              senderType: 'system',
              direction: 'outbound',
              messageType: 'text',
              status: 'sent',
              content: '[Bot Studio] Initiated WhatsApp VoIP call ring',
            });
            stepDetail = `Initiated WhatsApp call ring to ${customer.phone}`;
          }
          break;
        }

        case 'opt_out_contact': {
          customer.optOut = true;
          await saveCustomerIfPersisted(customer);
          stepDetail = 'Marked contact as opted out (DND)';
          break;
        }

        case 'remove_attribute': {
          const attrKey = String(currentNode.config?.customFieldKey || currentNode.config?.field || '').trim();
          if (attrKey && customer.customFields) {
            customer.customFields.delete(attrKey);
            customer.markModified('customFields');
            await saveCustomerIfPersisted(customer);
          }
          stepDetail = attrKey ? `Removed attribute "${attrKey}"` : 'No attribute key specified';
          break;
        }

        // ── THARO OS VERTICAL SUPER-NODES ─────────────────────────────────────
        case 'collect_payment': {
          const provider = String(currentNode.config?.provider || 'cashfree').toLowerCase();
          const numericAmount = Number(
            interpolateText(String(currentNode.config?.amount || '500'), customer, run.variables)
          );
          const safeAmount = Number.isFinite(numericAmount) && numericAmount > 0 ? numericAmount : 500;
          const desc = interpolateText(String(currentNode.config?.description || 'Service Advance'), customer, run.variables);
          const notifyViaWhatsApp = currentNode.config?.notifyViaWhatsApp !== false;
          let paymentLink =
            process.env.NODE_ENV === 'production'
              ? ''
              : `https://app.tharo.tech/pay/sim_${Date.now()}`;

          try {
            if (provider === 'razorpay') {
              const res = await createRazorpayPaymentLink({
                tenantId: tenant._id.toString(),
                customerId: customer._id.toString(),
                amount: safeAmount,
                description: desc,
                expireInHours: 48,
                notifyViaWhatsApp,
              });
              paymentLink = res.shortUrl;
            } else if (provider === 'stripe') {
              const res = await createStripePaymentLink({
                tenantId: tenant._id.toString(),
                customerId: customer._id.toString(),
                amount: safeAmount,
                title: desc,
                notifyViaWhatsApp,
              });
              paymentLink = res.url;
            } else if (provider === 'upi') {
              const res = generateUPIPaymentLink({
                merchantVpa: String(currentNode.config?.merchantVpa || 'tharo@okicici'),
                merchantName: tenant.name || 'Tharo Business',
                amount: safeAmount,
                transactionRef: `WF_${run._id.toString().slice(-8)}`,
                note: desc,
              });
              paymentLink = res.intentUrl;
            } else {
              const res = await createCashfreePaymentLink({
                tenantId: tenant._id.toString(),
                customerId: customer._id.toString(),
                amount: safeAmount,
                description: desc,
                customerName: customer.name,
                customerPhone: customer.phone,
                customerEmail: customer.email,
                notifyViaWhatsApp,
              });
              paymentLink = (res as any).linkUrl || (res as any).link_url || paymentLink;
            }
          } catch (payErr: any) {
            if (process.env.NODE_ENV === 'production' || !paymentLink) {
              throw new Error(
                `Payment link generation failed (${provider}): ${payErr?.message || 'Gateway unavailable'}`
              );
            }
            if (notifyViaWhatsApp) {
              await safeWorkflowSendWhatsApp(customer, {
                tenantId: tenant._id.toString(),
                customerId: customer._id.toString(),
                customText: `Complete your payment of ₹${safeAmount.toFixed(0)} for ${desc}: ${paymentLink}`,
              }).catch(() => {});
            }
          }

          run.variables = {
            ...(run.variables || {}),
            lastPaymentLink: paymentLink,
            vars: { ...(run.variables?.vars || {}), paymentLink },
          };
          run.markModified('variables');
          stepDetail = `Generated ${provider} payment link (₹${safeAmount})`;
          break;
        }

        case 'book_slot_action': {
          if (!customer?.phone || (customer as any).__ephemeralSystemContext) {
            throw new Error('Cannot book appointment slot without a valid customer phone number.');
          }
          const offsetHours = Number(currentNode.config?.offsetHours || 24);
          const durationMinutes = Math.max(15, Number(currentNode.config?.durationMinutes || 45));
          const scheduledTime = new Date(Date.now() + offsetHours * 60 * 60 * 1000);
          const slotEnd = new Date(scheduledTime.getTime() + durationMinutes * 60 * 1000);
          const serviceName = interpolateText(String(currentNode.config?.serviceName || 'Consultation'), customer, run.variables);
          const vertical = String((tenant as any).activeVertical || tenant.vertical || 'salon').toLowerCase();
          if (vertical === 'dental') {
            const doctorName = String(currentNode.config?.staffName || 'Assigned Doctor').trim();
            const dentalWindowStart = new Date(scheduledTime.getTime() - 30 * 60 * 1000);
            const dentalWindowEnd = new Date(scheduledTime.getTime() + 30 * 60 * 1000);
            const [docConflict, patientConflict] = await Promise.all([
              DentalAppointment.findOne({
                tenantId: tenant._id.toString(),
                doctorName,
                status: { $nin: ['cancelled', 'no_show'] },
                scheduledTime: { $gt: dentalWindowStart, $lt: dentalWindowEnd },
              }).select('_id').lean(),
              DentalAppointment.findOne({
                tenantId: tenant._id.toString(),
                patientPhone: customer.phone,
                status: { $nin: ['cancelled', 'no_show'] },
                scheduledTime: { $gt: dentalWindowStart, $lt: dentalWindowEnd },
              }).select('_id').lean(),
            ]);
            if (docConflict) {
              throw new Error(`Doctor slot conflict: ${doctorName} already has an appointment near ${scheduledTime.toISOString()}.`);
            }
            if (patientConflict) {
              throw new Error(`Patient slot conflict: ${customer.phone} already has an appointment near ${scheduledTime.toISOString()}.`);
            }
            await DentalAppointment.create({
              tenantId: tenant._id.toString(),
              customerId: customer._id.toString(),
              patientName: customer.name || customer.phone,
              patientPhone: customer.phone,
              doctorName,
              reasonForVisit: serviceName,
              scheduledTime,
              status: 'confirmed',
            });
          } else {
            const branchId = String(currentNode.config?.branchId || customer.customFields?.get?.('branchId') || 'main').trim();
            const stylistName = String(currentNode.config?.staffName || 'Senior Specialist').trim();
            const chairNumber = String(currentNode.config?.chairNumber || 'Station 1').trim();
            const overlapEndOr = [
              { endTime: { $gt: scheduledTime } },
              { endTime: { $exists: false }, scheduledTime: { $gte: new Date(scheduledTime.getTime() - durationMinutes * 60000) } },
            ];
            const [stylistConflict, clientConflict] = await Promise.all([
              SalonAppointment.findOne({
                tenantId: tenant._id.toString(),
                branchId,
                status: { $nin: ['cancelled', 'no_show'] },
                scheduledTime: { $lt: slotEnd },
                stylistName,
                $or: overlapEndOr,
              }).select('_id').lean(),
              SalonAppointment.findOne({
                tenantId: tenant._id.toString(),
                branchId,
                status: { $nin: ['cancelled', 'no_show'] },
                scheduledTime: { $lt: slotEnd },
                $and: [
                  { $or: overlapEndOr },
                  { $or: [{ clientPhone: customer.phone }, { customerId: customer._id.toString() }] },
                ],
              }).select('_id').lean(),
            ]);
            if (stylistConflict) {
              throw new Error(`Stylist slot conflict: ${stylistName} already has a booking overlapping ${scheduledTime.toISOString()}.`);
            }
            if (clientConflict) {
              throw new Error(`Client slot conflict: ${customer.phone} already has a booking overlapping ${scheduledTime.toISOString()}.`);
            }
            await SalonAppointment.create({
              tenantId: tenant._id.toString(),
              branchId,
              customerId: customer._id.toString(),
              clientName: customer.name || customer.phone,
              clientPhone: customer.phone,
              serviceName,
              stylistName,
              chairNumber,
              scheduledTime,
              startTime: scheduledTime,
              endTime: slotEnd,
              status: 'confirmed',
              durationMinutes,
              price: Number(currentNode.config?.price || 0),
            });
          }
          stepDetail = `Booked ${vertical} slot for ${serviceName} (${scheduledTime.toLocaleDateString('en-IN')})`;
          break;
        }

        case 'send_gst_invoice_pdf': {
          const amount = Number(interpolateText(String(currentNode.config?.amount || '999'), customer, run.variables)) || 999;
          const subtotal = Number((amount / 1.18).toFixed(2));
          const tax = Number((amount - subtotal).toFixed(2));
          const invRef = `INV-${Date.now().toString().slice(-6)}`;
          try {
            const pdf = await generateAndStorePdfDocument({
              tenantId: tenant._id.toString(),
              businessName: tenant.name || 'Tharo OS Business',
              customerName: customer.name || customer.phone || customer.whatsappUsername || customer.bsuid || 'Customer',
              customerPhone: customer.phone || customer.whatsappUsername || customer.bsuid || '',
              documentTitle: 'Tax Invoice (GST 18%)',
              referenceNumber: invRef,
              date: new Date(),
              items: [{ name: String(currentNode.config?.itemName || 'Service'), quantity: 1, rate: subtotal, total: subtotal }],
              subtotal,
              tax,
              grandTotal: amount,
            });
            await safeWorkflowSendWhatsApp(customer, {
              tenantId: tenant._id.toString(),
              customerId: customer._id.toString(),
              mediaUrl: pdf.publicUrl,
              mediaType: 'document',
              fileName: pdf.fileName,
              customText: `Tax Invoice ${invRef} · Total ₹${amount.toFixed(2)} (incl. 18% GST)`,
            });
          } catch {
            await safeWorkflowSendWhatsApp(customer, {
              tenantId: tenant._id.toString(),
              customerId: customer._id.toString(),
              customText: `Tax Invoice ${invRef} · Subtotal ₹${subtotal.toFixed(2)} + GST ₹${tax.toFixed(2)} = ₹${amount.toFixed(2)}`,
            });
          }
          stepDetail = `Sent GST Invoice ${invRef} (₹${amount.toFixed(2)})`;
          break;
        }

        case 'branch_router': {
          const branchId = String(currentNode.config?.branchId || 'main').trim();
          const channelId = String(currentNode.config?.channelId || '').trim();
          if (channelId) {
            customer.lastChannelPhoneNumberId = channelId;
          }
          if (branchId) {
            if (!customer.customFields) customer.customFields = new Map();
            customer.customFields.set('branchId', branchId);
            customer.markModified('customFields');
            await saveCustomerIfPersisted(customer);
          }
          preferredHandle = String(currentNode.config?.routeHandle || branchId || '').trim() || undefined;
          stepDetail = `Routed contact to branch "${branchId}"`;
          break;
        }

        case 'send_review_request': {
          const reviewUrl = interpolateText(
            String(
              currentNode.config?.reviewUrl ||
                (tenant as any).ecosystemConnectors?.googleReviews?.reviewUrl ||
                `https://g.page/r/review`
            ),
            customer,
            run.variables
          );
          const msg = `Hi ${customer.name || 'there'}, thank you for choosing ${tenant.name || 'us'}! We'd love a quick Google review: ${reviewUrl}`;
          const sentReview = await safeWorkflowSendWhatsApp(customer, {
            tenantId: tenant._id.toString(),
            customerId: customer._id.toString(),
            customText: msg,
          });
          stepDetail = sentReview
            ? `Dispatched Google review request (${reviewUrl})`
            : 'Skipped review request (no target phone on system event)';
          break;
        }

        default: {
          stepDetail = `Processed node "${currentNode.label}"`;
          break;
        }
      }

      run.steps.push({
        nodeId: currentNode.id,
        nodeLabel: currentNode.label,
        nodeType: currentNode.type,
        status: 'executed',
        detail: stepDetail,
        durationMs: Date.now() - stepStartedMs,
        timestamp: new Date()
      });

      void broadcastRealtimeEvent(tenant._id.toString(), 'workflow:run_updated', {
        runId: run._id.toString(),
        workflowId: workflow._id.toString(),
        status: run.status,
        currentNodeId: currentNode.id,
        nodeLabel: currentNode.label,
        stepCount: run.steps.length,
        detail: stepDetail,
      });

      const nextEdge = findNextEdge(workflow.edges, currentNode, preferredHandle);
      currentNode = nextEdge ? workflow.nodes.find((n) => n.id === nextEdge.target) : undefined;
    }

    if (currentNode && ((run.totalStepsCount || 0) >= MAX_LIFETIME_STEPS || stepsExecuted >= MAX_EXECUTION_STEPS)) {
      throw new Error(
        `Infinite loop guard halted execution after ${run.totalStepsCount || stepsExecuted} steps at "${currentNode.label}".`
      );
    }

    run.status = 'completed';
    run.currentNodeId = undefined;
    run.activeLockKey = undefined;
    run.completedAt = new Date();
    await run.save();

    await Workflow.findOneAndUpdate(
      { _id: workflow._id, tenantId: workflow.tenantId },
      {
        $inc: { 'executionStats.totalRuns': 1, 'executionStats.successfulRuns': 1 },
        $set: { 'executionStats.lastRunAt': new Date() }
      }
    );
  } catch (err: any) {
    run.steps.push({
      nodeId: currentNode?.id || 'unknown',
      nodeLabel: currentNode?.label || 'Execution Step',
      nodeType: currentNode?.type || 'unknown',
      status: 'failed',
      detail: err.message,
      errorDetail: err.stack ? String(err.stack).split('\n').slice(0, 2).join(' | ') : err.message,
      durationMs: Date.now() - stepStartedMs,
      timestamp: new Date()
    });
    run.status = 'failed';
    run.currentNodeId = currentNode?.id || run.currentNodeId;
    run.activeLockKey = undefined;
    run.errorMessage = err.message;
    run.completedAt = new Date();
    await run.save();

    await Workflow.findOneAndUpdate(
      { _id: workflow._id, tenantId: workflow.tenantId },
      {
        $inc: { 'executionStats.totalRuns': 1, 'executionStats.failedRuns': 1 },
        $set: { 'executionStats.lastRunAt': new Date() }
      }
    );

    await broadcastRealtimeEvent(tenant._id.toString(), 'workflow:run_failed', {
      runId: run._id.toString(),
      workflowId: workflow._id.toString(),
      workflowName: workflow.name,
      customerId: customer._id.toString(),
      customerName: customer.name,
      nodeId: currentNode?.id,
      nodeLabel: currentNode?.label,
      errorMessage: err.message
    }).catch(() => {});
  }
}

export async function retryFailedWorkflowRun(tenantId: string, runId: string) {
  const run = await WorkflowRun.findOne({
    _id: runId,
    tenantId: new mongoose.Types.ObjectId(tenantId),
    status: 'failed'
  });
  if (!run) throw new Error('Failed workflow run not found.');
  if (!run.currentNodeId) throw new Error('No failed step ID recorded on this run.');

  const [wf, tenant, customer] = await Promise.all([
    Workflow.findOne({ _id: run.workflowId, tenantId: new mongoose.Types.ObjectId(tenantId) }),
    Tenant.findById(tenantId),
    Customer.findById(run.customerId)
  ]);
  if (!wf || !tenant || !customer) {
    throw new Error('Workflow, tenant, or customer no longer exists.');
  }

  run.status = 'running';
  run.errorMessage = undefined;
  run.completedAt = undefined;
  await run.save();

  await advanceWorkflowRun(wf, run, run.currentNodeId, tenant, customer);
  return WorkflowRun.findById(run._id).lean();
}

export async function triggerWorkflowsForEvent(
  tenantId: string,
  eventType: WorkflowTriggerEvent,
  customer?: ICustomer | null,
  context: WorkflowEventContext = {}
): Promise<number> {
  if (customer?.optOut) return 0;

  const tenant = await Tenant.findById(tenantId);
  if (!tenant || !isWorkspaceBillingActive(tenant)) return 0;

  let resolvedCustomer: ICustomer | null = customer || null;
  if (!resolvedCustomer) {
    // System-level internal events (e.g. low_stock) must NEVER hijack a random customer record
    // or persist synthetic dummy contacts into MongoDB.
    const adminPhone = String(
      context.phone || (tenant.settings as any)?.slaEscalationPhone || ''
    ).trim();
    const normalizedAdminPhone = adminPhone ? normalizeE164Phone(adminPhone) : '';
    if (normalizedAdminPhone) {
      resolvedCustomer = await Customer.findOne({
        tenantId: new mongoose.Types.ObjectId(tenantId),
        phone: normalizedAdminPhone,
        isDeleted: { $ne: true },
      });
    }
    if (!resolvedCustomer) {
      resolvedCustomer = new Customer({
        _id: new mongoose.Types.ObjectId(),
        tenantId: tenant._id,
        name: context.patientName || context.clientName || `${tenant.name || 'Workspace'} Admin`,
        phone: normalizedAdminPhone || '',
        optOut: false,
      });
      (resolvedCustomer as any).__ephemeralSystemContext = true;
    }
  }
  if (resolvedCustomer.optOut) return 0;

  const wfQuery: Record<string, any> = {
    tenantId: new mongoose.Types.ObjectId(tenantId),
    enabled: true
  };
  const rawVertical = typeof context.vertical === 'string' ? context.vertical.trim().toLowerCase() : '';
  if (rawVertical === 'dental') {
    wfQuery.$or = [{ vertical: 'dental' }, { vertical: { $exists: false } }];
  } else if (['salon', 'developer_os', 'broker_os'].includes(rawVertical)) {
    wfQuery.vertical = rawVertical;
  }

  const workflows = await Workflow.find(wfQuery);

  const resolvedCtx: WorkflowEventContext = {
    metaAdId: resolvedCustomer.metaAdId,
    ...context
  };

  let triggered = 0;
  for (const wf of workflows) {
    let matchingTriggers = wf.nodes.filter((n) => matchesTriggerNode(n, eventType, resolvedCtx, wf));
    if (
      matchingTriggers.length === 0 &&
      eventType === 'custom_event' &&
      wf.triggerType === 'custom_event' &&
      wf.nodes.length > 0
    ) {
      const topKey = String(wf.triggerConfig?.customEventKey || '').trim().toLowerCase();
      const firedKey = String(resolvedCtx.customEventKey || resolvedCtx.eventKey || '').trim().toLowerCase();
      if (topKey && topKey === firedKey) {
        const startNode = wf.nodes.find((n) => n.category === 'trigger') || wf.nodes[0];
        if (startNode) matchingTriggers = [startNode];
      }
    }
    if (matchingTriggers.length === 0) continue;

    // Respect optional re-entry guard atomically via activeLockKey + partial unique index
    const preventReentry = matchingTriggers.some((t) => Boolean(t.config?.preventReentryWhileActive));
    const activeLockKey = preventReentry
      ? `${wf._id.toString()}:${resolvedCustomer._id.toString()}`
      : undefined;

    for (const startTrigger of matchingTriggers) {
      let run: IWorkflowRun;
      try {
        run = await WorkflowRun.create({
          tenantId: tenant._id,
          workflowId: wf._id,
          workflowName: wf.name,
          customerId: resolvedCustomer._id,
          customerName: resolvedCustomer.name,
          customerPhone: resolvedCustomer.phone,
          triggerEvent: eventType,
          status: 'running',
          currentNodeId: startTrigger.id,
          ...(activeLockKey ? { activeLockKey } : {}),
          variables: {
            ...context,
            incomingText: context.incomingText || '',
            interactiveId: context.interactiveId || '',
            campaignName: context.campaignName || '',
            addedTags: context.addedTags || [],
            paymentReceived: eventType === 'payment_received',
            paymentStatus: eventType === 'payment_received' ? 'paid' : 'unpaid'
          },
          steps: []
        });
      } catch (createErr: any) {
        if (createErr?.code === 11000 && preventReentry) {
          continue;
        }
        throw createErr;
      }

      await advanceWorkflowRun(wf, run, startTrigger.id, tenant, resolvedCustomer);
      triggered += 1;
    }
  }

  return triggered;
}

export async function resumeWaitingWorkflows(
  tenantId: string,
  customer: ICustomer,
  incomingText: string,
  interactiveId?: string
): Promise<boolean> {
  if (customer.optOut) return false;

  const waitingRuns = await WorkflowRun.find({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    customerId: customer._id,
    status: 'waiting_reply'
  }).sort({ updatedAt: -1 });

  if (waitingRuns.length === 0) return false;

  const tenant = await Tenant.findById(tenantId);
  if (!tenant || !isWorkspaceBillingActive(tenant)) return false;

  let handledAny = false;

  for (const rawRun of waitingRuns) {
    // Atomic claim prevents concurrent inbound webhooks from double-resuming the same waiting run
    const run = await WorkflowRun.findOneAndUpdate(
      { _id: rawRun._id, status: 'waiting_reply' },
      { $set: { status: 'running' } },
      { new: true }
    );
    if (!run) continue;

    const wf = await Workflow.findOne({ _id: run.workflowId, tenantId: run.tenantId });
    if (!wf || !wf.enabled || !run.currentNodeId) {
      run.status = 'cancelled';
      run.activeLockKey = undefined;
      run.completedAt = new Date();
      await run.save();
      continue;
    }

    const pausedNode = wf.nodes.find((n) => n.id === run.currentNodeId);
    if (!pausedNode) continue;

    // Cancel any timeout timer scheduled for this waiting run
    await ScheduledMessage.updateMany(
      { tenantId: run.tenantId, 'payload.workflowRunId': run._id.toString(), status: 'pending' },
      { $set: { status: 'cancelled' } }
    );

    const nextVars: Record<string, any> = {
      ...(run.variables || {}),
      incomingText,
      interactiveId: interactiveId || ''
    };

    const saveKey = String(pausedNode.config?.saveReplyAs || '').trim();
    if (saveKey && incomingText) {
      nextVars[saveKey] = incomingText.trim();
      if (!customer.customFields) customer.customFields = new Map();
      customer.customFields.set(saveKey, incomingText.trim());
      customer.markModified('customFields');
      await saveCustomerIfPersisted(customer);
    }

    run.variables = nextVars;

    let branchHandle = 'replied';
    if (pausedNode.type === 'send_interactive') {
      const buttons: Array<{ id?: string; title?: string }> = pausedNode.config?.buttons || [];
      const matchedIdx = buttons.findIndex(
        (b, idx) =>
          (interactiveId && (b.id === interactiveId || interactiveId === `btn_${idx}`)) ||
          (b.title && incomingText.trim().toLowerCase() === b.title.trim().toLowerCase())
      );
      if (matchedIdx >= 0) {
        branchHandle = buttons[matchedIdx].id || `btn_${matchedIdx}`;
      } else {
        branchHandle = 'fallback';
      }
    }

    const nextEdge = findNextEdge(wf.edges, pausedNode, branchHandle);
    if (!nextEdge) {
      run.status = 'completed';
      run.activeLockKey = undefined;
      run.completedAt = new Date();
      await run.save();
      handledAny = true;
      continue;
    }

    await advanceWorkflowRun(wf, run, nextEdge.target, tenant, customer);
    handledAny = true;
  }

  return handledAny;
}

export async function resumeDelayedWorkflowStep(
  workflowRunId: string,
  nextNodeId: string
): Promise<void> {
  // Atomic transition prevents race between cron poller and BullMQ worker
  const run = await WorkflowRun.findOneAndUpdate(
    { _id: workflowRunId, status: { $in: ['scheduled_delay', 'waiting_reply'] } },
    { $set: { status: 'running' } },
    { new: true }
  );
  if (!run) return;

  const [wf, tenant, customer] = await Promise.all([
    Workflow.findOne({ _id: run.workflowId, tenantId: run.tenantId }),
    Tenant.findById(run.tenantId),
    Customer.findOne({ _id: run.customerId, tenantId: run.tenantId })
  ]);

  if (!wf || !tenant || !customer) {
    run.status = 'failed';
    run.activeLockKey = undefined;
    run.errorMessage = 'Workflow, tenant, or customer no longer exists.';
    run.completedAt = new Date();
    await run.save();
    return;
  }

  if (!isWorkspaceBillingActive(tenant)) {
    // Pause gracefully without losing workflow state so resumption succeeds once billing renews
    run.status = 'scheduled_delay';
    run.activeLockKey = undefined;
    run.resumeAt = new Date(Date.now() + 60 * 60 * 1000);
    await run.save();
    return;
  }

  if (!wf.enabled) {
    run.status = 'cancelled';
    run.activeLockKey = undefined;
    run.errorMessage = 'Workflow was paused or disabled before delayed step executed.';
    run.completedAt = new Date();
    await run.save();
    return;
  }

  await advanceWorkflowRun(wf, run, nextNodeId, tenant, customer);
}

export async function enrollContactsInWorkflow(
  tenantId: string,
  workflowId: string,
  customerIds: string[],
  options?: { triggerEvent?: string; variables?: Record<string, any> }
): Promise<{ enrolledCount: number; skippedCount: number }> {
  const [wf, tenant] = await Promise.all([
    Workflow.findOne({ _id: workflowId, tenantId: new mongoose.Types.ObjectId(tenantId) }),
    Tenant.findById(tenantId)
  ]);

  if (!wf || !tenant) throw new Error('Workflow or tenant not found.');
  assertWorkspaceBillingActive(tenant);
  if (wf.nodes.length === 0) throw new Error('Workflow has no nodes to run.');

  const startNode = wf.nodes.find((n) => n.category === 'trigger') || wf.nodes[0];
  const validIds = customerIds.filter((id) => mongoose.Types.ObjectId.isValid(id));

  let enrolledCount = 0;
  let skippedCount = 0;
  const triggerEvent = options?.triggerEvent || 'manual';
  const tenantObjId = new mongoose.Types.ObjectId(tenantId);

  // Process enrollment in bounded chunks of 500 to avoid memory spikes
  for (let i = 0; i < validIds.length; i += 500) {
    const chunkIds = validIds.slice(i, i + 500).map((id) => new mongoose.Types.ObjectId(id));
    const customers = await Customer.find({
      _id: { $in: chunkIds },
      tenantId: tenantObjId,
      isDeleted: { $ne: true }
    });

    for (const customer of customers) {
      if (customer.optOut) {
        skippedCount += 1;
        continue;
      }

      const run = await WorkflowRun.create({
        tenantId: tenant._id,
        workflowId: wf._id,
        workflowName: wf.name,
        customerId: customer._id,
        customerName: customer.name,
        customerPhone: customer.phone,
        triggerEvent,
        status: 'running',
        currentNodeId: startNode.id,
        variables: {
          incomingText: triggerEvent === 'repeat_weekly' ? 'Weekly scheduled run' : 'Manual enrollment',
          paymentStatus: 'unpaid',
          ...(options?.variables || {}),
        },
        steps: []
      });

      await advanceWorkflowRun(wf, run, startNode.id, tenant, customer);
      enrolledCount += 1;
    }
  }

  return { enrolledCount, skippedCount };
}

export async function fireCustomEvent(
  tenantId: string,
  eventKey: string,
  payload: {
    customerId?: string;
    phone?: string;
    customerName?: string;
    properties?: Record<string, any>;
    vertical?: string;
    _customEventDepth?: number;
  } = {}
): Promise<{
  eventKey: string;
  customEventId?: string;
  customerId?: string;
  workflowsTriggered: number;
}> {
  if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
    throw Object.assign(new Error('Valid tenantId is required.'), { status: 400 });
  }
  const normalizedKey = String(eventKey || '').trim().toLowerCase();
  if (!normalizedKey) {
    throw Object.assign(new Error('eventKey is required.'), { status: 400 });
  }

  const tId = new mongoose.Types.ObjectId(tenantId);
  const now = new Date();

  const customEventDoc = await CustomEvent.findOneAndUpdate(
    { tenantId: tId, key: normalizedKey },
    {
      $inc: { triggerCount: 1 },
      $set: { lastFiredAt: now },
    },
    { new: true }
  );

  let customer: ICustomer | null = null;
  if (payload.customerId && mongoose.Types.ObjectId.isValid(payload.customerId)) {
    customer = await Customer.findOne({
      _id: new mongoose.Types.ObjectId(payload.customerId),
      tenantId: tId,
      isDeleted: { $ne: true },
    });
  } else if (payload.phone) {
    const clean = String(payload.phone).trim().replace(/[^0-9+]/g, '');
    const digits = clean.replace(/[^0-9]/g, '');
    if (digits.length >= 8) {
      const normPhone = clean.startsWith('+')
        ? `+${digits}`
        : digits.length === 10
        ? `+91${digits}`
        : `+${digits}`;
      const candidates = Array.from(new Set([normPhone, digits, clean]));
      customer = await Customer.findOne({ tenantId: tId, phone: { $in: candidates }, isDeleted: { $ne: true } });
      if (!customer) {
        customer = await Customer.create({
          tenantId: tId,
          phone: normPhone,
          name: String(payload.customerName || normPhone).trim(),
          chatStatus: 'open',
          leadStage: 'new_lead',
          lastInteraction: now,
        });
      }
    }
  }

  const properties = payload.properties && typeof payload.properties === 'object' ? payload.properties : {};
  const workflowsTriggered = await triggerWorkflowsForEvent(tenantId, 'custom_event', customer, {
    customEventKey: normalizedKey,
    eventKey: normalizedKey,
    properties,
    ...properties,
    phone: customer?.phone || payload.phone,
    vertical: payload.vertical,
    _customEventDepth: payload._customEventDepth ?? 0,
  });

  await dispatchOutboundWebhook(tenantId, 'CUSTOM_EVENT_FIRED', {
    eventKey: normalizedKey,
    customEventId: customEventDoc?._id?.toString(),
    customerId: customer?._id?.toString(),
    phone: customer?.phone || payload.phone,
    properties,
    workflowsTriggered,
    firedAt: now.toISOString(),
  }).catch(() => {});

  return {
    eventKey: normalizedKey,
    customEventId: customEventDoc?._id?.toString(),
    customerId: customer?._id?.toString(),
    workflowsTriggered,
  };
}

/**
 * Background sweep invoked during cron dispatch to trigger 'trigger_inactive'
 * win-back workflows for dormant leads while respecting cooldown deduplication.
 */
export async function sweepInactiveCustomerWorkflows(): Promise<number> {
  const activeWorkflows = await Workflow.find({
    enabled: true,
    'nodes.type': 'trigger_inactive'
  }).setOptions({ controlPlaneBypass: true } as any);

  if (activeWorkflows.length === 0) return 0;

  let triggeredCount = 0;

  for (const wf of activeWorkflows) {
    const trigNode = wf.nodes.find((n) => n.type === 'trigger_inactive');
    if (!trigNode) continue;

    const inactiveHours = Math.max(1, Number(trigNode.config?.inactiveHours || 24));
    const cooldownDays = Math.max(1, Number(trigNode.config?.cooldownDays || 7));
    const requiredTag = normalizeTag(String(trigNode.config?.requiredTag || ''));
    const excludeTag = normalizeTag(String(trigNode.config?.excludeTag || ''));

    const cutoffDate = new Date(Date.now() - inactiveHours * 60 * 60 * 1000);
    const cooldownSince = new Date(Date.now() - cooldownDays * 24 * 60 * 60 * 1000);

    const tenant = await Tenant.findById(wf.tenantId);
    if (!tenant) continue;

    const recentRuns = await WorkflowRun.find({
      workflowId: wf._id,
      startedAt: { $gte: cooldownSince },
    })
      .select('customerId')
      .lean();
    const recentCustomerIds = recentRuns.map((r: any) => r.customerId).filter(Boolean);

    const candidateQuery: any = {
      tenantId: wf.tenantId,
      optOut: { $ne: true },
      isDeleted: { $ne: true },
      lastInteraction: { $lt: cutoffDate },
      ...(recentCustomerIds.length > 0 ? { _id: { $nin: recentCustomerIds } } : {}),
    };
    if (requiredTag && excludeTag) {
      candidateQuery.$and = [
        { tags: { $regex: `^${requiredTag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } },
        { tags: { $not: { $regex: `^${excludeTag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } } },
      ];
    } else if (requiredTag) {
      candidateQuery.tags = { $regex: `^${requiredTag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' };
    } else if (excludeTag) {
      candidateQuery.tags = { $not: { $regex: `^${excludeTag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } };
    }

    const candidates = await Customer.find(candidateQuery).limit(15);

    for (const customer of candidates) {
      const run = await WorkflowRun.create({
        tenantId: tenant._id,
        workflowId: wf._id,
        workflowName: wf.name,
        customerId: customer._id,
        customerName: customer.name,
        customerPhone: customer.phone,
        triggerEvent: 'inactive',
        status: 'running',
        currentNodeId: trigNode.id,
        variables: { incomingText: '', inactiveHours },
        steps: []
      });

      await advanceWorkflowRun(wf, run, trigNode.id, tenant, customer);
      triggeredCount += 1;
    }
  }

  return triggeredCount;
}

export interface SimulatedMessageItem {
  direction: 'inbound' | 'outbound' | 'system';
  sender: string;
  text: string;
  buttons?: string[];
  nodeId: string;
}

export function simulateWorkflowGraph(
  nodes: IWorkflowNode[],
  edges: IWorkflowEdge[],
  options: {
    sampleName?: string;
    sampleText?: string;
    conditionResult?: boolean;
    workingHoursOpen?: boolean;
    buttonIndex?: number;
    startTriggerId?: string;
    simulateWaitOutcome?: 'replied' | 'timeout';
    simulatedReplyText?: string;
  } = {}
) {
  const validation = validateWorkflowGraph(nodes, edges);
  const sampleCustomer: Partial<ICustomer> = {
    name: options.sampleName || 'Ananya Sharma',
    phone: '+919876543210',
    email: 'ananya@example.com'
  };
  const vars: Record<string, any> = {
    incomingText: options.sampleText || 'Hi, what are your consultation charges?',
    paymentStatus: options.conditionResult ? 'paid' : 'unpaid'
  };

  const steps: any[] = [];
  const executedNodeIds: string[] = [];
  let failedNodeId: string | null = null;
  const chatPreview: SimulatedMessageItem[] = [
    {
      direction: 'inbound',
      sender: sampleCustomer.name!,
      text: vars.incomingText,
      nodeId: 'inbound-seed'
    }
  ];

  let current: IWorkflowNode | undefined = options.startTriggerId
    ? nodes.find((n) => n.id === options.startTriggerId)
    : nodes.find((n) => n.category === 'trigger') || nodes[0];
  let guard = 0;

  while (current && guard < MAX_EXECUTION_STEPS) {
    guard += 1;
    executedNodeIds.push(current.id);
    let preferredHandle: string | undefined;
    let note = '';

    // Pre-flight config error check per node during test trace
    const nodeErr = validateNodeConfig(current);
    if (nodeErr) {
      failedNodeId = current.id;
      steps.push({
        nodeId: current.id,
        nodeLabel: current.label,
        category: current.category,
        type: current.type,
        status: 'failed',
        detail: nodeErr.message
      });
      chatPreview.push({
        direction: 'system',
        sender: 'Validation Error',
        text: nodeErr.message,
        nodeId: current.id
      });
      break;
    }

    if (current.type === 'send_text') {
      const msg = interpolateText(current.config?.message || current.config?.text || 'Hello {{name}}', sampleCustomer, vars);
      chatPreview.push({ direction: 'outbound', sender: 'Bot', text: msg, nodeId: current.id });
      note = msg;
    } else if (current.type === 'send_media') {
      const caption = interpolateText(current.config?.caption || 'Media attachment', sampleCustomer, vars);
      chatPreview.push({
        direction: 'outbound',
        sender: 'Bot',
        text: `[${current.config?.mediaType || 'image'}] ${caption}`,
        nodeId: current.id
      });
      note = current.config?.mediaUrl || 'Media sent';
    } else if (current.type === 'send_template') {
      const tplName = current.config?.templateName || 'approved_template';
      chatPreview.push({
        direction: 'outbound',
        sender: 'Bot',
        text: `Template: ${tplName} (for ${sampleCustomer.name})`,
        nodeId: current.id
      });
      note = tplName;
    } else if (current.type === 'send_interactive') {
      const body = interpolateText(current.config?.bodyText || 'Choose an option:', sampleCustomer, vars);
      const btns = (current.config?.buttons || [{ title: 'Confirm Slot' }, { title: 'More Info' }]).map(
        (b: any) => b.title || 'Option'
      );
      chatPreview.push({
        direction: 'outbound',
        sender: 'Bot',
        text: body,
        buttons: btns,
        nodeId: current.id
      });
      const chosenIdx = options.buttonIndex ?? 0;
      if (btns[chosenIdx]) {
        chatPreview.push({
          direction: 'inbound',
          sender: sampleCustomer.name!,
          text: btns[chosenIdx],
          nodeId: current.id
        });
        preferredHandle = current.config?.buttons?.[chosenIdx]?.id || `btn_${chosenIdx}`;
      }
      note = `Buttons: ${btns.join(', ')}`;
    } else if (current.type === 'send_list') {
      const body = interpolateText(current.config?.bodyText || 'Select from options:', sampleCustomer, vars);
      const rows = (Array.isArray(current.config?.rows) ? current.config.rows : []).map((r: any) => r.title).filter(Boolean);
      const btnTitle = current.config?.buttonTitle || 'View Menu';
      chatPreview.push({
        direction: 'outbound',
        sender: 'Bot',
        text: `${body}\n[${btnTitle}: ${rows.join(', ') || 'Menu options'}]`,
        nodeId: current.id
      });
      note = `List menu: ${btnTitle}`;
    } else if (current.type === 'ai_response' || current.type === 'ai_reply') {
      const promptHint = current.config?.systemPrompt ? 'Custom prompt' : 'Tenant AI knowledge base';
      const reply = `AI Draft Reply (${promptHint}) tailored for ${sampleCustomer.name}.`;
      chatPreview.push({ direction: 'outbound', sender: 'AI Assistant', text: reply, nodeId: current.id });
      note = reply;
    } else if (current.type === 'condition') {
      const truthy = options.conditionResult ?? false;
      preferredHandle = truthy ? 'true' : 'false';
      const isTimeWindow = String(current.config?.conditionRule || '').toLowerCase() === 'time_of_day';
      const windowLabel = isTimeWindow
        ? ` (${String(current.config?.startTime || '18:00')}–${String(current.config?.endTime || '09:00')})`
        : '';
      note = `Evaluated${windowLabel} to ${truthy ? 'TRUE' : 'FALSE'}`;
      chatPreview.push({
        direction: 'system',
        sender: 'Engine',
        text: `${current.label}${windowLabel}: ${truthy ? 'TRUE branch' : 'FALSE branch'}`,
        nodeId: current.id
      });
    } else if (current.type === 'working_hours') {
      const isOpen = options.workingHoursOpen ?? true;
      preferredHandle = isOpen ? 'true' : 'false';
      note = isOpen ? 'Inside business hours' : 'Outside business hours';
      chatPreview.push({
        direction: 'system',
        sender: 'Engine',
        text: `${current.label}: ${note}`,
        nodeId: current.id
      });
    } else if (current.type === 'multi_switch') {
      preferredHandle = evaluateSwitchRoute(current, vars.incomingText, undefined, sampleCustomer, vars);
      note = `Matched route "${preferredHandle}"`;
      chatPreview.push({ direction: 'system', sender: 'Engine', text: note, nodeId: current.id });
    } else if (current.type === 'time_delay' || current.type === 'delay') {
      note = `Wait ${current.config?.duration || 15} ${current.config?.unit || 'minutes'}`;
      chatPreview.push({ direction: 'system', sender: 'Timer', text: note, nodeId: current.id });
    } else if (current.type === 'wait_till') {
      note = current.config?.targetDateTime
        ? `Wait until ${new Date(current.config.targetDateTime).toLocaleString()}`
        : 'Wait until scheduled time';
      chatPreview.push({ direction: 'system', sender: 'Timer', text: note, nodeId: current.id });
    } else if (current.type === 'add_tag') {
      note = `${current.config?.action === 'remove' ? 'Removed' : 'Applied'} label: ${current.config?.tagName || 'tag'}`;
      chatPreview.push({ direction: 'system', sender: 'CRM', text: note, nodeId: current.id });
    } else if (current.type === 'remove_tag') {
      note = `Removed label: ${current.config?.tagName || current.config?.tags || current.config?.tag || 'tag'}`;
      chatPreview.push({ direction: 'system', sender: 'CRM', text: note, nodeId: current.id });
    } else if (current.type === 'update_custom_field') {
      const cfKey = String(current.config?.customFieldKey || current.config?.fieldKey || current.config?.key || 'field').trim();
      const cfVal = interpolateText(String(current.config?.customFieldValue ?? current.config?.fieldValue ?? current.config?.value ?? ''), sampleCustomer, vars);
      vars[cfKey] = cfVal;
      note = `Updated ${cfKey} = ${cfVal}`;
      chatPreview.push({ direction: 'system', sender: 'CRM', text: note, nodeId: current.id });
    } else if (current.type === 'add_to_broadcast_group') {
      note = `Added contact to broadcast group (${current.config?.broadcastGroupId || current.config?.groupId || 'group'})`;
      chatPreview.push({ direction: 'system', sender: 'CRM', text: note, nodeId: current.id });
    } else if (current.type === 'close_conversation') {
      note = 'Closed conversation (status = resolved)';
      chatPreview.push({ direction: 'system', sender: 'CRM', text: note, nodeId: current.id });
    } else if (current.type === 'fire_custom_event') {
      const evKey = String(current.config?.customEventKey || current.config?.eventKey || 'event').trim();
      note = `Fired custom event "${evKey}"`;
      chatPreview.push({ direction: 'system', sender: 'Event', text: note, nodeId: current.id });
    } else if (current.type === 'assign_agent') {
      const targetDesc =
        current.config?.assignMode === 'round_robin'
          ? `Round Robin${current.config?.chatQueue ? ` · ${current.config.chatQueue}` : ''}`
          : current.config?.chatQueue || 'staff member';
      note = `Assigned (${targetDesc})${current.config?.botMuteMinutes ? `, bot muted ${current.config.botMuteMinutes}m` : ''}`;
      chatPreview.push({ direction: 'system', sender: 'Routing', text: note, nodeId: current.id });
    } else if (current.type === 'capi_milestone' || current.type === 'capi_event') {
      note = `Meta CAPI ${current.config?.eventName || 'Lead'} (${current.config?.currency || 'INR'} ${current.config?.value || 0})`;
      chatPreview.push({ direction: 'system', sender: 'Meta CAPI', text: note, nodeId: current.id });
    } else if (current.type === 'internal_note') {
      note = `Staff note logged: ${interpolateText(current.config?.note || '', sampleCustomer, vars).slice(0, 60)}`;
      chatPreview.push({ direction: 'system', sender: 'Note', text: note, nodeId: current.id });
    } else if (current.type === 'wait_reply') {
      const outcome = options.simulateWaitOutcome === 'timeout' ? 'timeout' : 'replied';
      preferredHandle = outcome;
      if (outcome === 'timeout') {
        note = `No reply within ${current.config?.timeoutMinutes || 60} min — taking Timeout path`;
        chatPreview.push({ direction: 'system', sender: 'Timer', text: note, nodeId: current.id });
      } else {
        const simReply = options.simulatedReplyText?.trim() || 'Yes, Friday evening works for me';
        vars.incomingText = simReply;
        const saveKey = String(current.config?.saveReplyAs || '').trim();
        if (saveKey) vars[saveKey] = simReply;
        chatPreview.push({
          direction: 'inbound',
          sender: sampleCustomer.name!,
          text: simReply,
          nodeId: current.id
        });
        note = saveKey ? `Saved reply "${simReply}" as ${saveKey}` : `Simulated customer reply`;
      }
    } else if (current.type === 'update_status' || current.type === 'update_stage') {
      const cfKey = String(current.config?.customFieldKey || '').trim();
      if (cfKey) {
        vars[cfKey] = interpolateText(String(current.config?.customFieldValue || ''), sampleCustomer, vars);
      }
      note = `CRM updated (${current.config?.leadStage || current.config?.chatStatus || 'resolved'})`;
      chatPreview.push({ direction: 'system', sender: 'Engine', text: note, nodeId: current.id });
    } else if (current.type === 'webhook_http') {
      const renderedBody = current.config?.customBodyJson
        ? interpolateText(String(current.config.customBodyJson), sampleCustomer, vars)
        : undefined;
      const rawVarKey = String(
        (current as any).data?.responseVariable ||
          current.config?.responseVariable ||
          current.config?.saveResponseAs ||
          'webhook'
      ).trim();
      const saveKey = /^[a-zA-Z_][a-zA-Z0-9_]{0,47}$/.test(rawVarKey) ? rawVarKey : 'webhook';
      const simPayload = { simulated: true, ok: true, status: 'ok' };
      vars.lastWebhookResponse = simPayload;
      vars.vars = { ...(vars.vars || {}), [saveKey]: simPayload };
      if (current.config?.saveResponseAs) {
        vars[String(current.config.saveResponseAs).trim()] = simPayload;
      }
      note = `${current.config?.method || 'POST'} ${current.config?.url}${renderedBody ? ' with custom payload' : ''} -> {{vars.${saveKey}}}`;
      chatPreview.push({ direction: 'system', sender: 'Webhook', text: note, nodeId: current.id });
    } else if (current.type === 'payment_razorpay' || current.type === 'payment_link') {
      const amt = current.config?.amount || '1500';
      const desc = current.config?.description || 'Advance Deposit';
      vars.lastPaymentLink = 'https://rzp.io/i/simulated';
      chatPreview.push({
        direction: 'outbound',
        sender: 'Razorpay',
        text: `Payment Link: ${desc} — INR ${amt}`,
        nodeId: current.id
      });
      note = `INR ${amt}`;
    } else if (current.type === 'stop_flow') {
      steps.push({
        nodeId: current.id,
        nodeLabel: current.label,
        category: current.category,
        type: current.type,
        status: 'executed',
        detail: 'Flow ended cleanly'
      });
      break;
    } else {
      note = `Executed ${current.label}`;
      chatPreview.push({
        direction: 'system',
        sender: 'Engine',
        text: note,
        nodeId: current.id
      });
    }

    steps.push({
      nodeId: current.id,
      nodeLabel: current.label,
      category: current.category,
      type: current.type,
      status: 'executed',
      detail: note
    });

    const nextEdge = findNextEdge(edges, current, preferredHandle);
    current = nextEdge ? nodes.find((n) => n.id === nextEdge.target) : undefined;
  }

  if (current && guard >= MAX_EXECUTION_STEPS) {
    failedNodeId = current.id;
    const msg = `Infinite loop detected: simulation halted after ${MAX_EXECUTION_STEPS} steps at "${current.label}".`;
    steps.push({
      nodeId: current.id,
      nodeLabel: current.label,
      category: current.category,
      type: current.type,
      status: 'failed',
      detail: msg
    });
    chatPreview.push({
      direction: 'system',
      sender: 'Loop Guard',
      text: msg,
      nodeId: current.id
    });
  }

  return {
    steps,
    chatPreview,
    validation,
    executedNodeIds,
    failedNodeId,
    finalVariables: vars
  };
}
