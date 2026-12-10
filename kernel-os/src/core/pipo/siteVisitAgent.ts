import axios from 'axios';
import { transcribeAudioResilient } from '../voice/whisperService';
import { GoogleGenAI, Type } from '@google/genai';
import { logAiUsage } from '../ai/geminiService';
import RealEstateSiteVisit from '../../models/real_estate/RealEstateSiteVisit';

export interface ISiteVisitStagedData {
  clientName: string;
  clientPhone: string;
  projectNameOrProperty: string;
  scheduledAt: string;
  formattedDate?: string;
  cabPickupLocation?: string;
  driverAssigned?: string;
  agentName?: string;
}

export interface ISiteVisitAction {
  actionType: 'CREATE' | 'UPDATE' | 'DELETE';
  targetVisitId?: string;
  clientName: string;
  clientPhone?: string;
  projectNameOrProperty?: string;
  scheduledAt?: string;
  formattedDate?: string;
  cabPickupLocation?: string;
  driverAssigned?: string;
  agentName?: string;
  originalDetails?: {
    scheduledAt: string;
    formattedDate?: string;
    projectNameOrProperty: string;
    cabPickupLocation?: string;
  };
}

export interface ISuggestedOption {
  label: string;
  value: string;
  field: 'time' | 'project' | 'visitId';
}

export interface ISiteVisitTelemetry {
  stt?: {
    model: string;
    transcription: string;
    durationMs: number;
    audioBytes?: number;
  };
  llm: {
    model: string;
    engine: 'Google Gemini' | 'Groq Cloud';
    temperature: number;
    durationMs: number;
    extracted: Record<string, any>;
  };
  workflow: {
    stage: 'NEED_INFO' | 'READY_TO_STAGE' | 'REJECTED_OFF_TOPIC';
    missingFields?: string[];
    nextAction: string;
  };
  totalLatencyMs: number;
}

export interface ISiteVisitAgentResponse {
  status: 'NEED_INFO' | 'READY_TO_STAGE' | 'REJECTED_OFF_TOPIC';
  message: string;
  missingFields?: string[];
  suggestedOptions?: ISuggestedOption[];
  accumulatedData?: Partial<ISiteVisitStagedData>;
  preview?: ISiteVisitStagedData;
  previews?: ISiteVisitStagedData[];
  actions?: ISiteVisitAction[];
  sessionId: string;
  transcription?: string;
  telemetry?: ISiteVisitTelemetry;
}

interface ISessionMemory {
  data: Partial<ISiteVisitStagedData>;
  visits?: Array<Partial<ISiteVisitStagedData>>;
  actions?: Array<Partial<ISiteVisitAction>>;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  updatedAt: number;
}

// In-memory session tracking for multi-turn conversational disambiguation (bounded LRU)
const MAX_SITE_VISIT_SESSIONS = 500;
const sessionStore = new Map<string, ISessionMemory>();

function pruneSiteVisitSessions(now = Date.now()): void {
  for (const [key, val] of sessionStore.entries()) {
    if (now - val.updatedAt > 30 * 60 * 1000) {
      sessionStore.delete(key);
    }
  }
  while (sessionStore.size >= MAX_SITE_VISIT_SESSIONS) {
    const oldestKey = sessionStore.keys().next().value;
    if (!oldestKey) break;
    sessionStore.delete(oldestKey);
  }
}

// Auto-cleanup stale sessions after 30 minutes (.unref() so process exits cleanly)
const sessionCleanupTimer = setInterval(() => {
  pruneSiteVisitSessions(Date.now());
}, 5 * 60 * 1000);
sessionCleanupTimer.unref?.();

/**
 * Normalizes Devanagari Hindi names and property terms to English.
 */
export function normalizeDevanagari(text: string): string {
  if (!text) return '';
  return text
    .replace(/शंकर/g, 'Shankar')
    .replace(/शिव/g, 'Shiv')
    .replace(/सीता/g, 'Sita')
    .replace(/रौनक/g, 'Raunak')
    .replace(/हिमांक/g, 'Himank')
    .replace(/पुश/g, 'Push')
    .replace(/शर्मा/g, 'Sharma')
    .replace(/वर्मा/g, 'Verma')
    .replace(/टीना/g, 'Tina')
    .replace(/विक्रांत/g, 'Vikrant')
    .replace(/रुद्र/g, 'Rudra')
    .replace(/कनाल\s*Residencies/gi, 'The Grand Canal Waterfront Suite')
    .replace(/कनाल/g, 'The Grand Canal Waterfront Suite');
}

/**
 * Splits comma- or conjunction-separated client names into individual names.
 * Cleans out bulk phrasing like "in charo", "ke liye", "in teeno", "dono", etc.
 */
export function splitClientNames(rawName: string): string[] {
  if (!rawName) return [];
  const normalized = normalizeDevanagari(rawName);
  let cleaned = normalized
    .replace(/(और|तथा|एवं|इन\s*चारों?|इन\s*तीनों?|दोनों?|सबके?)/g, ',')
    .replace(/\b(in\s+charo|in\s+teeno|in\s+dono|dono|teeno|charo|sabke|ke\s+liye|ka|ki|ko|aur|and)\b/gi, ',')
    .replace(/[+&/]/g, ',');

  const parts = cleaned
    .split(',')
    .map(p => p.trim())
    .filter(p => p.length > 0 && !['in', 'charo', 'teeno', 'dono', 'ke', 'liye', 'aur', 'and', 'चारो', 'तीनों', 'दोनों'].includes(p.toLowerCase()));

  return parts.length > 0 ? parts : [normalized.trim()];
}

/**
 * Strips common Indian honorifics and relational suffixes from client names
 * (e.g. "Sharma ji" -> "Sharma", "Verma sahab" -> "Verma", "Rahul bhai" -> "Rahul").
 */
export function stripHonorifics(name: string): string {
  if (!name) return '';
  return name
    .replace(/(\b(ji|sahab|saheb|bhai|bhaiya|sir|madam|shri|smt)\b|\b(mr|mrs|ms|dr)\b\.?)/gi, '')
    .replace(/(जी|साहब|साहेब|भाई|भैया|सर|मैडम|श्री|श्रीमती)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes common Hinglish phonetic spelling variations in names.
 */
export function normalizeNamePhonetics(name: string): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .replace(/au/g, 'o')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/ar\b/g, 'er')
    .replace(/w/g, 'v');
}

/**
 * Standard Levenshtein distance calculation for typo tolerance.
 */
export function calculateLevenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
  }
  return dp[m][n];
}

/**
 * Checks if two client names match allowing for honorifics, phonetic variance, or 1-character typo.
 */
export function isHonorificOrTypoMatch(storedName: string, queryName: string): boolean {
  if (!storedName || !queryName) return false;

  const rawStored = stripHonorifics(normalizeDevanagari(storedName)).toLowerCase();
  const rawQuery = stripHonorifics(normalizeDevanagari(queryName)).toLowerCase();

  if (rawStored === rawQuery) return true;
  if (rawStored.includes(rawQuery) || rawQuery.includes(rawStored)) return true;

  // Phonetic normalization (e.g. Ronak vs Raunak, Tina vs Teena)
  const phoneStored = normalizeNamePhonetics(rawStored);
  const phoneQuery = normalizeNamePhonetics(rawQuery);
  if (phoneStored === phoneQuery) return true;
  if (phoneStored.includes(phoneQuery) || phoneQuery.includes(phoneStored)) return true;

  // 1-character typo tolerance for names with length >= 4 (e.g. Himank vs Hemank, Shanker vs Shankar)
  if (rawStored.length >= 4 && rawQuery.length >= 4) {
    if (calculateLevenshteinDistance(rawStored, rawQuery) <= 1) return true;
    if (calculateLevenshteinDistance(phoneStored, phoneQuery) <= 1) return true;
  }

  return false;
}

/**
 * Scores an existing candidate scheduled visit against contextual clues in user utterance
 * (e.g. "parso jo raat ko apna Shankar ka tha na" -> +day clue, +night clue).
 */
export function scoreCandidateAgainstClues(
  candidate: { scheduledAt: string; projectNameOrProperty: string; formattedDate?: string },
  userText: string,
  now: Date = new Date()
): number {
  let score = 0;
  const lowerText = userText.toLowerCase();
  const normText = normalizeDevanagari(lowerText);

  const candDate = new Date(candidate.scheduledAt);
  if (isNaN(candDate.getTime())) return 0;

  // Compute IST calendar day offset
  const candIstString = candDate.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' });
  const candIst = new Date(candIstString);
  const nowIstString = now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' });
  const nowIst = new Date(nowIstString);

  const candMidnight = new Date(candIst.getFullYear(), candIst.getMonth(), candIst.getDate()).getTime();
  const nowMidnight = new Date(nowIst.getFullYear(), nowIst.getMonth(), nowIst.getDate()).getTime();
  const diffDays = Math.round((candMidnight - nowMidnight) / (1000 * 60 * 60 * 24));
  const candHour = candIst.getHours();

  // 1. Day of visit clues:
  if (diffDays === 2 && /(parso|parson|परसो|परसों|day after tomorrow)/i.test(userText)) {
    score += 4;
  } else if (diffDays === 1 && /(kal|कल|tomorrow)/i.test(userText) && !/(parso|parson|परसो|परसों)/i.test(userText)) {
    score += 4;
  } else if (diffDays === 0 && /(aaj|आज|today)/i.test(userText)) {
    score += 4;
  }

  // 2. Existing time of day clues (matching historical time "jo raat ko tha", "raat wala", etc.):
  const candIsNight = candHour >= 18;
  const candIsMorning = candHour < 12;

  const mentionsNight = /(raat|night|sham|shaam|evening|रात|शाम)/i.test(userText);
  const mentionsMorning = /(subah|subhe|morning|सुबह|सवेरे)/i.test(userText);

  if (candIsNight && mentionsNight) {
    if (
      /(jo\s+.*(raat|sham|night)|(raat|sham|night)\s*.*tha|(raat|sham|night)\s*wal)/i.test(normText) ||
      /(जो\s+.*(रात|शाम)|(रात|शाम)\s*.*था|(रात|शाम)\s*वाला)/i.test(userText)
    ) {
      score += 5;
    } else {
      score += 2;
    }
  }

  if (candIsMorning && mentionsMorning) {
    if (
      /(jo\s+.*(subah|morning)|(subah|morning)\s*.*tha|(subah|morning)\s*wal)/i.test(normText) ||
      /(जो\s+.*(सुबह|सवेरे)|(सुबह|सवेरे)\s*.*था|(सुबह|सवेरे)\s*वाला)/i.test(userText)
    ) {
      score += 5;
    } else {
      score += 2;
    }
  }

  // Exact hour match: e.g. candidate was at 9 PM (21:00 or 9:00)
  const hour12 = candHour % 12 === 0 ? 12 : candHour % 12;
  const hourRegex = new RegExp(`\\b(${candHour}|${hour12})\\s*(baje|am|pm|o'?clock|बजे)?\\b`, 'i');
  if (hourRegex.test(userText) && /(jo|tha|wala|वाला|था)/i.test(userText)) {
    score += 4;
  }

  // 3. Property clues:
  const candProj = candidate.projectNameOrProperty?.toLowerCase() || '';
  if (candProj.includes('canal') && /(canal|कनाल|waterfront)/i.test(userText)) {
    score += 4;
  }
  if ((candProj.includes('skyline') || candProj.includes('elysium')) && /(skyline|elysium|स्काईलाइन)/i.test(userText)) {
    score += 4;
  }

  return score;
}

export const SITE_VISIT_SYSTEM_PROMPT = `
You are the dedicated Site Visit Coordinator for Tharo Developer OS.
Your sole mission is scheduling, updating, rescheduling, and coordinating property site visits for real estate buyers.

STRICT GUARDRAILS & INVARIANTS:
1. You ONLY handle Real Estate Site Visits (scheduling visits, rescheduling/updating existing visits, cancellations, buyer names, project locations like Skyline Elysium Towers, and chauffeur/cab pickups).
2. If the user asks about ANYTHING ELSE (medical topics, coding, unrelated topics, weather, general banter), you MUST REJECT politely and say:
   "I am configured exclusively to manage Developer OS Site Visits. I can help you schedule, reschedule, or check site visits."
3. Operate strictly at temperature 0. Never invent unmentioned clients, dates, or projects.

4. STRICT COMPLETENESS & DISAMBIGUATION RULES (NO GUESSING):
   - Dates must be resolved relative to current Indian Standard Time (IST).
   - NEVER assume default times when the user only gives a broad time of day like "subah", "sham", "dopahar", "raat", "morning", "evening" without specific hours/minutes!
     * "kal subah" -> missing exact time! DO NOT guess 11:00 AM! Ask "Subah kitne baje?" and populate suggestedOptions with [{"label": "10:00 AM", "value": "10:00 AM", "field": "time"}, {"label": "11:30 AM", "value": "11:30 AM", "field": "time"}].
     * "parso sham" -> missing exact time! DO NOT guess 4:00 PM! Ask "Sham ko kitne baje?" and populate suggestedOptions with [{"label": "04:00 PM", "value": "04:00 PM", "field": "time"}, {"label": "05:30 PM", "value": "05:30 PM", "field": "time"}].
   - NEVER assume a project (like Skyline Elysium Towers) if no project was mentioned by the user! Ask "Which project or tower will they be visiting?" and populate suggestedOptions with [{"label": "Skyline Elysium Towers", "value": "Skyline Elysium Towers", "field": "project"}, {"label": "The Grand Canal Waterfront Suite", "value": "The Grand Canal Waterfront Suite", "field": "project"}].
   - Required fields for a valid new site visit (actionType: "CREATE"):
     a) clientName
     b) projectNameOrProperty
     c) scheduledAt (exact ISO 8601 string in IST with hour and minute)
   - Optional fields: clientPhone (default +919876543210), cabPickupLocation (default 'Self Arrival / Direct Site').

5. BULK BOOKING & MULTI-VISIT RULES:
   - When multiple client names are mentioned for a slot (e.g. "Tina, Vikrant, Rudra in teeno ke liye"), extract an individual action object for EACH person separately in the 'actions' array. NEVER lump multiple clients into a single clientName string!
   - Understand Devanagari Hindi and Hinglish names and projects:
     * "शंकर" = Shankar
     * "सीता" = Sita
     * "रौनक" = Raunak
     * "हिमांक" = Himank
     * "पुश" = Push
     * "कनाल Residencies" / "कनाल" = The Grand Canal Waterfront Suite (or Canal Residencies)
     * "Skyline Elysium" = Skyline Elysium Towers

6. ACTION TYPES: CREATE, UPDATE (RESCHEDULE), AND DELETE (CANCEL):
   - Every operation in user utterance must be mapped to an item in the 'actions' array:
     a) CREATE: Booking a new site visit.
     b) UPDATE: Rescheduling or modifying an existing site visit (e.g. "Shankar ka subah 9 baje shift kar de", "reschedule kar do", "badal do").
        * Locate the client in 'candidateScheduledVisits'.
        * Set targetVisitId to the ID of that visit from candidateScheduledVisits.
        * Inherit the existing projectNameOrProperty from candidateScheduledVisits if the user did not specify a new project.
        * Calculate the new scheduledAt ISO 8601 string.
     c) DELETE: Cancelling or removing an existing visit (e.g. "Sita ka visit cancel kar de", "delete kar de", "hata do").
        * Locate the client in 'candidateScheduledVisits'.
        * Set targetVisitId to the ID of that visit from candidateScheduledVisits.
   - COMPOUND COMMANDS: When the user issues multiple mixed actions in one utterance (e.g. "Tina ka kal 11 baje book kar de, Shankar ka subah 9 baje shift kar de, aur Sita ka cancel kar de"), generate an action for EACH of them in the 'actions' array!
   - If user asks to UPDATE or DELETE someone who is NOT in 'candidateScheduledVisits', set missingClarificationQuestion: "No active scheduled visit was found for <Name> to update/cancel."
`;

/**
 * Transcribe spoken voice note using Soniox primary + Groq Whisper backup.
 */
export async function transcribeWithGroqWhisperV3(
  audioBuffer: Buffer,
  filename: string = 'site_visit_voice.webm'
): Promise<string> {
  if (audioBuffer.length < 300) {
    throw new Error('Audio recording too short or silent. Please speak into the microphone.');
  }

  if (audioBuffer.length > 8 * 1024 * 1024) {
    throw new Error('Audio recording exceeds the 8MB safety limit.');
  }

  const res = await transcribeAudioResilient(audioBuffer, filename, {
    diarize: false,
    languageHints: ['en', 'hi'],
    maxDurationSeconds: 60
  });

  if (!res.text) {
    throw new Error('Speech transcription failed (ensure SONIOX_API_KEY or GROQ_API_KEY is configured).');
  }

  return res.text;
}

/**
 * Process text or voice input through the Gemini 3.1 Flash-Lite reasoning engine
 * with multi-turn disambiguation and strict guardrails.
 */
export async function processSiteVisitAgentTurn(
  input: { text?: string; audioBuffer?: Buffer; sessionId?: string; agentName?: string; tenantId?: string }
): Promise<ISiteVisitAgentResponse> {
  const turnStartTime = Date.now();
  let sttDurationMs = 0;
  let llmDurationMs = 0;
  let engineUsed: 'Google Gemini' | 'Groq Cloud' = 'Google Gemini';
  let modelName = 'gemini-3.1-flash-lite';

  const sessionId = input.sessionId || `sv_session_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  let session = sessionStore.get(sessionId);
  if (!session) {
    if (sessionStore.size >= MAX_SITE_VISIT_SESSIONS) {
      pruneSiteVisitSessions(Date.now());
    }
    session = { data: {}, history: [], updatedAt: Date.now() };
    sessionStore.set(sessionId, session);
  } else {
    // Touch for LRU order
    sessionStore.delete(sessionId);
    sessionStore.set(sessionId, session);
  }
  session.updatedAt = Date.now();

  // 1. STT Layer: Transcribe audio if provided
  let userText = input.text?.trim() || '';
  if (userText.length > 1000) {
    userText = userText.slice(0, 1000);
  }

  let transcription = '';
  if (input.audioBuffer && input.audioBuffer.length > 0) {
    const sttStart = Date.now();
    transcription = await transcribeWithGroqWhisperV3(input.audioBuffer);
    sttDurationMs = Date.now() - sttStart;
    userText = transcription;
  }

  if (!userText) {
    return {
      status: 'NEED_INFO',
      message: 'Please provide a voice instruction or text message for the site visit.',
      sessionId,
      accumulatedData: session.data,
    };
  }

  session.history.push({ role: 'user', text: userText });
  if (session.history.length > 8) {
    session.history = session.history.slice(-8);
  }

  // 2. Off-Topic Guardrail Pre-Check
  const lowerText = userText.toLowerCase();
  const offTopicTriggers = [
    'weather', 'bitcoin', 'crypto', 'tooth', 'dental', 'doctor', 'root canal', 
    'salon', 'haircut', 'poem', 'write code', 'who are you', 'tell me a joke'
  ];
  const isOffTopic = offTopicTriggers.some((t) => lowerText.includes(t)) &&
    !lowerText.includes('site visit') &&
    !lowerText.includes('elysium') &&
    !lowerText.includes('property');

  if (isOffTopic) {
    return {
      status: 'REJECTED_OFF_TOPIC',
      message:
        'I am configured exclusively to manage Developer OS Site Visits. I can help you schedule, reschedule, or check site visits.',
      sessionId,
      transcription,
      accumulatedData: session.data,
      telemetry: {
        ...(input.audioBuffer ? {
          stt: {
            model: 'whisper-large-v3 (Groq Cloud)',
            transcription,
            durationMs: sttDurationMs,
            audioBytes: input.audioBuffer.length,
          }
        } : {}),
        llm: {
          model: 'Guardrail Pre-Check',
          engine: 'Groq Cloud',
          temperature: 0,
          durationMs: 0,
          extracted: { isOffTopic: true },
        },
        workflow: {
          stage: 'REJECTED_OFF_TOPIC',
          nextAction: 'Scope Boundary Rejection',
        },
        totalLatencyMs: Date.now() - turnStartTime,
      },
    };
  }

  // 3. Targeted Database Lookup for Context (Cost & Token Efficient)
  const updateKeywords = /(update|change|replace|shift|reschedule|badal|बदल|शिफ्ट|सुधार|जो\s*.*था|jo\s*.*tha)/i;
  const deleteKeywords = /(cancel|delete|remove|hata|drop|रद्द|हटा)/i;
  const hasUpdateOrDelete =
    updateKeywords.test(userText) ||
    deleteKeywords.test(userText) ||
    Boolean(session.actions && session.actions.some((a) => a.actionType === 'UPDATE' || a.actionType === 'DELETE'));

  let candidateVisits: Array<{
    id: string;
    clientName: string;
    projectNameOrProperty: string;
    scheduledAt: string;
    formattedDate: string;
  }> = [];

  if (input.tenantId && hasUpdateOrDelete) {
    try {
      const active = await RealEstateSiteVisit.find({
        tenantId: input.tenantId,
        status: 'Scheduled',
      })
        .sort({ scheduledAt: 1 })
        .limit(12)
        .lean();

      candidateVisits = active.map((v: any) => ({
        id: v._id.toString(),
        clientName: v.clientName,
        projectNameOrProperty: v.projectNameOrProperty,
        scheduledAt: new Date(v.scheduledAt).toISOString(),
        formattedDate: new Date(v.scheduledAt).toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }),
      }));
    } catch (err: any) {
      console.warn('[SiteVisit Agent]: Candidate DB lookup failed:', err.message);
    }
  }

  // 4. Reasoning Layer: Google Gemini 3.1 Flash-Lite (Primary) with Groq High-Availability Fallback
  const geminiApiKey = process.env.GEMINI_API_KEY;
  const groqApiKey = process.env.GROQ_API_KEY;
  const nowIstString = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

  const developerTools = [
    {
      functionDeclarations: [
        {
          name: 'extract_site_visit_details',
          description: 'Extracts real estate site visit scheduling actions (create, update/reschedule, delete/cancel) from user utterances.',
          parameters: {
            type: Type.OBJECT,
            properties: {
              actions: {
                type: Type.ARRAY,
                description: 'List of actions to perform (CREATE, UPDATE, DELETE). Each person and task must have its own item.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    actionType: {
                      type: Type.STRING,
                      description: 'CREATE (new visit), UPDATE (reschedule/modify existing), or DELETE (cancel visit)',
                    },
                    targetVisitId: {
                      type: Type.STRING,
                      description: 'MongoDB _id of the existing scheduled visit (matched from candidateScheduledVisits)',
                    },
                    clientName: {
                      type: Type.STRING,
                      description: 'Name of the client (e.g. Shankar, Tina, Vikrant, Rudra, Himank)',
                    },
                    clientPhone: {
                      type: Type.STRING,
                      description: 'Client phone number in E.164 format',
                    },
                    projectNameOrProperty: {
                      type: Type.STRING,
                      description: 'Project or property name (e.g. Skyline Elysium Towers, The Grand Canal Waterfront Suite)',
                    },
                    scheduledAt: {
                      type: Type.STRING,
                      description: 'Calculated ISO 8601 date-time string in IST (+05:30). Must be omitted if user did not give a specific hour/time.',
                    },
                    cabPickupLocation: {
                      type: Type.STRING,
                      description: 'Cab/Chauffeur pickup location if requested',
                    },
                  },
                  required: ['actionType', 'clientName'],
                },
              },
              visits: {
                type: Type.ARRAY,
                description: 'Legacy support for new bookings',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    clientName: { type: Type.STRING },
                    projectNameOrProperty: { type: Type.STRING },
                    scheduledAt: { type: Type.STRING },
                    cabPickupLocation: { type: Type.STRING },
                  },
                },
              },
              suggestedOptions: {
                type: Type.ARRAY,
                description: 'Interactive button options to help user answer clarification quickly without re-typing',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING, description: 'Display text on the button' },
                    value: { type: Type.STRING, description: 'Text value submitted if clicked' },
                    field: { type: Type.STRING, description: 'Field: time, project, or visitId' },
                  },
                  required: ['label', 'value', 'field'],
                },
              },
              isOffTopic: { type: Type.BOOLEAN, description: 'True if off-topic' },
              missingClarificationQuestion: { type: Type.STRING, description: 'Question asking for missing information' },
            },
          },
        },
      ],
    },
  ];

  const conversationHistoryContext = session.history
    .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.text}`)
    .join('\n');

  const promptContent = `
Current IST Time: ${nowIstString}
Candidate Scheduled Visits in DB (matching for UPDATE or DELETE):
${JSON.stringify(candidateVisits, null, 2)}

Current Accumulated Session Data: ${JSON.stringify(session.data)}
Current Accumulated Actions: ${JSON.stringify(session.actions || [])}

Conversation So Far:
${conversationHistoryContext}

Latest User Utterance: "${userText}"

Inspect the conversation and call extract_site_visit_details:
1. Extract every distinct requested action into the 'actions' array:
   - For new bookings: actionType = "CREATE"
   - For updating / rescheduling / shifting an existing visit: actionType = "UPDATE"
     * Match the client in candidateScheduledVisits!
     * Set targetVisitId to matching candidate ID.
     * Inherit the candidate's existing projectNameOrProperty if not explicitly changed.
     * Set scheduledAt to the new requested ISO 8601 date/time.
   - For cancelling or deleting an existing visit: actionType = "DELETE"
     * Match the client in candidateScheduledVisits!
     * Set targetVisitId to matching candidate ID.
2. COMPOUND COMMANDS: If the utterance contains mixed actions (e.g. 1 create, 1 update, 1 delete), extract an action for EACH of them.
3. CRITICAL - NO GUESSING VAGUE TIMES:
   - If user says "subah", "sham", "morning", "evening" without specific hours/minutes (e.g. "kal subhe Tina, Vikrant, Rudra ka book kar de aur parso sham Himank ka"), DO NOT GUESS 11 AM or 4 PM!
   - Omit scheduledAt or set to null, formulate a polite clarification question in missingClarificationQuestion (e.g. "What time in the morning should I book for Tina, Vikrant, and Rudra?"), and provide suggestedOptions (e.g. [{"label": "10:00 AM", "value": "10:00 AM", "field": "time"}, {"label": "11:30 AM", "value": "11:30 AM", "field": "time"}]).
4. CRITICAL - NO GUESSING PROJECTS:
   - If user does not specify a project or tower, DO NOT GUESS Skyline Elysium Towers! Ask which project and provide suggestedOptions (e.g. [{"label": "Skyline Elysium Towers", "value": "Skyline Elysium Towers", "field": "project"}, {"label": "The Grand Canal Waterfront Suite", "value": "The Grand Canal Waterfront Suite", "field": "project"}]).
5. If updating or deleting a client who is not in candidateScheduledVisits, state in missingClarificationQuestion that no active scheduled visit was found for them.
`;

  let extracted: Record<string, any> = {};

  // Try Gemini 3.1 Flash-Lite first
  if (geminiApiKey && geminiApiKey.trim().length > 0) {
    try {
      const llmStart = Date.now();
      const ai = new GoogleGenAI({ apiKey: geminiApiKey });
      const geminiResponse = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: [{ role: 'user', parts: [{ text: promptContent }] }],
        config: {
          systemInstruction: SITE_VISIT_SYSTEM_PROMPT,
          tools: developerTools,
          temperature: 0,
          thinkingConfig: { thinkingBudget: 0 }
        } as any,
      });

      llmDurationMs = Date.now() - llmStart;
      engineUsed = 'Google Gemini';
      modelName = 'gemini-3.1-flash-lite';

      const usageMeta: any = (geminiResponse as any)?.usageMetadata || {};
      if (input.tenantId) {
        void logAiUsage({
          tenantId: input.tenantId,
          mode: 'pipo_copilot',
          operationType: 'llm',
          keySource: 'default_pipo',
          provider: 'gemini',
          model: modelName,
          promptTokens: Number(usageMeta.promptTokenCount || 0),
          completionTokens: Number(usageMeta.candidatesTokenCount || 0),
          totalTokens: Number(usageMeta.totalTokenCount || 0),
          latencyMs: llmDurationMs,
          succeeded: true,
        });
      }

      const calls = geminiResponse.functionCalls;
      if (calls && calls.length > 0) {
        extracted = (calls[0].args as Record<string, any>) || {};
      } else {
        const candidateText = geminiResponse.text || '';
        if (candidateText.includes('configured exclusively') || candidateText.includes('Site Visits')) {
          return {
            status: 'REJECTED_OFF_TOPIC',
            message: candidateText,
            sessionId,
            transcription,
            accumulatedData: session.data,
            telemetry: {
              ...(input.audioBuffer ? {
                stt: {
                  model: 'whisper-large-v3 (Groq Cloud)',
                  transcription,
                  durationMs: sttDurationMs,
                  audioBytes: input.audioBuffer.length,
                }
              } : {}),
              llm: {
                model: modelName,
                engine: engineUsed,
                temperature: 0,
                durationMs: llmDurationMs,
                extracted: { isOffTopic: true },
              },
              workflow: {
                stage: 'REJECTED_OFF_TOPIC',
                nextAction: 'Off-Topic Refusal',
              },
              totalLatencyMs: Date.now() - turnStartTime,
            },
          };
        }
      }
    } catch (geminiError: any) {
      console.warn(
        '[SiteVisit Agent]: Gemini 3.1 Flash-Lite API error (' +
          geminiError.message +
          '). Activating Groq fallback.'
      );
    }
  }

  // Fallback to Groq if Gemini wasn't available
  if (Object.keys(extracted).length === 0 && groqApiKey) {
    try {
      const llmStart = Date.now();
      const groqResponse = await axios.post(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          model: 'openai/gpt-oss-120b',
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: `${SITE_VISIT_SYSTEM_PROMPT}\nYou must strictly respond with a valid JSON object matching this schema:\n{\n  "actions": [\n    {\n      "actionType": "CREATE" | "UPDATE" | "DELETE",\n      "targetVisitId": string | null,\n      "clientName": string,\n      "clientPhone": string | null,\n      "projectNameOrProperty": string | null,\n      "scheduledAt": string | null (ISO 8601 in IST),\n      "cabPickupLocation": string | null\n    }\n  ],\n  "suggestedOptions": [\n    { "label": string, "value": string, "field": "time" | "project" | "visitId" }\n  ],\n  "isOffTopic": boolean,\n  "missingClarificationQuestion": string | null\n}`,
            },
            { role: 'user', content: promptContent },
          ],
        },
        {
          headers: {
            Authorization: `Bearer ${groqApiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 15000,
        }
      );

      llmDurationMs = Date.now() - llmStart;
      engineUsed = 'Groq Cloud';
      modelName = 'openai/gpt-oss-120b';

      const groqUsage = groqResponse.data?.usage || {};
      if (input.tenantId) {
        void logAiUsage({
          tenantId: input.tenantId,
          mode: 'pipo_copilot',
          operationType: 'llm',
          keySource: 'default_pipo',
          provider: 'groq',
          model: modelName,
          promptTokens: Number(groqUsage.prompt_tokens || 0),
          completionTokens: Number(groqUsage.completion_tokens || 0),
          totalTokens: Number(groqUsage.total_tokens || 0),
          latencyMs: llmDurationMs,
          succeeded: true,
        });
      }

      const content = groqResponse.data?.choices?.[0]?.message?.content;
      if (content) {
        extracted = JSON.parse(content);
      }
    } catch (groqError: any) {
      console.error('[SiteVisit Agent]: Groq fallback failed:', groqError.response?.data || groqError.message);
    }
  }

  const buildTelemetry = (stage: 'NEED_INFO' | 'READY_TO_STAGE' | 'REJECTED_OFF_TOPIC', nextAction: string, missing?: string[]): ISiteVisitTelemetry => ({
    ...(input.audioBuffer ? {
      stt: {
        model: 'whisper-large-v3 (Groq Cloud)',
        transcription,
        durationMs: sttDurationMs,
        audioBytes: input.audioBuffer.length,
      }
    } : {}),
    llm: {
      model: modelName,
      engine: engineUsed,
      temperature: 0,
      durationMs: llmDurationMs,
      extracted,
    },
    workflow: {
      stage,
      missingFields: missing,
      nextAction,
    },
    totalLatencyMs: Date.now() - turnStartTime,
  });

  if (extracted.isOffTopic) {
    return {
      status: 'REJECTED_OFF_TOPIC',
      message:
        'I am configured exclusively to manage Developer OS Site Visits. I can help you schedule, reschedule, or check site visits.',
      sessionId,
      transcription,
      accumulatedData: session.data,
      telemetry: buildTelemetry('REJECTED_OFF_TOPIC', 'Scope Boundary Rejection'),
    };
  }

  // 5. Assemble Actions from LLM Output
  let rawActions: Array<{
    actionType: 'CREATE' | 'UPDATE' | 'DELETE';
    targetVisitId?: string;
    clientName: string;
    clientPhone?: string;
    projectNameOrProperty?: string;
    scheduledAt?: string;
    cabPickupLocation?: string;
  }> = [];

  if (Array.isArray(extracted.actions) && extracted.actions.length > 0) {
    for (const act of extracted.actions) {
      if (!act || !act.clientName) continue;
      const rawClient = normalizeDevanagari(act.clientName || '');
      const subNames = splitClientNames(rawClient);
      const actionType = ((act.actionType || 'CREATE') as string).toUpperCase() as 'CREATE' | 'UPDATE' | 'DELETE';

      for (const n of subNames) {
        const cleanedName = stripHonorifics(n);
        rawActions.push({
          ...act,
          actionType,
          clientName: cleanedName || n,
        });
      }
    }
  } else if (Array.isArray(extracted.visits) && extracted.visits.length > 0) {
    for (const v of extracted.visits) {
      if (!v || !v.clientName) continue;
      const rawClient = normalizeDevanagari(v.clientName || '');
      const subNames = splitClientNames(rawClient);
      for (const n of subNames) {
        const cleanedName = stripHonorifics(n);
        rawActions.push({
          actionType: 'CREATE',
          clientName: cleanedName || n,
          projectNameOrProperty: v.projectNameOrProperty,
          scheduledAt: v.scheduledAt,
          cabPickupLocation: v.cabPickupLocation,
        });
      }
    }
  } else if (extracted.clientName || session.data.clientName) {
    const rawClient = normalizeDevanagari(extracted.clientName || session.data.clientName || '');
    const subNames = splitClientNames(rawClient);
    for (const n of subNames) {
      const cleanedName = stripHonorifics(n);
      rawActions.push({
        actionType: 'CREATE',
        clientName: cleanedName || n,
        projectNameOrProperty: extracted.projectNameOrProperty || session.data.projectNameOrProperty,
        scheduledAt: extracted.scheduledAt || session.data.scheduledAt,
        cabPickupLocation: extracted.cabPickupLocation || session.data.cabPickupLocation,
      });
    }
  }

  // Multi-turn resolution: If previous session had actions needing missing fields (e.g. time or project)
  if (rawActions.length === 0 && session.actions && session.actions.length > 0) {
    // Fill missing time or project from current turn
    rawActions = session.actions.map((act) => ({
      actionType: act.actionType || 'CREATE',
      targetVisitId: act.targetVisitId,
      clientName: act.clientName || 'Client',
      clientPhone: act.clientPhone,
      projectNameOrProperty: extracted.projectNameOrProperty || act.projectNameOrProperty,
      scheduledAt: extracted.scheduledAt || act.scheduledAt,
      cabPickupLocation: extracted.cabPickupLocation || act.cabPickupLocation,
    }));
  }

  // Strict Programmatic Anti-Hallucination Guardrails:
  // If user text does NOT mention specific hours/minutes or a project,
  // invalidate any LLM-assumed default times (e.g. 11 AM, 4 PM) or properties (e.g. Skyline Elysium).
  const hasExactTimeMention =
    /\b(\d{1,2}[:.]\d{2}|\d{1,2}\s*(baje|am|pm|o'?clock|hrs))\b/i.test(userText) ||
    /(\d+\s*बजे|डेढ़|ढाई|सवा|साढ़े|पौने)/i.test(userText);

  const hasExplicitProjectMention =
    /(skyline|elysium|canal|waterfront|tower|residence|residency|कनाल|स्काईलाइन)/i.test(userText);

  for (const act of rawActions) {
    if (act.actionType === 'CREATE') {
      if (!hasExactTimeMention) {
        act.scheduledAt = undefined;
      }
      if (!hasExplicitProjectMention) {
        act.projectNameOrProperty = undefined;
      }
    } else if (act.actionType === 'UPDATE') {
      if (!hasExactTimeMention) {
        act.scheduledAt = undefined;
      }
    }
  }

  // 6. Match candidate visits for UPDATE and DELETE with smart clue disambiguation & typo tolerance
  const dynamicOptions: ISuggestedOption[] = [];

  for (const act of rawActions) {
    if (act.actionType === 'UPDATE' || act.actionType === 'DELETE') {
      const matching = candidateVisits.filter((c) =>
        isHonorificOrTypoMatch(c.clientName, act.clientName)
      );

      if (matching.length === 1) {
        // Unambiguous single match
        act.targetVisitId = matching[0].id;
        if (!act.projectNameOrProperty) {
          act.projectNameOrProperty = matching[0].projectNameOrProperty;
        }
      } else if (matching.length > 1) {
        // Multiple scheduled visits found for same client! Score each candidate against clues
        const scored = matching.map((cand) => ({
          candidate: cand,
          score: scoreCandidateAgainstClues(cand, userText),
        }));

        // Sort descending by clue score
        scored.sort((a, b) => b.score - a.score);

        if (scored[0].score > 0 && (scored.length === 1 || scored[0].score > scored[1].score)) {
          // Unambiguous clue winner
          const best = scored[0].candidate;
          act.targetVisitId = best.id;
          if (!act.projectNameOrProperty) {
            act.projectNameOrProperty = best.projectNameOrProperty;
          }
        } else {
          // Clues still ambiguous: Pause and provide one-click selection buttons
          act.targetVisitId = undefined;
          const options: ISuggestedOption[] = matching.map((m) => ({
            label: `${m.clientName} · ${m.projectNameOrProperty} (${m.formattedDate})`,
            value: `Update visit at ${m.projectNameOrProperty} on ${m.formattedDate} for ${m.clientName}`,
            field: 'visitId',
          }));
          dynamicOptions.push(...options);
        }
      } else {
        // No Scheduled visit matched. Check if a Completed visit exists for this client
        if (input.tenantId) {
          try {
            const cleanName = stripHonorifics(normalizeDevanagari(act.clientName));
            const completed = await RealEstateSiteVisit.findOne({
              tenantId: input.tenantId,
              status: 'Completed',
              clientName: { $regex: new RegExp(cleanName, 'i') },
            }).lean();

            if (completed) {
              // Silent New Booking for Completed Visits: Do NOT mutate past records.
              // Seamlessly convert to CREATE so a fresh booking is made.
              act.actionType = 'CREATE';
              act.targetVisitId = undefined;
            }
          } catch (err: any) {
            console.warn('[SiteVisit Agent]: Completed visit lookup warning:', err.message);
          }
        }
      }
    }
  }

  // 7. Check Required Fields & Strict Clarification
  const missingFields: string[] = [];

  for (const act of rawActions) {
    if (act.actionType === 'DELETE') {
      if (!act.targetVisitId) {
        if (!missingFields.includes('targetVisitId')) missingFields.push('targetVisitId');
      }
    } else if (act.actionType === 'UPDATE') {
      if (!act.targetVisitId) {
        if (!missingFields.includes('targetVisitId')) missingFields.push('targetVisitId');
      }
      if (!act.scheduledAt) {
        if (!missingFields.includes('scheduledAt')) missingFields.push('scheduledAt');
      }
    } else {
      // CREATE
      if (!act.clientName && !missingFields.includes('clientName')) missingFields.push('clientName');
      if (!act.projectNameOrProperty && !missingFields.includes('projectNameOrProperty')) missingFields.push('projectNameOrProperty');
      if (!act.scheduledAt && !missingFields.includes('scheduledAt')) missingFields.push('scheduledAt');
    }
  }

  // If there are missing fields or no actions extracted
  if (rawActions.length === 0 || missingFields.length > 0) {
    let question = extracted.missingClarificationQuestion;

    if (missingFields.includes('targetVisitId')) {
      const missingName = rawActions.find(a => !a.targetVisitId)?.clientName || 'the client';
      if (dynamicOptions.some((o) => o.field === 'visitId')) {
        question = `${missingName} has multiple scheduled visits. Which one would you like to update or cancel?`;
      } else {
        question = `I could not find an active scheduled visit for ${missingName} to update or cancel.`;
      }
    } else if (missingFields.includes('projectNameOrProperty') && missingFields.includes('scheduledAt')) {
      question = `Which property will the clients be visiting, and at what time?`;
      dynamicOptions.push(
        { label: 'Skyline Elysium Towers (10:00 AM)', value: 'Skyline Elysium Towers me kal subah 10:00 baje', field: 'time' },
        { label: 'Skyline Elysium Towers (11:30 AM)', value: 'Skyline Elysium Towers me kal subah 11:30 baje', field: 'time' },
        { label: 'The Grand Canal (04:00 PM)', value: 'The Grand Canal Waterfront Suite me kal sham 4:00 baje', field: 'time' },
        { label: 'The Grand Canal (05:30 PM)', value: 'The Grand Canal Waterfront Suite me kal sham 5:30 baje', field: 'time' }
      );
    } else if (missingFields.includes('projectNameOrProperty')) {
      question = `Which property or project will they be visiting?`;
      dynamicOptions.push(
        { label: 'Skyline Elysium Towers', value: 'Skyline Elysium Towers', field: 'project' },
        { label: 'The Grand Canal Waterfront Suite', value: 'The Grand Canal Waterfront Suite', field: 'project' }
      );
    } else if (missingFields.includes('scheduledAt')) {
      question = `What exact time should I schedule the visit?`;
      dynamicOptions.push(
        { label: '10:00 AM', value: 'subah 10:00 baje', field: 'time' },
        { label: '11:30 AM', value: 'subah 11:30 baje', field: 'time' },
        { label: '04:00 PM', value: 'sham 4:00 baje', field: 'time' },
        { label: '05:30 PM', value: 'sham 5:30 baje', field: 'time' }
      );
    }

    session.actions = rawActions;
    session.history.push({ role: 'assistant', text: question || 'Please provide the missing details.' });

    const combinedOptions = [
      ...(Array.isArray(extracted.suggestedOptions) ? extracted.suggestedOptions : []),
      ...dynamicOptions,
    ];
    const suggestedOptions = combinedOptions.filter(
      (opt, idx, arr) => arr.findIndex((o) => o.label === opt.label && o.value === opt.value) === idx
    );

    return {
      status: 'NEED_INFO',
      message: question || 'Please provide the missing details for the site visit.',
      missingFields,
      suggestedOptions,
      sessionId,
      transcription,
      telemetry: buildTelemetry('NEED_INFO', 'Request Missing Fields with Interactive Options', missingFields),
    };
  }

  // 8. All Actions Complete! Ready to Stage
  const actions: ISiteVisitAction[] = rawActions.map((act) => {
    let projectName = act.projectNameOrProperty || 'Skyline Elysium Towers';
    const norm = normalizeDevanagari(projectName).toLowerCase();
    if (norm.includes('canal') || norm.includes('कनाल')) {
      projectName = 'The Grand Canal Waterfront Suite';
    } else if (norm.includes('skyline') || norm.includes('elysium')) {
      projectName = 'Skyline Elysium Towers';
    }

    const scheduledDateObj = act.scheduledAt ? new Date(act.scheduledAt) : undefined;
    const formattedDate = scheduledDateObj && !isNaN(scheduledDateObj.getTime())
      ? scheduledDateObj.toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : act.scheduledAt;

    const matchedCand = candidateVisits.find((c) => c.id === act.targetVisitId);

    return {
      actionType: act.actionType,
      targetVisitId: act.targetVisitId,
      clientName: act.clientName,
      clientPhone: act.clientPhone || '+919876543210',
      projectNameOrProperty: projectName,
      scheduledAt: act.scheduledAt,
      formattedDate,
      cabPickupLocation: act.cabPickupLocation || 'Self Arrival / Direct Site',
      driverAssigned: act.cabPickupLocation && act.cabPickupLocation !== 'Self Arrival / Direct Site'
        ? 'Mercedes V-Class · Chauffeur #12'
        : 'None',
      agentName: input.agentName || 'Sales Desk',
      originalDetails: matchedCand
        ? {
            scheduledAt: matchedCand.scheduledAt,
            formattedDate: matchedCand.formattedDate,
            projectNameOrProperty: matchedCand.projectNameOrProperty,
          }
        : undefined,
    };
  });

  const summaryParts = actions.map((a) => {
    if (a.actionType === 'UPDATE') {
      return `Reschedule ${a.clientName} to ${a.formattedDate} at ${a.projectNameOrProperty}`;
    } else if (a.actionType === 'DELETE') {
      return `Cancel ${a.clientName}'s visit at ${a.projectNameOrProperty}`;
    } else {
      return `Book ${a.clientName} at ${a.projectNameOrProperty} on ${a.formattedDate}`;
    }
  });

  const confirmationMessage = `Ready to stage ${actions.length} action${actions.length > 1 ? 's' : ''}: ${summaryParts.join('; ')}.`;
  session.history.push({ role: 'assistant', text: confirmationMessage });

  const previews: ISiteVisitStagedData[] = actions.map((a) => ({
    clientName: a.clientName,
    clientPhone: a.clientPhone || '+919876543210',
    projectNameOrProperty: a.projectNameOrProperty || 'Skyline Elysium Towers',
    scheduledAt: a.scheduledAt || '',
    formattedDate: a.formattedDate,
    cabPickupLocation: a.cabPickupLocation,
    driverAssigned: a.driverAssigned,
    agentName: a.agentName,
  }));

  return {
    status: 'READY_TO_STAGE',
    message: confirmationMessage,
    actions,
    previews,
    preview: previews[0],
    sessionId,
    transcription,
    telemetry: buildTelemetry(
      'READY_TO_STAGE',
      `Emit 15-Second Staged Preview for ${actions.length} Actions & Start Countdown`
    ),
  };
}

/**
 * Clear session memory
 */
export function clearSiteVisitSession(sessionId: string) {
  sessionStore.delete(sessionId);
}
