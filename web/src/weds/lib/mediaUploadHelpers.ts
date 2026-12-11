'use client';

export const MAX_IMAGE_EDGE_PX = 2048;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_VIDEO_DURATION_SEC = 60;
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/quicktime', 'video/webm']);

export interface PreparedMediaUpload {
  file: File;
  mimeType: string;
  mediaType: 'photo' | 'reel';
  thumbnailFile?: File;
  originalBytes: number;
  finalBytes: number;
  durationSec?: number;
}

function sanitizeBaseName(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'moment';
}

/**
 * Resizes & compresses camera photos to <= 2048px longest edge on-device
 * so Android WhatsApp WebViews & iOS Safari upload quickly with low RAM usage.
 */
async function compressImageOnDevice(file: File): Promise<PreparedMediaUpload> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read photo. Please choose a JPG, PNG, or WebP image.'));
      el.src = objectUrl;
    });

    const natW = img.naturalWidth || img.width || 1;
    const natH = img.naturalHeight || img.height || 1;
    const longest = Math.max(natW, natH);
    const scale = Math.min(1, MAX_IMAGE_EDGE_PX / longest);
    const targetW = Math.max(1, Math.round(natW * scale));
    const targetH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      return {
        file,
        mimeType: file.type || 'image/jpeg',
        mediaType: 'photo',
        originalBytes: file.size,
        finalBytes: file.size,
      };
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.86)
    );
    if (!blob) {
      return {
        file,
        mimeType: file.type || 'image/jpeg',
        mediaType: 'photo',
        originalBytes: file.size,
        finalBytes: file.size,
      };
    }

    // Keep original if already smaller and within dimension cap
    if (scale === 1 && blob.size >= file.size && file.type === 'image/jpeg') {
      return {
        file,
        mimeType: 'image/jpeg',
        mediaType: 'photo',
        originalBytes: file.size,
        finalBytes: file.size,
      };
    }

    const compressed = new File([blob], `${sanitizeBaseName(file.name)}.jpg`, {
      type: 'image/jpeg',
    });

    return {
      file: compressed,
      mimeType: 'image/jpeg',
      mediaType: 'photo',
      originalBytes: file.size,
      finalBytes: compressed.size,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Validates short video size (<= 50 MB) & duration (<= 60s), and captures a lightweight
 * JPEG poster thumbnail so the feed renders instantly without preloading full videos.
 */
async function validateAndPrepareVideo(file: File): Promise<PreparedMediaUpload> {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.toLowerCase();
  const mimeOk =
    ALLOWED_VIDEO_MIMES.has(mime) ||
    ext.endsWith('.mp4') ||
    ext.endsWith('.mov') ||
    ext.endsWith('.webm');
  if (!mimeOk) {
    throw new Error('Please choose a short MP4, MOV, or WebM video.');
  }
  if (file.size > MAX_VIDEO_BYTES) {
    throw new Error('Video is larger than 50 MB. Please trim it to a shorter clip and try again.');
  }

  const resolvedMime = ALLOWED_VIDEO_MIMES.has(mime)
    ? mime
    : ext.endsWith('.mov')
    ? 'video/quicktime'
    : ext.endsWith('.webm')
    ? 'video/webm'
    : 'video/mp4';

  const objectUrl = URL.createObjectURL(file);
  try {
    const meta = await new Promise<{ duration: number; thumbnailFile?: File }>((resolve, reject) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;

      let settled = false;
      const done = (val: { duration: number; thumbnailFile?: File }) => {
        if (!settled) {
          settled = true;
          resolve(val);
        }
      };

      const timeout = window.setTimeout(() => done({ duration: 0 }), 6500);

      video.onerror = () => {
        window.clearTimeout(timeout);
        if (!settled) {
          settled = true;
          reject(new Error('Could not read video metadata. Please choose an MP4 or MOV clip.'));
        }
      };

      video.onloadedmetadata = () => {
        const dur = Number.isFinite(video.duration) ? video.duration : 0;
        if (dur > MAX_VIDEO_DURATION_SEC + 0.5) {
          window.clearTimeout(timeout);
          if (!settled) {
            settled = true;
            reject(
              new Error(
                `Video is ${Math.round(dur)}s long. Please keep Moments reels under ${MAX_VIDEO_DURATION_SEC} seconds.`
              )
            );
          }
          return;
        }
        try {
          video.currentTime = Math.min(0.4, dur > 0 ? dur / 3 : 0);
        } catch {
          window.clearTimeout(timeout);
          done({ duration: dur });
        }
      };

      video.onseeked = () => {
        window.clearTimeout(timeout);
        const dur = Number.isFinite(video.duration) ? video.duration : 0;
        try {
          const vw = video.videoWidth || 0;
          const vh = video.videoHeight || 0;
          if (!vw || !vh) {
            done({ duration: dur });
            return;
          }
          const scale = Math.min(1, 720 / Math.max(vw, vh));
          const cw = Math.max(1, Math.round(vw * scale));
          const ch = Math.max(1, Math.round(vh * scale));
          const canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d', { alpha: false });
          if (!ctx) {
            done({ duration: dur });
            return;
          }
          ctx.drawImage(video, 0, 0, cw, ch);
          canvas.toBlob(
            (blob) => {
              const thumbnailFile = blob
                ? new File([blob], `${sanitizeBaseName(file.name)}_poster.jpg`, { type: 'image/jpeg' })
                : undefined;
              done({ duration: dur, thumbnailFile });
            },
            'image/jpeg',
            0.8
          );
        } catch {
          done({ duration: dur });
        }
      };

      video.src = objectUrl;
    });

    return {
      file,
      mimeType: resolvedMime,
      mediaType: 'reel',
      thumbnailFile: meta.thumbnailFile,
      originalBytes: file.size,
      finalBytes: file.size,
      durationSec: meta.duration,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function prepareMediaForUpload(file: File): Promise<PreparedMediaUpload> {
  const mime = (file.type || '').toLowerCase();
  const isVideo =
    mime.startsWith('video/') ||
    /\.(mp4|mov|webm)$/i.test(file.name);
  if (isVideo) {
    return validateAndPrepareVideo(file);
  }
  const isImage =
    mime.startsWith('image/') ||
    /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
  if (!isImage) {
    throw new Error('Only photos (JPG, PNG, WebP) and short videos (MP4, MOV, WebM) are supported.');
  }
  return compressImageOnDevice(file);
}

/**
 * Uploads a Blob/File to a presigned R2 URL with live 0–100% progress reporting.
 */
export function putFileWithProgress(
  uploadUrl: string,
  file: Blob,
  contentType: string,
  onProgress?: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', contentType);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onProgress?.(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        reject(new Error(`Upload failed (${xhr.status}). Please check your connection and try again.`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network interrupted during upload. Please try again.'));
    };

    xhr.send(file);
  });
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
