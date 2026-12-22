import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';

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
  localDepartureIso: z.string().trim().max(64).optional(),
  localArrivalIso: z.string().trim().max(64).optional(),
  passengerNames: z.array(z.string().trim().max(120)).max(20).default([]),
});

export const OcrIdProofExtractSchema = z.object({
  idType: z.enum(['aadhaar_masked', 'passport', 'driving_license', 'voter_id', 'other']),
  holderName: z.string().trim().max(120).optional(),
  last4Digits: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z]{4}$/)
    .optional(),
  isAlreadyMasked: z.boolean().default(false),
  sensitiveRegions: z.array(OcrSensitiveRegionSchema).max(12).default([]),
});

export const WeddingOcrResultSchema = z.object({
  documentClass: z.enum(['travel_ticket', 'id_doc', 'other']),
  confidence: z.number().min(0).max(1),
  ticket: OcrTicketExtractSchema.optional(),
  idProof: OcrIdProofExtractSchema.optional(),
});

export type WeddingOcrResult = z.infer<typeof WeddingOcrResultSchema>;

export interface WeddingOcrClassifyInput {
  buffer: Buffer;
  mimeType: string;
  fileName?: string;
  caption?: string;
  venueCity?: string;
  venueTimezone?: string;
}

export interface IWeddingOcrAdapter {
  readonly adapterName: string;
  classifyAndExtract(input: WeddingOcrClassifyInput): Promise<WeddingOcrResult>;
}

const GEMINI_OCR_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    documentClass: {
      type: Type.STRING,
      enum: ['travel_ticket', 'id_doc', 'other'],
    },
    confidence: { type: Type.NUMBER },
    ticket: {
      type: Type.OBJECT,
      properties: {
        mode: { type: Type.STRING, enum: ['flight', 'train', 'bus', 'other'] },
        direction: { type: Type.STRING, enum: ['arrival', 'departure', 'roundtrip'] },
        carrier: { type: Type.STRING },
        flightOrTrainNumber: { type: Type.STRING },
        originCity: { type: Type.STRING },
        destinationCity: { type: Type.STRING },
        terminalOrStation: { type: Type.STRING },
        localDepartureIso: { type: Type.STRING },
        localArrivalIso: { type: Type.STRING },
        passengerNames: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['mode', 'direction', 'passengerNames'],
    },
    idProof: {
      type: Type.OBJECT,
      properties: {
        idType: {
          type: Type.STRING,
          enum: ['aadhaar_masked', 'passport', 'driving_license', 'voter_id', 'other'],
        },
        holderName: { type: Type.STRING },
        last4Digits: { type: Type.STRING },
        isAlreadyMasked: { type: Type.BOOLEAN },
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
      required: ['idType', 'isAlreadyMasked', 'sensitiveRegions'],
    },
  },
  required: ['documentClass', 'confidence'],
};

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
  return msg.includes('timeout') || msg.includes('temporar') || msg.includes('overloaded');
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
  if (['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(mime)) return mime;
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

    const promptText = [
      'You are a strict document classifier & structured extractor for an Indian destination wedding concierge.',
      'Classify this document as exactly one of: "travel_ticket", "id_doc", or "other".',
      'PRIVACY RULE: NEVER output any full Aadhaar, Passport, Voter ID, or Driving Licence number! Only output `last4Digits` (exactly 4 trailing chars) if visible.',
      `Venue City: ${input.venueCity || 'India'}. Venue Timezone: ${input.venueTimezone || 'Asia/Kolkata'}.`,
      input.fileName ? `Filename hint: ${input.fileName}` : '',
      input.caption ? `Sender caption: ${input.caption}` : '',
      'For travel_ticket (IndiGo, Air India, Akasa, Emirates, international airlines, IRCTC train PDF/screenshots): extract mode, direction (arrival/departure/roundtrip relative to Venue City), carrier, flightOrTrainNumber, originCity, destinationCity, terminalOrStation, localDepartureIso (YYYY-MM-DDTHH:mm in venue timezone), localArrivalIso (YYYY-MM-DDTHH:mm in venue timezone), passengerNames[].',
      'For id_doc (Aadhaar, Passport, Driving Licence, Voter ID): set idType ("aadhaar_masked" for Aadhaar), holderName, last4Digits (4 chars ONLY), isAlreadyMasked (true only if first 8 digits are visibly masked with XXXX), and sensitiveRegions[] as 0-100 percentages covering the first 8 ID digits, QR code, and passport MRZ band.',
      'For casual photos, memes, selfies, menus, or unrelated PDFs: return documentClass="other".',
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
                  {
                    inlineData: {
                      mimeType: normalizedMime,
                      data: input.buffer.toString('base64'),
                    },
                  },
                ],
              },
            ],
            config: {
              temperature: 0,
              maxOutputTokens: 1024,
              thinkingConfig: { thinkingBudget: 0 },
              responseMimeType: 'application/json',
              responseSchema: GEMINI_OCR_RESPONSE_SCHEMA as any,
            },
          });

          const finishReason = (response as any)?.candidates?.[0]?.finishReason;
          if (finishReason && finishReason !== 'STOP') {
            throw new Error(`OCR response did not finish cleanly (finishReason=${String(finishReason)}).`);
          }
          const rawText = String(response.text || '').trim();
          if (!rawText) {
            throw new Error('Empty OCR JSON payload returned from model.');
          }
          const parsedJson = JSON.parse(rawText);
          // Defense-in-depth: strip anything longer than 4 chars from last4Digits before Zod
          if (parsedJson?.idProof?.last4Digits) {
            const cleanedLast4 = String(parsedJson.idProof.last4Digits).replace(/[^0-9A-Za-z]/g, '');
            if (cleanedLast4.length >= 4) {
              parsedJson.idProof.last4Digits = cleanedLast4.slice(-4);
            } else {
              delete parsedJson.idProof.last4Digits;
            }
          }
          return WeddingOcrResultSchema.parse(parsedJson);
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
export class MockWeddingOcrAdapter implements IWeddingOcrAdapter {
  readonly adapterName = 'mock_wedding_ocr';

  async classifyAndExtract(input: WeddingOcrClassifyInput): Promise<WeddingOcrResult> {
    assertSupportedOcrInput(input);
    const sampleText = `${input.fileName || ''} ${input.caption || ''} ${input.buffer
      .subarray(0, 4096)
      .toString('latin1')}`.toUpperCase();

    // Casual / unrelated image guard
    if (sampleText.includes('CASUAL') || sampleText.includes('SELFIE') || sampleText.includes('MEME')) {
      return WeddingOcrResultSchema.parse({
        documentClass: 'other',
        confidence: 0.94,
      });
    }

    // Government ID proofs (Aadhaar / Passport / DL / Voter ID)
    if (
      sampleText.includes('AADHAAR') ||
      sampleText.includes('AADHAR') ||
      sampleText.includes('PASSPORT') ||
      sampleText.includes('DRIVING') ||
      sampleText.includes('VOTER')
    ) {
      const idType: 'aadhaar_masked' | 'passport' | 'driving_license' | 'voter_id' =
        sampleText.includes('PASSPORT')
          ? 'passport'
          : sampleText.includes('DRIVING')
          ? 'driving_license'
          : sampleText.includes('VOTER')
          ? 'voter_id'
          : 'aadhaar_masked';
      const alreadyMasked = sampleText.includes('MASKED_ALREADY') || sampleText.includes('XXXX XXXX');
      const last4Match = sampleText.match(/LAST4[:=]([0-9A-Z]{4})/) || sampleText.match(/(\d{4})\s*$/m);
      const digitRunMatch = sampleText.match(/\b(\d{4})\s*(\d{4})\s*(\d{4})\b/);
      const last4Digits = digitRunMatch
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
      return WeddingOcrResultSchema.parse({
        documentClass: 'id_doc',
        confidence: lowConf ? 0.68 : 0.96,
        idProof: {
          idType,
          holderName,
          last4Digits,
          isAlreadyMasked: alreadyMasked,
          sensitiveRegions: alreadyMasked
            ? []
            : [
                { xPct: 18, yPct: 58, wPct: 48, hPct: 14, label: 'id_number' },
                { xPct: 68, yPct: 30, wPct: 26, hPct: 44, label: 'qr_code' },
              ],
        },
      });
    }

    // Travel tickets (IndiGo / Air India / Akasa / Emirates / IRCTC train)
    if (
      sampleText.includes('INDIGO') ||
      sampleText.includes('6E') ||
      sampleText.includes('AIR INDIA') ||
      sampleText.includes('AI-') ||
      sampleText.includes('AKASA') ||
      sampleText.includes('EMIRATES') ||
      sampleText.includes('IRCTC') ||
      sampleText.includes('12964') ||
      sampleText.includes('TICKET') ||
      sampleText.includes('BOARDING') ||
      sampleText.includes('FLIGHT') ||
      sampleText.includes('TRAIN')
    ) {
      const isTrain =
        sampleText.includes('IRCTC') || sampleText.includes('TRAIN') || sampleText.includes('12964');
      const isLowConf = sampleText.includes('LOW_CONF') || sampleText.includes('BLURRY');
      const isDeparture = sampleText.includes('DEPARTURE') || sampleText.includes('RETURN_LEG');
      const paxMatch = sampleText.match(/PAX[:=]([A-Z ,]{3,80})/);
      const passengerNames = paxMatch
        ? paxMatch[1]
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

      return WeddingOcrResultSchema.parse({
        documentClass: 'travel_ticket',
        confidence: isLowConf ? 0.62 : 0.96,
        ticket: {
          mode: isTrain ? 'train' : 'flight',
          direction: isDeparture ? 'departure' : 'arrival',
          carrier: isTrain
            ? 'Indian Railways (IRCTC)'
            : sampleText.includes('EMIRATES')
            ? 'Emirates'
            : sampleText.includes('AIR INDIA') || sampleText.includes('AI-')
            ? 'Air India'
            : sampleText.includes('AKASA')
            ? 'Akasa Air'
            : 'IndiGo',
          flightOrTrainNumber: isTrain
            ? trainMatch?.[1] || '12964'
            : flightMatch?.[1]?.replace(/\s+/g, '-') || '6E-2045',
          originCity: isTrain ? 'New Delhi' : 'Mumbai',
          destinationCity: input.venueCity || 'Udaipur',
          terminalOrStation: isTrain ? 'Udaipur City (UDZ)' : 'Terminal 1',
          localDepartureIso: isLowConf ? undefined : '2027-02-10T12:15',
          localArrivalIso: isLowConf ? undefined : isTrain ? '2027-02-10T19:40' : '2027-02-10T14:30',
          passengerNames,
        },
      });
    }

    return WeddingOcrResultSchema.parse({
      documentClass: 'other',
      confidence: 0.75,
    });
  }
}
