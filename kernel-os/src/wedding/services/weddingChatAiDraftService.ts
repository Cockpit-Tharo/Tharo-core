import { GoogleGenAI } from '@google/genai';

export type WeddingChatAiDraftMode =
  | 'polish'
  | 'warm'
  | 'concise'
  | 'hindi_hinglish'
  | 'magic_reply';

export interface WeddingChatAiDraftInput {
  weddingTitle: string;
  familyName: string;
  draftText?: string;
  recentMessages?: Array<{ direction: 'inbound' | 'outbound' | 'internal'; text: string }>;
  mode: WeddingChatAiDraftMode;
}

export interface WeddingChatAiDraftResult {
  suggestion: string;
  mode: WeddingChatAiDraftMode;
  fallbackUsed: boolean;
}

function buildDeterministicFallback(input: WeddingChatAiDraftInput): string {
  const cleanDraft = String(input.draftText || '').trim();
  const family = String(input.familyName || 'Family').trim();
  const title = String(input.weddingTitle || 'the celebrations').trim();

  if (input.mode === 'magic_reply') {
    const lastInbound = [...(input.recentMessages || [])]
      .reverse()
      .find((m) => m.direction === 'inbound' && m.text.trim());
    if (lastInbound) {
      return `Namaste ${family}! Thank you so much for your message regarding ${title}. We have noted this on our hospitality desk and will take care of it right away. Please let us know if you need anything else!`;
    }
    return `Namaste ${family}! Warm greetings from the ${title} hospitality team. Please let us know if we can help with your schedule, rooms, or airport pickup.`;
  }

  if (input.mode === 'hindi_hinglish') {
    return cleanDraft
      ? `Namaste ${family}, ${cleanDraft.charAt(0).toLowerCase()}${cleanDraft.slice(1)} 🙏 Kripya bataiye agar koi aur madad chahiye.`
      : `Namaste ${family}! ${title} ki hospitality team ki taraf se aapka swagat hai. Kripya apni arrival details share kar dijiye.`;
  }

  if (input.mode === 'warm') {
    return cleanDraft
      ? `Warm greetings ${family}! ${cleanDraft} Looking forward to hosting you at ${title}.`
      : `Warm greetings ${family}! Looking forward to welcoming you at ${title}.`;
  }

  if (input.mode === 'concise') {
    return cleanDraft
      ? cleanDraft.replace(/\s+/g, ' ').slice(0, 320)
      : `Hi ${family}, sharing a quick update from the ${title} desk.`;
  }

  return cleanDraft
    ? `${cleanDraft.charAt(0).toUpperCase()}${cleanDraft.slice(1).trim()}${/[.!?]$/.test(cleanDraft.trim()) ? '' : '.'}`
    : `Hi ${family}, we will be happy to assist you with ${title}.`;
}

export async function generateWeddingChatAiDraft(
  input: WeddingChatAiDraftInput
): Promise<WeddingChatAiDraftResult> {
  const mode = input.mode || 'polish';
  const cleanDraft = String(input.draftText || '').trim();
  if (mode !== 'magic_reply' && !cleanDraft) {
    throw new Error('Write a brief draft first before polishing.');
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      suggestion: buildDeterministicFallback(input),
      mode,
      fallbackUsed: true,
    };
  }

  const modeInstructions: Record<WeddingChatAiDraftMode, string> = {
    polish: 'Fix grammar, spelling, clarity, and warmth while keeping the exact factual details and placeholders (like {{portal_link}}) intact.',
    warm: 'Rewrite with gracious, hospitable Indian wedding concierge warmth, keeping it natural and concise (no over-the-top fluff).',
    concise: 'Make it crisp, polite, and easy to scan in 1-2 short WhatsApp sentences without losing key details.',
    hindi_hinglish: 'Translate/adapt smoothly into polite, friendly Hinglish (Roman Hindi + natural English terms like pickup, room, RSVP) suitable for Indian wedding guests.',
    magic_reply: 'Read the recent guest messages below and draft the single best helpful WhatsApp reply from the wedding hospitality coordinator desk.',
  };

  const historyLines = (input.recentMessages || [])
    .slice(-6)
    .map((m) => `${m.direction === 'inbound' ? 'Guest' : 'Planner'}: ${String(m.text || '').slice(0, 350)}`)
    .join('\n');

  const prompt = [
    'You are an assistant for a luxury wedding hospitality WhatsApp desk.',
    `Wedding: ${input.weddingTitle || 'Wedding Celebration'}`,
    `Recipient Family: ${input.familyName || 'Guest Family'}`,
    `Task: ${modeInstructions[mode]}`,
    'Rules: Output ONLY the final WhatsApp message text ready to send. No quotes, no markdown headers, no preamble, max 900 characters.',
    historyLines ? `\nRecent conversation:\n${historyLines}` : '',
    cleanDraft ? `\nPlanner draft:\n${cleanDraft}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const ai = new GoogleGenAI({ apiKey });
    const model = (process.env.WEDDING_AI_DRAFT_MODEL || process.env.WEDDING_OCR_MODEL || 'gemini-2.5-flash').trim();
    const res = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        temperature: 0.4,
        maxOutputTokens: 450,
      },
    });
    const text = String(res.text || '').trim().replace(/^["']|["']$/g, '');
    if (!text) {
      return {
        suggestion: buildDeterministicFallback(input),
        mode,
        fallbackUsed: true,
      };
    }
    return {
      suggestion: text.slice(0, 2000),
      mode,
      fallbackUsed: false,
    };
  } catch {
    return {
      suggestion: buildDeterministicFallback(input),
      mode,
      fallbackUsed: true,
    };
  }
}
