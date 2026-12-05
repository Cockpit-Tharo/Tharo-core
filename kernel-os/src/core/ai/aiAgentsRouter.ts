import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireRole } from '../auth/authMiddleware';
import { enforceTenantScope } from '../auth/enforceTenantScope';
import Tenant, { ITenant, invalidateTenantCache } from '../tenant/Tenant';
import { decryptSecret, encryptSecret } from '../security/secretCrypto';
import AiUsageLog from './AiUsageLog';
import { buildPipoBrainSystemPrompt } from './aiReplyEngine';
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

// ── POST /api/ai/playground : Multi-turn stateless AI test (0 Pipo credits) ───
router.post(
  '/playground',
  requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'AGENT'),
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

      const mergedAiConfig: NonNullable<ITenant['aiConfig']> = {
        ...baseCfg,
        ...overrideInput,
        customApiKey:
          overrideInput.customApiKey && !String(overrideInput.customApiKey).startsWith('••')
            ? String(overrideInput.customApiKey).trim()
            : baseCfg.customApiKey,
      };

      if (mergedAiConfig.provider === 'custom' && mergedAiConfig.customEndpoint) {
        mergedAiConfig.customEndpoint = validateCustomAiEndpoint(mergedAiConfig.customEndpoint);
      }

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
          creditsCharged: 0,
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
        creditsCharged: 0,
      });
    } catch (err: any) {
      const msg = err?.response?.data?.error?.message || err?.message || 'Playground run failed.';
      const status = String(msg).includes('Custom AI endpoint') ? 400 : 500;
      return res.status(status).json({ error: msg });
    }
  }
);

// ── GET /api/ai/usage : Aggregated token, credit, and handoff telemetry ───────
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

    const dailyMap = new Map<
      string,
      {
        date: string;
        requests: number;
        calls: number;
        promptTokens: number;
        completionTokens: number;
        totalTokens: number;
        defaultTokens: number;
        byokTokens: number;
        creditsCharged: number;
        credits: number;
        byokRequests: number;
        defaultPipoRequests: number;
        handoffs: number;
      }
    >();
    for (const key of dayKeys) {
      dailyMap.set(key, {
        date: key,
        requests: 0,
        calls: 0,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        defaultTokens: 0,
        byokTokens: 0,
        creditsCharged: 0,
        credits: 0,
        byokRequests: 0,
        defaultPipoRequests: 0,
        handoffs: 0,
      });
    }

    const cutoffDate = new Date(Date.now() - (days + 1) * 24 * 60 * 60 * 1000);
    const logs = await AiUsageLog.find({
      tenantId: tenant._id,
      createdAt: { $gte: cutoffDate },
    })
      .select(
        'mode keySource provider model promptTokens completionTokens totalTokens creditsCharged handoffTriggered latencyMs createdAt'
      )
      .lean();

    const totals = {
      requests: 0,
      calls: 0,
      totalCalls: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      creditsCharged: 0,
      pipoCreditsUsed: 0,
      byokRequests: 0,
      byokCalls: 0,
      defaultPipoRequests: 0,
      defaultPipoCalls: 0,
      handoffs: 0,
      avgLatencyMs: 0,
    };

    let latencySum = 0;
    let latencyCount = 0;

    const modeMap = new Map<
      string,
      {
        mode: string;
        requests: number;
        calls: number;
        promptTokens: number;
        completionTokens: number;
        totalTokens: number;
        tokens: number;
        creditsCharged: number;
        credits: number;
      }
    >();
    const modelMap = new Map<
      string,
      {
        provider: string;
        model: string;
        keySource: string;
        requests: number;
        calls: number;
        promptTokens: number;
        completionTokens: number;
        totalTokens: number;
        tokens: number;
        creditsCharged: number;
        credits: number;
      }
    >();

    for (const log of logs) {
      const dayKey = dayFormatter.format(new Date(log.createdAt));
      const dayBucket = dailyMap.get(dayKey);
      if (!dayBucket) continue;

      const pTok = Number(log.promptTokens || 0);
      const cTok = Number(log.completionTokens || 0);
      const tTok = Number(log.totalTokens || pTok + cTok);
      const cr = Number(log.creditsCharged || 0);
      const isByok = log.keySource === 'byok';
      const isHandoff = Boolean(log.handoffTriggered);

      totals.requests += 1;
      totals.calls += 1;
      totals.totalCalls += 1;
      totals.promptTokens += pTok;
      totals.completionTokens += cTok;
      totals.totalTokens += tTok;
      totals.creditsCharged += cr;
      totals.pipoCreditsUsed += cr;
      if (isByok) {
        totals.byokRequests += 1;
        totals.byokCalls += 1;
      } else {
        totals.defaultPipoRequests += 1;
        totals.defaultPipoCalls += 1;
      }
      if (isHandoff) totals.handoffs += 1;

      if (typeof log.latencyMs === 'number' && Number.isFinite(log.latencyMs)) {
        latencySum += log.latencyMs;
        latencyCount += 1;
      }

      dayBucket.requests += 1;
      dayBucket.calls += 1;
      dayBucket.promptTokens += pTok;
      dayBucket.completionTokens += cTok;
      dayBucket.totalTokens += tTok;
      dayBucket.creditsCharged += cr;
      dayBucket.credits += cr;
      if (isByok) {
        dayBucket.byokRequests += 1;
        dayBucket.byokTokens += tTok;
      } else {
        dayBucket.defaultPipoRequests += 1;
        dayBucket.defaultTokens += tTok;
      }
      if (isHandoff) dayBucket.handoffs += 1;

      const mKey = String(log.mode || 'unknown');
      const mEntry = modeMap.get(mKey) || {
        mode: mKey,
        requests: 0,
        calls: 0,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        tokens: 0,
        creditsCharged: 0,
        credits: 0,
      };
      mEntry.requests += 1;
      mEntry.calls += 1;
      mEntry.promptTokens += pTok;
      mEntry.completionTokens += cTok;
      mEntry.totalTokens += tTok;
      mEntry.tokens += tTok;
      mEntry.creditsCharged += cr;
      mEntry.credits += cr;
      modeMap.set(mKey, mEntry);

      const modKey = `${log.provider || 'unknown'}::${log.model || 'unknown'}::${log.keySource || 'default_pipo'}`;
      const modEntry = modelMap.get(modKey) || {
        provider: log.provider || 'unknown',
        model: log.model || 'unknown',
        keySource: log.keySource || 'default_pipo',
        requests: 0,
        calls: 0,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        tokens: 0,
        creditsCharged: 0,
        credits: 0,
      };
      modEntry.requests += 1;
      modEntry.calls += 1;
      modEntry.promptTokens += pTok;
      modEntry.completionTokens += cTok;
      modEntry.totalTokens += tTok;
      modEntry.tokens += tTok;
      modEntry.creditsCharged += cr;
      modEntry.credits += cr;
      modelMap.set(modKey, modEntry);
    }

    totals.avgLatencyMs = latencyCount > 0 ? Math.round(latencySum / latencyCount) : 0;

    return res.status(200).json({
      days,
      tz,
      totals,
      byMode: Array.from(modeMap.values()).sort((a, b) => b.requests - a.requests),
      byModel: Array.from(modelMap.values()).sort((a, b) => b.requests - a.requests),
      daily: dayKeys.map((k) => dailyMap.get(k)!),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to compute AI usage telemetry.' });
  }
});

export default router;
