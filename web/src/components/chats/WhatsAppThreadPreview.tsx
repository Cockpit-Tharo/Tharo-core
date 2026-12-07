'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCheck,
  Copy,
  ExternalLink,
  FileDown,
  Image as ImageIcon,
  Phone,
  Play,
  Plus,
  Send,
} from 'lucide-react';
import styles from './ChatsView.module.css';

export interface WhatsAppPreviewButtonItem {
  type?: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE' | 'FLOW' | 'CATALOG' | 'MPM' | string;
  text?: string;
}

export interface WhatsAppThreadPreviewProps {
  businessName?: string;
  subtitle?: string;
  headerRightSlot?: React.ReactNode;
  onMobileBack?: () => void;
  headerFormat?: 'NONE' | 'TEXT' | 'IMAGE' | 'DOCUMENT' | 'VIDEO' | 'LOCATION' | string;
  headerText?: string;
  mediaHeaderUrl?: string;
  bodyContent: React.ReactNode;
  footerText?: string;
  timestamp?: string;
  dateLabel?: string;
  buttons?: WhatsAppPreviewButtonItem[];
  onButtonClick?: (btn: WhatsAppPreviewButtonItem, index: number) => void;
  showComposerPreview?: boolean;
  compact?: boolean;
  emptyState?: React.ReactNode;
  bottomOverlaySlot?: React.ReactNode;
  noticeBanner?: React.ReactNode;
  isDarkMode?: boolean;
  className?: string;
}

/**
 * Shared macOS 26 Tahoe / Golden Gate WhatsApp for Mac thread frame.
 * Used identically across TemplatesView, CreateTemplateModal, DispatchTemplateModal,
 * BroadcastView, and QuickButtonsModal so every preview matches ChatsView 1:1.
 */
export const WhatsAppThreadPreview: React.FC<WhatsAppThreadPreviewProps> = ({
  businessName = 'Tharo Business',
  subtitle = 'Official Business Account',
  headerRightSlot,
  onMobileBack,
  headerFormat = 'NONE',
  headerText,
  mediaHeaderUrl,
  bodyContent,
  footerText,
  timestamp = '10:45 AM',
  dateLabel = 'Today',
  buttons = [],
  onButtonClick,
  showComposerPreview = true,
  compact = false,
  emptyState,
  bottomOverlaySlot,
  noticeBanner,
  isDarkMode: controlledDark,
  className = '',
}) => {
  const [observedDark, setObservedDark] = useState<boolean>(() =>
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : false
  );

  useEffect(() => {
    if (controlledDark !== undefined || typeof document === 'undefined') return;
    const update = () =>
      setObservedDark(document.documentElement.classList.contains('dark'));
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, [controlledDark]);

  const isDark = controlledDark !== undefined ? controlledDark : observedDark;
  const initial = (businessName || 'T').trim().charAt(0).toUpperCase() || 'T';

  return (
    <div
      className={`relative flex flex-col overflow-hidden select-none ${
        compact
          ? 'rounded-2xl border border-slate-200/80 dark:border-white/10'
          : 'rounded-[22px] border border-slate-200/80 dark:border-white/10 shadow-lg'
      } ${isDark ? styles.chatCanvasDark : styles.chatCanvasLight} ${className}`}
    >
      {/* Floating Specular Liquid Glass Header (matches ChatsView thread header) */}
      <div
        className={`relative z-20 shrink-0 px-3.5 py-2.5 flex items-center justify-between gap-2 ${
          isDark ? styles.floatingHeaderDark : styles.floatingHeaderLight
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {onMobileBack && (
            <button
              type="button"
              onClick={onMobileBack}
              className={`lg:hidden p-1.5 -ml-1 rounded-full transition cursor-pointer ${
                isDark ? styles.specularPillDark : styles.specularPillLight
              } text-slate-700 dark:text-slate-200`}
              title="Back to list"
              aria-label="Back to list"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}

          <div className="w-8 h-8 rounded-full bg-[#008069] text-white flex items-center justify-center font-semibold text-xs shrink-0 shadow-xs">
            {initial}
          </div>

          <div className="min-w-0">
            <div className="font-semibold text-xs text-slate-900 dark:text-white leading-tight truncate flex items-center gap-1.5">
              <span className="truncate">{businessName}</span>
              <svg
                className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0 fill-current"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
              </svg>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
              {subtitle}
            </div>
          </div>
        </div>

        {headerRightSlot && <div className="shrink-0">{headerRightSlot}</div>}
      </div>

      {/* Scrollable Golden Gate / Obsidian Thread Stream */}
      <div
        className={`relative z-10 flex-1 min-h-0 overflow-y-auto ${
          compact ? 'p-3.5' : 'p-4'
        } flex flex-col justify-start ${styles.scrollViewport}`}
      >
        {emptyState ? (
          emptyState
        ) : (
          <div className="w-full max-w-[350px] mx-auto my-auto space-y-2.5">
            {/* Specular Liquid Glass Date Capsule */}
            <div className="flex justify-center">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] font-medium ${
                  isDark ? styles.specularPillDark : styles.specularPillLight
                } text-slate-600 dark:text-slate-300`}
              >
                {dateLabel}
              </span>
            </div>

            {/* Outbound WhatsApp Bubble */}
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
              className={`rounded-[18px] rounded-tr-[4px] p-3.5 space-y-2 ${
                isDark ? styles.bubbleOutboundDark : styles.bubbleOutboundLight
              }`}
            >
              {/* Media / Text Header */}
              {headerFormat && headerFormat !== 'NONE' && (
                <div className="pb-1.5 border-b border-black/8 dark:border-white/10">
                  {headerFormat === 'IMAGE' ? (
                    mediaHeaderUrl ? (
                      <div className="rounded-xl overflow-hidden bg-black/10 border border-black/10 dark:border-white/10 mb-1">
                        <img
                          src={mediaHeaderUrl}
                          alt={headerText || 'Template header media'}
                          className="w-full h-32 object-cover"
                          onError={(e) => {
                            (e.currentTarget as HTMLElement).style.display = 'none';
                          }}
                        />
                      </div>
                    ) : (
                      <div className="rounded-xl bg-emerald-800/15 dark:bg-black/25 p-3.5 text-center mb-1 flex flex-col items-center justify-center gap-1.5 border border-emerald-700/15">
                        <ImageIcon className="w-6 h-6 text-[#008069] dark:text-emerald-300 opacity-85" />
                        <span className="text-[11px] font-medium text-[#008069] dark:text-emerald-200">
                          {headerText || 'Header Image Attachment'}
                        </span>
                      </div>
                    )
                  ) : headerFormat === 'DOCUMENT' ? (
                    <div className="rounded-xl bg-white/75 dark:bg-black/25 p-2.5 flex items-center gap-2.5 mb-1 border border-black/5 dark:border-white/10">
                      <FileDown className="w-5 h-5 text-[#008069] dark:text-emerald-300 shrink-0" />
                      <div className="min-w-0 text-left">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate block">
                          {headerText || 'Summary_Document.pdf'}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          PDF Document
                        </span>
                      </div>
                    </div>
                  ) : headerFormat === 'VIDEO' ? (
                    <div className="rounded-xl bg-emerald-800/15 dark:bg-black/25 p-3.5 text-center mb-1 flex flex-col items-center justify-center gap-1 border border-emerald-700/15">
                      <Play className="w-6 h-6 text-[#008069] dark:text-emerald-300 opacity-85" />
                      <span className="text-[11px] font-medium text-[#008069] dark:text-emerald-200">
                        {headerText || 'Video Header Attachment'}
                      </span>
                    </div>
                  ) : (
                    headerText && (
                      <div className="font-semibold text-xs text-[#008069] dark:text-emerald-300">
                        {headerText}
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Message Body */}
              <div className="text-xs leading-relaxed whitespace-pre-wrap break-words font-sans">
                {bodyContent}
              </div>

              {/* Footer Caption */}
              {footerText && (
                <div className="text-[11px] text-slate-600/80 dark:text-slate-300/75 pt-0.5">
                  {footerText}
                </div>
              )}

              {/* Tabular Time + Read Ticks */}
              <div className="flex items-center justify-end gap-1 text-[10px] text-[#54656f] dark:text-emerald-100/80 pt-0.5 tabular-nums">
                <span>{timestamp}</span>
                <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />
              </div>
            </motion.div>

            {/* Interactive WhatsApp Action Buttons */}
            {buttons.length > 0 && (
              <div className="space-y-1.5">
                {buttons.map((btn, idx) => (
                  <button
                    key={`${btn.text}-${idx}`}
                    type="button"
                    onClick={() => onButtonClick?.(btn, idx)}
                    className={`w-full py-2 px-3 rounded-xl text-xs font-semibold text-[#008069] dark:text-emerald-400 flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      isDark ? styles.specularPillDark : styles.specularPillLight
                    }`}
                  >
                    {btn.type === 'URL' && <ExternalLink className="w-3.5 h-3.5 shrink-0" />}
                    {btn.type === 'PHONE_NUMBER' && <Phone className="w-3.5 h-3.5 shrink-0" />}
                    {btn.type === 'COPY_CODE' && <Copy className="w-3.5 h-3.5 shrink-0" />}
                    <span className="truncate">{btn.text}</span>
                  </button>
                ))}
              </div>
            )}

            <AnimatePresence>{noticeBanner}</AnimatePresence>
          </div>
        )}
      </div>

      {/* Collapsible Bottom Drawer Slot (used by TemplatesView Parameters) */}
      {bottomOverlaySlot}

      {/* Floating Tahoe Glass Composer Preview Strip (matches ChatsView bottom composer) */}
      {showComposerPreview && (
        <div className="relative z-10 px-3 pb-2.5 pt-1 shrink-0">
          <div
            className={`px-2.5 py-1.5 rounded-[20px] flex items-center gap-2 ${
              isDark ? styles.floatingComposerDark : styles.floatingComposerLight
            }`}
          >
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-slate-500 dark:text-slate-300 ${
                isDark ? styles.specularPillDark : styles.specularPillLight
              }`}
              aria-hidden="true"
            >
              <Plus className="w-3.5 h-3.5" />
            </span>
            <div className="flex-1 text-[11.5px] text-slate-400 dark:text-slate-500 px-1 truncate">
              Type a message
            </div>
            <span
              className="w-7 h-7 rounded-full bg-[#008069] text-white flex items-center justify-center shrink-0 shadow-xs"
              aria-hidden="true"
            >
              <Send className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
