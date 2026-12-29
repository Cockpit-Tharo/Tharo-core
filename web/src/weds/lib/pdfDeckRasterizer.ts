'use client';

export const INVITE_PDF_MAX_BYTES = 25 * 1024 * 1024; // 25 MB
export const INVITE_PDF_MAX_PAGES = 12;
export const INVITE_SLIDE_MAX_WIDTH = 1080;

export interface RasterizedDeckSlide {
  file: File;
  mimeType: 'image/webp' | 'image/jpeg';
  width: number;
  height: number;
  sizeBytes: number;
  pageNumber: number;
}

function sanitizeBaseName(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'invite_slide';
}

function canvasToSlideBlob(canvas: HTMLCanvasElement): Promise<{ blob: Blob; mime: 'image/webp' | 'image/jpeg' }> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (webpBlob) => {
        if (webpBlob && webpBlob.type === 'image/webp') {
          resolve({ blob: webpBlob, mime: 'image/webp' });
          return;
        }
        canvas.toBlob(
          (jpegBlob) => {
            if (!jpegBlob) {
              reject(new Error('Could not encode PDF page into an image slide.'));
              return;
            }
            resolve({ blob: jpegBlob, mime: 'image/jpeg' });
          },
          'image/jpeg',
          0.86
        );
      },
      'image/webp',
      0.84
    );
  });
}

/**
 * Client-side multi-page PDF splitter reusing the exact same-origin `pdfjs-dist` worker
 * pattern as GuestIdMaskingModal (`/pdf.worker.min.mjs`). Renders sequentially and frees
 * each page canvas immediately so browser memory stays low.
 */
export async function rasterizePdfToInviteSlides(
  file: File,
  options?: {
    onProgress?: (info: { phase: 'rendering'; page: number; total: number; message: string }) => void;
    maxSlides?: number;
  }
): Promise<RasterizedDeckSlide[]> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) {
    throw new Error('Please choose a PDF file exported from Canva.');
  }
  if (file.size <= 0) {
    throw new Error('This PDF file appears empty.');
  }
  if (file.size > INVITE_PDF_MAX_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(`This PDF is ${mb} MB (maximum 25 MB). Try exporting standard PDF instead of print PDF.`);
  }

  const pdfjs: any = await import('pdfjs-dist');
  if (pdfjs?.GlobalWorkerOptions) {
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  }

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
  const pdfDoc = await loadingTask.promise;

  try {
    const totalPages = Number(pdfDoc?.numPages || 0);
    if (totalPages <= 0) {
      throw new Error('No pages found inside this PDF.');
    }
    const hardLimit = Math.min(INVITE_PDF_MAX_PAGES, options?.maxSlides ?? INVITE_PDF_MAX_PAGES);
    if (totalPages > hardLimit) {
      throw new Error(
        `This PDF has ${totalPages} pages (maximum ${hardLimit} slides per deck). Please trim extra pages and re-upload.`
      );
    }

    const baseName = sanitizeBaseName(file.name);
    const slides: RasterizedDeckSlide[] = [];

    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
      options?.onProgress?.({
        phase: 'rendering',
        page: pageNumber,
        total: totalPages,
        message: `Rendering page ${pageNumber} of ${totalPages}...`,
      });

      const page = await pdfDoc.getPage(pageNumber);
      const viewportAt2x = page.getViewport({ scale: 2 });
      const targetWidth = Math.min(INVITE_SLIDE_MAX_WIDTH, Math.max(1, Math.round(viewportAt2x.width)));
      const scale = (targetWidth / Math.max(viewportAt2x.width, 1)) * 2;
      const viewport = page.getViewport({ scale });
      const finalW = Math.max(1, Math.round(viewport.width));
      const finalH = Math.max(1, Math.round(viewport.height));

      const canvas = document.createElement('canvas');
      canvas.width = finalW;
      canvas.height = finalH;

      try {
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) throw new Error('Could not initialize canvas renderer.');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, finalW, finalH);
        await page.render({ canvasContext: ctx, viewport }).promise;

        const { blob, mime } = await canvasToSlideBlob(canvas);
        const ext = mime === 'image/webp' ? 'webp' : 'jpg';
        const slideFile = new File([blob], `${baseName}_slide_${String(pageNumber).padStart(2, '0')}.${ext}`, {
          type: mime,
        });
        slides.push({
          file: slideFile,
          mimeType: mime,
          width: finalW,
          height: finalH,
          sizeBytes: slideFile.size,
          pageNumber,
        });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup?.();
      }
    }

    return slides;
  } finally {
    await pdfDoc.destroy?.();
  }
}

/**
 * Compresses an uploaded PNG/JPG/WebP image slide down to <= 1080px wide WebP (JPEG fallback).
 */
export async function prepareImageSlideForUpload(file: File): Promise<Omit<RasterizedDeckSlide, 'pageNumber'>> {
  const isImage =
    file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name);
  if (!isImage) {
    throw new Error('Please upload PNG, JPG, or WebP images.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not read image "${file.name}".`));
      el.src = objectUrl;
    });
    const natW = img.naturalWidth || img.width || 1;
    const natH = img.naturalHeight || img.height || 1;
    const scale = Math.min(1, INVITE_SLIDE_MAX_WIDTH / natW);
    const finalW = Math.max(1, Math.round(natW * scale));
    const finalH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = finalW;
    canvas.height = finalH;
    try {
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw new Error('Could not initialize image canvas.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, finalW, finalH);
      ctx.drawImage(img, 0, 0, finalW, finalH);
      const { blob, mime } = await canvasToSlideBlob(canvas);
      const ext = mime === 'image/webp' ? 'webp' : 'jpg';
      const outFile = new File([blob], `${sanitizeBaseName(file.name)}.${ext}`, { type: mime });
      return {
        file: outFile,
        mimeType: mime,
        width: finalW,
        height: finalH,
        sizeBytes: outFile.size,
      };
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
