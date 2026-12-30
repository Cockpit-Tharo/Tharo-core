'use client';

import React, { useEffect } from 'react';
import { MessageSquare, X } from 'lucide-react';
import { WeddingChatsView } from '@/components/weds/chats/WeddingChatsView';
import styles from '@/components/layout/TahoeShell.module.css';

export interface WeddingWhatsAppSideDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  /** True while top-bar full Chats tab is active — guarantees only one live WeddingChatsView instance runs */
  isFullChatsActive: boolean;
  activeWeddingSlug?: string | null;
  isDarkMode?: boolean;
  isReadOnly?: boolean;
  onNavigateWeddingSubTab: (subTab: string) => void;
  onNavigateTab: (tab: string) => void;
}

/**
 * Isolated Wedding OS right-docked WhatsApp Split Drawer.
 * Modeled strictly on Salon OS right-dock geometry (`w-[348px] xl:w-[368px] 2xl:w-[392px]`)
 * and reuses the exact existing `WeddingChatsView` (`All | Unread | Unlisted | Done`).
 */
export const WeddingWhatsAppSideDrawer: React.FC<WeddingWhatsAppSideDrawerProps> = ({
  isOpen,
  onClose,
  isFullChatsActive,
  activeWeddingSlug,
  isDarkMode = false,
  isReadOnly = false,
  onNavigateWeddingSubTab,
  onNavigateTab,
}) => {
  const effectiveOpen = isOpen && !isFullChatsActive;

  useEffect(() => {
    if (!effectiveOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [effectiveOpen, onClose]);

  return (
    <aside
      id="wedding-whatsapp-side-drawer"
      aria-label="Wedding WhatsApp Chats"
      data-testid="wedding-whatsapp-side-drawer"
      data-tahoe-tooltip-scope="true"
      data-open={effectiveOpen ? 'true' : 'false'}
      className={`fixed top-[calc(54px+env(safe-area-inset-top))] lg:top-0 right-0 bottom-[var(--keyboard-inset,0px)] lg:static flex flex-col shrink-0 h-[calc(100dvh-54px-env(safe-area-inset-top)-var(--keyboard-inset,0px))] lg:h-full select-none z-[113] lg:z-20 pb-[env(safe-area-inset-bottom)] lg:pb-0 transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        effectiveOpen
          ? 'w-full sm:w-[348px] xl:w-[368px] 2xl:w-[392px] opacity-100 pointer-events-auto'
          : 'w-0 opacity-0 border-l-0 overflow-hidden pointer-events-none'
      } ${isDarkMode ? styles.pipoDrawerDark : styles.pipoDrawerLight}`}
    >
      {effectiveOpen && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden relative">
          <div className="h-11 px-3 flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-white/[0.08] shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-6 h-6 rounded-lg bg-[#25D366]/14 text-[#16a34a] dark:text-[#4ade80] flex items-center justify-center shrink-0">
                <MessageSquare className="w-3.5 h-3.5" />
              </span>
              <span className="text-[12.5px] font-semibold text-slate-900 dark:text-white truncate">
                WhatsApp Chats
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close WhatsApp Chats"
              data-tahoe-tooltip="Close"
              className="tahoe-touch-target w-7 h-7 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/8 inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden relative">
            <WeddingChatsView
              isDarkMode={isDarkMode}
              isReadOnly={isReadOnly}
              controlledWeddingSlug={activeWeddingSlug}
              onNavigateWeddingSubTab={onNavigateWeddingSubTab}
              onNavigateTab={onNavigateTab}
              compactDrawerMode={true}
            />
          </div>
        </div>
      )}
    </aside>
  );
};
