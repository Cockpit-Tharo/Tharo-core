'use client';

import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { TabType, Tenant, Customer } from '@/types';
import { useBranch } from '@/context/BranchContext';
import { CommandSearchModal } from './CommandSearchModal';
import {
  Wallet,
  Plug,
  Sparkles,
  Workflow,
  Search,
  Bell,
  Menu,
  Cpu,
  X
} from 'lucide-react';
import styles from './TahoeShell.module.css';

interface HeaderProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  tenant: Tenant | null;
  onSeedDemo: () => Promise<void>;
  isLoadingDemo?: boolean;
  isWorkspaceOpen?: boolean;
  setIsWorkspaceOpen?: (open: boolean) => void;
  onSelectCustomer?: (customer: Customer | null) => void;
  onToggleDarkMode?: () => void;
  isDarkMode?: boolean;
  onOpenNotifications?: () => void;
  unreadNotificationCount?: number;
  onOpenProfile?: () => void;
  onOpenSettings?: (section?: 'roles' | 'clinic' | 'integrations' | 'billing' | 'security' | null) => void;
  onOpenBilling?: () => void;
  onHomeClick?: () => void;
  onBack?: () => void;
  onNavigateSubTab?: (verticalId: string, subTab: string) => void;
  isPipoOpen?: boolean;
  onTogglePipo?: () => void;
}

const WHATSAPP_TABS: { id: TabType; label: string }[] = [
  { id: 'chats', label: 'Chats' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'templates', label: 'Templates' },
  { id: 'broadcast', label: 'Broadcast' }
];

const WhatsAppGlyph: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M12.04 2a9.9 9.9 0 0 0-8.46 15.05L2 22l5.09-1.54A9.9 9.9 0 1 0 12.04 2Zm5.78 14.07c-.24.67-1.4 1.29-1.93 1.37-.5.08-1.13.11-1.83-.11-.42-.13-.96-.31-1.66-.61-2.92-1.26-4.82-4.2-4.96-4.4-.15-.19-1.18-1.57-1.18-2.99 0-1.42.75-2.12 1.01-2.41.27-.29.58-.36.77-.36h.56c.18 0 .42-.07.66.5.24.59.82 2.02.9 2.17.07.15.12.32.02.52-.1.19-.15.32-.29.49-.15.17-.3.38-.44.51-.15.15-.3.31-.13.6.17.3.76 1.26 1.63 2.04 1.12 1 2.07 1.31 2.36 1.46.3.14.47.12.64-.07.18-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.72.81 2.02.96.3.15.49.22.56.34.08.13.08.73-.16 1.4Z" />
  </svg>
);

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  tenant,
  onSeedDemo,
  isWorkspaceOpen: customIsWorkspaceOpen,
  setIsWorkspaceOpen: customSetIsWorkspaceOpen,
  onSelectCustomer,
  onToggleDarkMode,
  isDarkMode = false,
  onOpenNotifications,
  unreadNotificationCount = 0,
  onOpenProfile,
  onOpenSettings,
  onOpenBilling,
  onNavigateSubTab,
  isPipoOpen = false,
  onTogglePipo
}) => {
  const [internalWorkspaceOpen, setInternalWorkspaceOpen] = useState(false);
  const setIsWorkspaceOpen = customSetIsWorkspaceOpen || setInternalWorkspaceOpen;
  void customIsWorkspaceOpen;
  void internalWorkspaceOpen;

  const [isWhatsAppExpanded, setIsWhatsAppExpanded] = useState(true);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const searchMenuRef = useRef<HTMLDivElement>(null);
  const inlineSearchInputRef = useRef<HTMLInputElement>(null);

  const { activeVertical } = useBranch();

  const toggleWhatsAppPill = () => {
    setIsWhatsAppExpanded((prev) => !prev);
  };

  // Close Command Search dropdown when clicking outside
  useEffect(() => {
    if (!isSearchOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (searchMenuRef.current && !searchMenuRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [isSearchOpen]);

  // Global ⌘K / Ctrl+K keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => {
          const next = !prev;
          if (next) {
            setTimeout(() => inlineSearchInputRef.current?.focus(), 40);
          }
          return next;
        });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const isWhatsAppTabActive = WHATSAPP_TABS.some((t) => t.id === activeTab);
  const showExpandedSearchInput = !isWhatsAppExpanded || isSearchOpen;

  const actionPillClass = (isActiveState = false) =>
    `h-8 rounded-full flex items-center transition-colors duration-150 cursor-pointer shrink-0 ${
      isActiveState
        ? isDarkMode
          ? 'bg-white/15 text-white'
          : 'bg-slate-900/10 text-slate-950'
        : isDarkMode
        ? 'text-zinc-300 hover:text-white hover:bg-white/10'
        : 'text-slate-600 hover:text-slate-950 hover:bg-slate-900/6'
    }`;

  return (
    <header
      aria-label="Platform Toolbar"
      data-testid="platform-top-bar"
      className={`w-full h-[46px] px-2.5 sm:px-3.5 flex items-center justify-between gap-2 shrink-0 select-none z-30 ${
        isDarkMode ? styles.topBarDark : styles.topBarLight
      }`}
    >
      {/* Leading Group: Mobile Trigger + WhatsApp Collapsible Pill + Partition + Automate / Connectors */}
      <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {/* Mobile & Tablet Features Drawer Trigger */}
        <button
          type="button"
          onClick={() => setIsWorkspaceOpen(true)}
          className="lg:hidden w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          title="Open Navigation"
          aria-label="Open Navigation"
        >
          <Menu className="w-4 h-4" />
        </button>

        {/* WhatsApp Toggle Icon + Inline Collapsible Segmented Capsule */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleWhatsAppPill}
            aria-expanded={isWhatsAppExpanded}
            aria-label={isWhatsAppExpanded ? 'Collapse WhatsApp suite' : 'Expand WhatsApp suite'}
            title={isWhatsAppExpanded ? 'Collapse WhatsApp tools' : 'Expand WhatsApp tools'}
            data-testid="whatsapp-pill-toggle"
            className={`w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer ${
              isWhatsAppExpanded || isWhatsAppTabActive
                ? 'bg-[#25D366] text-white'
                : 'bg-[#25D366]/85 hover:bg-[#25D366] text-white'
            }`}
          >
            <WhatsAppGlyph className="w-4 h-4" />
          </button>

          <AnimatePresence initial={false}>
            {isWhatsAppExpanded && (
              <motion.div
                key="whatsapp-segmented-pill"
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 'auto', opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden shrink-0 hidden sm:flex"
                data-testid="whatsapp-segmented-pill"
              >
                <div
                  role="tablist"
                  aria-label="WhatsApp Suite"
                  className={`flex items-center gap-0.5 p-0.5 rounded-full ${
                    isDarkMode ? styles.waSegmentTrackDark : styles.waSegmentTrackLight
                  }`}
                >
                  {WHATSAPP_TABS.map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => onTabChange(tab.id)}
                        data-testid={`top-tab-${tab.id}`}
                        className={`relative px-2.5 lg:px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                          isActive
                            ? isDarkMode
                              ? 'text-white font-semibold'
                              : 'text-slate-950 font-semibold'
                            : isDarkMode
                            ? 'text-zinc-400 hover:text-zinc-100'
                            : 'text-slate-600 hover:text-slate-950'
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="wa-top-segment-thumb"
                            transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                            className={`absolute inset-0 rounded-full ${
                              isDarkMode ? styles.waSegmentThumbDark : styles.waSegmentThumbLight
                            }`}
                          />
                        )}
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Hairline Partition + Constant Features Moving Together (Automate & Connectors) */}
        <div
          className="hidden sm:flex items-center gap-1 shrink-0"
          data-testid="topbar-constant-group"
        >
          <div
            aria-hidden="true"
            className="w-px h-4 bg-slate-200/90 dark:bg-white/14 mx-1 shrink-0"
          />

          <button
            type="button"
            onClick={() => onTabChange('automation')}
            data-testid="top-tab-automation"
            className={`h-7.5 px-2.5 rounded-full text-[12.5px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors duration-150 cursor-pointer shrink-0 ${
              activeTab === 'automation'
                ? isDarkMode
                  ? 'bg-white/14 text-white font-semibold'
                  : 'bg-slate-900/8 text-slate-950 font-semibold'
                : isDarkMode
                ? 'text-zinc-300 hover:text-white hover:bg-white/8'
                : 'text-slate-600 hover:text-slate-950 hover:bg-slate-900/5'
            }`}
          >
            <Workflow className="w-3.5 h-3.5 shrink-0" />
            <span>Automate</span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('connectors')}
            data-testid="top-tab-connectors"
            className={`h-7.5 px-2.5 rounded-full text-[12.5px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors duration-150 cursor-pointer shrink-0 ${
              activeTab === 'connectors'
                ? isDarkMode
                  ? 'bg-white/14 text-white font-semibold'
                  : 'bg-slate-900/8 text-slate-950 font-semibold'
                : isDarkMode
                ? 'text-zinc-300 hover:text-white hover:bg-white/8'
                : 'text-slate-600 hover:text-slate-950 hover:bg-slate-900/5'
            }`}
          >
            <Plug className="w-3.5 h-3.5 shrink-0" />
            <span>Connectors</span>
          </button>
        </div>
      </div>

      {/* Trailing Group (Exact Order): Wallet -> Suggestions -> Search -> Pipo AI -> Notifications */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {/* 1. Wallet (Hover-expanding balance pill) */}
        <button
          type="button"
          onClick={() => {
            if (onOpenBilling) onOpenBilling();
            else onOpenSettings?.('billing');
          }}
          aria-label={`Wallet Balance ₹${(tenant?.walletBalance ?? 0).toFixed(2)}`}
          data-testid="topbar-wallet-btn"
          className={`${actionPillClass(false)} px-2 group`}
        >
          <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="text-[12px] font-semibold tabular-nums whitespace-nowrap overflow-hidden transition-all duration-200 ease-out max-w-0 opacity-0 group-hover:max-w-[100px] group-hover:opacity-100 group-hover:ml-1.5">
            ₹{(tenant?.walletBalance ?? 0).toFixed(2)}
          </span>
        </button>

        {/* 2. Suggestions (Hover-expanding pill) */}
        <button
          type="button"
          onClick={() => onTabChange('suggestions')}
          aria-label="Suggestions"
          data-testid="topbar-suggestions-btn"
          className={`${actionPillClass(activeTab === 'suggestions')} px-2 group`}
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          <span
            className={`text-[12px] font-medium whitespace-nowrap overflow-hidden transition-all duration-200 ease-out ${
              activeTab === 'suggestions'
                ? 'max-w-[96px] opacity-100 ml-1.5'
                : 'max-w-0 opacity-0 group-hover:max-w-[96px] group-hover:opacity-100 group-hover:ml-1.5'
            }`}
          >
            Suggestions
          </span>
        </button>

        {/* 3. Search (Hover-expanding when WhatsApp expanded; Auto-expanded input when WhatsApp collapsed) */}
        <div className="relative shrink-0" ref={searchMenuRef}>
          {showExpandedSearchInput ? (
            <div
              data-testid="topbar-search-expanded"
              className={`h-8 w-[165px] sm:w-[220px] xl:w-[270px] px-2.5 rounded-full flex items-center gap-1.5 transition-all duration-200 border ${
                isDarkMode
                  ? 'bg-white/8 border-white/14 text-zinc-100 focus-within:bg-white/12 focus-within:border-white/25'
                  : 'bg-slate-900/5 border-slate-200/90 text-slate-900 focus-within:bg-white focus-within:border-slate-300'
              }`}
            >
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400 shrink-0" />
              <input
                ref={inlineSearchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setIsSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (!isSearchOpen) setIsSearchOpen(true);
                }}
                placeholder="Search workspace... (⌘K)"
                aria-label="Search workspace"
                className="flex-1 min-w-0 bg-transparent text-[12px] font-medium text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="p-0.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              ) : null}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setIsSearchOpen(true);
                setTimeout(() => inlineSearchInputRef.current?.focus(), 40);
              }}
              aria-label="Search workspace (⌘K)"
              data-testid="topbar-search-btn"
              className={`${actionPillClass(false)} px-2 group`}
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="text-[12px] font-medium whitespace-nowrap overflow-hidden transition-all duration-200 ease-out max-w-0 opacity-0 group-hover:max-w-[76px] group-hover:opacity-100 group-hover:ml-1.5">
                Search
              </span>
            </button>
          )}

          <CommandSearchModal
            isOpen={isSearchOpen}
            onClose={() => setIsSearchOpen(false)}
            tenant={tenant}
            onTabChange={onTabChange}
            onSelectCustomer={onSelectCustomer}
            onSeedDemo={onSeedDemo}
            onToggleWorkspace={() => setIsWorkspaceOpen(true)}
            onToggleDarkMode={onToggleDarkMode}
            isDarkMode={isDarkMode}
            activeVertical={activeVertical}
            onNavigateSubTab={onNavigateSubTab}
            onOpenProfile={onOpenProfile}
            onOpenSettings={onOpenSettings}
            onOpenBilling={onOpenBilling}
            externalQuery={showExpandedSearchInput ? searchQuery : undefined}
            onExternalQueryChange={showExpandedSearchInput ? setSearchQuery : undefined}
            hideInternalInput={showExpandedSearchInput}
          />
        </div>

        {/* 4. Pipo AI Drawer Toggle */}
        <button
          type="button"
          onClick={onTogglePipo}
          aria-expanded={isPipoOpen}
          aria-label="Toggle Pipo AI Assistant"
          title="Pipo AI Copilot (Alt+V)"
          data-testid="topbar-pipo-btn"
          className={`${actionPillClass(isPipoOpen)} w-8 justify-center`}
        >
          <Cpu className="w-4 h-4 shrink-0" />
        </button>

        {/* 5. Notifications Bell */}
        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label="Notifications"
          title="Notification Centre"
          data-testid="topbar-notifications-btn"
          className={`${actionPillClass(false)} w-8 justify-center relative`}
        >
          <Bell className="w-4 h-4 shrink-0" />
          {unreadNotificationCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 bg-rose-500 text-white text-[9.5px] font-semibold rounded-full flex items-center justify-center tabular-nums">
              {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
};
