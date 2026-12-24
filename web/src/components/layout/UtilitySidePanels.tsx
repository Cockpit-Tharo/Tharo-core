'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  User,
  Settings,
  Building2,
  Layers,
  Sliders,
  Globe,
  Terminal,
  ChevronRight,
  Check,
  ShieldCheck,
  MessageSquare,
  Wallet,
  Lock,
  Search,
  RotateCw,
  ArrowRight,
  X,
  Sparkles,
  CreditCard,
  Clock,
  Key,
  Percent,
  Package,
  Headphones,
  Utensils,
  LogOut
} from 'lucide-react';
import {
  useBranch,
  DEMO_PERSONAS,
  PresenceStatus,
  DemoPlanTier,
  AppLanguage,
  getBranchDoctors,
  isDoctorDutyActive,
  DemoDatasetSize
} from '@/context/BranchContext';
import { logoutAndRedirect } from '@/lib/api';
import { IndustryVerticalId } from '@/config/verticals/types';
import {
  SETTINGS_GROUPS,
  SettingsSectionId,
  buildSettingsCatalog
} from '@/config/settingsCatalog';
import { OS_CATALOG, OS_SWITCH_ORDER } from './FloatingNavRail';
import { UtilityPanelType } from './UtilityRail';
import { TahoeSwitchRow } from '@/components/shared/TahoeSwitch';
import { isLocalDevHostname } from '@/lib/verticalHostConfig';
import styles from './TahoeShell.module.css';

type SettingsSubmenuId = 'modules' | 'branches' | 'os' | 'demo' | 'language' | null;

export interface WorkspaceSwitchOption {
  tenantId: string;
  name: string;
  slug: string;
  vertical: string;
  role: string;
  hostUrl?: string;
}

interface UtilitySidePanelsProps {
  activePanel: UtilityPanelType;
  onClose: () => void;
  isDarkMode: boolean;
  onOpenProfile: () => void;
  onOpenSettings: (section?: SettingsSectionId | null) => void;
  onOpenSettingsSearch?: () => void;
  onOpenSystemLogs: () => void;
  onSelectVertical: (vertical: IndustryVerticalId) => void;
  onSeedDemo: (options?: { size?: DemoDatasetSize; applyAllOs?: boolean }) => Promise<void>;
  isLoadingDemo: boolean;
  isWeddingHostLocked?: boolean;
  weddingHasActiveSlug?: boolean;
  workspaces?: WorkspaceSwitchOption[];
  activeTenantId?: string | null;
  onSwitchWorkspace?: (tenantId: string) => Promise<void> | void;
}

const POPOVER_SPRING = { type: 'spring' as const, stiffness: 460, damping: 38, mass: 0.8 };

export const UtilitySidePanels: React.FC<UtilitySidePanelsProps> = ({
  activePanel,
  onClose,
  isDarkMode,
  onOpenProfile,
  onOpenSettings,
  onOpenSettingsSearch,
  onOpenSystemLogs,
  onSelectVertical,
  onSeedDemo,
  isLoadingDemo,
  isWeddingHostLocked = false,
  weddingHasActiveSlug = false,
  workspaces = [],
  activeTenantId,
  onSwitchWorkspace,
}) => {
  const router = useRouter();
  const {
    activeVertical,
    verticalConfig,
    terminology,
    language,
    setLanguage,
    selectedPersona,
    setSelectedPersona,
    authUserProfile,
    presenceStatus,
    setPresenceStatus,
    staff,
    setDoctorDutyStatus,
    isSuperAdmin,
    branches,
    currentBranch,
    selectedBranchId,
    switchBranch,
    demoPlan,
    setDemoPlan,
    activeDemoSize,
    setDemoSizeForOs,
    openUpgradeModal,
    canViewAuditLogs,
    vastuEnabledByOs,
    toggleVastuModule
  } = useBranch();

  const [selectedSubmenu, setActiveSubmenu] = useState<SettingsSubmenuId>(null);
  const [osSearchQuery, setOsSearchQuery] = useState('');
  const [pendingSeedAction, setPendingSeedAction] = useState<'single' | 'all' | null>(null);
  const hoverArmedRef = useRef(false);
  const activeSubmenu = activePanel === 'settings' ? selectedSubmenu : null;

  const handleClose = () => {
    hoverArmedRef.current = false;
    setActiveSubmenu(null);
    setOsSearchQuery('');
    setPendingSeedAction(null);
    onClose();
  };

  // Ensure Settings opens cleanly to Stage-1 only (no stale or accidental hover submenu)
  useEffect(() => {
    if (activePanel !== 'settings') {
      hoverArmedRef.current = false;
      queueMicrotask(() => {
        setActiveSubmenu(null);
        setOsSearchQuery('');
        setPendingSeedAction(null);
      });
      return;
    }
    hoverArmedRef.current = false;
    const armTimer = window.setTimeout(() => {
      hoverArmedRef.current = true;
    }, 260);
    return () => window.clearTimeout(armTimer);
  }, [activePanel]);

  const handleRowHover = (submenu: Exclude<SettingsSubmenuId, null>) => {
    if (!hoverArmedRef.current) return;
    setActiveSubmenu(submenu);
  };

  const handleRowClick = (submenu: Exclude<SettingsSubmenuId, null>) => {
    hoverArmedRef.current = true;
    setActiveSubmenu((prev) => (prev === submenu ? null : submenu));
  };

  // Close cleanly on Escape key
  useEffect(() => {
    if (!activePanel) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        hoverArmedRef.current = false;
        setActiveSubmenu(null);
        setOsSearchQuery('');
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePanel, onClose]);

  const popoverClass = isDarkMode ? styles.sidePopoverDark : styles.sidePopoverLight;

  const rowClass = (isActiveRow = false) =>
    `w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left text-[12.5px] transition-colors duration-150 cursor-pointer ${
      isActiveRow
        ? 'bg-slate-900/7 dark:bg-white/10 text-slate-950 dark:text-white font-semibold'
        : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-900/5 dark:hover:bg-white/8'
    }`;

  const isTwoStateAvailability = activeVertical === 'dental' || activeVertical === 'salon';
  const presenceOptions: { id: PresenceStatus; label: string }[] = isTwoStateAvailability
    ? [
        { id: 'online', label: 'Online' },
        { id: 'offline', label: 'Offline' }
      ]
    : [
        { id: 'online', label: 'Online' },
        { id: 'inclinic', label: terminology.presenceInOfficeLabel },
        { id: 'away', label: 'Away' },
        { id: 'offline', label: 'Offline' }
      ];

  const effectivePresenceStatus: PresenceStatus = isTwoStateAvailability
    ? presenceStatus === 'offline' || presenceStatus === 'away'
      ? 'offline'
      : 'online'
    : presenceStatus;

  const sectionIcons: Record<SettingsSectionId, React.ReactNode> = {
    clinic: <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
    roles: <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
    operating_hours: <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
    payroll_commissions: <Percent className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
    ai_receptionist: <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
    ai_keys: <Key className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
    integrations: <MessageSquare className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
    wedding_catalogs: <Utensils className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
    payments_gst: <CreditCard className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
    loyalty_inventory: <Package className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
    billing: <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
    security: <Lock className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
    help_support: <Headphones className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />
  };

  const settingsCatalog = buildSettingsCatalog(terminology, verticalConfig);

  const filteredOS = !osSearchQuery.trim()
    ? OS_CATALOG
    : OS_CATALOG.filter((os) => {
        const q = osSearchQuery.toLowerCase().trim();
        return (
          os.name.toLowerCase().includes(q) ||
          os.shortName.toLowerCase().includes(q) ||
          os.tagline.toLowerCase().includes(q) ||
          os.keywords.some((k) => k.includes(q))
        );
      });

  const canSwitchOsMode =
    !isWeddingHostLocked &&
    typeof window !== 'undefined' &&
    isLocalDevHostname(window.location.hostname);

  const handleCycleNextOS = () => {
    if (!canSwitchOsMode) return;
    const idx = OS_SWITCH_ORDER.indexOf(activeVertical);
    const nextIdx = idx >= 0 ? (idx + 1) % OS_SWITCH_ORDER.length : 0;
    onSelectVertical(OS_SWITCH_ORDER[nextIdx]);
    handleClose();
  };

  return (
    <AnimatePresence>
      {activePanel && (
        <>
          {/* Zero-Dimming Click-Outside Backdrop */}
          <div
            onClick={handleClose}
            aria-hidden="true"
            className="fixed inset-0 z-40 bg-transparent"
          />

          {/* Top-Left Side Popover: Profile */}
          {activePanel === 'profile' && (
            <motion.div
              key="utility-profile-popover"
              role="dialog"
              aria-label="Account Profile"
              data-testid="profile-side-popover"
              initial={{ opacity: 0, x: -10, scale: 0.98 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -8, scale: 0.98 }}
              transition={POPOVER_SPRING}
              className={`fixed left-[60px] top-3 z-50 w-[280px] p-2.5 select-none ${popoverClass}`}
            >
              {/* Identity Summary */}
              {(() => {
                const isSalonUnauth = activeVertical === 'salon' && !authUserProfile?.email;
                const resolvedName = isSalonUnauth
                  ? 'Empty System (Signed Out)'
                  : authUserProfile?.name?.trim() ||
                    (selectedPersona.id === 'super_admin' ? 'Workspace Account' : selectedPersona.name);
                const resolvedRole = isSalonUnauth
                  ? 'Zero Data · Sign in to load workspace'
                  : authUserProfile?.role?.trim() || selectedPersona.role;
                const resolvedInitials = isSalonUnauth
                  ? '—'
                  : (authUserProfile?.name?.trim()
                      ? authUserProfile.name
                          .trim()
                          .split(/\s+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((p) => p[0]?.toUpperCase() || '')
                          .join('')
                      : '') || selectedPersona.avatarInitials;
                return (
                  <div className="flex items-center gap-2.5 px-2 py-2 rounded-xl bg-slate-900/4 dark:bg-white/5 mb-2">
                    <div className={`w-9 h-9 rounded-full ${isSalonUnauth ? 'bg-slate-400 dark:bg-zinc-700' : 'bg-[#008069]'} text-white text-xs font-semibold flex items-center justify-center shrink-0`}>
                      {resolvedInitials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold text-slate-950 dark:text-white truncate">
                        {resolvedName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                        {isSalonUnauth
                          ? resolvedRole
                          : `${resolvedRole} · ${currentBranch?.name || terminology.orgEntityNameDefault}`}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Operator Availability */}
              <div className="px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                Availability
              </div>
              <div className="space-y-0.5 mb-2">
                {presenceOptions.map((opt) => {
                  const isSelected = effectivePresenceStatus === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => void setPresenceStatus(opt.id)}
                      className={rowClass(isSelected)}
                    >
                      <span>{opt.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {activeVertical === 'dental' && (
                <div className="border-t border-slate-200/70 dark:border-white/10 pt-1.5 mb-2">
                  <div className="px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                    Active Doctors on Duty
                  </div>
                  <div className="space-y-0.5 max-h-36 overflow-y-auto [scrollbar-width:thin]">
                    {getBranchDoctors(staff, selectedBranchId)
                      .map((doc) => {
                        const active = isDoctorDutyActive(doc);
                        const docId = doc.staffId || doc.id;
                        return (
                          <button
                            key={docId}
                            type="button"
                            onClick={() => void setDoctorDutyStatus(docId, active ? 'offline' : 'inclinic')}
                            className={rowClass(active)}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-[12px] font-medium truncate">{doc.name}</div>
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
                                {active ? terminology.presenceInOfficeLabel : 'Off Duty'}
                              </div>
                            </div>
                            {active && <Check className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Multi-Workspace Switcher (only shown when user holds 2+ Workspaces) */}
              {workspaces.length > 1 && onSwitchWorkspace && (
                <div className="border-t border-slate-200/70 dark:border-white/10 pt-1.5 mb-2">
                  <div className="px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                    Workspaces
                  </div>
                  <div className="space-y-0.5 max-h-36 overflow-y-auto [scrollbar-width:thin]">
                    {workspaces.map((ws) => {
                      const isCurrent = ws.tenantId === activeTenantId;
                      return (
                        <button
                          key={ws.tenantId}
                          type="button"
                          onClick={() => {
                            handleClose();
                            void onSwitchWorkspace(ws.tenantId);
                          }}
                          className={rowClass(isCurrent)}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-[12px] font-medium truncate">{ws.name}</div>
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 capitalize truncate">
                              {ws.vertical.replace(/_/g, ' ')} · {ws.role.replace(/_/g, ' ')}
                            </div>
                          </div>
                          {isCurrent && <Check className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="border-t border-slate-200/70 dark:border-white/10 pt-1.5 space-y-0.5">
                {(activeVertical !== 'salon' || Boolean(authUserProfile?.email)) && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onOpenProfile();
                    }}
                    data-testid="open-full-profile-btn"
                    className={rowClass(false)}
                  >
                    <span className="flex items-center gap-2.5">
                      <User className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
                      <span className="font-medium">Edit Personal Profile</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                  </button>
                )}

                {(activeVertical === 'salon' || activeVertical === 'wedding_os') && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        router.push('/login?switch=1');
                      }}
                      data-testid="switch-account-btn"
                      className={rowClass(false)}
                    >
                      <span className="flex items-center gap-2.5">
                        <Key className="w-4 h-4 text-[#008069] dark:text-emerald-400" />
                        <span className="font-medium">
                          {authUserProfile?.email ? 'Switch Account / Login' : 'Sign In / Create Account'}
                        </span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                    </button>

                    {(authUserProfile?.email || activeVertical === 'wedding_os') && (
                      <button
                        type="button"
                        onClick={() => {
                          handleClose();
                          if (activeVertical === 'wedding_os') {
                            void fetch('/api/wedding/auth/logout', {
                              method: 'POST',
                              credentials: 'include',
                            })
                              .catch(() => {})
                              .finally(() => {
                                void logoutAndRedirect();
                              });
                          } else {
                            void logoutAndRedirect();
                          }
                        }}
                        data-testid="sign-out-btn"
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[12.5px] text-left transition-colors cursor-pointer text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/35"
                      >
                        <span className="flex items-center gap-2.5">
                          <LogOut className="w-4 h-4 shrink-0" />
                          <span className="font-medium">
                            {activeVertical === 'wedding_os' ? 'Sign Out' : 'Sign Out (Empty Mode)'}
                          </span>
                        </span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </motion.div>
          )}

          {/* Bottom-Left Two-Stage Side Popover: Settings */}
          {activePanel === 'settings' && (
            <motion.div
              key="utility-settings-popover"
              role="dialog"
              aria-label="Workspace Settings Menu"
              data-testid="settings-side-popover"
              initial={{ opacity: 0, x: -10, scale: 0.98 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -8, scale: 0.98 }}
              transition={POPOVER_SPRING}
              className="fixed left-[60px] bottom-3 z-50 flex items-end gap-2 select-none max-w-[calc(100vw-72px)]"
            >
              {/* Stage 1 Menu */}
              <div className={`w-[272px] p-2 shrink-0 ${popoverClass}`}>
                {/* Active Context Header */}
                <div className="px-2.5 py-2 mb-1 rounded-xl bg-slate-900/4 dark:bg-white/5">
                  <div className="text-[12.5px] font-semibold text-slate-950 dark:text-white truncate">
                    {verticalConfig.displayName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                    {currentBranch?.name || terminology.orgEntityNameDefault}
                  </div>
                </div>

                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      if (onOpenSettingsSearch) {
                        onOpenSettingsSearch();
                      } else {
                        onOpenSettings(null);
                      }
                    }}
                    data-testid="gear-search-settings-btn"
                    className="w-full flex items-center justify-between gap-2 px-2.5 h-8 rounded-xl salon-tahoe-search-well text-left text-[12px] text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition-colors mb-1.5 cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Search className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
                      <span className="truncate font-medium">Search Settings</span>
                    </span>
                    <kbd className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-900/6 dark:bg-white/10 text-slate-500 dark:text-zinc-400 shrink-0">
                      ⌘,
                    </kbd>
                  </button>

                  <button
                    type="button"
                    onMouseEnter={() => handleRowHover('modules')}
                    onClick={() => handleRowClick('modules')}
                    className={rowClass(activeSubmenu === 'modules')}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Settings className="w-4 h-4 text-slate-500 dark:text-zinc-400 shrink-0" />
                      <span className="truncate">All Settings</span>
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400 shrink-0">
                      <span className="tabular-nums">{settingsCatalog.length}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onMouseEnter={() => handleRowHover('branches')}
                    onClick={() => handleRowClick('branches')}
                    className={rowClass(activeSubmenu === 'branches')}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Building2 className="w-4 h-4 text-slate-500 dark:text-zinc-400 shrink-0" />
                      <span className="truncate">Switch Branches</span>
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400 shrink-0">
                      <span className="tabular-nums">{branches.length}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </button>

                  {canSwitchOsMode && (
                  <button
                    type="button"
                    onMouseEnter={() => handleRowHover('os')}
                    onClick={() => handleRowClick('os')}
                    data-testid="settings-switch-os-trigger"
                    className={rowClass(activeSubmenu === 'os')}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Layers className="w-4 h-4 text-slate-500 dark:text-zinc-400 shrink-0" />
                      <span className="truncate">Switch App Mode</span>
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400 shrink-0">
                      <span>{verticalConfig.shortName}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                  )}

                  {activeVertical !== 'salon' && process.env.NODE_ENV !== 'production' && (
                    <button
                      type="button"
                      onMouseEnter={() => handleRowHover('demo')}
                      onClick={() => handleRowClick('demo')}
                      className={rowClass(activeSubmenu === 'demo')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Sliders className="w-4 h-4 text-slate-500 dark:text-zinc-400 shrink-0" />
                        <span className="truncate">Demo &amp; Test Data</span>
                      </span>
                      <span className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400 shrink-0">
                        <span>{demoPlan === 'BASIC' ? 'Basic' : demoPlan === 'PRO' ? 'Pro' : 'Ultra'}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onMouseEnter={() => handleRowHover('language')}
                    onClick={() => handleRowClick('language')}
                    data-testid="settings-language-trigger"
                    className={rowClass(activeSubmenu === 'language')}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Globe className="w-4 h-4 text-slate-500 dark:text-zinc-400 shrink-0" />
                      <span className="truncate">Language</span>
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400 shrink-0">
                      <span>{language === 'hi' ? 'हिन्दी' : 'English'}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                </div>

                <div className="border-t border-slate-200/70 dark:border-white/10 mt-1.5 pt-1.5 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onOpenSettings('help_support');
                    }}
                    className={rowClass(false)}
                  >
                    <span className="flex items-center gap-2.5">
                      <Headphones className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />
                      <span>Help &amp; Contact Support</span>
                    </span>
                  </button>

                  {canViewAuditLogs && (
                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        onOpenSystemLogs();
                      }}
                      className={rowClass(false)}
                    >
                      <span className="flex items-center gap-2.5">
                        <Terminal className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
                        <span>Audit &amp; Activity Logs</span>
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Stage 2 Adjacent Submenu Card */}
              <AnimatePresence mode="wait">
                {activeSubmenu && (
                  <motion.div
                    key={`submenu-${activeSubmenu}`}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                    data-testid={`settings-submenu-${activeSubmenu}`}
                    className={`w-[308px] p-2.5 max-h-[min(520px,calc(100dvh-2rem))] flex flex-col ${popoverClass} ${styles.submenuCorridor}`}
                  >
                    {activeSubmenu === 'modules' && (
                      <div className="flex flex-col min-h-0 space-y-2.5 overflow-y-auto max-h-[min(500px,calc(100dvh-5rem))] pr-0.5 [scrollbar-width:thin]">
                        {SETTINGS_GROUPS.map((grp, grpIdx) => {
                          const items = settingsCatalog.filter((m) => m.groupId === grp.id);
                          return (
                            <div
                              key={grp.id}
                              className={
                                grpIdx > 0
                                  ? 'border-t border-slate-200/70 dark:border-white/10 pt-2 space-y-0.5'
                                  : 'space-y-0.5'
                              }
                            >
                              <div className="px-2 pb-0.5 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                                {grp.label}
                              </div>
                              {items.map((mod) => (
                                <button
                                  key={mod.id}
                                  type="button"
                                  onClick={() => {
                                    handleClose();
                                    onOpenSettings(mod.id);
                                  }}
                                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/8 text-left transition-colors cursor-pointer"
                                >
                                  <span className="w-7 h-7 rounded-lg bg-slate-900/4 dark:bg-white/8 flex items-center justify-center shrink-0">
                                    {sectionIcons[mod.id]}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="text-[12.5px] font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                      {mod.title}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                      {mod.shortSubtitle}
                                    </div>
                                  </div>
                                </button>
                              ))}
                            </div>
                          );
                        })}
                        {isSuperAdmin && (activeVertical === 'developer_os' || activeVertical === 'broker_os') && (
                          <div className="border-t border-slate-200/70 dark:border-white/10 pt-2 space-y-0.5">
                            <div className="px-2 pb-0.5 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                              Real Estate Tools ({activeVertical === 'developer_os' ? 'Developer OS' : 'Channel Partner OS'})
                            </div>
                            <div
                              data-testid="toggle-vastuflow-visibility-btn"
                              className="px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/8 transition-colors"
                            >
                              <TahoeSwitchRow
                                checked={Boolean(vastuEnabledByOs[activeVertical])}
                                onChange={() => toggleVastuModule(activeVertical)}
                                title="Floor Plan Studio"
                                description="Check Vastu and draw layouts"
                                ariaLabel="Toggle Floor Plan Studio"
                                size="mini"
                                accent="emerald"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                handleClose();
                                if (typeof window !== 'undefined') {
                                  window.dispatchEvent(new CustomEvent('tharo:open-re-compliance-settings'));
                                }
                              }}
                              data-testid="open-re-compliance-settings-btn"
                              className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/8 text-left transition-colors cursor-pointer"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-[12.5px] font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                  Compliance &amp; Tax Rules
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                  India State Presets, Circle Rate &amp; RERA Caps
                                </div>
                              </div>
                              <ChevronRight className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
                            </button>
                          </div>
                        )}
                        {activeVertical === 'wedding_os' && (
                          <div className="border-t border-slate-200/70 dark:border-white/10 pt-2 space-y-0.5">
                            <div className="px-2 pb-0.5 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                              Wedding Studio Tools
                            </div>
                            {[
                              {
                                id: 'connectors',
                                title: 'WABA Sender & CoEx Security',
                                subtitle: 'Our Number vs Own WABA · AES-256 Encrypted',
                                tab: 'connectors',
                                subTab: undefined as string | undefined,
                              },
                              {
                                id: 'live_control',
                                title: 'Ceremonies & Delay Rules',
                                subtitle: 'Live timetable overrides, contingencies & Host link',
                                tab: 'wedding_os',
                                subTab: 'live_control',
                                requiresWedding: true,
                              },
                              {
                                id: 'retention',
                                title: 'Guest ID Proof Vault & Archive',
                                subtitle: '10d Guest ID Proof purge & 45d keepsake gallery lock',
                                tab: 'wedding_os',
                                subTab: 'retention',
                                requiresWedding: true,
                              },
                            ].map((item) => {
                              const toolLocked = Boolean((item as any).requiresWedding && !weddingHasActiveSlug);
                              return (
                              <button
                                key={item.id}
                                type="button"
                                disabled={toolLocked}
                                aria-disabled={toolLocked || undefined}
                                title={toolLocked ? 'Select a wedding from All Weddings to unlock' : undefined}
                                onClick={() => {
                                  if (toolLocked) return;
                                  handleClose();
                                  if (typeof window !== 'undefined') {
                                    window.dispatchEvent(
                                      new CustomEvent('tharo:wedding-navigate', {
                                        detail: { tab: item.tab, subTab: item.subTab },
                                      })
                                    );
                                  }
                                }}
                                className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors ${
                                  toolLocked
                                    ? 'opacity-45 cursor-not-allowed'
                                    : 'hover:bg-slate-900/5 dark:hover:bg-white/8 cursor-pointer'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="text-[12.5px] font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                    {item.title}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                    {item.subtitle}
                                  </div>
                                </div>
                                <ChevronRight className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
                              </button>
                              );
                            })}
                          </div>
                        )}
                        {/* Multi-Workspace Switcher (only shown when user holds 2+ Workspaces) */}
              {workspaces.length > 1 && onSwitchWorkspace && (
                <div className="border-t border-slate-200/70 dark:border-white/10 pt-1.5 mb-2">
                  <div className="px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                    Workspaces
                  </div>
                  <div className="space-y-0.5 max-h-36 overflow-y-auto [scrollbar-width:thin]">
                    {workspaces.map((ws) => {
                      const isCurrent = ws.tenantId === activeTenantId;
                      return (
                        <button
                          key={ws.tenantId}
                          type="button"
                          onClick={() => {
                            handleClose();
                            void onSwitchWorkspace(ws.tenantId);
                          }}
                          className={rowClass(isCurrent)}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-[12px] font-medium truncate">{ws.name}</div>
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 capitalize truncate">
                              {ws.vertical.replace(/_/g, ' ')} · {ws.role.replace(/_/g, ' ')}
                            </div>
                          </div>
                          {isCurrent && <Check className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="border-t border-slate-200/70 dark:border-white/10 pt-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              handleClose();
                              onOpenSettings(null);
                            }}
                            className="w-full py-1.5 text-center text-[12px] font-semibold text-[#008069] dark:text-emerald-400 hover:bg-slate-900/5 dark:hover:bg-white/6 rounded-xl transition-colors cursor-pointer"
                          >
                            Open Full Settings
                          </button>
                        </div>
                      </div>
                    )}

                    {activeSubmenu === 'branches' && (
                      <div className="flex flex-col min-h-0 space-y-2">
                        <div className="px-1.5 flex items-center justify-between">
                          <span className="text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400">
                            Active Locations
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                            {branches.length} Total
                          </span>
                        </div>

                        {!isSuperAdmin ? (
                          <div className="px-2.5 py-2 rounded-xl bg-slate-900/5 dark:bg-white/6 text-slate-600 dark:text-zinc-300 text-[11px] leading-snug">
                            Branch switching is restricted to Super Admin accounts. Showing your assigned {terminology.orgLabel.toLowerCase()} location.
                          </div>
                        ) : demoPlan === 'BASIC' ? (
                          <div className="px-2.5 py-2 rounded-xl bg-amber-500/10 text-amber-800 dark:text-amber-300 text-[11px] leading-snug">
                            Basic Plan allows 1 active branch. Upgrade to Pro or Ultra to switch multi-branch locations.
                          </div>
                        ) : null}

                        <div className="overflow-y-auto space-y-1 max-h-64 pr-0.5 [scrollbar-width:thin]">
                          {branches.map((b) => {
                            const branchId = b.id || b.branchId || '';
                            const isSelected = branchId === selectedBranchId;
                            if (!isSuperAdmin && !isSelected) {
                              return null;
                            }
                            return (
                              <button
                                key={branchId}
                                type="button"
                                disabled={!isSuperAdmin}
                                onClick={async () => {
                                  if (!isSuperAdmin) return;
                                  if (demoPlan === 'BASIC' && !b.isPrimary) {
                                    handleClose();
                                    openUpgradeModal();
                                    return;
                                  }
                                  const ok = await switchBranch(branchId);
                                  if (ok) handleClose();
                                }}
                                className={`w-full text-left p-2 rounded-xl flex items-start justify-between gap-2 transition-colors ${
                                  !isSuperAdmin
                                    ? 'bg-slate-900/5 dark:bg-white/8 text-slate-950 dark:text-white cursor-default'
                                    : isSelected
                                    ? 'bg-slate-900/7 dark:bg-white/10 text-slate-950 dark:text-white cursor-pointer'
                                    : 'hover:bg-slate-900/5 dark:hover:bg-white/6 text-slate-700 dark:text-zinc-200 cursor-pointer'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[12.5px] font-semibold truncate">{b.name}</span>
                                    {b.isPrimary && (
                                      <span className="text-[10.5px] font-medium text-indigo-600 dark:text-indigo-400 shrink-0">
                                        Primary
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                                    {b.address}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                    {b.chairsCount ?? b.unitsCount} Units · {b.city || 'Regional'}
                                  </div>
                                </div>
                                {isSelected ? (
                                  <Check className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0 mt-0.5" />
                                ) : isSuperAdmin && demoPlan === 'BASIC' && !b.isPrimary ? (
                                  <span className="text-[10.5px] font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                                    Upgrade
                                  </span>
                                ) : null}
                              </button>
                            );
                          })}
                        </div>

                        {isSuperAdmin && (
                          <div className="border-t border-slate-200/70 dark:border-white/10 pt-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                handleClose();
                                onOpenSettings('clinic');
                              }}
                              className="w-full py-1.5 text-center text-[12px] font-semibold text-[#008069] dark:text-emerald-400 hover:bg-slate-900/5 dark:hover:bg-white/6 rounded-xl transition-colors cursor-pointer"
                            >
                              Manage & Add Branches
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {canSwitchOsMode && activeSubmenu === 'os' && (
                      <div className="flex flex-col min-h-0 space-y-2">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400">
                            Operating Systems
                          </span>
                          <button
                            type="button"
                            onClick={handleCycleNextOS}
                            className="flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            <span>Cycle Next</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="group/search relative flex items-center h-8 rounded-xl salon-tahoe-search-well transition-all duration-150">
                          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 group-hover/search:text-slate-600 group-focus-within/search:text-slate-700 dark:text-zinc-400 dark:group-hover/search:text-zinc-300 dark:group-focus-within/search:text-zinc-200 pointer-events-none transition-colors duration-150" />
                          <input
                            type="text"
                            value={osSearchQuery}
                            onChange={(e) => setOsSearchQuery(e.target.value)}
                            placeholder="Filter operating system"
                            aria-label="Filter operating system"
                            className={`w-full h-full bg-transparent pl-8 ${
                              osSearchQuery ? 'pr-7' : 'pr-2.5'
                            } text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none`}
                          />
                          {osSearchQuery && (
                            <button
                              type="button"
                              onClick={() => setOsSearchQuery('')}
                              aria-label="Clear search"
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-slate-200/80 dark:bg-white/15 flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-300 dark:hover:text-white transition cursor-pointer"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>

                        <div className="overflow-y-auto space-y-1 max-h-64 pr-0.5 [scrollbar-width:thin]">
                          {filteredOS.map((os) => {
                            const isCurrent = activeVertical === os.id;
                            return (
                              <button
                                key={os.id}
                                type="button"
                                onClick={() => {
                                  onSelectVertical(os.id);
                                  handleClose();
                                }}
                                data-testid={`switch-os-option-${os.id}`}
                                className={`w-full flex items-center justify-between gap-2 p-2 rounded-xl text-left transition-colors cursor-pointer ${
                                  isCurrent
                                    ? 'bg-slate-900/7 dark:bg-white/10 text-slate-950 dark:text-white'
                                    : 'hover:bg-slate-900/5 dark:hover:bg-white/6 text-slate-700 dark:text-zinc-200'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`w-7.5 h-7.5 rounded-xl ${os.accentBg} ${os.accentText} flex items-center justify-center shrink-0`}
                                  >
                                    {os.icon('w-4 h-4')}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-[12.5px] font-semibold truncate">{os.name}</div>
                                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
                                      {os.tagline}
                                    </div>
                                  </div>
                                </div>
                                {isCurrent && <Check className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0" />}
                              </button>
                            );
                          })}

                          <div className="pt-1.5 mt-1.5 border-t border-slate-200/70 dark:border-white/10">
                            <button
                              type="button"
                              onClick={() => {
                                handleClose();
                                if (typeof window !== 'undefined') {
                                  window.location.href = '/hq';
                                }
                              }}
                              data-testid="switch-os-option-owner-hq"
                              className="w-full flex items-center justify-between gap-2 p-2 rounded-xl text-left transition-colors cursor-pointer hover:bg-slate-900/5 dark:hover:bg-white/6 text-slate-700 dark:text-zinc-200"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-7.5 h-7.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 flex items-center justify-center shrink-0">
                                  <ShieldCheck className="w-4 h-4" />
                                </span>
                                <div className="min-w-0">
                                  <div className="text-[12.5px] font-semibold truncate">Owner HQ</div>
                                  <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
                                    Margins, Vendors, Health, Logs &amp; JIT Support
                                  </div>
                                </div>
                              </div>
                              <ArrowRight className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {activeVertical !== 'salon' && process.env.NODE_ENV !== 'production' && activeSubmenu === 'demo' && (
                      <div className="flex flex-col min-h-0 space-y-2.5 overflow-y-auto max-h-[420px] pr-0.5 [scrollbar-width:thin]">
                        <div>
                          <div className="px-1 pb-1 text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400">
                            Switch Plan Tier
                          </div>
                          <div className="grid grid-cols-3 gap-1">
                            {(
                              [
                                { id: 'BASIC', label: 'Basic', hint: '1 Branch' },
                                { id: 'PRO', label: 'Pro', hint: '3 Branches' },
                                { id: 'ULTRA', label: 'Ultra', hint: '15 Branches' }
                              ] as { id: DemoPlanTier; label: string; hint: string }[]
                            ).map((tier) => {
                              const isActive = demoPlan === tier.id;
                              return (
                                <button
                                  key={tier.id}
                                  type="button"
                                  onClick={() => setDemoPlan(tier.id)}
                                  className={`p-2 rounded-xl text-left transition-colors cursor-pointer border ${
                                    isActive
                                      ? 'bg-slate-900/7 dark:bg-white/12 border-slate-300 dark:border-white/20 text-slate-950 dark:text-white'
                                      : 'border-transparent hover:bg-slate-900/4 dark:hover:bg-white/6 text-slate-600 dark:text-zinc-300'
                                  }`}
                                >
                                  <div className="text-[12px] font-semibold">{tier.label}</div>
                                  <div className="text-[10px] text-slate-500 dark:text-zinc-400">{tier.hint}</div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="border-t border-slate-200/70 dark:border-white/10 pt-2">
                          <div className="px-1 pb-1 text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400">
                            User Persona
                          </div>
                          <div className="space-y-0.5">
                            {DEMO_PERSONAS.map((persona) => {
                              const isSelected = selectedPersona.id === persona.id;
                              return (
                                <button
                                  key={persona.id}
                                  type="button"
                                  onClick={() => setSelectedPersona(persona)}
                                  className={rowClass(isSelected)}
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="text-[12px] font-semibold truncate">{persona.name}</div>
                                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
                                      {persona.role}
                                    </div>
                                  </div>
                                  {isSelected && <Check className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="border-t border-slate-200/70 dark:border-white/10 pt-2 space-y-2">
                          <div className="px-1 text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400">
                            Dataset Size
                          </div>
                          <div
                            role="radiogroup"
                            aria-label="Dataset Size"
                            className="grid grid-cols-3 gap-0.5 p-0.5 rounded-[9px] bg-slate-900/6 dark:bg-white/8"
                          >
                            {(
                              [
                                { id: 'no_data', label: 'No Data' },
                                { id: 'medium', label: 'Medium' },
                                { id: 'large', label: 'Large' }
                              ] as { id: DemoDatasetSize; label: string }[]
                            ).map((opt) => {
                              const selected = activeDemoSize === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  role="radio"
                                  aria-checked={selected}
                                  onClick={() => {
                                    setDemoSizeForOs(activeVertical, opt.id);
                                    setPendingSeedAction(null);
                                  }}
                                  className={`py-1.5 rounded-[7px] text-[11.5px] font-medium transition-all cursor-pointer ${
                                    selected
                                      ? 'bg-white dark:bg-zinc-800 text-slate-950 dark:text-white shadow-xs'
                                      : 'text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                          <div className="px-1 text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                            {activeDemoSize === 'no_data'
                              ? '0 demo records across all operations and modules for this OS'
                              : activeDemoSize === 'medium'
                                ? '10 demo records in every operation and module for this OS'
                                : '100 demo records in every operation and module for this OS'}
                          </div>

                          {(() => {
                            const demoSizeLabel =
                              activeDemoSize === 'no_data'
                                ? 'No Data'
                                : activeDemoSize === 'large'
                                  ? 'Large'
                                  : 'Medium';
                            return pendingSeedAction === null ? (
                              <div className="space-y-1.5 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => setPendingSeedAction('single')}
                                  disabled={isLoadingDemo}
                                  className="w-full py-2 px-3 rounded-xl bg-slate-900/6 dark:bg-white/8 hover:bg-slate-900/10 dark:hover:bg-white/14 text-slate-900 dark:text-white text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <RotateCw className={`w-3.5 h-3.5 ${isLoadingDemo ? 'animate-spin' : ''}`} />
                                  <span>Load {demoSizeLabel} Dataset</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingSeedAction('all')}
                                  disabled={isLoadingDemo}
                                  className="w-full py-1.5 px-3 rounded-xl text-slate-600 dark:text-zinc-300 hover:bg-slate-900/5 dark:hover:bg-white/6 text-[11.5px] font-medium flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  <span>Apply {demoSizeLabel} to All 5 OSes</span>
                                </button>
                              </div>
                            ) : (
                              <div className="rounded-xl bg-slate-900/5 dark:bg-white/7 p-2.5 space-y-2">
                                <div className="text-[11px] text-slate-700 dark:text-zinc-200 leading-snug">
                                  {pendingSeedAction === 'all'
                                    ? activeDemoSize === 'no_data'
                                      ? 'Clear all 5 OS datasets to 0 records'
                                      : `Replace all 5 OS datasets with the ${demoSizeLabel.toLowerCase()} tier`
                                    : activeDemoSize === 'no_data'
                                      ? `Clear ${verticalConfig.shortName || verticalConfig.displayName} dataset to 0 records`
                                      : `Replace ${verticalConfig.shortName || verticalConfig.displayName} dataset with the ${demoSizeLabel.toLowerCase()} tier`}
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setPendingSeedAction(null)}
                                    className="py-1.5 px-2.5 rounded-lg bg-white/80 dark:bg-white/10 text-slate-700 dark:text-zinc-200 text-[11.5px] font-medium hover:bg-white dark:hover:bg-white/15 transition-colors cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const applyAll = pendingSeedAction === 'all';
                                      setPendingSeedAction(null);
                                      handleClose();
                                      void onSeedDemo({ size: activeDemoSize, applyAllOs: applyAll });
                                    }}
                                    disabled={isLoadingDemo}
                                    className="py-1.5 px-2.5 rounded-lg bg-[#008069] hover:bg-[#00705b] text-white text-[11.5px] font-semibold transition-colors cursor-pointer"
                                  >
                                    Confirm Reset
                                  </button>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    )}

                    {activeSubmenu === 'language' && (
                      <div className="space-y-1.5">
                        <div className="px-1.5 text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400">
                          System Display Language
                        </div>

                        {(
                          [
                            { id: 'en', label: 'English', sublabel: 'Default system language' },
                            { id: 'hi', label: 'हिन्दी (Hindi)', sublabel: 'Devanagari regional translation' }
                          ] as { id: AppLanguage; label: string; sublabel: string }[]
                        ).map((langOpt) => {
                          const isSelected = language === langOpt.id;
                          return (
                            <button
                              key={langOpt.id}
                              type="button"
                              onClick={() => setLanguage(langOpt.id)}
                              data-testid={`language-option-${langOpt.id}`}
                              className={`w-full flex items-center justify-between gap-2 p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-slate-900/7 dark:bg-white/10 text-slate-950 dark:text-white'
                                  : 'hover:bg-slate-900/5 dark:hover:bg-white/6 text-slate-700 dark:text-zinc-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-[12.5px] font-semibold">{langOpt.label}</div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                  {langOpt.sublabel}
                                </div>
                              </div>
                              {isSelected && <Check className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0" />}
                            </button>
                          );
                        })}

                        <p className="px-2 pt-1.5 border-t border-slate-200/70 dark:border-white/10 text-[11px] leading-relaxed text-slate-500 dark:text-zinc-400">
                          Language selection is saved in UI state. Full string translation rolls out in the final localization phase.
                        </p>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </>
      )}
    </AnimatePresence>
  );
};
