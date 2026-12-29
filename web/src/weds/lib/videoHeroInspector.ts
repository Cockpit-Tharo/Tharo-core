'use client';

export const INVITE_HERO_MAX_VIDEO_BYTES = 20 * 1024 * 1024; // 20 MB
export const INVITE_HERO_WARN_DURATION_SEC = 60;
export const INVITE_HERO_MAX_DURATION_SEC = 120;
export const INVITE_HERO_POSTER_MAX_WIDTH = 1080;

export interface InspectedHeroVideo {
  file: File;
  mimeType: 'video/mp4';
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  aspectRatio: '9:16' | '4:5' | '16:9';
  hasAudio: boolean;
  posterFile: File;
  posterPreviewUrl: string;
  warnings: string[];
}

function sanitizeBaseName(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'invite_hero';
}

function classifyAspectRatio(width: number, height: number): '9:16' | '4:5' | '16:9' {
  if (!width || !height) return '9:16';
  const ratio = width / height;
  if (ratio >= 1.25) return '16:9';
  if (ratio >= 0.7) return '4:5';
  return '9:16';
}

function detectVideoHasAudio(video: HTMLVideoElement): boolean {
  const anyVideo = video as HTMLVideoElement & {
    mozHasAudio?: boolean;
    webkitAudioDecodedByteCount?: number;
    audioTracks?: { length?: number };
  };
  if (typeof anyVideo.mozHasAudio === 'boolean') return anyVideo.mozHasAudio;
  if (typeof anyVideo.webkitAudioDecodedByteCount === 'number' && anyVideo.webkitAudioDecodedByteCount > 0) {
    return true;
  }
  if (anyVideo.audioTracks && typeof anyVideo.audioTracks.length === 'number') {
    return anyVideo.audioTracks.length > 0;
  }
  // Safe default when browser cannot inspect audio tracks before playback
  return true;
}

/**
 * Client-side MP4 inspector for Slice H3 Video Invitations.
 * Validates MIME/size, verifies browser playability, extracts a <= 1080px WebP poster
 * (JPEG fallback), detects audio presence, and always revokes temporary object URLs.
 */
export async function inspectInviteHeroVideo(file: File): Promise<InspectedHeroVideo> {
  const mime = (file.type || '').toLowerCase();
  const isMp4 = mime === 'video/mp4' || file.name.toLowerCase().endsWith('.mp4');
  if (!isMp4) {
    throw new Error(
      'Please upload an MP4 video file. Tip: in Canva choose Share -> Download -> MP4 Video (720p).'
    );
  }
  if (file.size <= 0) {
    throw new Error('This video file appears empty. Please re-export from Canva and try again.');
  }
  if (file.size > INVITE_HERO_MAX_VIDEO_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(
      `This video is ${mb} MB (maximum 20 MB). Tip: export from Canva as 720p MP4 so guests on mobile data load it fast.`
    );
  }

  const objectUrl = URL.createObjectURL(file);
  const warnings: string[] = [];

  try {
    const meta = await new Promise<{
      durationSec: number;
      width: number;
      height: number;
      hasAudio: boolean;
      posterBlob: Blob;
      posterMime: 'image/webp' | 'image/jpeg';
    }>((resolve, reject) => {
      const video = document.createElement('video');
      video.preload = 'auto';
      video.muted = true;
      video.playsInline = true;
      video.crossOrigin = 'anonymous';

      let settled = false;
      const cleanup = () => {
        video.onloadedmetadata = null;
        video.onseeked = null;
        video.onerror = null;
        video.removeAttribute('src');
        video.load();
      };

      const timeoutId = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanup();
          reject(new Error('Timed out while reading video metadata. Please try a standard H.264 MP4 file.'));
        }
      }, 15000);

      const fail = (message: string) => {
        window.clearTimeout(timeoutId);
        if (!settled) {
          settled = true;
          cleanup();
          reject(new Error(message));
        }
      };

      video.onerror = () => {
        fail('This MP4 could not be played in your browser. Please re-export as standard H.264 MP4.');
      };

      video.onloadedmetadata = () => {
        const duration = Number.isFinite(video.duration) ? video.duration : 0;
        const width = video.videoWidth || 0;
        const height = video.videoHeight || 0;
        if (!width || !height) {
          fail('Could not read video dimensions. Please export a valid MP4 video.');
          return;
        }
        if (duration > INVITE_HERO_MAX_DURATION_SEC) {
          fail(
            `This video is ${Math.round(duration)}s long (maximum ${INVITE_HERO_MAX_DURATION_SEC}s). Please trim it to 2 minutes or less.`
          );
          return;
        }
        const seekTarget = duration > 0 ? Math.min(1.0, Math.max(0.05, duration * 0.15)) : 0;
        try {
          video.currentTime = seekTarget;
        } catch {
          video.currentTime = 0;
        }
      };

      video.onseeked = () => {
        window.clearTimeout(timeoutId);
        if (settled) return;
        settled = true;
        const durationSec = Number.isFinite(video.duration) ? Math.round(video.duration * 10) / 10 : 0;
        const vw = video.videoWidth || 720;
        const vh = video.videoHeight || 1280;
        const hasAudio = detectVideoHasAudio(video);

        const scale = Math.min(1, INVITE_HERO_POSTER_MAX_WIDTH / Math.max(vw, 1));
        const cw = Math.max(1, Math.round(vw * scale));
        const ch = Math.max(1, Math.round(vh * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) {
          canvas.width = 0;
          canvas.height = 0;
          cleanup();
          reject(new Error('Could not initialize canvas to capture poster frame.'));
          return;
        }
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(video, 0, 0, cw, ch);

        const finalize = (blob: Blob | null, mimeType: 'image/webp' | 'image/jpeg') => {
          canvas.width = 0;
          canvas.height = 0;
          cleanup();
          if (!blob) {
            reject(new Error('Could not extract a poster frame from this video.'));
            return;
          }
          resolve({
            durationSec,
            width: vw,
            height: vh,
            hasAudio,
            posterBlob: blob,
            posterMime: mimeType,
          });
        };

        canvas.toBlob(
          (webpBlob) => {
            if (webpBlob && webpBlob.type === 'image/webp') {
              finalize(webpBlob, 'image/webp');
              return;
            }
            canvas.toBlob(
              (jpegBlob) => finalize(jpegBlob, 'image/jpeg'),
              'image/jpeg',
              0.86
            );
          },
          'image/webp',
          0.84
        );
      };

      video.src = objectUrl;
    });

    if (meta.durationSec > INVITE_HERO_WARN_DURATION_SEC) {
      warnings.push(
        `This video is ${Math.round(meta.durationSec)}s long. Clips under 60s feel snappier on WhatsApp mobile browsers.`
      );
    }
    if (Math.max(meta.width, meta.height) > 1920 || Math.min(meta.width, meta.height) > 1080) {
      warnings.push(
        `Resolution is ${meta.width}×${meta.height}. Exporting at 720p or 1080p reduces load time for guests.`
      );
    }

    const ext = meta.posterMime === 'image/webp' ? 'webp' : 'jpg';
    const posterFile = new File([meta.posterBlob], `${sanitizeBaseName(file.name)}_poster.${ext}`, {
      type: meta.posterMime,
    });
    const posterPreviewUrl = URL.createObjectURL(posterFile);

    return {
      file,
      mimeType: 'video/mp4',
      sizeBytes: file.size,
      durationSec: meta.durationSec,
      width: meta.width,
      height: meta.height,
      aspectRatio: classifyAspectRatio(meta.width, meta.height),
      hasAudio: meta.hasAudio,
      posterFile,
      posterPreviewUrl,
      warnings,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
