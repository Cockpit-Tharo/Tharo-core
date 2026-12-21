'use client';

import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { TabType, Tenant, Customer } from '@/types';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import { SettingsSectionId } from '@/config/settingsCatalog';
import { CommandSearchModal } from './CommandSearchModal';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';
import { PipoAIIcon } from '@/components/pipo/PipoAIIcon';
import {
  Wallet,
  Plug,
  Sparkles,
  Workflow,
  Search,
  Bell,
  Menu,
  X,
  Phone,
  Settings,
  MessageSquare,
  Users,
  FileText,
  Megaphone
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
  onOpenSettings?: (
    section?: SettingsSectionId | null,
    options?: { anchorId?: string | null; focusSearch?: boolean }
  ) => void;
  onOpenBilling?: () => void;
  onHomeClick?: () => void;
  onBack?: () => void;
  onNavigateSubTab?: (verticalId: string, subTab: string) => void;
  isNotificationOpen?: boolean;
  isPipoOpen?: boolean;
  onTogglePipo?: () => void;
  weddingHasActiveSlug?: boolean;
}

const WHATSAPP_TABS: { id: TabType; label: string }[] = [
  { id: 'chats', label: 'Chats' },
  { id: 'broadcast', label: 'Broadcast' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'templates', label: 'Templates' }
];

const TahoeWhatsAppAppIcon: React.FC<{ isDarkMode?: boolean; className?: string }> = ({
  isDarkMode = false,
  className = 'w-[30px] h-[30px]'
}) => (
  <svg
    viewBox="0 0 36 36"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <defs>
      <linearGradient id="tahoe-wa-bg-light" x1="18" y1="1" x2="18" y2="35" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#3EF283" />
        <stop offset="52%" stopColor="#22D462" />
        <stop offset="100%" stopColor="#14B64E" />
      </linearGradient>
      <linearGradient id="tahoe-wa-bg-dark" x1="18" y1="1" x2="18" y2="35" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#26272C" />
        <stop offset="55%" stopColor="#16171B" />
        <stop offset="100%" stopColor="#0E0F12" />
      </linearGradient>
      <linearGradient id="tahoe-wa-rim-light" x1="18" y1="1" x2="18" y2="35" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.48" />
        <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.08" />
        <stop offset="100%" stopColor="#095C26" stopOpacity="0.24" />
      </linearGradient>
      <linearGradient id="tahoe-wa-rim-dark" x1="18" y1="1" x2="18" y2="35" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
        <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.05" />
        <stop offset="100%" stopColor="#000000" stopOpacity="0.45" />
      </linearGradient>
      <linearGradient id="tahoe-wa-glyph-dark" x1="18" y1="7" x2="18" y2="29" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#3AF27C" />
        <stop offset="100%" stopColor="#1FD15C" />
      </linearGradient>
    </defs>

    {/* macOS 26 Tahoe / Golden Gate Squircle App Plate */}
    <rect
      x="1"
      y="1"
      width="34"
      height="34"
      rx="9"
      fill={isDarkMode ? 'url(#tahoe-wa-bg-dark)' : 'url(#tahoe-wa-bg-light)'}
    />
    <rect
      x="1.5"
      y="1.5"
      width="33"
      height="33"
      rx="8.5"
      stroke={isDarkMode ? 'url(#tahoe-wa-rim-dark)' : 'url(#tahoe-wa-rim-light)'}
      strokeWidth="1"
    />

    {/* WhatsApp Speech Bubble Ring & Handset Glyph */}
    <g transform="translate(6.2, 6.2) scale(0.985)">
      <path
        fill={isDarkMode ? 'url(#tahoe-wa-glyph-dark)' : '#FFFFFF'}
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12.04 2C6.57 2 2.13 6.44 2.13 11.9c0 1.94.56 3.74 1.52 5.27L2 22l4.98-1.51a9.86 9.86 0 0 0 5.06 1.38c5.47 0 9.91-4.44 9.91-9.92C21.95 6.44 17.51 2 12.04 2Zm0 18.08a8.18 8.18 0 0 1-4.18-1.15l-.3-.18-3.09.94.96-3.01-.2-.31a8.15 8.15 0 0 1-1.26-4.42c0-4.51 3.67-8.18 8.18-8.18 4.51 0 8.18 3.67 8.18 8.18 0 4.51-3.67 8.13-8.29 8.13Z"
      />
      <path
        fill={isDarkMode ? 'url(#tahoe-wa-glyph-dark)' : '#FFFFFF'}
        d="M16.58 14.32c-.25-.13-1.48-.73-1.71-.81-.23-.09-.4-.13-.56.13-.17.25-.65.81-.79.98-.15.17-.29.19-.54.06-.25-.13-1.06-.39-2.02-1.25-.75-.67-1.25-1.49-1.4-1.74-.15-.25-.02-.39.11-.51.11-.11.25-.29.38-.44.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.13-.56-1.36-.77-1.86-.2-.49-.41-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.09s.9 2.43 1.03 2.59c.13.17 1.77 2.7 4.29 3.79.6.26 1.07.41 1.43.53.6.19 1.15.16 1.58.1.48-.07 1.48-.61 1.69-1.19.21-.59.21-1.09.15-1.19-.06-.11-.23-.17-.48-.3Z"
      />
    </g>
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
  isNotificationOpen = false,
  isPipoOpen = false,
  onTogglePipo,
  weddingHasActiveSlug = false
}) => {
  const [internalWorkspaceOpen, setInternalWorkspaceOpen] = useState(false);
  const setIsWorkspaceOpen = customSetIsWorkspaceOpen || setInternalWorkspaceOpen;
  void customIsWorkspaceOpen;
  void internalWorkspaceOpen;

  const [isWhatsAppExpanded, setIsWhatsAppExpanded] = useState(true);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isWalletOpen, setIsWalletOpen] = useState(false);
  const [walletQuotaLoading, setWalletQuotaLoading] = useState(false);
  const [walletQuota, setWalletQuota] = useState<{
    canViewOrgQuota?: boolean;
    pipoCredits?: {
      scope?: 'branch' | 'org';
      canViewOrgQuota?: boolean;
      branchAllocationEnabled?: boolean;
      branchName?: string;
      planTierKey?: string;
      monthlyRemaining: number;
      topUpBalance: number;
      unallocatedPool?: number;
      totalAllocatedAcrossBranches?: number;
      totalAvailable: number;
      usedThisCycle?: number;
    };
    callingCredits?: {
      didActive: boolean;
      totalAvailable: number;
      estimatedMinutesRemaining: number;
    };
    metaBilling?: {
      mode: 'direct_to_meta';
      paymentStatus: 'active' | 'payment_issue' | 'unknown';
      cycleBillableCount: number;
      cycleFreeTierCount: number;
      estimatedSpendInr: number;
      syncedSpendAmount?: number;
      syncedCurrency?: string;
      lastSyncedAt?: string;
      billingHubUrl?: string;
      smartSavings?: {
        savedInr: number;
        freeServiceConversations: number;
        ctwaFreeConversations: number;
        attributedRevenueInr?: number;
      };
    };
  } | null>(null);

  const [searchAnchorEl, setSearchAnchorEl] = useState<HTMLDivElement | null>(null);
  const [walletAnchorEl, setWalletAnchorEl] = useState<HTMLButtonElement | null>(null);
  const inlineSearchInputRef = useRef<HTMLInputElement>(null);

  const {
    activeVertical,
    selectedBranchId,
    currentBranch,
    isSuperAdmin,
    hasSalonFeature,
    openUpgradeModal,
    salonPersona,
    isExplicitSalonPersona,
  } = useBranch();

  useEffect(() => {
    let active = true;
    const syncQuota = () => {
      const headers: Record<string, string> = {};
      if (selectedBranchId && selectedBranchId !== 'all') headers['x-branch-id'] = selectedBranchId;
      apiClient<{
        canViewOrgQuota?: boolean;
        pipoCredits?: {
          scope?: 'branch' | 'org';
          canViewOrgQuota?: boolean;
          branchAllocationEnabled?: boolean;
          branchName?: string;
          planTierKey?: string;
          monthlyRemaining: number;
          topUpBalance: number;
          unallocatedPool?: number;
          totalAllocatedAcrossBranches?: number;
          totalAvailable: number;
          usedThisCycle?: number;
        };
        callingCredits?: {
          didActive: boolean;
          totalAvailable: number;
          estimatedMinutesRemaining: number;
        };
        metaBilling?: {
          mode: 'direct_to_meta';
          paymentStatus: 'active' | 'payment_issue' | 'unknown';
          cycleBillableCount: number;
          cycleFreeTierCount: number;
          estimatedSpendInr: number;
          syncedSpendAmount?: number;
          syncedCurrency?: string;
          lastSyncedAt?: string;
          billingHubUrl?: string;
          smartSavings?: {
            savedInr: number;
            freeServiceConversations: number;
            ctwaFreeConversations: number;
            attributedRevenueInr?: number;
          };
        };
      }>('/api/pipo/quota', { headers })
        .then((res) => {
          if (active && res) {
            setWalletQuota(res);
          }
        })
        .catch(() => {});
    };

    syncQuota();
    window.addEventListener('salon-data-updated', syncQuota);
    window.addEventListener('tharo:metadata_updated', syncQuota);
    return () => {
      active = false;
      window.removeEventListener('salon-data-updated', syncQuota);
      window.removeEventListener('tharo:metadata_updated', syncQuota);
    };
  }, [selectedBranchId, isSuperAdmin]);

  const refreshWalletQuota = () => {
    setWalletQuotaLoading(true);
    const headers: Record<string, string> = {};
    if (selectedBranchId && selectedBranchId !== 'all') headers['x-branch-id'] = selectedBranchId;
    void apiClient<{
      canViewOrgQuota?: boolean;
      pipoCredits?: {
        scope?: 'branch' | 'org';
        canViewOrgQuota?: boolean;
        branchAllocationEnabled?: boolean;
        branchName?: string;
        planTierKey?: string;
        monthlyRemaining: number;
        topUpBalance: number;
        unallocatedPool?: number;
        totalAllocatedAcrossBranches?: number;
        totalAvailable: number;
        usedThisCycle?: number;
      };
      callingCredits?: {
        didActive: boolean;
        totalAvailable: number;
        estimatedMinutesRemaining: number;
      };
      metaBilling?: {
        mode: 'direct_to_meta';
        paymentStatus: 'active' | 'payment_issue' | 'unknown';
        cycleBillableCount: number;
        cycleFreeTierCount: number;
        estimatedSpendInr: number;
        syncedSpendAmount?: number;
        syncedCurrency?: string;
        lastSyncedAt?: string;
        billingHubUrl?: string;
        smartSavings?: {
          savedInr: number;
          freeServiceConversations: number;
          ctwaFreeConversations: number;
          attributedRevenueInr?: number;
        };
      };
    }>('/api/pipo/quota', { headers })
      .then((res) => {
        if (res) {
          setWalletQuota(res);
        }
      })
      .catch(() => {})
      .finally(() => {
        setWalletQuotaLoading(false);
      });
  };

  const handleToggleWallet = () => {
    const nextOpen = !isWalletOpen;
    setIsWalletOpen(nextOpen);
    if (nextOpen) {
      refreshWalletQuota();
    }
  };

  const toggleWhatsAppPill = () => {
    setIsWhatsAppExpanded((prev) => !prev);
  };

  // Track sm+ viewport so the top bar only renders the inline expanded search input on >= 640px;
  // phones (< 640px) use the compact 32x32 Search trigger to keep the WhatsApp icon unclipped.
  const [isDesktopSearchBar, setIsDesktopSearchBar] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 640px)');
    const sync = () => setIsDesktopSearchBar(mq.matches);
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener(sync);
    return () => mq.removeListener(sync);
  }, []);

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
  const showExpandedSearchInput = isDesktopSearchBar && (!isWhatsAppExpanded || isSearchOpen);

  useEffect(() => {
    if (isSearchOpen && showExpandedSearchInput) {
      const id = window.setTimeout(() => inlineSearchInputRef.current?.focus(), 20);
      return () => window.clearTimeout(id);
    }
  }, [isSearchOpen, showExpandedSearchInput]);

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
      className={`w-full h-[calc(54px+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] lg:pt-0 lg:h-[46px] pl-[max(0.5rem,env(safe-area-inset-left))] sm:pl-3.5 pr-[max(0.5rem,env(safe-area-inset-right))] sm:pr-3.5 flex items-center justify-between gap-1 sm:gap-2 shrink-0 select-none z-30 ${
        isDarkMode ? styles.topBarDark : styles.topBarLight
      }`}
    >
      {/* Leading Group: Mobile Trigger + WhatsApp Collapsible Pill + Partition + Automate / Connectors */}
      <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-1 overflow-visible">
        {/* Mobile & Tablet Features Drawer Trigger */}
        <button
          type="button"
          onClick={() => setIsWorkspaceOpen(true)}
          className="tahoe-touch-target relative lg:hidden w-8 h-8 rounded-xl sm:rounded-lg flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          title="Open Navigation"
          aria-label="Open Navigation"
        >
          <Menu className="w-[18px] h-[18px] sm:w-4 sm:h-4" />
        </button>

        {/* WhatsApp Toggle Icon + Inline Collapsible Segmented Capsule */}
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 shrink-0">
          <button
            type="button"
            onClick={toggleWhatsAppPill}
            aria-expanded={isWhatsAppExpanded}
            aria-label={isWhatsAppExpanded ? 'Collapse WhatsApp suite' : 'Expand WhatsApp suite'}
            title={isWhatsAppExpanded ? 'Collapse WhatsApp tools' : 'Expand WhatsApp tools'}
            data-testid="whatsapp-pill-toggle"
            className={`w-[30px] h-[30px] rounded-[8.5px] flex items-center justify-center shrink-0 transition-all duration-150 cursor-pointer active:scale-95 ${
              isDarkMode
                ? 'shadow-[0_3px_10px_-2px_rgba(0,0,0,0.68)]'
                : 'shadow-[0_2px_7px_-1px_rgba(20,182,78,0.36)]'
            } ${
              isWhatsAppExpanded || isWhatsAppTabActive
                ? 'opacity-100'
                : 'opacity-90 hover:opacity-100'
            }`}
          >
            <TahoeWhatsAppAppIcon isDarkMode={isDarkMode} className="w-full h-full" />
          </button>

          <AnimatePresence initial={false}>
            {isWhatsAppExpanded && (
              <motion.div
                key="whatsapp-segmented-pill"
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 'auto', opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden min-w-0 shrink-0 flex"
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
                    const isWeddingOverviewLocked =
                      activeVertical === 'wedding_os' &&
                      !weddingHasActiveSlug &&
                      tab.id === 'broadcast';
                    const isSalonBroadcastTierLocked =
                      activeVertical === 'salon' &&
                      tab.id === 'broadcast' &&
                      !hasSalonFeature('marketingBroadcastsAndAutomations');
                    const isPersonaBroadcastHidden =
                      activeVertical === 'salon' &&
                      isExplicitSalonPersona &&
                      (salonPersona === 'stylist' || salonPersona === 'accountant') &&
                      tab.id === 'broadcast';
                    if (isPersonaBroadcastHidden) return null;
                    const IconComp =
                      tab.id === 'chats'
                        ? MessageSquare
                        : tab.id === 'contacts'
                        ? Users
                        : tab.id === 'templates'
                        ? FileText
                        : Megaphone;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        disabled={isWeddingOverviewLocked}
                        aria-disabled={isWeddingOverviewLocked || undefined}
                        aria-selected={isActive}
                        aria-label={tab.label}
                        data-tahoe-tooltip={
                          isWeddingOverviewLocked
                            ? 'Select a wedding from All Weddings to unlock'
                            : isSalonBroadcastTierLocked
                            ? 'Upgrade to Salon Pro to unlock Broadcast campaigns'
                            : tab.label
                        }
                        onClick={() => {
                          if (isSalonBroadcastTierLocked) {
                            openUpgradeModal('WhatsApp Marketing Broadcasts & Campaigns require Salon Pro or higher.');
                            return;
                          }
                          if (!isWeddingOverviewLocked) onTabChange(tab.id);
                        }}
                        data-testid={`top-tab-${tab.id}`}
                        className={`relative w-8 h-8 sm:w-auto sm:h-auto ${
                          showExpandedSearchInput ? 'sm:px-2 lg:px-3' : 'sm:px-2.5 lg:px-3'
                        } sm:py-1 rounded-full text-[12px] font-medium whitespace-nowrap flex items-center justify-center transition-colors duration-150 ${
                          isWeddingOverviewLocked
                            ? 'opacity-40 cursor-not-allowed text-slate-400 dark:text-zinc-500'
                            : isSalonBroadcastTierLocked
                            ? 'opacity-55 cursor-pointer text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-300'
                            : isActive
                            ? isDarkMode
                              ? 'cursor-pointer text-white font-semibold'
                              : 'cursor-pointer text-slate-950 font-semibold'
                            : isDarkMode
                            ? 'cursor-pointer text-zinc-400 hover:text-zinc-100'
                            : 'cursor-pointer text-slate-600 hover:text-slate-950'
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
                        <span className="relative z-10 flex items-center justify-center">
                          <IconComp
                            className={`w-4 h-4 sm:hidden ${
                              isActive ? 'text-[#008069] dark:text-[#25D366]' : ''
                            }`}
                          />
                          <span className="hidden sm:inline">{tab.label}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Hairline Partition + Constant Features Moving Together (Automate & Connectors — Desktop & Tablet >= md; phones < md use bottom dock) */}
        <div
          className="hidden md:flex items-center gap-1 shrink-0"
          data-testid="topbar-constant-group"
        >
          <div
            aria-hidden="true"
            className="w-px h-4 bg-slate-200/90 dark:bg-white/14 mx-1 shrink-0"
          />

          {(() => {
            const automateLocked = activeVertical === 'wedding_os' && !weddingHasActiveSlug;
            const salonAutomateTierLocked =
              activeVertical === 'salon' && !hasSalonFeature('marketingBroadcastsAndAutomations');
            const salonAutomatePersonaHidden =
              activeVertical === 'salon' &&
              isExplicitSalonPersona &&
              (salonPersona === 'stylist' || salonPersona === 'accountant');
            if (salonAutomatePersonaHidden) return null;
            return (
              <button
                type="button"
                disabled={automateLocked}
                aria-disabled={automateLocked || undefined}
                data-tahoe-tooltip={
                  automateLocked
                    ? 'Select a wedding from All Weddings to unlock'
                    : salonAutomateTierLocked
                    ? 'Upgrade to Salon Pro to unlock Automate workflows'
                    : showExpandedSearchInput
                    ? 'Automate'
                    : undefined
                }
                aria-label="Automate"
                onClick={() => {
                  if (salonAutomateTierLocked) {
                    openUpgradeModal('Automated WhatsApp Workflows require Salon Pro or higher.');
                    return;
                  }
                  if (!automateLocked) onTabChange('automation');
                }}
                data-testid="top-tab-automation"
                className={`h-7.5 ${
                  showExpandedSearchInput ? 'px-2 lg:px-2.5' : 'px-2.5'
                } rounded-full text-[12.5px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors duration-150 shrink-0 ${
                  automateLocked
                    ? 'opacity-40 cursor-not-allowed text-slate-400 dark:text-zinc-500'
                    : activeTab === 'automation'
                    ? isDarkMode
                      ? 'cursor-pointer bg-white/14 text-white font-semibold'
                      : 'cursor-pointer bg-slate-900/8 text-slate-950 font-semibold'
                    : isDarkMode
                    ? 'cursor-pointer text-zinc-300 hover:text-white hover:bg-white/8'
                    : 'cursor-pointer text-slate-600 hover:text-slate-950 hover:bg-slate-900/5'
                }`}
              >
                <Workflow className="w-3.5 h-3.5 shrink-0" />
                <span className={showExpandedSearchInput ? 'hidden lg:inline' : 'inline'}>Automate</span>
              </button>
            );
          })()}

          <button
            type="button"
            onClick={() => onTabChange('connectors')}
            data-tahoe-tooltip={showExpandedSearchInput ? 'Connectors' : undefined}
            aria-label="Connectors"
            data-testid="top-tab-connectors"
            className={`h-7.5 ${
              showExpandedSearchInput ? 'px-2 lg:px-2.5' : 'px-2.5'
            } rounded-full text-[12.5px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors duration-150 cursor-pointer shrink-0 ${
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
            <span className={showExpandedSearchInput ? 'hidden lg:inline' : 'inline'}>Connectors</span>
          </button>
        </div>
      </div>

      {/* Trailing Group (Exact Order): Wallet -> Suggestions -> Search -> Pipo AI -> Notifications */}
      <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
        {/* 1. Wallet (Desktop/Tablet only; phones access Wallet cleanly inside Instagram-style Profile menu) */}
        <button
          ref={setWalletAnchorEl}
          type="button"
          onClick={handleToggleWallet}
          aria-expanded={isWalletOpen}
          aria-haspopup="dialog"
          aria-label="Wallet and Credits"
          data-no-tahoe-pill="true"
          data-testid="topbar-wallet-btn"
          className={`${actionPillClass(isWalletOpen)} hidden sm:flex px-2 group`}
        >
          <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="text-[12px] font-semibold tabular-nums whitespace-nowrap overflow-hidden transition-all duration-200 ease-out max-w-0 opacity-0 sm:group-hover:max-w-[110px] sm:group-hover:opacity-100 sm:group-hover:ml-1.5">
            {walletQuota?.pipoCredits
              ? `${walletQuota.pipoCredits.totalAvailable.toLocaleString('en-IN')} Cr`
              : 'Credits'}
          </span>
        </button>

        <TahoeAnchoredPopover
          open={isWalletOpen}
          onClose={() => setIsWalletOpen(false)}
          anchorEl={walletAnchorEl}
          preferredPlacement="bottom-end"
          width={320}
          maxHeight={420}
          zIndex={270}
          showArrow
          mobileMode="sheet"
          ariaLabel="Wallet balances and Meta spend"
        >
          <div className="p-3.5 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="text-[13px] font-semibold text-slate-900 dark:text-zinc-100">
                Wallet &amp; Credits
              </span>
              {isSuperAdmin && walletQuota?.canViewOrgQuota !== false && (walletQuota?.pipoCredits?.planTierKey || tenant?.planTier) && (
                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  {(() => {
                    const tier = (walletQuota?.pipoCredits?.planTierKey || tenant?.planTier || '').toUpperCase();
                    if (tier === 'STARTER_2499' || tier === 'STARTER' || tier === 'BASIC') return 'Basic Plan';
                    if (tier === 'GROWTH_4999' || tier === 'PRO' || tier === 'STANDARD_PRO') return 'Pro Plan';
                    if (tier === 'SCALE_9999' || tier === 'ULTRA') return 'Ultra Plan';
                    if (tier === 'CUSTOM_19999' || tier === 'ENTERPRISE' || tier === 'CUSTOM') return 'Custom Plan';
                    return tier;
                  })()}
                </span>
              )}
            </div>

            <div className="rounded-xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08] divide-y divide-slate-200/70 dark:divide-white/[0.08]">
              {/* AI Credits */}
              <div className="px-3 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-[#0f766e]/10 dark:bg-teal-500/15 text-[#0f766e] dark:text-teal-400 flex items-center justify-center shrink-0">
                    <Sparkles className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-zinc-100 leading-snug">
                      {activeVertical === 'wedding_os'
                        ? 'Event Studio Credits'
                        : !isSuperAdmin || walletQuota?.pipoCredits?.scope === 'branch'
                        ? `${currentBranch?.name || 'Salon'} AI Credits`
                        : 'AI Credits'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-normal break-words">
                      {activeVertical === 'wedding_os'
                        ? walletQuota?.pipoCredits
                          ? `WhatsApp & Event Studio balance · Used ${(walletQuota.pipoCredits.usedThisCycle ?? 0).toLocaleString('en-IN')} Cr`
                          : 'WhatsApp & Event Studio balance'
                        : !isSuperAdmin || walletQuota?.canViewOrgQuota === false
                        ? walletQuota?.pipoCredits
                          ? `Allocated balance · Used ${(walletQuota.pipoCredits.usedThisCycle ?? 0).toLocaleString('en-IN')} Cr`
                          : 'Allocated salon balance'
                        : walletQuota?.pipoCredits?.branchAllocationEnabled
                        ? `Unallocated Pool ${(walletQuota.pipoCredits.unallocatedPool ?? 0).toLocaleString('en-IN')} · Allocated ${(walletQuota.pipoCredits.totalAllocatedAcrossBranches ?? 0).toLocaleString('en-IN')} Cr`
                        : walletQuota?.pipoCredits
                        ? `Monthly ${walletQuota.pipoCredits.monthlyRemaining.toLocaleString('en-IN')} · Top-up ${walletQuota.pipoCredits.topUpBalance.toLocaleString('en-IN')}`
                        : walletQuotaLoading
                        ? 'Checking balance'
                        : 'Assistant & voice notes'}
                    </div>
                  </div>
                </div>
                <span className="text-[12.5px] font-bold text-slate-900 dark:text-zinc-100 tabular-nums shrink-0">
                  {walletQuota?.pipoCredits
                    ? `${walletQuota.pipoCredits.totalAvailable.toLocaleString('en-IN')} Cr`
                    : '—'}
                </span>
              </div>

              {/* India Calling (+91) */}
              <div className="px-3 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-slate-900/6 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 flex items-center justify-center shrink-0">
                    <Phone className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-zinc-100 leading-snug">
                      India Calling (+91)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-normal break-words">
                      {walletQuota?.callingCredits
                        ? walletQuota.callingCredits.didActive
                          ? `+91 Line Active · ~${walletQuota.callingCredits.estimatedMinutesRemaining}m`
                          : `~${walletQuota.callingCredits.estimatedMinutesRemaining}m · +91 Line inactive`
                        : walletQuotaLoading
                        ? 'Checking balance'
                        : 'Cloud dialer minutes'}
                    </div>
                  </div>
                </div>
                <span className="text-[12.5px] font-bold text-slate-900 dark:text-zinc-100 tabular-nums shrink-0">
                  {walletQuota?.callingCredits
                    ? `${walletQuota.callingCredits.totalAvailable.toLocaleString('en-IN')} Cr`
                    : '—'}
                </span>
              </div>

              {/* Meta Direct Billing Spend (Paid directly to Meta Manager, zero Tharo markup) */}
              <div className="px-3 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/12 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Wallet className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-zinc-100 leading-snug">
                      Meta Direct Spend
                    </div>
                    <div
                      className={`text-[11px] whitespace-normal break-words tabular-nums ${
                        walletQuota?.metaBilling?.paymentStatus === 'payment_issue'
                          ? 'text-amber-700 dark:text-amber-300 font-medium'
                          : 'text-slate-500 dark:text-zinc-400'
                      }`}
                    >
                      {walletQuota?.metaBilling?.paymentStatus === 'payment_issue'
                        ? 'Payment issue flagged in Meta'
                        : walletQuota?.metaBilling?.lastSyncedAt
                        ? `Synced from Meta · ${walletQuota.metaBilling.cycleBillableCount} billable`
                        : walletQuota?.metaBilling
                        ? `Paid directly to Meta · ${walletQuota.metaBilling.cycleBillableCount} billable`
                        : 'Paid directly to Meta'}
                    </div>
                  </div>
                </div>
                <span className="text-[12.5px] font-bold text-slate-900 dark:text-zinc-100 tabular-nums shrink-0">
                  {typeof walletQuota?.metaBilling?.syncedSpendAmount === 'number'
                    ? `${walletQuota.metaBilling.syncedCurrency === 'USD' ? '$' : '₹'}${walletQuota.metaBilling.syncedSpendAmount.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      })}`
                    : walletQuota?.metaBilling
                    ? `₹${walletQuota.metaBilling.estimatedSpendInr.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      })}`
                    : 'Direct'}
                </span>
              </div>

              {/* Smart Interceptor Savings ₹ */}
              {walletQuota?.metaBilling?.smartSavings && (
                <div className="px-3 py-2 flex items-center justify-between gap-3 bg-emerald-500/[0.04]">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-zinc-100 text-[12px] leading-snug">
                      Smart Interceptor Savings
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                      {(walletQuota.metaBilling.smartSavings.freeServiceConversations || 0) +
                        (walletQuota.metaBilling.smartSavings.ctwaFreeConversations || 0)}{' '}
                      free-window dispatches
                    </div>
                  </div>
                  <span className="text-[12.5px] font-bold text-[#0f766e] dark:text-teal-400 tabular-nums shrink-0">
                    ₹{(walletQuota.metaBilling.smartSavings.savedInr ?? 0).toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2
                    })}
                  </span>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  setIsWalletOpen(false);
                  if (onOpenBilling) onOpenBilling();
                  else onOpenSettings?.('billing');
                }}
                data-testid="wallet-popover-settings-btn"
                className="w-full min-h-[44px] sm:min-h-0 sm:h-8 px-3 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Manage Credits &amp; Meta Billing</span>
              </button>
            </div>
          </div>
        </TahoeAnchoredPopover>

        {/* 2. Suggestions (Desktop >= lg only; phones & tablets < lg show Suggestions in the fixed bottom dock) */}
        <button
          type="button"
          onClick={() => onTabChange('suggestions')}
          aria-label="Suggestions"
          data-no-tahoe-pill="true"
          data-testid="topbar-suggestions-btn"
          className={`${actionPillClass(activeTab === 'suggestions')} hidden lg:flex px-2 group`}
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          <span
            className={`text-[12px] font-medium whitespace-nowrap overflow-hidden transition-all duration-200 ease-out ${
              activeTab === 'suggestions'
                ? 'max-w-0 opacity-0 sm:max-w-[96px] sm:opacity-100 sm:ml-1.5'
                : 'max-w-0 opacity-0 sm:group-hover:max-w-[96px] sm:group-hover:opacity-100 sm:group-hover:ml-1.5'
            }`}
          >
            Suggestions
          </span>
        </button>

        {/* 3. Search (Hover-expanding when WhatsApp expanded; Auto-expanded input when WhatsApp collapsed) */}
        <div className="relative shrink-0" ref={setSearchAnchorEl}>
          {showExpandedSearchInput ? (
            <div
              data-testid="topbar-search-expanded"
              className={`h-8 w-[132px] md:w-[144px] lg:w-[190px] xl:w-[270px] px-2.5 rounded-full flex items-center gap-1.5 transition-all duration-200 border ${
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
                placeholder="Search workspace (⌘K)"
                aria-label="Search workspace"
                className="flex-1 min-w-0 bg-transparent text-[12px] font-medium text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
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
                setIsSearchOpen((prev) => !prev);
                setTimeout(() => inlineSearchInputRef.current?.focus(), 40);
              }}
              aria-label="Search workspace (⌘K)"
              aria-expanded={isSearchOpen}
              data-no-tahoe-pill="true"
              data-testid="topbar-search-btn"
              className={`${actionPillClass(isSearchOpen)} tahoe-touch-target relative w-8 h-8 sm:w-auto sm:h-8 px-0 sm:px-2 justify-center group`}
            >
              <Search className="w-[18px] h-[18px] sm:w-4 sm:h-4 shrink-0" />
              <span className="text-[12px] font-medium whitespace-nowrap overflow-hidden transition-all duration-200 ease-out max-w-0 opacity-0 sm:group-hover:max-w-[76px] sm:group-hover:opacity-100 sm:group-hover:ml-1.5">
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
            anchorEl={searchAnchorEl}
          />
        </div>

        {/* 4. Pipo AI Drawer Toggle (hidden in Wedding OS until Phase 8 Wedding Pipo integration) */}
        {activeVertical !== 'wedding_os' && (
          <button
            type="button"
            onClick={onTogglePipo}
            aria-expanded={isPipoOpen}
            aria-label="Toggle Pipo AI Assistant"
            title="Pipo AI Copilot (Alt+V)"
            data-testid="topbar-pipo-btn"
            className={`${actionPillClass(isPipoOpen)} w-9 h-9 sm:w-8 sm:h-8 justify-center`}
          >
            <PipoAIIcon isRotated={isPipoOpen} className="w-[18px] h-[18px] sm:w-4 sm:h-4 shrink-0" />
          </button>
        )}

        {/* 5. Notifications Bell (yields cleanly while NotificationDrawer overlays this exact spot) */}
        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label="Notifications"
          aria-hidden={isNotificationOpen || undefined}
          tabIndex={isNotificationOpen ? -1 : undefined}
          title="Notification Centre"
          data-testid="topbar-notifications-btn"
          className={`${actionPillClass(false)} w-9 h-9 sm:w-8 sm:h-8 justify-center relative transition-opacity duration-100 ${
            isNotificationOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <Bell className="w-[18px] h-[18px] sm:w-4 sm:h-4 shrink-0" />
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
