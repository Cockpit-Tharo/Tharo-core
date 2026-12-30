'use client';

export const ID_PDF_MAX_BYTES = 12 * 1024 * 1024; // 12 MB
export const ID_PDF_MAX_PAGES = 2; // Front + back of ID proof
export const ID_RASTER_MAX_WIDTH = 1600;

export interface RasterizedIdImage {
  file: File;
  mimeType: 'image/png' | 'image/webp';
  width: number;
  height: number;
  pageNumber: number;
  dataUrl: string;
}

function sanitizeIdBaseName(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'guest_id';
}

/**
 * Checks whether a File is a PDF (by MIME type or filename extension).
 */
export function isPdfIdFile(file: File | null | undefined): boolean {
  if (!file) return false;
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}

/**
 * Rasterizes a Planner-uploaded PDF Guest ID document client-side into flat PNG/WebP
 * images (with zero selectable text or embedded QR streams) so uploads satisfy Phase 1's
 * fail-closed `400 ID_PDF_REQUIRES_RASTERIZED_IMAGE` safeguard without server binaries.
 * Reuses the same-origin `pdfjs-dist` worker (`/pdf.worker.min.mjs`).
 */
export async function rasterizeIdPdfToFlatImages(
  file: File,
  options?: {
    maxPages?: number;
    preferMime?: 'image/png' | 'image/webp';
    onProgress?: (message: string) => void;
  }
): Promise<RasterizedIdImage[]> {
  if (!isPdfIdFile(file)) {
    throw new Error('Expected a PDF document.');
  }
  if (file.size <= 0) {
    throw new Error('This PDF file appears empty.');
  }
  if (file.size > ID_PDF_MAX_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(`This PDF is ${mb} MB (maximum 12 MB).`);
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
    const pageLimit = Math.min(ID_PDF_MAX_PAGES, Math.max(1, options?.maxPages ?? ID_PDF_MAX_PAGES), totalPages);
    const baseName = sanitizeIdBaseName(file.name);
    const preferMime = options?.preferMime === 'image/webp' ? 'image/webp' : 'image/png';
    const outputs: RasterizedIdImage[] = [];

    for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber += 1) {
      options?.onProgress?.(`Flattening ID page ${pageNumber} of ${pageLimit}...`);
      const page = await pdfDoc.getPage(pageNumber);
      const viewportAt2x = page.getViewport({ scale: 2 });
      const targetWidth = Math.min(ID_RASTER_MAX_WIDTH, Math.max(1, Math.round(viewportAt2x.width)));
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

        const mimeType: 'image/png' | 'image/webp' = preferMime;
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => {
              if (b) {
                resolve(b);
                return;
              }
              canvas.toBlob(
                (fallback) =>
                  fallback ? resolve(fallback) : reject(new Error('Could not flatten PDF page to image.')),
                'image/png'
              );
            },
            mimeType,
            mimeType === 'image/webp' ? 0.9 : undefined
          );
        });

        const resolvedMime: 'image/png' | 'image/webp' =
          blob.type === 'image/webp' ? 'image/webp' : 'image/png';
        const ext = resolvedMime === 'image/webp' ? 'webp' : 'png';
        const outFile = new File([blob], `${baseName}_p${pageNumber}.${ext}`, { type: resolvedMime });
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.onerror = () => reject(new Error('Could not read flattened ID image.'));
          reader.readAsDataURL(outFile);
        });

        outputs.push({
          file: outFile,
          mimeType: resolvedMime,
          width: finalW,
          height: finalH,
          pageNumber,
          dataUrl,
        });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup?.();
      }
    }

    return outputs;
  } finally {
    await pdfDoc.destroy?.();
  }
}

/**
 * Convenience helper for single-image upload flows: if `file` is a PDF, rasterizes page 1
 * into a flat PNG image (`image/png`). Otherwise returns `file` untouched.
 */
export async function ensureFlatIdImageFile(
  file: File,
  onProgress?: (message: string) => void
): Promise<File> {
  if (!isPdfIdFile(file)) return file;
  const pages = await rasterizeIdPdfToFlatImages(file, { maxPages: 1, preferMime: 'image/png', onProgress });
  if (!pages[0]) throw new Error('Could not flatten PDF ID page.');
  return pages[0].file;
}
