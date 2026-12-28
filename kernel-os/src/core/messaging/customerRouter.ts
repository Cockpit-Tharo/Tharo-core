import { Router, Request, Response } from 'express';
import axios from 'axios';
import { z } from 'zod';
import mongoose from 'mongoose';
import { parse as csvParse } from 'csv-parse/sync';
import { stringify as csvStringify } from 'csv-stringify/sync';
import Customer from './Customer';
import CustomAttributeSchema from './CustomAttributeSchema';
import { buildBroadcastGroupCustomerQuery } from '../campaign/broadcastService';
import User from '../auth/User';
import Membership from '../auth/Membership';
import Message from './Message';
import CallRecord from '../../models/telephony/CallRecord';
import { requireAuth, requireRole } from '../auth/authMiddleware';
import { enforceTenantScope, extractTenantCandidates } from '../auth/enforceTenantScope';
import { broadcastRealtimeEvent } from '../events/pusherService';
import Tenant from '../tenant/Tenant';
import { generateAndStorePdfDocument } from '../../connectors/documents/pdfConnector';
import { sendWhatsAppSmartMessage, sendTypingIndicator } from './smartInterceptor';
import SavedInboxView from './SavedInboxView';
import UnmaskAuditLog from '../logging/UnmaskAuditLog';
import { recordCustomerPhoneUnmask } from '../logging/CustomerUnmaskAudit';
import { checkWhatsAppNumberExists } from './numberVerifier';
import { triggerWorkflowsForEvent } from '../automation/workflowEngine';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import { syncCustomerToDeveloperDatabase } from '../real_estate/developerClientSyncService';
import {
  syncCustomerToSalonClient,
  mergeSalonClientsForCustomerMerge,
  isSalonCustomerSyncTenant,
} from '../salon/salonCustomerSyncService';
import { getEffectiveSalonPolicy } from '../salon/salonPolicy';
import {
  buildCustomerOperationalAnalyticsMap,
  formatInrCurrency,
} from './customerAnalyticsEnricher';
import {
  buildVisibilityFilterForUser,
  canUserViewCustomer,
  createSystemTimelineEvent,
  resolvePodUserIds,
  applyCustomerPrivacyMask,
  isAdminRole,
  redactSensitiveText,
} from './leadRoutingService';
import ScheduledMessage from '../queue/ScheduledMessage';
import {
  generateMagicReplies,
  generateChatAiSummary,
  polishAgentDraft,
  PolishTone,
} from '../ai/aiCopilotService';

/**
 * Neutralizes Excel/Google Sheets CSV formula injection (=, +, -, @, tab, CR).
 */
function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function sanitizeCsvRecord<T extends Record<string, any>>(row: T): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(row)) {
    out[k] = typeof v === 'number' || typeof v === 'boolean' ? v : sanitizeCsvCell(v);
  }
  return out;
}

function isMaskedPhoneProbeQuery(rawSearch: string, user?: { role?: string; maskPhoneNumbers?: boolean } | null): boolean {
  if (!user || isAdminRole(user.role) || !user.maskPhoneNumbers) return false;
  const trimmed = rawSearch.trim();
  if (!trimmed) return false;
  const digitsCount = trimmed.replace(/\D/g, '').length;
  // Reject numeric/phone-pattern searches or regex metacharacter probes when phone masking is enabled
  if (digitsCount >= 2 && !/[a-zA-Z]/.test(trimmed)) return true;
  if (/[*+?^${}()|[\]\\]/.test(trimmed) && digitsCount >= 1) return true;
  return false;
}
import { CreditExhaustedError } from '../wallet/walletService';
import { dispatchOutboundWebhook } from '../webhook/outboundWebhookService';
import { getRedisClient } from '../resilience/redisClient';

interface PresenceEntry {
  userId: string;
  userName: string;
  state: 'viewing' | 'typing';
  expiresAt: number;
}
const fallbackPresenceMap = new Map<string, Map<string, PresenceEntry>>();

function getZonedDateParts(date: Date, timeZone: string): { year: number; month: number; day: number; hour: number; minute: number } {
  const safeTz = timeZone || 'Asia/Kolkata';
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: safeTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
    return {
      year: Number(parts.year),
      month: Number(parts.month),
      day: Number(parts.day),
      hour: Number(parts.hour) % 24,
      minute: Number(parts.minute),
    };
  } catch {
    return getZonedDateParts(date, 'Asia/Kolkata');
  }
}

function zonedDateTimeToUtc(
  year: number,
  month1Based: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): Date {
  const safeTz = timeZone || 'Asia/Kolkata';
  const targetWallUtc = Date.UTC(year, month1Based - 1, day, hour, minute, 0, 0);
  let guessMs = targetWallUtc;
  for (let i = 0; i < 2; i++) {
    const p = getZonedDateParts(new Date(guessMs), safeTz);
    const actualWallUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, 0, 0);
    const diff = targetWallUtc - actualWallUtc;
    if (diff === 0) break;
    guessMs += diff;
  }
  return new Date(guessMs);
}

function parseTimePhrase(clause: string): { hour: number; minute: number; matchedFragment?: string } | null {
  const merMatch = clause.match(/(?:\bat\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (merMatch) {
    let hour = Number(merMatch[1]);
    const minute = merMatch[2] ? Number(merMatch[2]) : 0;
    const mer = merMatch[3].toLowerCase();
    if (mer === 'pm' && hour < 12) hour += 12;
    if (mer === 'am' && hour === 12) hour = 0;
    return {
      hour: Math.min(23, Math.max(0, hour)),
      minute: Math.min(59, Math.max(0, minute)),
      matchedFragment: merMatch[0],
    };
  }

  const hhmmMatch = clause.match(/(?:\bat\s+)?(\d{1,2}):(\d{2})\b/);
  if (hhmmMatch) {
    return {
      hour: Math.min(23, Math.max(0, Number(hhmmMatch[1]))),
      minute: Math.min(59, Math.max(0, Number(hhmmMatch[2]))),
      matchedFragment: hhmmMatch[0],
    };
  }

  return null;
}

function parseReminderDirective(
  raw: string,
  timeZone: string = 'Asia/Kolkata'
): { scheduledAt: Date; reminderText: string } | null {
  const relMatch = raw.match(
    /@remind\s+(?:in\s+)?(\d+)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days)\b(.*)$/i
  );
  if (relMatch) {
    const qty = Math.max(1, Math.min(365, Number(relMatch[1]) || 1));
    const unit = relMatch[2].toLowerCase();
    const msPerUnit = unit.startsWith('m')
      ? 60 * 1000
      : unit.startsWith('h')
      ? 60 * 60 * 1000
      : 24 * 60 * 60 * 1000;
    return {
      scheduledAt: new Date(Date.now() + qty * msPerUnit),
      reminderText: String(relMatch[3] || '').trim() || 'Follow up on thread',
    };
  }

  const remindClauseMatch = raw.match(/@remind\s+(.+)$/i);
  if (!remindClauseMatch) return null;
  const clause = remindClauseMatch[1].trim();
  const safeTz = timeZone || 'Asia/Kolkata';

  // ISO date anywhere inside @remind clause (e.g. @remind 2026-12-20 14:30 ... or @remind Call on 2026-12-20 at 6 pm)
  const isoDateMatch = clause.match(/\b(\d{4})-(\d{2})-(\d{2})\b(?:[T\s]+(\d{1,2}):(\d{2}))?/);
  if (isoDateMatch) {
    const year = Number(isoDateMatch[1]);
    const month = Number(isoDateMatch[2]);
    const day = Number(isoDateMatch[3]);
    let hour = 10;
    let minute = 0;
    let cleaned = clause.replace(isoDateMatch[0], ' ');
    if (isoDateMatch[4] !== undefined) {
      hour = Math.min(23, Math.max(0, Number(isoDateMatch[4])));
      minute = Math.min(59, Math.max(0, Number(isoDateMatch[5] ?? 0)));
    } else {
      const timeHit = parseTimePhrase(cleaned);
      if (timeHit) {
        hour = timeHit.hour;
        minute = timeHit.minute;
        if (timeHit.matchedFragment) {
          cleaned = cleaned.replace(timeHit.matchedFragment, ' ');
        }
      }
    }
    const scheduledAt = zonedDateTimeToUtc(year, month, day, hour, minute, safeTz);
    if (!Number.isNaN(scheduledAt.getTime())) {
      const reminderText = cleaned.replace(/\s+/g, ' ').replace(/^[\s,:-]+|[\s,:-]+$/g, '').trim() || 'Scheduled reminder';
      return { scheduledAt, reminderText };
    }
  }

  // `tomorrow` anywhere inside @remind clause (e.g. "@remind Call Yash at 6 pm tomorrow")
  const tomorrowWordMatch = clause.match(/\btomorrow\b/i);
  if (tomorrowWordMatch) {
    const nowParts = getZonedDateParts(new Date(), safeTz);
    const tomorrowCal = new Date(Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day + 1));
    const tYear = tomorrowCal.getUTCFullYear();
    const tMonth = tomorrowCal.getUTCMonth() + 1;
    const tDay = tomorrowCal.getUTCDate();

    let cleaned = clause.replace(/\btomorrow\b/i, ' ');
    const timeHit = parseTimePhrase(cleaned);
    const hour = timeHit ? timeHit.hour : 10;
    const minute = timeHit ? timeHit.minute : 0;
    if (timeHit?.matchedFragment) {
      cleaned = cleaned.replace(timeHit.matchedFragment, ' ');
    }
    const scheduledAt = zonedDateTimeToUtc(tYear, tMonth, tDay, hour, minute, safeTz);
    const reminderText = cleaned.replace(/\s+/g, ' ').replace(/^[\s,:-]+|[\s,:-]+$/g, '').trim() || 'Follow up tomorrow';
    return { scheduledAt, reminderText };
  }

  return null;
}

const router = Router();

// All customer routes require authentication and zero-trust tenant scoping
router.use(requireAuth);
router.use(enforceTenantScope);

// Helper: Resolve effective tenant ID for the request
async function getTenantId(req: Request, res?: Response): Promise<string | null> {
  const candidates = extractTenantCandidates(req);

  // Strictly enforce req.user.tenantId for all non-superadmin users
  if (req.user && req.user.role !== 'SUPER_ADMIN') {
    if (!req.user.tenantId) {
      const responseObj = res || (req as any).res;
      if (responseObj && !responseObj.headersSent) {
        responseObj.status(403).json({
          error: 'Access denied: You cannot access or modify resources belonging to another tenant.',
          code: 'TENANT_ACCESS_DENIED'
        });
      }
      return null;
    }

    const hasConflict = candidates.some(id => id !== req.user!.tenantId);
    if (hasConflict) {
      const responseObj = res || (req as any).res;
      if (responseObj && !responseObj.headersSent) {
        responseObj.status(403).json({
          error: 'Access denied: You cannot access or modify resources belonging to another tenant.',
          code: 'TENANT_ACCESS_DENIED'
        });
      }
      return null;
    }
    return req.user.tenantId;
  }

  // Super-admin resolution
  if (candidates.length > 0) return candidates[0];
  if (req.user?.tenantId) return req.user.tenantId;

  if (req.user?.role === 'SUPER_ADMIN') {
    const defaultTenant = await Tenant.findOne({ slug: 'tharo-demo' }) || await Tenant.findOne({});
    if (defaultTenant) return defaultTenant._id.toString();
  }
  return null;
}

// ── Validation Schemas ──────────────────────────────────────────────────────
const UpdateCustomerSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  phone: z.string().min(5).max(25).optional(),
  email: z
    .string()
    .refine(
      (val) => val === '' || val.includes('***') || z.string().email().safeParse(val).success,
      { message: 'Please provide a valid email address.' }
    )
    .optional(),
  tags: z.array(z.string()).optional(),
  chatStatus: z.enum(['open', 'awaiting_reply', 'resolved', 'expired']).optional(),
  leadStage: z.string().optional(),
  chatQueue: z.string().optional(),
  customFields: z.record(z.any()).optional(),
  optOut: z.boolean().optional()
});

const AssignAgentSchema = z.object({
  agentId: z.string().nullable(), // Null means unassign
  chatQueue: z.string().trim().min(1).max(60).optional()
});

const CollaboratorsSchema = z.object({
  collaboratorIds: z.array(z.string().min(1)).max(50)
});

const BulkAssignSchema = z.object({
  customerIds: z.array(z.string().min(1)).min(1).max(1000),
  agentId: z.string().nullable()
});

const BulkTagsSchema = z.object({
  customerIds: z.array(z.string().min(1)).min(1).max(1000),
  action: z.enum(['add', 'remove']),
  tags: z.union([z.array(z.string()), z.string()])
});

const BulkActionSchema = z.object({
  customerIds: z.array(z.string().min(1)).min(1).max(1000),
  action: z.enum(['set_status', 'set_opt_out', 'snooze', 'delete']),
  chatStatus: z.enum(['open', 'awaiting_reply', 'resolved', 'expired']).optional(),
  optOut: z.boolean().optional(),
  snoozedUntil: z.string().nullable().optional(),
  minutes: z.number().int().min(1).max(43200).optional(),
  reason: z.string().max(160).optional(),
});

const CreateCustomerSchema = z.object({
  name: z
    .string({ required_error: 'Contact name is required.' })
    .trim()
    .min(1, 'Contact name is required.')
    .max(100, 'Contact name must be 100 characters or fewer.'),
  phone: z
    .string({ required_error: 'Phone number is required.' })
    .trim()
    .min(5, 'Phone number must be at least 5 characters.')
    .max(25, 'Phone number must be 25 characters or fewer.'),
  email: z.string().trim().email('Please provide a valid email address.').optional().or(z.literal('')),
  tags: z.union([z.array(z.string()), z.string()]).optional(),
  verifyWhatsApp: z.boolean().optional()
});

const VALID_CUSTOMER_VERTICALS = ['salon', 'dental', 'developer_os', 'broker_os', 'real_estate'] as const;
type CustomerVertical = (typeof VALID_CUSTOMER_VERTICALS)[number];

function normalizeCustomerVertical(raw: unknown): CustomerVertical | undefined {
  if (typeof raw !== 'string') return undefined;
  const v = raw.trim().toLowerCase();
  if ((VALID_CUSTOMER_VERTICALS as readonly string[]).includes(v)) {
    return v as CustomerVertical;
  }
  return undefined;
}

function formatZodCustomerError(error: z.ZodError, fallback: string) {
  const fieldErrors = error.flatten().fieldErrors;
  const messages: string[] = [];
  for (const issue of error.issues || []) {
    const field = issue.path.join('.');
    if (issue.message === 'Required' && field) {
      messages.push(`${field} is required.`);
    } else if (issue.message) {
      messages.push(issue.message);
    }
  }
  const uniqueMessages = Array.from(new Set(messages));
  return {
    error: uniqueMessages.length > 0 ? uniqueMessages.join(' ') : fallback,
    fieldErrors
  };
}

function normalizeTagName(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/^-+|-+$/g, '');
}

function normalizeTagsList(input: unknown): string[] {
  const parts = Array.isArray(input)
    ? input.map(v => String(v))
    : typeof input === 'string'
    ? input.split(/[;,]/)
    : [];
  return Array.from(new Set(parts.map(normalizeTagName).filter(Boolean)));
}

function normalizeE164Phone(raw: string): string {
  let phone = raw.toString().trim().replace(/[^0-9+]/g, '');
  if (!phone) return '';
  if (!phone.startsWith('+')) {
    phone = phone.length === 10 ? `+91${phone}` : `+${phone}`;
  }
  return phone;
}

const RESERVED_CUSTOM_FIELD_KEYS = new Set([
  'vertical',
  'recordtype',
  'tenantid',
  'leadid',
  '_id',
  '__proto__',
  'constructor',
  'prototype',
]);

function extractSanitizedImportCustomFields(raw: unknown): Record<string, string | number | boolean> {
  let sourceObj: Record<string, any> | null = null;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    sourceObj = raw as Record<string, any>;
  } else if (typeof raw === 'string' && raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        sourceObj = parsed as Record<string, any>;
      }
    } catch {
      sourceObj = null;
    }
  }
  if (!sourceObj) return {};

  const sanitized: Record<string, string | number | boolean> = {};
  for (const [rawKey, rawVal] of Object.entries(sourceObj)) {
    const key = rawKey.trim();
    if (!key || key.startsWith('$') || key.includes('.')) continue;
    if (RESERVED_CUSTOM_FIELD_KEYS.has(key.toLowerCase())) continue;
    if (typeof rawVal === 'string') {
      const trimmed = rawVal.trim();
      if (trimmed.length > 0) sanitized[key] = trimmed;
    } else if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
      sanitized[key] = rawVal;
    } else if (typeof rawVal === 'boolean') {
      sanitized[key] = rawVal;
    }
  }
  return sanitized;
}

function parseFilterDate(raw: unknown, endOfDay = false): Date | null {
  if (!raw) return null;
  const str = String(raw).trim();
  if (!str) return null;
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return null;
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(str)) {
    parsed.setUTCHours(23, 59, 59, 999);
  }
  return parsed;
}

function buildChannelPhoneFilterClause(
  channelsList: any[],
  requestedChannelKey: string
): Record<string, any> | null {
  const cleanKey = requestedChannelKey.trim();
  if (!cleanKey || cleanKey === 'all') return null;
  const matchedChannel = channelsList.find(
    (ch: any) => ch.phoneNumberId === cleanKey || ch.channelId === cleanKey
  );
  if (!matchedChannel) {
    return { lastChannelPhoneNumberId: cleanKey };
  }

  const channelOr: any[] = [];
  if (matchedChannel.phoneNumberId) {
    channelOr.push({ lastChannelPhoneNumberId: matchedChannel.phoneNumberId });
  }
  if (matchedChannel.channelId && matchedChannel.channelId !== matchedChannel.phoneNumberId) {
    channelOr.push({ lastChannelPhoneNumberId: matchedChannel.channelId });
  }
  const unsetPhoneFilter = {
    $or: [
      { lastChannelPhoneNumberId: { $exists: false } },
      { lastChannelPhoneNumberId: null },
      { lastChannelPhoneNumberId: '' },
    ],
  };
  if (matchedChannel.branchId) {
    channelOr.push({
      $and: [unsetPhoneFilter, { 'customFields.branchId': matchedChannel.branchId }],
    });
  }
  if (matchedChannel.isDefault) {
    const otherBranchIds = channelsList
      .filter((ch: any) => ch.branchId && ch.channelId !== matchedChannel.channelId)
      .map((ch: any) => String(ch.branchId));
    channelOr.push({
      $and: [
        unsetPhoneFilter,
        {
          $or: [
            { 'customFields.branchId': { $exists: false } },
            { 'customFields.branchId': null },
            { 'customFields.branchId': '' },
            ...(otherBranchIds.length > 0
              ? [{ 'customFields.branchId': { $nin: otherBranchIds } }]
              : []),
          ],
        },
      ],
    });
  }
  return channelOr.length > 0 ? { $or: channelOr } : { lastChannelPhoneNumberId: cleanKey };
}

async function resolveVisibilityContext(req: Request, tenantId: string) {
  const [tenant, dbUser, membership] = await Promise.all([
    Tenant.findById(tenantId).select('channels settings').lean(),
    req.user?.userId
      ? User.findById(req.user.userId)
          .select('_id name role assignedChannelId chatVisibilityOverride assignedQueues managerId maskPhoneNumbers maskPiiFields canExportCsv')
          .lean()
      : Promise.resolve(null),
    req.user?.userId
      ? Membership.findOne({ userId: req.user.userId, tenantId, status: 'active' })
          .select('role assignedChannelIds')
          .lean()
      : Promise.resolve(null),
  ]);
  const enrichedUser = dbUser
    ? {
        ...dbUser,
        role: (req.user?.role || dbUser.role) as any,
        membershipRole: (membership as any)?.role || null,
        assignedChannelIds: Array.isArray((membership as any)?.assignedChannelIds)
          ? (membership as any).assignedChannelIds
          : [],
      }
    : null;
  const podUserIds = await resolvePodUserIds(enrichedUser as any, tenantId);
  return { tenant, user: enrichedUser, podUserIds };
}

async function applyAgentQueueScope(req: Request, query: Record<string, any>, rawQueue?: unknown) {
  if (req.user?.role === 'AGENT' && req.user.assignedQueues === undefined) {
    const dbUser = await User.findById(req.user.userId).select('assignedQueues').lean();
    if (dbUser?.assignedQueues) {
      req.user.assignedQueues = dbUser.assignedQueues;
    }
  }

  if (req.user?.role === 'AGENT' && req.user.assignedQueues && req.user.assignedQueues.length > 0) {
    const allowedQueues = req.user.assignedQueues;
    if (rawQueue && rawQueue !== 'all') {
      const requested = Array.isArray(rawQueue) ? rawQueue.map(String) : [String(rawQueue)];
      const matched = requested.filter(q => allowedQueues.includes(q));
      if (matched.length === 1 && matched[0] === 'urgent') {
        query.$and = [
          ...(Array.isArray(query.$and) ? query.$and : []),
          { $or: [{ chatQueue: 'urgent' }, { 'cxRisk.flagged': true }] },
        ];
      } else if (matched.length === 1) {
        query.chatQueue = matched[0];
      } else {
        query.chatQueue = { $in: matched };
      }
    } else {
      query.chatQueue = { $in: allowedQueues };
    }
  } else if (rawQueue && rawQueue !== 'all') {
    if (rawQueue === 'urgent') {
      query.$and = [
        ...(Array.isArray(query.$and) ? query.$and : []),
        { $or: [{ chatQueue: 'urgent' }, { 'cxRisk.flagged': true }] },
      ];
    } else {
      query.chatQueue = Array.isArray(rawQueue) ? { $in: rawQueue.map(String) } : rawQueue;
    }
  }
}

async function applyVerticalCustomerFilter(req: Request, query: Record<string, any>) {
  const rawVert = req.query.vertical ?? req.headers['x-active-vertical'];
  if (typeof rawVert !== 'string' || !rawVert.trim() || rawVert.trim() === 'all') return;
  const v = rawVert.trim().toLowerCase();
  if (v === 'developer_os' || v === 'broker_os') {
    query['customFields.vertical'] = v;
  } else if (v === 'salon' || v === 'dental') {
    query.$and = [
      ...(Array.isArray(query.$and) ? query.$and : []),
      {
        $or: [
          { 'customFields.vertical': v },
          { 'customFields.vertical': { $exists: false } },
          { 'customFields.vertical': null },
        ],
      },
    ];
  }
}

async function listTenantTagCounts(tenantObjectId: mongoose.Types.ObjectId, vertical?: string) {
  const matchStage: Record<string, any> = { tenantId: tenantObjectId, isDeleted: { $ne: true } };
  if (vertical === 'developer_os' || vertical === 'broker_os') {
    matchStage['customFields.vertical'] = vertical;
  } else if (vertical === 'salon' || vertical === 'dental') {
    matchStage.$or = [
      { 'customFields.vertical': vertical },
      { 'customFields.vertical': { $exists: false } },
      { 'customFields.vertical': null },
    ];
  }
  const tagsAgg = await Customer.aggregate([
    { $match: matchStage },
    { $unwind: '$tags' },
    { $group: { _id: '$tags', count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } }
  ]);
  return tagsAgg.map(t => ({ name: t._id, count: t.count }));
}

// ── 1. GET /api/customers :  List with Pagination & Filters ───────────────────
router.get('/', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 100, 200);
    const skip = (page - 1) * limit;

    const query: any = { 
      tenantId: new mongoose.Types.ObjectId(tenantId), 
      isDeleted: { $ne: true } 
    };

    if (req.query.chatStatus) query.chatStatus = req.query.chatStatus;
    if (req.query.leadStage) query.leadStage = req.query.leadStage;
    if (req.query.assignedTo) {
      if (req.query.assignedTo === 'unassigned') {
        query.$and = [
          ...(Array.isArray(query.$and) ? query.$and : []),
          { $or: [{ assignedTo: { $exists: false } }, { assignedTo: null }] }
        ];
      } else if (req.query.assignedTo === 'me') {
        if (req.user?.userId && mongoose.Types.ObjectId.isValid(req.user.userId)) {
          query.assignedTo = new mongoose.Types.ObjectId(req.user.userId);
        }
      } else if (mongoose.Types.ObjectId.isValid(String(req.query.assignedTo))) {
        query.assignedTo = new mongoose.Types.ObjectId(req.query.assignedTo as string);
      }
    }
    if (req.query.collaborator && req.query.collaborator !== 'all') {
      const targetCollab =
        req.query.collaborator === 'me' ? req.user?.userId : String(req.query.collaborator);
      if (targetCollab && mongoose.Types.ObjectId.isValid(targetCollab)) {
        query.collaborators = new mongoose.Types.ObjectId(targetCollab);
      }
    }
    const requestedChannelKey =
      typeof req.query.channelPhoneNumberId === 'string' &&
      req.query.channelPhoneNumberId.trim() &&
      req.query.channelPhoneNumberId !== 'all'
        ? req.query.channelPhoneNumberId.trim()
        : '';
    if (req.query.slaBreached === 'true') {
      query.slaBreached = true;
    }
    if (req.query.needsReply === 'true') {
      query.needsReply = true;
      query.optOut = { $ne: true };
      if (!query.chatStatus) {
        query.chatStatus = { $nin: ['resolved', 'closed'] };
      }
    }
    if (req.query.unreadOnly === 'true') {
      const unreadOr: any[] = [{ needsReply: true }];
      if (req.user?.userId && mongoose.Types.ObjectId.isValid(req.user.userId)) {
        unreadOr.push({ manualUnreadBy: new mongoose.Types.ObjectId(req.user.userId) });
      }
      query.$and = [...(Array.isArray(query.$and) ? query.$and : []), { $or: unreadOr }];
    }
    if (req.query.snoozedOnly === 'true') {
      query.snoozedUntil = { $gt: new Date() };
    }
    if (req.query.cxFlagged === 'true') {
      query['cxRisk.flagged'] = true;
    }
    if (
      typeof req.query.sourceChannel === 'string' &&
      req.query.sourceChannel.trim() &&
      req.query.sourceChannel !== 'all'
    ) {
      query.sourceChannel = req.query.sourceChannel.trim();
    }
    if (req.query.tag && req.query.tag !== 'all') {
      query.tags = req.query.tag;
    }

    await applyVerticalCustomerFilter(req, query);
    await applyAgentQueueScope(req, query, req.query.chatQueue);
    const visCtx = await resolveVisibilityContext(req, tenantId);
    const channelScopeClause = buildChannelPhoneFilterClause(
      Array.isArray(visCtx.tenant?.channels) ? visCtx.tenant!.channels : [],
      requestedChannelKey
    );
    if (channelScopeClause) {
      query.$and = [...(Array.isArray(query.$and) ? query.$and : []), channelScopeClause];
    }
    const visFilter = buildVisibilityFilterForUser({
      user: visCtx.user,
      tenant: visCtx.tenant,
      podUserIds: visCtx.podUserIds,
    });
    if (Object.keys(visFilter).length > 0) {
      query.$and = [...(Array.isArray(query.$and) ? query.$and : []), visFilter];
    }

    const tenantObjId = new mongoose.Types.ObjectId(tenantId);

    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const trimmedSearch = req.query.search.trim();
      if (isMaskedPhoneProbeQuery(trimmedSearch, visCtx.user)) {
        return res.status(403).json({
          error: 'Partial or regex phone number search is disabled while phone masking is active.',
          code: 'PHONE_SEARCH_MASKED',
        });
      }
      const searchRegex = new RegExp(escapeRegex(trimmedSearch), 'i');
      const allowPhoneSearch = !visCtx.user?.maskPhoneNumbers || isAdminRole(visCtx.user?.role);
      const searchOr: any[] = allowPhoneSearch
        ? [{ name: searchRegex }, { phone: searchRegex }, { bsuid: searchRegex }, { whatsappUsername: searchRegex }]
        : [{ name: searchRegex }, { bsuid: searchRegex }, { whatsappUsername: searchRegex }];
      if (req.query.searchMessages === 'true') {
        const msgCustomerAgg = await Message.aggregate([
          {
            $match: {
              tenantId: tenantObjId,
              isDeleted: { $ne: true },
              content: searchRegex,
            },
          },
          { $sort: { createdAt: -1 } },
          { $limit: 500 },
          { $group: { _id: '$customerId' } },
          { $limit: 200 },
        ]);
        const msgCustomerIds = msgCustomerAgg.map((m: any) => m._id).filter(Boolean);
        if (msgCustomerIds.length > 0) {
          searchOr.push({ _id: { $in: msgCustomerIds } });
        }
      }
      query.$and = [
        ...(Array.isArray(query.$and) ? query.$and : []),
        { $or: searchOr },
      ];
    }

    const [customers, total] = await Promise.all([
      Customer.find(query)
        .sort({ lastInteraction: -1 })
        .skip(skip)
        .limit(limit)
        .populate('assignedTo', 'name email isOnline presenceStatus avatarBadge assignedChannelId')
        .populate('collaborators', 'name email isOnline presenceStatus avatarBadge')
        .lean(),
      Customer.countDocuments(query)
    ]);

    // Attach last message preview and bounded trailing inbound unreadCount for each customer
    const customerIds = customers.map((c: any) => c._id);
    const [lastMessages, lastOutboundRows] = customerIds.length
      ? await Promise.all([
          Message.aggregate([
            {
              $match: {
                customerId: { $in: customerIds },
                tenantId: tenantObjId,
                isDeleted: { $ne: true },
                isInternalNote: { $ne: true },
              },
            },
            { $sort: { createdAt: -1 } },
            {
              $group: {
                _id: '$customerId',
                content: { $first: '$content' },
                direction: { $first: '$direction' },
                createdAt: { $first: '$createdAt' },
                isInternalNote: { $first: '$isInternalNote' },
              },
            },
          ]),
          Message.aggregate([
            {
              $match: {
                customerId: { $in: customerIds },
                tenantId: tenantObjId,
                direction: 'outbound',
                isDeleted: { $ne: true },
                isInternalNote: { $ne: true },
              },
            },
            {
              $group: {
                _id: '$customerId',
                lastOutboundAt: { $max: '$createdAt' },
              },
            },
          ]),
        ])
      : [[], []];

    const shouldMaskTextPii = Boolean(
      visCtx.user && !isAdminRole(visCtx.user.role) && visCtx.user.maskPiiFields
    );
    const lastMsgMap: Record<string, { content: string; direction: string; createdAt: string; piiRedacted?: boolean }> = {};
    for (const lm of lastMessages) {
      const rawContent = lm.content;
      const redacted =
        shouldMaskTextPii && typeof rawContent === 'string'
          ? redactSensitiveText(rawContent)
          : null;
      lastMsgMap[lm._id.toString()] = {
        content: redacted ? redacted.redacted : rawContent,
        direction: lm.direction,
        createdAt: lm.createdAt,
        ...(redacted && redacted.maskedCount > 0 ? { piiRedacted: true } : {}),
      };
    }

    const lastOutboundMap = new Map<string, Date>();
    for (const row of lastOutboundRows as any[]) {
      if (row._id && row.lastOutboundAt) {
        lastOutboundMap.set(String(row._id), new Date(row.lastOutboundAt));
      }
    }

    const unreadCountMap: Record<string, number> = {};
    if (customerIds.length > 0) {
      const unreadMatchConditions = customerIds.map((cid: any) => {
        const lastOut = lastOutboundMap.get(String(cid));
        return lastOut
          ? { customerId: cid, createdAt: { $gt: lastOut } }
          : { customerId: cid };
      });
      const unreadAgg = await Message.aggregate([
        {
          $match: {
            tenantId: tenantObjId,
            direction: 'inbound',
            isDeleted: { $ne: true },
            isInternalNote: { $ne: true },
            $or: unreadMatchConditions,
          },
        },
        {
          $group: {
            _id: '$customerId',
            unreadCount: { $sum: 1 },
          },
        },
      ]);
      for (const row of unreadAgg) {
        unreadCountMap[String(row._id)] = Number(row.unreadCount || 0);
      }
    }

    const currentUserIdStr = req.user?.userId ? String(req.user.userId) : '';
    const enriched = customers.map((c: any) =>
      applyCustomerPrivacyMask(
        {
          ...c,
          unreadCount: unreadCountMap[c._id.toString()] || 0,
          isPinned: Boolean(
            currentUserIdStr &&
              Array.isArray(c.pinnedBy) &&
              c.pinnedBy.some((uid: any) => String(uid) === currentUserIdStr)
          ),
          isManualUnread: Boolean(
            currentUserIdStr &&
              Array.isArray(c.manualUnreadBy) &&
              c.manualUnreadBy.some((uid: any) => String(uid) === currentUserIdStr)
          ),
          lastMessagePreview: lastMsgMap[c._id.toString()] || null,
        },
        visCtx.user
      )
    );

    return res.status(200).json({ customers: enriched, total, page, limit });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 1a. POST /api/customers : Create Single Contact ──────────────────────────
router.post('/', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot add contacts.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const parse = CreateCustomerSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json(
      formatZodCustomerError(parse.error, 'Valid name and phone number are required.')
    );
  }

  const phone = normalizeE164Phone(parse.data.phone);
  if (!phone || phone.length < 8) {
    return res.status(400).json({ error: 'Please provide a valid phone number with country code.' });
  }

  const cleanTags = normalizeTagsList(parse.data.tags);

  try {
    if (parse.data.verifyWhatsApp) {
      const tenant = await Tenant.findById(tenantId);
      const channel = tenant?.channels?.[0];
      if (!channel) {
        return res.status(400).json({ error: 'No active WhatsApp channel configured to verify number.' });
      }
      const verification = await checkWhatsAppNumberExists(phone, channel);
      if (!verification.isOnWhatsApp) {
        return res.status(400).json({
          error: verification.error || `Number ${phone} is not registered on WhatsApp.`
        });
      }
    }

    const activeVertical = normalizeCustomerVertical(
      req.headers['x-active-vertical'] ?? req.body?.vertical ?? req.query?.vertical
    );
    const isReClientsOs = activeVertical === 'developer_os' || activeVertical === 'broker_os';
    const isSalonOs = await isSalonCustomerSyncTenant(tenantId, activeVertical);
    const activeBranchId =
      typeof req.headers['x-branch-id'] === 'string' && req.headers['x-branch-id'].trim()
        ? req.headers['x-branch-id'].trim()
        : 'main';
    const reClientsVert: 'developer_os' | 'broker_os' =
      activeVertical === 'broker_os' ? 'broker_os' : 'developer_os';

    const existing = await Customer.findOne({ tenantId, phone });
    if (existing) {
      if (existing.isDeleted) {
        existing.isDeleted = false;
        existing.deletedAt = undefined;
        existing.name = parse.data.name.trim();
        if (parse.data.email) existing.email = parse.data.email;
        existing.tags = Array.from(new Set([...(existing.tags || []), ...cleanTags]));
        if (activeVertical) {
          if (!existing.customFields) existing.customFields = new Map();
          existing.customFields.set('vertical', activeVertical);
        }
        await existing.save();
        if (isReClientsOs) {
          await syncCustomerToDeveloperDatabase(existing, {
            batchName: 'Contacts Sync',
            vertical: reClientsVert
          }).catch(() => null);
          await broadcastRealtimeEvent(tenantId, 'clients:updated', { action: 'contact_restored' });
        } else if (isSalonOs) {
          await syncCustomerToSalonClient(existing, { branchId: activeBranchId }).catch(() => null);
        }
        await broadcastRealtimeEvent(tenantId, 'customer:updated', { customerId: existing._id, customer: existing });
        return res.status(200).json({ message: 'Contact restored.', customer: existing });
      }
      return res.status(409).json({ error: `A contact with ${phone} already exists.` });
    }

    const initialCustomFields = new Map<string, any>();
    if (activeVertical) {
      initialCustomFields.set('vertical', activeVertical);
    }
    if (isReClientsOs) {
      initialCustomFields.set('recordType', 'database');
    }

    const customer = await Customer.create({
      tenantId,
      name: parse.data.name.trim(),
      phone,
      email: parse.data.email || undefined,
      tags: cleanTags,
      chatStatus: 'open',
      leadStage: 'new_lead',
      lastInteraction: new Date(),
      ...(initialCustomFields.size > 0 ? { customFields: initialCustomFields } : {})
    });

    if (isReClientsOs) {
      await syncCustomerToDeveloperDatabase(customer, {
        batchName: 'Contacts Sync',
        vertical: reClientsVert
      }).catch(() => null);
      await broadcastRealtimeEvent(tenantId, 'clients:updated', { action: 'contact_created' });
    } else if (isSalonOs) {
      await syncCustomerToSalonClient(customer, { branchId: activeBranchId }).catch(() => null);
    }

    await broadcastRealtimeEvent(tenantId, 'customer:updated', { customerId: customer._id, customer });
    triggerWorkflowsForEvent(tenantId, 'new_contact_created', customer, {
      sourceChannel: 'manual',
    }).catch((err) => console.error('[Workflow Engine new_contact_created Error]:', err.message));
    return res.status(201).json({ message: 'Contact created.', customer });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 1b. GET /api/customers/tags : List Distinct Labels for Active Tenant ──────
router.get('/tags', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const rawVert = (req.query.vertical ?? req.headers['x-active-vertical']) as string | undefined;
    const vertical = rawVert ? rawVert.trim().toLowerCase() : undefined;
    const tags = await listTenantTagCounts(new mongoose.Types.ObjectId(tenantId), vertical);
    return res.status(200).json({ tags });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 1b2. GET /api/customers/summary : Real Totals for Workspace Telemetry ───
router.get('/summary', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const baseQuery: Record<string, any> = {
      tenantId: new mongoose.Types.ObjectId(tenantId),
      isDeleted: { $ne: true }
    };
    await applyVerticalCustomerFilter(req, baseQuery);
    await applyAgentQueueScope(req, baseQuery);
    const visCtx = await resolveVisibilityContext(req, tenantId);
    const visFilter = buildVisibilityFilterForUser({
      user: visCtx.user,
      tenant: visCtx.tenant,
      podUserIds: visCtx.podUserIds,
    });
    if (Object.keys(visFilter).length > 0) {
      baseQuery.$and = [...(Array.isArray(baseQuery.$and) ? baseQuery.$and : []), visFilter];
    }

    const [facetResult] = await Customer.aggregate([
      { $match: baseQuery },
      {
        $facet: {
          total: [{ $count: 'count' }],
          optedOut: [{ $match: { optOut: true } }, { $count: 'count' }],
          tagged: [
            { $match: { optOut: { $ne: true }, 'tags.0': { $exists: true } } },
            { $count: 'count' }
          ],
          unlabeled: [
            {
              $match: {
                optOut: { $ne: true },
                $or: [{ tags: { $exists: false } }, { tags: { $size: 0 } }]
              }
            },
            { $count: 'count' }
          ],
          awaiting: [
            {
              $match: {
                optOut: { $ne: true },
                $or: [{ slaBreached: true }, { chatStatus: 'awaiting_reply' }]
              }
            },
            { $count: 'count' }
          ],
          slaBreached: [{ $match: { optOut: { $ne: true }, slaBreached: true } }, { $count: 'count' }]
        }
      }
    ]);

    const readCount = (arr: Array<{ count?: number }> | undefined) =>
      Array.isArray(arr) && arr[0]?.count ? Number(arr[0].count) : 0;

    return res.status(200).json({
      success: true,
      summary: {
        total: readCount(facetResult?.total),
        optedOut: readCount(facetResult?.optedOut),
        tagged: readCount(facetResult?.tagged),
        unlabeled: readCount(facetResult?.unlabeled),
        awaiting: readCount(facetResult?.awaiting),
        slaBreached: readCount(facetResult?.slaBreached)
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 1c. POST /api/customers/bulk-tags : Bulk Add / Remove Labels ──────────────
router.post('/bulk-tags', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot modify labels.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const parse = BulkTagsSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: 'Provide at least one contact and valid tag list.' });
  }

  const cleanTags = normalizeTagsList(parse.data.tags);
  if (cleanTags.length === 0) {
    return res.status(400).json({ error: 'Provide at least one valid label.' });
  }

  try {
    const validIds = parse.data.customerIds
      .filter(id => mongoose.Types.ObjectId.isValid(id))
      .map(id => new mongoose.Types.ObjectId(id));

    if (validIds.length === 0) {
      return res.status(400).json({ error: 'No valid contact IDs provided.' });
    }

    const query: any = {
      _id: { $in: validIds },
      tenantId: new mongoose.Types.ObjectId(tenantId),
      isDeleted: { $ne: true }
    };
    await applyAgentQueueScope(req, query);
    const visCtx = await resolveVisibilityContext(req, tenantId);
    const visFilter = buildVisibilityFilterForUser({
      user: visCtx.user,
      tenant: visCtx.tenant,
      podUserIds: visCtx.podUserIds,
    });
    if (Object.keys(visFilter).length > 0) {
      query.$and = [...(Array.isArray(query.$and) ? query.$and : []), visFilter];
    }

    const prevDocs = await Customer.find(query).select('_id name phone tags').lean();
    const prevTagsById = new Map<string, Set<string>>();
    for (const d of prevDocs) {
      prevTagsById.set(d._id.toString(), new Set(Array.isArray(d.tags) ? d.tags : []));
    }

    const update =
      parse.data.action === 'add'
        ? { $addToSet: { tags: { $each: cleanTags } } }
        : { $pullAll: { tags: cleanTags } };

    const result = await Customer.updateMany(query, update);

    for (const prevDoc of prevDocs) {
      const prevSet = prevTagsById.get(prevDoc._id.toString()) || new Set<string>();
      if (parse.data.action === 'add') {
        const addedTags = cleanTags.filter((t) => !prevSet.has(t));
        if (addedTags.length > 0) {
          void dispatchOutboundWebhook(tenantId, 'ADD_TAG', {
            customerId: prevDoc._id.toString(),
            customerName: prevDoc.name,
            phone: prevDoc.phone,
            tag: addedTags[0],
            addedTags,
            tags: Array.from(new Set([...Array.from(prevSet), ...addedTags])),
            bulk: true,
          }).catch(() => {});
        }
      } else {
        const removedTags = cleanTags.filter((t) => prevSet.has(t));
        if (removedTags.length > 0) {
          void dispatchOutboundWebhook(tenantId, 'REMOVE_TAG', {
            customerId: prevDoc._id.toString(),
            customerName: prevDoc.name,
            phone: prevDoc.phone,
            tag: removedTags[0],
            removedTags,
            tags: Array.from(prevSet).filter((t) => !removedTags.includes(t)),
            bulk: true,
          }).catch(() => {});
        }
      }
    }

    // Reflect bulk tag edits from Contacts back into Developer OS Universal Database
    Customer.find(query)
      .then(async (docs) => {
        for (const doc of docs) {
          const linkedLeadId = doc.customFields?.get('leadId');
          if (linkedLeadId && typeof linkedLeadId === 'string' && mongoose.Types.ObjectId.isValid(linkedLeadId)) {
            await RealEstateLead.updateOne(
              { _id: linkedLeadId, tenantId },
              { $set: { segments: Array.from(new Set(doc.tags || [])).slice(0, 20) } }
            ).catch(() => {});
          }
          if (parse.data.action === 'add') {
            triggerWorkflowsForEvent(tenantId, 'tag_added', doc, { addedTags: cleanTags }).catch((err) =>
              console.warn('[Workflow bulk tag_added error]', err.message)
            );
          }
        }
      })
      .catch(() => {});

    await broadcastRealtimeEvent(tenantId, 'customer:updated', { bulk: true });
    await broadcastRealtimeEvent(tenantId, 'clients:updated', { action: 'contact_bulk_tags' });

    return res.status(200).json({
      message: `${parse.data.action === 'add' ? 'Applied' : 'Removed'} labels on ${result.modifiedCount} contact(s).`,
      matchedCount: result.matchedCount,
      updatedCount: result.modifiedCount,
      tags: cleanTags
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 1c2. POST /api/customers/bulk-assign : Bulk Lead Owner Assignment ──────────
router.post('/bulk-assign', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot assign contacts.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const parse = BulkAssignSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  try {
    const validIds = parse.data.customerIds
      .filter(id => mongoose.Types.ObjectId.isValid(id))
      .map(id => new mongoose.Types.ObjectId(id));

    if (validIds.length === 0) {
      return res.status(400).json({ error: 'No valid contact IDs provided.' });
    }

    let agent: any = null;
    if (parse.data.agentId) {
      if (!mongoose.Types.ObjectId.isValid(parse.data.agentId)) {
        return res.status(400).json({ error: 'Invalid agentId.' });
      }
      agent = await User.findOne({ _id: parse.data.agentId, tenantId, isActive: true })
        .select('_id name email avatarBadge')
        .lean();
      if (!agent) {
        return res.status(404).json({ error: 'Assigned agent does not exist or belongs to another tenant.' });
      }
    }

    const query: any = {
      _id: { $in: validIds },
      tenantId: new mongoose.Types.ObjectId(tenantId),
      isDeleted: { $ne: true }
    };
    await applyAgentQueueScope(req, query);
    const visCtx = await resolveVisibilityContext(req, tenantId);
    const visFilter = buildVisibilityFilterForUser({
      user: visCtx.user,
      tenant: visCtx.tenant,
      podUserIds: visCtx.podUserIds,
    });
    if (Object.keys(visFilter).length > 0) {
      query.$and = [...(Array.isArray(query.$and) ? query.$and : []), visFilter];
    }

    const result = await Customer.updateMany(
      query,
      agent ? { $set: { assignedTo: agent._id } } : { $unset: { assignedTo: 1 } }
    );

    await broadcastRealtimeEvent(tenantId, 'customer:updated', {
      bulk: true,
      assignedTo: agent ? { _id: agent._id, id: agent._id, name: agent.name, email: agent.email } : null
    });

    return res.status(200).json({
      updatedCount: result.modifiedCount,
      message: agent
        ? `Assigned ${result.modifiedCount} contact(s) to ${agent.name}.`
        : `Unassigned ${result.modifiedCount} contact(s).`
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 1d. POST /api/customers/bulk-action : Bulk Status / Opt-Out / Delete ──────
router.post('/bulk-action', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot modify contacts.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const parse = BulkActionSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: 'Invalid bulk action request.' });
  }

  if (parse.data.action === 'delete' && !['TENANT_ADMIN', 'SUPER_ADMIN'].includes(req.user!.role)) {
    return res.status(403).json({ error: 'Only admins can bulk-delete contacts.' });
  }

  try {
    const validIds = parse.data.customerIds
      .filter(id => mongoose.Types.ObjectId.isValid(id))
      .map(id => new mongoose.Types.ObjectId(id));

    if (validIds.length === 0) {
      return res.status(400).json({ error: 'No valid contact IDs provided.' });
    }

    const query: any = {
      _id: { $in: validIds },
      tenantId: new mongoose.Types.ObjectId(tenantId),
      isDeleted: { $ne: true }
    };
    await applyAgentQueueScope(req, query);
    const visCtx = await resolveVisibilityContext(req, tenantId);
    const visFilter = buildVisibilityFilterForUser({
      user: visCtx.user,
      tenant: visCtx.tenant,
      podUserIds: visCtx.podUserIds,
    });
    if (Object.keys(visFilter).length > 0) {
      query.$and = [...(Array.isArray(query.$and) ? query.$and : []), visFilter];
    }

    if (parse.data.action === 'set_status') {
      if (!parse.data.chatStatus) {
        return res.status(400).json({ error: 'chatStatus is required for set_status.' });
      }
      const result = await Customer.updateMany(query, { $set: { chatStatus: parse.data.chatStatus } });
      await broadcastRealtimeEvent(tenantId, 'customer:updated', { bulk: true });
      return res.status(200).json({ updatedCount: result.modifiedCount, message: `Updated status on ${result.modifiedCount} contact(s).` });
    }

    if (parse.data.action === 'set_opt_out') {
      const optOut = Boolean(parse.data.optOut);
      const result = await Customer.updateMany(query, { $set: { optOut } });
      await broadcastRealtimeEvent(tenantId, 'customer:updated', { bulk: true });
      return res.status(200).json({
        updatedCount: result.modifiedCount,
        message: optOut ? `Marked ${result.modifiedCount} contact(s) as opted out.` : `Re-subscribed ${result.modifiedCount} contact(s).`
      });
    }

    if (parse.data.action === 'snooze') {
      let targetUntil: Date | null = null;
      if (parse.data.snoozedUntil) {
        const parsed = new Date(parse.data.snoozedUntil);
        if (!Number.isNaN(parsed.getTime())) targetUntil = parsed;
      } else if (parse.data.minutes) {
        targetUntil = new Date(Date.now() + parse.data.minutes * 60 * 1000);
      }
      const updateOp = targetUntil
        ? { $set: { snoozedUntil: targetUntil, snoozeReason: parse.data.reason || 'Bulk snoozed' } }
        : { $unset: { snoozedUntil: 1, snoozeReason: 1 } };
      const result = await Customer.updateMany(query, updateOp);
      await broadcastRealtimeEvent(tenantId, 'customer:updated', { bulk: true });
      return res.status(200).json({
        updatedCount: result.modifiedCount,
        message: targetUntil
          ? `Snoozed ${result.modifiedCount} conversation(s).`
          : `Unsnoozed ${result.modifiedCount} conversation(s).`,
      });
    }

    const now = new Date();
    const targetDocs = await Customer.find(query).select('_id').lean();
    const targetIds = targetDocs.map(d => d._id);
    if (targetIds.length === 0) {
      return res.status(200).json({ updatedCount: 0, message: 'No contacts deleted.' });
    }

    const delResult = await Customer.updateMany(
      { _id: { $in: targetIds }, tenantId: new mongoose.Types.ObjectId(tenantId) },
      { $set: { isDeleted: true, deletedAt: now } }
    );
    await Message.updateMany(
      { customerId: { $in: targetIds }, tenantId: new mongoose.Types.ObjectId(tenantId), isDeleted: { $ne: true } },
      { $set: { isDeleted: true, deletedAt: now } }
    );
    // Deleting from Contacts does NOT delete from Developer Universal Database:
    // unlink `customerId` so Database records show "Not in Contacts" with an "Add to Contacts" option.
    await RealEstateLead.updateMany(
      { tenantId, customerId: { $in: targetIds.map(String) } },
      { $unset: { customerId: 1 } }
    ).catch(() => {});
    await broadcastRealtimeEvent(tenantId, 'customer:deleted', { bulk: true });
    await broadcastRealtimeEvent(tenantId, 'clients:updated', { action: 'contacts_deleted' });
    return res.status(200).json({ updatedCount: delResult.modifiedCount, message: `Deleted ${delResult.modifiedCount} contact(s).` });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 1z. GET /api/customers/cx-surveillance : Manager CX Risk Radar ─────────
router.get('/cx-surveillance', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const visCtx = await resolveVisibilityContext(req, tenantId);
    const visFilter = buildVisibilityFilterForUser({
      user: visCtx.user,
      tenant: visCtx.tenant,
      podUserIds: visCtx.podUserIds,
    });
    const query: any = {
      tenantId: new mongoose.Types.ObjectId(tenantId),
      isDeleted: { $ne: true },
      'cxRisk.flagged': true,
    };
    if (Object.keys(visFilter).length > 0) {
      query.$and = [visFilter];
    }

    const flagged = await Customer.find(query)
      .sort({ 'cxRisk.flaggedAt': -1, lastInteraction: -1 })
      .limit(100)
      .populate('assignedTo', 'name email isOnline presenceStatus avatarBadge')
      .lean();

    const customers = flagged.map((c: any) => applyCustomerPrivacyMask(c, visCtx.user));
    return res.status(200).json({ customers, total: customers.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 1z2. Saved Inbox Filter Views (GET / POST / DELETE /views) ──────────────
router.get('/views', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const tId = new mongoose.Types.ObjectId(tenantId);
    const orConditions: any[] = [{ isShared: true }];
    if (req.user?.userId && mongoose.Types.ObjectId.isValid(req.user.userId)) {
      orConditions.push({ createdBy: new mongoose.Types.ObjectId(req.user.userId) });
    }

    const views = await SavedInboxView.find({
      tenantId: tId,
      $or: orConditions,
    })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({ views });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/views', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot save inbox views.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  if (!req.user?.userId || !mongoose.Types.ObjectId.isValid(req.user.userId)) {
    return res.status(401).json({ error: 'Authenticated userId required.' });
  }

  const name = String(req.body?.name || '').trim().slice(0, 100);
  if (!name) {
    return res.status(400).json({ error: 'View name is required.' });
  }
  const filters =
    req.body?.filters && typeof req.body.filters === 'object' && !Array.isArray(req.body.filters)
      ? req.body.filters
      : {};
  const isShared = Boolean(req.body?.isShared);

  try {
    const view = await SavedInboxView.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      name,
      filters,
      isShared,
      createdBy: new mongoose.Types.ObjectId(req.user.userId),
    });
    return res.status(201).json({ view });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/views/:viewId', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot delete inbox views.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.viewId)) {
    return res.status(400).json({ error: 'Invalid view ID.' });
  }

  try {
    const view = await SavedInboxView.findOne({
      _id: new mongoose.Types.ObjectId(req.params.viewId),
      tenantId: new mongoose.Types.ObjectId(tenantId),
    });
    if (!view) {
      return res.status(404).json({ error: 'Saved view not found.' });
    }

    const isAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'TENANT_ADMIN';
    const isOwner = Boolean(req.user?.userId && String(view.createdBy) === String(req.user.userId));
    if (!isAdmin && !isOwner) {
      return res.status(403).json({ error: 'Access denied: you can only delete views you created.' });
    }

    await SavedInboxView.deleteOne({ _id: view._id, tenantId: new mongoose.Types.ObjectId(tenantId) });
    return res.status(200).json({ success: true, viewId: view._id.toString() });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 1z3. GET /api/customers/audit-logs/unmask : Admin Unmask Audit Log ───────
router.get('/audit-logs/unmask', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit as string, 10) || 50));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {
      tenantId: new mongoose.Types.ObjectId(tenantId),
    };
    if (req.query.customerId && mongoose.Types.ObjectId.isValid(String(req.query.customerId))) {
      filter.customerId = new mongoose.Types.ObjectId(String(req.query.customerId));
    }
    if (req.query.userId && mongoose.Types.ObjectId.isValid(String(req.query.userId))) {
      filter.userId = new mongoose.Types.ObjectId(String(req.query.userId));
    }
    if (typeof req.query.fieldType === 'string' && req.query.fieldType.trim()) {
      filter.fieldType = req.query.fieldType.trim();
    }

    const [logs, total] = await Promise.all([
      UnmaskAuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      UnmaskAuditLog.countDocuments(filter),
    ]);

    return res.status(200).json({ logs, total, page, limit });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── PHASE 4: CUSTOM ATTRIBUTE SCHEMAS, DUPLICATES, MERGE & SEGMENT PREVIEW ───
router.get('/attributes', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }
  try {
    const schemas = await CustomAttributeSchema.find({ tenantId: new mongoose.Types.ObjectId(tenantId) })
      .sort({ key: 1 })
      .lean();
    return res.status(200).json({ attributes: schemas });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/attributes', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }
  try {
    const rawKey = String(req.body?.key || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const label = String(req.body?.label || rawKey).trim();
    const type = ['text', 'number', 'date', 'boolean', 'select'].includes(String(req.body?.type))
      ? String(req.body.type)
      : 'text';
    if (!rawKey || !/[a-z0-9]/.test(rawKey)) {
      return res.status(400).json({ error: 'Valid attribute key is required.' });
    }
    const options = Array.isArray(req.body?.options)
      ? req.body.options.map((o: any) => String(o).trim()).filter(Boolean)
      : [];
    const schema = await CustomAttributeSchema.findOneAndUpdate(
      { tenantId: new mongoose.Types.ObjectId(tenantId), key: rawKey },
      {
        $set: {
          tenantId: new mongoose.Types.ObjectId(tenantId),
          key: rawKey,
          label,
          type,
          options,
          required: Boolean(req.body?.required),
          indexed: Boolean(req.body?.indexed),
          ...(req.body?.defaultValue !== undefined ? { defaultValue: String(req.body.defaultValue) } : {}),
        },
      },
      { upsert: true, new: true }
    );
    return res.status(201).json({ attribute: schema });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.delete('/attributes/:attrId', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.attrId)) {
      return res.status(400).json({ error: 'Invalid attribute ID.' });
    }
    await CustomAttributeSchema.deleteOne({
      _id: new mongoose.Types.ObjectId(req.params.attrId),
      tenantId: new mongoose.Types.ObjectId(tenantId),
    });
    return res.status(200).json({ deleted: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/duplicates', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }
  try {
    const query: Record<string, any> = {
      tenantId: new mongoose.Types.ObjectId(tenantId),
      isDeleted: { $ne: true },
    };
    await applyVerticalCustomerFilter(req, query);
    const visCtx = await resolveVisibilityContext(req, tenantId);
    const visFilter = buildVisibilityFilterForUser({
      user: visCtx.user,
      tenant: visCtx.tenant,
      podUserIds: visCtx.podUserIds,
    });
    if (Object.keys(visFilter).length > 0) {
      query.$and = [...(Array.isArray(query.$and) ? query.$and : []), visFilter];
    }

    const customers = await Customer.find(query)
      .select('name phone email tags leadStage customFields lastInteraction createdAt lifetimeValue')
      .sort({ createdAt: 1 })
      .limit(2000)
      .lean();

    const phoneGroups = new Map<string, any[]>();
    const emailGroups = new Map<string, any[]>();

    for (const c of customers) {
      const digits = String(c.phone || '').replace(/\D/g, '');
      const phoneKey = digits.length >= 10 ? digits.slice(-10) : digits;
      if (phoneKey) {
        const list = phoneGroups.get(phoneKey) || [];
        list.push(c);
        phoneGroups.set(phoneKey, list);
      }
      const emailKey = String(c.email || '').trim().toLowerCase();
      if (emailKey) {
        const list = emailGroups.get(emailKey) || [];
        list.push(c);
        emailGroups.set(emailKey, list);
      }
    }

    const groups: Array<{ matchKey: string; matchType: 'phone' | 'email'; contacts: any[] }> = [];
    for (const [matchKey, contacts] of phoneGroups.entries()) {
      if (contacts.length > 1) groups.push({ matchKey, matchType: 'phone', contacts });
    }
    for (const [matchKey, contacts] of emailGroups.entries()) {
      if (contacts.length > 1) groups.push({ matchKey, matchType: 'email', contacts });
    }

    return res.status(200).json({ groups, totalGroups: groups.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/merge', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }
  try {
    const primaryId = String(req.body?.primaryId || '').trim();
    const secondaryIds = Array.isArray(req.body?.secondaryIds)
      ? req.body.secondaryIds.map((id: any) => String(id).trim()).filter((id: string) => id && id !== primaryId)
      : [];
    if (!mongoose.Types.ObjectId.isValid(primaryId) || secondaryIds.length === 0) {
      return res.status(400).json({ error: 'Valid primaryId and at least one secondaryId are required.' });
    }

    const tenantObjId = new mongoose.Types.ObjectId(tenantId);
    const primary = await Customer.findOne({ _id: new mongoose.Types.ObjectId(primaryId), tenantId: tenantObjId, isDeleted: { $ne: true } });
    if (!primary) return res.status(404).json({ error: 'Primary customer not found.' });

    const secondaries = await Customer.find({
      _id: { $in: secondaryIds.filter((id: string) => mongoose.Types.ObjectId.isValid(id)).map((id: string) => new mongoose.Types.ObjectId(id)) },
      tenantId: tenantObjId,
      isDeleted: { $ne: true },
    });
    if (secondaries.length === 0) {
      return res.status(404).json({ error: 'No matching secondary contacts found to merge.' });
    }

    const tagSet = new Set<string>(primary.tags || []);
    const customMap = new Map<string, any>(primary.customFields instanceof Map ? primary.customFields.entries() : Object.entries(primary.customFields || {}));

    for (const sec of secondaries) {
      if (!primary.name && sec.name) primary.name = sec.name;
      if (!primary.email && sec.email) primary.email = sec.email;
      for (const t of sec.tags || []) tagSet.add(t);
      const secEntries = sec.customFields instanceof Map ? Array.from(sec.customFields.entries()) : Object.entries(sec.customFields || {});
      for (const [k, v] of secEntries) {
        if (!customMap.has(k) && v !== undefined && v !== null && v !== '') {
          customMap.set(k, v);
        }
      }
      (primary as any).lifetimeValue = Number((primary as any).lifetimeValue || 0) + Number((sec as any).lifetimeValue || 0);
    }
    primary.tags = Array.from(tagSet);
    primary.customFields = customMap;
    await primary.save();

    const mergeVertHint = req.headers['x-active-vertical'] ?? primary.customFields?.get('vertical');
    const shouldSyncSalonMerge =
      (await isSalonCustomerSyncTenant(tenantId, mergeVertHint)) ||
      Boolean(primary.customFields?.get('salonClientId')) ||
      secondaries.some((s) => Boolean(s.customFields?.get('salonClientId')));
    if (shouldSyncSalonMerge) {
      await mergeSalonClientsForCustomerMerge(tenantId, primary, secondaries).catch(() => null);
    }

    const secObjectIds = secondaries.map((s) => s._id);
    const deletedAt = new Date();
    await Promise.all([
      Message.updateMany({ tenantId: tenantObjId, customerId: { $in: secObjectIds } }, { $set: { customerId: primary._id } }),
      ScheduledMessage.updateMany({ tenantId: tenantObjId, customerId: { $in: secObjectIds } }, { $set: { customerId: primary._id } }),
      ...(CallRecord
        ? [CallRecord.updateMany({ tenantId: tenantObjId, customerId: { $in: secObjectIds } }, { $set: { customerId: primary._id } })]
        : []),
      Customer.updateMany(
        { tenantId: tenantObjId, _id: { $in: secObjectIds } },
        { $set: { isDeleted: true, deletedAt } }
      ),
    ]);

    await broadcastRealtimeEvent(tenantId, 'customer:updated', {
      customerId: primary._id,
      customer: primary,
    });
    for (const secId of secObjectIds) {
      await broadcastRealtimeEvent(tenantId, 'customer:deleted', {
        customerId: secId,
      });
    }

    return res.status(200).json({
      mergedCount: secondaries.length,
      primaryCustomer: primary,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/segment-preview', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }
  try {
    const logic = String(req.body?.logic || req.body?.match || 'AND').toUpperCase() === 'OR' ? 'any' : 'all';
    const rawConditions = Array.isArray(req.body?.conditions) ? req.body.conditions : [];
    const mappedConditions = rawConditions
      .filter((c: any) => c && c.field)
      .map((c: any) => ({
        field: String(c.field),
        operator: String(c.operator || 'equals'),
        value: c.value,
      }));

    const baseQuery: Record<string, any> = {
      tenantId: new mongoose.Types.ObjectId(tenantId),
      isDeleted: { $ne: true },
    };
    const andClauses: any[] = [];
    if (req.body?.excludeOptedOut !== false) {
      baseQuery.optOut = { $ne: true };
    }

    await applyVerticalCustomerFilter(req, baseQuery);
    await applyAgentQueueScope(req, baseQuery, req.body?.queues || req.body?.chatQueue);
    const visCtx = await resolveVisibilityContext(req, tenantId);
    const visFilter = buildVisibilityFilterForUser({
      user: visCtx.user,
      tenant: visCtx.tenant,
      podUserIds: visCtx.podUserIds,
    });
    if (Object.keys(visFilter).length > 0) {
      andClauses.push(visFilter);
    }

    if (mappedConditions.length > 0) {
      const ruleClause = buildBroadcastGroupCustomerQuery({
        type: 'dynamic',
        customerIds: [],
        dynamicRules: { match: logic, conditions: mappedConditions },
      } as any);
      if (Object.keys(ruleClause).length > 0) {
        andClauses.push(ruleClause);
      }
    }

    if (andClauses.length > 0) {
      baseQuery.$and = [...(Array.isArray(baseQuery.$and) ? baseQuery.$and : []), ...andClauses];
    }

    const [count, sample] = await Promise.all([
      Customer.countDocuments(baseQuery),
      Customer.find(baseQuery).select('name phone tags leadStage customFields').limit(5).lean(),
    ]);

    const maskedSample = sample.map((c: any) => applyCustomerPrivacyMask(c, visCtx.user));
    return res.status(200).json({ count, sample: maskedSample });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// ── 2. GET /api/customers/:id :  360° Profile ────────────────────────────────
router.get('/:id', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid customer ID.' });
  }

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true }
    })
      .populate('assignedTo', 'name email isOnline presenceStatus avatarBadge assignedChannelId')
      .populate('collaborators', 'name email isOnline presenceStatus avatarBadge');

    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const maskedCustomer = applyCustomerPrivacyMask(
      typeof (customer as any).toObject === 'function' ? (customer as any).toObject() : { ...customer },
      visCtx.user
    );

    return res.status(200).json({ customer: maskedCustomer });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/customers/:id/verify-whatsapp :  Check WhatsApp Registration ─────
router.get('/:id/verify-whatsapp', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customer = await Customer.findOne({ _id: req.params.id, tenantId });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const tenant = await Tenant.findById(tenantId);
    const channel = tenant?.channels?.[0];
    if (!channel) return res.status(400).json({ error: 'No active WhatsApp channel configured.' });

    if (!customer.phone) {
      return res.status(400).json({
        success: false,
        isOnWhatsApp: false,
        error: 'This contact has not shared a phone number yet (BSUID username thread).',
      });
    }
    const result = await checkWhatsAppNumberExists(customer.phone, channel);
    if (!result.isOnWhatsApp) {
      return res.status(400).json({
        success: false,
        isOnWhatsApp: false,
        phone: result.phone,
        error: result.error || `Phone number +${result.phone} is not registered on WhatsApp.`
      });
    }

    return res.json({
      success: true,
      isOnWhatsApp: true,
      phone: result.phone,
      waId: result.waId
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── POST /api/customers/verify-number :  Ad-hoc WhatsApp Number Check ────────
router.post('/verify-number', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const phone = req.body.phone || req.body.toPhone;
    if (!phone) return res.status(400).json({ error: 'Phone number is required.' });

    const tenant = await Tenant.findById(tenantId);
    const channel = tenant?.channels?.[0];
    if (!channel) return res.status(400).json({ error: 'No active WhatsApp channel configured.' });

    const result = await checkWhatsAppNumberExists(phone, channel);
    if (!result.isOnWhatsApp) {
      return res.status(200).json({
        success: true,
        isOnWhatsApp: false,
        phone: result.phone,
        message: result.error || `Phone number +${result.phone} is not registered on WhatsApp.`
      });
    }

    return res.status(200).json({
      success: true,
      isOnWhatsApp: true,
      phone: result.phone,
      waId: result.waId
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/customers/:id/messages :  Paginated Message Thread ─────────────
router.get('/:id/messages', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 100, 200);
    const skip = (page - 1) * limit;

    let targetCustomerId = req.params.id;
    if (!mongoose.Types.ObjectId.isValid(targetCustomerId)) {
      const digits = targetCustomerId.replace(/\D/g, '');
      const candidates = Array.from(
        new Set([targetCustomerId, digits ? `+${digits}` : '', digits].filter(Boolean))
      );
      const matchedCustomer = candidates.length > 0
        ? await Customer.findOne({
            tenantId,
            phone: { $in: candidates },
            isDeleted: { $ne: true }
          })
            .select('_id')
            .lean()
        : null;
      if (!matchedCustomer) {
        return res.status(200).json({ messages: [], total: 0, page, limit });
      }
      targetCustomerId = String(matchedCustomer._id);
    }

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (mongoose.Types.ObjectId.isValid(targetCustomerId)) {
      const scopedCustomer = await Customer.findOne({
        _id: targetCustomerId,
        tenantId,
        isDeleted: { $ne: true },
      })
        .select('assignedTo collaborators lastChannelPhoneNumberId chatQueue')
        .lean();
      if (!scopedCustomer) {
        return res.status(404).json({ error: 'Customer not found.' });
      }
      if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer: scopedCustomer, podUserIds: visCtx.podUserIds })) {
        return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
      }
    }

    const [messages, total] = await Promise.all([
      Message.find({
        customerId: targetCustomerId,
        tenantId,
        isDeleted: { $ne: true }
      })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Message.countDocuments({
        customerId: targetCustomerId,
        tenantId,
        isDeleted: { $ne: true }
      })
    ]);

    const shouldMaskTextPii = Boolean(
      visCtx.user && !isAdminRole(visCtx.user.role) && visCtx.user.maskPiiFields
    );
    const orderedMessages = messages.reverse();
    const outputMessages = shouldMaskTextPii
      ? orderedMessages.map((m: any) => {
          const contentRes =
            typeof m.content === 'string'
              ? redactSensitiveText(m.content)
              : { redacted: m.content, maskedCount: 0 };
          const transRes =
            typeof m.transcription === 'string'
              ? redactSensitiveText(m.transcription)
              : null;
          const replyRes =
            m.replyTo?.content && typeof m.replyTo.content === 'string'
              ? redactSensitiveText(m.replyTo.content)
              : null;
          const wasRedacted =
            contentRes.maskedCount > 0 ||
            Boolean(transRes && transRes.maskedCount > 0) ||
            Boolean(replyRes && replyRes.maskedCount > 0);
          return {
            ...m,
            content: contentRes.redacted,
            ...(transRes ? { transcription: transRes.redacted } : {}),
            ...(replyRes ? { replyTo: { ...m.replyTo, content: replyRes.redacted } } : {}),
            ...(wasRedacted ? { piiRedacted: true } : {}),
          };
        })
      : orderedMessages;

    return res.status(200).json({ messages: outputMessages, total, page, limit });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 3. PUT /api/customers/:id :  Update Details & Custom Fields ──────────────
router.put('/:id', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot modify contacts.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid customer ID.' });
  }

  const parse = UpdateCustomerSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true }
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const prevStatus = customer.chatStatus;
    const prevCustomFields = normalizeCustomFields(customer.customFields);
    const customFieldChanges: Array<{
      field: string;
      action: 'added' | 'updated' | 'removed';
      previousValue: any;
      newValue: any;
    }> = [];

    const data = parse.data;
    const isMaskedPhone =
      typeof data.phone === 'string' && (data.phone.includes('•') || data.phone.includes('*'));
    const isMaskedEmail = typeof data.email === 'string' && data.email.includes('***');

    if (data.name !== undefined) customer.name = data.name;
    if (data.phone !== undefined && !isMaskedPhone) {
      const normalizedPhone = normalizeE164Phone(data.phone);
      if (normalizedPhone && normalizedPhone.length >= 8) {
        customer.phone = normalizedPhone;
      }
    }
    if (data.email !== undefined && !isMaskedEmail) {
      customer.email = data.email || undefined;
    }
    if (data.tags !== undefined) customer.tags = data.tags;
    if (data.chatStatus !== undefined) {
      customer.chatStatus = data.chatStatus;
      if (data.chatStatus === 'resolved' && prevStatus !== 'resolved') {
        customer.resolvedAt = new Date();
      } else if (data.chatStatus !== 'resolved' && prevStatus === 'resolved') {
        customer.resolvedAt = undefined;
      }
    }
    if (data.leadStage !== undefined) customer.leadStage = data.leadStage;
    if (data.chatQueue !== undefined) customer.chatQueue = data.chatQueue;
    if (data.optOut !== undefined) customer.optOut = data.optOut;

    // Update dynamic custom fields map and track added/updated/removed diffs
    if (data.customFields) {
      if (!customer.customFields) customer.customFields = new Map();
      for (const [key, value] of Object.entries(data.customFields)) {
        const hadPrev =
          Object.prototype.hasOwnProperty.call(prevCustomFields, key) &&
          prevCustomFields[key] !== undefined &&
          prevCustomFields[key] !== null &&
          prevCustomFields[key] !== '';
        const prevVal = prevCustomFields[key];
        const isRemoval = value === null || value === undefined || value === '';

        if (isRemoval) {
          if (hadPrev) {
            customFieldChanges.push({
              field: key,
              action: 'removed',
              previousValue: prevVal,
              newValue: null,
            });
          }
          customer.customFields.delete(key);
        } else {
          const serializedPrev = typeof prevVal === 'object' ? JSON.stringify(prevVal) : prevVal;
          const serializedNext = typeof value === 'object' ? JSON.stringify(value) : value;
          if (!hadPrev) {
            customFieldChanges.push({
              field: key,
              action: 'added',
              previousValue: null,
              newValue: value,
            });
          } else if (serializedPrev !== serializedNext) {
            customFieldChanges.push({
              field: key,
              action: 'updated',
              previousValue: prevVal,
              newValue: value,
            });
          }
          customer.customFields.set(key, value);
        }
      }
    }

    await customer.save();

    if (customFieldChanges.length > 0) {
      const nextCustomFields = normalizeCustomFields(customer.customFields);
      void dispatchOutboundWebhook(tenantId, 'UPDATE_CUSTOMER_CUSTOM_FIELD', {
        customerId: customer._id.toString(),
        customerName: customer.name,
        phone: customer.phone,
        changes: customFieldChanges,
        added: customFieldChanges.filter((c) => c.action === 'added').map((c) => c.field),
        updated: customFieldChanges.filter((c) => c.action === 'updated').map((c) => c.field),
        removed: customFieldChanges.filter((c) => c.action === 'removed').map((c) => c.field),
        customFields: nextCustomFields,
      }).catch(() => {});
    }

    if (prevStatus !== 'resolved' && customer.chatStatus === 'resolved') {
      const actor = req.user?.userId
        ? await User.findById(req.user.userId).select('name').lean()
        : null;
      await createSystemTimelineEvent({
        tenantId,
        customerId: customer._id,
        phoneNumberId: customer.lastChannelPhoneNumberId || 'system',
        channelLabel: customer.channelLabel,
        content: actor?.name
          ? `Conversation marked resolved by ${actor.name}`
          : 'Conversation marked resolved',
        interactiveData: { kind: 'resolved', actorName: actor?.name },
        customerSummary: {
          name: customer.name,
          phone: customer.phone,
          chatStatus: customer.chatStatus,
          channelLabel: customer.channelLabel,
          lastChannelPhoneNumberId: customer.lastChannelPhoneNumberId,
          assignedTo: customer.assignedTo,
          collaborators: customer.collaborators,
        },
      });
    }

    // Bi-directional sync: reflect updated Chats/Contacts name, email & tags back to linked Developer Client
    const linkedLeadId = customer.customFields?.get('leadId');
    if (linkedLeadId && typeof linkedLeadId === 'string' && mongoose.Types.ObjectId.isValid(linkedLeadId)) {
      const leadUpdate: Record<string, any> = {};
      if (data.name !== undefined) {
        leadUpdate.name = data.name;
        leadUpdate.fullName = data.name;
      }
      if (data.email !== undefined && !isMaskedEmail) {
        leadUpdate.email = data.email || undefined;
      }
      if (data.tags !== undefined) {
        leadUpdate.segments = Array.from(
          new Set((data.tags || []).map((t) => String(t).trim()).filter(Boolean))
        ).slice(0, 20);
      }
      if (Object.keys(leadUpdate).length > 0) {
        await RealEstateLead.findOneAndUpdate(
          { _id: linkedLeadId, tenantId },
          { $set: leadUpdate }
        ).catch(() => {});
        await broadcastRealtimeEvent(tenantId, 'clients:updated', { leadId: linkedLeadId });
      }
    }

    const custVert = req.headers['x-active-vertical'] ?? customer.customFields?.get('vertical');
    if (
      customer.customFields?.get('salonClientId') ||
      (await isSalonCustomerSyncTenant(tenantId, custVert))
    ) {
      await syncCustomerToSalonClient(customer, {
        createIfMissing: Boolean(customer.customFields?.get('salonClientId')),
      }).catch(() => null);
    }

    const maskedCustomer = applyCustomerPrivacyMask(customer, visCtx.user);

    await broadcastRealtimeEvent(tenantId, 'customer:updated', {
      customerId: customer._id,
      customer
    });

    return res.status(200).json({ message: 'Customer updated successfully.', customer: maskedCustomer });
  } catch (err: any) {
    if (err?.code === 11000 || (typeof err?.message === 'string' && err.message.includes('E11000'))) {
      return res.status(409).json({
        error: 'A contact with this phone number already exists in your workspace.',
        code: 'DUPLICATE_PHONE',
      });
    }
    return res.status(500).json({ error: err.message });
  }
});

// ── 4. PUT & POST /api/customers/:id/assign : Assign to Agent + Queue ─────────
async function handleAssignCustomer(req: Request, res: Response) {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot assign chats.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const parse = AssignAgentSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  const { agentId, chatQueue } = parse.data;

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true }
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const prevAgentId = customer.assignedTo ? customer.assignedTo.toString() : null;
    let agent: any = null;
    if (agentId) {
      agent = await User.findOne({ _id: agentId, tenantId, isActive: true })
        .select('_id name email avatarBadge isOnline presenceStatus assignedChannelId');
      if (!agent) {
        return res.status(404).json({ error: 'Assigned agent does not exist or belongs to another tenant.' });
      }
      customer.assignedTo = agent._id;
    } else {
      customer.assignedTo = undefined;
    }

    if (chatQueue) {
      customer.chatQueue = chatQueue;
    }

    await customer.save();

    const nextAgentId = agent ? agent._id.toString() : null;
    if (nextAgentId && prevAgentId !== nextAgentId) {
      triggerWorkflowsForEvent(tenantId, 'conversation_assigned', customer, {
        assignedTo: nextAgentId,
        chatQueue: customer.chatQueue || 'General',
      }).catch((err) =>
        console.error('[Workflow Engine conversation_assigned Error]:', err.message)
      );
    }
    if (prevAgentId !== nextAgentId || chatQueue) {
      const queueSuffix =
        customer.chatQueue && customer.chatQueue !== 'General' ? ` · ${customer.chatQueue}` : '';
      const timelineContent = agent
        ? `Chat assigned to ${agent.name}${queueSuffix}`
        : 'Conversation unassigned';
      await createSystemTimelineEvent({
        tenantId,
        customerId: customer._id,
        phoneNumberId: customer.lastChannelPhoneNumberId || 'system',
        channelLabel: customer.channelLabel,
        content: timelineContent,
        interactiveData: {
          kind: 'assignment',
          assigneeId: nextAgentId,
          assigneeName: agent?.name || null,
          queueName: customer.chatQueue || 'General',
        },
        customerSummary: {
          name: customer.name,
          phone: customer.phone,
          chatStatus: customer.chatStatus,
          channelLabel: customer.channelLabel,
          lastChannelPhoneNumberId: customer.lastChannelPhoneNumberId,
          assignedTo: customer.assignedTo,
          collaborators: customer.collaborators,
        },
      });
    }

    const agentPayload = agent
      ? {
          _id: agent._id,
          id: agent._id,
          name: agent.name,
          email: agent.email,
          avatarBadge: agent.avatarBadge,
          isOnline: agent.isOnline,
          presenceStatus: agent.presenceStatus,
          assignedChannelId: agent.assignedChannelId,
        }
      : null;

    await broadcastRealtimeEvent(tenantId, 'customer:assigned', {
      customerId: customer._id,
      assignedTo: agentPayload,
      chatQueue: customer.chatQueue,
    });

    return res.status(200).json({
      message: agent ? `Conversation assigned to ${agent.name}` : 'Conversation unassigned.',
      assignedTo: agentPayload,
      chatQueue: customer.chatQueue,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

router.put('/:id/assign', handleAssignCustomer);
router.post('/:id/assign', handleAssignCustomer);

// ── 4a. POST /api/customers/:id/unassign : Clear Assignee ───────────────────
router.post('/:id/unassign', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true },
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const hadAssignee = Boolean(customer.assignedTo);
    customer.assignedTo = undefined;
    await customer.save();

    if (hadAssignee) {
      await createSystemTimelineEvent({
        tenantId,
        customerId: customer._id,
        phoneNumberId: customer.lastChannelPhoneNumberId || 'system',
        channelLabel: customer.channelLabel,
        content: 'Conversation unassigned',
        interactiveData: {
          kind: 'assignment',
          assigneeId: null,
          assigneeName: null,
          queueName: customer.chatQueue || 'General',
        },
      });
    }

    await broadcastRealtimeEvent(tenantId, 'customer:assigned', {
      customerId: customer._id,
      assignedTo: null,
      chatQueue: customer.chatQueue,
    });

    return res.status(200).json({
      success: true,
      message: 'Conversation unassigned.',
      assignedTo: null,
      customer,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 4a2. POST /api/customers/:id/pin : Toggle Per-User Pinned Chat ───────────
router.post('/:id/pin', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }
  if (!req.user?.userId || !mongoose.Types.ObjectId.isValid(req.user.userId)) {
    return res.status(401).json({ error: 'Authenticated userId required.' });
  }

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true },
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const userObjId = new mongoose.Types.ObjectId(req.user.userId);
    const existingList = Array.isArray(customer.pinnedBy) ? customer.pinnedBy : [];
    const currentlyPinned = existingList.some((id) => String(id) === String(userObjId));
    const nextPinned = req.body?.pinned !== undefined ? Boolean(req.body.pinned) : !currentlyPinned;

    const updated = await Customer.findOneAndUpdate(
      { _id: customer._id, tenantId, isDeleted: { $ne: true } },
      nextPinned ? { $addToSet: { pinnedBy: userObjId } } : { $pull: { pinnedBy: userObjId } },
      { new: true }
    );

    await broadcastRealtimeEvent(tenantId, 'customer:updated', {
      customerId: customer._id,
      pinnedBy: updated?.pinnedBy || [],
    });

    return res.status(200).json({
      success: true,
      pinned: nextPinned,
      pinnedBy: updated?.pinnedBy || [],
      customer: updated,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 4a3. PUT /api/customers/:id/read-state : Toggle Manual Unread State ──────
router.put('/:id/read-state', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }
  if (!req.user?.userId || !mongoose.Types.ObjectId.isValid(req.user.userId)) {
    return res.status(401).json({ error: 'Authenticated userId required.' });
  }
  if (typeof req.body?.unread !== 'boolean') {
    return res.status(400).json({ error: '{ unread: boolean } is required.' });
  }

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true },
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const userObjId = new mongoose.Types.ObjectId(req.user.userId);
    const unread = Boolean(req.body.unread);
    const updated = await Customer.findOneAndUpdate(
      { _id: customer._id, tenantId, isDeleted: { $ne: true } },
      unread ? { $addToSet: { manualUnreadBy: userObjId } } : { $pull: { manualUnreadBy: userObjId } },
      { new: true }
    );

    await broadcastRealtimeEvent(tenantId, 'customer:updated', {
      customerId: customer._id,
      manualUnreadBy: updated?.manualUnreadBy || [],
    });

    return res.status(200).json({
      success: true,
      unread,
      manualUnreadBy: updated?.manualUnreadBy || [],
      customer: updated ? applyCustomerPrivacyMask(updated, visCtx.user) : updated,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 4a3b. POST /api/customers/:id/snooze : Snooze or Unsnooze Conversation ─────
router.post('/:id/snooze', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true },
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const clear = req.body?.snoozedUntil === null || req.body?.clear === true;
    let targetUntil: Date | undefined;
    if (!clear) {
      if (typeof req.body?.minutes === 'number' && req.body.minutes > 0) {
        targetUntil = new Date(Date.now() + Math.min(43200, req.body.minutes) * 60 * 1000);
      } else if (req.body?.snoozedUntil) {
        const parsed = new Date(req.body.snoozedUntil);
        if (Number.isNaN(parsed.getTime())) {
          return res.status(400).json({ error: 'Invalid snoozedUntil date.' });
        }
        targetUntil = parsed;
      } else {
        targetUntil = new Date(Date.now() + 60 * 60 * 1000);
      }
    }

    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 160) : undefined;
    if (clear) {
      customer.snoozedUntil = undefined;
      customer.snoozeReason = undefined;
    } else {
      customer.snoozedUntil = targetUntil;
      if (reason) customer.snoozeReason = reason;
    }
    await customer.save();

    await createSystemTimelineEvent({
      tenantId,
      customerId: customer._id,
      content: clear
        ? `Conversation unsnoozed by ${req.user?.email || 'Agent'}.`
        : `Conversation snoozed until ${targetUntil!.toLocaleString('en-IN')}${reason ? ` (${reason})` : ''}.`,
    });

    await broadcastRealtimeEvent(tenantId, 'customer:updated', {
      customerId: customer._id.toString(),
      snoozedUntil: customer.snoozedUntil || null,
      snoozeReason: customer.snoozeReason || null,
    });

    return res.status(200).json({
      success: true,
      snoozedUntil: customer.snoozedUntil || null,
      snoozeReason: customer.snoozeReason || null,
      customer,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 4a3b2. PATCH /api/customers/:id/attributes : Validate & Save Custom Attributes ─
router.patch('/:id/attributes', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid customer ID.' });
  }
  try {
    const incoming = req.body?.attributes || req.body?.customFields;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      return res.status(400).json({ error: 'attributes object is required.' });
    }
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId: new mongoose.Types.ObjectId(tenantId),
      isDeleted: { $ne: true },
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const schemas = await CustomAttributeSchema.find({ tenantId: new mongoose.Types.ObjectId(tenantId) }).lean();
    const schemaByKey = new Map(schemas.map((s) => [s.key, s]));
    if (!customer.customFields) customer.customFields = new Map();
    const prevCustomFields = normalizeCustomFields(customer.customFields);
    const updatedKeys: string[] = [];

    for (const [rawKey, val] of Object.entries(incoming)) {
      const key = rawKey.trim();
      if (!key || RESERVED_CUSTOM_FIELD_KEYS.has(key.toLowerCase())) continue;
      const schema = schemaByKey.get(key);
      if (schema) {
        if (schema.required && (val === null || val === undefined || String(val).trim() === '')) {
          return res.status(400).json({ error: `Attribute "${schema.label}" is required.` });
        }
        if (val !== null && val !== undefined && val !== '') {
          if (schema.type === 'number' && !Number.isFinite(Number(val))) {
            return res.status(400).json({ error: `Attribute "${schema.label}" must be a valid number.` });
          }
          if (schema.type === 'select' && schema.options.length > 0 && !schema.options.includes(String(val))) {
            return res.status(400).json({ error: `Attribute "${schema.label}" must be one of: ${schema.options.join(', ')}` });
          }
        }
      }

      const hadPrev = Object.prototype.hasOwnProperty.call(prevCustomFields, key);
      const prevVal = prevCustomFields[key];
      const isPrevEmpty = !hadPrev || prevVal === undefined || prevVal === null || prevVal === '';
      const isNextEmpty = val === undefined || val === null || val === '';
      const serializedPrev = prevVal !== null && typeof prevVal === 'object' ? JSON.stringify(prevVal) : prevVal;
      const serializedNext = val !== null && typeof val === 'object' ? JSON.stringify(val) : val;
      const didChange =
        isPrevEmpty && isNextEmpty ? false : !hadPrev || serializedPrev !== serializedNext;

      if (didChange) {
        customer.customFields.set(key, val);
        updatedKeys.push(key);
      }
    }

    if (updatedKeys.length > 0) {
      await customer.save();
      await broadcastRealtimeEvent(tenantId, 'customer:updated', { id: customer._id, updatedKeys });
      void triggerWorkflowsForEvent(tenantId, 'attribute_changed', customer, {
        updatedKeys,
        attributes: Object.fromEntries(customer.customFields.entries()),
      });
    }

    return res.status(200).json({
      customer,
      customFields: Object.fromEntries(customer.customFields.entries()),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 4a3c. POST /api/customers/:id/presence : Ephemeral Agent Collision Presence ─
router.post('/:id/presence', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customerId = String(req.params.id || '').trim();
    const userId = String(req.user?.userId || '').trim();
    if (!userId || !mongoose.Types.ObjectId.isValid(customerId)) {
      return res.status(400).json({ error: 'Valid customerId and authenticated userId required.' });
    }

    const stateRaw = String(req.body?.state || 'viewing').toLowerCase();
    const state: 'viewing' | 'typing' | 'left' =
      stateRaw === 'typing' ? 'typing' : stateRaw === 'left' ? 'left' : 'viewing';
    const userName =
      typeof req.body?.userName === 'string' && req.body.userName.trim()
        ? req.body.userName.trim().slice(0, 64)
        : req.user?.email?.split('@')[0] || 'Teammate';

    const roomKey = `${tenantId}:${customerId}`;
    const redis = getRedisClient();
    const viewers: Array<{ userId: string; userName: string; state: 'viewing' | 'typing' }> = [];

    if (redis && redis.status === 'ready') {
      const redisHashKey = `presence:chat:${roomKey}`;
      if (state === 'left') {
        await redis.hdel(redisHashKey, userId).catch(() => {});
      } else {
        const entry: PresenceEntry = { userId, userName, state, expiresAt: Date.now() + 14_000 };
        await redis.hset(redisHashKey, userId, JSON.stringify(entry)).catch(() => {});
        await redis.expire(redisHashKey, 20).catch(() => {});
      }
      const allEntries = await redis.hgetall(redisHashKey).catch(() => ({}));
      const nowMs = Date.now();
      for (const [uid, raw] of Object.entries(allEntries)) {
        try {
          const parsed = JSON.parse(raw) as PresenceEntry;
          if (parsed.expiresAt > nowMs) {
            viewers.push({ userId: uid, userName: parsed.userName, state: parsed.state });
          } else {
            await redis.hdel(redisHashKey, uid).catch(() => {});
          }
        } catch {}
      }
    } else {
      let room = fallbackPresenceMap.get(roomKey);
      if (!room) {
        if (fallbackPresenceMap.size >= 500) {
          const nowSweep = Date.now();
          for (const [rk, rMap] of fallbackPresenceMap.entries()) {
            for (const [uid, entry] of rMap.entries()) {
              if (entry.expiresAt <= nowSweep) rMap.delete(uid);
            }
            if (rMap.size === 0) fallbackPresenceMap.delete(rk);
          }
          while (fallbackPresenceMap.size >= 500) {
            const oldestRoom = fallbackPresenceMap.keys().next().value;
            if (!oldestRoom) break;
            fallbackPresenceMap.delete(oldestRoom);
          }
        }
        room = new Map();
        fallbackPresenceMap.set(roomKey, room);
      } else {
        fallbackPresenceMap.delete(roomKey);
        fallbackPresenceMap.set(roomKey, room);
      }
      if (state === 'left') {
        room.delete(userId);
      } else {
        room.set(userId, { userId, userName, state, expiresAt: Date.now() + 14_000 });
      }
      const nowMs = Date.now();
      for (const [uid, entry] of room.entries()) {
        if (entry.expiresAt > nowMs) {
          viewers.push({ userId: uid, userName: entry.userName, state: entry.state });
        } else {
          room.delete(uid);
        }
      }
      if (room.size === 0) {
        fallbackPresenceMap.delete(roomKey);
      }
    }

    await broadcastRealtimeEvent(tenantId, 'presence:viewing', {
      customerId,
      viewers,
    });

    return res.status(200).json({ success: true, customerId, viewers });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 4a4. POST /api/customers/:id/export-chats : 30-Day Excel-Compatible Export ─
router.post('/:id/export-chats', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid customer ID.' });
    }
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true },
    }).lean();
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    const isAdmin = req.user?.role === 'TENANT_ADMIN' || req.user?.role === 'SUPER_ADMIN';
    if ((isAdmin && visCtx.user?.canExportCsv === false) || (!isAdmin && visCtx.user?.canExportCsv !== true)) {
      return res.status(403).json({ error: 'Access denied: CSV export permission is disabled for your account.' });
    }
    if (!isAdmin && (visCtx.tenant as any)?.vertical === 'salon') {
      const policy = await getEffectiveSalonPolicy(tenantId);
      if (policy.restrictCsvExportToAdmins) {
        return res.status(403).json({ error: 'Access denied: CSV export is restricted to administrators by Salon Policy.' });
      }
    }
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const maskedCustomer: any = applyCustomerPrivacyMask(customer, visCtx.user);
    const rangeDays = 30;
    const cutoff = new Date(Date.now() - rangeDays * 24 * 60 * 60 * 1000);

    const messages = await Message.find({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      customerId: customer._id,
      isDeleted: { $ne: true },
      createdAt: { $gte: cutoff },
    })
      .sort({ createdAt: 1 })
      .lean();

    const rows = messages.map((m: any) =>
      sanitizeCsvRecord({
        Timestamp: m.createdAt ? new Date(m.createdAt).toISOString() : '',
        Direction: m.direction || '',
        SenderType: m.senderType || '',
        SenderName: m.senderName || '',
        MessageType: m.messageType || 'text',
        Status: m.status || '',
        InternalNote: m.isInternalNote ? 'YES' : 'NO',
        Content: m.content || '',
        MediaUrl: m.mediaUrl || '',
        WhatsAppMessageId: m.whatsappMessageId || '',
      })
    );

    const safeName = String(maskedCustomer.name || maskedCustomer.phone || 'chat').replace(/[^a-z0-9_-]+/gi, '_');
    const fileName = `${safeName}_chats_30d_${Date.now()}.csv`;
    const csvContent = '\uFEFF' + csvStringify(rows.map(sanitizeCsvRecord), { header: true });

    if (String(req.query.format || req.body?.format || '').toLowerCase() === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      return res.status(200).send(csvContent);
    }

    return res.status(200).json({
      success: true,
      customerId: customer._id.toString(),
      customerName: maskedCustomer.name,
      phone: maskedCustomer.phone,
      rangeDays,
      messageCount: rows.length,
      fileName,
      mimeType: 'text/csv; charset=utf-8',
      exportedAt: new Date().toISOString(),
      csvContent,
      messages: rows,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 4b. POST /api/customers/:id/collaborators : Update Chat Collaborators ────
router.post('/:id/collaborators', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot modify collaborators.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const parse = CollaboratorsSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true }
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const requestedIds = Array.from(
      new Set(parse.data.collaboratorIds.filter((id) => mongoose.Types.ObjectId.isValid(id)))
    );

    const validAgents = requestedIds.length
      ? await User.find({
          _id: { $in: requestedIds.map((id) => new mongoose.Types.ObjectId(id)) },
          tenantId,
          isActive: true,
        })
          .select('_id name email isOnline presenceStatus avatarBadge')
          .lean()
      : [];

    customer.collaborators = validAgents.map((a) => a._id as mongoose.Types.ObjectId);
    await customer.save();

    const populatedCustomer = await Customer.findOne({ _id: customer._id, tenantId })
      .populate('assignedTo', 'name email isOnline presenceStatus avatarBadge assignedChannelId')
      .populate('collaborators', 'name email isOnline presenceStatus avatarBadge')
      .lean();

    const namesLabel = validAgents.map((a) => a.name).join(', ');
    await createSystemTimelineEvent({
      tenantId,
      customerId: customer._id,
      phoneNumberId: customer.lastChannelPhoneNumberId || 'system',
      channelLabel: customer.channelLabel,
      content: validAgents.length > 0 ? `Collaborators: ${namesLabel}` : 'Collaborators cleared',
      interactiveData: {
        kind: 'collaborators',
        collaboratorNames: validAgents.map((a) => a.name),
      },
      customerSummary: {
        name: customer.name,
        phone: customer.phone,
        chatStatus: customer.chatStatus,
        channelLabel: customer.channelLabel,
        lastChannelPhoneNumberId: customer.lastChannelPhoneNumberId,
        assignedTo: customer.assignedTo,
        collaborators: customer.collaborators,
      },
    });

    await broadcastRealtimeEvent(tenantId, 'customer:updated', {
      customerId: customer._id,
      customer: populatedCustomer,
    });

    return res.status(200).json({
      message: 'Collaborators updated.',
      collaborators: validAgents,
      customer: populatedCustomer,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 5. DELETE /api/customers/:id :  Soft Delete ──────────────────────────────
router.delete('/:id', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid customer ID.' });
  }

  try {
    const customer = await Customer.findOneAndUpdate(
      { _id: req.params.id, tenantId, isDeleted: { $ne: true } },
      { $set: { isDeleted: true, deletedAt: new Date() } },
      { new: true }
    );

    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    // Also mark messages as soft-deleted
    await Message.updateMany(
      { customerId: customer._id, tenantId },
      { $set: { isDeleted: true, deletedAt: new Date() } }
    );

    // Deleting from Contacts does NOT delete from Developer Universal Database:
    // clear linked customerId so Database shows "Add to Contacts" option.
    const linkedLeadId = customer.customFields?.get('leadId');
    await RealEstateLead.updateMany(
      {
        tenantId,
        $or: [
          { customerId: customer._id.toString() },
          ...(linkedLeadId && mongoose.Types.ObjectId.isValid(String(linkedLeadId))
            ? [{ _id: linkedLeadId }]
            : [])
        ]
      },
      { $unset: { customerId: 1 } }
    ).catch(() => {});

    await broadcastRealtimeEvent(tenantId, 'customer:deleted', { customerId: customer._id });
    await broadcastRealtimeEvent(tenantId, 'clients:updated', { action: 'contact_deleted' });

    return res.status(200).json({ message: `Customer ${customer.phone} soft deleted.` });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 5a. DELETE /api/customers/:id/messages : Delete/Clear Chat Messages ──────
router.delete('/:id/messages', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true }
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    // Mark messages as soft-deleted
    await Message.updateMany(
      { customerId: customer._id, tenantId, isDeleted: { $ne: true } },
      { $set: { isDeleted: true, deletedAt: new Date() } }
    );

    await broadcastRealtimeEvent(tenantId, 'chat:cleared', { customerId: customer._id });

    return res.status(200).json({ message: 'Chat history cleared successfully.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 5b. POST /api/customers/:id/messages/:messageId/react : Message Reaction ─
router.post('/:id/messages/:messageId/react', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true }
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    // Validate 24-hour customer window
    const lastInboundMsg = await Message.findOne({
      tenantId,
      customerId: customer._id,
      direction: 'inbound',
      isDeleted: { $ne: true }
    }).sort({ createdAt: -1 });

    const lastInboundTime = lastInboundMsg ? new Date(lastInboundMsg.createdAt).getTime() : 0;
    const isWindowOpen = Date.now() - lastInboundTime < 24 * 60 * 60 * 1000;

    if (!isWindowOpen) {
      return res.status(400).json({
        error: 'Customer 24-hour service window is closed. Reactions can only be dispatched during an active 24h window.',
        code: 'WINDOW_CLOSED'
      });
    }

    const { reaction } = req.body;
    const updated = await Message.findOneAndUpdate(
      { _id: req.params.messageId, customerId: customer._id, tenantId },
      { $set: { agentReaction: reaction || null } },
      { new: true }
    );

    if (!updated) return res.status(404).json({ error: 'Message not found.' });

    // WhatsApp Cloud API Outbound Reaction Dispatch
    const targetWamid = updated.whatsappMessageId;
    if (targetWamid) {
      try {
        const tenantDoc = await Tenant.findById(tenantId);
        if (tenantDoc && tenantDoc.channels && tenantDoc.channels.length > 0) {
          const channel = tenantDoc.channels.find(c => c.phoneNumberId === updated.phoneNumberId)
            || tenantDoc.channels.find(c => c.isDefault)
            || tenantDoc.channels[0];

          if (channel && channel.accessToken && (customer.phone || customer.bsuid)) {
            const cleanPhone = customer.phone ? customer.phone.replace(/[^0-9]/g, '') : '';
            const targetBsuid = !cleanPhone ? String(customer.bsuid || '').trim() : '';
            const REACTION_EMOJI_MAP: Record<string, string> = {
              thumbs_up: '\u{1F44D}',
              heart: '\u{2764}\u{FE0F}',
              laugh: '\u{1F602}',
              surprised: '\u{1F62E}',
              sad: '\u{1F622}',
              praying: '\u{1F64F}'
            };
            const emojiToSend = reaction ? (REACTION_EMOJI_MAP[reaction] || '') : '';

            if (channel.accessToken.includes('Demo') || channel.accessToken.startsWith('mock_')) {
              console.log(`[Reaction Simulated] Dispatched reaction "${reaction}" (emoji: "${emojiToSend}") for wamid: ${targetWamid}`);
            } else {
              const metaGraphVersion = (process.env.META_GRAPH_API_VERSION || 'v24.0').trim() || 'v24.0';
              const url = `https://graph.facebook.com/${metaGraphVersion}/${channel.phoneNumberId}/messages`;
              await axios.post(
                url,
                {
                  messaging_product: 'whatsapp',
                  recipient_type: 'individual',
                  ...(cleanPhone ? { to: cleanPhone } : { recipient: targetBsuid }),
                  type: 'reaction',
                  reaction: {
                    message_id: targetWamid,
                    emoji: emojiToSend
                  }
                },
                {
                  headers: {
                    Authorization: `Bearer ${channel.accessToken}`,
                    'Content-Type': 'application/json'
                  },
                  timeout: 8000
                }
              );
              console.log(`[Reaction Sent] Dispatched reaction "${reaction}" to Meta for wamid: ${targetWamid}`);
            }
          }
        }
      } catch (metaErr: any) {
        console.error('[WhatsApp Cloud API Reaction Error]:', metaErr.response?.data?.error || metaErr.message);
      }
    }

    await broadcastRealtimeEvent(tenantId, 'message:reaction', {
      customerId: customer._id,
      messageId: updated._id,
      agentReaction: updated.agentReaction
    });

    return res.status(200).json({ success: true, message: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 5c. DELETE /api/customers/:id/messages/:messageId : Delete Single Message ─
router.delete('/:id/messages/:messageId', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true },
    })
      .select('assignedTo collaborators lastChannelPhoneNumberId chatQueue')
      .lean();
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const deleted = await Message.findOneAndUpdate(
      { _id: req.params.messageId, customerId: req.params.id, tenantId },
      { $set: { isDeleted: true, deletedAt: new Date() } },
      { new: true }
    );

    if (!deleted) return res.status(404).json({ error: 'Message not found.' });

    await broadcastRealtimeEvent(tenantId, 'message:deleted', {
      customerId: req.params.id,
      messageId: deleted._id,
      assignedTo: customer.assignedTo,
      collaborators: customer.collaborators,
      lastChannelPhoneNumberId: customer.lastChannelPhoneNumberId,
      chatQueue: customer.chatQueue,
    });

    return res.status(200).json({ success: true, messageId: deleted._id });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 5d. POST /api/customers/:id/messages/:messageId/forward : Forward Message ─
router.post('/:id/messages/:messageId/forward', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const sourceCustomer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true },
    }).lean();
    if (!sourceCustomer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer: sourceCustomer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const sourceMsg = await Message.findOne({
      _id: req.params.messageId,
      customerId: req.params.id,
      tenantId,
      isDeleted: { $ne: true },
    }).lean();
    if (!sourceMsg) return res.status(404).json({ error: 'Source message not found.' });
    if (sourceMsg.isInternalNote) {
      return res.status(403).json({ error: 'Internal team notes cannot be forwarded externally.' });
    }

    const targetIds: string[] = Array.isArray(req.body?.targetCustomerIds)
      ? req.body.targetCustomerIds.map(String).filter((id: string) => mongoose.Types.ObjectId.isValid(id))
      : req.body?.targetCustomerId && mongoose.Types.ObjectId.isValid(String(req.body.targetCustomerId))
      ? [String(req.body.targetCustomerId)]
      : [];

    if (targetIds.length === 0) {
      return res.status(400).json({ error: 'At least one targetCustomerId is required.' });
    }

    const targets = await Customer.find({
      _id: { $in: targetIds.map((id) => new mongoose.Types.ObjectId(id)) },
      tenantId: new mongoose.Types.ObjectId(tenantId),
      isDeleted: { $ne: true },
    });

    const results: Array<{ customerId: string; ok: boolean; error?: string }> = [];
    for (const target of targets) {
      if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer: target, podUserIds: visCtx.podUserIds })) {
        results.push({ customerId: target._id.toString(), ok: false, error: 'Access denied: target conversation is outside your visibility scope.' });
        continue;
      }
      try {
        const mt = String(sourceMsg.messageType || 'text');
        const dispatchMediaType = ['image', 'video', 'document', 'audio'].includes(mt)
          ? (mt as 'image' | 'video' | 'document' | 'audio')
          : undefined;
        await sendWhatsAppSmartMessage({
          tenantId,
          customerId: target._id.toString(),
          customText: sourceMsg.content || undefined,
          ...(sourceMsg.mediaUrl && dispatchMediaType ? { mediaUrl: sourceMsg.mediaUrl, mediaType: dispatchMediaType } : {}),
          ...(mt === 'location' && (sourceMsg as any).location ? { location: (sourceMsg as any).location } : {}),
          senderRole: 'agent',
          senderId: req.user?.userId,
          senderName: req.user?.email?.split('@')[0] || 'Agent',
        });
        results.push({ customerId: target._id.toString(), ok: true });
      } catch (err: any) {
        results.push({ customerId: target._id.toString(), ok: false, error: err?.message || 'Forward failed' });
      }
    }

    return res.status(200).json({
      success: results.some((r) => r.ok),
      forwardedCount: results.filter((r) => r.ok).length,
      results,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 5b. PUT /api/customers/:id/block : Toggle Block / Unblock ────────────────
router.put('/:id/block', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot modify contacts.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true }
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const shouldBlock = req.body.blocked !== undefined ? Boolean(req.body.blocked) : !customer.optOut;
    customer.optOut = shouldBlock;
    await customer.save();

    await broadcastRealtimeEvent(tenantId, 'customer:updated', {
      customerId: customer._id,
      customer
    });

    return res.status(200).json({
      message: shouldBlock ? `Customer ${customer.phone} blocked.` : `Customer ${customer.phone} unblocked.`,
      customer
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 6. POST /api/customers/import :  CSV / JSON Bulk Import ───────────────────
router.post('/import', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot import contacts.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    let records: any[] = [];

    // Support both raw CSV text or JSON array in body
    if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
      records = csvParse(req.body.toString(), {
        columns: true,
        skip_empty_lines: true,
        trim: true
      });
    } else if (Array.isArray(req.body.customers)) {
      records = req.body.customers;
    } else {
      return res.status(400).json({ error: 'Send either CSV text payload or JSON { customers: [...] }' });
    }

    if (records.length === 0) {
      return res.status(400).json({ error: 'No valid records found in upload.' });
    }

    if (records.length > 5000) {
      return res.status(400).json({ error: 'Batch import limit is 5,000 contacts per request.' });
    }

    const batchDefaultTags = normalizeTagsList(req.body?.defaultTags ?? req.query.defaultTags);
    const shouldVerifyWhatsApp = req.query.verifyWhatsApp === 'true' || req.body?.verifyWhatsApp === true;
    const defaultChannel = shouldVerifyWhatsApp
      ? (await Tenant.findById(tenantId))?.channels?.[0]
      : undefined;

    const bodyObj =
      typeof req.body === 'object' && req.body !== null && !Buffer.isBuffer(req.body)
        ? req.body
        : {};
    const activeImportVertical = normalizeCustomerVertical(
      req.headers['x-active-vertical'] ?? bodyObj.vertical ?? req.query?.vertical
    );
    const isReClientsImport =
      activeImportVertical === 'developer_os' || activeImportVertical === 'broker_os';
    const isSalonImport = await isSalonCustomerSyncTenant(tenantId, activeImportVertical);
    const importBranchId =
      typeof req.headers['x-branch-id'] === 'string' && req.headers['x-branch-id'].trim()
        ? req.headers['x-branch-id'].trim()
        : 'main';
    const importClientsVert: 'developer_os' | 'broker_os' =
      activeImportVertical === 'broker_os' ? 'broker_os' : 'developer_os';

    const visCtx = await resolveVisibilityContext(req, tenantId);

    let createdCount = 0;
    let updatedCount = 0;
    const errors: any[] = [];
    const devCustomersToSync: any[] = [];
    const salonCustomersToSync: any[] = [];

    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      const rawPhone = (row.phone || row.Phone || row.mobile || row.Mobile || '').toString();
      const phone = normalizeE164Phone(rawPhone);
      if (!phone || phone.length < 8) {
        errors.push({ row: i + 1, error: 'Missing or invalid phone number' });
        continue;
      }

      const explicitName = (row.name || row.Name || row.fullName || '').toString().trim();
      const nameForNew = explicitName || phone;
      const email = (row.email || row.Email || '').toString().trim();
      const rowTags = normalizeTagsList(row.tags ?? row.Tags);
      const tags = Array.from(new Set([...rowTags, ...batchDefaultTags]));
      const sanitizedRowCustomFields = extractSanitizedImportCustomFields(row.customFields);

      // Optional WhatsApp verification on import
      if (shouldVerifyWhatsApp && defaultChannel) {
        const check = await checkWhatsAppNumberExists(phone, defaultChannel);
        if (!check.isOnWhatsApp) {
          errors.push({ row: i + 1, phone, error: `Recipient is not on WhatsApp: ${check.error}` });
          continue;
        }
      }

      try {
        const existing = await Customer.findOne({ tenantId, phone });
        if (existing) {
          if (
            !canUserViewCustomer({
              user: visCtx.user,
              tenant: visCtx.tenant,
              customer: existing,
              podUserIds: visCtx.podUserIds,
            })
          ) {
            errors.push({ row: i + 1, phone, error: 'Access denied: contact is outside your visibility scope.' });
            continue;
          }

          const existingDigits = String(existing.name || '').replace(/[^0-9]/g, '');
          const phoneDigits = phone.replace(/[^0-9]/g, '');
          const hasNonPhoneName =
            Boolean(existing.name && existing.name.trim()) &&
            existing.name.trim() !== existing.phone &&
            existingDigits !== phoneDigits;
          const importedIsPhoneFallback =
            !explicitName ||
            explicitName === phone ||
            explicitName.replace(/[^0-9]/g, '') === phoneDigits;
          if (explicitName && (!hasNonPhoneName || !importedIsPhoneFallback)) {
            existing.name = explicitName;
          } else if (!existing.name || !existing.name.trim()) {
            existing.name = nameForNew;
          }

          const rowOptOutRaw = row.optOut ?? row.opt_out ?? row.OptOut;
          const rowWantsOptOut = rowOptOutRaw === true || String(rowOptOutRaw || '').toLowerCase() === 'true';
          const rowWantsOptIn = rowOptOutRaw === false || String(rowOptOutRaw || '').toLowerCase() === 'false';
          const hasReOptInProof =
            Boolean((row.reOptInProof || row.optInProof || '').toString().trim()) &&
            (row.optInConfirmed === true ||
              String(row.optInConfirmed || '').toLowerCase() === 'true' ||
              Boolean((row.optInTimestamp || row.reOptInTimestamp || '').toString().trim()));
          if (rowWantsOptOut) {
            existing.optOut = true;
          } else if (existing.optOut && rowWantsOptIn && hasReOptInProof) {
            existing.optOut = false;
          }

          if (email) existing.email = email;
          if (tags.length > 0) {
            existing.tags = Array.from(new Set([...existing.tags, ...tags]));
          }
          if (existing.isDeleted) {
            existing.isDeleted = false;
            existing.deletedAt = undefined;
          }
          if (Object.keys(sanitizedRowCustomFields).length > 0) {
            if (!existing.customFields) existing.customFields = new Map();
            for (const [cfKey, cfVal] of Object.entries(sanitizedRowCustomFields)) {
              existing.customFields.set(cfKey, cfVal);
            }
          }
          if (activeImportVertical) {
            if (!existing.customFields) existing.customFields = new Map();
            existing.customFields.set('vertical', activeImportVertical);
          }
          await existing.save();
          if (isReClientsImport) devCustomersToSync.push(existing);
          if (isSalonImport) salonCustomersToSync.push(existing);
          updatedCount++;
        } else {
          const rowCustomFields = new Map<string, any>();
          for (const [cfKey, cfVal] of Object.entries(sanitizedRowCustomFields)) {
            rowCustomFields.set(cfKey, cfVal);
          }
          if (activeImportVertical) {
            rowCustomFields.set('vertical', activeImportVertical);
          }
          if (isReClientsImport) {
            rowCustomFields.set('recordType', 'database');
          }
          const createdDoc = await Customer.create({
            tenantId,
            phone,
            name: nameForNew,
            email: email || undefined,
            tags,
            optOut: row.optOut === true || String(row.optOut || '').toLowerCase() === 'true',
            chatStatus: 'open',
            leadStage: 'new_lead',
            lastInteraction: new Date(),
            ...(rowCustomFields.size > 0 ? { customFields: rowCustomFields } : {})
          });
          if (isReClientsImport) devCustomersToSync.push(createdDoc);
          if (isSalonImport) salonCustomersToSync.push(createdDoc);
          createdCount++;
        }
      } catch (rowErr: any) {
        errors.push({ row: i + 1, phone, error: rowErr.message });
      }
    }

    if (isReClientsImport && devCustomersToSync.length > 0) {
      for (let i = 0; i < devCustomersToSync.length; i += 20) {
        await Promise.all(
          devCustomersToSync
            .slice(i, i + 20)
            .map((c) =>
              syncCustomerToDeveloperDatabase(c, {
                batchName: 'Contacts CSV Import',
                vertical: importClientsVert
              }).catch(() => null)
            )
        );
      }
      await broadcastRealtimeEvent(tenantId, 'clients:updated', { action: 'contacts_csv_import' });
    }

    if (isSalonImport && salonCustomersToSync.length > 0) {
      for (let i = 0; i < salonCustomersToSync.length; i += 20) {
        await Promise.all(
          salonCustomersToSync
            .slice(i, i + 20)
            .map((c) =>
              syncCustomerToSalonClient(c, {
                branchId: importBranchId,
                skipBroadcast: true,
              }).catch(() => null)
            )
        );
      }
      await broadcastRealtimeEvent(tenantId, 'salon:clients_updated', { action: 'contacts_csv_import' });
    }

    await broadcastRealtimeEvent(tenantId, 'customer:updated', { bulk: true });

    return res.status(200).json({
      message: `Import processed. Created: ${createdCount}, Updated: ${updatedCount}, Errors: ${errors.length}`,
      createdCount,
      updatedCount,
      errorsCount: errors.length,
      errors: errors.slice(0, 50) // Return first 50 errors if any
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

function normalizeCustomFields(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (raw instanceof Map) {
    return Object.fromEntries(Array.from(raw.entries()));
  }
  if (typeof raw === 'object') {
    return { ...(raw as Record<string, any>) };
  }
  return {};
}

// ── 7. GET /api/customers/export/csv : Enriched Directory & CRM Export ──────
router.get('/export/csv', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const tId = new mongoose.Types.ObjectId(tenantId);
    const query: any = { tenantId: tId, isDeleted: { $ne: true } };
    const andClauses: any[] = [];

    if (req.query.customerId && mongoose.Types.ObjectId.isValid(String(req.query.customerId))) {
      query._id = new mongoose.Types.ObjectId(String(req.query.customerId));
    }

    await applyAgentQueueScope(req, query, req.query.chatQueue);
    const visCtx = await resolveVisibilityContext(req, tenantId);
    const isAdmin = req.user?.role === 'TENANT_ADMIN' || req.user?.role === 'SUPER_ADMIN';
    if ((isAdmin && visCtx.user?.canExportCsv === false) || (!isAdmin && visCtx.user?.canExportCsv !== true)) {
      return res.status(403).json({ error: 'Access denied: CSV export permission is disabled for your account.' });
    }
    if (!isAdmin && (visCtx.tenant as any)?.vertical === 'salon') {
      const policy = await getEffectiveSalonPolicy(tenantId);
      if (policy.restrictCsvExportToAdmins) {
        return res.status(403).json({ error: 'Access denied: CSV export is restricted to administrators by Salon Policy.' });
      }
    }
    const visFilter = buildVisibilityFilterForUser({
      user: visCtx.user,
      tenant: visCtx.tenant,
      podUserIds: visCtx.podUserIds,
    });
    if (Object.keys(visFilter).length > 0) {
      andClauses.push(visFilter);
    }

    let parsedDynamicRules: any = req.body?.dynamicRules;
    if (!parsedDynamicRules && req.query.dynamicRules) {
      if (typeof req.query.dynamicRules === 'string') {
        try {
          parsedDynamicRules = JSON.parse(req.query.dynamicRules);
        } catch {
          parsedDynamicRules = null;
        }
      } else if (typeof req.query.dynamicRules === 'object') {
        parsedDynamicRules = req.query.dynamicRules;
      }
    }
    if (
      parsedDynamicRules?.conditions &&
      Array.isArray(parsedDynamicRules.conditions) &&
      parsedDynamicRules.conditions.length > 0
    ) {
      const ruleClause = buildBroadcastGroupCustomerQuery({
        type: 'dynamic',
        customerIds: [],
        dynamicRules: {
          match: String(parsedDynamicRules.logic || parsedDynamicRules.match || 'AND').toUpperCase() === 'OR' ? 'any' : 'all',
          conditions: parsedDynamicRules.conditions,
        },
      } as any);
      if (Object.keys(ruleClause).length > 0) {
        andClauses.push(ruleClause);
      }
    }

    if (req.query.assignedTo && req.query.assignedTo !== 'all') {
      const assignedToVal = String(req.query.assignedTo);
      if (assignedToVal === 'unassigned') {
        andClauses.push({ $or: [{ assignedTo: { $exists: false } }, { assignedTo: null }] });
      } else if (assignedToVal === 'me') {
        if (req.user?.userId && mongoose.Types.ObjectId.isValid(req.user.userId)) {
          query.assignedTo = new mongoose.Types.ObjectId(req.user.userId);
        }
      } else if (mongoose.Types.ObjectId.isValid(assignedToVal)) {
        query.assignedTo = new mongoose.Types.ObjectId(assignedToVal);
      }
    }

    if (
      typeof req.query.sourceChannel === 'string' &&
      req.query.sourceChannel.trim() &&
      req.query.sourceChannel !== 'all'
    ) {
      query.sourceChannel = req.query.sourceChannel.trim();
    }

    const exportFromDate = parseFilterDate(req.query.dateFrom, false);
    const exportToDate = parseFilterDate(req.query.dateTo, true);
    const exportDateRange: Record<string, Date> = {};
    if (exportFromDate) exportDateRange.$gte = exportFromDate;
    if (exportToDate) exportDateRange.$lte = exportToDate;
    if (Object.keys(exportDateRange).length > 0) {
      andClauses.push({
        $or: [{ lastInteraction: exportDateRange }, { createdAt: exportDateRange }],
      });
    }

    if (req.query.leadStage && req.query.leadStage !== 'all') {
      query.leadStage = req.query.leadStage;
    }

    const rawStatus = req.query.chatStatus ?? req.query.status;
    if (rawStatus) {
      const statuses = (Array.isArray(rawStatus) ? rawStatus : String(rawStatus).split(','))
        .map(s => String(s).trim())
        .filter(s => s && s !== 'all');
      if (statuses.length === 1) {
        query.chatStatus = statuses[0];
      } else if (statuses.length > 1) {
        query.chatStatus = { $in: statuses };
      }
    }

    const rawTagsInput: string[] = [];
    const pushRawTags = (val: unknown) => {
      if (Array.isArray(val)) {
        val.forEach(pushRawTags);
      } else if (typeof val === 'string') {
        val.split(',').forEach(part => {
          const trimmed = part.trim();
          if (trimmed && trimmed !== 'all') rawTagsInput.push(trimmed);
        });
      }
    };
    pushRawTags(req.query.tags);
    pushRawTags(req.query.tag);
    const uniqueTags = Array.from(new Set(rawTagsInput));
    if (uniqueTags.length > 0) {
      const tagMatch = String(req.query.tagMatch || 'any').toLowerCase() === 'all' ? 'all' : 'any';
      query.tags = tagMatch === 'all' ? { $all: uniqueTags } : { $in: uniqueTags };
    }

    if (req.query.slaBreachedOnly === 'true' || req.query.slaBreached === 'true') {
      query.slaBreached = true;
    }

    if (req.query.optOutMode === 'active_only') {
      query.optOut = { $ne: true };
    } else if (req.query.optOutMode === 'opted_out') {
      query.optOut = true;
    }

    const now = new Date();
    if (req.query.sessionWindow === 'active') {
      query.lastMessageReceivedAt = { $gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) };
    } else if (req.query.sessionWindow === 'expired') {
      andClauses.push({
        $or: [
          { lastMessageReceivedAt: { $lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) } },
          { lastMessageReceivedAt: { $exists: false } }
        ]
      });
    }

    if (req.query.inactiveDays && Number(req.query.inactiveDays) > 0) {
      const threshold = new Date(now.getTime() - Number(req.query.inactiveDays) * 24 * 60 * 60 * 1000);
      query.lastInteraction = { $lt: threshold };
    }

    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const trimmedCsvSearch = req.query.search.trim();
      if (isMaskedPhoneProbeQuery(trimmedCsvSearch, visCtx.user)) {
        return res.status(403).json({
          error: 'Partial or regex phone number search is disabled while phone masking is active.',
          code: 'PHONE_SEARCH_MASKED',
        });
      }
      const searchRegex = new RegExp(escapeRegex(trimmedCsvSearch), 'i');
      const allowPhoneSearch = !visCtx.user?.maskPhoneNumbers || isAdminRole(visCtx.user?.role);
      andClauses.push({
        $or: allowPhoneSearch
          ? [{ name: searchRegex }, { phone: searchRegex }, { email: searchRegex }]
          : [{ name: searchRegex }]
      });
    }

    if (andClauses.length > 0) {
      query.$and = [...(Array.isArray(query.$and) ? query.$and : []), ...andClauses];
    }
    await applyVerticalCustomerFilter(req, query);

    const customers = await Customer.find(query)
      .populate('assignedTo', 'name email')
      .populate('collaborators', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    const customerIds = customers.map((c) => c._id);
    const verticalHint =
      typeof req.query.vertical === 'string'
        ? req.query.vertical
        : typeof req.headers['x-active-vertical'] === 'string'
        ? req.headers['x-active-vertical']
        : undefined;

    const [callStats, msgStats, analyticsMap] = customerIds.length
      ? await Promise.all([
          CallRecord.aggregate([
            { $match: { tenantId: tId, customerId: { $in: customerIds } } },
            { $sort: { createdAt: -1 } },
            {
              $group: {
                _id: '$customerId',
                callCount: { $sum: 1 },
                latestSummary: { $first: '$summary' },
                latestOutcome: { $first: '$outcome' },
                latestSentiment: { $first: '$sentiment' },
                latestCallAt: { $first: '$createdAt' },
              },
            },
          ]),
          Message.aggregate([
            { $match: { tenantId: tId, customerId: { $in: customerIds }, isDeleted: { $ne: true } } },
            { $sort: { createdAt: -1 } },
            {
              $group: {
                _id: '$customerId',
                messageCount: { $sum: 1 },
                latestMessage: { $first: '$content' },
                latestDirection: { $first: '$direction' },
              },
            },
          ]),
          buildCustomerOperationalAnalyticsMap(tenantId, customers, verticalHint),
        ])
      : [[], [], new Map()];

    const callByCustomer = new Map(callStats.map((item: any) => [String(item._id), item]));
    const msgByCustomer = new Map(msgStats.map((item: any) => [String(item._id), item]));

    const rows = customers.map((rawC: any) => {
      const c = applyCustomerPrivacyMask(rawC, visCtx.user);
      const cf = normalizeCustomFields(c.customFields);
      const calls = callByCustomer.get(String(c._id));
      const msgs = msgByCustomer.get(String(c._id));
      const op = analyticsMap.get(String(c._id));
      const assignedObj = c.assignedTo && typeof c.assignedTo === 'object' ? c.assignedTo : null;
      const customExtra = Object.entries(cf)
        .filter(([k]) => !['budgetRange', 'assignedStaffName', 'source', 'batchName', 'interestedProject'].includes(k))
        .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v ?? '')}`)
        .join(' | ');

      return {
        CustomerId: String(c._id),
        Name: c.name || '',
        WhatsAppName: c.whatsappName || '',
        Phone: c.phone || '',
        Email: c.email || '',
        Status: c.chatStatus || '',
        LeadStage: c.leadStage || '',
        ClientSegment: op?.loyaltyAndProfile.segment || '',
        MembershipTier: op?.loyaltyAndProfile.membershipTier || 'None',
        LoyaltyPoints: op?.loyaltyAndProfile.loyaltyPoints ?? 0,
        WalletBalanceINR: op?.loyaltyAndProfile.walletBalance ?? 0,
        LifetimeSpendLTV: op?.ltvFormatted || cf.budgetRange || formatInrCurrency(0),
        LTVSource: op?.ltvSource || 'none',
        TotalAppointments: op?.appointments.total ?? 0,
        CompletedVisits: op?.loyaltyAndProfile.totalVisits ?? 0,
        UpcomingAppointments: op?.appointments.upcoming ?? 0,
        CancelledOrNoShow: op?.appointments.cancelledOrNoShow ?? 0,
        LastAppointmentDate: op?.appointments.lastAppointmentAt || '',
        LastServiceOrVisit: op?.appointments.lastService || '',
        NextUpcomingAppointment: op?.appointments.nextAppointmentAt || '',
        NextScheduledService: op?.appointments.nextService || '',
        InvoicesTotal: op?.billing.invoicesCount ?? 0,
        PaidInvoicesCount: op?.billing.paidCount ?? 0,
        TotalPaidAmountINR: op?.billing.totalPaidAmount ?? 0,
        PendingInvoicesCount: op?.billing.pendingCount ?? 0,
        PendingDueAmountINR: op?.billing.pendingDueAmount ?? 0,
        PreferredPaymentMethod: op?.billing.preferredPaymentMethod || '',
        LastPaymentDate: op?.billing.lastPaymentAt || '',
        ActivePackages: op?.loyaltyAndProfile.activePackages.join('; ') || '',
        ConsentFormsCount: op?.loyaltyAndProfile.formsCount ?? 0,
        SignedFormsCount: op?.loyaltyAndProfile.signedFormsCount ?? 0,
        AllergiesAndPatchAlerts: op?.loyaltyAndProfile.allergiesOrAlerts || '',
        WaitlistCount: op?.loyaltyAndProfile.waitlistCount ?? 0,
        TreatmentNotes: op?.loyaltyAndProfile.treatmentNotes || '',
        ChatQueue: c.chatQueue || '',
        ChannelLabel: c.channelLabel || '',
        Labels: (c.tags || []).join('; '),
        PreferredStaff: op?.loyaltyAndProfile.preferredStaff || cf.assignedStaffName || assignedObj?.name || '',
        SourceChannel: cf.source || '',
        BatchName: cf.batchName || '',
        InterestedServiceOrProject: cf.interestedProject || '',
        OptOut: c.optOut ? 'YES' : 'NO',
        SLABreached: c.slaBreached ? 'YES' : 'NO',
        MessageCount: msgs?.messageCount || 0,
        LatestMessageSummary: msgs?.latestMessage ? String(msgs.latestMessage).replace(/\s+/g, ' ').slice(0, 160) : '',
        CallCount: calls?.callCount || 0,
        LatestCallSummary: calls?.latestSummary ? String(calls.latestSummary).replace(/\s+/g, ' ') : '',
        LatestCallOutcome: calls?.latestOutcome || '',
        LatestCallSentiment: calls?.latestSentiment || '',
        CustomFields: customExtra,
        LastMessageReceivedAt: c.lastMessageReceivedAt ? new Date(c.lastMessageReceivedAt).toISOString() : '',
        LastMessageSentAt: c.lastMessageSentAt ? new Date(c.lastMessageSentAt).toISOString() : '',
        LastInteraction: c.lastInteraction ? new Date(c.lastInteraction).toISOString() : '',
        CreatedAt: c.createdAt ? new Date(c.createdAt).toISOString() : '',
      };
    });

    const csvContent = '\uFEFF' + csvStringify(rows.map(sanitizeCsvRecord), { header: true });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="customers_${Date.now()}.csv"`);
    return res.status(200).send(csvContent);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 7b. GET /api/customers/:id/export : Full Single-Client Dossier (Profile + CRM + Calls + Webhook Messages) ──
router.get('/:id/export', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid customer ID.' });
    }
    const tId = new mongoose.Types.ObjectId(tenantId);
    const cId = new mongoose.Types.ObjectId(req.params.id);

    const rawCustomer: any = await Customer.findOne({ _id: cId, tenantId: tId, isDeleted: { $ne: true } })
      .populate('assignedTo', 'name email')
      .lean();
    if (!rawCustomer) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    const visCtx = await resolveVisibilityContext(req, tenantId);
    const isAdmin = req.user?.role === 'TENANT_ADMIN' || req.user?.role === 'SUPER_ADMIN';
    if ((isAdmin && visCtx.user?.canExportCsv === false) || (!isAdmin && visCtx.user?.canExportCsv !== true)) {
      return res.status(403).json({ error: 'Access denied: CSV/dossier export permission is disabled for your account.' });
    }
    if (!isAdmin && (visCtx.tenant as any)?.vertical === 'salon') {
      const policy = await getEffectiveSalonPolicy(tenantId);
      if (policy.restrictCsvExportToAdmins) {
        return res.status(403).json({ error: 'Access denied: CSV/dossier export is restricted to administrators by Salon Policy.' });
      }
    }
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer: rawCustomer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }
    const customer: any = applyCustomerPrivacyMask(rawCustomer, visCtx.user);

    const verticalHint =
      typeof req.query.vertical === 'string'
        ? req.query.vertical
        : typeof req.headers['x-active-vertical'] === 'string'
        ? req.headers['x-active-vertical']
        : undefined;

    const [calls, messages, analyticsMap] = await Promise.all([
      CallRecord.find({
        tenantId: tId,
        $or: [{ customerId: cId }, ...(customer.phone ? [{ phone: customer.phone }] : [])],
      })
        .sort({ createdAt: -1 })
        .lean(),
      Message.find({
        tenantId: tId,
        customerId: cId,
        isDeleted: { $ne: true },
      })
        .sort({ createdAt: 1 })
        .lean(),
      buildCustomerOperationalAnalyticsMap(tenantId, [customer], verticalHint),
    ]);

    const cf = normalizeCustomFields(customer.customFields);
    const assignedObj = customer.assignedTo && typeof customer.assignedTo === 'object' ? customer.assignedTo : null;
    const analytics = analyticsMap.get(String(customer._id)) || null;

    if (String(req.query.format || '').toLowerCase() === 'json') {
      return res.status(200).json({
        customer: {
          ...customer,
          customFields: cf,
        },
        analytics,
        calls,
        messages,
      });
    }

    const lines: string[][] = [
      ['SECTION', 'FIELD / TIMESTAMP', 'VALUE / DIRECTION', 'DETAILS / STATUS', 'METADATA / MEDIA / TRANSCRIPT'],
      ['CLIENT PROFILE', 'Customer ID', String(customer._id), customer.chatStatus || '', ''],
      ['CLIENT PROFILE', 'Name', customer.name || '', customer.whatsappName ? `WhatsApp: ${customer.whatsappName}` : '', ''],
      ['CLIENT PROFILE', 'Phone', customer.phone || (customer.whatsappUsername ? `@${customer.whatsappUsername}` : customer.bsuid || ''), customer.channelLabel || '', ''],
      ['CLIENT PROFILE', 'Email', customer.email || '', '', ''],
      ['CLIENT PROFILE', 'Segment & Status', `Status: ${customer.chatStatus || 'open'}`, `Stage: ${customer.leadStage || 'new_lead'} | Queue: ${customer.chatQueue || 'General'}`, `SLA Breached: ${customer.slaBreached ? 'YES' : 'NO'} | OptOut: ${customer.optOut ? 'YES' : 'NO'}`],
      ['CLIENT PROFILE', 'Labels / Tags', (customer.tags || []).join(', ') || 'None', '', ''],
      ['CLIENT PROFILE', 'Created At', customer.createdAt ? new Date(customer.createdAt).toISOString() : '', `Last Interaction: ${customer.lastInteraction ? new Date(customer.lastInteraction).toISOString() : 'N/A'}`, `24h Last Inbound: ${customer.lastMessageReceivedAt ? new Date(customer.lastMessageReceivedAt).toISOString() : 'Closed'}`],
      ['CRM INSIGHTS', 'Lifetime Spend / LTV', analytics?.ltvFormatted || String(cf.budgetRange || formatInrCurrency(0)), `Source: ${analytics?.ltvSource || 'none'} | Preferred Staff: ${analytics?.loyaltyAndProfile.preferredStaff || cf.assignedStaffName || assignedObj?.name || 'N/A'}`, `Acquisition: ${cf.source || 'Direct'}${cf.batchName ? ` | Batch: ${cf.batchName}` : ''}`],
    ];

    if (analytics) {
      lines.push([
        'LOYALTY & RETENTION',
        'Membership & Balance',
        `Segment: ${analytics.loyaltyAndProfile.segment || 'N/A'} | Tier: ${analytics.loyaltyAndProfile.membershipTier}`,
        `Loyalty Points: ${analytics.loyaltyAndProfile.loyaltyPoints} | Wallet: ${formatInrCurrency(analytics.loyaltyAndProfile.walletBalance)}`,
        `Packages: ${analytics.loyaltyAndProfile.activePackages.join('; ') || 'None'} | Total Visits: ${analytics.loyaltyAndProfile.totalVisits}`,
      ]);
      lines.push([
        'APPOINTMENTS SUMMARY',
        'Visits Breakdown',
        `Total: ${analytics.appointments.total} | Completed: ${analytics.appointments.completed}`,
        `Upcoming: ${analytics.appointments.upcoming} | Cancelled/No-Show: ${analytics.appointments.cancelledOrNoShow}`,
        `Last: ${analytics.appointments.lastService || 'N/A'} (${analytics.appointments.lastAppointmentAt || 'N/A'}) | Next: ${analytics.appointments.nextService || 'N/A'} (${analytics.appointments.nextAppointmentAt || 'N/A'})`,
      ]);
      lines.push([
        'BILLING SUMMARY',
        'Invoices & Dues',
        `Paid Invoices: ${analytics.billing.paidCount}/${analytics.billing.invoicesCount} (${formatInrCurrency(analytics.billing.totalPaidAmount)})`,
        `Pending Invoices: ${analytics.billing.pendingCount} (${formatInrCurrency(analytics.billing.pendingDueAmount)} due) | Refunded: ${formatInrCurrency(analytics.billing.refundedAmount)}`,
        `Preferred Method: ${analytics.billing.preferredPaymentMethod || 'N/A'} | Last Payment: ${analytics.billing.lastPaymentAt || 'N/A'}`,
      ]);
      if (
        analytics.loyaltyAndProfile.formsCount > 0 ||
        analytics.loyaltyAndProfile.allergiesOrAlerts ||
        analytics.loyaltyAndProfile.waitlistCount > 0 ||
        analytics.loyaltyAndProfile.treatmentNotes
      ) {
        lines.push([
          'COMPLIANCE & NOTES',
          'Forms, Allergies & Waitlist',
          `Consent Forms: ${analytics.loyaltyAndProfile.signedFormsCount}/${analytics.loyaltyAndProfile.formsCount} signed | Waitlist: ${analytics.loyaltyAndProfile.waitlistCount}`,
          `Allergies/Patch Alerts: ${analytics.loyaltyAndProfile.allergiesOrAlerts || 'None'}`,
          `Notes: ${analytics.loyaltyAndProfile.treatmentNotes || 'None'}${analytics.loyaltyAndProfile.waitlistSummary ? ` || Waitlist: ${analytics.loyaltyAndProfile.waitlistSummary}` : ''}`,
        ]);
      }
      for (const appt of analytics.appointments.recent) {
        lines.push([
          'APPOINTMENT RECORD',
          appt.date || '',
          `${appt.serviceName} (${appt.status})`,
          `Staff: ${appt.staffName || 'N/A'} | Price: ${formatInrCurrency(appt.price)}`,
          '',
        ]);
      }
      for (const inv of analytics.billing.recent) {
        lines.push([
          'INVOICE / PAYMENT',
          inv.date || inv.invoiceId,
          `${inv.invoiceId} · ${formatInrCurrency(inv.amount)} (${inv.status})`,
          `Paid: ${formatInrCurrency(inv.paidAmount)} | Due: ${formatInrCurrency(inv.pendingAmount)} | Method: ${inv.paymentMethod || 'N/A'}`,
          inv.itemsSummary || '',
        ]);
      }
    }

    for (const [key, val] of Object.entries(cf)) {
      if (['budgetRange', 'assignedStaffName', 'source', 'batchName'].includes(key)) continue;
      lines.push([
        'CUSTOM FIELD',
        key,
        typeof val === 'object' ? JSON.stringify(val) : String(val ?? ''),
        '',
        '',
      ]);
    }

    lines.push([
      'SUMMARY',
      'Overview',
      `Messages: ${messages.length} | Calls: ${calls.length}`,
      calls[0]?.summary ? `Latest Call: ${calls[0].summary}` : 'No calls recorded',
      messages.length > 0
        ? `Latest Msg (${messages[messages.length - 1].direction}): ${String(messages[messages.length - 1].content || '').slice(0, 180)}`
        : 'No messages recorded',
    ]);

    for (const call of calls as any[]) {
      lines.push([
        'CALL & SUMMARY',
        call.createdAt ? new Date(call.createdAt).toISOString() : '',
        `${call.mode || 'manual'} (${call.direction || 'outbound'}) · ${call.outcome || call.status || ''}`,
        `Duration: ${call.durationSeconds || 0}s | Sentiment: ${call.sentiment || 'neutral'} | Agent: ${call.agentName || 'Staff'}`,
        `Summary: ${call.summary || ''}${call.transcript ? ` || Transcript: ${call.transcript}` : ''}${call.recordingUrl ? ` || Audio: ${call.recordingUrl}` : ''}`,
      ]);
    }

    for (const m of messages as any[]) {
      const metaParts = [
        m.isInternalNote ? 'Internal Team Note' : '',
        m.whatsappMessageId ? `wamid: ${m.whatsappMessageId}` : '',
        m.mediaUrl ? `Media: ${m.mediaUrl}` : '',
        m.fileName ? `File: ${m.fileName}` : '',
        m.transcription ? `Transcription: ${m.transcription}` : '',
        m.errorDetails ? `Error: ${m.errorDetails}` : '',
      ].filter(Boolean);

      lines.push([
        m.isInternalNote ? 'INTERNAL NOTE' : 'CHAT MESSAGE',
        m.createdAt ? new Date(m.createdAt).toISOString() : '',
        `${m.direction || 'outbound'} (${m.senderName || m.senderType || ''})`,
        `${m.messageType || 'text'} · ${m.status || ''}`,
        `${m.content || ''}${metaParts.length > 0 ? ` || ${metaParts.join(' | ')}` : ''}`,
      ]);
    }

    const safeName = String(customer.name || customer.phone || 'client').replace(/[^a-z0-9_-]+/gi, '_');
    const csvContent = '\uFEFF' + csvStringify(lines.map((row) => row.map(sanitizeCsvCell)));

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}_full_dossier_${Date.now()}.csv"`);
    return res.status(200).send(csvContent);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 8. Notes CRUD (:id/notes) ───────────────────────────────────────────────
router.get('/:id/notes', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } }).lean();
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const notes = await Message.find({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      customerId: customer._id,
      isInternalNote: true,
      isDeleted: { $ne: true },
    })
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    return res.status(200).json({ notes });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/:id/notes/:noteId', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } }).lean();
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const note = await Message.findOne({
      _id: req.params.noteId,
      tenantId: new mongoose.Types.ObjectId(tenantId),
      customerId: customer._id,
      isInternalNote: true,
      isDeleted: { $ne: true },
    }).lean();
    if (!note) return res.status(404).json({ error: 'Note not found.' });

    return res.status(200).json({ note });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/notes/:noteId', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const content = String(req.body?.content || req.body?.note || '').trim();
  if (!content) {
    return res.status(400).json({ error: 'Note content is required.' });
  }

  try {
    const customer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } }).lean();
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const updatedNote = await Message.findOneAndUpdate(
      {
        _id: req.params.noteId,
        tenantId: new mongoose.Types.ObjectId(tenantId),
        customerId: customer._id,
        isInternalNote: true,
        isDeleted: { $ne: true },
      },
      { $set: { content } },
      { new: true }
    );
    if (!updatedNote) return res.status(404).json({ error: 'Note not found.' });

    await broadcastRealtimeEvent(tenantId, 'message:updated', {
      customerId: customer._id.toString(),
      message: updatedNote,
    });
    void dispatchOutboundWebhook(tenantId, 'note:updated', {
      customerId: customer._id.toString(),
      customerName: customer.name,
      phone: customer.phone,
      noteId: updatedNote._id.toString(),
      content: updatedNote.content,
      note: updatedNote,
    }).catch(() => {});

    return res.status(200).json({ success: true, note: updatedNote, message: updatedNote });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/:id/notes/:noteId', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } }).lean();
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const deletedNote = await Message.findOneAndUpdate(
      {
        _id: req.params.noteId,
        tenantId: new mongoose.Types.ObjectId(tenantId),
        customerId: customer._id,
        isInternalNote: true,
        isDeleted: { $ne: true },
      },
      { $set: { isDeleted: true, deletedAt: new Date() } },
      { new: true }
    );
    if (!deletedNote) return res.status(404).json({ error: 'Note not found.' });

    await broadcastRealtimeEvent(tenantId, 'message:deleted', {
      customerId: customer._id.toString(),
      messageId: deletedNote._id,
    });
    void dispatchOutboundWebhook(tenantId, 'note:deleted', {
      customerId: customer._id.toString(),
      customerName: customer.name,
      phone: customer.phone,
      noteId: deletedNote._id.toString(),
    }).catch(() => {});

    return res.status(200).json({ success: true, noteId: deletedNote._id });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 8a. POST /api/customers/:id/notes :  Add Internal Staff Note (@mentions + @remind) ──
router.post('/:id/notes', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const content = req.body.content || req.body.note;
  if (!content || !content.trim()) {
    return res.status(400).json({ error: 'Note content is required.' });
  }

  try {
    const customer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const trimmed = content.trim();
    const authorName = visCtx.user?.name || (req.user?.email ? req.user.email.split('@')[0] : 'Staff Agent');

    const msg = await Message.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      customerId: customer._id,
      senderId: req.user!.userId ? new mongoose.Types.ObjectId(req.user!.userId) : undefined,
      senderName: authorName,
      senderType: 'agent',
      direction: 'outbound',
      isInternalNote: true,
      messageType: 'text',
      status: 'sent',
      content: trimmed,
      contextMessageId: req.body.replyTo?.messageId,
      replyTo: req.body.replyTo
    });

    await broadcastRealtimeEvent(tenantId, 'message:new', {
      customer: {
        id: customer._id,
        name: customer.name,
        phone: customer.phone,
        assignedTo: customer.assignedTo,
        collaborators: customer.collaborators,
        lastChannelPhoneNumberId: customer.lastChannelPhoneNumberId,
        chatQueue: customer.chatQueue,
      },
      message: msg
    });
    void dispatchOutboundWebhook(tenantId, 'note:created', {
      customerId: customer._id.toString(),
      customerName: customer.name,
      phone: customer.phone,
      noteId: msg._id.toString(),
      content: msg.content,
      authorName,
      note: msg,
    }).catch(() => {});

    // Detect @mentions (excluding @remind) and alert target teammates
    const mentionedUserIds: string[] = [];
    const mentionMatches = [...trimmed.matchAll(/@([A-Za-z0-9._-]{2,40})/g)]
      .map((m) => m[1].toLowerCase())
      .filter((token) => token !== 'remind');

    if (mentionMatches.length > 0) {
      const teamUsers = await User.find({
        tenantId: new mongoose.Types.ObjectId(tenantId),
        isActive: true,
      })
        .select('_id name email')
        .lean();

      for (const teammate of teamUsers as any[]) {
        const firstToken = String(teammate.name || '').trim().toLowerCase().replace(/\s+/g, '');
        const firstWord = String(teammate.name || '').trim().toLowerCase().split(/\s+/)[0];
        const emailLocal = String(teammate.email || '').split('@')[0].toLowerCase();
        const isHit = mentionMatches.some(
          (tok) => tok === firstToken || tok === firstWord || tok === emailLocal
        );
        if (isHit) {
          mentionedUserIds.push(teammate._id.toString());
          await broadcastRealtimeEvent(tenantId, 'notification:mention', {
            targetUserId: teammate._id.toString(),
            targetUserName: teammate.name,
            mentionedBy: authorName,
            customerId: customer._id.toString(),
            customerName: customer.name,
            phone: customer.phone,
            excerpt: trimmed.slice(0, 160),
            messageId: msg._id.toString(),
          });
        }
      }
    }

    // Parse optional @remind command into a ScheduledMessage reminder alarm
    let createdReminder: any = null;
    if (/@remind\b/i.test(trimmed)) {
      const tenantTz = visCtx.tenant?.settings?.businessHours?.timezone || 'Asia/Kolkata';
      const parsedReminder = parseReminderDirective(trimmed, tenantTz);
      if (parsedReminder) {
        createdReminder = await ScheduledMessage.create({
          tenantId: new mongoose.Types.ObjectId(tenantId),
          customerId: customer._id,
          recipientPhone: customer.phone || undefined,
      recipientBsuid: customer.bsuid || undefined,
          jobType: 'reminder',
          priority: 1,
          scheduledAt: parsedReminder.scheduledAt,
          status: 'pending',
          payload: {
            reminderText: parsedReminder.reminderText,
            customText: parsedReminder.reminderText,
            createdByUserId: req.user?.userId,
            mentionedUserIds,
          },
        });
      }
    }

    return res.status(201).json({
      success: true,
      message: msg,
      mentionedUserIds,
      reminder: createdReminder,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 8b. POST /api/customers/:id/suggest-reply : AI Co-Pilot 1-Click Magic Replies ──
router.post('/:id/suggest-reply', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const fullTenant = await Tenant.findById(tenantId).lean();
    if (!fullTenant) return res.status(404).json({ error: 'Tenant not found.' });

    const draftHint = typeof req.body?.draftHint === 'string' ? req.body.draftHint.trim() : undefined;
    const mode = req.body?.mode === 'pipo' ? 'pipo' : 'deterministic';
    const result = await generateMagicReplies({
      tenant: fullTenant,
      customer,
      draftHint,
      mode,
      tenantId,
      userId: req.user?.userId,
    });
    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 8b2. POST /api/customers/:id/unmask : Audited PII Unmask Reveal ───────────
router.post('/:id/unmask', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot unmask sensitive fields.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  if (!req.user?.userId || !mongoose.Types.ObjectId.isValid(req.user.userId)) {
    return res.status(401).json({ error: 'Authenticated userId required.' });
  }
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid customer ID.' });
  }

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true },
    }).lean();
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const rawMessageId = typeof req.body?.messageId === 'string' ? req.body.messageId.trim() : '';
    let targetMessage: any = null;
    if (rawMessageId) {
      if (!mongoose.Types.ObjectId.isValid(rawMessageId)) {
        return res.status(400).json({ error: 'Invalid messageId.' });
      }
      targetMessage = await Message.findOne({
        _id: new mongoose.Types.ObjectId(rawMessageId),
        customerId: customer._id,
        tenantId: new mongoose.Types.ObjectId(tenantId),
        isDeleted: { $ne: true },
      }).lean();
      if (!targetMessage) {
        return res.status(404).json({ error: 'Message not found.' });
      }
    }

    const fieldType =
      (typeof req.body?.fieldType === 'string' && req.body.fieldType.trim()) ||
      (targetMessage ? 'message' : 'all');
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 500)
        : undefined;
    const forwardedFor = req.headers['x-forwarded-for'];
    const ip =
      (typeof forwardedFor === 'string'
        ? forwardedFor.split(',')[0].trim()
        : Array.isArray(forwardedFor)
        ? String(forwardedFor[0] || '').trim()
        : '') ||
      req.ip ||
      req.socket?.remoteAddress ||
      '';

    const userName = visCtx.user?.name || req.user?.email || 'Agent';

    const auditLog = await UnmaskAuditLog.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      userId: new mongoose.Types.ObjectId(req.user.userId),
      userName,
      customerId: customer._id,
      fieldType,
      ...(rawMessageId ? { messageId: rawMessageId } : {}),
      ...(reason ? { reason } : {}),
      ip,
    });

    let bulkAlertResult = { recentCount: 1, alertTriggered: false };
    try {
      const custRes = await recordCustomerPhoneUnmask({
        tenantId,
        actorUserId: req.user.userId,
        actorName: userName,
        actorRole: req.user.role || 'AGENT',
        targetType: 'customer',
        targetId: customer._id.toString(),
        targetName: customer.name || '',
        maskedPhone: '',
        reason: reason || fieldType,
        ipAddress: ip,
      });
      bulkAlertResult = { recentCount: custRes.recentCount, alertTriggered: custRes.alertTriggered };
    } catch {}

    const unmaskedCustomFields = normalizeCustomFields(customer.customFields);

    return res.status(200).json({
      success: true,
      auditLogId: auditLog._id.toString(),
      fieldType,
      customerId: customer._id.toString(),
      unmasked: {
        phone: customer.phone,
        email: customer.email || null,
        customFields: unmaskedCustomFields,
        ...(targetMessage
          ? {
              messageId: targetMessage._id.toString(),
              content: targetMessage.content,
              transcription: targetMessage.transcription || null,
            }
          : {}),
      },
      ...(targetMessage ? { message: targetMessage, content: targetMessage.content } : {}),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 8b3. POST /api/customers/:id/typing : WhatsApp Typing Indicator ─────────
router.post('/:id/typing', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot send typing indicators.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid customer ID.' });
  }

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true },
    })
      .select('assignedTo collaborators lastChannelPhoneNumberId chatQueue')
      .lean();
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const result = await sendTypingIndicator({
      tenantId,
      customerId: req.params.id,
      messageId: typeof req.body?.messageId === 'string' ? req.body.messageId.trim() : undefined,
      channelPhoneNumberId:
        typeof req.body?.channelPhoneNumberId === 'string'
          ? req.body.channelPhoneNumberId.trim()
          : undefined,
    });

    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(err.response?.status || 500).json({ error: err.message });
  }
});

// ── 8b4. GET /api/customers/:id/ai-summary : Pipo-Gated 1:1 Thread Summary ───
router.get('/:id/ai-summary', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot run Pipo AI summaries.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid customer ID.' });
  }

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true },
    })
      .select('assignedTo collaborators lastChannelPhoneNumberId chatQueue')
      .lean();
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const summary = await generateChatAiSummary({
      tenantId,
      userId: req.user?.userId,
      customerId: req.params.id,
    });

    return res.status(200).json(summary);
  } catch (err: any) {
    if (err instanceof CreditExhaustedError || err?.statusCode === 402) {
      return res.status(402).json({
        error: err.message,
        code: err.code || 'PIPO_CREDITS_EXHAUSTED',
        requiredCredits: err.requiredCredits,
        availableCredits: err.availableCredits,
      });
    }
    return res.status(err?.status || 500).json({ error: err.message });
  }
});

// ── 8b5. POST /api/customers/:id/polish-draft : Pipo-Gated On-Demand Polish ──
router.post('/:id/polish-draft', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot polish drafts with Pipo AI.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid customer ID.' });
  }

  const draft = typeof req.body?.draft === 'string' ? req.body.draft.trim() : '';
  if (!draft) {
    return res.status(400).json({ error: 'draft text is required.' });
  }

  const validTones: PolishTone[] = ['professional', 'friendly', 'concise', 'fix_grammar'];
  const requestedTone = req.body?.tone !== undefined ? String(req.body.tone).trim() : 'professional';
  if (!validTones.includes(requestedTone as PolishTone)) {
    return res.status(400).json({
      error: `Invalid tone "${requestedTone}". Allowed: professional, friendly, concise, fix_grammar.`,
    });
  }

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true },
    })
      .select('assignedTo collaborators lastChannelPhoneNumberId chatQueue')
      .lean();
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const result = await polishAgentDraft({
      tenantId,
      userId: req.user?.userId,
      customerId: req.params.id,
      draft,
      tone: requestedTone as PolishTone,
    });

    return res.status(200).json(result);
  } catch (err: any) {
    if (err instanceof CreditExhaustedError || err?.statusCode === 402) {
      return res.status(402).json({
        error: err.message,
        code: err.code || 'PIPO_CREDITS_EXHAUSTED',
        requiredCredits: err.requiredCredits,
        availableCredits: err.availableCredits,
      });
    }
    return res.status(err?.status || 500).json({ error: err.message });
  }
});

// ── 8c. POST /api/customers/:id/cx-surveillance/resolve : Clear Manager CX Risk Flag ──
router.post('/:id/cx-surveillance/resolve', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    customer.cxRisk = { flagged: false };
    await customer.save();
    await createSystemTimelineEvent({
      tenantId,
      customerId: customer._id.toString(),
      content: `CX Risk alert marked resolved by ${visCtx.user?.name || req.user?.email || 'Manager'}.`,
    });
    await broadcastRealtimeEvent(tenantId, 'customer:updated', {
      customerId: customer._id.toString(),
      cxRisk: customer.cxRisk,
    });
    return res.status(200).json({ success: true, customer });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 8d. GET / POST / DELETE 1:1 Scheduled Messages ──────────────────────────
router.get('/:id/scheduled-messages', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } }).lean();
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const jobs = await ScheduledMessage.find({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      customerId: customer._id,
      status: { $in: ['pending', 'processing'] },
      jobType: { $in: ['one_to_one', 'reminder', 'custom'] },
    })
      .sort({ scheduledAt: 1 })
      .limit(30)
      .lean();

    return res.status(200).json({ scheduledMessages: jobs });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/:id/schedule-message', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const scheduledAt = new Date(req.body.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) {
      return res.status(400).json({ error: 'Valid scheduledAt timestamp is required.' });
    }
    if (scheduledAt.getTime() < Date.now() - 60_000) {
      return res.status(400).json({ error: 'scheduledAt must be in the future.' });
    }

    const customText = typeof req.body.customText === 'string' ? req.body.customText.trim() : '';
    const templateName = typeof req.body.templateName === 'string' ? req.body.templateName.trim() : '';
    if (!customText && !templateName) {
      return res.status(400).json({ error: 'Either customText or templateName is required.' });
    }

    const job = await ScheduledMessage.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      customerId: customer._id,
      channelPhoneNumberId:
        (typeof req.body.channelId === 'string' && req.body.channelId.trim()) ||
        customer.lastChannelPhoneNumberId,
      recipientPhone: customer.phone || undefined,
      recipientBsuid: customer.bsuid || undefined,
      jobType: 'one_to_one',
      priority: 2,
      scheduledAt,
      status: 'pending',
      payload: {
        customText: customText || undefined,
        templateName: templateName || undefined,
        templateLanguage: req.body.templateLanguage || 'en',
        components: Array.isArray(req.body.components) ? req.body.components : undefined,
        mediaUrl: req.body.mediaUrl || undefined,
        createdByUserId: req.user?.userId,
      },
    });

    await createSystemTimelineEvent({
      tenantId,
      customerId: customer._id.toString(),
      content: `Scheduled 1:1 send for ${scheduledAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}: "${(customText || templateName).slice(0, 90)}"`,
    });

    return res.status(201).json({ success: true, scheduledMessage: job });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/:id/scheduled-messages/:jobId', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } })
      .select('assignedTo collaborators lastChannelPhoneNumberId chatQueue')
      .lean();
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const updated = await ScheduledMessage.findOneAndUpdate(
      {
        _id: req.params.jobId,
        tenantId: new mongoose.Types.ObjectId(tenantId),
        customerId: new mongoose.Types.ObjectId(req.params.id),
        status: 'pending',
      },
      { $set: { status: 'cancelled' } },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'Pending scheduled message not found.' });
    return res.status(200).json({ success: true, scheduledMessage: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 9. POST /api/customers/:id/resume-bot :  Clear CoEx Mute Lock ─────────────
router.post('/:id/resume-bot', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const existingCustomer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } }).lean();
    if (!existingCustomer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer: existingCustomer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const customer = await Customer.findOneAndUpdate(
      { _id: req.params.id, tenantId, isDeleted: { $ne: true } },
      { $unset: { botMutedUntil: 1 }, $set: { botMode: 'pipo', aiAutoReplyDisabled: false } },
      { new: true }
    );
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    await broadcastRealtimeEvent(tenantId, 'customer:updated', {
      customerId: customer._id,
      botMode: customer.botMode,
      customer,
    });

    return res.status(200).json({ message: 'Bot resumed successfully. CoEx lock removed.', customer });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 9B. PATCH /api/customers/:id/bot-mode : Manual Pipo 24x7 <-> Human Toggle ─
const BotModeSchema = z.object({
  botMode: z.enum(['pipo', 'human']),
});

router.patch('/:id/bot-mode', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const parsed = BotModeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid botMode. Expected "pipo" or "human".' });
  }

  try {
    const existingCustomer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } }).lean();
    if (!existingCustomer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer: existingCustomer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const nextMode = parsed.data.botMode;
    const updateDoc =
      nextMode === 'human'
        ? { $set: { botMode: 'human' }, $unset: { botMutedUntil: 1 } }
        : { $set: { botMode: 'pipo', aiAutoReplyDisabled: false }, $unset: { botMutedUntil: 1 } };

    const customer = await Customer.findOneAndUpdate(
      { _id: req.params.id, tenantId, isDeleted: { $ne: true } },
      updateDoc,
      { new: true }
    );
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    await broadcastRealtimeEvent(tenantId, 'customer:updated', {
      customerId: customer._id,
      botMode: customer.botMode,
      customer,
    });

    return res.status(200).json({
      botMode: customer.botMode || nextMode,
      customer,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 10. POST /api/customers/:id/send-pdf :  Dynamic PDF Receipt & Dispatch ────
router.post('/:id/send-pdf', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot send messages.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const { title, itemName, amount, notes } = req.body;

  try {
    const customer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const refNumber = `RCP-${Date.now().toString().slice(-6)}`;
    const parsedAmount = Number(amount) || 0;

    const pdfResult = await generateAndStorePdfDocument({
      tenantId: tenant._id.toString(),
      businessName: tenant.name,
      customerName: customer.name,
      customerPhone: customer.phone || customer.whatsappUsername || customer.bsuid || '',
      documentTitle: title || 'Service Receipt',
      referenceNumber: refNumber,
      date: new Date(),
      items: [
        { name: itemName || 'Service Consultation', quantity: 1, total: parsedAmount }
      ],
      subtotal: parsedAmount,
      grandTotal: parsedAmount,
      notes: notes || 'Thank you for choosing us!'
    });

    const dispatchResult = await sendWhatsAppSmartMessage({
      tenantId: tenant._id.toString(),
      customerId: customer._id.toString(),
      mediaUrl: pdfResult.publicUrl,
      mediaType: 'document',
      customText: `[Document] ${title || 'Receipt'} (${refNumber}) for INR ${parsedAmount.toFixed(2)}: ${pdfResult.publicUrl}`,
      userRole: req.user?.role
    });

    return res.status(200).json({
      success: true,
      pdf: pdfResult,
      dispatch: dispatchResult
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 11. PUT /api/customers/:id/status :  Update Conversation Lifecycle Status ─
router.put('/:id/status', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot update contact status.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const chatStatus = req.body.chatStatus || req.body.status;
  if (!['open', 'awaiting_reply', 'resolved', 'expired'].includes(chatStatus)) {
    return res.status(400).json({ error: 'Invalid chatStatus value. Allowed: open, awaiting_reply, resolved, expired.' });
  }

  try {
    const existingCustomer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } }).lean();
    if (!existingCustomer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer: existingCustomer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const statusUpdate: Record<string, any> =
      chatStatus === 'resolved'
        ? { $set: { chatStatus, ...(existingCustomer.chatStatus !== 'resolved' ? { resolvedAt: new Date() } : {}) } }
        : existingCustomer.chatStatus === 'resolved'
        ? { $set: { chatStatus }, $unset: { resolvedAt: 1 } }
        : { $set: { chatStatus } };
    const customer = await Customer.findOneAndUpdate(
      { _id: req.params.id, tenantId, isDeleted: { $ne: true } },
      statusUpdate,
      { new: true }
    );
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    await broadcastRealtimeEvent(tenantId, 'customer:updated', { customerId: customer._id, customer });
    if (chatStatus === 'open' && existingCustomer.chatStatus !== 'open') {
      void triggerWorkflowsForEvent(tenantId, 'conversation_opened', customer, { chatStatus });
    } else if (chatStatus === 'resolved' && existingCustomer.chatStatus !== 'resolved') {
      void triggerWorkflowsForEvent(tenantId, 'conversation_closed', customer, { chatStatus });
    }
    return res.status(200).json({ message: `Status updated to ${chatStatus}.`, customer });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 12. POST /api/customers/:id/tags :  Add Tag(s) to Customer ────────────────
router.post('/:id/tags', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot modify labels.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const cleanTag = normalizeTagName(String(req.body.tag || ''));
  if (!cleanTag) {
    return res.status(400).json({ error: 'Tag is required.' });
  }

  try {
    const customer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    let tagNewlyAdded = false;
    if (!customer.tags.includes(cleanTag)) {
      customer.tags.push(cleanTag);
      await customer.save();
      tagNewlyAdded = true;
    }

    const linkedLeadIdForAdd = customer.customFields?.get('leadId');
    if (
      tagNewlyAdded &&
      linkedLeadIdForAdd &&
      typeof linkedLeadIdForAdd === 'string' &&
      mongoose.Types.ObjectId.isValid(linkedLeadIdForAdd)
    ) {
      await RealEstateLead.findOneAndUpdate(
        { _id: linkedLeadIdForAdd, tenantId },
        { $set: { segments: customer.tags } }
      ).catch(() => {});
    }

    await broadcastRealtimeEvent(tenantId, 'customer:updated', { customerId: customer._id, customer });
    if (tagNewlyAdded) {
      void dispatchOutboundWebhook(tenantId, 'ADD_TAG', {
        customerId: customer._id.toString(),
        customerName: customer.name,
        phone: customer.phone,
        tag: cleanTag,
        tags: customer.tags,
      }).catch(() => {});
      triggerWorkflowsForEvent(tenantId, 'tag_added', customer, { addedTags: [cleanTag] }).catch((err) =>
        console.warn('[Workflow tag_added error]', err.message)
      );
    }
    return res.status(200).json({ message: `Tag added.`, tags: customer.tags });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 13. DELETE /api/customers/:id/tags/:tag :  Remove Tag from Customer ───────
router.delete('/:id/tags/:tag', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot modify labels.' });
  }

  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const targetTag = req.params.tag.toLowerCase();

  try {
    const customer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer, podUserIds: visCtx.podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    const removedTags = (customer.tags || []).filter((t) => t.toLowerCase() === targetTag);
    customer.tags = (customer.tags || []).filter((t) => t.toLowerCase() !== targetTag);
    await customer.save();

    // Bi-directional sync: reflect updated Chats tags back to linked Developer Lead
    const linkedLeadId = customer.customFields?.get('leadId');
    if (linkedLeadId && typeof linkedLeadId === 'string' && mongoose.Types.ObjectId.isValid(linkedLeadId)) {
      await RealEstateLead.findOneAndUpdate(
        { _id: linkedLeadId, tenantId },
        {
          $set: {
            segments: Array.from(
              new Set((customer.tags || []).map((t) => String(t).trim()).filter(Boolean))
            ).slice(0, 20)
          }
        }
      ).catch(() => {});
    }

    await broadcastRealtimeEvent(tenantId, 'customer:updated', { customerId: customer._id, customer });
    if (removedTags.length > 0) {
      void dispatchOutboundWebhook(tenantId, 'REMOVE_TAG', {
        customerId: customer._id.toString(),
        customerName: customer.name,
        phone: customer.phone,
        tag: removedTags[0],
        removedTags,
        tags: customer.tags,
      }).catch(() => {});
    }
    return res.status(200).json({ message: 'Tag removed.', tags: customer.tags });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 14. Tenant Label Management (List, Rename, Retire across contacts) ───────
router.get('/tenants/:slug/tags', async (req: Request, res: Response) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({
        error: 'Access denied: You cannot access or modify resources belonging to another tenant.',
        code: 'TENANT_ACCESS_DENIED'
      });
    }

    const tags = await listTenantTagCounts(tenant._id as mongoose.Types.ObjectId);
    return res.status(200).json({ tags });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

async function handleRenameTenantTag(req: Request, res: Response, tenantObjId: mongoose.Types.ObjectId) {
  const rawOldTag = String(req.params.tag || '').trim();
  const normalizedOldTag = normalizeTagName(rawOldTag);
  const newTag = normalizeTagName(String(req.body?.newName || ''));
  if ((!rawOldTag && !normalizedOldTag) || !newTag) {
    return res.status(400).json({ error: 'Valid existing label and newName are required.' });
  }

  const oldTagVariants = Array.from(new Set([rawOldTag, normalizedOldTag].filter(Boolean)));
  const oldTag = normalizedOldTag || rawOldTag;
  if (oldTagVariants.length === 1 && oldTagVariants[0] === newTag) {
    return res.status(200).json({ updatedCount: 0, oldTag, newTag });
  }

  const addRes = await Customer.updateMany(
    { tenantId: tenantObjId, isDeleted: { $ne: true }, tags: { $in: oldTagVariants } },
    { $addToSet: { tags: newTag } }
  );
  const pullVariants = oldTagVariants.filter((t) => t !== newTag);
  if (pullVariants.length > 0) {
    await Customer.updateMany(
      { tenantId: tenantObjId, isDeleted: { $ne: true }, tags: { $in: pullVariants } },
      { $pull: { tags: { $in: pullVariants } } }
    );
  }

  const updatedCount = Math.max(addRes.matchedCount || 0, addRes.modifiedCount || 0);
  await broadcastRealtimeEvent(tenantObjId.toString(), 'customer:updated', { bulk: true });
  return res.status(200).json({
    message: `Renamed label "${oldTag}" to "${newTag}" on ${updatedCount} contact(s).`,
    updatedCount,
    oldTag,
    newTag
  });
}

async function handleDeleteTenantTag(req: Request, res: Response, tenantObjId: mongoose.Types.ObjectId) {
  const rawTag = String(req.params.tag || '').trim();
  const targetTag = normalizeTagName(rawTag);
  const tagVariants = Array.from(new Set([rawTag, targetTag].filter(Boolean)));
  if (tagVariants.length === 0) {
    return res.status(400).json({ error: 'Valid label name is required.' });
  }

  const result = await Customer.updateMany(
    { tenantId: tenantObjId, isDeleted: { $ne: true }, tags: { $in: tagVariants } },
    { $pull: { tags: { $in: tagVariants } } }
  );
  await broadcastRealtimeEvent(tenantObjId.toString(), 'customer:updated', { bulk: true });
  return res.status(200).json({
    message: `Removed label "${targetTag || rawTag}" from ${result.modifiedCount} contact(s).`,
    updatedCount: result.modifiedCount
  });
}

router.patch('/tags/:tag', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }
  try {
    return await handleRenameTenantTag(req, res, new mongoose.Types.ObjectId(tenantId));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/tags/:tag', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }
  try {
    return await handleDeleteTenantTag(req, res, new mongoose.Types.ObjectId(tenantId));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/tenants/:slug/tags/:tag', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied', code: 'TENANT_ACCESS_DENIED' });
    }
    return await handleRenameTenantTag(req, res, tenant._id as mongoose.Types.ObjectId);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/tenants/:slug/tags/:tag', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied', code: 'TENANT_ACCESS_DENIED' });
    }
    return await handleDeleteTenantTag(req, res, tenant._id as mongoose.Types.ObjectId);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ── 18. POST /api/customers/contacts-query (+ /segment-query alias) ────────────
async function handleContactsQuery(req: Request, res: Response) {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const {
    stages,
    statuses,
    tags,
    tagMatch = 'any',
    assignedTo,
    sessionWindow,
    slaBreachedOnly,
    inactiveDays,
    dateFrom,
    dateTo,
    sourceChannel,
    optOutMode = 'all',
    search,
    sort,
    page = 1,
    limit = 100
  } = req.body;

  try {
    const query: any = {
      tenantId: new mongoose.Types.ObjectId(tenantId),
      isDeleted: { $ne: true }
    };
    const andClauses: any[] = [];

    await applyAgentQueueScope(req, query, req.body.queues || req.body.chatQueue);
    const visCtx = await resolveVisibilityContext(req, tenantId);
    const visFilter = buildVisibilityFilterForUser({
      user: visCtx.user,
      tenant: visCtx.tenant,
      podUserIds: visCtx.podUserIds,
    });
    if (Object.keys(visFilter).length > 0) {
      andClauses.push(visFilter);
    }

    if (req.body?.dynamicRules?.conditions && Array.isArray(req.body.dynamicRules.conditions) && req.body.dynamicRules.conditions.length > 0) {
      const ruleClause = buildBroadcastGroupCustomerQuery({
        type: 'dynamic',
        customerIds: [],
        dynamicRules: {
          match: String(req.body.dynamicRules.logic || req.body.dynamicRules.match || 'AND').toUpperCase() === 'OR' ? 'any' : 'all',
          conditions: req.body.dynamicRules.conditions,
        },
      } as any);
      if (Object.keys(ruleClause).length > 0) {
        andClauses.push(ruleClause);
      }
    }

    if (assignedTo && assignedTo !== 'all') {
      if (assignedTo === 'unassigned') {
        andClauses.push({ $or: [{ assignedTo: { $exists: false } }, { assignedTo: null }] });
      } else if (assignedTo === 'me') {
        if (req.user?.userId && mongoose.Types.ObjectId.isValid(req.user.userId)) {
          query.assignedTo = new mongoose.Types.ObjectId(req.user.userId);
        }
      } else if (mongoose.Types.ObjectId.isValid(String(assignedTo))) {
        query.assignedTo = new mongoose.Types.ObjectId(String(assignedTo));
      }
    }

    if (Array.isArray(stages) && stages.length > 0 && !stages.includes('all')) {
      query.leadStage = { $in: stages };
    }

    if (Array.isArray(statuses) && statuses.length > 0 && !statuses.includes('all')) {
      query.chatStatus = { $in: statuses };
    }

    if (Array.isArray(tags) && tags.length > 0) {
      query.tags = tagMatch === 'all' ? { $all: tags } : { $in: tags };
    }

    if (slaBreachedOnly === true) {
      query.slaBreached = true;
    }

    if (optOutMode === 'active_only') {
      query.optOut = { $ne: true };
    } else if (optOutMode === 'opted_out') {
      query.optOut = true;
    }

    const now = new Date();
    if (sessionWindow === 'active') {
      query.lastMessageReceivedAt = { $gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) };
    } else if (sessionWindow === 'expired') {
      andClauses.push({
        $or: [
          { lastMessageReceivedAt: { $lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) } },
          { lastMessageReceivedAt: { $exists: false } }
        ]
      });
    }

    if (inactiveDays && Number(inactiveDays) > 0) {
      const threshold = new Date(now.getTime() - Number(inactiveDays) * 24 * 60 * 60 * 1000);
      query.lastInteraction = { $lt: threshold };
    }

    if (typeof sourceChannel === 'string' && sourceChannel.trim() && sourceChannel !== 'all') {
      query.sourceChannel = sourceChannel.trim();
    }

    const fromDate = parseFilterDate(dateFrom, false);
    const toDate = parseFilterDate(dateTo, true);
    const dateRange: Record<string, Date> = {};
    if (fromDate) dateRange.$gte = fromDate;
    if (toDate) dateRange.$lte = toDate;
    if (Object.keys(dateRange).length > 0) {
      andClauses.push({
        $or: [{ lastInteraction: dateRange }, { createdAt: dateRange }],
      });
    }

    if (typeof search === 'string' && search.trim()) {
      const trimmedContactSearch = search.trim();
      if (isMaskedPhoneProbeQuery(trimmedContactSearch, visCtx.user)) {
        return res.status(403).json({
          error: 'Partial or regex phone number search is disabled while phone masking is active.',
          code: 'PHONE_SEARCH_MASKED',
        });
      }
      const searchRegex = new RegExp(escapeRegex(trimmedContactSearch), 'i');
      const allowPhoneSearch = !visCtx.user?.maskPhoneNumbers || isAdminRole(visCtx.user?.role);
      andClauses.push({
        $or: allowPhoneSearch
          ? [{ name: searchRegex }, { phone: searchRegex }, { email: searchRegex }]
          : [{ name: searchRegex }]
      });
    }

    if (andClauses.length > 0) {
      query.$and = [...(Array.isArray(query.$and) ? query.$and : []), ...andClauses];
    }
    await applyVerticalCustomerFilter(req, query);

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(Math.max(1, Number(limit) || 50), 500);
    const skip = (safePage - 1) * safeLimit;

    let sortSpec: Record<string, 1 | -1> = { lastInteraction: -1 };
    if (sort === 'oldest') {
      sortSpec = { lastInteraction: 1 };
    } else if (sort === 'name_asc') {
      sortSpec = { name: 1, lastInteraction: -1 };
    } else if (sort === 'name_desc') {
      sortSpec = { name: -1, lastInteraction: -1 };
    } else if (sort === 'created_desc') {
      sortSpec = { createdAt: -1 };
    } else if (sort === 'created_asc') {
      sortSpec = { createdAt: 1 };
    } else if (sort === 'recent') {
      sortSpec = { lastInteraction: -1 };
    }

    const [customers, totalCount] = await Promise.all([
      Customer.find(query)
        .sort(sortSpec)
        .skip(skip)
        .limit(safeLimit)
        .populate('assignedTo', 'name email isOnline presenceStatus avatarBadge assignedChannelId')
        .populate('collaborators', 'name email isOnline presenceStatus avatarBadge')
        .lean(),
      Customer.countDocuments(query)
    ]);

    const estimatedCost = totalCount * 0.85;

    const maskedCustomers = customers.map((c: any) => applyCustomerPrivacyMask(c, visCtx.user));

    return res.status(200).json({
      customers: maskedCustomers,
      totalCount,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(totalCount / safeLimit)),
      estimatedCostINR: estimatedCost,
      estimatedCostFormatted: `INR ${estimatedCost.toFixed(2)}`
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

router.post('/contacts-query', handleContactsQuery);
router.post('/segment-query', handleContactsQuery);

export default router;
