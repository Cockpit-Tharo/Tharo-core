import { Router, Request, Response } from 'express';
import axios from 'axios';
import { z } from 'zod';
import mongoose from 'mongoose';
import { parse as csvParse } from 'csv-parse/sync';
import { stringify as csvStringify } from 'csv-stringify/sync';
import Customer from './Customer';
import User from '../auth/User';
import Message from './Message';
import CallRecord from '../../models/telephony/CallRecord';
import { requireAuth, requireRole } from '../auth/authMiddleware';
import { enforceTenantScope, extractTenantCandidates } from '../auth/enforceTenantScope';
import { broadcastRealtimeEvent } from '../events/pusherService';
import Tenant from '../tenant/Tenant';
import { generateAndStorePdfDocument } from '../../connectors/documents/pdfConnector';
import { sendWhatsAppSmartMessage } from './smartInterceptor';
import Snippet from './Snippet';
import { checkWhatsAppNumberExists } from './numberVerifier';
import { triggerWorkflowsForEvent } from '../automation/workflowEngine';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import { syncCustomerToDeveloperDatabase } from '../real_estate/developerClientSyncService';
import {
  buildCustomerOperationalAnalyticsMap,
  formatInrCurrency,
} from './customerAnalyticsEnricher';
import {
  buildVisibilityFilterForUser,
  canUserViewCustomer,
  createSystemTimelineEvent,
} from './leadRoutingService';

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
  email: z.string().email().optional().or(z.literal('')),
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
  action: z.enum(['set_status', 'set_opt_out', 'delete']),
  chatStatus: z.enum(['open', 'awaiting_reply', 'resolved', 'expired']).optional(),
  optOut: z.boolean().optional()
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

async function resolveVisibilityContext(req: Request, tenantId: string) {
  const [tenant, dbUser] = await Promise.all([
    Tenant.findById(tenantId).select('channels settings').lean(),
    req.user?.userId
      ? User.findById(req.user.userId)
          .select('_id name role assignedChannelId chatVisibilityOverride assignedQueues')
          .lean()
      : Promise.resolve(null),
  ]);
  return { tenant, user: dbUser };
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
      if (matched.length === 1) {
        query.chatQueue = matched[0];
      } else {
        query.chatQueue = { $in: matched };
      }
    } else {
      query.chatQueue = { $in: allowedQueues };
    }
  } else if (rawQueue && rawQueue !== 'all') {
    query.chatQueue = Array.isArray(rawQueue) ? { $in: rawQueue.map(String) } : rawQueue;
  }
}

async function applyVerticalCustomerFilter(req: Request, query: Record<string, any>) {
  const rawVert = req.query.vertical ?? req.headers['x-active-vertical'];
  if (typeof rawVert !== 'string' || !rawVert.trim() || rawVert.trim() === 'all') return;
  const v = rawVert.trim().toLowerCase();
  if (v === 'salon' || v === 'developer_os' || v === 'broker_os') {
    query['customFields.vertical'] = v;
  } else if (v === 'dental') {
    query.$and = [
      ...(Array.isArray(query.$and) ? query.$and : []),
      { $or: [{ 'customFields.vertical': 'dental' }, { 'customFields.vertical': { $exists: false } }] }
    ];
  }
}

async function listTenantTagCounts(tenantObjectId: mongoose.Types.ObjectId, vertical?: string) {
  const matchStage: Record<string, any> = { tenantId: tenantObjectId, isDeleted: { $ne: true } };
  if (vertical === 'salon' || vertical === 'developer_os' || vertical === 'broker_os') {
    matchStage['customFields.vertical'] = vertical;
  } else if (vertical === 'dental') {
    matchStage.$or = [{ 'customFields.vertical': 'dental' }, { 'customFields.vertical': { $exists: false } }];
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
    if (
      typeof req.query.channelPhoneNumberId === 'string' &&
      req.query.channelPhoneNumberId.trim() &&
      req.query.channelPhoneNumberId !== 'all'
    ) {
      query.lastChannelPhoneNumberId = req.query.channelPhoneNumberId.trim();
    }
    if (req.query.slaBreached === 'true') {
      query.slaBreached = true;
    }
    if (req.query.tag && req.query.tag !== 'all') {
      query.tags = req.query.tag;
    }

    await applyVerticalCustomerFilter(req, query);
    await applyAgentQueueScope(req, query, req.query.chatQueue);
    const visCtx = await resolveVisibilityContext(req, tenantId);
    const visFilter = buildVisibilityFilterForUser({ user: visCtx.user, tenant: visCtx.tenant });
    if (Object.keys(visFilter).length > 0) {
      query.$and = [...(Array.isArray(query.$and) ? query.$and : []), visFilter];
    }

    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const searchRegex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      query.$and = [
        ...(Array.isArray(query.$and) ? query.$and : []),
        { $or: [{ name: searchRegex }, { phone: searchRegex }] }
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

    // Attach last message preview and trailing inbound unreadCount for each customer
    const customerIds = customers.map((c: any) => c._id);
    const tenantObjId = new mongoose.Types.ObjectId(tenantId);
    const [lastMessages, recentDirs] = customerIds.length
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
          Message.find({
            customerId: { $in: customerIds },
            tenantId: tenantObjId,
            isDeleted: { $ne: true },
            isInternalNote: { $ne: true },
          })
            .select('customerId direction createdAt')
            .sort({ createdAt: -1 })
            .lean(),
        ])
      : [[], []];

    const lastMsgMap: Record<string, { content: string; direction: string; createdAt: string }> = {};
    for (const lm of lastMessages) {
      lastMsgMap[lm._id.toString()] = { content: lm.content, direction: lm.direction, createdAt: lm.createdAt };
    }

    const unreadCountMap: Record<string, number> = {};
    const closedCountSet = new Set<string>();
    for (const msg of recentDirs as any[]) {
      const cid = String(msg.customerId);
      if (closedCountSet.has(cid)) continue;
      if (msg.direction === 'inbound') {
        unreadCountMap[cid] = (unreadCountMap[cid] || 0) + 1;
      } else {
        closedCountSet.add(cid);
      }
    }

    const enriched = customers.map((c: any) => ({
      ...c,
      unreadCount: unreadCountMap[c._id.toString()] || 0,
      lastMessagePreview: lastMsgMap[c._id.toString()] || null,
    }));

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
    }

    await broadcastRealtimeEvent(tenantId, 'customer:updated', { customerId: customer._id, customer });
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
    const visFilter = buildVisibilityFilterForUser({ user: visCtx.user, tenant: visCtx.tenant });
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

    const update =
      parse.data.action === 'add'
        ? { $addToSet: { tags: { $each: cleanTags } } }
        : { $pullAll: { tags: cleanTags } };

    const result = await Customer.updateMany(query, update);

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

// ── 2. GET /api/customers/:id :  360° Profile ────────────────────────────────
router.get('/:id', async (req: Request, res: Response) => {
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
    })
      .populate('assignedTo', 'name email isOnline presenceStatus avatarBadge assignedChannelId')
      .populate('collaborators', 'name email isOnline presenceStatus avatarBadge');

    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const visCtx = await resolveVisibilityContext(req, tenantId);
    if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }

    return res.status(200).json({ customer });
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
      const visCtx = await resolveVisibilityContext(req, tenantId);
      if (!canUserViewCustomer({ user: visCtx.user, tenant: visCtx.tenant, customer: scopedCustomer })) {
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

    return res.status(200).json({ messages: messages.reverse(), total, page, limit });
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

    const prevStatus = customer.chatStatus;
    const data = parse.data;
    if (data.name !== undefined) customer.name = data.name;
    if (data.phone !== undefined) customer.phone = data.phone;
    if (data.email !== undefined) customer.email = data.email || undefined;
    if (data.tags !== undefined) customer.tags = data.tags;
    if (data.chatStatus !== undefined) customer.chatStatus = data.chatStatus;
    if (data.leadStage !== undefined) customer.leadStage = data.leadStage;
    if (data.chatQueue !== undefined) customer.chatQueue = data.chatQueue;
    if (data.optOut !== undefined) customer.optOut = data.optOut;

    // Update dynamic custom fields map
    if (data.customFields) {
      if (!customer.customFields) customer.customFields = new Map();
      for (const [key, value] of Object.entries(data.customFields)) {
        customer.customFields.set(key, value);
      }
    }

    await customer.save();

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
      if (data.email !== undefined) {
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

    await broadcastRealtimeEvent(tenantId, 'customer:updated', {
      customerId: customer._id,
      customer
    });

    return res.status(200).json({ message: 'Customer updated successfully.', customer });
  } catch (err: any) {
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

    const populatedCustomer = await Customer.findById(customer._id)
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
router.delete('/:id/messages', async (req: Request, res: Response) => {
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
router.post('/:id/messages/:messageId/react', async (req: Request, res: Response) => {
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

          if (channel && channel.accessToken) {
            const cleanPhone = customer.phone.replace(/[^0-9]/g, '');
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
              const url = `https://graph.facebook.com/v22.0/${channel.phoneNumberId}/messages`;
              await axios.post(
                url,
                {
                  messaging_product: 'whatsapp',
                  recipient_type: 'individual',
                  to: cleanPhone,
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
router.delete('/:id/messages/:messageId', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const deleted = await Message.findOneAndUpdate(
      { _id: req.params.messageId, customerId: req.params.id, tenantId },
      { $set: { isDeleted: true, deletedAt: new Date() } },
      { new: true }
    );

    if (!deleted) return res.status(404).json({ error: 'Message not found.' });

    await broadcastRealtimeEvent(tenantId, 'message:deleted', {
      customerId: req.params.id,
      messageId: deleted._id
    });

    return res.status(200).json({ success: true, messageId: deleted._id });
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
    const importClientsVert: 'developer_os' | 'broker_os' =
      activeImportVertical === 'broker_os' ? 'broker_os' : 'developer_os';

    let createdCount = 0;
    let updatedCount = 0;
    const errors: any[] = [];
    const devCustomersToSync: any[] = [];

    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      const rawPhone = (row.phone || row.Phone || row.mobile || row.Mobile || '').toString();
      const phone = normalizeE164Phone(rawPhone);
      if (!phone || phone.length < 8) {
        errors.push({ row: i + 1, error: 'Missing or invalid phone number' });
        continue;
      }

      const name = (row.name || row.Name || row.fullName || phone).toString().trim();
      const email = (row.email || row.Email || '').toString().trim();
      const rowTags = normalizeTagsList(row.tags ?? row.Tags);
      const tags = Array.from(new Set([...rowTags, ...batchDefaultTags]));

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
          existing.name = name;
          if (email) existing.email = email;
          if (tags.length > 0) {
            existing.tags = Array.from(new Set([...existing.tags, ...tags]));
          }
          if (existing.isDeleted) {
            existing.isDeleted = false;
            existing.deletedAt = undefined;
          }
          if (activeImportVertical) {
            if (!existing.customFields) existing.customFields = new Map();
            existing.customFields.set('vertical', activeImportVertical);
          }
          await existing.save();
          if (isReClientsImport) devCustomersToSync.push(existing);
          updatedCount++;
        } else {
          const rowCustomFields = new Map<string, any>();
          if (activeImportVertical) {
            rowCustomFields.set('vertical', activeImportVertical);
          }
          if (isReClientsImport) {
            rowCustomFields.set('recordType', 'database');
          }
          const createdDoc = await Customer.create({
            tenantId,
            phone,
            name,
            email: email || undefined,
            tags,
            chatStatus: 'open',
            leadStage: 'new_lead',
            lastInteraction: new Date(),
            ...(rowCustomFields.size > 0 ? { customFields: rowCustomFields } : {})
          });
          if (isReClientsImport) devCustomersToSync.push(createdDoc);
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
router.get('/export/csv', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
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
    const visFilter = buildVisibilityFilterForUser({ user: visCtx.user, tenant: visCtx.tenant });
    if (Object.keys(visFilter).length > 0) {
      andClauses.push(visFilter);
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
      const searchRegex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      andClauses.push({
        $or: [{ name: searchRegex }, { phone: searchRegex }, { email: searchRegex }]
      });
    }

    if (andClauses.length > 0) {
      query.$and = andClauses;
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

    const rows = customers.map((c: any) => {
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

    const csvContent = '\uFEFF' + csvStringify(rows, { header: true });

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

    const customer: any = await Customer.findOne({ _id: cId, tenantId: tId, isDeleted: { $ne: true } })
      .populate('assignedTo', 'name email')
      .lean();
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    const verticalHint =
      typeof req.query.vertical === 'string'
        ? req.query.vertical
        : typeof req.headers['x-active-vertical'] === 'string'
        ? req.headers['x-active-vertical']
        : undefined;

    const [calls, messages, analyticsMap] = await Promise.all([
      CallRecord.find({
        tenantId: tId,
        $or: [{ customerId: cId }, { phone: customer.phone }],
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
      ['CLIENT PROFILE', 'Phone', customer.phone || '', customer.channelLabel || '', ''],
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
    const csvContent = '\uFEFF' + csvStringify(lines);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}_full_dossier_${Date.now()}.csv"`);
    return res.status(200).send(csvContent);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 8. POST /api/customers/:id/notes :  Add Internal Staff Note ─────────────
router.post('/:id/notes', async (req: Request, res: Response) => {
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

    const msg = await Message.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      customerId: customer._id,
      senderId: req.user!.userId ? new mongoose.Types.ObjectId(req.user!.userId) : undefined,
      senderName: req.user!.email ? req.user!.email.split('@')[0] : 'Staff Agent',
      senderType: 'agent',
      direction: 'outbound',
      isInternalNote: true,
      messageType: 'text',
      status: 'sent',
      content: content.trim(),
      contextMessageId: req.body.replyTo?.messageId,
      replyTo: req.body.replyTo
    });

    await broadcastRealtimeEvent(tenantId, 'message:new', {
      customer: { id: customer._id, name: customer.name, phone: customer.phone },
      message: msg
    });

    return res.status(201).json({ success: true, message: msg });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 9. POST /api/customers/:id/resume-bot :  Clear CoEx Mute Lock ─────────────
router.post('/:id/resume-bot', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const customer = await Customer.findOneAndUpdate(
      { _id: req.params.id, tenantId, isDeleted: { $ne: true } },
      { $unset: { botMutedUntil: 1 } },
      { new: true }
    );
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    await broadcastRealtimeEvent(tenantId, 'customer:updated', { customerId: customer._id, customer });

    return res.status(200).json({ message: 'Bot resumed successfully. CoEx lock removed.', customer });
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

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const refNumber = `RCP-${Date.now().toString().slice(-6)}`;
    const parsedAmount = Number(amount) || 0;

    const pdfResult = await generateAndStorePdfDocument({
      tenantId: tenant._id.toString(),
      businessName: tenant.name,
      customerName: customer.name,
      customerPhone: customer.phone,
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
    const customer = await Customer.findOneAndUpdate(
      { _id: req.params.id, tenantId, isDeleted: { $ne: true } },
      { $set: { chatStatus } },
      { new: true }
    );
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    await broadcastRealtimeEvent(tenantId, 'customer:updated', { customerId: customer._id, customer });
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

    customer.tags = customer.tags.filter(t => t.toLowerCase() !== targetTag);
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
  const oldTag = normalizeTagName(req.params.tag);
  const newTag = normalizeTagName(String(req.body?.newName || ''));
  if (!oldTag || !newTag) {
    return res.status(400).json({ error: 'Valid existing label and newName are required.' });
  }
  if (oldTag === newTag) {
    return res.status(200).json({ updatedCount: 0, oldTag, newTag });
  }

  const addRes = await Customer.updateMany(
    { tenantId: tenantObjId, isDeleted: { $ne: true }, tags: oldTag },
    { $addToSet: { tags: newTag } }
  );
  await Customer.updateMany(
    { tenantId: tenantObjId, isDeleted: { $ne: true }, tags: oldTag },
    { $pull: { tags: oldTag } }
  );

  await broadcastRealtimeEvent(tenantObjId.toString(), 'customer:updated', { bulk: true });
  return res.status(200).json({
    message: `Renamed label "${oldTag}" to "${newTag}" on ${addRes.modifiedCount} contact(s).`,
    updatedCount: addRes.modifiedCount,
    oldTag,
    newTag
  });
}

async function handleDeleteTenantTag(req: Request, res: Response, tenantObjId: mongoose.Types.ObjectId) {
  const targetTag = normalizeTagName(req.params.tag);
  if (!targetTag) {
    return res.status(400).json({ error: 'Valid label name is required.' });
  }

  const result = await Customer.updateMany(
    { tenantId: tenantObjId, isDeleted: { $ne: true }, tags: targetTag },
    { $pull: { tags: targetTag } }
  );
  await broadcastRealtimeEvent(tenantObjId.toString(), 'customer:updated', { bulk: true });
  return res.status(200).json({
    message: `Removed label "${targetTag}" from ${result.modifiedCount} contact(s).`,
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

// ── 15. GET /api/tenants/:slug/snippets :  Canned Response Snippets ───────────
router.get('/tenants/:slug/snippets', async (req: Request, res: Response) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({
        error: 'Access denied: You cannot access or modify resources belonging to another tenant.',
        code: 'TENANT_ACCESS_DENIED'
      });
    }

    let snippets = await Snippet.find({ tenantId: tenant._id }).sort({ code: 1 }).lean();

    // Default snippets if none exist
    if (snippets.length === 0) {
      await Snippet.insertMany([
        {
          tenantId: tenant._id,
          code: 'hours',
          title: 'Business Hours',
          category: 'General',
          content: 'We are open Monday to Saturday from 9:00 AM to 8:00 PM.'
        },
        {
          tenantId: tenant._id,
          code: 'pricing',
          title: 'Pricing & Packages',
          category: 'Billing',
          content: 'Initial consultation is complimentary this month. Treatment plans start from INR 4,500.'
        },
        {
          tenantId: tenant._id,
          code: 'location',
          title: 'Clinic Address',
          category: 'General',
          content: 'We are located at 402 Business Tower, Bandra West. Valet parking is available.'
        },
        {
          tenantId: tenant._id,
          code: 'bank',
          title: 'UPI Payment Details',
          category: 'Billing',
          content: 'You can complete your UPI transfer to clinic@upi. Please share the transaction receipt here once completed.'
        }
      ]);
      snippets = await Snippet.find({ tenantId: tenant._id }).sort({ code: 1 }).lean();
    }

    return res.status(200).json({ snippets });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 16. POST /api/tenants/:slug/snippets :  Create Canned Snippet ─────────────
router.post('/tenants/:slug/snippets', async (req: Request, res: Response) => {
  const { code, title, content, category } = req.body;
  if (!code || !title || !content) {
    return res.status(400).json({ error: 'code, title, and content are required.' });
  }

  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({
        error: 'Access denied: You cannot access or modify resources belonging to another tenant.',
        code: 'TENANT_ACCESS_DENIED'
      });
    }

    const cleanCode = code.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');

    const snippet = await Snippet.findOneAndUpdate(
      { tenantId: tenant._id, code: cleanCode },
      {
        $set: {
          title: title.trim(),
          content: content.trim(),
          category: (category || 'General').trim()
        }
      },
      { upsert: true, new: true }
    );

    return res.status(201).json({ message: 'Snippet saved.', snippet });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 17. DELETE /api/tenants/:slug/snippets/:id :  Remove Canned Snippet ───────
router.delete('/tenants/:slug/snippets/:id', async (req: Request, res: Response) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({
        error: 'Access denied: You cannot access or modify resources belonging to another tenant.',
        code: 'TENANT_ACCESS_DENIED'
      });
    }

    await Snippet.findOneAndDelete({ _id: req.params.id, tenantId: tenant._id });
    return res.status(200).json({ message: 'Snippet deleted.' });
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
    const visFilter = buildVisibilityFilterForUser({ user: visCtx.user, tenant: visCtx.tenant });
    if (Object.keys(visFilter).length > 0) {
      andClauses.push(visFilter);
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

    if (typeof search === 'string' && search.trim()) {
      const searchRegex = new RegExp(escapeRegex(search.trim()), 'i');
      andClauses.push({
        $or: [{ name: searchRegex }, { phone: searchRegex }, { email: searchRegex }]
      });
    }

    if (andClauses.length > 0) {
      query.$and = andClauses;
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

    return res.status(200).json({
      customers,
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
