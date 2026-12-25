'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Tenant } from '@/types';
import { DentalBranch, DentalStaff, DentalRole, StaffStatus } from '@/types/dental';
import {
  useBranch,
  PresenceStatus,
  DemoPlanTier,
  getBranchDoctors,
  isDoctorDutyActive
} from '@/context/BranchContext';
import { apiClient, fetchVerifiedUserRole, getVerifiedUserRole } from '@/lib/api';
import { runCashfreeAddonCheckout } from '@/lib/cashfreeClient';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonHoliday, formatHolidayTimingBadge } from '@/lib/salonHolidays';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import { useMobileSheetLock } from '@/hooks/useMobileSheetLock';
import SupportAccessAuditPanel from './SupportAccessAuditPanel';
import { SalonPolicy, DEFAULT_SALON_POLICY } from '@/types/salon';
import { SalonPosAntiTheftPanel } from './salon/SalonPosAntiTheftPanel';
import { DEFAULT_UNIMPLEMENTED_SALON_POLICY_KEYS } from './salon/salonSettingsShared';
import { SalonCommissionPayrollPanel } from './salon/SalonCommissionPayrollPanel';
import { SalonBookingSafetyPanel } from './salon/SalonBookingSafetyPanel';
import { SalonLoyaltyAntiLeakPanel, SalonInventorySupplyPanel } from './salon/SalonLoyaltyInventoryPanels';
import { SalonUpperBarQuietHoursPanel } from './salon/SalonUpperBarQuietHoursPanel';
import { SalonPipoGovernancePanel } from './salon/SalonPipoGovernancePanel';
import { SalonWhiteLabelSecurityPanel } from './salon/SalonWhiteLabelSecurityPanel';
import { TotpTwoFactorPanel } from './salon/TotpTwoFactorPanel';
import {
  SETTINGS_GROUPS,
  SettingsSectionId,
  buildSettingsCatalog,
  buildSettingsSearchItems
} from '@/config/settingsCatalog';
import { SectionRolesPermissions } from './RolesPermissionsSection';
import { WeddingTeamAccessSettingsSection } from '@/components/weds/planner/WeddingTeamAccessSettingsSection';
import {
  WeddingAgencyIdentitySettingsSection,
  WeddingBillingCreditsSettingsSection,
  WeddingCatalogsSettingsSection,
  WeddingGovernanceDefaultsSettingsSection,
  WeddingWabaComplianceSettingsSection,
} from '@/components/weds/planner/WeddingSettingsSections';
import { TeamRoutingChannelsCard } from './TeamRoutingChannelsCard';
import { AiAgentsSettingsSection } from './AiAgentsSettingsSection';
import { SupportContactSection } from './SupportContactSection';
import {
  X,
  User,
  ShieldCheck,
  Building2,
  Plug,
  Wallet,
  Lock,
  ChevronRight,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Save,
  Trash2,
  Phone,
  Mail,
  Calendar,
  Globe,
  Clock,
  Shield,
  AlertTriangle,
  Download,
  Plus,
  RefreshCw,
  Activity,
  Zap,
  Server,
  LogOut,
  Star,
  ArrowUpRight,
  Info,
  Layers,
  Settings,
  BadgeCheck,
  Eye,
  EyeOff,
  Building,
  Key,
  Users,
  MessageSquare,
  Sparkles,
  Smartphone,
  Upload,
  UserPlus,
  FileCheck,
  FileText,
  MapPin,
  Stethoscope,
  Briefcase,
  CheckSquare,
  Square,
  Sliders,
  Search,
  Filter,
  CreditCard,
  Brain,
  BookOpen,
  Play,
  Percent,
  Package,
  Headphones,
  Unlock,
  Utensils,
  Landmark
} from 'lucide-react';

export type { SettingsSectionId };
export type SectionId = 'profile' | SettingsSectionId;

export interface PersonalProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenant: Tenant | null;
  isDarkMode?: boolean;
}

export interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenant: Tenant | null;
  isDarkMode?: boolean;
  initialSection?: SettingsSectionId | null;
  initialAnchorId?: string | null;
  initialSearchFocus?: boolean;
}

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenant: Tenant | null;
  isDarkMode?: boolean;
  initialSection?: SectionId | null;
  initialAnchorId?: string | null;
  initialSearchFocus?: boolean;
}

interface NavCard {
  id: SettingsSectionId;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  iconBg: string;
}

// Helper: Compute dynamic initials from full name
export function computeInitials(name: string): string {
  if (!name || !name.trim()) return 'SA';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const PersonalProfileModal: React.FC<PersonalProfileModalProps> = ({
  isOpen,
  onClose,
  tenant,
  isDarkMode
}) => {
  const { currentBranch, terminology } = useBranch();
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [discardAnchorEl, setDiscardAnchorEl] = useState<HTMLElement | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [verifiedRole, setVerifiedRole] = useState<string>(() => getVerifiedUserRole());
  const [weddingAgencyName, setWeddingAgencyName] = useState<string>(() => {
    if (typeof window === 'undefined') return 'Wedding Agency';
    return window.localStorage.getItem('tharo_wedding_agency_name') || 'Wedding Agency';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncAgency = (ev?: Event) => {
      const detailName = (ev as CustomEvent<{ name?: string }> | undefined)?.detail?.name;
      if (detailName) {
        setWeddingAgencyName(detailName);
      } else {
        const stored = window.localStorage.getItem('tharo_wedding_agency_name');
        if (stored) setWeddingAgencyName(stored);
      }
    };
    window.addEventListener('tharo:wedding-agency-updated', syncAgency as EventListener);
    window.addEventListener('tharo:wedding-session-updated', syncAgency as EventListener);
    return () => {
      window.removeEventListener('tharo:wedding-agency-updated', syncAgency as EventListener);
      window.removeEventListener('tharo:wedding-session-updated', syncAgency as EventListener);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const syncRole = () => {
      if (active) setVerifiedRole(getVerifiedUserRole());
    };
    syncRole();
    void fetchVerifiedUserRole().then((resolved) => {
      if (active) setVerifiedRole(resolved);
    });
    window.addEventListener('tharo:role_verified', syncRole);
    window.addEventListener('tharo:auth_changed', syncRole);
    return () => {
      active = false;
      window.removeEventListener('tharo:role_verified', syncRole);
      window.removeEventListener('tharo:auth_changed', syncRole);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useMobileSheetLock(isOpen && isMobileViewport);

  if (!isOpen) return null;

  const requestClose = (anchorEl?: HTMLElement | null) => {
    if (hasUnsavedChanges) {
      setDiscardAnchorEl(anchorEl || null);
      return;
    }
    onClose();
  };

  return (
    <>
      {/* Mobile Scrim + Desktop Transparent Click-Outside Layer */}
      <div
        onClick={() => requestClose(null)}
        aria-hidden="true"
        className="fixed inset-0 z-[119] bg-black/[0.20] dark:bg-black/[0.38] lg:z-40 lg:bg-transparent"
      />

      {/* Side-Anchored Personal Profile Sheet */}
      <div
        role="dialog"
        aria-modal="false"
        aria-label="Personal Profile"
        data-salon-mobile-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="fixed z-[120] lg:z-50 left-3 right-3 lg:left-[60px] lg:right-auto top-[max(0.75rem,env(safe-area-inset-top))] bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+var(--keyboard-inset,0px))] lg:top-3 lg:bottom-3 lg:w-[min(860px,calc(100vw-76px))] bg-white/95 dark:bg-[#121216]/95 backdrop-blur-2xl rounded-[24px] border border-slate-200/80 dark:border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.28)] overflow-hidden flex flex-col animate-in fade-in slide-in-from-left-4 duration-200"
      >
        {/* Profile Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#0f766e]/10 border border-[#0f766e]/20 text-[#0f766e] dark:text-teal-400 flex items-center justify-center shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-semibold text-base text-slate-900 dark:text-white leading-tight">
                Personal Profile
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                Admin identity, contact verification, dynamic initials & avatar appearance
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => requestClose(e.currentTarget)}
            data-tahoe-tooltip="Close"
            className="tahoe-touch-target w-9 h-9 lg:w-8 lg:h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
            aria-label="Close Profile"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Profile Modal Body: Exclusively the Personal Profile Edit section */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <SectionPersonalProfile
            tenant={tenant}
            currentBranch={currentBranch}
            onEditChange={(dirty = true) => setHasUnsavedChanges(dirty)}
          />
        </div>

        {/* Profile Modal Footer */}
        <div className="px-4 sm:px-5 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] lg:pb-3 border-t border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-between gap-3 shrink-0">
          <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 font-medium truncate">
            {hasUnsavedChanges ? (
              <span className="text-amber-700 dark:text-amber-300 font-semibold">
                Unsaved profile changes pending
              </span>
            ) : (
              <>
                Active Context:{' '}
                <span className="font-semibold text-slate-800 dark:text-zinc-200">
                  {currentBranch?.name || terminology.orgEntityNameDefault}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => requestClose(e.currentTarget)}
            className="min-h-[44px] lg:min-h-0 lg:h-8 px-4 rounded-xl bg-slate-900/8 hover:bg-slate-900/14 dark:bg-white/10 dark:hover:bg-white/16 text-slate-800 dark:text-zinc-100 font-semibold text-xs transition cursor-pointer shrink-0"
          >
            Done
          </button>
        </div>
      </div>

      <TahoeConfirmPopover
        open={Boolean(discardAnchorEl)}
        anchorEl={discardAnchorEl}
        title="Discard Unsaved Changes"
        description="You have unsaved edits in your personal profile. Leave without saving?"
        confirmLabel="Discard Changes"
        tone="warning"
        accentTheme="teal"
        onCancel={() => setDiscardAnchorEl(null)}
        onConfirm={() => {
          setDiscardAnchorEl(null);
          setHasUnsavedChanges(false);
          onClose();
        }}
      />
    </>
  );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  tenant,
  isDarkMode,
  initialSection = null,
  initialAnchorId = null,
  initialSearchFocus = false
}) => {
  const {
    branches,
    currentBranch,
    selectedBranchId,
    selectedPersona,
    authUserProfile,
    presenceStatus,
    setPresenceStatus,
    activeVertical,
    terminology,
    verticalConfig,
    isSuperAdmin
  } = useBranch();

  const [activeSection, setActiveSection] = useState<SettingsSectionId | null>(initialSection || 'clinic');
  const [settingsQuery, setSettingsQuery] = useState('');
  const [highlightedAnchor, setHighlightedAnchor] = useState<string | null>(initialAnchorId);
  const [presenceMenuOpen, setPresenceMenuOpen] = useState(false);
  const [presenceAnchorEl, setPresenceAnchorEl] = useState<HTMLElement | null>(null);
  const presenceMenuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const contentScrollRef = useRef<HTMLDivElement>(null);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [verifiedRole, setVerifiedRole] = useState<string>(() => getVerifiedUserRole());
  const [weddingAgencyName, setWeddingAgencyName] = useState<string>(() => {
    if (typeof window === 'undefined') return 'Wedding Agency';
    return window.localStorage.getItem('tharo_wedding_agency_name') || 'Wedding Agency';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncAgency = (ev?: Event) => {
      const detailName = (ev as CustomEvent<{ name?: string }> | undefined)?.detail?.name;
      if (detailName) {
        setWeddingAgencyName(detailName);
      } else {
        const stored = window.localStorage.getItem('tharo_wedding_agency_name');
        if (stored) setWeddingAgencyName(stored);
      }
    };
    window.addEventListener('tharo:wedding-agency-updated', syncAgency as EventListener);
    window.addEventListener('tharo:wedding-session-updated', syncAgency as EventListener);
    return () => {
      window.removeEventListener('tharo:wedding-agency-updated', syncAgency as EventListener);
      window.removeEventListener('tharo:wedding-session-updated', syncAgency as EventListener);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const syncRole = () => {
      if (active) setVerifiedRole(getVerifiedUserRole());
    };
    syncRole();
    void fetchVerifiedUserRole().then((resolved) => {
      if (active) setVerifiedRole(resolved);
    });
    window.addEventListener('tharo:role_verified', syncRole);
    window.addEventListener('tharo:auth_changed', syncRole);
    return () => {
      active = false;
      window.removeEventListener('tharo:role_verified', syncRole);
      window.removeEventListener('tharo:auth_changed', syncRole);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useMobileSheetLock(isOpen && isMobileViewport);

  // Synchronize activeSection & anchor whenever modal opens or props change
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const fallbackSection: SettingsSectionId | null =
        typeof window !== 'undefined' && window.innerWidth < 768
          ? null
          : settingsCatalog[0]?.id || 'clinic';
      setActiveSection(initialSection || fallbackSection);
      setHighlightedAnchor(initialAnchorId || null);
      if (initialSearchFocus) {
        setSettingsQuery('');
      }
    });
    const focusTimer = initialSearchFocus
      ? window.setTimeout(() => {
          if (searchInputRef.current && window.innerWidth >= 768) {
            searchInputRef.current.focus();
          } else {
            mobileSearchInputRef.current?.focus();
          }
        }, 60)
      : null;
    return () => {
      active = false;
      if (focusTimer) window.clearTimeout(focusTimer);
    };
  }, [isOpen, initialSection, initialAnchorId, initialSearchFocus]);

  // Smooth-scroll to and temporarily highlight a deep-linked sub-card
  useEffect(() => {
    if (!isOpen || !activeSection || !highlightedAnchor) return;
    let clearTimer: number | null = null;
    let ringTarget: HTMLElement | null = null;
    const raf = window.requestAnimationFrame(() => {
      const root = contentScrollRef.current;
      if (!root) return;
      const el = root.querySelector(`[data-settings-anchor="${highlightedAnchor}"]`) as HTMLElement | null;
      if (el) {
        ringTarget = el;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('ring-2', 'ring-[#0f766e]/40', 'dark:ring-teal-400/45');
        clearTimer = window.setTimeout(() => {
          el.classList.remove('ring-2', 'ring-[#0f766e]/40', 'dark:ring-teal-400/45');
          setHighlightedAnchor(null);
        }, 2200);
      } else {
        contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (clearTimer) window.clearTimeout(clearTimer);
      if (ringTarget) {
        ringTarget.classList.remove('ring-2', 'ring-[#0f766e]/40', 'dark:ring-teal-400/45');
      }
    };
  }, [isOpen, activeSection, highlightedAnchor]);

  // Keyboard navigation inside SettingsModal: '/' focuses search, 'Escape' clears query then closes
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (settingsQuery.trim()) {
          e.preventDefault();
          setSettingsQuery('');
          return;
        }
        onClose();
        return;
      }
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return;
        e.preventDefault();
        if (window.innerWidth >= 768) searchInputRef.current?.focus();
        else mobileSearchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, settingsQuery, onClose]);

  const sectionIcons = useMemo<Record<SettingsSectionId, { icon: React.ReactNode; iconBg: string }>>(
    () => ({
      roles: {
        icon: <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
        iconBg: 'bg-indigo-50 dark:bg-white/[0.06] border-indigo-200 dark:border-white/[0.12]'
      },
      clinic: {
        icon: <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
        iconBg: 'bg-sky-50 dark:bg-white/[0.06] border-sky-200 dark:border-white/[0.12]'
      },
      integrations: {
        icon: <MessageSquare className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
        iconBg: 'bg-teal-50 dark:bg-white/[0.06] border-teal-200 dark:border-white/[0.12]'
      },
      wedding_catalogs: {
        icon: <Utensils className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
        iconBg: 'bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800'
      },
      billing: {
        icon: <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
        iconBg: 'bg-amber-50 dark:bg-white/[0.06] border-amber-200 dark:border-white/[0.12]'
      },
      security: {
        icon: <Lock className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
        iconBg: 'bg-rose-50 dark:bg-white/[0.06] border-rose-200 dark:border-white/[0.12]'
      },
      ai_receptionist: {
        icon: <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
        iconBg: 'bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800'
      },
      ai_keys: {
        icon: <Key className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
        iconBg: 'bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800'
      },
      payments_gst: {
        icon: <CreditCard className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
        iconBg: 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800'
      },
      operating_hours: {
        icon: <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
        iconBg: 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800'
      },
      payroll_commissions: {
        icon: <Percent className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        iconBg: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800'
      },
      loyalty_inventory: {
        icon: <Package className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
        iconBg: 'bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800'
      },
      help_support: {
        icon: <Headphones className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />,
        iconBg: 'bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800'
      }
    }),
    []
  );

  const settingsCatalog = useMemo(
    () => buildSettingsCatalog(terminology, verticalConfig),
    [terminology, verticalConfig]
  );
  const deepSearchItems = useMemo(
    () => buildSettingsSearchItems(terminology, verticalConfig),
    [terminology, verticalConfig]
  );

  const navCards = useMemo<NavCard[]>(
    () =>
      settingsCatalog.map((item) => ({
        id: item.id,
        title: item.title,
        subtitle: item.shortSubtitle,
        icon: sectionIcons[item.id].icon,
        iconBg: sectionIcons[item.id].iconBg
      })),
    [settingsCatalog, sectionIcons]
  );

  const normalizedQuery = settingsQuery.trim().toLowerCase();
  const filteredModules = useMemo(() => {
    if (!normalizedQuery) return settingsCatalog;
    return settingsCatalog.filter(
      (mod) =>
        mod.title.toLowerCase().includes(normalizedQuery) ||
        mod.shortSubtitle.toLowerCase().includes(normalizedQuery) ||
        mod.keywords.some((kw) => kw.includes(normalizedQuery))
    );
  }, [settingsCatalog, normalizedQuery]);

  const filteredDeepItems = useMemo(() => {
    if (!normalizedQuery) return [];
    return deepSearchItems.filter(
      (entry) =>
        entry.title.toLowerCase().includes(normalizedQuery) ||
        entry.subtitle.toLowerCase().includes(normalizedQuery) ||
        entry.sectionTitle.toLowerCase().includes(normalizedQuery) ||
        entry.keywords.some((kw) => kw.includes(normalizedQuery))
    );
  }, [deepSearchItems, normalizedQuery]);

  const handleSelectSection = (sectionId: SettingsSectionId | null, anchorId?: string | null) => {
    setActiveSection(sectionId);
    setHighlightedAnchor(anchorId || null);
    if (!anchorId) {
      contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Close presence menu on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (presenceMenuRef.current && !presenceMenuRef.current.contains(e.target as Node)) {
        setPresenceMenuOpen(false);
      }
    };
    if (presenceMenuOpen) window.addEventListener('mousedown', handleClick);
    return () => window.removeEventListener('mousedown', handleClick);
  }, [presenceMenuOpen]);

  if (!isOpen) return null;

  const isTwoStateAvailability = activeVertical === 'dental' || activeVertical === 'salon';
  const availablePresenceStatuses: PresenceStatus[] = isTwoStateAvailability
    ? ['online', 'offline']
    : ['online', 'inclinic', 'away', 'offline'];

  const presenceLabels: Record<PresenceStatus, { label: string; color: string; dot: string }> = {
    online: { label: 'Online', color: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700', dot: 'bg-emerald-500' },
    inclinic: { label: terminology.presenceInOfficeLabel, color: 'text-amber-700 bg-amber-50 dark:bg-amber-950 dark:text-amber-300 border-amber-300 dark:border-amber-700', dot: 'bg-amber-500' },
    away: { label: 'Away', color: 'text-slate-700 bg-slate-100 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700', dot: 'bg-slate-400' },
    offline: { label: 'Offline', color: 'text-rose-700 bg-rose-50 dark:bg-rose-950 dark:text-rose-300 border-rose-300 dark:border-rose-700', dot: 'bg-rose-500' }
  };

  const normalizedPresenceStatus: PresenceStatus = isTwoStateAvailability
    ? presenceStatus === 'offline' || presenceStatus === 'away'
      ? 'offline'
      : 'online'
    : presenceStatus;
  const currentPresence = presenceLabels[normalizedPresenceStatus] || presenceLabels.online;
  const adminName =
    authUserProfile?.name?.trim() ||
    (activeVertical !== 'dental' && selectedPersona.id === 'super_admin'
      ? 'Workspace Account'
      : selectedPersona.name);
  const adminRole = authUserProfile?.role?.trim() || selectedPersona.role;
  const dynamicInitials =
    (authUserProfile?.name?.trim() ? computeInitials(authUserProfile.name) : '') ||
    selectedPersona.avatarInitials ||
    computeInitials(adminName);
  const effectiveUserRole = verifiedRole || (isSuperAdmin ? 'SUPER_ADMIN' : 'VIEWER');

  return (
    <>
      {/* Mobile Scrim + Desktop Transparent Click-Outside Layer */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 z-[119] bg-black/[0.20] dark:bg-black/[0.38] lg:z-40 lg:bg-transparent"
      />

      {/* Side-Anchored Settings Split Sheet */}
      <div
        role="dialog"
        aria-modal="false"
        aria-label="Workspace Settings"
        data-salon-mobile-modal="true"
        data-tharo-workspace={activeVertical === 'wedding_os' ? 'true' : undefined}
        data-salon-mint-selects={activeVertical === 'wedding_os' ? 'true' : undefined}
        onClick={(e) => e.stopPropagation()}
        className="fixed z-[120] lg:z-50 left-3 right-3 lg:left-[60px] lg:right-auto top-[max(0.75rem,env(safe-area-inset-top))] bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+var(--keyboard-inset,0px))] lg:top-3 lg:bottom-3 lg:w-[min(940px,calc(100vw-76px))] bg-white/95 dark:bg-[#121216]/95 backdrop-blur-2xl rounded-[24px] border border-slate-200/80 dark:border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.28)] overflow-hidden flex flex-col animate-in fade-in slide-in-from-left-4 duration-200"
      >
        {/* Settings Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#008069] text-white flex items-center justify-center font-semibold text-sm shrink-0">
              {dynamicInitials}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white leading-tight truncate">
                  {activeSection ? navCards.find((c) => c.id === activeSection)?.title || 'Settings' : 'Settings'}
                </h2>
                <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                  {adminRole}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                <span className="flex items-center gap-1 truncate text-[11.5px]">
                  <Building2 className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
                  <span className="font-medium text-slate-700 dark:text-zinc-300 truncate">
                    {activeVertical === 'wedding_os'
                      ? weddingAgencyName
                      : currentBranch?.name || terminology.orgEntityNameDefault}
                  </span>
                </span>
                <span className="hidden sm:inline">·</span>
                <span className="hidden sm:inline text-[11px] truncate">{adminName}</span>
              </div>
            </div>
          </div>

          {/* Right Header Controls: Presence Selector + Close Button */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative" ref={presenceMenuRef}>
              <button
                type="button"
                onClick={(e) => {
                  setPresenceAnchorEl(e.currentTarget);
                  setPresenceMenuOpen((prev) => !prev);
                }}
                data-tahoe-tooltip="Operator Availability"
                aria-label={`Availability: ${currentPresence.label}`}
                aria-expanded={presenceMenuOpen}
                className="flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-full bg-slate-900/5 dark:bg-white/8 hover:bg-slate-900/8 dark:hover:bg-white/12 text-slate-700 dark:text-zinc-200 text-xs font-medium transition cursor-pointer"
              >
                <span className={`w-2 h-2 rounded-full shrink-0 ${currentPresence.dot}`} aria-hidden="true" />
                <span className="truncate max-w-[96px] sm:max-w-none">{currentPresence.label}</span>
              </button>

              <TahoeAnchoredPopover
                open={presenceMenuOpen}
                onClose={() => setPresenceMenuOpen(false)}
                anchorEl={presenceAnchorEl}
                preferredPlacement="bottom-end"
                width={168}
                mobileMode="popover"
                showArrow={false}
                zIndex={240}
                role="menu"
                ariaLabel="Availability"
                className="p-1.5"
              >
                <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-400 dark:text-zinc-500">
                  Availability
                </div>
                {availablePresenceStatuses.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      void setPresenceStatus(st);
                      setPresenceMenuOpen(false);
                    }}
                    className={`group w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                      normalizedPresenceStatus === st
                        ? 'bg-slate-900/7 dark:bg-white/10 text-slate-900 dark:text-white hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950'
                        : 'text-slate-600 dark:text-zinc-400 hover:bg-[#80ef80] hover:text-slate-950 dark:hover:bg-[#80ef80] dark:hover:text-slate-950'
                    }`}
                  >
                    <span>{presenceLabels[st].label}</span>
                    {normalizedPresenceStatus === st && (
                      <Check className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 group-hover:text-slate-950 dark:group-hover:text-slate-950" />
                    )}
                  </button>
                ))}
              </TahoeAnchoredPopover>
            </div>

            <button
              type="button"
              onClick={onClose}
              data-tahoe-tooltip="Close"
              className="tahoe-touch-target w-9 h-9 lg:w-8 lg:h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
              aria-label="Close Settings"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ── MODAL BODY: DESKTOP SPLIT SIDEBAR + SEARCHABLE CONTENT PANE ── */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Persistent Left Sidebar (md+) with Search Bar */}
          <aside
            aria-label="Settings Categories"
            className="hidden md:flex md:w-[256px] shrink-0 flex-col border-r border-slate-200/70 dark:border-white/[0.08] bg-[#eef1f6]/65 dark:bg-[#14161c]/85"
          >
            {/* Sidebar Optical Search Field */}
            <div className="p-3 border-b border-slate-200/60 dark:border-white/[0.08] shrink-0">
              <div className="group/search relative flex items-center h-8 rounded-xl salon-tahoe-search-well transition-all duration-150">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 group-hover/search:text-slate-600 group-focus-within/search:text-slate-700 dark:text-zinc-400 dark:group-focus-within/search:text-zinc-200 pointer-events-none transition-colors duration-150" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={settingsQuery}
                  onChange={(e) => setSettingsQuery(e.target.value)}
                  placeholder="Search settings"
                  aria-label="Search settings"
                  data-testid="settings-sidebar-search"
                  className={`w-full h-full bg-transparent pl-8 ${
                    settingsQuery ? 'pr-7' : 'pr-2.5'
                  } rounded-xl text-xs font-medium text-slate-800 dark:text-zinc-100 placeholder:font-normal placeholder:text-slate-400/95 dark:placeholder:text-zinc-400/80 focus:outline-none`}
                />
                {settingsQuery && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setSettingsQuery('')}
                    aria-label="Clear settings search"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-slate-300/75 hover:bg-slate-400/90 dark:bg-white/16 dark:hover:bg-white/28 flex items-center justify-center text-slate-600 dark:text-zinc-200 transition cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5 stroke-[2.5]" />
                  </button>
                )}
              </div>
            </div>

            {/* Sidebar Category List or Filtered Search Results */}
            <nav className="flex-1 overflow-y-auto p-2.5 space-y-3 [scrollbar-width:thin]">
              {!normalizedQuery ? (
                <>
                  {SETTINGS_GROUPS.map((grp) => {
                    const items = settingsCatalog.filter((m) => m.groupId === grp.id);
                    const groupLabel =
                      activeVertical === 'wedding_os'
                        ? grp.id === 'team_workspace'
                          ? 'Agency & Team'
                          : grp.id === 'ai_messaging'
                          ? 'WhatsApp & Catalogs'
                          : 'Billing, Security & Support'
                        : grp.label;
                    return (
                      <div key={grp.id} className="space-y-1">
                        <div className="px-2.5 pt-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                          {groupLabel}
                        </div>
                        {items.map((mod) => {
                          const isSelected = activeSection === mod.id;
                          return (
                            <button
                              key={mod.id}
                              type="button"
                              onClick={() => handleSelectSection(mod.id)}
                              data-testid={`settings-sidebar-${mod.id}`}
                              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-[12px] transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-white dark:bg-white/[0.12] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs border border-slate-200/80 dark:border-white/[0.10]'
                                  : 'text-slate-700 dark:text-zinc-300 font-medium hover:bg-slate-900/5 dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              <span className="shrink-0">{sectionIcons[mod.id].icon}</span>
                              <span className="whitespace-normal break-words leading-snug">{mod.title}</span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </>
              ) : (
                <div className="space-y-3">
                  {filteredModules.length > 0 && (
                    <div className="space-y-1">
                      <div className="px-2 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                        Sections ({filteredModules.length})
                      </div>
                      {filteredModules.map((mod) => {
                        const isSelected = activeSection === mod.id;
                        return (
                          <button
                            key={mod.id}
                            type="button"
                            onClick={() => handleSelectSection(mod.id)}
                            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-[12px] transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-white dark:bg-white/[0.12] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs border border-slate-200/80 dark:border-white/[0.10]'
                                : 'text-slate-700 dark:text-zinc-300 font-medium hover:bg-slate-900/5 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="shrink-0">{sectionIcons[mod.id].icon}</span>
                            <span className="whitespace-normal break-words leading-snug">{mod.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {filteredDeepItems.length > 0 && (
                    <div className="space-y-1">
                      <div className="px-2 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                        Direct Settings ({filteredDeepItems.length})
                      </div>
                      {filteredDeepItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectSection(item.sectionId, item.anchorId)}
                          className="w-full px-2.5 py-2 rounded-xl text-left hover:bg-slate-900/5 dark:hover:bg-white/[0.06] transition-colors cursor-pointer space-y-0.5"
                        >
                          <div className="text-[12px] font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                            in {item.sectionTitle}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {filteredModules.length === 0 && filteredDeepItems.length === 0 && (
                    <div className="px-2.5 py-6 text-center space-y-2">
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        No settings matched &ldquo;{settingsQuery.trim()}&rdquo;
                      </p>
                      <button
                        type="button"
                        onClick={() => setSettingsQuery('')}
                        className="h-7 px-3 rounded-lg bg-slate-900/6 dark:bg-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                      >
                        Clear Search
                      </button>
                    </div>
                  )}
                </div>
              )}
            </nav>
          </aside>

          {/* Right Content Detail Area */}
          <div ref={contentScrollRef} className="flex-1 min-w-0 overflow-y-auto p-4 pb-6 lg:p-6">
            {activeSection === null ? (
              <div className="space-y-5 animate-in fade-in duration-150">
                {/* Mobile Search Field (< md) */}
                <div className="md:hidden">
                  <div className="group/search relative flex items-center h-9 rounded-xl salon-tahoe-search-well transition-all duration-150">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within/search:text-slate-700 dark:text-zinc-400 dark:group-focus-within/search:text-zinc-200 pointer-events-none" />
                    <input
                      ref={mobileSearchInputRef}
                      type="text"
                      value={settingsQuery}
                      onChange={(e) => setSettingsQuery(e.target.value)}
                      placeholder={
                        activeVertical === 'wedding_os'
                          ? 'Search settings (Agency, RBAC, WhatsApp, Credits)'
                          : 'Search settings (GST, WhatsApp, API key)'
                      }
                      aria-label="Search settings"
                      className={`w-full h-full bg-transparent pl-8 ${
                        settingsQuery ? 'pr-7' : 'pr-3'
                      } rounded-xl text-xs font-medium text-slate-800 dark:text-zinc-100 placeholder:font-normal placeholder:text-slate-400/95 dark:placeholder:text-zinc-400/80 focus:outline-none`}
                    />
                    {settingsQuery && (
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setSettingsQuery('')}
                        aria-label="Clear settings search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-slate-300/75 dark:bg-white/16 flex items-center justify-center text-slate-600 dark:text-zinc-200 cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5 stroke-[2.5]" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                    {normalizedQuery ? `Search Results for "${settingsQuery.trim()}"` : 'All Workspace Settings'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    {normalizedQuery
                      ? 'Pick a matching section or jump directly to the specific configuration card'
                      : activeVertical === 'wedding_os'
                      ? 'Manage your wedding agency identity, per-wedding RBAC, governance defaults, WhatsApp compliance & credits'
                      : `Manage your ${terminology.orgLabel.toLowerCase()} locations, team access, AI, WhatsApp, billing & security`}
                  </p>
                </div>

                {/* Direct Deep-Setting Jump Results (when searching) */}
                {normalizedQuery && filteredDeepItems.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                      Direct Setting Matches
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {filteredDeepItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectSection(item.sectionId, item.anchorId)}
                          className="group p-3.5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] hover:border-[#0f766e]/40 dark:hover:border-teal-500/40 text-left transition-colors cursor-pointer flex items-start justify-between gap-2.5"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-[13px] font-semibold text-slate-900 dark:text-white group-hover:text-[#0f766e] dark:group-hover:text-teal-400 whitespace-normal break-words leading-snug">
                              {item.title}
                            </div>
                            <div className="text-[11px] font-medium text-[#0f766e] dark:text-teal-400">
                              {item.sectionTitle}
                            </div>
                            <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-relaxed">
                              {item.subtitle}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#0f766e] dark:group-hover:text-teal-400 shrink-0 mt-0.5" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Grouped Section Cards */}
                {filteredModules.length > 0 ? (
                  <div className="space-y-5">
                    {SETTINGS_GROUPS.map((grp) => {
                      const groupMods = filteredModules.filter((m) => m.groupId === grp.id);
                      if (groupMods.length === 0) return null;
                      const groupLabel =
                        activeVertical === 'wedding_os'
                          ? grp.id === 'team_workspace'
                            ? 'Agency & Team'
                            : grp.id === 'ai_messaging'
                            ? 'WhatsApp & Catalogs'
                            : 'Billing, Security & Support'
                          : grp.label;
                      return (
                        <div key={grp.id} className="space-y-2.5">
                          <div className="text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400">
                            {groupLabel}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                            {groupMods.map((mod) => {
                              const visual = sectionIcons[mod.id];
                              return (
                                <button
                                  key={mod.id}
                                  type="button"
                                  onClick={() => handleSelectSection(mod.id)}
                                  className="group min-h-[135px] p-4 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] hover:border-slate-300 dark:hover:border-white/20 text-left transition-colors duration-150 cursor-pointer flex items-start gap-3"
                                >
                                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${visual.iconBg}`}>
                                    {visual.icon}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <h4 className="font-semibold text-sm text-slate-900 dark:text-white group-hover:text-[#0f766e] dark:group-hover:text-teal-400 transition-colors whitespace-normal break-words leading-snug">
                                        {mod.title}
                                      </h4>
                                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#0f766e] dark:group-hover:text-teal-400 shrink-0" />
                                    </div>
                                    <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed whitespace-normal break-words">
                                      {mod.shortSubtitle}
                                    </p>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : normalizedQuery && filteredDeepItems.length === 0 ? (
                  <div className="p-8 rounded-2xl border border-dashed border-slate-200 dark:border-white/10 text-center space-y-2.5">
                    <p className="text-sm font-semibold text-slate-800 dark:text-zinc-200">
                      No settings found for &ldquo;{settingsQuery.trim()}&rdquo;
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      {activeVertical === 'wedding_os'
                        ? 'Try searching for Agency, GSTIN, RBAC, Quiet Hours, Dietary, Credits, Meta Spend, or 2FA.'
                        : 'Try searching for WhatsApp, GSTIN, Razorpay, Round Robin, Holidays, 2FA, or API keys.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSettingsQuery('')}
                      className="h-8 px-3.5 rounded-xl bg-slate-900/6 dark:bg-white/10 hover:bg-slate-900/12 text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer"
                    >
                      Show All Settings
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              /* ── ACTIVE SECTION VIEW ── */
              <div className="space-y-4 animate-in fade-in duration-150">
                {/* Mobile Back Bar + Desktop Section Subheader */}
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200/70 dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => handleSelectSection(null)}
                    className="md:hidden flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-slate-900/6 dark:bg-white/[0.07] hover:bg-slate-900/10 dark:hover:bg-white/[0.12] text-slate-700 dark:text-zinc-200 font-semibold text-xs transition cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Sections</span>
                  </button>

                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white leading-tight">
                      {navCards.find((c) => c.id === activeSection)?.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 whitespace-normal break-words">
                      {navCards.find((c) => c.id === activeSection)?.subtitle}
                    </p>
                  </div>
                </div>

                {/* Render Selected Section */}
                {activeVertical === 'wedding_os' ? (
                  <>
                    {activeSection === 'roles' && (
                      <div data-settings-anchor="roles-permissions">
                        <WeddingTeamAccessSettingsSection />
                      </div>
                    )}
                    {activeSection === 'clinic' && <WeddingAgencyIdentitySettingsSection />}
                    {(activeSection === 'integrations' ||
                      activeSection === 'ai_receptionist' ||
                      activeSection === 'ai_keys') && <WeddingWabaComplianceSettingsSection />}
                    {activeSection === 'wedding_catalogs' && <WeddingCatalogsSettingsSection />}
                    {(activeSection === 'billing' || activeSection === 'payments_gst') && (
                      <WeddingBillingCreditsSettingsSection />
                    )}
                    {activeSection === 'operating_hours' && (
                      <WeddingGovernanceDefaultsSettingsSection />
                    )}
                    {activeSection === 'security' && <SectionSecurityPrivacy tenant={tenant} />}
                    {activeSection === 'help_support' && <SupportContactSection />}
                  </>
                ) : (
                  <>
                    {activeSection === 'roles' && (
                      <div data-settings-anchor="roles-permissions">
                        <SectionRolesPermissions />
                      </div>
                    )}
                    {activeSection === 'clinic' && <SectionClinicOrganisation tenant={tenant} />}
                    {activeSection === 'integrations' && <SectionIntegrations tenant={tenant} />}
                    {activeSection === 'billing' && <SectionBillingSubscription tenant={tenant} />}
                    {activeSection === 'security' && <SectionSecurityPrivacy tenant={tenant} />}
                    {activeSection === 'ai_receptionist' && (
                      <SectionAIReceptionist
                        tenant={tenant}
                        onOpenAiKeys={() => handleSelectSection('ai_keys')}
                      />
                    )}
                    {activeSection === 'ai_keys' && (
                      <AiAgentsSettingsSection tenant={tenant} userRole={effectiveUserRole} />
                    )}
                    {activeSection === 'payments_gst' && <SectionPaymentsGst tenant={tenant} />}
                    {activeSection === 'operating_hours' && <SectionOperatingHours tenant={tenant} />}
                    {activeSection === 'payroll_commissions' && (
                      <SectionSalonPayrollCommissions tenant={tenant} />
                    )}
                    {activeSection === 'loyalty_inventory' && (
                      <SectionSalonLoyaltyInventory tenant={tenant} />
                    )}
                    {activeSection === 'help_support' && <SupportContactSection />}
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── CALM MODAL FOOTER ── */}
        <div className="px-5 py-2.5 border-t border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-between gap-3 shrink-0">
          <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 font-medium truncate">
            {activeVertical === 'wedding_os' ? 'Active Agency: ' : 'Active Location: '}
            <span className="font-semibold text-slate-800 dark:text-zinc-200">
              {activeVertical === 'wedding_os'
                ? weddingAgencyName
                : currentBranch?.name || terminology.orgEntityNameDefault}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-xl bg-slate-900/8 hover:bg-slate-900/14 dark:bg-white/10 dark:hover:bg-white/16 text-slate-800 dark:text-zinc-100 font-semibold text-xs transition cursor-pointer shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </>
  );
};

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  tenant,
  isDarkMode,
  initialSection = null,
  initialAnchorId = null,
  initialSearchFocus = false
}) => {
  if (initialSection === 'profile') {
    return (
      <PersonalProfileModal
        isOpen={isOpen}
        onClose={onClose}
        tenant={tenant}
        isDarkMode={isDarkMode}
      />
    );
  }

  return (
    <SettingsModal
      isOpen={isOpen}
      onClose={onClose}
      tenant={tenant}
      isDarkMode={isDarkMode}
      initialSection={initialSection as SettingsSectionId | null}
      initialAnchorId={initialAnchorId}
      initialSearchFocus={initialSearchFocus}
    />
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// 1. SECTION: PERSONAL PROFILE (Section 6)
// Administrative identity, dynamic initials, photo upload, gradient presets, multi-admin
// ─────────────────────────────────────────────────────────────────────────────
function SectionPersonalProfile({
  tenant,
  currentBranch,
  onEditChange
}: {
  tenant: Tenant | null;
  currentBranch: DentalBranch | null;
  onEditChange?: (dirty?: boolean) => void;
}) {
  const { activeVertical, selectedBranchId, staff, setDoctorDutyStatus, terminology, authUserProfile } = useBranch();
  const [isEditing, setIsEditing] = useState(false);
  const [fullName, setFullName] = useState(() => authUserProfile?.name || 'Workspace Owner');
  const [displayName, setDisplayName] = useState(() => (authUserProfile?.name ? authUserProfile.name.split(' ')[0] : 'Owner'));
  const [primaryEmail, setPrimaryEmail] = useState(() => authUserProfile?.email || '');
  const [alternateEmail, setAlternateEmail] = useState('');
  const [primaryMobile, setPrimaryMobile] = useState('');
  const [alternateMobile, setAlternateMobile] = useState('');
  const [selectedBadge, setSelectedBadge] = useState('LEAD');
  const [selectedGradientIndex, setSelectedGradientIndex] = useState(0);
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);
  const [appearanceDirty, setAppearanceDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Gradient presets (without hardcoded initials - derived dynamically per Section 6B)
  const GRADIENT_PRESETS = [
    { name: 'Emerald Forest', bg: 'from-[#008069] to-[#005c4b]' },
    { name: 'Deep Ocean', bg: 'from-blue-600 to-indigo-800' },
    { name: 'Sunset Amber', bg: 'from-amber-500 to-rose-600' },
    { name: 'Cyber Violet', bg: 'from-purple-600 to-indigo-900' },
    { name: 'Royal Rose', bg: 'from-rose-600 to-pink-700' },
    { name: 'Slate Executive', bg: 'from-slate-700 to-slate-900' }
  ];

  const BADGE_OPTIONS = ['LEAD', 'CHIEF', 'MD', 'VIP', 'ADMIN', 'OPS', 'STAR', 'CORE'];

  // Hydrate saved profile overrides from /api/agents/me if present
  useEffect(() => {
    let active = true;
    apiClient<{
      user?: {
        name?: string;
        displayName?: string;
        email?: string;
        alternateEmail?: string;
        primaryMobile?: string;
        alternateMobile?: string;
        avatarUrl?: string;
        avatarBadge?: string;
        avatarGradientIndex?: number;
      };
    }>('/api/agents/me')
      .then((res) => {
        if (!active || !res?.user) return;
        const u = res.user;
        if (u.name?.trim()) setFullName(u.name.trim());
        if (u.displayName?.trim()) setDisplayName(u.displayName.trim());
        if (u.email?.trim()) setPrimaryEmail(u.email.trim());
        if (u.alternateEmail !== undefined && u.alternateEmail.trim()) setAlternateEmail(u.alternateEmail.trim());
        if (u.primaryMobile !== undefined && u.primaryMobile.trim()) setPrimaryMobile(u.primaryMobile.trim());
        if (u.alternateMobile !== undefined && u.alternateMobile.trim()) setAlternateMobile(u.alternateMobile.trim());
        if (u.avatarUrl) setUploadedPhotoUrl(u.avatarUrl);
        if (u.avatarBadge && BADGE_OPTIONS.includes(u.avatarBadge)) setSelectedBadge(u.avatarBadge);
        if (typeof u.avatarGradientIndex === 'number' && u.avatarGradientIndex >= 0 && u.avatarGradientIndex < GRADIENT_PRESETS.length) {
          setSelectedGradientIndex(u.avatarGradientIndex);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Dynamic Initials derived live from fullName (Section 6B)
  const liveInitials = useMemo(() => computeInitials(fullName), [fullName]);

  // Compress selected image into a lightweight Data URL so it persists cleanly via /api/agents/me
  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setSaveFeedback({ type: 'error', text: 'Profile photograph must be under 5 MB.' });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) return;
      const img = new Image();
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const minSide = Math.min(img.width, img.height);
          const sx = Math.max(0, (img.width - minSide) / 2);
          const sy = Math.max(0, (img.height - minSide) / 2);
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          setUploadedPhotoUrl(canvas.toDataURL('image/jpeg', 0.85));
        } else {
          setUploadedPhotoUrl(rawDataUrl);
        }
        setAppearanceDirty(true);
        onEditChange?.(true);
      };
      img.onerror = () => {
        setUploadedPhotoUrl(rawDataUrl);
        setAppearanceDirty(true);
        onEditChange?.(true);
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    setUploadedPhotoUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setAppearanceDirty(true);
    onEditChange?.(true);
  };

  // Real backend persistence to /api/agents/me
  const handleSaveProfile = async () => {
    if (!fullName.trim()) {
      setSaveFeedback({ type: 'error', text: 'Full legal name is required.' });
      return;
    }
    setIsSaving(true);
    setSaveFeedback(null);
    try {
      await apiClient('/api/agents/me', {
        method: 'PUT',
        body: JSON.stringify({
          name: fullName.trim(),
          displayName: displayName.trim() || fullName.trim(),
          primaryMobile: primaryMobile.trim(),
          alternateEmail: alternateEmail.trim(),
          alternateMobile: alternateMobile.trim(),
          avatarUrl: uploadedPhotoUrl || '',
          avatarBadge: selectedBadge,
          avatarGradientIndex: selectedGradientIndex
        })
      });
      setIsEditing(false);
      setAppearanceDirty(false);
      onEditChange?.(false);
      setSaveFeedback({ type: 'success', text: 'Profile identity updated and persisted.' });
      setTimeout(() => setSaveFeedback(null), 3500);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not save profile settings.';
      setSaveFeedback({ type: 'error', text: msg });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {saveFeedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 animate-in fade-in ${
            saveFeedback.type === 'success'
              ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20'
              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/20'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{saveFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveFeedback(null)}
            data-tahoe-tooltip="Dismiss"
            aria-label="Dismiss message"
            className="p-1 rounded-lg opacity-75 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Admin Identity Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/70 dark:border-white/[0.08]">
          <div className="flex items-center gap-3.5">
            {/* Dynamic Avatar with Uploaded Photo or Dynamic Initials on Selected Gradient */}
            <div className="relative">
              {uploadedPhotoUrl ? (
                <img
                  src={uploadedPhotoUrl}
                  alt={fullName}
                  className="w-14 h-14 rounded-2xl object-cover border border-slate-200/80 dark:border-white/15"
                />
              ) : (
                <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${GRADIENT_PRESETS[selectedGradientIndex].bg} text-white font-bold text-xl flex items-center justify-center select-none`}>
                  {liveInitials}
                </div>
              )}
              <span className="absolute -bottom-1 -right-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-900 text-white border border-white dark:border-zinc-800">
                {selectedBadge}
              </span>
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-semibold text-base text-slate-900 dark:text-white">{fullName}</h4>
                <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Root Owner
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                Display Name: <span className="font-semibold text-slate-700 dark:text-zinc-300">{displayName}</span> · ID: <span className="font-mono text-slate-600 dark:text-zinc-400">USR-ADMIN-001</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsEditing((prev) => !prev)}
            className="flex items-center gap-1.5 h-8 px-3 rounded-xl border border-slate-200/85 dark:border-white/[0.12] hover:border-slate-300 dark:hover:border-white/25 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
            <span>{isEditing ? 'Cancel Edit' : 'Edit Profile'}</span>
          </button>
        </div>

        {/* Form Fields: Read or Edit */}
        {isEditing ? (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Full Legal Name (Derives Initials Automatically)
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    onEditChange?.(true);
                  }}
                  className={SETTINGS_FIELD_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    onEditChange?.(true);
                  }}
                  className={SETTINGS_FIELD_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Primary Email (Login)
                </label>
                <input
                  type="email"
                  value={primaryEmail}
                  disabled
                  data-tahoe-tooltip="Contact support to verify a login email change"
                  className={`${SETTINGS_FIELD_CLASS} opacity-65 cursor-not-allowed`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Alternate Contact Email
                </label>
                <input
                  type="email"
                  value={alternateEmail}
                  onChange={(e) => {
                    setAlternateEmail(e.target.value);
                    onEditChange?.(true);
                  }}
                  className={SETTINGS_FIELD_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Primary Mobile (Verified)
                </label>
                <input
                  type="tel"
                  value={primaryMobile}
                  onChange={(e) => {
                    setPrimaryMobile(e.target.value);
                    onEditChange?.(true);
                  }}
                  className={`${SETTINGS_FIELD_CLASS} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Alternate Emergency Mobile
                </label>
                <input
                  type="tel"
                  value={alternateMobile}
                  onChange={(e) => {
                    setAlternateMobile(e.target.value);
                    onEditChange?.(true);
                  }}
                  className={`${SETTINGS_FIELD_CLASS} tabular-nums`}
                />
              </div>
            </div>

            <div className="pt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  if (!appearanceDirty) onEditChange?.(false);
                }}
                className="h-8 px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-900/6 dark:hover:bg-white/10 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveProfile()}
                disabled={isSaving}
                className="flex items-center gap-1.5 h-8 px-4 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-xs transition cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Saving' : 'Save Changes'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">Primary Contact (Verified)</span>
              <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-zinc-200">
                <span className="truncate">{primaryEmail}</span>
                <BadgeCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              </div>
              <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
                <span>{primaryMobile}</span>
                <BadgeCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">Alternate Contact</span>
              <div className="font-semibold text-slate-800 dark:text-zinc-200 truncate">{alternateEmail}</div>
              <div className="font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">{alternateMobile}</div>
            </div>
          </div>
        )}
      </div>

      {activeVertical === 'dental' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3">
          <div>
            <h5 className="font-semibold text-sm text-slate-900 dark:text-white">
              Active Doctors on Duty
            </h5>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Mark working doctors as active so nurses and front-desk staff can select them in the workspace header
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {getBranchDoctors(staff, selectedBranchId)
              .map((doc) => {
                const active = isDoctorDutyActive(doc);
                const docId = doc.staffId || doc.id;
                return (
                  <button
                    key={docId}
                    type="button"
                    onClick={() => void setDoctorDutyStatus(docId, active ? 'offline' : 'inclinic')}
                    className={`p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-[#121216] border-teal-500/45 text-slate-900 dark:text-white'
                        : 'bg-white/60 dark:bg-[#121216]/60 border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{doc.name}</div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                        {doc.designation || doc.roleName}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        active ? 'text-[#008069] dark:text-emerald-400' : 'text-slate-400 dark:text-zinc-500'
                      }`}
                    >
                      {active ? terminology.presenceInOfficeLabel : 'Off Duty'}
                    </span>
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* Profile Appearance Customizer (Section 6B: Photo Upload + Gradient Presets + Badge) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h5 className="font-semibold text-sm text-slate-900 dark:text-white">
              Profile Appearance Customisation
            </h5>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Upload a profile photograph, select an avatar style, or choose a role badge
            </p>
          </div>
          {appearanceDirty && !isEditing && (
            <button
              type="button"
              onClick={() => void handleSaveProfile()}
              disabled={isSaving}
              className="flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-xs transition cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving' : 'Save Appearance'}</span>
            </button>
          )}
        </div>

        {/* Photo Upload & Preview Workflow */}
        <div className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
              Profile Photograph (Crop & Preview)
            </span>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handlePhotoSelect}
              accept="image/*"
              className="hidden"
            />
          </div>

          <div className="flex items-center gap-3">
            {uploadedPhotoUrl ? (
              <div className="relative">
                <img
                  src={uploadedPhotoUrl}
                  alt="Avatar Preview"
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-[#0f766e]"
                />
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  data-tahoe-tooltip="Remove photo"
                  aria-label="Remove photo"
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center text-xs hover:bg-rose-700 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${GRADIENT_PRESETS[selectedGradientIndex].bg} text-white font-bold text-xl flex items-center justify-center select-none`}>
                {liveInitials}
              </div>
            )}

            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 h-8 px-3 rounded-xl bg-white dark:bg-white/[0.08] border border-slate-200/85 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 font-semibold hover:border-slate-300 dark:hover:border-white/25 transition cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
                  <span>{uploadedPhotoUrl ? 'Replace Photo' : 'Upload Photograph'}</span>
                </button>
                {uploadedPhotoUrl && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="h-8 px-2.5 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-semibold transition cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Supports JPG, PNG or WEBP (Max 5MB). Falls back cleanly to initials ({liveInitials}).
              </p>
            </div>
          </div>
        </div>

        {/* Gradient Presets (Independent of initials - derived dynamically from name) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-zinc-400">
            <span>Avatar Style Presets</span>
            <span className="font-mono text-[#0f766e] dark:text-teal-400">{GRADIENT_PRESETS[selectedGradientIndex].name}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {GRADIENT_PRESETS.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setSelectedGradientIndex(idx);
                  setAppearanceDirty(true);
                  onEditChange?.(true);
                }}
                data-tahoe-tooltip={preset.name}
                aria-label={preset.name}
                className={`w-10 h-10 rounded-xl bg-gradient-to-br ${preset.bg} text-white font-bold text-xs flex items-center justify-center transition cursor-pointer ${
                  selectedGradientIndex === idx ? 'ring-2 ring-[#0f766e] ring-offset-2 dark:ring-offset-[#14161c]' : 'opacity-80 hover:opacity-100'
                }`}
              >
                {liveInitials}
              </button>
            ))}
          </div>
        </div>

        {/* Executive Status Badges */}
        <div className="space-y-2 pt-1">
          <div className="text-xs font-semibold text-slate-600 dark:text-zinc-400">Executive Status Badge</div>
          <div className="flex flex-wrap gap-2">
            {BADGE_OPTIONS.map((badge) => (
              <button
                key={badge}
                type="button"
                onClick={() => {
                  setSelectedBadge(badge);
                  setAppearanceDirty(true);
                  onEditChange?.(true);
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold transition cursor-pointer border ${
                  selectedBadge === badge
                    ? 'border-[#0f766e] bg-[#0f766e]/10 text-[#0f766e] dark:text-teal-300 dark:border-teal-500/60'
                    : 'bg-slate-900/5 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300 border-transparent hover:bg-slate-900/8 dark:hover:bg-white/[0.1]'
                }`}
              >
                {badge}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Multiple Super Admins Overview (Section 7 - non-production preview only) */}
      {process.env.NODE_ENV !== 'production' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h5 className="font-semibold text-sm text-slate-900 dark:text-white">
                Organisation Super Admins (Concurrent Multi-Admin)
              </h5>
            </div>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              Independent Sessions
            </span>
          </div>

          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Multiple Super Admins can operate simultaneously. All updates, billing actions, and branch configurations are individually attributed with concurrency protection.
          </p>

          <div className="space-y-2 text-xs">
            {[
              {
                name: fullName || authUserProfile?.name || 'Workspace Owner',
                email: primaryEmail || authUserProfile?.email || tenant?.slug || 'owner@workspace',
                title: `${terminology.leadStaffDesignation} (Primary Owner)`,
                isSelf: true
              }
            ].map((admin, idx) => (
              <div key={idx} className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/[0.08] flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                    <span>{admin.name}</span>
                    {admin.isSelf && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                        You
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">{admin.email} · {admin.title}</div>
                </div>
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">Active Super Admin</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. SECTION: CLINIC & ORGANISATION (Section 9: Multi-Step Branch Creation)
// 7-step wizard (Identity, Legal/Tax, Address, Contact, Operations, Docs, Review) + CRUD
// ─────────────────────────────────────────────────────────────────────────────
function SectionClinicOrganisation({ tenant }: { tenant: Tenant | null }) {
  const {
    branches,
    currentBranch,
    isMultiBranch,
    branchLimit,
    createBranch,
    updateBranch,
    deleteBranch,
    openUpgradeModal,
    demoPlan,
    terminology,
  } = useBranch();

  // Wizard state: null (list view) or step number 1 to 7
  const [wizardStep, setWizardStep] = useState<number | null>(null);
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [isSubmittingBranch, setIsSubmittingBranch] = useState(false);
  const [wizardError, setWizardError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [branchToDeactivate, setBranchToDeactivate] = useState<{
    id: string;
    name: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [isDeactivatingBranch, setIsDeactivatingBranch] = useState(false);
  const docFileInputRef = useRef<HTMLInputElement>(null);

  // 7-Step Branch Form State
  // Step 1: Identity
  const [formName, setFormName] = useState('');
  const [formDisplayName, setFormDisplayName] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formType, setFormType] = useState<'Flagship' | 'Satellite' | 'Specialist' | 'Express'>('Satellite');

  // Step 2: Legal & Tax
  const [formLegalName, setFormLegalName] = useState(terminology.orgEntityNameDefault);
  const [formGstin, setFormGstin] = useState('');
  const [formPan, setFormPan] = useState('');
  const [formClinicRegNo, setFormClinicRegNo] = useState('');
  const [formStateLicence, setFormStateLicence] = useState('');
  const [formTaxState, setFormTaxState] = useState('Kerala');

  // Step 3: Address
  const [formAddress1, setFormAddress1] = useState('');
  const [formAddress2, setFormAddress2] = useState('');
  const [formCity, setFormCity] = useState('');
  const [formState, setFormState] = useState('Kerala');
  const [formPincode, setFormPincode] = useState('');
  const [formCountry, setFormCountry] = useState('India');

  // Step 4: Contact
  const [formPhone, setFormPhone] = useState('');
  const [formAltPhone, setFormAltPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formEmergencyContact, setFormEmergencyContact] = useState('');

  // Step 5: Operations
  const [formManager, setFormManager] = useState('');
  const [formUnits, setFormUnits] = useState(3);
  const [formWorkingHours, setFormWorkingHours] = useState('Mon-Sat: 09:00 AM - 08:00 PM');
  const [formWeeklyHolidays, setFormWeeklyHolidays] = useState('Sunday');

  // Step 6: Documents
  const [uploadedDocs, setUploadedDocs] = useState<
    Array<{ name: string; type: string; mimeType?: string; sizeBytes?: number; dataUrl?: string }>
  >([]);

  const resetWizardForm = () => {
    setEditingBranchId(null);
    setWizardError(null);
    setFormName('');
    setFormDisplayName('');
    setFormCode('');
    setFormType('Satellite');
    setFormLegalName(terminology.orgEntityNameDefault);
    setFormGstin('');
    setFormPan('');
    setFormClinicRegNo('');
    setFormStateLicence('');
    setFormTaxState('Kerala');
    setFormAddress1('');
    setFormAddress2('');
    setFormCity('');
    setFormState('Kerala');
    setFormPincode('');
    setFormCountry('India');
    setFormPhone('');
    setFormAltPhone('');
    setFormEmail('');
    setFormEmergencyContact('');
    setFormManager('');
    setFormUnits(3);
    setFormWorkingHours('Mon-Sat: 09:00 AM - 08:00 PM');
    setFormWeeklyHolidays('Sunday');
    setUploadedDocs([]);
  };

  // Open Wizard (Add Mode)
  const handleStartAddBranch = () => {
    if (demoPlan === 'BASIC' || !isMultiBranch || branches.length >= branchLimit) {
      openUpgradeModal();
      return;
    }
    resetWizardForm();
    setFormCode(`BR-${branches.length + 1}`);
    setWizardStep(1);
  };

  // Open Wizard (Edit Mode)
  const handleStartEditBranch = (branch: DentalBranch) => {
    const id = branch.id || branch.branchId || '';
    if (!id) return;
    setEditingBranchId(id);
    setWizardError(null);
    setFormName(branch.name || '');
    setFormDisplayName(branch.name || '');
    setFormCode(branch.code || '');
    setFormType((branch.type as 'Flagship' | 'Satellite' | 'Specialist' | 'Express') || 'Satellite');
    setFormLegalName(branch.legalEntityName || branch.name || terminology.orgEntityNameDefault);
    setFormGstin(branch.gstin || '');
    setFormPan(branch.pan || '');
    setFormClinicRegNo(branch.clinicRegNumber || '');
    setFormStateLicence(branch.stateLicenceNumber || '');
    setFormTaxState(branch.taxState || branch.state || 'Kerala');
    setFormAddress1(branch.address || '');
    setFormAddress2(branch.addressLine2 || '');
    setFormCity(branch.city || '');
    setFormState(branch.state || 'Kerala');
    setFormPincode(branch.pincode || '');
    setFormCountry(branch.country || 'India');
    setFormPhone(branch.phone || '');
    setFormAltPhone(branch.alternatePhone || '');
    setFormEmail(branch.email || '');
    setFormEmergencyContact(branch.emergencyContact || '');
    setFormManager(branch.branchManager || '');
    setFormUnits(Number(branch.unitsCount || branch.chairsCount || (branch as DentalBranch & { stationsCount?: number }).stationsCount || 3));
    setFormWorkingHours(branch.workingHours || 'Mon-Sat: 09:00 AM - 08:00 PM');
    setFormWeeklyHolidays(branch.weeklyHolidays || 'Sunday');
    const existingDocs = Array.isArray((branch as DentalBranch & { complianceDocs?: Array<{ name: string; type: string; mimeType?: string; sizeBytes?: number; dataUrl?: string }> }).complianceDocs)
      ? (branch as DentalBranch & { complianceDocs: Array<{ name: string; type: string; mimeType?: string; sizeBytes?: number; dataUrl?: string }> }).complianceDocs
      : [];
    setUploadedDocs(existingDocs);
    setWizardStep(1);
  };

  const handleUploadComplianceDoc = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setWizardError(`"${file.name}" exceeds the 5 MB limit for branch compliance files.`);
      e.target.value = '';
      return;
    }
    const ext = file.name.split('.').pop()?.toUpperCase() || 'FILE';
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      setUploadedDocs((prev) => [
        ...prev,
        {
          name: file.name,
          type: ext,
          mimeType: file.type || undefined,
          sizeBytes: file.size,
          ...(dataUrl ? { dataUrl } : {})
        }
      ]);
      setWizardError(null);
    };
    reader.onerror = () => {
      setWizardError(`Could not read "${file.name}". Please retry with a valid PDF or image.`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Submit complete branch (Create or Edit)
  const handleFinalSubmitBranch = async () => {
    if (isSubmittingBranch) return;
    setWizardError(null);

    if (!formName.trim()) {
      setWizardError('Registered branch name is required.');
      setWizardStep(1);
      return;
    }
    if (!formAddress1.trim()) {
      setWizardError('Branch street address is required.');
      setWizardStep(3);
      return;
    }

    const fullAddress = formAddress2.trim()
      ? `${formAddress1.trim()}, ${formAddress2.trim()}`
      : formAddress1.trim();

    const payload: Partial<DentalBranch> = {
      name: formName.trim(),
      code: formCode.trim() || `BR-${branches.length + 1}`,
      type: formType,
      address: fullAddress,
      addressLine2: formAddress2.trim() || undefined,
      city: formCity.trim() || 'Calicut',
      state: formState.trim() || 'Kerala',
      pincode: formPincode.trim(),
      country: formCountry.trim() || 'India',
      phone: formPhone.trim(),
      alternatePhone: formAltPhone.trim(),
      email: formEmail.trim(),
      branchManager: formManager.trim() || terminology.leadStaffDesignation,
      chairsCount: Math.max(1, Number(formUnits) || 1),
      stationsCount: Math.max(1, Number(formUnits) || 1),
      unitsCount: Math.max(1, Number(formUnits) || 1),
      workingHours: formWorkingHours.trim() || 'Mon-Sat: 09:00 AM - 08:00 PM',
      weeklyHolidays: formWeeklyHolidays.trim() || 'Sunday',
      emergencyContact: formEmergencyContact.trim(),
      legalEntityName: formLegalName.trim(),
      gstin: formGstin.trim().toUpperCase(),
      pan: formPan.trim().toUpperCase(),
      clinicRegNumber: formClinicRegNo.trim(),
      stateLicenceNumber: formStateLicence.trim(),
      taxState: formTaxState.trim() || formState.trim() || 'Kerala',
      ...(uploadedDocs.length > 0 ? { complianceDocs: uploadedDocs } : {})
    } as Partial<DentalBranch>;

    setIsSubmittingBranch(true);
    try {
      const res = editingBranchId
        ? await updateBranch(editingBranchId, payload)
        : await createBranch(payload);

      if (res.success) {
        const savedName = formName.trim();
        const wasEditing = Boolean(editingBranchId);
        setWizardStep(null);
        resetWizardForm();
        setFeedback({
          type: 'success',
          text: wasEditing
            ? `Branch "${savedName}" updated successfully.`
            : `Branch "${savedName}" created and activated successfully.`
        });
        setTimeout(() => setFeedback(null), 4000);
      } else {
        setWizardError(res.error || 'Could not save branch details.');
      }
    } catch (err: unknown) {
      setWizardError(err instanceof Error ? err.message : 'Could not save branch details.');
    } finally {
      setIsSubmittingBranch(false);
    }
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 animate-in fade-in ${
            feedback.type === 'success'
              ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20'
              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/20'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            data-tahoe-tooltip="Dismiss"
            aria-label="Dismiss notice"
            className="p-1 rounded-lg opacity-75 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ── 7-STEP BRANCH CREATION / EDIT WIZARD ── */}
      {wizardStep !== null ? (
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4">
          {/* Step Progress Tracker */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-200/70 dark:border-white/[0.08]">
            <div>
              <span className="text-[11px] font-semibold text-[#0f766e] dark:text-teal-400">
                Step {wizardStep} of 7 · {
                  wizardStep === 1 ? 'Branch Identity' :
                  wizardStep === 2 ? 'Legal & Tax Details' :
                  wizardStep === 3 ? 'Branch Address' :
                  wizardStep === 4 ? 'Contact Information' :
                  wizardStep === 5 ? 'Operations & Staff' :
                  wizardStep === 6 ? 'Compliance Documents' : 'Review & Save'
                }
              </span>
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white mt-0.5">
                {editingBranchId
                  ? `Edit ${formName || terminology.orgLabel} Location`
                  : `New ${terminology.orgLabel} Location Setup`}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => {
                setWizardStep(null);
                resetWizardForm();
              }}
              className="h-8 px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-900/6 dark:hover:bg-white/10 transition cursor-pointer"
            >
              Cancel
            </button>
          </div>

          {wizardError && (
            <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-between gap-2">
              <span>{wizardError}</span>
              <button
                type="button"
                onClick={() => setWizardError(null)}
                className="p-1 rounded-lg opacity-75 hover:opacity-100 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Step 1: Branch Identity */}
          {wizardStep === 1 && (
            <div className="space-y-3 text-xs animate-in fade-in">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Registered Branch Name</label>
                  <input
                    type="text"
                    required
                    placeholder={`e.g. ${terminology.orgEntityNameDefault}`}
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className={SETTINGS_FIELD_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Short Label</label>
                  <input
                    type="text"
                    placeholder="Short branch display label"
                    value={formDisplayName}
                    onChange={(e) => setFormDisplayName(e.target.value)}
                    className={SETTINGS_FIELD_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Branch Code</label>
                  <input
                    type="text"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    className={`${SETTINGS_FIELD_CLASS} font-mono text-[#0f766e] dark:text-teal-400`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Branch Type</label>
                  <SalonSelect
                    aria-label="Branch Type"
                    value={formType}
                    onValueChange={(val) => setFormType(val as 'Flagship' | 'Satellite' | 'Specialist' | 'Express')}
                    className={SETTINGS_FIELD_CLASS}
                  >
                    <option value="Satellite">Satellite Location</option>
                    <option value="Flagship">Flagship Location</option>
                    <option value="Specialist">Specialist Centre</option>
                    <option value="Express">Express Studio</option>
                  </SalonSelect>
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Legal & Tax Details (Section 9B) */}
          {wizardStep === 2 && (
            <div className="space-y-3 text-xs animate-in fade-in">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Legal Entity Name</label>
                  <input
                    type="text"
                    value={formLegalName}
                    onChange={(e) => setFormLegalName(e.target.value)}
                    className={SETTINGS_FIELD_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">GSTIN</label>
                  <input
                    type="text"
                    placeholder="32AABCA1234F1Z5"
                    value={formGstin}
                    onChange={(e) => setFormGstin(e.target.value.toUpperCase())}
                    className={`${SETTINGS_FIELD_CLASS} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Entity PAN</label>
                  <input
                    type="text"
                    placeholder="AABCA1234F"
                    value={formPan}
                    onChange={(e) => setFormPan(e.target.value.toUpperCase())}
                    className={`${SETTINGS_FIELD_CLASS} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">{terminology.licenseLabel}</label>
                  <input
                    type="text"
                    placeholder={terminology.licensePlaceholder}
                    value={formClinicRegNo}
                    onChange={(e) => setFormClinicRegNo(e.target.value)}
                    className={`${SETTINGS_FIELD_CLASS} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">State Licence Number</label>
                  <input
                    type="text"
                    placeholder="State permit / trade licence"
                    value={formStateLicence}
                    onChange={(e) => setFormStateLicence(e.target.value)}
                    className={SETTINGS_FIELD_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Tax Jurisdiction State</label>
                  <input
                    type="text"
                    value={formTaxState}
                    onChange={(e) => setFormTaxState(e.target.value)}
                    className={SETTINGS_FIELD_CLASS}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Branch Address */}
          {wizardStep === 3 && (
            <div className="space-y-3 text-xs animate-in fade-in">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Address Line 1</label>
                  <input
                    type="text"
                    required
                    placeholder="Street name, landmark, building number"
                    value={formAddress1}
                    onChange={(e) => setFormAddress1(e.target.value)}
                    className={SETTINGS_FIELD_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Address Line 2 (Optional)</label>
                  <input
                    type="text"
                    placeholder="Floor, wing, complex"
                    value={formAddress2}
                    onChange={(e) => setFormAddress2(e.target.value)}
                    className={SETTINGS_FIELD_CLASS}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">City</label>
                  <input
                    type="text"
                    placeholder="City"
                    value={formCity}
                    onChange={(e) => setFormCity(e.target.value)}
                    className={SETTINGS_FIELD_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">State</label>
                  <input
                    type="text"
                    value={formState}
                    onChange={(e) => setFormState(e.target.value)}
                    className={SETTINGS_FIELD_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">PIN Code</label>
                  <input
                    type="text"
                    placeholder="673001"
                    value={formPincode}
                    onChange={(e) => setFormPincode(e.target.value)}
                    className={`${SETTINGS_FIELD_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Country</label>
                  <input
                    type="text"
                    value={formCountry}
                    onChange={(e) => setFormCountry(e.target.value)}
                    className={SETTINGS_FIELD_CLASS}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 4: Contact Information */}
          {wizardStep === 4 && (
            <div className="space-y-3 text-xs animate-in fade-in">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Official Branch Phone</label>
                  <input
                    type="tel"
                    placeholder="+91 98765 00000"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    className={`${SETTINGS_FIELD_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Alternate Phone</label>
                  <input
                    type="tel"
                    placeholder="+91 98765 00001"
                    value={formAltPhone}
                    onChange={(e) => setFormAltPhone(e.target.value)}
                    className={`${SETTINGS_FIELD_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Branch Email</label>
                  <input
                    type="email"
                    placeholder="desk@business.in"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    className={SETTINGS_FIELD_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Emergency Escalation Contact</label>
                  <input
                    type="tel"
                    placeholder="+91 98765 99999"
                    value={formEmergencyContact}
                    onChange={(e) => setFormEmergencyContact(e.target.value)}
                    className={`${SETTINGS_FIELD_CLASS} tabular-nums`}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 5: Operations */}
          {wizardStep === 5 && (
            <div className="space-y-3 text-xs animate-in fade-in">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Branch Manager</label>
                  <input
                    type="text"
                    placeholder={terminology.leadStaffDesignation}
                    value={formManager}
                    onChange={(e) => setFormManager(e.target.value)}
                    className={SETTINGS_FIELD_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">{terminology.unitLabelPlural}</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={formUnits}
                    onChange={(e) => setFormUnits(Math.max(1, Number(e.target.value) || 1))}
                    className={`${SETTINGS_FIELD_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Operating Hours</label>
                  <input
                    type="text"
                    value={formWorkingHours}
                    onChange={(e) => setFormWorkingHours(e.target.value)}
                    className={SETTINGS_FIELD_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">Weekly Holidays</label>
                  <input
                    type="text"
                    value={formWeeklyHolidays}
                    onChange={(e) => setFormWeeklyHolidays(e.target.value)}
                    className={SETTINGS_FIELD_CLASS}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 6: Documents */}
          {wizardStep === 6 && (
            <div className="space-y-3 text-xs animate-in fade-in">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Compliance documents (PDF/JPG/PNG) attached to this {terminology.orgLabel.toLowerCase()} registration
                </p>
                <input
                  ref={docFileInputRef}
                  type="file"
                  accept=".pdf,image/*"
                  onChange={handleUploadComplianceDoc}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => docFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-slate-900/6 dark:bg-white/[0.08] hover:bg-slate-900/10 dark:hover:bg-white/[0.12] text-slate-800 dark:text-zinc-100 text-xs font-semibold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
                  <span>Attach Document</span>
                </button>
              </div>
              <div className="space-y-2">
                {uploadedDocs.length === 0 ? (
                  <div className="p-3 rounded-xl border border-dashed border-slate-200 dark:border-white/[0.10] text-center text-[11px] text-slate-500 dark:text-zinc-400">
                    No compliance documents attached yet. Use &ldquo;Attach Document&rdquo; to upload registration or GST certificates (PDF / image, max 5 MB).
                  </div>
                ) : (
                  uploadedDocs.map((doc, idx) => (
                    <div
                      key={`${doc.name}-${idx}`}
                      className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileCheck className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
                        <span className="font-semibold text-slate-800 dark:text-zinc-200 truncate">{doc.name}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-500/10 dark:text-emerald-300 px-2 py-0.5 rounded-md">
                          {doc.type}{doc.dataUrl ? ' · Uploaded' : ' · Ready'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setUploadedDocs((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label={`Remove ${doc.name}`}
                          data-tahoe-tooltip="Remove document"
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Step 7: Review & Save */}
          {wizardStep === 7 && (
            <div className="space-y-3 text-xs animate-in fade-in">
              <div className="p-3.5 rounded-2xl bg-emerald-500/8 dark:bg-emerald-500/10 border border-emerald-500/20 space-y-2">
                <div className="font-semibold text-sm text-[#0f766e] dark:text-teal-300">
                  {editingBranchId ? `Review Updates for ${formName}` : `Review New ${terminology.orgLabel} Branch`}
                </div>
                <div className="grid grid-cols-2 gap-2 text-slate-700 dark:text-zinc-300">
                  <div>Branch Name: <span className="font-semibold">{formName || '—'}</span></div>
                  <div>Code: <span className="font-mono font-semibold">{formCode || '—'}</span></div>
                  <div>{terminology.unitLabelPlural}: <span className="font-semibold tabular-nums">{formUnits} {terminology.unitLabelPlural}</span></div>
                  <div>Manager: <span className="font-semibold">{formManager || terminology.leadStaffDesignation}</span></div>
                  <div className="col-span-2">Address: <span className="font-semibold">{formAddress1 || '—'}{formCity ? `, ${formCity}` : ''}</span></div>
                </div>
              </div>
            </div>
          )}

          {/* Navigation Controls between Steps */}
          <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between">
            <button
              type="button"
              disabled={wizardStep === 1 || isSubmittingBranch}
              onClick={() => setWizardStep((prev) => Math.max(1, (prev || 1) - 1))}
              className="h-8 px-3.5 rounded-xl bg-slate-900/6 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 font-semibold text-xs disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>

            {wizardStep < 7 ? (
              <button
                type="button"
                onClick={() => setWizardStep((prev) => Math.min(7, (prev || 1) + 1))}
                className="h-8 px-4 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-xs transition cursor-pointer"
              >
                Continue to Step {wizardStep + 1}
              </button>
            ) : (
              <button
                type="button"
                disabled={isSubmittingBranch}
                onClick={() => void handleFinalSubmitBranch()}
                className="h-8 px-5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-xs transition cursor-pointer disabled:opacity-60"
              >
                {isSubmittingBranch
                  ? 'Saving'
                  : editingBranchId
                    ? 'Save Branch Changes'
                    : 'Save & Unlock Branch'}
              </button>
            )}
          </div>
        </div>
      ) : (
        /* ── BRANCH LIST & TOPOLOGY (CRUD View) ── */
        <div
          data-settings-anchor="clinic-branches"
          className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
        >
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-white/[0.08]">
            <div>
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                {terminology.orgLabel} Branch Topology & Roster ({branches.length} Locations)
              </h4>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Configured {terminology.orgLabel.toLowerCase()} branches, {terminology.unitLabelPlural.toLowerCase()}, and managers
              </p>
            </div>

            <button
              type="button"
              onClick={handleStartAddBranch}
              className="flex items-center gap-1.5 h-8 px-3 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-xs transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add {terminology.orgLabel} Branch</span>
            </button>
          </div>

          {/* Branch Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {branches.map((b) => (
              <div
                key={b.id || b.branchId}
                className="p-4 rounded-2xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] space-y-2.5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {b.name}
                      </span>
                      {b.isPrimary && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 shrink-0">
                          HQ
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 shrink-0">{b.code}</span>
                  </div>

                  <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-1 leading-snug">{b.address}</p>

                  <div className="pt-2 text-[11px] text-slate-600 dark:text-zinc-400 space-y-0.5 tabular-nums">
                    <div>Manager: <span className="font-semibold text-slate-800 dark:text-zinc-200">{b.branchManager || terminology.leadStaffDesignation}</span></div>
                    <div>{terminology.unitLabelPlural}: <span className="font-semibold text-slate-800 dark:text-zinc-200">{b.unitsCount || b.chairsCount || (b as DentalBranch & { stationsCount?: number }).stationsCount || 3} {terminology.unitLabelPlural}</span></div>
                    {b.gstin && <div>GSTIN: <span className="font-mono">{b.gstin}</span></div>}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between text-[11.5px]">
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Active Branch</span>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleStartEditBranch(b)}
                      className="inline-flex items-center gap-1 text-[#0f766e] dark:text-teal-400 hover:underline font-semibold cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>

                    {!b.isPrimary && (
                      <button
                        type="button"
                        onClick={(e) => {
                          setBranchToDeactivate({
                            id: b.id || b.branchId || '',
                            name: b.name,
                            anchorEl: e.currentTarget
                          });
                        }}
                        className="text-rose-600 dark:text-rose-400 hover:underline font-semibold cursor-pointer"
                      >
                        Deactivate
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <TahoeConfirmPopover
        open={Boolean(branchToDeactivate)}
        title="Deactivate Branch"
        description={`Deactivate branch "${branchToDeactivate?.name ?? ''}"?`}
        confirmLabel="Deactivate Branch"
        tone="danger"
        accentTheme="teal"
        isBusy={isDeactivatingBranch}
        anchorEl={branchToDeactivate?.anchorEl ?? null}
        onConfirm={async () => {
          if (!branchToDeactivate) return;
          setIsDeactivatingBranch(true);
          try {
            const res = await deleteBranch(branchToDeactivate.id);
            if (res.success) {
              setFeedback({ type: 'success', text: `Branch "${branchToDeactivate.name}" deactivated.` });
            } else {
              setFeedback({ type: 'error', text: res.error || 'Could not deactivate branch.' });
            }
            setBranchToDeactivate(null);
          } finally {
            setIsDeactivatingBranch(false);
          }
        }}
        onCancel={() => setBranchToDeactivate(null)}
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. SECTION: INTEGRATIONS & COMMUNICATION (Section 11: Preserved Intact)
// WhatsApp API identifiers, 24h smart cost interceptor, API registry, webhooks
// ─────────────────────────────────────────────────────────────────────────────
function SectionIntegrations({ tenant }: { tenant: Tenant | null }) {
  const { activeDemoSize, activeVertical } = useBranch();
  const [userRole, setUserRole] = useState<string>(() => getVerifiedUserRole());
  useEffect(() => {
    let active = true;
    const syncRole = () => {
      if (active) setUserRole(getVerifiedUserRole());
    };
    syncRole();
    void fetchVerifiedUserRole().then((resolved) => {
      if (active) setUserRole(resolved);
    });
    window.addEventListener('tharo:role_verified', syncRole);
    window.addEventListener('tharo:auth_changed', syncRole);
    return () => {
      active = false;
      window.removeEventListener('tharo:role_verified', syncRole);
      window.removeEventListener('tharo:auth_changed', syncRole);
    };
  }, []);
  const isWorkspaceAdmin = userRole === 'SUPER_ADMIN' || userRole === 'TENANT_ADMIN';
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [connectedChannels, setConnectedChannels] = useState<Array<{
    channelId: string;
    label: string;
    wabaId?: string;
    phoneNumberId?: string;
    displayPhoneNumber?: string;
    qualityRating?: string;
    messagingLimitTier?: string;
    isDefault?: boolean;
    dailyUniqueContacts24h?: number;
  }>>([]);
  const {
    data: settingsData,
    setData: setSettingsData,
    saving: savingSla,
    feedback: slaFeedback,
    saveSection: saveSlaSection,
    loading: loadingSla,
    saveSalonPolicyPatch,
  } = useTenantOperationalSettings(tenant);

  // Developer API Keys state
  const [apiKeys, setApiKeys] = useState<Array<{ _id: string; name: string; keyPrefix: string; scopes: string[]; lastUsedAt?: string; createdAt: string }>>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [newlyCreatedSecret, setNewlyCreatedSecret] = useState<string | null>(null);
  const [isCreatingKey, setIsCreatingKey] = useState(false);

  // Outbound Webhooks state
  const [webhooks, setWebhooks] = useState<Array<{
    _id: string;
    name: string;
    url: string;
    events: string[];
    enabled: boolean;
    lastStatusCode?: number;
    lastTriggeredAt?: string;
    lastError?: string;
    failureCount?: number;
  }>>([]);
  const [availableWebhookEvents, setAvailableWebhookEvents] = useState<string[]>([
    'message:new',
    'message:status_updated',
    'customer:sla_breached',
    'flow:submitted',
    'group:created',
    'group:message',
    'campaign:completed',
  ]);
  const [newHookName, setNewHookName] = useState('');
  const [newHookUrl, setNewHookUrl] = useState('');
  const [selectedHookEvents, setSelectedHookEvents] = useState<string[]>([
    'message:new',
    'customer:sla_breached',
    'flow:submitted',
  ]);
  const [isAddingHook, setIsAddingHook] = useState(false);
  const [webhookPingFeedback, setWebhookPingFeedback] = useState<Record<string, string>>({});

  // SLA Alerts live monitor state
  const [slaBreachedCount, setSlaBreachedCount] = useState<number>(0);
  const [slaBreachedCustomers, setSlaBreachedCustomers] = useState<Array<{ _id: string; name?: string; phone: string; chatQueue?: string; lastMessageReceivedAt?: string }>>([]);
  const [isScanningSla, setIsScanningSla] = useState(false);
  const [devError, setDevError] = useState<string | null>(null);

  const loadDeveloperHub = useCallback(async () => {
    if (!tenant?.id) return;
    try {
      const meRes = await apiClient<{ user?: { role?: string } }>('/api/agents/me').catch(() => ({ user: null }));
      const resolvedRole = meRes?.user?.role || userRole;
      if (meRes?.user?.role) {
        setUserRole(meRes.user.role);
      }
      const canLoadAdminHub = resolvedRole === 'SUPER_ADMIN' || resolvedRole === 'TENANT_ADMIN';
      const [channelsRes, keysRes, hooksRes, slaRes] = await Promise.all([
        apiClient<{ channels?: typeof connectedChannels }>('/api/channels').catch(() => ({ channels: [] })),
        canLoadAdminHub
          ? apiClient<{ keys?: typeof apiKeys }>(`/api/developer/keys?tenantId=${tenant.id}`).catch(() => ({ keys: [] }))
          : Promise.resolve({ keys: [] }),
        canLoadAdminHub
          ? apiClient<{ webhooks?: typeof webhooks; availableEvents?: string[] }>(`/api/developer/webhooks?tenantId=${tenant.id}`).catch(() => ({ webhooks: [], availableEvents: [] }))
          : Promise.resolve({ webhooks: [], availableEvents: [] }),
        canLoadAdminHub
          ? apiClient<{ breachedCount?: number; breachedCustomers?: typeof slaBreachedCustomers }>(`/api/developer/sla-alerts?tenantId=${tenant.id}`).catch(() => ({ breachedCount: 0, breachedCustomers: [] }))
          : Promise.resolve({ breachedCount: 0, breachedCustomers: [] }),
      ]);
      setConnectedChannels(Array.isArray(channelsRes?.channels) ? channelsRes.channels : []);
      setApiKeys(Array.isArray(keysRes?.keys) ? keysRes.keys : []);
      setWebhooks(Array.isArray(hooksRes?.webhooks) ? hooksRes.webhooks : []);
      if (Array.isArray(hooksRes?.availableEvents) && hooksRes.availableEvents.length > 0) {
        setAvailableWebhookEvents(hooksRes.availableEvents);
      }
      setSlaBreachedCount(Number(slaRes?.breachedCount || 0));
      setSlaBreachedCustomers(Array.isArray(slaRes?.breachedCustomers) ? slaRes.breachedCustomers : []);
    } catch {
      // Ignore background developer hub fetch errors
    }
  }, [tenant?.id, userRole]);

  useEffect(() => {
    loadDeveloperHub();
  }, [loadDeveloperHub]);

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !newKeyName.trim()) return;
    setIsCreatingKey(true);
    setDevError(null);
    try {
      const res = await apiClient<{ apiKey: string; keyRecord: Record<string, unknown> }>('/api/developer/keys', {
        method: 'POST',
        body: JSON.stringify({ tenantId: tenant.id, name: newKeyName.trim() }),
      });
      if (res?.apiKey) setNewlyCreatedSecret(res.apiKey);
      setNewKeyName('');
      await loadDeveloperHub();
    } catch (err: unknown) {
      setDevError(err instanceof Error ? err.message : 'Could not create API key');
    } finally {
      setIsCreatingKey(false);
    }
  };

  const handleRevokeApiKey = async (keyId: string) => {
    if (!tenant?.id) return;
    try {
      await apiClient(`/api/developer/keys/${keyId}?tenantId=${tenant.id}`, { method: 'DELETE' });
      await loadDeveloperHub();
    } catch (err: unknown) {
      setDevError(err instanceof Error ? err.message : 'Could not revoke API key');
    }
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !newHookName.trim() || !newHookUrl.trim()) return;
    setIsAddingHook(true);
    setDevError(null);
    try {
      await apiClient('/api/developer/webhooks', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          name: newHookName.trim(),
          url: newHookUrl.trim(),
          events: selectedHookEvents,
        }),
      });
      setNewHookName('');
      setNewHookUrl('');
      await loadDeveloperHub();
    } catch (err: unknown) {
      setDevError(err instanceof Error ? err.message : 'Could not register outbound webhook');
    } finally {
      setIsAddingHook(false);
    }
  };

  const handleToggleWebhook = async (hookId: string, nextEnabled: boolean) => {
    if (!tenant?.id) return;
    try {
      await apiClient(`/api/developer/webhooks/${hookId}?tenantId=${tenant.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      await loadDeveloperHub();
    } catch {}
  };

  const handleDeleteWebhook = async (hookId: string) => {
    if (!tenant?.id) return;
    try {
      await apiClient(`/api/developer/webhooks/${hookId}?tenantId=${tenant.id}`, { method: 'DELETE' });
      await loadDeveloperHub();
    } catch {}
  };

  const handleTestWebhook = async (hookId: string) => {
    if (!tenant?.id) return;
    setWebhookPingFeedback((prev) => ({ ...prev, [hookId]: 'Sending ping' }));
    try {
      const res = await apiClient<{ result?: { ok: boolean; statusCode?: number; durationMs: number; error?: string } }>(
        `/api/developer/webhooks/${hookId}/test?tenantId=${tenant.id}`,
        { method: 'POST' }
      );
      const r = res?.result;
      setWebhookPingFeedback((prev) => ({
        ...prev,
        [hookId]: r?.ok
          ? `200 OK · ${r.durationMs}ms`
          : `Failed (${r?.error || r?.statusCode || 'error'})`,
      }));
      await loadDeveloperHub();
    } catch (err: unknown) {
      setWebhookPingFeedback((prev) => ({
        ...prev,
        [hookId]: err instanceof Error ? err.message : 'Ping failed',
      }));
    }
  };

  const handleRunSlaScan = async () => {
    if (!tenant?.id) return;
    setIsScanningSla(true);
    try {
      await apiClient(`/api/developer/sla-alerts/scan?tenantId=${tenant.id}`, { method: 'POST' });
      await loadDeveloperHub();
    } finally {
      setIsScanningSla(false);
    }
  };

  const handleCopy = (val: string, key: string) => {
    navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const API_REGISTRY = [
    { name: 'API Health & Scope Check', method: 'GET', endpoint: '/api/v1/health', status: 'API Key', purpose: 'Verify API key validity, active tenant scope, and Kernel API version' },
    { name: 'Send WhatsApp Message / Template', method: 'POST', endpoint: '/api/v1/messages/send', status: 'API Key', purpose: 'Send 24h replies or Meta templates via X-API-Key' },
    { name: 'Send Native WhatsApp Flow', method: 'POST', endpoint: '/api/v1/flows/:id/send', status: 'API Key', purpose: 'Dispatch booking or intake Flow directly to a customer' },
    { name: 'List WhatsApp Flows', method: 'GET', endpoint: '/api/v1/flows', status: 'API Key', purpose: 'Query published WhatsApp Flows and submission counts' },
    { name: 'Customers CRM Upsert & Query', method: 'GET / POST', endpoint: '/api/v1/customers', status: 'API Key', purpose: 'Sync contacts, tags, and SLA breach queue' },
    { name: 'List Broadcast Campaigns', method: 'GET', endpoint: '/api/v1/campaigns', status: 'API Key', purpose: 'Fetch broadcast campaigns and live delivery telemetry counts' },
    { name: 'List WhatsApp Groups', method: 'GET', endpoint: '/api/v1/groups', status: 'API Key', purpose: 'Retrieve active WhatsApp groups, invite links, and participants' },
    { name: 'Group AI Summary Digest', method: 'GET', endpoint: '/api/v1/groups/:id/ai-summary', status: 'API Key', purpose: 'Fetch AI topic & action-item summary for any group' },
    { name: '1:1 Chat AI Summary Digest', method: 'GET', endpoint: '/api/v1/customers/:id/ai-summary', status: 'API Key', purpose: 'Fetch Pipo-credit-gated AI summary & next actions for a 1:1 thread' },
    { name: 'Organization Channel Profile', method: 'GET', endpoint: '/api/v1/organization/channel/profile', status: 'API Key', purpose: 'Fetch linked WABA channel profiles, quality ratings, and tier limits' }
  ];

  return (
    <div className="space-y-4">
      {isWorkspaceAdmin && (
        <>
          {/* Meta WhatsApp Production Identifiers Card */}
          <div
            data-settings-anchor="integrations-waba"
            className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3"
          >
        {(() => {
          const liveCh =
            connectedChannels.find((c) => c.isDefault && c.wabaId && !String(c.wabaId).startsWith('waba_mock')) ||
            connectedChannels.find((c) => c.wabaId && !String(c.wabaId).startsWith('waba_mock'));

          if (!liveCh) {
            return (
              <div className="space-y-2 py-2">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                      Meta Cloud API Production Identifiers
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      No WhatsApp Business Account (WABA) connected yet.
                    </p>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-500 dark:bg-white/[0.06] dark:text-zinc-400">
                    Not Connected
                  </span>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-dashed border-slate-200 dark:border-white/[0.1] text-xs text-slate-500 dark:text-zinc-400 text-center">
                  Connect a WhatsApp Cloud API or CoEx number from Team &amp; Routing or Connectors to populate live WABA identifiers.
                </div>
              </div>
            );
          }

          const wabaIdVal = liveCh.wabaId || '';
          const pnidVal = liveCh.phoneNumberId || '';
          const phoneVal = liveCh.displayPhoneNumber || 'Pending Display Number';
          const tierVal = liveCh.messagingLimitTier || 'UNVERIFIED';
          const qualityVal = liveCh.qualityRating || 'UNKNOWN';

          return (
            <>
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Meta Cloud API Production Identifiers
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Live WhatsApp Business Account (WABA) identifiers linked to Tharo Kernel OS.
                  </p>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200">
                  Quality: {qualityVal}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs tabular-nums">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] space-y-1">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">WABA Account ID</div>
                  <div className="flex items-center justify-between font-mono font-bold text-slate-900 dark:text-white">
                    <span>{wabaIdVal || 'Not assigned'}</span>
                    {wabaIdVal && (
                      <button
                        type="button"
                        onClick={() => handleCopy(wabaIdVal, 'waba')}
                        aria-label="Copy WABA Account ID"
                        data-tahoe-tooltip={copiedKey === 'waba' ? 'Copied' : 'Copy ID'}
                        className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-[#008069] hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                      >
                        {copiedKey === 'waba' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] space-y-1">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">Phone Number ID (Graph Sender)</div>
                  <div className="flex items-center justify-between font-mono font-bold text-slate-900 dark:text-white">
                    <span>{pnidVal || 'Not assigned'}</span>
                    {pnidVal && (
                      <button
                        type="button"
                        onClick={() => handleCopy(pnidVal, 'pnid')}
                        aria-label="Copy Phone Number ID"
                        data-tahoe-tooltip={copiedKey === 'pnid' ? 'Copied' : 'Copy ID'}
                        className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-[#008069] hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                      >
                        {copiedKey === 'pnid' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] space-y-1">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">Verified WhatsApp Number</div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-slate-900 dark:text-white">{phoneVal}</span>
                    <span className="text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400">
                      Connected
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] space-y-1">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">Meta Messaging Limit</div>
                  <div className="font-bold text-slate-900 dark:text-white">{tierVal}</div>
                  <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                    {(liveCh.dailyUniqueContacts24h ?? 0).toLocaleString('en-IN')} unique recipients used (24h)
                  </div>
                </div>
              </div>
            </>
          );
        })()}

        {/* Smart Cost Interceptor Card */}
        <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-500/20 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-[#008069] dark:text-emerald-400">24-Hour Smart Cost Interceptor Active</span>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
              Messages dispatched inside customer care windows are downgraded to session text at ₹0.00 Meta fee, preventing redundant ₹0.85 template deductions.
            </p>
          </div>
        </div>
      </div>

      {/* Active API Registry */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
          Active API Registry
        </h4>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Authenticated system endpoints, HTTP methods, and connection health verified by Kernel OS.
        </p>

        <div className="space-y-2 text-xs">
          {API_REGISTRY.map((api, idx) => (
            <div
              key={idx}
              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">{api.name}</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                    {api.method}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 truncate">{api.purpose}</div>
                <div className="font-mono text-[10.5px] text-[#008069] dark:text-emerald-400 truncate mt-0.5">
                  {api.endpoint}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy(api.endpoint, `api_${idx}`)}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-semibold hover:text-[#008069]"
                >
                  {copiedKey === `api_${idx}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === `api_${idx}` ? 'Copied' : 'Copy'}</span>
                </button>
                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                  {api.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Outbound Webhooks, Developer API Keys & SLA Breach Alerts */}
      {devError && (
        <div className="p-3 rounded-xl bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/20 text-xs font-semibold">
          {devError}
        </div>
      )}

      {/* Developer API Keys */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
              <Key className="w-4 h-4 text-[#008069] dark:text-emerald-400" />
              <span>Public Developer API Keys (`/api/v1`)</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Authenticate external CRM, ERP, or Zapier requests with <code className="font-mono">X-API-Key</code>
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateApiKey} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newKeyName}
            onChange={(e) => setNewKeyName(e.target.value)}
            placeholder="Key label (e.g. Zoho CRM Sync)"
            className={SETTINGS_FIELD_CLASS}
            required
          />
          <button
            type="submit"
            disabled={isCreatingKey}
            className="px-3.5 py-2 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold shrink-0 disabled:opacity-50 transition cursor-pointer"
          >
            {isCreatingKey ? 'Generating' : 'Generate Key'}
          </button>
        </form>

        {newlyCreatedSecret && (
          <div className="p-3 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-300/70 dark:border-emerald-700/60 space-y-1.5 text-xs">
            <div className="font-semibold text-emerald-900 dark:text-emerald-200">
              Copy your new secret API key now — it will not be shown again
            </div>
            <div className="flex items-center justify-between gap-2 font-mono text-[11px] bg-white/80 dark:bg-black/30 px-2.5 py-1.5 rounded-lg text-slate-900 dark:text-white">
              <span className="truncate">{newlyCreatedSecret}</span>
              <button
                type="button"
                onClick={() => handleCopy(newlyCreatedSecret, 'new_api_key')}
                className="flex items-center gap-1 text-[#008069] dark:text-emerald-400 font-semibold shrink-0 cursor-pointer"
              >
                {copiedKey === 'new_api_key' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'new_api_key' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          {apiKeys.length === 0 ? (
            <div className="text-xs text-slate-400 py-1">No active API keys generated yet</div>
          ) : (
            apiKeys.map((k) => (
              <div
                key={k._id}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white">{k.name}</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {k.keyPrefix}•••••••• · {k.lastUsedAt ? `Used ${new Date(k.lastUsedAt).toLocaleDateString('en-IN')}` : 'Never used'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRevokeApiKey(k._id)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                >
                  Revoke
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Outbound Webhooks Manager */}
      <div
        data-settings-anchor="integrations-webhooks"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3"
      >
        <div>
          <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
            Outbound Webhooks (`X-Tharo-Signature`)
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Push signed JSON events in real time for inbound messages, SLA breaches, Flow submissions, and group activity
          </p>
        </div>

        <form onSubmit={handleCreateWebhook} className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={newHookName}
              onChange={(e) => setNewHookName(e.target.value)}
              placeholder="Endpoint label (e.g. ERP Lead Hook)"
              className={SETTINGS_FIELD_CLASS}
              required
            />
            <input
              type="url"
              value={newHookUrl}
              onChange={(e) => setNewHookUrl(e.target.value)}
              placeholder="https://hooks.yourdomain.com/tharo"
              className={SETTINGS_FIELD_CLASS}
              required
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {availableWebhookEvents.map((ev) => {
              const active = selectedHookEvents.includes(ev);
              return (
                <button
                  key={ev}
                  type="button"
                  onClick={() =>
                    setSelectedHookEvents((prev) =>
                      prev.includes(ev) ? prev.filter((item) => item !== ev) : [...prev, ev]
                    )
                  }
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-mono border transition cursor-pointer ${
                    active
                      ? 'bg-[#008069]/12 border-[#008069]/50 text-[#008069] dark:text-emerald-300 font-semibold'
                      : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {ev}
                </button>
              );
            })}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isAddingHook}
              className="px-3.5 py-2 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold disabled:opacity-50 transition cursor-pointer"
            >
              {isAddingHook ? 'Adding' : 'Add Outbound Webhook'}
            </button>
          </div>
        </form>

        <div className="space-y-2">
          {webhooks.length === 0 ? (
            <div className="text-xs text-slate-400 py-1">No outbound webhooks registered yet</div>
          ) : (
            webhooks.map((hook) => (
              <div
                key={hook._id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>{hook.name}</span>
                      {hook.lastStatusCode && (
                        <span
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded tabular-nums ${
                            hook.lastStatusCode >= 200 && hook.lastStatusCode < 300
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          HTTP {hook.lastStatusCode}
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 truncate">{hook.url}</div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTestWebhook(hook._id)}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-[#008069] cursor-pointer"
                    >
                      Test Ping
                    </button>
                    <SettingsSwitch
                      checked={hook.enabled}
                      onChange={(next) => handleToggleWebhook(hook._id, next)}
                      label={`Toggle ${hook.name}`}
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteWebhook(hook._id)}
                      className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                      aria-label="Delete webhook"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {webhookPingFeedback[hook._id] && (
                  <div className="text-[11px] font-medium text-[#008069] dark:text-emerald-400 tabular-nums">
                    {webhookPingFeedback[hook._id]}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* SLA Breach Alerts Configuration & Monitor */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h4 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <span>SLA Breach Alerts &amp; Escalations</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Alert Notification Center, Outbound Webhooks, and optional WhatsApp escalation when open chats wait too long
            </p>
          </div>
          <SettingsSwitch
            checked={settingsData.settings.slaAlertsEnabled !== false}
            onChange={(next) =>
              setSettingsData((prev) => ({
                ...prev,
                settings: { ...prev.settings, slaAlertsEnabled: next },
              }))
            }
            label="Enable SLA Breach Alerts"
          />
        </div>

        {slaFeedback && (
          <div
            className={`p-2.5 rounded-xl text-xs font-semibold ${
              slaFeedback.type === 'success'
                ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20'
                : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/20'
            }`}
          >
            {slaFeedback.text}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Response SLA Threshold
            </label>
            <SalonSelect
              aria-label="Response SLA Threshold"
              value={String(settingsData.settings.slaThresholdMinutes || 15)}
              onValueChange={(val) =>
                setSettingsData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, slaThresholdMinutes: Number(val) },
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            >
              <option value="5">5 minutes</option>
              <option value="15">15 minutes (Default)</option>
              <option value="30">30 minutes</option>
              <option value="60">60 minutes</option>
              <option value="120">2 hours</option>
            </SalonSelect>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Manager WhatsApp Escalation Phone (Optional)
            </label>
            <input
              type="text"
              value={settingsData.settings.slaEscalationPhone || ''}
              onChange={(e) =>
                setSettingsData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, slaEscalationPhone: e.target.value },
                }))
              }
              placeholder="+9198XXXXXXXX"
              className={SETTINGS_FIELD_CLASS}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            Currently breached conversations: <strong className="text-amber-600 dark:text-amber-400">{slaBreachedCount}</strong>
            {slaBreachedCustomers.length > 0 && (
              <span className="text-slate-400 ml-1.5">
                ({slaBreachedCustomers.slice(0, 2).map((c) => c.name || c.phone).join(', ')})
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRunSlaScan}
              disabled={isScanningSla}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200/70 text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
            >
              {isScanningSla ? 'Scanning' : 'Scan SLA Now'}
            </button>
            <button
              type="button"
              disabled={savingSla}
              onClick={() =>
                saveSlaSection(
                  {
                    settings: {
                      slaThresholdMinutes: settingsData.settings.slaThresholdMinutes,
                      slaAlertsEnabled: settingsData.settings.slaAlertsEnabled !== false,
                      slaEscalationPhone: settingsData.settings.slaEscalationPhone || '',
                    },
                  },
                  'SLA alert settings saved'
                )
              }
              className="px-3.5 py-1.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold disabled:opacity-50 transition cursor-pointer"
            >
              {savingSla ? 'Saving' : 'Save SLA Rules'}
            </button>
          </div>
        </div>
      </div>

      {/* Inbound Meta Webhook Reference */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
          Inbound Meta Webhook Listener
        </h4>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-xs">
          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase">Meta Cloud API Callback URL</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
              /api/webhook
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Subscribed: messages, statuses, nfm_reply flows, groups, template_status</div>
          </div>
          <button
            type="button"
            onClick={() => handleCopy(`${typeof window !== 'undefined' ? window.location.origin : ''}/api/webhook`, 'webhook')}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 text-slate-700 dark:text-slate-300 font-bold text-xs cursor-pointer"
          >
            {copiedKey === 'webhook' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>Copy URL</span>
          </button>
        </div>
      </div>
        </>
      )}

      {/* Opt-In Team Routing, Chat Visibility & Multi-Number CoEx */}
      <div data-settings-anchor="integrations-routing-channels">
        <TeamRoutingChannelsCard
          tenant={tenant}
          settings={settingsData.settings}
          onUpdateSettings={(patch) =>
            setSettingsData((prev) => ({
              ...prev,
              settings: { ...prev.settings, ...patch },
            }))
          }
          onSaveSettings={saveSlaSection}
          saving={savingSla}
        />
      </div>

      {activeVertical === 'salon' && (
        <SalonUpperBarQuietHoursPanel
          policy={settingsData.settings.salonPolicy || DEFAULT_SALON_POLICY}
          unimplementedKeys={settingsData.unimplementedSalonPolicyKeys}
          loading={loadingSla}
          saving={savingSla}
          onSavePolicyPatch={saveSalonPolicyPatch}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. SECTION: BILLING & SUBSCRIPTION (Section 11: Preserved Intact)
// Connected to branch limits and upgrade plan modal
// ─────────────────────────────────────────────────────────────────────────────
interface BranchCreditAllocationItem {
  branchId: string;
  branchName: string;
  balance: number;
  allocatedTotal: number;
  usedThisCycle: number;
  lifetimeUsed: number;
}

interface DualWalletQuotaResponse {
  canViewOrgQuota?: boolean;
  canManageAllocations?: boolean;
  pipoCredits: {
    scope?: 'branch' | 'org';
    canViewOrgQuota?: boolean;
    canManageAllocations?: boolean;
    planTierKey?: string;
    monthlyQuota: number;
    monthlyRemaining: number;
    topUpBalance: number;
    unallocatedPool?: number;
    totalAllocatedAcrossBranches?: number;
    chainTotalAvailable?: number;
    totalAvailable: number;
    usedThisCycle: number;
    cycleResetAt?: string;
    branchAllocationEnabled?: boolean;
    branchAllocations?: BranchCreditAllocationItem[];
    activeBranch?: {
      branchId: string;
      branchName: string;
      balance: number;
      allocatedTotal: number;
      usedThisCycle: number;
    } | null;
  };
  callingCredits: {
    didActive: boolean;
    didCount: number;
    didNumber?: string;
    didMonthlyFeeInr: number;
    didSetupFeeInr: number;
    didSetupPaid: boolean;
    kycStatus?: string;
    monthlyQuota: number;
    monthlyRemaining: number;
    topUpBalance: number;
    totalAvailable: number;
    estimatedMinutesRemaining: number;
    creditsPerMinute: number;
    cycleResetAt?: string;
  };
  metaBilling?: {
    mode: 'direct_to_meta';
    paymentStatus: 'active' | 'payment_issue' | 'unknown';
    lastPaymentIssueCode?: number;
    lastPaymentIssueMessage?: string;
    lastPaymentIssueAt?: string;
    cycleStartAt: string;
    cycleBillableCount: number;
    cycleFreeTierCount: number;
    cycleCategoryCounts: {
      marketing: number;
      utility: number;
      authentication: number;
      service: number;
    };
    estimatedSpendInr: number;
    syncedSpendAmount?: number;
    syncedCurrency: string;
    syncedVolume?: number;
    syncedCategoryBreakdown?: Array<{
      category: string;
      pricingType: string;
      volume: number;
      cost: number;
    }>;
    lastSyncedAt?: string;
    lastWebhookAt?: string;
    billingHubUrl: string;
    smartSavings?: {
      savedInr: number;
      freeServiceConversations: number;
      ctwaFreeConversations: number;
      attributedRevenueInr: number;
      paymentsCollectedCount: number;
      bookingsConvertedCount: number;
    };
  };
}

const PIPO_TOPUP_PACK_OPTIONS = [
  { id: 'pipo_499', priceInr: 499, credits: 2000 },
  { id: 'pipo_999', priceInr: 999, credits: 4500 },
  { id: 'pipo_2999', priceInr: 2999, credits: 15000 },
  { id: 'pipo_9999', priceInr: 9999, credits: 60000 }
] as const;

const CALLING_TOPUP_PACK_OPTIONS = [
  { id: 'call_499', priceInr: 499, credits: 2400, minutesIncluded: 200 },
  { id: 'call_999', priceInr: 999, credits: 5400, minutesIncluded: 450 },
  { id: 'call_2499', priceInr: 2499, credits: 15000, minutesIncluded: 1250 },
  { id: 'call_4999', priceInr: 4999, credits: 33000, minutesIncluded: 2750 }
] as const;

function SectionBillingSubscription({ tenant: _tenant }: { tenant: Tenant | null }) {
  void _tenant;
  const { activeVertical, planTier, branchLimit, branches, selectedBranchId, currentBranch, isSuperAdmin, openUpgradeModal } = useBranch();
  const [notice, setNotice] = useState<string | null>(null);
  const [dualQuota, setDualQuota] = useState<DualWalletQuotaResponse | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [branchCreditInputs, setBranchCreditInputs] = useState<Record<string, string>>({});
  const [activeBalanceTab, setActiveBalanceTab] = useState<'ai' | 'calling' | 'meta'>('ai');
  const [pendingBillingConfirm, setPendingBillingConfirm] = useState<{
    anchorEl: HTMLElement | null;
    kind: 'pipo' | 'calling' | 'did';
    id?: string;
    title: string;
    description: string;
    confirmLabel: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const headers: Record<string, string> = {};
    if (selectedBranchId && selectedBranchId !== 'all') headers['x-branch-id'] = selectedBranchId;
    apiClient<DualWalletQuotaResponse>('/api/pipo/quota', { headers })
      .then((res) => {
        if (active && res?.pipoCredits && res?.callingCredits) {
          setDualQuota(res);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedBranchId, isSuperAdmin]);

  const handleBranchCreditAction = async (
    mode: 'allocate' | 'reclaim',
    branchId: string,
    branchName: string
  ) => {
    const rawVal = branchCreditInputs[branchId] ?? '';
    const amount = Math.floor(Number(rawVal));
    if (!Number.isFinite(amount) || amount <= 0) {
      setNotice('Enter a positive credit amount to transfer.');
      setTimeout(() => setNotice(null), 3500);
      return;
    }
    if (busyAction) return;
    const actionKey = `${mode}_${branchId}`;
    setBusyAction(actionKey);
    try {
      const endpoint = mode === 'allocate' ? '/api/pipo/branches/allocate' : '/api/pipo/branches/reclaim';
      const res = await apiClient<DualWalletQuotaResponse & { message?: string; error?: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ branchId, branchName, credits: amount })
      });
      if (res?.pipoCredits) {
        setDualQuota((prev) => (prev ? { ...prev, pipoCredits: res.pipoCredits } : res));
      }
      setBranchCreditInputs((prev) => ({ ...prev, [branchId]: '' }));
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
      setNotice(
        res?.message ||
          (mode === 'allocate'
            ? `Allocated ${amount.toLocaleString('en-IN')} Cr to ${branchName}.`
            : `Reclaimed ${amount.toLocaleString('en-IN')} Cr from ${branchName}.`)
      );
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Failed to transfer branch credits.');
    } finally {
      setBusyAction(null);
      setTimeout(() => setNotice(null), 4500);
    }
  };

  const refreshDualQuotaSnapshot = async () => {
    const headers: Record<string, string> = {};
    if (selectedBranchId && selectedBranchId !== 'all') headers['x-branch-id'] = selectedBranchId;
    const latest = await apiClient<DualWalletQuotaResponse>('/api/pipo/quota', { headers });
    if (latest?.pipoCredits && latest?.callingCredits) {
      setDualQuota(latest);
    }
  };

  const handlePipoPackPurchase = async (packId: string) => {
    if (busyAction) return;
    setBusyAction(packId);
    try {
      const result = await runCashfreeAddonCheckout({
        orderType: 'pipo_credit_pack',
        packId,
      });
      if (result.status === 'cancelled') {
        setNotice('Checkout cancelled — AI credit balance unchanged.');
        return;
      }
      if (result.status === 'pending') {
        setNotice('Cashfree payment confirming. Balance will refresh once settled.');
        return;
      }
      await refreshDualQuotaSnapshot().catch(() => {});
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
      setNotice('AI credits added to your balance via Cashfree.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to purchase AI credit pack.';
      setNotice(msg);
    } finally {
      setBusyAction(null);
      setTimeout(() => setNotice(null), 4500);
    }
  };

  const handleCallingPackPurchase = async (packId: string) => {
    if (busyAction) return;
    setBusyAction(packId);
    try {
      const result = await runCashfreeAddonCheckout({
        orderType: 'calling_credit_pack',
        packId,
      });
      if (result.status === 'cancelled') {
        setNotice('Checkout cancelled — Calling balance unchanged.');
        return;
      }
      if (result.status === 'pending') {
        setNotice('Cashfree payment confirming. Balance will refresh once settled.');
        return;
      }
      await refreshDualQuotaSnapshot().catch(() => {});
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
      setNotice('Calling credits added to your balance via Cashfree.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to purchase calling credit pack.';
      setNotice(msg);
    } finally {
      setBusyAction(null);
      setTimeout(() => setNotice(null), 4500);
    }
  };

  const handleActivateIndiaDid = async () => {
    if (busyAction) return;
    setBusyAction('activate_did');
    try {
      const result = await runCashfreeAddonCheckout({
        orderType: 'india_did_activation',
        didCount: 1,
      });
      if (result.status === 'cancelled') {
        setNotice('Checkout cancelled — +91 line was not activated.');
        return;
      }
      if (result.status === 'pending') {
        setNotice('Cashfree payment confirming. +91 Line will activate once settled.');
        return;
      }
      await refreshDualQuotaSnapshot().catch(() => {});
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
      setNotice('+91 Calling Line activated via Cashfree (840 Cr / 70 mins credited).');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not activate +91 Calling Line.';
      setNotice(msg);
    } finally {
      setBusyAction(null);
      setTimeout(() => setNotice(null), 4500);
    }
  };

  const handleSyncMetaBilling = async () => {
    if (busyAction) return;
    setBusyAction('sync_meta');
    try {
      const res = await apiClient<{
        success: boolean;
        syncedFromMeta?: boolean;
        reason?: string;
        metaBilling?: DualWalletQuotaResponse['metaBilling'];
      }>('/api/pipo/meta-spend/sync', {
        method: 'POST'
      });
      if (res?.metaBilling) {
        setDualQuota((prev) => (prev ? { ...prev, metaBilling: res.metaBilling } : prev));
      }
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
      setNotice(
        res?.syncedFromMeta
          ? 'Synced live messaging spend from Meta Manager.'
          : res?.reason || 'Webhook telemetry updated cleanly.'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not sync Meta pricing analytics.';
      setNotice(msg);
    } finally {
      setBusyAction(null);
      setTimeout(() => setNotice(null), 5000);
    }
  };

  const executePendingBillingConfirm = async () => {
    const req = pendingBillingConfirm;
    if (!req) return;
    setPendingBillingConfirm(null);
    if (req.kind === 'pipo' && req.id) {
      await handlePipoPackPurchase(req.id);
    } else if (req.kind === 'calling' && req.id) {
      await handleCallingPackPurchase(req.id);
    } else if (req.kind === 'did') {
      await handleActivateIndiaDid();
    }
  };

  const planPrices: Record<string, string> = {
    BASIC: '₹2,499 / mo',
    STARTER: '₹2,499 / mo',
    PRO: '₹4,999 / mo',
    ULTRA: '₹9,999 / mo',
    CUSTOM: '₹19,999 / mo',
    ENTERPRISE: '₹9,999 / mo',
  };
  const planTitles: Record<string, string> = {
    BASIC: activeVertical === 'salon' ? 'Basic (Solo Salon)' : 'Basic (Single Location)',
    STARTER: activeVertical === 'salon' ? 'Basic (Solo Salon)' : 'Basic (Single Location)',
    PRO: 'Pro (Up to 3 Branches)',
    ULTRA: 'Ultra (4–15 Branches)',
    CUSTOM: 'Custom Scale (16+ Branches)',
    ENTERPRISE: 'Ultra (4–15 Branches)',
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className="p-3 rounded-xl bg-white/85 dark:bg-[#14161c]/95 border border-emerald-400/60 dark:border-teal-500/40 text-slate-900 dark:text-zinc-100 text-xs font-medium flex items-center justify-between shadow-2xs">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            data-tahoe-tooltip="Dismiss"
            aria-label="Dismiss notice"
            className="relative p-1 rounded-lg text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white cursor-pointer ml-2 after:content-[''] after:absolute after:-inset-2 sm:after:inset-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Current Plan Overview Card */}
      <div
        data-settings-anchor="billing-plan-wallet"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] shadow-2xs space-y-3"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-white/[0.08]">
          <div>
            <div className="text-base font-semibold text-slate-900 dark:text-zinc-100">
              {planTitles[planTier] || 'Pro (Up to 3 Branches)'}
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {planPrices[planTier] || '₹4,999 / mo'} · Managed via Cashfree SaaS Subscription
            </p>
          </div>

          <button
            type="button"
            onClick={() => openUpgradeModal()}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-xs transition cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Change Plan</span>
          </button>
        </div>

        {/* Branch Allocation Progress */}
        <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/[0.08] space-y-2 text-xs">
          <div className="flex justify-between font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
            <span>Branch Entitlement Usage</span>
            <span className="text-[#0f766e] dark:text-teal-400">
              {branches.length} of {branchLimit} Branches Active
            </span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-white/[0.10] h-2 rounded-full overflow-hidden">
            <div
              className="bg-[#0f766e] dark:bg-teal-500 h-full rounded-full transition-all"
              style={{ width: `${Math.min(100, (branches.length / branchLimit) * 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Unified Balances & Add-On Credits */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] shadow-2xs space-y-4">
        <SalonSegmentedControl
          layoutId="profile-billing-wallets"
          compact={false}
          equalWidth
          ariaLabel="Select balance category"
          value={activeBalanceTab}
          onChange={(val) => setActiveBalanceTab(val as 'ai' | 'calling' | 'meta')}
          options={[
            {
              value: 'ai',
              title: 'AI Credits',
              ariaLabel: 'AI Credits',
              label: 'AI Credits',
            },
            {
              value: 'calling',
              title: 'India Calling (+91)',
              ariaLabel: 'India Calling (+91)',
              label: activeVertical === 'salon' ? (
                <>
                  <span className="md:hidden">+91 Calling</span>
                  <span className="hidden md:inline truncate">India Calling (+91)</span>
                </>
              ) : (
                'India Calling (+91)'
              ),
            },
            {
              value: 'meta',
              title: 'Meta Direct Billing',
              ariaLabel: 'Meta Direct Billing',
              label: activeVertical === 'salon' ? (
                <>
                  <span className="md:hidden">Meta Billing</span>
                  <span className="hidden md:inline truncate">Meta Direct Billing</span>
                </>
              ) : (
                'Meta Direct Billing'
              ),
            }
          ]}
        />

        {activeBalanceTab === 'ai' && (
          <div className="space-y-4">
            {!isSuperAdmin || dualQuota?.canViewOrgQuota === false ? (
              <div className={activeVertical === 'salon' ? 'flex flex-col md:flex-row items-stretch md:items-start justify-between gap-2.5 md:gap-3' : 'flex items-start justify-between gap-3'}>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                    {currentBranch?.name || dualQuota?.pipoCredits.activeBranch?.branchName || 'Salon'} Pipo AI Credits
                  </div>
                  <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                    Credits are allocated to this salon independently by your Super Admin. Used this cycle:{' '}
                    <span className="font-semibold text-slate-700 dark:text-zinc-200 tabular-nums">
                      {(dualQuota?.pipoCredits.usedThisCycle ?? 0).toLocaleString('en-IN')} Cr
                    </span>
                  </p>
                </div>
                <div
                  className={
                    activeVertical === 'salon'
                      ? 'text-left md:text-right tabular-nums shrink-0 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] md:p-0 md:bg-transparent md:dark:bg-transparent md:border-0'
                      : 'text-right tabular-nums shrink-0'
                  }
                >
                  <div className="text-xl font-bold text-slate-900 dark:text-zinc-100">
                    {(dualQuota?.pipoCredits.totalAvailable ?? 0).toLocaleString('en-IN')} Cr
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Available for this salon
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className={activeVertical === 'salon' ? 'flex flex-col md:flex-row items-stretch md:items-start justify-between gap-2.5 md:gap-3' : 'flex items-start justify-between gap-2'}>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                      Super Admin Pipo Credit Pool
                    </div>
                    <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                      Recharge once into the chain pool, then divide credits across individual salons below. Individual salons only see their own balance.
                    </p>
                  </div>
                  <div
                    className={
                      activeVertical === 'salon'
                        ? 'text-left md:text-right tabular-nums shrink-0 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] md:p-0 md:bg-transparent md:dark:bg-transparent md:border-0'
                        : 'text-right tabular-nums shrink-0'
                    }
                  >
                    <div className="text-xl font-bold text-slate-900 dark:text-zinc-100">
                      {(dualQuota?.pipoCredits.unallocatedPool ?? dualQuota?.pipoCredits.totalAvailable ?? 0).toLocaleString('en-IN')} Cr
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                      Unallocated Pool · Allocated {(dualQuota?.pipoCredits.totalAllocatedAcrossBranches ?? 0).toLocaleString('en-IN')} Cr · Chain Total{' '}
                      {(dualQuota?.pipoCredits.chainTotalAvailable ?? dualQuota?.pipoCredits.totalAvailable ?? 0).toLocaleString('en-IN')} Cr
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {PIPO_TOPUP_PACK_OPTIONS.map((pack) => (
                    <button
                      key={pack.id}
                      type="button"
                      disabled={busyAction !== null}
                      onClick={(e) =>
                        setPendingBillingConfirm({
                          anchorEl: e.currentTarget,
                          kind: 'pipo',
                          id: pack.id,
                          title: 'Recharge Chain Credit Pool?',
                          description: `Charge ₹${pack.priceInr.toLocaleString()} to add ${pack.credits.toLocaleString()} non-expiring Pipo credits to the Super Admin pool.`,
                          confirmLabel: `Add ₹${pack.priceInr.toLocaleString()}`
                        })
                      }
                      className="px-2.5 py-2 rounded-xl bg-slate-50/90 hover:bg-slate-100 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.10] text-left transition cursor-pointer disabled:opacity-50 tabular-nums"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                        +₹{pack.priceInr.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-zinc-400">
                        {busyAction === pack.id ? 'Crediting' : `${pack.credits.toLocaleString()} Cr to Pool`}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Per-Branch Salon Credit Distribution */}
                {branches.length > 0 && (
                  <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                          Per-Salon Credit Distribution
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          Each salon uses an isolated Pipo context and debits only its own allocated credits
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold text-[#0f766e] dark:text-teal-400 tabular-nums shrink-0">
                        {branches.length} {branches.length === 1 ? 'Salon' : 'Salons'}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {branches.map((br) => {
                        const alloc = (dualQuota?.pipoCredits.branchAllocations || []).find(
                          (a) => a.branchId === br.id
                        );
                        const branchBal = alloc?.balance ?? 0;
                        const branchUsed = alloc?.usedThisCycle ?? 0;
                        const inputVal = branchCreditInputs[br.id] ?? '';
                        const isAllocBusy = busyAction === `allocate_${br.id}`;
                        const isReclaimBusy = busyAction === `reclaim_${br.id}`;

                        return (
                          <div
                            key={br.id}
                            className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                                {br.name}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                                Balance <span className="font-semibold text-slate-800 dark:text-zinc-200">{branchBal.toLocaleString('en-IN')} Cr</span> · Used {branchUsed.toLocaleString('en-IN')} Cr
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <input
                                type="number"
                                min={1}
                                step={50}
                                value={inputVal}
                                onChange={(e) =>
                                  setBranchCreditInputs((prev) => ({ ...prev, [br.id]: e.target.value }))
                                }
                                placeholder="Credits"
                                aria-label={`Credits for ${br.name}`}
                                className="w-24 h-8 px-2.5 rounded-xl bg-white dark:bg-[#14161c]/90 border border-slate-200/85 dark:border-white/[0.12] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 tabular-nums focus:outline-none focus:border-slate-400/70 dark:focus:border-white/25"
                              />
                              <button
                                type="button"
                                disabled={busyAction !== null || !inputVal.trim()}
                                onClick={() => void handleBranchCreditAction('allocate', br.id, br.name)}
                                className="h-8 px-2.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-[11px] font-semibold transition cursor-pointer disabled:opacity-40"
                              >
                                {isAllocBusy ? 'Saving' : 'Allocate'}
                              </button>
                              <button
                                type="button"
                                disabled={busyAction !== null || !inputVal.trim() || branchBal <= 0}
                                onClick={() => void handleBranchCreditAction('reclaim', br.id, br.name)}
                                className="h-8 px-2.5 rounded-xl bg-white dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.12] hover:bg-slate-100 dark:hover:bg-white/[0.14] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold transition cursor-pointer disabled:opacity-40"
                              >
                                {isReclaimBusy ? 'Saving' : 'Reclaim'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeBalanceTab === 'calling' && (
          <div className="space-y-3">
            <div className={activeVertical === 'salon' ? 'flex flex-col md:flex-row items-stretch md:items-start justify-between gap-2.5 md:gap-3' : 'flex flex-wrap items-start justify-between gap-2'}>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  India Calling Balance ({dualQuota?.callingCredits.creditsPerMinute ?? 12} Cr/min)
                </div>
                <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums leading-relaxed">
                  +91 Line: ₹{dualQuota?.callingCredits.didMonthlyFeeInr ?? 279}/mo + ₹
                  {dualQuota?.callingCredits.didSetupFeeInr ?? 400} one-time setup (840 Cr / 70 mins included monthly).
                </p>
              </div>
              <div
                className={
                  activeVertical === 'salon'
                    ? 'text-left md:text-right tabular-nums shrink-0 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] md:p-0 md:bg-transparent md:dark:bg-transparent md:border-0'
                    : 'text-right tabular-nums shrink-0'
                }
              >
                <div className="text-xl font-bold text-slate-900 dark:text-zinc-100">
                  {(dualQuota?.callingCredits.totalAvailable ?? 0).toLocaleString()} Cr
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                  ~{dualQuota?.callingCredits.estimatedMinutesRemaining ?? 0} mins remaining
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/[0.08] text-[11px]">
              <span className="text-slate-600 dark:text-zinc-300">
                {dualQuota?.callingCredits.didActive
                  ? `+91 Line Active${dualQuota.callingCredits.didNumber ? ` (${dualQuota.callingCredits.didNumber})` : ''} · Toll-free or custom series require a custom request.`
                  : 'Dedicated +91 line is not activated yet. Toll-free or custom numbers require a custom request.'}
              </span>
              {!dualQuota?.callingCredits.didActive && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={(e) =>
                    setPendingBillingConfirm({
                      anchorEl: e.currentTarget,
                      kind: 'did',
                      title: 'Activate +91 Calling Line?',
                      description: `Activates a dedicated +91 number at ₹${dualQuota?.callingCredits.didMonthlyFeeInr ?? 279}/mo plus ₹${dualQuota?.callingCredits.didSetupFeeInr ?? 400} one-time setup (includes 840 Cr).`,
                      confirmLabel: 'Activate +91 Line'
                    })
                  }
                  className="h-8 px-3 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {busyAction === 'activate_did' ? 'Activating' : 'Activate +91 Line (₹279/mo)'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CALLING_TOPUP_PACK_OPTIONS.map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  disabled={busyAction !== null}
                  onClick={(e) =>
                    setPendingBillingConfirm({
                      anchorEl: e.currentTarget,
                      kind: 'calling',
                      id: pack.id,
                      title: 'Add Calling Balance?',
                      description: `Charge ₹${pack.priceInr.toLocaleString()} for ${pack.minutesIncluded.toLocaleString()} mins (${pack.credits.toLocaleString()} calling credits).`,
                      confirmLabel: `Add ₹${pack.priceInr.toLocaleString()}`
                    })
                  }
                  className="px-2.5 py-2 rounded-xl bg-slate-50/90 hover:bg-slate-100 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.10] text-left transition cursor-pointer disabled:opacity-50 tabular-nums"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                    +₹{pack.priceInr.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-zinc-400">
                    {busyAction === pack.id
                      ? 'Crediting'
                      : `${pack.minutesIncluded.toLocaleString()}m (${pack.credits.toLocaleString()} Cr)`}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeBalanceTab === 'meta' && (
          <div className="space-y-3.5">
            <div className={activeVertical === 'salon' ? 'flex flex-col md:flex-row items-stretch md:items-start justify-between gap-2.5 md:gap-3' : 'flex flex-wrap items-start justify-between gap-2'}>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Direct Meta Business Manager Billing
                </div>
                <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                  Template and conversation fees are charged directly by Meta to your WABA payment card with ₹0 Tharo markup.
                </p>
              </div>
              <div
                className={
                  activeVertical === 'salon'
                    ? 'text-left md:text-right tabular-nums shrink-0 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] md:p-0 md:bg-transparent md:dark:bg-transparent md:border-0'
                    : 'text-right tabular-nums shrink-0'
                }
              >
                <div className="text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">
                  {typeof dualQuota?.metaBilling?.syncedSpendAmount === 'number'
                    ? `${dualQuota.metaBilling.syncedCurrency === 'USD' ? '$' : '₹'}${dualQuota.metaBilling.syncedSpendAmount.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      })}`
                    : `₹${(dualQuota?.metaBilling?.estimatedSpendInr ?? 0).toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      })}`}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                  {dualQuota?.metaBilling?.lastSyncedAt
                    ? `Synced from Meta (${dualQuota.metaBilling.syncedVolume ?? 0} msgs)`
                    : 'Webhook spend estimate'}
                </div>
              </div>
            </div>

            {dualQuota?.metaBilling?.paymentStatus === 'payment_issue' && (
              <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-300/70 dark:border-amber-500/35 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Meta Payment Issue Reported</div>
                  <div className="text-[11px] mt-0.5">
                    {dualQuota.metaBilling.lastPaymentIssueMessage ||
                      'Update your card or invoice payment method in Meta Business Billing Hub to restore outbound template delivery.'}
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
              <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Marketing</div>
                <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100 mt-0.5">
                  {dualQuota?.metaBilling?.cycleCategoryCounts?.marketing ?? 0}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Utility</div>
                <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100 mt-0.5">
                  {dualQuota?.metaBilling?.cycleCategoryCounts?.utility ?? 0}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Authentication</div>
                <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100 mt-0.5">
                  {dualQuota?.metaBilling?.cycleCategoryCounts?.authentication ?? 0}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Service / Free Tier</div>
                <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100 mt-0.5">
                  {(dualQuota?.metaBilling?.cycleCategoryCounts?.service ?? 0) +
                    (dualQuota?.metaBilling?.cycleFreeTierCount ?? 0)}
                </div>
              </div>
            </div>

            {dualQuota?.metaBilling?.smartSavings && (
              <div className="p-3 rounded-xl bg-emerald-50/75 dark:bg-emerald-500/[0.08] border border-emerald-200/70 dark:border-emerald-500/20 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-zinc-100">
                    Smart Interceptor Savings &amp; Attributed ROI
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                    {dualQuota.metaBilling.smartSavings.freeServiceConversations} free 24h ·{' '}
                    {dualQuota.metaBilling.smartSavings.ctwaFreeConversations} CTWA 72h ·{' '}
                    {dualQuota.metaBilling.smartSavings.paymentsCollectedCount} payments collected
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Meta Saved</div>
                    <div className="text-sm font-bold text-[#0f766e] dark:text-teal-400">
                      ₹{dualQuota.metaBilling.smartSavings.savedInr.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      })}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">WA Revenue</div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      ₹{dualQuota.metaBilling.smartSavings.attributedRevenueInr.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                {dualQuota?.metaBilling?.lastSyncedAt
                  ? `Last Meta sync: ${new Date(dualQuota.metaBilling.lastSyncedAt).toLocaleString()}`
                  : dualQuota?.metaBilling?.lastWebhookAt
                  ? `Last Meta webhook: ${new Date(dualQuota.metaBilling.lastWebhookAt).toLocaleString()}`
                  : 'Listening to Meta pricing webhooks'}
              </span>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleSyncMetaBilling()}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-slate-200/80 dark:border-white/[0.12] bg-white/85 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.12] text-xs font-semibold text-slate-800 dark:text-zinc-100 transition cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'sync_meta' ? 'animate-spin' : ''}`} />
                  <span>{busyAction === 'sync_meta' ? 'Syncing' : 'Sync Meta Charges'}</span>
                </button>
                <a
                  href={dualQuota?.metaBilling?.billingHubUrl || 'https://business.facebook.com/billing_hub/accounts'}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold transition"
                >
                  <span>Open Meta Billing Hub</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        )}
      </div>

      <TahoeConfirmPopover
        open={Boolean(pendingBillingConfirm)}
        anchorEl={pendingBillingConfirm?.anchorEl ?? null}
        title={pendingBillingConfirm?.title ?? ''}
        description={pendingBillingConfirm?.description ?? ''}
        confirmLabel={pendingBillingConfirm?.confirmLabel ?? 'Confirm'}
        tone="primary"
        accentTheme="teal"
        isBusy={busyAction !== null}
        onCancel={() => setPendingBillingConfirm(null)}
        onConfirm={() => void executePendingBillingConfirm()}
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. SECTION: SECURITY & PRIVACY (Section 11: Preserved Intact)
// Kept clean: No session timeout, no audit log inside profile
// ─────────────────────────────────────────────────────────────────────────────
interface UnmaskAuditLogRecord {
  _id: string;
  userId?: string;
  userName: string;
  customerId: string;
  fieldType: string;
  messageId?: string;
  reason?: string;
  ip?: string;
  createdAt: string;
}

interface AuthSessionRecord {
  sid: string;
  deviceLabel: string;
  ipAddress: string;
  userAgent?: string;
  lastActiveAt: string;
  isCurrent?: boolean;
}

interface SecurityPolicyState {
  allowedCidrs: string[];
  enforceIpAllowlist: boolean;
  ssoProvider: 'none' | 'oidc' | 'saml';
  ssoIssuerUrl: string;
  ssoClientId: string;
  ssoEntityId: string;
  ssoEnforced: boolean;
}

function SectionSecurityPrivacy({ tenant }: { tenant: Tenant | null }) {
  const { activeDemoSize, activeVertical } = useBranch();
  const { data, setData, loading, saving, feedback, saveSection, saveSalonPolicyPatch } = useTenantOperationalSettings(tenant);
  const [unmaskLogs, setUnmaskLogs] = useState<UnmaskAuditLogRecord[]>([]);
  const [unmaskTotal, setUnmaskTotal] = useState(0);
  const [loadingUnmaskLogs, setLoadingUnmaskLogs] = useState(false);
  const [unmaskLogsError, setUnmaskLogsError] = useState<string | null>(null);
  const [liveSessions, setLiveSessions] = useState<AuthSessionRecord[]>([]);
  const [revokingSid, setRevokingSid] = useState<string | null>(null);
  const [pendingRevokeSession, setPendingRevokeSession] = useState<{
    sid: string;
    deviceLabel: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [policyState, setPolicyState] = useState<SecurityPolicyState>({
    allowedCidrs: [],
    enforceIpAllowlist: false,
    ssoProvider: 'none',
    ssoIssuerUrl: '',
    ssoClientId: '',
    ssoEntityId: '',
    ssoEnforced: false,
  });
  const [cidrText, setCidrText] = useState('');
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policyNotice, setPolicyNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadUnmaskAuditLogs = useCallback(async () => {
    if (!tenant?.id) return;
    setLoadingUnmaskLogs(true);
    setUnmaskLogsError(null);
    try {
      const res = await apiClient<{ logs?: UnmaskAuditLogRecord[]; total?: number }>(
        '/api/customers/audit-logs/unmask?limit=50'
      );
      setUnmaskLogs(Array.isArray(res?.logs) ? res.logs : []);
      setUnmaskTotal(Number(res?.total || 0));
    } catch (err: unknown) {
      setUnmaskLogs([]);
      setUnmaskLogsError(err instanceof Error ? err.message : 'Unable to load unmask audit trail');
    } finally {
      setLoadingUnmaskLogs(false);
    }
  }, [tenant?.id]);

  const loadEnterpriseSecurity = useCallback(async () => {
    try {
      const [sessRes, polRes] = await Promise.allSettled([
        apiClient<{ sessions?: AuthSessionRecord[] }>('/api/auth/sessions'),
        apiClient<{ securityPolicy?: Partial<SecurityPolicyState> }>('/api/auth/security-policy'),
      ]);
      if (sessRes.status === 'fulfilled' && Array.isArray(sessRes.value?.sessions)) {
        setLiveSessions(sessRes.value.sessions);
      }
      if (polRes.status === 'fulfilled' && polRes.value?.securityPolicy) {
        const sp = polRes.value.securityPolicy;
        const cidrs = Array.isArray(sp.allowedCidrs) ? sp.allowedCidrs : [];
        setPolicyState({
          allowedCidrs: cidrs,
          enforceIpAllowlist: Boolean(sp.enforceIpAllowlist),
          ssoProvider:
            sp.ssoProvider === 'oidc' || sp.ssoProvider === 'saml' ? sp.ssoProvider : 'none',
          ssoIssuerUrl: sp.ssoIssuerUrl || '',
          ssoClientId: sp.ssoClientId || '',
          ssoEntityId: sp.ssoEntityId || '',
          ssoEnforced: Boolean(sp.ssoEnforced),
        });
        setCidrText(cidrs.join('\n'));
      }
    } catch {
      // Keep safe defaults
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadUnmaskAuditLogs();
      void loadEnterpriseSecurity();
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [loadEnterpriseSecurity, loadUnmaskAuditLogs]);

  const handleRevokeSession = async (sid: string) => {
    setRevokingSid(sid);
    try {
      await apiClient(`/api/auth/sessions/${encodeURIComponent(sid)}`, { method: 'DELETE' });
      setLiveSessions((prev) => prev.filter((s) => s.sid !== sid));
      setPolicyNotice({ type: 'success', text: 'Session revoked immediately.' });
    } catch (err: unknown) {
      setPolicyNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to revoke session.',
      });
    } finally {
      setRevokingSid(null);
      setPendingRevokeSession(null);
    }
  };

  const handleSaveSecurityPolicy = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSavingPolicy(true);
    setPolicyNotice(null);
    try {
      const allowedCidrs = cidrText
        .split(/[\n,]+/)
        .map((c) => c.trim())
        .filter(Boolean);
      const res = await apiClient<{ securityPolicy: SecurityPolicyState }>('/api/auth/security-policy', {
        method: 'PUT',
        body: JSON.stringify({
          ...policyState,
          allowedCidrs,
        }),
      });
      if (res?.securityPolicy) {
        setPolicyState(res.securityPolicy);
      }
      setPolicyNotice({ type: 'success', text: 'IP Allowlist & SSO policy saved.' });
    } catch (err: unknown) {
      setPolicyNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save security policy.',
      });
    } finally {
      setSavingPolicy(false);
    }
  };

  const displayedSessions =
    liveSessions.length > 0
      ? liveSessions.map((s) => ({
          sid: s.sid,
          device: s.deviceLabel,
          browser: s.userAgent ? s.userAgent.slice(0, 48) : 'Authenticated Session',
          ip: s.ipAddress,
          isCurrent: Boolean(s.isCurrent),
          lastActive: new Date(s.lastActiveAt).toLocaleString(),
          isLive: true,
        }))
      : process.env.NODE_ENV !== 'production' && activeDemoSize !== 'no_data'
      ? [
          { sid: 'demo-1', device: 'MacBook Pro 16" (Sonoma 14.5)', browser: 'Chrome 126.0 (Apple Silicon)', ip: '103.21.144.92 (Calicut, India)', isCurrent: true, lastActive: 'Active Now', isLive: false },
          { sid: 'demo-2', device: 'iPhone 15 Pro Max (iOS 17.5.1)', browser: 'Mobile Safari', ip: '49.37.199.12 (Kochi, India)', isCurrent: false, lastActive: '24 mins ago', isLive: false },
        ]
      : [];

  const handleToggleSupportAccess = async (next: boolean) => {
    setData((prev) => ({ ...prev, settings: { ...prev.settings, supportAccessAllowed: next } }));
    await saveSection(
      { settings: { supportAccessAllowed: next } },
      next ? 'Temporary Tharo support access enabled.' : 'Temporary Tharo support access revoked.'
    );
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20'
              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/20'
          }`}
        >
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Live TOTP Authenticator 2FA Enrollment / Verification / Disable */}
      <TotpTwoFactorPanel
        initialEnabled={Boolean(data.settings.twoFactorEnabled)}
        onTwoFactorChange={(nextEnabled) =>
          setData((prev) => ({
            ...prev,
            settings: { ...prev.settings, twoFactorEnabled: nextEnabled },
          }))
        }
      />

      {activeVertical === 'salon' && (
        <SalonWhiteLabelSecurityPanel
          policy={data.settings.salonPolicy || DEFAULT_SALON_POLICY}
          unimplementedKeys={data.unimplementedSalonPolicyKeys}
          loading={loading}
          saving={saving}
          onSavePolicyPatch={saveSalonPolicyPatch}
        />
      )}

      {/* Assisted Support Access */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
              Assisted Support Access
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Allow verified Tharo support engineers read-only diagnostics when requested
            </p>
          </div>

          <TahoeSwitch
            checked={Boolean(data.settings.supportAccessAllowed)}
            disabled={loading || saving}
            size="regular"
            accent="teal"
            label="Toggle Support Access"
            onChange={(next) => void handleToggleSupportAccess(next)}
          />
        </div>

        <SupportAccessAuditPanel />
      </div>

      {/* Active Administrative Sessions */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3">
        <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
          Active Administrative Login Sessions
        </h4>
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          Current authenticated devices accessing your Super Admin account
        </p>

        <div className="space-y-2 text-xs">
          {displayedSessions.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-50/90 dark:bg-white/[0.03] border border-dashed border-slate-200 dark:border-white/[0.08] text-center text-slate-500 dark:text-zinc-400">
              No active login sessions recorded yet.
            </div>
          ) : displayedSessions.map((sess) => (
            <div
              key={sess.sid}
              className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">{sess.device}</span>
                  {sess.isCurrent && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                      Current Device
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">{sess.browser} · {sess.ip}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">{sess.lastActive}</span>
                {sess.isLive && !sess.isCurrent && (
                  <button
                    type="button"
                    disabled={revokingSid === sess.sid}
                    onClick={(e) =>
                      setPendingRevokeSession({
                        sid: sess.sid,
                        deviceLabel: sess.device,
                        anchorEl: e.currentTarget,
                      })
                    }
                    className="h-7 px-2.5 rounded-lg border border-rose-200/80 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Revoke
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Enterprise IP Allowlist & SSO (OIDC / SAML) */}
      <form
        onSubmit={(e) => void handleSaveSecurityPolicy(e)}
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-white/[0.08]">
          <div>
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                Enterprise IP Allowlist &amp; SSO (OIDC / SAML)
              </h4>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Restrict tenant access to approved CIDR ranges and configure single sign-on metadata
            </p>
          </div>
          <TahoeSwitch
            checked={policyState.enforceIpAllowlist}
            label="Enforce IP Allowlist"
            size="regular"
            accent="teal"
            onChange={(next) => setPolicyState((p) => ({ ...p, enforceIpAllowlist: next }))}
          />
        </div>

        {policyNotice && (
          <div
            className={`p-2.5 rounded-xl text-xs font-semibold ${
              policyNotice.type === 'success'
                ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20'
                : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/20'
            }`}
          >
            {policyNotice.text}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="space-y-1 sm:col-span-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Allowed IPv4 / CIDR Ranges (comma or newline separated; loopback always permitted)
            </label>
            <textarea
              rows={2}
              value={cidrText}
              onChange={(e) => setCidrText(e.target.value)}
              placeholder="203.0.113.0/24&#10;198.51.100.42"
              className="w-full rounded-xl px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/[0.1] text-slate-900 dark:text-zinc-100 outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">SSO Protocol</label>
            <SalonSelect
              value={policyState.ssoProvider}
              onValueChange={(v) =>
                setPolicyState((p) => ({ ...p, ssoProvider: v as 'none' | 'oidc' | 'saml' }))
              }
              className="w-full h-9 rounded-xl px-3 text-xs bg-slate-50 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/[0.1] text-slate-900 dark:text-zinc-100"
            >
              <option value="none">Disabled</option>
              <option value="oidc">OpenID Connect (OIDC)</option>
              <option value="saml">SAML 2.0</option>
            </SalonSelect>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Issuer / Metadata URL (HTTPS)</label>
            <input
              value={policyState.ssoIssuerUrl}
              onChange={(e) => setPolicyState((p) => ({ ...p, ssoIssuerUrl: e.target.value }))}
              placeholder="https://accounts.google.com"
              className="w-full h-9 rounded-xl px-3 text-xs bg-slate-50 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/[0.1] text-slate-900 dark:text-zinc-100 outline-none"
            />
          </div>

          {policyState.ssoProvider === 'oidc' && (
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">OIDC Client ID</label>
              <input
                value={policyState.ssoClientId}
                onChange={(e) => setPolicyState((p) => ({ ...p, ssoClientId: e.target.value }))}
                placeholder="client_id..."
                className="w-full h-9 rounded-xl px-3 text-xs font-mono bg-slate-50 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/[0.1] text-slate-900 dark:text-zinc-100 outline-none"
              />
            </div>
          )}

          {policyState.ssoProvider === 'saml' && (
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">SAML Entity ID</label>
              <input
                value={policyState.ssoEntityId}
                onChange={(e) => setPolicyState((p) => ({ ...p, ssoEntityId: e.target.value }))}
                placeholder="urn:example:idp"
                className="w-full h-9 rounded-xl px-3 text-xs font-mono bg-slate-50 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/[0.1] text-slate-900 dark:text-zinc-100 outline-none"
              />
            </div>
          )}
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={savingPolicy}
            className="h-8 px-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {savingPolicy ? 'Saving' : 'Save Enterprise Policy'}
          </button>
        </div>
      </form>

      <TahoeConfirmPopover
        open={Boolean(pendingRevokeSession)}
        anchorEl={pendingRevokeSession?.anchorEl ?? null}
        title="Revoke login session?"
        description={`"${pendingRevokeSession?.deviceLabel || ''}" will be signed out immediately on its next request.`}
        confirmLabel="Revoke Session"
        tone="danger"
        isBusy={revokingSid !== null}
        onCancel={() => setPendingRevokeSession(null)}
        onConfirm={() => {
          if (pendingRevokeSession) {
            void handleRevokeSession(pendingRevokeSession.sid);
          }
        }}
      />

      {/* Read-Only PII Unmask Audit Trail (omitted in Wedding OS where ID proofs use Wedding Retention Vault) */}
      {activeVertical !== 'wedding_os' && (
        <div
          data-settings-anchor="security-pii-audit"
          className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />
                <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                  PII Unmask Audit Trail
                </h4>
                {unmaskTotal > 0 && (
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
                    ({unmaskTotal})
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Immutable read-only log of staff reveals for masked phone numbers and PII/PHI fields
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadUnmaskAuditLogs()}
              disabled={loadingUnmaskLogs}
              className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 hover:bg-slate-200/70 dark:hover:bg-white/10 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${loadingUnmaskLogs ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {unmaskLogsError && (
            <div className="px-3 py-2 rounded-xl text-xs font-medium bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/20 text-amber-900 dark:text-amber-200">
              {unmaskLogsError}
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/40 dark:bg-white/[0.02]">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/90 dark:bg-white/[0.04] text-slate-600 dark:text-zinc-400 border-b border-slate-200/80 dark:border-white/[0.08]">
                  <th className="px-3 py-2.5 text-center align-middle font-semibold text-[11px] whitespace-nowrap">
                    Timestamp
                  </th>
                  <th className="px-3 py-2.5 text-center align-middle font-semibold text-[11px] whitespace-nowrap">
                    Staff Member
                  </th>
                  <th className="px-3 py-2.5 text-center align-middle font-semibold text-[11px] whitespace-nowrap">
                    Field Type
                  </th>
                  <th className="px-3 py-2.5 text-center align-middle font-semibold text-[11px] whitespace-nowrap">
                    Customer Ref
                  </th>
                  <th className="px-3 py-2.5 text-center align-middle font-semibold text-[11px] whitespace-nowrap">
                    Reason &amp; IP
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                {loadingUnmaskLogs ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-3 py-6 text-center text-xs text-slate-500 dark:text-zinc-400"
                    >
                      Loading PII unmask audit trail
                    </td>
                  </tr>
                ) : unmaskLogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-3 py-6 text-center text-xs text-slate-500 dark:text-zinc-400"
                    >
                      No PII unmask events recorded yet
                    </td>
                  </tr>
                ) : (
                  unmaskLogs.map((entry) => (
                    <tr
                      key={entry._id}
                      className="hover:bg-white/80 dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="px-3 py-2.5 text-center align-middle text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                        {new Date(entry.createdAt).toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-left align-middle font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                        {entry.userName || 'Unknown Staff'}
                      </td>
                      <td className="px-3 py-2.5 text-center align-middle">
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-zinc-200">
                          {entry.fieldType || 'all'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center align-middle font-mono text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                        {entry.customerId ? String(entry.customerId).slice(-8) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-left align-middle text-[11px] text-slate-600 dark:text-zinc-300 whitespace-normal break-words">
                        <div>{entry.reason || 'Manual unmask reveal'}</div>
                        {entry.ip && (
                          <div className="text-[10.5px] font-mono text-slate-400 dark:text-zinc-500 tabular-nums">
                            IP: {entry.ip}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

interface TenantOperationalSettingsPayload {
  settings: {
    slaThresholdMinutes: number;
    slaAlertsEnabled?: boolean;
    slaEscalationPhone?: string;
    autoAssignPolicy: 'round_robin' | 'manual' | 'skill_based';
    roundRobinOnlineOnly?: boolean;
    slaAutoReassignEnabled?: boolean;
    slaReassignMinutes?: number;
    missedCallWhatsappFallbackEnabled?: boolean;
    multiNumberEnabled?: boolean;
    leadAssignmentEnabled?: boolean;
    chatVisibilityMode?: 'all_team' | 'assigned_and_collaborating' | 'assigned_and_unassigned' | 'channel_only';
    humanTakeoverMuteMinutes: number;
    afterHoursAutoReplyEnabled: boolean;
    afterHoursMessage: string;
    twoFactorEnabled: boolean;
    supportAccessAllowed: boolean;
    salonPolicy?: SalonPolicy;
    weeklyOffDays: number[];
    holidays: SalonHoliday[];
    defaultSlotDurationMinutes: number;
    defaultCapacityCount: number;
    businessHours: {
      start: string;
      end: string;
      timezone: string;
    };
  };
  aiConfig: {
    enabled: boolean;
    provider: 'gemini' | 'groq' | 'openai' | 'anthropic' | 'custom';
    model: string;
    customEndpoint: string;
    customApiKey?: string;
    hasCustomApiKey?: boolean;
    systemPromptOverride: string;
    knowledgeBaseText: string;
    temperature: number;
    maxTokens: number;
    contextMessageCount: number;
    replyDelaySeconds: number;
    humanProxyEnabled: boolean;
    humanProxyDraftOnly: boolean;
    tonePreset: 'warm_concierge' | 'clinical_professional' | 'consultative_sales' | 'crisp_direct';
    responseLength: 'short' | 'balanced' | 'detailed';
    habits: string[];
    customHabitsText: string;
    extraKnowledge: Array<{
      id: string;
      title: string;
      category: string;
      content: string;
      enabled: boolean;
    }>;
  };
  paymentGateways: {
    upiDirect: {
      enabled: boolean;
      vpa: string;
      payeeName: string;
    };
    razorpay: {
      enabled: boolean;
      keyId: string;
      keySecret?: string;
      webhookSecret?: string;
      keySecretMasked?: string;
      webhookSecretMasked?: string;
    };
  };
  invoicing: {
    gstin: string;
    legalName: string;
    address: string;
    phone: string;
    email: string;
    invoicePrefix: string;
    defaultTaxRate: number;
    receiptFooterText: string;
    reviewUrl?: string;
  };
  unimplementedSalonPolicyKeys?: string[];
}

function useTenantOperationalSettings(tenant: Tenant | null) {
  const { selectedBranchId } = useBranch();
  const tenantSlug = tenant?.slug || tenant?.id || 'tharo-demo';
  const [data, setData] = useState<TenantOperationalSettingsPayload>({
    settings: {
      slaThresholdMinutes: 15,
      autoAssignPolicy: 'round_robin',
      roundRobinOnlineOnly: false,
      slaAutoReassignEnabled: false,
      slaReassignMinutes: 5,
      missedCallWhatsappFallbackEnabled: true,
      multiNumberEnabled: false,
      leadAssignmentEnabled: false,
      chatVisibilityMode: 'all_team',
      humanTakeoverMuteMinutes: 45,
      afterHoursAutoReplyEnabled: false,
      afterHoursMessage: '',
      twoFactorEnabled: false,
      supportAccessAllowed: false,
      salonPolicy: DEFAULT_SALON_POLICY,
      weeklyOffDays: [0],
      holidays: [],
      defaultSlotDurationMinutes: 30,
      defaultCapacityCount: 3,
      businessHours: { start: '09:00', end: '20:00', timezone: 'Asia/Kolkata' }
    },
    aiConfig: {
      enabled: true,
      provider: 'gemini',
      model: '',
      customEndpoint: '',
      customApiKey: '',
      hasCustomApiKey: false,
      systemPromptOverride: '',
      knowledgeBaseText: '',
      temperature: 0.2,
      maxTokens: 220,
      contextMessageCount: 6,
      replyDelaySeconds: 3,
      humanProxyEnabled: true,
      humanProxyDraftOnly: false,
      tonePreset: 'warm_concierge',
      responseLength: 'short',
      habits: ['match_language', 'booking_nudge', 'no_unlisted_discounts'],
      customHabitsText: '',
      extraKnowledge: []
    },
    paymentGateways: {
      upiDirect: { enabled: true, vpa: '', payeeName: tenant?.name || '' },
      razorpay: { enabled: false, keyId: '', keySecret: '', webhookSecret: '' }
    },
    invoicing: {
      gstin: '',
      legalName: tenant?.name || '',
      address: '',
      phone: '',
      email: '',
      invoicePrefix: 'TH-INV',
      defaultTaxRate: 18,
      receiptFooterText: ''
    },
    unimplementedSalonPolicyKeys: [...DEFAULT_UNIMPLEMENTED_SALON_POLICY_KEYS],
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        const branchQs = selectedBranchId ? `?branchId=${encodeURIComponent(selectedBranchId)}` : '';
        const res = await apiClient<Partial<TenantOperationalSettingsPayload>>(
          `/api/tenants/${encodeURIComponent(tenantSlug)}/settings${branchQs}`
        );
        if (!mounted || !res) return;
        setFeedback((prev) => (prev?.text.includes('Could not load saved settings') ? null : prev));
        setData((prev) => {
          const incomingPolicy = res.settings?.salonPolicy;
          const mergedPolicy: SalonPolicy = {
            ...DEFAULT_SALON_POLICY,
            ...(incomingPolicy || {}),
            roleMaxDiscountPct: {
              ...DEFAULT_SALON_POLICY.roleMaxDiscountPct,
              ...(incomingPolicy?.roleMaxDiscountPct || {}),
            },
            tierThresholds: {
              ...DEFAULT_SALON_POLICY.tierThresholds,
              ...(incomingPolicy?.tierThresholds || {}),
            },
            tierAutoDiscounts: {
              ...DEFAULT_SALON_POLICY.tierAutoDiscounts,
              ...(incomingPolicy?.tierAutoDiscounts || {}),
            },
            whatsappQuietHours: {
              ...DEFAULT_SALON_POLICY.whatsappQuietHours,
              ...(incomingPolicy?.whatsappQuietHours || {}),
            },
            notificationTemplateMap: {
              ...DEFAULT_SALON_POLICY.notificationTemplateMap,
              ...(incomingPolicy?.notificationTemplateMap || {}),
            },
          };
          return {
            settings: {
              ...prev.settings,
              ...(res.settings || {}),
              salonPolicy: mergedPolicy,
              businessHours: { ...prev.settings.businessHours, ...(res.settings?.businessHours || {}) }
            },
            aiConfig: { ...prev.aiConfig, ...(res.aiConfig || {}), customApiKey: '' },
            paymentGateways: {
              upiDirect: { ...prev.paymentGateways.upiDirect, ...(res.paymentGateways?.upiDirect || {}) },
              razorpay: {
                ...prev.paymentGateways.razorpay,
                ...(res.paymentGateways?.razorpay || {}),
                keySecret: '',
                webhookSecret: ''
              }
            },
            invoicing: { ...prev.invoicing, ...(res.invoicing || {}) },
            unimplementedSalonPolicyKeys: Array.isArray(res.unimplementedSalonPolicyKeys)
              ? res.unimplementedSalonPolicyKeys
              : prev.unimplementedSalonPolicyKeys,
          };
        });
      } catch (err: unknown) {
        if (!mounted) return;
        const msg = err instanceof Error ? err.message : '';
        setFeedback({
          type: 'error',
          text: msg ? `Could not load saved settings (${msg}). Showing current defaults.` : 'Could not load saved settings. Showing current defaults.'
        });
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [tenantSlug, selectedBranchId]);

  const saveSection = async (patch: Record<string, unknown>, successMessage: string): Promise<boolean> => {
    setSaving(true);
    setFeedback(null);
    try {
      await apiClient(`/api/tenants/${encodeURIComponent(tenantSlug)}/settings`, {
        method: 'PUT',
        body: JSON.stringify({ ...patch, branchId: selectedBranchId })
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('salon-data-updated'));
        window.dispatchEvent(new Event('tharo:metadata_updated'));
      }
      setFeedback({ type: 'success', text: successMessage });
      setTimeout(() => setFeedback(null), 4000);
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not save settings';
      setFeedback({ type: 'error', text: msg });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const saveSalonPolicyPatch = async (
    patch: Partial<SalonPolicy>,
    successMessage: string
  ): Promise<boolean> => {
    const ok = await saveSection({ settings: { salonPolicy: patch } }, successMessage);
    if (ok) {
      setData((prev) => {
        const cur = prev.settings.salonPolicy || DEFAULT_SALON_POLICY;
        const nextPolicy: SalonPolicy = {
          ...cur,
          ...patch,
          roleMaxDiscountPct: {
            ...cur.roleMaxDiscountPct,
            ...(patch.roleMaxDiscountPct || {}),
          },
          tierThresholds: {
            ...cur.tierThresholds,
            ...(patch.tierThresholds || {}),
          },
          tierAutoDiscounts: {
            ...cur.tierAutoDiscounts,
            ...(patch.tierAutoDiscounts || {}),
          },
          whatsappQuietHours: {
            ...cur.whatsappQuietHours,
            ...(patch.whatsappQuietHours || {}),
          },
          notificationTemplateMap: {
            ...cur.notificationTemplateMap,
            ...(patch.notificationTemplateMap || {}),
          },
        };
        return {
          ...prev,
          settings: { ...prev.settings, salonPolicy: nextPolicy },
        };
      });
    }
    return ok;
  };

  return { data, setData, loading, saving, feedback, saveSection, saveSalonPolicyPatch };
}

const SETTINGS_FIELD_CLASS =
  'w-full px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/[0.10] bg-white/82 dark:bg-white/[0.06] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400/70 dark:focus:border-white/25 focus:ring-1 focus:ring-slate-400/40';

function SettingsSwitch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return <TahoeSwitch checked={checked} onChange={onChange} label={label} size="regular" disabled={disabled} />;
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. SECTION: AI RECEPTIONIST & AUTO-REPLY SETTINGS
// ─────────────────────────────────────────────────────────────────────────────
const AI_HABIT_OPTIONS: Array<{ id: string; label: string; hint: string }> = [
  { id: 'match_language', label: 'Match Customer Language', hint: 'Auto-reply in English or Hinglish matching client' },
  { id: 'use_first_name', label: 'Greet by First Name', hint: 'Address repeat clients warmly by name' },
  { id: 'max_3_sentences', label: 'Keep Under 3 Sentences', hint: 'Ultra-crisp WhatsApp-friendly messages' },
  { id: 'booking_nudge', label: 'End With Booking Nudge', hint: 'Invite user to lock a slot or callback' },
  { id: 'no_unlisted_discounts', label: 'No Unlisted Discounts', hint: 'Escalate custom discount requests to staff' },
  { id: 'clarify_before_escalate', label: 'Clarify Before Escalating', hint: 'Ask 1 quick question when intent is vague' },
  { id: 'use_light_emojis', label: 'Light Emojis', hint: 'Warm friendly touch (max 1 emoji)' },
  { id: 'formal_zero_emojis', label: 'Formal (Zero Emojis)', hint: 'Executive/clinical wording only' }
];

function getStarterKnowledgeBase(vertical?: string): string {
  const v = String(vertical || '').toLowerCase();
  if (v === 'real_estate' || v === 'developer_os' || v === 'broker_os') {
    return `PROJECT & BROKERAGE KNOWLEDGE BASE:
- Site Visits: Daily guided walkthroughs from 10:00 AM to 6:30 PM with prior appointment.
- Documents Required for EOI / Allotment: PAN Card, Aadhaar, and booking cheque/RTGS details.
- Guardrails: Share only RERA-approved carpet area, floor plans, and official payment schedule slabs.`;
  }
  if (v === 'dental' || v === 'clinic') {
    return `CLINIC KNOWLEDGE BASE:
- Consultation Timings: Mon-Sat 9:30 AM - 8:00 PM.
- Services & Consultation: Comprehensive Consultation & Assessment ₹500 · Preventive Care & Hygiene ₹1,500 · Restorative Procedures starting ₹4,500.
- Parking & Insurance: Basement visitor parking available. Cashless reimbursement invoices provided for all treatments.`;
  }
  return `SALON STUDIO KNOWLEDGE BASE:
- Opening Hours: 10:00 AM - 8:30 PM (Open Tuesday - Sunday, Closed Monday unless festive week).
- Signature Treatments: Haircut & Blowdry starting ₹999 · Keratin Smoothing starting ₹4,500 · Global Color & Balayage starting ₹5,200 · Bridal Trial ₹3,500.
- Parking & Arrival: Complimentary valet parking available at front gate. Please arrive 10 mins early for color consultations.
- Rescheduling Policy: Free rescheduling up to 4 hours prior to slot time.`;
}

function SectionAIReceptionist({
  tenant,
  onOpenAiKeys
}: {
  tenant: Tenant | null;
  onOpenAiKeys?: () => void;
}) {
  const { terminology, activeVertical } = useBranch();
  const { data, setData, loading, saving, feedback, saveSection, saveSalonPolicyPatch } = useTenantOperationalSettings(tenant);

  // Extra Business Knowledge Draft
  const [extraTitle, setExtraTitle] = useState('');
  const [extraCategory, setExtraCategory] = useState('Pricing & Offers');
  const [extraContent, setExtraContent] = useState('');

  // Live Brain Test Sandbox
  const [testQuestion, setTestQuestion] = useState('What are your timings, consultation charges, and parking availability?');
  const [isTestingBrain, setIsTestingBrain] = useState(false);
  const [testResult, setTestResult] = useState<{ replyText: string; provider: string; model: string; contextMessageCount: number } | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  const handleToggleHabit = (habitId: string) => {
    setData((prev) => {
      const current = Array.isArray(prev.aiConfig.habits) ? prev.aiConfig.habits : [];
      let next = current.includes(habitId)
        ? current.filter((h) => h !== habitId)
        : [...current, habitId];
      // Keep emoji habits mutually exclusive
      if (habitId === 'formal_zero_emojis' && next.includes('formal_zero_emojis')) {
        next = next.filter((h) => h !== 'use_light_emojis');
      } else if (habitId === 'use_light_emojis' && next.includes('use_light_emojis')) {
        next = next.filter((h) => h !== 'formal_zero_emojis');
      }
      return {
        ...prev,
        aiConfig: { ...prev.aiConfig, habits: next }
      };
    });
  };

  const handleAddExtraKnowledge = () => {
    if (!extraTitle.trim() || !extraContent.trim()) return;
    setData((prev) => ({
      ...prev,
      aiConfig: {
        ...prev.aiConfig,
        extraKnowledge: [
          ...(prev.aiConfig.extraKnowledge || []),
          {
            id: `kb_${Date.now()}`,
            title: extraTitle.trim(),
            category: extraCategory.trim() || 'General',
            content: extraContent.trim(),
            enabled: true
          }
        ]
      }
    }));
    setExtraTitle('');
    setExtraContent('');
  };

  const handleTestAiBrain = async () => {
    if (!tenant?.slug && !tenant?.id) return;
    if (!testQuestion.trim()) return;
    setIsTestingBrain(true);
    setTestError(null);
    try {
      const slug = tenant.slug || tenant.id;
      const res = await apiClient<{ replyText: string; provider: string; model: string; contextMessageCount: number }>(
        `/api/tenants/${encodeURIComponent(slug)}/test-ai-brain`,
        {
          method: 'POST',
          body: JSON.stringify({
            question: testQuestion.trim(),
            aiConfig: {
              ...data.aiConfig,
              customApiKey: data.aiConfig.customApiKey || undefined
            }
          })
        }
      );
      setTestResult(res);
    } catch (err: unknown) {
      setTestError(err instanceof Error ? err.message : 'Failed to test AI Brain');
    } finally {
      setIsTestingBrain(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSection(
      {
        aiConfig: {
          enabled: data.aiConfig.enabled,
          provider: data.aiConfig.provider,
          model: data.aiConfig.model,
          customEndpoint: data.aiConfig.customEndpoint,
          ...(data.aiConfig.customApiKey ? { customApiKey: data.aiConfig.customApiKey } : {}),
          systemPromptOverride: data.aiConfig.systemPromptOverride,
          knowledgeBaseText: data.aiConfig.knowledgeBaseText,
          temperature: data.aiConfig.temperature,
          maxTokens: data.aiConfig.maxTokens,
          contextMessageCount: data.aiConfig.contextMessageCount,
          replyDelaySeconds: data.aiConfig.replyDelaySeconds,
          humanProxyEnabled: data.aiConfig.humanProxyEnabled,
          humanProxyDraftOnly: data.aiConfig.humanProxyDraftOnly,
          tonePreset: data.aiConfig.tonePreset,
          responseLength: data.aiConfig.responseLength,
          habits: data.aiConfig.habits,
          customHabitsText: data.aiConfig.customHabitsText,
          extraKnowledge: data.aiConfig.extraKnowledge
        },
        settings: {
          humanTakeoverMuteMinutes: data.settings.humanTakeoverMuteMinutes,
          afterHoursAutoReplyEnabled: data.settings.afterHoursAutoReplyEnabled,
          afterHoursMessage: data.settings.afterHoursMessage
        }
      },
      'Pipo context, habits & knowledge base saved'
    );
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSave} className="space-y-4">
      {onOpenAiKeys && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50/95 dark:bg-white/[0.04] border border-slate-200/85 dark:border-white/[0.10] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Key className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400 shrink-0" />
              <span>AI Keys &amp; Agent Studio</span>
            </div>
            <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
              Use Pipo Default AI (Built-in Credits) or bring your own OpenAI, Anthropic, Gemini, or Groq key at 0 credits, plus multi-turn Playground &amp; Usage telemetry
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenAiKeys()}
            className="h-8 px-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
          >
            <Key className="w-3.5 h-3.5" />
            <span>Manage Custom AI Keys, Playground &amp; Usage</span>
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20'
              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/20'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1. Pipo Context Management, Wait Time & Human Proxy Toggle */}
      <div
        data-settings-anchor="pipo-context"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
              <Sparkles className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />
              <span>Pipo Context, Wait Time &amp; Human Proxy</span>
              <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-300 tabular-nums">
                1 Cr / sent AI reply
              </span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Control conversation memory depth, reply pacing delay, and human proxy takeover for {terminology.customerLabelPlural.toLowerCase()}
            </p>
          </div>
          <SettingsSwitch
            checked={data.aiConfig.enabled}
            onChange={(val) => setData((prev) => ({ ...prev, aiConfig: { ...prev.aiConfig, enabled: val } }))}
            label="Toggle AI Auto-Reply"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Context Message Count
            </label>
            <SalonSelect
              aria-label="Context Message Count"
              value={String(data.aiConfig.contextMessageCount ?? 6)}
              disabled={loading}
              onValueChange={(val) =>
                setData((prev) => ({
                  ...prev,
                  aiConfig: { ...prev.aiConfig, contextMessageCount: Number(val) }
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            >
              <option value="2">Last 2 messages (Minimal)</option>
              <option value="4">Last 4 messages</option>
              <option value="6">Last 6 messages (Default)</option>
              <option value="10">Last 10 messages</option>
              <option value="15">Last 15 messages</option>
              <option value="20">Last 20 messages</option>
              <option value="30">Last 30 messages (Deep memory)</option>
            </SalonSelect>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Wait Time Before Reply
            </label>
            <SalonSelect
              aria-label="Wait Time Before Reply"
              value={String(data.aiConfig.replyDelaySeconds ?? 3)}
              disabled={loading}
              onValueChange={(val) =>
                setData((prev) => ({
                  ...prev,
                  aiConfig: { ...prev.aiConfig, replyDelaySeconds: Number(val) }
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            >
              <option value="0">0s (Instant)</option>
              <option value="3">3s (Default · Batch rapid texts)</option>
              <option value="5">5s (Natural pause)</option>
              <option value="10">10s (Wait for multi-message)</option>
              <option value="15">15s</option>
              <option value="30">30s</option>
            </SalonSelect>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Human Proxy Mute Window
            </label>
            <SalonSelect
              aria-label="Human Proxy Mute Window"
              value={String(data.settings.humanTakeoverMuteMinutes)}
              disabled={loading || !data.aiConfig.humanProxyEnabled}
              onValueChange={(val) =>
                setData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, humanTakeoverMuteMinutes: Number(val) }
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            >
              <option value="0">0 — Manual only (no auto-resume)</option>
              <option value="15">15 minutes</option>
              <option value="30">30 minutes</option>
              <option value="45">45 minutes (Default)</option>
              <option value="60">60 minutes</option>
              <option value="120">120 minutes</option>
            </SalonSelect>
            <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1">
              Choose 0 to keep Pipo paused until staff manually switches a thread back to Pipo 24×7.
            </p>
          </div>
        </div>

        {/* Human Proxy Toggles */}
        <div className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                <span>Human Proxy Mode (Auto-Pause on Staff Reply)</span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-emerald-500/12 text-[#0f766e] dark:text-teal-300 tabular-nums">
                  0 Cr while paused
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                When enabled, any human message sent from Inbox or WhatsApp Mobile pauses Pipo automatically for the mute window
              </div>
            </div>
            <SettingsSwitch
              checked={data.aiConfig.humanProxyEnabled !== false}
              onChange={(val) =>
                setData((prev) => ({
                  ...prev,
                  aiConfig: { ...prev.aiConfig, humanProxyEnabled: val }
                }))
              }
              label="Toggle Human Proxy Mode"
            />
          </div>

          {data.aiConfig.humanProxyEnabled !== false && (
            <div className="flex items-center justify-between gap-4 pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08]">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                  <span>Human Approval Draft-Only Mode</span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-zinc-300 tabular-nums">
                    0 Cr (Draft-only)
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                  Save Pipo replies as internal yellow draft notes in chat instead of sending automatically to customers
                </div>
              </div>
              <SettingsSwitch
                checked={Boolean(data.aiConfig.humanProxyDraftOnly)}
                onChange={(val) =>
                  setData((prev) => ({
                    ...prev,
                    aiConfig: { ...prev.aiConfig, humanProxyDraftOnly: val }
                  }))
                }
                label="Toggle Human Approval Draft Mode"
              />
            </div>
          )}
        </div>
      </div>

      {/* 2. Configure AI Habits & Personality */}
      <div
        data-settings-anchor="pipo-habits"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div>
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
            <Sliders className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />
            <span>AI Habits &amp; Behavior</span>
          </h4>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Choose communication habits, tone preset, reply length, and model provider
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Tone Preset
            </label>
            <SalonSelect
              aria-label="Tone Preset"
              value={data.aiConfig.tonePreset || 'warm_concierge'}
              disabled={loading}
              onValueChange={(val) =>
                setData((prev) => ({
                  ...prev,
                  aiConfig: {
                    ...prev.aiConfig,
                    tonePreset: val as TenantOperationalSettingsPayload['aiConfig']['tonePreset'],
                  },
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            >
              <option value="warm_concierge">Warm Concierge</option>
              <option value="clinical_professional">Clinical Professional</option>
              <option value="consultative_sales">Consultative Advisor</option>
              <option value="crisp_direct">Crisp &amp; Direct</option>
            </SalonSelect>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Response Length
            </label>
            <SalonSegmentedControl
              layoutId="ai-response-length"
              ariaLabel="Response Length"
              value={data.aiConfig.responseLength || 'short'}
              onChange={(val) =>
                setData((prev) => ({
                  ...prev,
                  aiConfig: {
                    ...prev.aiConfig,
                    responseLength: val as TenantOperationalSettingsPayload['aiConfig']['responseLength'],
                  },
                }))
              }
              options={[
                { value: 'short', label: 'Short' },
                { value: 'balanced', label: 'Balanced' },
                { value: 'detailed', label: 'Detailed' }
              ]}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              AI Model Provider
            </label>
            <SalonSelect
              aria-label="AI Model Provider"
              value={data.aiConfig.provider}
              disabled={loading}
              onValueChange={(nextProvider) =>
                setData((prev) => ({
                  ...prev,
                  aiConfig: {
                    ...prev.aiConfig,
                    provider: nextProvider as 'gemini' | 'groq' | 'openai' | 'anthropic' | 'custom'
                  }
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            >
              <option value="gemini">Pipo Default AI (Built-in Credits)</option>
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic (Claude)</option>
              <option value="groq">Groq (Llama 3.3 70B Backup)</option>
              <option value="custom">Custom Endpoint</option>
            </SalonSelect>
          </div>
        </div>

        {data.aiConfig.provider === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                Custom Endpoint URL
              </label>
              <input
                type="url"
                disabled={loading}
                value={data.aiConfig.customEndpoint}
                onChange={(e) =>
                  setData((prev) => ({
                    ...prev,
                    aiConfig: { ...prev.aiConfig, customEndpoint: e.target.value }
                  }))
                }
                placeholder="https://api.example.com/v1/chat/completions"
                className={SETTINGS_FIELD_CLASS}
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                Custom Model Identifier
              </label>
              <input
                type="text"
                disabled={loading}
                value={/^gemini-3\.1/i.test(data.aiConfig.model || '') ? '' : data.aiConfig.model}
                onChange={(e) =>
                  setData((prev) => ({
                    ...prev,
                    aiConfig: { ...prev.aiConfig, model: e.target.value }
                  }))
                }
                placeholder="gpt-4o-mini / custom-model"
                className={SETTINGS_FIELD_CLASS}
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                Custom API Key
              </label>
              <input
                type="password"
                disabled={loading}
                value={data.aiConfig.customApiKey || ''}
                onChange={(e) =>
                  setData((prev) => ({
                    ...prev,
                    aiConfig: { ...prev.aiConfig, customApiKey: e.target.value }
                  }))
                }
                placeholder={data.aiConfig.hasCustomApiKey ? 'Stored on server — enter to replace' : 'sk-...'}
                className={SETTINGS_FIELD_CLASS}
              />
            </div>
          </div>
        )}

        {/* Active Habits Selector */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
            Active Response Habits
          </div>
          <div className="flex flex-wrap gap-1.5">
            {AI_HABIT_OPTIONS.map((habit) => {
              const active = (data.aiConfig.habits || []).includes(habit.id);
              return (
                <button
                  key={habit.id}
                  type="button"
                  onClick={() => handleToggleHabit(habit.id)}
                  title={habit.hint}
                  className={`px-2.5 py-1.5 rounded-xl text-[11.5px] font-semibold border transition cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#0f766e]/12 dark:bg-teal-500/20 border-[#0f766e]/40 dark:border-teal-400/50 text-[#0f766e] dark:text-teal-300'
                      : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {active && <Check className="w-3 h-3 shrink-0" />}
                  <span>{habit.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Custom Habits &amp; Do&apos;s / Don&apos;ts
            </label>
            <textarea
              rows={3}
              disabled={loading}
              value={data.aiConfig.customHabitsText || ''}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  aiConfig: { ...prev.aiConfig, customHabitsText: e.target.value }
                }))
              }
              placeholder={`e.g. Always mention complimentary valet parking. Never confirm walk-ins on Mondays without checking the lead ${terminology.staffLabel.toLowerCase()}.`}
              className={SETTINGS_FIELD_CLASS}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Custom System Prompt Override (Optional)
            </label>
            <textarea
              rows={3}
              disabled={loading}
              value={data.aiConfig.systemPromptOverride}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  aiConfig: { ...prev.aiConfig, systemPromptOverride: e.target.value }
                }))
              }
              placeholder={`Leave blank to use default Tharo persona for ${terminology.customerLabelPlural.toLowerCase()}`}
              className={SETTINGS_FIELD_CLASS}
            />
          </div>
        </div>
      </div>

      {/* 3. AI Brain & Extra Business Knowledge */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
              <Brain className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />
              <span>AI Brain &amp; Business Knowledge</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Paste your full company handbook/FAQs and add modular business facts Pipo should reference verbatim
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setData((prev) => ({
                ...prev,
                aiConfig: {
                  ...prev.aiConfig,
                  knowledgeBaseText: prev.aiConfig.knowledgeBaseText?.trim()
                    ? `${prev.aiConfig.knowledgeBaseText.trim()}\n\n${getStarterKnowledgeBase(activeVertical)}`
                    : getStarterKnowledgeBase(activeVertical)
                }
              }))
            }
            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-white/[0.08] hover:bg-slate-200/80 dark:hover:bg-white/[0.14] text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
          >
            Insert Starter Template
          </button>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
              Pasted Master Knowledge Base
            </label>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {(data.aiConfig.knowledgeBaseText || '').length.toLocaleString()} / 50,000 chars
            </span>
          </div>
          <textarea
            rows={5}
            disabled={loading}
            value={data.aiConfig.knowledgeBaseText}
            onChange={(e) =>
              setData((prev) => ({
                ...prev,
                aiConfig: { ...prev.aiConfig, knowledgeBaseText: e.target.value }
              }))
            }
            placeholder="Paste services, pricing slabs, policies, locations, doctor/stylist bios, parking info, and FAQs here"
            className={SETTINGS_FIELD_CLASS}
          />
        </div>

        {/* Modular Extra Business Knowledge Blocks */}
        <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2.5">
          <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
            <span>Extra Business Knowledge Cards ({(data.aiConfig.extraKnowledge || []).length})</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
            <input
              type="text"
              value={extraTitle}
              onChange={(e) => setExtraTitle(e.target.value)}
              placeholder="Topic title (e.g. Festive Package Rules)"
              className={`${SETTINGS_FIELD_CLASS} sm:col-span-5`}
            />
            <div className="sm:col-span-4">
              <SalonSelect
                aria-label="Knowledge Category"
                value={extraCategory}
                onValueChange={(val) => setExtraCategory(val)}
                className={SETTINGS_FIELD_CLASS}
              >
                <option value="Pricing & Offers">Pricing &amp; Offers</option>
                <option value="Policies & Rules">Policies &amp; Rules</option>
                <option value="Branch & Parking">Branch &amp; Parking</option>
                <option value="Team & Specialists">Team &amp; Specialists</option>
                <option value="General">General</option>
              </SalonSelect>
            </div>
            <button
              type="button"
              onClick={handleAddExtraKnowledge}
              disabled={!extraTitle.trim() || !extraContent.trim()}
              className="sm:col-span-3 h-8 px-3 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] text-white text-xs font-semibold disabled:opacity-40 transition cursor-pointer flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Fact</span>
            </button>
            <textarea
              rows={2}
              value={extraContent}
              onChange={(e) => setExtraContent(e.target.value)}
              placeholder="Write the exact rule, FAQ answer, or business detail Pipo should know"
              className={`${SETTINGS_FIELD_CLASS} sm:col-span-12`}
            />
          </div>

          {(data.aiConfig.extraKnowledge || []).length > 0 && (
            <div className="space-y-1.5">
              {(data.aiConfig.extraKnowledge || []).map((item) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] flex items-start justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">{item.title}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-white/10 text-slate-500 dark:text-zinc-300">
                        {item.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5 whitespace-pre-wrap break-words">
                      {item.content}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <SettingsSwitch
                      checked={item.enabled !== false}
                      onChange={(next) =>
                        setData((prev) => ({
                          ...prev,
                          aiConfig: {
                            ...prev.aiConfig,
                            extraKnowledge: (prev.aiConfig.extraKnowledge || []).map((k) =>
                              k.id === item.id ? { ...k, enabled: next } : k
                            )
                          }
                        }))
                      }
                      label={`Toggle ${item.title}`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setData((prev) => ({
                          ...prev,
                          aiConfig: {
                            ...prev.aiConfig,
                            extraKnowledge: (prev.aiConfig.extraKnowledge || []).filter((k) => k.id !== item.id)
                          }
                        }))
                      }
                      className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer transition"
                      aria-label={`Delete ${item.title}`}
                      data-tahoe-tooltip="Delete knowledge note"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live AI Brain Sandbox Tester */}
        <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2">
          <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 flex-wrap">
            <Play className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
            <span>Test Pipo Brain &amp; Habits Live</span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-300 tabular-nums">
              0 Cr (Free Sandbox)
            </span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={testQuestion}
              onChange={(e) => setTestQuestion(e.target.value)}
              placeholder="Ask a sample customer question"
              className={SETTINGS_FIELD_CLASS}
            />
            <button
              type="button"
              disabled={isTestingBrain || !testQuestion.trim()}
              onClick={handleTestAiBrain}
              className="h-8 px-3.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold shrink-0 disabled:opacity-50 transition cursor-pointer"
            >
              {isTestingBrain ? 'Testing' : 'Test Brain'}
            </button>
          </div>

          {testError && (
            <div className="text-xs text-rose-600 dark:text-rose-400">{testError}</div>
          )}

          {testResult && (
            <div className="p-3 rounded-xl bg-emerald-50/75 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-700/40 text-xs space-y-1">
              <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#008069] dark:text-emerald-400 tabular-nums">
                <span>
                  Pipo Preview (
                  {!testResult.model || /^gemini-3\.1/i.test(testResult.model)
                    ? 'Pipo Default AI (Built-in Credits)'
                    : `${testResult.provider} · ${testResult.model}`}
                  )
                </span>
                <span>Context: {testResult.contextMessageCount} msgs</span>
              </div>
              <p className="text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                {testResult.replyText}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
              <span>After-Hours Auto-Responder</span>
              <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-lg bg-emerald-500/12 text-[#0f766e] dark:text-teal-300 tabular-nums">
                0 Cr (No AI cost)
              </span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              Send a custom reply outside working hours ({data.settings.businessHours.start} to {data.settings.businessHours.end})
            </p>
          </div>
          <SettingsSwitch
            checked={data.settings.afterHoursAutoReplyEnabled}
            onChange={(val) =>
              setData((prev) => ({
                ...prev,
                settings: { ...prev.settings, afterHoursAutoReplyEnabled: val }
              }))
            }
            label="Toggle After-Hours Auto-Responder"
          />
        </div>

        <textarea
          rows={2}
          disabled={loading}
          value={data.settings.afterHoursMessage}
          onChange={(e) =>
            setData((prev) => ({
              ...prev,
              settings: { ...prev.settings, afterHoursMessage: e.target.value }
            }))
          }
          placeholder="Thanks for messaging us. Our desk is closed right now and will respond as soon as we open."
          className={SETTINGS_FIELD_CLASS}
        />
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving || loading}
          className="h-8 px-4 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving' : 'Save AI Settings'}</span>
        </button>
      </div>
    </form>

    {activeVertical === 'salon' && (
      <SalonPipoGovernancePanel
        policy={data.settings.salonPolicy || DEFAULT_SALON_POLICY}
        unimplementedKeys={data.unimplementedSalonPolicyKeys}
        loading={loading}
        saving={saving}
        onSavePolicyPatch={saveSalonPolicyPatch}
      />
    )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 8. SECTION: PAYMENTS, UPI & GST INVOICING
// ─────────────────────────────────────────────────────────────────────────────
function SectionPaymentsGst({ tenant }: { tenant: Tenant | null }) {
  const { terminology, activeVertical } = useBranch();
  const { data, setData, loading, saving, feedback, saveSection, saveSalonPolicyPatch } = useTenantOperationalSettings(tenant);
  const [salonReviewUrl, setSalonReviewUrl] = useState<string | null>(null);
  const [reviewUrlDraft, setReviewUrlDraft] = useState<string | null>(null);
  const effectiveReviewUrl = reviewUrlDraft ?? salonReviewUrl ?? data.invoicing.reviewUrl ?? '';
  const [cashfree, setCashfree] = useState({
    enabled: false,
    environment: 'sandbox' as 'sandbox' | 'production',
    appId: '',
    secretKey: '',
    webhookSecret: '',
    whatsappPayConfigName: '',
    hasSecretKey: false,
    hasWebhookSecret: false,
  });
  const [phonepe, setPhonepe] = useState({
    enabled: false,
    environment: 'sandbox' as 'sandbox' | 'production',
    merchantId: '',
    saltKey: '',
    saltIndex: '1',
    hasSaltKey: false,
  });
  const [payu, setPayu] = useState({
    enabled: false,
    environment: 'sandbox' as 'sandbox' | 'production',
    merchantKey: '',
    merchantSalt: '',
    hasMerchantSalt: false,
  });
  const [stripe, setStripe] = useState({
    enabled: false,
    publishableKey: '',
    secretKey: '',
    webhookSecret: '',
    hasSecretKey: false,
    hasWebhookSecret: false,
  });
  const [bankDetails, setBankDetails] = useState({
    enabled: false,
    configured: false,
    accountHolderName: '',
    bankName: '',
    accountNumber: '',
    accountNumberMasked: '',
    hasAccountNumber: false,
    ifscCode: '',
    accountType: 'current' as 'current' | 'savings',
    branchName: '',
    settlementNote: '',
  });
  const [showAccountNumber, setShowAccountNumber] = useState(false);
  const [vaultLock, setVaultLock] = useState({
    locked: false,
    isEffectivelyLocked: false,
    isTemporarilyUnlocked: false,
    unlockedUntil: null as string | null,
    lockedAt: null as string | null,
    lockedByEmail: null as string | null,
  });
  const [showUnlockPrompt, setShowUnlockPrompt] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockTotpCode, setUnlockTotpCode] = useState('');
  const [vaultBusy, setVaultBusy] = useState(false);
  const [cashfreeNotice, setCashfreeNotice] = useState<string | null>(null);

  const isVaultLocked = vaultLock.isEffectivelyLocked;

  const refreshGatewayVaultConfig = useCallback(() => {
    return apiClient<{
      success?: boolean;
      vaultLock?: {
        locked?: boolean;
        isEffectivelyLocked?: boolean;
        isTemporarilyUnlocked?: boolean;
        unlockedUntil?: string | null;
        lockedAt?: string | null;
        lockedByEmail?: string | null;
      };
      bankDetails?: {
        enabled?: boolean;
        configured?: boolean;
        accountHolderName?: string;
        bankName?: string;
        accountNumberMasked?: string;
        hasAccountNumber?: boolean;
        ifscCode?: string;
        accountType?: 'current' | 'savings';
        branchName?: string;
        settlementNote?: string;
      };
      gateways?: {
        cashfree?: {
          enabled?: boolean;
          environment?: 'sandbox' | 'production';
          appId?: string;
          hasSecretKey?: boolean;
          hasWebhookSecret?: boolean;
          whatsappPayConfigName?: string;
        };
        phonepe?: {
          enabled?: boolean;
          environment?: 'sandbox' | 'production';
          merchantId?: string;
          saltIndex?: string;
          hasSaltKey?: boolean;
        };
        payu?: {
          enabled?: boolean;
          environment?: 'sandbox' | 'production';
          merchantKey?: string;
          hasMerchantSalt?: boolean;
        };
        stripe?: {
          enabled?: boolean;
          publishableKey?: string;
          hasSecretKey?: boolean;
          hasWebhookSecret?: boolean;
        };
      };
    }>('/api/payments/gateways/config').then((res) => {
      if (!res) return;
      const cf = res.gateways?.cashfree;
      if (cf) {
        setCashfree((prev) => ({
          ...prev,
          enabled: Boolean(cf.enabled),
          environment: cf.environment === 'production' ? 'production' : 'sandbox',
          appId: cf.appId || '',
          hasSecretKey: Boolean(cf.hasSecretKey),
          hasWebhookSecret: Boolean(cf.hasWebhookSecret),
          whatsappPayConfigName: cf.whatsappPayConfigName || '',
        }));
      }
      const pp = res.gateways?.phonepe;
      if (pp) {
        setPhonepe((prev) => ({
          ...prev,
          enabled: Boolean(pp.enabled),
          environment: pp.environment === 'production' ? 'production' : 'sandbox',
          merchantId: pp.merchantId || '',
          saltIndex: pp.saltIndex || '1',
          hasSaltKey: Boolean(pp.hasSaltKey),
        }));
      }
      const pu = res.gateways?.payu;
      if (pu) {
        setPayu((prev) => ({
          ...prev,
          enabled: Boolean(pu.enabled),
          environment: pu.environment === 'production' ? 'production' : 'sandbox',
          merchantKey: pu.merchantKey || '',
          hasMerchantSalt: Boolean(pu.hasMerchantSalt),
        }));
      }
      const st = res.gateways?.stripe;
      if (st) {
        setStripe((prev) => ({
          ...prev,
          enabled: Boolean(st.enabled),
          publishableKey: st.publishableKey || '',
          hasSecretKey: Boolean(st.hasSecretKey),
          hasWebhookSecret: Boolean(st.hasWebhookSecret),
        }));
      }
      if (res.bankDetails) {
        const bd = res.bankDetails;
        setBankDetails((prev) => ({
          ...prev,
          enabled: Boolean(bd.enabled),
          configured: Boolean(bd.configured),
          accountHolderName: bd.accountHolderName || '',
          bankName: bd.bankName || '',
          accountNumber: '',
          accountNumberMasked: bd.accountNumberMasked || '',
          hasAccountNumber: Boolean(bd.hasAccountNumber),
          ifscCode: bd.ifscCode || '',
          accountType: bd.accountType === 'savings' ? 'savings' : 'current',
          branchName: bd.branchName || '',
          settlementNote: bd.settlementNote || '',
        }));
      }
      if (res.vaultLock) {
        const vl = res.vaultLock;
        setVaultLock({
          locked: Boolean(vl.locked),
          isEffectivelyLocked: Boolean(vl.isEffectivelyLocked),
          isTemporarilyUnlocked: Boolean(vl.isTemporarilyUnlocked),
          unlockedUntil: vl.unlockedUntil || null,
          lockedAt: vl.lockedAt || null,
          lockedByEmail: vl.lockedByEmail || null,
        });
      }
    });
  }, []);

  useEffect(() => {
    let mounted = true;
    refreshGatewayVaultConfig().catch(() => {});
    if (activeVertical === 'salon') {
      apiClient<{ reviewUrl?: string }>('/api/salon/schedule/settings')
        .then((res) => {
          if (mounted && typeof res?.reviewUrl === 'string') {
            setSalonReviewUrl(res.reviewUrl);
          }
        })
        .catch(() => {});
    }
    return () => {
      mounted = false;
    };
  }, [tenant?.slug, tenant?.id, activeVertical, refreshGatewayVaultConfig]);

  const handleLockVault = async () => {
    setVaultBusy(true);
    setCashfreeNotice(null);
    try {
      const res = await apiClient<{ vaultLock?: typeof vaultLock }>('/api/payments/gateways/vault/lock', {
        method: 'POST',
      });
      if (res?.vaultLock) {
        setVaultLock({
          locked: Boolean(res.vaultLock.locked),
          isEffectivelyLocked: Boolean(res.vaultLock.isEffectivelyLocked),
          isTemporarilyUnlocked: Boolean(res.vaultLock.isTemporarilyUnlocked),
          unlockedUntil: res.vaultLock.unlockedUntil || null,
          lockedAt: res.vaultLock.lockedAt || null,
          lockedByEmail: res.vaultLock.lockedByEmail || null,
        });
      }
      setShowUnlockPrompt(false);
      setUnlockPassword('');
      setUnlockTotpCode('');
    } catch (err: unknown) {
      setCashfreeNotice(err instanceof Error ? err.message : 'Unable to lock payment & banking credentials.');
    } finally {
      setVaultBusy(false);
    }
  };

  const handleUnlockVault = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!unlockPassword.trim() && !unlockTotpCode.trim()) {
      setCashfreeNotice('Enter your password or 6-digit authenticator code to unlock.');
      return;
    }
    setVaultBusy(true);
    setCashfreeNotice(null);
    try {
      const res = await apiClient<{ vaultLock?: typeof vaultLock }>('/api/payments/gateways/vault/unlock', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: unlockPassword,
          totpCode: unlockTotpCode,
        }),
      });
      if (res?.vaultLock) {
        setVaultLock({
          locked: Boolean(res.vaultLock.locked),
          isEffectivelyLocked: Boolean(res.vaultLock.isEffectivelyLocked),
          isTemporarilyUnlocked: Boolean(res.vaultLock.isTemporarilyUnlocked),
          unlockedUntil: res.vaultLock.unlockedUntil || null,
          lockedAt: res.vaultLock.lockedAt || null,
          lockedByEmail: res.vaultLock.lockedByEmail || null,
        });
      }
      setShowUnlockPrompt(false);
      setUnlockPassword('');
      setUnlockTotpCode('');
    } catch (err: unknown) {
      setCashfreeNotice(err instanceof Error ? err.message : 'Could not verify credentials to unlock.');
    } finally {
      setVaultBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setCashfreeNotice(null);
    const trimmedReviewUrl = effectiveReviewUrl.trim();
    await saveSection(
      {
        ...(!isVaultLocked
          ? {
              paymentGateways: {
                upiDirect: data.paymentGateways.upiDirect,
                razorpay: {
                  enabled: data.paymentGateways.razorpay.enabled,
                  keyId: data.paymentGateways.razorpay.keyId,
                  ...(data.paymentGateways.razorpay.keySecret ? { keySecret: data.paymentGateways.razorpay.keySecret } : {}),
                  ...(data.paymentGateways.razorpay.webhookSecret ? { webhookSecret: data.paymentGateways.razorpay.webhookSecret } : {})
                }
              },
            }
          : {}),
        invoicing: {
          ...data.invoicing,
          reviewUrl: trimmedReviewUrl
        }
      },
      isVaultLocked
        ? 'GST invoicing & receipt settings saved (locked credentials unchanged)'
        : 'Payments, banking & GST invoicing settings saved'
    );

    if (activeVertical === 'salon') {
      try {
        await apiClient('/api/salon/schedule/settings', {
          method: 'PUT',
          body: JSON.stringify({ reviewUrl: trimmedReviewUrl }),
        });
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('salon-data-updated'));
        }
      } catch (err: unknown) {
        setCashfreeNotice(err instanceof Error ? err.message : 'Could not update Salon Google review URL.');
      }
    }

    if (!isVaultLocked) {
      try {
        await apiClient('/api/payments/gateways/config', {
          method: 'PUT',
          body: JSON.stringify({
            gateway: 'cashfree',
            config: {
              enabled: cashfree.enabled,
              environment: cashfree.environment,
              appId: cashfree.appId,
              ...(cashfree.secretKey ? { secretKey: cashfree.secretKey } : {}),
              ...(cashfree.webhookSecret ? { webhookSecret: cashfree.webhookSecret } : {}),
              whatsappPayConfigName: cashfree.whatsappPayConfigName,
            },
          }),
        });
        await apiClient('/api/payments/gateways/config', {
          method: 'PUT',
          body: JSON.stringify({
            gateway: 'phonepe',
            config: {
              enabled: phonepe.enabled,
              environment: phonepe.environment,
              merchantId: phonepe.merchantId,
              saltIndex: phonepe.saltIndex || '1',
              ...(phonepe.saltKey ? { saltKey: phonepe.saltKey } : {}),
            },
          }),
        });
        await apiClient('/api/payments/gateways/config', {
          method: 'PUT',
          body: JSON.stringify({
            gateway: 'payu',
            config: {
              enabled: payu.enabled,
              environment: payu.environment,
              merchantKey: payu.merchantKey,
              ...(payu.merchantSalt ? { merchantSalt: payu.merchantSalt } : {}),
            },
          }),
        });
        await apiClient('/api/payments/gateways/config', {
          method: 'PUT',
          body: JSON.stringify({
            gateway: 'stripe',
            config: {
              enabled: stripe.enabled,
              publishableKey: stripe.publishableKey,
              ...(stripe.secretKey ? { secretKey: stripe.secretKey } : {}),
              ...(stripe.webhookSecret ? { webhookSecret: stripe.webhookSecret } : {}),
            },
          }),
        });
        await apiClient('/api/payments/gateways/config', {
          method: 'PUT',
          body: JSON.stringify({
            gateway: 'bankDetails',
            config: {
              enabled: bankDetails.enabled,
              accountHolderName: bankDetails.accountHolderName,
              bankName: bankDetails.bankName,
              ...(bankDetails.accountNumber ? { accountNumber: bankDetails.accountNumber } : {}),
              ifscCode: bankDetails.ifscCode,
              accountType: bankDetails.accountType,
              branchName: bankDetails.branchName,
              settlementNote: bankDetails.settlementNote,
            },
          }),
        });
        await refreshGatewayVaultConfig();
      } catch (err: unknown) {
        setCashfreeNotice(err instanceof Error ? err.message : 'Could not update payment gateway or bank config.');
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* Payment & Banking Credentials Vault Lock Control */}
      <div
        data-settings-anchor="payments-vault-lock"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {isVaultLocked ? (
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              ) : (
                <Unlock className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
              )}
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                Payment &amp; Banking Credentials Vault
              </h4>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg border ${
                  isVaultLocked
                    ? 'bg-amber-500/12 border-amber-500/25 text-amber-800 dark:text-amber-300'
                    : vaultLock.isTemporarilyUnlocked
                      ? 'bg-emerald-500/12 border-emerald-500/25 text-[#0f766e] dark:text-teal-300'
                      : 'bg-slate-100 dark:bg-white/[0.07] border-slate-200/80 dark:border-white/[0.10] text-slate-700 dark:text-zinc-300'
                }`}
              >
                {isVaultLocked
                  ? 'Locked'
                  : vaultLock.isTemporarilyUnlocked
                    ? 'Unlocked (15m Window)'
                    : 'Unlocked (Editable)'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">
              {isVaultLocked
                ? 'UPI VPA, Cashfree, Razorpay, PhonePe PG, PayU, Stripe, and Bank Settlement details are read-only until unlocked. (Tharo platform plans & credit top-ups always run on Cashfree.)'
                : 'Connect whichever gateway your business prefers for customer POS & online links (Cashfree, Razorpay, PhonePe PG, PayU, Stripe, or UPI Direct), then lock the vault to prevent unauthorized edits.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isVaultLocked ? (
              <button
                type="button"
                disabled={vaultBusy}
                onClick={() => setShowUnlockPrompt((prev) => !prev)}
                className="h-8 px-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>{showUnlockPrompt ? 'Hide Unlock' : 'Unlock to Edit'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={vaultBusy}
                onClick={() => void handleLockVault()}
                className="h-8 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{vaultBusy ? 'Locking' : 'Lock Credentials'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Readiness Chips */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px]">
          {[
            { label: 'UPI Direct', ready: Boolean(data.paymentGateways.upiDirect.vpa) },
            { label: 'Cashfree', ready: Boolean(cashfree.appId || cashfree.hasSecretKey) },
            { label: 'Razorpay', ready: Boolean(data.paymentGateways.razorpay.keyId || data.paymentGateways.razorpay.keySecretMasked) },
            { label: 'PhonePe PG', ready: Boolean(phonepe.merchantId || phonepe.hasSaltKey) },
            { label: 'PayU India', ready: Boolean(payu.merchantKey || payu.hasMerchantSalt) },
            { label: 'Bank Account', ready: Boolean(bankDetails.configured || (bankDetails.bankName && bankDetails.ifscCode)) },
          ].map((item) => (
            <div
              key={item.label}
              className="px-2.5 py-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] flex items-center justify-between gap-1.5"
            >
              <span className="font-semibold text-slate-700 dark:text-zinc-200 truncate">{item.label}</span>
              <span
                className={`font-semibold shrink-0 ${
                  item.ready ? 'text-[#0f766e] dark:text-teal-300' : 'text-slate-400 dark:text-zinc-500'
                }`}
              >
                {item.ready ? 'Ready' : 'Add Later'}
              </span>
            </div>
          ))}
        </div>

        {/* Inline Re-Auth Prompt to Unlock Vault */}
        {isVaultLocked && showUnlockPrompt && (
          <div className="p-3.5 rounded-xl bg-slate-50/95 dark:bg-white/[0.04] border border-slate-200/85 dark:border-white/[0.12] space-y-2.5">
            <div className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
              Verify Super Admin / Owner Identity to Unlock (15 min)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block mb-1">
                  Account Password
                </label>
                <input
                  type="password"
                  value={unlockPassword}
                  onChange={(e) => setUnlockPassword(e.target.value)}
                  placeholder="Enter login password"
                  className={SETTINGS_FIELD_CLASS}
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block mb-1">
                  Or 6-Digit 2FA Code (if enabled)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  value={unlockTotpCode}
                  onChange={(e) => setUnlockTotpCode(e.target.value)}
                  placeholder="123456"
                  className={`${SETTINGS_FIELD_CLASS} tabular-nums`}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowUnlockPrompt(false);
                  setUnlockPassword('');
                  setUnlockTotpCode('');
                }}
                className="h-8 px-3 rounded-xl border border-slate-200/80 dark:border-white/[0.12] text-xs font-semibold text-slate-600 dark:text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={vaultBusy}
                onClick={() => void handleUnlockVault()}
                className="h-8 px-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {vaultBusy ? 'Verifying' : 'Confirm & Unlock'}
              </button>
            </div>
          </div>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-4">
      {cashfreeNotice && (
        <div className="p-3 rounded-xl text-xs font-semibold bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/20">
          {cashfreeNotice}
        </div>
      )}
      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20'
              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/20'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div
        data-settings-anchor="payments-upi"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
              UPI Direct Collections
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Used for payment links and invoice QR requests sent over WhatsApp
            </p>
          </div>
          <SettingsSwitch
            disabled={loading || isVaultLocked}
            checked={data.paymentGateways.upiDirect.enabled}
            onChange={(val) =>
              setData((prev) => ({
                ...prev,
                paymentGateways: { ...prev.paymentGateways, upiDirect: { ...prev.paymentGateways.upiDirect, enabled: val } }
              }))
            }
            label="Toggle UPI Direct"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              UPI VPA
            </label>
            <input
              type="text"
              disabled={loading || isVaultLocked}
              value={data.paymentGateways.upiDirect.vpa}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  paymentGateways: { ...prev.paymentGateways, upiDirect: { ...prev.paymentGateways.upiDirect, vpa: e.target.value } }
                }))
              }
              placeholder="business@okaxis"
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Payee Display Name
            </label>
            <input
              type="text"
              disabled={loading || isVaultLocked}
              value={data.paymentGateways.upiDirect.payeeName}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  paymentGateways: { ...prev.paymentGateways, upiDirect: { ...prev.paymentGateways.upiDirect, payeeName: e.target.value } }
                }))
              }
              placeholder={`${terminology.orgLabel} or Legal Business Name`}
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>
        </div>
      </div>

      <div
        data-settings-anchor="payments-cashfree"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                Cashfree Payment Gateway
              </h4>
              <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-lg bg-[#0f766e]/10 border border-[#0f766e]/20 text-[#0f766e] dark:bg-teal-500/15 dark:border-teal-500/25 dark:text-teal-300">
                Primary India Gateway
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Recommended primary gateway for POS payment links, WhatsApp Pay, and instant UPI settlement (API v6)
            </p>
          </div>
          <SettingsSwitch
            disabled={loading || isVaultLocked}
            checked={cashfree.enabled}
            onChange={(val) => setCashfree((prev) => ({ ...prev, enabled: val }))}
            label="Toggle Cashfree"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Environment
            </label>
            <SalonSelect
              aria-label="Cashfree Environment"
              disabled={loading || isVaultLocked}
              value={cashfree.environment}
              onValueChange={(val) =>
                setCashfree((prev) => ({
                  ...prev,
                  environment: val === 'production' ? 'production' : 'sandbox',
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            >
              <option value="sandbox">Sandbox (Test Mode)</option>
              <option value="production">Production (Live)</option>
            </SalonSelect>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              App ID
            </label>
            <input
              type="text"
              disabled={loading || isVaultLocked}
              value={cashfree.appId}
              onChange={(e) => setCashfree((prev) => ({ ...prev, appId: e.target.value }))}
              placeholder="CF App ID"
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Secret Key
            </label>
            <input
              type="password"
              disabled={loading || isVaultLocked}
              value={cashfree.secretKey}
              onChange={(e) => setCashfree((prev) => ({ ...prev, secretKey: e.target.value }))}
              placeholder={cashfree.hasSecretKey ? 'Configured (Leave blank to keep)' : 'cfsk_...'}
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Webhook Secret
            </label>
            <input
              type="password"
              disabled={loading || isVaultLocked}
              value={cashfree.webhookSecret}
              onChange={(e) => setCashfree((prev) => ({ ...prev, webhookSecret: e.target.value }))}
              placeholder={cashfree.hasWebhookSecret ? 'Configured (Leave blank to keep)' : 'Optional if separate from Secret Key'}
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              WhatsApp Pay Config Name <span className="font-normal text-slate-400">(Optional)</span>
            </label>
            <input
              type="text"
              disabled={loading || isVaultLocked}
              value={cashfree.whatsappPayConfigName}
              onChange={(e) => setCashfree((prev) => ({ ...prev, whatsappPayConfigName: e.target.value }))}
              placeholder="e.g. salon-whatsapp-pay-prod"
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>
        </div>
      </div>

      <div
        data-settings-anchor="payments-razorpay"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                Razorpay Payment Links
              </h4>
              <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.07] border border-slate-200/80 dark:border-white/[0.10] text-slate-600 dark:text-zinc-300">
                Optional Connector
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Optional merchant connector for workspaces preferring their own Razorpay account for POS links &amp; checkout
            </p>
          </div>
          <SettingsSwitch
            disabled={loading || isVaultLocked}
            checked={data.paymentGateways.razorpay.enabled}
            onChange={(val) =>
              setData((prev) => ({
                ...prev,
                paymentGateways: { ...prev.paymentGateways, razorpay: { ...prev.paymentGateways.razorpay, enabled: val } }
              }))
            }
            label="Toggle Razorpay"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Key ID
            </label>
            <input
              type="text"
              disabled={loading || isVaultLocked}
              value={data.paymentGateways.razorpay.keyId}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  paymentGateways: { ...prev.paymentGateways, razorpay: { ...prev.paymentGateways.razorpay, keyId: e.target.value } }
                }))
              }
              placeholder="rzp_live_..."
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Key Secret
            </label>
            <input
              type="password"
              disabled={loading || isVaultLocked}
              value={data.paymentGateways.razorpay.keySecret || ''}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  paymentGateways: { ...prev.paymentGateways, razorpay: { ...prev.paymentGateways.razorpay, keySecret: e.target.value } }
                }))
              }
              placeholder={data.paymentGateways.razorpay.keySecretMasked || 'Leave blank to keep existing'}
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Webhook Secret
            </label>
            <input
              type="password"
              disabled={loading || isVaultLocked}
              value={data.paymentGateways.razorpay.webhookSecret || ''}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  paymentGateways: { ...prev.paymentGateways, razorpay: { ...prev.paymentGateways.razorpay, webhookSecret: e.target.value } }
                }))
              }
              placeholder={data.paymentGateways.razorpay.webhookSecretMasked || 'Leave blank to keep existing'}
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>
        </div>
      </div>

      {/* PhonePe Business PG */}
      <div
        data-settings-anchor="payments-phonepe"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                PhonePe Business PG
              </h4>
              <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.07] border border-slate-200/80 dark:border-white/[0.10] text-slate-600 dark:text-zinc-300">
                Optional Connector
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Connect PhonePe Standard Checkout keys (Merchant ID &amp; Salt) for UPI and card links
            </p>
          </div>
          <SettingsSwitch
            disabled={loading || isVaultLocked}
            checked={phonepe.enabled}
            onChange={(val) => setPhonepe((prev) => ({ ...prev, enabled: val }))}
            label="Toggle PhonePe PG"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Environment
            </label>
            <SalonSelect
              aria-label="PhonePe Environment"
              disabled={loading || isVaultLocked}
              value={phonepe.environment}
              onValueChange={(val) =>
                setPhonepe((prev) => ({
                  ...prev,
                  environment: val === 'production' ? 'production' : 'sandbox',
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            >
              <option value="sandbox">UAT / Sandbox</option>
              <option value="production">Production (Live)</option>
            </SalonSelect>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Merchant ID
            </label>
            <input
              type="text"
              disabled={loading || isVaultLocked}
              value={phonepe.merchantId}
              onChange={(e) => setPhonepe((prev) => ({ ...prev, merchantId: e.target.value }))}
              placeholder="e.g. M22XXXXXXXX"
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Salt Key
            </label>
            <input
              type="password"
              disabled={loading || isVaultLocked}
              value={phonepe.saltKey}
              onChange={(e) => setPhonepe((prev) => ({ ...prev, saltKey: e.target.value }))}
              placeholder={phonepe.hasSaltKey ? 'Configured (Leave blank to keep)' : 'Enter PhonePe Salt Key'}
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Salt Index
            </label>
            <input
              type="text"
              disabled={loading || isVaultLocked}
              value={phonepe.saltIndex}
              onChange={(e) => setPhonepe((prev) => ({ ...prev, saltIndex: e.target.value }))}
              placeholder="1"
              className={`${SETTINGS_FIELD_CLASS} tabular-nums disabled:opacity-60`}
            />
          </div>
        </div>
      </div>

      {/* PayU India */}
      <div
        data-settings-anchor="payments-payu"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                PayU India
              </h4>
              <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.07] border border-slate-200/80 dark:border-white/[0.10] text-slate-600 dark:text-zinc-300">
                Optional Connector
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Connect your PayU Merchant Key &amp; Salt for cards, netbanking, EMI, and UPI links
            </p>
          </div>
          <SettingsSwitch
            disabled={loading || isVaultLocked}
            checked={payu.enabled}
            onChange={(val) => setPayu((prev) => ({ ...prev, enabled: val }))}
            label="Toggle PayU India"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Environment
            </label>
            <SalonSelect
              aria-label="PayU Environment"
              disabled={loading || isVaultLocked}
              value={payu.environment}
              onValueChange={(val) =>
                setPayu((prev) => ({
                  ...prev,
                  environment: val === 'production' ? 'production' : 'sandbox',
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            >
              <option value="sandbox">Test / Sandbox</option>
              <option value="production">Production (Live)</option>
            </SalonSelect>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Merchant Key
            </label>
            <input
              type="text"
              disabled={loading || isVaultLocked}
              value={payu.merchantKey}
              onChange={(e) => setPayu((prev) => ({ ...prev, merchantKey: e.target.value }))}
              placeholder="PayU Merchant Key"
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Merchant Salt
            </label>
            <input
              type="password"
              disabled={loading || isVaultLocked}
              value={payu.merchantSalt}
              onChange={(e) => setPayu((prev) => ({ ...prev, merchantSalt: e.target.value }))}
              placeholder={payu.hasMerchantSalt ? 'Configured (Leave blank to keep)' : 'Enter PayU Salt'}
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>
        </div>
      </div>

      {/* Stripe (International Cards & Apple Pay) */}
      <div
        data-settings-anchor="payments-stripe"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                Stripe (International Cards &amp; Apple Pay)
              </h4>
              <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.07] border border-slate-200/80 dark:border-white/[0.10] text-slate-600 dark:text-zinc-300">
                Optional Connector
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Accept international cards in INR, USD, AED, or EUR for NRI &amp; destination clients
            </p>
          </div>
          <SettingsSwitch
            disabled={loading || isVaultLocked}
            checked={stripe.enabled}
            onChange={(val) => setStripe((prev) => ({ ...prev, enabled: val }))}
            label="Toggle Stripe"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Publishable Key
            </label>
            <input
              type="text"
              disabled={loading || isVaultLocked}
              value={stripe.publishableKey}
              onChange={(e) => setStripe((prev) => ({ ...prev, publishableKey: e.target.value }))}
              placeholder="pk_live_..."
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Secret Key
            </label>
            <input
              type="password"
              disabled={loading || isVaultLocked}
              value={stripe.secretKey}
              onChange={(e) => setStripe((prev) => ({ ...prev, secretKey: e.target.value }))}
              placeholder={stripe.hasSecretKey ? 'Configured (Leave blank to keep)' : 'sk_live_...'}
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Webhook Secret
            </label>
            <input
              type="password"
              disabled={loading || isVaultLocked}
              value={stripe.webhookSecret}
              onChange={(e) => setStripe((prev) => ({ ...prev, webhookSecret: e.target.value }))}
              placeholder={stripe.hasWebhookSecret ? 'Configured (Leave blank to keep)' : 'whsec_...'}
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>
        </div>
      </div>

      {/* Banking & Settlement Account Details */}
      <div
        data-settings-anchor="payments-bank-settlement"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
              <Landmark className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
              <span>Banking &amp; Settlement Account Details</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Encrypted business bank details for Razorpay/Cashfree settlements and payout records
            </p>
          </div>
          <SettingsSwitch
            disabled={loading || isVaultLocked}
            checked={bankDetails.enabled}
            onChange={(val) => setBankDetails((prev) => ({ ...prev, enabled: val }))}
            label="Toggle Bank Details"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Account Holder / Legal Entity Name
            </label>
            <input
              type="text"
              disabled={loading || isVaultLocked}
              value={bankDetails.accountHolderName}
              onChange={(e) => setBankDetails((prev) => ({ ...prev, accountHolderName: e.target.value }))}
              placeholder={`e.g. ${tenant?.name || 'Central Salon Thane Pvt Ltd'}`}
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Bank Name
            </label>
            <input
              type="text"
              disabled={loading || isVaultLocked}
              value={bankDetails.bankName}
              onChange={(e) => setBankDetails((prev) => ({ ...prev, bankName: e.target.value }))}
              placeholder="e.g. HDFC Bank, ICICI Bank, SBI"
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Account Number
            </label>
            <div className="relative">
              <input
                type={showAccountNumber ? 'text' : 'password'}
                inputMode="numeric"
                disabled={loading || isVaultLocked}
                value={bankDetails.accountNumber}
                onChange={(e) => setBankDetails((prev) => ({ ...prev, accountNumber: e.target.value }))}
                placeholder={
                  bankDetails.hasAccountNumber
                    ? `Saved (${bankDetails.accountNumberMasked || '••••'}) — enter to replace`
                    : 'Enter 9 to 18 digit account number'
                }
                className={`${SETTINGS_FIELD_CLASS} pr-9 tabular-nums disabled:opacity-60`}
              />
              <button
                type="button"
                disabled={isVaultLocked}
                onClick={() => setShowAccountNumber((p) => !p)}
                aria-label={showAccountNumber ? 'Hide account number' : 'Show account number'}
                data-tahoe-tooltip={showAccountNumber ? 'Hide account number' : 'Show account number'}
                className="w-7 h-7 rounded-lg inline-flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer disabled:opacity-40"
              >
                {showAccountNumber ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              IFSC Code
            </label>
            <input
              type="text"
              disabled={loading || isVaultLocked}
              value={bankDetails.ifscCode}
              onChange={(e) => setBankDetails((prev) => ({ ...prev, ifscCode: e.target.value.toUpperCase() }))}
              placeholder="e.g. HDFC0001234"
              maxLength={11}
              className={`${SETTINGS_FIELD_CLASS} uppercase font-mono tabular-nums disabled:opacity-60`}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Account Type
            </label>
            <SalonSelect
              aria-label="Bank Account Type"
              disabled={loading || isVaultLocked}
              value={bankDetails.accountType}
              onValueChange={(val) =>
                setBankDetails((prev) => ({
                  ...prev,
                  accountType: val === 'savings' ? 'savings' : 'current',
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            >
              <option value="current">Current Account (Business)</option>
              <option value="savings">Savings Account</option>
            </SalonSelect>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Bank Branch &amp; Settlement Note <span className="font-normal text-slate-400">(Optional)</span>
            </label>
            <input
              type="text"
              disabled={loading || isVaultLocked}
              value={bankDetails.branchName}
              onChange={(e) => setBankDetails((prev) => ({ ...prev, branchName: e.target.value }))}
              placeholder="e.g. Thane West Pokhran Road Branch"
              className={`${SETTINGS_FIELD_CLASS} disabled:opacity-60`}
            />
          </div>
        </div>
      </div>

      <div
        data-settings-anchor="payments-gst-invoice"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div>
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
            POS Receipt Letterhead, Address &amp; GST Invoicing
          </h4>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Applied to POS bills, online payment links, PDF tax invoices, and WhatsApp receipts
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Business / Branch Name
            </label>
            <input
              type="text"
              disabled={loading}
              value={data.invoicing.legalName}
              onChange={(e) => setData((prev) => ({ ...prev, invoicing: { ...prev.invoicing, legalName: e.target.value } }))}
              placeholder={`e.g. ${terminology.orgEntityNameDefault}`}
              className={SETTINGS_FIELD_CLASS}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              GSTIN <span className="font-normal text-slate-400">(Optional)</span>
            </label>
            <input
              type="text"
              disabled={loading}
              value={data.invoicing.gstin}
              onChange={(e) => setData((prev) => ({ ...prev, invoicing: { ...prev.invoicing, gstin: e.target.value.toUpperCase() } }))}
              placeholder="Leave blank if unregistered (e.g. 27AAACT1234F1Z5)"
              className={`${SETTINGS_FIELD_CLASS} tabular-nums`}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Full Business / Branch Address
            </label>
            <input
              type="text"
              disabled={loading}
              value={data.invoicing.address}
              onChange={(e) => setData((prev) => ({ ...prev, invoicing: { ...prev.invoicing, address: e.target.value } }))}
              placeholder="Building, street, area, city, state, PIN"
              className={SETTINGS_FIELD_CLASS}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Billing Phone
            </label>
            <input
              type="text"
              disabled={loading}
              value={data.invoicing.phone}
              onChange={(e) => setData((prev) => ({ ...prev, invoicing: { ...prev.invoicing, phone: e.target.value } }))}
              placeholder="+91 98000 00000"
              className={`${SETTINGS_FIELD_CLASS} tabular-nums`}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Billing Email
            </label>
            <input
              type="email"
              disabled={loading}
              value={data.invoicing.email}
              onChange={(e) => setData((prev) => ({ ...prev, invoicing: { ...prev.invoicing, email: e.target.value } }))}
              placeholder="billing@business.in"
              className={SETTINGS_FIELD_CLASS}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Invoice Number Prefix
            </label>
            <input
              type="text"
              disabled={loading}
              value={data.invoicing.invoicePrefix}
              onChange={(e) => setData((prev) => ({ ...prev, invoicing: { ...prev.invoicing, invoicePrefix: e.target.value.toUpperCase() } }))}
              placeholder="TH-INV"
              className={SETTINGS_FIELD_CLASS}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Default GST Rate (%)
            </label>
            <SalonSelect
              aria-label="Default GST Rate (%)"
              disabled={loading}
              value={String(data.invoicing.defaultTaxRate)}
              onValueChange={(val) => setData((prev) => ({ ...prev, invoicing: { ...prev.invoicing, defaultTaxRate: Number(val) } }))}
              className={SETTINGS_FIELD_CLASS}
            >
              <option value="0">0% (Exempt / Non-GST)</option>
              <option value="5">5%</option>
              <option value="12">12%</option>
              <option value="18">18%</option>
              <option value="28">28%</option>
            </SalonSelect>
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Google Review URL
          </label>
          <input
            type="url"
            disabled={loading}
            value={effectiveReviewUrl}
            onChange={(e) => setReviewUrlDraft(e.target.value)}
            placeholder="https://g.page/r/.../review"
            className={SETTINGS_FIELD_CLASS}
          />
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
            Included in post-visit review nudges and completed checkout WhatsApp receipts.
          </p>
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
            Receipt Footer Note
          </label>
          <input
            type="text"
            disabled={loading}
            value={data.invoicing.receiptFooterText}
            onChange={(e) => setData((prev) => ({ ...prev, invoicing: { ...prev.invoicing, receiptFooterText: e.target.value } }))}
            placeholder="Thank you for choosing us. Reply to this WhatsApp thread for billing queries."
            className={SETTINGS_FIELD_CLASS}
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving || loading}
          className="h-8 px-4 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving' : 'Save Payment & Tax Settings'}</span>
        </button>
      </div>
    </form>

    {activeVertical === 'salon' && (
      <SalonPosAntiTheftPanel
        policy={data.settings.salonPolicy || DEFAULT_SALON_POLICY}
        unimplementedKeys={data.unimplementedSalonPolicyKeys}
        loading={loading}
        saving={saving}
        onSavePolicyPatch={saveSalonPolicyPatch}
      />
    )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 9. SECTION: OPERATING HOURS, HOLIDAYS & SLOT CAPACITY
// ─────────────────────────────────────────────────────────────────────────────
function SectionOperatingHours({ tenant }: { tenant: Tenant | null }) {
  const { currentBranch, terminology, activeVertical } = useBranch();
  const { data, setData, loading, saving, feedback, saveSection, saveSalonPolicyPatch } = useTenantOperationalSettings(tenant);
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayName, setNewHolidayName] = useState('');
  const [newHolidayFullDay, setNewHolidayFullDay] = useState(true);
  const [newHolidayFrom, setNewHolidayFrom] = useState('09:00');
  const [newHolidayTo, setNewHolidayTo] = useState('14:00');
  const [holidayError, setHolidayError] = useState<string | null>(null);

  const DAYS = [
    { idx: 0, label: 'Sun' },
    { idx: 1, label: 'Mon' },
    { idx: 2, label: 'Tue' },
    { idx: 3, label: 'Wed' },
    { idx: 4, label: 'Thu' },
    { idx: 5, label: 'Fri' },
    { idx: 6, label: 'Sat' }
  ];

  const toggleOffDay = (dayIdx: number) => {
    setData((prev) => {
      const exists = prev.settings.weeklyOffDays.includes(dayIdx);
      const next = exists
        ? prev.settings.weeklyOffDays.filter((d) => d !== dayIdx)
        : [...prev.settings.weeklyOffDays, dayIdx];
      return { ...prev, settings: { ...prev.settings, weeklyOffDays: next } };
    });
  };

  const handleAddHoliday = () => {
    setHolidayError(null);
    if (!newHolidayDate) {
      setHolidayError('Please pick a holiday date first.');
      return;
    }
    if (!newHolidayName.trim()) {
      setHolidayError('Please enter a holiday name.');
      return;
    }
    if (!newHolidayFullDay && newHolidayTo <= newHolidayFrom) {
      setHolidayError('Half-day closing end time must be after start time.');
      return;
    }

    const entry: SalonHoliday = newHolidayFullDay
      ? { date: newHolidayDate, name: newHolidayName.trim(), isFullDay: true }
      : {
          date: newHolidayDate,
          name: newHolidayName.trim(),
          isFullDay: false,
          closedFrom: newHolidayFrom || '09:00',
          closedTo: newHolidayTo,
        };
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        holidays: [...prev.settings.holidays.filter((h) => h.date !== entry.date), entry]
      }
    }));
    setNewHolidayDate('');
    setNewHolidayName('');
    setNewHolidayFullDay(true);
  };

  const handleRemoveHoliday = (date: string) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        holidays: prev.settings.holidays.filter((h) => h.date !== date)
      }
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setHolidayError(null);
    if (data.settings.businessHours.end <= data.settings.businessHours.start) {
      setHolidayError('Closing time must be later than opening time.');
      return;
    }
    await saveSection(
      {
        settings: {
          businessHours: data.settings.businessHours,
          weeklyOffDays: data.settings.weeklyOffDays,
          holidays: data.settings.holidays,
          defaultSlotDurationMinutes: data.settings.defaultSlotDurationMinutes,
          defaultCapacityCount: data.settings.defaultCapacityCount
        }
      },
      'Operating hours, holidays & capacity saved'
    );
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSave} className="space-y-4">
      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20'
              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/20'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {holidayError && (
        <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{holidayError}</span>
          <button
            type="button"
            onClick={() => setHolidayError(null)}
            className="p-1 rounded-lg opacity-75 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div
        data-settings-anchor="hours-schedule"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div>
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
            Business Hours &amp; Slot Defaults
          </h4>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Synced for {currentBranch?.name || terminology.orgEntityNameDefault} across booking calendars and after-hours automation
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Opening Time
            </label>
            <SalonTimePicker
              disabled={loading}
              step={900}
              value={data.settings.businessHours.start}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, businessHours: { ...prev.settings.businessHours, start: e.target.value } }
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Closing Time
            </label>
            <SalonTimePicker
              disabled={loading}
              step={900}
              value={data.settings.businessHours.end}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, businessHours: { ...prev.settings.businessHours, end: e.target.value } }
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Timezone
            </label>
            <SalonSelect
              aria-label="Timezone"
              disabled={loading}
              value={data.settings.businessHours.timezone}
              onValueChange={(val) =>
                setData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, businessHours: { ...prev.settings.businessHours, timezone: val } }
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="Asia/Dubai">Asia/Dubai (GST)</option>
              <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
              <option value="Europe/London">Europe/London (GMT/BST)</option>
              <option value="America/New_York">America/New_York (EST/EDT)</option>
              <option value="UTC">UTC</option>
            </SalonSelect>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Default Appointment Duration
            </label>
            <SalonSelect
              aria-label="Default Appointment Duration"
              disabled={loading}
              value={String(data.settings.defaultSlotDurationMinutes)}
              onValueChange={(val) =>
                setData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, defaultSlotDurationMinutes: Number(val) }
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            >
              <option value="15">15 minutes</option>
              <option value="30">30 minutes</option>
              <option value="45">45 minutes</option>
              <option value="60">60 minutes</option>
            </SalonSelect>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Active {terminology.unitLabelPlural}
            </label>
            <input
              type="number"
              min={1}
              max={50}
              disabled={loading}
              value={data.settings.defaultCapacityCount}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, defaultCapacityCount: Math.max(1, Number(e.target.value) || 1) }
                }))
              }
              className={`${SETTINGS_FIELD_CLASS} tabular-nums`}
            />
          </div>
        </div>
      </div>

      <div
        data-settings-anchor="hours-holidays"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div>
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
            Weekly Closed Days &amp; Holidays
          </h4>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Select recurring off days and upcoming closure dates
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {DAYS.map((d) => {
            const isClosed = data.settings.weeklyOffDays.includes(d.idx);
            return (
              <button
                key={d.idx}
                type="button"
                onClick={() => toggleOffDay(d.idx)}
                className={`h-8 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  isClosed
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900 dark:border-white'
                    : 'border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/6'
                }`}
              >
                {d.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-2.5 text-xs">
          <div className="flex flex-col sm:flex-row gap-2">
            <SalonDatePicker
              min={new Date().toLocaleDateString('en-CA')}
              value={newHolidayDate}
              onChange={(e) => {
                setNewHolidayDate(e.target.value);
                setHolidayError(null);
              }}
              className={`${SETTINGS_FIELD_CLASS} sm:w-44`}
            />
            <input
              type="text"
              value={newHolidayName}
              onChange={(e) => {
                setNewHolidayName(e.target.value);
                setHolidayError(null);
              }}
              placeholder="Holiday name (e.g. Diwali Closure)"
              className={SETTINGS_FIELD_CLASS}
            />
            <button
              type="button"
              onClick={handleAddHoliday}
              className="h-8 px-3.5 rounded-xl border border-slate-200/85 dark:border-white/15 text-xs font-semibold text-slate-800 dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/6 shrink-0 cursor-pointer"
            >
              Add Holiday
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SalonSegmentedControl
              layoutId="settings-holiday-mode"
              compact={false}
              ariaLabel="Holiday duration scope"
              value={newHolidayFullDay ? 'full' : 'partial'}
              onChange={(val) => setNewHolidayFullDay(val === 'full')}
              options={[
                { value: 'full', label: 'Full Day' },
                { value: 'partial', label: 'Half Day / Custom Hours' }
              ]}
            />

            {!newHolidayFullDay && (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">From</span>
                  <SalonTimePicker
                    step={900}
                    value={newHolidayFrom}
                    onChange={(e) => setNewHolidayFrom(e.target.value)}
                    className={`${SETTINGS_FIELD_CLASS} w-28`}
                  />
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">To</span>
                  <SalonTimePicker
                    step={900}
                    value={newHolidayTo}
                    onChange={(e) => setNewHolidayTo(e.target.value)}
                    className={`${SETTINGS_FIELD_CLASS} w-28`}
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setNewHolidayFrom('09:00');
                      setNewHolidayTo('14:00');
                    }}
                    className="h-7 px-2.5 rounded-lg border border-slate-200/80 dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/6 cursor-pointer"
                  >
                    Morning Off
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewHolidayFrom('14:00');
                      setNewHolidayTo('20:00');
                    }}
                    className="h-7 px-2.5 rounded-lg border border-slate-200/80 dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/6 cursor-pointer"
                  >
                    Afternoon Off
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {data.settings.holidays.length > 0 && (
          <div className="space-y-1.5 text-xs">
            {data.settings.holidays.map((h) => (
              <div
                key={`${h.date}-${h.name}`}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/[0.08]"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-white">{h.name}</span>
                  <span className="text-slate-500 dark:text-zinc-400 tabular-nums">{h.date}</span>
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    {formatHolidayTimingBadge(h)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveHoliday(h.date)}
                  className="text-rose-600 dark:text-rose-400 text-xs font-semibold cursor-pointer hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving || loading}
          className="h-8 px-4 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving' : 'Save Hours & Capacity'}</span>
        </button>
      </div>
    </form>

    {activeVertical === 'salon' && (
      <SalonBookingSafetyPanel
        policy={data.settings.salonPolicy || DEFAULT_SALON_POLICY}
        unimplementedKeys={data.unimplementedSalonPolicyKeys}
        loading={loading}
        saving={saving}
        onSavePolicyPatch={saveSalonPolicyPatch}
      />
    )}
    </div>
  );
}

function SectionSalonPayrollCommissions({ tenant }: { tenant: Tenant | null }) {
  const { activeVertical } = useBranch();
  const { data, loading, saving, feedback, saveSalonPolicyPatch } = useTenantOperationalSettings(tenant);
  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20'
              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/20'
          }`}
        >
          {feedback.text}
        </div>
      )}
      {activeVertical !== 'salon' && (
        <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.09] text-xs text-slate-600 dark:text-zinc-300">
          Commission basis, tiered revenue slabs, and statutory EPF/ESIC/PT policies govern Salon OS payroll cycles and apply whenever Salon OS is active.
        </div>
      )}
      <SalonCommissionPayrollPanel
        policy={data.settings.salonPolicy || DEFAULT_SALON_POLICY}
        unimplementedKeys={data.unimplementedSalonPolicyKeys}
        loading={loading}
        saving={saving}
        onSavePolicyPatch={saveSalonPolicyPatch}
      />
    </div>
  );
}

function SectionSalonLoyaltyInventory({ tenant }: { tenant: Tenant | null }) {
  const { activeVertical } = useBranch();
  const { data, loading, saving, feedback, saveSalonPolicyPatch } = useTenantOperationalSettings(tenant);
  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20'
              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/20'
          }`}
        >
          {feedback.text}
        </div>
      )}
      {activeVertical !== 'salon' && (
        <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.09] text-xs text-slate-600 dark:text-zinc-300">
          Loyalty point economics, non-admin phone masking, and inventory valuation/backbar rules govern Salon OS workflows.
        </div>
      )}
      <SalonLoyaltyAntiLeakPanel
        policy={data.settings.salonPolicy || DEFAULT_SALON_POLICY}
        unimplementedKeys={data.unimplementedSalonPolicyKeys}
        loading={loading}
        saving={saving}
        onSavePolicyPatch={saveSalonPolicyPatch}
      />
      <SalonInventorySupplyPanel
        policy={data.settings.salonPolicy || DEFAULT_SALON_POLICY}
        unimplementedKeys={data.unimplementedSalonPolicyKeys}
        loading={loading}
        saving={saving}
        onSavePolicyPatch={saveSalonPolicyPatch}
      />
    </div>
  );
}
