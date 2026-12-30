'use client';

import React from 'react';
import { Loader2, Maximize2, MessageSquare, PanelRightClose } from 'lucide-react';
import { Customer, Tenant } from '@/types';
import { ChatsView } from '@/components/chats/ChatsView';
import { PipoAIIcon } from '@/components/pipo/PipoAIIcon';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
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
  onExpandToFullChats: () => void;
  onSwitchToPipo: () => void;
  onClose: () => void;
  isDarkMode?: boolean;
  initialSearchQuery?: string;
  resolvingClientLabel?: string | null;
}

/**
 * Desktop-only (>= 1024px), strictly Salon OS side-by-side WhatsApp companion drawer.
 * Uses the exact same right-dock geometry (`w-[348px] xl:w-[368px] 2xl:w-[392px]`) as PipoAIDrawer
 * and standard Tahoe SalonSegmentedControl (`WhatsApp | Pipo AI`) for seamless switching.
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
  onExpandToFullChats,
  onSwitchToPipo,
  onClose,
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
      {/* Unified h-11 Header matching PipoAIDrawer with standard Tahoe SalonSegmentedControl */}
      <div className="h-11 px-2.5 flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-white/[0.08] shrink-0">
        <SalonSegmentedControl<'whatsapp' | 'pipo'>
          layoutId="salon-right-companion-switch-wa"
          ariaLabel="Switch right companion panel"
          compact={false}
          shape="rect"
          equalWidth={false}
          value="whatsapp"
          onChange={(next) => {
            if (next === 'pipo') onSwitchToPipo();
          }}
          buttonClassName="px-2 text-[11px] whitespace-nowrap"
          options={[
            {
              value: 'whatsapp',
              label: (
                <span className="inline-flex items-center gap-1">
                  <MessageSquare className="w-3 h-3 text-[#008069] dark:text-emerald-400 shrink-0" />
                  <span>WhatsApp</span>
                </span>
              ),
              title: 'WhatsApp Side Inbox',
            },
            {
              value: 'pipo',
              label: (
                <span className="inline-flex items-center gap-1">
                  <PipoAIIcon className="w-3 h-3 shrink-0" />
                  <span>Pipo AI</span>
                </span>
              ),
              title: 'Switch to Pipo AI Copilot',
            },
          ]}
        />

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onExpandToFullChats}
            data-tahoe-tooltip="Open Full WhatsApp Chats"
            aria-label="Open Full WhatsApp Chats"
            data-testid="side-whatsapp-expand-btn"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            data-tahoe-tooltip="Close Side WhatsApp"
            aria-label="Close Side WhatsApp"
            data-testid="side-whatsapp-close-btn"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors cursor-pointer"
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
        </div>
      </div>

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
