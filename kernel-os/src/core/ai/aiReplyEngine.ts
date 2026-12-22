import mongoose from 'mongoose';
import Tenant, { ITenant } from '../tenant/Tenant';
import { getSubscriptionLapseReason, isWorkspaceBillingActive } from '../billing/subscriptionGuard';
import Customer, { ICustomer } from '../messaging/Customer';
import Message from '../messaging/Message';
import User from '../auth/User';
import ScheduledMessage, { IScheduledMessage } from '../queue/ScheduledMessage';
import { enqueuePriorityJob } from '../queue/bullmqQueues';
import { pickRoundRobinHandoffAgent } from '../messaging/leadRoutingService';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { getAdapterForVertical } from '../../adapters';
import RealEstateProject from '../../models/real_estate/RealEstateProject';
import SalonService from '../../models/salon/SalonService';
import { buildSalonFilter } from '../salon/salonHelpers';
import {
  PIPO_CREDIT_COSTS,
  debitPipoCredits,
  ensureTenantCreditWalletsInitialized
} from '../wallet/walletService';
import { decryptSecret } from '../security/secretCrypto';
import {
  AiProviderType,
  HANDOFF_SENTINEL,
  isGeminiConfigured,
  parseHandoffSentinel,
  resolveTenantAiExecutionConfig,
  runGeminiAdvisorOrChat
} from './geminiService';

export interface IAIReplyOptions {
  tenant: ITenant;
  customer: ICustomer;
  incomingText: string;
}

export const PIPO_HABIT_INSTRUCTIONS: Record<string, string> = {
  match_language: 'Match the customer language naturally (English, Hinglish, or regional phrasing) when appropriate.',
  use_first_name: 'Greet or address the customer warmly by their first name when known.',
  max_3_sentences: 'Keep every reply ultra-concise (strictly 1 to 3 short sentences).',
  booking_nudge: 'End with a polite, clear nudge toward booking a consultation, visit, or callback slot.',
  no_unlisted_discounts: 'Never invent or approve discounts or offers that are not explicitly listed in your knowledge base.',
  clarify_before_escalate: 'Ask one focused clarifying question before handing off to a human specialist if the request is ambiguous.',
  use_light_emojis: 'Use at most 1 tasteful contextual emoji where helpful.',
  formal_zero_emojis: 'Maintain formal executive wording with zero emojis.'
};

const TONE_PRESET_PROMPTS: Record<string, string> = {
  warm_concierge: 'Warm, welcoming hospitality & concierge tone.',
  clinical_professional: 'Calm, reassuring, clinically accurate and professional tone.',
  consultative_sales: 'Consultative, helpful advisory tone focused on qualifying needs and next steps.',
  crisp_direct: 'Crisp, direct, zero-fluff executive responses.'
};

const HIGH_RISK_BUYER_REGEX =
  /\b(\d+\s*%\s*(?:off|discount)|give\s+(?:me\s+)?(?:a\s+)?discount|best\s+discount|negotiate|assured\s+(?:return|roi)|guaranteed\s+(?:roi|return|appreciation)|illegal|litigation|court\s+case|prescribe\s+(?:medicine|antibiotic|painkiller)|diagnosis)\b/i;

// Fast-path local timers backed by durable ScheduledMessage rows (survives Render restarts)
const pendingAutoReplyTimers = new Map<string, NodeJS.Timeout>();
const MAX_PENDING_AUTO_REPLY_TIMERS = 500;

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

async function buildLiveVerticalCatalogContext(
  tenant: Pick<ITenant, '_id' | 'vertical' | 'slug'>,
  branchId?: string
): Promise<string> {
  const vertical = String(tenant.vertical || '').toLowerCase();
  const tidStr = tenant._id ? tenant._id.toString() : String((tenant as any).slug || '');

  try {
    if (vertical === 'salon') {
      const filter = await buildSalonFilter(tidStr, {
        branchId: branchId || 'main',
        extra: { isActive: true },
      });
      let services = await SalonService.find(filter)
        .select('name category price durationMinutes')
        .limit(10)
        .lean();
      if (services.length === 0 && branchId && branchId !== 'main') {
        services = await SalonService.find(
          await buildSalonFilter(tidStr, { extra: { isActive: true } })
        )
          .select('name category price durationMinutes')
          .limit(10)
          .lean();
      }
      if (services.length > 0) {
        return `ACTIVE SERVICES:\n${services
          .map((s: any) => `- ${s.name} (${s.category || 'Studio'}): ₹${s.price}, ${s.durationMinutes || 45} mins`)
          .join('\n')}`;
      }
    } else if (vertical === 'real_estate' || vertical === 'developer_os' || vertical === 'broker_os') {
      const projects = await RealEstateProject.find({ tenantId: tidStr })
        .select('name location configurations startingPrice status reraNumber')
        .limit(8)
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

export function buildPipoBrainSystemPrompt(
  tenant: Pick<ITenant, 'name' | 'vertical' | 'settings' | 'aiConfig'>,
  catalogContext: string = '',
  customerName?: string
): { systemPrompt: string; maxOutputTokens: number; contextMessageCount: number } {
  const adapter = getAdapterForVertical(tenant.vertical);
  const aiConfig = tenant.aiConfig;
  const contextMessageCount = Math.max(1, Math.min(30, Number(aiConfig?.contextMessageCount ?? 6)));

  const lengthMode = aiConfig?.responseLength || 'short';
  const lengthTokens = lengthMode === 'detailed' ? 420 : lengthMode === 'balanced' ? 300 : 220;
  const maxOutputTokens = Math.min(500, Math.max(120, Number(aiConfig?.maxTokens || lengthTokens)));

  const businessHoursNotice = tenant.settings?.businessHours
    ? `Operating Hours: ${tenant.settings.businessHours.start} - ${tenant.settings.businessHours.end} (${tenant.settings.businessHours.timezone}).`
    : '';

  const toneNote =
    TONE_PRESET_PROMPTS[aiConfig?.tonePreset || 'warm_concierge'] ||
    TONE_PRESET_PROMPTS.warm_concierge;

  const activeHabits = Array.isArray(aiConfig?.habits) ? aiConfig.habits : ['match_language', 'booking_nudge', 'no_unlisted_discounts'];
  const habitLines = activeHabits
    .map((key) => PIPO_HABIT_INSTRUCTIONS[key] || key)
    .filter(Boolean)
    .map((line) => `- ${line}`);

  if (lengthMode === 'short') {
    habitLines.push('- Keep total answer brief (1–3 sentences).');
  } else if (lengthMode === 'balanced') {
    habitLines.push('- Keep total answer clear and structured (3–5 sentences).');
  } else {
    habitLines.push('- Provide thorough details when helpful, formatted cleanly.');
  }

  let systemPrompt =
    aiConfig?.systemPromptOverride?.trim() ||
    `You are Pipo, the polite AI assistant for "${tenant.name}" (${adapter.displayName}).
${businessHoursNotice}
Tone & Style: ${toneNote}
${customerName ? `Customer Name: ${customerName}` : ''}

Strict Guardrails:
- ONLY cite facts, prices, projects, timings, or services present in the BUSINESS KNOWLEDGE BASE, EXTRA BUSINESS KNOWLEDGE, or ACTIVE CATALOG below.
- STRICTLY FORBIDDEN from offering unauthorized discounts, guaranteeing investment returns/appreciation, inventing unverified RERA/OC/possession dates, or giving medical diagnoses. For those, politely offer to connect a senior specialist.`;

  if (habitLines.length > 0 || aiConfig?.customHabitsText?.trim()) {
    systemPrompt += `\n\n--- AI HABITS & BEHAVIOR RULES ---\n${habitLines.join('\n')}`;
    if (aiConfig?.customHabitsText?.trim()) {
      systemPrompt += `\nCustom Habits:\n${aiConfig.customHabitsText.trim()}`;
    }
    systemPrompt += `\n--- END HABITS ---`;
  }

  if (catalogContext) {
    systemPrompt += `\n\n--- LIVE CATALOG ---\n${catalogContext}\n--- END CATALOG ---`;
  }

  if (aiConfig?.knowledgeBaseText?.trim()) {
    systemPrompt += `\n\n--- BUSINESS KNOWLEDGE BASE & FAQs ---\n${aiConfig.knowledgeBaseText.trim()}\n--- END KNOWLEDGE BASE ---`;
  }

  const enabledSnippets = Array.isArray(aiConfig?.extraKnowledge)
    ? aiConfig.extraKnowledge.filter((item) => item && item.enabled !== false && item.content?.trim())
    : [];
  if (enabledSnippets.length > 0) {
    systemPrompt += `\n\n--- EXTRA BUSINESS KNOWLEDGE ---\n${enabledSnippets
      .map((s) => `[${s.category || 'General'} · ${s.title}]\n${s.content.trim()}`)
      .join('\n\n')}\n--- END EXTRA BUSINESS KNOWLEDGE ---`;
  }

  systemPrompt += `\n\nHuman Handoff Protocol: If the customer explicitly asks to speak with a human/manager/specialist, expresses urgent dissatisfaction, or requires approval/expertise outside your knowledge base, reply politely and append the exact token ${HANDOFF_SENTINEL} at the very end so a human agent takes over immediately.`;

  return { systemPrompt, maxOutputTokens, contextMessageCount };
}

/**
 * Executes a persisted `ai_auto_reply` ScheduledMessage job.
 * Called identically by fast-path local debounce timers and dispatchEngine / BullMQ recovery.
 */
export async function executePersistedAiAutoReply(job: IScheduledMessage): Promise<void> {
  const ctx = job.payload?.aiReplyContext || {};
  const texts: string[] = Array.isArray(ctx.texts) && ctx.texts.length > 0
    ? ctx.texts.map(String)
    : job.payload?.customText
    ? [String(job.payload.customText)]
    : [];
  const scheduledAtMs = Number(ctx.lastInboundAtMs || job.createdAt?.getTime() || 0);

  if (texts.length === 0) return;

  const [freshTenant, freshCustomer] = await Promise.all([
    Tenant.findById(job.tenantId),
    Customer.findOne({ _id: job.customerId, tenantId: job.tenantId }),
  ]);
  if (!freshTenant || !freshCustomer) return;

  // Cancel cleanly if a human agent replied while the debounce timer was pending
  if (
    freshCustomer.lastMessageSentAt &&
    scheduledAtMs > 0 &&
    new Date(freshCustomer.lastMessageSentAt).getTime() > scheduledAtMs
  ) {
    return;
  }

  await handleAIAutoReply({
    tenant: freshTenant,
    customer: freshCustomer,
    incomingText: texts.join('\n'),
  });
}

/**
 * Schedules WhatsApp AI Auto-Reply respecting the tenant's configured wait time (`replyDelaySeconds`).
 * Persists a debounced `ScheduledMessage` (`jobType: 'ai_auto_reply'`) so Render restarts never drop
 * pending replies, coalescing consecutive inbound texts into one reply.
 */
export function scheduleAIAutoReply(options: IAIReplyOptions): void {
  if (!isWorkspaceBillingActive(options.tenant)) {
    return;
  }
  const delaySec = Math.max(0, Math.min(120, Number(options.tenant.aiConfig?.replyDelaySeconds ?? 3)));
  if (delaySec === 0) {
    handleAIAutoReply(options).catch((err) =>
      console.error('[AI Auto-Reply Immediate Error]', err?.message || err)
    );
    return;
  }

  const key = `${options.tenant._id.toString()}:${options.customer._id.toString()}`;
  const existingTimer = pendingAutoReplyTimers.get(key);
  if (existingTimer) {
    clearTimeout(existingTimer);
    pendingAutoReplyTimers.delete(key);
  }

  const nowMs = Date.now();
  const scheduledAt = new Date(nowMs + delaySec * 1000);

  void (async () => {
    try {
      const existingJob = await ScheduledMessage.findOne({
        tenantId: options.tenant._id,
        customerId: options.customer._id,
        jobType: 'ai_auto_reply',
        status: 'pending',
      });

      let jobDoc: IScheduledMessage;
      if (existingJob) {
        const prevTexts: string[] = Array.isArray(existingJob.payload?.aiReplyContext?.texts)
          ? existingJob.payload!.aiReplyContext.texts
          : [];
        const nextTexts = [...prevTexts.slice(-19), options.incomingText];
        existingJob.scheduledAt = scheduledAt;
        existingJob.payload = {
          ...(existingJob.payload || {}),
          customText: nextTexts.join('\n'),
          aiReplyContext: {
            texts: nextTexts,
            lastInboundAtMs: nowMs,
          },
        };
        existingJob.markModified('payload');
        await existingJob.save();
        jobDoc = existingJob;
      } else {
        jobDoc = await ScheduledMessage.create({
          tenantId: options.tenant._id,
          customerId: options.customer._id,
          recipientPhone: options.customer.phone,
          jobType: 'ai_auto_reply',
          priority: 1,
          scheduledAt,
          status: 'pending',
          payload: {
            customText: options.incomingText,
            aiReplyContext: {
              texts: [options.incomingText],
              lastInboundAtMs: nowMs,
            },
          },
        });
      }

      void enqueuePriorityJob(jobDoc._id.toString(), delaySec * 1000).catch(() => {});

      if (pendingAutoReplyTimers.size >= MAX_PENDING_AUTO_REPLY_TIMERS) {
        const oldestKey = pendingAutoReplyTimers.keys().next().value;
        if (oldestKey) {
          clearTimeout(pendingAutoReplyTimers.get(oldestKey)!);
          pendingAutoReplyTimers.delete(oldestKey);
        }
      }

      const timer = setTimeout(async () => {
        pendingAutoReplyTimers.delete(key);
        try {
          const claimed = await ScheduledMessage.findOneAndUpdate(
            {
              _id: jobDoc._id,
              tenantId: options.tenant._id,
              status: 'pending',
              scheduledAt: { $lte: new Date(Date.now() + 500) },
            },
            { $set: { status: 'processing', lockedAt: new Date() } },
            { new: true }
          );
          if (!claimed) return;
          try {
            await executePersistedAiAutoReply(claimed);
            claimed.status = 'sent';
            claimed.deliveryStatus = 'sent';
            claimed.lockedAt = undefined;
            claimed.executedAt = new Date();
            await claimed.save();
          } catch (execErr: any) {
            claimed.attempts += 1;
            claimed.lockedAt = undefined;
            claimed.lastError = execErr?.message || 'AI auto-reply failed';
            claimed.status = claimed.attempts >= claimed.maxAttempts ? 'failed' : 'pending';
            claimed.scheduledAt = new Date(Date.now() + 30 * 1000);
            await claimed.save();
          }
        } catch (err: any) {
          console.error('[AI Auto-Reply Delayed Dispatch Error]', err?.message || err);
        }
      }, delaySec * 1000);
      timer.unref?.();

      pendingAutoReplyTimers.set(key, timer);
    } catch (persistErr: any) {
      console.error('[AI Auto-Reply Persist Error]', persistErr?.message || persistErr);
    }
  })();
}

/**
 * Universal WhatsApp AI Auto-Reply Engine:
 * - Honors contextMessageCount, replyDelaySeconds (via scheduleAIAutoReply), humanProxyEnabled + draft-only mode,
 *   configured AI habits, pasted KB, and structured extra business knowledge.
 * - Meters 1 Pipo Credit (Wallet 1) atomically on successful send.
 */
export async function handleAIAutoReply(
  options: IAIReplyOptions
): Promise<{ replied: boolean; replyText?: string; reason?: string; creditsCharged?: number; draftedOnly?: boolean }> {
  const { tenant, customer, incomingText } = options;

  if (!isWorkspaceBillingActive(tenant)) {
    return { replied: false, reason: getSubscriptionLapseReason(tenant) };
  }

  // 1. Guard: Customer Opt-Out & Human Handoff Check
  if (customer.optOut) {
    return { replied: false, reason: 'Customer opted out' };
  }
  if (customer.aiAutoReplyDisabled || customer.botMode === 'human') {
    return { replied: false, reason: 'AI auto-reply disabled for this conversation (human handoff active)' };
  }

  // 2. Guard: Human Proxy / CoEx Human Takeover Lock
  const now = new Date();
  const humanProxyEnabled = tenant.aiConfig?.humanProxyEnabled !== false;
  if (humanProxyEnabled && customer.botMutedUntil && new Date(customer.botMutedUntil) > now) {
    const minutesLeft = Math.ceil((new Date(customer.botMutedUntil).getTime() - now.getTime()) / (60 * 1000));
    return { replied: false, reason: `Human proxy active — AI paused for human staff (${minutesLeft} mins remaining)` };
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

  // 3. Guard: Check if AI is enabled for this tenant & per-conversation reply cap
  const aiConfig = tenant.aiConfig;
  if (aiConfig && aiConfig.enabled === false) {
    return { replied: false, reason: 'AI auto-reply disabled in tenant configuration' };
  }
  const maxRepliesPerConvo = Math.max(0, Number(aiConfig?.autoReplyMaxPerConversation || 0));
  if (maxRepliesPerConvo > 0 && Number(customer.aiReplyCount || 0) >= maxRepliesPerConvo) {
    return { replied: false, reason: `AI auto-reply conversation limit reached (${maxRepliesPerConvo})` };
  }

  // 4. Resolve execution mode (Default Pipo vs BYOK) and pre-check Wallet 1 only when Default Pipo
  const execCfg = resolveTenantAiExecutionConfig(aiConfig);
  const isByok = execCfg.keySource === 'byok';
  if (!isByok) {
    const freshTenant = await ensureTenantCreditWalletsInitialized(tenant._id);
    const w1Avail =
      Math.max(0, Number(freshTenant.pipoCredits?.monthlyRemaining || 0)) +
      Math.max(0, Number(freshTenant.pipoCredits?.topUpBalance || 0));

    if (w1Avail < PIPO_CREDIT_COSTS.WHATSAPP_AUTOREPLY) {
      return { replied: false, reason: 'Insufficient Pipo AI credits (Wallet 1 exhausted)' };
    }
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

    const charged = !isByok && sendRes.success ? PIPO_CREDIT_COSTS.WHATSAPP_AUTOREPLY : 0;
    if (sendRes.success) {
      await Customer.updateOne(
        { _id: customer._id, tenantId: tenant._id },
        {
          $addToSet: { tags: '#advisor-attention' },
          $set: { slaBreached: true },
          $inc: { aiReplyCount: 1 }
        }
      ).catch(() => {});

      if (!isByok) {
        await debitPipoCredits({
          tenantId: tenant._id,
          credits: PIPO_CREDIT_COSTS.WHATSAPP_AUTOREPLY,
          category: 'pipo_whatsapp_autoreply',
          reference: sendRes.wamid,
          description: `WhatsApp AI high-risk escalation reply to ${customer.phone}`
        }).catch(() => {});
      }
    }

    return {
      replied: true,
      replyText: escalationReply,
      creditsCharged: charged
    };
  }

  // 6. Check LLM Key availability
  if (!isByok && !isGeminiConfigured() && !process.env.GROQ_API_KEY && !process.env.OPENAI_API_KEY) {
    return { replied: false, reason: 'Missing GEMINI_API_KEY / fallback LLM API key' };
  }
  if (isByok && execCfg.provider === 'custom' && !execCfg.customEndpoint) {
    return { replied: false, reason: 'Missing custom AI endpoint URL for BYOK configuration' };
  }

  try {
    const contextLimit = Math.max(1, Math.min(30, Number(aiConfig?.contextMessageCount ?? 6)));
    const [recentMessages, catalogContext] = await Promise.all([
      Message.find({
        tenantId: tenant._id,
        customerId: customer._id,
        isDeleted: { $ne: true },
        isInternalNote: { $ne: true }
      })
        .sort({ createdAt: -1 })
        .limit(contextLimit)
        .lean(),
      buildLiveVerticalCatalogContext(
        tenant,
        customer.customFields instanceof Map
          ? String(customer.customFields.get('branchId') || 'main')
          : String((customer.customFields as any)?.branchId || 'main')
      )
    ]);

    const formattedHistory = recentMessages.reverse().map((m) => ({
      role: m.direction === 'inbound' ? ('user' as const) : ('assistant' as const),
      content: m.content
    }));

    const { systemPrompt, maxOutputTokens } = buildPipoBrainSystemPrompt(
      tenant,
      catalogContext,
      customer.name
    );

    const isDraftOnly = Boolean(humanProxyEnabled && aiConfig?.humanProxyDraftOnly);
    const expectedCredits = isByok || isDraftOnly ? 0 : PIPO_CREDIT_COSTS.WHATSAPP_AUTOREPLY;

    const llmRes = await runGeminiAdvisorOrChat({
      systemInstruction: systemPrompt,
      history: formattedHistory,
      userPrompt: incomingText,
      temperature: aiConfig?.temperature ?? 0.2,
      maxOutputTokens,
      aiOverride: {
        keySource: execCfg.keySource,
        provider: execCfg.provider,
        model: execCfg.model,
        customApiKey: execCfg.apiKey,
        customEndpoint: execCfg.customEndpoint
      },
      usageTracking: {
        tenantId: tenant._id.toString(),
        mode: 'auto_reply',
        customerId: customer._id.toString(),
        creditsCharged: expectedCredits
      }
    });

    const { cleanText, handoff } = parseHandoffSentinel(llmRes.text || '');
    const rawReply =
      cleanText ||
      (handoff
        ? 'Let me connect you with one of our team specialists right away — they will assist you shortly.'
        : '');
    if (!rawReply) {
      return { replied: false, reason: 'Empty response returned by AI provider' };
    }

    // Coalesce any multi-part separator or excessive newlines into one compact WhatsApp bubble
    const generatedReply = rawReply
      .replace(/\n{3,}/g, '\n\n')
      .replace(/\s*\n+---+\n+\s*/g, '\n\n')
      .trim();

    // Human Proxy Draft-Only Mode: save as internal yellow draft note instead of auto-sending to customer
    if (isDraftOnly) {
      const draftMsg = await Message.create({
        tenantId: tenant._id,
        customerId: customer._id,
        phoneNumberId: customer.lastChannelPhoneNumberId || undefined,
        channelLabel: customer.channelLabel || undefined,
        senderType: 'ai',
        senderName: 'Pipo Draft (Human Proxy)',
        direction: 'outbound',
        isInternalNote: true,
        messageType: 'text',
        status: 'sent',
        content: `AI Proxy Draft:\n${generatedReply}`
      });

      await broadcastRealtimeEvent(tenant._id.toString(), 'message:new', {
        customer: { id: customer._id, name: customer.name, phone: customer.phone },
        message: draftMsg
      });

      return {
        replied: true,
        draftedOnly: true,
        replyText: generatedReply,
        creditsCharged: 0
      };
    }

    const sendRes = await sendWhatsAppSmartMessage({
      tenantId: tenant._id.toString(),
      customerId: customer._id.toString(),
      customText: generatedReply,
      senderRole: 'ai'
    });

    let creditsCharged = 0;
    if (sendRes.success) {
      if (!isByok) {
        await debitPipoCredits({
          tenantId: tenant._id,
          credits: PIPO_CREDIT_COSTS.WHATSAPP_AUTOREPLY,
          category: 'pipo_whatsapp_autoreply',
          reference: sendRes.wamid,
          description: `WhatsApp AI auto-reply (${llmRes.model}) to ${customer.phone}`
        });
        creditsCharged = PIPO_CREDIT_COSTS.WHATSAPP_AUTOREPLY;
      }

      const setPayload: Record<string, any> = {};
      let assignedAgentName: string | undefined;

      if (handoff) {
        const muteUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);
        setPayload.aiAutoReplyDisabled = true;
        setPayload.botMutedUntil = muteUntil;
        setPayload.needsReply = true;

        if (aiConfig?.handoffAgentId === 'round_robin') {
          const rrUser = await pickRoundRobinHandoffAgent(tenant);
          if (rrUser) {
            setPayload.assignedTo = rrUser._id;
            assignedAgentName = rrUser.name;
          }
        } else if (aiConfig?.handoffAgentId && mongoose.Types.ObjectId.isValid(aiConfig.handoffAgentId)) {
          const handoffUser = await User.findOne({
            _id: new mongoose.Types.ObjectId(aiConfig.handoffAgentId),
            tenantId: tenant._id,
            isActive: { $ne: false }
          })
            .select('_id name')
            .lean();
          if (handoffUser) {
            setPayload.assignedTo = handoffUser._id;
            assignedAgentName = handoffUser.name;
          }
        }
      }

      const updatedCustomer = await Customer.findOneAndUpdate(
        { _id: customer._id, tenantId: tenant._id },
        {
          $inc: { aiReplyCount: 1 },
          ...(Object.keys(setPayload).length > 0 ? { $set: setPayload } : {})
        },
        { new: true }
      ).lean();

      if (handoff) {
        const handoffNote = await Message.create({
          tenantId: tenant._id,
          customerId: customer._id,
          phoneNumberId: customer.lastChannelPhoneNumberId || undefined,
          channelLabel: customer.channelLabel || undefined,
          senderType: 'ai',
          senderName: 'Pipo AI Handoff',
          direction: 'outbound',
          isInternalNote: true,
          messageType: 'text',
          status: 'sent',
          content: `AI Handed Off to Human${assignedAgentName ? ` (${assignedAgentName})` : ''}: AI auto-reply paused for 24h on this conversation.`
        });

        await broadcastRealtimeEvent(tenant._id.toString(), 'message:new', {
          customer: { id: customer._id, name: customer.name, phone: customer.phone },
          message: handoffNote
        });

        await broadcastRealtimeEvent(tenant._id.toString(), 'customer:updated', {
          customerId: customer._id.toString(),
          aiAutoReplyDisabled: true,
          botMutedUntil: setPayload.botMutedUntil,
          assignedTo: updatedCustomer?.assignedTo,
          needsReply: true,
          aiReplyCount: updatedCustomer?.aiReplyCount ?? (customer.aiReplyCount || 0) + 1
        });
      }
    }

    console.log(
      `[AI Auto-Reply] Dispatched (${llmRes.provider}/${llmRes.model}${isByok ? ' · BYOK' : ''}) reply to ${customer.phone} (-${creditsCharged} Pipo Cr)`
    );
    return {
      replied: true,
      replyText: generatedReply,
      creditsCharged
    };
  } catch (err: any) {
    console.error('[AI Auto-Reply Error]:', err.response?.data || err.message);
    return { replied: false, reason: err.message };
  }
}

/**
 * Sandbox test helper for Settings -> AI Brain & Habits preview (zero WhatsApp dispatch, zero Pipo credits charged).
 */
export async function testPipoAiBrain(params: {
  tenant: ITenant;
  sampleQuestion: string;
  aiConfigOverride?: Partial<NonNullable<ITenant['aiConfig']>>;
}): Promise<{
  replyText: string;
  provider: string;
  model: string;
  contextMessageCount: number;
  promptPreview: string;
  handoff?: boolean;
}> {
  const baseAiConfig = params.tenant.aiConfig || {
    enabled: true,
    keyMode: 'default_pipo' as const,
    provider: 'gemini' as const,
    model: 'gemini-3.1-flash-lite',
    temperature: 0.2,
    maxTokens: 220
  };
  const overrideRaw = params.aiConfigOverride || {};
  const overrideKey =
    overrideRaw.customApiKey && !String(overrideRaw.customApiKey).startsWith('••')
      ? String(overrideRaw.customApiKey).trim()
      : baseAiConfig.customApiKey;

  const mergedTenant: Pick<ITenant, '_id' | 'name' | 'vertical' | 'settings' | 'aiConfig'> = {
    _id: params.tenant._id,
    name: params.tenant.name,
    vertical: params.tenant.vertical,
    settings: params.tenant.settings,
    aiConfig: {
      ...baseAiConfig,
      ...overrideRaw,
      customApiKey: overrideKey
    }
  };

  const catalogContext = await buildLiveVerticalCatalogContext(mergedTenant as ITenant, 'main');
  const { systemPrompt, maxOutputTokens, contextMessageCount } = buildPipoBrainSystemPrompt(
    mergedTenant,
    catalogContext,
    'Sample Customer'
  );

  const execCfg = resolveTenantAiExecutionConfig(mergedTenant.aiConfig);
  const isByok = execCfg.keySource === 'byok';
  const provider = execCfg.provider as AiProviderType;

  if (!isByok && !isGeminiConfigured() && !process.env.GROQ_API_KEY && !process.env.OPENAI_API_KEY) {
    const snippetsCount = (mergedTenant.aiConfig?.extraKnowledge || []).filter((k) => k.enabled !== false).length;
    return {
      replyText: `[Preview Mode · No LLM Key] Brain loaded (${contextMessageCount} context msgs, ${(mergedTenant.aiConfig?.habits || []).length} habits, ${snippetsCount} extra knowledge cards). Configure GEMINI_API_KEY or a BYOK key for live generation.`,
      provider: 'preview',
      model: mergedTenant.aiConfig?.model || 'gemini-3.1-flash-lite',
      contextMessageCount,
      promptPreview: systemPrompt.slice(0, 600)
    };
  }

  const llmRes = await runGeminiAdvisorOrChat({
    systemInstruction: systemPrompt,
    history: [],
    userPrompt: params.sampleQuestion,
    temperature: mergedTenant.aiConfig?.temperature ?? 0.2,
    maxOutputTokens,
    aiOverride: {
      keySource: execCfg.keySource,
      provider,
      model: execCfg.model,
      customApiKey: execCfg.apiKey,
      customEndpoint: execCfg.customEndpoint
    },
    usageTracking: {
      tenantId: params.tenant._id.toString(),
      mode: 'playground',
    }
  });

  const { cleanText, handoff } = parseHandoffSentinel(llmRes.text || '');

  return {
    replyText: cleanText || 'No reply generated.',
    provider: llmRes.provider,
    model: llmRes.model,
    contextMessageCount,
    promptPreview: systemPrompt.slice(0, 600),
    handoff
  };
}
