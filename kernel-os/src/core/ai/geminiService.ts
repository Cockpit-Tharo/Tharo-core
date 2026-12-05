import axios from 'axios';
import mongoose from 'mongoose';
import net from 'node:net';
import { GoogleGenAI } from '@google/genai';
import { ITenant } from '../tenant/Tenant';
import { decryptSecret } from '../security/secretCrypto';
import AiUsageLog, { AiKeySource, AiUsageMode } from './AiUsageLog';

export const GEMINI_DEFAULT_MODEL = 'gemini-3.1-flash-lite';
export const HANDOFF_SENTINEL = '[[HANDOFF]]';

export type AiProviderType = 'gemini' | 'openai' | 'anthropic' | 'groq' | 'custom';

export interface AiTokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface AiOverrideConfig {
  keySource?: AiKeySource;
  provider?: AiProviderType;
  model?: string;
  customApiKey?: string;
  customEndpoint?: string;
}

export interface AiUsageTrackingParams {
  tenantId?: string;
  mode?: AiUsageMode;
  customerId?: string;
  creditsCharged?: number;
  handoffTriggered?: boolean;
}

export interface ResolvedTenantAiConfig {
  keySource: AiKeySource;
  provider: AiProviderType;
  model: string;
  apiKey?: string;
  customEndpoint?: string;
}

const ZERO_USAGE: AiTokenUsage = {
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
};

export function getDefaultModelForProvider(provider: AiProviderType): string {
  switch (provider) {
    case 'gemini':
      return GEMINI_DEFAULT_MODEL;
    case 'openai':
      return 'gpt-4o-mini';
    case 'anthropic':
      return 'claude-3-5-haiku-latest';
    case 'groq':
      return 'llama-3.3-70b-versatile';
    case 'custom':
    default:
      return 'custom-model';
  }
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 10 && !key.includes('your_gemini'));
}

export function parseHandoffSentinel(raw: string): { cleanText: string; handoff: boolean } {
  const source = String(raw || '');
  const sentinelRegex = /\[\[\s*HANDOFF\s*\]\]/gi;
  const handoff = sentinelRegex.test(source);
  const cleanText = source
    .replace(/\[\[\s*HANDOFF\s*\]\]/gi, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { cleanText, handoff };
}

function isPrivateOrMetadataIp(ip: string, isProd: boolean): boolean {
  const normalized = ip.toLowerCase().replace(/^::ffff:/, '');
  if (!net.isIP(normalized)) return false;

  // Always block cloud metadata link-local range (169.254.0.0/16) & IPv6 link-local (fe80::/10)
  if (normalized.startsWith('169.254.') || normalized.startsWith('fe80:')) {
    return true;
  }

  if (!isProd) return false;

  if (normalized === '::1' || normalized === '0.0.0.0' || normalized.startsWith('127.')) {
    return true;
  }
  if (normalized.startsWith('10.') || normalized.startsWith('192.168.')) {
    return true;
  }
  if (normalized.startsWith('172.')) {
    const secondOctet = Number(normalized.split('.')[1]);
    if (secondOctet >= 16 && secondOctet <= 31) return true;
  }
  // IPv6 Unique Local Addresses (fc00::/7)
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) {
    return true;
  }
  return false;
}

/**
 * Validates custom OpenAI-compatible AI endpoint URLs against SSRF vectors.
 */
export function validateCustomAiEndpoint(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    throw new Error('Custom AI endpoint URL is required.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid custom AI endpoint URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Custom AI endpoint must use http:// or https:// protocol.');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const isProd = process.env.NODE_ENV === 'production';

  if (
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host.startsWith('169.254.')
  ) {
    throw new Error('Custom AI endpoint cannot target cloud metadata hosts.');
  }

  if (isPrivateOrMetadataIp(host, isProd)) {
    throw new Error('Custom AI endpoint cannot target private or loopback network ranges.');
  }

  if (
    isProd &&
    (host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal'))
  ) {
    throw new Error('Custom AI endpoint cannot target localhost or internal hostnames in production.');
  }

  return parsed.toString();
}

export function resolveTenantAiExecutionConfig(
  aiConfig?: ITenant['aiConfig'] | null
): ResolvedTenantAiConfig {
  const decryptedKey = decryptSecret(aiConfig?.customApiKey);
  if (aiConfig?.keyMode === 'byok' && decryptedKey) {
    const provider = (aiConfig.provider || 'gemini') as AiProviderType;
    const model = String(aiConfig.model || '').trim() || getDefaultModelForProvider(provider);
    const customEndpoint = aiConfig.customEndpoint ? String(aiConfig.customEndpoint).trim() : undefined;
    return {
      keySource: 'byok',
      provider,
      model,
      apiKey: decryptedKey,
      customEndpoint,
    };
  }

  return {
    keySource: 'default_pipo',
    provider: 'gemini',
    model: GEMINI_DEFAULT_MODEL,
  };
}

export async function logAiUsage(params: {
  tenantId: string;
  mode: AiUsageMode;
  keySource: AiKeySource;
  provider: string;
  model: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  creditsCharged?: number;
  customerId?: string;
  handoffTriggered?: boolean;
  latencyMs?: number;
}): Promise<void> {
  try {
    if (!params.tenantId || !mongoose.Types.ObjectId.isValid(params.tenantId)) return;
    const promptTokens = Math.max(0, Number(params.promptTokens || 0));
    const completionTokens = Math.max(0, Number(params.completionTokens || 0));
    const totalTokens = Math.max(
      0,
      Number(params.totalTokens ?? promptTokens + completionTokens)
    );

    await AiUsageLog.create({
      tenantId: new mongoose.Types.ObjectId(params.tenantId),
      mode: params.mode,
      keySource: params.keySource,
      provider: params.provider || 'unknown',
      model: params.model || 'unknown',
      promptTokens,
      completionTokens,
      totalTokens,
      creditsCharged: Math.max(0, Number(params.creditsCharged || 0)),
      ...(params.customerId && mongoose.Types.ObjectId.isValid(params.customerId)
        ? { customerId: new mongoose.Types.ObjectId(params.customerId) }
        : {}),
      handoffTriggered: Boolean(params.handoffTriggered),
      ...(params.latencyMs !== undefined ? { latencyMs: Math.max(0, Math.round(params.latencyMs)) } : {}),
    });
  } catch (err: any) {
    console.warn('[AI Usage Telemetry Warning]', err?.message || err);
  }
}

function stripJsonCodeFences(raw: string): string {
  return String(raw || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function formatAnthropicMessages(
  history: Array<{ role: 'user' | 'assistant'; content: string }> | undefined,
  userPrompt: string
): Array<{ role: 'user' | 'assistant'; content: string }> {
  const rawTurns: Array<{ role: 'user' | 'assistant'; content: string }> = [
    ...(history || []).map((m) => ({
      role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
      content: String(m.content || '').trim(),
    })),
    { role: 'user' as const, content: String(userPrompt || '').trim() },
  ].filter((t) => t.content.length > 0);

  // Anthropic requires first turn to be 'user' and strictly alternating roles
  const merged: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (const turn of rawTurns) {
    if (merged.length === 0 && turn.role === 'assistant') {
      continue;
    }
    const prev = merged[merged.length - 1];
    if (prev && prev.role === turn.role) {
      prev.content = `${prev.content}\n\n${turn.content}`;
    } else {
      merged.push({ ...turn });
    }
  }
  if (merged.length === 0) {
    merged.push({ role: 'user', content: String(userPrompt || 'Hello') });
  }
  return merged;
}

async function executeGeminiCall(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  userPrompt: string;
  temperature: number;
  maxOutputTokens: number;
  jsonMode?: boolean;
  responseSchema?: Record<string, any>;
}): Promise<{ text: string; usage: AiTokenUsage }> {
  const ai = new GoogleGenAI({ apiKey: params.apiKey });
  const contents = [
    ...(params.history || []).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    { role: 'user', parts: [{ text: params.userPrompt }] },
  ];
  const config: Record<string, any> = {
    systemInstruction: params.systemInstruction,
    temperature: params.temperature,
    maxOutputTokens: params.maxOutputTokens,
    thinkingConfig: { thinkingBudget: 0 },
  };
  if (params.jsonMode) {
    config.responseMimeType = 'application/json';
    if (params.responseSchema) {
      config.responseSchema = params.responseSchema;
    }
  }

  const res = await ai.models.generateContent({
    model: params.model,
    contents,
    config,
  });

  const usageMeta: any = (res as any).usageMetadata || {};
  const promptTokens = Number(usageMeta.promptTokenCount || 0);
  const completionTokens = Number(usageMeta.candidatesTokenCount || 0);
  const totalTokens = Number(usageMeta.totalTokenCount || promptTokens + completionTokens);

  return {
    text: String(res.text || '').trim(),
    usage: { promptTokens, completionTokens, totalTokens },
  };
}

async function executeAnthropicCall(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  userPrompt: string;
  temperature: number;
  maxOutputTokens: number;
}): Promise<{ text: string; usage: AiTokenUsage }> {
  const messages = formatAnthropicMessages(params.history, params.userPrompt);
  const response = await axios.post(
    'https://api.anthropic.com/v1/messages',
    {
      model: params.model,
      system: params.systemInstruction,
      messages,
      temperature: params.temperature,
      max_tokens: params.maxOutputTokens,
    },
    {
      headers: {
        'x-api-key': params.apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      timeout: 15000,
    }
  );

  const blocks = Array.isArray(response.data?.content) ? response.data.content : [];
  const text = blocks
    .filter((b: any) => b?.type === 'text' && typeof b.text === 'string')
    .map((b: any) => b.text)
    .join('\n')
    .trim();

  const u = response.data?.usage || {};
  const promptTokens = Number(u.input_tokens || 0);
  const completionTokens = Number(u.output_tokens || 0);

  return {
    text,
    usage: {
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
    },
  };
}

async function executeOpenAiCompatibleCall(params: {
  endpoint: string;
  apiKey: string;
  model: string;
  systemInstruction: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  userPrompt: string;
  temperature: number;
  maxOutputTokens: number;
  jsonObjectFormat?: boolean;
}): Promise<{ text: string; usage: AiTokenUsage }> {
  const payload: Record<string, any> = {
    model: params.model,
    messages: [
      { role: 'system', content: params.systemInstruction },
      ...(params.history || []),
      { role: 'user', content: params.userPrompt },
    ],
    temperature: params.temperature,
    max_tokens: params.maxOutputTokens,
  };
  if (params.jsonObjectFormat) {
    payload.response_format = { type: 'json_object' };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.apiKey) {
    headers.Authorization = `Bearer ${params.apiKey}`;
  }

  const response = await axios.post(params.endpoint, payload, {
    headers,
    timeout: 15000,
  });

  const text = String(response.data?.choices?.[0]?.message?.content || '').trim();
  const u = response.data?.usage || {};
  const promptTokens = Number(u.prompt_tokens || 0);
  const completionTokens = Number(u.completion_tokens || 0);
  const totalTokens = Number(u.total_tokens || promptTokens + completionTokens);

  return {
    text,
    usage: { promptTokens, completionTokens, totalTokens },
  };
}

function resolveOpenAiCompatibleEndpoint(provider: 'openai' | 'groq' | 'custom', customEndpoint?: string): string {
  if (provider === 'openai') return 'https://api.openai.com/v1/chat/completions';
  if (provider === 'groq') return 'https://api.groq.com/openai/v1/chat/completions';
  const validated = validateCustomAiEndpoint(customEndpoint || '');
  try {
    const parsed = new URL(validated);
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    if (!cleanPath || /\/(?:v\d+(?:\/openai)?|openai)$/i.test(cleanPath)) {
      parsed.pathname = `${cleanPath}/chat/completions`;
    }
    return parsed.toString();
  } catch {
    return validated;
  }
}

export interface GeminiJsonParams<T> {
  systemInstruction: string;
  userPrompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  responseSchema?: Record<string, any>;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  fallbackFn: () => T;
  aiOverride?: AiOverrideConfig;
  usageTracking?: AiUsageTrackingParams;
}

/**
 * Deterministic structured JSON completion pinned to Gemini 3.1 Flash-Lite
 * (temperature: 0.0, thinkingBudget: 0) or tenant BYOK provider with usage telemetry.
 */
export async function runGeminiJson<T>(params: GeminiJsonParams<T>): Promise<{
  data: T;
  model: string;
  provider: AiProviderType | 'fallback';
  usage: AiTokenUsage;
}> {
  const temperature = params.temperature ?? 0.0;
  const maxOutputTokens = params.maxOutputTokens ?? 1200;
  const startMs = Date.now();
  const override = params.aiOverride;
  const decryptedOverrideKey = decryptSecret(override?.customApiKey);
  const isByok = override?.keySource === 'byok' && Boolean(decryptedOverrideKey);

  const recordTelemetry = (
    keySource: AiKeySource,
    provider: AiProviderType,
    model: string,
    usage: AiTokenUsage
  ) => {
    if (params.usageTracking?.tenantId && params.usageTracking?.mode) {
      void logAiUsage({
        tenantId: params.usageTracking.tenantId,
        mode: params.usageTracking.mode,
        keySource,
        provider,
        model,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        totalTokens: usage.totalTokens,
        creditsCharged: params.usageTracking.creditsCharged ?? 0,
        customerId: params.usageTracking.customerId,
        handoffTriggered: params.usageTracking.handoffTriggered,
        latencyMs: Date.now() - startMs,
      });
    }
  };

  // ── Path A: Explicit Tenant BYOK Provider ──────────────────────────────────
  if (isByok) {
    const provider = (override?.provider || 'gemini') as AiProviderType;
    const model = String(override?.model || '').trim() || getDefaultModelForProvider(provider);

    try {
      let rawText = '';
      let usage: AiTokenUsage = { ...ZERO_USAGE };

      if (provider === 'gemini') {
        const res = await executeGeminiCall({
          apiKey: decryptedOverrideKey,
          model,
          systemInstruction: params.systemInstruction,
          history: params.history,
          userPrompt: params.userPrompt,
          temperature,
          maxOutputTokens,
          jsonMode: true,
          responseSchema: params.responseSchema,
        });
        rawText = stripJsonCodeFences(res.text);
        usage = res.usage;
      } else if (provider === 'anthropic') {
        const res = await executeAnthropicCall({
          apiKey: decryptedOverrideKey,
          model,
          systemInstruction: `${params.systemInstruction}\n\nRespond strictly with valid JSON and no markdown fences.`,
          history: params.history,
          userPrompt: params.userPrompt,
          temperature,
          maxOutputTokens,
        });
        rawText = stripJsonCodeFences(res.text);
        usage = res.usage;
      } else {
        const endpoint = resolveOpenAiCompatibleEndpoint(provider, override?.customEndpoint);
        const res = await executeOpenAiCompatibleCall({
          endpoint,
          apiKey: decryptedOverrideKey,
          model,
          systemInstruction:
            provider === 'custom'
              ? `${params.systemInstruction}\n\nRespond strictly with valid JSON.`
              : params.systemInstruction,
          history: params.history,
          userPrompt: params.userPrompt,
          temperature,
          maxOutputTokens,
          jsonObjectFormat: provider === 'openai' || provider === 'groq',
        });
        rawText = stripJsonCodeFences(res.text);
        usage = res.usage;
      }

      if (rawText) {
        const parsed = JSON.parse(rawText) as T;
        recordTelemetry('byok', provider, model, usage);
        return { data: parsed, model, provider, usage };
      }
    } catch (err: any) {
      console.warn(`[BYOK JSON] Provider ${provider} failed, falling back cleanly:`, err.message);
    }

    return {
      data: params.fallbackFn(),
      model: 'deterministic-fallback',
      provider: 'fallback',
      usage: { ...ZERO_USAGE },
    };
  }

  // ── Path B: Default Pipo Platform Keys (Gemini primary, Groq/OpenAI fallback) ─
  if (isGeminiConfigured()) {
    const model = GEMINI_DEFAULT_MODEL;
    try {
      const res = await executeGeminiCall({
        apiKey: process.env.GEMINI_API_KEY!,
        model,
        systemInstruction: params.systemInstruction,
        history: params.history,
        userPrompt: params.userPrompt,
        temperature,
        maxOutputTokens,
        jsonMode: true,
        responseSchema: params.responseSchema,
      });
      const rawText = stripJsonCodeFences(res.text);
      if (rawText) {
        const parsed = JSON.parse(rawText) as T;
        recordTelemetry('default_pipo', 'gemini', model, res.usage);
        return { data: parsed, model, provider: 'gemini', usage: res.usage };
      }
    } catch (err: any) {
      console.warn('[Gemini JSON] Gemini call failed, trying secondary provider:', err.message);
    }
  }

  const groqKey = process.env.GROQ_API_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;
  if ((groqKey && groqKey.length > 10) || (openAiKey && openAiKey.startsWith('sk-'))) {
    try {
      const useOpenAi = Boolean(openAiKey && openAiKey.startsWith('sk-'));
      const provider: 'openai' | 'groq' = useOpenAi ? 'openai' : 'groq';
      const endpoint = resolveOpenAiCompatibleEndpoint(provider);
      const model = useOpenAi ? 'gpt-4o-mini' : 'qwen/qwen3.8-27b';
      const authKey = (useOpenAi ? openAiKey : groqKey) || '';

      const res = await executeOpenAiCompatibleCall({
        endpoint,
        apiKey: authKey,
        model,
        systemInstruction: params.systemInstruction,
        history: params.history,
        userPrompt: params.userPrompt,
        temperature,
        maxOutputTokens,
        jsonObjectFormat: true,
      });

      const raw = stripJsonCodeFences(res.text);
      if (raw) {
        const parsed = JSON.parse(raw) as T;
        recordTelemetry('default_pipo', provider, model, res.usage);
        return { data: parsed, model, provider, usage: res.usage };
      }
    } catch (err: any) {
      console.warn('[Gemini JSON] Secondary LLM fallback failed, using deterministic fallback:', err.message);
    }
  }

  return {
    data: params.fallbackFn(),
    model: 'deterministic-fallback',
    provider: 'fallback',
    usage: { ...ZERO_USAGE },
  };
}

export interface GeminiChatParams {
  systemInstruction: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  userPrompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  providerOverride?: AiProviderType;
  modelOverride?: string;
  customEndpoint?: string;
  customApiKey?: string;
  aiOverride?: AiOverrideConfig;
  usageTracking?: AiUsageTrackingParams;
}

/**
 * Low-latency advisory / WhatsApp auto-reply completion using Gemini 3.1 Flash-Lite
 * or tenant BYOK provider (Gemini, OpenAI, Anthropic, Groq, Custom OpenAI-compatible).
 */
export async function runGeminiAdvisorOrChat(params: GeminiChatParams): Promise<{
  text: string;
  model: string;
  provider: string;
  usage: AiTokenUsage;
}> {
  const temperature = params.temperature ?? 0.2;
  const maxOutputTokens = params.maxOutputTokens ?? 220;
  const startMs = Date.now();

  const override = params.aiOverride;
  const decryptedOverrideKey = decryptSecret(override?.customApiKey ?? params.customApiKey);
  const keySource: AiKeySource =
    override?.keySource === 'byok' && decryptedOverrideKey
      ? 'byok'
      : !override && decryptedOverrideKey
      ? 'byok'
      : 'default_pipo';

  const effectiveProvider = (
    keySource === 'byok'
      ? override?.provider || params.providerOverride || 'gemini'
      : override?.provider || params.providerOverride || 'gemini'
  ) as AiProviderType;

  const effectiveModel =
    String(override?.model || params.modelOverride || '').trim() ||
    getDefaultModelForProvider(effectiveProvider);
  const effectiveEndpoint = override?.customEndpoint ?? params.customEndpoint;

  const recordTelemetry = (provider: string, model: string, text: string, usage: AiTokenUsage) => {
    if (params.usageTracking?.tenantId && params.usageTracking?.mode && text) {
      const handoffTriggered =
        params.usageTracking.handoffTriggered !== undefined
          ? params.usageTracking.handoffTriggered
          : parseHandoffSentinel(text).handoff;
      void logAiUsage({
        tenantId: params.usageTracking.tenantId,
        mode: params.usageTracking.mode,
        keySource,
        provider,
        model,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        totalTokens: usage.totalTokens,
        creditsCharged: params.usageTracking.creditsCharged ?? 0,
        customerId: params.usageTracking.customerId,
        handoffTriggered,
        latencyMs: Date.now() - startMs,
      });
    }
  };

  // ── Path A: Explicit BYOK execution (never silently charges platform fallback) ─
  if (keySource === 'byok') {
    if (effectiveProvider === 'gemini') {
      const res = await executeGeminiCall({
        apiKey: decryptedOverrideKey,
        model: effectiveModel,
        systemInstruction: params.systemInstruction,
        history: params.history,
        userPrompt: params.userPrompt,
        temperature,
        maxOutputTokens,
      });
      recordTelemetry('gemini', effectiveModel, res.text, res.usage);
      return { text: res.text, model: effectiveModel, provider: 'gemini', usage: res.usage };
    }

    if (effectiveProvider === 'anthropic') {
      const res = await executeAnthropicCall({
        apiKey: decryptedOverrideKey,
        model: effectiveModel,
        systemInstruction: params.systemInstruction,
        history: params.history,
        userPrompt: params.userPrompt,
        temperature,
        maxOutputTokens,
      });
      recordTelemetry('anthropic', effectiveModel, res.text, res.usage);
      return { text: res.text, model: effectiveModel, provider: 'anthropic', usage: res.usage };
    }

    const endpoint = resolveOpenAiCompatibleEndpoint(effectiveProvider, effectiveEndpoint);
    const res = await executeOpenAiCompatibleCall({
      endpoint,
      apiKey: decryptedOverrideKey,
      model: effectiveModel,
      systemInstruction: params.systemInstruction,
      history: params.history,
      userPrompt: params.userPrompt,
      temperature,
      maxOutputTokens,
    });
    recordTelemetry(effectiveProvider, effectiveModel, res.text, res.usage);
    return { text: res.text, model: effectiveModel, provider: effectiveProvider, usage: res.usage };
  }

  // ── Path B: Default Pipo platform execution ───────────────────────────────
  if (effectiveProvider === 'gemini' && isGeminiConfigured()) {
    try {
      const res = await executeGeminiCall({
        apiKey: process.env.GEMINI_API_KEY!,
        model: effectiveModel,
        systemInstruction: params.systemInstruction,
        history: params.history,
        userPrompt: params.userPrompt,
        temperature,
        maxOutputTokens,
      });
      if (res.text) {
        recordTelemetry('gemini', effectiveModel, res.text, res.usage);
        return { text: res.text, model: effectiveModel, provider: 'gemini', usage: res.usage };
      }
    } catch (err: any) {
      console.warn('[Gemini Chat] Primary Gemini failed, falling back:', err.message);
    }
  }

  if (effectiveProvider === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
    const model =
      effectiveModel && effectiveModel !== GEMINI_DEFAULT_MODEL
        ? effectiveModel
        : getDefaultModelForProvider('anthropic');
    const res = await executeAnthropicCall({
      apiKey: process.env.ANTHROPIC_API_KEY,
      model,
      systemInstruction: params.systemInstruction,
      history: params.history,
      userPrompt: params.userPrompt,
      temperature,
      maxOutputTokens,
    });
    recordTelemetry('anthropic', model, res.text, res.usage);
    return { text: res.text, model, provider: 'anthropic', usage: res.usage };
  }

  if (effectiveProvider === 'custom' && effectiveEndpoint) {
    const endpoint = resolveOpenAiCompatibleEndpoint('custom', effectiveEndpoint);
    const model = effectiveModel || 'custom-model';
    const res = await executeOpenAiCompatibleCall({
      endpoint,
      apiKey: decryptedOverrideKey || 'custom-key',
      model,
      systemInstruction: params.systemInstruction,
      history: params.history,
      userPrompt: params.userPrompt,
      temperature,
      maxOutputTokens,
    });
    recordTelemetry('custom', model, res.text, res.usage);
    return { text: res.text, model, provider: 'custom', usage: res.usage };
  }

  // Platform Groq / OpenAI fallback
  const groqKey = process.env.GROQ_API_KEY || '';
  const openAiKey = process.env.OPENAI_API_KEY || '';
  let fallbackProvider: 'groq' | 'openai' = 'groq';
  let apiUrl = 'https://api.groq.com/openai/v1/chat/completions';
  let apiKey = groqKey;
  let model =
    effectiveModel && effectiveModel !== GEMINI_DEFAULT_MODEL
      ? effectiveModel
      : 'llama-3.3-70b-versatile';

  if (effectiveProvider === 'openai' || (!groqKey && openAiKey.startsWith('sk-'))) {
    fallbackProvider = 'openai';
    apiUrl = 'https://api.openai.com/v1/chat/completions';
    apiKey = openAiKey;
    model =
      effectiveProvider === 'openai' && effectiveModel !== GEMINI_DEFAULT_MODEL
        ? effectiveModel
        : 'gpt-4o-mini';
  }

  if (!apiKey) {
    return { text: '', model: 'none', provider: 'none', usage: { ...ZERO_USAGE } };
  }

  const res = await executeOpenAiCompatibleCall({
    endpoint: apiUrl,
    apiKey,
    model,
    systemInstruction: params.systemInstruction,
    history: params.history,
    userPrompt: params.userPrompt,
    temperature,
    maxOutputTokens,
  });

  recordTelemetry(fallbackProvider, model, res.text, res.usage);
  return {
    text: res.text,
    model,
    provider: fallbackProvider,
    usage: res.usage,
  };
}

/**
 * Fires a minimal live ping ("Reply with OK") against a candidate or stored BYOK provider.
 */
export async function testAiProviderCredentials(params: {
  provider: AiProviderType;
  model?: string;
  customEndpoint?: string;
  customApiKey?: string;
}): Promise<{
  ok: boolean;
  provider: AiProviderType;
  model: string;
  latencyMs: number;
  previewText: string;
  error?: string;
}> {
  const provider = (params.provider || 'gemini') as AiProviderType;
  const model = String(params.model || '').trim() || getDefaultModelForProvider(provider);
  const apiKey = decryptSecret(params.customApiKey);
  const startMs = Date.now();

  if (!apiKey && provider !== 'custom') {
    throw new Error(`API key is required to test ${provider} credentials.`);
  }
  if (provider === 'custom') {
    validateCustomAiEndpoint(params.customEndpoint || '');
  }

  try {
    let text = '';
    if (provider === 'gemini') {
      const res = await executeGeminiCall({
        apiKey,
        model,
        systemInstruction: 'You are verifying an API connection. Reply only with OK.',
        userPrompt: 'Reply with OK',
        temperature: 0,
        maxOutputTokens: 20,
      });
      text = res.text;
    } else if (provider === 'anthropic') {
      const res = await executeAnthropicCall({
        apiKey,
        model,
        systemInstruction: 'You are verifying an API connection. Reply only with OK.',
        userPrompt: 'Reply with OK',
        temperature: 0,
        maxOutputTokens: 20,
      });
      text = res.text;
    } else {
      const endpoint = resolveOpenAiCompatibleEndpoint(provider, params.customEndpoint);
      const res = await executeOpenAiCompatibleCall({
        endpoint,
        apiKey,
        model,
        systemInstruction: 'You are verifying an API connection. Reply only with OK.',
        userPrompt: 'Reply with OK',
        temperature: 0,
        maxOutputTokens: 20,
      });
      text = res.text;
    }

    const latencyMs = Date.now() - startMs;
    if (!text) {
      return {
        ok: false,
        provider,
        model,
        latencyMs,
        previewText: '',
        error: 'Provider returned an empty response.',
      };
    }

    return {
      ok: true,
      provider,
      model,
      latencyMs,
      previewText: text.slice(0, 120),
    };
  } catch (err: any) {
    const latencyMs = Date.now() - startMs;
    const providerMsg =
      err?.response?.data?.error?.message ||
      err?.response?.data?.message ||
      err?.message ||
      'Provider connection failed.';
    return {
      ok: false,
      provider,
      model,
      latencyMs,
      previewText: '',
      error: String(providerMsg).slice(0, 300),
    };
  }
}
