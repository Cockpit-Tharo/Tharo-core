import axios from 'axios';
import Tenant, { ITenant } from '../tenant/Tenant';
import Customer, { ICustomer } from '../messaging/Customer';
import Message, { IMessage } from '../messaging/Message';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import { getAdapterForVertical } from '../../adapters';

const DEFAULT_GROQ_API_KEY = process.env.GROQ_API_KEY || '';
const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const OPENAI_CHAT_URL = 'https://api.openai.com/v1/chat/completions';

export interface IAIReplyOptions {
  tenant: ITenant;
  customer: ICustomer;
  incomingText: string;
}

/**
 * Universal AI Auto-Reply & Reasoning Engine
 * Supports:
 * - 100% Free Groq Llama 3.3 70B (~350ms response)
 * - OpenAI (gpt-4o, gpt-4o-mini)
 * - Custom Self-Hosted / Fine-Tuned Models (vLLM, Ollama, RunPod, Together AI)
 * - In-Context Clinic/Business Knowledge Base & RAG FAQ Injection
 * - CoEx Human Takeover Lock (botMutedUntil)
 */
/**
 * Returns true if current wall-clock time in tenant timezone is outside business hours or on a closed day/holiday.
 */
function isOutsideBusinessHours(settings?: ITenant['settings']): boolean {
  if (!settings?.businessHours) return false;
  const tz = settings.businessHours.timezone || 'Asia/Kolkata';
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  const dateIso = `${parts.year}-${parts.month}-${parts.day}`;
  const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const dayIdx = weekdayMap[parts.weekday] ?? now.getDay();

  if (Array.isArray(settings.weeklyOffDays) && settings.weeklyOffDays.includes(dayIdx)) {
    return true;
  }
  if (Array.isArray(settings.holidays) && settings.holidays.some((h) => h.date === dateIso)) {
    return true;
  }

  const [sH, sM] = String(settings.businessHours.start || '09:00').split(':').map(Number);
  const [eH, eM] = String(settings.businessHours.end || '20:00').split(':').map(Number);
  const currentMin = Number(parts.hour) * 60 + Number(parts.minute);
  const startMin = (Number.isFinite(sH) ? sH : 9) * 60 + (Number.isFinite(sM) ? sM : 0);
  const endMin = (Number.isFinite(eH) ? eH : 20) * 60 + (Number.isFinite(eM) ? eM : 0);
  return currentMin < startMin || currentMin > endMin;
}

export async function handleAIAutoReply(options: IAIReplyOptions): Promise<{ replied: boolean; replyText?: string; reason?: string }> {
  const { tenant, customer, incomingText } = options;

  // 1. Guard: Customer Opt-Out Check
  if (customer.optOut) {
    return { replied: false, reason: 'Customer opted out' };
  }

  // 2. Guard: CoEx Human Takeover Lock (Staff replying from mobile or web)
  const now = new Date();
  if (customer.botMutedUntil && new Date(customer.botMutedUntil) > now) {
    const minutesLeft = Math.ceil((new Date(customer.botMutedUntil).getTime() - now.getTime()) / (60 * 1000));
    return { replied: false, reason: `CoEx bot muted for human staff (${minutesLeft} mins remaining)` };
  }

  // 2.5 After-Hours Auto-Responder (works whenever enabled, even without AI LLM generation)
  if (tenant.settings?.afterHoursAutoReplyEnabled && isOutsideBusinessHours(tenant.settings)) {
    const start = tenant.settings.businessHours?.start || '09:00';
    const end = tenant.settings.businessHours?.end || '20:00';
    const afterHoursCopy =
      tenant.settings.afterHoursMessage?.trim() ||
      `Hello! Thanks for reaching out to ${tenant.name}. Our team is currently offline (hours: ${start}–${end}). Leave your message here and we will respond first thing when we open.`;
    await sendWhatsAppSmartMessage({
      tenantId: tenant._id.toString(),
      customerId: customer._id.toString(),
      customText: afterHoursCopy,
      senderRole: 'ai'
    });
    return { replied: true, replyText: afterHoursCopy };
  }

  // 3. Guard: Check if AI is enabled for this tenant
  const aiConfig = tenant.aiConfig;
  if (aiConfig && aiConfig.enabled === false) {
    return { replied: false, reason: 'AI auto-reply disabled in tenant configuration' };
  }

  // 4. Resolve Provider, API Key, and Endpoint
  const provider = aiConfig?.provider || 'groq';
  let apiUrl = GROQ_CHAT_URL;
  let apiKey = DEFAULT_GROQ_API_KEY;
  let model = aiConfig?.model || 'llama-3.3-70b-versatile';

  if (provider === 'openai') {
    apiUrl = OPENAI_CHAT_URL;
    apiKey = aiConfig?.customApiKey || process.env.OPENAI_API_KEY || '';
    model = aiConfig?.model || 'gpt-4o-mini';
  } else if (provider === 'custom') {
    apiUrl = aiConfig?.customEndpoint || 'http://localhost:11434/v1/chat/completions';
    apiKey = aiConfig?.customApiKey || 'dummy-key';
    model = aiConfig?.model || 'custom-model';
  }

  if (!apiKey && provider !== 'custom') {
    return { replied: false, reason: `Missing API Key for AI provider: ${provider}` };
  }

  try {
    const adapter = getAdapterForVertical(tenant.vertical);

    // 5. Fetch Recent Conversational Memory Context (Last 6 messages)
    const recentMessages = await Message.find({
      tenantId: tenant._id,
      customerId: customer._id,
      isDeleted: { $ne: true }
    })
      .sort({ createdAt: -1 })
      .limit(6)
      .lean();

    const formattedHistory = recentMessages.reverse().map(m => ({
      role: m.direction === 'inbound' ? 'user' as const : 'assistant' as const,
      content: m.content
    }));

    // 6. Build Contextual System Prompt & Knowledge Base
    const businessHoursNotice = tenant.settings.businessHours
      ? `Operating Hours: ${tenant.settings.businessHours.start} - ${tenant.settings.businessHours.end} (${tenant.settings.businessHours.timezone}).`
      : '';

    let systemPrompt = aiConfig?.systemPromptOverride || `You are a polite, helpful, and professional AI receptionist for "${tenant.name}", a premier ${adapter.displayName}.
${businessHoursNotice}
Primary Guidelines:
- Answer client inquiries concisely (under 3 sentences).
- Speak naturally in a warm, welcoming tone. If the client greets in Hindi/Hinglish, reply respectfully in friendly Hinglish or English as appropriate.
- Never make up medical, financial, or legal promises. For emergencies or complex issues, advise them that a specialist doctor/staff member is reviewing their message.
- Invite them to schedule a visit or consultation if they are seeking appointments.
- Keep responses concise and WhatsApp-friendly (emojis are welcome, avoid walls of text).`;

    // Inject Knowledge Base / Clinic FAQ / Pricing if provided
    if (aiConfig?.knowledgeBaseText) {
      systemPrompt += `\n\n--- BUSINESS KNOWLEDGE BASE & FAQs ---\n${aiConfig.knowledgeBaseText}\n--- END KNOWLEDGE BASE ---`;
    }

    // 7. Query LLM
    const response = await axios.post(
      apiUrl,
      {
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          ...formattedHistory,
          { role: 'user', content: incomingText }
        ],
        temperature: aiConfig?.temperature ?? 0.6,
        max_tokens: aiConfig?.maxTokens ?? 250
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        timeout: 12000
      }
    );

    const generatedReply = response.data.choices?.[0]?.message?.content?.trim();
    if (!generatedReply) {
      return { replied: false, reason: 'Empty response returned by AI provider' };
    }

    // 8. Dispatch reply via Smart Interceptor (Zero Meta cost within 24h window)
    await sendWhatsAppSmartMessage({
      tenantId: tenant._id.toString(),
      customerId: customer._id.toString(),
      customText: generatedReply
    });

    console.log(`[AI Auto-Reply] Dispatched (${provider}/${model}) reply to ${customer.phone} for Tenant: ${tenant.slug}`);
    return { replied: true, replyText: generatedReply };
  } catch (err: any) {
    console.error(`[AI Auto-Reply Error] (${provider}):`, err.response?.data || err.message);
    return { replied: false, reason: err.message };
  }
}
