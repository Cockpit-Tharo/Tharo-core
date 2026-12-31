import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { recordWeddingAiUsage } from '../models/WeddingAiUsageLedger';

export const WEDDING_OCR_MAX_BYTES = 10 * 1024 * 1024; // 10 MB hard ceiling

export const OcrSensitiveRegionSchema = z.object({
  xPct: z.number().min(0).max(100),
  yPct: z.number().min(0).max(100),
  wPct: z.number().min(0).max(100),
  hPct: z.number().min(0).max(100),
  label: z.enum(['id_number', 'qr_code', 'mrz']),
});

export const OcrTicketExtractSchema = z.object({
  mode: z.enum(['flight', 'train', 'bus', 'other']),
  direction: z.enum(['arrival', 'departure', 'roundtrip']).default('arrival'),
  carrier: z.string().trim().max(100).optional(),
  flightOrTrainNumber: z.string().trim().max(60).optional(),
  originCity: z.string().trim().max(100).optional(),
  destinationCity: z.string().trim().max(100).optional(),
  terminalOrStation: z.string().trim().max(100).optional(),
  pnrOrBookingRef: z.string().trim().max(40).optional(),
  localDepartureIso: z.string().trim().max(64).optional(),
  localArrivalIso: z.string().trim().max(64).optional(),
  bookingStatus: z.enum(['confirmed', 'rac', 'waitlisted', 'cancelled', 'unknown']).optional(),
  bookingStatusDetail: z.string().trim().max(60).optional(),
  passengerNames: z.array(z.string().trim().max(120)).max(20).default([]),
  isFinalLegToDestination: z.boolean().optional(),
  confidence: z.number().min(0).max(1).optional(),
});

export const OcrIdProofExtractSchema = z.object({
  idType: z.enum(['aadhaar_masked', 'pan', 'passport', 'driving_license', 'voter_id', 'other']),
  holderName: z.string().trim().max(120).optional(),
  dateOfBirth: z.string().trim().max(20).optional(),
  age: z.number().int().min(0).max(120).optional(),
  gender: z.enum(['male', 'female', 'other']).optional(),
  idNumber: z.string().trim().max(64).optional(),
  last4Digits: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z]{4}$/)
    .optional(),
  isAlreadyMasked: z.boolean().default(false),
  pageIndex: z.number().int().min(1).max(40).optional(),
  confidence: z.number().min(0).max(1).optional(),
  sensitiveRegions: z.array(OcrSensitiveRegionSchema).max(12).default([]),
});

export const WeddingOcrResultSchema = z.object({
  documentClass: z.enum(['travel_ticket', 'id_doc', 'mixed', 'other']),
  confidence: z.number().min(0).max(1),
  ticket: OcrTicketExtractSchema.optional(),
  tickets: z.array(OcrTicketExtractSchema).max(12).optional(),
  idProof: OcrIdProofExtractSchema.optional(),
  idProofs: z.array(OcrIdProofExtractSchema).max(12).optional(),
});

export type OcrTicketExtract = z.infer<typeof OcrTicketExtractSchema>;
export type OcrIdProofExtract = z.infer<typeof OcrIdProofExtractSchema>;
export type WeddingOcrResult = z.infer<typeof WeddingOcrResultSchema>;

export interface WeddingOcrClassifyInput {
  buffer: Buffer;
  mimeType: string;
  fileName?: string;
  caption?: string;
  venueCity?: string;
  venueTimezone?: string;
  extractFullIdNumber?: boolean;
}

export interface IWeddingOcrAdapter {
  readonly adapterName: string;
  classifyAndExtract(input: WeddingOcrClassifyInput): Promise<WeddingOcrResult>;
}

const GEMINI_TICKET_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    mode: { type: Type.STRING, enum: ['flight', 'train', 'bus', 'other'] },
    direction: { type: Type.STRING, enum: ['arrival', 'departure', 'roundtrip'] },
    carrier: {
      type: Type.STRING,
      nullable: true,
      description: 'Airline, rail operator (e.g. Indian Railways), or bus operator name.',
    },
    flightOrTrainNumber: {
      type: Type.STRING,
      nullable: true,
      description: 'Flight number, train number + train name (e.g. 12133 MANGALURU EXP), or bus service no. Null if unreserved.',
    },
    originCity: {
      type: Type.STRING,
      nullable: true,
      description: 'Short boarding city or station name only (no commentary).',
    },
    destinationCity: {
      type: Type.STRING,
      nullable: true,
      description: 'Short arrival city or station name only (no KM distance or extra commentary).',
    },
    terminalOrStation: {
      type: Type.STRING,
      nullable: true,
      description: 'Short terminal, railway station code/name, or bus stand/boarding point name only.',
    },
    pnrOrBookingRef: {
      type: Type.STRING,
      nullable: true,
      description:
        'Booking reference: 6-char Flight PNR, 10-digit IRCTC Train PNR, UTS No., or Bus Ticket/PNR ID (never payment card/GST/phone numbers). Null if not shown.',
    },
    localDepartureIso: {
      type: Type.STRING,
      nullable: true,
      description: 'Departure or ticket issue date-time in YYYY-MM-DDTHH:mm (or YYYY-MM-DD if only date is printed). Always extract if any journey/issue date-time is visible.',
    },
    localArrivalIso: {
      type: Type.STRING,
      nullable: true,
      description: 'Arrival date-time at destination in YYYY-MM-DDTHH:mm (24h). Null only if not printed.',
    },
    bookingStatus: {
      type: Type.STRING,
      enum: ['confirmed', 'rac', 'waitlisted', 'cancelled', 'unknown'],
      nullable: true,
      description:
        'Ticket confirmation status from Current Status / Booking Status (use Current Status first): "confirmed" for CNF/Confirmed/HK/booked seat, "rac" for RAC, "waitlisted" for WL/GNWL/RLWL/PQWL/TQWL/RQWL/Waitlist, "cancelled" for CAN/Cancelled, or "unknown" if unreserved/not printed.',
    },
    bookingStatusDetail: {
      type: Type.STRING,
      nullable: true,
      description: 'Exact short printed current/booking status token if shown, e.g. "CNF/S5/22/UB", "WL 14", "RAC 8", or null.',
    },
    passengerNames: { type: Type.ARRAY, items: { type: Type.STRING } },
    isFinalLegToDestination: { type: Type.BOOLEAN, nullable: true },
    confidence: { type: Type.NUMBER },
  },
  required: [
    'mode',
    'direction',
    'carrier',
    'flightOrTrainNumber',
    'originCity',
    'destinationCity',
    'terminalOrStation',
    'pnrOrBookingRef',
    'localDepartureIso',
    'localArrivalIso',
    'bookingStatus',
    'bookingStatusDetail',
    'passengerNames',
    'confidence',
  ],
};

const GEMINI_ID_PROOF_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    idType: {
      type: Type.STRING,
      enum: ['aadhaar_masked', 'pan', 'passport', 'driving_license', 'voter_id', 'other'],
    },
    holderName: { type: Type.STRING, nullable: true },
    dateOfBirth: {
      type: Type.STRING,
      nullable: true,
      description: 'Date of birth in YYYY-MM-DD (or YYYY if only Year of Birth is printed). Null if absent.',
    },
    age: {
      type: Type.INTEGER,
      nullable: true,
      description: 'Age in full years (calculated from DOB or printed on card). Null if unknown.',
    },
    gender: {
      type: Type.STRING,
      enum: ['male', 'female', 'other'],
      nullable: true,
      description: 'Gender printed on ID ("male", "female", or "other"). Null if not printed (e.g. PAN cards do not print gender).',
    },
    idNumber: {
      type: Type.STRING,
      nullable: true,
      description:
        'Full ID number (Aadhaar 12 digits, PAN 10 chars e.g. ABCDE1234F, Passport, DL, Voter ID) ONLY when permitted by the wedding privacy setting; otherwise null.',
    },
    last4Digits: { type: Type.STRING, nullable: true },
    isAlreadyMasked: { type: Type.BOOLEAN },
    pageIndex: { type: Type.INTEGER, nullable: true },
    confidence: { type: Type.NUMBER },
    sensitiveRegions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          xPct: { type: Type.NUMBER },
          yPct: { type: Type.NUMBER },
          wPct: { type: Type.NUMBER },
          hPct: { type: Type.NUMBER },
          label: { type: Type.STRING, enum: ['id_number', 'qr_code', 'mrz'] },
        },
        required: ['xPct', 'yPct', 'wPct', 'hPct', 'label'],
      },
    },
  },
  required: [
    'idType',
    'holderName',
    'dateOfBirth',
    'age',
    'gender',
    'idNumber',
    'last4Digits',
    'isAlreadyMasked',
    'confidence',
    'sensitiveRegions',
  ],
};

const GEMINI_OCR_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    documentClass: {
      type: Type.STRING,
      enum: ['travel_ticket', 'id_doc', 'mixed', 'other'],
    },
    confidence: { type: Type.NUMBER },
    tickets: { type: Type.ARRAY, items: GEMINI_TICKET_SCHEMA },
    idProofs: { type: Type.ARRAY, items: GEMINI_ID_PROOF_SCHEMA },
  },
  required: ['documentClass', 'confidence'],
};

function clampNumber(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function normalizeConfidenceScore(raw: any, fallback = 0.5): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  if (n > 1 && n <= 100) return clampNumber(n / 100, 0, 1);
  return clampNumber(n, 0, 1);
}

const OCR_PLACEHOLDER_VALUES = new Set([
  'not specified',
  'not mentioned',
  'not available',
  'not printed',
  'not applicable',
  'unknown',
  'unnamed',
  'unlisted',
  'none',
  'null',
  'n/a',
  'na',
  'nil',
  '-',
  '--',
  'tbd',
]);

function cleanOptionalString(val: any, maxLen: number): string | undefined {
  if (val === null || val === undefined) return undefined;
  const s = String(val).trim();
  if (!s) return undefined;
  if (OCR_PLACEHOLDER_VALUES.has(s.toLowerCase())) return undefined;
  return s.slice(0, maxLen);
}

function cleanStationOrCity(val: any, maxLen: number): string | undefined {
  const cleaned = cleanOptionalString(val, 240);
  if (!cleaned) return undefined;
  let stripped = cleaned.replace(/\s*\((?:Destination\s*City|Arrival\s*City|Origin\s*City|Venue\s*City)[^)]*\)?/gi, '').trim();
  stripped = stripped.replace(/\s+KM\s*\d+\s*$/i, '').trim();
  stripped = stripped.replace(/\bK\s+M\s*\d+\s*$/i, 'K').trim();
  stripped = stripped.replace(/[\s,;-]+$/, '').trim();
  return (stripped || cleaned).slice(0, maxLen);
}

function normalizeSensitiveRegion(raw: any): {
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  label: 'id_number' | 'qr_code' | 'mrz';
} | null {
  if (!raw || typeof raw !== 'object') return null;
  let x = Number(raw.xPct);
  let y = Number(raw.yPct);
  let w = Number(raw.wPct);
  let h = Number(raw.hPct);
  if (![x, y, w, h].every((v) => Number.isFinite(v))) return null;

  // Gemini Vision frequently returns normalized 0-1000 coordinates even when 0-100% is requested.
  const maxVal = Math.max(x, y, w, h);
  if (maxVal > 100 && maxVal <= 1000) {
    x = x / 10;
    y = y / 10;
    w = w / 10;
    h = h / 10;
  } else if (maxVal > 1000) {
    // Discard raw pixel coords; defensive masker will add standard redaction bands.
    return null;
  }

  x = clampNumber(x, 0, 100);
  y = clampNumber(y, 0, 100);
  w = clampNumber(w, 0, 100);
  h = clampNumber(h, 0, 100);
  if (w <= 0 || h <= 0) return null;

  const rawLabel = String(raw.label || 'id_number').trim().toLowerCase();
  const label: 'id_number' | 'qr_code' | 'mrz' =
    rawLabel === 'qr_code' ? 'qr_code' : rawLabel === 'mrz' ? 'mrz' : 'id_number';

  return { xPct: x, yPct: y, wPct: w, hPct: h, label };
}

function normalizeDobString(raw: any): string | undefined {
  const s = cleanOptionalString(raw, 30);
  if (!s) return undefined;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${String(Number(dmy[2])).padStart(2, '0')}-${String(Number(dmy[1])).padStart(2, '0')}`;
  }
  const yob = s.match(/\b(19\d{2}|20[0-2]\d)\b/);
  if (yob) return yob[1];
  return s;
}

function computeAgeFromDobOrRaw(dob: string | undefined, rawAge: any): number | undefined {
  const n = Number(rawAge);
  if (Number.isFinite(n) && n >= 0 && n <= 120) return Math.round(n);
  if (!dob) return undefined;
  const m = dob.match(/^(\d{4})(?:-(\d{2})-(\d{2}))?/);
  if (!m) return undefined;
  const birthYear = Number(m[1]);
  const birthMonth = m[2] ? Number(m[2]) : 1;
  const birthDay = m[3] ? Number(m[3]) : 1;
  const now = new Date();
  let age = now.getUTCFullYear() - birthYear;
  if (m[2] && m[3]) {
    const curMonth = now.getUTCMonth() + 1;
    const curDay = now.getUTCDate();
    if (curMonth < birthMonth || (curMonth === birthMonth && curDay < birthDay)) {
      age -= 1;
    }
  }
  return age >= 0 && age <= 120 ? age : undefined;
}

function normalizeGenderString(raw: any): 'male' | 'female' | 'other' | undefined {
  const s = cleanOptionalString(raw, 20)?.toLowerCase();
  if (!s) return undefined;
  if (s === 'm' || s.startsWith('male') || s.includes('पुरुष')) return 'male';
  if (s === 'f' || s.startsWith('female') || s.includes('महिला')) return 'female';
  if (s === 'other' || s === 'transgender' || s === 't') return 'other';
  return undefined;
}

function sanitizeIdProofObject(idObj: any, opts: { extractFullIdNumber?: boolean } = {}): any {
  if (!idObj || typeof idObj !== 'object') return undefined;
  const out: any = { ...idObj };
  const validIdTypes = new Set(['aadhaar_masked', 'pan', 'passport', 'driving_license', 'voter_id', 'other']);
  out.idType = validIdTypes.has(String(out.idType || '').toLowerCase())
    ? String(out.idType).toLowerCase()
    : 'other';
  out.holderName = cleanOptionalString(out.holderName, 120);
  out.dateOfBirth = normalizeDobString(out.dateOfBirth);
  out.age = computeAgeFromDobOrRaw(out.dateOfBirth, out.age);
  if (out.age === undefined) delete out.age;
  out.gender = normalizeGenderString(out.gender);
  if (!out.gender) delete out.gender;
  out.isAlreadyMasked = Boolean(out.isAlreadyMasked);

  const cleanedIdNum = cleanOptionalString(out.idNumber, 64);
  if (opts.extractFullIdNumber && cleanedIdNum && !/^[X*\s-]+$/i.test(cleanedIdNum)) {
    out.idNumber = cleanedIdNum.toUpperCase().replace(/\s+/g, ' ').trim();
  } else {
    delete out.idNumber;
  }

  const rawLast4Source = out.last4Digits ?? cleanedIdNum;
  if (rawLast4Source !== undefined && rawLast4Source !== null) {
    const cleaned = String(rawLast4Source).replace(/[^0-9A-Za-z]/g, '');
    if (cleaned.length >= 4) {
      out.last4Digits = cleaned.slice(-4);
    } else {
      delete out.last4Digits;
    }
  } else {
    delete out.last4Digits;
  }

  if (out.pageIndex !== undefined && out.pageIndex !== null) {
    const p = Math.round(Number(out.pageIndex));
    out.pageIndex = Number.isFinite(p) && p >= 1 ? clampNumber(p, 1, 40) : 1;
  } else {
    delete out.pageIndex;
  }

  if (out.confidence !== undefined && out.confidence !== null) {
    out.confidence = normalizeConfidenceScore(out.confidence, 0.85);
  } else {
    delete out.confidence;
  }

  out.sensitiveRegions = Array.isArray(out.sensitiveRegions)
    ? out.sensitiveRegions.map(normalizeSensitiveRegion).filter(Boolean).slice(0, 12)
    : [];

  return out;
}

function normalizeTicketBookingStatus(
  rawStatus: any,
  rawDetail: any
): {
  bookingStatus: 'confirmed' | 'rac' | 'waitlisted' | 'cancelled' | 'unknown';
  bookingStatusDetail?: string;
} {
  const detail = cleanOptionalString(rawDetail, 60);
  const statusStr = String(rawStatus || '').trim().toLowerCase();
  const combined = `${statusStr} ${String(detail || '').toLowerCase()}`.trim();

  if (/\b(can|cancelled|canceled)\b/.test(combined) || statusStr === 'cancelled') {
    return { bookingStatus: 'cancelled', bookingStatusDetail: detail };
  }
  if (
    /\b(wl|gnwl|rlwl|pqwl|tqwl|rqwl|ckwl|waitlist|waitlisted|standby|rq)\b/.test(combined) ||
    /(?:^|[/\s-])wl\s*\d*/i.test(combined)
  ) {
    return { bookingStatus: 'waitlisted', bookingStatusDetail: detail };
  }
  if (/\brac\b/.test(combined)) {
    return { bookingStatus: 'rac', bookingStatusDetail: detail };
  }
  if (
    statusStr === 'confirmed' ||
    /\b(cnf|confirmed|confirm|hk\d*|ok|booked)\b/.test(combined)
  ) {
    return { bookingStatus: 'confirmed', bookingStatusDetail: detail };
  }
  return { bookingStatus: 'unknown', bookingStatusDetail: detail };
}

function sanitizeTicketObject(tkObj: any): any {
  if (!tkObj || typeof tkObj !== 'object') return undefined;
  const out: any = { ...tkObj };
  const validModes = new Set(['flight', 'train', 'bus', 'other']);
  const validDirs = new Set(['arrival', 'departure', 'roundtrip']);
  out.mode = validModes.has(String(out.mode || '').toLowerCase())
    ? String(out.mode).toLowerCase()
    : 'other';
  out.direction = validDirs.has(String(out.direction || '').toLowerCase())
    ? String(out.direction).toLowerCase()
    : 'arrival';
  out.carrier = cleanOptionalString(out.carrier, 100);
  out.flightOrTrainNumber = cleanOptionalString(out.flightOrTrainNumber, 60);
  if (out.mode === 'train' && !out.carrier) {
    out.carrier = 'Indian Railways';
  }
  out.originCity = cleanStationOrCity(out.originCity, 100);
  out.destinationCity = cleanStationOrCity(out.destinationCity, 100);
  out.terminalOrStation = cleanStationOrCity(out.terminalOrStation, 100);
  out.pnrOrBookingRef = cleanOptionalString(out.pnrOrBookingRef, 40);
  if (out.pnrOrBookingRef) {
    out.pnrOrBookingRef = out.pnrOrBookingRef.replace(/^(?:PNR|UTS\s*NO\.?|BOOKING\s*ID)\s*[:#-]?\s*/i, '').trim() || undefined;
  }
  if (!out.destinationCity && out.terminalOrStation && out.mode !== 'flight' && !/^terminal\b/i.test(out.terminalOrStation)) {
    out.destinationCity = out.terminalOrStation;
  }
  out.localDepartureIso = cleanOptionalString(out.localDepartureIso, 64);
  out.localArrivalIso = cleanOptionalString(out.localArrivalIso, 64);
  const normStatus = normalizeTicketBookingStatus(out.bookingStatus, out.bookingStatusDetail);
  out.bookingStatus = normStatus.bookingStatus;
  if (normStatus.bookingStatusDetail) out.bookingStatusDetail = normStatus.bookingStatusDetail;
  else delete out.bookingStatusDetail;
  out.passengerNames = Array.isArray(out.passengerNames)
    ? out.passengerNames
        .map((n: any) => cleanOptionalString(n, 120))
        .filter((n: any): n is string => Boolean(n))
        .slice(0, 20)
    : [];
  if (out.isFinalLegToDestination === null || out.isFinalLegToDestination === undefined) {
    delete out.isFinalLegToDestination;
  } else {
    out.isFinalLegToDestination = Boolean(out.isFinalLegToDestination);
  }
  if (out.confidence !== undefined && out.confidence !== null) {
    out.confidence = normalizeConfidenceScore(out.confidence, 0.85);
  } else {
    delete out.confidence;
  }
  return out;
}

/**
 * Normalizes real-world Gemini Vision JSON outputs before strict Zod validation:
 * - Rescales 0-1000 vision bounding box coordinates -> 0-100 percentages
 * - Rescales 0-100 confidence scores -> 0-1
 * - Strips null/empty optional strings & truncates verbose fields safely
 * - Strictly enforces max 4 trailing characters on `last4Digits`
 */
export function normalizeRawGeminiOcrPayload(
  raw: any,
  opts: { extractFullIdNumber?: boolean } = {}
): any {
  if (!raw || typeof raw !== 'object') return raw;
  const out: any = { ...raw };
  const validClasses = new Set(['travel_ticket', 'id_doc', 'mixed', 'other']);
  out.documentClass = validClasses.has(String(out.documentClass || ''))
    ? out.documentClass
    : 'other';
  out.confidence = normalizeConfidenceScore(out.confidence, 0.5);

  if (out.ticket) out.ticket = sanitizeTicketObject(out.ticket);
  else delete out.ticket;

  if (Array.isArray(out.tickets)) {
    const cleanedTickets = out.tickets.map(sanitizeTicketObject).filter(Boolean).slice(0, 12);
    if (cleanedTickets.length > 0) out.tickets = cleanedTickets;
    else delete out.tickets;
  } else {
    delete out.tickets;
  }

  if (out.idProof) out.idProof = sanitizeIdProofObject(out.idProof, opts);
  else delete out.idProof;

  if (Array.isArray(out.idProofs)) {
    const cleanedIds = out.idProofs
      .map((item: any) => sanitizeIdProofObject(item, opts))
      .filter(Boolean)
      .slice(0, 12);
    if (cleanedIds.length > 0) out.idProofs = cleanedIds;
    else delete out.idProofs;
  } else {
    delete out.idProofs;
  }

  return out;
}

function normalizeMultiDocOcrResult(raw: WeddingOcrResult): WeddingOcrResult {
  const tickets = Array.isArray(raw.tickets) && raw.tickets.length > 0
    ? raw.tickets
    : raw.ticket
    ? [raw.ticket]
    : [];
  const idProofs = Array.isArray(raw.idProofs) && raw.idProofs.length > 0
    ? raw.idProofs
    : raw.idProof
    ? [raw.idProof]
    : [];
  return {
    ...raw,
    ticket: raw.ticket || tickets[0],
    tickets: tickets.length > 0 ? tickets : undefined,
    idProof: raw.idProof || idProofs[0],
    idProofs: idProofs.length > 0 ? idProofs : undefined,
  };
}

const MAX_CONCURRENT_OCR_CALLS = 2;
let activeOcrCalls = 0;
const ocrWaitQueue: Array<() => void> = [];

async function withOcrConcurrencySlot<T>(fn: () => Promise<T>): Promise<T> {
  if (activeOcrCalls >= MAX_CONCURRENT_OCR_CALLS) {
    await new Promise<void>((resolve) => ocrWaitQueue.push(resolve));
  }
  activeOcrCalls += 1;
  try {
    return await fn();
  } finally {
    activeOcrCalls = Math.max(0, activeOcrCalls - 1);
    const next = ocrWaitQueue.shift();
    if (next) next();
  }
}

function isRetryableOcrError(err: any): boolean {
  const status = Number(err?.status || err?.response?.status || err?.code || 0);
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) return true;
  const msg = String(err?.message || '').toLowerCase();
  return (
    msg.includes('timeout') ||
    msg.includes('temporar') ||
    msg.includes('overloaded') ||
    msg.includes('recitation') ||
    msg.includes('max_tokens') ||
    msg.includes('empty ocr')
  );
}

function assertSupportedOcrInput(input: WeddingOcrClassifyInput): string {
  if (!Buffer.isBuffer(input.buffer) || input.buffer.length === 0) {
    const err: any = new Error('Empty document buffer cannot be scanned.');
    err.status = 400;
    throw err;
  }
  if (input.buffer.length > WEDDING_OCR_MAX_BYTES) {
    const err: any = new Error('File exceeds the 10 MB document scan limit.');
    err.status = 413;
    throw err;
  }
  const mime = String(input.mimeType || '').trim().toLowerCase();
  if (mime.startsWith('audio/')) {
    const err: any = new Error('Audio files are strictly excluded from document scanning.');
    err.status = 403;
    err.code = 'AUDIO_DOWNLOAD_FORBIDDEN';
    throw err;
  }
  if (mime === 'image/jpg') return 'image/jpeg';
  if (['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain'].includes(mime)) return mime;
  const err: any = new Error(`Unsupported document type for OCR: ${mime || 'unknown'}`);
  err.status = 415;
  throw err;
}

/**
 * Live Multimodal Gemini OCR Adapter reusing `GEMINI_API_KEY` from `kernel-os`.
 * Enforces `responseMimeType: 'application/json'`, explicit `responseSchema`,
 * `finishReason === 'STOP'`, Zod runtime validation, bounded concurrency (2), and retry/backoff.
 */
export class GeminiWeddingOcrAdapter implements IWeddingOcrAdapter {
  readonly adapterName = 'gemini_multimodal_wedding_ocr';

  async classifyAndExtract(input: WeddingOcrClassifyInput): Promise<WeddingOcrResult> {
    const normalizedMime = assertSupportedOcrInput(input);
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      const err: any = new Error('GEMINI_API_KEY is not configured for live document OCR.');
      err.status = 503;
      throw err;
    }
    const model = (process.env.WEDDING_OCR_MODEL || 'gemini-3.1-flash-lite').trim();
    const ai = new GoogleGenAI({ apiKey });

    const extractFullId = Boolean(input.extractFullIdNumber);
    const promptText = [
      'You are a strict document classifier & structured extractor for an Indian destination wedding concierge.',
      'Classify this document as exactly one of: "travel_ticket", "id_doc", "mixed" (if a PDF contains BOTH ticket(s) and government ID(s)), or "other".',
      extractFullId
        ? 'ID EXTRACTION MODE (UNMASKED AUTHORIZED): For Government ID documents, extract `idNumber` faithfully (full Aadhaar/PAN/Passport/DL/Voter ID number as printed) AND `last4Digits`, `dateOfBirth`, `age`, and `gender`.'
        : 'PRIVACY RULE: NEVER output any full Aadhaar, Passport, PAN, Voter ID, or Driving Licence number! Set `idNumber: null` and only output `last4Digits` (exactly 4 trailing chars) if visible.',
      `Venue City: ${input.venueCity || 'India'}. Venue Timezone: ${input.venueTimezone || 'Asia/Kolkata'}.`,
      input.fileName ? `Filename hint: ${input.fileName}` : '',
      input.caption ? `Sender caption: ${input.caption}` : '',
      'TRAVEL TICKET RULES (Flights: IndiGo/Air India/Akasa/Emirates/international; Trains: IRCTC; Buses: RedBus/IntrCity/VRL/Volvo/RSRTC/intercity coach):',
      '- Populate `tickets[]` concisely with only the distinct journey/leg(s) needed for wedding hospitality (omit `idProofs` for tickets unless `mixed`).',
      '- CONNECTING LEGS (Arrival): If a guest has connecting legs (e.g. DEL -> BOM -> Venue City), extract ONLY the FINAL leg that arrives at Venue City (whichever reaches the destination last) and set `isFinalLegToDestination: true`.',
      '- CONNECTING LEGS (Optional Departure): If a return/departure itinerary is present with connecting legs, extract ONLY the FIRST leg departing from Venue City.',
      '- ROUND-TRIP PDFs: Emit 2 separate entries in `tickets[]` — one with `direction: "arrival"` and one with `direction: "departure"`.',
      '- MULTI-PERSON / MULTI-FLIGHT PDFs: List every passenger full name printed on each ticket in `passengerNames[]`. If different family members are on different flights/trains/buses in the same PDF, emit separate entries in `tickets[]` with each leg\'s exact `passengerNames[]`.',
      '- LOCATIONS (CRITICAL): Always populate BOTH `originCity` (source/boarding station, city, or airport printed on the ticket) AND `destinationCity` (destination/arrival station, city, or airport printed on the ticket), excluding any trailing distance markers (e.g. KM numbers). Also set `terminalOrStation` to the arrival terminal (e.g. T1/T2/T3), railway station, or bus boarding/dropping stand.',
      '- PNR & CARRIER RULES BY TICKET TYPE: Extract `pnrOrBookingRef` on EVERY ticket type when printed (Flights: 6-char PNR/Booking Ref; IRCTC Trains: 10-digit PNR; Unreserved UTS/ATVM: UTS No.; Buses: Ticket/PNR No.). Never confuse bank card numbers or GSTIN with PNR. For Indian Railways / UTS / IRCTC rail tickets set `carrier: "Indian Railways"`; for Flights/Buses extract airline or operator (IndiGo, Air India, RedBus, IntrCity, etc.). Never output placeholders like "Not specified", "Unknown", or "N/A".',
      '- TIMESTAMPS (IMPORTANT): Output `localDepartureIso` and `localArrivalIso` as `YYYY-MM-DDTHH:mm` in the Venue Timezone. On unreserved rail/ATVM/UTS or bus tickets, inspect footer and header lines carefully for the printed ticket issue or journey date-time (DD/MM/YYYY HH:mm) and put that timestamp into `localDepartureIso`.',
      '- TICKET CONFIRMATION STATUS: Check Current Status / Booking Status (prefer Current Status if both appear). Set `bookingStatus` to "confirmed" (CNF / Confirmed seat / flight HK), "rac" (RAC), "waitlisted" (WL / GNWL / RLWL / PQWL / TQWL / Standby), "cancelled" (CAN / Cancelled), or "unknown" (unreserved/not printed), and capture the compact status/seat code in `bookingStatusDetail` (e.g. CNF/S5/22/UB, WL 14, Seat 12A).',
      'GOVERNMENT ID PROOF RULES (Aadhaar, PAN Card, Passport, Driving Licence, Voter ID):',
      '- Populate `idProofs[]` concisely with one entry per distinct ID card/person found in the file (omit `tickets` for IDs unless `mixed`).',
      '- For multi-page PDFs with multiple family members\' IDs, set 1-based `pageIndex` for each ID card so each page can be split and handled separately.',
      '- Set `idType` ("aadhaar_masked" for Aadhaar, "pan" for PAN card, "passport", "driving_license", "voter_id", or "other").',
      '- Always extract `holderName` (printed guest name, NOT father/husband name on PAN — pick the cardholder\'s own name above DOB!), `dateOfBirth` (YYYY-MM-DD or YYYY), `age` (calculated from DOB if needed), `gender` ("male", "female", or "other" if shown), `last4Digits` (4 trailing chars), `isAlreadyMasked`, and `sensitiveRegions[]` (0-100% boxes over first 8 Aadhaar/PAN digits, QR code, and passport MRZ).',
      'For casual photos, memes, selfies, menus, or unrelated PDFs: return documentClass="other". Keep JSON compact without redundant repetition.',
      'Set confidence conservatively between 0 and 1.',
    ]
      .filter(Boolean)
      .join('\n');

    return withOcrConcurrencySlot(async () => {
      let lastErr: any;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: [
              {
                role: 'user',
                parts: [
                  { text: promptText },
                  normalizedMime === 'text/plain'
                    ? {
                        text: `GUEST WHATSAPP TRAVEL MESSAGE:\n${input.buffer.toString('utf8').slice(0, 2000)}`,
                      }
                    : {
                        inlineData: {
                          mimeType: normalizedMime,
                          data: input.buffer.toString('base64'),
                        },
                      },
                ],
              },
            ],
            config: {
              temperature: attempt === 0 ? 0 : 0.2,
              maxOutputTokens: attempt === 0 ? 4096 : 6144,
              thinkingConfig: { thinkingBudget: 0 },
              responseMimeType: 'application/json',
              responseSchema: GEMINI_OCR_RESPONSE_SCHEMA as any,
            },
          });

          void recordWeddingAiUsage({
            feature: 'ocr',
            model,
            usageMetadata: (response as any)?.usageMetadata,
          });

          const finishReason = (response as any)?.candidates?.[0]?.finishReason;
          const rawText = String(response.text || '').trim();
          if (finishReason && finishReason !== 'STOP') {
            if (
              (finishReason === 'RECITATION' || finishReason === 'MAX_TOKENS') &&
              rawText.startsWith('{') &&
              rawText.endsWith('}')
            ) {
              const recovered = normalizeRawGeminiOcrPayload(JSON.parse(rawText), {
                extractFullIdNumber: extractFullId,
              });
              return normalizeMultiDocOcrResult(WeddingOcrResultSchema.parse(recovered));
            }
            console.warn(
              `[Wedding Gemini OCR Non-STOP] attempt=${attempt + 1} finishReason=${String(
                finishReason
              )} chars=${rawText.length}`
            );
            throw new Error(`OCR response did not finish cleanly (finishReason=${String(finishReason)}).`);
          }
          if (!rawText) {
            throw new Error('Empty OCR JSON payload returned from model.');
          }
          const parsedJson = normalizeRawGeminiOcrPayload(JSON.parse(rawText), {
            extractFullIdNumber: extractFullId,
          });
          return normalizeMultiDocOcrResult(WeddingOcrResultSchema.parse(parsedJson));
        } catch (err: any) {
          lastErr = err;
          if (attempt < 2 && isRetryableOcrError(err)) {
            await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
            continue;
          }
          throw err;
        }
      }
      throw lastErr || new Error('OCR classification failed.');
    });
  }
}

/**
 * Deterministic Mock OCR Adapter for CI, stress tests, and local dev without `GEMINI_API_KEY`.
 * Reads hints strictly from `fileName`, `caption`, and bounded ASCII metadata inside `buffer`.
 */
function decodePdfHexMetadata(rawLatin1: string): string {
  const parts: string[] = [];
  const hexRe = /<FEFF([0-9A-Fa-f]{4,2048})>/g;
  let m: RegExpExecArray | null;
  while ((m = hexRe.exec(rawLatin1)) !== null) {
    const hex = m[1];
    let decoded = '';
    for (let i = 0; i + 3 < hex.length; i += 4) {
      const code = parseInt(hex.slice(i, i + 4), 16);
      if (code >= 32 && code <= 126) decoded += String.fromCharCode(code);
    }
    if (decoded) parts.push(decoded);
  }
  return parts.join(' ');
}

export class MockWeddingOcrAdapter implements IWeddingOcrAdapter {
  readonly adapterName = 'mock_wedding_ocr';

  async classifyAndExtract(input: WeddingOcrClassifyInput): Promise<WeddingOcrResult> {
    assertSupportedOcrInput(input);
    const rawSample = input.buffer.subarray(0, 8192).toString('latin1');
    const decodedPdfMeta = decodePdfHexMetadata(rawSample);
    const sampleText = `${input.fileName || ''} ${input.caption || ''} ${decodedPdfMeta} ${rawSample}`.toUpperCase();

    // Casual / unrelated image guard
    if (sampleText.includes('CASUAL') || sampleText.includes('SELFIE') || sampleText.includes('MEME')) {
      return WeddingOcrResultSchema.parse({
        documentClass: 'other',
        confidence: 0.94,
      });
    }

      const dobMatch = sampleText.match(/DOB[:=\s-]+([0-9/-]{4,10})/);
      const dob = normalizeDobString(dobMatch?.[1]);
      const genderMatch = sampleText.match(/GENDER[:=\s-]+(MALE|FEMALE|OTHER)/);
      const gender = normalizeGenderString(genderMatch?.[1]);
      const ageMatch = sampleText.match(/\bAGE[:=\s-]+(\d{1,3})\b/);
      const age = computeAgeFromDobOrRaw(dob, ageMatch?.[1]);
      const panMatch = sampleText.match(/\b([A-Z]{5}\d{4}[A-Z])\b/);
      const explicitIdMatch = sampleText.match(/IDNUM[:=\s-]+([A-Z0-9 -]{6,20})/);

      // Multi-page Family Government ID PDF fixture: MULTI_ID PAGE1:Aarav Mehta:4829|PAGE2:Meera Mehta:9104
      if (sampleText.includes('MULTI_ID')) {
        const pageEntries: Array<OcrIdProofExtract> = [];
        const pageRegex = /PAGE(\d+)[:=]([A-Z ]{2,40})[:=]([0-9A-Z]{4})/g;
        let m: RegExpExecArray | null;
        while ((m = pageRegex.exec(sampleText)) !== null) {
          pageEntries.push({
            idType: 'aadhaar_masked',
            holderName: m[2]
              .trim()
              .toLowerCase()
              .replace(/\b\w/g, (c) => c.toUpperCase()),
            ...(dob ? { dateOfBirth: dob } : {}),
            ...(age !== undefined ? { age } : {}),
            ...(gender ? { gender } : {}),
            last4Digits: m[3].slice(-4),
            isAlreadyMasked: false,
            pageIndex: Math.max(1, Number(m[1])),
            confidence: 0.96,
            sensitiveRegions: [
              { xPct: 18, yPct: 58, wPct: 48, hPct: 14, label: 'id_number' },
              { xPct: 68, yPct: 30, wPct: 26, hPct: 44, label: 'qr_code' },
            ],
          });
        }
        if (pageEntries.length > 0) {
          return normalizeMultiDocOcrResult(
            WeddingOcrResultSchema.parse({
              documentClass: 'id_doc',
              confidence: 0.96,
              idProof: pageEntries[0],
              idProofs: pageEntries,
            })
          );
        }
      }

      // Government ID proofs (Aadhaar / PAN / Passport / DL / Voter ID)
      if (
        sampleText.includes('AADHAAR') ||
        sampleText.includes('AADHAR') ||
        sampleText.includes('PAN') ||
        sampleText.includes('PASSPORT') ||
        sampleText.includes('DRIVING') ||
        sampleText.includes('VOTER')
      ) {
        const idType: 'aadhaar_masked' | 'pan' | 'passport' | 'driving_license' | 'voter_id' =
          sampleText.includes('PAN') || Boolean(panMatch)
            ? 'pan'
            : sampleText.includes('PASSPORT')
            ? 'passport'
            : sampleText.includes('DRIVING')
            ? 'driving_license'
            : sampleText.includes('VOTER')
            ? 'voter_id'
            : 'aadhaar_masked';
        const alreadyMasked = sampleText.includes('MASKED_ALREADY') || sampleText.includes('XXXX XXXX');
        const last4Match = sampleText.match(/LAST4[:=]([0-9A-Z]{4})/) || sampleText.match(/(\d{4})\s*$/m);
        const digitRunMatch = sampleText.match(/\b(\d{4})\s*(\d{4})\s*(\d{4})\b/);
        const rawFullId = panMatch?.[1]
          || explicitIdMatch?.[1]?.trim()
          || (digitRunMatch ? `${digitRunMatch[1]} ${digitRunMatch[2]} ${digitRunMatch[3]}` : undefined);
        const last4Digits = panMatch
          ? panMatch[1].slice(-4)
          : digitRunMatch
          ? digitRunMatch[3]
          : last4Match
          ? last4Match[1].slice(-4)
          : '4829';

        const nameMatch = sampleText.match(/HOLDER[:=]([A-Z ]{3,40})/);
        const holderName = nameMatch
          ? nameMatch[1]
              .trim()
              .toLowerCase()
              .replace(/\b\w/g, (c) => c.toUpperCase())
          : undefined;

        const lowConf = sampleText.includes('LOW_CONF') || sampleText.includes('BLURRY');
        const singleId: OcrIdProofExtract = {
          idType,
          holderName,
          ...(dob ? { dateOfBirth: dob } : {}),
          ...(age !== undefined ? { age } : {}),
          ...(gender ? { gender } : {}),
          ...(input.extractFullIdNumber && rawFullId ? { idNumber: rawFullId } : {}),
          last4Digits,
          isAlreadyMasked: alreadyMasked,
          pageIndex: 1,
          confidence: lowConf ? 0.68 : 0.96,
          sensitiveRegions: alreadyMasked
            ? []
            : [
                { xPct: 18, yPct: 58, wPct: 48, hPct: 14, label: 'id_number' as const },
                { xPct: 68, yPct: 30, wPct: 26, hPct: 44, label: 'qr_code' as const },
              ],
        };
        return normalizeMultiDocOcrResult(
          WeddingOcrResultSchema.parse({
            documentClass: 'id_doc',
            confidence: lowConf ? 0.68 : 0.96,
            idProof: singleId,
            idProofs: [singleId],
          })
        );
      }

    // Travel tickets (IndiGo / Air India / Akasa / Emirates / IRCTC train / Volvo-RedBus bus)
    if (
      sampleText.includes('INDIGO') ||
      sampleText.includes('6E') ||
      sampleText.includes('AIR INDIA') ||
      sampleText.includes('AI-') ||
      sampleText.includes('AKASA') ||
      sampleText.includes('EMIRATES') ||
      sampleText.includes('IRCTC') ||
      sampleText.includes('12964') ||
      sampleText.includes('REDBUS') ||
      sampleText.includes('VOLVO') ||
      sampleText.includes('INTRCITY') ||
      sampleText.includes('BUS') ||
      sampleText.includes('TICKET') ||
      sampleText.includes('BOARDING') ||
      sampleText.includes('FLIGHT') ||
      sampleText.includes('TRAIN')
    ) {
      const isBus =
        sampleText.includes('REDBUS') ||
        sampleText.includes('VOLVO') ||
        sampleText.includes('INTRCITY') ||
        sampleText.includes('BUS');
      const isTrain =
        !isBus && (sampleText.includes('IRCTC') || sampleText.includes('TRAIN') || sampleText.includes('12964'));
      const isLowConf = sampleText.includes('LOW_CONF') || sampleText.includes('BLURRY');
      const isRoundTrip = sampleText.includes('ROUNDTRIP') || sampleText.includes('ROUND_TRIP');
      const isConnecting = sampleText.includes('CONNECTING') || sampleText.includes('LAYOVER');
      const isDeparture = !isRoundTrip && (sampleText.includes('DEPARTURE') || sampleText.includes('RETURN_LEG'));
      const paxMatch = sampleText.match(/PAX[:=]([A-Z .,]{3,120})/);
      const passengerNames = paxMatch
        ? paxMatch[1]
            .replace(/\b(INDIGO|IRCTC|ROUNDTRIP|CONNECTING|BUS|VOLVO|REDBUS|FLIGHT|TRAIN|DEPARTURE|RETURN_LEG|LOW_CONF)\b.*$/i, '')
            .split(',')
            .map((p) =>
              p
                .trim()
                .toLowerCase()
                .replace(/\b\w/g, (c) => c.toUpperCase())
            )
            .filter(Boolean)
        : [];

      const flightMatch = sampleText.match(/(6E[-\s]?\d{3,4}|AI[-\s]?\d{3,4}|QP[-\s]?\d{3,4}|EK[-\s]?\d{2,4})/);
      const trainMatch = sampleText.match(/\b(12\d{3})\b/);
      const busMatch = sampleText.match(/(VOLVO[-\s]?\d{3,4}|RB[-\s]?\d{3,5}|IC[-\s]?\d{3,4})/);

      const mode: 'flight' | 'train' | 'bus' = isBus ? 'bus' : isTrain ? 'train' : 'flight';
      const carrier = isBus
        ? sampleText.includes('REDBUS')
          ? 'RedBus Volvo'
          : 'IntrCity SmartBus'
        : isTrain
        ? 'Indian Railways (IRCTC)'
        : sampleText.includes('EMIRATES')
        ? 'Emirates'
        : sampleText.includes('AIR INDIA') || sampleText.includes('AI-')
        ? 'Air India'
        : sampleText.includes('AKASA')
        ? 'Akasa Air'
        : 'IndiGo';
      const legNum = isBus
        ? busMatch?.[1]?.replace(/\s+/g, '-') || 'VOLVO-9400'
        : isTrain
        ? trainMatch?.[1] || '12964'
        : isConnecting
        ? '6E-5122'
        : flightMatch?.[1]?.replace(/\s+/g, '-') || '6E-2045';

      const isWaitlisted = /\b(WAITLIST|WL|RLWL|GNWL|PQWL)\b/.test(sampleText);
      const isRac = !isWaitlisted && /\bRAC\b/.test(sampleText);
      const isCancelled = /\bCANCELLED\b/.test(sampleText);
      const mockBookingStatus: 'confirmed' | 'rac' | 'waitlisted' | 'cancelled' | 'unknown' = isCancelled
        ? 'cancelled'
        : isWaitlisted
        ? 'waitlisted'
        : isRac
        ? 'rac'
        : 'confirmed';
      const mockBookingDetail = isCancelled
        ? 'CAN'
        : isWaitlisted
        ? 'RLWL 14'
        : isRac
        ? 'RAC 8'
        : isTrain
        ? 'CNF/B2/34/LB'
        : 'Confirmed';

      const pnrMatch = sampleText.match(/PNR[:=\s-]*([A-Z0-9]{6,15})/);
      const mockPnr = pnrMatch?.[1] || (isTrain ? '8255435352' : isBus ? 'RB904821' : 'K8X92P');

      if (isRoundTrip) {
        const arrivalLeg = {
          mode,
          direction: 'arrival' as const,
          carrier,
          flightOrTrainNumber: legNum,
          originCity: isBus ? 'Ahmedabad' : isTrain ? 'New Delhi' : 'Mumbai',
          destinationCity: input.venueCity || 'Udaipur',
          terminalOrStation: isBus
            ? 'Udaipur Reti Stand'
            : isTrain
            ? 'Udaipur City (UDZ)'
            : 'Terminal 1',
          pnrOrBookingRef: mockPnr,
          localDepartureIso: isLowConf ? undefined : '2027-02-10T12:15',
          localArrivalIso: isLowConf ? undefined : '2027-02-10T14:30',
          bookingStatus: mockBookingStatus,
          bookingStatusDetail: mockBookingDetail,
          passengerNames,
          isFinalLegToDestination: true,
          confidence: isLowConf ? 0.62 : 0.96,
        };
        const departureLeg = {
          mode,
          direction: 'departure' as const,
          carrier,
          flightOrTrainNumber: isBus ? 'VOLVO-9401' : isTrain ? '12963' : '6E-2046',
          originCity: input.venueCity || 'Udaipur',
          destinationCity: isBus ? 'Ahmedabad' : isTrain ? 'New Delhi' : 'Mumbai',
          terminalOrStation: isBus
            ? 'Udaipur Reti Stand'
            : isTrain
            ? 'Udaipur City (UDZ)'
            : 'Terminal 1',
          pnrOrBookingRef: mockPnr,
          localDepartureIso: isLowConf ? undefined : '2027-02-12T16:45',
          localArrivalIso: isLowConf ? undefined : '2027-02-12T18:55',
          bookingStatus: mockBookingStatus,
          bookingStatusDetail: mockBookingDetail,
          passengerNames,
          isFinalLegToDestination: false,
          confidence: isLowConf ? 0.62 : 0.96,
        };
        return normalizeMultiDocOcrResult(
          WeddingOcrResultSchema.parse({
            documentClass: 'travel_ticket',
            confidence: isLowConf ? 0.62 : 0.96,
            ticket: arrivalLeg,
            tickets: [arrivalLeg, departureLeg],
          })
        );
      }

      const singleLeg = {
        mode,
        direction: isDeparture ? ('departure' as const) : ('arrival' as const),
        carrier,
        flightOrTrainNumber: legNum,
        originCity: isConnecting
          ? 'Bengaluru (BLR)'
          : isBus
          ? 'Jaipur'
          : isTrain
          ? 'New Delhi'
          : 'Mumbai',
        destinationCity: input.venueCity || 'Udaipur',
        terminalOrStation: isBus
          ? 'Udaipur Bus Stand'
          : isTrain
          ? 'Udaipur City (UDZ)'
          : 'Terminal 1',
        pnrOrBookingRef: mockPnr,
        localDepartureIso: isLowConf ? undefined : isDeparture ? '2027-02-12T16:45' : '2027-02-10T12:15',
        localArrivalIso: isLowConf
          ? undefined
          : isDeparture
          ? '2027-02-12T18:55'
          : isBus
          ? '2027-02-10T17:15'
          : isTrain
          ? '2027-02-10T19:40'
          : isConnecting
          ? '2027-02-10T18:10'
          : '2027-02-10T14:30',
        bookingStatus: mockBookingStatus,
        bookingStatusDetail: mockBookingDetail,
        passengerNames,
        isFinalLegToDestination: !isDeparture,
        confidence: isLowConf ? 0.62 : 0.96,
      };
      return normalizeMultiDocOcrResult(
        WeddingOcrResultSchema.parse({
          documentClass: 'travel_ticket',
          confidence: isLowConf ? 0.62 : 0.96,
          ticket: singleLeg,
          tickets: [singleLeg],
        })
      );
    }

    return WeddingOcrResultSchema.parse({
      documentClass: 'other',
      confidence: 0.75,
    });
  }
}
