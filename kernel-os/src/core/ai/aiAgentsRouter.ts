import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import { requireAuth, requireRole } from '../auth/authMiddleware';
import { enforceTenantScope } from '../auth/enforceTenantScope';
import Tenant, { ITenant, invalidateTenantCache } from '../tenant/Tenant';
import { decryptSecret, encryptSecret } from '../security/secretCrypto';
import AiUsageLog from './AiUsageLog';
import { buildPipoBrainSystemPrompt } from './aiReplyEngine';
import {
  debitPipoCredits,
  ensureTenantCreditWalletsInitialized,
  PIPO_CREDIT_COSTS,
} from '../wallet/walletService';
import {
  AiProviderType,
  GEMINI_DEFAULT_MODEL,
  getDefaultModelForProvider,
  parseHandoffSentinel,
  resolveTenantAiExecutionConfig,
  runGeminiAdvisorOrChat,
  testAiProviderCredentials,
  validateCustomAiEndpoint,
} from './geminiService';

const router = Router();
router.use(requireAuth);
router.use(enforceTenantScope);

const aiPlaygroundLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  keyGenerator: (req: Request) =>
    `ai_pg:${(req as any).user?.tenantId || (req as any).user?.userId || req.ip || 'anon'}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'AI Playground rate limit exceeded (max 20 requests/minute).',
    code: 'AI_PLAYGROUND_RATE_LIMIT',
  },
});

const VALID_PROVIDERS: AiProviderType[] = ['gemini', 'openai', 'anthropic', 'groq', 'custom'];

function maskApiKey(rawPlaintext: string): string {
  const val = String(rawPlaintext || '').trim();
  if (!val) return '';
  if (val.length <= 4) return '••••';
  return `••••${val.slice(-4)}`;
}

export function sanitizeAiConfigResponse(aiConfig?: ITenant['aiConfig'] | null) {
  const decryptedKey = decryptSecret(aiConfig?.customApiKey);
  const hasCustomApiKey = Boolean(decryptedKey);
  const keyMode: 'default_pipo' | 'byok' = aiConfig?.keyMode === 'byok' ? 'byok' : 'default_pipo';
  const provider: AiProviderType = VALID_PROVIDERS.includes(aiConfig?.provider as AiProviderType)
    ? (aiConfig?.provider as AiProviderType)
    : 'gemini';

  return {
    enabled: aiConfig?.enabled ?? true,
    keyMode,
    configured: keyMode === 'byok' && hasCustomApiKey,
    provider,
    model: aiConfig?.model || getDefaultModelForProvider(provider),
    customEndpoint: aiConfig?.customEndpoint || '',
    hasCustomApiKey,
    customApiKeyMasked: hasCustomApiKey ? maskApiKey(decryptedKey) : '',
    autoReplyMaxPerConversation: Math.max(0, Number(aiConfig?.autoReplyMaxPerConversation || 0)),
    handoffAgentId: aiConfig?.handoffAgentId || '',
    systemPromptOverride: aiConfig?.systemPromptOverride || '',
    knowledgeBaseText: aiConfig?.knowledgeBaseText || '',
    temperature: aiConfig?.temperature ?? 0.2,
    maxTokens: aiConfig?.maxTokens ?? 220,
    contextMessageCount: aiConfig?.contextMessageCount ?? 6,
    replyDelaySeconds: aiConfig?.replyDelaySeconds ?? 3,
    humanProxyEnabled: aiConfig?.humanProxyEnabled ?? true,
    humanProxyDraftOnly: aiConfig?.humanProxyDraftOnly ?? false,
    tonePreset: aiConfig?.tonePreset ?? 'warm_concierge',
    responseLength: aiConfig?.responseLength ?? 'short',
    habits: Array.isArray(aiConfig?.habits)
      ? aiConfig.habits
      : ['match_language', 'booking_nudge', 'no_unlisted_discounts'],
    customHabitsText: aiConfig?.customHabitsText || '',
    extraKnowledge: Array.isArray(aiConfig?.extraKnowledge) ? aiConfig.extraKnowledge : [],
  };
}

export function applyAiConfigUpdates(tenant: ITenant, aiConfig: Record<string, any>): void {
  if (!tenant.aiConfig) {
    tenant.aiConfig = {
      enabled: true,
      keyMode: 'default_pipo',
      provider: 'gemini',
      model: GEMINI_DEFAULT_MODEL,
      temperature: 0.2,
      maxTokens: 220,
    };
  }

  if (aiConfig.enabled !== undefined) {
    tenant.aiConfig.enabled = Boolean(aiConfig.enabled);
  }
  if (aiConfig.keyMode !== undefined) {
    if (aiConfig.keyMode !== 'default_pipo' && aiConfig.keyMode !== 'byok') {
      throw Object.assign(new Error('Invalid keyMode. Must be "default_pipo" or "byok".'), { status: 400 });
    }
    tenant.aiConfig.keyMode = aiConfig.keyMode;
  }
  if (aiConfig.provider !== undefined) {
    if (!VALID_PROVIDERS.includes(aiConfig.provider as AiProviderType)) {
      throw Object.assign(new Error(`Invalid AI provider "${aiConfig.provider}".`), { status: 400 });
    }
    tenant.aiConfig.provider = aiConfig.provider as AiProviderType;
  }
  if (aiConfig.model !== undefined) {
    const modelStr = String(aiConfig.model || '').trim();
    tenant.aiConfig.model = modelStr || getDefaultModelForProvider(tenant.aiConfig.provider || 'gemini');
  }
  if (aiConfig.customEndpoint !== undefined) {
    const ep = String(aiConfig.customEndpoint || '').trim();
    tenant.aiConfig.customEndpoint = ep ? validateCustomAiEndpoint(ep) : '';
  }
  if (aiConfig.customApiKey !== undefined) {
    const keyStr = String(aiConfig.customApiKey || '').trim();
    if (keyStr && !keyStr.startsWith('••')) {
      tenant.aiConfig.customApiKey = encryptSecret(keyStr);
    }
  }
  if (aiConfig.autoReplyMaxPerConversation !== undefined) {
    const cap = Math.max(0, Math.round(Number(aiConfig.autoReplyMaxPerConversation) || 0));
    tenant.aiConfig.autoReplyMaxPerConversation = cap;
  }
  if (aiConfig.handoffAgentId !== undefined) {
    const rawAgentId = String(aiConfig.handoffAgentId || '').trim();
    if (
      rawAgentId &&
      rawAgentId !== 'round_robin' &&
      !mongoose.Types.ObjectId.isValid(rawAgentId)
    ) {
      throw Object.assign(new Error('Invalid handoffAgentId.'), { status: 400 });
    }
    tenant.aiConfig.handoffAgentId = rawAgentId;
  }
  if (aiConfig.systemPromptOverride !== undefined) {
    tenant.aiConfig.systemPromptOverride = String(aiConfig.systemPromptOverride);
  }
  if (aiConfig.knowledgeBaseText !== undefined) {
    tenant.aiConfig.knowledgeBaseText = String(aiConfig.knowledgeBaseText).slice(0, 50000);
  }
  if (aiConfig.temperature !== undefined) {
    tenant.aiConfig.temperature = Math.max(0, Math.min(1, Number(aiConfig.temperature) || 0.2));
  }
  if (aiConfig.maxTokens !== undefined) {
    tenant.aiConfig.maxTokens = Math.max(80, Math.min(800, Number(aiConfig.maxTokens) || 220));
  }
  if (aiConfig.contextMessageCount !== undefined) {
    tenant.aiConfig.contextMessageCount = Math.max(
      1,
      Math.min(30, Math.round(Number(aiConfig.contextMessageCount) || 6))
    );
  }
  if (aiConfig.replyDelaySeconds !== undefined) {
    tenant.aiConfig.replyDelaySeconds = Math.max(
      0,
      Math.min(120, Math.round(Number(aiConfig.replyDelaySeconds) || 0))
    );
  }
  if (aiConfig.humanProxyEnabled !== undefined) {
    tenant.aiConfig.humanProxyEnabled = Boolean(aiConfig.humanProxyEnabled);
  }
  if (aiConfig.humanProxyDraftOnly !== undefined) {
    tenant.aiConfig.humanProxyDraftOnly = Boolean(aiConfig.humanProxyDraftOnly);
  }
  if (
    aiConfig.tonePreset !== undefined &&
    ['warm_concierge', 'clinical_professional', 'consultative_sales', 'crisp_direct'].includes(
      String(aiConfig.tonePreset)
    )
  ) {
    tenant.aiConfig.tonePreset = aiConfig.tonePreset;
  }
  if (
    aiConfig.responseLength !== undefined &&
    ['short', 'balanced', 'detailed'].includes(String(aiConfig.responseLength))
  ) {
    tenant.aiConfig.responseLength = aiConfig.responseLength;
  }
  if (Array.isArray(aiConfig.habits)) {
    tenant.aiConfig.habits = aiConfig.habits
      .map((h: any) => String(h).trim())
      .filter(Boolean)
      .slice(0, 20);
  }
  if (aiConfig.customHabitsText !== undefined) {
    tenant.aiConfig.customHabitsText = String(aiConfig.customHabitsText).slice(0, 4000);
  }
  if (Array.isArray(aiConfig.extraKnowledge)) {
    tenant.aiConfig.extraKnowledge = aiConfig.extraKnowledge
      .filter((item: any) => item && String(item.title || '').trim() && String(item.content || '').trim())
      .slice(0, 25)
      .map((item: any, idx: number) => ({
        id: String(item.id || `kb_${Date.now()}_${idx}`).trim(),
        title: String(item.title).trim().slice(0, 120),
        category: String(item.category || 'General').trim().slice(0, 50),
        content: String(item.content).trim().slice(0, 8000),
        enabled: item.enabled !== false,
      }));
  }
}

async function resolveTargetTenant(req: Request): Promise<ITenant | null> {
  const requestedId = String(
    (req.query?.tenantId as string) ||
      (req.body?.tenantId as string) ||
      (req.headers?.['x-tenant-id'] as string) ||
      ''
  ).trim();
  const requestedSlug = String(
    (req.query?.slug as string) || (req.body?.slug as string) || ''
  )
    .trim()
    .toLowerCase();

  if (req.user?.role === 'SUPER_ADMIN' || !req.user?.tenantId) {
    if (requestedId) {
      if (mongoose.Types.ObjectId.isValid(requestedId)) {
        const byId = await Tenant.findById(requestedId);
        if (byId) return byId;
      }
      const byIdAsSlug = await Tenant.findOne({ slug: requestedId.toLowerCase() });
      if (byIdAsSlug) return byIdAsSlug;
    }
    if (requestedSlug) {
      const bySlug = await Tenant.findOne({ slug: requestedSlug });
      if (bySlug) return bySlug;
    }
  }

  if (req.user?.tenantId) {
    const authTenantId = String(req.user.tenantId).trim();
    if (mongoose.Types.ObjectId.isValid(authTenantId)) {
      const byAuthId = await Tenant.findById(authTenantId);
      if (byAuthId) return byAuthId;
    } else {
      const byAuthSlug = await Tenant.findOne({ slug: authTenantId.toLowerCase() });
      if (byAuthSlug) return byAuthSlug;
    }
  }

  // Dev / demo fallback matching server.ts when operating against demo workspace
  if (
    process.env.NODE_ENV !== 'production' &&
    (requestedSlug === 'tharo-demo' ||
      requestedId.toLowerCase() === 'tharo-demo' ||
      !requestedId)
  ) {
    return (await Tenant.findOne({ slug: 'tharo-demo' })) || (await Tenant.findOne({}));
  }

  return null;
}

// ── GET /api/ai/config : Fetch sanitized tenant AI & BYOK config ──────────────
router.get('/config', async (req: Request, res: Response) => {
  try {
    const tenant = await resolveTargetTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const sanitized = sanitizeAiConfigResponse(tenant.aiConfig);
    return res.status(200).json({
      ...sanitized,
      aiConfig: sanitized,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to fetch AI config.' });
  }
});

// ── POST /api/ai/test : Live test candidate or stored BYOK provider keys ──────
router.post('/test', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenant = await resolveTargetTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const payload = (req.body?.aiConfig && typeof req.body.aiConfig === 'object' ? req.body.aiConfig : req.body) || {};
    const provider = (payload.provider || tenant.aiConfig?.provider || 'gemini') as AiProviderType;
    if (!VALID_PROVIDERS.includes(provider)) {
      return res.status(400).json({ ok: false, error: `Unsupported AI provider "${provider}".` });
    }

    const model = String(payload.model || tenant.aiConfig?.model || '').trim() || getDefaultModelForProvider(provider);
    const rawEndpoint =
      payload.customEndpoint !== undefined ? String(payload.customEndpoint).trim() : tenant.aiConfig?.customEndpoint;
    const rawKeyInput = typeof payload.customApiKey === 'string' ? payload.customApiKey.trim() : '';
    if (
      String(tenant.vertical || '').toLowerCase() === 'salon' &&
      (payload.keyMode === 'byok' || payload.keyMode === 'custom_key' || Boolean(rawKeyInput))
    ) {
      const { loadSalonTenantCapabilities } = await import('../salon/salonTierAndRoleGuards');
      const caps = await loadSalonTenantCapabilities(String(tenant._id));
      if (!caps.features.byokAiKeys) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          requiredTier: 'ultra',
          currentTier: caps.id,
          feature: 'byokAiKeys',
          error: 'Testing custom BYOK AI keys requires Salon Ultra or Custom.',
        });
      }
    }
    const effectiveKey =
      rawKeyInput && !rawKeyInput.startsWith('••')
        ? rawKeyInput
        : decryptSecret(tenant.aiConfig?.customApiKey);

    const result = await testAiProviderCredentials({
      provider,
      model,
      customEndpoint: rawEndpoint,
      customApiKey: effectiveKey,
    });

    if (!result.ok) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(400).json({
      ok: false,
      error: err.message || 'Provider credential test failed.',
    });
  }
});

// ── POST /api/ai/config : Save & encrypt BYOK / AI agent configuration ────────
router.post('/config', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenant = await resolveTargetTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const payload = (req.body?.aiConfig && typeof req.body.aiConfig === 'object' ? req.body.aiConfig : req.body) || {};
    if (
      String(tenant.vertical || '').toLowerCase() === 'salon' &&
      (payload.keyMode === 'byok' || payload.keyMode === 'custom_key')
    ) {
      const { loadSalonTenantCapabilities } = await import('../salon/salonTierAndRoleGuards');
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
    applyAiConfigUpdates(tenant, payload);

    await tenant.save();
    await invalidateTenantCache(tenant);

    const sanitized = sanitizeAiConfigResponse(tenant.aiConfig);
    return res.status(200).json({
      success: true,
      ...sanitized,
      aiConfig: sanitized,
    });
  } catch (err: any) {
    const status = Number(err?.status) || (String(err?.message || '').includes('Custom AI endpoint') ? 400 : 500);
    return res.status(status).json({ error: err.message || 'Failed to save AI config.' });
  }
});

// ── DELETE /api/ai/config : Reset BYOK override back to Default Pipo ──────────
router.delete('/config', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenant = await resolveTargetTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (!tenant.aiConfig) {
      tenant.aiConfig = {
        enabled: true,
        keyMode: 'default_pipo',
        provider: 'gemini',
        model: GEMINI_DEFAULT_MODEL,
        temperature: 0.2,
        maxTokens: 220,
      };
    } else {
      tenant.aiConfig.keyMode = 'default_pipo';
      tenant.aiConfig.customApiKey = '';
      tenant.aiConfig.customEndpoint = '';
      tenant.aiConfig.provider = 'gemini';
      tenant.aiConfig.model = GEMINI_DEFAULT_MODEL;
    }

    await tenant.save();
    await invalidateTenantCache(tenant);

    const sanitized = sanitizeAiConfigResponse(tenant.aiConfig);
    return res.status(200).json({
      success: true,
      ...sanitized,
      aiConfig: sanitized,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to reset AI config.' });
  }
});

// ── POST /api/ai/playground : Admin-only multi-turn AI test (billed when using platform keys) ──
router.post(
  '/playground',
  requireRole('SUPER_ADMIN', 'TENANT_ADMIN'),
  aiPlaygroundLimiter,
  async (req: Request, res: Response) => {
    try {
      const tenant = await resolveTargetTenant(req);
      if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

      const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];
      const normalizedMessages: Array<{ role: 'user' | 'assistant'; content: string }> = rawMessages
        .slice(-20)
        .map((m: any): { role: 'user' | 'assistant'; content: string } => ({
          role: m?.role === 'assistant' ? 'assistant' : 'user',
          content: String(m?.content || '').trim(),
        }))
        .filter((m: { role: 'user' | 'assistant'; content: string }) => m.content.length > 0);

      if (normalizedMessages.length === 0) {
        return res.status(400).json({ error: 'At least one message is required for playground testing.' });
      }
      const lastTurn = normalizedMessages[normalizedMessages.length - 1];
      if (lastTurn.role !== 'user') {
        return res.status(400).json({ error: 'The latest playground message must have role "user".' });
      }

      const overrideInput =
        req.body?.overrideConfig && typeof req.body.overrideConfig === 'object' ? req.body.overrideConfig : {};

      // Disallow arbitrary provider/endpoint/key/billing overrides in playground requests
      if (
        overrideInput.customEndpoint !== undefined ||
        overrideInput.customApiKey !== undefined ||
        overrideInput.keyMode !== undefined ||
        overrideInput.provider !== undefined
      ) {
        return res.status(400).json({
          error:
            'Playground overrideConfig cannot override provider, keyMode, customEndpoint, or customApiKey. Save provider credentials via PUT /api/ai/config first.',
          code: 'PLAYGROUND_OVERRIDE_FORBIDDEN',
        });
      }

      const baseCfg: NonNullable<ITenant['aiConfig']> = tenant.aiConfig
        ? { ...(typeof (tenant.aiConfig as any).toObject === 'function' ? (tenant.aiConfig as any).toObject() : tenant.aiConfig) }
        : {
            enabled: true,
            keyMode: 'default_pipo',
            provider: 'gemini',
            model: GEMINI_DEFAULT_MODEL,
            temperature: 0.2,
            maxTokens: 220,
          };

      // Only allow safe prompt/behavior preview overrides
      const mergedAiConfig: NonNullable<ITenant['aiConfig']> = {
        ...baseCfg,
        ...(overrideInput.systemPromptOverride !== undefined
          ? { systemPromptOverride: String(overrideInput.systemPromptOverride).slice(0, 8000) }
          : {}),
        ...(overrideInput.knowledgeBaseText !== undefined
          ? { knowledgeBaseText: String(overrideInput.knowledgeBaseText).slice(0, 50000) }
          : {}),
        ...(overrideInput.temperature !== undefined
          ? { temperature: Math.max(0, Math.min(1, Number(overrideInput.temperature) || 0.2)) }
          : {}),
        ...(overrideInput.maxTokens !== undefined
          ? { maxTokens: Math.max(80, Math.min(800, Number(overrideInput.maxTokens) || 220)) }
          : {}),
        ...(overrideInput.tonePreset !== undefined ? { tonePreset: overrideInput.tonePreset } : {}),
        ...(overrideInput.responseLength !== undefined ? { responseLength: overrideInput.responseLength } : {}),
        ...(Array.isArray(overrideInput.habits) ? { habits: overrideInput.habits.slice(0, 20) } : {}),
        ...(overrideInput.customHabitsText !== undefined
          ? { customHabitsText: String(overrideInput.customHabitsText).slice(0, 4000) }
          : {}),
        ...(Array.isArray(overrideInput.extraKnowledge)
          ? { extraKnowledge: overrideInput.extraKnowledge.slice(0, 25) }
          : {}),
      };

      const mergedTenant: Pick<ITenant, 'name' | 'vertical' | 'settings' | 'aiConfig'> = {
        name: tenant.name,
        vertical: tenant.vertical,
        settings: tenant.settings,
        aiConfig: mergedAiConfig,
      };

      const { systemPrompt, maxOutputTokens } = buildPipoBrainSystemPrompt(
        mergedTenant,
        '',
        typeof req.body?.customerName === 'string' ? req.body.customerName.trim() : 'Playground User'
      );

      const execCfg = resolveTenantAiExecutionConfig(mergedAiConfig);
      let creditsCharged = 0;

      // Deduct Pipo credits when using platform keys (BYOK remains 0 platform credits)
      if (execCfg.keySource === 'default_pipo') {
        const creditCost = PIPO_CREDIT_COSTS.WHATSAPP_AUTOREPLY || 1;
        const freshWalletTenant = await ensureTenantCreditWalletsInitialized(tenant._id.toString());
        const avail =
          Math.max(0, Number(freshWalletTenant.pipoCredits?.monthlyRemaining || 0)) +
          Math.max(0, Number(freshWalletTenant.pipoCredits?.topUpBalance || 0));
        if (avail < creditCost) {
          return res.status(402).json({
            error: 'Insufficient Pipo AI credits for playground test.',
            code: 'PIPO_CREDITS_EXHAUSTED',
          });
        }
        try {
          await debitPipoCredits({
            tenantId: tenant._id.toString(),
            credits: creditCost,
            category: 'adjustment',
            description: 'AI Playground test prompt (platform key)',
          });
        } catch (debitErr: any) {
          return res.status(402).json({
            error: debitErr?.message || 'Insufficient Pipo AI credits for playground test.',
            code: 'PIPO_CREDITS_EXHAUSTED',
          });
        }
        creditsCharged = creditCost;
      }

      const history = normalizedMessages.slice(0, -1);
      const pgStart = Date.now();

      const llmRes = await runGeminiAdvisorOrChat({
        systemInstruction: systemPrompt,
        history,
        userPrompt: lastTurn.content,
        temperature: mergedAiConfig.temperature ?? 0.2,
        maxOutputTokens,
        aiOverride: {
          keySource: execCfg.keySource,
          provider: execCfg.provider,
          model: execCfg.model,
          customApiKey: execCfg.apiKey,
          customEndpoint: execCfg.customEndpoint,
        },
        usageTracking: {
          tenantId: tenant._id.toString(),
          mode: 'playground',
          creditsCharged,
        },
      });

      const { cleanText, handoff } = parseHandoffSentinel(llmRes.text || '');
      const finalReply =
        cleanText ||
        (handoff
          ? 'Let me connect you with one of our team specialists right away — they will assist you shortly.'
          : 'No reply generated.');

      return res.status(200).json({
        reply: finalReply,
        replyText: finalReply,
        handoff,
        provider: llmRes.provider,
        model: llmRes.model,
        keySource: execCfg.keySource,
        usage: llmRes.usage,
        latencyMs: Date.now() - pgStart,
        creditsCharged,
      });
    } catch (err: any) {
      const msg = err?.response?.data?.error?.message || err?.message || 'Playground run failed.';
      const status = String(msg).includes('Custom AI endpoint') ? 400 : 500;
      return res.status(status).json({ error: msg });
    }
  }
);

// ── GET /api/ai/usage : MongoDB $group aggregated token, credit, COGS & handoff telemetry ──
router.get('/usage', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenant = await resolveTargetTenant(req);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const rawDays = Number(req.query.days);
    const days: 7 | 30 | 90 = rawDays === 7 || rawDays === 90 ? rawDays : 30;

    let tz = String(req.query.tz || tenant.settings?.businessHours?.timezone || 'Asia/Kolkata').trim();
    try {
      new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
    } catch {
      tz = 'Asia/Kolkata';
    }

    const dayFormatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });

    const todayStr = dayFormatter.format(new Date());
    const todayUtcNoon = new Date(`${todayStr}T12:00:00Z`).getTime();

    const dayKeys: string[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const dt = new Date(todayUtcNoon - i * 24 * 60 * 60 * 1000);
      dayKeys.push(dt.toISOString().slice(0, 10));
    }

    const cutoffDate = new Date(Date.now() - (days + 1) * 24 * 60 * 60 * 1000);
    const [aggResult] = await AiUsageLog.aggregate([
      {
        $match: {
          tenantId: tenant._id,
          createdAt: { $gte: cutoffDate },
        },
      },
      {
        $addFields: {
          dayKey: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$createdAt',
              timezone: tz,
            },
          },
          effTotalTokens: {
            $ifNull: ['$totalTokens', { $add: [{ $ifNull: ['$promptTokens', 0] }, { $ifNull: ['$completionTokens', 0] }] }],
          },
        },
      },
      {
        $match: {
          dayKey: { $in: dayKeys },
        },
      },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                requests: { $sum: 1 },
                promptTokens: { $sum: { $ifNull: ['$promptTokens', 0] } },
                completionTokens: { $sum: { $ifNull: ['$completionTokens', 0] } },
                totalTokens: { $sum: '$effTotalTokens' },
                creditsCharged: { $sum: { $ifNull: ['$creditsCharged', 0] } },
                estimatedCostUsd: { $sum: { $ifNull: ['$estimatedCostUsd', 0] } },
                estimatedCostInr: { $sum: { $ifNull: ['$estimatedCostInr', 0] } },
                byokRequests: { $sum: { $cond: [{ $eq: ['$keySource', 'byok'] }, 1, 0] } },
                defaultPipoRequests: { $sum: { $cond: [{ $ne: ['$keySource', 'byok'] }, 1, 0] } },
                handoffs: { $sum: { $cond: [{ $eq: ['$handoffTriggered', true] }, 1, 0] } },
                avgLatencyMs: { $avg: '$latencyMs' },
              },
            },
          ],
          byMode: [
            {
              $group: {
                _id: { $ifNull: ['$mode', 'unknown'] },
                requests: { $sum: 1 },
                promptTokens: { $sum: { $ifNull: ['$promptTokens', 0] } },
                completionTokens: { $sum: { $ifNull: ['$completionTokens', 0] } },
                totalTokens: { $sum: '$effTotalTokens' },
                creditsCharged: { $sum: { $ifNull: ['$creditsCharged', 0] } },
                estimatedCostUsd: { $sum: { $ifNull: ['$estimatedCostUsd', 0] } },
                estimatedCostInr: { $sum: { $ifNull: ['$estimatedCostInr', 0] } },
              },
            },
            { $sort: { requests: -1 } },
          ],
          byModel: [
            {
              $group: {
                _id: {
                  provider: { $ifNull: ['$provider', 'unknown'] },
                  model: { $ifNull: ['$model', 'unknown'] },
                  keySource: { $ifNull: ['$keySource', 'default_pipo'] },
                },
                requests: { $sum: 1 },
                promptTokens: { $sum: { $ifNull: ['$promptTokens', 0] } },
                completionTokens: { $sum: { $ifNull: ['$completionTokens', 0] } },
                totalTokens: { $sum: '$effTotalTokens' },
                creditsCharged: { $sum: { $ifNull: ['$creditsCharged', 0] } },
                estimatedCostUsd: { $sum: { $ifNull: ['$estimatedCostUsd', 0] } },
                estimatedCostInr: { $sum: { $ifNull: ['$estimatedCostInr', 0] } },
              },
            },
            { $sort: { requests: -1 } },
          ],
          daily: [
            {
              $group: {
                _id: '$dayKey',
                requests: { $sum: 1 },
                promptTokens: { $sum: { $ifNull: ['$promptTokens', 0] } },
                completionTokens: { $sum: { $ifNull: ['$completionTokens', 0] } },
                totalTokens: { $sum: '$effTotalTokens' },
                defaultTokens: { $sum: { $cond: [{ $ne: ['$keySource', 'byok'] }, '$effTotalTokens', 0] } },
                byokTokens: { $sum: { $cond: [{ $eq: ['$keySource', 'byok'] }, '$effTotalTokens', 0] } },
                creditsCharged: { $sum: { $ifNull: ['$creditsCharged', 0] } },
                estimatedCostUsd: { $sum: { $ifNull: ['$estimatedCostUsd', 0] } },
                estimatedCostInr: { $sum: { $ifNull: ['$estimatedCostInr', 0] } },
                byokRequests: { $sum: { $cond: [{ $eq: ['$keySource', 'byok'] }, 1, 0] } },
                defaultPipoRequests: { $sum: { $cond: [{ $ne: ['$keySource', 'byok'] }, 1, 0] } },
                handoffs: { $sum: { $cond: [{ $eq: ['$handoffTriggered', true] }, 1, 0] } },
              },
            },
          ],
        },
      },
    ]);

    const tRow = aggResult?.totals?.[0] || {};
    const totals = {
      requests: tRow.requests || 0,
      calls: tRow.requests || 0,
      totalCalls: tRow.requests || 0,
      promptTokens: tRow.promptTokens || 0,
      completionTokens: tRow.completionTokens || 0,
      totalTokens: tRow.totalTokens || 0,
      creditsCharged: tRow.creditsCharged || 0,
      pipoCreditsUsed: tRow.creditsCharged || 0,
      estimatedCostUsd: Number((tRow.estimatedCostUsd || 0).toFixed(6)),
      estimatedCostInr: Number((tRow.estimatedCostInr || 0).toFixed(4)),
      byokRequests: tRow.byokRequests || 0,
      byokCalls: tRow.byokRequests || 0,
      defaultPipoRequests: tRow.defaultPipoRequests || 0,
      defaultPipoCalls: tRow.defaultPipoRequests || 0,
      handoffs: tRow.handoffs || 0,
      avgLatencyMs: tRow.avgLatencyMs ? Math.round(tRow.avgLatencyMs) : 0,
    };

    const dailyLookup = new Map<string, any>();
    for (const d of aggResult?.daily || []) {
      dailyLookup.set(String(d._id), d);
    }

    const daily = dayKeys.map((date) => {
      const row = dailyLookup.get(date);
      return {
        date,
        requests: row?.requests || 0,
        calls: row?.requests || 0,
        promptTokens: row?.promptTokens || 0,
        completionTokens: row?.completionTokens || 0,
        totalTokens: row?.totalTokens || 0,
        defaultTokens: row?.defaultTokens || 0,
        byokTokens: row?.byokTokens || 0,
        creditsCharged: row?.creditsCharged || 0,
        credits: row?.creditsCharged || 0,
        estimatedCostUsd: Number((row?.estimatedCostUsd || 0).toFixed(6)),
        estimatedCostInr: Number((row?.estimatedCostInr || 0).toFixed(4)),
        byokRequests: row?.byokRequests || 0,
        defaultPipoRequests: row?.defaultPipoRequests || 0,
        handoffs: row?.handoffs || 0,
      };
    });

    const byMode = (aggResult?.byMode || []).map((m: any) => ({
      mode: m._id,
      requests: m.requests,
      calls: m.requests,
      promptTokens: m.promptTokens,
      completionTokens: m.completionTokens,
      totalTokens: m.totalTokens,
      tokens: m.totalTokens,
      creditsCharged: m.creditsCharged,
      credits: m.creditsCharged,
      estimatedCostUsd: Number((m.estimatedCostUsd || 0).toFixed(6)),
      estimatedCostInr: Number((m.estimatedCostInr || 0).toFixed(4)),
    }));

    const byModel = (aggResult?.byModel || []).map((m: any) => ({
      provider: m._id?.provider || 'unknown',
      model: m._id?.model || 'unknown',
      keySource: m._id?.keySource || 'default_pipo',
      requests: m.requests,
      calls: m.requests,
      promptTokens: m.promptTokens,
      completionTokens: m.completionTokens,
      totalTokens: m.totalTokens,
      tokens: m.totalTokens,
      creditsCharged: m.creditsCharged,
      credits: m.creditsCharged,
      estimatedCostUsd: Number((m.estimatedCostUsd || 0).toFixed(6)),
      estimatedCostInr: Number((m.estimatedCostInr || 0).toFixed(4)),
    }));

    return res.status(200).json({
      days,
      tz,
      totals,
      byMode,
      byModel,
      daily,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to compute AI usage telemetry.' });
  }
});

export default router;
