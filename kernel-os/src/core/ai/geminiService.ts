import axios from 'axios';
import { GoogleGenAI } from '@google/genai';

export const GEMINI_DEFAULT_MODEL = 'gemini-3.1-flash-lite';

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 10 && !key.includes('your_gemini'));
}

function stripJsonCodeFences(raw: string): string {
  return String(raw || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

export interface GeminiJsonParams<T> {
  systemInstruction: string;
  userPrompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  responseSchema?: Record<string, any>;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  fallbackFn: () => T;
}

/**
 * Deterministic structured JSON completion pinned to Gemini 3.1 Flash-Lite
 * (temperature: 0.0, thinkingBudget: 0) with optional native responseSchema and Groq/OpenAI fallback.
 */
export async function runGeminiJson<T>(params: GeminiJsonParams<T>): Promise<{
  data: T;
  model: string;
  provider: 'gemini' | 'groq' | 'openai' | 'fallback';
}> {
  const temperature = params.temperature ?? 0.0;
  const maxOutputTokens = params.maxOutputTokens ?? 1200;

  if (isGeminiConfigured()) {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      const contents = [
        ...(params.history || []).map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }]
        })),
        { role: 'user', parts: [{ text: params.userPrompt }] }
      ];
      const config: Record<string, any> = {
        systemInstruction: params.systemInstruction,
        temperature,
        maxOutputTokens,
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingBudget: 0 }
      };
      if (params.responseSchema) {
        config.responseSchema = params.responseSchema;
      }
      const res = await ai.models.generateContent({
        model: GEMINI_DEFAULT_MODEL,
        contents,
        config
      });
      const rawText = stripJsonCodeFences(res.text || '');
      if (rawText) {
        return {
          data: JSON.parse(rawText) as T,
          model: GEMINI_DEFAULT_MODEL,
          provider: 'gemini'
        };
      }
    } catch (err: any) {
      console.warn('[Gemini JSON] Gemini call failed, trying secondary provider:', err.message);
    }
  }

  // Fallback to Groq or OpenAI if Gemini key unavailable
  const groqKey = process.env.GROQ_API_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;
  if ((groqKey && groqKey.length > 10) || (openAiKey && openAiKey.startsWith('sk-'))) {
    try {
      const useOpenAi = Boolean(openAiKey && openAiKey.startsWith('sk-'));
      const endpoint = useOpenAi
        ? 'https://api.openai.com/v1/chat/completions'
        : 'https://api.groq.com/openai/v1/chat/completions';
      const model = useOpenAi ? 'gpt-4o-mini' : 'llama-3.3-70b-versatile';
      const authKey = useOpenAi ? openAiKey : groqKey;

      const response = await axios.post(
        endpoint,
        {
          model,
          messages: [
            { role: 'system', content: params.systemInstruction },
            { role: 'user', content: params.userPrompt }
          ],
          response_format: { type: 'json_object' },
          temperature,
          max_tokens: maxOutputTokens
        },
        {
          headers: { Authorization: `Bearer ${authKey}`, 'Content-Type': 'application/json' },
          timeout: 12000
        }
      );

      const raw = stripJsonCodeFences(response.data?.choices?.[0]?.message?.content || '');
      if (raw) {
        return {
          data: JSON.parse(raw) as T,
          model,
          provider: useOpenAi ? 'openai' : 'groq'
        };
      }
    } catch (err: any) {
      console.warn('[Gemini JSON] Secondary LLM fallback failed, using deterministic fallback:', err.message);
    }
  }

  return {
    data: params.fallbackFn(),
    model: 'deterministic-fallback',
    provider: 'fallback'
  };
}

export interface GeminiChatParams {
  systemInstruction: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  userPrompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  providerOverride?: 'gemini' | 'groq' | 'openai' | 'custom';
  modelOverride?: string;
  customEndpoint?: string;
  customApiKey?: string;
}

/**
 * Low-latency advisory / WhatsApp auto-reply completion using Gemini 3.1 Flash-Lite
 * (temperature: 0.2, thinkingBudget: 0, maxOutputTokens: 220 default).
 */
export async function runGeminiAdvisorOrChat(params: GeminiChatParams): Promise<{
  text: string;
  model: string;
  provider: string;
}> {
  const provider = params.providerOverride || 'gemini';
  const temperature = params.temperature ?? 0.2;
  const maxOutputTokens = params.maxOutputTokens ?? 220;

  if (provider === 'gemini' && isGeminiConfigured()) {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      const contents = [
        ...(params.history || []).map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }]
        })),
        { role: 'user', parts: [{ text: params.userPrompt }] }
      ];

      const res = await ai.models.generateContent({
        model: params.modelOverride || GEMINI_DEFAULT_MODEL,
        contents,
        config: {
          systemInstruction: params.systemInstruction,
          temperature,
          maxOutputTokens,
          thinkingConfig: { thinkingBudget: 0 }
        } as any
      });
      const text = String(res.text || '').trim();
      if (text) {
        return { text, model: params.modelOverride || GEMINI_DEFAULT_MODEL, provider: 'gemini' };
      }
    } catch (err: any) {
      console.warn('[Gemini Chat] Primary Gemini failed, falling back:', err.message);
    }
  }

  // OpenAI / Groq / Custom fallback
  const groqKey = process.env.GROQ_API_KEY || '';
  const openAiKey = params.customApiKey || process.env.OPENAI_API_KEY || '';
  let apiUrl = 'https://api.groq.com/openai/v1/chat/completions';
  let apiKey = groqKey;
  let model = params.modelOverride && params.modelOverride !== GEMINI_DEFAULT_MODEL
    ? params.modelOverride
    : 'llama-3.3-70b-versatile';

  if (provider === 'openai' || (!groqKey && openAiKey.startsWith('sk-'))) {
    apiUrl = 'https://api.openai.com/v1/chat/completions';
    apiKey = openAiKey;
    model = 'gpt-4o-mini';
  } else if (provider === 'custom' && params.customEndpoint) {
    apiUrl = params.customEndpoint;
    apiKey = params.customApiKey || 'custom-key';
    model = params.modelOverride || 'custom-model';
  }

  if (!apiKey && provider !== 'custom') {
    return { text: '', model: 'none', provider: 'none' };
  }

  const response = await axios.post(
    apiUrl,
    {
      model,
      messages: [
        { role: 'system', content: params.systemInstruction },
        ...(params.history || []),
        { role: 'user', content: params.userPrompt }
      ],
      temperature,
      max_tokens: maxOutputTokens
    },
    {
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      timeout: 12000
    }
  );

  return {
    text: String(response.data?.choices?.[0]?.message?.content || '').trim(),
    model,
    provider
  };
}
