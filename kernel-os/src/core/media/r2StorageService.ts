import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import axios from 'axios';

const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID || '';
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID || '';
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY || '';
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME || 'kernel-whatsapp-media';
const R2_PUBLIC_URL = process.env.R2_PUBLIC_URL || '';

// S3-compatible client for Cloudflare R2
const r2Client = new S3Client({
  region: 'auto',
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY
  }
});

const GRAPH_URL = 'https://graph.facebook.com/v22.0';

/**
 * Downloads ephemeral media from Meta Graph API and streams it to Cloudflare R2.
 * Solves the critical Meta 30-day purge policy, preserving media permanently.
 */
export async function streamMediaToR2(
  tenantId: string,
  accessToken: string,
  mediaId: string,
  mimeType: string
): Promise<{ publicUrl: string; fileBuffer: Buffer }> {
  try {
    // 1. Fetch media download URL from Meta
    const metaRes = await axios.get(`${GRAPH_URL}/${mediaId}`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    const downloadUrl = metaRes.data?.url;
    if (!downloadUrl) throw new Error(`Meta media URL not found for media ID: ${mediaId}`);

    // 2. Download the binary stream
    const fileRes = await axios.get(downloadUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      responseType: 'arraybuffer'
    });

    const fileBuffer = Buffer.from(fileRes.data);

    // Determine file extension
    let ext = 'bin';
    if (mimeType.includes('ogg')) ext = 'ogg';
    else if (mimeType.includes('jpeg') || mimeType.includes('jpg')) ext = 'jpg';
    else if (mimeType.includes('png')) ext = 'png';
    else if (mimeType.includes('pdf')) ext = 'pdf';
    else if (mimeType.includes('mp4')) ext = 'mp4';

    const r2Key = `tenants/${tenantId}/${mediaId}.${ext}`;

    // 3. Upload to Cloudflare R2 Vault (100% Free 10GB + $0 Egress)
    if (R2_ACCOUNT_ID && R2_ACCESS_KEY_ID) {
      await r2Client.send(
        new PutObjectCommand({
          Bucket: R2_BUCKET_NAME,
          Key: r2Key,
          Body: fileBuffer,
          ContentType: mimeType
        })
      );

      const publicUrl = R2_PUBLIC_URL ? `${R2_PUBLIC_URL}/${r2Key}` : `https://${R2_BUCKET_NAME}.r2.dev/${r2Key}`;
      console.log(`[Cloudflare R2] Successfully preserved media to R2: ${publicUrl}`);
      return { publicUrl, fileBuffer };
    }

    // Fallback if R2 credentials not yet configured in local dev: persist locally for /api/dental/media/files/:filename
    const fs = await import('node:fs/promises');
    const path = await import('node:path');
    const safeFileName = path.basename(String(mediaId)).replace(/[^a-zA-Z0-9._-]/g, '_');
    const uploadsDir = path.join(process.cwd(), 'uploads', 'dental-media');
    await fs.mkdir(uploadsDir, { recursive: true });
    await fs.writeFile(path.join(uploadsDir, safeFileName), fileBuffer);
    console.warn('[Cloudflare R2] Credentials missing. Stored media locally at', safeFileName);
    return { publicUrl: `/api/dental/media/files/${safeFileName}`, fileBuffer };
  } catch (err: any) {
    console.error(`[Cloudflare R2 Error] Failed to stream media ${mediaId} to R2:`, err.message);
    return { publicUrl: '', fileBuffer: Buffer.alloc(0) };
  }
}

/**
 * Uploads a local or dynamically generated buffer (e.g. PDF receipt, cost sheet) directly to Cloudflare R2.
 */
export async function uploadDirectBufferToR2(
  tenantId: string,
  fileName: string,
  fileBuffer: Buffer,
  mimeType: string,
  options?: {
    r2Subdir?: string;
    localSubdir?: string;
    localUrlPrefix?: string;
  }
): Promise<string> {
  const r2Subdir = options?.r2Subdir || 'documents';
  const localSubdir = options?.localSubdir || 'dental-media';
  const localUrlPrefix = options?.localUrlPrefix || '/api/dental/media/files';
  const r2Key = `tenants/${tenantId}/${r2Subdir}/${fileName}`;

  try {
    if (R2_ACCOUNT_ID && R2_ACCESS_KEY_ID) {
      await r2Client.send(
        new PutObjectCommand({
          Bucket: R2_BUCKET_NAME,
          Key: r2Key,
          Body: fileBuffer,
          ContentType: mimeType
        })
      );

      const publicUrl = R2_PUBLIC_URL ? `${R2_PUBLIC_URL}/${r2Key}` : `https://${R2_BUCKET_NAME}.r2.dev/${r2Key}`;
      console.log(`[Cloudflare R2] Uploaded document to R2: ${publicUrl}`);
      return publicUrl;
    }

    const fs = await import('node:fs/promises');
    const path = await import('node:path');
    const safeFileName = `${Date.now()}-${path.basename(String(fileName)).replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const uploadsDir = path.join(process.cwd(), 'uploads', localSubdir);
    await fs.mkdir(uploadsDir, { recursive: true });
    await fs.writeFile(path.join(uploadsDir, safeFileName), fileBuffer);
    console.warn(`[Cloudflare R2] Credentials missing. Stored media locally at ${localSubdir}/${safeFileName}`);
    return `${localUrlPrefix}/${safeFileName}`;
  } catch (err: any) {
    console.error('[Cloudflare R2 Upload Error]', err.message);
    return `https://mock-cdn.local/${r2Subdir}/${fileName}`;
  }
}
