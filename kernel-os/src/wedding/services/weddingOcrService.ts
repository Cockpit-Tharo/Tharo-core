import { Types } from 'mongoose';
import sharp from 'sharp';
import { PDFDocument, rgb } from 'pdf-lib';
import getWeddingAgencyModel from '../models/Agency';
import getWeddingModelDef from '../models/Wedding';
import getHouseholdModel, { IdDocumentType, IOcrReviewItem, ITravelLeg } from '../models/Household';
import getInboundReplyModel from '../models/InboundReply';
import getMessageJobModel from '../models/MessageJob';
import getPendingMediaUploadModel from '../models/PendingMediaUpload';
import { getOcrAdapter, getStorageAdapter, resolveMessagingAdapter } from '../adapters';
import {
  OcrIdProofExtract,
  OcrTicketExtract,
  WEDDING_OCR_MAX_BYTES,
  WeddingOcrResult,
} from '../adapters/WeddingOcrAdapter';
import { downloadNonAudioMetaMediaBuffer } from '../adapters/messaging/MetaWhatsAppWeddingAdapter';
import { assertValidWeddingStorageKey } from '../adapters/storage/PrivateR2WeddingAdapter';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';
import { buildGuestPortalUrl, resolveEffectiveWabaForWedding } from './messagingOrchestrator';
import {
  PENDING_MEDIA_UPLOAD_TTL_MS,
  sanitizeWeddingUploadFileName,
} from './mediaAndArchiveService';
import { generateUrlToken } from '../utils/cryptoUtils';
import { readHouseholdFunctionGroupId } from '../utils/functionGroups';
import { decryptSecret, encryptSecret } from '../../core/security/secretCrypto';

export function resolveAgeGroupFromAge(age?: number | null): 'adult' | 'child' | 'elder' | undefined {
  if (typeof age !== 'number' || !Number.isFinite(age) || age < 0 || age > 120) return undefined;
  if (age < 12) return 'child';
  if (age >= 60) return 'elder';
  return 'adult';
}

export function safeDecryptWeddingIdNumber(encrypted?: string | null): string | undefined {
  if (!encrypted || typeof encrypted !== 'string') return undefined;
  try {
    const plain = decryptSecret(encrypted);
    return plain || undefined;
  } catch {
    return undefined;
  }
}

export function hydrateOcrReviewItemForPlanner(
  itemDoc: any,
  wedding?: { maskSensitiveIds?: boolean } | null
): any {
  const item = typeof itemDoc?.toObject === 'function' ? itemDoc.toObject() : { ...itemDoc };
  if (item.extractedId && typeof item.extractedId === 'object') {
    const { idNumberEncrypted, ...restExtractedId } = item.extractedId;
    const allowPlainId = wedding?.maskSensitiveIds === false;
    const decrypted = allowPlainId ? safeDecryptWeddingIdNumber(idNumberEncrypted) : undefined;
    item.extractedId = {
      ...restExtractedId,
      ...(decrypted ? { idNumber: decrypted } : {}),
    };
  }
  return item;
}

export function hydrateHouseholdIdFieldsForPlanner(
  householdDoc: any,
  wedding?: { maskSensitiveIds?: boolean } | null
): any {
  if (!householdDoc) return householdDoc;
  const hh =
    typeof householdDoc?.toObject === 'function' ? householdDoc.toObject() : { ...householdDoc };
  const allowPlainId = wedding?.maskSensitiveIds === false;
  const normalizedGroupId = readHouseholdFunctionGroupId(hh);
  if (normalizedGroupId) {
    hh.functionGroupId = normalizedGroupId;
  }

  if (Array.isArray(hh.members)) {
    hh.members = hh.members.map((m: any) => {
      const member = typeof m?.toObject === 'function' ? m.toObject() : { ...m };
      const { idNumberEncrypted, ...restMember } = member;
      const decrypted = allowPlainId ? safeDecryptWeddingIdNumber(idNumberEncrypted) : undefined;
      return {
        ...restMember,
        ...(decrypted ? { idNumber: decrypted } : {}),
      };
    });
  }

  if (Array.isArray(hh.ocrReviewQueue)) {
    hh.ocrReviewQueue = hh.ocrReviewQueue.map((item: any) =>
      hydrateOcrReviewItemForPlanner(item, wedding)
    );
  }

  return hh;
}

const MAX_OCR_REVIEW_QUEUE = 30;
const AUTO_APPLY_CONFIDENCE_THRESHOLD = 0.9;

function resolveSafeTimeZone(raw?: string): string {
  const candidate = String(raw || '').trim() || 'Asia/Kolkata';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return candidate;
  } catch {
    return 'Asia/Kolkata';
  }
}

function getTzOffsetMs(utcDate: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const map: Record<string, number> = {};
  for (const part of dtf.formatToParts(utcDate)) {
    if (part.type !== 'literal') map[part.type] = Number(part.value);
  }
  const hour = map.hour === 24 ? 0 : map.hour;
  const wallAsUtc = Date.UTC(map.year, map.month - 1, map.day, hour, map.minute, map.second);
  return wallAsUtc - (utcDate.getTime() - (utcDate.getTime() % 1000));
}

/**
 * Converts a local wall-clock ISO string (`YYYY-MM-DDTHH:mm` or `YYYY-MM-DDTHH:mm:ss`)
 * explicitly inside `rawTimeZone` (default `Asia/Kolkata`) into an exact UTC `Date`.
 */
const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

export function localDateTimeToUtcInTimeZone(
  localIsoOrDate?: string | null,
  rawTimeZone?: string
): Date | null {
  const raw = String(localIsoOrDate || '').trim();
  if (!raw) return null;
  // Already carries explicit UTC/offset suffix
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(raw)) {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const tz = resolveSafeTimeZone(rawTimeZone);
  let year: number;
  let month: number;
  let day: number;
  let hour = 0;
  let minute = 0;
  let second = 0;

  const isoMatch = raw.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  const dmyMatch = !isoMatch
    ? raw.match(
        /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})(?:[T\s,]+(?:at\s*)?(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?)?/i
      )
    : null;
  const monMatch =
    !isoMatch && !dmyMatch
      ? raw.match(
          /^(?:[A-Za-z]{3,9},?\s+)?(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{2,4})(?:[T\s,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?)?/i
        )
      : null;

  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
    hour = Number(isoMatch[4] || 0);
    minute = Number(isoMatch[5] || 0);
    second = Number(isoMatch[6] || 0);
  } else if (dmyMatch) {
    day = Number(dmyMatch[1]);
    month = Number(dmyMatch[2]);
    const rawYear = Number(dmyMatch[3]);
    year = rawYear < 100 ? 2000 + rawYear : rawYear;
    hour = Number(dmyMatch[4] || 0);
    minute = Number(dmyMatch[5] || 0);
    second = Number(dmyMatch[6] || 0);
    const ampm = (dmyMatch[7] || '').toLowerCase();
    if (ampm === 'pm' && hour < 12) hour += 12;
    if (ampm === 'am' && hour === 12) hour = 0;
  } else if (monMatch && MONTH_NAME_MAP[monMatch[2].toLowerCase()]) {
    day = Number(monMatch[1]);
    month = MONTH_NAME_MAP[monMatch[2].toLowerCase()];
    const rawYear = Number(monMatch[3]);
    year = rawYear < 100 ? 2000 + rawYear : rawYear;
    hour = Number(monMatch[4] || 0);
    minute = Number(monMatch[5] || 0);
    second = Number(monMatch[6] || 0);
    const ampm = (monMatch[7] || '').toLowerCase();
    if (ampm === 'pm' && hour < 12) hour += 12;
    if (ampm === 'am' && hour === 12) hour = 0;
  } else {
    const fallback = new Date(raw);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
  }

  const wallUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, 0);
  const off1 = getTzOffsetMs(new Date(wallUtcMs), tz);
  const guess1 = wallUtcMs - off1;
  const off2 = getTzOffsetMs(new Date(guess1), tz);
  return new Date(wallUtcMs - off2);
}

export function formatTimeInVenueZone(isoOrDate: Date | string | null | undefined, rawTz?: string): string {
  if (!isoOrDate) return '';
  const dt = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) return '';
  const tz = resolveSafeTimeZone(rawTz);
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: tz,
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
  } catch {
    return dt.toISOString();
  }
}

function normalizeNameTokens(name: string): string[] {
  return String(name || '')
    .toLowerCase()
    .replace(/\b(mr|mrs|ms|dr|shri|smt|ji|prof|miss|master|late)\b\.?/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2);
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[n];
}

function tokenSimilar(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a))) return true;
  const maxDist = Math.max(a.length, b.length) >= 6 ? 2 : 1;
  return levenshtein(a, b) <= maxDist;
}

/**
 * Fuzzy-matches extracted passenger / ID holder names against `household.members[]`.
 */
export function matchPassengerNamesToMembers(
  passengerNames: string[],
  members: Array<{ _id: any; fullName: string }>
): { matchedMemberIds: string[]; unmatchedNames: string[] } {
  const matchedSet = new Set<string>();
  const unmatchedNames: string[] = [];

  for (const rawName of passengerNames || []) {
    const pTokens = normalizeNameTokens(rawName);
    if (pTokens.length === 0) continue;

    let bestId: string | null = null;
    let bestScore = 0;

    for (const member of members || []) {
      const mTokens = normalizeNameTokens(member.fullName || '');
      if (mTokens.length === 0) continue;
      let hits = 0;
      for (const pt of pTokens) {
        if (mTokens.some((mt) => tokenSimilar(pt, mt))) hits += 1;
      }
      const score = hits / Math.max(1, Math.min(pTokens.length, mTokens.length));
      // Require first token match or >= 2 matching tokens for high accuracy
      const firstMatch = tokenSimilar(pTokens[0], mTokens[0]);
      if ((firstMatch || hits >= 2) && score > bestScore && score >= 0.5) {
        bestScore = score;
        bestId = String(member._id);
      }
    }

    if (bestId) {
      matchedSet.add(bestId);
    } else {
      unmatchedNames.push(rawName);
    }
  }

  return {
    matchedMemberIds: Array.from(matchedSet),
    unmatchedNames,
  };
}

/**
 * STRICT ZERO-RAW-ID SERVER-SIDE MASKER:
 * Burns opaque SOLID BLACK (`#000000`) redaction boxes over sensitive regions (first 8 digits,
 * QR code, MRZ) directly inside memory using `sharp` (images) or `pdf-lib` (PDFs),
 * and ALWAYS zeroes `rawBuffer` in `finally` so unmasked bytes never hit disk or R2.
 */
export async function maskGovernmentIdBufferInMemory(input: {
  rawBuffer: Buffer;
  mimeType: string;
  idProof: NonNullable<WeddingOcrResult['idProof']>;
  skipMasking?: boolean;
}): Promise<{
  maskedBuffer: Buffer;
  outMimeType: 'image/png' | 'application/pdf';
  maskedOnServer: boolean;
  maskedLast4?: string;
}> {
  const { rawBuffer, mimeType, idProof, skipMasking = false } = input;
  const maskedLast4 = idProof.last4Digits ? String(idProof.last4Digits).slice(-4) : undefined;
  const looksLikePdf =
    String(mimeType || '').toLowerCase().includes('pdf') ||
    rawBuffer.subarray(0, 5).toString('ascii') === '%PDF-';

  // Build explicit redaction boxes; if NOT already masked and masking is enabled, ALWAYS add defensive solid-black boxes
  // covering standard Aadhaar first-8-digits + QR area even if model regions are sparse.
  const boxes = !skipMasking && Array.isArray(idProof.sensitiveRegions) ? [...idProof.sensitiveRegions] : [];
  if (!skipMasking && !idProof.isAlreadyMasked) {
    if (!boxes.some((b) => b.label === 'id_number')) {
      boxes.push({ xPct: 16, yPct: 56, wPct: 48, hPct: 15, label: 'id_number' });
    }
    if (!boxes.some((b) => b.label === 'qr_code')) {
      boxes.push({ xPct: 68, yPct: 28, wPct: 27, hPct: 46, label: 'qr_code' });
    }
    if (idProof.idType === 'passport' && !boxes.some((b) => b.label === 'mrz')) {
      boxes.push({ xPct: 3, yPct: 76, wPct: 94, hPct: 21, label: 'mrz' });
    }
  }

  try {
    if (looksLikePdf) {
      if (!skipMasking) {
        const err: any = new Error(
          'Please upload a clear photo or screenshot (JPG/PNG/WebP) of the ID so sensitive digits can be safely flat-masked.'
        );
        err.status = 400;
        err.code = 'ID_PDF_REQUIRES_RASTERIZED_IMAGE';
        throw err;
      }
      const pdfDoc = await PDFDocument.load(rawBuffer, { ignoreEncryption: true });
      pdfDoc.setTitle('');
      pdfDoc.setAuthor('');
      pdfDoc.setSubject('');
      pdfDoc.setKeywords([]);
      pdfDoc.setCreator('');
      pdfDoc.setProducer('');
      const outBytes = await pdfDoc.save();
      return {
        maskedBuffer: Buffer.from(outBytes),
        outMimeType: 'application/pdf',
        maskedOnServer: false,
        maskedLast4,
      };
    }

    // Image path: rasterize to clean PNG (strips EXIF) and composite solid opaque #000000 redaction SVG when masking is enabled
    const normalized = await sharp(rawBuffer, { failOn: 'none', limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer({ resolveWithObject: true });

    const outW = Math.max(1, normalized.info.width);
    const outH = Math.max(1, normalized.info.height);

    if (skipMasking || idProof.isAlreadyMasked || boxes.length === 0) {
      return {
        maskedBuffer: normalized.data,
        outMimeType: 'image/png',
        maskedOnServer: !skipMasking,
        maskedLast4,
      };
    }

    const rectsSvg = boxes
      .map((b) => {
        const rx = Math.round((Math.min(100, Math.max(0, b.xPct)) / 100) * outW);
        const ry = Math.round((Math.min(100, Math.max(0, b.yPct)) / 100) * outH);
        const rw = Math.max(4, Math.round((Math.min(100, Math.max(0, b.wPct)) / 100) * outW));
        const rh = Math.max(4, Math.round((Math.min(100, Math.max(0, b.hPct)) / 100) * outH));
        return `<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="#000000" fill-opacity="1"/>`;
      })
      .join('');
    const overlaySvg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}">${rectsSvg}</svg>`,
      'utf8'
    );
    const maskedPng = await sharp(normalized.data)
      .composite([{ input: overlaySvg, top: 0, left: 0 }])
      .png({ compressionLevel: 7 })
      .toBuffer();

    return {
      maskedBuffer: maskedPng,
      outMimeType: 'image/png',
      maskedOnServer: true,
      maskedLast4,
    };
  } finally {
    // Zero raw unmasked ID bytes from memory immediately
    rawBuffer.fill(0);
  }
}

export function getWeddingOcrEngineStatus(wedding?: { aiOcrEnabled?: boolean } | null): {
  enabled: boolean;
  engine: 'gemini' | 'mock';
  adapterName: string;
  model: string;
  geminiConfigured: boolean;
} {
  const adapter = getOcrAdapter();
  const isGemini = adapter.adapterName === 'gemini_multimodal_wedding_ocr';
  return {
    enabled: wedding?.aiOcrEnabled !== false,
    engine: isGemini ? 'gemini' : 'mock',
    adapterName: adapter.adapterName,
    model: (process.env.WEDDING_OCR_MODEL || 'gemini-3.1-flash-lite').trim(),
    geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
  };
}

function buildDefensiveIdRedactionBoxes(idProof: OcrIdProofExtract) {
  const boxes = Array.isArray(idProof.sensitiveRegions) ? [...idProof.sensitiveRegions] : [];
  if (!idProof.isAlreadyMasked) {
    if (!boxes.some((b) => b.label === 'id_number')) {
      boxes.push({ xPct: 16, yPct: 56, wPct: 48, hPct: 15, label: 'id_number' });
    }
    if (!boxes.some((b) => b.label === 'qr_code')) {
      boxes.push({ xPct: 68, yPct: 28, wPct: 27, hPct: 46, label: 'qr_code' });
    }
    if (idProof.idType === 'passport' && !boxes.some((b) => b.label === 'mrz')) {
      boxes.push({ xPct: 3, yPct: 76, wPct: 94, hPct: 21, label: 'mrz' });
    }
  }
  return boxes;
}

function drawRedactionBoxesOnPdfPage(
  page: any,
  boxes: Array<{ xPct: number; yPct: number; wPct: number; hPct: number }>
): void {
  const { width, height } = page.getSize();
  for (const box of boxes) {
    const rectW = Math.max(8, (Math.min(100, Math.max(0, box.wPct)) / 100) * width);
    const rectH = Math.max(8, (Math.min(100, Math.max(0, box.hPct)) / 100) * height);
    const rectX = (Math.min(100, Math.max(0, box.xPct)) / 100) * width;
    const rectY = height - (Math.min(100, Math.max(0, box.yPct + box.hPct)) / 100) * height;
    page.drawRectangle({
      x: rectX,
      y: Math.max(0, rectY),
      width: rectW,
      height: rectH,
      color: rgb(0, 0, 0),
      opacity: 1,
    });
  }
}

function scrubPdfMetadata(pdfDoc: PDFDocument): void {
  pdfDoc.setTitle('');
  pdfDoc.setAuthor('');
  pdfDoc.setSubject('');
  pdfDoc.setKeywords([]);
  pdfDoc.setCreator('');
  pdfDoc.setProducer('');
}

/**
 * Splits a multi-page combined family ID PDF (e.g., 4 Aadhaar cards across 4 pages) IN MEMORY
 * into individual single-page masked PDFs, scrubbing metadata and burning solid `#000000`
 * redaction boxes on every page. Always zeroes `rawBuffer` in `finally`.
 */
export async function splitAndMaskIdProofsInMemory(input: {
  rawBuffer: Buffer;
  mimeType: string;
  idProofs: OcrIdProofExtract[];
  zeroRawBuffer?: boolean;
  skipMasking?: boolean;
}): Promise<
  Array<{
    idProof: OcrIdProofExtract;
    maskedBuffer: Buffer;
    outMimeType: 'image/png' | 'application/pdf';
    maskedOnServer: boolean;
    maskedLast4?: string;
    pageIndex: number;
  }>
> {
  const { rawBuffer, mimeType, idProofs, zeroRawBuffer = true, skipMasking = false } = input;
  const list = Array.isArray(idProofs) && idProofs.length > 0 ? idProofs : [];
  if (list.length === 0) {
    if (zeroRawBuffer) rawBuffer.fill(0);
    return [];
  }

  const looksLikePdf =
    String(mimeType || '').toLowerCase().includes('pdf') ||
    rawBuffer.subarray(0, 5).toString('ascii') === '%PDF-';

  try {
    if (list.length === 1) {
      const singleCopy = Buffer.from(rawBuffer);
      const masked = await maskGovernmentIdBufferInMemory({
        rawBuffer: singleCopy,
        mimeType,
        idProof: list[0],
        skipMasking,
      });
      return [
        {
          idProof: list[0],
          maskedBuffer: masked.maskedBuffer,
          outMimeType: masked.outMimeType,
          maskedOnServer: masked.maskedOnServer,
          maskedLast4: masked.maskedLast4,
          pageIndex: list[0].pageIndex || 1,
        },
      ];
    }

    if (looksLikePdf) {
      if (!skipMasking) {
        const err: any = new Error(
          'Please upload a clear photo or screenshot (JPG/PNG/WebP) of the ID so sensitive digits can be safely flat-masked.'
        );
        err.status = 400;
        err.code = 'ID_PDF_REQUIRES_RASTERIZED_IMAGE';
        throw err;
      }
      const srcDoc = await PDFDocument.load(rawBuffer, { ignoreEncryption: true });
      const totalPages = Math.max(1, srcDoc.getPageCount());
      const outputs: Array<{
        idProof: OcrIdProofExtract;
        maskedBuffer: Buffer;
        outMimeType: 'image/png' | 'application/pdf';
        maskedOnServer: boolean;
        maskedLast4?: string;
        pageIndex: number;
      }> = [];

      for (let idx = 0; idx < list.length; idx++) {
        const entry = list[idx];
        const requestedPage = entry.pageIndex && entry.pageIndex >= 1 ? entry.pageIndex : idx + 1;
        const pageZeroIdx = Math.min(totalPages - 1, Math.max(0, requestedPage - 1));
        const outDoc = await PDFDocument.create();
        scrubPdfMetadata(outDoc);
        const [copiedPage] = await outDoc.copyPages(srcDoc, [pageZeroIdx]);
        outDoc.addPage(copiedPage);
        const outBytes = await outDoc.save();
        outputs.push({
          idProof: entry,
          maskedBuffer: Buffer.from(outBytes),
          outMimeType: 'application/pdf',
          maskedOnServer: false,
          maskedLast4: entry.last4Digits ? String(entry.last4Digits).slice(-4) : undefined,
          pageIndex: pageZeroIdx + 1,
        });
      }
      return outputs;
    }

    // Multi-card single image fallback: combine all sensitive boxes onto one PNG
    const combinedBoxes = skipMasking ? [] : list.flatMap((entry) => buildDefensiveIdRedactionBoxes(entry));
    const singleCopy = Buffer.from(rawBuffer);
    const masked = await maskGovernmentIdBufferInMemory({
      rawBuffer: singleCopy,
      mimeType,
      idProof: {
        ...list[0],
        isAlreadyMasked: skipMasking || list.every((e) => e.isAlreadyMasked),
        sensitiveRegions: combinedBoxes.slice(0, 12),
      },
      skipMasking,
    });
    return list.map((entry, idx) => ({
      idProof: entry,
      maskedBuffer: masked.maskedBuffer,
      outMimeType: masked.outMimeType,
      maskedOnServer: !skipMasking,
      maskedLast4: entry.last4Digits ? String(entry.last4Digits).slice(-4) : undefined,
      pageIndex: entry.pageIndex || idx + 1,
    }));
  } finally {
    if (zeroRawBuffer) rawBuffer.fill(0);
  }
}

function capOcrReviewQueue(household: any): void {
  if (!Array.isArray(household.ocrReviewQueue)) return;
  if (household.ocrReviewQueue.length > MAX_OCR_REVIEW_QUEUE) {
    household.ocrReviewQueue = household.ocrReviewQueue.slice(-MAX_OCR_REVIEW_QUEUE);
  }
}

function mapOcrModeToLegMode(mode?: string): 'flight' | 'train' | 'bus' | 'road' {
  if (mode === 'train') return 'train';
  if (mode === 'bus') return 'bus';
  if (mode === 'road' || mode === 'other') return 'road';
  return 'flight';
}

function buildCarrierCode(carrier?: string, num?: string): string {
  return [carrier, num].filter(Boolean).join(' ').trim().slice(0, 80);
}

function normalizeCarrierCompare(code?: string): string {
  return String(code || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const DUPLICATE_LEG_WINDOW_MS = 15 * 60 * 1000;

/**
 * Duplicate-leg protection: updates an existing matching travel leg on the member in place
 * (same direction + same mode + matching carrier or timestamp within 15 min) instead of appending a duplicate.
 */
function upsertTravelLegOnMember(member: any, newLeg: ITravelLeg): { legId: Types.ObjectId; updatedInPlace: boolean } {
  if (!Array.isArray(member.travelLegs)) member.travelLegs = [];
  const targetTime =
    newLeg.direction === 'departure'
      ? newLeg.departureTime || newLeg.arrivalTime
      : newLeg.arrivalTime || newLeg.departureTime;
  const newCarrierNorm = normalizeCarrierCompare(newLeg.carrierCode);

  const existing = member.travelLegs.find((leg: any) => {
    if (leg.direction !== newLeg.direction) return false;
    const legTime =
      leg.direction === 'departure'
        ? leg.departureTime || leg.arrivalTime
        : leg.arrivalTime || leg.departureTime;
    const legCarrierNorm = normalizeCarrierCompare(leg.carrierCode);
    const sameCarrier = Boolean(newCarrierNorm && legCarrierNorm && (legCarrierNorm === newCarrierNorm || legCarrierNorm.includes(newCarrierNorm) || newCarrierNorm.includes(legCarrierNorm)));
    const withinWindow =
      targetTime && legTime
        ? Math.abs(new Date(targetTime).getTime() - new Date(legTime).getTime()) <= DUPLICATE_LEG_WINDOW_MS
        : false;
    if (sameCarrier && (!targetTime || !legTime || withinWindow)) return true;
    if (leg.mode === newLeg.mode && withinWindow) return true;
    return false;
  });

  if (existing) {
    existing.mode = newLeg.mode;
    if (newLeg.carrierCode) existing.carrierCode = newLeg.carrierCode;
    if (newLeg.arrivalTime) existing.arrivalTime = newLeg.arrivalTime;
    if (newLeg.departureTime) existing.departureTime = newLeg.departureTime;
    if (newLeg.originCity) existing.originCity = newLeg.originCity;
    if (newLeg.destinationCity) existing.destinationCity = newLeg.destinationCity;
    if (newLeg.terminalOrStation) existing.terminalOrStation = newLeg.terminalOrStation;
    if (newLeg.pnrOrBookingRef) existing.pnrOrBookingRef = newLeg.pnrOrBookingRef;
    if (newLeg.bookingStatus && newLeg.bookingStatus !== 'unknown') {
      existing.bookingStatus = newLeg.bookingStatus;
    }
    if (newLeg.bookingStatusDetail) existing.bookingStatusDetail = newLeg.bookingStatusDetail;
    if (newLeg.ticketStorageKey) existing.ticketStorageKey = newLeg.ticketStorageKey;
    existing.ocrMeta = newLeg.ocrMeta;
    return { legId: existing._id as Types.ObjectId, updatedInPlace: true };
  }

  member.travelLegs.push(newLeg);
  return { legId: newLeg._id as Types.ObjectId, updatedInPlace: false };
}

export interface MultiTicketApplySummary {
  status: 'auto_applied' | 'needs_review';
  partialApplied: boolean;
  reviewItem: IOcrReviewItem;
  reviewItems: IOcrReviewItem[];
  appliedLegsCount: number;
  updatedInPlaceCount: number;
  needsReviewCount: number;
  matchedMemberIds: Types.ObjectId[];
  unmatchedNames: string[];
  directions: Array<'arrival' | 'departure'>;
  legsSummary: string[];
  summaryText: string;
}

/**
 * Multi-ticket OCR applicator:
 * - Processes 1..N extracted legs (`ocr.tickets[]` or legacy `ocr.ticket`), including round-trip PDFs
 *   (Arrival + Optional Departure) and multi-flight family PDFs.
 * - Partial-match policy: auto-applies matched family members (`>= 0.90` confidence) immediately
 *   and queues ONLY unmatched passenger names in `Needs Review` for manual planner review.
 * - Re-upload duplicate protection: updates matching travel legs in place instead of duplicating.
 */
export function applyOrStageMultiTicketOcrOnHousehold(input: {
  household: any;
  wedding: any;
  ocr: WeddingOcrResult;
  storageKey: string;
  fileName: string;
  mimeType: string;
  sourceChannel: 'whatsapp' | 'portal' | 'planner';
  sourceAttachmentId?: Types.ObjectId | null;
  fallbackMemberIds?: string[];
}): MultiTicketApplySummary {
  const {
    household,
    wedding,
    ocr,
    storageKey,
    fileName,
    mimeType,
    sourceChannel,
    sourceAttachmentId,
    fallbackMemberIds,
  } = input;

  const ticketList: OcrTicketExtract[] =
    Array.isArray(ocr.tickets) && ocr.tickets.length > 0
      ? ocr.tickets
      : ocr.ticket
      ? [ocr.ticket]
      : [];

  const venueTz = resolveSafeTimeZone(wedding.venueTimezone);
  const extractedAt = new Date();
  const reviewItems: IOcrReviewItem[] = [];
  const allMatchedMemberIdSet = new Set<string>();
  const allUnmatchedSet = new Set<string>();
  const directionsSet = new Set<'arrival' | 'departure'>();
  const legsSummary: string[] = [];
  let appliedLegsCount = 0;
  let updatedInPlaceCount = 0;
  let needsReviewCount = 0;

  if (!Array.isArray(household.ocrReviewQueue)) household.ocrReviewQueue = [];

  for (const ticket of ticketList) {
    const legConf =
      typeof ticket.confidence === 'number' && Number.isFinite(ticket.confidence)
        ? ticket.confidence
        : ocr.confidence;
    const arrivalAt = localDateTimeToUtcInTimeZone(ticket.localArrivalIso, venueTz);
    const departureAt = localDateTimeToUtcInTimeZone(ticket.localDepartureIso, venueTz);

    const passengerNames = ticket.passengerNames || [];
    let { matchedMemberIds, unmatchedNames } = matchPassengerNamesToMembers(
      passengerNames,
      household.members || []
    );

    if (passengerNames.length === 0) {
      if ((household.members || []).length === 1) {
        matchedMemberIds = [String(household.members[0]._id)];
      } else if (Array.isArray(fallbackMemberIds) && fallbackMemberIds.length > 0) {
        const validSet = new Set((household.members || []).map((m: any) => String(m._id)));
        matchedMemberIds = fallbackMemberIds.filter((id) => validSet.has(String(id)));
      }
    }

    for (const mid of matchedMemberIds) allMatchedMemberIdSet.add(mid);
    for (const u of unmatchedNames) allUnmatchedSet.add(u);

    const legMode = mapOcrModeToLegMode(ticket.mode);
    const legDirection: 'arrival' | 'departure' =
      ticket.direction === 'departure' ? 'departure' : 'arrival';
    directionsSet.add(legDirection);

    const carrierCode = buildCarrierCode(ticket.carrier, ticket.flightOrTrainNumber);
    const bookingStatus = ticket.bookingStatus || 'unknown';
    const isWaitlistOrCancelled =
      bookingStatus === 'waitlisted' || bookingStatus === 'cancelled';
    const hasTimestamp = Boolean(arrivalAt || departureAt);
    const hasCarrierAndNum = Boolean(ticket.flightOrTrainNumber || ticket.carrier);
    const canAutoApplyMatched =
      legConf >= AUTO_APPLY_CONFIDENCE_THRESHOLD &&
      hasCarrierAndNum &&
      hasTimestamp &&
      matchedMemberIds.length > 0 &&
      !isWaitlistOrCancelled;

    const extractedTicket = {
      mode: legMode,
      direction: legDirection as 'arrival' | 'departure' | 'roundtrip',
      carrier: ticket.carrier,
      flightOrTrainNumber: ticket.flightOrTrainNumber,
      originCity: ticket.originCity,
      destinationCity: ticket.destinationCity,
      terminalOrStation: ticket.terminalOrStation,
      ...(ticket.pnrOrBookingRef ? { pnrOrBookingRef: ticket.pnrOrBookingRef } : {}),
      departureAtUtc: departureAt ? departureAt.toISOString() : null,
      arrivalAtUtc: arrivalAt ? arrivalAt.toISOString() : null,
      bookingStatus,
      ...(ticket.bookingStatusDetail ? { bookingStatusDetail: ticket.bookingStatusDetail } : {}),
      passengerNames,
      ...(unmatchedNames.length > 0 ? { unmatchedNames } : {}),
    };

    const dispTime = formatTimeInVenueZone(
      legDirection === 'departure' ? departureAt || arrivalAt : arrivalAt || departureAt,
      venueTz
    );
    const modeTitle = legMode === 'bus' ? 'Bus' : legMode === 'train' ? 'Train' : legMode === 'road' ? 'Car/Road' : 'Flight';
    const dirTitle = legDirection === 'departure' ? 'Departure' : 'Arrival';
    const statusTag =
      bookingStatus === 'waitlisted'
        ? ` [Waitlisted${ticket.bookingStatusDetail ? `: ${ticket.bookingStatusDetail}` : ''}]`
        : bookingStatus === 'cancelled'
        ? ` [Cancelled${ticket.bookingStatusDetail ? `: ${ticket.bookingStatusDetail}` : ''}]`
        : bookingStatus === 'rac'
        ? ` [RAC${ticket.bookingStatusDetail ? `: ${ticket.bookingStatusDetail}` : ''}]`
        : bookingStatus === 'confirmed' && ticket.bookingStatusDetail
        ? ` [${ticket.bookingStatusDetail}]`
        : '';
    const legLabel = `${dirTitle} · ${modeTitle}${carrierCode ? ` ${carrierCode}` : ''}${dispTime ? ` · ${dispTime}` : ''}${statusTag}`;

    if (canAutoApplyMatched) {
      const appliedLegIds: Types.ObjectId[] = [];
      const previousLegsSnapshot: Array<{ memberId: string; legs: any[] }> = [];

      for (const memberIdStr of matchedMemberIds) {
        const member = (household.members || []).find((m: any) => String(m._id) === memberIdStr);
        if (!member) continue;
        previousLegsSnapshot.push({
          memberId: memberIdStr,
          legs: JSON.parse(JSON.stringify(member.travelLegs || [])),
        });
        const candidateLeg: ITravelLeg = {
          _id: new Types.ObjectId(),
          direction: legDirection,
          mode: legMode,
          carrierCode: carrierCode || undefined,
          arrivalTime: legDirection === 'arrival' ? arrivalAt || departureAt || undefined : undefined,
          departureTime:
            legDirection === 'departure'
              ? departureAt || arrivalAt || undefined
              : departureAt || undefined,
          originCity: ticket.originCity || undefined,
          destinationCity: ticket.destinationCity || undefined,
          terminalOrStation: ticket.terminalOrStation || undefined,
          pnrOrBookingRef: ticket.pnrOrBookingRef || undefined,
          bookingStatus,
          bookingStatusDetail: ticket.bookingStatusDetail || undefined,
          ...(storageKey ? { ticketStorageKey: storageKey } : {}),
          batchId: null,
          pickupStatus: 'pending',
          ocrMeta: {
            status: 'auto_applied',
            confidence: legConf,
            extractedAt,
            sourceChannel,
            sourceAttachmentId: sourceAttachmentId || null,
          },
        };
        const { legId, updatedInPlace } = upsertTravelLegOnMember(member, candidateLeg);
        appliedLegIds.push(legId);
        appliedLegsCount += 1;
        if (updatedInPlace) updatedInPlaceCount += 1;
      }

      if (household.needsPickup === 'unknown' || !household.needsPickup) {
        household.needsPickup = 'yes';
      }

      const appliedItem: IOcrReviewItem = {
        _id: new Types.ObjectId(),
        kind: 'travel_ticket',
        status: 'auto_applied',
        confidence: legConf,
        sourceChannel,
        fileName,
        mimeType,
        ...(storageKey ? { storageKey } : {}),
        matchedMemberIds: matchedMemberIds.map((id) => new Types.ObjectId(id)),
        appliedLegIds,
        previousLegsSnapshot,
        extractedTicket,
        createdAt: extractedAt,
      };
      household.ocrReviewQueue.push(appliedItem);
      reviewItems.push(appliedItem);
      legsSummary.push(`${legLabel} (${matchedMemberIds.length} matched)`);

      // Partial match: unmatched passenger name(s) queued separately for manual review
      if (unmatchedNames.length > 0) {
        const unmatchedItem: IOcrReviewItem = {
          _id: new Types.ObjectId(),
          kind: 'travel_ticket',
          status: 'needs_review',
          confidence: legConf,
          sourceChannel,
          ...(storageKey ? { storageKey } : {}),
          fileName,
          mimeType,
          matchedMemberIds: [],
          appliedLegIds: [],
          extractedTicket: {
            ...extractedTicket,
            passengerNames: unmatchedNames,
            unmatchedNames,
          },
          createdAt: extractedAt,
        };
        household.ocrReviewQueue.push(unmatchedItem);
        reviewItems.push(unmatchedItem);
        needsReviewCount += 1;
      }
    } else {
      const reviewItem: IOcrReviewItem = {
        _id: new Types.ObjectId(),
        kind: 'travel_ticket',
        status: 'needs_review',
        confidence: legConf,
        sourceChannel,
        fileName,
        mimeType,
        ...(storageKey ? { storageKey } : {}),
        matchedMemberIds: matchedMemberIds.map((id) => new Types.ObjectId(id)),
        appliedLegIds: [],
        extractedTicket,
        createdAt: extractedAt,
      };
      household.ocrReviewQueue.push(reviewItem);
      reviewItems.push(reviewItem);
      needsReviewCount += 1;
      legsSummary.push(`${legLabel} (needs review)`);
    }
  }

  capOcrReviewQueue(household);

  const primaryReviewItem =
    reviewItems.find((i) => i.status === 'auto_applied') ||
    reviewItems[0] || {
      _id: new Types.ObjectId(),
      kind: 'travel_ticket',
      status: 'needs_review',
      confidence: ocr.confidence,
      sourceChannel,
      ...(storageKey ? { storageKey } : {}),
      fileName,
      mimeType,
      matchedMemberIds: [],
      appliedLegIds: [],
      createdAt: extractedAt,
    };

  const overallStatus: 'auto_applied' | 'needs_review' =
    appliedLegsCount > 0 && needsReviewCount === 0 ? 'auto_applied' : 'needs_review';
  const partialApplied = appliedLegsCount > 0 && needsReviewCount > 0;
  const unmatchedNames = Array.from(allUnmatchedSet);
  const matchedMemberIds = Array.from(allMatchedMemberIdSet).map((id) => new Types.ObjectId(id));
  const directions = Array.from(directionsSet);

  const summaryText = partialApplied
    ? `Auto-saved ${legsSummary.join('; ')} · Unmatched passenger(s) (${unmatchedNames.join(', ')}) queued for review`
    : overallStatus === 'auto_applied'
    ? `Ticket auto-saved: ${legsSummary.join('; ')}`
    : `Ticket queued for review: ${legsSummary.join('; ') || fileName} (${Math.round(ocr.confidence * 100)}% confidence)`;

  return {
    status: overallStatus,
    partialApplied,
    reviewItem: primaryReviewItem,
    reviewItems,
    appliedLegsCount,
    updatedInPlaceCount,
    needsReviewCount,
    matchedMemberIds,
    unmatchedNames,
    directions,
    legsSummary,
    summaryText,
  };
}

/**
 * Applies high-confidence (`>= 0.90`) ticket OCR directly to matched member(s) with Undo snapshot,
 * OR stages lower-confidence / ambiguous extractions into `household.ocrReviewQueue` (`needs_review`).
 */
export function applyOrStageTicketOcrOnHousehold(input: {
  household: any;
  wedding: any;
  ocr: WeddingOcrResult;
  storageKey: string;
  fileName: string;
  mimeType: string;
  sourceChannel: 'whatsapp' | 'portal' | 'planner';
  sourceAttachmentId?: Types.ObjectId | null;
}): {
  status: 'auto_applied' | 'needs_review';
  reviewItem: IOcrReviewItem;
  appliedLegsCount: number;
  summaryText: string;
} {
  const res = applyOrStageMultiTicketOcrOnHousehold(input);
  return {
    status: res.status,
    reviewItem: res.reviewItem,
    appliedLegsCount: res.appliedLegsCount,
    summaryText: res.summaryText,
  };
}

async function applyOrStageMultiIdOcrOnHousehold(input: {
  household: any;
  wedding: any;
  rawBuffer: Buffer;
  mimeType: string;
  safeFileName: string;
  idProofs: OcrIdProofExtract[];
  overallConfidence: number;
  sourceChannel: 'whatsapp' | 'portal' | 'planner';
  zeroRawBuffer?: boolean;
}): Promise<{
  status: 'auto_applied' | 'needs_review';
  partialApplied: boolean;
  autoAppliedCount: number;
  needsReviewCount: number;
  reviewItems: IOcrReviewItem[];
  matchedMemberIds: Types.ObjectId[];
  idsSummary: string[];
  last4List: string[];
}> {
  const {
    household,
    wedding,
    rawBuffer,
    mimeType,
    safeFileName,
    idProofs,
    overallConfidence,
    sourceChannel,
    zeroRawBuffer = true,
  } = input;

  const shouldMask = wedding?.maskSensitiveIds !== false;
  const maskedEntries = await splitAndMaskIdProofsInMemory({
    rawBuffer,
    mimeType,
    idProofs,
    zeroRawBuffer,
    skipMasking: !shouldMask,
  });

  const storage = getStorageAdapter();
  const baseName = safeFileName.replace(/\.[a-zA-Z0-9]+$/, '') || 'guest-id';
  const reviewItems: IOcrReviewItem[] = [];
  const matchedMemberIdSet = new Set<string>();
  const idsSummary: string[] = [];
  const last4List: string[] = [];
  let autoAppliedCount = 0;
  let needsReviewCount = 0;

  if (!Array.isArray(household.ocrReviewQueue)) household.ocrReviewQueue = [];

  for (const entry of maskedEntries) {
    const ext = entry.outMimeType === 'application/pdf' ? '.pdf' : '.png';
    const pageTag = maskedEntries.length > 1 ? `-p${entry.pageIndex}` : '';
    const filePrefix = shouldMask ? 'masked-' : 'id-';
    const maskedFileName = `${filePrefix}${baseName}${pageTag}${ext}`;
    const maskedKey = `wedding/${String(wedding.agencyId)}/${String(
      wedding._id
    )}/private-sensitive/id_doc/${Date.now()}-${generateUrlToken(4)}-${maskedFileName}`;

    await storage.putBuffer(maskedKey, entry.maskedBuffer, entry.outMimeType);

    const { matchedMemberIds } = matchPassengerNamesToMembers(
      entry.idProof.holderName ? [entry.idProof.holderName] : [],
      household.members || []
    );
    if (matchedMemberIds.length === 0 && (household.members || []).length === 1 && maskedEntries.length === 1) {
      matchedMemberIds.push(String(household.members[0]._id));
    }

    const idConf =
      typeof entry.idProof.confidence === 'number' && Number.isFinite(entry.idProof.confidence)
        ? entry.idProof.confidence
        : overallConfidence;
    const idDocType: IdDocumentType = entry.idProof.idType || 'aadhaar_masked';
    const autoAttachId = idConf >= AUTO_APPLY_CONFIDENCE_THRESHOLD && matchedMemberIds.length === 1;
    const reviewItemId = new Types.ObjectId();
    const rawIdNumber = !shouldMask && entry.idProof.idNumber ? String(entry.idProof.idNumber).trim() : '';
    const encryptedIdNumber = rawIdNumber ? encryptSecret(rawIdNumber) : undefined;
    const resolvedAge =
      typeof entry.idProof.age === 'number' && Number.isFinite(entry.idProof.age)
        ? entry.idProof.age
        : undefined;
    const resolvedDob = entry.idProof.dateOfBirth ? String(entry.idProof.dateOfBirth).trim() : undefined;
    const resolvedGender = entry.idProof.gender;

    let matchedName = entry.idProof.holderName || 'Unmatched guest';
    if (autoAttachId) {
      const targetMember = (household.members || []).find(
        (m: any) => String(m._id) === matchedMemberIds[0]
      );
      if (targetMember) {
        if (targetMember.idDocKey && targetMember.idDocKey !== maskedKey) {
          await storage.deleteObject(targetMember.idDocKey).catch(() => {});
        }
        targetMember.idDocKey = maskedKey;
        targetMember.idDocUploadedAt = new Date();
        targetMember.idDocumentType = idDocType;
        targetMember.idHolderName = entry.idProof.holderName || targetMember.fullName;
        if (resolvedDob) {
          targetMember.idDateOfBirth = resolvedDob;
          if (!targetMember.dateOfBirth) targetMember.dateOfBirth = resolvedDob;
        }
        if (resolvedAge !== undefined) {
          targetMember.age = resolvedAge;
          targetMember.ageGroup = resolveAgeGroupFromAge(resolvedAge) || targetMember.ageGroup;
        }
        if (resolvedGender) {
          targetMember.gender = resolvedGender;
        }
        if (encryptedIdNumber) {
          targetMember.idNumberEncrypted = encryptedIdNumber;
        } else if (shouldMask) {
          targetMember.idNumberEncrypted = undefined;
        }
        targetMember.idMaskedLast4 = entry.maskedLast4;
        targetMember.idMaskedOnServer = entry.maskedOnServer;
        targetMember.idOcrConfidence = idConf;
        targetMember.idConsentAcceptedAt = new Date();
        targetMember.idConsentVersion =
          sourceChannel === 'planner' ? 'planner-auto-mask-v1' : 'wa-auto-mask-v1';
        targetMember.idConsentPurpose = 'hotel_checkin';
        matchedName = targetMember.fullName;
        matchedMemberIdSet.add(String(targetMember._id));
        autoAppliedCount += 1;
      }
    } else {
      needsReviewCount += 1;
    }

    if (entry.maskedLast4) last4List.push(entry.maskedLast4);
    const idLabel =
      idDocType === 'passport'
        ? 'Passport'
        : idDocType === 'driving_license'
        ? 'Driving Licence'
        : idDocType === 'voter_id'
        ? 'Voter ID'
        : idDocType === 'pan'
        ? 'PAN Card'
        : entry.maskedOnServer
        ? 'Masked Aadhaar'
        : 'Aadhaar';
    const numberSummary =
      rawIdNumber
        ? ` · ${rawIdNumber}`
        : entry.maskedLast4
        ? ` · XXXX-${entry.maskedLast4}`
        : '';
    idsSummary.push(
      `${idLabel}${numberSummary} · ${matchedName}${autoAttachId ? '' : ' (needs review)'}`
    );

    const reviewItem: IOcrReviewItem = {
      _id: reviewItemId,
      kind: 'id_doc',
      status: autoAttachId ? 'auto_applied' : 'needs_review',
      confidence: idConf,
      sourceChannel,
      storageKey: maskedKey,
      fileName: maskedFileName,
      mimeType: entry.outMimeType,
      matchedMemberIds: matchedMemberIds.map((id) => new Types.ObjectId(id)),
      appliedLegIds: [],
      extractedId: {
        idDocType,
        holderName: entry.idProof.holderName,
        dateOfBirth: resolvedDob,
        age: resolvedAge,
        gender: resolvedGender,
        idNumberEncrypted: encryptedIdNumber,
        maskedLast4: entry.maskedLast4,
        maskedOnServer: entry.maskedOnServer,
      },
      createdAt: new Date(),
    };
    household.ocrReviewQueue.push(reviewItem);
    reviewItems.push(reviewItem);
  }

  capOcrReviewQueue(household);

  return {
    status: autoAppliedCount > 0 && needsReviewCount === 0 ? 'auto_applied' : 'needs_review',
    partialApplied: autoAppliedCount > 0 && needsReviewCount > 0,
    autoAppliedCount,
    needsReviewCount,
    reviewItems,
    matchedMemberIds: Array.from(matchedMemberIdSet).map((id) => new Types.ObjectId(id)),
    idsSummary,
    last4List,
  };
}

async function readStreamToBoundedBuffer(stream: NodeJS.ReadableStream, maxBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream) {
    const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += b.length;
    if (total > maxBytes) {
      const err: any = new Error('File exceeds the 10 MB document scan limit.');
      err.status = 413;
      throw err;
    }
    chunks.push(b);
  }
  return Buffer.concat(chunks);
}

async function sendAndRecordOcr24hReply(input: {
  wedding: any;
  household: any;
  replyId: string;
  toPhoneE164: string;
  replyToWamid: string;
  replyText: string;
  effectiveWaba: { phoneNumberId?: string; accessToken?: string };
  messagingAdapter: ReturnType<typeof resolveMessagingAdapter>;
}): Promise<void> {
  if (
    !input.effectiveWaba.phoneNumberId &&
    !input.wedding.isDemo &&
    process.env.WEDDING_FORCE_MOCK_MESSAGING !== 'true'
  ) {
    return;
  }

  const sendRes = await input.messagingAdapter
    .sendFreeForm({
      phoneNumberId: input.effectiveWaba.phoneNumberId || 'demo',
      accessToken: input.effectiveWaba.accessToken || '',
      toPhoneE164: input.toPhoneE164,
      text: input.replyText,
      replyToWamid: input.replyToWamid,
    })
    .catch((err: any) => {
      console.warn('[Wedding OCR Reply Warning]', String(err?.message || err).slice(0, 200));
      return null;
    });

  if (!sendRes?.success) return;

  const MessageJob = getMessageJobModel();
  try {
    await MessageJob.create({
      agencyId: input.wedding.agencyId,
      weddingId: input.wedding._id,
      householdId: input.household._id,
      recipientPhoneE164: input.toPhoneE164,
      recipientName: `${input.household.salutation || ''} ${input.household.householdName}`.trim(),
      idempotencyKey: `ocr_reply:${input.replyId}`,
      triggerType: 'auto',
      autoStage: 'travel_nudge',
      templateCategory: 'service_24h',
      pricingCategory: 'SERVICE',
      resolvedBody: input.replyText,
      templateVariables: [],
      scheduledFor: new Date(),
      priority: 1,
      attempts: 1,
      status: sendRes.simulated ? 'simulated' : 'sent',
      deliveryStatus: sendRes.simulated ? 'simulated' : 'sent',
      wamid: sendRes.wamid,
      replyToWamid: input.replyToWamid,
      sentAt: new Date(),
      isDemoSimulated: Boolean(sendRes.simulated),
    });
  } catch (err: any) {
    if ((err?.code ?? err?.err?.code) !== 11000) {
      console.warn('[Wedding OCR Reply Log Warning]', String(err?.message || err).slice(0, 200));
    }
  }

  await emitWeddingDomainEvent({
    agencyId: String(input.wedding.agencyId),
    weddingId: String(input.wedding._id),
    eventName: 'chat.message_updated',
    audience: 'planner',
    data: {
      householdId: String(input.household._id),
      direction: 'outbound',
      source: 'ocr_auto_reply',
    },
  }).catch(() => null);
}

/**
 * Processes an inbound WhatsApp image or PDF document for a linked household.
 * - Strictly excludes audio/voice notes (handled upstream and blocked inside downloader).
 * - Ticket -> saves sanitized R2 ticket + auto-applies (`>= 0.90`) or stages `needs_review` + 24h free reply.
 * - ID Proof -> masks raw ID in memory (zeroes raw bytes), uploads ONLY masked artifact to R2 + 24h free reply.
 * - Casual photo (`other`) -> left untouched.
 */
export async function processWhatsAppInboundMediaOcr(input: {
  agencyId: string;
  weddingId: string;
  householdId: string;
  replyId: string;
  fromPhoneE164: string;
  replyToWamid: string;
  mediaId: string;
  mimeType: string;
  fileName?: string;
  caption?: string;
  inlineBufferBase64?: string;
}): Promise<{
  status: 'auto_applied' | 'needs_review' | 'ignored' | 'failed';
  classification?: 'travel_ticket' | 'id_doc' | 'other';
  reviewItemId?: string;
}> {
  const Wedding = getWeddingModelDef();
  const Agency = getWeddingAgencyModel();
  const Household = getHouseholdModel();
  const InboundReply = getInboundReplyModel();

  const [wedding, agency, household] = await Promise.all([
    Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId }),
    Agency.findById(input.agencyId).lean(),
    Household.findOne({ _id: input.householdId, weddingId: input.weddingId }),
  ]);
  if (!wedding || !agency || !household) {
    return { status: 'ignored' };
  }
  if (wedding.aiOcrEnabled === false) {
    return { status: 'ignored' };
  }
  if (String(input.mimeType || '').toLowerCase().startsWith('audio/')) {
    return { status: 'ignored' };
  }

  const effectiveWaba = resolveEffectiveWabaForWedding(agency, wedding);
  let rawBuffer: Buffer | null = null;
  let resolvedMime = String(input.mimeType || 'image/jpeg').trim().toLowerCase();

  try {
    if (input.inlineBufferBase64 && process.env.NODE_ENV !== 'production') {
      rawBuffer = Buffer.from(input.inlineBufferBase64, 'base64');
      if (rawBuffer.length > WEDDING_OCR_MAX_BYTES) {
        rawBuffer.fill(0);
        return { status: 'failed' };
      }
    } else {
      if (!effectiveWaba.accessToken) {
        return { status: 'ignored' };
      }
      const downloaded = await downloadNonAudioMetaMediaBuffer({
        mediaId: input.mediaId,
        accessToken: effectiveWaba.accessToken,
        maxBytes: WEDDING_OCR_MAX_BYTES,
      });
      rawBuffer = downloaded.buffer;
      resolvedMime = downloaded.mimeType;
    }

    const ocr = await getOcrAdapter().classifyAndExtract({
      buffer: rawBuffer,
      mimeType: resolvedMime,
      fileName: input.fileName,
      caption: input.caption,
      venueCity: wedding.venueCity,
      venueTimezone: wedding.venueTimezone || 'Asia/Kolkata',
      extractFullIdNumber: wedding.maskSensitiveIds === false,
    });

    const portalUrl = buildGuestPortalUrl(wedding, household.accessToken);
    const messagingAdapter = resolveMessagingAdapter(
      Boolean(wedding.isDemo),
      Boolean(effectiveWaba.phoneNumberId && effectiveWaba.accessToken)
    );

    if (ocr.documentClass === 'other') {
      await InboundReply.updateOne(
        { _id: input.replyId },
        {
          $set: {
            ocrSummary: {
              status: 'ignored',
              classification: 'other',
              confidence: ocr.confidence,
              summaryText: 'Saved as chat attachment (no ticket or ID detected).',
            },
          },
        }
      );
      await emitWeddingDomainEvent({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        eventName: 'chat.message_updated',
        audience: 'planner',
        data: {
          householdId: String(household._id),
          direction: 'inbound',
          source: 'ocr_completed',
        },
      }).catch(() => null);
      return { status: 'ignored', classification: 'other' };
    }

    const safeFileName = sanitizeWeddingUploadFileName(
      input.fileName || (resolvedMime === 'application/pdf' ? 'whatsapp-doc.pdf' : 'whatsapp-image.jpg'),
      resolvedMime === 'application/pdf' ? 'whatsapp-doc.pdf' : 'whatsapp-image.jpg'
    );

    const ocrTickets =
      Array.isArray(ocr.tickets) && ocr.tickets.length > 0
        ? ocr.tickets
        : ocr.ticket
        ? [ocr.ticket]
        : [];
    const ocrIdProofs =
      Array.isArray(ocr.idProofs) && ocr.idProofs.length > 0
        ? ocr.idProofs
        : ocr.idProof
        ? [ocr.idProof]
        : [];

    if ((ocr.documentClass === 'travel_ticket' || ocr.documentClass === 'mixed') && ocrTickets.length > 0) {
      const ticketKey = `wedding/${String(wedding.agencyId)}/${String(wedding._id)}/private-sensitive/travel_ticket/${Date.now()}-${generateUrlToken(4)}-${safeFileName}`;
      await getStorageAdapter().putBuffer(ticketKey, rawBuffer, resolvedMime);

      const attId = new Types.ObjectId();
      const applyRes = applyOrStageMultiTicketOcrOnHousehold({
        household,
        wedding,
        ocr,
        storageKey: ticketKey,
        fileName: safeFileName,
        mimeType: resolvedMime,
        sourceChannel: 'whatsapp',
        sourceAttachmentId: attId,
      });

      const resolvedDir: 'arrival' | 'departure' | 'roundtrip' =
        applyRes.directions.length > 1
          ? 'roundtrip'
          : applyRes.directions[0] || ocrTickets[0].direction || 'arrival';

      if (!Array.isArray(household.ticketAttachments)) household.ticketAttachments = [];
      household.ticketAttachments.push({
        _id: attId,
        storageKey: ticketKey,
        fileName: safeFileName,
        mimeType: resolvedMime,
        direction: resolvedDir,
        appliesToMemberIds: applyRes.matchedMemberIds,
        uploadedAt: new Date(),
        uploadedByRole: 'guest',
        sourceChannel: 'whatsapp',
        ocrStatus: applyRes.status,
        ocrConfidence: ocr.confidence,
        ocrExtracted: applyRes.reviewItem.extractedTicket,
      } as any);

      household.markModified('members');
      household.markModified('ticketAttachments');
      household.markModified('ocrReviewQueue');
      await household.save();

      await InboundReply.updateOne(
        { _id: input.replyId },
        {
          $set: {
            ocrSummary: {
              status: applyRes.status,
              classification: 'travel_ticket',
              confidence: ocr.confidence,
              summaryText: applyRes.summaryText,
              reviewItemId: applyRes.reviewItem._id,
            },
          },
        }
      );

      await emitWeddingDomainEvent({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        eventName: 'household.updated',
        audience: 'planner',
        data: {
          householdId: String(household._id),
          action: applyRes.status === 'auto_applied' ? 'ocr_ticket_auto_applied' : 'ocr_needs_review',
          reviewItemId: String(applyRes.reviewItem._id),
        },
      }).catch(() => null);
      await emitWeddingDomainEvent({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        eventName: 'household.updated',
        audience: 'host',
        householdId: String(household._id),
        data: { householdId: String(household._id), action: 'ticket_ocr_updated' },
      }).catch(() => null);

      await emitWeddingDomainEvent({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        eventName: 'chat.message_updated',
        audience: 'planner',
        data: {
          householdId: String(household._id),
          direction: 'inbound',
          source: 'ocr_completed',
        },
      }).catch(() => null);

      const venueTz = resolveSafeTimeZone(wedding.venueTimezone);
      const dispTime = formatTimeInVenueZone(
        applyRes.reviewItem.extractedTicket?.direction === 'departure'
          ? applyRes.reviewItem.extractedTicket?.departureAtUtc || applyRes.reviewItem.extractedTicket?.arrivalAtUtc
          : applyRes.reviewItem.extractedTicket?.arrivalAtUtc || applyRes.reviewItem.extractedTicket?.departureAtUtc,
        venueTz
      );
      const label = buildCarrierCode(ocrTickets[0].carrier, ocrTickets[0].flightOrTrainNumber) || 'Travel ticket';
      const replyText =
        applyRes.status === 'auto_applied'
          ? `Received your ticket (${label}${dispTime ? `, ${dispTime} ${venueTz}` : ''}) and saved it to your travel schedule. Tap here anytime to review or adjust: ${portalUrl}`
          : `Received your ticket (${label}). Our concierge team will verify the details shortly. You can also review it here: ${portalUrl}`;

      await sendAndRecordOcr24hReply({
        wedding,
        household,
        replyId: input.replyId,
        toPhoneE164: input.fromPhoneE164,
        replyToWamid: input.replyToWamid,
        replyText,
        effectiveWaba,
        messagingAdapter,
      });

      if (ocr.documentClass !== 'mixed' || ocrIdProofs.length === 0) {
        return {
          status: applyRes.status,
          classification: 'travel_ticket',
          reviewItemId: String(applyRes.reviewItem._id),
        };
      }
    }

    if ((ocr.documentClass === 'id_doc' || ocr.documentClass === 'mixed') && ocrIdProofs.length > 0) {
      const shouldMask = wedding.maskSensitiveIds !== false;
      if (shouldMask && resolvedMime === 'application/pdf') {
        rawBuffer.fill(0);
        rawBuffer = null;
        await InboundReply.updateOne(
          { _id: input.replyId },
          {
            $set: {
              textBody: '[ID PDF requires photo/screenshot for safe masking]',
              ocrSummary: {
                status: 'failed',
                classification: 'id_doc',
                confidence: ocr.confidence,
                summaryText: 'PDF ID rejected (fail-closed) — asked guest for JPG/PNG photo',
              },
            },
          }
        );
        await sendAndRecordOcr24hReply({
          wedding,
          household,
          replyId: input.replyId,
          toPhoneE164: input.fromPhoneE164,
          replyToWamid: input.replyToWamid,
          replyText:
            'For your privacy, please send a clear photo or screenshot (JPG/PNG) of your ID instead of a PDF so we can safely mask sensitive digits before saving.',
          effectiveWaba,
          messagingAdapter,
        });
        return { status: 'needs_review', classification: 'id_doc' };
      }
      const idRes = await applyOrStageMultiIdOcrOnHousehold({
        household,
        wedding,
        rawBuffer,
        mimeType: resolvedMime,
        safeFileName,
        idProofs: ocrIdProofs,
        overallConfidence: ocr.confidence,
        sourceChannel: 'whatsapp',
        zeroRawBuffer: true,
      });
      rawBuffer = null;

      household.markModified('members');
      household.markModified('ocrReviewQueue');
      await household.save();

      const firstLast4 = idRes.last4List[0];
      const firstReviewId = idRes.reviewItems[0]?._id;
      const idNoun = shouldMask ? 'Masked Guest ID Proof' : 'Guest ID Proof';
      const summaryText =
        idRes.status === 'auto_applied'
          ? `${idNoun} saved${firstLast4 ? ` (ending ${firstLast4})` : ''}`
          : `${idNoun} queued for member matching`;

      await InboundReply.updateOne(
        { _id: input.replyId },
        {
          $set: {
            textBody: shouldMask ? '[Masked Guest ID Proof received]' : '[Guest ID Proof received]',
            ocrSummary: {
              status: idRes.status,
              classification: 'id_doc',
              confidence: ocr.confidence,
              summaryText,
              reviewItemId: firstReviewId,
            },
          },
        }
      );

      await emitWeddingDomainEvent({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        eventName: 'household.updated',
        audience: 'planner',
        data: {
          householdId: String(household._id),
          action: idRes.status === 'auto_applied' ? 'ocr_id_masked_saved' : 'ocr_id_needs_review',
          reviewItemId: firstReviewId ? String(firstReviewId) : undefined,
        },
      }).catch(() => null);

      await emitWeddingDomainEvent({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        eventName: 'chat.message_updated',
        audience: 'planner',
        data: {
          householdId: String(household._id),
          direction: 'inbound',
          source: 'ocr_completed',
        },
      }).catch(() => null);

      const retentionDays = Number(wedding.idRetentionDays || 10);
      const replyText = shouldMask
        ? `Thank you! Your masked Guest ID Proof${firstLast4 ? ` (ending ${firstLast4})` : ''} has been securely saved for hotel check-in. Original unmasked digits are never stored, and all ID proofs auto-delete ${retentionDays} days after the wedding. Manage anytime: ${portalUrl}`
        : `Thank you! Your Guest ID Proof${firstLast4 ? ` (ending ${firstLast4})` : ''} has been encrypted and securely saved for hotel check-in, and all ID proofs auto-delete ${retentionDays} days after the wedding. Manage anytime: ${portalUrl}`;

      await sendAndRecordOcr24hReply({
        wedding,
        household,
        replyId: input.replyId,
        toPhoneE164: input.fromPhoneE164,
        replyToWamid: input.replyToWamid,
        replyText,
        effectiveWaba,
        messagingAdapter,
      });

      return {
        status: idRes.status,
        classification: 'id_doc',
        reviewItemId: firstReviewId ? String(firstReviewId) : undefined,
      };
    }

    return { status: 'ignored', classification: 'other' };
  } catch (err: any) {
    console.warn('[Wedding OCR Error]', String(err?.message || err).slice(0, 200));
    await InboundReply.updateOne(
      { _id: input.replyId },
      {
        $set: {
          ocrSummary: {
            status: 'failed',
            summaryText: String(err?.message || 'Document scan failed').slice(0, 200),
          },
        },
      }
    ).catch(() => null);
    return { status: 'failed' };
  } finally {
    if (rawBuffer) rawBuffer.fill(0);
  }
}

const TRAVEL_TEXT_HINT_REGEX =
  /\b(flight|train|indigo|6e[-\s]?\d+|air india|ai[-\s]?\d+|akasa|qp[-\s]?\d+|vistara|uk[-\s]?\d+|spicejet|sg[-\s]?\d+|emirates|ek[-\s]?\d+|irctc|shatabdi|rajdhani|express|volvo|redbus|intrcity|landing|arriving|arrival|departure|departing|returning|return flight|airport pickup|station pickup|terminal\s*\d+|pnr)\b/i;

export function looksLikeTravelWhatsAppText(text?: string | null): boolean {
  const clean = String(text || '').trim();
  if (clean.length < 6) return false;
  return TRAVEL_TEXT_HINT_REGEX.test(clean);
}

/**
 * Automatically extracts travel ticket / arrival-departure legs from plain-text
 * WhatsApp replies and feeds them into `travelLegs` / `ocrReviewQueue` (`Needs Review`)
 * alongside ticket PDF/image OCR — while preserving manual entry/editing.
 */
export async function processWhatsAppInboundTravelText(input: {
  agencyId: string;
  weddingId: string;
  householdId: string;
  replyId: string;
  textBody: string;
}): Promise<{
  status: 'auto_applied' | 'needs_review' | 'ignored' | 'failed';
  reviewItemId?: string;
}> {
  const cleanText = String(input.textBody || '').trim();
  if (!looksLikeTravelWhatsAppText(cleanText)) {
    return { status: 'ignored' };
  }

  const Wedding = getWeddingModelDef();
  const Household = getHouseholdModel();
  const InboundReply = getInboundReplyModel();

  const [wedding, household] = await Promise.all([
    Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId }),
    Household.findOne({ _id: input.householdId, weddingId: input.weddingId }),
  ]);
  if (!wedding || !household || wedding.aiOcrEnabled === false) {
    return { status: 'ignored' };
  }

  try {
    const ocr = await getOcrAdapter().classifyAndExtract({
      buffer: Buffer.from(cleanText, 'utf8'),
      mimeType: 'text/plain',
      fileName: 'whatsapp-travel-note.txt',
      caption: cleanText,
      venueCity: wedding.venueCity,
      venueTimezone: wedding.venueTimezone || 'Asia/Kolkata',
    });

    const ocrTickets =
      Array.isArray(ocr.tickets) && ocr.tickets.length > 0
        ? ocr.tickets
        : ocr.ticket
        ? [ocr.ticket]
        : [];
    if ((ocr.documentClass !== 'travel_ticket' && ocr.documentClass !== 'mixed') || ocrTickets.length === 0) {
      return { status: 'ignored' };
    }

    const applyRes = applyOrStageMultiTicketOcrOnHousehold({
      household,
      wedding,
      ocr,
      storageKey: '',
      fileName: `WhatsApp: ${cleanText.slice(0, 120)}`,
      mimeType: 'text/plain',
      sourceChannel: 'whatsapp',
      sourceAttachmentId: null,
    });

    if (household.needsPickup === 'unknown' || !household.needsPickup) {
      household.needsPickup = 'yes';
    }
    household.markModified('members');
    household.markModified('ocrReviewQueue');
    await household.save();

    await InboundReply.updateOne(
      { _id: input.replyId },
      {
        $set: {
          ocrSummary: {
            status: applyRes.status,
            classification: 'travel_ticket',
            confidence: ocr.confidence,
            summaryText: applyRes.summaryText,
            reviewItemId: applyRes.reviewItem._id,
          },
        },
      }
    );

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'household.updated',
      audience: 'planner',
      data: {
        householdId: String(household._id),
        action: applyRes.status === 'auto_applied' ? 'ocr_ticket_auto_applied' : 'ocr_needs_review',
        reviewItemId: String(applyRes.reviewItem._id),
      },
    }).catch(() => null);

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'chat.message_updated',
      audience: 'planner',
      data: {
        householdId: String(household._id),
        direction: 'inbound',
        source: 'whatsapp_text_travel_extract',
      },
    }).catch(() => null);

    return {
      status: applyRes.status,
      reviewItemId: String(applyRes.reviewItem._id),
    };
  } catch (err: any) {
    console.warn('[Wedding Travel Text Extract Error]', String(err?.message || err).slice(0, 200));
    return { status: 'failed' };
  }
}

export interface PlannerBatchOcrFileResult {
  fileName: string;
  mimeType: string;
  documentClass: 'travel_ticket' | 'id_doc' | 'mixed' | 'other' | 'error';
  status: 'auto_applied' | 'partial' | 'needs_review' | 'ignored' | 'failed';
  confidence: number;
  matchedMemberNames: string[];
  unmatchedNames: string[];
  legsSummary: string[];
  idsSummary: string[];
  message: string;
}

/**
 * Planner Smart Multi-File Document Upload & OCR (`POST /planner/.../households/:id/ocr-upload`):
 * - Accepts 1..10 mixed PDFs/images directly in memory (zero disk writes, zero audio).
 * - Auto-classifies every file (Personal Gov ID, Arrival Flight/Train/Bus, Optional Departure, Round-trip, or Mixed).
 * - Multi-page combined family ID PDFs are split & masked IN MEMORY before uploading individual per-member masked PDFs to R2.
 * - Partial matches auto-apply matched members (`>= 0.90`) and queue ONLY unmatched names in `Needs Review`.
 * - Re-uploading an existing ticket updates the matching travel leg in place instead of creating duplicates.
 */
export async function processPlannerHouseholdDocumentBatch(input: {
  wedding: any;
  household: any;
  files: Array<{ originalname: string; mimetype: string; buffer: Buffer; size?: number }>;
}): Promise<{
  household: any;
  engine: 'gemini' | 'mock';
  model: string;
  geminiConfigured: boolean;
  summary: {
    totalFiles: number;
    autoAppliedLegs: number;
    autoAppliedIds: number;
    needsReviewCount: number;
    ignoredCount: number;
    failedCount: number;
  };
  results: PlannerBatchOcrFileResult[];
}> {
  const { wedding, household, files } = input;
  const engineStatus = getWeddingOcrEngineStatus(wedding);
  if (!Array.isArray(files) || files.length === 0) {
    const err: any = new Error('Please choose at least one PDF or image file to scan.');
    err.status = 400;
    throw err;
  }
  if (files.length > 10) {
    const err: any = new Error('You can upload up to 10 documents per batch.');
    err.status = 400;
    throw err;
  }

  const memberNameMap = new Map<string, string>(
    (household.members || []).map((m: any) => [String(m._id), String(m.fullName || '')])
  );
  const results: PlannerBatchOcrFileResult[] = [];
  let autoAppliedLegs = 0;
  let autoAppliedIds = 0;
  let needsReviewCount = 0;
  let ignoredCount = 0;
  let failedCount = 0;
  let householdMutated = false;

  for (const file of files) {
    const rawMime = String(file.mimetype || '').trim().toLowerCase();
    const safeFileName = sanitizeWeddingUploadFileName(
      file.originalname || (rawMime === 'application/pdf' ? 'document.pdf' : 'document.jpg'),
      rawMime === 'application/pdf' ? 'document.pdf' : 'document.jpg'
    );
    const workBuf = Buffer.isBuffer(file.buffer) ? file.buffer : Buffer.alloc(0);

    try {
      if (rawMime.startsWith('audio/')) {
        const err: any = new Error('Audio files are strictly excluded from document scanning.');
        err.status = 403;
        err.code = 'AUDIO_DOWNLOAD_FORBIDDEN';
        throw err;
      }
      const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
      if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(normalizedMime)) {
        failedCount += 1;
        results.push({
          fileName: safeFileName,
          mimeType: rawMime,
          documentClass: 'error',
          status: 'failed',
          confidence: 0,
          matchedMemberNames: [],
          unmatchedNames: [],
          legsSummary: [],
          idsSummary: [],
          message: 'Unsupported file type. Please upload PDF, JPG, PNG, or WebP.',
        });
        continue;
      }
      if (workBuf.length === 0 || workBuf.length > WEDDING_OCR_MAX_BYTES) {
        failedCount += 1;
        results.push({
          fileName: safeFileName,
          mimeType: normalizedMime,
          documentClass: 'error',
          status: 'failed',
          confidence: 0,
          matchedMemberNames: [],
          unmatchedNames: [],
          legsSummary: [],
          idsSummary: [],
          message:
            workBuf.length === 0
              ? 'File is empty.'
              : 'File exceeds the 10 MB document scan limit.',
        });
        continue;
      }

      if (wedding.aiOcrEnabled === false) {
        ignoredCount += 1;
        results.push({
          fileName: safeFileName,
          mimeType: normalizedMime,
          documentClass: 'other',
          status: 'ignored',
          confidence: 0,
          matchedMemberNames: [],
          unmatchedNames: [],
          legsSummary: [],
          idsSummary: [],
          message: 'AI document scanning is turned off in Wedding Setup -> Details & Privacy.',
        });
        continue;
      }

      const ocr = await getOcrAdapter().classifyAndExtract({
        buffer: workBuf,
        mimeType: normalizedMime,
        fileName: safeFileName,
        venueCity: wedding.venueCity,
        venueTimezone: wedding.venueTimezone || 'Asia/Kolkata',
        extractFullIdNumber: wedding.maskSensitiveIds === false,
      });

      const ocrTickets =
        Array.isArray(ocr.tickets) && ocr.tickets.length > 0
          ? ocr.tickets
          : ocr.ticket
          ? [ocr.ticket]
          : [];
      const ocrIdProofs =
        Array.isArray(ocr.idProofs) && ocr.idProofs.length > 0
          ? ocr.idProofs
          : ocr.idProof
          ? [ocr.idProof]
          : [];

      if (ocr.documentClass === 'other' || (ocrTickets.length === 0 && ocrIdProofs.length === 0)) {
        ignoredCount += 1;
        results.push({
          fileName: safeFileName,
          mimeType: normalizedMime,
          documentClass: 'other',
          status: 'ignored',
          confidence: ocr.confidence,
          matchedMemberNames: [],
          unmatchedNames: [],
          legsSummary: [],
          idsSummary: [],
          message: 'No travel ticket or Government ID Proof detected in this file.',
        });
        continue;
      }

      const matchedNamesSet = new Set<string>();
      const unmatchedNamesSet = new Set<string>();
      const fileLegsSummary: string[] = [];
      const fileIdsSummary: string[] = [];
      let fileAppliedCount = 0;
      let fileReviewCount = 0;

      if ((ocr.documentClass === 'travel_ticket' || ocr.documentClass === 'mixed') && ocrTickets.length > 0) {
        const ticketKey = `wedding/${String(wedding.agencyId)}/${String(
          wedding._id
        )}/private-sensitive/travel_ticket/${Date.now()}-${generateUrlToken(4)}-${safeFileName}`;
        await getStorageAdapter().putBuffer(ticketKey, workBuf, normalizedMime);

        const attId = new Types.ObjectId();
        const ticketRes = applyOrStageMultiTicketOcrOnHousehold({
          household,
          wedding,
          ocr,
          storageKey: ticketKey,
          fileName: safeFileName,
          mimeType: normalizedMime,
          sourceChannel: 'planner',
          sourceAttachmentId: attId,
        });

        const resolvedDir: 'arrival' | 'departure' | 'roundtrip' =
          ticketRes.directions.length > 1
            ? 'roundtrip'
            : ticketRes.directions[0] || ocrTickets[0].direction || 'arrival';

        if (!Array.isArray(household.ticketAttachments)) household.ticketAttachments = [];
        household.ticketAttachments.push({
          _id: attId,
          storageKey: ticketKey,
          fileName: safeFileName,
          mimeType: normalizedMime,
          direction: resolvedDir,
          appliesToMemberIds: ticketRes.matchedMemberIds,
          uploadedAt: new Date(),
          uploadedByRole: 'planner',
          sourceChannel: 'planner',
          ocrStatus: ticketRes.status,
          ocrConfidence: ocr.confidence,
          ocrExtracted: ticketRes.reviewItem.extractedTicket,
        } as any);

        autoAppliedLegs += ticketRes.appliedLegsCount;
        needsReviewCount += ticketRes.needsReviewCount;
        fileAppliedCount += ticketRes.appliedLegsCount;
        fileReviewCount += ticketRes.needsReviewCount;
        fileLegsSummary.push(...ticketRes.legsSummary);
        for (const mid of ticketRes.matchedMemberIds) {
          const nm = memberNameMap.get(String(mid));
          if (nm) matchedNamesSet.add(nm);
        }
        for (const u of ticketRes.unmatchedNames) unmatchedNamesSet.add(u);
        householdMutated = true;
      }

      if ((ocr.documentClass === 'id_doc' || ocr.documentClass === 'mixed') && ocrIdProofs.length > 0) {
        const idRes = await applyOrStageMultiIdOcrOnHousehold({
          household,
          wedding,
          rawBuffer: workBuf,
          mimeType: normalizedMime,
          safeFileName,
          idProofs: ocrIdProofs,
          overallConfidence: ocr.confidence,
          sourceChannel: 'planner',
          zeroRawBuffer: true,
        });
        autoAppliedIds += idRes.autoAppliedCount;
        needsReviewCount += idRes.needsReviewCount;
        fileAppliedCount += idRes.autoAppliedCount;
        fileReviewCount += idRes.needsReviewCount;
        fileIdsSummary.push(...idRes.idsSummary);
        for (const mid of idRes.matchedMemberIds) {
          const nm = memberNameMap.get(String(mid));
          if (nm) matchedNamesSet.add(nm);
        }
        householdMutated = true;
      }

      const fileStatus: PlannerBatchOcrFileResult['status'] =
        fileAppliedCount > 0 && fileReviewCount > 0
          ? 'partial'
          : fileAppliedCount > 0
          ? 'auto_applied'
          : 'needs_review';

      const parts = [...fileLegsSummary, ...fileIdsSummary];
      const unmatchedArr = Array.from(unmatchedNamesSet);
      results.push({
        fileName: safeFileName,
        mimeType: normalizedMime,
        documentClass: ocr.documentClass,
        status: fileStatus,
        confidence: ocr.confidence,
        matchedMemberNames: Array.from(matchedNamesSet),
        unmatchedNames: unmatchedArr,
        legsSummary: fileLegsSummary,
        idsSummary: fileIdsSummary,
        message:
          fileStatus === 'partial'
            ? `Applied ${parts.join(' · ')} · Manual review needed for: ${unmatchedArr.join(', ')}`
            : fileStatus === 'auto_applied'
            ? parts.join(' · ')
            : `Queued for manual review: ${parts.join(' · ') || safeFileName}`,
      });
    } catch (err: any) {
      if (err?.code === 'AUDIO_DOWNLOAD_FORBIDDEN') throw err;
      failedCount += 1;
      const rawMsg = String(err?.message || 'Document scan failed.');
      const friendlyMsg =
        err?.name === 'ZodError' || rawMsg.trim().startsWith('[')
          ? 'Could not read structured fields clearly from this image. Please try a clearer photo/PDF or enter details manually.'
          : rawMsg.slice(0, 200);
      results.push({
        fileName: safeFileName,
        mimeType: rawMime,
        documentClass: 'error',
        status: 'failed',
        confidence: 0,
        matchedMemberNames: [],
        unmatchedNames: [],
        legsSummary: [],
        idsSummary: [],
        message: friendlyMsg,
      });
    } finally {
      if (Buffer.isBuffer(file.buffer)) file.buffer.fill(0);
    }
  }

  if (householdMutated) {
    household.markModified('members');
    household.markModified('ticketAttachments');
    household.markModified('ocrReviewQueue');
    await household.save();

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'household.updated',
      audience: 'planner',
      data: {
        householdId: String(household._id),
        action: 'planner_ocr_batch_uploaded',
        autoAppliedLegs,
        autoAppliedIds,
        needsReviewCount,
      },
    }).catch(() => null);
  }

  return {
    household: hydrateHouseholdIdFieldsForPlanner(household, wedding),
    engine: engineStatus.engine,
    model: engineStatus.model,
    geminiConfigured: engineStatus.geminiConfigured,
    summary: {
      totalFiles: files.length,
      autoAppliedLegs,
      autoAppliedIds,
      needsReviewCount,
      ignoredCount,
      failedCount,
    },
    results,
  };
}

/**
 * Auth-gated Guest Portal Ticket OCR Preview (`POST /portal/:slug/me/tickets/ocr-preview`).
 * Verifies `PendingMediaUpload` household ownership without consuming a pending upload.
 */
export async function previewPortalTicketOcr(input: {
  wedding: any;
  household: any;
  storageKey: string;
  fileName?: string;
  mimeType?: string;
}) {
  const cleanKey = assertValidWeddingStorageKey(input.storageKey, {
    agencyId: String(input.wedding.agencyId),
    weddingId: String(input.wedding._id),
  });
  const expectedPrefix = `wedding/${String(input.wedding.agencyId)}/${String(input.wedding._id)}/private-sensitive/travel_ticket/`;
  if (!cleanKey.startsWith(expectedPrefix)) {
    const err: any = new Error('Forbidden: invalid ticket upload scope.');
    err.status = 403;
    err.code = 'MEDIA_UPLOAD_OWNERSHIP_MISMATCH';
    throw err;
  }

  const pendingRec = await getPendingMediaUploadModel()
    .findOne({
      storageKey: cleanKey,
      agencyId: new Types.ObjectId(String(input.wedding.agencyId)),
      weddingId: new Types.ObjectId(String(input.wedding._id)),
      householdId: new Types.ObjectId(String(input.household._id)),
      category: 'travel_ticket',
    })
    .lean();

  const alreadyAttachedToHousehold = (input.household.ticketAttachments || []).some(
    (att: any) => String(att.storageKey) === cleanKey
  );

  const isFreshPending =
    pendingRec &&
    pendingRec.status === 'pending' &&
    Date.now() - new Date(pendingRec.createdAt).getTime() <= PENDING_MEDIA_UPLOAD_TTL_MS;

  if (!isFreshPending && !alreadyAttachedToHousehold) {
    const err: any = new Error('Forbidden: ticket file does not belong to this household or has expired.');
    err.status = 403;
    err.code = 'MEDIA_UPLOAD_OWNERSHIP_MISMATCH';
    throw err;
  }

  const stream = await getStorageAdapter().getObjectStream(cleanKey);
  if (!stream) {
    const err: any = new Error('Uploaded ticket file was not found in storage.');
    err.status = 404;
    throw err;
  }
  const buffer = await readStreamToBoundedBuffer(stream, WEDDING_OCR_MAX_BYTES);
  const resolvedMime = String(input.mimeType || pendingRec?.mimeType || 'application/pdf').toLowerCase();

  try {
    const ocr = await getOcrAdapter().classifyAndExtract({
      buffer,
      mimeType: resolvedMime,
      fileName: input.fileName,
      venueCity: input.wedding.venueCity,
      venueTimezone: input.wedding.venueTimezone || 'Asia/Kolkata',
    });

    const ocrTickets =
      Array.isArray(ocr.tickets) && ocr.tickets.length > 0
        ? ocr.tickets
        : ocr.ticket
        ? [ocr.ticket]
        : [];
    if ((ocr.documentClass !== 'travel_ticket' && ocr.documentClass !== 'mixed') || ocrTickets.length === 0) {
      return {
        detected: false,
        documentClass: ocr.documentClass,
        confidence: ocr.confidence,
        message: 'No travel ticket details were detected in this file. You can enter them manually below.',
      };
    }

    const venueTz = resolveSafeTimeZone(input.wedding.venueTimezone);
    const mappedTickets = ocrTickets.map((tk) => {
      const arrivalAt = localDateTimeToUtcInTimeZone(tk.localArrivalIso, venueTz);
      const departureAt = localDateTimeToUtcInTimeZone(tk.localDepartureIso, venueTz);
      const { matchedMemberIds, unmatchedNames } = matchPassengerNamesToMembers(
        tk.passengerNames || [],
        input.household.members || []
      );
      return {
        mode: mapOcrModeToLegMode(tk.mode),
        direction: tk.direction || 'arrival',
        carrier: tk.carrier || '',
        flightOrTrainNumber: tk.flightOrTrainNumber || '',
        carrierCode: buildCarrierCode(tk.carrier, tk.flightOrTrainNumber),
        originCity: tk.originCity || '',
        destinationCity: tk.destinationCity || '',
        terminalOrStation: tk.terminalOrStation || '',
        pnrOrBookingRef: tk.pnrOrBookingRef || '',
        arrivalAtUtc: arrivalAt ? arrivalAt.toISOString() : null,
        departureAtUtc: departureAt ? departureAt.toISOString() : null,
        bookingStatus: tk.bookingStatus || 'unknown',
        bookingStatusDetail: tk.bookingStatusDetail || '',
        passengerNames: tk.passengerNames || [],
        matchedMemberIds,
        unmatchedNames,
      };
    });

    return {
      detected: true,
      documentClass: 'travel_ticket',
      confidence: ocr.confidence,
      venueTimezone: venueTz,
      ticket: mappedTickets[0],
      tickets: mappedTickets,
    };
  } finally {
    buffer.fill(0);
  }
}

export async function confirmOcrReviewItem(input: {
  agencyId: string;
  weddingId: string;
  householdId: string;
  itemId: string;
  actorUserId: string;
  edits?: {
    memberIds?: string[];
    mode?: 'flight' | 'train' | 'bus' | 'road';
    direction?: 'arrival' | 'departure';
    carrierCode?: string;
    originCity?: string;
    destinationCity?: string;
    terminalOrStation?: string;
    pnrOrBookingRef?: string;
    arrivalTime?: string | null;
    departureTime?: string | null;
    bookingStatus?: 'confirmed' | 'rac' | 'waitlisted' | 'cancelled' | 'unknown';
    bookingStatusDetail?: string;
    idDocType?: IdDocumentType;
    holderName?: string;
    dateOfBirth?: string;
    age?: number | null;
    gender?: 'male' | 'female' | 'other';
    idNumber?: string;
  };
}) {
  const Wedding = getWeddingModelDef();
  const wedding = await Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId })
    .select('maskSensitiveIds')
    .lean();
  const Household = getHouseholdModel();
  const household = await Household.findOne({
    _id: input.householdId,
    weddingId: input.weddingId,
    agencyId: input.agencyId,
  });
  if (!household) {
    const err: any = new Error('Household not found.');
    err.status = 404;
    throw err;
  }
  const item = (household.ocrReviewQueue || []).find((i: any) => String(i._id) === String(input.itemId));
  if (!item) {
    const err: any = new Error('OCR review item not found.');
    err.status = 404;
    throw err;
  }

  const targetMemberIds =
    Array.isArray(input.edits?.memberIds) && input.edits!.memberIds!.length > 0
      ? input.edits!.memberIds!.map(String)
      : item.matchedMemberIds.map(String);
  const validMembers = (household.members || []).filter((m: any) =>
    targetMemberIds.includes(String(m._id))
  );
  if (validMembers.length === 0) {
    const err: any = new Error('Please select at least one family member to apply this document.');
    err.status = 400;
    throw err;
  }

  if (item.kind === 'travel_ticket') {
    const prevSnapshot: Array<{ memberId: string; legs: any[] }> = [];
    const appliedLegIds: Types.ObjectId[] = [];
    const direction =
      input.edits?.direction ||
      (item.extractedTicket?.direction === 'departure' ? 'departure' : 'arrival');
    const mode = input.edits?.mode || item.extractedTicket?.mode || 'flight';
    const carrierCode =
      input.edits?.carrierCode?.trim() ||
      buildCarrierCode(item.extractedTicket?.carrier, item.extractedTicket?.flightOrTrainNumber);
    const arrivalDate =
      input.edits?.arrivalTime !== undefined
        ? input.edits.arrivalTime
          ? new Date(input.edits.arrivalTime)
          : undefined
        : item.extractedTicket?.arrivalAtUtc
        ? new Date(item.extractedTicket.arrivalAtUtc)
        : undefined;
    const departureDate =
      input.edits?.departureTime !== undefined
        ? input.edits.departureTime
          ? new Date(input.edits.departureTime)
          : undefined
        : item.extractedTicket?.departureAtUtc
        ? new Date(item.extractedTicket.departureAtUtc)
        : undefined;

    for (const member of validMembers) {
      prevSnapshot.push({
        memberId: String(member._id),
        legs: JSON.parse(JSON.stringify(member.travelLegs || [])),
      });
      const candidateLeg: ITravelLeg = {
        _id: new Types.ObjectId(),
        direction,
        mode,
        carrierCode: carrierCode || undefined,
        arrivalTime: arrivalDate && !Number.isNaN(arrivalDate.getTime()) ? arrivalDate : undefined,
        departureTime:
          departureDate && !Number.isNaN(departureDate.getTime()) ? departureDate : undefined,
        originCity: input.edits?.originCity ?? item.extractedTicket?.originCity,
        destinationCity: input.edits?.destinationCity ?? item.extractedTicket?.destinationCity,
        terminalOrStation: input.edits?.terminalOrStation ?? item.extractedTicket?.terminalOrStation,
        pnrOrBookingRef: input.edits?.pnrOrBookingRef ?? item.extractedTicket?.pnrOrBookingRef,
        bookingStatus: input.edits?.bookingStatus ?? item.extractedTicket?.bookingStatus ?? 'unknown',
        bookingStatusDetail: input.edits?.bookingStatusDetail ?? item.extractedTicket?.bookingStatusDetail,
        ticketStorageKey: item.storageKey,
        batchId: null,
        pickupStatus: 'pending',
        ocrMeta: {
          status: 'confirmed',
          confidence: item.confidence,
          extractedAt: item.createdAt,
          sourceChannel: item.sourceChannel,
        },
      };
      const { legId } = upsertTravelLegOnMember(member, candidateLeg);
      appliedLegIds.push(legId);
    }

    if (household.needsPickup === 'unknown' || !household.needsPickup) {
      household.needsPickup = 'yes';
    }
    item.status = 'confirmed';
    item.matchedMemberIds = validMembers.map((m: any) => m._id);
    item.appliedLegIds = appliedLegIds;
    item.previousLegsSnapshot = prevSnapshot;
  } else if (item.kind === 'id_doc' && item.storageKey) {
    const member = validMembers[0];
    if (member.idDocKey && member.idDocKey !== item.storageKey) {
      await getStorageAdapter().deleteObject(member.idDocKey).catch(() => {});
    }
    const shouldMask = wedding?.maskSensitiveIds !== false;
    const nextDob =
      input.edits?.dateOfBirth !== undefined
        ? String(input.edits.dateOfBirth || '').trim() || undefined
        : item.extractedId?.dateOfBirth;
    const nextAge =
      input.edits?.age !== undefined
        ? typeof input.edits.age === 'number' && Number.isFinite(input.edits.age)
          ? input.edits.age
          : undefined
        : item.extractedId?.age;
    const nextGender =
      input.edits?.gender !== undefined ? input.edits.gender : item.extractedId?.gender;
    const editedIdNumber =
      !shouldMask && typeof input.edits?.idNumber === 'string'
        ? input.edits.idNumber.trim()
        : '';

    member.idDocKey = item.storageKey;
    member.idDocUploadedAt = new Date();
    member.idDocumentType = input.edits?.idDocType || item.extractedId?.idDocType || 'aadhaar_masked';
    member.idHolderName = input.edits?.holderName ?? item.extractedId?.holderName;
    if (nextDob) {
      member.idDateOfBirth = nextDob;
      if (!member.dateOfBirth || input.edits?.dateOfBirth !== undefined) {
        member.dateOfBirth = nextDob;
      }
    }
    if (nextAge !== undefined) {
      member.age = nextAge;
      member.ageGroup = resolveAgeGroupFromAge(nextAge) || member.ageGroup;
    }
    if (nextGender) {
      member.gender = nextGender;
    }
    if (!shouldMask) {
      if (editedIdNumber) {
        member.idNumberEncrypted = encryptSecret(editedIdNumber);
        member.idMaskedLast4 = editedIdNumber.replace(/\s+/g, '').slice(-4) || item.extractedId?.maskedLast4;
      } else if (item.extractedId?.idNumberEncrypted) {
        member.idNumberEncrypted = item.extractedId.idNumberEncrypted;
        member.idMaskedLast4 = item.extractedId?.maskedLast4;
      } else {
        member.idMaskedLast4 = item.extractedId?.maskedLast4;
      }
    } else {
      member.idNumberEncrypted = undefined;
      member.idMaskedLast4 = item.extractedId?.maskedLast4;
    }
    member.idMaskedOnServer = item.extractedId?.maskedOnServer !== false && shouldMask;
    member.idOcrConfidence = item.confidence;
    member.idConsentAcceptedAt = member.idConsentAcceptedAt || new Date();
    member.idConsentVersion = member.idConsentVersion || 'wa-auto-mask-v1';
    member.idConsentPurpose = 'hotel_checkin';
    item.status = 'confirmed';
    item.matchedMemberIds = [member._id];
  }

  item.reviewedAt = new Date();
  if (Types.ObjectId.isValid(input.actorUserId)) {
    item.reviewedByUserId = new Types.ObjectId(input.actorUserId);
  }
  household.markModified('members');
  household.markModified('ocrReviewQueue');
  await household.save();

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'household.updated',
    audience: 'planner',
    data: { householdId: String(household._id), action: 'ocr_review_confirmed', reviewItemId: String(item._id) },
  }).catch(() => null);

  return {
    item: hydrateOcrReviewItemForPlanner(item, wedding),
    household: hydrateHouseholdIdFieldsForPlanner(household, wedding),
  };
}

export async function discardOcrReviewItem(input: {
  agencyId: string;
  weddingId: string;
  householdId: string;
  itemId: string;
  actorUserId: string;
}) {
  const Household = getHouseholdModel();
  const household = await Household.findOne({
    _id: input.householdId,
    weddingId: input.weddingId,
    agencyId: input.agencyId,
  });
  if (!household) {
    const err: any = new Error('Household not found.');
    err.status = 404;
    throw err;
  }
  const item = (household.ocrReviewQueue || []).find((i: any) => String(i._id) === String(input.itemId));
  if (!item) {
    const err: any = new Error('OCR review item not found.');
    err.status = 404;
    throw err;
  }

  if (item.kind === 'id_doc' && item.storageKey) {
    const stillUsedByMember = (household.members || []).some((m: any) => m.idDocKey === item.storageKey);
    if (!stillUsedByMember) {
      await getStorageAdapter().deleteObject(item.storageKey).catch(() => {});
    }
  }
  item.status = 'discarded';
  item.reviewedAt = new Date();
  if (Types.ObjectId.isValid(input.actorUserId)) {
    item.reviewedByUserId = new Types.ObjectId(input.actorUserId);
  }
  household.markModified('ocrReviewQueue');
  await household.save();
  return { item };
}

export async function undoAutoAppliedOcrItem(input: {
  agencyId: string;
  weddingId: string;
  householdId: string;
  itemId: string;
  actorUserId?: string;
}) {
  const Household = getHouseholdModel();
  const household = await Household.findOne({
    _id: input.householdId,
    weddingId: input.weddingId,
    agencyId: input.agencyId,
  });
  if (!household) {
    const err: any = new Error('Household not found.');
    err.status = 404;
    throw err;
  }
  const item = (household.ocrReviewQueue || []).find((i: any) => String(i._id) === String(input.itemId));
  if (!item) {
    const err: any = new Error('OCR item not found.');
    err.status = 404;
    throw err;
  }
  if (item.status !== 'auto_applied' && item.status !== 'confirmed') {
    const err: any = new Error('Only auto-applied or confirmed travel entries can be undone.');
    err.status = 400;
    throw err;
  }

  if (item.kind === 'travel_ticket') {
    if (Array.isArray(item.previousLegsSnapshot) && item.previousLegsSnapshot.length > 0) {
      for (const snap of item.previousLegsSnapshot) {
        const member = (household.members || []).find((m: any) => String(m._id) === String(snap.memberId));
        if (member) {
          member.travelLegs = snap.legs || [];
        }
      }
    } else if (Array.isArray(item.appliedLegIds) && item.appliedLegIds.length > 0) {
      const idSet = new Set(item.appliedLegIds.map(String));
      for (const member of household.members || []) {
        member.travelLegs = (member.travelLegs || []).filter((l: any) => !idSet.has(String(l._id)));
      }
    }
  }

  item.status = 'undone';
  item.reviewedAt = new Date();
  if (input.actorUserId && Types.ObjectId.isValid(input.actorUserId)) {
    item.reviewedByUserId = new Types.ObjectId(input.actorUserId);
  }
  household.markModified('members');
  household.markModified('ocrReviewQueue');
  await household.save();

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'household.updated',
    audience: 'planner',
    data: { householdId: String(household._id), action: 'ocr_auto_fill_undone', reviewItemId: String(item._id) },
  }).catch(() => null);

  return { item, household };
}

/**
 * Planner-side Travel Ticket OCR: runs on `POST /planner/.../households/:householdId/tickets`
 * when `wedding.aiOcrEnabled !== false`, auto-applying `>= 0.90` or staging `needs_review`.
 */
export async function runPlannerTicketAttachmentOcr(input: {
  wedding: any;
  household: any;
  storageKey: string;
  fileName: string;
  mimeType: string;
  attachmentId: Types.ObjectId;
}): Promise<{
  status: 'auto_applied' | 'needs_review';
  summaryText: string;
  confidence: number;
  matchedMemberIds: Types.ObjectId[];
  extractedTicket: IOcrReviewItem['extractedTicket'];
} | null> {
  if (input.wedding?.aiOcrEnabled === false) return null;
  let buffer: Buffer | null = null;
  try {
    const stream = await getStorageAdapter().getObjectStream(input.storageKey);
    if (!stream) return null;
    buffer = await readStreamToBoundedBuffer(stream, WEDDING_OCR_MAX_BYTES);
    const ocr = await getOcrAdapter().classifyAndExtract({
      buffer,
      mimeType: String(input.mimeType || 'application/pdf').toLowerCase(),
      fileName: input.fileName,
      venueCity: input.wedding.venueCity,
      venueTimezone: input.wedding.venueTimezone || 'Asia/Kolkata',
    });
    const ocrTickets =
      Array.isArray(ocr.tickets) && ocr.tickets.length > 0
        ? ocr.tickets
        : ocr.ticket
        ? [ocr.ticket]
        : [];
    if ((ocr.documentClass !== 'travel_ticket' && ocr.documentClass !== 'mixed') || ocrTickets.length === 0) {
      return null;
    }

    const applyRes = applyOrStageMultiTicketOcrOnHousehold({
      household: input.household,
      wedding: input.wedding,
      ocr,
      storageKey: input.storageKey,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sourceChannel: 'planner',
      sourceAttachmentId: input.attachmentId,
    });
    input.household.markModified('members');
    input.household.markModified('ocrReviewQueue');
    return {
      status: applyRes.status,
      summaryText: applyRes.summaryText,
      confidence: ocr.confidence,
      matchedMemberIds: applyRes.matchedMemberIds,
      extractedTicket: applyRes.reviewItem.extractedTicket,
    };
  } catch (err: any) {
    console.warn('[Wedding Planner Ticket OCR Warning]', String(err?.message || err).slice(0, 200));
    return null;
  } finally {
    if (buffer) buffer.fill(0);
  }
}

/**
 * Planner-side Guest ID Proof In-Memory Masking & OCR:
 * Downloads the raw uploaded ID into memory, burns solid black redaction boxes if needed,
 * uploads ONLY the masked artifact to a clean key, deletes the temporary raw object,
 * and zeroes the raw buffer immediately.
 */
export async function runPlannerMemberIdMaskAndOcr(input: {
  wedding: any;
  household: any;
  member: any;
  rawStorageKey: string;
  fallbackIdDocType: IdDocumentType;
}): Promise<{
  finalStorageKey: string;
  maskedOnServer: boolean;
  maskedLast4?: string;
  idDocumentType: IdDocumentType;
}> {
  const shouldMask = input.wedding?.maskSensitiveIds !== false;
  if (input.wedding?.aiOcrEnabled === false && !shouldMask) {
    return {
      finalStorageKey: input.rawStorageKey,
      maskedOnServer: false,
      idDocumentType: input.fallbackIdDocType,
    };
  }

  const storage = getStorageAdapter();
  let rawBuffer: Buffer | null = null;
  try {
    const stream = await storage.getObjectStream(input.rawStorageKey);
    if (!stream) {
      if (shouldMask) {
        const err: any = new Error('Uploaded ID file could not be read for safe masking.');
        err.status = 400;
        err.code = 'ID_MASKING_SOURCE_MISSING';
        throw err;
      }
      return {
        finalStorageKey: input.rawStorageKey,
        maskedOnServer: false,
        idDocumentType: input.fallbackIdDocType,
      };
    }
    rawBuffer = await readStreamToBoundedBuffer(stream, WEDDING_OCR_MAX_BYTES);
    const looksLikePdf =
      input.rawStorageKey.toLowerCase().endsWith('.pdf') ||
      rawBuffer.subarray(0, 5).toString('ascii') === '%PDF-';
    if (shouldMask && looksLikePdf) {
      await storage.deleteObject(input.rawStorageKey).catch(() => {});
      const err: any = new Error(
        'Please upload a clear photo or screenshot (JPG/PNG/WebP) of the ID so sensitive digits can be safely flat-masked.'
      );
      err.status = 400;
      err.code = 'ID_PDF_REQUIRES_RASTERIZED_IMAGE';
      throw err;
    }
    if (input.wedding?.aiOcrEnabled === false) {
      return {
        finalStorageKey: input.rawStorageKey,
        maskedOnServer: false,
        idDocumentType: input.fallbackIdDocType,
      };
    }
    const resolvedMime = looksLikePdf
      ? 'application/pdf'
      : input.rawStorageKey.toLowerCase().endsWith('.png')
      ? 'image/png'
      : input.rawStorageKey.toLowerCase().endsWith('.webp')
      ? 'image/webp'
      : 'image/jpeg';

    const fileNamePart = input.rawStorageKey.split('/').pop() || 'guest-id';
    const ocr = await getOcrAdapter().classifyAndExtract({
      buffer: rawBuffer,
      mimeType: resolvedMime,
      fileName: fileNamePart,
      venueCity: input.wedding.venueCity,
      venueTimezone: input.wedding.venueTimezone || 'Asia/Kolkata',
      extractFullIdNumber: !shouldMask,
    });

    if (ocr.documentClass !== 'id_doc' || !ocr.idProof) {
      if (shouldMask) {
        await storage.deleteObject(input.rawStorageKey).catch(() => {});
        const err: any = new Error(
          'Could not verify this image as a valid Government ID for safe masking. Please upload a clearer JPG/PNG photo.'
        );
        err.status = 400;
        err.code = 'ID_MASKING_CLASSIFICATION_FAILED';
        throw err;
      }
      return {
        finalStorageKey: input.rawStorageKey,
        maskedOnServer: false,
        idDocumentType: input.fallbackIdDocType,
      };
    }

    const masked = await maskGovernmentIdBufferInMemory({
      rawBuffer,
      mimeType: resolvedMime,
      idProof: ocr.idProof,
      skipMasking: !shouldMask,
    });
    rawBuffer = null; // already zeroed inside maskGovernmentIdBufferInMemory

    const ext = masked.outMimeType === 'application/pdf' ? '.pdf' : '.png';
    const baseClean = sanitizeWeddingUploadFileName(
      fileNamePart.replace(/\.[a-zA-Z0-9]+$/, ''),
      'guest-id'
    );
    const filePrefix = shouldMask ? 'masked-' : 'id-';
    const maskedKey = `wedding/${String(input.wedding.agencyId)}/${String(
      input.wedding._id
    )}/private-sensitive/id_doc/${Date.now()}-${generateUrlToken(4)}-${filePrefix}${baseClean}${ext}`;

    await storage.putBuffer(maskedKey, masked.maskedBuffer, masked.outMimeType);
    // Immediately delete temporary unmasked upload from storage
    if (maskedKey !== input.rawStorageKey) {
      await storage.deleteObject(input.rawStorageKey).catch(() => {});
    }

    const idDocType: IdDocumentType = ocr.idProof.idType || input.fallbackIdDocType;
    input.member.idHolderName = ocr.idProof.holderName;
    if (ocr.idProof.dateOfBirth) {
      input.member.idDateOfBirth = ocr.idProof.dateOfBirth;
      if (!input.member.dateOfBirth) input.member.dateOfBirth = ocr.idProof.dateOfBirth;
    }
    if (typeof ocr.idProof.age === 'number' && Number.isFinite(ocr.idProof.age)) {
      input.member.age = ocr.idProof.age;
      input.member.ageGroup = resolveAgeGroupFromAge(ocr.idProof.age) || input.member.ageGroup;
    }
    if (ocr.idProof.gender) {
      input.member.gender = ocr.idProof.gender;
    }
    if (!shouldMask && ocr.idProof.idNumber) {
      input.member.idNumberEncrypted = encryptSecret(ocr.idProof.idNumber);
    } else if (shouldMask) {
      input.member.idNumberEncrypted = undefined;
    }
    input.member.idMaskedLast4 = masked.maskedLast4;
    input.member.idMaskedOnServer = masked.maskedOnServer;
    input.member.idOcrConfidence = ocr.confidence;

    return {
      finalStorageKey: maskedKey,
      maskedOnServer: masked.maskedOnServer,
      maskedLast4: masked.maskedLast4,
      idDocumentType: idDocType,
    };
  } catch (err: any) {
    console.warn('[Wedding Planner ID Mask OCR Warning]', String(err?.message || err).slice(0, 200));
    if (shouldMask) {
      await storage.deleteObject(input.rawStorageKey).catch(() => {});
      throw err;
    }
    return {
      finalStorageKey: input.rawStorageKey,
      maskedOnServer: false,
      idDocumentType: input.fallbackIdDocType,
    };
  } finally {
    if (rawBuffer) rawBuffer.fill(0);
  }
}
