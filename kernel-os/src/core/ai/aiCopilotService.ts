import mongoose from 'mongoose';
import Tenant, { ITenant } from '../tenant/Tenant';
import Customer, { ICustomer } from '../messaging/Customer';
import Message from '../messaging/Message';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { isGeminiConfigured, resolveTenantAiExecutionConfig, runGeminiJson } from './geminiService';
import {
  CreditExhaustedError,
  PIPO_CREDIT_COSTS,
  debitPipoCredits,
  ensureTenantCreditWalletsInitialized,
} from '../wallet/walletService';

const CLOSING_ACK_EXACT_SET = new Set([
  'ok',
  'okay',
  'k',
  'kk',
  'oky',
  'oki',
  'okii',
  'okie',
  'yes',
  'yess',
  'thanks',
  'thank you',
  'thank u',
  'thankyou',
  'tx',
  'ty',
  'thx',
  'tq',
  'tqsm',
  'tysvm',
  'noted',
  'got it',
  'understood',
  'sure',
  'alright',
  'all right',
  'fine',
  'cool',
  'great',
  'awesome',
  'perfect',
  'nice',
  'good',
  'done',
  'ji',
  'ok ji',
  'thanks ji',
  'hanji',
  'haan ji',
  'theek hai',
  'thik hai',
  'accha',
  'achha',
  'shukriya',
  'dhanyawad',
  'dhanyavaad',
  'welcome',
  'no problem',
  'np',
  'bye',
  'bye bye',
  'take care',
  'tc',
  'see you',
  'c u',
  'sounds good',
  'ok thanks',
  'okay thanks',
  'ok thank you',
  'okay thank you',
  'thanks a lot',
  'thank you so much',
  'much appreciated',
]);

const ACTIONABLE_OR_QUESTION_REGEX =
  /[?？]|\b(price|cost|rate|fee|charges|budget|book|booking|appointment|slot|time|when|where|address|location|send|share|call|callback|brochure|pdf|menu|cancel|reschedule|refund|complaint|help|pls|please|need|want|looking|available|avail)\b/i;

/**
 * Determines whether an inbound WhatsApp/IG text is purely a polite closing
 * acknowledgement ("Ok thanks", "Got it", "👍") rather than a message awaiting staff reply.
 */
export function isClosingAcknowledgement(rawText: string): boolean {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return false;

  // Pure emoji reactions (thumbs up, prayer hands, heart, ok hand, check)
  const strippedEmoji = trimmed.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\s]/gu, '');
  if (strippedEmoji.length === 0 && trimmed.length <= 16) {
    return true;
  }

  if (ACTIONABLE_OR_QUESTION_REGEX.test(trimmed)) {
    return false;
  }

  const normalized = trimmed
    .toLowerCase()
    .replace(/[!.,🙏👍👌❤️💙🙌✨😊🙂]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return true;
  if (CLOSING_ACK_EXACT_SET.has(normalized)) return true;

  const words = normalized.split(' ').filter(Boolean);
  if (words.length <= 4) {
    const ackPrefix = /^(ok+|okay|okii+|oki+|yes+|yess+|thanks?|thank\s*you|tq|thx|noted|sure|alright|fine|great|cool|ji|theek\s*hai|thik\s*hai|shukriya|dhanyavaad)$/i;
    const allAck = words.every((w) => ackPrefix.test(w) || /^(sir|maam|madam|bro|dear|team|ji|hai|alot|lot|so|much|for|this|that)$/i.test(w));
    if (allAck && words.some((w) => ackPrefix.test(w))) {
      return true;
    }
  }

  return false;
}

const ANGRY_INBOUND_REGEX =
  /\b(pathetic|worst\s+service|scam|fraud|cheated|cheating|consumer\s+forum|legal\s+notice|lawyer|court|police|complaint|refund\s+(?:my|immediately|asap)|harass|harassment|rude|unprofessional|waste\s+of\s+money|third\s*class|useless|rubbish|horrible|terrible|disgusting)\b/i;

const UNAPPROVED_OUTBOUND_REGEX =
  /\b(guaranteed\s+(?:roi|return|returns|appreciation)|100%\s*(?:assured|guaranteed)|off\s+the\s+record|no\s+gst\s+bill|cash\s+without\s+receipt|free\s+for\s+life|flat\s*(?:40|50|60|70|80|90)%\s*(?:off|discount))\b/i;

const URGENT_ESCALATION_REGEX =
  /\b(urgent|emergency|bleeding|severe\s+pain|immediately|cancel\s+everything|escalation|escalate|speak\s+to\s+manager|manager\s+number)\b/i;

export interface CxSurveillanceResult {
  flagged: boolean;
  reason?: string;
  severity?: 'medium' | 'high' | 'critical';
}

/**
 * Manager CX Surveillance Radar: flags angry/escalated clients or unapproved staff promises.
 */
export function evaluateCxSurveillance(params: {
  text: string;
  direction: 'inbound' | 'outbound';
}): CxSurveillanceResult {
  const text = String(params.text || '').trim();
  if (!text) return { flagged: false };

  if (params.direction === 'outbound') {
    const badPromise = text.match(UNAPPROVED_OUTBOUND_REGEX);
    if (badPromise) {
      return {
        flagged: true,
        severity: 'critical',
        reason: `Unapproved staff promise detected ("${badPromise[0]}")`,
      };
    }
    return { flagged: false };
  }

  const angryMatch = text.match(ANGRY_INBOUND_REGEX);
  if (angryMatch) {
    return {
      flagged: true,
      severity: /consumer\s+forum|legal\s+notice|lawyer|police|fraud|scam/i.test(angryMatch[0])
        ? 'critical'
        : 'high',
      reason: `Negative customer sentiment detected ("${angryMatch[0]}")`,
    };
  }

  const urgentMatch = text.match(URGENT_ESCALATION_REGEX);
  if (urgentMatch) {
    return {
      flagged: true,
      severity: 'high',
      reason: `Urgent escalation requested ("${urgentMatch[0]}")`,
    };
  }

  return { flagged: false };
}

function deterministicRegexExtractFields(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  const t = String(text || '').trim();
  if (!t) return out;

  // Budget extraction (Lakhs / Cr / INR)
  const budgetMatch = t.match(/\b(\d+(?:\.\d+)?\s*(?:-|to)?\s*\d*(?:\.\d+)?\s*(?:cr|crore|crores|lakh|lakhs|lac|lacs|k))\b/i);
  if (budgetMatch) {
    out.budgetRange = budgetMatch[1].replace(/\s+/g, ' ').trim();
  } else {
    const rsMatch = t.match(/(?:rs\.?|inr|₹)\s*([0-9,]{3,10})/i);
    if (rsMatch) out.budgetRange = `₹${rsMatch[1]}`;
  }

  // Configuration / BHK
  const bhkMatch = t.match(/\b([1-6]\s*BHK|studio|villa|penthouse|duplex|plot)\b/i);
  if (bhkMatch) {
    out.configuration = bhkMatch[1].toUpperCase();
  }

  // Email
  const emailMatch = t.match(/\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/);
  if (emailMatch) {
    out.email = emailMatch[1].toLowerCase();
  }

  // Date / Month mention (e.g. "12 Dec", "2026-12-20", "next sunday", "tomorrow")
  const isoDateMatch = t.match(/\b(202[6-9]-\d{2}-\d{2})\b/);
  const textDateMatch = t.match(/\b(\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+202[6-9])?)\b/i);
  if (isoDateMatch) {
    out.targetDate = isoDateMatch[1];
  } else if (textDateMatch) {
    out.targetDate = textDateMatch[1];
  }

  return out;
}

/**
 * Background AI CRM field extractor: populates structured DB fields (Budget, Configuration/BHK,
 * Treatment/Service, Target/Wedding/Visit Date, Preferred Staff, Language) without overwriting human-set keys.
 */
export async function extractAndMergeCrmFields(params: {
  tenant: ITenant | any;
  customer: ICustomer | any;
  text: string;
}): Promise<Record<string, any>> {
  const { tenant, customer, text } = params;
  const cleanText = String(text || '').trim();
  if (!cleanText || cleanText.length < 4) return {};

  try {
    // Zero-token deterministic regex extraction (no LLM calls)
    const extracted: Record<string, any> = deterministicRegexExtractFields(cleanText);

    if (Object.keys(extracted).length === 0) return {};

    const freshCustomer = await Customer.findOne({
      _id: customer._id,
      tenantId: customer.tenantId,
    });
    if (!freshCustomer) return {};

    if (!freshCustomer.customFields) {
      freshCustomer.customFields = new Map<string, any>();
    }

    let changed = false;
    const merged: Record<string, any> = {};

    for (const [key, value] of Object.entries(extracted)) {
      if (!value) continue;
      if (key === 'email') {
        if (!freshCustomer.email) {
          freshCustomer.email = String(value).toLowerCase();
          changed = true;
          merged.email = freshCustomer.email;
        }
        continue;
      }
      const existingVal = freshCustomer.customFields.get(key);
      if (existingVal === undefined || existingVal === null || String(existingVal).trim() === '') {
        freshCustomer.customFields.set(key, value);
        changed = true;
        merged[key] = value;
      }
    }

    if (changed) {
      await freshCustomer.save();
      await broadcastRealtimeEvent(tenant._id.toString(), 'customer:updated', {
        customerId: freshCustomer._id.toString(),
        email: freshCustomer.email,
        customFields: Object.fromEntries(freshCustomer.customFields.entries()),
        extractedFields: merged,
      });
    }

    return merged;
  } catch (err: any) {
    console.warn('[AI Co-Pilot Field Extract Warning]', err.message);
    return {};
  }
}

export interface MagicReplyOption {
  title: string;
  tone: string;
  text: string;
}

/**
 * Generates 3 contextual 1-click AI Co-Pilot reply drafts for human agents in the Inbox composer.
 */
export async function generateMagicReplies(params: {
  tenant: ITenant | any;
  customer: ICustomer | any;
  draftHint?: string;
  mode?: 'deterministic' | 'pipo';
  tenantId?: string;
  userId?: string;
}): Promise<{ suggestions: MagicReplyOption[]; provider: string; model: string; creditsCharged?: number }> {
  const { tenant, customer, draftHint, mode = 'deterministic' } = params;
  const tenantId = params.tenantId || tenant._id.toString();

  const recentMessages = await Message.find({
    tenantId,
    customerId: customer._id,
    isDeleted: { $ne: true },
    isInternalNote: { $ne: true },
  })
    .sort({ createdAt: -1 })
    .limit(10)
    .select('direction senderType senderName content createdAt')
    .lean();

  const lastInbound = recentMessages.find((m: any) => m.direction === 'inbound')?.content || '';
  const cfObj =
    customer.customFields instanceof Map
      ? Object.fromEntries(customer.customFields.entries())
      : customer.customFields && typeof customer.customFields === 'object'
      ? customer.customFields
      : {};

  const firstName = String(customer.name || 'there').trim().split(' ')[0] || 'there';
  const vertical = String(tenant.vertical || 'business').toLowerCase();
  const bizName = tenant.name || 'our team';
  const topicHint = String(
    draftHint || cfObj.interestedProject || cfObj.preferredService || cfObj.configuration || ''
  ).trim();
  const topicSuffix = topicHint ? ` for ${topicHint}` : '';

  const buildDeterministicDrafts = (): MagicReplyOption[] => {
    const isPricingQuery = /\b(price|cost|rate|fee|charges|budget|quote)\b/i.test(lastInbound);
    const isScheduleQuery = /\b(slot|book|booking|appointment|visit|time|when|tomorrow|today)\b/i.test(lastInbound);

    if (vertical.includes('salon')) {
      return [
        {
          title: isScheduleQuery ? 'Confirm Slot' : 'Book Appointment',
          tone: 'Warm Concierge',
          text: `Hi ${firstName}, we'd be delighted to book you in at ${bizName}${topicSuffix}! What day and time works best for your visit?`,
        },
        {
          title: isPricingQuery ? 'Pricing & Menu' : 'Share Menu & Pricing',
          tone: 'Helpful',
          text: `Hi ${firstName}, I can share our curated treatment options and pricing${topicSuffix} right away. Which service would you like details on?`,
        },
        {
          title: 'Quick Callback',
          tone: 'Direct',
          text: `Hi ${firstName}, would you like our front desk coordinator to give you a quick 2-minute call to lock in your preferred stylist?`,
        },
      ];
    }

    if (vertical.includes('clinic') || vertical.includes('dental')) {
      return [
        {
          title: 'Consultation Slot',
          tone: 'Clinical Warmth',
          text: `Hello ${firstName}, thank you for reaching out to ${bizName}${topicSuffix}. Would you prefer a morning or evening consultation slot with our doctor?`,
        },
        {
          title: 'Prepare Assessment',
          tone: 'Reassuring',
          text: `Hello ${firstName}, please feel free to share any symptoms or prior reports here so our doctor can guide you clearly ahead of your visit.`,
        },
        {
          title: 'Clinic Callback',
          tone: 'Direct',
          text: `Hello ${firstName}, our care coordinator can call you shortly to confirm availability and answer any questions—shall we ring you now?`,
        },
      ];
    }

    return [
      {
        title: isScheduleQuery ? 'Confirm Visit' : 'Next Step / Visit',
        tone: 'Consultative',
        text: `Hi ${firstName}, thanks for connecting with ${bizName}${topicSuffix}! Would you like me to share full details and schedule a quick walkthrough for you?`,
      },
      {
        title: isPricingQuery ? 'Share Pricing' : 'Clarify Requirement',
        tone: 'Helpful',
        text: `Hi ${firstName}, could you share your preferred timeline and budget range${topicSuffix} so I can send the best tailored options right away?`,
      },
      {
        title: 'Quick Call',
        tone: 'Direct',
        text: `Hi ${firstName}, I'm available for a brief 5-minute call if you'd like to walk through everything directly—what time suits you?`,
      },
    ];
  };

  const customPresets: MagicReplyOption[] = Array.isArray(tenant?.settings?.quickReplyPresets)
    ? tenant.settings.quickReplyPresets
        .filter((q: any) => q && q.title && q.text)
        .map((q: any) => ({
          title: String(q.title).slice(0, 40),
          tone: String(q.tone || 'Custom').slice(0, 28),
          text: String(q.text)
            .replace(/\{firstName\}|\{\{firstName\}\}/gi, firstName)
            .replace(/\{name\}|\{\{name\}\}/gi, String(customer.name || firstName))
            .replace(/\{business\}|\{\{business\}\}/gi, bizName),
        }))
    : [];

  if (mode === 'pipo') {
    const execCfg = resolveTenantAiExecutionConfig(tenant?.aiConfig);
    const isByok = execCfg.keySource === 'byok';
    const hasLlmKey =
      isByok ||
      Boolean(isGeminiConfigured() || process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY);
    if (hasLlmKey) {
      try {
        let hasSufficientCredits = isByok;
        if (!isByok) {
          const freshTenant = await ensureTenantCreditWalletsInitialized(tenant._id);
          const w1Avail =
            Math.max(0, Number(freshTenant.pipoCredits?.monthlyRemaining || 0)) +
            Math.max(0, Number(freshTenant.pipoCredits?.topUpBalance || 0));
          hasSufficientCredits = w1Avail >= PIPO_CREDIT_COSTS.STRICT_DB_QA_OR_ADVICE;
        }

        if (hasSufficientCredits) {
          const threadText = [...recentMessages]
            .reverse()
            .map((m: any) => `${m.direction === 'inbound' ? customer.name || 'Customer' : m.senderName || 'Agent'}: ${String(m.content || '').slice(0, 260)}`)
            .join('\n');
          const kbSnippet = String(tenant?.aiConfig?.knowledgeBaseText || '').trim().slice(0, 1500);

          const expectedCredits = isByok ? 0 : PIPO_CREDIT_COSTS.STRICT_DB_QA_OR_ADVICE;
          const aiRes = await runGeminiJson<{ suggestions: MagicReplyOption[] }>({
            systemInstruction:
              'You draft 3 short, polite WhatsApp agent reply options for a CRM inbox. Return strictly JSON: {"suggestions":[{"title":"2-4 word label","tone":"1-2 word tone","text":"ready-to-send reply"}]}. Never invent prices or promises not supported by the knowledge base or thread.',
            userPrompt: `Business: ${bizName} (${vertical})\nCustomer: ${customer.name || firstName} (Stage: ${customer.leadStage || 'new_lead'})\n${draftHint ? `Agent Draft Hint: ${draftHint}\n` : ''}${kbSnippet ? `Knowledge Base Snippet:\n${kbSnippet}\n` : ''}Recent Thread:\n${threadText || '(No prior messages)'}`,
            temperature: 0.2,
            maxOutputTokens: 500,
            fallbackFn: () => ({ suggestions: buildDeterministicDrafts() }),
            aiOverride: {
              keySource: execCfg.keySource,
              provider: execCfg.provider,
              model: execCfg.model,
              customApiKey: execCfg.apiKey,
              customEndpoint: execCfg.customEndpoint,
            },
            usageTracking: {
              tenantId,
              mode: 'suggest_reply',
              customerId: customer._id?.toString(),
              creditsCharged: expectedCredits,
            },
          });

          const aiDrafts = Array.isArray(aiRes.data?.suggestions)
            ? aiRes.data.suggestions
                .filter((s) => s && typeof s.text === 'string' && s.text.trim())
                .slice(0, 3)
                .map((s) => ({
                  title: String(s.title || 'Suggested Reply').slice(0, 40),
                  tone: String(s.tone || 'Pipo AI').slice(0, 28),
                  text: String(s.text).trim(),
                }))
            : [];

          if (aiRes.provider !== 'fallback' && aiDrafts.length > 0) {
            let creditsCharged = 0;
            if (!isByok) {
              try {
                await debitPipoCredits({
                  tenantId: tenant._id,
                  credits: PIPO_CREDIT_COSTS.STRICT_DB_QA_OR_ADVICE,
                  category: 'pipo_qa',
                  performedBy: params.userId,
                  description: `Pipo 1-click reply suggestions for ${customer.phone || customer.name}`,
                });
                creditsCharged = PIPO_CREDIT_COSTS.STRICT_DB_QA_OR_ADVICE;
              } catch {
                // Non-fatal if wallet debit conflicts
              }
            }
            return {
              suggestions: [...customPresets, ...aiDrafts],
              provider: aiRes.provider,
              model: aiRes.model,
              creditsCharged,
            };
          }
        }
      } catch (err: any) {
        console.warn('[AI Co-Pilot] Pipo suggest-reply fallback to deterministic:', err.message);
      }
    }
  }

  return {
    suggestions: [...customPresets, ...buildDeterministicDrafts()],
    provider: 'deterministic',
    model: 'zero-token-templates',
    creditsCharged: 0,
  };
}

export type PolishTone = 'professional' | 'friendly' | 'concise' | 'fix_grammar';

export interface ChatAiSummaryResult {
  overview: string;
  keyTopics: string[];
  sentiment: 'positive' | 'neutral' | 'negative' | 'urgent';
  nextActions: string[];
  creditsUsed: number;
  messageCount: number;
  customerId: string;
  provider: string;
  model: string;
  generatedAt: string;
}

export interface PolishDraftResult {
  polishedDraft: string;
  tone: PolishTone;
  creditsUsed: number;
  provider: string;
  model: string;
}

/**
 * Pipo-credit-gated on-demand 1:1 conversation summary (costs 1 pipoCredits).
 */
export async function generateChatAiSummary(params: {
  tenantId: string;
  userId?: string;
  customerId: string;
}): Promise<ChatAiSummaryResult> {
  const { tenantId, userId, customerId } = params;
  if (!mongoose.Types.ObjectId.isValid(tenantId) || !mongoose.Types.ObjectId.isValid(customerId)) {
    throw Object.assign(new Error('Valid tenantId and customerId are required.'), { status: 400 });
  }

  const [tenant, customer] = await Promise.all([
    Tenant.findById(tenantId).lean(),
    Customer.findOne({ _id: customerId, tenantId, isDeleted: { $ne: true } }).lean(),
  ]);
  if (!tenant) throw Object.assign(new Error('Tenant not found.'), { status: 404 });
  if (!customer) throw Object.assign(new Error('Customer not found.'), { status: 404 });

  const execCfg = resolveTenantAiExecutionConfig(tenant.aiConfig);
  const isByok = execCfg.keySource === 'byok';
  const creditCost = isByok ? 0 : PIPO_CREDIT_COSTS.STRICT_DB_QA_OR_ADVICE;

  if (!isByok) {
    const freshTenant = await ensureTenantCreditWalletsInitialized(tenant._id);
    const w1Avail =
      Math.max(0, Number(freshTenant.pipoCredits?.monthlyRemaining || 0)) +
      Math.max(0, Number(freshTenant.pipoCredits?.topUpBalance || 0));
    if (w1Avail < creditCost) {
      throw new CreditExhaustedError(
        'PIPO_CREDITS_EXHAUSTED',
        creditCost,
        w1Avail,
        `Insufficient Pipo AI Credits (Wallet 1). Required ${creditCost} Cr, available ${w1Avail} Cr.`
      );
    }
  }

  const recentDesc = await Message.find({
    tenantId: tenant._id,
    customerId: customer._id,
    isDeleted: { $ne: true },
  })
    .sort({ createdAt: -1 })
    .limit(30)
    .select('direction senderType senderName content transcription isInternalNote messageType createdAt')
    .lean();

  const messages = [...recentDesc].reverse();

  if (!isByok) {
    await debitPipoCredits({
      tenantId: tenant._id,
      credits: creditCost,
      category: 'pipo_qa',
      performedBy: userId && mongoose.Types.ObjectId.isValid(userId) ? userId : undefined,
      description: `Pipo AI chat summary for ${customer.name || customer.phone}`,
    });
  }

  const buildFallbackSummary = () => {
    if (messages.length === 0) {
      return {
        overview: `No messages recorded yet with ${customer.name || customer.phone} (stage: ${customer.leadStage || 'new_lead'}).`,
        keyTopics: ['Initial Outreach'],
        sentiment: 'neutral' as const,
        nextActions: ['Send an introductory greeting or approved WhatsApp template to start the conversation.'],
      };
    }

    const inboundMsgs = messages.filter((m: any) => m.direction === 'inbound' && !m.isInternalNote);
    const outboundMsgs = messages.filter((m: any) => m.direction === 'outbound' && !m.isInternalNote);
    const latestInbound = inboundMsgs[inboundMsgs.length - 1];
    const latestText = String(latestInbound?.transcription || latestInbound?.content || '').trim();

    let sentiment: 'positive' | 'neutral' | 'negative' | 'urgent' = 'neutral';
    for (const m of inboundMsgs) {
      const evalRes = evaluateCxSurveillance({
        text: String(m.transcription || m.content || ''),
        direction: 'inbound',
      });
      if (evalRes.flagged) {
        sentiment = evalRes.severity === 'critical' ? 'urgent' : 'negative';
        break;
      }
    }
    if (
      sentiment === 'neutral' &&
      inboundMsgs.some((m: any) => /\b(thank|thanks|great|love|confirmed|awesome|yes|perfect|book)\b/i.test(String(m.content || '')))
    ) {
      sentiment = 'positive';
    }

    const topicsSet = new Set<string>();
    const combinedText = messages.map((m: any) => String(m.transcription || m.content || '')).join(' ');
    if (/\b(price|cost|fee|charges|quote|budget|discount|payment|pay|invoice)\b/i.test(combinedText)) {
      topicsSet.add('Pricing & Payment');
    }
    if (/\b(book|booking|appointment|slot|schedule|visit|reschedule|cancel)\b/i.test(combinedText)) {
      topicsSet.add('Appointment / Visit Scheduling');
    }
    if (/\b(location|address|directions|map|branch|parking)\b/i.test(combinedText)) {
      topicsSet.add('Location & Directions');
    }
    if (/\b(refund|complaint|issue|problem|delay|help|urgent)\b/i.test(combinedText)) {
      topicsSet.add('Support & Escalation');
    }
    if (Array.isArray(customer.tags)) {
      for (const t of customer.tags.slice(0, 2)) {
        if (t) topicsSet.add(String(t));
      }
    }
    if (topicsSet.size === 0) {
      topicsSet.add('General Inquiry');
    }

    const nextActions: string[] = [];
    if (customer.needsReply || (latestInbound && messages[messages.length - 1]?.direction === 'inbound')) {
      nextActions.push(
        latestText
          ? `Reply to customer's latest message: "${latestText.slice(0, 80)}"`
          : 'Follow up on the latest inbound customer message.'
      );
    }
    if (sentiment === 'negative' || sentiment === 'urgent') {
      nextActions.push('Prioritize manager review or direct callback to resolve customer concern.');
    }
    if (nextActions.length === 0) {
      nextActions.push(`Continue follow-up for lead stage "${customer.leadStage || 'new_lead'}".`);
    }

    const overview = `${messages.length} message(s) (${inboundMsgs.length} inbound, ${outboundMsgs.length} outbound) with ${
      customer.name || customer.phone
    } (stage: ${customer.leadStage || 'new_lead'}, status: ${customer.chatStatus || 'open'}).${
      latestText ? ` Latest inbound: "${latestText.slice(0, 120)}".` : ''
    }`;

    return {
      overview,
      keyTopics: Array.from(topicsSet).slice(0, 5),
      sentiment,
      nextActions: nextActions.slice(0, 4),
    };
  };

  const transcript = messages
    .map((m: any) => {
      const label = m.isInternalNote
        ? `[Internal Note · ${m.senderName || 'Staff'}]`
        : m.direction === 'inbound'
        ? customer.name || 'Customer'
        : m.senderName || 'Agent';
      const body = String(m.transcription || m.content || '').slice(0, 300);
      return `${label}: ${body}`;
    })
    .join('\n');

  const aiRes = await runGeminiJson<{
    overview: string;
    keyTopics: string[];
    sentiment: 'positive' | 'neutral' | 'negative' | 'urgent';
    nextActions: string[];
  }>({
    systemInstruction:
      'Summarize this CRM customer WhatsApp conversation concisely. Return strictly JSON with keys: overview (1-3 crisp sentences), keyTopics (array of up to 5 short strings), sentiment ("positive" | "neutral" | "negative" | "urgent"), nextActions (array of up to 4 clear agent actions). Never invent facts not present in the messages.',
    userPrompt: `Business: ${tenant.name} (${tenant.vertical || 'general'})\nCustomer: ${customer.name || customer.phone} | Stage: ${
      customer.leadStage || 'new_lead'
    } | Status: ${customer.chatStatus || 'open'}\nMessages (${messages.length}):\n${
      transcript || '(No messages yet)'
    }`,
    temperature: 0.1,
    maxOutputTokens: 600,
    fallbackFn: buildFallbackSummary,
    aiOverride: {
      keySource: execCfg.keySource,
      provider: execCfg.provider,
      model: execCfg.model,
      customApiKey: execCfg.apiKey,
      customEndpoint: execCfg.customEndpoint,
    },
    usageTracking: {
      tenantId: tenant._id.toString(),
      mode: 'summary',
      customerId: customer._id.toString(),
      creditsCharged: creditCost,
    },
  });

  const fallback = buildFallbackSummary();
  const rawSentiment = String(aiRes.data?.sentiment || fallback.sentiment).toLowerCase();
  const sentiment: ChatAiSummaryResult['sentiment'] = ['positive', 'neutral', 'negative', 'urgent'].includes(
    rawSentiment
  )
    ? (rawSentiment as ChatAiSummaryResult['sentiment'])
    : fallback.sentiment;

  return {
    overview: String(aiRes.data?.overview || fallback.overview).trim(),
    keyTopics: Array.isArray(aiRes.data?.keyTopics)
      ? aiRes.data.keyTopics.map(String).filter(Boolean).slice(0, 5)
      : fallback.keyTopics,
    sentiment,
    nextActions: Array.isArray(aiRes.data?.nextActions)
      ? aiRes.data.nextActions.map(String).filter(Boolean).slice(0, 4)
      : fallback.nextActions,
    creditsUsed: creditCost,
    messageCount: messages.length,
    customerId: customer._id.toString(),
    provider: aiRes.provider,
    model: aiRes.model,
    generatedAt: new Date().toISOString(),
  };
}

const VALID_POLISH_TONES: PolishTone[] = ['professional', 'friendly', 'concise', 'fix_grammar'];

/**
 * Pipo-credit-gated on-demand agent draft polishing helper (costs 1 pipoCredits).
 * Strictly explicit / manual-trigger only — never invoked automatically.
 */
export async function polishAgentDraft(params: {
  tenantId: string;
  userId?: string;
  customerId?: string;
  draft: string;
  tone?: PolishTone | string;
}): Promise<PolishDraftResult> {
  const { tenantId, userId, customerId, draft, tone } = params;
  const cleanDraft = String(draft || '').trim();
  if (!cleanDraft) {
    throw Object.assign(new Error('Draft text is required.'), { status: 400 });
  }
  if (!mongoose.Types.ObjectId.isValid(tenantId)) {
    throw Object.assign(new Error('Valid tenantId is required.'), { status: 400 });
  }

  const normalizedTone: PolishTone = VALID_POLISH_TONES.includes(tone as PolishTone)
    ? (tone as PolishTone)
    : 'professional';

  const [tenant, customer] = await Promise.all([
    Tenant.findById(tenantId).lean(),
    customerId && mongoose.Types.ObjectId.isValid(customerId)
      ? Customer.findOne({ _id: customerId, tenantId, isDeleted: { $ne: true } })
          .select('name phone leadStage')
          .lean()
      : Promise.resolve(null),
  ]);
  if (!tenant) throw Object.assign(new Error('Tenant not found.'), { status: 404 });

  const execCfg = resolveTenantAiExecutionConfig(tenant.aiConfig);
  const isByok = execCfg.keySource === 'byok';
  const creditCost = isByok ? 0 : PIPO_CREDIT_COSTS.STRICT_DB_QA_OR_ADVICE;

  if (!isByok) {
    const freshTenant = await ensureTenantCreditWalletsInitialized(tenant._id);
    const w1Avail =
      Math.max(0, Number(freshTenant.pipoCredits?.monthlyRemaining || 0)) +
      Math.max(0, Number(freshTenant.pipoCredits?.topUpBalance || 0));
    if (w1Avail < creditCost) {
      throw new CreditExhaustedError(
        'PIPO_CREDITS_EXHAUSTED',
        creditCost,
        w1Avail,
        `Insufficient Pipo AI Credits (Wallet 1). Required ${creditCost} Cr, available ${w1Avail} Cr.`
      );
    }

    await debitPipoCredits({
      tenantId: tenant._id,
      credits: creditCost,
      category: 'pipo_qa',
      performedBy: userId && mongoose.Types.ObjectId.isValid(userId) ? userId : undefined,
      description: `Pipo AI draft polish (${normalizedTone})`,
    });
  }

  const buildFallbackPolish = (): { polishedDraft: string } => {
    let text = cleanDraft.replace(/\s+/g, ' ').trim();
    text = text.replace(/\bi\b/g, 'I');
    text = text.replace(/(^|[.!?]\s+)([a-z])/g, (_m, p1, p2) => `${p1}${p2.toUpperCase()}`);

    if (normalizedTone === 'professional') {
      text = text
        .replace(/\bpls\b|\bplz\b/gi, 'please')
        .replace(/\bthx\b|\btq\b/gi, 'thank you')
        .replace(/\bu\b/gi, 'you')
        .replace(/\bur\b/gi, 'your')
        .replace(/^hi\b/i, 'Hello');
      if (!/[.!?]$/.test(text)) text = `${text}.`;
    } else if (normalizedTone === 'friendly') {
      text = text
        .replace(/\bpls\b|\bplz\b/gi, 'please')
        .replace(/\bu\b/gi, 'you')
        .replace(/\bur\b/gi, 'your');
      if (!/^(hi|hello|hey|dear)\b/i.test(text) && customer?.name) {
        const firstName = String(customer.name).trim().split(' ')[0];
        text = `Hi ${firstName}, ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
      }
      if (!/[.!?]$/.test(text)) text = `${text}!`;
    } else if (normalizedTone === 'concise') {
      text = text
        .replace(/\b(just wanted to let you know that|please be informed that|kindly note that)\s+/gi, '')
        .replace(/\bat your earliest convenience\b/gi, 'soon')
        .replace(/\s+/g, ' ')
        .trim();
      text = text.charAt(0).toUpperCase() + text.slice(1);
      if (!/[.!?]$/.test(text)) text = `${text}.`;
    } else {
      // fix_grammar
      if (!/[.!?]$/.test(text)) text = `${text}.`;
    }

    return { polishedDraft: text };
  };

  const toneInstructions: Record<PolishTone, string> = {
    professional: 'Rewrite in a warm, polished, professional business tone suitable for WhatsApp.',
    friendly: 'Rewrite in an approachable, friendly, helpful tone while keeping it natural for WhatsApp.',
    concise: 'Make the message crisp, clear, and concise without losing any essential details.',
    fix_grammar: 'Fix spelling, grammar, capitalization, and punctuation while preserving the exact wording and tone.',
  };

  const aiRes = await runGeminiJson<{ polishedDraft: string }>({
    systemInstruction: `You polish an agent's WhatsApp message draft. ${toneInstructions[normalizedTone]} Preserve all prices, dates, times, links, and facts verbatim. Return strictly JSON: {"polishedDraft":"..."}.`,
    userPrompt: `Business: ${tenant.name}\n${
      customer ? `Recipient: ${customer.name || customer.phone}\n` : ''
    }Original Draft:\n${cleanDraft}`,
    temperature: 0.2,
    maxOutputTokens: 450,
    fallbackFn: buildFallbackPolish,
    aiOverride: {
      keySource: execCfg.keySource,
      provider: execCfg.provider,
      model: execCfg.model,
      customApiKey: execCfg.apiKey,
      customEndpoint: execCfg.customEndpoint,
    },
    usageTracking: {
      tenantId: tenant._id.toString(),
      mode: 'polish',
      customerId: customer?._id?.toString(),
      creditsCharged: creditCost,
    },
  });

  const fallback = buildFallbackPolish();
  return {
    polishedDraft: String(aiRes.data?.polishedDraft || fallback.polishedDraft).trim() || fallback.polishedDraft,
    tone: normalizedTone,
    creditsUsed: creditCost,
    provider: aiRes.provider,
    model: aiRes.model,
  };
}
