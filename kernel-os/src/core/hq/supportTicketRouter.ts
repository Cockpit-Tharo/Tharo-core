import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { requireAuth } from '../auth/authMiddleware';
import { enforceTenantScope } from '../auth/enforceTenantScope';
import Tenant from '../tenant/Tenant';
import User from '../auth/User';
import SupportTicket, { SupportTicketCategory, SupportTicketPriority } from './SupportTicket';
import { systemLogService } from '../logging/systemLogService';

const router = Router();

const ALLOWED_CATEGORIES = new Set<SupportTicketCategory>([
  'payments_banking',
  'whatsapp_templates',
  'pos_billing',
  'inventory_payroll',
  'appointments_forms',
  'branches_access',
  'billing_plan',
  'bug_report',
  'feature_request',
  'general',
]);

const ALLOWED_PRIORITIES = new Set<SupportTicketPriority>(['normal', 'high', 'urgent']);

export function getPublicSupportContactInfo() {
  const supportEmail =
    process.env.THARO_SUPPORT_EMAIL ||
    process.env.SUPPORT_EMAIL ||
    'support@tharo.tech';
  const supportPhone =
    process.env.THARO_SUPPORT_PHONE ||
    process.env.SUPPORT_PHONE ||
    '+91 98200 00000';
  const supportWhatsapp =
    process.env.THARO_SUPPORT_WHATSAPP ||
    supportPhone;
  const supportHours =
    process.env.THARO_SUPPORT_HOURS ||
    'Mon–Sat · 9:00 AM – 8:00 PM IST (Urgent issues monitored 24/7)';
  return {
    email: supportEmail,
    phone: supportPhone,
    whatsapp: supportWhatsapp,
    hours: supportHours,
  };
}

function generateTicketNumber(): string {
  const suffix = crypto.randomInt(10000, 99999);
  const stamp = new Date().toISOString().slice(2, 10).replace(/-/g, '').slice(2); // MMDD
  return `TKT-${stamp}-${suffix}`;
}

/**
 * GET /api/support/contact-info
 * Public/authenticated endpoint returning Tharo support contact details (email, phone, WhatsApp, hours).
 */
router.get('/contact-info', (_req: Request, res: Response) => {
  return res.status(200).json({
    success: true,
    contact: getPublicSupportContactInfo(),
  });
});

/**
 * GET /api/support/tickets
 * Lists support tickets raised by the active workspace.
 */
router.get('/tickets', requireAuth, enforceTenantScope, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ error: 'Valid workspace tenantId is required.' });
    }
    const tenantObjId = new mongoose.Types.ObjectId(tenantId);

    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';
    const query: Record<string, any> = { tenantId: tenantObjId };
    if (statusFilter && statusFilter !== 'all') {
      query.status = statusFilter;
    }

    const tickets = await SupportTicket.find(query)
      .sort({ lastMessageAt: -1 })
      .limit(50)
      .lean();

    const unreadCount = tickets.filter((t: any) => Boolean(t.unreadByCustomer)).length;

    return res.status(200).json({
      success: true,
      contact: getPublicSupportContactInfo(),
      unreadCount,
      tickets,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load support tickets.' });
  }
});

/**
 * POST /api/support/tickets
 * Creates a new support ticket or quick message sent directly to Tharo HQ.
 */
router.post('/tickets', requireAuth, enforceTenantScope, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ error: 'Valid workspace tenantId is required.' });
    }
    const tenantObjId = new mongoose.Types.ObjectId(tenantId);

    const subjectRaw = String(req.body?.subject || '').trim();
    const messageRaw = String(req.body?.message || req.body?.body || '').trim();
    const rawCat = String(req.body?.category || 'general').trim() as SupportTicketCategory;
    const rawPriority = String(req.body?.priority || 'normal').trim() as SupportTicketPriority;
    const branchId = String(req.body?.branchId || req.headers['x-branch-id'] || 'main').trim() || 'main';
    const branchName = String(req.body?.branchName || '').trim();
    const affectedPage = String(req.body?.affectedPage || '').trim().slice(0, 80);
    const affectedPageLabel = String(req.body?.affectedPageLabel || '').trim().slice(0, 120);

    if (messageRaw.length < 4) {
      return res.status(400).json({ error: 'Please write a message of at least 4 characters so our team can assist.' });
    }

    const category: SupportTicketCategory = ALLOWED_CATEGORIES.has(rawCat) ? rawCat : 'general';
    const priority: SupportTicketPriority = ALLOWED_PRIORITIES.has(rawPriority) ? rawPriority : 'normal';
    const subject = (subjectRaw || messageRaw.slice(0, 72) || 'Support Inquiry').slice(0, 200);

    const [tenant, user] = await Promise.all([
      Tenant.findById(tenantObjId).select('name slug vertical').lean(),
      User.findById(req.user!.userId).select('name email').lean(),
    ]);

    if (!tenant) {
      return res.status(404).json({ error: 'Workspace tenant not found.' });
    }

    const senderName = String((user as any)?.name || req.user?.email || 'Workspace User').trim();
    const senderEmail = String((user as any)?.email || req.user?.email || '').trim().toLowerCase();
    const now = new Date();

    const ticket = await SupportTicket.create({
      ticketNumber: generateTicketNumber(),
      tenantId: tenantObjId,
      tenantName: String((tenant as any).name || 'Workspace'),
      tenantSlug: String((tenant as any).slug || 'workspace'),
      vertical: String((tenant as any).vertical || 'salon'),
      branchId,
      branchName,
      affectedPage,
      affectedPageLabel,
      createdByUserId: new mongoose.Types.ObjectId(req.user!.userId),
      createdByName: senderName,
      createdByEmail: senderEmail,
      category,
      priority,
      subject,
      status: 'open',
      messages: [
        {
          senderType: 'customer',
          senderName,
          senderEmail,
          body: messageRaw.slice(0, 4000),
          createdAt: now,
        },
      ],
      lastMessageAt: now,
      lastReplyBy: 'customer',
      unreadByHq: true,
      unreadByCustomer: false,
    });

    systemLogService.logMajorEvent({
      level: priority === 'urgent' ? 'WARN' : 'INFO',
      category: 'TENANT',
      vertical: String((tenant as any).vertical || 'salon') as any,
      action: 'SUPPORT_TICKET_CREATED',
      summary: `${senderName} (${(tenant as any).name}) opened ticket ${ticket.ticketNumber}${affectedPageLabel ? ` [${affectedPageLabel}]` : ''}: ${subject}`,
      tenantId: tenantObjId.toString(),
      tenantSlug: String((tenant as any).slug || ''),
      details: { ticketId: ticket._id.toString(), ticketNumber: ticket.ticketNumber, category, priority, branchId, affectedPage, affectedPageLabel },
      source: 'supportTicketRouter',
    });

    return res.status(201).json({
      success: true,
      ticket,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to submit support ticket.' });
  }
});

/**
 * POST /api/support/tickets/:id/reply
 * Customer appends a follow-up message to an existing workspace support ticket.
 */
router.post('/tickets/:id/reply', requireAuth, enforceTenantScope, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ error: 'Valid workspace tenantId is required.' });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid ticket ID.' });
    }

    const messageRaw = String(req.body?.message || req.body?.body || '').trim();
    if (!messageRaw) {
      return res.status(400).json({ error: 'Reply message cannot be empty.' });
    }

    const tenantObjId = new mongoose.Types.ObjectId(tenantId);
    const ticket = await SupportTicket.findOne({
      _id: new mongoose.Types.ObjectId(req.params.id),
      tenantId: tenantObjId,
    });

    if (!ticket) {
      return res.status(404).json({ error: 'Support ticket not found.' });
    }

    const user = await User.findById(req.user!.userId).select('name email').lean();
    const senderName = String((user as any)?.name || req.user?.email || 'Workspace User').trim();
    const senderEmail = String((user as any)?.email || req.user?.email || '').trim().toLowerCase();
    const now = new Date();

    ticket.messages.push({
      senderType: 'customer',
      senderName,
      senderEmail,
      body: messageRaw.slice(0, 4000),
      createdAt: now,
    });

    if (ticket.status === 'waiting_for_customer' || ticket.status === 'resolved' || ticket.status === 'closed') {
      ticket.status = 'open';
    }
    ticket.lastMessageAt = now;
    ticket.lastReplyBy = 'customer';
    ticket.unreadByHq = true;
    ticket.unreadByCustomer = false;

    await ticket.save();
    return res.status(200).json({ success: true, ticket });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to send reply.' });
  }
});

/**
 * POST /api/support/tickets/:id/mark-read
 * Clears unreadByCustomer badge when workspace admin opens a ticket thread.
 */
router.post('/tickets/:id/mark-read', requireAuth, enforceTenantScope, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId) || !mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid ticket or tenant identifier.' });
    }
    await SupportTicket.updateOne(
      { _id: new mongoose.Types.ObjectId(req.params.id), tenantId: new mongoose.Types.ObjectId(tenantId) },
      { $set: { unreadByCustomer: false } }
    );
    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to mark ticket as read.' });
  }
});

export default router;
