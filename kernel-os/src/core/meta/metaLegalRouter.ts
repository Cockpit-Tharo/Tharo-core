import crypto from 'node:crypto';
import { Router, Request, Response } from 'express';
import Customer from '../messaging/Customer';
import MetaDataDeletionRequest from './MetaDataDeletionRequest';

const router = Router();

export interface ParsedMetaSignedRequest {
  algorithm?: string;
  issued_at?: number;
  user_id?: string;
  [key: string]: unknown;
}

/**
 * Verifies and decodes a Meta `signed_request` payload (`base64url(sig).base64url(json)`)
 * using HMAC-SHA256 keyed by `META_APP_SECRET`.
 */
export function parseMetaSignedRequest(
  signedRequest: string,
  appSecret: string
): ParsedMetaSignedRequest {
  if (!signedRequest || typeof signedRequest !== 'string') {
    throw new Error('Missing signed_request parameter.');
  }
  const parts = signedRequest.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error('Malformed Meta signed_request.');
  }

  const [encodedSig, encodedPayload] = parts;
  const actualSig = Buffer.from(encodedSig, 'base64url');
  const expectedSig = crypto
    .createHmac('sha256', appSecret)
    .update(encodedPayload)
    .digest();

  if (
    actualSig.length === 0 ||
    actualSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(actualSig, expectedSig)
  ) {
    throw new Error('Invalid Meta signed_request signature.');
  }

  const decodedRaw = Buffer.from(encodedPayload, 'base64url').toString('utf8');
  const payload = JSON.parse(decodedRaw) as ParsedMetaSignedRequest;

  if (String(payload?.algorithm || '').toUpperCase() !== 'HMAC-SHA256') {
    throw new Error('Unsupported signed_request algorithm.');
  }
  if (!payload?.user_id || typeof payload.user_id !== 'string') {
    throw new Error('Missing user_id in Meta signed_request.');
  }

  return payload;
}

function getPublicHubBaseUrl(): string {
  const raw =
    process.env.PUBLIC_HUB_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://tharo.tech';
  return raw.trim().replace(/\/+$/, '');
}

/**
 * POST /api/meta/data-deletion
 * Meta App Review mandatory User Data Deletion Callback endpoint.
 * Returns `{ url, confirmation_code }` synchronously after persisting and executing redaction.
 */
router.post('/data-deletion', async (req: Request, res: Response) => {
  const appSecret = (process.env.META_APP_SECRET || '').trim();
  if (!appSecret) {
    return res.status(503).json({
      error: 'META_APP_SECRET is not configured for Meta signed request verification.',
    });
  }

  const signedRequest =
    typeof req.body?.signed_request === 'string'
      ? req.body.signed_request.trim()
      : '';

  let parsed: ParsedMetaSignedRequest;
  try {
    parsed = parseMetaSignedRequest(signedRequest, appSecret);
  } catch (err: any) {
    return res.status(400).json({
      error: err?.message || 'Invalid signed_request.',
    });
  }

  const metaUserId = String(parsed.user_id).trim();
  const metaUserIdHash = crypto
    .createHash('sha256')
    .update(metaUserId)
    .digest('hex');

  try {
    // Redact any scoped Meta user identifier (IGSID or WhatsApp BSUID) in Customer profiles cleanly
    const redactionResult = await Customer.updateMany(
      { $or: [{ instagramScopedId: metaUserId }, { bsuid: metaUserId }] },
      {
        $set: {
          name: 'Deleted Meta User',
          whatsappName: 'Deleted User',
          isDeleted: true,
        },
        $unset: {
          instagramScopedId: 1,
          bsuid: 1,
          email: 1,
          notes: 1,
        },
      },
      { controlPlaneBypass: true } as any
    );

    const confirmationCode = `tharo_del_${crypto.randomBytes(8).toString('hex')}`;
    const completedAt = new Date();

    await MetaDataDeletionRequest.create({
      confirmationCode,
      metaUserIdHash,
      source: 'meta_callback',
      maskedSubject: `Meta User sha256:${metaUserIdHash.slice(0, 6)}…${metaUserIdHash.slice(-4)}`,
      appId: process.env.META_APP_ID || undefined,
      status: 'completed',
      summary: {
        customerRecordsRedacted: redactionResult.modifiedCount || 0,
      },
      issuedAt: typeof parsed.issued_at === 'number' ? parsed.issued_at : undefined,
      requestedAt: completedAt,
      completedAt,
    });

    const statusUrl = `${getPublicHubBaseUrl()}/data-deletion?code=${encodeURIComponent(
      confirmationCode
    )}`;

    return res.status(200).json({
      url: statusUrl,
      confirmation_code: confirmationCode,
    });
  } catch (err: any) {
    console.error('[Meta Data Deletion Callback Error]', err?.message || err);
    return res.status(500).json({
      error: 'Failed to process Meta data deletion request.',
    });
  }
});

/**
 * GET /api/meta/data-deletion/status?code=<confirmation_code>
 * Public non-PII status lookup backing the `/data-deletion` frontend page.
 */
router.get('/data-deletion/status', async (req: Request, res: Response) => {
  const code =
    typeof req.query?.code === 'string' ? req.query.code.trim() : '';

  if (!code || !/^[a-zA-Z0-9_-]{8,64}$/.test(code)) {
    return res.status(400).json({ error: 'Valid confirmation code is required.' });
  }

  try {
    const record = await MetaDataDeletionRequest.findOne({ confirmationCode: code })
      .select('confirmationCode status requestedAt completedAt summary')
      .lean();

    if (!record) {
      return res.status(404).json({
        found: false,
        error: 'No data deletion request found for this confirmation code.',
      });
    }

    return res.status(200).json({
      found: true,
      confirmationCode: record.confirmationCode,
      status: record.status,
      requestedAt: record.requestedAt,
      completedAt: record.completedAt,
      customerRecordsRedacted: record.summary?.customerRecordsRedacted || 0,
    });
  } catch (err: any) {
    console.error('[Meta Data Deletion Status Error]', err?.message || err);
    return res.status(500).json({ error: 'Failed to lookup deletion status.' });
  }
});

export default router;
