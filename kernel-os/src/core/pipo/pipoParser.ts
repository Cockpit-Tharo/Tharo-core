import { runGeminiJson } from '../ai/geminiService';
import { PipoParsedCommand } from './pipoTypes';

export const PIPO_SYSTEM_PROMPT = `
You are Pipo AI, the unified strict-precision copilot for Tharo OS CRM (Developer OS, Channel Partner/Broker OS, Salon OS, Clinic OS).
Convert user text or Indian English / Hindi / Hinglish voice commands into structured JSON intents.

Rules:
1. Normalize Indian phone numbers (e.g., "98765 43210" -> "+919876543210").
2. Parse dates relative to current IST time (Asia/Kolkata).
3. Classify intent strictly into one action:
   - "REJECT_OFF_TOPIC": General ChatGPT trivia, programming code, recipes, politics, jokes, homework unrelated to CRM/clinic/salon/real-estate operations.
   - "QUERY_WORKSPACE": Read-only analytics/database questions ("how many leads", "SLA breaches today", "today's revenue", "appointments today", "low stock", "pending commissions").
   - "BUSINESS_ADVICE": Strategic prioritization, property/service matching, objection handling, or reply drafting ("who should I call first", "why are deals stuck", "match property for 5 Cr buyer", "draft reply for discount objection").
   - "STAGE_WHATSAPP" / "DISPATCH_BROADCAST": Explicit user request to send a template/broadcast. NEVER invent or assume a templateName unless user gives one; pass their exact requested template slug/name in entities.templateName. Always set requiresConfirmation: true.
   - "CREATE_LEAD", "HOLD_SLOT", "UPDATE_STATUS", "MOVE_STAGE", "ASSIGN_ADVISOR", "SCHEDULE_SITE_VISIT", "LOG_CALL_NOTE", "ADD_NOTE": CRM mutations (requiresConfirmation: false).
4. Map vertical terms accurately:
   - Clinic/Dental: doctor, root canal, teeth, consultation, patient, prescription
   - Developer/Broker OS: 2BHK, 3BHK, budget, site visit, tower, project, broker, token, advisor, SLA
   - Salon: stylist, haircut, manicure, pedicure, hair spa, keratin, balayage, facial, chair, client, VIP, check in, in chair, completed
5. For "salon", populate entities.verticalFields with keys like "stylistName", "serviceName", "chairNumber", "segment".

Output ONLY valid JSON:
{
  "action": "CREATE_LEAD" | "HOLD_SLOT" | "UPDATE_STATUS" | "MOVE_STAGE" | "ASSIGN_ADVISOR" | "SCHEDULE_SITE_VISIT" | "LOG_CALL_NOTE" | "ADD_NOTE" | "STAGE_WHATSAPP" | "DISPATCH_BROADCAST" | "QUERY_WORKSPACE" | "BUSINESS_ADVICE" | "REJECT_OFF_TOPIC",
  "confidence": 0.95,
  "summaryText": "Brief one-line summary",
  "entities": {
    "customerName": "...",
    "phone": "+91...",
    "scheduledAt": "ISO date string",
    "status": "...",
    "stage": "...",
    "projectName": "...",
    "advisorName": "...",
    "queryTopic": "sla_breaches | hot_leads | revenue | appointments | inventory | pipeline | help",
    "verticalFields": {},
    "notes": "...",
    "messageText": "...",
    "templateName": "...",
    "targetSegment": "..."
  },
  "requiresConfirmation": boolean
}
`;

const OFF_TOPIC_REGEX = /\b(write\s+(?:a\s+)?(?:python|javascript|react|java|c\+\+|html|sql)\b|leetcode|sort\s+array|tell\s+(?:me\s+)?a\s+joke|poem\b|essay\s+on|cricket\s+score|recipe\s+for|weather\s+in\s+(?:london|tokyo|paris)|bitcoin\s+price)\b/i;
const ADVICE_REGEX = /\b(who\s+should\s+i\s+call|what\s+should\s+i\s+do|why\s+are\s+deals\s+stuck|advise|advice|prioritize|recommend|match\s+(?:a\s+)?(?:property|unit|project|service)|draft\s+(?:a\s+)?reply|objection|handle\s+discount)\b/i;
const QUERY_REGEX = /\b(how\s+many|sla\s+breach|breached|pipeline|today'?s?\s+(?:revenue|collection|appointments|visits|bookings)|low[\s-]stock|overdue|list\s+(?:hot|new|pending|active)|show\s+(?:me\s+)?(?:today|hot|sla|pipeline|revenue|appointments|visits|inventory|leads)|pending\s+commission)\b/i;

function isOffTopicPrompt(transcript: string): boolean {
  return OFF_TOPIC_REGEX.test(transcript);
}

/**
 * Parses raw text or voice transcript into structured Pipo command.
 * Primary: Gemini 3.1 Flash-Lite (temperature: 0.0, thinkingBudget: 0).
 * Secondary/Offline: Deterministic rule-based parser.
 */
export async function parsePipoVoiceIntent(
  rawTranscript: string,
  vertical: string = 'clinic',
  _mode: 'auto' | 'command' | 'qa' = 'auto',
  tenantId?: string
): Promise<PipoParsedCommand> {
  if (isOffTopicPrompt(rawTranscript)) {
    return {
      action: 'REJECT_OFF_TOPIC',
      confidence: 0.99,
      summaryText: 'Pipo AI is configured exclusively for your Tharo OS business, CRM leads, bookings, inventory, and WhatsApp operations.',
      rawTranscript,
      entities: {},
      requiresConfirmation: false
    };
  }

  const systemInstruction = `${PIPO_SYSTEM_PROMPT}\nCurrent tenant vertical: ${vertical}.\nCurrent IST Time: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`;

  const { data } = await runGeminiJson<Partial<PipoParsedCommand>>({
    systemInstruction,
    userPrompt: rawTranscript,
    temperature: 0.0,
    maxOutputTokens: 450,
    fallbackFn: () => fallbackRuleBasedParser(rawTranscript, vertical),
    ...(tenantId ? { usageTracking: { tenantId, mode: 'pipo_copilot' as const } } : {})
  });

  if (data && data.action && data.summaryText) {
    return {
      action: data.action,
      confidence: typeof data.confidence === 'number' ? data.confidence : 0.9,
      summaryText: data.summaryText,
      rawTranscript,
      entities: data.entities || {},
      requiresConfirmation: Boolean(data.requiresConfirmation)
    };
  }

  return fallbackRuleBasedParser(rawTranscript, vertical);
}

function extractIndianPhone(transcript: string): string | undefined {
  const match = transcript.match(/(?:\+91[\s-]?)?([6-9]\d{4}[\s-]?\d{5})/);
  if (!match) return undefined;
  return `+91${match[1].replace(/[\s-]/g, '')}`;
}

function parseRelativeScheduledAt(transcript: string): Date {
  const lower = transcript.toLowerCase();
  const target = new Date();
  if (!lower.includes('today')) {
    target.setDate(target.getDate() + 1);
  }

  let hours = 16;
  let minutes = 0;

  const timeWithMeridiem = lower.match(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i);
  const time24 = lower.match(/\b(?:at\s+)([01]?\d|2[0-3]):([0-5]\d)\b/i);
  if (timeWithMeridiem) {
    let h = parseInt(timeWithMeridiem[1], 10);
    const m = timeWithMeridiem[2] ? parseInt(timeWithMeridiem[2], 10) : 0;
    const mer = timeWithMeridiem[3].toLowerCase();
    if (mer === 'pm' && h < 12) h += 12;
    if (mer === 'am' && h === 12) h = 0;
    hours = h;
    minutes = m;
  } else if (time24) {
    hours = parseInt(time24[1], 10);
    minutes = parseInt(time24[2], 10);
  }

  target.setHours(hours, minutes, 0, 0);
  return target;
}

const SALON_SERVICE_KEYWORDS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /french\s*balayage|balayage|gloss\s*toner/i, label: 'French Balayage & Gloss Toner' },
  { pattern: /keratin.*spa|keratin\s*hair\s*spa/i, label: 'Keratin Hair Spa' },
  { pattern: /keratin|botox\s*hair|silk\s*press/i, label: 'Keratin Infusion Smoothing' },
  { pattern: /hair\s*spa|moroccan/i, label: 'Moroccan Oil Hydrating Hair Spa' },
  { pattern: /hydra[\s-]?facial|hydra[\s-]?oxygen|facial|glow\s*peel/i, label: 'Hydra-Oxygen Glow Facial' },
  { pattern: /russian\s*manicure|gel\s*polish|manicure/i, label: 'Gel Polish & Russian Manicure' },
  { pattern: /pedicure|reflexology/i, label: 'Aroma Spa Pedicure & Reflexology' },
  { pattern: /beard|grooming|charcoal\s*steam/i, label: 'Beard Sculpt & Charcoal Steam' },
  { pattern: /bridal|makeup/i, label: 'Bridal HD Airbrush Makeup & Royal Hairdo' },
  { pattern: /haircut|layer\s*cut|blow\s*dry|trim|cut/i, label: 'Precision Layer Cut & Blow Dry' }
];

function cleanEntityName(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw
    .replace(/\b(today|tomorrow|at\s+\d.*|with\s+.*|for\s+.*|\+91.*|\d{10}.*)$/i, '')
    .replace(/[,.;:!?]+$/g, '')
    .trim();
  return cleaned.length >= 2 ? cleaned : undefined;
}

function extractRequestedTemplateName(transcript: string): string | undefined {
  const quoted = transcript.match(/template\s+["']?([a-z0-9_.-]+)["']?/i);
  if (quoted?.[1]) return quoted[1];
  const sendTpl = transcript.match(/(?:send|broadcast)\s+([a-z0-9_]+_[a-z0-9_]+)/i);
  if (sendTpl?.[1]) return sendTpl[1];
  return undefined;
}

/**
 * Deterministic rule-based parser for offline / local testing.
 */
function fallbackRuleBasedParser(transcript: string, vertical: string): PipoParsedCommand {
  const lower = transcript.toLowerCase();

  if (isOffTopicPrompt(transcript)) {
    return {
      action: 'REJECT_OFF_TOPIC',
      confidence: 0.99,
      summaryText: 'Pipo AI is scoped strictly to your CRM workspace operations and customer workflows.',
      rawTranscript: transcript,
      entities: {},
      requiresConfirmation: false
    };
  }

  // Advisory queries (compact diagnostic snapshot + temp 0.2)
  if (ADVICE_REGEX.test(transcript)) {
    return {
      action: 'BUSINESS_ADVICE',
      confidence: 0.92,
      summaryText: 'Prepared prioritized workspace recommendations.',
      rawTranscript: transcript,
      entities: { notes: transcript },
      requiresConfirmation: false
    };
  }

  // Workspace DB Q&A (strict <= 25 row lookup)
  if (QUERY_REGEX.test(transcript)) {
    let queryTopic = 'pipeline';
    if (/sla|breach|overdue/i.test(lower)) queryTopic = 'sla_breaches';
    else if (/revenue|collection/i.test(lower)) queryTopic = 'revenue';
    else if (/stock|inventory|product/i.test(lower)) queryTopic = 'inventory';
    else if (/appointment|visit|booking|slot/i.test(lower)) queryTopic = 'appointments';
    else if (/hot/i.test(lower)) queryTopic = 'hot_leads';

    return {
      action: 'QUERY_WORKSPACE',
      confidence: 0.93,
      summaryText: `Queried workspace ${queryTopic.replace('_', ' ')} metrics`,
      rawTranscript: transcript,
      entities: { queryTopic },
      requiresConfirmation: false
    };
  }

  // WhatsApp / Broadcast staging (MUST be verified against MetaTemplate APPROVED in executor!)
  if (lower.includes('broadcast') || lower.includes('template') || lower.includes('send to all') || lower.includes('campaign') || lower.includes('recall') || /\bsend\s+whatsapp\b/i.test(lower)) {
    const requestedTpl = extractRequestedTemplateName(transcript);
    return {
      action: lower.includes('broadcast') || lower.includes('all') ? 'DISPATCH_BROADCAST' : 'STAGE_WHATSAPP',
      confidence: 0.92,
      summaryText: requestedTpl
        ? `Validate and stage WhatsApp template "${requestedTpl}"`
        : 'Validate WhatsApp template before dispatch',
      rawTranscript: transcript,
      entities: {
        templateName: requestedTpl,
        targetSegment: lower.includes('vip') ? 'VIP' : lower.includes('hot') ? 'Hot' : 'all_active'
      },
      requiresConfirmation: true
    };
  }

  if (vertical === 'salon') {
    const phone = extractIndianPhone(transcript);
    const scheduledAt = parseRelativeScheduledAt(transcript);
    const matchedService = SALON_SERVICE_KEYWORDS.find((s) => s.pattern.test(transcript))?.label;
    const stylistMatch = transcript.match(/\bwith\s+([A-Za-z]+(?:\s+[A-Za-z]\.?)?)/i);
    const stylistName = cleanEntityName(stylistMatch?.[1]);

    if (/check\s*in|checked\s*in|in\s*chair|on\s*chair|completed|cancel\s*(?:booking|appointment)|no[\s-]show/i.test(lower)) {
      let status = 'checked_in';
      if (lower.includes('in chair') || lower.includes('on chair')) status = 'in_chair';
      else if (lower.includes('complete')) status = 'completed';
      else if (lower.includes('cancel')) status = 'cancelled';
      else if (lower.includes('no show') || lower.includes('no-show')) status = 'no_show';

      const clientMatch = transcript.match(/(?:for|client|mark)\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)/i);
      const customerName = cleanEntityName(clientMatch?.[1]);
      return {
        action: 'UPDATE_STATUS',
        confidence: 0.91,
        summaryText: `Updated appointment status to ${status.replace('_', ' ')}${customerName ? ` for ${customerName}` : ''}`,
        rawTranscript: transcript,
        entities: { customerName, status, verticalFields: { status } },
        requiresConfirmation: false
      };
    }

    if (/(?:add|new|create)\s+(?:client|vip|lead|contact)/i.test(lower)) {
      const nameMatch = transcript.match(/(?:client|vip|lead|contact)\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)/i);
      const customerName = cleanEntityName(nameMatch?.[1]) || 'New Salon Client';
      const segment = lower.includes('vip') ? 'VIP' : lower.includes('regular') ? 'Regular' : 'New';
      return {
        action: 'CREATE_LEAD',
        confidence: 0.95,
        summaryText: `Added ${segment} salon client ${customerName}${phone ? ` (${phone})` : ''}`,
        rawTranscript: transcript,
        entities: {
          customerName,
          phone,
          status: segment,
          verticalFields: { segment, preferredStylist: stylistName, serviceName: matchedService }
        },
        requiresConfirmation: false
      };
    }

    if (lower.includes('book') || lower.includes('appointment') || lower.includes('slot') || lower.includes('hold') || lower.includes('chair') || Boolean(matchedService)) {
      const forClientMatch = transcript.match(/\bfor\s+(?:client\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
      const candidateFor = cleanEntityName(forClientMatch?.[1]);
      const customerName =
        candidateFor && !SALON_SERVICE_KEYWORDS.some((s) => s.pattern.test(candidateFor))
          ? candidateFor
          : cleanEntityName(transcript.match(/\bclient\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)/i)?.[1]);
      return {
        action: 'HOLD_SLOT',
        confidence: 0.94,
        summaryText: `Booked ${matchedService || 'salon service'}${customerName ? ` for ${customerName}` : ''}`,
        rawTranscript: transcript,
        entities: {
          customerName,
          phone,
          scheduledAt: scheduledAt.toISOString(),
          verticalFields: { stylistName, serviceName: matchedService }
        },
        requiresConfirmation: false
      };
    }

    const noteForMatch = transcript.match(/\bfor\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
    return {
      action: 'ADD_NOTE',
      confidence: 0.88,
      summaryText: `Logged salon note: "${transcript.slice(0, 50)}${transcript.length > 50 ? '...' : ''}"`,
      rawTranscript: transcript,
      entities: { customerName: cleanEntityName(noteForMatch?.[1]), notes: transcript },
      requiresConfirmation: false
    };
  }

  // Real Estate (Broker OS / Developer OS)
  if (vertical === 'broker_os' || vertical === 'developer_os' || vertical === 'real_estate') {
    const phone = extractIndianPhone(transcript);
    if (lower.includes('site visit') || (lower.includes('schedule') && lower.includes('visit'))) {
      const nameMatch = transcript.match(/(?:for|visit)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
      const scheduledAt = parseRelativeScheduledAt(transcript);
      return {
        action: 'SCHEDULE_SITE_VISIT',
        confidence: 0.93,
        summaryText: `Scheduled site visit for ${cleanEntityName(nameMatch?.[1]) || 'Lead'}`,
        rawTranscript: transcript,
        entities: {
          customerName: cleanEntityName(nameMatch?.[1]) || 'Client',
          phone,
          scheduledAt: scheduledAt.toISOString(),
          projectName: transcript.match(/\bat\s+([A-Za-z0-9\s]{3,40}?)(?:\s+(?:tomorrow|today|at)\b|$)/i)?.[1]?.trim()
        },
        requiresConfirmation: false
      };
    }
    if (lower.includes('move') && (lower.includes('stage') || lower.includes('negotiation') || lower.includes('qualified') || lower.includes('won'))) {
      const targetStage = lower.includes('negotiation')
        ? 'negotiation'
        : lower.includes('qualified')
        ? 'qualified'
        : lower.includes('won')
        ? 'closed_won'
        : 'contacted';
      const nameMatch = transcript.match(/(?:move|update)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
      return {
        action: 'MOVE_STAGE',
        confidence: 0.91,
        summaryText: `Moved lead ${cleanEntityName(nameMatch?.[1]) || ''} stage to ${targetStage}`,
        rawTranscript: transcript,
        entities: { customerName: cleanEntityName(nameMatch?.[1]), stage: targetStage, status: targetStage },
        requiresConfirmation: false
      };
    }
  }

  // Clinic / Dental booking fallback
  if (lower.includes('book') || lower.includes('consultation') || lower.includes('appointment') || lower.includes('slot') || lower.includes('hold')) {
    const doctorMatch = transcript.match(/Dr\.?\s+([A-Za-z]+)/i);
    const doctor = doctorMatch ? `Dr. ${doctorMatch[1]}` : 'Dr. Sneha';
    const patientMatch = transcript.match(/(?:for|patient)\s+(Mrs?\.?\s+[A-Za-z]+|[A-Za-z]+\s+[A-Za-z]+)/i);
    const customerName = patientMatch ? patientMatch[1].trim() : 'Mrs. Gupta';
    const scheduledAt = parseRelativeScheduledAt(transcript);
    return {
      action: 'HOLD_SLOT',
      confidence: 0.94,
      summaryText: `Held appointment slot for ${customerName} with ${doctor}`,
      rawTranscript: transcript,
      entities: {
        customerName,
        phone: extractIndianPhone(transcript) || '+919876543210',
        scheduledAt: scheduledAt.toISOString(),
        verticalFields: {
          doctor,
          treatment: lower.includes('root canal') ? 'Root Canal' : lower.includes('extraction') ? 'Tooth Extraction' : 'General Consultation'
        }
      },
      requiresConfirmation: false
    };
  }

  if (lower.includes('add lead') || lower.includes('new lead') || lower.includes('create lead') || lower.includes('prospect') || lower.includes('contact')) {
    const phone = extractIndianPhone(transcript) || '+919876543210';
    const nameMatch = transcript.match(/(?:lead|contact)\s+([A-Za-z]+\s+[A-Za-z]+|[A-Za-z]+)/i);
    const customerName = nameMatch ? nameMatch[1].trim() : 'Rohit Sharma';
    return {
      action: 'CREATE_LEAD',
      confidence: 0.95,
      summaryText: `Created lead ${customerName} (${phone})`,
      rawTranscript: transcript,
      entities: {
        customerName,
        phone,
        status: 'NEW_LEAD',
        verticalFields: {
          propertyType: lower.includes('3bhk') ? '3BHK' : lower.includes('2bhk') ? '2BHK' : undefined
        }
      },
      requiresConfirmation: false
    };
  }

  return {
    action: 'ADD_NOTE',
    confidence: 0.88,
    summaryText: `Logged staff voice note: "${transcript.slice(0, 50)}${transcript.length > 50 ? '...' : ''}"`,
    rawTranscript: transcript,
    entities: { notes: transcript },
    requiresConfirmation: false
  };
}
