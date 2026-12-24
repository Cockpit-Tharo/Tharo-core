import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { verifyAccessToken } from '../auth/authService';
import User from '../auth/User';
import Tenant from '../tenant/Tenant';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import WebsiteLead from './WebsiteLead';

const router = Router();

const CreateWebsiteLeadSchema = z.object({
  source: z
    .enum(['contact_form', 'plan_quiz', 'waitlist', 'custom_quote', 'billing_fallback'])
    .default('contact_form'),
  name: z.string().trim().max(140).optional(),
  email: z.string().trim().email('Please enter a valid email address.').max(180).optional().or(z.literal('')),
  phone: z.string().trim().max(32).optional(),
  businessName: z.string().trim().max(160).optional(),
  vertical: z.string().trim().max(60).optional(),
  branchCount: z.union([z.string().trim().max(60), z.number()]).optional(),
  teamSize: z.union([z.string().trim().max(60), z.number()]).optional(),
  recommendedPlanId: z.string().trim().max(60).optional(),
  quizAnswers: z.record(z.unknown()).optional(),
  message: z.string().trim().max(4000).optional(),
  referrerUrl: z.string().trim().max(500).optional(),
  website_hp: z.string().optional(),
});

function extractOptionalUserId(req: Request): string | null {
  try {
    const authHeader = String(req.headers.authorization || '').trim();
    const bearer = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const cookieToken = String((req as any).cookies?.tharo_access || '').trim();
    const token = bearer || cookieToken;
    if (!token) return null;
    const payload = verifyAccessToken(token);
    return payload?.userId ? String(payload.userId) : null;
  } catch {
    return null;
  }
}

function normalizePhoneDigits(raw?: string): string {
  return String(raw || '').replace(/[^0-9]/g, '');
}

/**
 * POST /api/public/website-leads
 * Public endpoint for tharo.tech contact forms, plan recommender quiz leads,
 * coming-soon vertical waitlist requests, and billing fallback activation requests.
 */
router.post('/', async (req: Request, res: Response) => {
  const parse = CreateWebsiteLeadSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  const data = parse.data;
  if (data.website_hp && data.website_hp.trim().length > 0) {
    return res.status(201).json({ success: true, storedInDatabase: false });
  }

  const linkedUserId = extractOptionalUserId(req);
  let resolvedName = (data.name || '').trim();
  let resolvedEmail = (data.email || '').trim().toLowerCase();
  const cleanPhone = (data.phone || '').trim();
  const phoneDigits = normalizePhoneDigits(cleanPhone);

  if (linkedUserId && (!resolvedName || !resolvedEmail)) {
    const userDoc = await User.findById(linkedUserId).select('name email').lean().catch(() => null);
    if (userDoc) {
      if (!resolvedName && userDoc.name) resolvedName = String(userDoc.name).trim();
      if (!resolvedEmail && userDoc.email) resolvedEmail = String(userDoc.email).trim().toLowerCase();
    }
  }

  if (!resolvedEmail && phoneDigits.length < 7 && !linkedUserId) {
    return res.status(400).json({
      error: 'Please provide a phone number or email address so our team can reach you.',
    });
  }

  try {
    const lead = await WebsiteLead.create({
      source: data.source,
      name: resolvedName || data.businessName || 'Website Visitor',
      ...(resolvedEmail ? { email: resolvedEmail } : {}),
      ...(cleanPhone ? { phone: cleanPhone } : {}),
      ...(data.businessName ? { businessName: data.businessName } : {}),
      ...(data.vertical ? { vertical: data.vertical.toLowerCase() } : {}),
      ...(data.branchCount !== undefined ? { branchCount: String(data.branchCount) } : {}),
      ...(data.teamSize !== undefined ? { teamSize: String(data.teamSize) } : {}),
      ...(data.recommendedPlanId ? { recommendedPlanId: data.recommendedPlanId } : {}),
      ...(data.quizAnswers ? { quizAnswers: data.quizAnswers } : {}),
      ...(data.message ? { message: data.message } : {}),
      ...(data.referrerUrl ? { referrerUrl: data.referrerUrl } : {}),
      linkedUserId: linkedUserId || null,
      status: 'new',
    });

    // Best-effort mirror to internal sales workspace CRM when configured
    const salesSlug = (
      process.env.THARO_SALES_WORKSPACE_SLUG ||
      process.env.NEXT_PUBLIC_THARO_SALES_WORKSPACE_SLUG ||
      ''
    )
      .trim()
      .toLowerCase();

    if (salesSlug && phoneDigits.length >= 8) {
      try {
        const salesTenant = await Tenant.findOne({ slug: salesSlug, active: { $ne: false } })
          .select('_id')
          .lean();
        if (salesTenant?._id) {
          const customer = await Customer.findOneAndUpdate(
            { tenantId: salesTenant._id, phoneNumber: phoneDigits },
            {
              $setOnInsert: {
                tenantId: salesTenant._id,
                phoneNumber: phoneDigits,
                name: resolvedName || data.businessName || 'Website Lead',
                ...(resolvedEmail ? { email: resolvedEmail } : {}),
              },
              $addToSet: { tags: `website_${data.source}` },
            },
            { upsert: true, new: true }
          );

          await Message.create({
            tenantId: salesTenant._id,
            customerId: customer._id,
            direction: 'inbound',
            messageType: 'text',
            content: `[Website ${data.source}] ${data.businessName ? `${data.businessName} · ` : ''}${
              data.vertical ? `${data.vertical} · ` : ''
            }${data.message || 'Requested follow-up'}`,
            senderName: resolvedName || 'Website Visitor',
          });
        }
      } catch {
        // Non-fatal: primary WebsiteLead document is already persisted
      }
    }

    return res.status(201).json({
      success: true,
      leadId: String(lead._id),
      storedInDatabase: true,
    });
  } catch (err: any) {
    console.error('[WebsiteLead Create Error]', err?.message || err);
    return res.status(500).json({ error: 'Unable to save inquiry right now.' });
  }
});

export default router;
