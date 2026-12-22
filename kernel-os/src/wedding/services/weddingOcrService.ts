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
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!match) {
    const fallback = new Date(raw);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
  }
  const tz = resolveSafeTimeZone(rawTimeZone);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] || 0);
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
}): Promise<{
  maskedBuffer: Buffer;
  outMimeType: 'image/png' | 'application/pdf';
  maskedOnServer: boolean;
  maskedLast4?: string;
}> {
  const { rawBuffer, mimeType, idProof } = input;
  const maskedLast4 = idProof.last4Digits ? String(idProof.last4Digits).slice(-4) : undefined;
  const looksLikePdf =
    String(mimeType || '').toLowerCase().includes('pdf') ||
    rawBuffer.subarray(0, 5).toString('ascii') === '%PDF-';

  // Build explicit redaction boxes; if NOT already masked, ALWAYS add defensive solid-black boxes
  // covering standard Aadhaar first-8-digits + QR area even if model regions are sparse.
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

  try {
    if (looksLikePdf) {
      const pdfDoc = await PDFDocument.load(rawBuffer, { ignoreEncryption: true });
      pdfDoc.setTitle('');
      pdfDoc.setAuthor('');
      pdfDoc.setSubject('');
      pdfDoc.setKeywords([]);
      pdfDoc.setCreator('');
      pdfDoc.setProducer('');
      if (!idProof.isAlreadyMasked) {
        for (const page of pdfDoc.getPages()) {
          const { width, height } = page.getSize();
          for (const box of boxes) {
            const rectW = Math.max(8, (Math.min(100, Math.max(0, box.wPct)) / 100) * width);
            const rectH = Math.max(8, (Math.min(100, Math.max(0, box.hPct)) / 100) * height);
            const rectX = (Math.min(100, Math.max(0, box.xPct)) / 100) * width;
            // Convert top-left percentage coords into pdf-lib bottom-left origin
            const rectY = height - ((Math.min(100, Math.max(0, box.yPct + box.hPct))) / 100) * height;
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
      }
      const outBytes = await pdfDoc.save();
      return {
        maskedBuffer: Buffer.from(outBytes),
        outMimeType: 'application/pdf',
        maskedOnServer: true,
        maskedLast4,
      };
    }

    // Image path: rasterize to clean PNG and composite solid opaque #000000 redaction SVG
    const normalized = await sharp(rawBuffer, { failOn: 'none', limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer({ resolveWithObject: true });

    const outW = Math.max(1, normalized.info.width);
    const outH = Math.max(1, normalized.info.height);

    if (idProof.isAlreadyMasked || boxes.length === 0) {
      return {
        maskedBuffer: normalized.data,
        outMimeType: 'image/png',
        maskedOnServer: true,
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

function capOcrReviewQueue(household: any): void {
  if (!Array.isArray(household.ocrReviewQueue)) return;
  if (household.ocrReviewQueue.length > MAX_OCR_REVIEW_QUEUE) {
    household.ocrReviewQueue = household.ocrReviewQueue.slice(-MAX_OCR_REVIEW_QUEUE);
  }
}

function mapOcrModeToLegMode(mode?: string): 'flight' | 'train' | 'road' {
  if (mode === 'train') return 'train';
  if (mode === 'bus' || mode === 'other') return 'road';
  return 'flight';
}

function buildCarrierCode(carrier?: string, num?: string): string {
  return [carrier, num].filter(Boolean).join(' ').trim().slice(0, 80);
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
  const { household, wedding, ocr, storageKey, fileName, mimeType, sourceChannel, sourceAttachmentId } = input;
  const ticket = ocr.ticket;
  const venueTz = resolveSafeTimeZone(wedding.venueTimezone);
  const arrivalAt = localDateTimeToUtcInTimeZone(ticket?.localArrivalIso, venueTz);
  const departureAt = localDateTimeToUtcInTimeZone(ticket?.localDepartureIso, venueTz);

  const passengerNames = ticket?.passengerNames || [];
  let { matchedMemberIds, unmatchedNames } = matchPassengerNamesToMembers(
    passengerNames,
    household.members || []
  );

  // If no passenger names printed on ticket and household has only 1 member, match primary member
  const singleMemberDefault =
    passengerNames.length === 0 && (household.members || []).length === 1;
  if (singleMemberDefault) {
    matchedMemberIds = [String(household.members[0]._id)];
  }

  const legMode = mapOcrModeToLegMode(ticket?.mode);
  const carrierCode = buildCarrierCode(ticket?.carrier, ticket?.flightOrTrainNumber);
  const hasTimestamp = Boolean(arrivalAt || departureAt);
  const hasCarrierAndNum = Boolean(ticket?.flightOrTrainNumber || ticket?.carrier);
  const shouldAutoApply =
    ocr.confidence >= AUTO_APPLY_CONFIDENCE_THRESHOLD &&
    hasCarrierAndNum &&
    hasTimestamp &&
    matchedMemberIds.length > 0 &&
    unmatchedNames.length === 0;

  const extractedTicket = {
    mode: legMode,
    direction: (ticket?.direction || 'arrival') as 'arrival' | 'departure' | 'roundtrip',
    carrier: ticket?.carrier,
    flightOrTrainNumber: ticket?.flightOrTrainNumber,
    originCity: ticket?.originCity,
    destinationCity: ticket?.destinationCity,
    terminalOrStation: ticket?.terminalOrStation,
    departureAtUtc: departureAt ? departureAt.toISOString() : null,
    arrivalAtUtc: arrivalAt ? arrivalAt.toISOString() : null,
    passengerNames,
  };

  const reviewItemId = new Types.ObjectId();
  const appliedLegIds: Types.ObjectId[] = [];
  const previousLegsSnapshot: Array<{ memberId: string; legs: any[] }> = [];
  const extractedAt = new Date();

  if (shouldAutoApply) {
    for (const memberIdStr of matchedMemberIds) {
      const member = household.members.find((m: any) => String(m._id) === memberIdStr);
      if (!member) continue;
      previousLegsSnapshot.push({
        memberId: memberIdStr,
        legs: JSON.parse(JSON.stringify(member.travelLegs || [])),
      });
      if (!Array.isArray(member.travelLegs)) member.travelLegs = [];

      const legDirection: 'arrival' | 'departure' =
        extractedTicket.direction === 'departure' ? 'departure' : 'arrival';
      const newLegId = new Types.ObjectId();
      const newLeg: ITravelLeg = {
        _id: newLegId,
        direction: legDirection,
        mode: legMode,
        carrierCode: carrierCode || undefined,
        arrivalTime: legDirection === 'arrival' ? arrivalAt || departureAt || undefined : undefined,
        departureTime:
          legDirection === 'departure'
            ? departureAt || arrivalAt || undefined
            : departureAt || undefined,
        originCity: ticket?.originCity || undefined,
        terminalOrStation: ticket?.terminalOrStation || undefined,
        ticketStorageKey: storageKey,
        batchId: null,
        pickupStatus: 'pending',
        ocrMeta: {
          status: 'auto_applied',
          confidence: ocr.confidence,
          extractedAt,
          sourceChannel,
          sourceAttachmentId: sourceAttachmentId || null,
        },
      };
      member.travelLegs.push(newLeg);
      appliedLegIds.push(newLegId);
    }

    if (household.needsPickup === 'unknown' || !household.needsPickup) {
      household.needsPickup = 'yes';
    }
  }

  const reviewItem: IOcrReviewItem = {
    _id: reviewItemId,
    kind: 'travel_ticket',
    status: shouldAutoApply ? 'auto_applied' : 'needs_review',
    confidence: ocr.confidence,
    sourceChannel,
    storageKey,
    fileName,
    mimeType,
    matchedMemberIds: matchedMemberIds.map((id) => new Types.ObjectId(id)),
    appliedLegIds,
    previousLegsSnapshot: shouldAutoApply ? previousLegsSnapshot : undefined,
    extractedTicket,
    createdAt: extractedAt,
  };

  if (!Array.isArray(household.ocrReviewQueue)) household.ocrReviewQueue = [];
  household.ocrReviewQueue.push(reviewItem);
  capOcrReviewQueue(household);

  const timeLabel = formatTimeInVenueZone(
    extractedTicket.direction === 'departure' ? departureAt || arrivalAt : arrivalAt || departureAt,
    venueTz
  );
  const label = carrierCode || fileName;
  const summaryText = shouldAutoApply
    ? `Ticket auto-saved: ${label}${timeLabel ? ` (${timeLabel} ${venueTz})` : ''}`
    : `Ticket queued for review: ${label} (${Math.round(ocr.confidence * 100)}% confidence)`;

  return {
    status: shouldAutoApply ? 'auto_applied' : 'needs_review',
    reviewItem,
    appliedLegsCount: appliedLegIds.length,
    summaryText,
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

    if (ocr.documentClass === 'travel_ticket' && ocr.ticket) {
      const ticketKey = `wedding/${String(wedding.agencyId)}/${String(wedding._id)}/private-sensitive/travel_ticket/${Date.now()}-${generateUrlToken(4)}-${safeFileName}`;
      await getStorageAdapter().putBuffer(ticketKey, rawBuffer, resolvedMime);

      const attId = new Types.ObjectId();
      const applyRes = applyOrStageTicketOcrOnHousehold({
        household,
        wedding,
        ocr,
        storageKey: ticketKey,
        fileName: safeFileName,
        mimeType: resolvedMime,
        sourceChannel: 'whatsapp',
        sourceAttachmentId: attId,
      });

      if (!Array.isArray(household.ticketAttachments)) household.ticketAttachments = [];
      household.ticketAttachments.push({
        _id: attId,
        storageKey: ticketKey,
        fileName: safeFileName,
        mimeType: resolvedMime,
        direction: ocr.ticket.direction || 'arrival',
        appliesToMemberIds: applyRes.reviewItem.matchedMemberIds,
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
      const label = buildCarrierCode(ocr.ticket.carrier, ocr.ticket.flightOrTrainNumber) || 'Travel ticket';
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

      return {
        status: applyRes.status,
        classification: 'travel_ticket',
        reviewItemId: String(applyRes.reviewItem._id),
      };
    }

    if (ocr.documentClass === 'id_doc' && ocr.idProof) {
      // Mask sensitive regions & QR IN MEMORY and zero rawBuffer immediately inside finally
      const masked = await maskGovernmentIdBufferInMemory({
        rawBuffer,
        mimeType: resolvedMime,
        idProof: ocr.idProof,
      });
      rawBuffer = null; // already zeroed

      const ext = masked.outMimeType === 'application/pdf' ? '.pdf' : '.png';
      const maskedBaseName = safeFileName.replace(/\.[a-zA-Z0-9]+$/, '') || 'guest-id';
      const maskedFileName = `masked-${maskedBaseName}${ext}`;
      const maskedKey = `wedding/${String(wedding.agencyId)}/${String(wedding._id)}/private-sensitive/id_doc/${Date.now()}-${generateUrlToken(4)}-${maskedFileName}`;

      await getStorageAdapter().putBuffer(maskedKey, masked.maskedBuffer, masked.outMimeType);

      const { matchedMemberIds } = matchPassengerNamesToMembers(
        ocr.idProof.holderName ? [ocr.idProof.holderName] : [],
        household.members || []
      );
      if (matchedMemberIds.length === 0 && (household.members || []).length === 1) {
        matchedMemberIds.push(String(household.members[0]._id));
      }

      const idDocType: IdDocumentType = ocr.idProof.idType || 'aadhaar_masked';
      const autoAttachId = ocr.confidence >= AUTO_APPLY_CONFIDENCE_THRESHOLD && matchedMemberIds.length === 1;
      const reviewItemId = new Types.ObjectId();

      if (autoAttachId) {
        const targetMember = household.members.find((m: any) => String(m._id) === matchedMemberIds[0]);
        if (targetMember) {
          if (targetMember.idDocKey && targetMember.idDocKey !== maskedKey) {
            await getStorageAdapter().deleteObject(targetMember.idDocKey).catch(() => {});
          }
          targetMember.idDocKey = maskedKey;
          targetMember.idDocUploadedAt = new Date();
          targetMember.idDocumentType = idDocType;
          targetMember.idHolderName = ocr.idProof.holderName;
          targetMember.idMaskedLast4 = masked.maskedLast4;
          targetMember.idMaskedOnServer = true;
          targetMember.idOcrConfidence = ocr.confidence;
          targetMember.idConsentAcceptedAt = new Date();
          targetMember.idConsentVersion = 'wa-auto-mask-v1';
          targetMember.idConsentPurpose = 'hotel_checkin';
        }
      }

      const reviewItem: IOcrReviewItem = {
        _id: reviewItemId,
        kind: 'id_doc',
        status: autoAttachId ? 'auto_applied' : 'needs_review',
        confidence: ocr.confidence,
        sourceChannel: 'whatsapp',
        storageKey: maskedKey,
        fileName: maskedFileName,
        mimeType: masked.outMimeType,
        matchedMemberIds: matchedMemberIds.map((id) => new Types.ObjectId(id)),
        appliedLegIds: [],
        extractedId: {
          idDocType,
          holderName: ocr.idProof.holderName,
          maskedLast4: masked.maskedLast4,
          maskedOnServer: true,
        },
        createdAt: new Date(),
      };

      if (!Array.isArray(household.ocrReviewQueue)) household.ocrReviewQueue = [];
      household.ocrReviewQueue.push(reviewItem);
      capOcrReviewQueue(household);
      household.markModified('members');
      household.markModified('ocrReviewQueue');
      await household.save();

      const summaryText = autoAttachId
        ? `Masked Guest ID Proof saved${masked.maskedLast4 ? ` (ending ${masked.maskedLast4})` : ''}`
        : `Masked Guest ID Proof queued for member matching`;

      await InboundReply.updateOne(
        { _id: input.replyId },
        {
          $set: {
            textBody: '[Masked Guest ID Proof received]',
            ocrSummary: {
              status: autoAttachId ? 'auto_applied' : 'needs_review',
              classification: 'id_doc',
              confidence: ocr.confidence,
              summaryText,
              reviewItemId,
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
          action: autoAttachId ? 'ocr_id_masked_saved' : 'ocr_id_needs_review',
          reviewItemId: String(reviewItemId),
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
      const replyText = `Thank you! Your masked Guest ID Proof${masked.maskedLast4 ? ` (ending ${masked.maskedLast4})` : ''} has been securely saved for hotel check-in. Original unmasked digits are never stored, and all ID proofs auto-delete ${retentionDays} days after the wedding. Manage anytime: ${portalUrl}`;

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
        status: autoAttachId ? 'auto_applied' : 'needs_review',
        classification: 'id_doc',
        reviewItemId: String(reviewItemId),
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

    if (ocr.documentClass !== 'travel_ticket' || !ocr.ticket) {
      return {
        detected: false,
        documentClass: ocr.documentClass,
        confidence: ocr.confidence,
        message: 'No travel ticket details were detected in this file. You can enter them manually below.',
      };
    }

    const venueTz = resolveSafeTimeZone(input.wedding.venueTimezone);
    const arrivalAt = localDateTimeToUtcInTimeZone(ocr.ticket.localArrivalIso, venueTz);
    const departureAt = localDateTimeToUtcInTimeZone(ocr.ticket.localDepartureIso, venueTz);
    const { matchedMemberIds, unmatchedNames } = matchPassengerNamesToMembers(
      ocr.ticket.passengerNames || [],
      input.household.members || []
    );

    return {
      detected: true,
      documentClass: 'travel_ticket',
      confidence: ocr.confidence,
      venueTimezone: venueTz,
      ticket: {
        mode: mapOcrModeToLegMode(ocr.ticket.mode),
        direction: ocr.ticket.direction || 'arrival',
        carrier: ocr.ticket.carrier || '',
        flightOrTrainNumber: ocr.ticket.flightOrTrainNumber || '',
        carrierCode: buildCarrierCode(ocr.ticket.carrier, ocr.ticket.flightOrTrainNumber),
        originCity: ocr.ticket.originCity || '',
        destinationCity: ocr.ticket.destinationCity || '',
        terminalOrStation: ocr.ticket.terminalOrStation || '',
        arrivalAtUtc: arrivalAt ? arrivalAt.toISOString() : null,
        departureAtUtc: departureAt ? departureAt.toISOString() : null,
        passengerNames: ocr.ticket.passengerNames || [],
        matchedMemberIds,
        unmatchedNames,
      },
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
    mode?: 'flight' | 'train' | 'road';
    direction?: 'arrival' | 'departure';
    carrierCode?: string;
    originCity?: string;
    terminalOrStation?: string;
    arrivalTime?: string | null;
    departureTime?: string | null;
    idDocType?: IdDocumentType;
    holderName?: string;
  };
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
      const newLegId = new Types.ObjectId();
      if (!Array.isArray(member.travelLegs)) member.travelLegs = [];
      member.travelLegs.push({
        _id: newLegId,
        direction,
        mode,
        carrierCode: carrierCode || undefined,
        arrivalTime: arrivalDate && !Number.isNaN(arrivalDate.getTime()) ? arrivalDate : undefined,
        departureTime:
          departureDate && !Number.isNaN(departureDate.getTime()) ? departureDate : undefined,
        originCity: input.edits?.originCity ?? item.extractedTicket?.originCity,
        terminalOrStation: input.edits?.terminalOrStation ?? item.extractedTicket?.terminalOrStation,
        ticketStorageKey: item.storageKey,
        batchId: null,
        pickupStatus: 'pending',
        ocrMeta: {
          status: 'confirmed',
          confidence: item.confidence,
          extractedAt: item.createdAt,
          sourceChannel: item.sourceChannel,
        },
      });
      appliedLegIds.push(newLegId);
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
    member.idDocKey = item.storageKey;
    member.idDocUploadedAt = new Date();
    member.idDocumentType = input.edits?.idDocType || item.extractedId?.idDocType || 'aadhaar_masked';
    member.idHolderName = input.edits?.holderName ?? item.extractedId?.holderName;
    member.idMaskedLast4 = item.extractedId?.maskedLast4;
    member.idMaskedOnServer = true;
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

  return { item, household };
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
    if (ocr.documentClass !== 'travel_ticket' || !ocr.ticket) return null;

    const applyRes = applyOrStageTicketOcrOnHousehold({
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
      matchedMemberIds: applyRes.reviewItem.matchedMemberIds,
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
  if (input.wedding?.aiOcrEnabled === false) {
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
    });

    if (ocr.documentClass !== 'id_doc' || !ocr.idProof) {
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
    });
    rawBuffer = null; // already zeroed inside maskGovernmentIdBufferInMemory

    const ext = masked.outMimeType === 'application/pdf' ? '.pdf' : '.png';
    const baseClean = sanitizeWeddingUploadFileName(
      fileNamePart.replace(/\.[a-zA-Z0-9]+$/, ''),
      'guest-id'
    );
    const maskedKey = `wedding/${String(input.wedding.agencyId)}/${String(
      input.wedding._id
    )}/private-sensitive/id_doc/${Date.now()}-${generateUrlToken(4)}-masked-${baseClean}${ext}`;

    await storage.putBuffer(maskedKey, masked.maskedBuffer, masked.outMimeType);
    // Immediately delete temporary unmasked upload from storage
    if (maskedKey !== input.rawStorageKey) {
      await storage.deleteObject(input.rawStorageKey).catch(() => {});
    }

    const idDocType: IdDocumentType = ocr.idProof.idType || input.fallbackIdDocType;
    input.member.idHolderName = ocr.idProof.holderName;
    input.member.idMaskedLast4 = masked.maskedLast4;
    input.member.idMaskedOnServer = true;
    input.member.idOcrConfidence = ocr.confidence;

    return {
      finalStorageKey: maskedKey,
      maskedOnServer: true,
      maskedLast4: masked.maskedLast4,
      idDocumentType: idDocType,
    };
  } catch (err: any) {
    console.warn('[Wedding Planner ID Mask OCR Warning]', String(err?.message || err).slice(0, 200));
    return {
      finalStorageKey: input.rawStorageKey,
      maskedOnServer: false,
      idDocumentType: input.fallbackIdDocType,
    };
  } finally {
    if (rawBuffer) rawBuffer.fill(0);
  }
}
