import 'dotenv/config';
import * as Sentry from '@sentry/node';
import express from 'express';
import axios from 'axios';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import multer from 'multer';

// Core Engine Webhook, Queue & Messaging
import { verifyWebhook, verifyMetaSignature, handleIncomingWebhook, processInboundWebhookInboxById } from './core/webhook/webhookRouter';
import omnichannelRouter, { dispatchInstagramReply } from './core/webhook/omnichannelRouter';
import whatsappCallingRouter from './core/messaging/whatsappCallingRouter';
import { handleCronDispatch, processSingleScheduledMessageById, runWeeklyWorkflowScheduler } from './core/queue/dispatchEngine';
import { startBullMqWorkers, stopBullMqWorkers } from './core/queue/bullmqWorkers';
import { closeBullMqQueues, isBullMqEnabled } from './core/queue/bullmqQueues';
import ShortLink from './core/campaign/ShortLink';
import BroadcastCampaign from './core/campaign/BroadcastCampaign';
import ScheduledMessage from './core/queue/ScheduledMessage';
import { isSafeExternalWebhookUrl } from './core/automation/workflowValidator';
import { sendWhatsAppSmartMessage } from './core/messaging/smartInterceptor';
import { uploadWhatsAppMedia, validateLocationPayload } from './core/messaging/mediaAndTypingHelper';
import { canUserViewCustomer, resolvePodUserIds } from './core/messaging/leadRoutingService';
import { uploadDirectBufferToR2 } from './core/media/r2StorageService';
import mediaAccessRouter from './core/media/mediaAccessRouter';
import { handleReviewRedirectProxy } from './connectors/reputation/reviewConnector';
import {
  syncAllTenantsTemplates,
  getTenantApprovedTemplates,
  getTenantTemplatesList,
  getTemplateDetail,
  syncTenantTemplates,
  seedDefaultTemplatesIfEmpty,
  submitTemplateToMeta,
  editTemplateOnMeta,
  fetchMetaTemplateLibrary,
  installLibraryTemplates,
  ensureAndSubmitSalonFixedTemplates,
  scheduleSalonTemplatesAutoSubmissionForConnectedTenants,
  uploadMetaTemplateMediaHandle,
  migrateTemplatesBetweenWabas,
  cloneTemplatesAcrossWabas,
  ensureMetaTemplateWabaIndexMigration,
} from './core/templates/templateSyncService';
import MetaTemplate, { TemplateCategory } from './core/templates/MetaTemplate';
import {
  buildDualFormatTemplate,
  classifyTemplateCategoryIntent
} from './core/templates/templateCategoryClassifier';

// Auth & Security
import authRouter from './core/auth/authRouter';
import { teamRouter, smartMatchInvitesRouter } from './core/auth/invitesRouter';
import saasCheckoutRouter from './core/billing/saasCheckoutRouter';
import websiteLeadRouter from './core/leads/websiteLeadRouter';
import metaLegalRouter from './core/meta/metaLegalRouter';
import { requireAuth, requireRole, requireActiveBilling } from './core/auth/authMiddleware';
import { encryptSecret, resolveChannelAccessToken } from './core/security/secretCrypto';
import { assertSafeOutboundUrlSyntax } from './core/security/safeHttpClient';
import { mergeSalonPolicyHierarchy, sanitizeSalonPolicyPatch, UNIMPLEMENTED_SALON_POLICY_KEYS } from './core/salon/salonPolicy';
import { tenantApiLimiter, leakyBucketPacer, authRefreshLimiter, publicEndpointLimiter } from './core/resilience/rateLimiter';

// Feature Routers
import adminRouter from './core/admin/adminRouter';
import rolesRouter from './core/auth/rolesRouter';
import campaignRouter, { broadcastGroupsRouter } from './core/campaign/campaignRouter';
import customerRouter from './core/messaging/customerRouter';
import groupRouter from './core/messaging/groupRouter';
import flowRouter from './core/messaging/flowRouter';
import channelRouter from './core/messaging/channelRouter';
import User from './core/auth/User';
import { backfillExistingUsersMemberships } from './core/auth/Membership';
import agentRouter from './core/auth/agentRouter';
import analyticsRouter from './core/analytics/analyticsRouter';
import suggestionsRouter from './core/suggestions/suggestionsRouter';
import devRouter from './core/dev/devRouter';
import { developerPortalRouter, publicV1Router } from './core/dev/developerApiRouter';
import { testPipoAiBrain } from './core/ai/aiReplyEngine';
import aiAgentsRouter, { applyAiConfigUpdates, sanitizeAiConfigResponse } from './core/ai/aiAgentsRouter';
import { telephonyRouter, metaAdsRouter, paymentsRouter } from './connectors';
import { getPaymentVaultStatus } from './connectors/payments/paymentsRouter';
import workflowRouter, { customEventsRouter } from './core/automation/workflowRouter';
import { triggerWorkflowsForEvent } from './core/automation/workflowEngine';
import pipoRouter from './core/pipo/pipoRouter';
import dentalRouter from './core/dental/dentalRouter';
import salonRouter from './core/salon/salonRouter';
import { findInvertedHalfDayHoliday, getOrCreateSalonSettings, isPrimarySalonBranchId, normalizeHolidaysInput, normalizeSalonBranchId } from './core/salon/salonHelpers';
import realEstateRouter from './core/real_estate/realEstateRouter';
import siteVisitRouter from './core/pipo/siteVisitRouter';
import realtimeEventRouter, { subscribeTenantEvents, closeRealtimeEventHub } from './core/events/realtimeEventHub';
import { broadcastRealtimeEvent } from './core/events/pusherService';
import ecosystemConnectorsRouter from './connectors/ecosystem/ecosystemConnectorsRouter';
import weddingRouter, { weddingInternalRouter, handleWeddingHealthCheck } from './wedding/routes';
import hqRouter from './core/hq/hqRouter';
import { enforcePlatformRuntimeStatus, getPublicPlatformStatusHandler } from './core/hq/platformStatusMiddleware';
import supportAccessRouter from './core/hq/supportAccessRouter';
import supportTicketRouter from './core/hq/supportTicketRouter';
import { initWeddingConnection, closeWeddingConnection, getWeddingDbHealthStatus } from './wedding/db/weddingConnection';
import getWeddingModelDef from './wedding/models/Wedding';
import { ensureSystemPresetsSeeded } from './wedding/services/demoWeddingSeeder';
import { backfillExistingWeddingAgenciesToCore } from './wedding/services/coreBridgeService';

// Tenant, Adapters & Wallet
import Tenant, { invalidateTenantCache, DemoOsVertical } from './core/tenant/Tenant';
import Snippet from './core/messaging/Snippet';
import Customer from './core/messaging/Customer';
import Message from './core/messaging/Message';
import { adaptersRegistry, getAdapterForVertical } from './adapters';
import WalletTransaction from './core/wallet/WalletTransaction';
import { getAvailableSlots, holdSlot, confirmReservation } from './connectors/calendar/slotReservationEngine';
import { initRedis, acquireLock, releaseLock, disconnectRedis, isRedisAvailable } from './core/resilience/redisClient';

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/whatsapp_kernel';

const sentryDsn = (process.env.SENTRY_DSN || '').trim();
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: process.env.NODE_ENV || 'development',
    tracesSampleRate: 0.1,
  });
}

// ── 1. SECURITY & INFRASTRUCTURE MIDDLEWARE ──────────────────────────────────
app.set('trust proxy', 1); // Essential for rate limiting behind reverse proxies
app.use(helmet({ contentSecurityPolicy: false }));

// CORS: Whitelist explicit ALLOWED_ORIGINS + any valid https://(*.).tharo.tech subdomain
const isProdEnv = process.env.NODE_ENV === 'production';
const THARO_DOMAIN_ORIGIN_REGEX = /^https:\/\/([a-z0-9-]+\.)?tharo\.tech$/i;
const allowedOrigins = new Set([
  ...(process.env.ALLOWED_ORIGINS || (isProdEnv ? '' : 'http://localhost:3000'))
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  ...(!isProdEnv ? ['http://localhost:3000', 'http://weds.localhost:3000', 'http://hq.localhost:3000'] : []),
]);
const weddingCustomDomainCache = new Map<string, { allowed: boolean; expiresAt: number }>();

async function isAllowedWeddingCustomDomainOrigin(origin: string): Promise<boolean> {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'https:') return false;
    const hostname = parsed.hostname.trim().toLowerCase();
    if (!hostname) return false;
    const cached = weddingCustomDomainCache.get(hostname);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.allowed;
    }
    if (mongoose.connection.readyState !== 1) return false;
    const match = await getWeddingModelDef()
      .exists({
        customDomain: hostname,
        isDemo: { $ne: true },
        status: { $ne: 'draft' },
      })
      .catch(() => null);
    const allowed = Boolean(match);
    if (weddingCustomDomainCache.size > 500) {
      weddingCustomDomainCache.clear();
    }
    weddingCustomDomainCache.set(hostname, { allowed, expiresAt: Date.now() + 60_000 });
    return allowed;
  } catch {
    return false;
  }
}

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || !isProdEnv || allowedOrigins.has(origin) || THARO_DOMAIN_ORIGIN_REGEX.test(origin)) {
      callback(null, true);
      return;
    }
    void isAllowedWeddingCustomDomainOrigin(origin)
      .then((allowed) => {
        if (allowed) callback(null, true);
        else callback(new Error(`CORS: Origin "${origin}" not allowed.`));
      })
      .catch(() => callback(new Error(`CORS: Origin "${origin}" not allowed.`)));
  },
  credentials: true
}));

app.use(cookieParser());

// ── 2. RAW BODY CAPTURE FOR CRYPTOGRAPHIC HMAC-SHA256 ───────────────────────
const captureRawBody = (req: any, _res: any, buf: Buffer) => {
  req.rawBody = buf;
};
const metaWebhookJsonParser = express.json({
  verify: captureRawBody,
  limit: '25mb'
});
const standardJsonParser = express.json({
  verify: captureRawBody,
  limit: process.env.JSON_BODY_LIMIT || '1mb'
});
const bulkJsonParser = express.json({
  verify: captureRawBody,
  limit: '5mb'
});
app.use((req, res, next) => {
  if (
    req.path === '/api/webhook' ||
    req.path === '/api/webhooks/whatsapp' ||
    req.path === '/api/wedding/webhooks/whatsapp' ||
    req.path === '/api/wedding/webhooks/cashfree'
  ) {
    return metaWebhookJsonParser(req, res, next);
  }
  if (
    req.path.startsWith('/api/campaigns') ||
    req.path.startsWith('/api/customers') ||
    req.path.startsWith('/api/dental') ||
    req.path.startsWith('/api/real-estate') ||
    req.path.startsWith('/api/salon')
  ) {
    return bulkJsonParser(req, res, next);
  }
  return standardJsonParser(req, res, next);
});
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// ── 3. PRODUCTION RATE LIMITERS ──────────────────────────────────────────────

// Global API limiter: 1500 requests / 15 minutes per IP (disabled in development; skips webhook endpoints which have dedicated limiters)
const isDev = process.env.NODE_ENV !== 'production';
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 100000 : 1500,
  skip: (req) => {
    if (isDev) return true;
    const path = req.originalUrl || req.url || '';
    return (
      path.startsWith('/api/webhook') ||
      path.startsWith('/api/webhooks') ||
      path.startsWith('/api/wedding/webhooks/whatsapp') ||
      path.startsWith('/api/wedding/webhooks/cashfree') ||
      path.startsWith('/api/meta/') ||
      path.startsWith('/api/saas/webhooks') ||
      path.startsWith('/api/payments/cashfree/webhook') ||
      path.startsWith('/api/payments/razorpay/webhook') ||
      path.startsWith('/api/payments/stripe/webhook') ||
      path.startsWith('/api/payments/phonepe/webhook')
    );
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' }
});
app.use('/api/', globalLimiter);

// Auth login limiter: Brute-force protection (5 failed attempts / 15 min)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: true,
  message: { error: 'Too many login attempts. Try again in 15 minutes.' }
});

// Webhook ingestion limiter: High-throughput burst capacity from Meta (500 req/min)
const webhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 500,
  message: { error: 'Webhook rate limit exceeded.' }
});

// Outbound message limiter: 60 outbound requests / min per IP
const messageLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  message: { error: 'Message send rate limit exceeded. Max 60 per minute.' }
});

let isShuttingDown = false;

// ── 4. HEALTH CHECK ──────────────────────────────────────────────────────────
const handleHealthCheck = (_req: express.Request, res: express.Response) => {
  const dbConnected = mongoose.connection.readyState === 1;
  const weddingDb = getWeddingDbHealthStatus();
  const healthy = !isShuttingDown && dbConnected;

  return res.status(healthy ? 200 : 503).json({
    status: isShuttingDown ? 'shutting_down' : healthy ? 'online' : 'degraded',
    system: 'WhatsApp Operating Base Layer (Kernel OS)',
    version: '2.0.0',
    database: dbConnected ? 'connected' : 'disconnected',
    weddingDatabase: weddingDb.connected ? 'connected' : 'disconnected',
    weddingDb: {
      status: weddingDb.status,
      dedicatedPool: weddingDb.dedicatedPool,
    },
    redis: isRedisAvailable() ? 'connected' : 'fallback',
    bullmqEnabled: isBullMqEnabled(),
    pusherEnabled: process.env.PUSHER_ENABLED === 'true',
    uptimeSeconds: Math.round(process.uptime()),
    adaptersLoaded: Array.from(adaptersRegistry.keys()),
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development'
  });
};
app.get('/health', handleHealthCheck);
app.get('/api/health', handleHealthCheck);
app.get('/api/wedding/health', handleWeddingHealthCheck);

// ── 4B. PUBLIC PLATFORM STATUS & RUNTIME MAINTENANCE GUARD ────────────────────
app.get('/api/platform/status', publicEndpointLimiter, getPublicPlatformStatusHandler);
app.use(enforcePlatformRuntimeStatus);

// ── 5. AUTHENTICATION, INVITES & SAAS PROVISIONING ROUTES ──────────────────────
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/refresh', authRefreshLimiter);
app.use('/api/auth', authRouter);
app.use('/api/team', tenantApiLimiter, teamRouter);
app.use('/api/invites', tenantApiLimiter, smartMatchInvitesRouter);
app.use('/api/public/website-leads', publicEndpointLimiter, websiteLeadRouter);
app.use('/api/saas', saasCheckoutRouter);

// ── 6. META CLOUD API WEBHOOK ENDPOINTS ───────────────────────────────────────
// Challenge Verification (GET) :  Public for Meta handshake
app.get('/api/webhook', verifyWebhook);
app.get('/api/webhooks/whatsapp', verifyWebhook);

// Inbound Events Router (POST) :  Cryptographically verified via HMAC-SHA256
app.post('/api/webhook', webhookLimiter, verifyMetaSignature, handleIncomingWebhook);
app.post('/api/webhooks/whatsapp', webhookLimiter, verifyMetaSignature, handleIncomingWebhook);

// ── 6B. META TECH PROVIDER LEGAL & DATA DELETION CALLBACK ─────────────────────
app.use('/api/meta', metaLegalRouter);

// ── 7. DURABLE SERVERLESS QUEUE TICKER ────────────────────────────────────────
// Triggered by external 1-min cron (cron-job.org) with Bearer token
app.post('/api/cron/dispatch', handleCronDispatch);

// ── 8. PUBLIC REPUTATION REDIRECT PROXY ───────────────────────────────────────
app.get('/r/:tenantId/:customerId', publicEndpointLimiter, handleReviewRedirectProxy);

// ── 9. SUPER-ADMIN & TENANT PROVISIONING ROUTES ───────────────────────────────
app.use('/api/admin/support', supportAccessRouter);
app.use('/api/support', tenantApiLimiter, supportTicketRouter);
app.use('/api/admin', adminRouter);
app.use('/api/roles', rolesRouter);

// ── 10. BROADCAST CAMPAIGN & SEGMENTATION ROUTES ──────────────────────────────
app.use('/api/campaigns', tenantApiLimiter, campaignRouter);
app.use('/api/broadcast-groups', tenantApiLimiter, broadcastGroupsRouter);

// ── 11. CUSTOMER CRM & CONVERSATION ROUTES ────────────────────────────────────
app.use('/api/customers', tenantApiLimiter, customerRouter);
app.use('/api/groups', tenantApiLimiter, groupRouter);
app.use('/api/flows', tenantApiLimiter, flowRouter);
app.use('/api/channels', tenantApiLimiter, channelRouter);

// ── 12. AGENT TEAM & ROUTING ROUTES ───────────────────────────────────────────
app.use('/api/agents', tenantApiLimiter, agentRouter);

// ── 13. ANALYTICS & REPORTING ROUTES ──────────────────────────────────────────
app.use('/api/analytics', tenantApiLimiter, analyticsRouter);

// ── 14. TELEPHONY & VOICE CALLING CONNECTOR ─────────────────────────────────
app.use('/api/telephony', tenantApiLimiter, telephonyRouter);

// ── 15. META ADS AUTOMATION CONNECTOR (LeadGen & CAPI) ──────────────────────
app.use('/api/meta-ads', tenantApiLimiter, metaAdsRouter);

// ── 16. PAYMENT GATEWAYS CONNECTOR (Razorpay & Stripe & UPI) ────────────────
app.use('/api/payments', tenantApiLimiter, paymentsRouter);

// ── 17. VISUAL WORKFLOW AUTOMATION (Bot Studio) ──────────────────────────────
app.use('/api/workflows', tenantApiLimiter, workflowRouter);
app.use('/api/custom-events', tenantApiLimiter, customEventsRouter);
app.use('/api/suggestions', tenantApiLimiter, suggestionsRouter);

// ── 17B. PIPO AI SILENT VOICE-TO-ACTION COPILOT & AI AGENTS BYOK ─────────────
app.use('/api/ai', tenantApiLimiter, aiAgentsRouter);
app.use('/api/pipo/site-visit', tenantApiLimiter, siteVisitRouter);
app.use('/api/pipo', tenantApiLimiter, pipoRouter);

// ── 17C. DENTAL CLINIC OPERATING ENGINE & PRACTICE ERP ────────────────────────
app.use('/api/dental', tenantApiLimiter, dentalRouter);

// ── 17D. SALON & WELLNESS OPERATING ENGINE & PRACTICE ERP ──────────────────────
app.use('/api/salon/public', publicEndpointLimiter);
app.use('/api/salon', tenantApiLimiter, salonRouter);

// ── 17E. REAL ESTATE OPERATING SYSTEM & ENTERPRISE ERP ────────────────────────
app.use('/api/real-estate', tenantApiLimiter, realEstateRouter);

// ── 17F. REAL-TIME TENANT SSE EVENT STREAM ────────────────────────────────────
app.use('/api/events', realtimeEventRouter);
app.use('/api/media', tenantApiLimiter, mediaAccessRouter);

// ── 17G. DEVELOPER PORTAL (API KEYS, WEBHOOKS, SLA) & PUBLIC API V1 ──────────
app.use('/api/developer', tenantApiLimiter, developerPortalRouter);
app.use('/api/v1', publicV1Router);

// ── 17H. OMNICHANNEL (IG DM + PORTAL LEADS), ECOSYSTEM & WHATSAPP CALLING ───────
app.use('/api/webhook', omnichannelRouter);
app.use('/api/omnichannel', omnichannelRouter);
app.use('/api/whatsapp-calling', tenantApiLimiter, whatsappCallingRouter);
app.use('/api/connectors/ecosystem', tenantApiLimiter, ecosystemConnectorsRouter);

// ── 17I. WEDDING OS (ISOLATED LOGICAL DB + BESPOKE ENGINE) ────────────────────
app.use('/api/wedding', (req, res, next) => {
  if (req.path === '/webhooks/whatsapp' || req.path === '/webhooks/cashfree') {
    return webhookLimiter(req, res, next);
  }
  return tenantApiLimiter(req, res, next);
}, weddingRouter);
app.use('/api/internal/v1/wedding', weddingInternalRouter);

// ── 17J. ISOLATED OWNER CONTROL PLANE (hq.tharo.tech) ─────────────────────────
app.use('/api/hq', hqRouter);

// ── 18. OUTBOUND MESSAGE DISPATCH (Smart Interceptor) ─────────────────────────
app.post('/api/messages/send', messageLimiter, tenantApiLimiter, requireAuth, requireActiveBilling, async (req, res) => {
  // Read-only accounts (VIEWER) cannot dispatch messages
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Access denied: Read-only accounts cannot send messages.' });
  }

  // Tenant isolation check
  if (req.user!.role !== 'SUPER_ADMIN') {
    if (!req.body.tenantId && req.user!.tenantId) {
      req.body.tenantId = req.user!.tenantId;
    }
    const candidateIds = [
      req.body.tenantId,
      req.query?.tenantId,
      req.headers?.['x-tenant-id'],
      req.headers?.['tenant-id']
    ].filter(Boolean);

    const hasConflict = candidateIds.some(id => id !== req.user!.tenantId);
    if (hasConflict || !req.body.tenantId || req.body.tenantId !== req.user!.tenantId) {
      return res.status(403).json({
        error: 'Access denied: You cannot access or modify resources belonging to another tenant.',
        code: 'TENANT_ACCESS_DENIED'
      });
    }
  }

  // Resolve customer by phone or BSUID if customerId not provided
  if (!req.body.customerId && (req.body.to || req.body.recipient)) {
    const rawTo = String(req.body.recipient || req.body.to || '').trim();
    const isBsuidTarget = Boolean(req.body.recipient) || !/^[+]?\d{7,16}$/.test(rawTo);
    const digits = rawTo.replace(/[^0-9]/g, '');
    const normalizedDigits = digits.length === 10 ? `91${digits}` : digits;
    const normalizedPhone = !isBsuidTarget && normalizedDigits ? `+${normalizedDigits}` : '';
    const phoneCandidates = normalizedPhone
      ? Array.from(new Set([normalizedPhone, normalizedDigits, rawTo].filter(Boolean)))
      : [];

    let cust = isBsuidTarget
      ? await Customer.findOne({ tenantId: req.body.tenantId, bsuid: rawTo })
      : await Customer.findOne({
          tenantId: req.body.tenantId,
          phone: { $in: phoneCandidates },
        });
    if (cust && cust.isDeleted) {
      cust.isDeleted = false;
      cust.deletedAt = undefined;
      await cust.save();
    }
    if (!cust) {
      const rawVert = String(req.headers['x-active-vertical'] || req.body?.vertical || '')
        .trim()
        .toLowerCase();
      const validVert = ['salon', 'dental', 'developer_os', 'broker_os', 'real_estate'].includes(rawVert)
        ? rawVert
        : undefined;
      cust = await Customer.create({
        tenantId: req.body.tenantId,
        ...(isBsuidTarget ? { bsuid: rawTo } : { phone: normalizedPhone || rawTo }),
        name: req.body.customerName || normalizedPhone || rawTo,
        chatStatus: 'open',
        ...(validVert ? { customFields: new Map([['vertical', validVert]]) } : {})
      });
    }
    req.body.customerId = cust._id.toString();
  }

  // Visibility scope enforcement for non-admin staff sending to an existing contact
  if (req.user?.role === 'AGENT' && req.body.customerId && mongoose.Types.ObjectId.isValid(String(req.body.customerId))) {
    const [scopedCust, scopeTenant, scopeUser] = await Promise.all([
      Customer.findOne({ _id: req.body.customerId, tenantId: req.body.tenantId, isDeleted: { $ne: true } })
        .select('assignedTo collaborators lastChannelPhoneNumberId chatQueue')
        .lean(),
      Tenant.findById(req.body.tenantId).select('channels settings').lean(),
      req.user.userId
        ? User.findById(req.user.userId)
            .select('_id role assignedChannelId chatVisibilityOverride assignedQueues managerId')
            .lean()
        : Promise.resolve(null),
    ]);
    const podUserIds = await resolvePodUserIds(scopeUser as any, req.body.tenantId);
    if (scopedCust && !canUserViewCustomer({ user: scopeUser, tenant: scopeTenant, customer: scopedCust, podUserIds })) {
      return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
    }
  }

  // Distributed Conversation Mutex: Prevents concurrent agent reply collision
  const conversationLockKey = `lock:dispatch:${req.body.tenantId}:${req.body.customerId}`;
  const lockToken = await acquireLock(conversationLockKey, 3);
  if (!lockToken) {
    return res.status(409).json({
      error: 'CONCURRENT_DISPATCH',
      message: 'Another team member is currently dispatching a message to this customer. Please wait a moment.'
    });
  }

  try {
    let resolvedSenderName: string | undefined;
    if (req.user?.userId) {
      const senderUser = await User.findById(req.user.userId).select('name displayName email').lean();
      resolvedSenderName =
        (senderUser as any)?.displayName ||
        (senderUser as any)?.name ||
        (req.user.email ? req.user.email.split('@')[0] : undefined);
    }

    // Route Instagram DM threads directly to Graph IG Messaging
    if (req.body.customerId && mongoose.Types.ObjectId.isValid(String(req.body.customerId))) {
      const targetCustomer = await Customer.findOne({
        _id: req.body.customerId,
        tenantId: req.body.tenantId,
        isDeleted: { $ne: true },
      }).lean();
      if (targetCustomer && (targetCustomer as any).sourceChannel === 'instagram') {
        const targetTenant = await Tenant.findById(req.body.tenantId).lean();
        if (!targetTenant) return res.status(404).json({ error: 'Tenant not found.' });
        const igResult = await dispatchInstagramReply({
          tenant: targetTenant,
          customer: targetCustomer,
          text: String(req.body.customText || '').trim(),
          senderName: resolvedSenderName,
          senderId: req.user?.userId,
        });
        return res.status(200).json(igResult);
      }
      if (targetCustomer && (targetCustomer as any).sourceChannel === 'web_widget' && !req.body.templateName) {
        const textBody = String(req.body.customText || '').trim();
        if (!textBody) {
          return res.status(400).json({ error: 'Message text is required for Web Chat Widget reply.' });
        }
        const outboundMsg = await Message.create({
          tenantId: req.body.tenantId,
          customerId: targetCustomer._id,
          channelLabel: 'Website Widget',
          senderType: 'human_agent',
          senderId: req.user?.userId ? new mongoose.Types.ObjectId(req.user.userId) : undefined,
          senderName: resolvedSenderName || 'Agent',
          direction: 'outbound',
          messageType: 'text',
          status: 'sent',
          content: textBody,
        });
        await Customer.updateOne(
          { _id: targetCustomer._id, tenantId: targetCustomer.tenantId },
          { $set: { needsReply: false, lastInteraction: new Date(), lastAgentRepliedAt: new Date() } }
        );
        await broadcastRealtimeEvent(String(req.body.tenantId), 'message:new', {
          customer: {
            id: targetCustomer._id,
            name: targetCustomer.name,
            phone: targetCustomer.phone,
            sourceChannel: 'web_widget',
            needsReply: false,
          },
          message: outboundMsg,
        });
        return res.status(200).json({
          success: true,
          channel: 'web_widget',
          message: outboundMsg,
          messageId: outboundMsg._id,
        });
      }
    }

    let validatedLocation: ReturnType<typeof validateLocationPayload> | undefined;
    if (req.body.location !== undefined) {
      validatedLocation = validateLocationPayload(req.body.location);
    }

    const result = await sendWhatsAppSmartMessage({
      ...req.body,
      ...(validatedLocation ? { location: validatedLocation } : {}),
      userRole: req.user?.role,
      senderId: req.user?.userId,
      senderName: resolvedSenderName,
    });
    return res.status(200).json(result);
  } catch (err: any) {
    const status = err.status || 400;
    return res.status(status).json({ error: err.message });
  } finally {
    await releaseLock(conversationLockKey, lockToken);
  }
});

const generalMediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 16 * 1024 * 1024 },
});

app.post(
  '/api/media/upload',
  tenantApiLimiter,
  requireAuth,
  requireActiveBilling,
  generalMediaUpload.any(),
  async (req, res) => {
    if (req.user?.role === 'VIEWER') {
      return res.status(403).json({ error: 'Access denied: Read-only accounts cannot upload media.' });
    }

    const targetTenantId =
      req.user!.role === 'SUPER_ADMIN'
        ? String(req.body?.tenantId || req.query?.tenantId || req.user!.tenantId || '')
        : String(req.user!.tenantId || '');

    if (!targetTenantId) {
      return res.status(400).json({ error: 'tenantId is required.' });
    }
    if (
      req.user!.role !== 'SUPER_ADMIN' &&
      req.body?.tenantId &&
      String(req.body.tenantId) !== req.user!.tenantId
    ) {
      return res.status(403).json({
        error: 'Access denied: You cannot access or modify resources belonging to another tenant.',
        code: 'TENANT_ACCESS_DENIED',
      });
    }

    try {
      const files = Array.isArray((req as any).files) ? ((req as any).files as Express.Multer.File[]) : [];
      const uploadedFile = req.file || files[0];
      if (!uploadedFile || !uploadedFile.buffer || uploadedFile.buffer.length === 0) {
        return res.status(400).json({ error: 'Multipart file ("file" or "media") is required.' });
      }
      const channelId =
        typeof req.body?.channelId === 'string'
          ? req.body.channelId
          : typeof req.query?.channelId === 'string'
          ? req.query.channelId
          : undefined;

      const result =
        String(req.body?.purpose || '') === 'expense_receipt'
          ? {
              mediaUrl: await uploadDirectBufferToR2(
                targetTenantId,
                uploadedFile.originalname || `receipt-${Date.now()}`,
                uploadedFile.buffer,
                uploadedFile.mimetype || 'application/octet-stream',
                { r2Subdir: 'salon-receipts', localSubdir: 'salon-receipts', localUrlPrefix: '/api/salon/expenses/receipt-files' }
              ),
              storageMode: 'r2_receipt',
            }
          : await uploadWhatsAppMedia({
              tenantId: targetTenantId,
              channelId,
              buffer: uploadedFile.buffer,
              mimeType: uploadedFile.mimetype || 'application/octet-stream',
              fileName: uploadedFile.originalname,
            });

      return res.status(200).json({
        success: true,
        ...result,
        mimeType: uploadedFile.mimetype,
        fileName: uploadedFile.originalname,
        sizeBytes: uploadedFile.size,
      });
    } catch (err: any) {
      return res.status(err.status || 400).json({ error: err.message || 'Failed to upload media.' });
    }
  }
);

app.get('/api/messages/:messageId/status', tenantApiLimiter, requireAuth, async (req, res) => {
  try {
    const rawId = String(req.params.messageId || '').trim();
    const tenantId =
      req.user!.role === 'SUPER_ADMIN'
        ? ((req.query?.tenantId as string) || req.user!.tenantId)
        : req.user!.tenantId;

    const filter: Record<string, any> = {
      isDeleted: { $ne: true },
      $or: [
        ...(mongoose.Types.ObjectId.isValid(rawId) ? [{ _id: new mongoose.Types.ObjectId(rawId) }] : []),
        { whatsappMessageId: rawId },
      ],
    };
    if (tenantId && mongoose.Types.ObjectId.isValid(tenantId)) {
      filter.tenantId = new mongoose.Types.ObjectId(tenantId);
    }

    const msg = await Message.findOne(filter)
      .select('tenantId customerId status direction messageType whatsappMessageId errorCode errorDetails createdAt updatedAt')
      .lean();
    if (!msg) {
      return res.status(404).json({ error: 'Message not found.' });
    }

    if (req.user?.role === 'AGENT' && msg.customerId) {
      const [scopedCust, scopeTenant, scopeUser] = await Promise.all([
        Customer.findOne({ _id: msg.customerId, tenantId: msg.tenantId, isDeleted: { $ne: true } })
          .select('assignedTo collaborators lastChannelPhoneNumberId chatQueue')
          .lean(),
        Tenant.findById(msg.tenantId).select('channels settings').lean(),
        req.user.userId
          ? User.findById(req.user.userId)
              .select('_id role assignedChannelId chatVisibilityOverride assignedQueues managerId')
              .lean()
          : Promise.resolve(null),
      ]);
      const podUserIds = await resolvePodUserIds(scopeUser as any, String(msg.tenantId));
      if (scopedCust && !canUserViewCustomer({ user: scopeUser, tenant: scopeTenant, customer: scopedCust, podUserIds })) {
        return res.status(403).json({ error: 'Access denied: message is outside your visibility scope.' });
      }
    }

    return res.status(200).json({
      messageId: msg._id,
      whatsappMessageId: msg.whatsappMessageId || null,
      status: msg.status,
      direction: msg.direction,
      messageType: msg.messageType,
      errorCode: msg.errorCode ?? null,
      errorDetails: msg.errorDetails ?? null,
      createdAt: msg.createdAt,
      updatedAt: msg.updatedAt,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to fetch message status.' });
  }
});

// ── 18B. WHATSAPP VOICE MESSAGE UPLOAD & DISPATCH (24H OPEN WINDOW ONLY) ─────
const WHATSAPP_AUDIO_MIME_TO_EXT: Record<string, string> = {
  'audio/ogg': 'ogg',
  'audio/opus': 'ogg',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/aac': 'aac',
  'audio/amr': 'amr',
  'audio/webm': 'webm',
  'video/webm': 'webm',
  'audio/wav': 'wav',
};

const WHATSAPP_EXT_TO_AUDIO_MIME: Record<string, string> = {
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.aac': 'audio/aac',
  '.amr': 'audio/amr',
  '.webm': 'audio/webm',
  '.wav': 'audio/wav',
};

const voiceNoteUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 16 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const baseMime = String(file.mimetype || '').split(';')[0].trim().toLowerCase();
    if (baseMime.startsWith('audio/') || baseMime === 'video/webm') {
      cb(null, true);
    } else {
      cb(new Error('Unsupported voice note audio format.'));
    }
  },
});

app.get(
  '/api/messages/media/:filename',
  (req, res, next) => {
    const host = String(req.hostname || req.header('host') || '').toLowerCase();
    const isLocalhost = host.startsWith('localhost') || host.startsWith('127.0.0.1') || host === '::1';
    if (process.env.NODE_ENV !== 'test' && !isLocalhost) {
      return requireAuth(req, res, next);
    }
    return next();
  },
  (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(404).json({ error: 'Audio file not found.' });
  }
  try {
    const safeFilename = path.basename(String(req.params.filename || ''));
    if (!safeFilename || safeFilename === '.' || safeFilename === '..') {
      return res.status(404).json({ error: 'Audio file not found.' });
    }
    const uploadsDir = path.resolve(process.cwd(), 'uploads', 'whatsapp-media');
    const resolvedPath = path.resolve(uploadsDir, safeFilename);
    if (!resolvedPath.startsWith(uploadsDir + path.sep) || !fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
      return res.status(404).json({ error: 'Audio file not found.' });
    }
    const ext = path.extname(safeFilename).toLowerCase();
    const contentType = WHATSAPP_EXT_TO_AUDIO_MIME[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.sendFile(resolvedPath);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to read voice note.' });
  }
});

// BUG-105: Non-production fallback handler for private R2 presigned read URLs when R2 credentials are unset
app.get('/api/media/local-unavailable', requireAuth, (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(404).json({ error: 'Not found in production.' });
  }
  const rawKey = String(req.query?.key || '').trim();
  if (!rawKey || rawKey.includes('..')) {
    return res.status(400).json({ error: 'Valid key query parameter is required.' });
  }
  const safeBase = path.basename(rawKey);
  const subdirs = ['salon-client-vault', 'salon-receipts', 'whatsapp-media'];
  for (const dir of subdirs) {
    const dirPath = path.resolve(process.cwd(), 'uploads', dir);
    if (!fs.existsSync(dirPath)) continue;
    const exactCandidate = path.resolve(dirPath, safeBase);
    if (exactCandidate.startsWith(dirPath + path.sep) && fs.existsSync(exactCandidate) && fs.statSync(exactCandidate).isFile()) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.sendFile(exactCandidate);
    }
    const suffixMatch = fs.readdirSync(dirPath).find((f) => f.endsWith(safeBase) || f === safeBase);
    if (suffixMatch) {
      const resolved = path.resolve(dirPath, suffixMatch);
      if (resolved.startsWith(dirPath + path.sep) && fs.statSync(resolved).isFile()) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.sendFile(resolved);
      }
    }
  }
  return res.status(404).json({ error: 'Local media file not found.', key: rawKey });
});

app.post(
  '/api/messages/send-voice',
  messageLimiter,
  tenantApiLimiter,
  requireAuth,
  requireActiveBilling,
  voiceNoteUpload.single('audio'),
  async (req, res) => {
    if (req.user?.role === 'VIEWER') {
      return res.status(403).json({ error: 'Access denied: Read-only accounts cannot send messages.' });
    }

    const bodyTenantId = typeof req.body?.tenantId === 'string' && req.body.tenantId.trim()
      ? req.body.tenantId.trim()
      : req.user!.tenantId;

    if (req.user!.role !== 'SUPER_ADMIN') {
      const candidateIds = [
        bodyTenantId,
        req.query?.tenantId,
        req.headers?.['x-tenant-id'],
        req.headers?.['tenant-id'],
      ].filter(Boolean);
      if (candidateIds.some((id) => id !== req.user!.tenantId) || bodyTenantId !== req.user!.tenantId) {
        return res.status(403).json({
          error: 'Access denied: You cannot access or modify resources belonging to another tenant.',
          code: 'TENANT_ACCESS_DENIED',
        });
      }
    }

    if (!req.file || !req.file.buffer || req.file.buffer.length === 0) {
      return res.status(400).json({ error: 'No recorded audio file provided.' });
    }

    const customerId = String(req.body?.customerId || '').trim();
    if (!customerId) {
      return res.status(400).json({ error: 'Customer ID is required to send a voice message.' });
    }

    const customer = await Customer.findOne({ _id: customerId, tenantId: bodyTenantId });
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found.' });
    }
    if (req.user?.role === 'AGENT') {
      const [scopeTenant, scopeUser] = await Promise.all([
        Tenant.findById(bodyTenantId).select('channels settings').lean(),
        req.user.userId
          ? User.findById(req.user.userId)
              .select('_id role assignedChannelId chatVisibilityOverride assignedQueues managerId')
              .lean()
          : Promise.resolve(null),
      ]);
      const podUserIds = await resolvePodUserIds(scopeUser as any, bodyTenantId);
      if (!canUserViewCustomer({ user: scopeUser, tenant: scopeTenant, customer, podUserIds })) {
        return res.status(403).json({ error: 'Access denied: conversation is outside your visibility scope.' });
      }
    }
    if (customer.optOut) {
      return res.status(400).json({ error: 'Cannot send voice message: Contact has opted out or is blocked.' });
    }

    const lastRecvMs = customer.lastMessageReceivedAt
      ? new Date(customer.lastMessageReceivedAt).getTime()
      : 0;
    const isWindowOpen = Boolean(lastRecvMs && Date.now() - lastRecvMs < 24 * 60 * 60 * 1000);
    if (!isWindowOpen) {
      return res.status(400).json({
        error: 'Cannot send voice message: 24-hour customer care window is closed.',
      });
    }

    const conversationLockKey = `lock:dispatch:${bodyTenantId}:${customerId}`;
    const lockToken = await acquireLock(conversationLockKey, 3);
    if (!lockToken) {
      return res.status(409).json({
        error: 'CONCURRENT_DISPATCH',
        message: 'Another team member is currently dispatching a message to this customer. Please wait a moment.',
      });
    }

    try {
      const rawBaseMime = String(req.file.mimetype || 'audio/ogg').split(';')[0].trim().toLowerCase();
      const normalizedMime = rawBaseMime === 'video/webm' ? 'audio/webm' : rawBaseMime;
      const ext = WHATSAPP_AUDIO_MIME_TO_EXT[normalizedMime] || 'ogg';
      const safeFileName = `voice_${customerId}_${Date.now()}.${ext}`;
      const durationSec = Math.max(0, Number(req.body?.durationSeconds) || 0);
      const mins = Math.floor(durationSec / 60);
      const secs = Math.floor(durationSec % 60);
      const durationLabel = durationSec > 0 ? `${mins}:${secs.toString().padStart(2, '0')}` : '';

      let parsedReplyTo: any;
      if (typeof req.body?.replyTo === 'string' && req.body.replyTo.trim()) {
        try {
          parsedReplyTo = JSON.parse(req.body.replyTo);
        } catch {
          parsedReplyTo = undefined;
        }
      }

      const mediaUrl = await uploadDirectBufferToR2(
        bodyTenantId,
        safeFileName,
        req.file.buffer,
        normalizedMime,
        {
          r2Subdir: 'voice-notes',
          localSubdir: 'whatsapp-media',
          localUrlPrefix: '/api/messages/media',
        }
      );

      const voiceSender = req.user?.userId
        ? await User.findById(req.user.userId).select('name displayName').lean()
        : null;
      const result = await sendWhatsAppSmartMessage({
        tenantId: bodyTenantId,
        customerId,
        channelId: typeof req.body?.channelId === 'string' ? req.body.channelId : undefined,
        mediaType: 'audio',
        mediaUrl,
        mediaBuffer: req.file.buffer,
        mimeType: normalizedMime,
        fileName: safeFileName,
        customText: durationLabel ? `Voice message (${durationLabel})` : 'Voice message',
        replyToMessageId: typeof req.body?.replyToMessageId === 'string' ? req.body.replyToMessageId : undefined,
        replyTo: parsedReplyTo,
        userRole: req.user?.role,
        senderId: req.user?.userId,
        senderName:
          (voiceSender as any)?.displayName ||
          (voiceSender as any)?.name ||
          (req.user?.email ? req.user.email.split('@')[0] : undefined),
      });

      return res.status(200).json({
        ...result,
        mediaUrl,
        mimeType: normalizedMime,
        durationSeconds: durationSec,
      });
    } catch (err: any) {
      const status = err.status || 400;
      return res.status(status).json({ error: err.message || 'Failed to send voice message.' });
    } finally {
      await releaseLock(conversationLockKey, lockToken);
    }
  }
);

// ── 15. TENANT METADATA & VERTICAL ENGINE CONFIGURATION ───────────────────────
app.get('/api/tenants/:slug/metadata', requireAuth, async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    // Isolation gate
    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied to this tenant.' });
    }

    const adapter = getAdapterForVertical(tenant.vertical);

    return res.status(200).json({
      tenant: {
        id: tenant._id,
        name: tenant.name,
        slug: tenant.slug,
        vertical: tenant.vertical,
        planTier: tenant.planTier,
        billingStatus: tenant.billingStatus || 'active',
        subscriptionStatus: tenant.subscriptionStatus || 'active',
        walletBalance: tenant.wallet.balance,
        channelsCount: tenant.channels.length,
        channels: tenant.channels.map(c => ({
          channelId: c.channelId,
          wabaId: c.wabaId || undefined,
          phoneNumberId: c.phoneNumberId,
          label: c.label,
          branchId: c.branchId || undefined,
          displayPhoneNumber: c.displayPhoneNumber,
          qualityRating: c.qualityRating,
          messagingLimitTier: c.messagingLimitTier,
          isDefault: c.isDefault,
          connectionMode: c.connectionMode || 'cloud_api',
          assignedAgentId: c.assignedAgentId ? String(c.assignedAgentId) : null,
          throughputMps: c.throughputMps ?? (c.connectionMode === 'coex' ? 15 : 80),
          coexStatus: c.coexStatus || 'active',
          healthStatus: c.healthStatus || 'active',
          historySyncStatus: c.historySyncStatus || 'not_requested',
          lastAppActivityAt: c.lastAppActivityAt || null,
          connectedAt: c.connectedAt || null,
          status: c.status || 'CONNECTED',
          circuitBreakerReason: c.circuitBreakerReason || undefined,
          // Access tokens strictly omitted from client responses
        })),
        settings: {
          multiNumberEnabled: Boolean(tenant.settings?.multiNumberEnabled),
          allowMemberSelfConnectWhatsapp: tenant.settings?.allowMemberSelfConnectWhatsapp !== false,
          leadAssignmentEnabled: Boolean(tenant.settings?.leadAssignmentEnabled),
          chatVisibilityMode: tenant.settings?.chatVisibilityMode || 'all_team',
          autoAssignPolicy: tenant.settings?.autoAssignPolicy || 'round_robin',
          roundRobinOnlineOnly: Boolean(tenant.settings?.roundRobinOnlineOnly),
          slaAutoReassignEnabled: Boolean(tenant.settings?.slaAutoReassignEnabled),
          slaReassignMinutes: tenant.settings?.slaReassignMinutes ?? 5,
          missedCallWhatsappFallbackEnabled: tenant.settings?.missedCallWhatsappFallbackEnabled !== false,
          quickReplyPresets: Array.isArray(tenant.settings?.quickReplyPresets)
            ? tenant.settings.quickReplyPresets
            : [],
        },
      },
      customFields: adapter.getCustomFieldDefinitions(),
      pipelineStages: adapter.getPipelineStages()
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 16. WHATSAPP TEMPLATE MANAGER & META SYNC ─────────────────────────────────
app.get('/api/tenants/:slug/templates', requireAuth, async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const { status, category, search, language, sort, wabaId } = req.query;
    const rawVert = (req.query.vertical || req.headers['x-active-vertical']) as string | undefined;
    const vertical =
      rawVert && ['dental', 'salon', 'developer_os', 'broker_os'].includes(rawVert.trim().toLowerCase())
        ? (rawVert.trim().toLowerCase() as 'dental' | 'salon' | 'developer_os' | 'broker_os')
        : undefined;
    const result = await getTenantTemplatesList(tenant._id.toString(), {
      status: status as string,
      category: category as string,
      search: search as string,
      language: language as string,
      sort: sort as string,
      wabaId: typeof wabaId === 'string' ? wabaId.trim() : undefined,
      vertical
    });

    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Meta & Salon curated Template Library lookup (must precede /:id route)
app.get('/api/tenants/:slug/templates/library', requireAuth, async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    const library = await fetchMetaTemplateLibrary(tenant._id.toString(), {
      pack: req.query.pack as string,
      category: req.query.category as string,
      search: req.query.search as string
    });
    return res.status(200).json(library);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.get('/api/tenants/:slug/templates/:id', requireAuth, async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const template = await MetaTemplate.findOne({
      $or: [
        { _id: mongoose.isValidObjectId(req.params.id) ? req.params.id : null },
        { name: req.params.id }
      ],
      tenantId: tenant._id,
      ...(typeof req.query.wabaId === 'string' && req.query.wabaId.trim()
        ? { wabaId: req.query.wabaId.trim() }
        : {})
    }).lean();

    if (!template) return res.status(404).json({ error: 'Template not found.' });
    return res.status(200).json({ template });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/tenants/:slug/templates', requireAuth, requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({
        error: 'Access denied: You cannot access or modify resources belonging to another tenant.',
        code: 'TENANT_ACCESS_DENIED'
      });
    }

    const {
      name,
      displayName,
      category = 'MARKETING',
      language = 'en',
      headerType = 'NONE',
      headerText,
      headerExample,
      headerHandle,
      example,
      bodyText,
      footerText,
      buttons,
      cards,
      limitedTimeOffer,
      addSecurityRecommendation,
      codeExpirationMinutes,
      autoClassifyCategory = false,
      submitToMeta = true,
      overwrite = false,
      libraryTemplateName,
      libraryPack,
      variableSlots,
      defaultTriggerEvent
    } = req.body;

    const trimmedName = typeof name === 'string' ? name.trim() : '';
    const trimmedBody = typeof bodyText === 'string' ? bodyText.trim() : '';
    const trimmedHeader = typeof headerText === 'string' ? headerText.trim() : '';
    const trimmedFooter = typeof footerText === 'string' ? footerText.trim() : '';
    const cleanLanguage = String(language || 'en').trim() || 'en';

    if (!trimmedName || !trimmedBody) {
      return res.status(400).json({ error: 'name and bodyText are required.' });
    }

    const cleanName = trimmedName.toLowerCase().replace(/[^a-z0-9_]/g, '_');
    if (!cleanName || !/[a-z0-9]/.test(cleanName)) {
      return res.status(400).json({ error: 'Template name must contain alphanumeric characters.' });
    }

    const requestedWabaId = typeof req.body?.wabaId === 'string' ? req.body.wabaId.trim() : '';
    const matchingChannel = requestedWabaId
      ? (tenant.channels || []).find((c: any) => c.wabaId === requestedWabaId)
      : undefined;
    if (
      requestedWabaId &&
      !matchingChannel &&
      !(requestedWabaId === 'waba_mock_001' && process.env.NODE_ENV !== 'production')
    ) {
      return res.status(403).json({
        error: 'Access denied: Requested WABA does not belong to this workspace.',
        code: 'WABA_ACCESS_DENIED',
      });
    }
    const wabaId =
      matchingChannel?.wabaId ||
      (requestedWabaId === 'waba_mock_001' && process.env.NODE_ENV !== 'production' ? requestedWabaId : '') ||
      (tenant.channels || []).find((c: any) => c.status === 'active' && c.wabaId)?.wabaId ||
      tenant.channels?.[0]?.wabaId ||
      'waba_mock_001';

    if (trimmedBody.length > 1024) {
      return res.status(400).json({ error: 'Template body text cannot exceed 1024 characters.' });
    }
    if (trimmedHeader.length > 60) {
      return res.status(400).json({ error: 'Template header text cannot exceed 60 characters.' });
    }
    if (trimmedFooter.length > 60) {
      return res.status(400).json({ error: 'Template footer text cannot exceed 60 characters.' });
    }

    const requestedCat = String(category || 'MARKETING').trim().toUpperCase() as TemplateCategory;
    if (!['MARKETING', 'UTILITY', 'AUTHENTICATION'].includes(requestedCat)) {
      return res.status(400).json({
        error: 'Invalid category. Allowed values: MARKETING, UTILITY, AUTHENTICATION.'
      });
    }

    if (!overwrite) {
      const existingTemplate = await MetaTemplate.findOne({
        tenantId: tenant._id,
        wabaId,
        name: cleanName,
        language: cleanLanguage
      })
        .select('_id')
        .lean();
      if (existingTemplate) {
        return res.status(409).json({
          error: 'A template with this name and language already exists for this WABA.'
        });
      }
    }

    // Build components structure
    const components: any[] = [];
    const normalizedHeaderType = String(headerType || 'NONE').trim().toUpperCase();
    const resolvedHeaderExample =
      headerExample ||
      (example && typeof example === 'object' ? example : undefined) ||
      (headerHandle
        ? { header_handle: Array.isArray(headerHandle) ? headerHandle : [String(headerHandle)] }
        : undefined);

    let effectiveHeaderType: string | undefined;
    if (normalizedHeaderType && normalizedHeaderType !== 'NONE') {
      if (normalizedHeaderType === 'TEXT') {
        if (trimmedHeader) {
          components.push({
            type: 'HEADER',
            format: 'TEXT',
            text: trimmedHeader,
            ...(resolvedHeaderExample ? { example: resolvedHeaderExample } : {})
          });
          effectiveHeaderType = 'TEXT';
        }
      } else if (['IMAGE', 'VIDEO', 'DOCUMENT', 'LOCATION'].includes(normalizedHeaderType)) {
        components.push({
          type: 'HEADER',
          format: normalizedHeaderType,
          ...(resolvedHeaderExample ? { example: resolvedHeaderExample } : {})
        });
        effectiveHeaderType = normalizedHeaderType;
      }
    }

    const sanitizedVariableSlots = Array.isArray(variableSlots)
      ? variableSlots
          .map((slot: any, idx: number) => {
            const parsedIndex = Number(slot?.index ?? idx + 1);
            if (!Number.isInteger(parsedIndex) || parsedIndex < 1 || parsedIndex > 20) return null;
            return {
              index: parsedIndex,
              role: String(slot?.role || 'custom').trim().slice(0, 64),
              label: String(slot?.label || `Variable ${parsedIndex}`).trim().slice(0, 80),
              automateToken: String(slot?.automateToken || '{{name}}').trim().slice(0, 80),
              ...(slot?.sampleValue
                ? {
                    sampleValue: String(slot.sampleValue)
                      .replace(/[\r\n\t]+/g, ' ')
                      .replace(/\s{2,}/g, ' ')
                      .trim()
                      .slice(0, 120),
                  }
                : {}),
            };
          })
          .filter(Boolean)
      : undefined;

    const cleanDefaultTriggerEvent =
      typeof defaultTriggerEvent === 'string' && defaultTriggerEvent.trim()
        ? defaultTriggerEvent.trim().slice(0, 64)
        : undefined;

    const matches = trimmedBody.match(/\{\{\d+\}\}/g);
    const bodyVariableCount = matches ? new Set(matches).size : 0;
    const sampleRow = bodyVariableCount > 0
      ? Array.from({ length: bodyVariableCount }, (_, idx) => {
          const matchedSlot = sanitizedVariableSlots?.find((s: any) => s?.index === idx + 1);
          return matchedSlot?.sampleValue || `Sample Value ${idx + 1}`;
        })
      : undefined;

    components.push({
      type: 'BODY',
      text: trimmedBody,
      ...(requestedCat === 'AUTHENTICATION' && typeof addSecurityRecommendation === 'boolean'
        ? { add_security_recommendation: addSecurityRecommendation }
        : {}),
      ...(sampleRow ? { example: { body_text: [sampleRow] } } : {})
    });

    if (limitedTimeOffer && typeof limitedTimeOffer === 'object' && String(limitedTimeOffer.text || '').trim()) {
      components.push({
        type: 'LIMITED_TIME_OFFER',
        limited_time_offer: {
          text: String(limitedTimeOffer.text).trim().slice(0, 16),
          has_expiration: Boolean(limitedTimeOffer.has_expiration),
        },
      });
    }

    const parsedCodeExpiration = Number(codeExpirationMinutes);
    const hasAuthCodeExpiration =
      requestedCat === 'AUTHENTICATION' &&
      Number.isFinite(parsedCodeExpiration) &&
      parsedCodeExpiration > 0;

    if (hasAuthCodeExpiration) {
      components.push({
        type: 'FOOTER',
        code_expiration_minutes: Math.round(parsedCodeExpiration),
      });
    } else if (trimmedFooter) {
      components.push({
        type: 'FOOTER',
        text: trimmedFooter,
      });
    }

    const normalizedButtons: any[] = [];
    if (Array.isArray(buttons) && buttons.length > 0) {
      for (const b of buttons) {
        const btnType = String(b?.type || 'QUICK_REPLY').trim().toUpperCase();
        const btnText = String(b?.text || '').trim();
        if (!btnText && !['CATALOG', 'MPM'].includes(btnType)) continue;
        const btnObj: Record<string, any> = {
          type: btnType,
          ...(btnText ? { text: btnText } : {}),
        };
        if (btnType === 'URL') {
          const urlVal = String(b?.url || '').trim();
          if (urlVal) btnObj.url = urlVal;
          if (b?.example) {
            btnObj.example = Array.isArray(b.example) ? b.example : [String(b.example)];
          }
        } else if (btnType === 'PHONE_NUMBER') {
          const phoneVal = String(b?.phone_number ?? b?.phoneNumber ?? '').trim();
          if (phoneVal) btnObj.phone_number = phoneVal;
        } else if (btnType === 'COPY_CODE') {
          const sampleCode = String(b?.example?.[0] || b?.code || 'SAVE20').trim();
          btnObj.example = [sampleCode];
        } else if (btnType === 'FLOW') {
          if (b?.flow_id || b?.flowId) btnObj.flow_id = String(b.flow_id || b.flowId).trim();
          if (b?.flow_action) btnObj.flow_action = String(b.flow_action);
          if (b?.navigate_screen) btnObj.navigate_screen = String(b.navigate_screen);
        }
        normalizedButtons.push(btnObj);
      }
      if (normalizedButtons.length > 0) {
        components.push({
          type: 'BUTTONS',
          buttons: normalizedButtons
        });
      }
    }

    if (Array.isArray(cards) && cards.length > 0) {
      components.push({
        type: 'CAROUSEL',
        cards: cards.map((card: any) => ({
          components: Array.isArray(card?.components) ? card.components : [],
        })),
      });
    }

    // Dual-format open-window generation + Utility/Marketing intent analysis
    const dual = buildDualFormatTemplate(components);
    const intentResult = classifyTemplateCategoryIntent({
      name: cleanName,
      headerText: trimmedHeader || undefined,
      bodyText: trimmedBody,
      footerText: trimmedFooter || undefined,
      buttons: normalizedButtons,
      requestedCategory: requestedCat
    });

    const effectiveCategory: TemplateCategory =
      autoClassifyCategory && intentResult.willLikelyReclassifyToMarketing
        ? intentResult.recommendedCategory
        : requestedCat;

    const rawVert = (req.body?.vertical || req.query.vertical || req.headers['x-active-vertical']) as string | undefined;
    const vertical =
      rawVert && ['dental', 'salon', 'developer_os', 'broker_os'].includes(rawVert.trim().toLowerCase())
        ? rawVert.trim().toLowerCase()
        : undefined;

    let template = await MetaTemplate.findOneAndUpdate(
      { tenantId: tenant._id, wabaId, name: cleanName, language: cleanLanguage },
      {
        $set: {
          tenantId: tenant._id,
          ...(vertical ? { vertical } : {}),
          wabaId,
          metaTemplateId: `meta_${Date.now()}`,
          name: cleanName,
          displayName: displayName ? String(displayName).trim() : cleanName,
          language: cleanLanguage,
          category: effectiveCategory,
          requestedCategory: requestedCat,
          detectedIntentCategory: intentResult.recommendedCategory,
          categoryAutoAdjusted: effectiveCategory !== requestedCat,
          categoryWarning: intentResult.warningMessage || undefined,
          status: 'PENDING',
          components,
          bodyVariableCount,
          headerType: effectiveHeaderType,
          hasButtons: normalizedButtons.length > 0,
          plainTextBody: dual.plainTextBody,
          plainTextMenuPreview: dual.plainTextMenuPreview,
          interactiveOptions: dual.interactiveOptions,
          ...(libraryTemplateName ? { libraryTemplateName } : {}),
          ...(libraryPack ? { libraryPack } : {}),
          ...(sanitizedVariableSlots && sanitizedVariableSlots.length > 0
            ? { variableSlots: sanitizedVariableSlots }
            : {}),
          ...(cleanDefaultTriggerEvent ? { defaultTriggerEvent: cleanDefaultTriggerEvent } : {}),
          metaSubmissionStatus: 'scheduled',
          syncedAt: new Date()
        }
      },
      { upsert: true, new: true }
    );

    let submissionResult: any = null;
    if (submitToMeta && template) {
      submissionResult = await submitTemplateToMeta(tenant, template, {
        allowLibrarySubmission: Boolean(libraryTemplateName),
        allowSandboxAutoApprove: true
      });
      const refreshed = await MetaTemplate.findOne({ _id: template._id, tenantId: tenant._id });
      if (refreshed) template = refreshed;
    }

    // Simultaneously create a verified dual-format copy as a quick Snippet for open-window 1-tap composer reuse
    await Snippet.findOneAndUpdate(
      { tenantId: tenant._id, code: cleanName },
      {
        $set: {
          tenantId: tenant._id,
          code: cleanName,
          title: displayName ? displayName.trim() : cleanName,
          content: dual.plainTextMenuPreview || dual.plainTextBody || bodyText.trim(),
          category: template?.category || effectiveCategory
        }
      },
      { upsert: true, new: true }
    );

    return res.status(201).json({
      message:
        submissionResult?.categoryWarning ||
        intentResult.warningMessage ||
        'Template saved with dual plain-text menu and scheduled/submitted for Meta approval.',
      template,
      detectedIntent: intentResult,
      submission: submissionResult,
      categoryWarning: submissionResult?.categoryWarning || intentResult.warningMessage || null,
      categoryAutoAdjusted: Boolean(template?.categoryAutoAdjusted)
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Direct Meta Resumable Upload API handle generator for template headers
app.post(
  '/api/tenants/:slug/templates/upload-handle',
  requireAuth,
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  generalMediaUpload.single('file'),
  async (req, res) => {
    try {
      const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
      if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
      if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
        return res.status(403).json({ error: 'Access denied.' });
      }
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!file) {
        return res.status(400).json({ error: 'Multipart file field "file" is required.' });
      }
      const result = await uploadMetaTemplateMediaHandle({
        tenant,
        fileBuffer: file.buffer,
        fileName: file.originalname || 'template_header',
        mimeType: file.mimetype || 'image/jpeg',
      });
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message || 'Upload handle generation failed.' });
    }
  }
);

// WABA-to-WABA template migration / bulk multi-WABA cloning within the same tenant
const handleTenantTemplateWabaClone = async (req: any, res: any) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    const { sourceWabaId, targetWabaId, targetWabaIds, cloneToAllOtherWabas, templateIds } = req.body || {};
    const result = await cloneTemplatesAcrossWabas({
      tenant,
      sourceWabaId: sourceWabaId ? String(sourceWabaId) : undefined,
      targetWabaId: targetWabaId ? String(targetWabaId).trim() : undefined,
      targetWabaIds: Array.isArray(targetWabaIds) ? targetWabaIds.map(String) : undefined,
      cloneToAllOtherWabas: Boolean(cloneToAllOtherWabas),
      templateIds: Array.isArray(templateIds) ? templateIds.map(String) : undefined,
    });
    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Template migration failed.' });
  }
};

app.post(
  '/api/tenants/:slug/templates/migrate',
  requireAuth,
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  handleTenantTemplateWabaClone
);

app.post(
  '/api/tenants/:slug/templates/clone-wabas',
  requireAuth,
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  handleTenantTemplateWabaClone
);

// Pre-flight Utility vs Marketing intent analyzer + dual-format preview
app.post('/api/tenants/:slug/templates/analyze-category', requireAuth, async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const { name, headerType = 'TEXT', headerText, bodyText = '', footerText, buttons = [], category = 'UTILITY' } = req.body;
    const components: any[] = [];
    const normalizedHeaderType = String(headerType || 'NONE').trim().toUpperCase();
    if (normalizedHeaderType && normalizedHeaderType !== 'NONE') {
      if (normalizedHeaderType === 'TEXT') {
        if (headerText) {
          components.push({ type: 'HEADER', format: 'TEXT', text: headerText });
        }
      } else {
        components.push({ type: 'HEADER', format: normalizedHeaderType });
      }
    }
    components.push({ type: 'BODY', text: bodyText });
    if (footerText) {
      components.push({ type: 'FOOTER', text: footerText });
    }
    if (Array.isArray(buttons) && buttons.length > 0) {
      components.push({ type: 'BUTTONS', buttons });
    }
    const intent = classifyTemplateCategoryIntent({
      name,
      headerText,
      bodyText,
      footerText,
      buttons,
      requestedCategory: String(category).toUpperCase() as TemplateCategory
    });
    const dual = buildDualFormatTemplate(components);
    return res.status(200).json({ intent, dual });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Install a single library template or pack (`salon_core`, `meta_utility_library`, `salon_engagement`)
app.post('/api/tenants/:slug/templates/library/install', requireAuth, requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    const { templateName, pack = 'salon_core', submitToMeta = true } = req.body || {};
    const rawVert = (req.body?.vertical || req.query.vertical || req.headers['x-active-vertical']) as string | undefined;
    const vertical =
      rawVert && ['dental', 'salon', 'developer_os', 'broker_os'].includes(rawVert.trim().toLowerCase())
        ? (rawVert.trim().toLowerCase() as 'dental' | 'salon' | 'developer_os' | 'broker_os')
        : undefined;
    const result = await installLibraryTemplates({
      tenantId: tenant._id.toString(),
      templateName,
      pack,
      submitToMeta,
      vertical
    });
    return res.status(200).json({
      message: `Installed ${result.installedCount} library template(s) with dual open-window copy.`,
      ...result
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Trigger fixed Salon workflow templates provisioning & automated Meta submission
app.post('/api/tenants/:slug/templates/auto-submit-salon', requireAuth, requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    const result = await ensureAndSubmitSalonFixedTemplates(tenant._id.toString(), {
      trigger: 'manual_endpoint',
      submitToMeta: true
    });
    return res.status(200).json({
      message: 'Fixed Salon WhatsApp templates synchronized and submitted for Meta approval.',
      ...result
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/tenants/:slug/templates/:id', requireAuth, requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({
        error: 'Access denied: You cannot access or modify resources belonging to another tenant.',
        code: 'TENANT_ACCESS_DENIED'
      });
    }

    const existing = await MetaTemplate.findOne({
      $or: [
        ...(mongoose.isValidObjectId(req.params.id) ? [{ _id: req.params.id }] : []),
        { name: req.params.id }
      ],
      tenantId: tenant._id
    }).lean();
    if (!existing) return res.status(404).json({ error: 'Template not found.' });

    let nextCategory: TemplateCategory | undefined;
    if (req.body?.category !== undefined) {
      const upperCat = String(req.body.category).trim().toUpperCase() as TemplateCategory;
      if (!['MARKETING', 'UTILITY', 'AUTHENTICATION'].includes(upperCat)) {
        return res.status(400).json({
          error: 'Invalid category. Allowed values: MARKETING, UTILITY, AUTHENTICATION.'
        });
      }
      nextCategory = upperCat;
    }

    let components: any[] | undefined = Array.isArray(req.body?.components) ? req.body.components : undefined;
    if (
      !components &&
      (req.body?.bodyText !== undefined ||
        req.body?.headerText !== undefined ||
        req.body?.headerType !== undefined ||
        req.body?.footerText !== undefined ||
        req.body?.buttons !== undefined)
    ) {
      const built: any[] = [];
      const existingHeader = (existing.components || []).find((c: any) => c.type === 'HEADER');
      const existingBody = (existing.components || []).find((c: any) => c.type === 'BODY');
      const existingFooter = (existing.components || []).find((c: any) => c.type === 'FOOTER');
      const existingButtons = (existing.components || []).find((c: any) => c.type === 'BUTTONS');

      const nextHeaderType = req.body?.headerType
        ? String(req.body.headerType).trim().toUpperCase()
        : existingHeader?.format || 'NONE';
      const nextHeaderText =
        req.body?.headerText !== undefined ? String(req.body.headerText).trim() : existingHeader?.text || '';

      if (nextHeaderType && nextHeaderType !== 'NONE') {
        if (nextHeaderType === 'TEXT' && nextHeaderText) {
          built.push({ type: 'HEADER', format: 'TEXT', text: nextHeaderText.slice(0, 60) });
        } else if (['IMAGE', 'VIDEO', 'DOCUMENT', 'LOCATION'].includes(nextHeaderType)) {
          built.push({
            type: 'HEADER',
            format: nextHeaderType,
            ...(existingHeader?.example ? { example: existingHeader.example } : {}),
          });
        }
      }

      const nextBodyText =
        req.body?.bodyText !== undefined ? String(req.body.bodyText).trim() : existingBody?.text || '';
      if (!nextBodyText) {
        return res.status(400).json({ error: 'Template bodyText cannot be empty.' });
      }
      if (nextBodyText.length > 1024) {
        return res.status(400).json({ error: 'Template body text cannot exceed 1024 characters.' });
      }
      built.push({ type: 'BODY', text: nextBodyText });

      const nextFooter =
        req.body?.footerText !== undefined ? String(req.body.footerText).trim() : existingFooter?.text || '';
      if (nextFooter) {
        built.push({ type: 'FOOTER', text: nextFooter.slice(0, 60) });
      }

      if (Array.isArray(req.body?.buttons)) {
        if (req.body.buttons.length > 0) {
          built.push({ type: 'BUTTONS', buttons: req.body.buttons });
        }
      } else if (existingButtons?.buttons?.length) {
        built.push(existingButtons);
      }

      components = built;
    }

    const result = await editTemplateOnMeta({
      tenantId: tenant._id.toString(),
      templateId: req.params.id,
      components,
      category: nextCategory,
      displayName: req.body?.displayName,
    });

    return res.status(200).json({
      message: result.liveMetaUpdated
        ? 'Template edit submitted to Meta Graph API and persisted locally.'
        : 'Template updated in local library.',
      template: result.template,
      liveMetaUpdated: result.liveMetaUpdated,
      categoryWarning: result.template?.categoryWarning || null,
      categoryAutoAdjusted: Boolean(result.template?.categoryAutoAdjusted),
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

app.delete('/api/tenants/:slug/templates/:id', requireAuth, requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({
        error: 'Access denied: You cannot access or modify resources belonging to another tenant.',
        code: 'TENANT_ACCESS_DENIED'
      });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid template ID.' });
    }

    const tpl = await MetaTemplate.findOne({
      _id: req.params.id,
      tenantId: tenant._id
    });

    if (!tpl) return res.status(404).json({ error: 'Template not found.' });

    if (tpl.isFixedSystemTemplate) {
      return res.status(403).json({
        error: 'System workflow templates cannot be deleted.'
      });
    }

    // Best-effort Meta Graph API deletion when live WABA credentials exist
    const isLiveChannel = (c?: { wabaId?: string; accessToken?: string }) => {
      const token = resolveChannelAccessToken(c);
      return Boolean(
        c?.wabaId &&
        !c.wabaId.startsWith('waba_mock') &&
        token &&
        !token.startsWith('mock_') &&
        !token.includes('Demo')
      );
    };
    const liveChannel =
      tenant.channels?.find((c) => c.wabaId === tpl.wabaId && isLiveChannel(c)) ||
      tenant.channels?.find((c) => isLiveChannel(c));

    let metaDeleteWarning: string | null = null;
    if (liveChannel) {
      try {
        const hsmParam =
          tpl.metaTemplateId && String(tpl.metaTemplateId).trim()
            ? `&hsm_id=${encodeURIComponent(String(tpl.metaTemplateId).trim())}`
            : '';
        const metaGraphVersion = (process.env.META_GRAPH_API_VERSION || 'v24.0').trim() || 'v24.0';
        await axios.delete(
          `https://graph.facebook.com/${metaGraphVersion}/${liveChannel.wabaId}/message_templates?name=${encodeURIComponent(tpl.name)}${hsmParam}`,
          {
            headers: { Authorization: `Bearer ${resolveChannelAccessToken(liveChannel)}` },
            timeout: 8000
          }
        );
      } catch (metaDelErr: any) {
        const metaErrData = metaDelErr?.response?.data?.error;
        const metaMsg = metaErrData?.error_user_msg || metaErrData?.message || metaDelErr?.message || 'Meta template deletion failed.';
        const isNotFoundOnMeta =
          metaDelErr?.response?.status === 404 ||
          Number(metaErrData?.error_subcode) === 2388001 ||
          String(metaMsg).toLowerCase().includes('does not exist') ||
          String(metaMsg).toLowerCase().includes('not found');
        if (!isNotFoundOnMeta) {
          console.error(`[Template Delete] Meta Graph API deletion failed for "${tpl.name}":`, metaMsg);
          return res.status(502).json({
            error: `Failed to delete template on Meta: ${metaMsg}`,
            code: 'META_TEMPLATE_DELETE_FAILED',
            metaError: metaErrData || { message: metaMsg },
          });
        }
        metaDeleteWarning = metaMsg;
        console.warn(`[Template Delete] Meta template "${tpl.name}" already absent:`, metaMsg);
      }
    }

    await MetaTemplate.deleteOne({ _id: tpl._id, tenantId: tenant._id });

    // Delete any linked dual Snippet record when no other language variant remains
    const remainingCount = await MetaTemplate.countDocuments({
      tenantId: tenant._id,
      name: tpl.name
    });
    if (remainingCount === 0) {
      await Snippet.deleteOne({ tenantId: tenant._id, code: tpl.name }).catch((err: any) => {
        console.warn(`[Template Delete] Failed removing linked snippet "${tpl.name}":`, err.message);
      });
    }

    return res.status(200).json({
      message: 'Template removed successfully.',
      ...(metaDeleteWarning ? { warning: metaDeleteWarning } : {}),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/tenants/:slug/templates/sync', requireAuth, requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({
        error: 'Access denied: You cannot access or modify resources belonging to another tenant.',
        code: 'TENANT_ACCESS_DENIED'
      });
    }

    const normalizeSyncVertical = (val?: unknown): DemoOsVertical | null => {
      const s = typeof val === 'string' ? val.trim().toLowerCase() : '';
      if (s === 'dental' || s === 'clinic') return 'dental';
      if (s === 'salon') return 'salon';
      if (s === 'developer_os' || s === 'real_estate') return 'developer_os';
      if (s === 'broker_os') return 'broker_os';
      return null;
    };
    const rawVert = (req.body?.vertical || req.query.vertical || req.headers['x-active-vertical']) as string | undefined;
    const vertical: DemoOsVertical =
      normalizeSyncVertical(rawVert) || normalizeSyncVertical(tenant.vertical) || 'salon';

    const syncWabaIds = Array.from(
      new Set(
        (tenant.channels || [])
          .filter((c: any) => c.status !== 'disconnected' && c.wabaId)
          .map((c: any) => String(c.wabaId).trim())
          .filter(Boolean)
      )
    );
    const targetWabas = syncWabaIds.length > 0 ? syncWabaIds : ['waba_mock_001'];
    for (const targetWabaId of targetWabas) {
      await seedDefaultTemplatesIfEmpty(tenant._id.toString(), targetWabaId, vertical);
    }
    if (vertical === 'salon') {
      await ensureAndSubmitSalonFixedTemplates(tenant._id.toString(), {
        trigger: 'templates_sync',
        submitToMeta: true
      });
    }
    const hasLiveChannel = tenant.channels?.some((c) => {
      const token = resolveChannelAccessToken(c);
      return c.wabaId && !c.wabaId.startsWith('waba_mock') && token && !token.startsWith('mock_') && !token.includes('Demo');
    });

    let metaSyncResult: { synced: number; errors: number; warnings: string[] } | null = null;
    const syncWarnings: string[] = [];
    if (hasLiveChannel) {
      try {
        metaSyncResult = await syncTenantTemplates(tenant._id.toString(), vertical);
        if (metaSyncResult.warnings.length > 0) {
          syncWarnings.push(...metaSyncResult.warnings);
        }
      } catch (syncErr: any) {
        syncWarnings.push(syncErr.message || 'Meta template sync encountered an error.');
      }
    }

    const countQuery: any = { tenantId: tenant._id };
    if (vertical === 'dental') {
      countQuery.$or = [{ vertical: 'dental' }, { vertical: { $exists: false } }];
    } else {
      countQuery.vertical = vertical;
    }
    const count = await MetaTemplate.countDocuments(countQuery);

    const syncErrorCount = metaSyncResult?.errors ?? (syncWarnings.length > 0 ? syncWarnings.length : 0);
    const hasWarnings = syncWarnings.length > 0 || syncErrorCount > 0;

    return res.status(200).json({
      message: hasWarnings
        ? `Template sync completed with warnings: ${syncWarnings[0] || `${syncErrorCount} error(s) during Meta sync.`}`
        : 'Templates successfully synchronized with Meta WhatsApp Business Account.',
      synced: count,
      metaSynced: metaSyncResult?.synced ?? 0,
      errors: syncErrorCount,
      warnings: syncWarnings
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 17. TENANT WALLET TRANSACTION LEDGER ──────────────────────────────────────
app.get('/api/tenants/:slug/wallet/transactions', requireAuth, async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
    const skip = (page - 1) * limit;

    const [transactions, total] = await Promise.all([
      WalletTransaction.find({ tenantId: tenant._id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      WalletTransaction.countDocuments({ tenantId: tenant._id })
    ]);

    return res.status(200).json({
      transactions,
      total,
      page,
      limit,
      currentBalance: tenant.wallet.balance
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 18. APPOINTMENT & VISIT SLOT AVAILABILITY (Universal Calendar Engine) ─────
app.get('/api/tenants/:slug/slots', requireAuth, async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const { resourceId, date, startHour, endHour, slotDurationMinutes, bufferMinutes } = req.query;
    if (!resourceId || !date) {
      return res.status(400).json({ error: 'resourceId and date query parameters are required.' });
    }

    const targetDate = new Date(date as string);
    if (isNaN(targetDate.getTime())) {
      return res.status(400).json({ error: 'Invalid date format.' });
    }

    const slots = await getAvailableSlots({
      tenantId: tenant._id.toString(),
      resourceId: resourceId as string,
      date: targetDate,
      startHour: startHour ? parseInt(startHour as string) : undefined,
      endHour: endHour ? parseInt(endHour as string) : undefined,
      slotDurationMinutes: slotDurationMinutes ? parseInt(slotDurationMinutes as string) : undefined,
      bufferMinutes: bufferMinutes ? parseInt(bufferMinutes as string) : undefined
    });

    return res.status(200).json({ resourceId, date: targetDate.toISOString(), slots, count: slots.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 18b. APPOINTMENT RESERVATION & AUTO-CONFIRMATION ──────────────────────────
app.post('/api/tenants/:slug/slots/reserve', requireAuth, async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const {
      customerId,
      customerPhone,
      customerName = 'Customer',
      resourceId = 'staff_primary',
      resourceName = 'Senior Specialist',
      serviceName = 'Consultation',
      startTime,
      durationMinutes = 30,
      notes
    } = req.body;

    if (!startTime) {
      return res.status(400).json({ error: 'startTime is required.' });
    }

    let customer = null;
    if (customerId) {
      customer = await Customer.findOne({ _id: customerId, tenantId: tenant._id });
    } else if (customerPhone) {
      customer = await Customer.findOne({ phone: customerPhone, tenantId: tenant._id });
    }

    if (!customer) {
      customer = await Customer.create({
        tenantId: tenant._id,
        phone: customerPhone || '+919876543210',
        name: customerName,
        chatStatus: 'open'
      });
    }

    const holdResult = await holdSlot({
      tenantId: tenant._id.toString(),
      customerId: customer._id.toString(),
      customerPhone: customer.phone || customer.whatsappUsername || customer.bsuid || '',
      resourceId,
      resourceName,
      serviceName,
      startTime: new Date(startTime),
      durationMinutes: Number(durationMinutes),
      notes
    });

    if (!holdResult.success || !holdResult.reservation) {
      return res.status(400).json({ error: holdResult.error || 'Selected slot is no longer available.' });
    }

    const confirmed = await confirmReservation(holdResult.reservation._id.toString());

    // Send confirmation message via WhatsApp smart interceptor
    try {
      const formattedSlot = new Date(startTime).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short'
      });
      await sendWhatsAppSmartMessage({
        tenantId: tenant._id.toString(),
        customerId: customer._id.toString(),
        customText: `Appointment confirmed with ${resourceName} for ${serviceName} on ${formattedSlot}. Reference ID: ${confirmed?._id}`
      });
    } catch (msgErr) {
      console.warn('Could not dispatch appointment confirmation WhatsApp message:', msgErr);
    }

    return res.status(200).json({
      success: true,
      reservation: confirmed,
      message: 'Appointment successfully confirmed and scheduled.'
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 19. TENANT AI MODEL & KNOWLEDGE BASE CONFIGURATION ────────────────────────
app.get('/api/tenants/:slug/ai-config', requireAuth, async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    return res.status(200).json({
      aiConfig: sanitizeAiConfigResponse(tenant.aiConfig)
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.put('/api/tenants/:slug/ai-config', requireAuth, requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    applyAiConfigUpdates(tenant, req.body || {});
    await tenant.save();
    await invalidateTenantCache(tenant);

    return res.status(200).json({
      message: 'AI Model & Knowledge Base configuration updated.',
      aiConfig: sanitizeAiConfigResponse(tenant.aiConfig)
    });
  } catch (err: any) {
    const status = Number(err?.status) || (String(err?.message || '').includes('Custom AI endpoint') ? 400 : 500);
    return res.status(status).json({ error: err.message });
  }
});

// ── 18b. UNIFIED TENANT OPERATIONAL, PAYMENTS & OPERATING HOURS SETTINGS ─────
const maskSecret = (val?: string) => (val ? `••••••••${val.slice(-4)}` : '');

app.get('/api/tenants/:slug/export', requireAuth, requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const rawSlug = String(req.params.slug || '').toLowerCase();
    const tenant =
      (mongoose.Types.ObjectId.isValid(rawSlug) ? await Tenant.findById(rawSlug) : null) ||
      (await Tenant.findOne({ slug: rawSlug }));
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });
    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied to this workspace.' });
    }
    if (String(tenant.vertical || '').toLowerCase() === 'salon') {
      const { loadSalonTenantCapabilities } = await import('./core/salon/salonTierAndRoleGuards');
      const caps = await loadSalonTenantCapabilities(String(tenant._id));
      if (!caps.features.fullTenantBackupExport) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          feature: 'fullTenantBackupExport',
          currentTier: caps.id,
          requiredTier: 'ultra',
          error: 'Full tenant archive backup export requires Salon Ultra or Custom.',
        });
      }
    }
    const { exportTenantDataArchive } = await import('./core/tenant/tenantExportService');
    const bundle = await exportTenantDataArchive(String(tenant._id), { includeR2Listing: true });
    return res.status(200).json({ success: true, bundle });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Tenant export failed.' });
  }
});

app.get('/api/tenants/:slug/settings', requireAuth, async (req, res) => {
  try {
    const rawSlug = String(req.params.slug || '').toLowerCase();
    const tenant =
      (mongoose.Types.ObjectId.isValid(rawSlug) ? await Tenant.findById(rawSlug) : null) ||
      (await Tenant.findOne({ slug: rawSlug }));
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const reqBranchId = typeof req.query.branchId === 'string' && req.query.branchId.trim() ? req.query.branchId.trim() : 'main';
    const normalizedReqBranch = normalizeSalonBranchId(reqBranchId);
    const isAllBranchScope = normalizedReqBranch === 'all';
    const normalizedSalonBranch = isAllBranchScope ? 'main' : normalizedReqBranch;
    const activeVert = String(req.headers['x-active-vertical'] || tenant.vertical || '').toLowerCase();
    const tenantIdStr = tenant._id.toString();
    const isSpecificBranch = !isAllBranchScope && !isPrimarySalonBranchId(normalizedSalonBranch);

    let salonFallback: any = null;
    let dentalBranch: any = null;
    try {
      const targetIds = tenant.slug === 'tharo-demo' ? [tenantIdStr, 'tharo-demo'] : [tenantIdStr];
      const { default: SalonSettingsModel } = await import('./models/salon/SalonSettings');
      const branchCandidates = isPrimarySalonBranchId(normalizedSalonBranch)
        ? [normalizedSalonBranch, 'branch_sal_calicut', 'main']
        : [normalizedSalonBranch, reqBranchId];
      salonFallback = await SalonSettingsModel.findOne({
        tenantId: { $in: targetIds },
        branchId: { $in: Array.from(new Set(branchCandidates)) }
      }).lean();

      if (!isAllBranchScope) {
        const { default: DentalBranch } = await import('./models/dental/DentalBranch');
        dentalBranch = await DentalBranch.findOne({
          tenantId: tenantIdStr,
          branchId: reqBranchId,
          isActive: true
        }).lean();
      }
    } catch {}

    const primaryBranchDoc = activeVert === 'dental' ? (dentalBranch || salonFallback) : (salonFallback || dentalBranch);
    const secondaryBranchDoc = activeVert === 'dental' ? salonFallback : dentalBranch;

    const effectiveBusinessHours =
      (salonFallback?.businessHours?.start ? salonFallback.businessHours : null) ||
      tenant.settings?.businessHours || {
        start: '09:00',
        end: '20:00',
        timezone: 'Asia/Kolkata'
      };

    const effectiveWeeklyOffDays = isSpecificBranch
      ? Array.isArray(salonFallback?.weeklyOffDays)
        ? salonFallback.weeklyOffDays
        : tenant.settings?.weeklyOffDays || []
      : (salonFallback?.weeklyOffDays?.length ? salonFallback.weeklyOffDays : tenant.settings?.weeklyOffDays) || [];

    const effectiveHolidays = isSpecificBranch
      ? Array.isArray(salonFallback?.holidays)
        ? salonFallback.holidays
        : tenant.settings?.holidays || []
      : (salonFallback?.holidays?.length ? salonFallback.holidays : tenant.settings?.holidays) || [];

    const effectiveUpiVpa = isSpecificBranch
      ? primaryBranchDoc?.upiVpa || secondaryBranchDoc?.upiVpa || tenant.paymentGateways?.upiDirect?.vpa || ''
      : primaryBranchDoc?.upiVpa || secondaryBranchDoc?.upiVpa || tenant.paymentGateways?.upiDirect?.vpa || '';

    const effectivePayeeName = isSpecificBranch
      ? primaryBranchDoc?.payeeName || primaryBranchDoc?.branchName || primaryBranchDoc?.legalEntityName || primaryBranchDoc?.name || secondaryBranchDoc?.branchName || tenant.paymentGateways?.upiDirect?.payeeName || tenant.name
      : tenant.paymentGateways?.upiDirect?.payeeName || primaryBranchDoc?.payeeName || primaryBranchDoc?.branchName || tenant.name;

    const effectiveGstin = isSpecificBranch
      ? primaryBranchDoc?.gstin ?? secondaryBranchDoc?.gstin ?? tenant.invoicing?.gstin ?? ''
      : primaryBranchDoc?.gstin || secondaryBranchDoc?.gstin || tenant.invoicing?.gstin || '';

    const effectiveLegalName = isSpecificBranch
      ? primaryBranchDoc?.legalEntityName || primaryBranchDoc?.branchName || primaryBranchDoc?.name || secondaryBranchDoc?.branchName || tenant.invoicing?.legalName || tenant.name
      : tenant.invoicing?.legalName || primaryBranchDoc?.branchName || primaryBranchDoc?.legalEntityName || tenant.name;

    const effectiveAddress = isSpecificBranch
      ? primaryBranchDoc?.address || secondaryBranchDoc?.address || tenant.invoicing?.address || ''
      : tenant.invoicing?.address || primaryBranchDoc?.address || secondaryBranchDoc?.address || '';

    const effectivePhone = isSpecificBranch
      ? primaryBranchDoc?.phone || secondaryBranchDoc?.phone || tenant.invoicing?.phone || ''
      : tenant.invoicing?.phone || primaryBranchDoc?.phone || secondaryBranchDoc?.phone || '';

    const effectiveEmail = isSpecificBranch
      ? primaryBranchDoc?.email || secondaryBranchDoc?.email || tenant.invoicing?.email || ''
      : tenant.invoicing?.email || primaryBranchDoc?.email || secondaryBranchDoc?.email || '';

    return res.status(200).json({
      settings: {
        slaThresholdMinutes: tenant.settings?.slaThresholdMinutes ?? 15,
        slaAlertsEnabled: tenant.settings?.slaAlertsEnabled ?? true,
        slaEscalationPhone: tenant.settings?.slaEscalationPhone || '',
        slaAutoWebhookEnabled: tenant.settings?.slaAutoWebhookEnabled ?? true,
        autoAssignPolicy: tenant.settings?.autoAssignPolicy ?? 'round_robin',
        roundRobinOnlineOnly: Boolean(tenant.settings?.roundRobinOnlineOnly),
        multiNumberEnabled: Boolean(tenant.settings?.multiNumberEnabled),
        allowMemberSelfConnectWhatsapp: tenant.settings?.allowMemberSelfConnectWhatsapp !== false,
        leadAssignmentEnabled: Boolean(tenant.settings?.leadAssignmentEnabled),
        chatVisibilityMode: tenant.settings?.chatVisibilityMode || 'all_team',
        slaAutoReassignEnabled: Boolean(tenant.settings?.slaAutoReassignEnabled),
        slaReassignMinutes: tenant.settings?.slaReassignMinutes ?? 5,
        missedCallWhatsappFallbackEnabled: tenant.settings?.missedCallWhatsappFallbackEnabled !== false,
        missedCallFallbackDelaySec: tenant.settings?.missedCallFallbackDelaySec ?? 10,
        quickReplyPresets: Array.isArray(tenant.settings?.quickReplyPresets)
          ? tenant.settings.quickReplyPresets
          : [],
        humanTakeoverMuteMinutes: tenant.settings?.humanTakeoverMuteMinutes ?? 45,
        afterHoursAutoReplyEnabled: Boolean(tenant.settings?.afterHoursAutoReplyEnabled),
        afterHoursMessage: tenant.settings?.afterHoursMessage || '',
        twoFactorEnabled: Boolean(tenant.settings?.twoFactorEnabled),
        supportAccessAllowed: Boolean(tenant.settings?.supportAccessAllowed),
        campaignRequireApproval: Boolean(tenant.settings?.campaignRequireApproval),
        salonPolicy: mergeSalonPolicyHierarchy(
          (tenant.settings as any)?.salonPolicy || null,
          !isAllBranchScope ? (salonFallback?.salonPolicy || null) : null
        ),
        weeklyOffDays: effectiveWeeklyOffDays,
        holidays: effectiveHolidays,
        defaultSlotDurationMinutes:
          salonFallback?.defaultSlotDurationMinutes ??
          tenant.settings?.defaultSlotDurationMinutes ??
          30,
        defaultCapacityCount:
          salonFallback?.defaultCapacityCount ??
          dentalBranch?.chairsCount ??
          tenant.settings?.defaultCapacityCount ??
          3,
        businessHours: effectiveBusinessHours,
        reviewUrl:
          salonFallback?.googleProfile?.reviewUrl ||
          (tenant as any).ecosystemConnectors?.googleReviews?.reviewUrl ||
          '',
        googleProfile: salonFallback?.googleProfile || {
          reviewUrl: (tenant as any).ecosystemConnectors?.googleReviews?.reviewUrl || '',
          placeId: (tenant as any).ecosystemConnectors?.googleReviews?.placeId || '',
        },
      },
      widgetConfig: {
        enabled: Boolean(tenant.widgetConfig?.enabled),
        accentColor: tenant.widgetConfig?.accentColor || '#25D366',
        welcomeText: tenant.widgetConfig?.welcomeText || 'Hi! Chat with us on WhatsApp.',
        position: tenant.widgetConfig?.position || 'bottom-right',
      },
      aiConfig: sanitizeAiConfigResponse(tenant.aiConfig),
      paymentGateways: {
        upiDirect: {
          enabled: tenant.paymentGateways?.upiDirect?.enabled ?? true,
          vpa: effectiveUpiVpa,
          payeeName: effectivePayeeName
        },
        razorpay: {
          enabled: Boolean(tenant.paymentGateways?.razorpay?.enabled),
          keyId: tenant.paymentGateways?.razorpay?.keyId || '',
          keySecretMasked: maskSecret(tenant.paymentGateways?.razorpay?.keySecret),
          webhookSecretMasked: maskSecret(tenant.paymentGateways?.razorpay?.webhookSecret),
          hasKeySecret: Boolean(tenant.paymentGateways?.razorpay?.keySecret),
          hasWebhookSecret: Boolean(tenant.paymentGateways?.razorpay?.webhookSecret)
        }
      },
      invoicing: {
        gstin: effectiveGstin,
        legalName: effectiveLegalName,
        address: effectiveAddress,
        phone: effectivePhone,
        email: effectiveEmail,
        invoicePrefix: tenant.invoicing?.invoicePrefix || 'TH-INV',
        defaultTaxRate: tenant.invoicing?.defaultTaxRate ?? 18,
        receiptFooterText: tenant.invoicing?.receiptFooterText || ''
      },
      unimplementedSalonPolicyKeys: [...UNIMPLEMENTED_SALON_POLICY_KEYS],
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.put('/api/tenants/:slug/settings', requireAuth, async (req, res) => {
  try {
    const rawSlug = String(req.params.slug || '').toLowerCase();
    const tenant =
      (mongoose.Types.ObjectId.isValid(rawSlug) ? await Tenant.findById(rawSlug) : null) ||
      (await Tenant.findOne({ slug: rawSlug }));
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const { settings, aiConfig, paymentGateways, invoicing, widgetConfig, branchId, googleProfile: bodyGoogleProfile, reviewUrl: bodyReviewUrl, ecosystemConnectors: bodyEcosystem, salonPolicy: bodySalonPolicy } = req.body || {};
    const incomingSalonPolicy =
      settings?.salonPolicy && typeof settings.salonPolicy === 'object'
        ? settings.salonPolicy
        : bodySalonPolicy && typeof bodySalonPolicy === 'object'
          ? bodySalonPolicy
          : undefined;

    const isAdminOrSuper = req.user!.role === 'SUPER_ADMIN' || req.user!.role === 'TENANT_ADMIN';
    if (!isAdminOrSuper) {
      const settingsKeys = settings && typeof settings === 'object' ? Object.keys(settings) : [];
      const isQuickReplyPresetOnly =
        req.user!.role === 'AGENT' &&
        !aiConfig &&
        !paymentGateways &&
        !invoicing &&
        !widgetConfig &&
        !bodySalonPolicy &&
        settingsKeys.length > 0 &&
        settingsKeys.every((k) => k === 'quickReplyPresets');
      if (!isQuickReplyPresetOnly) {
        return res.status(403).json({
          error: 'Access denied. Only Tenant Admins or Super Admins can modify tenant settings, AI config, or payment gateways.',
          code: 'TENANT_ADMIN_REQUIRED',
        });
      }
    }
    if (
      settings &&
      typeof settings === 'object' &&
      settings.quickReplyPresets !== undefined &&
      req.user?.role === 'VIEWER'
    ) {
      return res.status(403).json({
        error: 'Access denied: Read-only accounts cannot overwrite quick reply presets.',
        code: 'VIEWER_FORBIDDEN',
      });
    }
    const normalizedReqBranch =
      typeof branchId === 'string' && branchId.trim() && branchId !== 'all'
        ? normalizeSalonBranchId(branchId.trim())
        : 'main';
    const isPrimaryBranch = !branchId || branchId === 'all' || isPrimarySalonBranchId(normalizedReqBranch);

    let dentalPrimaryCheck: any = null;
    if (!isPrimaryBranch && branchId && branchId !== 'all') {
      try {
        const { default: DentalBranch } = await import('./models/dental/DentalBranch');
        dentalPrimaryCheck = await DentalBranch.findOne({
          tenantId: tenant._id.toString(),
          branchId: String(branchId)
        }).select('isPrimary').lean();
      } catch {}
    }
    const updateGlobalBranchDefaults = isPrimaryBranch || Boolean(dentalPrimaryCheck?.isPrimary);

    const normalizedWeeklyOffs = Array.isArray(settings?.weeklyOffDays)
      ? settings.weeklyOffDays.map((d: any) => Number(d)).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6)
      : undefined;
    if (Array.isArray(settings?.holidays)) {
      const inverted = findInvertedHalfDayHoliday(settings.holidays);
      if (inverted) {
        return res.status(400).json({
          error: `Half-day closure end time (${inverted.closedTo}) must be after start time (${inverted.closedFrom}) for ${inverted.name || inverted.date}.`,
          code: 'INVALID_HALF_DAY_RANGE',
        });
      }
    }
    const normalizedHolidays = Array.isArray(settings?.holidays)
      ? normalizeHolidaysInput(settings.holidays)
      : undefined;

    if (settings && typeof settings === 'object') {
      if (settings.slaThresholdMinutes !== undefined) tenant.settings.slaThresholdMinutes = Number(settings.slaThresholdMinutes);
      if (settings.slaAlertsEnabled !== undefined) tenant.settings.slaAlertsEnabled = Boolean(settings.slaAlertsEnabled);
      if (settings.slaEscalationPhone !== undefined) tenant.settings.slaEscalationPhone = String(settings.slaEscalationPhone || '').trim().slice(0, 32);
      if (settings.slaAutoWebhookEnabled !== undefined) tenant.settings.slaAutoWebhookEnabled = Boolean(settings.slaAutoWebhookEnabled);
      if (settings.autoAssignPolicy !== undefined) tenant.settings.autoAssignPolicy = settings.autoAssignPolicy;
      if (settings.roundRobinOnlineOnly !== undefined) tenant.settings.roundRobinOnlineOnly = Boolean(settings.roundRobinOnlineOnly);
      if (settings.multiNumberEnabled !== undefined) tenant.settings.multiNumberEnabled = Boolean(settings.multiNumberEnabled);
      if (settings.allowMemberSelfConnectWhatsapp !== undefined) {
        tenant.settings.allowMemberSelfConnectWhatsapp = Boolean(settings.allowMemberSelfConnectWhatsapp);
      }
      if (settings.leadAssignmentEnabled !== undefined) tenant.settings.leadAssignmentEnabled = Boolean(settings.leadAssignmentEnabled);
      if (
        settings.chatVisibilityMode !== undefined &&
        ['all_team', 'assigned_and_collaborating', 'assigned_and_unassigned', 'channel_only'].includes(
          String(settings.chatVisibilityMode)
        )
      ) {
        tenant.settings.chatVisibilityMode = settings.chatVisibilityMode;
      }
      if (settings.slaAutoReassignEnabled !== undefined) {
        tenant.settings.slaAutoReassignEnabled = Boolean(settings.slaAutoReassignEnabled);
      }
      if (settings.slaReassignMinutes !== undefined) {
        tenant.settings.slaReassignMinutes = Math.max(1, Math.min(240, Math.round(Number(settings.slaReassignMinutes) || 5)));
      }
      if (Array.isArray(settings.quickReplyPresets) && req.user?.role !== 'VIEWER') {
        tenant.settings.quickReplyPresets = settings.quickReplyPresets
          .filter((q: any) => q && typeof q.title === 'string' && typeof q.text === 'string' && q.title.trim() && q.text.trim())
          .slice(0, 30)
          .map((q: any, idx: number) => ({
            id: String(q.id || `qr_${Date.now()}_${idx}`).slice(0, 48),
            title: String(q.title).trim().slice(0, 40),
            tone: String(q.tone || 'Custom').trim().slice(0, 28) || 'Custom',
            text: String(q.text).trim().slice(0, 1024),
          }));
      }
      if (settings.missedCallWhatsappFallbackEnabled !== undefined) {
        tenant.settings.missedCallWhatsappFallbackEnabled = Boolean(settings.missedCallWhatsappFallbackEnabled);
      }
      if (settings.missedCallFallbackDelaySec !== undefined) {
        tenant.settings.missedCallFallbackDelaySec = Math.max(0, Math.min(600, Math.round(Number(settings.missedCallFallbackDelaySec) || 10)));
      }
      // Backend-only WhatsApp Calling eligibility: only platform SUPER_ADMIN may flip this flag
      if (settings.whatsappCallingEligible !== undefined && req.user?.role === 'SUPER_ADMIN') {
        tenant.settings.whatsappCallingEligible = Boolean(settings.whatsappCallingEligible);
      }
      if (Array.isArray(settings.routingRules)) {
        const cleanRules: Array<{ language?: string; project?: string; agentId: mongoose.Types.ObjectId }> = [];
        for (const rule of settings.routingRules.slice(0, 50)) {
          if (!rule || !mongoose.Types.ObjectId.isValid(String(rule.agentId))) continue;
          const language = String(rule.language || '').trim().slice(0, 40);
          const project = String(rule.project || '').trim().slice(0, 80);
          if (!language && !project) continue;
          cleanRules.push({
            ...(language ? { language } : {}),
            ...(project ? { project } : {}),
            agentId: new mongoose.Types.ObjectId(String(rule.agentId)),
          });
        }
        tenant.settings.routingRules = cleanRules as any;
      }
      if (settings.humanTakeoverMuteMinutes !== undefined) {
        const parsedMute = Number(settings.humanTakeoverMuteMinutes);
        tenant.settings.humanTakeoverMuteMinutes =
          parsedMute === 0 ? 0 : Math.max(5, Math.min(480, parsedMute || 45));
      }
      if (settings.afterHoursAutoReplyEnabled !== undefined) {
        tenant.settings.afterHoursAutoReplyEnabled = Boolean(settings.afterHoursAutoReplyEnabled);
      }
      if (settings.afterHoursMessage !== undefined) {
        tenant.settings.afterHoursMessage = String(settings.afterHoursMessage).slice(0, 1000);
      }
      if (settings.twoFactorEnabled !== undefined) {
        tenant.settings.twoFactorEnabled = Boolean(settings.twoFactorEnabled);
      }
      if (settings.supportAccessAllowed !== undefined) {
        tenant.settings.supportAccessAllowed = Boolean(settings.supportAccessAllowed);
      }
      if (settings.campaignRequireApproval !== undefined) {
        tenant.settings.campaignRequireApproval = Boolean(settings.campaignRequireApproval);
      }
      if (updateGlobalBranchDefaults && incomingSalonPolicy) {
        (tenant.settings as any).salonPolicy = sanitizeSalonPolicyPatch(
          incomingSalonPolicy,
          ((tenant.settings as any).salonPolicy || {}) as any
        );
        tenant.markModified('settings');
      }
      if (updateGlobalBranchDefaults) {
        if (normalizedWeeklyOffs !== undefined) {
          tenant.settings.weeklyOffDays = normalizedWeeklyOffs;
        }
        if (normalizedHolidays !== undefined) {
          tenant.settings.holidays = normalizedHolidays;
        }
        if (settings.defaultSlotDurationMinutes !== undefined) {
          tenant.settings.defaultSlotDurationMinutes = Math.max(10, Math.min(240, Number(settings.defaultSlotDurationMinutes) || 30));
        }
        if (settings.defaultCapacityCount !== undefined) {
          tenant.settings.defaultCapacityCount = Math.max(1, Math.min(50, Number(settings.defaultCapacityCount) || 3));
        }
        if (settings.businessHours && typeof settings.businessHours === 'object') {
          tenant.settings.businessHours = {
            start: String(settings.businessHours.start || tenant.settings.businessHours?.start || '09:00'),
            end: String(settings.businessHours.end || tenant.settings.businessHours?.end || '20:00'),
            timezone: String(settings.businessHours.timezone || tenant.settings.businessHours?.timezone || 'Asia/Kolkata')
          };
        }
      }
    }

    if (aiConfig && typeof aiConfig === 'object') {
      if (
        String(tenant.vertical || '').toLowerCase() === 'salon' &&
        (aiConfig.keyMode === 'byok' || aiConfig.keyMode === 'custom_key')
      ) {
        const { loadSalonTenantCapabilities } = await import('./core/salon/salonTierAndRoleGuards');
        const caps = await loadSalonTenantCapabilities(String(tenant._id));
        if (!caps.features.byokAiKeys) {
          return res.status(403).json({
            success: false,
            code: 'PLAN_UPGRADE_REQUIRED',
            requiredTier: 'ultra',
            currentTier: caps.id,
            feature: 'byokAiKeys',
            error: 'BYOK custom AI keys require Salon Ultra or Custom.',
          });
        }
      }
      applyAiConfigUpdates(tenant, aiConfig);
    }

    if (paymentGateways && typeof paymentGateways === 'object') {
      if (!tenant.paymentGateways) tenant.paymentGateways = {};
      const vaultStatus = getPaymentVaultStatus(tenant);
      const upiChanged = Boolean(
        paymentGateways.upiDirect &&
        (
          (paymentGateways.upiDirect.enabled !== undefined && Boolean(paymentGateways.upiDirect.enabled) !== Boolean(tenant.paymentGateways.upiDirect?.enabled ?? true)) ||
          (updateGlobalBranchDefaults && paymentGateways.upiDirect.vpa !== undefined && String(paymentGateways.upiDirect.vpa).trim() !== String(tenant.paymentGateways.upiDirect?.vpa || '')) ||
          (updateGlobalBranchDefaults && paymentGateways.upiDirect.payeeName !== undefined && String(paymentGateways.upiDirect.payeeName).trim() !== String(tenant.paymentGateways.upiDirect?.payeeName || ''))
        )
      );
      const rzpChanged = Boolean(
        paymentGateways.razorpay &&
        (
          (paymentGateways.razorpay.enabled !== undefined && Boolean(paymentGateways.razorpay.enabled) !== Boolean(tenant.paymentGateways.razorpay?.enabled)) ||
          (paymentGateways.razorpay.keyId !== undefined && String(paymentGateways.razorpay.keyId).trim() !== String(tenant.paymentGateways.razorpay?.keyId || '')) ||
          (paymentGateways.razorpay.keySecret && !String(paymentGateways.razorpay.keySecret).startsWith('••')) ||
          (paymentGateways.razorpay.webhookSecret && !String(paymentGateways.razorpay.webhookSecret).startsWith('••'))
        )
      );
      if (vaultStatus.isEffectivelyLocked && (upiChanged || rzpChanged)) {
        return res.status(423).json({
          error: 'Payment & banking credentials are locked. Unlock the vault to modify UPI or Razorpay keys.',
          code: 'VAULT_LOCKED',
        });
      }
      if (paymentGateways.upiDirect) {
        tenant.paymentGateways.upiDirect = {
          enabled: paymentGateways.upiDirect.enabled ?? tenant.paymentGateways.upiDirect?.enabled ?? true,
          vpa: updateGlobalBranchDefaults && paymentGateways.upiDirect.vpa !== undefined
            ? String(paymentGateways.upiDirect.vpa).trim()
            : tenant.paymentGateways.upiDirect?.vpa,
          payeeName:
            updateGlobalBranchDefaults && paymentGateways.upiDirect.payeeName !== undefined
              ? String(paymentGateways.upiDirect.payeeName).trim()
              : tenant.paymentGateways.upiDirect?.payeeName
        };
      }
      if (paymentGateways.razorpay) {
        const prevRzp = tenant.paymentGateways.razorpay || { enabled: false };
        const nextKeySecret =
          paymentGateways.razorpay.keySecret && !String(paymentGateways.razorpay.keySecret).startsWith('••')
            ? encryptSecret(String(paymentGateways.razorpay.keySecret).trim())
            : prevRzp.keySecret;
        const nextWebhookSecret =
          paymentGateways.razorpay.webhookSecret && !String(paymentGateways.razorpay.webhookSecret).startsWith('••')
            ? encryptSecret(String(paymentGateways.razorpay.webhookSecret).trim())
            : prevRzp.webhookSecret;
        tenant.paymentGateways.razorpay = {
          enabled: paymentGateways.razorpay.enabled ?? prevRzp.enabled,
          keyId: paymentGateways.razorpay.keyId !== undefined ? String(paymentGateways.razorpay.keyId).trim() : prevRzp.keyId,
          keySecret: nextKeySecret,
          webhookSecret: nextWebhookSecret
        };
      }
    }

    if (invoicing && typeof invoicing === 'object') {
      tenant.invoicing = {
        gstin: updateGlobalBranchDefaults && invoicing.gstin !== undefined ? String(invoicing.gstin).trim().toUpperCase() : tenant.invoicing?.gstin,
        legalName: updateGlobalBranchDefaults && invoicing.legalName !== undefined ? String(invoicing.legalName).trim() : tenant.invoicing?.legalName,
        address: updateGlobalBranchDefaults && invoicing.address !== undefined ? String(invoicing.address).trim() : tenant.invoicing?.address,
        phone: updateGlobalBranchDefaults && invoicing.phone !== undefined ? String(invoicing.phone).trim() : tenant.invoicing?.phone,
        email: updateGlobalBranchDefaults && invoicing.email !== undefined ? String(invoicing.email).trim() : tenant.invoicing?.email,
        invoicePrefix: invoicing.invoicePrefix !== undefined ? String(invoicing.invoicePrefix).trim().toUpperCase() : tenant.invoicing?.invoicePrefix,
        defaultTaxRate: invoicing.defaultTaxRate !== undefined ? Number(invoicing.defaultTaxRate) : tenant.invoicing?.defaultTaxRate,
        receiptFooterText: invoicing.receiptFooterText !== undefined ? String(invoicing.receiptFooterText).trim() : tenant.invoicing?.receiptFooterText
      };
    }

    if (widgetConfig && typeof widgetConfig === 'object') {
      const prevWidget = tenant.widgetConfig || { enabled: false };
      const pos =
        widgetConfig.position === 'bottom-left' || widgetConfig.position === 'bottom-right'
          ? widgetConfig.position
          : prevWidget.position || 'bottom-right';
      tenant.widgetConfig = {
        enabled:
          widgetConfig.enabled !== undefined
            ? Boolean(widgetConfig.enabled)
            : Boolean(prevWidget.enabled),
        accentColor:
          widgetConfig.accentColor !== undefined
            ? String(widgetConfig.accentColor).trim().slice(0, 32) || '#25D366'
            : prevWidget.accentColor || '#25D366',
        welcomeText:
          widgetConfig.welcomeText !== undefined
            ? String(widgetConfig.welcomeText).trim().slice(0, 300)
            : prevWidget.welcomeText || 'Hi! Chat with us on WhatsApp.',
        position: pos,
      };
    }

    await tenant.save();
    await invalidateTenantCache(tenant);

    // Optional branch/vertical settings sync so Salon & Dental schedules keep per-branch isolation
    const tenantIdStr = tenant._id.toString();
    try {
      const { default: DentalBranch } = await import('./models/dental/DentalBranch');

      if (branchId && branchId !== 'all' && (invoicing || paymentGateways?.upiDirect || settings)) {
        const branchUpdate: Record<string, any> = {};
        if (invoicing?.gstin !== undefined) branchUpdate.gstin = String(invoicing.gstin).trim().toUpperCase();
        if (invoicing?.legalName !== undefined) branchUpdate.legalEntityName = String(invoicing.legalName).trim();
        if (invoicing?.address !== undefined) branchUpdate.address = String(invoicing.address).trim();
        if (invoicing?.phone !== undefined) branchUpdate.phone = String(invoicing.phone).trim();
        if (invoicing?.email !== undefined) branchUpdate.email = String(invoicing.email).trim();
        if (paymentGateways?.upiDirect?.vpa !== undefined) branchUpdate.upiVpa = String(paymentGateways.upiDirect.vpa).trim();
        if (settings?.defaultCapacityCount !== undefined) branchUpdate.chairsCount = Number(settings.defaultCapacityCount);
        if (settings?.businessHours) {
          branchUpdate.workingHours = `${settings.businessHours.start} - ${settings.businessHours.end}`;
        }
        if (Object.keys(branchUpdate).length > 0) {
          await DentalBranch.updateOne({ tenantId: tenantIdStr, branchId }, { $set: branchUpdate });
        }
      }

      const incomingGoogleProfile = settings?.googleProfile || bodyGoogleProfile;
      const incomingReviewUrl =
        incomingGoogleProfile?.reviewUrl ??
        settings?.reviewUrl ??
        bodyReviewUrl ??
        bodyEcosystem?.googleReviews?.reviewUrl;
      const incomingMapsUrl = incomingGoogleProfile?.mapsUrl ?? settings?.mapsUrl;
      const incomingPlaceId = incomingGoogleProfile?.placeId ?? bodyEcosystem?.googleReviews?.placeId;
      const hasGoogleReviewUpdate =
        incomingReviewUrl !== undefined ||
        incomingMapsUrl !== undefined ||
        incomingPlaceId !== undefined ||
        incomingGoogleProfile !== undefined;

      if (
        invoicing?.gstin !== undefined ||
        invoicing?.legalName !== undefined ||
        invoicing?.address !== undefined ||
        invoicing?.phone !== undefined ||
        invoicing?.email !== undefined ||
        paymentGateways?.upiDirect?.vpa !== undefined ||
        paymentGateways?.upiDirect?.payeeName !== undefined ||
        normalizedWeeklyOffs !== undefined ||
        normalizedHolidays !== undefined ||
        settings?.businessHours !== undefined ||
        settings?.defaultSlotDurationMinutes !== undefined ||
        settings?.defaultCapacityCount !== undefined ||
        hasGoogleReviewUpdate ||
        Boolean(incomingSalonPolicy && !isPrimaryBranch)
      ) {
        const effectiveSalonBranch = !branchId || branchId === 'all' ? 'main' : normalizedReqBranch;
        const targetIds = tenant.slug === 'tharo-demo' ? [tenantIdStr, 'tharo-demo'] : [tenantIdStr];
        for (const tid of targetIds) {
          const salonSettingsDoc = await getOrCreateSalonSettings(tid, effectiveSalonBranch);
          if (invoicing?.gstin !== undefined) salonSettingsDoc.gstin = String(invoicing.gstin).trim().toUpperCase();
          if (invoicing?.legalName !== undefined && String(invoicing.legalName).trim()) {
            salonSettingsDoc.branchName = String(invoicing.legalName).trim();
          } else if (paymentGateways?.upiDirect?.payeeName !== undefined && String(paymentGateways.upiDirect.payeeName).trim()) {
            salonSettingsDoc.branchName = String(paymentGateways.upiDirect.payeeName).trim();
          }
          if (paymentGateways?.upiDirect?.payeeName !== undefined) {
            salonSettingsDoc.payeeName = String(paymentGateways.upiDirect.payeeName).trim();
          }
          if (invoicing?.address !== undefined) salonSettingsDoc.address = String(invoicing.address).trim();
          if (invoicing?.phone !== undefined) (salonSettingsDoc as any).phone = String(invoicing.phone).trim();
          if (invoicing?.email !== undefined) (salonSettingsDoc as any).email = String(invoicing.email).trim();
          if (paymentGateways?.upiDirect?.vpa !== undefined) salonSettingsDoc.upiVpa = String(paymentGateways.upiDirect.vpa).trim();
          if (normalizedWeeklyOffs !== undefined) {
            salonSettingsDoc.weeklyOffDays = normalizedWeeklyOffs;
          }
          if (normalizedHolidays !== undefined) {
            salonSettingsDoc.holidays = normalizedHolidays;
          }
          if (settings?.businessHours && typeof settings.businessHours === 'object') {
            salonSettingsDoc.businessHours = {
              start: String(settings.businessHours.start || salonSettingsDoc.businessHours?.start || '09:00'),
              end: String(settings.businessHours.end || salonSettingsDoc.businessHours?.end || '20:00'),
              timezone: String(settings.businessHours.timezone || salonSettingsDoc.businessHours?.timezone || 'Asia/Kolkata')
            };
          }
          if (settings?.defaultSlotDurationMinutes !== undefined) {
            salonSettingsDoc.defaultSlotDurationMinutes = Math.max(10, Math.min(240, Number(settings.defaultSlotDurationMinutes) || 30));
          }
          if (settings?.defaultCapacityCount !== undefined) {
            salonSettingsDoc.defaultCapacityCount = Math.max(1, Math.min(50, Number(settings.defaultCapacityCount) || 3));
          }
          if (incomingSalonPolicy && !isPrimaryBranch) {
            salonSettingsDoc.salonPolicy = sanitizeSalonPolicyPatch(
              incomingSalonPolicy,
              (salonSettingsDoc as any).salonPolicy || {}
            );
            salonSettingsDoc.markModified('salonPolicy');
          }
          if (hasGoogleReviewUpdate) {
            salonSettingsDoc.googleProfile = {
              businessName:
                incomingGoogleProfile?.businessName !== undefined
                  ? String(incomingGoogleProfile.businessName).trim()
                  : salonSettingsDoc.googleProfile?.businessName || salonSettingsDoc.branchName || tenant.name,
              placeId:
                incomingPlaceId !== undefined
                  ? String(incomingPlaceId).trim()
                  : salonSettingsDoc.googleProfile?.placeId || '',
              rating:
                incomingGoogleProfile?.rating !== undefined
                  ? Number(incomingGoogleProfile.rating)
                  : salonSettingsDoc.googleProfile?.rating ?? 0,
              reviewCount:
                incomingGoogleProfile?.reviewCount !== undefined
                  ? Number(incomingGoogleProfile.reviewCount)
                  : salonSettingsDoc.googleProfile?.reviewCount ?? 0,
              directCount:
                incomingGoogleProfile?.directCount !== undefined
                  ? Number(incomingGoogleProfile.directCount)
                  : salonSettingsDoc.googleProfile?.directCount ?? 0,
              mapsUrl:
                incomingMapsUrl !== undefined
                  ? String(incomingMapsUrl).trim()
                  : salonSettingsDoc.googleProfile?.mapsUrl || '',
              reviewUrl:
                incomingReviewUrl !== undefined
                  ? String(incomingReviewUrl).trim()
                  : salonSettingsDoc.googleProfile?.reviewUrl || '',
              lastSyncedAt: new Date(),
            };
          }
          await salonSettingsDoc.save();
        }
        if (hasGoogleReviewUpdate && isPrimaryBranch) {
          const prevEc = (tenant as any).ecosystemConnectors || {};
          const nextReviewUrl =
            incomingReviewUrl !== undefined
              ? String(incomingReviewUrl).trim()
              : prevEc.googleReviews?.reviewUrl || '';
          const nextPlaceId =
            incomingPlaceId !== undefined
              ? String(incomingPlaceId).trim()
              : prevEc.googleReviews?.placeId || '';
          (tenant as any).ecosystemConnectors = {
            ...prevEc,
            googleReviews: {
              enabled: Boolean(nextReviewUrl || nextPlaceId || prevEc.googleReviews?.enabled),
              placeId: nextPlaceId,
              reviewUrl: nextReviewUrl,
            },
          };
          tenant.markModified('ecosystemConnectors');
          await tenant.save();
          await invalidateTenantCache(tenant);
        }
      }
    } catch {
      // Non-blocking vertical sync
    }

    const mergedSalonPolicy = mergeSalonPolicyHierarchy(
      (tenant.settings as any)?.salonPolicy || null,
      !isPrimaryBranch && branchId && branchId !== 'all'
        ? await (async () => {
            try {
              const { default: SalonSettingsModel } = await import('./models/salon/SalonSettings');
              const bDoc: any = await SalonSettingsModel.findOne({ tenantId: tenant._id.toString(), branchId: normalizedReqBranch }).select('salonPolicy').lean();
              return bDoc?.salonPolicy || null;
            } catch {
              return null;
            }
          })()
        : null
    );

    return res.status(200).json({
      success: true,
      message: 'Workspace settings saved.',
      settings: {
        ...(tenant.settings || {}),
        salonPolicy: mergedSalonPolicy,
      },
      aiConfig: sanitizeAiConfigResponse(tenant.aiConfig),
      invoicing: tenant.invoicing,
      widgetConfig: tenant.widgetConfig
    });
  } catch (err: any) {
    const status = Number(err?.status) || (String(err?.message || '').includes('Custom AI endpoint') ? 400 : 500);
    return res.status(status).json({ error: err.message });
  }
});

app.post('/api/tenants/:slug/test-ai-brain', requireAuth, async (req, res) => {
  try {
    const rawSlug = String(req.params.slug || '').toLowerCase();
    const tenant =
      (mongoose.Types.ObjectId.isValid(rawSlug) ? await Tenant.findById(rawSlug) : null) ||
      (await Tenant.findOne({ slug: rawSlug }));
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const question = String(req.body?.question || '').trim().slice(0, 500);
    if (!question) {
      return res.status(400).json({ error: 'Please enter a test customer question.' });
    }

    const result = await testPipoAiBrain({
      tenant,
      sampleQuestion: question,
      aiConfigOverride: req.body?.aiConfig
    });

    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to test AI Brain.' });
  }
});

// ── 19. TENANT TAG AGGREGATIONS ───────────────────────────────────────────────
app.get('/api/tenants/:slug/tags', requireAuth, async (req, res) => {
  try {
    const tenant = await Tenant.findOne({ slug: req.params.slug.toLowerCase() });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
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

// ── 20. TENANT CANNED RESPONSE SNIPPETS ───────────────────────────────────────
const VALID_SNIPPET_SCOPES = ['everyone', 'me', 'agent'] as const;
const VALID_SNIPPET_MEDIA_TYPES = ['image', 'video', 'document', 'audio'] as const;

function buildSnippetVisibilityFilter(user: { userId?: string } | undefined): Record<string, any> {
  const callerId =
    user?.userId && mongoose.Types.ObjectId.isValid(user.userId)
      ? new mongoose.Types.ObjectId(user.userId)
      : null;
  const clauses: any[] = [
    { scope: 'everyone' },
    { scope: { $exists: false } },
    { scope: null },
  ];
  if (callerId) {
    clauses.push({ scope: 'me', createdBy: callerId });
    clauses.push({ scope: 'agent', targetAgentId: callerId });
  }
  return { $or: clauses };
}

function canCallerViewSnippet(snippet: any, user: { userId?: string } | undefined): boolean {
  const scope = snippet?.scope || 'everyone';
  if (scope === 'everyone') return true;
  const callerId = String(user?.userId || '');
  if (!callerId) return false;
  if (scope === 'me') return String(snippet.createdBy || '') === callerId;
  if (scope === 'agent') return String(snippet.targetAgentId || '') === callerId;
  return false;
}

async function resolveSnippetTenant(rawSlugParam: string) {
  const rawSlug = String(rawSlugParam || '').toLowerCase();
  return (
    (mongoose.Types.ObjectId.isValid(rawSlug) ? await Tenant.findById(rawSlug) : null) ||
    (await Tenant.findOne({ slug: rawSlug }))
  );
}

app.get('/api/tenants/:slug/snippets', requireAuth, async (req, res) => {
  try {
    const tenant = await resolveSnippetTenant(req.params.slug);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const totalCount = await Snippet.countDocuments({ tenantId: tenant._id });

    if (totalCount === 0) {
      const requestedVert = String(
        req.query.vertical || req.headers['x-active-vertical'] || (tenant as any).vertical || ''
      )
        .trim()
        .toLowerCase();
      if (requestedVert === 'salon') {
        await Snippet.insertMany([
          {
            tenantId: tenant._id,
            code: 'hours',
            title: 'Salon Hours',
            category: 'General',
            scope: 'everyone',
            content: 'We are open Tuesday to Sunday from 10:00 AM to 9:00 PM.'
          },
          {
            tenantId: tenant._id,
            code: 'menu',
            title: 'Service Menu & Packages',
            category: 'Services',
            scope: 'everyone',
            content: 'Share your preferred service and date, and our desk will confirm your stylist slot right away.'
          },
          {
            tenantId: tenant._id,
            code: 'location',
            title: 'Salon Address',
            category: 'General',
            scope: 'everyone',
            content: `${tenant.name || 'Our Salon'} welcomes walk-ins and prior bookings. Reply MAP for directions.`
          },
          {
            tenantId: tenant._id,
            code: 'upi',
            title: 'Booking & Advance UPI',
            category: 'Billing',
            scope: 'everyone',
            content: 'You can pay at the salon desk or share your advance payment screenshot here to lock your appointment.'
          }
        ]);
      } else {
        await Snippet.insertMany([
          {
            tenantId: tenant._id,
            code: 'hours',
            title: 'Business Hours',
            category: 'General',
            scope: 'everyone',
            content: 'We are open Monday to Saturday from 9:00 AM to 8:00 PM.'
          },
          {
            tenantId: tenant._id,
            code: 'pricing',
            title: 'Pricing & Packages',
            category: 'Billing',
            scope: 'everyone',
            content: 'Initial consultation is complimentary this month. Treatment plans start from INR 4,500.'
          },
          {
            tenantId: tenant._id,
            code: 'location',
            title: 'Clinic Address',
            category: 'General',
            scope: 'everyone',
            content: 'We are located at 402 Business Tower, Bandra West. Valet parking is available.'
          },
          {
            tenantId: tenant._id,
            code: 'bank',
            title: 'UPI Payment Details',
            category: 'Billing',
            scope: 'everyone',
            content: 'You can complete your UPI transfer to clinic@upi. Please share the transaction receipt here once completed.'
          }
        ]);
      }
    }

    const snippets = await Snippet.find({
      tenantId: tenant._id,
      ...buildSnippetVisibilityFilter(req.user),
    })
      .sort({ code: 1 })
      .lean();

    return res.status(200).json({ snippets });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.get('/api/tenants/:slug/snippets/:id', requireAuth, async (req, res) => {
  try {
    const tenant = await resolveSnippetTenant(req.params.slug);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid snippet ID.' });
    }

    const snippet = await Snippet.findOne({ _id: req.params.id, tenantId: tenant._id }).lean();
    if (!snippet) return res.status(404).json({ error: 'Snippet not found.' });

    if (!canCallerViewSnippet(snippet, req.user)) {
      return res.status(403).json({ error: 'Access denied: Snippet is outside your visibility scope.' });
    }

    return res.status(200).json({ snippet });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/tenants/:slug/snippets', requireAuth, async (req, res) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({
      error: 'Access denied: Read-only accounts cannot create snippets.',
      code: 'VIEWER_FORBIDDEN',
    });
  }

  const { code, title, content, category, scope, targetAgentId, mediaUrl, mediaType } = req.body || {};
  if (!code || !title || !content) {
    return res.status(400).json({ error: 'code, title, and content are required.' });
  }

  const resolvedScope = String(scope || 'everyone').trim().toLowerCase();
  if (!VALID_SNIPPET_SCOPES.includes(resolvedScope as any)) {
    return res.status(400).json({ error: 'scope must be one of: everyone, me, agent.' });
  }

  if (resolvedScope === 'agent' && (!targetAgentId || !mongoose.Types.ObjectId.isValid(String(targetAgentId)))) {
    return res.status(400).json({ error: 'Valid targetAgentId is required when scope is "agent".' });
  }

  let resolvedMediaType: string | undefined;
  if (mediaType !== undefined && mediaType !== null && String(mediaType).trim() !== '') {
    const mt = String(mediaType).trim().toLowerCase();
    if (!VALID_SNIPPET_MEDIA_TYPES.includes(mt as any)) {
      return res.status(400).json({ error: 'mediaType must be one of: image, video, document, audio.' });
    }
    resolvedMediaType = mt;
  }

  try {
    const tenant = await resolveSnippetTenant(req.params.slug);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const cleanCode = String(code).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!cleanCode) {
      return res.status(400).json({ error: 'code must contain alphanumeric characters.' });
    }

    const callerObjId =
      req.user!.userId && mongoose.Types.ObjectId.isValid(req.user!.userId)
        ? new mongoose.Types.ObjectId(req.user!.userId)
        : undefined;

    const cleanMediaUrl = typeof mediaUrl === 'string' && mediaUrl.trim() ? mediaUrl.trim() : undefined;
    if (cleanMediaUrl) {
      try {
        assertSafeOutboundUrlSyntax(cleanMediaUrl, { allowHttp: process.env.NODE_ENV !== 'production' });
      } catch (urlErr: any) {
        return res.status(400).json({ error: urlErr?.message || 'Unsafe or invalid mediaUrl.' });
      }
    }

    const callerRole = String(req.user!.role || '').toUpperCase();
    const isWorkspaceAdmin = callerRole === 'SUPER_ADMIN' || callerRole === 'TENANT_ADMIN' || callerRole === 'MANAGER';
    const existing = await Snippet.findOne({ tenantId: tenant._id, code: cleanCode }).lean();
    if (existing) {
      const isCreator = Boolean(existing.createdBy) && String(existing.createdBy) === String(req.user!.userId);
      if (!isWorkspaceAdmin && !isCreator) {
        return res.status(403).json({
          error: 'Access denied: Cannot overwrite global or peer snippets.',
          code: 'SNIPPET_OVERWRITE_FORBIDDEN',
        });
      }
    }

    const setFields: Record<string, any> = {
      title: String(title).trim(),
      content: String(content).trim(),
      category: String(category || 'General').trim() || 'General',
      scope: resolvedScope,
    };
    const unsetFields: Record<string, 1> = {};

    if (resolvedScope === 'agent') {
      setFields.targetAgentId = new mongoose.Types.ObjectId(String(targetAgentId));
    } else {
      unsetFields.targetAgentId = 1;
    }

    if (cleanMediaUrl) {
      setFields.mediaUrl = cleanMediaUrl;
    } else if (mediaUrl !== undefined) {
      unsetFields.mediaUrl = 1;
    }

    if (resolvedMediaType) {
      setFields.mediaType = resolvedMediaType;
    } else if (mediaType !== undefined) {
      unsetFields.mediaType = 1;
    }

    const upsertFilter: Record<string, any> = existing
      ? { _id: existing._id, tenantId: tenant._id }
      : { tenantId: tenant._id, code: cleanCode };

    const snippet = await Snippet.findOneAndUpdate(
      upsertFilter,
      {
        $set: setFields,
        ...(callerObjId && !existing ? { $setOnInsert: { createdBy: callerObjId } } : {}),
        ...(Object.keys(unsetFields).length > 0 ? { $unset: unsetFields } : {}),
      },
      { upsert: !existing, new: true }
    );

    return res.status(201).json({ message: 'Snippet saved.', snippet });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.put('/api/tenants/:slug/snippets/:id', requireAuth, async (req, res) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({
      error: 'Access denied: Read-only accounts cannot update snippets.',
      code: 'VIEWER_FORBIDDEN',
    });
  }

  try {
    const tenant = await resolveSnippetTenant(req.params.slug);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid snippet ID.' });
    }

    const existing = await Snippet.findOne({ _id: req.params.id, tenantId: tenant._id });
    if (!existing) return res.status(404).json({ error: 'Snippet not found.' });

    const callerRole = String(req.user!.role || '').toUpperCase();
    const isWorkspaceAdmin = callerRole === 'SUPER_ADMIN' || callerRole === 'TENANT_ADMIN' || callerRole === 'MANAGER';
    const isCreator = Boolean(existing.createdBy) && String(existing.createdBy) === String(req.user!.userId);
    if (!isWorkspaceAdmin && !isCreator) {
      return res.status(403).json({
        error: 'Access denied: Non-admin agents can only edit snippets they created.',
      });
    }
    if (existing.scope === 'me' && callerRole !== 'SUPER_ADMIN' && !isCreator) {
      return res.status(403).json({ error: 'Access denied: You cannot edit another user\'s personal snippet.' });
    }

    const { code, title, content, category, scope, targetAgentId, mediaUrl, mediaType } = req.body || {};
    const setFields: Record<string, any> = {};
    const unsetFields: Record<string, 1> = {};

    if (code !== undefined) {
      const cleanCode = String(code).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
      if (!cleanCode) {
        return res.status(400).json({ error: 'code must contain alphanumeric characters.' });
      }
      setFields.code = cleanCode;
    }
    if (title !== undefined) {
      if (!String(title).trim()) return res.status(400).json({ error: 'title cannot be empty.' });
      setFields.title = String(title).trim();
    }
    if (content !== undefined) {
      if (!String(content).trim()) return res.status(400).json({ error: 'content cannot be empty.' });
      setFields.content = String(content).trim();
    }
    if (category !== undefined) {
      setFields.category = String(category || 'General').trim() || 'General';
    }

    const nextScope = scope !== undefined ? String(scope).trim().toLowerCase() : (existing.scope || 'everyone');
    if (scope !== undefined) {
      if (!VALID_SNIPPET_SCOPES.includes(nextScope as any)) {
        return res.status(400).json({ error: 'scope must be one of: everyone, me, agent.' });
      }
      setFields.scope = nextScope;
    }

    if (nextScope === 'agent') {
      const resolvedTargetId = targetAgentId !== undefined ? String(targetAgentId || '') : String(existing.targetAgentId || '');
      if (!resolvedTargetId || !mongoose.Types.ObjectId.isValid(resolvedTargetId)) {
        return res.status(400).json({ error: 'Valid targetAgentId is required when scope is "agent".' });
      }
      setFields.targetAgentId = new mongoose.Types.ObjectId(resolvedTargetId);
    } else if (scope !== undefined || targetAgentId === null || targetAgentId === '') {
      unsetFields.targetAgentId = 1;
    }

    if (mediaUrl !== undefined) {
      const trimmedUrl = typeof mediaUrl === 'string' ? mediaUrl.trim() : '';
      if (trimmedUrl) {
        try {
          assertSafeOutboundUrlSyntax(trimmedUrl, { allowHttp: process.env.NODE_ENV !== 'production' });
        } catch (urlErr: any) {
          return res.status(400).json({ error: urlErr?.message || 'Unsafe or invalid mediaUrl.' });
        }
        setFields.mediaUrl = trimmedUrl;
      } else {
        unsetFields.mediaUrl = 1;
      }
    }

    if (mediaType !== undefined) {
      const mt = typeof mediaType === 'string' ? mediaType.trim().toLowerCase() : '';
      if (mt) {
        if (!VALID_SNIPPET_MEDIA_TYPES.includes(mt as any)) {
          return res.status(400).json({ error: 'mediaType must be one of: image, video, document, audio.' });
        }
        setFields.mediaType = mt;
      } else {
        unsetFields.mediaType = 1;
      }
    }

    const snippet = await Snippet.findOneAndUpdate(
      { _id: existing._id, tenantId: tenant._id },
      {
        ...(Object.keys(setFields).length > 0 ? { $set: setFields } : {}),
        ...(Object.keys(unsetFields).length > 0 ? { $unset: unsetFields } : {}),
      },
      { new: true }
    );

    return res.status(200).json({ message: 'Snippet updated.', snippet });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/tenants/:slug/snippets/:id', requireAuth, async (req, res) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({
      error: 'Access denied: Read-only accounts cannot delete snippets.',
      code: 'VIEWER_FORBIDDEN',
    });
  }

  try {
    const tenant = await resolveSnippetTenant(req.params.slug);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== tenant._id.toString()) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid snippet ID.' });
    }

    const existing = await Snippet.findOne({ _id: req.params.id, tenantId: tenant._id });
    if (!existing) return res.status(404).json({ error: 'Snippet not found.' });

    const callerRole = String(req.user!.role || '').toUpperCase();
    const isWorkspaceAdmin = callerRole === 'SUPER_ADMIN' || callerRole === 'TENANT_ADMIN' || callerRole === 'MANAGER';
    const isCreator = Boolean(existing.createdBy) && String(existing.createdBy) === String(req.user!.userId);
    if (!isWorkspaceAdmin && !isCreator) {
      return res.status(403).json({
        error: 'Access denied: Non-admin agents can only delete snippets they created.',
      });
    }
    if (existing.scope === 'me' && callerRole !== 'SUPER_ADMIN' && !isCreator) {
      return res.status(403).json({ error: 'Access denied: You cannot delete another user\'s personal snippet.' });
    }

    await Snippet.findOneAndDelete({ _id: existing._id, tenantId: tenant._id });
    return res.status(200).json({ message: 'Snippet deleted.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 20B. PUBLIC WEBSITE CHAT WIDGET ROUTES ────────────────────────────────────
const widgetLeadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many widget requests. Please try again in a minute.' },
});

function sanitizeWidgetAccentColor(raw: unknown): string {
  const trimmed = String(raw || '').trim();
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed) ? trimmed : '#25D366';
}

function buildSafeWidgetConfigPayload(tenant: any) {
  const primaryChannel =
    tenant.channels?.find((c: any) => c.isDefault) || tenant.channels?.[0];
  const whatsappNumber = String(primaryChannel?.displayPhoneNumber || '').trim();
  const whatsappDigits = whatsappNumber.replace(/\D/g, '');
  return {
    tenantName: tenant.name,
    slug: tenant.slug,
    whatsappNumber,
    whatsappDigits,
    widgetConfig: {
      enabled: Boolean(tenant.widgetConfig?.enabled),
      accentColor: sanitizeWidgetAccentColor(tenant.widgetConfig?.accentColor),
      welcomeText: tenant.widgetConfig?.welcomeText || 'Hi! Chat with us on WhatsApp.',
      position: tenant.widgetConfig?.position === 'bottom-left' ? 'bottom-left' : 'bottom-right',
    },
  };
}

app.get('/api/widget/:slug/config', publicEndpointLimiter, async (req, res) => {
  try {
    const tenant = await Tenant.findOne({
      slug: String(req.params.slug || '').toLowerCase(),
      active: { $ne: false },
    })
      .select('name slug channels.isDefault channels.displayPhoneNumber widgetConfig')
      .lean();

    if (!tenant) return res.status(404).json({ error: 'Workspace not found.' });
    return res.status(200).json(buildSafeWidgetConfigPayload(tenant));
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to load widget config.' });
  }
});

app.get('/api/widget/:slug/embed.js', publicEndpointLimiter, async (req, res) => {
  try {
    const tenant = await Tenant.findOne({
      slug: String(req.params.slug || '').toLowerCase(),
      active: { $ne: false },
    })
      .select('name slug channels.isDefault channels.displayPhoneNumber widgetConfig')
      .lean();

    if (!tenant) {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      return res.status(404).send('/* Tharo widget: workspace not found */');
    }

    const payload = buildSafeWidgetConfigPayload(tenant);
    const origin = `${req.protocol}://${req.get('host')}`;
    const script = `(function(){
  var cfg = ${JSON.stringify(payload)};
  var baseUrl = ${JSON.stringify(origin)};
  if (!cfg.widgetConfig || !cfg.widgetConfig.enabled) return;
  if (document.getElementById('tharo-wa-widget-root')) return;
  var pos = cfg.widgetConfig.position === 'bottom-left' ? 'left:20px;' : 'right:20px;';
  var rawAccent = String((cfg.widgetConfig && cfg.widgetConfig.accentColor) || '').trim();
  var accent = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(rawAccent) ? rawAccent : '#25D366';
  var root = document.createElement('div');
  root.id = 'tharo-wa-widget-root';
  root.style.cssText = 'position:fixed;bottom:20px;' + pos + 'z-index:2147483000;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;';
  var card = document.createElement('div');
  card.style.cssText = 'display:none;width:310px;background:#fff;border-radius:16px;box-shadow:0 16px 40px rgba(0,0,0,0.18);border:1px solid rgba(0,0,0,0.08);overflow:hidden;margin-bottom:12px;';
  card.innerHTML = '<div style="padding:14px 16px;background:' + accent + ';color:#fff;font-weight:600;font-size:14px;display:flex;justify-content:space-between;align-items:center;"><span></span><button type="button" aria-label="Close" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;line-height:1;">&times;</button></div>'
    + '<form style="padding:14px;display:flex;flex-direction:column;gap:8px;">'
    + '<div class="tharo-welcome" style="font-size:12.5px;color:#334155;margin-bottom:2px;"></div>'
    + '<input name="name" type="text" placeholder="Your name" required style="padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;" />'
    + '<input name="phone" type="tel" placeholder="WhatsApp number (+91...)" required style="padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;" />'
    + '<textarea name="message" rows="2" placeholder="How can we help?" style="padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;resize:none;"></textarea>'
    + '<button type="submit" style="padding:9px 12px;border:none;border-radius:8px;background:' + accent + ';color:#fff;font-weight:600;font-size:13px;cursor:pointer;">Start WhatsApp Chat</button>'
    + '</form>';
  card.querySelector('span').textContent = cfg.tenantName || 'WhatsApp Chat';
  card.querySelector('.tharo-welcome').textContent = cfg.widgetConfig.welcomeText || 'Hi! Chat with us on WhatsApp.';
  var closeBtn = card.querySelector('button[aria-label="Close"]');
  closeBtn.onclick = function(){ card.style.display = 'none'; };
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Chat on WhatsApp';
  btn.style.cssText = 'padding:11px 18px;border:none;border-radius:999px;background:' + accent + ';color:#fff;font-weight:600;font-size:13.5px;box-shadow:0 8px 24px rgba(0,0,0,0.2);cursor:pointer;';
  btn.onclick = function(){ card.style.display = card.style.display === 'none' ? 'block' : 'none'; };
  var form = card.querySelector('form');
  var chatThread = document.createElement('div');
  chatThread.style.cssText = 'display:none;max-height:210px;overflow-y:auto;padding:10px 12px;background:#f8fafc;border-top:1px solid #e2e8f0;flex-direction:column;gap:6px;font-size:12.5px;';
  var replyRow = document.createElement('div');
  replyRow.style.cssText = 'display:none;padding:8px 10px;border-top:1px solid #e2e8f0;gap:6px;background:#fff;';
  replyRow.innerHTML = '<input type="text" placeholder="Type a live reply..." style="flex:1;padding:7px 9px;border:1px solid #cbd5e1;border-radius:8px;font-size:12.5px;" /><button type="button" style="padding:7px 10px;border:none;border-radius:8px;background:' + accent + ';color:#fff;font-weight:600;font-size:12px;cursor:pointer;">Send</button>';
  card.appendChild(chatThread);
  card.appendChild(replyRow);

  var visitorToken = '';
  try { visitorToken = localStorage.getItem('tharo_widget_token_' + cfg.slug) || ''; } catch (e) {}

  function appendBubble(dir, text) {
    if (!text) return;
    var row = document.createElement('div');
    row.style.cssText = 'align-self:' + (dir === 'outbound' ? 'flex-start' : 'flex-end') + ';max-width:85%;padding:7px 10px;border-radius:10px;line-height:1.35;' + (dir === 'outbound' ? 'background:#fff;border:1px solid #e2e8f0;color:#0f172a;' : 'background:' + accent + ';color:#fff;');
    row.textContent = text;
    chatThread.appendChild(row);
    chatThread.scrollTop = chatThread.scrollHeight;
  }

  function startLiveSession(token) {
    visitorToken = token;
    try { localStorage.setItem('tharo_widget_token_' + cfg.slug, token); } catch (e) {}
    form.style.display = 'none';
    chatThread.style.display = 'flex';
    replyRow.style.display = 'flex';
    fetch(baseUrl + '/api/widget/' + encodeURIComponent(cfg.slug) + '/messages?token=' + encodeURIComponent(token))
      .then(function(r){ return r.json(); })
      .then(function(d){
        chatThread.innerHTML = '';
        (d.messages || []).forEach(function(m){ appendBubble(m.direction, m.content); });
      }).catch(function(){});
    if (window.EventSource) {
      var es = new EventSource(baseUrl + '/api/widget/' + encodeURIComponent(cfg.slug) + '/stream?token=' + encodeURIComponent(token));
      es.addEventListener('message:new', function(ev){
        try {
          var parsed = JSON.parse(ev.data);
          if (parsed && parsed.message && parsed.message.direction === 'outbound') {
            appendBubble('outbound', parsed.message.content);
          }
        } catch (e) {}
      });
    }
  }

  if (visitorToken) {
    startLiveSession(visitorToken);
  }

  var replyInput = replyRow.querySelector('input');
  var replySend = replyRow.querySelector('button');
  function sendLiveReply() {
    var msgText = (replyInput.value || '').trim();
    if (!msgText || !visitorToken) return;
    replyInput.value = '';
    appendBubble('inbound', msgText);
    fetch(baseUrl + '/api/widget/' + encodeURIComponent(cfg.slug) + '/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: visitorToken, content: msgText })
    }).catch(function(){});
  }
  replySend.onclick = sendLiveReply;
  replyInput.onkeydown = function(e){ if (e.key === 'Enter') { e.preventDefault(); sendLiveReply(); } };

  form.onsubmit = function(e){
    e.preventDefault();
    var fd = new FormData(form);
    fetch(baseUrl + '/api/widget/' + encodeURIComponent(cfg.slug) + '/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: fd.get('name'), phone: fd.get('phone'), message: fd.get('message') })
    }).then(function(r){ return r.json(); }).then(function(data){
      if (data && data.visitorToken) {
        startLiveSession(data.visitorToken);
      } else if (data && data.waUrl) {
        window.open(data.waUrl, '_blank', 'noopener');
        card.style.display = 'none';
      }
    }).catch(function(){
      if (cfg.whatsappDigits) { window.open('https://wa.me/' + cfg.whatsappDigits, '_blank', 'noopener'); }
    });
  };
  root.appendChild(card);
  root.appendChild(btn);
  document.body.appendChild(root);
})();`;

    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=60');
    return res.status(200).send(script);
  } catch (err: any) {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    return res.status(500).send('/* Tharo widget error */');
  }
});

app.post('/api/widget/:slug/lead', widgetLeadLimiter, async (req, res) => {
  try {
    const tenant = await Tenant.findOne({
      slug: String(req.params.slug || '').toLowerCase(),
      active: { $ne: false },
    });
    if (!tenant) return res.status(404).json({ error: 'Workspace not found.' });

    const rawPhone = String(req.body?.phone || '').trim();
    const digits = rawPhone.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) {
      return res.status(400).json({ error: 'Valid phone number is required.' });
    }
    const normalizedDigits = digits.length === 10 ? `91${digits}` : digits;
    const phone = `+${normalizedDigits}`;
    const name = String(req.body?.name || 'Website Visitor').trim().slice(0, 120) || 'Website Visitor';
    const message = String(req.body?.message || '').trim().slice(0, 1000);
    const now = new Date();

    const sourceEnum: string[] = (Customer.schema.path('sourceChannel') as any)?.enumValues || [];
    const safeSourceChannel = sourceEnum.includes('web') ? 'web' : 'manual';

    const candidates = Array.from(new Set([phone, normalizedDigits, rawPhone]));
    let customer = await Customer.findOne({
      tenantId: tenant._id,
      phone: { $in: candidates },
      isDeleted: { $ne: true },
    });

    const isNew = !customer;
    if (!customer) {
      customer = await Customer.create({
        tenantId: tenant._id,
        name,
        phone,
        sourceChannel: safeSourceChannel as any,
        channelLabel: 'Website Widget',
        lastMessageReceivedAt: now,
        lastInteraction: now,
        needsReply: true,
        chatStatus: 'open',
        leadStage: 'new_lead',
        tags: ['website_widget'],
        customFields: new Map<string, any>([['source', 'web']]),
      });
    } else {
      customer.lastInteraction = now;
      customer.needsReply = true;
      if (name && (!customer.name || customer.name === customer.phone)) {
        customer.name = name;
      }
      if (!customer.customFields) customer.customFields = new Map();
      customer.customFields.set('source', 'web');
      if (!customer.tags.includes('website_widget')) {
        customer.tags.push('website_widget');
      }
      await customer.save();
    }

    const noteMsg = await Message.create({
      tenantId: tenant._id,
      customerId: customer._id,
      channelLabel: 'Website Widget',
      senderType: 'customer',
      senderName: customer.name,
      direction: 'inbound',
      isInternalNote: true,
      messageType: 'text',
      status: 'received',
      content: message
        ? `[Website Widget] ${message}`
        : `[Website Widget] Visitor initiated chat from website widget.`,
    });

    await broadcastRealtimeEvent(tenant._id.toString(), 'message:new', {
      customer: {
        id: customer._id,
        name: customer.name,
        phone: customer.phone,
        sourceChannel: safeSourceChannel,
        needsReply: true,
      },
      message: noteMsg,
    });

    if (isNew) {
      await broadcastRealtimeEvent(tenant._id.toString(), 'customer:created', { customer });
      await triggerWorkflowsForEvent(tenant._id.toString(), 'first_message', customer, {
        incomingText: message || 'Website widget inquiry',
        sourceChannel: 'web',
      }).catch(() => {});
    }

    const primaryChannel = tenant.channels?.find((c) => c.isDefault) || tenant.channels?.[0];
    const waDigits = String(primaryChannel?.displayPhoneNumber || '').replace(/\D/g, '');
    const prefill = encodeURIComponent(
      message
        ? `Hi ${tenant.name}, I'm ${customer.name}. ${message}`
        : `Hi ${tenant.name}, I'm ${customer.name} reaching out from your website.`
    );
    const waUrl = waDigits ? `https://wa.me/${waDigits}?text=${prefill}` : null;

    return res.status(isNew ? 201 : 200).json({
      success: true,
      isNew,
      customerId: customer._id,
      waUrl,
      whatsappUrl: waUrl,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to submit widget lead.' });
  }
});

// ── WEB CHAT WIDGET V2 (Two-Way Live Visitor Chat + WhatsApp Handoff) ───────
function getWidgetSigningSecret(): string {
  const secret = (process.env.JWT_SECRET || process.env.META_APP_SECRET || '').trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET or META_APP_SECRET must be set in production for widget signing');
  }
  return 'tharo-widget-dev-secret';
}

function signWidgetVisitorToken(payload: { tenantId: string; customerId: string; slug: string }): string {
  const encoded = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getWidgetSigningSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyWidgetVisitorToken(
  token: string,
  expectedSlug?: string
): { tenantId: string; customerId: string; slug: string } | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', getWidgetSigningSecret()).update(encoded).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      tenantId: string;
      customerId: string;
      slug: string;
      exp: number;
    };
    if (!parsed.tenantId || !parsed.customerId || parsed.exp < Date.now()) return null;
    if (expectedSlug && parsed.slug !== expectedSlug.toLowerCase()) return null;
    return { tenantId: parsed.tenantId, customerId: parsed.customerId, slug: parsed.slug };
  } catch {
    return null;
  }
}

app.post('/api/widget/:slug/session', widgetLeadLimiter, async (req, res) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase();
    const tenant = await Tenant.findOne({ slug, active: { $ne: false } });
    if (!tenant) return res.status(404).json({ error: 'Workspace not found.' });

    const existingToken = String(req.body?.token || '').trim();
    if (existingToken) {
      const verified = verifyWidgetVisitorToken(existingToken, slug);
      if (verified && verified.tenantId === tenant._id.toString()) {
        return res.status(200).json({
          success: true,
          resumed: true,
          customerId: verified.customerId,
          visitorToken: existingToken,
        });
      }
    }

    const rawPhone = String(req.body?.phone || '').trim();
    const digits = rawPhone.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) {
      return res.status(400).json({ error: 'Valid phone number is required.' });
    }
    const normalizedDigits = digits.length === 10 ? `91${digits}` : digits;
    const phone = `+${normalizedDigits}`;
    const name = String(req.body?.name || 'Website Visitor').trim().slice(0, 120) || 'Website Visitor';
    const initialMsg = String(req.body?.message || '').trim().slice(0, 1500);
    const now = new Date();

    const candidates = Array.from(new Set([phone, normalizedDigits, rawPhone]));
    let customer = await Customer.findOne({
      tenantId: tenant._id,
      phone: { $in: candidates },
      isDeleted: { $ne: true },
    });

    const isNew = !customer;
    if (!customer) {
      customer = await Customer.create({
        tenantId: tenant._id,
        name,
        phone,
        sourceChannel: 'web_widget',
        channelLabel: 'Website Widget',
        lastMessageReceivedAt: now,
        lastInteraction: now,
        needsReply: true,
        chatStatus: 'open',
        leadStage: 'new_lead',
        tags: ['web_widget'],
        customFields: new Map<string, any>([['source', 'web_widget']]),
      });
    } else {
      customer.lastInteraction = now;
      customer.needsReply = true;
      if (!customer.sourceChannel || customer.sourceChannel === 'web') {
        customer.sourceChannel = 'web_widget';
      }
      if (!customer.tags.includes('web_widget')) customer.tags.push('web_widget');
      await customer.save();
    }

    if (initialMsg) {
      const msgDoc = await Message.create({
        tenantId: tenant._id,
        customerId: customer._id,
        channelLabel: 'Website Widget',
        senderType: 'customer',
        senderName: customer.name,
        direction: 'inbound',
        messageType: 'text',
        status: 'received',
        content: initialMsg,
      });
      await broadcastRealtimeEvent(tenant._id.toString(), 'message:new', {
        customer: { id: customer._id, name: customer.name, phone: customer.phone, sourceChannel: 'web_widget' },
        message: msgDoc,
      });
    }

    if (isNew) {
      await broadcastRealtimeEvent(tenant._id.toString(), 'customer:created', { customer });
    }

    const visitorToken = signWidgetVisitorToken({
      tenantId: tenant._id.toString(),
      customerId: customer._id.toString(),
      slug,
    });
    const primaryChannel = tenant.channels?.find((c) => c.isDefault) || tenant.channels?.[0];
    const waDigits = String(primaryChannel?.displayPhoneNumber || '').replace(/\D/g, '');
    const waUrl = waDigits
      ? `https://wa.me/${waDigits}?text=${encodeURIComponent(`Hi ${tenant.name}, I'm ${customer.name}.`)}`
      : null;

    return res.status(isNew ? 201 : 200).json({
      success: true,
      isNew,
      customerId: customer._id,
      visitorToken,
      waUrl,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to start web widget session.' });
  }
});

app.get('/api/widget/:slug/messages', async (req, res) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase();
    const token = String(req.query.token || '').trim();
    const verified = verifyWidgetVisitorToken(token, slug);
    if (!verified) return res.status(401).json({ error: 'Invalid or expired widget session.' });

    const messages = await Message.find({
      tenantId: verified.tenantId,
      customerId: verified.customerId,
      isInternalNote: { $ne: true },
    })
      .sort({ createdAt: 1 })
      .limit(100)
      .select('direction content messageType senderName status createdAt')
      .lean();

    return res.status(200).json({ messages });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to load widget messages.' });
  }
});

app.post('/api/widget/:slug/messages', widgetLeadLimiter, async (req, res) => {
  try {
    const slug = String(req.params.slug || '').toLowerCase();
    const token = String(req.body?.token || req.headers['x-widget-token'] || '').trim();
    const verified = verifyWidgetVisitorToken(token, slug);
    if (!verified) return res.status(401).json({ error: 'Invalid or expired widget session.' });

    const content = String(req.body?.content || '').trim().slice(0, 2000);
    if (!content) return res.status(400).json({ error: 'Message content is required.' });

    const customer = await Customer.findOne({
      _id: verified.customerId,
      tenantId: verified.tenantId,
      isDeleted: { $ne: true },
    });
    if (!customer) return res.status(404).json({ error: 'Widget customer session not found.' });

    const now = new Date();
    customer.lastInteraction = now;
    customer.lastMessageReceivedAt = now;
    customer.needsReply = true;
    await customer.save();

    const msg = await Message.create({
      tenantId: verified.tenantId,
      customerId: customer._id,
      channelLabel: 'Website Widget',
      senderType: 'customer',
      senderName: customer.name,
      direction: 'inbound',
      messageType: 'text',
      status: 'received',
      content,
    });

    await broadcastRealtimeEvent(verified.tenantId, 'message:new', {
      customer: { id: customer._id, name: customer.name, phone: customer.phone, sourceChannel: 'web_widget' },
      message: msg,
    });
    void triggerWorkflowsForEvent(verified.tenantId, 'keyword_match', customer, {
      incomingText: content,
      sourceChannel: 'web_widget',
    }).catch(() => {});

    return res.status(201).json({ success: true, message: msg });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to send widget message.' });
  }
});

app.get('/api/widget/:slug/stream', (req, res) => {
  const slug = String(req.params.slug || '').toLowerCase();
  const token = String(req.query.token || '').trim();
  const verified = verifyWidgetVisitorToken(token, slug);
  if (!verified) return res.status(401).json({ error: 'Invalid or expired widget session.' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ customerId: verified.customerId })}\n\n`);

  const unsub = subscribeTenantEvents(verified.tenantId, (payload) => {
    if (payload.eventName !== 'message:new') return;
    const msgCustId =
      payload.data?.customer?.id?.toString?.() ||
      payload.data?.customer?._id?.toString?.() ||
      payload.data?.message?.customerId?.toString?.() ||
      '';
    if (msgCustId !== verified.customerId) return;
    try {
      res.write(`event: message:new\ndata: ${JSON.stringify(payload.data)}\n\n`);
    } catch {
      // Socket closed
    }
  });

  const hb = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      clearInterval(hb);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(hb);
    unsub();
  });
});

// ── PUBLIC SHORT LINK REDIRECT & CLICK ATTRIBUTION (/r/:shortCode) ─────────
app.get('/r/:shortCode', publicEndpointLimiter, async (req, res) => {
  try {
    const code = String(req.params.shortCode || '').trim();
    if (!code) return res.status(404).json({ error: 'Short link not found.' });

    const link: any = await ShortLink.findOne({ shortCode: code })
      .setOptions({ controlPlaneBypass: true } as any)
      .lean();
    let isSafeTarget = false;
    if (link && isSafeExternalWebhookUrl(link.targetUrl)) {
      try {
        assertSafeOutboundUrlSyntax(link.targetUrl, { allowHttp: true });
        isSafeTarget = true;
      } catch {
        isSafeTarget = false;
      }
    }
    if (!link || !isSafeTarget) {
      return res.status(404).json({ error: 'Short link not found or unsafe target.' });
    }

    const ua = String(req.headers['user-agent'] || '');
    const isBotOrPreview =
      req.method === 'HEAD' ||
      /WhatsApp\/|facebookexternalhit|Slackbot|Twitterbot|Discordbot|\bbot\b|\bcrawler\b/i.test(ua);

    if (!isBotOrPreview) {
      const now = new Date();
      await ShortLink.updateOne(
        { _id: link._id },
        { $inc: { clickCount: 1 }, $push: { clickedAtList: now }, $set: { lastClickedAt: now } }
      )
        .setOptions({ controlPlaneBypass: true } as any)
        .catch(() => {});

      if (link.campaignId) {
        const campUpdate: Record<string, any> = { $inc: { buttonClickCount: 1 } };
        if (link.customerId) {
          campUpdate.$addToSet = { buttonClickedCustomerIds: link.customerId.toString() };
        }
        await BroadcastCampaign.updateOne(
          { _id: link.campaignId, ...(link.tenantId ? { tenantId: link.tenantId } : {}) },
          campUpdate,
          ...(link.tenantId ? [] : [{ controlPlaneBypass: true } as any])
        ).catch(() => {});
        await ScheduledMessage.updateMany(
          {
            ...(link.tenantId ? { tenantId: link.tenantId } : {}),
            campaignId: link.campaignId,
            ...(link.customerId ? { customerId: link.customerId } : {}),
          },
          { $set: { clickedAt: now, clickedButtonText: `ShortLink:${code}` } },
          ...(link.tenantId ? [] : [{ controlPlaneBypass: true } as any])
        ).catch(() => {});
      }
    }

    return res.redirect(302, link.targetUrl);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Short link redirect failed.' });
  }
});

// ── 21. DEV SIMULATION & TESTING TOOLKIT ──────────────────────────────────────
app.use('/api/dev', devRouter);

// ── 20. API ROOT STATUS (No Legacy UI Served on api.tharo.tech) ──────────────
app.get('/', (_req, res) => {
  return res.status(200).json({
    service: 'Tharo Kernel OS API',
    status: 'online',
    health: '/health',
  });
});

// ── 21. 404 NOT FOUND HANDLER FOR API ROUTES ──────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found.' });
});

// ── 20. GLOBAL ERROR HANDLER ──────────────────────────────────────────────────
app.use((err: any, _req: any, res: any, _next: any) => {
  console.error('[Global Error]', err.message);
  if (sentryDsn && (!err.status || err.status >= 500)) {
    Sentry.captureException(err);
  }
  res.status(err.status || 500).json({ error: err.message || 'Internal server error.' });
});

// ── 21. BOOTSTRAP INITIALIZATION ──────────────────────────────────────────────
async function bootstrap() {
  try {
    let mongoUri = MONGO_URI;
    const isPlaceholderUri = mongoUri.includes('<username>') || mongoUri.includes('cluster0.abcde.mongodb.net');
    const mongooseConnectionOptions: mongoose.ConnectOptions = {
      maxPoolSize: Number(process.env.MONGO_MAX_POOL_SIZE || 15),
      minPoolSize: Number(process.env.MONGO_MIN_POOL_SIZE || 2),
      socketTimeoutMS: 45000,
      serverSelectionTimeoutMS: 5000,
      readPreference: 'secondaryPreferred'
    };

    let usedMemoryDb = false;
    try {
      if (isPlaceholderUri) {
        throw new Error('Placeholder MongoDB URI in development');
      }
      console.log(`[Kernel OS v2.0] Connecting to MongoDB (${mongoUri.includes('mongodb+srv') ? 'Atlas' : 'Local'})...`);
      await mongoose.connect(mongoUri, mongooseConnectionOptions);
      console.log(' [Database] MongoDB connection established.');
    } catch (connectErr: any) {
      const canUseMemoryDb =
        process.env.NODE_ENV !== 'production' &&
        (process.env.ALLOW_MEMORY_DB === 'true' ||
          process.env.NODE_ENV === 'development' ||
          process.env.NODE_ENV === 'test' ||
          !process.env.MONGO_URI ||
          isPlaceholderUri);
      if (canUseMemoryDb) {
        console.warn(`️ [Database] Could not connect to "${mongoUri}". Spawning embedded dev MongoDB instance...`);
        const { MongoMemoryServer } = await import('mongodb-memory-server');
        const mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
        mongoUri = mongod.getUri();
        await mongoose.connect(mongoUri, mongooseConnectionOptions);
        usedMemoryDb = true;
        console.log(` [Database] Embedded in-memory MongoDB online: ${mongoUri}`);
      } else {
        throw connectErr;
      }
    }

    // Ensure idempotent WABA-scoped MetaTemplate unique index migration
    await ensureMetaTemplateWabaIndexMigration().catch((migErr: any) => {
      console.warn('[MetaTemplate Migration Warning]', migErr?.message || migErr);
    });

    // Ensure every existing tenant user (including tharo-demo & Salon users) has an active Membership row
    await backfillExistingUsersMemberships().catch((memErr: any) => {
      console.warn('[Membership Backfill Warning]', memErr?.message || memErr);
    });

    // Initialize isolated Wedding OS DB (`tharo_wedding_os`) & system presets (non-fatal if standalone Wedding URI unreachable)
    try {
      await initWeddingConnection();
      ensureSystemPresetsSeeded().catch(err => console.warn('[Wedding Presets Warning]', err.message));
      await backfillExistingWeddingAgenciesToCore().catch((wedBridgeErr: any) => {
        console.warn('[Wedding CoreBridge Backfill Warning]', wedBridgeErr?.message || wedBridgeErr);
      });
    } catch (wedInitErr: any) {
      console.warn('[Wedding Connection Warning] Other OS verticals unaffected:', wedInitErr?.message || wedInitErr);
    }

    // Initialize distributed Redis cache and rate limiting engine
    initRedis();
    startBullMqWorkers(processSingleScheduledMessageById, processInboundWebhookInboxById);

    // Auto-attach Meta Sandbox Test channel strictly to `tharo-demo` workspace for non-Salon demo OSes
    const testWabaId = process.env.META_TEST_WABA_ID;
    const testPhoneId = process.env.META_TEST_PHONE_NUMBER_ID;
    const testToken = process.env.META_TEST_ACCESS_TOKEN;
    const testDisplay = process.env.META_TEST_DISPLAY_NUMBER || '+15551691999';
    if (testWabaId && testPhoneId && testToken) {
      let targetTenant = await Tenant.findOne({ slug: 'tharo-demo' });
      if (!targetTenant) {
        targetTenant = await Tenant.create({
          name: 'Tharo Sandbox Workspace',
          slug: 'tharo-demo',
          vertical: 'real_estate',
          planTier: 'enterprise',
          billingStatus: 'active',
          wallet: { balance: 1500, currency: 'INR' },
          channels: []
        });
      }
      targetTenant.channels.forEach((ch) => {
        if (ch.phoneNumberId !== testPhoneId) ch.isDefault = false;
      });
      const existingCh = targetTenant.channels.find((ch) => ch.phoneNumberId === testPhoneId);
      if (existingCh) {
        existingCh.wabaId = testWabaId;
        existingCh.displayPhoneNumber = testDisplay;
        existingCh.accessToken = testToken.startsWith('mock_') ? testToken : encryptSecret(testToken);
        existingCh.isDefault = true;
      } else {
        targetTenant.channels.push({
          channelId: 'wa_meta_test',
          label: 'Meta Sandbox Test Line',
          wabaId: testWabaId,
          phoneNumberId: testPhoneId,
          displayPhoneNumber: testDisplay,
          accessToken: testToken.startsWith('mock_') ? testToken : encryptSecret(testToken),
          webhookVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN || 'kernel_verify_token',
          qualityRating: 'GREEN',
          messagingLimitTier: 'TIER_250',
          isDefault: true,
          assignedQueues: ['general']
        });
      }
      await targetTenant.save();
      await invalidateTenantCache(targetTenant);
      console.log(` [Meta Sandbox] Attached ${testDisplay} (${testPhoneId}) to tenant "${targetTenant.slug}".`);
    }

    // Seed Central Salon Thane (large) & Santosh Salon (medium) automatically on embedded dev DB (or explicit opt-in)
    if (
      usedMemoryDb ||
      process.env.SEED_LAUNCH_SALONS_ON_BOOT === 'true'
    ) {
      try {
        const { seedLaunchSalonWorkspaces } = await import('./scripts/seedLaunchSalons');
        await seedLaunchSalonWorkspaces({
          forceReseed: false,
          cleanLegacyDemo: true,
          silent: false,
        });
      } catch (seedBootErr: any) {
        console.warn('[Launch Salons Boot Seed Warning]', seedBootErr?.message || seedBootErr);
      }
    }

    // Ensure configured SUPER_ADMIN exists in non-production (e.g. embedded MongoMemoryServer)
    if (
      process.env.NODE_ENV !== 'production' &&
      process.env.SUPER_ADMIN_EMAIL &&
      process.env.SUPER_ADMIN_PASSWORD
    ) {
      const [{ default: User }, { hashPassword }] = await Promise.all([
        import('./core/auth/User'),
        import('./core/auth/authService'),
      ]);
      const saEmail = process.env.SUPER_ADMIN_EMAIL.trim().toLowerCase();
      const existingSa = await User.findOne({ email: saEmail });
      if (!existingSa) {
        await User.create({
          name: (process.env.SUPER_ADMIN_NAME || 'Platform Owner').trim(),
          email: saEmail,
          passwordHash: await hashPassword(process.env.SUPER_ADMIN_PASSWORD),
          role: 'SUPER_ADMIN',
          tenantId: null,
          isActive: true,
        });
        console.log(` [HQ Dev Bootstrap] Seeded SUPER_ADMIN account: ${saEmail}`);
      }
    }

    // Daily template sync + auto-submit fixed Salon templates on connected channels (distributed-locked)
    const runTemplateSyncDaily = () => {
      void (async () => {
        const lockToken = await acquireLock('cron:template-sync-daily', 3600);
        if (!lockToken) return;
        try {
          await syncAllTenantsTemplates();
          await scheduleSalonTemplatesAutoSubmissionForConnectedTenants('server_boot_sync');
        } catch (err: any) {
          console.error('[Template Sync Error]', err?.message || err);
        } finally {
          await releaseLock('cron:template-sync-daily', lockToken);
        }
      })();
    };
    const templateSyncInitTimer = setTimeout(runTemplateSyncDaily, 10000);
    templateSyncInitTimer.unref?.();
    const templateSyncDailyInterval = setInterval(runTemplateSyncDaily, 24 * 60 * 60 * 1000);
    templateSyncDailyInterval.unref?.();

    const runInProcessCron =
      process.env.NODE_ENV !== 'test' &&
      (process.env.ENABLE_IN_PROCESS_CRON === 'true' || process.env.NODE_ENV === 'development');

    let weeklySchedulerInterval: ReturnType<typeof setInterval> | null = null;
    let weddingDispatchInterval: ReturnType<typeof setInterval> | null = null;

    if (runInProcessCron) {
      // Periodic weekly repeat workflow scheduler (every 60 seconds; guarded by distributed lock + lastWeeklyRunSlot)
      weeklySchedulerInterval = setInterval(() => {
        void (async () => {
          const lockToken = await acquireLock('cron:weekly-workflows', 55);
          if (!lockToken) return;
          try {
            await runWeeklyWorkflowScheduler();
          } catch (err: any) {
            console.warn('[Weekly Scheduler Error]', err?.message || err);
          } finally {
            await releaseLock('cron:weekly-workflows', lockToken);
          }
        })();
      }, 60 * 1000);
      weeklySchedulerInterval.unref?.();

      // Background 60s automated Wedding WhatsApp reminder & live alert worker + 6h retention sweep
      let weddingDispatchInFlight = false;
      weddingDispatchInterval = setInterval(async () => {
        if (weddingDispatchInFlight) return;
        weddingDispatchInFlight = true;
        const lockToken = await acquireLock('cron:wedding-dispatch', 55);
        try {
          if (!lockToken) return;
          const [
            { dispatchDueWeddingMessageJobs },
            { runWeddingRetentionSweep },
            { reconcileExpiredWeddingPaymentOrders },
            { runWeddingEventCompletedAutoLockSweep },
          ] = await Promise.all([
            import('./wedding/services/messagingOrchestrator'),
            import('./wedding/services/mediaAndArchiveService'),
            import('./wedding/billing/weddingBillingService'),
            import('./wedding/services/ceremonyStateService'),
          ]);
          await dispatchDueWeddingMessageJobs(50);
          await runWeddingRetentionSweep().catch((retErr: any) => {
            console.warn('[Wedding Retention Sweep Warning]', retErr?.message || retErr);
          });
          await reconcileExpiredWeddingPaymentOrders().catch((expErr: any) => {
            console.warn('[Wedding Billing Expiry Sweep Warning]', expErr?.message || expErr);
          });
          await runWeddingEventCompletedAutoLockSweep().catch((lockErr: any) => {
            console.warn('[Wedding Event Auto-Lock Warning]', lockErr?.message || lockErr);
          });
        } catch {
          // Non-blocking cron fallback
        } finally {
          if (lockToken) await releaseLock('cron:wedding-dispatch', lockToken);
          weddingDispatchInFlight = false;
        }
      }, 60 * 1000);
      weddingDispatchInterval.unref?.();
    }

    const httpServer = app.listen(PORT, () => {
      console.log(` [Kernel OS] Running on http://localhost:${PORT}`);
      console.log(` [Webhook] Ready at POST /api/webhook`);
      console.log(`️  [Queue] Ready at POST /api/cron/dispatch (BULLMQ_ENABLED=${isBullMqEnabled()})`);
      console.log(` [Auth] Ready at /api/auth`);
      console.log(` [Customers] Ready at /api/customers`);
      console.log(`‍ [Agents] Ready at /api/agents`);
      console.log(` [Analytics] Ready at /api/analytics`);
      console.log(` [Campaigns] Ready at /api/campaigns`);
      console.log(`️  [Admin] Ready at /api/admin`);
    });

    const shutdown = async (signal: string) => {
      if (isShuttingDown) return;
      isShuttingDown = true;
      console.log(`[Kernel OS] Received ${signal}. Starting graceful shutdown...`);
      clearTimeout(templateSyncInitTimer);
      clearInterval(templateSyncDailyInterval);
      if (weeklySchedulerInterval) clearInterval(weeklySchedulerInterval);
      if (weddingDispatchInterval) clearInterval(weddingDispatchInterval);

      try {
        await Promise.race([
          new Promise<void>((resolve) => httpServer.close(() => resolve())),
          new Promise<void>((resolve) => setTimeout(resolve, 15000).unref?.())
        ]);
        await stopBullMqWorkers();
        await closeBullMqQueues();
        await closeRealtimeEventHub();
        await disconnectRedis();
        await closeWeddingConnection();
        const { closeAllTenantSiloDbs } = await import('./core/db/tenantDbRegistry');
        await closeAllTenantSiloDbs();
        if (mongoose.connection.readyState !== 0) {
          await mongoose.connection.close();
        }
        console.log('[Kernel OS] Graceful shutdown complete.');
        process.exit(0);
      } catch (shutdownErr: any) {
        console.error('[Kernel OS] Error during shutdown:', shutdownErr?.message || shutdownErr);
        process.exit(1);
      }
    };

    process.once('SIGTERM', () => void shutdown('SIGTERM'));
    process.once('SIGINT', () => void shutdown('SIGINT'));
  } catch (err) {
    console.error(' [Bootstrap Error] Could not start server:', err);
    process.exit(1);
  }
}

export { app, handleHealthCheck };

if (process.env.THARO_SKIP_AUTO_BOOTSTRAP !== 'true' && require.main === module) {
  bootstrap();
}
