'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';
import { Customer, Tenant } from '@/types';
import { ChatsView } from '@/components/chats/ChatsView';
import styles from '@/components/layout/TahoeShell.module.css';

interface SalonWhatsAppSideDrawerProps {
  isOpen: boolean;
  /** True while top-bar full Chats tab is active — guarantees only one live ChatsView instance runs at a time */
  isFullChatsActive: boolean;
  tenant: Tenant | null;
  activeCustomer: Customer | null;
  onSelectCustomer: (customer: Customer | null) => void;
  onRefreshWallet: () => void;
  onOpenTemplates: () => void;
  onOpenCalendar: () => void;
  onOpenContacts: () => void;
  isDarkMode?: boolean;
  initialSearchQuery?: string;
  resolvingClientLabel?: string | null;
}

/**
 * Desktop-only (>= 1024px), strictly Salon OS side-by-side WhatsApp companion drawer.
 * Uses the exact same right-dock geometry (`w-[348px] xl:w-[368px] 2xl:w-[392px]`) as PipoAIDrawer.
 */
export const SalonWhatsAppSideDrawer: React.FC<SalonWhatsAppSideDrawerProps> = ({
  isOpen,
  isFullChatsActive,
  tenant,
  activeCustomer,
  onSelectCustomer,
  onRefreshWallet,
  onOpenTemplates,
  onOpenCalendar,
  onOpenContacts,
  isDarkMode = false,
  initialSearchQuery,
  resolvingClientLabel,
}) => {
  const effectiveOpen = isOpen && !isFullChatsActive;

  return (
    <aside
      aria-label="WhatsApp Side Inbox"
      data-testid="salon-whatsapp-side-drawer"
      data-tahoe-tooltip-scope="true"
      data-open={effectiveOpen ? 'true' : 'false'}
      className={`hidden lg:flex flex-col shrink-0 h-full select-none z-20 transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        effectiveOpen
          ? 'w-[348px] xl:w-[368px] 2xl:w-[392px] opacity-100 pointer-events-auto'
          : 'w-0 opacity-0 border-l-0 overflow-hidden pointer-events-none'
      } ${isDarkMode ? styles.pipoDrawerDark : styles.pipoDrawerLight}`}
    >
      {/* Resolving client -> WhatsApp Customer notice */}
      {resolvingClientLabel && (
        <div className="px-3 py-1.5 bg-[#008069]/10 dark:bg-emerald-500/15 border-b border-[#008069]/20 dark:border-emerald-400/20 text-[11px] font-medium text-[#008069] dark:text-emerald-300 flex items-center gap-2 shrink-0">
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span className="truncate">Opening chat with {resolvingClientLabel}...</span>
        </div>
      )}

      {/* Unmount Guard: only mount compact ChatsView while drawer is open and full Chats tab is inactive */}
      {effectiveOpen && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden relative">
          <ChatsView
            tenant={tenant}
            activeCustomer={activeCustomer}
            onSelectCustomer={onSelectCustomer}
            onRefreshWallet={onRefreshWallet}
            onOpenTemplates={onOpenTemplates}
            onOpenCalendar={onOpenCalendar}
            onOpenContacts={onOpenContacts}
            isDarkMode={isDarkMode}
            compactDrawerMode={true}
            initialSearchQuery={initialSearchQuery}
          />
        </div>
      )}
    </aside>
  );
};
