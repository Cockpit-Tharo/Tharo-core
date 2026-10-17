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
