import { Router, Request, Response } from 'express';
import axios from 'axios';
import { z } from 'zod';
import { requireAuth, requireRole } from '../auth/authMiddleware';
import { hashPassword } from '../auth/authService';
import User from '../auth/User';
import Tenant from '../tenant/Tenant';
import { syncTenantTemplates } from '../templates/templateSyncService';
import WalletTransaction from '../wallet/WalletTransaction';
import { creditTenantWallet } from '../wallet/walletService';
import WebhookDeadLetter from '../webhook/WebhookDeadLetter';
import { replayDeadLetter } from '../webhook/webhookRouter';
import { systemLogService, SystemEventLog } from '../logging';

const router = Router();

// All admin routes require authentication and SUPER_ADMIN role
router.use(requireAuth, requireRole('SUPER_ADMIN'));

// ── Validation Schemas ──────────────────────────────────────────────────────
const CreateTenantSchema = z.object({
  name: z.string().min(2).max(100),
  slug: z.string().min(2).max(50).regex(/^[a-z0-9_-]+$/, 'Slug must be lowercase alphanumeric with hyphens/underscores'),
  vertical: z.enum(['dental', 'salon', 'clinic', 'real_estate', 'retail', 'general']),
  planTier: z.enum(['standard_pro', 'enterprise']).default('standard_pro'),
  adminEmail: z.string().email(),
  adminName: z.string().min(2),
  adminPassword: z.string().min(8),
  initialWalletCredit: z.number().min(0).default(0)
});

const AddChannelSchema = z.object({
  channelId: z.string().min(1),
  label: z.string().min(1),
  wabaId: z.string().min(1),
  phoneNumberId: z.string().min(1),
  displayPhoneNumber: z.string().min(10),
  accessToken: z.string().min(10),
  isDefault: z.boolean().default(false)
});

const WalletRechargeSchema = z.object({
  amount: z.number().min(10, 'Minimum recharge is ₹10'),
  description: z.string().default('Manual recharge by platform admin'),
  reference: z.string().optional()
});

// ── POST /api/admin/tenants :  Create New Tenant ──────────────────────────
router.post('/tenants', async (req: Request, res: Response) => {
  const parse = CreateTenantSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  const { name, slug, vertical, planTier, adminEmail, adminName, adminPassword, initialWalletCredit } = parse.data;

  try {
    // Check slug uniqueness
    const existing = await Tenant.findOne({ slug });
    if (existing) {
      return res.status(409).json({ error: `Tenant with slug "${slug}" already exists.` });
    }

    // Check admin email uniqueness
    const existingUser = await User.findOne({ email: adminEmail });
    if (existingUser) {
      return res.status(409).json({ error: `Email "${adminEmail}" is already registered.` });
    }

    // Create tenant
    const tenant = await Tenant.create({
      name,
      slug,
      vertical,
      planTier,
      billingStatus: 'active',
      entitlements: {
        maxWhatsAppNumbers: planTier === 'enterprise' ? 10 : 1,
        maxAgentSeats: planTier === 'enterprise' ? 50 : 5,
        hasMultiBranchRouting: planTier === 'enterprise',
        hasCustomDomainAdapter: true,
        hasVoiceTranscription: true
      },
      wallet: {
        balance: initialWalletCredit,
        currency: 'INR'
      }
    });

    // Create first admin user for this tenant
    const passwordHash = await hashPassword(adminPassword);
    const adminUser = await User.create({
      name: adminName,
      email: adminEmail,
      passwordHash,
      tenantId: tenant._id,
      role: 'TENANT_ADMIN',
      isActive: true
    });

    // Record initial wallet credit if any
    if (initialWalletCredit > 0) {
      await WalletTransaction.create({
        tenantId: tenant._id,
        type: 'credit',
        amount: initialWalletCredit,
        balanceBefore: 0,
        balanceAfter: initialWalletCredit,
        description: `Initial wallet credit on tenant creation`,
        category: 'manual_recharge',
        performedBy: req.user!.userId
      });
    }

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'TENANT',
      action: 'TENANT_CREATED',
      summary: `New practice tenant "${tenant.name}" (${slug}, ${vertical}, ${planTier}) provisioned.`,
      tenantId: tenant._id,
      tenantSlug: slug,
      req,
      details: {
        vertical,
        planTier,
        adminEmail,
        initialWalletCredit
      },
      target: {
        type: 'tenant',
        id: tenant._id.toString(),
        name: tenant.name
      }
    });

    console.log(`[Admin] New tenant created: ${slug} (${vertical}) by ${req.user!.email}`);

    return res.status(201).json({
      message: 'Tenant created successfully.',
      tenant: {
        id: tenant._id,
        name: tenant.name,
        slug: tenant.slug,
        vertical: tenant.vertical,
        planTier: tenant.planTier
      },
      adminUser: {
        id: adminUser._id,
        email: adminUser.email,
        role: adminUser.role
      }
    });
  } catch (err: any) {
    console.error('[Admin] Create tenant error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/tenants :  List All Tenants ────────────────────────────
router.get('/tenants', async (_req: Request, res: Response) => {
  try {
    const tenants = await Tenant.find({})
      .select('name slug vertical planTier billingStatus active wallet.balance channels createdAt')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({ tenants, count: tenants.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── POST /api/admin/tenants/:tenantId/channels :  Add WhatsApp Number ────
router.post('/tenants/:tenantId/channels', async (req: Request, res: Response) => {
  const parse = AddChannelSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  try {
    const tenant = await Tenant.findById(req.params.tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    // Enforce entitlements
    if (tenant.channels.length >= tenant.entitlements.maxWhatsAppNumbers) {
      return res.status(403).json({
        error: `This tenant's plan allows a maximum of ${tenant.entitlements.maxWhatsAppNumbers} WhatsApp number(s). ` +
               `Upgrade to enterprise for more.`
      });
    }

    // Check phoneNumberId uniqueness across ALL tenants
    const conflictingTenant = await Tenant.findOne({ 'channels.phoneNumberId': parse.data.phoneNumberId });
    if (conflictingTenant) {
      return res.status(409).json({
        error: `Phone Number ID ${parse.data.phoneNumberId} is already registered to tenant "${conflictingTenant.slug}".`
      });
    }

    tenant.channels.push({
      channelId: parse.data.channelId,
      label: parse.data.label,
      wabaId: parse.data.wabaId,
      phoneNumberId: parse.data.phoneNumberId,
      displayPhoneNumber: parse.data.displayPhoneNumber,
      accessToken: parse.data.accessToken,
      webhookVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN || 'kernel_verify_token',
      qualityRating: 'GREEN',
      messagingLimitTier: 'TIER_250',
      isDefault: parse.data.isDefault || tenant.channels.length === 0,
      assignedQueues: []
    });

    await tenant.save();

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'CHANNELS',
      action: 'CHANNEL_CONNECTED',
      summary: `WhatsApp number ${parse.data.displayPhoneNumber} added to tenant "${tenant.slug}".`,
      tenantId: tenant._id,
      tenantSlug: tenant.slug,
      req,
      details: {
        wabaId: parse.data.wabaId,
        phoneNumberId: parse.data.phoneNumberId,
        label: parse.data.label
      },
      target: {
        type: 'channel',
        id: parse.data.phoneNumberId,
        name: parse.data.displayPhoneNumber
      }
    });

    // Trigger immediate template sync for this tenant's new WABA
    syncTenantTemplates(tenant._id.toString()).catch(err => {
      console.warn(`[Admin] Template sync failed for new channel: ${err.message}`);
    });

    return res.status(201).json({ 
      message: 'WhatsApp channel added successfully.',
      channelsCount: tenant.channels.length
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── POST /api/admin/tenants/:tenantId/channels/embedded-signup ────────────
const EmbeddedSignupSchema = z.object({
  code: z.string().min(5),
  channelId: z.string().min(1),
  label: z.string().min(1),
  isDefault: z.boolean().default(false)
});

router.post('/tenants/:tenantId/channels/embedded-signup', async (req: Request, res: Response) => {
  const parse = EmbeddedSignupSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  const { code, channelId, label, isDefault } = parse.data;
  const appId = process.env.META_APP_ID || '';
  const appSecret = process.env.META_APP_SECRET || '';

  try {
    const tenant = await Tenant.findById(req.params.tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    // 1. Exchange OAuth code for permanent system user token
    const tokenRes = await axios.get('https://graph.facebook.com/v22.0/oauth/access_token', {
      params: {
        client_id: appId,
        client_secret: appSecret,
        code
      }
    });

    const accessToken = tokenRes.data?.access_token;
    if (!accessToken) throw new Error('Failed to obtain access token from Meta OAuth code.');

    // 2. Inspect debug_token to extract granular scopes and WABA ID
    const debugRes = await axios.get('https://graph.facebook.com/v22.0/debug_token', {
      params: {
        input_token: accessToken,
        access_token: `${appId}|${appSecret}`
      }
    });

    const granularScopes = debugRes.data?.data?.granular_scopes || [];
    const whatsappScope = granularScopes.find((s: any) => s.scope === 'whatsapp_business_management');
    const targetWabaId = whatsappScope?.target_ids?.[0];

    if (!targetWabaId) {
      throw new Error('No WhatsApp Business Account (WABA) permission granted in OAuth dialog.');
    }

    // 3. Fetch phone numbers registered under this WABA
    const phoneRes = await axios.get(`https://graph.facebook.com/v22.0/${targetWabaId}/phone_numbers`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    const primaryPhone = phoneRes.data?.data?.[0];
    if (!primaryPhone) {
      throw new Error(`No active phone numbers found under WABA ID: ${targetWabaId}`);
    }

    // 4. Subscribe the WABA to our webhook application automatically
    await axios.post(`https://graph.facebook.com/v22.0/${targetWabaId}/subscribed_apps`, {}, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    // 5. Check if phoneNumberId already registered
    const existing = await Tenant.findOne({ 'channels.phoneNumberId': primaryPhone.id });
    if (existing && existing._id.toString() !== tenant._id.toString()) {
      return res.status(409).json({ error: 'Phone number is already associated with another tenant.' });
    }

    tenant.channels.push({
      channelId,
      label,
      wabaId: targetWabaId,
      phoneNumberId: primaryPhone.id,
      displayPhoneNumber: primaryPhone.display_phone_number || primaryPhone.id,
      accessToken,
      webhookVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN || 'kernel_verify_token',
      qualityRating: (primaryPhone.quality_rating || 'GREEN') as any,
      messagingLimitTier: primaryPhone.throughput?.level || 'TIER_250',
      isDefault: isDefault || tenant.channels.length === 0,
      assignedQueues: []
    });

    await tenant.save();

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'CHANNELS',
      action: 'CHANNEL_EMBEDDED_SIGNUP',
      summary: `Meta Embedded Signup finished: ${primaryPhone.display_phone_number} connected to "${tenant.slug}".`,
      tenantId: tenant._id,
      tenantSlug: tenant.slug,
      req,
      details: {
        wabaId: targetWabaId,
        phoneNumberId: primaryPhone.id,
        tier: primaryPhone.throughput?.level || 'TIER_250'
      },
      target: {
        type: 'channel',
        id: primaryPhone.id,
        name: primaryPhone.display_phone_number
      }
    });

    // Trigger immediate template sync
    syncTenantTemplates(tenant._id.toString()).catch(console.error);

    return res.status(201).json({
      message: 'WhatsApp number onboarded via Embedded Signup successfully.',
      channel: {
        channelId,
        label,
        phoneNumberId: primaryPhone.id,
        displayPhoneNumber: primaryPhone.display_phone_number,
        wabaId: targetWabaId
      }
    });
  } catch (err: any) {
    console.error('[Embedded Signup Error]', err.response?.data || err.message);
    return res.status(500).json({ error: err.response?.data?.error?.message || err.message });
  }
});

// ── POST /api/admin/tenants/:tenantId/wallet/recharge ────────────────────
router.post('/tenants/:tenantId/wallet/recharge', async (req: Request, res: Response) => {
  const parse = WalletRechargeSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  try {
    const tenant = await Tenant.findById(req.params.tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const result = await creditTenantWallet({
      tenantId: tenant._id,
      amount: parse.data.amount,
      description: parse.data.description,
      reference: parse.data.reference,
      category: 'manual_recharge',
      performedBy: req.user!.userId
    });

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'BILLING',
      action: 'WALLET_RECHARGE',
      summary: `Practice wallet credited with ₹${parse.data.amount} for tenant "${tenant.slug}". New balance: ₹${result.balanceAfter}.`,
      tenantId: tenant._id,
      tenantSlug: tenant.slug,
      req,
      details: {
        amount: parse.data.amount,
        balanceBefore: result.balanceBefore,
        balanceAfter: result.balanceAfter,
        reference: parse.data.reference
      },
      target: {
        type: 'wallet',
        id: tenant._id.toString(),
        name: tenant.name
      }
    });

    console.log(`[Admin] Wallet recharged ₹${parse.data.amount} for tenant ${tenant.slug} by ${req.user!.email}`);
    return res.status(200).json({ newBalance: result.balanceAfter, transaction: result.transaction });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── POST /api/admin/tenants/:tenantId/invite ─────────────────────────────
router.post('/tenants/:tenantId/invite', async (req: Request, res: Response) => {
  const InviteSchema = z.object({
    name: z.string().min(2),
    email: z.string().email(),
    password: z.string().min(8),
    role: z.enum(['TENANT_ADMIN', 'AGENT', 'VIEWER']).default('AGENT'),
    assignedQueues: z.array(z.string()).default([])
  });

  const parse = InviteSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  try {
    const tenant = await Tenant.findById(req.params.tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    // Enforce agent seat limit
    const currentAgentCount = await User.countDocuments({ tenantId: tenant._id, isActive: true });
    if (currentAgentCount >= tenant.entitlements.maxAgentSeats) {
      return res.status(403).json({
        error: `Agent seat limit reached (${tenant.entitlements.maxAgentSeats}). Upgrade plan to add more agents.`
      });
    }

    const existingUser = await User.findOne({ email: parse.data.email });
    if (existingUser) {
      return res.status(409).json({ error: 'Email already registered.' });
    }

    const passwordHash = await hashPassword(parse.data.password);
    const user = await User.create({
      name: parse.data.name,
      email: parse.data.email,
      passwordHash,
      tenantId: tenant._id,
      role: parse.data.role,
      assignedQueues: parse.data.assignedQueues,
      isActive: true
    });

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'TENANT',
      action: 'TENANT_USER_INVITED',
      summary: `User "${user.name}" (${user.email}) invited as ${user.role} to practice "${tenant.slug}".`,
      tenantId: tenant._id,
      tenantSlug: tenant.slug,
      req,
      details: {
        role: user.role,
        assignedQueues: user.assignedQueues
      },
      target: {
        type: 'user',
        id: user._id.toString(),
        name: user.name
      }
    });

    return res.status(201).json({
      message: 'User invited successfully.',
      user: { id: user._id, name: user.name, email: user.email, role: user.role }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── DELETE /api/admin/tenants/:tenantId ─────────────────────────────────
router.delete('/tenants/:tenantId', async (req: Request, res: Response) => {
  try {
    const tenant = await Tenant.findByIdAndUpdate(
      req.params.tenantId,
      { active: false, billingStatus: 'cancelled' },
      { new: true }
    );
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    // Deactivate all users of this tenant
    await User.updateMany({ tenantId: req.params.tenantId }, { isActive: false });

    systemLogService.logMajorEvent({
      level: 'WARN',
      category: 'TENANT',
      action: 'TENANT_DEACTIVATED',
      summary: `Practice tenant "${tenant.slug}" deactivated and all associated user accounts suspended.`,
      tenantId: tenant._id,
      tenantSlug: tenant.slug,
      req,
      target: {
        type: 'tenant',
        id: tenant._id.toString(),
        name: tenant.slug
      }
    });

    console.log(`[Admin] Tenant ${tenant.slug} deactivated by ${req.user!.email}`);
    return res.status(200).json({ message: `Tenant "${tenant.slug}" has been deactivated.` });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/deadletter :  List Failed Webhooks ──────────────────────
router.get('/deadletter', async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
    const skip = (page - 1) * limit;

    const query: any = {};
    if (req.query.status) query.status = req.query.status;

    const [records, total] = await Promise.all([
      WebhookDeadLetter.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      WebhookDeadLetter.countDocuments(query)
    ]);

    return res.status(200).json({ records, total, page, limit });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── POST /api/admin/deadletter/:id/replay :  Replay Dead Letter ────────────
router.post('/deadletter/:id/replay', async (req: Request, res: Response) => {
  try {
    const result = await replayDeadLetter(req.params.id);

    systemLogService.logMajorEvent({
      level: 'WARN',
      category: 'WEBHOOK',
      action: 'DEADLETTER_REPLAYED',
      summary: `Dead letter webhook record "${req.params.id}" manually replayed by ${req.user!.email}.`,
      req,
      details: {
        deadLetterId: req.params.id,
        result
      },
      target: {
        type: 'webhook_deadletter',
        id: req.params.id
      }
    });

    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/logs :  List & Search System Audit Logs (SUPER_ADMIN) ───
router.get('/logs', async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(Math.max(1, parseInt(req.query.limit as string) || 25), 100);
    const skip = (page - 1) * limit;

    const query: any = {};

    if (req.query.level && req.query.level !== 'ALL') {
      query.level = req.query.level;
    }
    if (req.query.category && req.query.category !== 'ALL') {
      query.category = req.query.category;
    }
    if (req.query.vertical && req.query.vertical !== 'ALL') {
      query.vertical = req.query.vertical;
    }
    if (req.query.tenantId) {
      query.tenantId = req.query.tenantId;
    }
    if (req.query.action) {
      query.action = req.query.action;
    }
    if (req.query.startDate || req.query.endDate) {
      query.timestamp = {};
      if (req.query.startDate) query.timestamp.$gte = new Date(req.query.startDate as string);
      if (req.query.endDate) query.timestamp.$lte = new Date(req.query.endDate as string);
    }
    if (req.query.search) {
      const searchRegex = new RegExp(String(req.query.search).trim(), 'i');
      query.$or = [
        { summary: searchRegex },
        { action: searchRegex },
        { tenantSlug: searchRegex },
        { 'actor.email': searchRegex },
        { 'actor.name': searchRegex },
        { 'clientResolution.incidentReferenceCode': searchRegex },
        { 'clientResolution.friendlyTitle': searchRegex }
      ];
    }

    const [logs, total] = await Promise.all([
      SystemEventLog.find(query)
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      SystemEventLog.countDocuments(query)
    ]);

    return res.status(200).json({
      logs,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err: any) {
    console.error('[Admin] Query logs error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/logs/stats :  24h Diagnostic KPI Summary ────────────────
router.get('/logs/stats', async (req: Request, res: Response) => {
  try {
    const past24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const baseMatch: any = { timestamp: { $gte: past24h } };
    if (req.query.vertical && req.query.vertical !== 'ALL') {
      baseMatch.vertical = req.query.vertical;
    }

    const [totalEvents, errorCount, securityAlerts, categoryBreakdown, topTenants] = await Promise.all([
      SystemEventLog.countDocuments(baseMatch),
      SystemEventLog.countDocuments({ ...baseMatch, level: 'ERROR' }),
      SystemEventLog.countDocuments({ ...baseMatch, level: 'SECURITY' }),
      SystemEventLog.aggregate([
        { $match: baseMatch },
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      SystemEventLog.aggregate([
        { $match: { ...baseMatch, tenantSlug: { $ne: null } } },
        { $group: { _id: '$tenantSlug', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 }
      ])
    ]);

    return res.status(200).json({
      window: '24h',
      totalEvents,
      errorCount,
      securityAlerts,
      categoryBreakdown: categoryBreakdown.reduce((acc: any, curr: any) => {
        acc[curr._id] = curr.count;
        return acc;
      }, {}),
      topTenants: topTenants.map((t: any) => ({ tenantSlug: t._id, eventCount: t.count }))
    });
  } catch (err: any) {
    console.error('[Admin] Log stats error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/logs/:id :  Single Event Detailed Inspection ─────────────
router.get('/logs/:id', async (req: Request, res: Response) => {
  try {
    const log = await SystemEventLog.findById(req.params.id).lean();
    if (!log) {
      return res.status(404).json({ error: 'System log event not found.' });
    }
    return res.status(200).json({ log });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/tenant-alerts/:tenantId : Active Client-Facing Issues ────
router.get('/tenant-alerts/:tenantId', async (req: Request, res: Response) => {
  try {
    const past7Days = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const alerts = await SystemEventLog.find({
      tenantId: req.params.tenantId,
      level: { $in: ['ERROR', 'WARN'] },
      timestamp: { $gte: past7Days },
      clientResolution: { $exists: true }
    })
      .select('timestamp level category action summary clientResolution')
      .sort({ timestamp: -1 })
      .limit(10)
      .lean();

    return res.status(200).json({ alerts });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
