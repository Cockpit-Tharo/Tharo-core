import { Router, Request, Response } from 'express';
import axios from 'axios';
import { z } from 'zod';
import mongoose from 'mongoose';
import { parse as csvParse } from 'csv-parse/sync';
import { stringify as csvStringify } from 'csv-stringify/sync';
import Customer from './Customer';
import User from '../auth/User';
import Message from './Message';
import { requireAuth, requireRole } from '../auth/authMiddleware';
import { enforceTenantScope, extractTenantCandidates } from '../auth/enforceTenantScope';
import { broadcastRealtimeEvent } from '../events/pusherService';
import Tenant from '../tenant/Tenant';
import { generateAndStorePdfDocument } from '../../connectors/documents/pdfConnector';
import { sendWhatsAppSmartMessage } from './smartInterceptor';
import Snippet from './Snippet';
import { checkWhatsAppNumberExists } from './numberVerifier';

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
  agentId: z.string().nullable() // Null means unassign
});

// ── 1. GET /api/customers :  List with Pagination & Filters ───────────────────
router.get('/', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
    const skip = (page - 1) * limit;

    const query: any = { 
      tenantId: new mongoose.Types.ObjectId(tenantId), 
      isDeleted: { $ne: true } 
    };

    if (req.query.chatStatus) query.chatStatus = req.query.chatStatus;
    if (req.query.leadStage) query.leadStage = req.query.leadStage;
    if (req.query.assignedTo) {
      if (req.query.assignedTo === 'unassigned') {
        query.assignedTo = { $exists: false };
      } else {
        query.assignedTo = new mongoose.Types.ObjectId(req.query.assignedTo as string);
      }
    }
    if (req.query.slaBreached === 'true') {
      query.slaBreached = true;
    }
    if (req.query.tag) {
      query.tags = req.query.tag;
    }

    // Queue-Scoped Agent Isolation
    if (req.user?.role === 'AGENT' && req.user.assignedQueues === undefined) {
      const dbUser = await User.findById(req.user.userId).select('assignedQueues').lean();
      if (dbUser?.assignedQueues) {
        req.user.assignedQueues = dbUser.assignedQueues;
      }
    }

    if (req.user?.role === 'AGENT' && req.user.assignedQueues && req.user.assignedQueues.length > 0) {
      const allowedQueues = req.user.assignedQueues;
      if (req.query.chatQueue && req.query.chatQueue !== 'all') {
        const rawQueue = req.query.chatQueue;
        const requested = Array.isArray(rawQueue) ? rawQueue.map(String) : [String(rawQueue)];
        const matched = requested.filter(q => allowedQueues.includes(q));
        if (matched.length === 1) {
          query.chatQueue = matched[0];
        } else if (matched.length > 1) {
          query.chatQueue = { $in: matched };
        } else {
          query.chatQueue = { $in: [] }; // Agent not authorized for requested department
        }
      } else {
        query.chatQueue = { $in: allowedQueues };
      }
    } else if (req.query.chatQueue && req.query.chatQueue !== 'all') {
      if (Array.isArray(req.query.chatQueue)) {
        query.chatQueue = { $in: req.query.chatQueue.map(String) };
      } else {
        query.chatQueue = req.query.chatQueue;
      }
    }

    if (req.query.search) {
      const searchRegex = new RegExp(req.query.search as string, 'i');
      query.$or = [{ name: searchRegex }, { phone: searchRegex }];
    }

    const [customers, total] = await Promise.all([
      Customer.find(query)
        .sort({ lastInteraction: -1 })
        .skip(skip)
        .limit(limit)
        .populate('assignedTo', 'name email isOnline')
        .lean(),
      Customer.countDocuments(query)
    ]);

    // Attach last message preview for each customer (for chat list display)
    const customerIds = customers.map((c: any) => c._id);
    const lastMessages = await Message.aggregate([
      { $match: { customerId: { $in: customerIds }, tenantId: new mongoose.Types.ObjectId(tenantId), isDeleted: { $ne: true }, isInternalNote: { $ne: true } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: '$customerId', content: { $first: '$content' }, direction: { $first: '$direction' }, createdAt: { $first: '$createdAt' }, isInternalNote: { $first: '$isInternalNote' } } }
    ]);

    const lastMsgMap: Record<string, { content: string; direction: string; createdAt: string }> = {};
    for (const lm of lastMessages) {
      lastMsgMap[lm._id.toString()] = { content: lm.content, direction: lm.direction, createdAt: lm.createdAt };
    }

    const enriched = customers.map((c: any) => ({
      ...c,
      lastMessagePreview: lastMsgMap[c._id.toString()] || null
    }));

    return res.status(200).json({ customers: enriched, total, page, limit });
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
    }).populate('assignedTo', 'name email isOnline');

    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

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

// ── GET /api/customers/:id/messages :  Paginated Message Thread ─────────────
router.get('/:id/messages', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
    const skip = (page - 1) * limit;

    const [messages, total] = await Promise.all([
      Message.find({
        customerId: req.params.id,
        tenantId,
        isDeleted: { $ne: true }
      })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Message.countDocuments({
        customerId: req.params.id,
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

    await broadcastRealtimeEvent(tenantId, 'customer:updated', {
      customerId: customer._id,
      customer
    });

    return res.status(200).json({ message: 'Customer updated successfully.', customer });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 4. PUT /api/customers/:id/assign :  Assign to Agent ──────────────────────
router.put('/:id/assign', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const parse = AssignAgentSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  const { agentId } = parse.data;

  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      tenantId,
      isDeleted: { $ne: true }
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    let agent = null;
    if (agentId) {
      agent = await User.findOne({ _id: agentId, tenantId, isActive: true });
      if (!agent) {
        return res.status(404).json({ error: 'Assigned agent does not exist or belongs to another tenant.' });
      }
      customer.assignedTo = agent._id;
    } else {
      customer.assignedTo = undefined;
    }

    await customer.save();

    await broadcastRealtimeEvent(tenantId, 'customer:assigned', {
      customerId: customer._id,
      assignedTo: agent ? { id: agent._id, name: agent.name, email: agent.email } : null
    });

    return res.status(200).json({
      message: agent ? `Conversation assigned to ${agent.name}` : 'Conversation unassigned.',
      assignedTo: agent ? { id: agent._id, name: agent.name } : null
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 5. DELETE /api/customers/:id :  Soft Delete ──────────────────────────────
router.delete('/:id', async (req: Request, res: Response) => {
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

    await broadcastRealtimeEvent(tenantId, 'customer:deleted', { customerId: customer._id });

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

    let createdCount = 0;
    let updatedCount = 0;
    const errors: any[] = [];

    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      let phone = (row.phone || row.Phone || row.mobile || row.Mobile || '').toString().trim();
      if (!phone) {
        errors.push({ row: i + 1, error: 'Missing phone number' });
        continue;
      }

      // Normalize phone to E.164
      phone = phone.replace(/[^0-9+]/g, '');
      if (!phone.startsWith('+')) {
        // Default to India +91 if 10 digits
        if (phone.length === 10) phone = '+91' + phone;
        else phone = '+' + phone;
      }

      const name = (row.name || row.Name || row.fullName || phone).toString().trim();
      const email = (row.email || row.Email || '').toString().trim();
      const tags = row.tags ? (typeof row.tags === 'string' ? row.tags.split(';').map((t: string) => t.trim()) : row.tags) : [];

      // Optional WhatsApp verification on import
      if (req.query.verifyWhatsApp === 'true') {
        const tenant = await Tenant.findById(tenantId);
        const channel = tenant?.channels?.[0];
        if (channel) {
          const check = await checkWhatsAppNumberExists(phone, channel);
          if (!check.isOnWhatsApp) {
            errors.push({ row: i + 1, phone, error: `Recipient is not on WhatsApp: ${check.error}` });
            continue;
          }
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
          await existing.save();
          updatedCount++;
        } else {
          await Customer.create({
            tenantId,
            phone,
            name,
            email: email || undefined,
            tags,
            chatStatus: 'open',
            leadStage: 'new_lead',
            lastInteraction: new Date()
          });
          createdCount++;
        }
      } catch (rowErr: any) {
        errors.push({ row: i + 1, phone, error: rowErr.message });
      }
    }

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

// ── 7. GET /api/customers/export :  Export to CSV ─────────────────────────────
router.get('/export/csv', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  try {
    const query: any = { tenantId: new mongoose.Types.ObjectId(tenantId), isDeleted: { $ne: true } };
    if (req.query.leadStage) query.leadStage = req.query.leadStage;
    if (req.query.chatStatus) query.chatStatus = req.query.chatStatus;

    const customers = await Customer.find(query).sort({ createdAt: -1 }).lean();

    const rows = customers.map(c => ({
      Phone: c.phone,
      Name: c.name,
      Email: c.email || '',
      Status: c.chatStatus,
      LeadStage: c.leadStage,
      Tags: (c.tags || []).join('; '),
      OptOut: c.optOut ? 'YES' : 'NO',
      LastInteraction: c.lastInteraction ? new Date(c.lastInteraction).toISOString() : '',
      CreatedAt: new Date(c.createdAt).toISOString()
    }));

    const csvContent = csvStringify(rows, { header: true });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="customers_${Date.now()}.csv"`);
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
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const { tag } = req.body;
  if (!tag || !tag.trim()) {
    return res.status(400).json({ error: 'Tag is required.' });
  }

  const cleanTag = tag.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');

  try {
    const customer = await Customer.findOne({ _id: req.params.id, tenantId, isDeleted: { $ne: true } });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    if (!customer.tags.includes(cleanTag)) {
      customer.tags.push(cleanTag);
      await customer.save();
    }

    await broadcastRealtimeEvent(tenantId, 'customer:updated', { customerId: customer._id, customer });
    return res.status(200).json({ message: `Tag added.`, tags: customer.tags });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 13. DELETE /api/customers/:id/tags/:tag :  Remove Tag from Customer ───────
router.delete('/:id/tags/:tag', async (req: Request, res: Response) => {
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

    await broadcastRealtimeEvent(tenantId, 'customer:updated', { customerId: customer._id, customer });
    return res.status(200).json({ message: 'Tag removed.', tags: customer.tags });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 14. GET /api/tenants/:slug/tags :  List All Distinct Tags for Tenant ──────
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

    const tagsAgg = await Customer.aggregate([
      { $match: { tenantId: tenant._id, isDeleted: { $ne: true } } },
      { $unwind: '$tags' },
      { $group: { _id: '$tags', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);

    return res.status(200).json({
      tags: tagsAgg.map(t => ({ name: t._id, count: t.count }))
    });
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

// ── 18. POST /api/customers/segment-query :  Multi-Criteria Segmentation Hub ──
router.post('/segment-query', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req, res);
  if (!tenantId) {
    if (!res.headersSent) return res.status(400).json({ error: 'tenantId required.' });
    return;
  }

  const {
    stages,
    statuses,
    tags,
    sessionWindow,
    slaBreachedOnly,
    inactiveDays
  } = req.body;

  try {
    const query: any = {
      tenantId: new mongoose.Types.ObjectId(tenantId),
      isDeleted: { $ne: true }
    };

    // Queue-Scoped Agent Isolation
    if (req.user?.role === 'AGENT' && req.user.assignedQueues === undefined) {
      const dbUser = await User.findById(req.user.userId).select('assignedQueues').lean();
      if (dbUser?.assignedQueues) {
        req.user.assignedQueues = dbUser.assignedQueues;
      }
    }

    const rawQueue = req.body.queues || req.body.chatQueue;
    if (req.user?.role === 'AGENT' && req.user.assignedQueues && req.user.assignedQueues.length > 0) {
      const allowedQueues = req.user.assignedQueues;
      if (rawQueue && rawQueue !== 'all') {
        const requested = Array.isArray(rawQueue) ? rawQueue.map(String) : [String(rawQueue)];
        const matched = requested.filter(q => allowedQueues.includes(q));
        query.chatQueue = { $in: matched };
      } else {
        query.chatQueue = { $in: allowedQueues };
      }
    } else if (rawQueue && rawQueue !== 'all') {
      if (Array.isArray(rawQueue)) {
        query.chatQueue = { $in: rawQueue.map(String) };
      } else {
        query.chatQueue = rawQueue;
      }
    }

    if (Array.isArray(stages) && stages.length > 0 && !stages.includes('all')) {
      query.leadStage = { $in: stages };
    }

    if (Array.isArray(statuses) && statuses.length > 0 && !statuses.includes('all')) {
      query.chatStatus = { $in: statuses };
    }

    if (Array.isArray(tags) && tags.length > 0) {
      query.tags = { $in: tags };
    }

    if (slaBreachedOnly === true) {
      query.slaBreached = true;
    }

    const now = new Date();
    if (sessionWindow === 'active') {
      // Received message in the past 24 hours
      query.lastMessageReceivedAt = { $gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) };
    } else if (sessionWindow === 'expired') {
      query.$or = [
        { lastMessageReceivedAt: { $lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) } },
        { lastMessageReceivedAt: { $exists: false } }
      ];
    }

    if (inactiveDays && Number(inactiveDays) > 0) {
      const threshold = new Date(now.getTime() - Number(inactiveDays) * 24 * 60 * 60 * 1000);
      query.lastInteraction = { $lt: threshold };
    }

    const customers = await Customer.find(query)
      .sort({ lastInteraction: -1 })
      .limit(500)
      .lean();

    const totalCount = await Customer.countDocuments(query);
    const estimatedCost = totalCount * 0.85;

    return res.status(200).json({
      customers,
      totalCount,
      estimatedCostINR: estimatedCost,
      estimatedCostFormatted: `INR ${estimatedCost.toFixed(2)}`
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
