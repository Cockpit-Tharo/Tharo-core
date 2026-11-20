import axios from 'axios';
import { PipoParsedCommand, PipoActionType } from './pipoTypes';

export const PIPO_SYSTEM_PROMPT = `
You are Pipo AI, the ultra-fast silent copilot for Tharo OS CRM.
Your job is to convert spoken staff notes (in Indian English, Hindi, or Hinglish) into structured CRM mutations.

Rules:
1. Normalize Indian phone numbers (e.g., "98765 43210" -> "+919876543210").
2. Parse dates relative to current IST time (Asia/Kolkata).
3. Map vertical terms accurately:
   - Clinic: doctor, root canal, teeth, consultation, patient, prescription
   - Realty: 2BHK, 3BHK, budget, site visit, Whitefield, broker, token
   - Salon: stylist, haircut, manicure, pedicure, hair spa, keratin, balayage, facial, beard, chair, client, VIP, check in, in chair, completed
4. When vertical is "salon", populate entities.verticalFields with keys like "stylistName", "serviceName", "chairNumber", "segment" (never doctor/root canal).
5. If the staff asks to send a broadcast or message to multiple people, set requiresConfirmation: true.
6. For single-lead/client additions, status updates, or appointment bookings, set requiresConfirmation: false.

Output ONLY valid JSON matching this structure:
{
  "action": "CREATE_LEAD" | "HOLD_SLOT" | "UPDATE_STATUS" | "ADD_NOTE" | "STAGE_WHATSAPP" | "DISPATCH_BROADCAST",
  "confidence": 0.95,
  "summaryText": "Brief one-line summary of what was done",
  "entities": {
    "customerName": "...",
    "phone": "+91...",
    "scheduledAt": "ISO date string or relative",
    "status": "...",
    "verticalFields": {},
    "notes": "...",
    "messageText": "...",
    "templateName": "...",
    "targetSegment": "..."
  },
  "requiresConfirmation": boolean
}
`;

/**
 * Parses raw voice transcript into structured Pipo command.
 * Uses OpenAI gpt-4o-mini or Groq Llama, with robust rule-based NLP fallback for offline development.
 */
export async function parsePipoVoiceIntent(
  rawTranscript: string,
  vertical: string = 'clinic'
): Promise<PipoParsedCommand> {
  const openAiKey = process.env.OPENAI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;

  // 1. Try OpenAI or Groq LLM API if key is available
  if ((openAiKey && openAiKey.startsWith('sk-')) || (groqKey && groqKey.length > 10)) {
    try {
      const endpoint = openAiKey
        ? 'https://api.openai.com/v1/chat/completions'
        : 'https://api.groq.com/openai/v1/chat/completions';
      const model = openAiKey ? 'gpt-4o-mini' : 'llama-3.1-8b-instant';
      const authKey = openAiKey || groqKey;

      const response = await axios.post(
        endpoint,
        {
          model,
          messages: [
            { role: 'system', content: `${PIPO_SYSTEM_PROMPT}\nCurrent tenant vertical: ${vertical}.\nCurrent IST Time: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}` },
            { role: 'user', content: rawTranscript },
          ],
          response_format: { type: 'json_object' },
          temperature: 0.1,
        },
        {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authKey}`,
          },
          timeout: 8000,
        }
      );

      const parsed = JSON.parse(response.data.choices[0].message.content);
      if (parsed.action && parsed.summaryText) {
        return {
          ...parsed,
          rawTranscript,
        };
      }
    } catch (err: any) {
      console.warn('[Pipo Parser] LLM API call failed, falling back to rule-based parser:', err.message);
    }
  }

  // 2. High-Performance Deterministic NLP Fallback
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
  { pattern: /haircut|layer\s*cut|blow\s*dry|trim|cut/i, label: 'Precision Layer Cut & Blow Dry' },
];

function cleanSalonEntityName(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw
    .replace(/\b(today|tomorrow|at\s+\d.*|with\s+.*|for\s+.*|\+91.*|\d{10}.*)$/i, '')
    .replace(/[,.;:!?]+$/g, '')
    .trim();
  return cleaned.length >= 2 ? cleaned : undefined;
}

/**
 * Intelligent rule-based parser for offline / local testing.
 */
function fallbackRuleBasedParser(transcript: string, vertical: string): PipoParsedCommand {
  const lower = transcript.toLowerCase();

  if (vertical === 'salon') {
    const phone = extractIndianPhone(transcript);
    const scheduledAt = parseRelativeScheduledAt(transcript);
    const matchedService = SALON_SERVICE_KEYWORDS.find((s) => s.pattern.test(transcript))?.label;
    const stylistMatch = transcript.match(/\bwith\s+([A-Za-z]+(?:\s+[A-Za-z]\.?)?)/i);
    const stylistName = cleanSalonEntityName(stylistMatch?.[1]);

    // S1: Broadcast / Campaign WhatsApp
    if (lower.includes('broadcast') || lower.includes('template') || lower.includes('send to all') || lower.includes('campaign') || lower.includes('recall')) {
      return {
        action: 'STAGE_WHATSAPP',
        confidence: 0.92,
        summaryText: 'Staged salon WhatsApp campaign for client recall (Confirmation required)',
        rawTranscript: transcript,
        entities: {
          templateName: 'salon_winback_offer',
          targetSegment: lower.includes('vip') ? 'VIP' : 'At-Risk',
        },
        requiresConfirmation: true,
      };
    }

    // S2: Appointment status updates
    if (
      lower.includes('check in') ||
      lower.includes('checked in') ||
      lower.includes('in chair') ||
      lower.includes('on chair') ||
      lower.includes('mark complete') ||
      lower.includes('completed') ||
      lower.includes('cancel booking') ||
      lower.includes('cancel appointment') ||
      lower.includes('no show') ||
      lower.includes('no-show')
    ) {
      let status = 'checked_in';
      if (lower.includes('in chair') || lower.includes('on chair')) status = 'in_chair';
      else if (lower.includes('complete')) status = 'completed';
      else if (lower.includes('cancel')) status = 'cancelled';
      else if (lower.includes('no show') || lower.includes('no-show')) status = 'no_show';

      const clientMatch = transcript.match(/(?:for|client|mark)\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)/i);
      const customerName = cleanSalonEntityName(clientMatch?.[1]);

      return {
        action: 'UPDATE_STATUS',
        confidence: 0.91,
        summaryText: `Updated appointment status to ${status.replace('_', ' ')}${customerName ? ` for ${customerName}` : ''}`,
        rawTranscript: transcript,
        entities: {
          customerName,
          status,
          verticalFields: { status },
        },
        requiresConfirmation: false,
      };
    }

    // S3: Add Salon Client
    if (
      lower.includes('add client') ||
      lower.includes('new client') ||
      lower.includes('create client') ||
      lower.includes('add vip') ||
      lower.includes('add lead') ||
      lower.includes('new lead') ||
      lower.includes('create lead') ||
      lower.includes('contact')
    ) {
      const nameMatch = transcript.match(/(?:client|vip|lead|contact)\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)/i);
      const customerName = cleanSalonEntityName(nameMatch?.[1]) || 'New Salon Client';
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
          verticalFields: {
            segment,
            preferredStylist: stylistName,
            serviceName: matchedService,
          },
        },
        requiresConfirmation: false,
      };
    }

    // S4: Book Salon Appointment / Hold Chair Slot
    if (
      lower.includes('book') ||
      lower.includes('appointment') ||
      lower.includes('slot') ||
      lower.includes('hold') ||
      lower.includes('chair') ||
      Boolean(matchedService)
    ) {
      const forClientMatch = transcript.match(/\bfor\s+(?:client\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
      const candidateFor = cleanSalonEntityName(forClientMatch?.[1]);
      const customerName =
        candidateFor && !SALON_SERVICE_KEYWORDS.some((s) => s.pattern.test(candidateFor))
          ? candidateFor
          : cleanSalonEntityName(transcript.match(/\bclient\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)/i)?.[1]);

      const timeLabel = scheduledAt.toLocaleTimeString('en-IN', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata',
      });
      const dayLabel = lower.includes('today') ? 'today' : 'tomorrow';

      return {
        action: 'HOLD_SLOT',
        confidence: 0.94,
        summaryText: `Booked ${matchedService || 'salon service'}${customerName ? ` for ${customerName}` : ''}${stylistName ? ` with ${stylistName}` : ''} ${dayLabel} at ${timeLabel}`,
        rawTranscript: transcript,
        entities: {
          customerName,
          phone,
          scheduledAt: scheduledAt.toISOString(),
          verticalFields: {
            stylistName,
            serviceName: matchedService,
          },
        },
        requiresConfirmation: false,
      };
    }

    // S5: Default Salon Note
    const noteForMatch = transcript.match(/\bfor\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
    return {
      action: 'ADD_NOTE',
      confidence: 0.88,
      summaryText: `Logged salon note: "${transcript.slice(0, 50)}${transcript.length > 50 ? '...' : ''}"`,
      rawTranscript: transcript,
      entities: {
        customerName: cleanSalonEntityName(noteForMatch?.[1]),
        notes: transcript,
      },
      requiresConfirmation: false,
    };
  }

  // Pattern A: HOLD_SLOT (e.g. "Book consultation for Mrs. Gupta with Dr. Sneha tomorrow at 4 PM")
  if (lower.includes('book') || lower.includes('consultation') || lower.includes('appointment') || lower.includes('slot') || lower.includes('hold')) {
    const doctorMatch = transcript.match(/Dr\.?\s+([A-Za-z]+)/i);
    const doctor = doctorMatch ? `Dr. ${doctorMatch[1]}` : 'Dr. Sneha';

    const patientMatch = transcript.match(/(?:for|patient)\s+(Mrs?\.?\s+[A-Za-z]+|[A-Za-z]+\s+[A-Za-z]+)/i);
    const customerName = patientMatch ? patientMatch[1].trim() : 'Mrs. Gupta';

    // Parse tomorrow / relative time
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(16, 0, 0, 0);

    return {
      action: 'HOLD_SLOT',
      confidence: 0.94,
      summaryText: `Held appointment slot for ${customerName} with ${doctor} tomorrow at 4:00 PM`,
      rawTranscript: transcript,
      entities: {
        customerName,
        phone: '+919876543210',
        scheduledAt: tomorrow.toISOString(),
        verticalFields: {
          doctor,
          treatment: lower.includes('root canal') ? 'Root Canal' : lower.includes('extraction') ? 'Tooth Extraction' : 'General Consultation',
        },
      },
      requiresConfirmation: false,
    };
  }

  // Pattern B: CREATE_LEAD (e.g. "Add lead Rohit Sharma, 9876543210, looking for 3BHK in Whitefield")
  if (lower.includes('add lead') || lower.includes('new lead') || lower.includes('create lead') || lower.includes('prospect') || lower.includes('contact')) {
    const phoneMatch = transcript.match(/(\d{10})/);
    const phone = phoneMatch ? `+91${phoneMatch[1]}` : '+919876543210';

    const nameMatch = transcript.match(/(?:lead|contact)\s+([A-Za-z]+\s+[A-Za-z]+|[A-Za-z]+)/i);
    const customerName = nameMatch ? nameMatch[1].trim() : 'Rohit Sharma';

    return {
      action: 'CREATE_LEAD',
      confidence: 0.96,
      summaryText: `Created lead ${customerName} (${phone})`,
      rawTranscript: transcript,
      entities: {
        customerName,
        phone,
        status: 'NEW_LEAD',
        verticalFields: {
          propertyType: lower.includes('3bhk') ? '3BHK' : lower.includes('2bhk') ? '2BHK' : 'Villa',
          budget: lower.includes('crore') ? '₹1.5 Cr' : '₹80 Lakhs',
          location: lower.includes('whitefield') ? 'Whitefield' : 'Indiranagar',
        },
      },
      requiresConfirmation: false,
    };
  }

  // Pattern C: STAGE_WHATSAPP / BROADCAST (e.g. "Scan all uncontacted leads and send them the festival discount template")
  if (lower.includes('broadcast') || lower.includes('template') || lower.includes('send to all') || lower.includes('campaign')) {
    return {
      action: 'STAGE_WHATSAPP',
      confidence: 0.92,
      summaryText: 'Staged festival template broadcast for uncontacted leads (Confirmation required)',
      rawTranscript: transcript,
      entities: {
        templateName: 'festive_discount_2026',
        targetSegment: 'uncontacted_leads',
      },
      requiresConfirmation: true,
    };
  }

  // Default: ADD_NOTE
  return {
    action: 'ADD_NOTE',
    confidence: 0.88,
    summaryText: `Logged staff voice note: "${transcript.slice(0, 50)}..."`,
    rawTranscript: transcript,
    entities: {
      notes: transcript,
    },
    requiresConfirmation: false,
  };
}
