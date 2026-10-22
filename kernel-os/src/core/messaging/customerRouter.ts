import { Router, Request, Response } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { parse as csvParse } from 'csv-parse/sync';
import { stringify as csvStringify } from 'csv-stringify/sync';
import Customer from './Customer';
import User from '../auth/User';
import Message from './Message';
import { requireAuth } from '../auth/authMiddleware';
import { broadcastRealtimeEvent } from '../events/pusherService';
import Tenant from '../tenant/Tenant';
import { generateAndStorePdfDocument } from '../../connectors/documents/pdfConnector';
import { sendWhatsAppSmartMessage } from './smartInterceptor';
import Snippet from './Snippet';

const router = Router();

// All customer routes require authentication
router.use(requireAuth);

// Helper: Resolve effective tenant ID for the request
async function getTenantId(req: Request): Promise<string | null> {
  const candidate = (req.query.tenantId as string) || 
                    (req.body?.tenantId as string) || 
                    (req.headers['x-tenant-id'] as string) || 
                    req.user?.tenantId;
  if (candidate) return candidate;

  if (req.user?.role === 'SUPER_ADMIN') {
    const defaultTenant = await Tenant.findOne({ slug: 'tharo-demo' }) || await Tenant.findOne({});
    if (defaultTenant) return defaultTenant._id.toString();
  }
  return null;
}

// ── Validation Schemas ──────────────────────────────────────────────────────
const UpdateCustomerSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  email: z.string().email().optional().or(z.literal('')),
  tags: z.array(z.string()).optional(),
  chatStatus: z.enum(['open', 'awaiting_reply', 'resolved', 'expired']).optional(),
  leadStage: z.string().optional(),
  chatQueue: z.string().optional(),
  customFields: z.record(z.any()).optional()
});

const AssignAgentSchema = z.object({
  agentId: z.string().nullable() // Null means unassign
});

// ── 1. GET /api/customers :  List with Pagination & Filters ───────────────────
router.get('/', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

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
  const tenantId = await getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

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

// ── GET /api/customers/:id/messages :  Paginated Message Thread ─────────────
router.get('/:id/messages', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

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
  const tenantId = await getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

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
    if (data.email !== undefined) customer.email = data.email || undefined;
    if (data.tags !== undefined) customer.tags = data.tags;
    if (data.chatStatus !== undefined) customer.chatStatus = data.chatStatus;
    if (data.leadStage !== undefined) customer.leadStage = data.leadStage;
    if (data.chatQueue !== undefined) customer.chatQueue = data.chatQueue;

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
  const tenantId = await getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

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
  const tenantId = await getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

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

// ── 6. POST /api/customers/import :  CSV / JSON Bulk Import ───────────────────
router.post('/import', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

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
router.get('/export/csv', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

  try {
    const query: any = { tenantId, isDeleted: { $ne: true } };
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
  const tenantId = await getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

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
      content: content.trim()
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
  const tenantId = await getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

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
  const tenantId = await getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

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
      customText: `[Document] ${title || 'Receipt'} (${refNumber}) for INR ${parsedAmount.toFixed(2)}: ${pdfResult.publicUrl}`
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
  const tenantId = await getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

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
  const tenantId = await getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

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
  const tenantId = await getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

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

    await Snippet.findOneAndDelete({ _id: req.params.id, tenantId: tenant._id });
    return res.status(200).json({ message: 'Snippet deleted.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 18. POST /api/customers/segment-query :  Multi-Criteria Segmentation Hub ──
router.post('/segment-query', async (req: Request, res: Response) => {
  const tenantId = await getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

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
