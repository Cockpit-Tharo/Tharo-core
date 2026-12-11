'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Upload,
  X,
} from 'lucide-react';
import { SalonStaffDocumentAttachment } from '@/types/salon';
import { formatIsoToDisplay } from './salonStaffHelpers';

export interface StaffDocumentPreviewTarget {
  slotKey: string;
  slotLabel: string;
  doc: SalonStaffDocumentAttachment;
  accept?: string;
}

interface SalonDocumentPreviewModalProps {
  target: StaffDocumentPreviewTarget | null;
  onClose: () => void;
  onReplaceFile?: (file: File) => void;
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const header = parts[0];
    const base64 = parts[1];
    const mimeMatch = header.match(/data:([^;]+);/i);
    const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    const binary = window.atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

export const SalonDocumentPreviewModal: React.FC<SalonDocumentPreviewModalProps> = ({
  target,
  onClose,
  onReplaceFile,
}) => {
  const [isDark, setIsDark] = useState(false);

  const isOpen = Boolean(target);
  const dataUrl = target?.doc?.dataUrl;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncDark = () => {
      setIsDark(document.documentElement.classList.contains('dark'));
    };
    const rafId = window.requestAnimationFrame(syncDark);
    const obs = new MutationObserver(syncDark);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      window.cancelAnimationFrame(rafId);
      obs.disconnect();
    };
  }, [isOpen]);

  // Convert data URL into a clean Blob URL for reliable PDF iframe rendering & new-tab opening
  const blobUrl = useMemo(() => {
    if (!dataUrl || typeof window === 'undefined') return null;
    const blob = dataUrlToBlob(dataUrl);
    if (!blob) return null;
    return URL.createObjectURL(blob);
  }, [dataUrl]);

  useEffect(() => {
    if (!blobUrl) return;
    return () => {
      URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  // Capture Escape so only the preview modal closes, leaving the right drawer intact
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  const previewKind = useMemo<'image' | 'pdf' | 'metadata'>(() => {
    if (!target?.doc?.dataUrl) return 'metadata';
    const mime = (target.doc.mimeType || '').toLowerCase();
    const fileName = (target.doc.fileName || '').toLowerCase();
    const url = target.doc.dataUrl.toLowerCase();
    if (mime.startsWith('image/') || url.startsWith('data:image/') || /\.(png|jpe?g|webp|gif)$/i.test(fileName)) {
      return 'image';
    }
    if (mime === 'application/pdf' || url.startsWith('data:application/pdf') || fileName.endsWith('.pdf')) {
      return 'pdf';
    }
    return 'metadata';
  }, [target]);

  if (typeof document === 'undefined') return null;

  const doc = target?.doc;
  const openUrl = blobUrl || doc?.dataUrl || '';
  const sizeLabel = formatFileSize(doc?.sizeBytes);
  const uploadedLabel = doc?.uploadedAt ? formatIsoToDisplay(doc.uploadedAt) : '';

  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && target && doc && (
          <motion.div
            key="salon-doc-preview-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label={`Preview ${target.slotLabel}`}
            className={`${isDark ? 'dark' : ''} fixed inset-0 z-[290] bg-black/35 flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]`}
          >
            <motion.div
              key="salon-doc-preview-card"
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-2rem)] min-h-0 flex flex-col rounded-2xl bg-[#f8fafc] dark:bg-[#14161c] border border-slate-200/90 dark:border-white/15 shadow-2xl overflow-hidden"
            >
              {/* Header */}
              <div className="px-4 py-3 flex items-start justify-between gap-3 border-b border-slate-200/80 dark:border-white/10 shrink-0">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words">
                        {target.slotLabel}
                      </h3>
                      {doc.verified && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/80">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Verified</span>
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-normal break-words tabular-nums mt-0.5">
                      {doc.fileName}
                      {sizeLabel ? ` · ${sizeLabel}` : ''}
                      {uploadedLabel ? ` · Uploaded ${uploadedLabel}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close document preview"
                  className="tahoe-touch-target w-8 h-8 sm:w-auto sm:h-auto flex items-center justify-center p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/[0.08] transition shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Preview Canvas */}
              <div className="flex-1 min-h-[220px] overflow-auto overscroll-contain touch-pan-x touch-pan-y p-3 sm:p-4 bg-slate-100/80 dark:bg-black/30 flex flex-col items-center justify-center">
                {previewKind === 'image' && doc.dataUrl && (
                  <Image
                    src={doc.dataUrl}
                    alt={doc.fileName || target.slotLabel}
                    width={960}
                    height={640}
                    unoptimized
                    className="my-auto mx-auto w-auto h-auto max-w-full max-h-[58dvh] rounded-xl object-contain shadow-sm border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#181920]"
                  />
                )}

                {previewKind === 'pdf' && openUrl && (
                  <div className="my-auto mx-auto w-full flex flex-col items-center gap-2.5">
                    <iframe
                      src={openUrl}
                      title={doc.fileName || target.slotLabel}
                      className="w-full h-[52dvh] sm:h-[60dvh] rounded-xl border border-slate-200/80 dark:border-white/10 bg-white"
                    />
                    <div className="sm:hidden flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Tap Open Tab or Download for multi-page mobile PDF reading.</span>
                    </div>
                  </div>
                )}

                {previewKind === 'metadata' && (
                  <div className="max-w-md w-full p-5 rounded-2xl bg-white dark:bg-[#1c1f28] border border-slate-200/85 dark:border-white/10 text-center space-y-2.5">
                    <div className="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center mx-auto">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words">
                        {doc.fileName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        {doc.dataUrl
                          ? 'Inline preview is available for image and PDF uploads. Download or open the file to view it.'
                          : 'This document is recorded as verified metadata without an attached image or PDF copy yet. Upload a scan or photo to preview it inline.'}
                      </p>
                    </div>
                    {onReplaceFile && (
                      <label className="tahoe-touch-target inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 h-auto py-2 sm:py-0 sm:h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer transition shadow-2xs">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload File Copy</span>
                        <input
                          type="file"
                          accept={target.accept || '.pdf,.jpg,.jpeg,.png,.webp'}
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) onReplaceFile(f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    )}
                  </div>
                )}
              </div>

              {/* Footer Actions */}
              <div className="px-4 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] lg:pb-3 flex items-center flex-wrap justify-between gap-2 border-t border-slate-200/80 dark:border-white/10 shrink-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {onReplaceFile && (
                    <label className="tahoe-touch-target min-h-[44px] sm:min-h-0 h-auto py-2 sm:py-0 sm:h-8 px-3 rounded-xl bg-white dark:bg-white/[0.06] hover:bg-slate-100 dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Replace File</span>
                      <input
                        type="file"
                        accept={target.accept || '.pdf,.jpg,.jpeg,.png,.webp'}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) onReplaceFile(f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>

                <div className="flex items-center flex-wrap gap-2">
                  {openUrl && (
                    <>
                      <a
                        href={openUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tahoe-touch-target min-h-[44px] sm:min-h-0 h-auto py-2 sm:py-0 sm:h-8 px-3 rounded-xl bg-white dark:bg-white/[0.06] hover:bg-slate-100 dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open Tab</span>
                      </a>
                      <a
                        href={doc.dataUrl || openUrl}
                        download={doc.fileName || `${target.slotKey}.pdf`}
                        className="tahoe-touch-target min-h-[44px] sm:min-h-0 h-auto py-2 sm:py-0 sm:h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </a>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="tahoe-touch-target min-h-[44px] sm:min-h-0 h-auto py-2 sm:py-0 sm:h-8 px-3.5 rounded-xl bg-white dark:bg-white/[0.06] hover:bg-slate-100 dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>,
    document.body
  );
};
