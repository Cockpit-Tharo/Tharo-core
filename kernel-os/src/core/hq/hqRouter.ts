import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import User from '../auth/User';
import Tenant, { invalidateTenantCache } from '../tenant/Tenant';
import Membership, { MembershipRole, upsertMembershipWithSafeUserSync } from '../auth/Membership';
import Invite, { createOrReplacePendingInvite } from '../auth/Invite';
import UserSession from '../auth/UserSession';
import { invalidateAuthStatusCache } from '../auth/authMiddleware';
import { verifyPassword, signAccessToken, hashPassword } from '../auth/authService';
import { creditTenantWallet, debitTenantWallet } from '../wallet/walletService';
import WebhookDeadLetter from '../webhook/WebhookDeadLetter';
import { replayDeadLetter } from '../webhook/webhookRouter';
import ScheduledMessage from '../queue/ScheduledMessage';
import {
  runDentalClinicSweeps,
  runSalonSweeps,
  runSlaBreachScan,
  processSingleScheduledMessageById,
} from '../queue/dispatchEngine';
import { syncAllTenantsTemplates } from '../templates/templateSyncService';
import { invalidateSalonReportCache } from '../salon/salonReportService';
import { invalidateSalonTierCache } from '../salon/salonTierAndRoleGuards';
import { buildEntitlementsForPlanTier, normalizeCanonicalPlanTier } from '../billing/planCatalog';
import WebsiteLead from '../leads/WebsiteLead';
import Customer from '../messaging/Customer';
import MetaDataDeletionRequest from '../meta/MetaDataDeletionRequest';
import SaasCheckoutOrder from '../billing/SaasCheckoutOrder';
import SaasCoupon from '../billing/SaasCoupon';
import { normalizeCouponCode } from '../billing/saasCouponService';
import WalletTransaction from '../wallet/WalletTransaction';
import AiUsageLog from '../ai/AiUsageLog';
import { isRedisAvailable, acquireLock, releaseLock } from '../resilience/redisClient';
import { isBullMqEnabled } from '../queue/bullmqQueues';
import PlatformRuntimeConfig, {
  CANONICAL_PLATFORM_VERTICALS,
  getPlatformRuntimeConfig,
  invalidatePlatformRuntimeConfigCache,
  normalizePlatformVerticalKey,
  VERTICAL_PAGE_CATALOG,
} from './PlatformRuntimeConfig';
import { invalidatePlatformTenantContextCache } from './platformStatusMiddleware';
import { verifyTotpCode } from './totpService';
import HqSession from './HqSession';
import HqPasskey from './HqPasskey';
import {
  consumeWebAuthnChallenge,
  createWebAuthnChallenge,
  getAllowedHqWebAuthnOrigins,
  resolveHqWebAuthnRpId,
  toBase64Url,
  verifyPasskeyAssertion,
  verifyPasskeyRegistration,
} from './webauthnService';
import VendorSubscription from './VendorSubscription';
import TenantDailyCogs from './TenantDailyCogs';
import { runDailyCogsRollup, toUtcDateKey } from './cogsRollupService';
import { getClientHealthTelemetry } from './clientHealthService';
import SystemEventLog from '../logging/SystemEventLog';
import { redactSensitiveData } from '../logging/sanitizer';
import { systemLogService } from '../logging/systemLogService';
import SupportAccessRequest from './SupportAccessRequest';
import SupportTicket from './SupportTicket';
import { broadcastRealtimeEvent } from '../events/pusherService';
import {
  registerActiveJitSession,
  revokeActiveJitSession,
} from './supportImpersonationMiddleware';
import { exportSupportAuditToWormR2 } from './supportAuditExporter';
import { DEFAULT_USD_TO_INR_FX } from '../ai/geminiService';
import {
  clearHqAuthCookie,
  getHqSessionHours,
  getHqSessionTtlMs,
  requireHqAuth,
  requireHqIpAllowlist,
  setHqAuthCookie,
  signHqToken,
} from './hqAuthMiddleware';

const router = Router();

const hqLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many HQ login attempts. Try again in 15 minutes.',
    code: 'HQ_LOGIN_RATE_LIMIT',
  },
});

function getConfiguredOwnerEmails(): Set<string> {
  return new Set(
    String(process.env.HQ_OWNER_EMAILS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

async function issueHqOwnerSession(
  req: Request,
  res: Response,
  user: { _id: mongoose.Types.ObjectId; email: string; name: string },
  authMethod: 'password_passkey' | 'password_totp' | 'password_only'
) {
  const sid = `hq_${crypto.randomUUID()}`;
  const expiresAt = new Date(Date.now() + getHqSessionTtlMs());
  await HqSession.create({
    sid,
    ownerUserId: user._id,
    ownerEmail: user.email,
    ipAddress: req.ip || req.socket?.remoteAddress || 'unknown',
    userAgent: String(req.headers['user-agent'] || '').slice(0, 300),
    totpVerifiedAt: new Date(),
    lastActiveAt: new Date(),
    expiresAt,
  });

  const token = signHqToken({
    sid,
    userId: user._id.toString(),
    email: user.email,
    name: user.name,
    role: 'PLATFORM_OWNER',
    totpVerified: true,
  });

  setHqAuthCookie(res, token);

  return res.status(200).json({
    accessToken: token,
    authMethod,
    owner: {
      userId: user._id.toString(),
      email: user.email,
      name: user.name,
      role: 'PLATFORM_OWNER',
      totpVerified: true,
    },
    session: {
      sid,
      expiresAt: expiresAt.toISOString(),
      sessionHours: getHqSessionHours(),
    },
  });
}

/**
 * GET /api/hq/auth/config
 * Reports HQ authentication policy (TOTP requirement, Passkey support, and session window).
 */
router.get('/auth/config', (_req: Request, res: Response) => {
  const requireTotp = process.env.HQ_REQUIRE_TOTP !== 'false';
  return res.status(200).json({
    requireTotp,
    passkeySupported: true,
    sessionHours: getHqSessionHours(),
  });
});

/**
 * POST /api/hq/auth/login
 * Authenticates a Platform Owner with email + password, then enforces either:
 * 1) Hardware Passkey (Touch ID / Face ID / Windows Hello) when registered for the account, or
 * 2) 6-digit TOTP authenticator code (mandatory backup when HQ_REQUIRE_TOTP !== 'false').
 */
router.post('/auth/login', requireHqIpAllowlist, hqLoginLimiter, async (req: Request, res: Response) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const totpCode = String(req.body?.totpCode || '').trim();
    const requireTotp = process.env.HQ_REQUIRE_TOTP !== 'false';
    const totpSecret = (process.env.HQ_TOTP_SECRET || '').trim();

    if (!email || !password) {
      return res.status(400).json({
        error: 'Email and password are required.',
        code: 'HQ_MISSING_CREDENTIALS',
      });
    }

    const ownerAllowlist = getConfiguredOwnerEmails();
    if (ownerAllowlist.size > 0 && !ownerAllowlist.has(email)) {
      return res.status(403).json({
        error: 'Account is not authorized for Owner Control Plane access.',
        code: 'HQ_OWNER_NOT_ALLOWED',
      });
    }

    const user = await User.findOne({ email, role: 'SUPER_ADMIN', isActive: true });
    if (!user) {
      return res.status(401).json({
        error: 'Invalid Owner Control Plane credentials.',
        code: 'HQ_INVALID_CREDENTIALS',
      });
    }

    const passwordOk = await verifyPassword(password, user.passwordHash);
    if (!passwordOk) {
      return res.status(401).json({
        error: 'Invalid Owner Control Plane credentials.',
        code: 'HQ_INVALID_CREDENTIALS',
      });
    }

    const activePasskeys = await HqPasskey.find({
      ownerUserId: user._id,
      revokedAt: null,
    })
      .select('credentialId transports')
      .lean();

    // If the founder has registered at least one device passkey and did not submit a TOTP backup code,
    // require cryptographic biometric/passkey verification before issuing any HQ session.
    if (activePasskeys.length > 0 && !totpCode) {
      const rpId = resolveHqWebAuthnRpId(req);
      const { challenge, challengeToken, expiresAt } = await createWebAuthnChallenge({
        type: 'authenticate',
        ownerUserId: user._id,
        ownerEmail: user.email,
        rpId,
      });

      return res.status(200).json({
        requiresPasskey: true,
        passkeyChallengeToken: challengeToken,
        expiresAt: expiresAt.toISOString(),
        hasTotpFallback: Boolean(totpSecret),
        deviceCount: activePasskeys.length,
        options: {
          challenge,
          rpId,
          timeout: 60000,
          userVerification: 'required',
          allowCredentials: activePasskeys.map((pk) => ({
            id: pk.credentialId,
            type: 'public-key',
            ...(pk.transports && pk.transports.length > 0 ? { transports: pk.transports } : {}),
          })),
        },
      });
    }

    // Either caller submitted a TOTP backup code, or no passkeys are registered yet.
    const mustVerifyTotp = requireTotp || activePasskeys.length > 0;
    if (mustVerifyTotp) {
      if (!totpCode) {
        return res.status(400).json({
          error: 'Enter your 6-digit authenticator code to complete sign-in.',
          code: 'HQ_MISSING_CREDENTIALS',
          requiresTotp: true,
        });
      }
      if (!totpSecret) {
        return res.status(503).json({
          error: 'HQ_TOTP_SECRET is not configured on the server.',
          code: 'HQ_TOTP_NOT_CONFIGURED',
        });
      }
      const totpOk = verifyTotpCode(totpSecret, totpCode, { window: 1 });
      if (!totpOk) {
        return res.status(401).json({
          error: 'Invalid or expired 6-digit authenticator code.',
          code: 'HQ_TOTP_INVALID',
        });
      }
      return issueHqOwnerSession(req, res, user, 'password_totp');
    }

    return issueHqOwnerSession(req, res, user, 'password_only');
  } catch (err: any) {
    console.error('[HQ Login Error]', err?.message || err);
    return res.status(500).json({ error: 'Unable to complete HQ authentication.' });
  }
});

/**
 * POST /api/hq/auth/passkey/verify
 * Verifies a WebAuthn passkey assertion (Touch ID / Face ID / Windows Hello) and issues an HQ session.
 */
router.post('/auth/passkey/verify', requireHqIpAllowlist, hqLoginLimiter, async (req: Request, res: Response) => {
  try {
    const challengeToken = String(req.body?.passkeyChallengeToken || '').trim();
    const credential = req.body?.credential || {};
    const credentialId = String(credential?.id || credential?.rawId || '').trim();
    const response = credential?.response || {};

    if (
      !challengeToken ||
      !credentialId ||
      !response?.clientDataJSON ||
      !response?.authenticatorData ||
      !response?.signature
    ) {
      return res.status(400).json({
        error: 'Incomplete passkey verification payload.',
        code: 'HQ_PASSKEY_PAYLOAD_INVALID',
      });
    }

    const challengeDoc = await consumeWebAuthnChallenge(challengeToken, 'authenticate');
    if (!challengeDoc) {
      return res.status(401).json({
        error: 'Passkey verification session expired or already used. Sign in again.',
        code: 'HQ_PASSKEY_CHALLENGE_EXPIRED',
      });
    }

    const ownerAllowlist = getConfiguredOwnerEmails();
    if (ownerAllowlist.size > 0 && !ownerAllowlist.has(challengeDoc.ownerEmail)) {
      return res.status(403).json({
        error: 'Account is not authorized for Owner Control Plane access.',
        code: 'HQ_OWNER_NOT_ALLOWED',
      });
    }

    const [user, passkey] = await Promise.all([
      User.findOne({ _id: challengeDoc.ownerUserId, role: 'SUPER_ADMIN', isActive: true }),
      HqPasskey.findOne({
        ownerUserId: challengeDoc.ownerUserId,
        credentialId,
        revokedAt: null,
      }),
    ]);

    if (!user || !passkey) {
      return res.status(401).json({
        error: 'Passkey is not recognized for this Founder account.',
        code: 'HQ_PASSKEY_NOT_FOUND',
      });
    }

    const allowedOrigins = getAllowedHqWebAuthnOrigins(req, challengeDoc.rpId);
    let verified: { newCounter: number };
    try {
      verified = verifyPasskeyAssertion({
        input: {
          credentialId,
          clientDataJSON: String(response.clientDataJSON),
          authenticatorData: String(response.authenticatorData),
          signature: String(response.signature),
        },
        expectedChallenge: challengeDoc.challenge,
        expectedRpId: challengeDoc.rpId,
        allowedOrigins,
        publicKeySpkiBase64: passkey.publicKeySpkiBase64,
        storedCounter: passkey.counter || 0,
      });
    } catch (verifyErr: any) {
      return res.status(401).json({
        error: verifyErr?.message || 'Passkey verification failed.',
        code: 'HQ_PASSKEY_INVALID',
      });
    }

    passkey.counter = verified.newCounter;
    passkey.lastUsedAt = new Date();
    await passkey.save();

    systemLogService.logMajorEvent({
      level: 'SECURITY',
      category: 'AUTH',
      action: 'HQ_PASSKEY_LOGIN',
      summary: `Founder "${user.email}" verified HQ login via passkey "${passkey.deviceLabel}".`,
      req,
      details: { passkeyId: String(passkey._id), deviceLabel: passkey.deviceLabel },
    });

    return issueHqOwnerSession(req, res, user, 'password_passkey');
  } catch (err: any) {
    console.error('[HQ Passkey Verify Error]', err?.message || err);
    return res.status(500).json({ error: 'Unable to verify passkey.' });
  }
});

/**
 * GET /api/hq/auth/passkeys
 * Lists active hardware passkeys registered for the authenticated Platform Owner.
 */
router.get('/auth/passkeys', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const passkeys = await HqPasskey.find({
      ownerUserId: req.hqOwner!.userId,
      revokedAt: null,
    })
      .select('deviceLabel transports createdAt lastUsedAt algorithm')
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      passkeys: passkeys.map((pk) => ({
        _id: String(pk._id),
        deviceLabel: pk.deviceLabel,
        transports: pk.transports || [],
        algorithm: pk.algorithm,
        createdAt: pk.createdAt,
        lastUsedAt: pk.lastUsedAt || null,
      })),
      hasTotpBackup: Boolean((process.env.HQ_TOTP_SECRET || '').trim()),
      sessionHours: getHqSessionHours(),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load passkeys.' });
  }
});

/**
 * POST /api/hq/auth/passkeys/register/options
 * Generates WebAuthn registration options so the authenticated Founder can bind Touch ID / Face ID / Windows Hello.
 */
router.post('/auth/passkeys/register/options', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const owner = req.hqOwner!;
    const rpId = resolveHqWebAuthnRpId(req);

    const existing = await HqPasskey.find({
      ownerUserId: owner.userId,
      revokedAt: null,
    })
      .select('credentialId transports')
      .lean();

    const { challenge, challengeToken, expiresAt } = await createWebAuthnChallenge({
      type: 'register',
      ownerUserId: owner.userId,
      ownerEmail: owner.email,
      rpId,
    });

    return res.status(200).json({
      registrationChallengeToken: challengeToken,
      expiresAt: expiresAt.toISOString(),
      options: {
        challenge,
        rp: {
          name: 'Tharo Owner Control Plane',
          id: rpId,
        },
        user: {
          id: toBase64Url(Buffer.from(owner.userId, 'utf8')),
          name: owner.email,
          displayName: owner.name || owner.email,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        timeout: 60000,
        attestation: 'none',
        authenticatorSelection: {
          residentKey: 'preferred',
          userVerification: 'required',
        },
        excludeCredentials: existing.map((pk) => ({
          id: pk.credentialId,
          type: 'public-key',
          ...(pk.transports && pk.transports.length > 0 ? { transports: pk.transports } : {}),
        })),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Unable to prepare passkey registration.' });
  }
});

/**
 * POST /api/hq/auth/passkeys/register/verify
 * Verifies WebAuthn registration response and saves the hardware passkey for future HQ sign-ins.
 */
router.post('/auth/passkeys/register/verify', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const owner = req.hqOwner!;
    const challengeToken = String(req.body?.registrationChallengeToken || '').trim();
    const deviceLabel = String(req.body?.deviceLabel || '').trim().slice(0, 80) || 'Founder Device';
    const credential = req.body?.credential || {};
    const response = credential?.response || {};

    if (!challengeToken || !response?.clientDataJSON) {
      return res.status(400).json({
        error: 'Incomplete passkey registration payload.',
        code: 'HQ_PASSKEY_REGISTER_INVALID',
      });
    }

    const challengeDoc = await consumeWebAuthnChallenge(challengeToken, 'register');
    if (!challengeDoc || String(challengeDoc.ownerUserId) !== String(owner.userId)) {
      return res.status(401).json({
        error: 'Passkey registration challenge expired or invalid. Try again.',
        code: 'HQ_PASSKEY_CHALLENGE_EXPIRED',
      });
    }

    const allowedOrigins = getAllowedHqWebAuthnOrigins(req, challengeDoc.rpId);
    let verified: ReturnType<typeof verifyPasskeyRegistration>;
    try {
      verified = verifyPasskeyRegistration({
        input: {
          credentialId: String(credential?.id || ''),
          rawId: String(credential?.rawId || ''),
          clientDataJSON: String(response.clientDataJSON),
          attestationObject: response.attestationObject ? String(response.attestationObject) : undefined,
          publicKeySpkiBase64Url: response.publicKey ? String(response.publicKey) : undefined,
          publicKeyAlgorithm:
            typeof response.publicKeyAlgorithm === 'number' ? response.publicKeyAlgorithm : undefined,
          authenticatorData: response.authenticatorData ? String(response.authenticatorData) : undefined,
          transports: Array.isArray(response.transports) ? response.transports : undefined,
        },
        expectedChallenge: challengeDoc.challenge,
        expectedRpId: challengeDoc.rpId,
        allowedOrigins,
      });
    } catch (verifyErr: any) {
      return res.status(400).json({
        error: verifyErr?.message || 'Passkey registration verification failed.',
        code: 'HQ_PASSKEY_REGISTER_FAILED',
      });
    }

    const duplicate = await HqPasskey.findOne({ credentialId: verified.credentialId }).select('_id').lean();
    if (duplicate) {
      return res.status(409).json({
        error: 'This device passkey is already registered.',
        code: 'HQ_PASSKEY_DUPLICATE',
      });
    }

    const created = await HqPasskey.create({
      ownerUserId: new mongoose.Types.ObjectId(owner.userId),
      ownerEmail: owner.email,
      credentialId: verified.credentialId,
      publicKeySpkiBase64: verified.publicKeySpkiBase64,
      algorithm: verified.algorithm,
      counter: verified.counter,
      transports: verified.transports,
      deviceLabel,
      aaguid: verified.aaguid,
    });

    systemLogService.logMajorEvent({
      level: 'SECURITY',
      category: 'AUTH',
      action: 'HQ_PASSKEY_REGISTERED',
      summary: `Founder "${owner.email}" registered HQ passkey "${deviceLabel}".`,
      req,
      details: { passkeyId: String(created._id), deviceLabel },
    });

    return res.status(201).json({
      success: true,
      passkey: {
        _id: String(created._id),
        deviceLabel: created.deviceLabel,
        transports: created.transports,
        algorithm: created.algorithm,
        createdAt: created.createdAt,
        lastUsedAt: created.lastUsedAt,
      },
    });
  } catch (err: any) {
    console.error('[HQ Passkey Register Error]', err?.message || err);
    return res.status(500).json({ error: 'Unable to register passkey.' });
  }
});

/**
 * DELETE /api/hq/auth/passkeys/:id
 * Revokes a registered hardware passkey for the authenticated Platform Owner.
 */
router.delete('/auth/passkeys/:id', requireHqAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid passkey ID.' });
    }
    const owner = req.hqOwner!;
    const revoked = await HqPasskey.findOneAndUpdate(
      { _id: req.params.id, ownerUserId: owner.userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { new: true }
    );
    if (!revoked) {
      return res.status(404).json({ error: 'Passkey not found.' });
    }

    systemLogService.logMajorEvent({
      level: 'SECURITY',
      category: 'AUTH',
      action: 'HQ_PASSKEY_REVOKED',
      summary: `Founder "${owner.email}" revoked HQ passkey "${revoked.deviceLabel}".`,
      req,
      details: { passkeyId: String(revoked._id), deviceLabel: revoked.deviceLabel },
    });

    return res.status(200).json({ success: true, revokedId: String(revoked._id) });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to revoke passkey.' });
  }
});

/**
 * GET /api/hq/auth/me
 * Verifies isolated HQ session and returns Platform Owner identity.
 */
router.get('/auth/me', requireHqAuth, async (req: Request, res: Response) => {
  return res.status(200).json({
    owner: req.hqOwner,
    ipAddress: req.ip || req.socket?.remoteAddress || 'unknown',
  });
});

/**
 * POST /api/hq/auth/logout
 * Revokes the active HqSession and clears the host-only HQ cookie.
 */
router.post('/auth/logout', requireHqAuth, async (req: Request, res: Response) => {
  try {
    if (req.hqOwner?.sid) {
      await HqSession.updateOne(
        { sid: req.hqOwner.sid },
        { $set: { revokedAt: new Date() } }
      );
    }
    clearHqAuthCookie(res);
    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to revoke HQ session.' });
  }
});

/**
 * GET /api/hq/overview
 * Lightweight Owner Control Plane overview metrics (expanded in P5-B / P5-C).
 */
router.get('/overview', requireHqAuth, async (_req: Request, res: Response) => {
  try {
    const [
      totalTenants,
      activeTenants,
      activeHqSessions,
      registeredUsersCount,
      membershipUserIds,
      websiteLeadsTotal,
      websiteLeadsNew,
    ] = await Promise.all([
      Tenant.countDocuments({}),
      Tenant.countDocuments({ active: { $ne: false } }),
      HqSession.countDocuments({ revokedAt: null, expiresAt: { $gt: new Date() } }),
      User.countDocuments({ isActive: { $ne: false } }),
      Membership.distinct('userId', { status: 'active' }),
      WebsiteLead.countDocuments({}),
      WebsiteLead.countDocuments({ status: 'new' }),
    ]);

    const linkedSet = new Set(membershipUserIds.map((id) => String(id)));
    const allUsers = await User.find({ isActive: { $ne: false } }).select('_id role').lean();
    const unconvertedUsersCount = allUsers.filter(
      (u) => u.role !== 'SUPER_ADMIN' && !linkedSet.has(String(u._id))
    ).length;

    return res.status(200).json({
      totalTenants,
      activeTenants,
      activeHqSessions,
      registeredUsersCount,
      unconvertedUsersCount,
      websiteLeadsTotal,
      websiteLeadsNew,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load HQ overview.' });
  }
});

/**
 * GET /api/hq/leads
 * Lists website contact, quiz, waitlist, custom quote, and billing fallback leads from shared MongoDB.
 */
router.get('/leads', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const source = typeof req.query.source === 'string' ? req.query.source.trim() : '';
    const vertical = typeof req.query.vertical === 'string' ? req.query.vertical.trim().toLowerCase() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const page = Math.max(1, Number(req.query.page) || 1);

    const filter: Record<string, any> = {};
    if (status && ['new', 'contacted', 'qualified', 'converted', 'archived'].includes(status)) {
      filter.status = status;
    }
    if (source && ['contact_form', 'plan_quiz', 'waitlist', 'custom_quote', 'billing_fallback'].includes(source)) {
      filter.source = source;
    }
    if (vertical && vertical !== 'all') {
      filter.vertical = vertical;
    }
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [
        { name: regex },
        { email: regex },
        { phone: regex },
        { businessName: regex },
        { message: regex },
      ];
    }

    const [leads, total, groupedCounts] = await Promise.all([
      WebsiteLead.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      WebsiteLead.countDocuments(filter),
      WebsiteLead.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    const countsByStatus: Record<string, number> = {
      new: 0,
      contacted: 0,
      qualified: 0,
      converted: 0,
      archived: 0,
    };
    for (const row of groupedCounts) {
      if (row?._id) countsByStatus[String(row._id)] = Number(row.count || 0);
    }

    return res.status(200).json({ leads, total, page, limit, countsByStatus });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load website leads.' });
  }
});

/**
 * POST /api/hq/leads
 * Manually create a website / sales lead from Founder HQ.
 */
const HqCreateLeadSchema = z.object({
  source: z
    .enum(['contact_form', 'plan_quiz', 'waitlist', 'custom_quote', 'billing_fallback'])
    .default('contact_form'),
  name: z.string().trim().min(1, 'Name is required').max(140),
  email: z.string().trim().email('Invalid email').max(180).optional().or(z.literal('')),
  phone: z.string().trim().max(32).optional(),
  businessName: z.string().trim().max(160).optional(),
  vertical: z.string().trim().max(60).optional(),
  recommendedPlanId: z.string().trim().max(60).optional(),
  status: z.enum(['new', 'contacted', 'qualified', 'converted', 'archived']).default('new'),
  message: z.string().trim().max(4000).optional(),
  notes: z.string().trim().max(2000).optional(),
});

router.post('/leads', requireHqAuth, async (req: Request, res: Response) => {
  const parse = HqCreateLeadSchema.safeParse(req.body || {});
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }
  const d = parse.data;
  try {
    const lead = await WebsiteLead.create({
      source: d.source,
      name: d.name,
      ...(d.email ? { email: d.email.toLowerCase() } : {}),
      ...(d.phone ? { phone: d.phone } : {}),
      ...(d.businessName ? { businessName: d.businessName } : {}),
      ...(d.vertical ? { vertical: d.vertical.toLowerCase() } : {}),
      ...(d.recommendedPlanId ? { recommendedPlanId: d.recommendedPlanId } : {}),
      status: d.status,
      ...(d.message ? { message: d.message } : {}),
      ...(d.notes ? { notes: d.notes } : {}),
    });
    return res.status(201).json({ success: true, lead });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to create lead.' });
  }
});

/**
 * PATCH /api/hq/leads/:id
 * Updates any lead field (contact info, source, status, or internal notes) from Founder HQ.
 */
router.patch('/leads/:id', requireHqAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid lead ID.' });
    }
    const update: Record<string, any> = {};
    const body = req.body || {};

    if (body.name !== undefined) {
      const clean = String(body.name || '').trim();
      if (!clean) return res.status(400).json({ error: 'Name cannot be empty.' });
      update.name = clean.slice(0, 140);
    }
    if (body.email !== undefined) {
      const clean = String(body.email || '').trim().toLowerCase();
      update.email = clean ? clean.slice(0, 180) : undefined;
    }
    if (body.phone !== undefined) {
      update.phone = String(body.phone || '').trim().slice(0, 32);
    }
    if (body.businessName !== undefined) {
      update.businessName = String(body.businessName || '').trim().slice(0, 160);
    }
    if (body.vertical !== undefined) {
      update.vertical = String(body.vertical || '').trim().toLowerCase().slice(0, 60);
    }
    if (body.recommendedPlanId !== undefined) {
      update.recommendedPlanId = String(body.recommendedPlanId || '').trim().slice(0, 60);
    }
    if (body.source !== undefined) {
      if (!['contact_form', 'plan_quiz', 'waitlist', 'custom_quote', 'billing_fallback'].includes(String(body.source))) {
        return res.status(400).json({ error: 'Invalid lead source.' });
      }
      update.source = String(body.source);
    }
    if (body.status !== undefined) {
      if (!['new', 'contacted', 'qualified', 'converted', 'archived'].includes(String(body.status))) {
        return res.status(400).json({ error: 'Invalid lead status.' });
      }
      update.status = String(body.status);
    }
    if (body.message !== undefined) {
      update.message = String(body.message || '').trim().slice(0, 4000);
    }
    if (body.notes !== undefined) {
      update.notes = String(body.notes || '').trim().slice(0, 2000);
    }
    if (Object.keys(update).length === 0) {
      return res.status(400).json({ error: 'No valid update fields provided.' });
    }

    const lead = await WebsiteLead.findByIdAndUpdate(
      req.params.id,
      { $set: update },
      { new: true }
    ).lean();
    if (!lead) {
      return res.status(404).json({ error: 'Lead not found.' });
    }
    return res.status(200).json({ success: true, lead });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update lead.' });
  }
});

/**
 * DELETE /api/hq/leads/:id
 * Deletes a website lead record from Founder HQ.
 */
router.delete('/leads/:id', requireHqAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid lead ID.' });
    }
    const deleted = await WebsiteLead.findByIdAndDelete(req.params.id).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'Lead not found.' });
    }
    return res.status(200).json({ success: true, deletedId: req.params.id });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to delete lead.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// PEOPLE / REGISTERED ACCOUNTS CRUD (FOUNDER HQ CONTROL PLANE)
// ═══════════════════════════════════════════════════════════════════════════════

const HqCreateUserSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(140),
  email: z.string().trim().email('Valid email address required').max(180),
  primaryMobile: z.string().trim().max(32).optional(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  role: z.enum(['TENANT_ADMIN', 'MANAGER', 'AGENT', 'VIEWER']).default('AGENT'),
  isActive: z.boolean().default(true),
  tenantId: z.string().trim().optional(),
  membershipRole: z
    .enum(['owner', 'super_admin', 'manager', 'sales_rep', 'event_host', 'agent', 'viewer'])
    .default('owner'),
});

const HqUpdateUserSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  email: z.string().trim().email().max(180).optional(),
  primaryMobile: z.string().trim().max(32).optional(),
  displayName: z.string().trim().max(140).optional(),
  alternateEmail: z.string().trim().email().max(180).optional().or(z.literal('')),
  alternateMobile: z.string().trim().max(32).optional(),
  role: z.enum(['TENANT_ADMIN', 'MANAGER', 'AGENT', 'VIEWER']).optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128).optional().or(z.literal('')),
  assignWorkspace: z
    .object({
      tenantId: z.string().trim().min(1),
      role: z.enum(['owner', 'super_admin', 'manager', 'sales_rep', 'event_host', 'agent', 'viewer']).default('owner'),
    })
    .optional(),
  removeTenantId: z.string().trim().optional(),
});

async function formatHqUsersWithMemberships(users: any[]) {
  if (users.length === 0) return [];
  const userIds = users.map((u) => u._id);
  const memberships = await Membership.find({ userId: { $in: userIds }, status: 'active' })
    .populate('tenantId', 'name slug vertical planTier active')
    .lean();

  const byUser = new Map<string, any[]>();
  for (const m of memberships) {
    const uid = String(m.userId);
    const t: any = m.tenantId;
    if (!t?._id) continue;
    if (!byUser.has(uid)) byUser.set(uid, []);
    byUser.get(uid)!.push({
      membershipId: String(m._id),
      tenantId: String(t._id),
      tenantName: t.name,
      tenantSlug: t.slug,
      vertical: t.vertical,
      planTier: t.planTier,
      membershipRole: m.role,
    });
  }

  return users.map((u) => ({
    _id: String(u._id),
    name: u.name,
    email: u.email,
    primaryMobile: u.primaryMobile || '',
    displayName: u.displayName || '',
    alternateEmail: u.alternateEmail || '',
    alternateMobile: u.alternateMobile || '',
    role: u.role,
    isActive: u.isActive !== false,
    twoFactorEnabled: Boolean(u.twoFactorEnabled),
    lastLogin: u.lastLogin || null,
    createdAt: u.createdAt,
    workspaces: byUser.get(String(u._id)) || [],
  }));
}

/**
 * GET /api/hq/users
 * Lists registered users/people across the shared database with workspace memberships.
 */
router.get('/users', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const role = typeof req.query.role === 'string' ? req.query.role.trim().toUpperCase() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : 'all';
    const unconvertedOnly = req.query.unconvertedOnly === 'true';
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 60));
    const page = Math.max(1, Number(req.query.page) || 1);

    const filter: Record<string, any> = {};
    if (role && ['SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT', 'VIEWER'].includes(role)) {
      filter.role = role;
    }
    if (status === 'active') filter.isActive = { $ne: false };
    if (status === 'inactive') filter.isActive = false;

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [
        { name: regex },
        { email: regex },
        { primaryMobile: regex },
        { displayName: regex },
      ];
    }

    if (unconvertedOnly) {
      const linkedIds = await Membership.distinct('userId', { status: 'active' });
      filter._id = { $nin: linkedIds };
      if (!filter.role) filter.role = { $ne: 'SUPER_ADMIN' };
    }

    const [users, total, totalUsers, activeUsers, twoFactorCount, activeMembershipUserIds] = await Promise.all([
      User.find(filter)
        .select('name email primaryMobile displayName alternateEmail alternateMobile role isActive twoFactorEnabled lastLogin createdAt')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
      User.countDocuments({}),
      User.countDocuments({ isActive: { $ne: false } }),
      User.countDocuments({ twoFactorEnabled: true }),
      Membership.distinct('userId', { status: 'active' }),
    ]);

    const linkedSet = new Set(activeMembershipUserIds.map((id) => String(id)));
    const nonAdminUsers = await User.find({ isActive: { $ne: false }, role: { $ne: 'SUPER_ADMIN' } })
      .select('_id')
      .lean();
    const unconvertedCount = nonAdminUsers.filter((u) => !linkedSet.has(String(u._id))).length;

    const formatted = await formatHqUsersWithMemberships(users);

    return res.status(200).json({
      users: formatted,
      total,
      page,
      limit,
      counts: {
        total: totalUsers,
        active: activeUsers,
        unconverted: unconvertedCount,
        twoFactorEnabled: twoFactorCount,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load people records.' });
  }
});

/**
 * POST /api/hq/users
 * Creates a person account manually from Founder HQ (optionally linking them to a Workspace).
 */
router.post('/users', requireHqAuth, async (req: Request, res: Response) => {
  const parse = HqCreateUserSchema.safeParse(req.body || {});
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }
  const d = parse.data;
  const normalizedEmail = d.email.toLowerCase().trim();

  try {
    const existing = await User.findOne({ email: normalizedEmail }).select('_id').lean();
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    let linkedTenant: any = null;
    if (d.tenantId && mongoose.Types.ObjectId.isValid(d.tenantId)) {
      linkedTenant = await Tenant.findById(d.tenantId).select('_id name slug vertical').lean();
      if (!linkedTenant) {
        return res.status(404).json({ error: 'Selected workspace not found.' });
      }
    }

    const isAdmin = d.role === 'TENANT_ADMIN';
    const created = await User.create({
      name: d.name,
      email: normalizedEmail,
      ...(d.primaryMobile ? { primaryMobile: d.primaryMobile } : {}),
      passwordHash: await hashPassword(d.password),
      role: d.role,
      tenantId: linkedTenant?._id || null,
      isActive: d.isActive,
      maskPhoneNumbers: !isAdmin,
      canExportCsv: isAdmin,
    });

    if (linkedTenant?._id) {
      await upsertMembershipWithSafeUserSync({
        userId: created._id,
        tenantId: linkedTenant._id,
        role: d.membershipRole as MembershipRole,
        syncUserPointerMode: 'only_if_empty',
      });
    }

    const [formatted] = await formatHqUsersWithMemberships([created.toObject()]);

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'AUTH',
      action: 'HQ_USER_CREATED',
      summary: `HQ created user account "${created.email}" (${created.role}) by ${req.hqOwner?.email}.`,
      req,
      details: {
        createdUserId: String(created._id),
        tenantId: linkedTenant?._id ? String(linkedTenant._id) : null,
      },
    });

    return res.status(201).json({ success: true, user: formatted });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to create person account.' });
  }
});

/**
 * PATCH /api/hq/users/:id
 * Updates a person's profile, status, role, password reset, or workspace membership from HQ.
 */
router.patch('/users/:id', requireHqAuth, async (req: Request, res: Response) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid user ID.' });
  }
  const parse = HqUpdateUserSchema.safeParse(req.body || {});
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }
  const d = parse.data;

  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ error: 'Person account not found.' });
    }

    const isSelf = String(user._id) === String(req.hqOwner?.userId || '');
    if (isSelf && d.isActive === false) {
      return res.status(403).json({ error: 'You cannot deactivate your own active Founder account.' });
    }
    if (user.role === 'SUPER_ADMIN' && d.role) {
      return res.status(403).json({ error: 'Platform SUPER_ADMIN role cannot be modified here.' });
    }

    let revokeSessions = false;

    if (d.name !== undefined) user.name = d.name;
    if (d.primaryMobile !== undefined) user.primaryMobile = d.primaryMobile;
    if (d.displayName !== undefined) user.displayName = d.displayName;
    if (d.alternateEmail !== undefined) user.alternateEmail = d.alternateEmail;
    if (d.alternateMobile !== undefined) user.alternateMobile = d.alternateMobile;

    if (d.email !== undefined) {
      const nextEmail = d.email.toLowerCase().trim();
      if (nextEmail !== user.email) {
        const dup = await User.findOne({ email: nextEmail, _id: { $ne: user._id } }).select('_id').lean();
        if (dup) {
          return res.status(409).json({ error: 'Another account already uses that email.' });
        }
        user.email = nextEmail;
        revokeSessions = true;
      }
    }

    if (d.role !== undefined && user.role !== 'SUPER_ADMIN') {
      user.role = d.role;
      const isAdmin = d.role === 'TENANT_ADMIN';
      user.maskPhoneNumbers = !isAdmin;
      user.canExportCsv = isAdmin;
    }

    if (d.isActive !== undefined) {
      if (!d.isActive && user.isActive !== false) {
        revokeSessions = true;
      }
      user.isActive = d.isActive;
    }

    if (d.newPassword && d.newPassword.length >= 8) {
      user.passwordHash = await hashPassword(d.newPassword);
      revokeSessions = true;
    }

    await user.save();

    if (d.assignWorkspace?.tenantId) {
      if (!mongoose.Types.ObjectId.isValid(d.assignWorkspace.tenantId)) {
        return res.status(400).json({ error: 'Invalid workspace tenantId.' });
      }
      const targetTenant = await Tenant.findById(d.assignWorkspace.tenantId).select('_id').lean();
      if (!targetTenant) {
        return res.status(404).json({ error: 'Target workspace not found.' });
      }
      await upsertMembershipWithSafeUserSync({
        userId: user._id,
        tenantId: targetTenant._id,
        role: d.assignWorkspace.role as MembershipRole,
        syncUserPointerMode: 'only_if_empty',
      });
    }

    if (d.removeTenantId && mongoose.Types.ObjectId.isValid(d.removeTenantId)) {
      await Membership.updateOne(
        { userId: user._id, tenantId: d.removeTenantId, status: 'active' },
        { $set: { status: 'revoked', revokedAt: new Date() } }
      );
      if (user.tenantId && String(user.tenantId) === d.removeTenantId) {
        const nextMem = await Membership.findOne({ userId: user._id, status: 'active' }).select('tenantId').lean();
        await User.updateOne(
          { _id: user._id },
          { $set: { tenantId: nextMem?.tenantId || null } }
        );
      }
      revokeSessions = true;
    }

    if (revokeSessions) {
      await UserSession.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }
    invalidateAuthStatusCache({ userId: String(user._id) });

    const refreshed = await User.findById(user._id)
      .select('name email primaryMobile displayName alternateEmail alternateMobile role isActive twoFactorEnabled lastLogin createdAt')
      .lean();
    const [formatted] = await formatHqUsersWithMemberships([refreshed]);

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'AUTH',
      action: 'HQ_USER_UPDATED',
      summary: `HQ updated user "${user.email}" by ${req.hqOwner?.email}.`,
      req,
      details: { targetUserId: String(user._id) },
    });

    return res.status(200).json({ success: true, user: formatted });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update person account.' });
  }
});

/**
 * DELETE /api/hq/users/:id
 * Deletes a non-SUPER_ADMIN user account and removes memberships, sessions, and pending invites.
 */
router.delete('/users/:id', requireHqAuth, async (req: Request, res: Response) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid user ID.' });
  }

  try {
    const user = await User.findById(req.params.id).select('_id email role').lean();
    if (!user) {
      return res.status(404).json({ error: 'Person account not found.' });
    }
    if (String(user._id) === String(req.hqOwner?.userId || '') || user.role === 'SUPER_ADMIN') {
      return res.status(403).json({ error: 'Platform owner / SUPER_ADMIN accounts cannot be deleted.' });
    }

    await Promise.all([
      Membership.deleteMany({ userId: user._id }),
      UserSession.deleteMany({ userId: user._id }),
      Invite.deleteMany({ email: user.email }),
      WebsiteLead.updateMany({ linkedUserId: user._id }, { $set: { linkedUserId: null } }),
      User.deleteOne({ _id: user._id }),
    ]);

    invalidateAuthStatusCache({ userId: String(user._id) });

    systemLogService.logMajorEvent({
      level: 'WARN',
      category: 'AUTH',
      action: 'HQ_USER_DELETED',
      summary: `HQ deleted user account "${user.email}" by ${req.hqOwner?.email}.`,
      req,
      details: { deletedUserId: String(user._id) },
    });

    return res.status(200).json({ success: true, deletedUserId: String(user._id) });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to delete person account.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 5B: VENDOR SUBSCRIPTION LEDGER & PER-TENANT COGS / MARGIN TELEMETRY
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/hq/vendors
 * Lists platform vendor/infra subscriptions with USD -> INR monthly fixed overhead totals.
 */
router.get('/vendors', requireHqAuth, async (_req: Request, res: Response) => {
  try {
    const vendors = await VendorSubscription.find({}).sort({ status: 1, monthlyEquivalentInr: -1, createdAt: -1 }).lean();
    const activeVendors = vendors.filter((v) => v.status === 'active');
    const totalMonthlyFixedInr = Number(
      activeVendors.reduce((sum, v) => sum + Number(v.monthlyEquivalentInr || 0), 0).toFixed(2)
    );
    const fx = Number.isFinite(DEFAULT_USD_TO_INR_FX) && DEFAULT_USD_TO_INR_FX > 0 ? DEFAULT_USD_TO_INR_FX : 85;
    const totalMonthlyFixedUsd = Number((totalMonthlyFixedInr / fx).toFixed(2));
    const sevenDaysAhead = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const upcomingRenewals = activeVendors.filter(
      (v) => v.renewalDate && new Date(v.renewalDate).getTime() <= sevenDaysAhead
    ).length;

    return res.status(200).json({
      vendors,
      summary: {
        totalCount: vendors.length,
        activeCount: activeVendors.length,
        totalMonthlyFixedInr,
        totalMonthlyFixedUsd,
        upcomingRenewals,
        fxRateSnapshot: fx,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load vendor ledger.' });
  }
});

router.post('/vendors', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const vendorName = String(req.body?.vendorName || '').trim();
    const amountOriginal = Number(req.body?.amountOriginal);
    if (!vendorName || !Number.isFinite(amountOriginal) || amountOriginal < 0) {
      return res.status(400).json({ error: 'Valid vendorName and non-negative amountOriginal are required.' });
    }

    const vendor = await VendorSubscription.create({
      vendorName,
      category: req.body?.category || 'other',
      planLabel: String(req.body?.planLabel || '').trim(),
      billingCycle: req.body?.billingCycle || 'monthly',
      amountOriginal,
      currency: req.body?.currency === 'INR' ? 'INR' : 'USD',
      fxRateSnapshot: Number(req.body?.fxRateSnapshot || DEFAULT_USD_TO_INR_FX || 85),
      renewalDate: req.body?.renewalDate ? new Date(req.body.renewalDate) : null,
      status: req.body?.status || 'active',
      notes: String(req.body?.notes || '').trim(),
      createdByEmail: req.hqOwner?.email,
    });

    return res.status(201).json({ vendor });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Failed to create vendor subscription.' });
  }
});

router.patch('/vendors/:id', requireHqAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid vendor ID.' });
    }
    const vendor = await VendorSubscription.findById(req.params.id);
    if (!vendor) return res.status(404).json({ error: 'Vendor subscription not found.' });

    const fields = ['vendorName', 'category', 'planLabel', 'billingCycle', 'amountOriginal', 'currency', 'fxRateSnapshot', 'renewalDate', 'status', 'notes'] as const;
    for (const f of fields) {
      if (req.body?.[f] !== undefined) {
        (vendor as any)[f] = f === 'renewalDate' ? (req.body[f] ? new Date(req.body[f]) : null) : req.body[f];
      }
    }
    await vendor.save();
    return res.status(200).json({ vendor });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Failed to update vendor subscription.' });
  }
});

router.delete('/vendors/:id', requireHqAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid vendor ID.' });
    }
    const deleted = await VendorSubscription.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Vendor subscription not found.' });
    return res.status(200).json({ deleted: true, id: req.params.id });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to delete vendor subscription.' });
  }
});

/**
 * POST /api/hq/cogs/rollup
 * Triggers an on-demand per-tenant daily COGS rollup for a specific UTC dateKey (defaults to today).
 */
router.post('/cogs/rollup', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const requestedDate = typeof req.body?.dateKey === 'string' ? req.body.dateKey.trim() : toUtcDateKey(new Date());
    const result = await runDailyCogsRollup(requestedDate);
    return res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to run COGS rollup.' });
  }
});

/**
 * GET /api/hq/cogs/margins?days=30
 * Aggregates TenantDailyCogs via MongoDB $group per tenant & per vertical + Platform Fixed Overhead.
 */
router.get('/cogs/margins', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const rawDays = Number(req.query.days || 30);
    const days = Math.max(1, Math.min(365, Number.isFinite(rawDays) ? rawDays : 30));
    const sinceKey = toUtcDateKey(new Date(Date.now() - days * 24 * 60 * 60 * 1000));

    const [tenantAgg, verticalAgg, activeVendors] = await Promise.all([
      TenantDailyCogs.aggregate([
        { $match: { dateKey: { $gte: sinceKey } } },
        {
          $group: {
            _id: '$tenantId',
            vertical: { $last: '$vertical' },
            aiLlmCostInr: { $sum: '$aiLlmCostInr' },
            sttCostInr: { $sum: '$sttCostInr' },
            telephonyCostInr: { $sum: '$telephonyCostInr' },
            r2CostInr: { $sum: '$r2CostInr' },
            totalVariableCogsInr: { $sum: '$totalVariableCogsInr' },
            revenueSubscriptionInr: { $sum: '$revenueSubscriptionInr' },
            revenueWalletTopupInr: { $sum: '$revenueWalletTopupInr' },
            totalRevenueInr: { $sum: '$totalRevenueInr' },
            aiTotalTokens: { $sum: '$aiTotalTokens' },
            sttMinutes: { $sum: '$sttMinutes' },
            telephonyMinutes: { $sum: '$telephonyMinutes' },
            r2StorageBytesSnapshot: { $max: '$r2StorageBytesSnapshot' },
            daysCount: { $sum: 1 },
          },
        },
        {
          $lookup: {
            from: 'tenants',
            localField: '_id',
            foreignField: '_id',
            pipeline: [{ $project: { name: 1, slug: 1, planTier: 1, billingStatus: 1, active: 1 } }],
            as: 'tenant',
          },
        },
      ]),
      TenantDailyCogs.aggregate([
        { $match: { dateKey: { $gte: sinceKey } } },
        {
          $group: {
            _id: { $ifNull: ['$vertical', 'general'] },
            totalRevenueInr: { $sum: '$totalRevenueInr' },
            totalVariableCogsInr: { $sum: '$totalVariableCogsInr' },
            aiLlmCostInr: { $sum: '$aiLlmCostInr' },
            sttCostInr: { $sum: '$sttCostInr' },
            telephonyCostInr: { $sum: '$telephonyCostInr' },
            r2CostInr: { $sum: '$r2CostInr' },
          },
        },
        { $sort: { totalVariableCogsInr: -1 } },
      ]),
      VendorSubscription.find({ status: 'active' }).select('monthlyEquivalentInr').lean(),
    ]);

    const monthlyFixedVendorInr = Number(
      activeVendors.reduce((sum, v) => sum + Number(v.monthlyEquivalentInr || 0), 0).toFixed(2)
    );
    const periodFixedVendorInr = Number(((monthlyFixedVendorInr / 30) * days).toFixed(2));

    let totalRevenueInr = 0;
    let totalVariableCogsInr = 0;

    const byTenant = (tenantAgg as any[])
      .map((row) => {
        const rev = Number((row.totalRevenueInr || 0).toFixed(2));
        const cogs = Number((row.totalVariableCogsInr || 0).toFixed(2));
        const marginInr = Number((rev - cogs).toFixed(2));
        const marginPct = rev > 0 ? Number(((marginInr / rev) * 100).toFixed(1)) : cogs > 0 ? -100 : 0;
        totalRevenueInr += rev;
        totalVariableCogsInr += cogs;

        const tDoc = row.tenant?.[0] || {};
        return {
          tenantId: String(row._id),
          name: tDoc.name || 'Unknown Workspace',
          slug: tDoc.slug || '',
          vertical: row.vertical || 'general',
          planTier: tDoc.planTier || 'standard_pro',
          billingStatus: tDoc.billingStatus || 'active',
          totalRevenueInr: rev,
          totalVariableCogsInr: cogs,
          aiLlmCostInr: Number((row.aiLlmCostInr || 0).toFixed(2)),
          sttCostInr: Number((row.sttCostInr || 0).toFixed(2)),
          telephonyCostInr: Number((row.telephonyCostInr || 0).toFixed(2)),
          r2CostInr: Number((row.r2CostInr || 0).toFixed(2)),
          aiTotalTokens: row.aiTotalTokens || 0,
          sttMinutes: Number((row.sttMinutes || 0).toFixed(1)),
          telephonyMinutes: Number((row.telephonyMinutes || 0).toFixed(1)),
          r2StorageMb: Number(((row.r2StorageBytesSnapshot || 0) / (1024 * 1024)).toFixed(2)),
          grossMarginInr: marginInr,
          grossMarginPct: marginPct,
          isUnprofitable: marginInr < 0,
        };
      })
      .sort((a, b) => a.grossMarginInr - b.grossMarginInr);

    const byVertical = (verticalAgg as any[]).map((row) => {
      const rev = Number((row.totalRevenueInr || 0).toFixed(2));
      const cogs = Number((row.totalVariableCogsInr || 0).toFixed(2));
      const marginInr = Number((rev - cogs).toFixed(2));
      return {
        vertical: row._id,
        totalRevenueInr: rev,
        totalVariableCogsInr: cogs,
        grossMarginInr: marginInr,
        grossMarginPct: rev > 0 ? Number(((marginInr / rev) * 100).toFixed(1)) : cogs > 0 ? -100 : 0,
      };
    });

    totalRevenueInr = Number(totalRevenueInr.toFixed(2));
    totalVariableCogsInr = Number(totalVariableCogsInr.toFixed(2));
    const grossMarginInr = Number((totalRevenueInr - totalVariableCogsInr).toFixed(2));
    const netPlatformMarginInr = Number((grossMarginInr - periodFixedVendorInr).toFixed(2));

    return res.status(200).json({
      days,
      sinceKey,
      summary: {
        totalRevenueInr,
        totalVariableCogsInr,
        grossMarginInr,
        monthlyFixedVendorInr,
        periodFixedVendorInr,
        netPlatformMarginInr,
        grossMarginPct:
          totalRevenueInr > 0 ? Number(((grossMarginInr / totalRevenueInr) * 100).toFixed(1)) : 0,
        unprofitableTenantCount: byTenant.filter((t) => t.isUnprofitable).length,
      },
      byVertical,
      byTenant,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to compute platform margin telemetry.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// Phase 5-C: Client Health Telemetry & Multi-Tenant System Audit Logs Explorer
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/hq/health
 * Live indexed per-tenant reliability, Meta channel quality, wallet/credit & 7d adoption telemetry.
 */
router.get('/health', requireHqAuth, async (_req: Request, res: Response) => {
  try {
    const report = await getClientHealthTelemetry();
    return res.status(200).json(report);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to compute client health telemetry.' });
  }
});

/**
 * GET /api/hq/logs
 * Cross-tenant centralized SystemEventLog explorer with mandatory PII/secret redaction.
 */
router.get('/logs', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const tenantIdParam = typeof req.query.tenantId === 'string' ? req.query.tenantId.trim() : '';
    const verticalParam = typeof req.query.vertical === 'string' ? req.query.vertical.trim() : '';
    const levelParam = typeof req.query.level === 'string' ? req.query.level.trim().toUpperCase() : '';
    const categoryParam = typeof req.query.category === 'string' ? req.query.category.trim().toUpperCase() : '';
    const resolutionParam = typeof req.query.resolutionStatus === 'string' ? req.query.resolutionStatus.trim().toLowerCase() : '';
    const searchParam = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 120) : '';

    const page = Math.max(1, Number(req.query.page || 1) || 1);
    const limit = Math.max(1, Math.min(100, Number(req.query.limit || 40) || 40));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {};
    if (tenantIdParam && tenantIdParam !== 'ALL') {
      if (!mongoose.Types.ObjectId.isValid(tenantIdParam)) {
        return res.status(400).json({ error: 'Invalid tenantId filter.' });
      }
      filter.tenantId = new mongoose.Types.ObjectId(tenantIdParam);
    }
    if (verticalParam && verticalParam !== 'ALL') {
      filter.vertical = verticalParam;
    }
    if (levelParam && levelParam !== 'ALL') {
      filter.level = levelParam;
    }
    if (categoryParam && categoryParam !== 'ALL') {
      filter.category = categoryParam;
    }
    if (resolutionParam && resolutionParam !== 'ALL') {
      filter.resolutionStatus = resolutionParam;
    }
    if (searchParam) {
      const escaped = searchParam.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [
        { action: regex },
        { summary: regex },
        { tenantSlug: regex },
        { 'actor.email': regex },
        { 'clientResolution.incidentReferenceCode': regex },
      ];
    }

    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [rawLogs, total, levelStats] = await Promise.all([
      SystemEventLog.find(filter)
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      SystemEventLog.countDocuments(filter),
      SystemEventLog.aggregate([
        { $match: { timestamp: { $gte: since24h } } },
        { $group: { _id: '$level', count: { $sum: 1 } } },
      ]),
    ]);

    const logs = rawLogs.map((log: any) => ({
      ...log,
      details: log.details ? redactSensitiveData(log.details) : {},
      errorDetails: log.errorDetails
        ? redactSensitiveData({
            message: log.errorDetails.message,
            code: log.errorDetails.code,
            upstreamProvider: log.errorDetails.upstreamProvider,
            httpStatus: log.errorDetails.httpStatus,
            stack:
              typeof log.errorDetails.stack === 'string'
                ? log.errorDetails.stack.split('\n').slice(0, 8).join('\n')
                : undefined,
            rawResponse: log.errorDetails.rawResponse,
          })
        : undefined,
      redacted: true,
    }));

    const counts24h: Record<string, number> = { INFO: 0, WARN: 0, ERROR: 0, SECURITY: 0 };
    for (const s of levelStats as any[]) {
      if (s._id) counts24h[String(s._id)] = Number(s.count || 0);
    }

    return res.status(200).json({
      logs,
      pagination: {
        page,
        limit,
        total,
        hasMore: skip + logs.length < total,
      },
      counts24h,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to query centralized audit logs.' });
  }
});

/**
 * PATCH /api/hq/logs/:id
 * Allows the authenticated founder to update resolutionStatus / resolutionNote with audit history.
 */
router.patch('/logs/:id', requireHqAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid log ID.' });
    }
    const allowedStatuses = ['open', 'investigating', 'resolved', 'archived'] as const;
    const nextStatus = typeof req.body?.resolutionStatus === 'string' ? req.body.resolutionStatus.trim() : '';
    const nextNote = typeof req.body?.resolutionNote === 'string' ? req.body.resolutionNote.trim().slice(0, 1000) : undefined;

    if (nextStatus && !(allowedStatuses as readonly string[]).includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid resolutionStatus value.' });
    }

    const log = await SystemEventLog.findById(req.params.id);
    if (!log) {
      return res.status(404).json({ error: 'Audit log entry not found.' });
    }

    if (nextStatus) {
      log.resolutionStatus = nextStatus as any;
    }
    if (nextNote !== undefined) {
      log.resolutionNote = nextNote;
    }
    if (nextStatus === 'resolved') {
      log.resolvedAt = new Date();
      log.resolvedBy = {
        userId: req.hqOwner?.userId,
        email: req.hqOwner?.email,
        role: 'PLATFORM_OWNER',
      };
    }

    log.editHistory = Array.isArray(log.editHistory) ? log.editHistory.slice(-24) : [];
    log.editHistory.push({
      editedAt: new Date(),
      editedBy: req.hqOwner?.email || 'platform_owner',
      action: nextStatus ? `status:${nextStatus}` : 'note_updated',
      note: nextNote,
    });

    await log.save();
    return res.status(200).json({
      log: {
        _id: log._id,
        resolutionStatus: log.resolutionStatus,
        resolutionNote: log.resolutionNote,
        resolvedAt: log.resolvedAt,
        resolvedBy: log.resolvedBy,
        editHistory: log.editHistory,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update audit log resolution.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// Phase 5-D: Approval-Based Masked Backdoor (JIT Support Impersonation & WORM)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/hq/support/requests
 * Lists JIT support access requests across tenants.
 */
router.get('/support/requests', requireHqAuth, async (_req: Request, res: Response) => {
  try {
    const requests = await SupportAccessRequest.find({})
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return res.status(200).json({ requests });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load support requests.' });
  }
});

/**
 * POST /api/hq/support/requests
 * Founder submits a JIT support access request for a client tenant (requires client approval).
 */
router.post('/support/requests', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const targetTenantId = String(req.body?.targetTenantId || '').trim();
    const mode = req.body?.mode === 'WRITE_APPROVED' ? 'WRITE_APPROVED' : 'READ_ONLY';
    const reason = String(req.body?.reason || '').trim();
    const rawHours = Number(req.body?.durationHours || 2);
    const durationHours = Math.max(1, Math.min(4, Number.isFinite(rawHours) ? rawHours : 2));

    if (!targetTenantId || !mongoose.Types.ObjectId.isValid(targetTenantId)) {
      return res.status(400).json({ error: 'Valid targetTenantId is required.' });
    }
    if (reason.length < 8) {
      return res.status(400).json({ error: 'Support justification reason must be at least 8 characters.' });
    }

    const tenant = await Tenant.findById(targetTenantId).select('name slug').lean();
    if (!tenant) {
      return res.status(404).json({ error: 'Target tenant not found.' });
    }

    const accessReq = await SupportAccessRequest.create({
      targetTenantId: tenant._id,
      targetTenantSlug: (tenant as any).slug,
      targetTenantName: (tenant as any).name,
      requestedByUserId: new mongoose.Types.ObjectId(req.hqOwner!.userId),
      requestedByEmail: req.hqOwner!.email,
      mode,
      reason: reason.slice(0, 500),
      durationHours,
      status: 'pending',
    });

    systemLogService.logMajorEvent({
      level: 'SECURITY',
      category: 'AUTH',
      action: 'SUPPORT_ACCESS_REQUESTED',
      summary: `Platform owner ${req.hqOwner!.email} requested ${mode} support access (${durationHours}h): ${reason.slice(0, 120)}`,
      tenantId: tenant._id.toString(),
      tenantSlug: (tenant as any).slug,
      details: { requestId: accessReq._id.toString(), mode, durationHours },
      source: 'hqRouter',
    });

    return res.status(201).json({ request: accessReq });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to create support access request.' });
  }
});

/**
 * POST /api/hq/support/requests/:id/mint
 * Mints a short-lived (20m) scoped, PII-masked JIT impersonation JWT ONLY after
 * Client Admin approval & while within the approved expiry window.
 */
router.post('/support/requests/:id/mint', requireHqAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid request ID.' });
    }

    const accessReq = await SupportAccessRequest.findById(req.params.id);
    if (!accessReq) {
      return res.status(404).json({ error: 'Support access request not found.' });
    }
    if (accessReq.status !== 'approved') {
      return res.status(403).json({
        error: `Cannot start session while request status is "${accessReq.status}". Client admin approval is required.`,
        code: 'APPROVAL_REQUIRED',
      });
    }
    if (!accessReq.expiresAt || accessReq.expiresAt.getTime() <= Date.now()) {
      accessReq.status = 'expired';
      await accessReq.save();
      return res.status(403).json({
        error: 'Client approval window has expired.',
        code: 'APPROVAL_EXPIRED',
      });
    }

    const tenant = await Tenant.findById(accessReq.targetTenantId)
      .select('name slug settings.supportAccessAllowed')
      .lean();
    if (!tenant || !(tenant as any).settings?.supportAccessAllowed) {
      return res.status(403).json({
        error: 'Client tenant has disabled supportAccessAllowed.',
        code: 'SUPPORT_ACCESS_DISABLED',
      });
    }

    const ttlMinutes = Math.max(15, Math.min(30, Number(req.body?.ttlMinutes || 20) || 20));
    const remainingApprovalSec = Math.floor((accessReq.expiresAt.getTime() - Date.now()) / 1000);
    const effectiveTtlSec = Math.min(ttlMinutes * 60, Math.max(60, remainingApprovalSec));

    const supportSessionId = `jit_${crypto.randomUUID().replace(/-/g, '')}`;
    const now = new Date();
    const sessionExpiresAt = new Date(now.getTime() + effectiveTtlSec * 1000);

    accessReq.supportSessionId = supportSessionId;
    accessReq.sessionStartedAt = now;
    accessReq.sessionExpiresAt = sessionExpiresAt;
    await accessReq.save();

    await registerActiveJitSession({
      supportSessionId,
      tenantId: accessReq.targetTenantId.toString(),
      mode: accessReq.mode,
      ttlSeconds: effectiveTtlSec,
    });

    const jitToken = signAccessToken(
      {
        userId: req.hqOwner!.userId,
        email: req.hqOwner!.email,
        role: 'SUPER_ADMIN',
        tenantId: accessReq.targetTenantId.toString(),
        impersonatingTenantId: accessReq.targetTenantId.toString(),
        supportMode: accessReq.mode,
        supportSessionId,
        maskPii: true,
      },
      `${effectiveTtlSec}s`
    );

    systemLogService.logMajorEvent({
      level: 'SECURITY',
      category: 'AUTH',
      action: 'SUPPORT_SESSION_STARTED',
      summary: `Platform owner ${req.hqOwner!.email} started ${accessReq.mode} masked support session`,
      tenantId: accessReq.targetTenantId.toString(),
      tenantSlug: (tenant as any).slug,
      details: { supportSessionId, mode: accessReq.mode, sessionExpiresAt },
      source: 'hqRouter',
    });

    return res.status(200).json({
      token: jitToken,
      supportSessionId,
      mode: accessReq.mode,
      maskPii: true,
      tenantId: accessReq.targetTenantId.toString(),
      tenantName: (tenant as any).name,
      tenantSlug: (tenant as any).slug,
      expiresAt: sessionExpiresAt.toISOString(),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to mint JIT support token.' });
  }
});

/**
 * POST /api/hq/support/requests/:id/revoke
 * Founder revokes an active or pending support access request immediately.
 */
router.post('/support/requests/:id/revoke', requireHqAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid request ID.' });
    }
    const accessReq = await SupportAccessRequest.findById(req.params.id);
    if (!accessReq) return res.status(404).json({ error: 'Support access request not found.' });

    accessReq.status = 'revoked';
    accessReq.revokedByEmail = req.hqOwner?.email || 'platform_owner';
    accessReq.revokedAt = new Date();
    await accessReq.save();

    if (accessReq.supportSessionId) {
      await revokeActiveJitSession(accessReq.supportSessionId);
    }

    return res.status(200).json({ revoked: true, request: accessReq });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to revoke support request.' });
  }
});

/**
 * POST /api/hq/support/export-worm
 * On-demand WORM R2 append-only export of support sessions & unmask audit logs.
 */
router.post('/support/export-worm', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const dryRun = Boolean(req.body?.dryRun);
    const result = await exportSupportAuditToWormR2({ dryRun });
    return res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to export WORM support audit.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// Client Support Ticket Inbox (HQ Platform Owner <-> Customer Workspaces)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/hq/tickets
 * Lists customer support tickets across all workspaces with open/unread summary counts.
 */
router.get('/tickets', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const query: Record<string, any> = {};
    if (statusFilter && statusFilter !== 'all') {
      query.status = statusFilter;
    }
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { ticketNumber: { $regex: escaped, $options: 'i' } },
        { subject: { $regex: escaped, $options: 'i' } },
        { tenantName: { $regex: escaped, $options: 'i' } },
        { tenantSlug: { $regex: escaped, $options: 'i' } },
        { createdByEmail: { $regex: escaped, $options: 'i' } },
      ];
    }

    const [tickets, openCount, unreadCount] = await Promise.all([
      SupportTicket.find(query)
        .setOptions({ controlPlaneBypass: true })
        .sort({ lastMessageAt: -1 })
        .limit(80)
        .lean(),
      SupportTicket.countDocuments({ status: { $in: ['open', 'in_progress', 'waiting_for_customer'] } })
        .setOptions({ controlPlaneBypass: true }),
      SupportTicket.countDocuments({ unreadByHq: true })
        .setOptions({ controlPlaneBypass: true }),
    ]);

    return res.status(200).json({
      success: true,
      openCount,
      unreadCount,
      tickets,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load HQ support tickets.' });
  }
});

/**
 * POST /api/hq/tickets/:id/reply
 * HQ Platform Owner replies to a customer support ticket and optionally updates status.
 */
router.post('/tickets/:id/reply', requireHqAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid ticket ID.' });
    }
    const messageRaw = String(req.body?.message || req.body?.body || '').trim();
    if (!messageRaw) {
      return res.status(400).json({ error: 'Reply message cannot be empty.' });
    }

    const ticket = await SupportTicket.findById(req.params.id).setOptions({ controlPlaneBypass: true });
    if (!ticket) {
      return res.status(404).json({ error: 'Support ticket not found.' });
    }

    const now = new Date();
    const senderName = String(req.hqOwner?.name || 'Tharo Support Team').trim();
    const senderEmail = String(req.hqOwner?.email || '').trim().toLowerCase();

    ticket.messages.push({
      senderType: 'hq_team',
      senderName,
      senderEmail,
      body: messageRaw.slice(0, 4000),
      createdAt: now,
    });

    const requestedStatus = typeof req.body?.status === 'string' ? req.body.status.trim().toLowerCase() : '';
    const allowedStatuses = new Set(['open', 'in_progress', 'waiting_for_customer', 'resolved', 'closed']);
    if (requestedStatus && allowedStatuses.has(requestedStatus)) {
      ticket.status = requestedStatus as any;
    } else if (ticket.status === 'open') {
      ticket.status = 'in_progress';
    }

    if (ticket.status === 'resolved' && !ticket.resolvedAt) ticket.resolvedAt = now;
    if (ticket.status === 'closed' && !ticket.closedAt) ticket.closedAt = now;

    ticket.lastMessageAt = now;
    ticket.lastReplyBy = 'hq_team';
    ticket.unreadByHq = false;
    ticket.unreadByCustomer = true;

    await ticket.save();

    try {
      await broadcastRealtimeEvent(ticket.tenantId.toString(), 'support:ticket_reply', {
        ticketId: ticket._id.toString(),
        ticketNumber: ticket.ticketNumber,
        subject: ticket.subject,
        status: ticket.status,
        senderName,
        preview: messageRaw.slice(0, 140),
      });
    } catch {
      // Non-fatal if realtime hub is unconfigured
    }

    return res.status(200).json({ success: true, ticket });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to post HQ reply.' });
  }
});

/**
 * PATCH /api/hq/tickets/:id
 * HQ Platform Owner updates ticket status, priority, or marks read.
 */
router.patch('/tickets/:id', requireHqAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid ticket ID.' });
    }
    const ticket = await SupportTicket.findById(req.params.id).setOptions({ controlPlaneBypass: true });
    if (!ticket) {
      return res.status(404).json({ error: 'Support ticket not found.' });
    }

    const nextStatus = typeof req.body?.status === 'string' ? req.body.status.trim().toLowerCase() : '';
    const allowedStatuses = new Set(['open', 'in_progress', 'waiting_for_customer', 'resolved', 'closed']);
    if (nextStatus && allowedStatuses.has(nextStatus)) {
      ticket.status = nextStatus as any;
      if (nextStatus === 'resolved') ticket.resolvedAt = new Date();
      if (nextStatus === 'closed') ticket.closedAt = new Date();
    }

    const nextPriority = typeof req.body?.priority === 'string' ? req.body.priority.trim().toLowerCase() : '';
    if (nextPriority && ['normal', 'high', 'urgent'].includes(nextPriority)) {
      ticket.priority = nextPriority as any;
    }

    if (req.body?.unreadByHq === false) {
      ticket.unreadByHq = false;
    }

    await ticket.save();
    return res.status(200).json({ success: true, ticket });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update ticket.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// PHASE HQ-2: DOWNTIME / MAINTENANCE, VERTICAL & PAGE CONTROLS, WORKSPACES & OPS
// ═══════════════════════════════════════════════════════════════════════════════

function buildInviteBaseUrlForVertical(vertical: string): string {
  const v = normalizePlatformVerticalKey(vertical);
  if (v === 'salon') return 'https://salon.tharo.tech';
  if (v === 'wedding') return 'https://weds.tharo.tech';
  return (process.env.PUBLIC_APP_URL || 'https://app.tharo.tech').trim().replace(/\/+$/, '');
}

/**
 * GET /api/hq/platform/config
 * Returns singleton downtime, announcement, vertical controls, and full page catalog.
 */
router.get('/platform/config', requireHqAuth, async (_req: Request, res: Response) => {
  try {
    const config = await getPlatformRuntimeConfig(true);
    return res.status(200).json({
      config,
      catalog: VERTICAL_PAGE_CATALOG,
      verticals: CANONICAL_PLATFORM_VERTICALS,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load platform config.' });
  }
});

/**
 * PUT /api/hq/platform/downtime
 * Configures instant or scheduled maintenance / read-only / banner downtime window.
 */
router.put('/platform/downtime', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const modeRaw = String(req.body?.mode || 'operational').trim();
    if (!['operational', 'banner', 'read_only', 'maintenance'].includes(modeRaw)) {
      return res.status(400).json({ error: 'Invalid downtime mode.' });
    }
    const scopeRaw = String(req.body?.scope || 'global').trim();
    if (!['global', 'verticals', 'tenants'].includes(scopeRaw)) {
      return res.status(400).json({ error: 'Invalid downtime scope.' });
    }

    const targetVerticals = Array.isArray(req.body?.targetVerticals)
      ? Array.from(new Set(req.body.targetVerticals.map((v: any) => normalizePlatformVerticalKey(String(v))).filter(Boolean)))
      : [];
    const targetTenantIds = Array.isArray(req.body?.targetTenantIds)
      ? Array.from(new Set(req.body.targetTenantIds.map((id: any) => String(id).trim()).filter(Boolean)))
      : [];

    const parseOptionalDate = (val: unknown): Date | null => {
      if (!val) return null;
      const d = new Date(String(val));
      return Number.isNaN(d.getTime()) ? null : d;
    };

    const nextDowntime = {
      mode: modeRaw,
      scope: scopeRaw,
      targetVerticals,
      targetTenantIds,
      title: String(req.body?.title || 'Scheduled Maintenance').trim().slice(0, 120),
      message: String(
        req.body?.message ||
          'We are performing scheduled upgrades to improve performance. Your WhatsApp messages continue safely in the background.'
      )
        .trim()
        .slice(0, 500),
      etaText: String(req.body?.etaText || '').trim().slice(0, 80),
      startsAt: parseOptionalDate(req.body?.startsAt),
      endsAt: parseOptionalDate(req.body?.endsAt),
      allowFounderBypass: req.body?.allowFounderBypass !== false,
      updatedBy: req.hqOwner?.email || 'hq-owner',
      updatedAt: new Date(),
    };

    if (
      nextDowntime.startsAt &&
      nextDowntime.endsAt &&
      nextDowntime.endsAt.getTime() < nextDowntime.startsAt.getTime()
    ) {
      return res.status(400).json({ error: 'Maintenance end time must be after start time.' });
    }

    await PlatformRuntimeConfig.findOneAndUpdate(
      { key: 'global' },
      { $set: { downtime: nextDowntime, updatedBy: req.hqOwner?.email || 'hq-owner' } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    invalidatePlatformRuntimeConfigCache();
    const updated = await getPlatformRuntimeConfig(true);

    systemLogService.logMajorEvent({
      level: modeRaw === 'maintenance' ? 'WARN' : 'INFO',
      category: 'SYSTEM',
      action: 'HQ_DOWNTIME_UPDATED',
      summary: `HQ updated downtime mode to "${modeRaw}" (scope: ${scopeRaw}) by ${req.hqOwner?.email}.`,
      req,
      details: { downtime: nextDowntime },
    });

    try {
      await broadcastRealtimeEvent('global', 'platform:status_updated', {
        mode: updated.downtime.mode,
        scope: updated.downtime.scope,
      });
    } catch {
      // Realtime optional when Pusher disabled
    }

    return res.status(200).json({ success: true, config: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update downtime configuration.' });
  }
});

/**
 * PUT /api/hq/platform/pages
 * Updates announcement banner, per-vertical availability, and globally disabled/read-only pages.
 */
router.put('/platform/pages', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const current = await getPlatformRuntimeConfig(true);
    const updatePayload: Record<string, any> = {
      updatedBy: req.hqOwner?.email || 'hq-owner',
    };

    if (req.body?.announcement && typeof req.body.announcement === 'object') {
      const a = req.body.announcement;
      const sev = ['info', 'warn', 'critical'].includes(String(a.severity || ''))
        ? String(a.severity)
        : 'info';
      updatePayload.announcement = {
        enabled: Boolean(a.enabled),
        severity: sev,
        text: String(a.text || '').trim().slice(0, 320),
        linkLabel: String(a.linkLabel || '').trim().slice(0, 60),
        linkUrl: String(a.linkUrl || '').trim().slice(0, 260),
        dismissible: a.dismissible !== false,
        updatedAt: new Date(),
      };
    }

    if (Array.isArray(req.body?.globalDisabledPages)) {
      updatePayload.globalDisabledPages = Array.from(
        new Set(req.body.globalDisabledPages.map((s: any) => String(s).trim()).filter(Boolean))
      );
    }
    if (Array.isArray(req.body?.globalReadOnlyPages)) {
      updatePayload.globalReadOnlyPages = Array.from(
        new Set(req.body.globalReadOnlyPages.map((s: any) => String(s).trim()).filter(Boolean))
      );
    }

    if (req.body?.verticalControls && typeof req.body.verticalControls === 'object') {
      const nextMap: Record<string, any> = { ...current.verticalControls };
      for (const [rawKey, rawEntry] of Object.entries(req.body.verticalControls)) {
        const key = normalizePlatformVerticalKey(rawKey);
        const entry = (rawEntry || {}) as any;
        const status = ['live', 'beta', 'maintenance', 'hidden'].includes(String(entry.status || ''))
          ? String(entry.status)
          : nextMap[key]?.status || 'live';
        nextMap[key] = {
          enabled: entry.enabled !== false,
          status,
          disabledPages: Array.isArray(entry.disabledPages)
            ? Array.from(new Set(entry.disabledPages.map((p: any) => String(p).trim()).filter(Boolean)))
            : nextMap[key]?.disabledPages || [],
          readOnlyPages: Array.isArray(entry.readOnlyPages)
            ? Array.from(new Set(entry.readOnlyPages.map((p: any) => String(p).trim()).filter(Boolean)))
            : nextMap[key]?.readOnlyPages || [],
          maintenanceMessage:
            typeof entry.maintenanceMessage === 'string'
              ? entry.maintenanceMessage.trim().slice(0, 300)
              : nextMap[key]?.maintenanceMessage || '',
        };
      }
      updatePayload.verticalControls = nextMap;
    }

    await PlatformRuntimeConfig.findOneAndUpdate(
      { key: 'global' },
      { $set: updatePayload },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    invalidatePlatformRuntimeConfigCache();
    const updated = await getPlatformRuntimeConfig(true);

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'SYSTEM',
      action: 'HQ_PAGES_FLAGS_UPDATED',
      summary: `HQ updated vertical/page controls & banner settings (${req.hqOwner?.email}).`,
      req,
      details: {
        globalDisabledPages: updated.globalDisabledPages,
        announcementEnabled: updated.announcement.enabled,
      },
    });

    return res.status(200).json({ success: true, config: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update page controls.' });
  }
});

/**
 * GET /api/hq/workspaces
 * Lists all tenant workspaces with plan, billing, entitlements, channels, wallet, and user counts.
 */
router.get('/workspaces', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const vertical = typeof req.query.vertical === 'string' ? req.query.vertical.trim().toLowerCase() : '';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';

    const [tenants, memberCounts, healthReport] = await Promise.all([
      Tenant.find({}).sort({ createdAt: -1 }).lean(),
      Membership.aggregate([
        { $match: { status: 'active' } },
        { $group: { _id: '$tenantId', count: { $sum: 1 } } },
      ]),
      getClientHealthTelemetry().catch(() => null),
    ]);

    const seatMap = new Map<string, number>();
    for (const row of memberCounts) {
      seatMap.set(String(row._id), Number(row.count || 0));
    }

    const healthMap = new Map<string, any>();
    for (const h of healthReport?.tenants || []) {
      healthMap.set(String(h.tenantId), h);
    }

    let rows = tenants.map((t: any) => {
      const id = String(t._id);
      const health = healthMap.get(id);
      return {
        tenantId: id,
        name: t.name,
        slug: t.slug,
        vertical: t.vertical,
        planTier: t.planTier || 'standard_pro',
        billingStatus: t.billingStatus || 'active',
        subscriptionStatus: t.subscriptionStatus || 'active',
        active: t.active !== false,
        suspendedReason: t.suspendedReason || '',
        hqNotes: t.hqNotes || '',
        supportAccessAllowed: Boolean(t.settings?.supportAccessAllowed),
        walletBalanceInr: Number(t.wallet?.balance || 0),
        pipoCreditsRemaining: Number(t.pipoCreditsRemaining ?? 0),
        callingCreditsRemaining: Number(t.callingCreditsRemaining ?? 0),
        channelsCount: Array.isArray(t.channels) ? t.channels.length : 0,
        channels: (t.channels || []).map((c: any) => ({
          channelId: c.channelId,
          label: c.label,
          displayPhoneNumber: c.displayPhoneNumber,
          connectionMode: c.connectionMode || 'cloud_api',
          qualityRating: c.qualityRating || 'GREEN',
          coexStatus: c.coexStatus || 'active',
          healthStatus: c.healthStatus || 'active',
          isDefault: Boolean(c.isDefault),
        })),
        entitlements: {
          maxWhatsAppNumbers: Number(t.entitlements?.maxWhatsAppNumbers ?? 1),
          maxAgentSeats: Number(t.entitlements?.maxAgentSeats ?? 5),
          maxBranches: Number(t.entitlements?.maxBranches ?? 1),
          maxRosterStaff: Number(t.entitlements?.maxRosterStaff ?? 0),
          hasMultiBranchRouting: Boolean(t.entitlements?.hasMultiBranchRouting),
          hasCustomDomainAdapter: t.entitlements?.hasCustomDomainAdapter !== false,
          hasVoiceTranscription: t.entitlements?.hasVoiceTranscription !== false,
          disabledPages: Array.isArray(t.entitlements?.disabledPages) ? t.entitlements.disabledPages : [],
          readOnlyPages: Array.isArray(t.entitlements?.readOnlyPages) ? t.entitlements.readOnlyPages : [],
        },
        multiNumberEnabled: Boolean(t.settings?.multiNumberEnabled),
        seatsCount: seatMap.get(id) || health?.totalSeats || 0,
        healthStatus: health?.healthStatus || (t.active === false ? 'critical' : 'healthy'),
        lastActiveLoginAt: health?.lastActiveLoginAt || null,
        createdAt: t.createdAt,
      };
    });

    if (vertical && vertical !== 'all') {
      const normV = normalizePlatformVerticalKey(vertical);
      rows = rows.filter((r) => normalizePlatformVerticalKey(r.vertical) === normV);
    }
    if (statusFilter === 'active') {
      rows = rows.filter((r) => r.active);
    } else if (statusFilter === 'suspended') {
      rows = rows.filter((r) => !r.active);
    }
    if (search) {
      rows = rows.filter(
        (r) =>
          r.name.toLowerCase().includes(search) ||
          r.slug.toLowerCase().includes(search) ||
          r.vertical.toLowerCase().includes(search)
      );
    }

    return res.status(200).json({ workspaces: rows, total: rows.length });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load workspaces.' });
  }
});

/**
 * POST /api/hq/workspaces
 * Provisions a new workspace tenant + optional direct owner login and initial invite.
 */
router.post('/workspaces', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const name = String(req.body?.name || '').trim();
    const rawSlug = String(req.body?.slug || name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const vertical = String(req.body?.vertical || 'salon').trim().toLowerCase();
    const rawTier = String(req.body?.planTier || 'pro').trim().toLowerCase();
    const allowedTiers = ['basic', 'pro', 'ultra', 'custom', 'standard_pro', 'enterprise'];
    const planTier = (allowedTiers.includes(rawTier) ? rawTier : 'pro') as any;
    const tierSpec = buildEntitlementsForPlanTier(planTier);
    const initialWalletInr = Math.max(0, Number(req.body?.initialWalletInr || 0));
    const ownerEmail = typeof req.body?.ownerEmail === 'string' ? req.body.ownerEmail.trim().toLowerCase() : '';
    const ownerName = typeof req.body?.ownerName === 'string' ? req.body.ownerName.trim() : name;
    const ownerPassword = typeof req.body?.ownerPassword === 'string' ? req.body.ownerPassword : '';

    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Workspace name (min 2 chars) is required.' });
    }
    if (!rawSlug || rawSlug.length < 2) {
      return res.status(400).json({ error: 'Valid workspace slug is required.' });
    }

    const existingSlug = await Tenant.findOne({ slug: rawSlug }).select('_id').lean();
    if (existingSlug) {
      return res.status(409).json({ error: `Workspace slug "${rawSlug}" already exists.` });
    }

    const tenant = await Tenant.create({
      name,
      slug: rawSlug,
      vertical,
      planTier,
      billingStatus: 'active',
      subscriptionStatus: 'active',
      active: true,
      entitlements: {
        maxWhatsAppNumbers: tierSpec.entitlements.maxWhatsAppNumbers,
        maxAgentSeats: tierSpec.entitlements.maxAgentSeats,
        maxBranches: tierSpec.entitlements.maxBranches,
        maxRosterStaff: tierSpec.entitlements.maxRosterStaff,
        hasMultiBranchRouting: tierSpec.entitlements.hasMultiBranchRouting,
        hasCustomDomainAdapter: true,
        hasVoiceTranscription: true,
        disabledPages: [],
        readOnlyPages: [],
      },
      pipoCredits: {
        planTierKey: tierSpec.pipoTierKey,
        monthlyQuota: tierSpec.monthlyPipoCredits,
        monthlyRemaining: tierSpec.monthlyPipoCredits,
        topUpBalance: 0,
        usedThisCycle: 0,
        lifetimeUsed: 0,
        cycleResetAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
      wallet: { balance: 0, currency: 'INR' },
    });

    if (initialWalletInr > 0) {
      await creditTenantWallet({
        tenantId: tenant._id.toString(),
        amount: initialWalletInr,
        description: `HQ Initial Wallet Provisioning`,
        category: 'manual_recharge',
        performedBy:
          req.hqOwner?.userId && mongoose.Types.ObjectId.isValid(req.hqOwner.userId)
            ? req.hqOwner.userId
            : undefined,
      });
    }

    let inviteUrl: string | null = null;
    if (ownerEmail) {
      if (ownerPassword && ownerPassword.length >= 8) {
        let userDoc: any = await User.findOne({ email: ownerEmail }).setOptions({ controlPlaneBypass: true });
        if (!userDoc) {
          userDoc = await User.create({
            name: ownerName || 'Workspace Owner',
            email: ownerEmail,
            passwordHash: await hashPassword(ownerPassword),
            role: 'TENANT_ADMIN',
            tenantId: tenant._id,
            isActive: true,
          });
        }
        await Membership.findOneAndUpdate(
          { userId: userDoc._id, tenantId: tenant._id },
          { $set: { role: 'owner', status: 'active' } },
          { upsert: true, new: true }
        );
      }

      const { rawToken } = await createOrReplacePendingInvite({
        tenantId: tenant._id,
        email: ownerEmail,
        role: 'owner',
        name: ownerName,
        expiresInHours: 72,
      });
      inviteUrl = `${buildInviteBaseUrlForVertical(vertical)}/accept-invite?token=${encodeURIComponent(rawToken)}`;
    }

    await invalidateTenantCache(tenant);
    invalidatePlatformTenantContextCache(tenant._id.toString());

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'TENANT',
      action: 'HQ_WORKSPACE_CREATED',
      summary: `HQ created workspace "${tenant.name}" (${tenant.slug}, ${tenant.vertical}) by ${req.hqOwner?.email}.`,
      tenantId: tenant._id,
      tenantSlug: tenant.slug,
      req,
      details: { vertical, planTier, initialWalletInr, ownerEmail: ownerEmail || null },
    });

    return res.status(201).json({
      success: true,
      workspace: {
        tenantId: tenant._id.toString(),
        name: tenant.name,
        slug: tenant.slug,
        vertical: tenant.vertical,
        planTier: tenant.planTier,
      },
      inviteUrl,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to create workspace.' });
  }
});

/**
 * PATCH /api/hq/workspaces/:tenantId
 * Updates workspace plan, billing, status, entitlements, page overrides, and HQ notes.
 */
router.patch('/workspaces/:tenantId', requireHqAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.tenantId)) {
      return res.status(400).json({ error: 'Invalid tenant ID.' });
    }
    const tenant = await Tenant.findById(req.params.tenantId);
    if (!tenant) return res.status(404).json({ error: 'Workspace not found.' });

    const body = req.body || {};
    if (typeof body.name === 'string' && body.name.trim()) tenant.name = body.name.trim();
    if (['basic', 'pro', 'ultra', 'custom', 'standard_pro', 'enterprise'].includes(String(body.planTier || ''))) {
      tenant.planTier = body.planTier;
      const tierSpec = buildEntitlementsForPlanTier(body.planTier);
      tenant.entitlements.maxWhatsAppNumbers = tierSpec.entitlements.maxWhatsAppNumbers;
      tenant.entitlements.maxAgentSeats = tierSpec.entitlements.maxAgentSeats;
      tenant.entitlements.maxBranches = tierSpec.entitlements.maxBranches;
      tenant.entitlements.maxRosterStaff = tierSpec.entitlements.maxRosterStaff;
      tenant.entitlements.hasMultiBranchRouting = tierSpec.entitlements.hasMultiBranchRouting;
      if (!body.entitlements || body.entitlements.featureOverrides === undefined) {
        tenant.entitlements.featureOverrides = {};
      }
      if (!body.entitlements || typeof body.entitlements !== 'object') {
        tenant.markModified('entitlements');
      }
      if (tenant.pipoCredits) {
        const prevQuota = Number(tenant.pipoCredits.monthlyQuota || 0);
        const prevRemaining = Number(tenant.pipoCredits.monthlyRemaining ?? prevQuota);
        const delta = tierSpec.monthlyPipoCredits - prevQuota;
        tenant.pipoCredits.planTierKey = tierSpec.pipoTierKey;
        tenant.pipoCredits.monthlyQuota = tierSpec.monthlyPipoCredits;
        tenant.pipoCredits.monthlyRemaining = Math.max(0, Math.min(tierSpec.monthlyPipoCredits, prevRemaining + delta));
        tenant.markModified('pipoCredits');
      }
    }
    if (['active', 'past_due', 'cancelled'].includes(String(body.billingStatus || ''))) {
      tenant.billingStatus = body.billingStatus;
    }
    if (typeof body.active === 'boolean') tenant.active = body.active;
    if (typeof body.suspendedReason === 'string') tenant.suspendedReason = body.suspendedReason.trim().slice(0, 280);
    if (typeof body.hqNotes === 'string') tenant.hqNotes = body.hqNotes.trim().slice(0, 1000);
    if (typeof body.supportAccessAllowed === 'boolean') {
      tenant.settings.supportAccessAllowed = body.supportAccessAllowed;
    }
    if (typeof body.multiNumberEnabled === 'boolean') {
      tenant.settings.multiNumberEnabled = body.multiNumberEnabled;
    }

    if (body.entitlements && typeof body.entitlements === 'object') {
      const e = body.entitlements;
      if (Number.isFinite(Number(e.maxWhatsAppNumbers))) {
        tenant.entitlements.maxWhatsAppNumbers = Math.max(1, Math.min(100, Number(e.maxWhatsAppNumbers)));
      }
      if (Number.isFinite(Number(e.maxAgentSeats))) {
        tenant.entitlements.maxAgentSeats = Math.max(1, Math.min(500, Number(e.maxAgentSeats)));
      }
      if (Number.isFinite(Number(e.maxBranches))) {
        tenant.entitlements.maxBranches = Math.max(1, Math.min(500, Number(e.maxBranches)));
      }
      if (Number.isFinite(Number(e.maxRosterStaff))) {
        tenant.entitlements.maxRosterStaff = Math.max(0, Math.min(2000, Number(e.maxRosterStaff)));
      }
      if (typeof e.hasMultiBranchRouting === 'boolean') {
        tenant.entitlements.hasMultiBranchRouting = e.hasMultiBranchRouting;
      }
      if (typeof e.hasCustomDomainAdapter === 'boolean') {
        tenant.entitlements.hasCustomDomainAdapter = e.hasCustomDomainAdapter;
      }
      if (typeof e.hasVoiceTranscription === 'boolean') {
        tenant.entitlements.hasVoiceTranscription = e.hasVoiceTranscription;
      }
      if (Array.isArray(e.disabledPages)) {
        tenant.entitlements.disabledPages = Array.from(
          new Set(e.disabledPages.map((p: any) => String(p).trim()).filter(Boolean))
        );
      }
      if (Array.isArray(e.readOnlyPages)) {
        tenant.entitlements.readOnlyPages = Array.from(
          new Set(e.readOnlyPages.map((p: any) => String(p).trim()).filter(Boolean))
        );
      }
      tenant.markModified('entitlements');
    }

    await tenant.save();
    await invalidateTenantCache(tenant);
    invalidatePlatformTenantContextCache(tenant._id.toString());
    invalidateSalonTierCache(tenant._id.toString(), tenant.slug);

    systemLogService.logMajorEvent({
      level: tenant.active ? 'INFO' : 'WARN',
      category: 'TENANT',
      action: 'HQ_WORKSPACE_UPDATED',
      summary: `HQ updated workspace "${tenant.slug}" (active=${tenant.active}, plan=${tenant.planTier}) by ${req.hqOwner?.email}.`,
      tenantId: tenant._id,
      tenantSlug: tenant.slug,
      req,
      details: {
        active: tenant.active,
        planTier: tenant.planTier,
        billingStatus: tenant.billingStatus,
        disabledPages: tenant.entitlements.disabledPages || [],
      },
    });

    return res.status(200).json({
      success: true,
      workspace: {
        tenantId: tenant._id.toString(),
        active: tenant.active,
        planTier: tenant.planTier,
        billingStatus: tenant.billingStatus,
        entitlements: tenant.entitlements,
        hqNotes: tenant.hqNotes,
        suspendedReason: tenant.suspendedReason,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update workspace.' });
  }
});

/**
 * POST /api/hq/workspaces/:tenantId/wallet
 * Credits or debits prepaid wallet balance atomically with immutable WalletTransaction audit trail.
 */
router.post('/workspaces/:tenantId/wallet', requireHqAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.tenantId)) {
      return res.status(400).json({ error: 'Invalid tenant ID.' });
    }
    const type = req.body?.type === 'debit' ? 'debit' : 'credit';
    const amount = Number(req.body?.amountInr || req.body?.amount || 0);
    const reason = String(req.body?.reason || `HQ Manual ${type === 'credit' ? 'Credit' : 'Debit'}`).trim().slice(0, 200);

    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
      return res.status(400).json({ error: 'Amount must be between ₹1 and ₹10,00,000.' });
    }

    const performedById =
      req.hqOwner?.userId && mongoose.Types.ObjectId.isValid(req.hqOwner.userId)
        ? req.hqOwner.userId
        : undefined;
    const op =
      type === 'credit'
        ? await creditTenantWallet({
            tenantId: req.params.tenantId,
            amount,
            description: reason,
            category: 'manual_recharge',
            performedBy: performedById,
          })
        : await debitTenantWallet({
            tenantId: req.params.tenantId,
            amount,
            description: reason,
            category: 'adjustment',
            performedBy: performedById,
          });

    const tenant = await Tenant.findById(req.params.tenantId);
    if (tenant) await invalidateTenantCache(tenant);

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'BILLING',
      action: 'HQ_WALLET_ADJUSTED',
      summary: `HQ ${type}ed ₹${amount} on tenant ${tenant?.slug || req.params.tenantId}: "${reason}" (${req.hqOwner?.email}).`,
      tenantId: req.params.tenantId,
      tenantSlug: tenant?.slug,
      req,
      details: { type, amount, balanceBefore: op.balanceBefore, balanceAfter: op.balanceAfter, reason },
    });

    return res.status(200).json({
      success: true,
      balanceBefore: op.balanceBefore,
      balanceAfter: op.balanceAfter,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Wallet adjustment failed.' });
  }
});

/**
 * POST /api/hq/workspaces/:tenantId/invite
 * Issues a single-use team invite link for any tenant from HQ.
 */
router.post('/workspaces/:tenantId/invite', requireHqAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.tenantId)) {
      return res.status(400).json({ error: 'Invalid tenant ID.' });
    }
    const tenant = await Tenant.findById(req.params.tenantId).select('_id slug vertical name').lean();
    if (!tenant) return res.status(404).json({ error: 'Workspace not found.' });

    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const roleRaw = String(req.body?.role || 'owner').trim();
    const allowedRoles = ['owner', 'super_admin', 'manager', 'agent', 'viewer'];
    const role = (allowedRoles.includes(roleRaw) ? roleRaw : 'owner') as any;
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Valid invitee email is required.' });
    }

    const { rawToken } = await createOrReplacePendingInvite({
      tenantId: tenant._id,
      email,
      role,
      name: name || undefined,
      expiresInHours: 72,
    });

    const inviteUrl = `${buildInviteBaseUrlForVertical(tenant.vertical)}/accept-invite?token=${encodeURIComponent(rawToken)}`;

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'AUTH',
      action: 'HQ_INVITE_ISSUED',
      summary: `HQ issued ${role} invite for ${email} on "${tenant.slug}" by ${req.hqOwner?.email}.`,
      tenantId: tenant._id,
      tenantSlug: tenant.slug,
      req,
    });

    return res.status(201).json({ success: true, inviteUrl, expiresInHours: 72 });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to create invite.' });
  }
});

/**
 * GET /api/hq/ops/overview
 * Live infrastructure, database, Redis, queue backlog, and dead-letter telemetry.
 */
router.get('/ops/overview', requireHqAuth, async (_req: Request, res: Response) => {
  try {
    const mem = process.memoryUsage();
    const [dlqPending, dlqUnresolvable, dlqReplayed, queuePending, queueProcessing, queueFailed] =
      await Promise.all([
        WebhookDeadLetter.countDocuments({ status: 'pending_replay' }),
        WebhookDeadLetter.countDocuments({ status: 'unresolvable' }),
        WebhookDeadLetter.countDocuments({ status: 'replayed' }),
        ScheduledMessage.countDocuments({ status: 'pending' }).setOptions({ controlPlaneBypass: true }),
        ScheduledMessage.countDocuments({ status: 'processing' }).setOptions({ controlPlaneBypass: true }),
        ScheduledMessage.countDocuments({ status: 'failed' }).setOptions({ controlPlaneBypass: true }),
      ]);

    return res.status(200).json({
      runtime: {
        nodeVersion: process.version,
        environment: process.env.NODE_ENV || 'development',
        uptimeSeconds: Math.round(process.uptime()),
        rssMb: Math.round(mem.rss / (1024 * 1024)),
        heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
        heapTotalMb: Math.round(mem.heapTotal / (1024 * 1024)),
        mongoConnected: mongoose.connection.readyState === 1,
        redisAvailable: isRedisAvailable(),
        bullmqEnabled: isBullMqEnabled(),
      },
      deadletters: {
        pending: dlqPending,
        unresolvable: dlqUnresolvable,
        replayed: dlqReplayed,
      },
      queues: {
        pending: queuePending,
        processing: queueProcessing,
        failed: queueFailed,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load ops telemetry.' });
  }
});

/**
 * GET /api/hq/ops/deadletters
 * Lists webhook dead-letter records across tenants for inspection & replay.
 */
router.get('/ops/deadletters', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const limit = Math.min(Math.max(1, Number(req.query.limit || 40)), 100);
    const query: Record<string, any> = {};
    if (status && ['pending_replay', 'processing', 'replayed', 'unresolvable'].includes(status)) {
      query.status = status;
    }

    const records = await WebhookDeadLetter.find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    const sanitized = records.map((r: any) => ({
      _id: String(r._id),
      tenantId: r.tenantId ? String(r.tenantId) : null,
      source: r.source || 'meta_whatsapp',
      incomingPhoneNumberId: r.incomingPhoneNumberId || '',
      status: r.status,
      errorMessage: r.errorMessage,
      retryCount: Number(r.retryCount || 0),
      maxRetries: Number(r.maxRetries || 3),
      createdAt: r.createdAt,
      lastRetryAt: r.lastRetryAt || null,
      resolvedAt: r.resolvedAt || null,
      payloadPreview: JSON.stringify(r.rawPayload || {}).slice(0, 600),
    }));

    return res.status(200).json({ records: sanitized });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load webhook dead letters.' });
  }
});

/**
 * POST /api/hq/ops/deadletters/replay-all-pending
 */
router.post('/ops/deadletters/replay-all-pending', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const pending = await WebhookDeadLetter.find({ status: 'pending_replay' })
      .sort({ createdAt: 1 })
      .limit(25)
      .select('_id')
      .lean();

    let replayedCount = 0;
    let failedCount = 0;
    for (const item of pending) {
      try {
        await replayDeadLetter(String(item._id));
        replayedCount += 1;
      } catch {
        failedCount += 1;
      }
    }

    systemLogService.logMajorEvent({
      level: failedCount > 0 ? 'WARN' : 'INFO',
      category: 'WEBHOOK',
      action: 'HQ_DLQ_BATCH_REPLAYED',
      summary: `HQ batch replayed pending dead letters (${replayedCount} succeeded, ${failedCount} failed) by ${req.hqOwner?.email}.`,
      req,
    });

    return res.status(200).json({ success: true, totalAttempted: pending.length, replayedCount, failedCount });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Batch DLQ replay failed.' });
  }
});

/**
 * POST /api/hq/ops/deadletters/:id/replay
 */
router.post('/ops/deadletters/:id/replay', requireHqAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid dead-letter ID.' });
    }
    const result = await replayDeadLetter(req.params.id);
    systemLogService.logMajorEvent({
      level: 'WARN',
      category: 'WEBHOOK',
      action: 'HQ_DLQ_REPLAYED',
      summary: `HQ manually replayed dead-letter ${req.params.id} (${req.hqOwner?.email}).`,
      req,
      details: { deadLetterId: req.params.id, result },
    });
    return res.status(200).json({ success: true, result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to replay dead-letter payload.' });
  }
});

/**
 * GET /api/hq/ops/queues
 * Lists pending / processing / failed ScheduledMessage backlog items.
 */
router.get('/ops/queues', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const query: Record<string, any> =
      status && ['pending', 'processing', 'failed', 'sent', 'cancelled'].includes(status)
        ? { status }
        : { status: { $in: ['pending', 'processing', 'failed'] } };

    const jobs = await ScheduledMessage.find(query)
      .setOptions({ controlPlaneBypass: true })
      .sort({ scheduledAt: -1 })
      .limit(50)
      .select('tenantId jobType recipientPhone recipientBsuid channelPhoneNumberId status attempts lastError scheduledAt executedAt createdAt')
      .lean();

    return res.status(200).json({ jobs });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load scheduled queue.' });
  }
});

/**
 * POST /api/hq/ops/queues/:id/action
 * Retry or cancel a stuck/failed ScheduledMessage job.
 */
router.post('/ops/queues/:id/action', requireHqAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid queue job ID.' });
    }
    const action = req.body?.action === 'cancel' ? 'cancel' : 'retry';
    const job = await ScheduledMessage.findById(req.params.id).setOptions({ controlPlaneBypass: true });
    if (!job) return res.status(404).json({ error: 'Queue job not found.' });

    if (action === 'cancel') {
      job.status = 'cancelled';
      job.executedAt = new Date();
      await job.save();
    } else {
      job.status = 'pending';
      job.scheduledAt = new Date();
      job.lastError = undefined;
      await job.save();
      await processSingleScheduledMessageById(job._id.toString()).catch(() => {});
    }

    return res.status(200).json({ success: true, action, jobId: job._id.toString() });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to execute queue action.' });
  }
});

/**
 * POST /api/hq/ops/run-job
 * Runs operational maintenance sweeps manually with Redis lock protection.
 */
router.post('/ops/run-job', requireHqAuth, async (req: Request, res: Response) => {
  const job = String(req.body?.job || '').trim();
  const validJobs = new Set([
    'dispatch_sweep',
    'sync_templates',
    'cogs_rollup',
    'flush_report_cache',
    'flush_platform_cache',
  ]);
  if (!validJobs.has(job)) {
    return res.status(400).json({ error: 'Invalid operational job name.' });
  }

  const lockKey = `hq:manual-job:${job}`;
  const lockToken = await acquireLock(lockKey, 45);
  if (!lockToken) {
    return res.status(409).json({ error: `Job "${job}" is already running.` });
  }

  try {
    let summary: Record<string, any> = {};
    if (job === 'dispatch_sweep') {
      const [salonRes, dentalRes, slaRes] = await Promise.all([
        runSalonSweeps().catch((e: any) => ({ error: e?.message || 'failed' })),
        runDentalClinicSweeps().catch((e: any) => ({ error: e?.message || 'failed' })),
        runSlaBreachScan().catch((e: any) => ({ error: e?.message || 'failed' })),
      ]);
      summary = { salonRes, dentalRes, slaRes };
    } else if (job === 'sync_templates') {
      await syncAllTenantsTemplates();
      summary = { syncedAllTenants: true };
    } else if (job === 'cogs_rollup') {
      summary = await runDailyCogsRollup(toUtcDateKey(new Date()));
    } else if (job === 'flush_report_cache') {
      invalidateSalonReportCache();
      summary = { flushedReportCache: true };
    } else if (job === 'flush_platform_cache') {
      invalidatePlatformRuntimeConfigCache();
      invalidatePlatformTenantContextCache();
      summary = { flushedPlatformCache: true };
    }

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'SYSTEM',
      action: 'HQ_MANUAL_JOB_RUN',
      summary: `HQ executed manual ops job "${job}" (${req.hqOwner?.email}).`,
      req,
      details: summary,
    });

    return res.status(200).json({ success: true, job, summary, ranAt: new Date().toISOString() });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || `Failed to run "${job}".` });
  } finally {
    await releaseLock(lockKey, lockToken).catch(() => {});
  }
});

/**
 * Helper: strictly masks any personal identifier before storing/returning in HQ compliance logs
 * so HQ operators see verifiable audit trails without raw customer PII exposure.
 */
function maskComplianceIdentifier(
  type: 'email' | 'phone' | 'meta_user_id' | 'tenant_slug',
  raw: string,
  hashHex: string
): string {
  const clean = raw.trim();
  if (type === 'email') {
    const [local = '', domain = ''] = clean.split('@');
    if (local && domain) {
      const prefix = local.slice(0, Math.min(2, local.length));
      return `${prefix}***@${domain}`;
    }
  }
  if (type === 'phone') {
    const digits = clean.replace(/\D/g, '');
    if (digits.length >= 4) {
      return `***${digits.slice(-4)}`;
    }
  }
  if (type === 'tenant_slug') {
    return `Workspace: ${clean.toLowerCase()}`;
  }
  return `Meta ID sha256:${hashHex.slice(0, 6)}…${hashHex.slice(-4)}`;
}

function formatMaskedDeletionRow(doc: any) {
  const hubBase = (process.env.PUBLIC_HUB_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://tharo.tech')
    .trim()
    .replace(/\/+$/, '');
  const hashStr = String(doc.metaUserIdHash || '');
  const maskedHash =
    hashStr.length >= 10
      ? `sha256:${hashStr.slice(0, 6)}…${hashStr.slice(-4)}`
      : hashStr
      ? `sha256:${hashStr}`
      : '—';

  return {
    _id: String(doc._id),
    confirmationCode: String(doc.confirmationCode || ''),
    source: doc.source || 'meta_callback',
    maskedSubject: doc.maskedSubject || maskedHash,
    maskedHash,
    appId: doc.appId || null,
    status: doc.status || 'completed',
    customerRecordsRedacted: Number(doc.summary?.customerRecordsRedacted || 0),
    note: doc.note || '',
    processedBy: doc.processedBy || null,
    requestedAt: doc.requestedAt || doc.createdAt,
    completedAt: doc.completedAt || null,
    statusPortalUrl: `${hubBase}/data-deletion?code=${encodeURIComponent(String(doc.confirmationCode || ''))}`,
  };
}

/**
 * GET /api/hq/data-deletion-requests
 * Lists anonymized / masked Meta Callback & Manual DPDP Data Deletion audit requests.
 */
router.get('/data-deletion-requests', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const statusFilter = String(req.query.status || 'all').trim().toLowerCase();
    const search = String(req.query.search || '').trim();
    const query: Record<string, any> = {};

    if (['pending', 'completed', 'failed'].includes(statusFilter)) {
      query.status = statusFilter;
    }
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { confirmationCode: { $regex: escaped, $options: 'i' } },
        { maskedSubject: { $regex: escaped, $options: 'i' } },
        { source: { $regex: escaped, $options: 'i' } },
        { note: { $regex: escaped, $options: 'i' } },
      ];
    }

    const [rows, allForStats] = await Promise.all([
      MetaDataDeletionRequest.find(query)
        .sort({ requestedAt: -1, createdAt: -1 })
        .limit(100)
        .lean(),
      MetaDataDeletionRequest.find({})
        .select('status summary.customerRecordsRedacted')
        .lean(),
    ]);

    let completed = 0;
    let pending = 0;
    let failed = 0;
    let totalRecordsRedacted = 0;
    for (const r of allForStats as any[]) {
      if (r.status === 'completed') completed += 1;
      else if (r.status === 'pending') pending += 1;
      else if (r.status === 'failed') failed += 1;
      totalRecordsRedacted += Number(r.summary?.customerRecordsRedacted || 0);
    }

    return res.status(200).json({
      requests: rows.map(formatMaskedDeletionRow),
      summary: {
        total: allForStats.length,
        completed,
        pending,
        failed,
        totalRecordsRedacted,
      },
      metaCallbackConfigured: Boolean((process.env.META_APP_SECRET || '').trim()),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load data deletion requests.' });
  }
});

const HqManualDeletionSchema = z.object({
  identifierType: z.enum(['email', 'phone', 'meta_user_id', 'tenant_slug']),
  identifier: z.string().trim().min(3).max(160),
  note: z.string().trim().max(300).optional(),
  executeNow: z.boolean().default(true),
  deactivateUserAccount: z.boolean().default(false),
});

/**
 * POST /api/hq/data-deletion-requests
 * Executes or logs a verified DPDP / Meta user data deletion request directly from HQ,
 * redacting matching Customer PII (strictly masked in audit logs) and issuing a public
 * `tharo_del_...` confirmation link verifiable on `https://tharo.tech/data-deletion`.
 */
router.post('/data-deletion-requests', requireHqAuth, async (req: Request, res: Response) => {
  const parsed = HqManualDeletionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid identifierType and identifier (min 3 chars) are required.' });
  }

  const { identifierType, identifier, note, executeNow, deactivateUserAccount } = parsed.data;
  const normalizedRaw =
    identifierType === 'email' || identifierType === 'tenant_slug'
      ? identifier.toLowerCase()
      : identifier;
  const hashHex = crypto.createHash('sha256').update(`${identifierType}:${normalizedRaw}`).digest('hex');
  const maskedSubject = maskComplianceIdentifier(identifierType, normalizedRaw, hashHex);
  const confirmationCode = `tharo_del_${crypto.randomBytes(8).toString('hex')}`;

  try {
    let redactedCount = 0;

    if (executeNow) {
      let customerFilter: Record<string, any> | null = null;
      if (identifierType === 'email') {
        customerFilter = { email: { $regex: `^${normalizedRaw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } };
      } else if (identifierType === 'phone') {
        const digits = normalizedRaw.replace(/\D/g, '');
        const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
        if (last10.length >= 7) {
          customerFilter = { phone: { $regex: `${last10.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$` } };
        }
      } else if (identifierType === 'meta_user_id') {
        customerFilter = { $or: [{ instagramScopedId: normalizedRaw }, { bsuid: normalizedRaw }] };
      } else if (identifierType === 'tenant_slug') {
        const targetTenant = await Tenant.findOne({ slug: normalizedRaw }).select('_id').lean();
        if (!targetTenant) {
          return res.status(404).json({ error: `Workspace "${normalizedRaw}" not found.` });
        }
        customerFilter = { tenantId: targetTenant._id };
      }

      if (customerFilter) {
        const redactionRes = await Customer.updateMany(
          customerFilter,
          {
            $set: {
              name: 'Deleted User',
              whatsappName: 'Deleted User',
              isDeleted: true,
            },
            $unset: {
              instagramScopedId: 1,
              bsuid: 1,
              email: 1,
              notes: 1,
            },
          },
          { controlPlaneBypass: true } as any
        );
        redactedCount = redactionRes.modifiedCount || 0;
      }

      if (deactivateUserAccount && identifierType === 'email') {
        const targetUser = await User.findOne({ email: normalizedRaw }).select('_id role').lean();
        if (targetUser && targetUser.role !== 'SUPER_ADMIN') {
          await Promise.all([
            User.updateOne(
              { _id: targetUser._id },
              {
                $set: {
                  isActive: false,
                  name: 'Deleted Account',
                  primaryMobile: '',
                },
              }
            ),
            UserSession.updateMany(
              { userId: targetUser._id, revokedAt: { $exists: false } },
              { $set: { revokedAt: new Date(), revokedReason: 'hq_data_deletion' } }
            ),
          ]);
          invalidateAuthStatusCache({ userId: String(targetUser._id) });
        }
      }
    }

    const now = new Date();
    const doc = await MetaDataDeletionRequest.create({
      confirmationCode,
      metaUserIdHash: hashHex,
      source: 'manual_hq',
      maskedSubject,
      note: note || undefined,
      processedBy: req.hqOwner?.email || 'hq-owner',
      appId: process.env.META_APP_ID || undefined,
      status: executeNow ? 'completed' : 'pending',
      summary: {
        customerRecordsRedacted: redactedCount,
      },
      requestedAt: now,
      ...(executeNow ? { completedAt: now } : {}),
    });

    systemLogService.logMajorEvent({
      level: 'SECURITY',
      category: 'AUTH',
      action: 'HQ_DATA_DELETION_PROCESSED',
      summary: `HQ ${executeNow ? 'executed' : 'logged'} data deletion request ${confirmationCode} (${maskedSubject}, redacted=${redactedCount}).`,
      req,
      details: {
        confirmationCode,
        source: 'manual_hq',
        maskedSubject,
        redactedCount,
        executeNow,
      },
    });

    return res.status(201).json({
      success: true,
      request: formatMaskedDeletionRow(doc),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to process data deletion request.' });
  }
});

/**
 * PATCH /api/hq/data-deletion-requests/:id
 * Updates status or audit note on a compliance deletion request.
 */
router.patch('/data-deletion-requests/:id', requireHqAuth, async (req: Request, res: Response) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid deletion request ID.' });
  }
  const status = req.body?.status;
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : undefined;
  const patch: Record<string, any> = {
    processedBy: req.hqOwner?.email || 'hq-owner',
  };
  if (typeof status === 'string' && ['pending', 'completed', 'failed'].includes(status)) {
    patch.status = status;
    if (status === 'completed') patch.completedAt = new Date();
  }
  if (note !== undefined) patch.note = note;

  try {
    const updated = await MetaDataDeletionRequest.findByIdAndUpdate(
      req.params.id,
      { $set: patch },
      { new: true }
    ).lean();
    if (!updated) return res.status(404).json({ error: 'Deletion request not found.' });
    return res.status(200).json({
      success: true,
      request: formatMaskedDeletionRow(updated),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update deletion request.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// HQ LIVE BILLING, CASHFREE PAYMENTS & WALLET LEDGER (Phase 3)
// Financial oversight strictly without customer operational PII / chat content.
// ─────────────────────────────────────────────────────────────────────────────

function maskEmailForHq(email?: string | null): string {
  const clean = String(email || '').trim().toLowerCase();
  const [local, domain] = clean.split('@');
  if (!local || !domain) return '';
  if (local.length <= 2) return `${local[0] || '*'}*@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

/**
 * GET /api/hq/billing/overview
 * Executive Cashfree collections, subscription vs top-up split, Pipo credit liability,
 * Gemini 3.1 Flash-Lite + STT cost (30d), and live Cashfree environment badge.
 */
router.get('/billing/overview', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const now = new Date();
    const days = Math.min(365, Math.max(1, Number(req.query.days || 30) || 30));
    const windowStart = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

    const cashfreeAppId = Boolean(String(process.env.CASHFREE_APP_ID || '').trim());
    const cashfreeSecret = Boolean(String(process.env.CASHFREE_SECRET_KEY || '').trim());
    const cashfreeEnv = process.env.CASHFREE_ENV === 'production' ? 'production' : 'sandbox';

    const [
      orderTotalsAll,
      orderTotalsWindow,
      pendingFailedCounts,
      walletStats,
      aiCostAgg,
      tenants,
    ] = await Promise.all([
      SaasCheckoutOrder.aggregate([
        { $match: { status: 'paid' } },
        {
          $group: {
            _id: '$orderType',
            totalInr: { $sum: { $ifNull: ['$amountInr', 0] } },
            count: { $sum: 1 },
          },
        },
      ]),
      SaasCheckoutOrder.aggregate([
        { $match: { status: 'paid', paidAt: { $gte: windowStart } } },
        {
          $group: {
            _id: '$orderType',
            totalInr: { $sum: { $ifNull: ['$amountInr', 0] } },
            count: { $sum: 1 },
          },
        },
      ]),
      SaasCheckoutOrder.aggregate([
        { $match: { status: { $in: ['pending', 'failed'] } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      WalletTransaction.aggregate([
        {
          $match: {
            createdAt: { $gte: windowStart },
            type: 'credit',
            category: {
              $in: ['pipo_credit_pack', 'calling_credit_pack', 'calling_did_rental', 'manual_recharge', 'auto_recharge'],
            },
          },
        },
        {
          $group: {
            _id: '$category',
            totalInr: {
              $sum: {
                $cond: [
                  { $in: ['$category', ['pipo_credit_pack', 'calling_credit_pack', 'calling_did_rental']] },
                  { $ifNull: ['$packPriceInr', 0] },
                  { $ifNull: ['$amount', 0] },
                ],
              },
            },
            count: { $sum: 1 },
          },
        },
      ]),
      AiUsageLog.aggregate([
        { $match: { createdAt: { $gte: windowStart } } },
        {
          $group: {
            _id: null,
            costInr: { $sum: { $ifNull: ['$estimatedCostInr', 0] } },
            requests: { $sum: 1 },
            tokens: { $sum: { $ifNull: ['$totalTokens', 0] } },
          },
        },
      ]),
      Tenant.find({})
        .select('name slug vertical planTier billingStatus active wallet pipoCredits callingCredits')
        .lean(),
    ]);

    const sumOrders = (rows: any[], types?: string[]) =>
      rows.reduce((sum, r) => {
        if (types && !types.includes(String(r._id))) return sum;
        return sum + Number(r.totalInr || 0);
      }, 0);

    const subTypes = ['new_workspace', 'plan_upgrade'];
    const addonTypes = ['pipo_credit_pack', 'calling_credit_pack', 'india_did_activation', 'meta_wallet_recharge'];

    const statusCountMap: Record<string, number> = { pending: 0, failed: 0 };
    for (const r of pendingFailedCounts as any[]) {
      statusCountMap[String(r._id)] = Number(r.count || 0);
    }

    let totalPipoUnallocatedCredits = 0;
    let totalPipoBranchCredits = 0;
    let totalCallingCredits = 0;
    let totalInrWalletLiability = 0;

    const workspaceBalances = (tenants as any[]).map((t) => {
      const unalloc =
        Math.max(0, Number(t.pipoCredits?.monthlyRemaining || 0)) +
        Math.max(0, Number(t.pipoCredits?.topUpBalance || 0));
      const branchSum = Array.isArray(t.pipoCredits?.branchAllocations)
        ? t.pipoCredits.branchAllocations.reduce(
            (s: number, b: any) => s + Math.max(0, Number(b?.balance || 0)),
            0
          )
        : 0;
      const callBal =
        Math.max(0, Number(t.callingCredits?.monthlyRemaining || 0)) +
        Math.max(0, Number(t.callingCredits?.topUpBalance || 0));
      const inrBal = Number(t.wallet?.balance || 0);

      totalPipoUnallocatedCredits += unalloc;
      totalPipoBranchCredits += branchSum;
      totalCallingCredits += callBal;
      totalInrWalletLiability += inrBal;

      return {
        tenantId: String(t._id),
        name: t.name,
        slug: t.slug,
        vertical: t.vertical || 'general',
        planTier: t.planTier || 'basic',
        billingStatus: t.billingStatus || 'active',
        active: t.active !== false,
        inrWalletBalance: Number(inrBal.toFixed(2)),
        pipoUnallocatedCredits: unalloc,
        pipoBranchAllocatedCredits: branchSum,
        pipoTotalCredits: unalloc + branchSum,
        pipoUsedThisCycle: Number(t.pipoCredits?.usedThisCycle || 0),
        callingCredits: callBal,
        didActive: Boolean(t.callingCredits?.didActive),
      };
    });

    const aiSummary = (aiCostAgg as any[])[0] || { costInr: 0, requests: 0, tokens: 0 };
    const walletPackTopupInr = (walletStats as any[]).reduce(
      (sum, r) => sum + Number(r.totalInr || 0),
      0
    );

    return res.status(200).json({
      success: true,
      daysWindow: days,
      cashfree: {
        environment: cashfreeEnv,
        configured: cashfreeAppId && cashfreeSecret,
      },
      gemini: {
        model: process.env.WEDDING_PIPO_MODEL || 'gemini-3.1-flash-lite',
        configured: Boolean(String(process.env.GEMINI_API_KEY || '').trim()),
        costInrWindow: Number((aiSummary.costInr || 0).toFixed(2)),
        requestsWindow: Number(aiSummary.requests || 0),
        tokensWindow: Number(aiSummary.tokens || 0),
      },
      revenue: {
        allTimeTotalInr: Number(sumOrders(orderTotalsAll as any[]).toFixed(2)),
        windowTotalInr: Number(sumOrders(orderTotalsWindow as any[]).toFixed(2)),
        windowSubscriptionsInr: Number(sumOrders(orderTotalsWindow as any[], subTypes).toFixed(2)),
        windowAddonsInr: Number(sumOrders(orderTotalsWindow as any[], addonTypes).toFixed(2)),
        windowWalletCreditsInr: Number(walletPackTopupInr.toFixed(2)),
        pendingOrdersCount: statusCountMap.pending || 0,
        failedOrdersCount: statusCountMap.failed || 0,
      },
      liabilities: {
        totalPipoUnallocatedCredits,
        totalPipoBranchCredits,
        totalPipoCredits: totalPipoUnallocatedCredits + totalPipoBranchCredits,
        totalCallingCredits,
        totalInrWalletLiability: Number(totalInrWalletLiability.toFixed(2)),
      },
      workspaceBalances: workspaceBalances.sort(
        (a, b) => b.pipoTotalCredits + b.inrWalletBalance - (a.pipoTotalCredits + a.inrWalletBalance)
      ),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load billing overview.' });
  }
});

/**
 * GET /api/hq/billing/orders
 * Paginated Cashfree checkout orders across all workspaces (`SaasCheckoutOrder`).
 */
router.get('/billing/orders', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1) || 1);
    const limit = Math.min(100, Math.max(10, Number(req.query.limit || 40) || 40));
    const status = String(req.query.status || '').trim();
    const orderType = String(req.query.orderType || '').trim();
    const tenantId = String(req.query.tenantId || '').trim();
    const search = String(req.query.search || '').trim();

    const filter: Record<string, any> = {};
    if (['pending', 'paid', 'failed'].includes(status)) filter.status = status;
    if (
      [
        'new_workspace',
        'plan_upgrade',
        'pipo_credit_pack',
        'calling_credit_pack',
        'india_did_activation',
        'meta_wallet_recharge',
      ].includes(orderType)
    ) {
      filter.orderType = orderType;
    }
    if (tenantId && mongoose.Types.ObjectId.isValid(tenantId)) {
      const oid = new mongoose.Types.ObjectId(tenantId);
      filter.$or = [{ tenantId: oid }, { targetTenantId: oid }];
    }
    if (search) {
      const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$and = [
        ...(filter.$and || []),
        { $or: [{ orderId: rx }, { cfPaymentId: rx }, { workspaceName: rx }, { packId: rx }, { couponCode: rx }] },
      ];
    }

    const [orders, total] = await Promise.all([
      SaasCheckoutOrder.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('userId', 'name email')
        .populate('tenantId', 'name slug vertical')
        .populate('targetTenantId', 'name slug vertical')
        .lean(),
      SaasCheckoutOrder.countDocuments(filter),
    ]);

    const rows = (orders as any[]).map((o) => {
      const ws = o.targetTenantId || o.tenantId;
      return {
        _id: String(o._id),
        orderId: o.orderId,
        orderType: o.orderType || 'new_workspace',
        provider: o.provider || 'cashfree',
        workspaceName: ws?.name || o.workspaceName || 'New Workspace',
        workspaceSlug: ws?.slug || null,
        tenantId: ws?._id ? String(ws._id) : null,
        vertical: ws?.vertical || o.vertical,
        planTier: o.planTier,
        packId: o.packId || null,
        credits: o.credits || null,
        amountInr: Number(o.amountInr || 0),
        originalAmountInr: Number(o.originalAmountInr ?? o.amountInr ?? 0),
        discountInr: Number(o.discountInr || 0),
        couponCode: o.couponCode || null,
        currency: o.currency || 'INR',
        status: o.status,
        paymentStatus: o.paymentStatus || null,
        cfOrderId: o.cfOrderId || null,
        cfPaymentId: o.cfPaymentId || null,
        ownerName: o.userId?.name || 'Customer',
        ownerEmailMasked: maskEmailForHq(o.userId?.email),
        paidAt: o.paidAt || null,
        fulfilledAt: o.fulfilledAt || null,
        fulfillmentError: o.fulfillmentError || null,
        createdAt: o.createdAt,
      };
    });

    return res.status(200).json({
      success: true,
      page,
      limit,
      total,
      orders: rows,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load billing orders.' });
  }
});

/**
 * GET /api/hq/billing/transactions
 * Paginated immutable `WalletTransaction` credit/debit ledger across all workspaces.
 */
router.get('/billing/transactions', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1) || 1);
    const limit = Math.min(100, Math.max(10, Number(req.query.limit || 50) || 50));
    const walletScope = String(req.query.walletScope || '').trim();
    const type = String(req.query.type || '').trim();
    const tenantId = String(req.query.tenantId || '').trim();
    const category = String(req.query.category || '').trim();

    const filter: Record<string, any> = {};
    if (['inr', 'pipo_credits', 'calling_credits'].includes(walletScope)) {
      filter.walletScope = walletScope;
    }
    if (['credit', 'debit'].includes(type)) filter.type = type;
    if (category && category !== 'all') filter.category = category;
    if (tenantId && mongoose.Types.ObjectId.isValid(tenantId)) {
      filter.tenantId = new mongoose.Types.ObjectId(tenantId);
    }

    const [txs, total] = await Promise.all([
      WalletTransaction.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('tenantId', 'name slug vertical')
        .populate('performedBy', 'name email')
        .lean(),
      WalletTransaction.countDocuments(filter),
    ]);

    const rows = (txs as any[]).map((tx) => ({
      _id: String(tx._id),
      tenantId: tx.tenantId?._id ? String(tx.tenantId._id) : String(tx.tenantId),
      workspaceName: tx.tenantId?.name || 'Workspace',
      workspaceSlug: tx.tenantId?.slug || null,
      vertical: tx.tenantId?.vertical || 'general',
      walletScope: tx.walletScope || 'inr',
      type: tx.type,
      amount: Number(tx.amount || 0),
      creditsDelta: tx.creditsDelta ?? null,
      packPriceInr: tx.packPriceInr ?? null,
      balanceBefore: Number(tx.balanceBefore || 0),
      balanceAfter: Number(tx.balanceAfter || 0),
      category: tx.category,
      description: tx.description,
      reference: tx.reference || null,
      branchId: tx.branchId || null,
      performedBy: tx.performedBy?.name || (tx.performedBy?.email ? maskEmailForHq(tx.performedBy.email) : 'System'),
      createdAt: tx.createdAt,
    }));

    return res.status(200).json({
      success: true,
      page,
      limit,
      total,
      transactions: rows,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load wallet transactions.' });
  }
});

/**
 * GET /api/hq/workspaces/:tenantId/wallet-ledger
 * Complete single-workspace financial drill-down for HQ owners (zero client chat/CRM PII).
 */
router.get('/workspaces/:tenantId/wallet-ledger', requireHqAuth, async (req: Request, res: Response) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.tenantId)) {
    return res.status(400).json({ error: 'Invalid tenant ID.' });
  }
  try {
    const oid = new mongoose.Types.ObjectId(req.params.tenantId);
    const [tenant, orders, transactions, ai30d] = await Promise.all([
      Tenant.findById(oid)
        .select('name slug vertical planTier billingStatus subscriptionStatus wallet pipoCredits callingCredits metaBilling')
        .lean(),
      SaasCheckoutOrder.find({ $or: [{ tenantId: oid }, { targetTenantId: oid }] })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      WalletTransaction.find({ tenantId: oid })
        .sort({ createdAt: -1 })
        .limit(80)
        .lean(),
      AiUsageLog.aggregate([
        {
          $match: {
            tenantId: oid,
            createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
          },
        },
        {
          $group: {
            _id: null,
            costInr: { $sum: { $ifNull: ['$estimatedCostInr', 0] } },
            requests: { $sum: 1 },
            tokens: { $sum: { $ifNull: ['$totalTokens', 0] } },
          },
        },
      ]),
    ]);

    if (!tenant) return res.status(404).json({ error: 'Workspace not found.' });
    const t: any = tenant;
    const unalloc =
      Math.max(0, Number(t.pipoCredits?.monthlyRemaining || 0)) +
      Math.max(0, Number(t.pipoCredits?.topUpBalance || 0));
    const branchAllocations = Array.isArray(t.pipoCredits?.branchAllocations)
      ? t.pipoCredits.branchAllocations
      : [];
    const branchSum = branchAllocations.reduce(
      (s: number, b: any) => s + Math.max(0, Number(b?.balance || 0)),
      0
    );

    return res.status(200).json({
      success: true,
      workspace: {
        tenantId: String(t._id),
        name: t.name,
        slug: t.slug,
        vertical: t.vertical,
        planTier: t.planTier,
        billingStatus: t.billingStatus,
        subscriptionStatus: t.subscriptionStatus,
        inrWalletBalance: Number(t.wallet?.balance || 0),
        pipoCredits: {
          planTierKey: t.pipoCredits?.planTierKey || null,
          monthlyQuota: Number(t.pipoCredits?.monthlyQuota || 0),
          monthlyRemaining: Number(t.pipoCredits?.monthlyRemaining || 0),
          topUpBalance: Number(t.pipoCredits?.topUpBalance || 0),
          unallocatedPool: unalloc,
          branchAllocatedTotal: branchSum,
          totalAvailable: unalloc + branchSum,
          usedThisCycle: Number(t.pipoCredits?.usedThisCycle || 0),
          branchAllocations,
        },
        callingCredits: {
          didActive: Boolean(t.callingCredits?.didActive),
          monthlyRemaining: Number(t.callingCredits?.monthlyRemaining || 0),
          topUpBalance: Number(t.callingCredits?.topUpBalance || 0),
        },
        aiCost30d: (ai30d as any[])[0] || { costInr: 0, requests: 0, tokens: 0 },
      },
      orders,
      transactions,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load workspace wallet ledger.' });
  }
});

// =============================================================================
// HQ SAAS PROMO COUPONS (CRUD & USAGE TELEMETRY)
// =============================================================================

const HqCouponBaseSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, 'Coupon code must be at least 3 characters.')
    .max(32, 'Coupon code cannot exceed 32 characters.')
    .transform((v) => normalizeCouponCode(v))
    .refine((v) => /^[A-Z0-9_-]{3,32}$/.test(v), {
      message: 'Code may contain only A-Z, 0-9, hyphens, and underscores.',
    }),
  title: z.string().trim().max(120).optional().default(''),
  internalNote: z.string().trim().max(500).optional().default(''),
  discountType: z.enum(['percent', 'flat_inr']),
  discountValue: z.number().min(1).max(500000),
  maxDiscountInr: z.number().min(1).max(500000).nullable().optional(),
  minOrderInr: z.number().min(0).max(500000).nullable().optional(),
  applicableVerticals: z.array(z.string().trim().min(1).max(40)).optional().default(['all']),
  applicablePlans: z.array(z.string().trim().min(1).max(40)).optional().default(['all']),
  applicableOrderTypes: z
    .array(
      z.enum([
        'new_workspace',
        'plan_upgrade',
        'pipo_credit_pack',
        'calling_credit_pack',
        'india_did_activation',
      ])
    )
    .optional()
    .default(['new_workspace', 'plan_upgrade']),
  restrictedEmail: z
    .union([z.string().trim().email('Invalid restricted email address.').toLowerCase(), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v && String(v).trim() ? String(v).trim().toLowerCase() : null)),
  validFrom: z.string().trim().nullable().optional(),
  validUntil: z.string().trim().nullable().optional(),
  maxTotalUses: z.number().int().min(1).max(1000000).nullable().optional(),
  maxUsesPerUser: z.number().int().min(1).max(1000).optional().default(1),
  allowFreeActivation: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
});

function validateHqCouponBusinessRules(data: {
  discountType: 'percent' | 'flat_inr';
  discountValue: number;
  allowFreeActivation?: boolean;
  restrictedEmail?: string | null;
  maxTotalUses?: number | null;
  validFrom?: Date | null;
  validUntil?: Date | null;
}): string | null {
  if (data.discountType === 'percent' && data.discountValue > 100) {
    return 'Percentage discount cannot exceed 100%.';
  }
  if (data.validFrom && data.validUntil && data.validUntil <= data.validFrom) {
    return 'Expiry date must be later than start date.';
  }
  if (data.allowFreeActivation) {
    const hasEmailLock = Boolean(data.restrictedEmail && data.restrictedEmail.trim().length > 0);
    const hasMaxCap = typeof data.maxTotalUses === 'number' && data.maxTotalUses >= 1;
    if (!hasEmailLock && !hasMaxCap) {
      return 'Free 0-INR activation coupons must specify either a Restricted Email or a Total Max Uses cap.';
    }
  }
  return null;
}

/**
 * GET /api/hq/coupons
 * List SaaS promo coupons and aggregate discount telemetry.
 */
router.get('/coupons', requireHqAuth, async (req: Request, res: Response) => {
  try {
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || 'all').trim();

    const filter: Record<string, any> = {};
    if (status === 'active') filter.isActive = true;
    if (status === 'paused') filter.isActive = false;
    if (search) {
      const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ code: rx }, { title: rx }, { restrictedEmail: rx }, { internalNote: rx }];
    }

    const [coupons, allStats, discountAgg] = await Promise.all([
      SaasCoupon.find(filter).sort({ createdAt: -1 }).lean(),
      SaasCoupon.aggregate([
        {
          $group: {
            _id: null,
            totalCount: { $sum: 1 },
            activeCount: { $sum: { $cond: ['$isActive', 1, 0] } },
            totalRedemptions: { $sum: { $ifNull: ['$usedCount', 0] } },
          },
        },
      ]),
      SaasCheckoutOrder.aggregate([
        { $match: { status: 'paid', discountInr: { $gt: 0 } } },
        {
          $group: {
            _id: null,
            totalDiscountInr: { $sum: '$discountInr' },
            discountedOrders: { $sum: 1 },
          },
        },
      ]),
    ]);

    const couponSummary = (allStats as any[])[0] || {
      totalCount: 0,
      activeCount: 0,
      totalRedemptions: 0,
    };
    const discountSummary = (discountAgg as any[])[0] || {
      totalDiscountInr: 0,
      discountedOrders: 0,
    };

    return res.status(200).json({
      success: true,
      summary: {
        totalCount: Number(couponSummary.totalCount || 0),
        activeCount: Number(couponSummary.activeCount || 0),
        totalRedemptions: Number(couponSummary.totalRedemptions || 0),
        totalDiscountInr: Number(discountSummary.totalDiscountInr || 0),
        discountedOrders: Number(discountSummary.discountedOrders || 0),
      },
      coupons,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load HQ coupons.' });
  }
});

/**
 * POST /api/hq/coupons
 * Create a new SaaS promo coupon.
 */
router.post('/coupons', requireHqAuth, async (req: Request, res: Response) => {
  const parse = HqCouponBaseSchema.safeParse(req.body || {});
  if (!parse.success) {
    return res.status(400).json({
      error: 'Invalid coupon configuration.',
      details: parse.error.flatten().fieldErrors,
    });
  }

  try {
    const validFrom = parse.data.validFrom ? new Date(parse.data.validFrom) : null;
    const validUntil = parse.data.validUntil ? new Date(parse.data.validUntil) : null;
    if (validFrom && Number.isNaN(validFrom.getTime())) {
      return res.status(400).json({ error: 'Invalid validFrom date.' });
    }
    if (validUntil && Number.isNaN(validUntil.getTime())) {
      return res.status(400).json({ error: 'Invalid validUntil date.' });
    }

    const ruleError = validateHqCouponBusinessRules({
      discountType: parse.data.discountType,
      discountValue: parse.data.discountValue,
      allowFreeActivation: parse.data.allowFreeActivation,
      restrictedEmail: parse.data.restrictedEmail,
      maxTotalUses: parse.data.maxTotalUses ?? null,
      validFrom,
      validUntil,
    });
    if (ruleError) {
      return res.status(400).json({ error: ruleError });
    }

    const existing = await SaasCoupon.findOne({ code: parse.data.code }).select('_id').lean();
    if (existing) {
      return res.status(409).json({ error: `Coupon code "${parse.data.code}" already exists.` });
    }

    const actorEmail = req.hqOwner?.email || 'founder@tharo.tech';
    const created = await SaasCoupon.create({
      code: parse.data.code,
      title: parse.data.title,
      internalNote: parse.data.internalNote,
      discountType: parse.data.discountType,
      discountValue: parse.data.discountValue,
      maxDiscountInr:
        parse.data.discountType === 'percent' && parse.data.maxDiscountInr
          ? parse.data.maxDiscountInr
          : null,
      minOrderInr: parse.data.minOrderInr ?? null,
      applicableVerticals:
        parse.data.applicableVerticals.length > 0 ? parse.data.applicableVerticals : ['all'],
      applicablePlans:
        parse.data.applicablePlans.length > 0 ? parse.data.applicablePlans : ['all'],
      applicableOrderTypes:
        parse.data.applicableOrderTypes.length > 0
          ? parse.data.applicableOrderTypes
          : ['new_workspace', 'plan_upgrade'],
      restrictedEmail: parse.data.restrictedEmail ?? null,
      validFrom,
      validUntil,
      maxTotalUses: parse.data.maxTotalUses ?? null,
      maxUsesPerUser: parse.data.maxUsesPerUser,
      allowFreeActivation: parse.data.allowFreeActivation,
      isActive: parse.data.isActive,
      createdByEmail: actorEmail,
      updatedByEmail: actorEmail,
    });

    return res.status(201).json({ success: true, coupon: created });
  } catch (err: any) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'A coupon with this code already exists.' });
    }
    return res.status(500).json({ error: err?.message || 'Failed to create coupon.' });
  }
});

const HqCouponPatchSchema = HqCouponBaseSchema.partial();

/**
 * PATCH /api/hq/coupons/:id
 * Update coupon status, validity, limits, or offer parameters.
 */
router.patch('/coupons/:id', requireHqAuth, async (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid coupon id.' });
  }

  const parse = HqCouponPatchSchema.safeParse(req.body || {});
  if (!parse.success) {
    return res.status(400).json({
      error: 'Invalid coupon update payload.',
      details: parse.error.flatten().fieldErrors,
    });
  }

  try {
    const existing = await SaasCoupon.findById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Coupon not found.' });
    }

    if (parse.data.code && parse.data.code !== existing.code) {
      if (existing.usedCount > 0) {
        return res.status(400).json({
          error: 'Coupon code cannot be renamed after it has already been redeemed.',
        });
      }
      const collision = await SaasCoupon.findOne({ code: parse.data.code, _id: { $ne: existing._id } })
        .select('_id')
        .lean();
      if (collision) {
        return res.status(409).json({ error: `Coupon code "${parse.data.code}" already exists.` });
      }
      existing.code = parse.data.code;
    }

    if (parse.data.title !== undefined) existing.title = parse.data.title;
    if (parse.data.internalNote !== undefined) existing.internalNote = parse.data.internalNote;
    if (parse.data.discountType !== undefined) existing.discountType = parse.data.discountType;
    if (parse.data.discountValue !== undefined) existing.discountValue = parse.data.discountValue;
    if (parse.data.maxDiscountInr !== undefined) {
      existing.maxDiscountInr =
        existing.discountType === 'percent' ? parse.data.maxDiscountInr : null;
    }
    if (parse.data.minOrderInr !== undefined) existing.minOrderInr = parse.data.minOrderInr;
    if (parse.data.applicableVerticals !== undefined) {
      existing.applicableVerticals =
        parse.data.applicableVerticals.length > 0 ? parse.data.applicableVerticals : ['all'];
    }
    if (parse.data.applicablePlans !== undefined) {
      existing.applicablePlans =
        parse.data.applicablePlans.length > 0 ? parse.data.applicablePlans : ['all'];
    }
    if (parse.data.applicableOrderTypes !== undefined) {
      existing.applicableOrderTypes =
        parse.data.applicableOrderTypes.length > 0
          ? parse.data.applicableOrderTypes
          : ['new_workspace', 'plan_upgrade'];
    }
    if (parse.data.restrictedEmail !== undefined) existing.restrictedEmail = parse.data.restrictedEmail;
    if (parse.data.validFrom !== undefined) {
      const d = parse.data.validFrom ? new Date(parse.data.validFrom) : null;
      if (d && Number.isNaN(d.getTime())) return res.status(400).json({ error: 'Invalid validFrom date.' });
      existing.validFrom = d;
    }
    if (parse.data.validUntil !== undefined) {
      const d = parse.data.validUntil ? new Date(parse.data.validUntil) : null;
      if (d && Number.isNaN(d.getTime())) return res.status(400).json({ error: 'Invalid validUntil date.' });
      existing.validUntil = d;
    }
    if (parse.data.maxTotalUses !== undefined) existing.maxTotalUses = parse.data.maxTotalUses;
    if (parse.data.maxUsesPerUser !== undefined) existing.maxUsesPerUser = parse.data.maxUsesPerUser;
    if (parse.data.allowFreeActivation !== undefined) {
      existing.allowFreeActivation = parse.data.allowFreeActivation;
    }
    if (parse.data.isActive !== undefined) existing.isActive = parse.data.isActive;

    const ruleError = validateHqCouponBusinessRules({
      discountType: existing.discountType,
      discountValue: existing.discountValue,
      allowFreeActivation: existing.allowFreeActivation,
      restrictedEmail: existing.restrictedEmail ?? null,
      maxTotalUses: existing.maxTotalUses ?? null,
      validFrom: existing.validFrom ?? null,
      validUntil: existing.validUntil ?? null,
    });
    if (ruleError) {
      return res.status(400).json({ error: ruleError });
    }

    existing.updatedByEmail = req.hqOwner?.email || 'founder@tharo.tech';
    await existing.save();

    return res.status(200).json({ success: true, coupon: existing });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update coupon.' });
  }
});

/**
 * DELETE /api/hq/coupons/:id
 * Hard-delete unused coupons; soft-archive (isActive = false) coupons that already have redemptions.
 */
router.delete('/coupons/:id', requireHqAuth, async (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid coupon id.' });
  }

  try {
    const existing = await SaasCoupon.findById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Coupon not found.' });
    }

    if (existing.usedCount > 0) {
      existing.isActive = false;
      existing.updatedByEmail = req.hqOwner?.email || 'founder@tharo.tech';
      await existing.save();
      return res.status(200).json({
        success: true,
        archived: true,
        message: 'Coupon has past redemptions, so it was paused and archived instead of deleted.',
        coupon: existing,
      });
    }

    await SaasCoupon.deleteOne({ _id: existing._id });
    return res.status(200).json({
      success: true,
      archived: false,
      message: 'Unused coupon deleted.',
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to delete coupon.' });
  }
});

export default router;
