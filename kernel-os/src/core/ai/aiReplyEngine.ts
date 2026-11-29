import { ITenant } from '../tenant/Tenant';
import { ICustomer } from '../messaging/Customer';
import Message from '../messaging/Message';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import { getAdapterForVertical } from '../../adapters';
import RealEstateProject from '../../models/real_estate/RealEstateProject';
import SalonService from '../../models/salon/SalonService';
import {
  PIPO_CREDIT_COSTS,
  debitPipoCredits,
  ensureTenantCreditWalletsInitialized
} from '../wallet/walletService';
import { isGeminiConfigured, runGeminiAdvisorOrChat } from './geminiService';

export interface IAIReplyOptions {
  tenant: ITenant;
  customer: ICustomer;
  incomingText: string;
}

const HIGH_RISK_BUYER_REGEX =
  /\b(\d+\s*%\s*(?:off|discount)|give\s+(?:me\s+)?(?:a\s+)?discount|best\s+discount|negotiate|assured\s+(?:return|roi)|guaranteed\s+(?:roi|return|appreciation)|illegal|litigation|court\s+case|prescribe\s+(?:medicine|antibiotic|painkiller)|diagnosis)\b/i;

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

async function buildLiveVerticalCatalogContext(tenant: ITenant): Promise<string> {
  const vertical = String(tenant.vertical || '').toLowerCase();
  const tidStr = tenant._id.toString();

  try {
    if (vertical === 'salon') {
      const services = await SalonService.find({ tenantId: tidStr, isActive: true })
        .select('name category price durationMinutes')
        .limit(8)
        .lean();
      if (services.length > 0) {
        return `ACTIVE SERVICES:\n${services
          .map((s: any) => `- ${s.name} (${s.category || 'Studio'}): ₹${s.price}, ${s.durationMinutes || 45} mins`)
          .join('\n')}`;
      }
    } else if (vertical === 'real_estate' || vertical === 'developer_os' || vertical === 'broker_os') {
      const projects = await RealEstateProject.find({ tenantId: tidStr })
        .select('name location configurations startingPrice status reraNumber')
        .limit(6)
        .lean();
      if (projects.length > 0) {
        return `ACTIVE PROJECTS / MANDATES:\n${projects
          .map(
            (p: any) =>
              `- ${p.name} (${p.location || 'India'}) · Starting ${p.startingPrice || 'on request'} · Status: ${p.status || 'Active'}${p.reraNumber ? ` · RERA: ${p.reraNumber}` : ''}`
          )
          .join('\n')}`;
      }
    }
  } catch {
    // Non-blocking catalog lookup
  }

  return '';
}

/**
 * Universal WhatsApp AI Auto-Reply Engine:
 * - Gemini 2.5 Flash-Lite primary (temperature: 0.2, maxOutputTokens: 220, thinkingBudget: 0)
 * - 3-Path Safety Router: CoEx Mute -> High-Risk Escalation -> Grounded Catalog/KB Reply
 * - Meters 1 Pipo Credit (Wallet 1) atomically on successful send.
 */
export async function handleAIAutoReply(
  options: IAIReplyOptions
): Promise<{ replied: boolean; replyText?: string; reason?: string; creditsCharged?: number }> {
  const { tenant, customer, incomingText } = options;

  // 1. Guard: Customer Opt-Out Check
  if (customer.optOut) {
    return { replied: false, reason: 'Customer opted out' };
  }

  // 2. Guard: CoEx Human Takeover Lock
  const now = new Date();
  if (customer.botMutedUntil && new Date(customer.botMutedUntil) > now) {
    const minutesLeft = Math.ceil((new Date(customer.botMutedUntil).getTime() - now.getTime()) / (60 * 1000));
    return { replied: false, reason: `CoEx bot muted for human staff (${minutesLeft} mins remaining)` };
  }

  // 2.5 After-Hours Auto-Responder (deterministic, no LLM credit cost)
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
    return { replied: true, replyText: afterHoursCopy, creditsCharged: 0 };
  }

  // 3. Guard: Check if AI is enabled for this tenant
  const aiConfig = tenant.aiConfig;
  if (aiConfig && aiConfig.enabled === false) {
    return { replied: false, reason: 'AI auto-reply disabled in tenant configuration' };
  }

  // 4. Pre-check Wallet 1 (Normal Pipo AI Credits >= 1 Cr)
  const freshTenant = await ensureTenantCreditWalletsInitialized(tenant._id);
  const w1Avail =
    Math.max(0, Number(freshTenant.pipoCredits?.monthlyRemaining || 0)) +
    Math.max(0, Number(freshTenant.pipoCredits?.topUpBalance || 0));

  if (w1Avail < PIPO_CREDIT_COSTS.WHATSAPP_AUTOREPLY) {
    return { replied: false, reason: 'Insufficient Pipo AI credits (Wallet 1 exhausted)' };
  }

  // 5. High-Risk Advice Hard Stop (Discounts / Guaranteed ROI / Legal / Medical Prescriptions)
  if (HIGH_RISK_BUYER_REGEX.test(incomingText)) {
    const escalationReply = `Thank you for asking! To make sure you get accurate verified pricing and official details, let me connect our senior advisor right away — they will share the confirmed options with you shortly.`;
    const sendRes = await sendWhatsAppSmartMessage({
      tenantId: tenant._id.toString(),
      customerId: customer._id.toString(),
      customText: escalationReply,
      senderRole: 'ai'
    });

    if (sendRes.success) {
      if (!customer.tags.includes('#advisor-attention')) {
        customer.tags.push('#advisor-attention');
      }
      customer.slaBreached = true;
      await customer.save().catch(() => {});

      await debitPipoCredits({
        tenantId: tenant._id,
        credits: PIPO_CREDIT_COSTS.WHATSAPP_AUTOREPLY,
        category: 'pipo_whatsapp_autoreply',
        reference: sendRes.wamid,
        description: `WhatsApp AI high-risk escalation reply to ${customer.phone}`
      }).catch(() => {});
    }

    return {
      replied: true,
      replyText: escalationReply,
      creditsCharged: PIPO_CREDIT_COSTS.WHATSAPP_AUTOREPLY
    };
  }

  // 6. Check LLM Key availability
  const provider = (aiConfig?.provider || 'gemini') as 'gemini' | 'groq' | 'openai' | 'custom';
  if (provider === 'gemini' && !isGeminiConfigured() && !process.env.GROQ_API_KEY && !process.env.OPENAI_API_KEY) {
    return { replied: false, reason: 'Missing GEMINI_API_KEY / fallback LLM API key' };
  }

  try {
    const adapter = getAdapterForVertical(tenant.vertical);
    const [recentMessages, catalogContext] = await Promise.all([
      Message.find({
        tenantId: tenant._id,
        customerId: customer._id,
        isDeleted: { $ne: true }
      })
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      buildLiveVerticalCatalogContext(tenant)
    ]);

    const formattedHistory = recentMessages.reverse().map((m) => ({
      role: m.direction === 'inbound' ? ('user' as const) : ('assistant' as const),
      content: m.content
    }));

    const businessHoursNotice = tenant.settings?.businessHours
      ? `Operating Hours: ${tenant.settings.businessHours.start} - ${tenant.settings.businessHours.end} (${tenant.settings.businessHours.timezone}).`
      : '';

    let systemPrompt =
      aiConfig?.systemPromptOverride ||
      `You are Pipo, the polite AI receptionist for "${tenant.name}" (${adapter.displayName}).
${businessHoursNotice}
Strict Guardrails:
- Answer concisely (under 3 short sentences) in warm English or Hinglish matching the customer's language.
- ONLY cite facts, prices, projects, or services present in the BUSINESS KNOWLEDGE BASE or ACTIVE CATALOG below.
- STRICTLY FORBIDDEN from offering unauthorized discounts, guaranteeing investment returns/appreciation, inventing unverified RERA/OC/possession dates, or giving medical diagnoses. For those, politely connect our senior advisor/specialist.
- Always nudge gently toward booking a consultation, visit, or callback.`;

    if (catalogContext) {
      systemPrompt += `\n\n--- LIVE CATALOG ---\n${catalogContext}\n--- END CATALOG ---`;
    }
    if (aiConfig?.knowledgeBaseText) {
      systemPrompt += `\n\n--- BUSINESS KNOWLEDGE BASE & FAQs ---\n${aiConfig.knowledgeBaseText}\n--- END KNOWLEDGE BASE ---`;
    }

    const llmRes = await runGeminiAdvisorOrChat({
      systemInstruction: systemPrompt,
      history: formattedHistory,
      userPrompt: incomingText,
      temperature: 0.2,
      maxOutputTokens: Math.min(220, aiConfig?.maxTokens ?? 220),
      providerOverride: provider,
      modelOverride: aiConfig?.model,
      customEndpoint: aiConfig?.customEndpoint,
      customApiKey: aiConfig?.customApiKey
    });

    const generatedReply = llmRes.text?.trim();
    if (!generatedReply) {
      return { replied: false, reason: 'Empty response returned by AI provider' };
    }

    const sendRes = await sendWhatsAppSmartMessage({
      tenantId: tenant._id.toString(),
      customerId: customer._id.toString(),
      customText: generatedReply,
      senderRole: 'ai'
    });

    if (sendRes.success) {
      await debitPipoCredits({
        tenantId: tenant._id,
        credits: PIPO_CREDIT_COSTS.WHATSAPP_AUTOREPLY,
        category: 'pipo_whatsapp_autoreply',
        reference: sendRes.wamid,
        description: `WhatsApp AI auto-reply (${llmRes.model}) to ${customer.phone}`
      });
    }

    console.log(`[AI Auto-Reply] Dispatched (${llmRes.provider}/${llmRes.model}) reply to ${customer.phone} (-1 Pipo Cr)`);
    return {
      replied: true,
      replyText: generatedReply,
      creditsCharged: PIPO_CREDIT_COSTS.WHATSAPP_AUTOREPLY
    };
  } catch (err: any) {
    console.error('[AI Auto-Reply Error]:', err.response?.data || err.message);
    return { replied: false, reason: err.message };
  }
}
