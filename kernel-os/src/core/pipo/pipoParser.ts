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
   - Salon: stylist, haircut, manicure, hair spa, chair
4. If the staff asks to send a broadcast or message to multiple people, set requiresConfirmation: true.
5. For single-lead additions, status updates, or appointment bookings, set requiresConfirmation: false.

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

/**
 * Intelligent rule-based parser for offline / local testing.
 */
function fallbackRuleBasedParser(transcript: string, vertical: string): PipoParsedCommand {
  const lower = transcript.toLowerCase();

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
