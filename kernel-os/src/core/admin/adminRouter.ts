import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import axios from 'axios';
import { z } from 'zod';
import { requireAuth, requireRole, invalidateAuthStatusCache } from '../auth/authMiddleware';
import { enforceTenantScope } from '../auth/enforceTenantScope';
import {
  CanonicalAuditVertical,
  normalizeWorkspaceVertical,
  resolveAuditAccess
} from '../auth/rolesRouter';
import { hashPassword } from '../auth/authService';
import User from '../auth/User';
import Tenant, { invalidateTenantCache } from '../tenant/Tenant';
import {
  syncTenantTemplates,
  ensureAndSubmitSalonFixedTemplates,
} from '../templates/templateSyncService';
import WalletTransaction from '../wallet/WalletTransaction';
import { creditTenantWallet } from '../wallet/walletService';
import WebhookDeadLetter from '../webhook/WebhookDeadLetter';
import { replayDeadLetter } from '../webhook/webhookRouter';
import { systemLogService, SystemEventLog } from '../logging';
import DentalAuditLog from '../../models/dental/DentalAuditLog';
import { encryptSecret } from '../security/secretCrypto';
import {
  exchangeEmbeddedSignupOAuth,
  scheduleCoexHistorySyncJob,
} from '../messaging/coexOnboardingHelper';

const router = Router();

// All admin routes require authentication & tenant scoping; individual routes enforce SUPER_ADMIN vs TENANT_ADMIN scope
router.use(requireAuth);
router.use(enforceTenantScope);

const requireSuperAdmin = requireRole('SUPER_ADMIN');

const DEVELOPER_OS_LEGACY_ACTIONS = [
  'DEMAND_ISSUED',
  'SNAG_LOGGED',
  'PARTNER_BROADCAST',
  'DEMAND_PAYMENT_RECORDED',
  'RE_CAMPAIGN_CREATED',
  'MILESTONE_CREATED',
  'MILESTONE_UPDATED',
  'SNAG_RESOLVED',
  'PARTNER_CREATED',
  'PROJECT_CREATED',
  'PROJECT_UPDATED',
  'UNIT_CREATED',
  'UNIT_UPDATED',
  'UNIT_BULK_GENERATED',
  'UNIT_HOLD_ACQUIRED',
  'UNIT_STATUS_UPDATED'
];

const BROKER_OS_LEGACY_ACTIONS = [
  'CO_BROKING_SPLIT_LOCKED',
  'BROKER_NUDGE_SENT',
  'BROKER_TALLY_EXPORTED',
  'BROKER_DEAL_EXPENSE_ADDED',
  'BROKER_LEAD_TAGGED',
  'LEAD_CREATED',
  'LEAD_UPDATED',
  'DEAL_CREATED',
  'DEAL_UPDATED',
  'SITE_VISIT_SCHEDULED',
  'COMMISSION_CREATED',
  'COMMISSION_STATUS_UPDATED',
  'LEASE_CREATED'
];

function normalizeLogVerticalFilter(raw?: unknown): CanonicalAuditVertical | 'core' | undefined {
  if (typeof raw !== 'string') return undefined;
  const canonical = normalizeWorkspaceVertical(raw);
  if (canonical) return canonical;
  const val = raw.trim().toLowerCase();
  if (val === 'core' || val === 'whatsapp') return 'core';
  return undefined;
}

function buildVerticalQueryCondition(vertical?: CanonicalAuditVertical | 'core'): Record<string, any> | null {
  if (!vertical) return null;
  if (vertical === 'developer_os') {
    return {
      $or: [
        { vertical: 'developer_os' },
        { vertical: 'real_estate', action: { $in: DEVELOPER_OS_LEGACY_ACTIONS } }
      ]
    };
  }
  if (vertical === 'broker_os') {
    return {
      $or: [
        { vertical: 'broker_os' },
        { vertical: 'real_estate', action: { $in: BROKER_OS_LEGACY_ACTIONS } }
      ]
    };
  }
  return { vertical };
}

function resolveEffectiveLogVertical(log: any): CanonicalAuditVertical | 'core' {
  const raw = String(log?.vertical || '').toLowerCase();
  if (raw === 'dental' || raw === 'salon' || raw === 'developer_os' || raw === 'broker_os' || raw === 'core') {
    return raw;
  }
  if (raw === 'real_estate') {
    const action = String(log?.action || '');
    if (BROKER_OS_LEGACY_ACTIONS.includes(action) || action.startsWith('BROKER_')) {
      return 'broker_os';
    }
    return 'developer_os';
  }
  return 'core';
}

function escapeRegexLiteral(val: string): string {
  return val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sanitizeLogItemForRole(log: any, isDeveloper: boolean) {
  const cloned = { ...log, vertical: resolveEffectiveLogVertical(log) };
  if (!isDeveloper && cloned.errorDetails) {
    cloned.errorDetails = {
      message: cloned.errorDetails.message,
      code: cloned.errorDetails.code,
      upstreamProvider: cloned.errorDetails.upstreamProvider,
      httpStatus: cloned.errorDetails.httpStatus
    };
  }
  return cloned;
}

const WARN_DENTAL_ACTIONS = new Set([
  'INVOICE_EDIT',
  'DISCOUNT_OVERRIDE',
  'REFUND_ISSUED',
  'PATIENT_DELETED',
  'STOCK_ADJUSTMENT',
  'PRICE_MODIFIED'
]);

function mapDentalAuditToSystemEvent(audit: any, tenantSlugMap: Map<string, string>) {
  const ts = audit.timestamp || audit.createdAt || new Date();
  const label = audit.entityLabel ? ` — ${audit.entityLabel}` : '';
  return {
    _id: `dental_audit_${audit._id.toString()}`,
    timestamp: ts,
    level: WARN_DENTAL_ACTIONS.has(audit.action) ? 'WARN' : 'INFO',
    category: 'CLINICAL',
    vertical: 'dental',
    action: audit.action,
    summary: `[Clinic Audit] ${audit.action.replace(/_/g, ' ')} on ${audit.entityType}${label}`,
    tenantId: audit.tenantId,
    tenantSlug: tenantSlugMap.get(String(audit.tenantId)) || undefined,
    actor: {
      name: audit.actorName,
      role: audit.actorRole,
      ipAddress: audit.ipAddress
    },
    target: {
      type: audit.entityType,
      id: audit.entityId,
      name: audit.entityLabel || audit.entityId
    },
    details: {
      branchId: audit.branchId,
      ...(audit.diff ? { diff: audit.diff } : {})
    },
    resolutionStatus: audit.resolutionStatus || 'open',
    resolutionNote: audit.resolutionNote,
    resolvedBy: audit.resolvedBy,
    resolvedAt: audit.resolvedAt,
    editHistory: audit.editHistory || [],
    source: 'dental-audit'
  };
}

const UpdateAuditLogSchema = z.object({
  resolutionStatus: z.enum(['open', 'investigating', 'resolved', 'archived']).optional(),
  resolutionNote: z.string().max(2000).optional(),
  vertical: z.string().optional()
});

// ── Validation Schemas ──────────────────────────────────────────────────────
const CreateTenantSchema = z.object({
  name: z.string().min(2).max(100),
  slug: z.string().min(2).max(50).regex(/^[a-z0-9_-]+$/, 'Slug must be lowercase alphanumeric with hyphens/underscores'),
  vertical: z.enum(['dental', 'salon', 'clinic', 'real_estate', 'developer_os', 'broker_os', 'wedding', 'retail', 'general']),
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
router.post('/tenants', requireSuperAdmin, async (req: Request, res: Response) => {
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
router.get('/tenants', requireSuperAdmin, async (_req: Request, res: Response) => {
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
router.post('/tenants/:tenantId/channels', requireSuperAdmin, async (req: Request, res: Response) => {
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
      accessToken: encryptSecret(parse.data.accessToken),
      webhookVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN || 'kernel_verify_token',
      qualityRating: 'GREEN',
      messagingLimitTier: 'TIER_250',
      isDefault: parse.data.isDefault || tenant.channels.length === 0,
      assignedQueues: []
    });

    await tenant.save();
    await invalidateTenantCache(tenant);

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

    // Trigger immediate template sync & auto-submit fixed Salon workflow templates for Meta approval
    syncTenantTemplates(tenant._id.toString())
      .then(() => {
        if (tenant.vertical === 'salon') {
          return ensureAndSubmitSalonFixedTemplates(tenant._id.toString(), {
            trigger: 'channel_added',
            submitToMeta: true,
          });
        }
        return undefined;
      })
      .catch(err => {
        console.warn(`[Admin] Template sync/submit notice for new channel: ${err.message}`);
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
  isDefault: z.boolean().default(false),
  sessionMeta: z
    .object({
      sessionId: z.string().optional(),
      wabaId: z.string().optional(),
      phoneNumberId: z.string().optional(),
      messagingAccountIds: z.array(z.string()).optional(),
      isOnBizApp: z.boolean().optional(),
      event: z.string().optional(),
    })
    .optional(),
});

router.post('/tenants/:tenantId/channels/embedded-signup', requireSuperAdmin, async (req: Request, res: Response) => {
  const parse = EmbeddedSignupSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  const { code, channelId, label, isDefault, sessionMeta } = parse.data;
  const appId = process.env.META_APP_ID || '';
  const appSecret = process.env.META_APP_SECRET || '';
  if (!appId || !appSecret) {
    return res.status(400).json({
      error: 'META_APP_ID and META_APP_SECRET must be configured on Kernel OS.',
    });
  }

  try {
    const tenant = await Tenant.findById(req.params.tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const maxNumbers = Math.max(1, Number(tenant.entitlements?.maxWhatsAppNumbers ?? 1));
    if (tenant.channels.length >= maxNumbers) {
      return res.status(403).json({
        error: `Plan limit reached (${maxNumbers} WhatsApp numbers). Increase entitlements before onboarding another number.`,
      });
    }

    const {
      accessToken,
      targetWabaId,
      primaryPhone,
      detectedMode,
      webhookSubscribed,
    } = await exchangeEmbeddedSignupOAuth({
      code,
      appId,
      appSecret,
      sessionMeta,
    });

    // Check if phoneNumberId already registered
    const existing = await Tenant.findOne({ 'channels.phoneNumberId': primaryPhone.id });
    if (existing && existing._id.toString() !== tenant._id.toString()) {
      return res.status(409).json({ error: 'Phone number is already associated with another tenant.' });
    }

    const now = new Date();
    tenant.channels.push({
      channelId,
      label,
      wabaId: targetWabaId,
      phoneNumberId: primaryPhone.id,
      displayPhoneNumber: primaryPhone.display_phone_number || primaryPhone.id,
      accessToken: encryptSecret(accessToken),
      webhookVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN || 'kernel_verify_token',
      qualityRating: (primaryPhone.quality_rating || 'GREEN') as any,
      messagingLimitTier: (primaryPhone.throughput?.level || 'TIER_250') as any,
      isDefault: isDefault || tenant.channels.length === 0,
      assignedQueues: [],
      connectionMode: detectedMode,
      throughputMps: detectedMode === 'coex' ? 15 : 80,
      coexStatus: 'active',
      webhookSubscribed,
      historySyncStatus: detectedMode === 'coex' ? 'pending' : 'not_requested',
      healthStatus: 'active',
      lastAppActivityAt: detectedMode === 'coex' ? now : undefined,
      connectedAt: now,
      signupSessionId: sessionMeta?.sessionId,
    });

    await tenant.save();
    await invalidateTenantCache(tenant);

    if (detectedMode === 'coex') {
      await scheduleCoexHistorySyncJob({
        tenantId: tenant._id,
        channelId,
        phoneNumberId: primaryPhone.id,
        delayMs: 2000,
      }).catch(() => {});
    }

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'CHANNELS',
      action: 'CHANNEL_EMBEDDED_SIGNUP',
      summary: `Meta Embedded Signup finished: ${primaryPhone.display_phone_number} connected to "${tenant.slug}" (${detectedMode}).`,
      tenantId: tenant._id,
      tenantSlug: tenant.slug,
      req,
      details: {
        wabaId: targetWabaId,
        phoneNumberId: primaryPhone.id,
        detectedMode,
        tier: primaryPhone.throughput?.level || 'TIER_250'
      },
      target: {
        type: 'channel',
        id: primaryPhone.id,
        name: primaryPhone.display_phone_number
      }
    });

    // Trigger template sync (only submit fixed Salon templates on salon vertical)
    syncTenantTemplates(tenant._id.toString())
      .then(() =>
        tenant.vertical === 'salon'
          ? ensureAndSubmitSalonFixedTemplates(tenant._id.toString(), {
              trigger: 'embedded_signup',
              submitToMeta: true,
            })
          : undefined
      )
      .catch(console.error);

    return res.status(201).json({
      message: 'WhatsApp number onboarded via Embedded Signup successfully.',
      channel: {
        channelId,
        label,
        phoneNumberId: primaryPhone.id,
        displayPhoneNumber: primaryPhone.display_phone_number,
        wabaId: targetWabaId,
        detectedMode,
      }
    });
  } catch (err: any) {
    console.error('[Embedded Signup Error]', err.response?.data || err.message);
    return res.status(500).json({ error: err.response?.data?.error?.message || err.message });
  }
});

// ── POST /api/admin/tenants/:tenantId/wallet/recharge ────────────────────
router.post('/tenants/:tenantId/wallet/recharge', requireSuperAdmin, async (req: Request, res: Response) => {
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
router.post('/tenants/:tenantId/invite', requireSuperAdmin, async (req: Request, res: Response) => {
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
router.delete('/tenants/:tenantId', requireSuperAdmin, async (req: Request, res: Response) => {
  try {
    const tenant = await Tenant.findByIdAndUpdate(
      req.params.tenantId,
      { active: false, billingStatus: 'cancelled' },
      { new: true }
    );
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    await invalidateTenantCache(tenant).catch(() => {});
    invalidateAuthStatusCache({ tenantId: tenant._id.toString() });

    // Deactivate all users of this tenant & clear auth caches immediately
    const affectedUsers = await User.find({ tenantId: req.params.tenantId }).select('_id').lean();
    await User.updateMany({ tenantId: req.params.tenantId }, { isActive: false });
    for (const u of affectedUsers as any[]) {
      invalidateAuthStatusCache({ userId: String(u._id) });
    }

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
router.get('/deadletter', requireSuperAdmin, async (req: Request, res: Response) => {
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
router.post('/deadletter/:id/replay', requireSuperAdmin, async (req: Request, res: Response) => {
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

// ── GET /api/admin/logs :  Strict Single-OS Audit & System Log Query ───────
router.get('/logs', async (req: Request, res: Response) => {
  try {
    const rawVertical = typeof req.query.vertical === 'string' ? req.query.vertical.trim().toLowerCase() : '';
    const requestedVertical = normalizeLogVerticalFilter(rawVertical);
    let effectiveVertical: CanonicalAuditVertical | 'core' | undefined = requestedVertical;
    if (!effectiveVertical && rawVertical !== 'all' && req.user?.tenantId && mongoose.Types.ObjectId.isValid(req.user.tenantId)) {
      const callerTenant = await Tenant.findById(req.user.tenantId).select('vertical').lean();
      effectiveVertical = normalizeWorkspaceVertical((callerTenant as any)?.vertical);
    }
    const accessVertical =
      effectiveVertical && effectiveVertical !== 'core' ? effectiveVertical : undefined;

    const access = await resolveAuditAccess(req, 'view', accessVertical);
    if (!access.allowed) {
      return res.status(403).json({
        error: 'Access restricted. Audit & System Logs require OS Super Admin status or delegated View Audit & Logs permission.',
        code: 'AUDIT_LOGS_FORBIDDEN'
      });
    }

    if (rawVertical === 'all' && !access.isDeveloper) {
      return res.status(403).json({
        error: 'Cross-OS log views are restricted to platform developers. Query your active OS vertical directly.',
        code: 'CROSS_OS_LOGS_FORBIDDEN'
      });
    }

    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(Math.max(1, parseInt(req.query.limit as string) || 25), 100);
    const skip = (page - 1) * limit;
    if (!access.isDeveloper && !req.user?.tenantId) {
      return res.status(403).json({ error: 'Tenant scope is required to view audit logs.', code: 'TENANT_ACCESS_DENIED' });
    }
    const scopedTenantId = !access.isDeveloper ? req.user!.tenantId : (req.query.tenantId as string | undefined);
    const levelFilter = typeof req.query.level === 'string' && req.query.level !== 'ALL' ? req.query.level : undefined;
    const categoryFilter = typeof req.query.category === 'string' && req.query.category !== 'ALL' ? req.query.category : undefined;
    const resolutionStatusFilter =
      typeof req.query.resolutionStatus === 'string' && req.query.resolutionStatus !== 'ALL'
        ? req.query.resolutionStatus
        : undefined;
    const rawSearch = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const query: any = {};
    const andClauses: any[] = [];

    if (levelFilter) query.level = levelFilter;
    if (categoryFilter) query.category = categoryFilter;

    if (rawVertical !== 'all' || !access.isDeveloper) {
      const targetFilterVertical =
        effectiveVertical && (effectiveVertical !== 'core' || access.isDeveloper)
          ? effectiveVertical
          : access.vertical;
      if (targetFilterVertical) {
        const verticalCondition = buildVerticalQueryCondition(targetFilterVertical);
        if (verticalCondition) andClauses.push(verticalCondition);
      }
    }

    if (scopedTenantId) {
      query.tenantId = mongoose.Types.ObjectId.isValid(scopedTenantId)
        ? new mongoose.Types.ObjectId(scopedTenantId)
        : scopedTenantId;
    }
    if (req.query.action) {
      query.action = req.query.action;
    }
    if (resolutionStatusFilter) {
      if (resolutionStatusFilter === 'open') {
        andClauses.push({
          $or: [{ resolutionStatus: 'open' }, { resolutionStatus: { $exists: false } }, { resolutionStatus: null }]
        });
      } else {
        query.resolutionStatus = resolutionStatusFilter;
      }
    }
    if (req.query.startDate || req.query.endDate) {
      query.timestamp = {};
      if (req.query.startDate) query.timestamp.$gte = new Date(req.query.startDate as string);
      if (req.query.endDate) query.timestamp.$lte = new Date(req.query.endDate as string);
    }
    if (rawSearch) {
      const searchRegex = new RegExp(escapeRegexLiteral(rawSearch), 'i');
      andClauses.push({
        $or: [
          { summary: searchRegex },
          { action: searchRegex },
          { tenantSlug: searchRegex },
          { 'actor.email': searchRegex },
          { 'actor.name': searchRegex },
          { 'clientResolution.incidentReferenceCode': searchRegex },
          { 'clientResolution.friendlyTitle': searchRegex },
          { resolutionNote: searchRegex }
        ]
      });
    }
    if (andClauses.length > 0) {
      query.$and = andClauses;
    }

    const activeVerticalForMerge =
      rawVertical === 'all' && access.isDeveloper ? undefined : (effectiveVertical || 'dental');
    const shouldMergeClinicalAudit =
      req.query.includeClinicalAudit !== 'false' &&
      activeVerticalForMerge === 'dental' &&
      (!categoryFilter || categoryFilter === 'CLINICAL') &&
      (!levelFilter || levelFilter === 'WARN' || levelFilter === 'INFO');

    const [sysLogs, sysTotal] = await Promise.all([
      SystemEventLog.find(query)
        .sort({ timestamp: -1 })
        .skip(shouldMergeClinicalAudit ? 0 : skip)
        .limit(shouldMergeClinicalAudit ? skip + limit : limit)
        .lean(),
      SystemEventLog.countDocuments(query)
    ]);

    let mergedLogs: any[] = sysLogs.map((l: any) => sanitizeLogItemForRole(l, access.isDeveloper));
    let total = sysTotal;

    if (shouldMergeClinicalAudit) {
      const auditFilter: any = {};
      const auditAnd: any[] = [];
      if (scopedTenantId) auditFilter.tenantId = String(scopedTenantId);
      if (req.query.action) auditFilter.action = req.query.action;
      if (resolutionStatusFilter) {
        if (resolutionStatusFilter === 'open') {
          auditAnd.push({
            $or: [{ resolutionStatus: 'open' }, { resolutionStatus: { $exists: false } }, { resolutionStatus: null }]
          });
        } else {
          auditFilter.resolutionStatus = resolutionStatusFilter;
        }
      }
      if (req.query.startDate || req.query.endDate) {
        auditFilter.timestamp = {};
        if (req.query.startDate) auditFilter.timestamp.$gte = new Date(req.query.startDate as string);
        if (req.query.endDate) auditFilter.timestamp.$lte = new Date(req.query.endDate as string);
      }
      if (levelFilter === 'WARN') {
        auditFilter.action = { $in: Array.from(WARN_DENTAL_ACTIONS) };
      } else if (levelFilter === 'INFO') {
        auditFilter.action = { $nin: Array.from(WARN_DENTAL_ACTIONS) };
      }
      if (rawSearch) {
        const searchRegex = new RegExp(escapeRegexLiteral(rawSearch), 'i');
        auditAnd.push({
          $or: [
            { action: searchRegex },
            { entityType: searchRegex },
            { entityLabel: searchRegex },
            { actorName: searchRegex },
            { resolutionNote: searchRegex }
          ]
        });
      }
      if (auditAnd.length > 0) auditFilter.$and = auditAnd;

      const [clinicalLogs, clinicalTotal] = await Promise.all([
        DentalAuditLog.find(auditFilter)
          .sort({ timestamp: -1, createdAt: -1 })
          .limit(skip + limit)
          .lean(),
        DentalAuditLog.countDocuments(auditFilter)
      ]);

      const tenantIds = Array.from(
        new Set(clinicalLogs.map((c: any) => String(c.tenantId)).filter((id) => mongoose.Types.ObjectId.isValid(id)))
      );
      const tenantDocs = tenantIds.length > 0
        ? await Tenant.find({ _id: { $in: tenantIds } }).select('_id slug').lean()
        : [];
      const slugMap = new Map(tenantDocs.map((t: any) => [t._id.toString(), String(t.slug)]));

      const mappedClinical = clinicalLogs.map((a: any) =>
        sanitizeLogItemForRole(mapDentalAuditToSystemEvent(a, slugMap), access.isDeveloper)
      );

      mergedLogs = [...mergedLogs, ...mappedClinical]
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(skip, skip + limit);
      total += clinicalTotal;
    }

    return res.status(200).json({
      logs: mergedLogs,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      vertical: activeVerticalForMerge || 'all',
      scope: access.isDeveloper ? 'developer' : access.isOsSuperAdmin ? 'os_super_admin' : 'delegated_staff',
      capabilities: {
        canView: access.canView,
        canEdit: access.canEdit,
        canViewTechnicalStack: access.isDeveloper
      }
    });
  } catch (err: any) {
    console.error('[Admin] Query logs error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/logs/stats : Strict Single-OS 24h Diagnostic KPI Summary ─
router.get('/logs/stats', async (req: Request, res: Response) => {
  try {
    const rawVertical = typeof req.query.vertical === 'string' ? req.query.vertical.trim().toLowerCase() : '';
    const requestedVertical = normalizeLogVerticalFilter(rawVertical);
    let effectiveVertical: CanonicalAuditVertical | 'core' | undefined = requestedVertical;
    if (!effectiveVertical && rawVertical !== 'all' && req.user?.tenantId && mongoose.Types.ObjectId.isValid(req.user.tenantId)) {
      const callerTenant = await Tenant.findById(req.user.tenantId).select('vertical').lean();
      effectiveVertical = normalizeWorkspaceVertical((callerTenant as any)?.vertical);
    }
    const accessVertical =
      effectiveVertical && effectiveVertical !== 'core' ? effectiveVertical : undefined;

    const access = await resolveAuditAccess(req, 'view', accessVertical);
    if (!access.allowed) {
      return res.status(403).json({
        error: 'Access restricted. Audit log metrics require OS Super Admin status or View Audit & Logs permission.',
        code: 'AUDIT_LOGS_FORBIDDEN'
      });
    }

    if (rawVertical === 'all' && !access.isDeveloper) {
      return res.status(403).json({
        error: 'Cross-OS log statistics are restricted to platform developers.',
        code: 'CROSS_OS_LOGS_FORBIDDEN'
      });
    }

    const past24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const baseMatch: any = { timestamp: { $gte: past24h } };

    const activeVerticalForStats =
      rawVertical === 'all' && access.isDeveloper ? undefined : (effectiveVertical || access.vertical);
    const verticalCond = buildVerticalQueryCondition(activeVerticalForStats);
    if (verticalCond) {
      Object.assign(baseMatch, verticalCond);
    }

    if (!access.isDeveloper && req.user?.tenantId) {
      baseMatch.tenantId = mongoose.Types.ObjectId.isValid(req.user.tenantId)
        ? new mongoose.Types.ObjectId(req.user.tenantId)
        : req.user.tenantId;
    }

    const includeClinicalStats =
      req.query.includeClinicalAudit !== 'false' && activeVerticalForStats === 'dental';
    const auditMatch: any = { timestamp: { $gte: past24h } };
    if (!access.isDeveloper && req.user?.tenantId) {
      auditMatch.tenantId = String(req.user.tenantId);
    }

    const [totalEvents, errorCount, securityAlerts, categoryBreakdown, topTenants, clinicalAudit24h] = await Promise.all([
      SystemEventLog.countDocuments(baseMatch),
      SystemEventLog.countDocuments({ ...baseMatch, level: 'ERROR' }),
      SystemEventLog.countDocuments({ ...baseMatch, level: 'SECURITY' }),
      SystemEventLog.aggregate([
        { $match: baseMatch },
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      access.isDeveloper
        ? SystemEventLog.aggregate([
            { $match: { ...baseMatch, tenantSlug: { $ne: null } } },
            { $group: { _id: '$tenantSlug', count: { $sum: 1 } } },
            { $sort: { count: -1 } },
            { $limit: 5 }
          ])
        : Promise.resolve([]),
      includeClinicalStats ? DentalAuditLog.countDocuments(auditMatch) : Promise.resolve(0)
    ]);

    const categoryMap = categoryBreakdown.reduce((acc: any, curr: any) => {
      acc[curr._id] = curr.count;
      return acc;
    }, {});
    if (clinicalAudit24h > 0) {
      categoryMap.CLINICAL = (categoryMap.CLINICAL || 0) + clinicalAudit24h;
    }

    return res.status(200).json({
      window: '24h',
      vertical: activeVerticalForStats || 'all',
      scope: access.isDeveloper ? 'developer' : 'tenant',
      totalEvents: totalEvents + clinicalAudit24h,
      errorCount,
      securityAlerts,
      clinicalAuditCount: clinicalAudit24h,
      categoryBreakdown: categoryMap,
      topTenants: topTenants.map((t: any) => ({ tenantSlug: t._id, eventCount: t.count })),
      capabilities: {
        canView: access.canView,
        canEdit: access.canEdit,
        canViewTechnicalStack: access.isDeveloper
      }
    });
  } catch (err: any) {
    console.error('[Admin] Log stats error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/logs/:id :  Single Event Detailed Inspection ─────────────
router.get('/logs/:id', async (req: Request, res: Response) => {
  try {
    const rawId = String(req.params.id || '');
    const requestedVertical = normalizeLogVerticalFilter(req.query.vertical);

    if (rawId.startsWith('dental_audit_')) {
      if (requestedVertical && requestedVertical !== 'dental') {
        return res.status(404).json({ error: 'System log event not found in active OS.' });
      }
      const access = await resolveAuditAccess(req, 'view', 'dental');
      if (!access.allowed) {
        return res.status(403).json({ error: 'Audit log access denied.', code: 'AUDIT_LOGS_FORBIDDEN' });
      }
      const auditId = rawId.replace(/^dental_audit_/, '');
      if (!mongoose.Types.ObjectId.isValid(auditId)) {
        return res.status(404).json({ error: 'System log event not found.' });
      }
      const auditQuery: any = { _id: auditId };
      if (!access.isDeveloper && req.user?.tenantId) auditQuery.tenantId = String(req.user.tenantId);
      const audit = await DentalAuditLog.findOne(auditQuery).lean();
      if (!audit) return res.status(404).json({ error: 'System log event not found.' });
      const tenant = mongoose.Types.ObjectId.isValid(String((audit as any).tenantId))
        ? await Tenant.findById((audit as any).tenantId).select('slug').lean()
        : null;
      const slugMap = new Map<string, string>();
      if (tenant?.slug) slugMap.set(String((audit as any).tenantId), String(tenant.slug));
      return res.status(200).json({
        log: sanitizeLogItemForRole(mapDentalAuditToSystemEvent(audit, slugMap), access.isDeveloper)
      });
    }

    if (!mongoose.Types.ObjectId.isValid(rawId)) {
      return res.status(404).json({ error: 'System log event not found.' });
    }

    const baseLog = await SystemEventLog.findById(rawId).lean();
    if (!baseLog) {
      return res.status(404).json({ error: 'System log event not found.' });
    }

    const logVertical = resolveEffectiveLogVertical(baseLog);
    if (requestedVertical && logVertical !== requestedVertical) {
      return res.status(404).json({ error: 'System log event does not belong to this OS.' });
    }

    const access = await resolveAuditAccess(req, 'view', logVertical !== 'core' ? logVertical : undefined);
    if (!access.allowed) {
      return res.status(403).json({ error: 'Audit log access denied.', code: 'AUDIT_LOGS_FORBIDDEN' });
    }
    if (!access.isDeveloper) {
      if (!req.user?.tenantId) {
        return res.status(403).json({ error: 'Tenant scope is required for log lookup.', code: 'TENANT_ACCESS_DENIED' });
      }
      if (!(baseLog as any).tenantId || String((baseLog as any).tenantId) !== String(req.user.tenantId)) {
        return res.status(403).json({ error: 'Cross-tenant log lookup is forbidden.' });
      }
    }

    return res.status(200).json({ log: sanitizeLogItemForRole(baseLog, access.isDeveloper) });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── PATCH /api/admin/logs/:id : Update Resolution Status & Investigation Note ─
router.patch('/logs/:id', async (req: Request, res: Response) => {
  try {
    const parse = UpdateAuditLogSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const rawId = String(req.params.id || '');
    const requestedVertical = normalizeLogVerticalFilter(parse.data.vertical || req.query.vertical);
    const { resolutionStatus, resolutionNote } = parse.data;
    const editorLabel = req.user?.email || req.user?.role || 'Administrator';
    const editorMeta = {
      userId: req.user?.userId ? String(req.user.userId) : undefined,
      email: req.user?.email,
      role: req.user?.role
    };

    if (rawId.startsWith('dental_audit_')) {
      if (requestedVertical && requestedVertical !== 'dental') {
        return res.status(404).json({ error: 'System log event not found in active OS.' });
      }
      const access = await resolveAuditAccess(req, 'edit', 'dental');
      if (!access.allowed) {
        return res.status(403).json({
          error: 'Edit Audit & Logs permission required to resolve or annotate audit entries.',
          code: 'AUDIT_EDIT_FORBIDDEN'
        });
      }
      const auditId = rawId.replace(/^dental_audit_/, '');
      if (!mongoose.Types.ObjectId.isValid(auditId)) {
        return res.status(404).json({ error: 'Audit entry not found.' });
      }
      const auditQuery: any = { _id: auditId };
      if (!access.isDeveloper && req.user?.tenantId) auditQuery.tenantId = String(req.user.tenantId);

      const updateOps: any = {
        $push: {
          editHistory: {
            editedAt: new Date(),
            editedBy: editorLabel,
            action: resolutionStatus ? `STATUS_${resolutionStatus.toUpperCase()}` : 'NOTE_UPDATED',
            note: resolutionNote
          }
        }
      };
      const setOps: any = {};
      if (resolutionStatus !== undefined) {
        setOps.resolutionStatus = resolutionStatus;
        if (resolutionStatus === 'resolved' || resolutionStatus === 'archived') {
          setOps.resolvedBy = editorMeta;
          setOps.resolvedAt = new Date();
        }
      }
      if (resolutionNote !== undefined) {
        setOps.resolutionNote = resolutionNote.trim();
      }
      if (Object.keys(setOps).length > 0) updateOps.$set = setOps;

      const updated = await DentalAuditLog.findOneAndUpdate(auditQuery, updateOps, { new: true }).lean();
      if (!updated) return res.status(404).json({ error: 'Audit entry not found.' });

      systemLogService.logSecurity('CLINICAL', 'AUDIT_LOG_UPDATED', `Updated Clinic audit status (${resolutionStatus || 'note'}) on entry ${auditId}.`, {
        tenantId: String((updated as any).tenantId),
        vertical: 'dental',
        target: { type: 'dental_audit', id: rawId },
        details: { resolutionStatus, hasNote: Boolean(resolutionNote) },
        req
      });

      const slugMap = new Map<string, string>();
      const tenant = mongoose.Types.ObjectId.isValid(String((updated as any).tenantId))
        ? await Tenant.findById((updated as any).tenantId).select('slug').lean()
        : null;
      if (tenant?.slug) slugMap.set(String((updated as any).tenantId), String(tenant.slug));

      return res.status(200).json({
        log: sanitizeLogItemForRole(mapDentalAuditToSystemEvent(updated, slugMap), access.isDeveloper),
        canEdit: true
      });
    }

    if (!mongoose.Types.ObjectId.isValid(rawId)) {
      return res.status(404).json({ error: 'System log event not found.' });
    }

    const existing = await SystemEventLog.findById(rawId).lean();
    if (!existing) {
      return res.status(404).json({ error: 'System log event not found.' });
    }

    const logVertical = resolveEffectiveLogVertical(existing);
    if (requestedVertical && logVertical !== requestedVertical) {
      return res.status(404).json({ error: 'System log event does not belong to this OS.' });
    }

    const access = await resolveAuditAccess(req, 'edit', logVertical !== 'core' ? logVertical : undefined);
    if (!access.allowed) {
      return res.status(403).json({
        error: 'Edit Audit & Logs permission required to resolve or annotate audit entries.',
        code: 'AUDIT_EDIT_FORBIDDEN'
      });
    }
    if (!access.isDeveloper) {
      if (!req.user?.tenantId) {
        return res.status(403).json({ error: 'Tenant scope is required for log update.', code: 'TENANT_ACCESS_DENIED' });
      }
      if (!(existing as any).tenantId || String((existing as any).tenantId) !== String(req.user.tenantId)) {
        return res.status(403).json({ error: 'Cross-tenant log update is forbidden.' });
      }
    }

    const updateOps: any = {
      $push: {
        editHistory: {
          editedAt: new Date(),
          editedBy: editorLabel,
          action: resolutionStatus ? `STATUS_${resolutionStatus.toUpperCase()}` : 'NOTE_UPDATED',
          note: resolutionNote
        }
      }
    };
    const setOps: any = {};
    if (resolutionStatus !== undefined) {
      setOps.resolutionStatus = resolutionStatus;
      if (resolutionStatus === 'resolved' || resolutionStatus === 'archived') {
        setOps.resolvedBy = editorMeta;
        setOps.resolvedAt = new Date();
      }
    }
    if (resolutionNote !== undefined) {
      setOps.resolutionNote = resolutionNote.trim();
    }
    if (Object.keys(setOps).length > 0) updateOps.$set = setOps;

    const updated = await SystemEventLog.findByIdAndUpdate(rawId, updateOps, { new: true }).lean();
    if (!updated) {
      return res.status(404).json({ error: 'System log event not found.' });
    }

    systemLogService.logSecurity('SYSTEM', 'AUDIT_LOG_UPDATED', `Updated audit log "${(existing as any).action}" status (${resolutionStatus || 'note'}).`, {
      tenantId: (existing as any).tenantId ? String((existing as any).tenantId) : undefined,
      vertical: logVertical,
      target: { type: 'system_log', id: rawId },
      details: { resolutionStatus, hasNote: Boolean(resolutionNote) },
      req
    });

    return res.status(200).json({
      log: sanitizeLogItemForRole(updated, access.isDeveloper),
      canEdit: true
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/tenant-alerts/:tenantId : Active Client-Facing Issues ────
router.get('/tenant-alerts/:tenantId', async (req: Request, res: Response) => {
  try {
    const requestedVertical = normalizeLogVerticalFilter(req.query.vertical);
    const access = await resolveAuditAccess(
      req,
      'view',
      requestedVertical && requestedVertical !== 'core' ? requestedVertical : undefined
    );
    if (!access.allowed) {
      return res.status(403).json({ error: 'Audit alert access denied.' });
    }
    if (!access.isDeveloper) {
      if (!req.user?.tenantId || String(req.user.tenantId) !== String(req.params.tenantId)) {
        return res.status(403).json({ error: 'Cross-tenant alert lookup is forbidden.' });
      }
    }

    const past7Days = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const filter: any = {
      tenantId: req.params.tenantId,
      level: { $in: ['ERROR', 'WARN'] },
      timestamp: { $gte: past7Days },
      clientResolution: { $exists: true }
    };
    const verticalCond = buildVerticalQueryCondition(requestedVertical);
    if (verticalCond) Object.assign(filter, verticalCond);

    const alerts = await SystemEventLog.find(filter)
      .select('timestamp level category vertical action summary clientResolution resolutionStatus')
      .sort({ timestamp: -1 })
      .limit(10)
      .lean();

    return res.status(200).json({ alerts });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
