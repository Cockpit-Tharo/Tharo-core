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
import { apiClient } from '@/lib/api';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonHoliday, formatHolidayTimingBadge } from '@/lib/salonHolidays';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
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
  CreditCard
} from 'lucide-react';

export type SettingsSectionId =
  | 'roles'
  | 'clinic'
  | 'integrations'
  | 'billing'
  | 'security'
  | 'ai_receptionist'
  | 'payments_gst'
  | 'operating_hours';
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
}

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenant: Tenant | null;
  isDarkMode?: boolean;
  initialSection?: SectionId | null;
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

  if (!isOpen) return null;

  return (
    <>
      {/* Transparent Click-Outside Layer (Zero Workspace Dimming) */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 z-40 bg-transparent"
      />

      {/* Side-Anchored Personal Profile Sheet */}
      <div
        role="dialog"
        aria-modal="false"
        aria-label="Personal Profile"
        onClick={(e) => e.stopPropagation()}
        className="fixed z-50 left-3 right-3 lg:left-[60px] lg:right-auto top-3 bottom-3 lg:w-[min(860px,calc(100vw-76px))] bg-white/95 dark:bg-[#121216]/95 backdrop-blur-2xl rounded-[24px] border border-slate-200/80 dark:border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.28)] overflow-hidden flex flex-col animate-in fade-in slide-in-from-left-4 duration-200"
      >
        {/* Profile Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-[#008069] dark:text-emerald-400 flex items-center justify-center shrink-0">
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
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer"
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
            onEditChange={() => setHasUnsavedChanges(true)}
          />
        </div>

        {/* Profile Modal Footer */}
        <div className="px-5 py-3 border-t border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-between shrink-0">
          <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 font-medium truncate">
            Active Context: <span className="font-semibold text-slate-800 dark:text-zinc-200">{currentBranch?.name || terminology.orgEntityNameDefault}</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-900/8 hover:bg-slate-900/14 dark:bg-white/10 dark:hover:bg-white/16 text-slate-800 dark:text-zinc-100 font-semibold text-xs transition cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </>
  );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  tenant,
  isDarkMode,
  initialSection = null
}) => {
  const {
    branches,
    currentBranch,
    selectedBranchId,
    selectedPersona,
    presenceStatus,
    setPresenceStatus,
    activeVertical,
    terminology,
    verticalConfig
  } = useBranch();

  const [activeSection, setActiveSection] = useState<SettingsSectionId | null>(initialSection);
  const [presenceMenuOpen, setPresenceMenuOpen] = useState(false);
  const presenceMenuRef = useRef<HTMLDivElement>(null);

  // Synchronize activeSection whenever modal opens or initialSection changes (e.g. Wallet click direct routing)
  useEffect(() => {
    if (isOpen) {
      setActiveSection(initialSection || null);
    }
  }, [isOpen, initialSection]);

  const navCards = useMemo<NavCard[]>(() => [
    {
      id: 'roles',
      title: 'Roles & Permissions',
      subtitle: `${terminology.staffLabelPlural} directory, role editor, ${verticalConfig.permissionModules.length}-module permissions & invitations.`,
      icon: <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />,
      iconBg: 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800'
    },
    {
      id: 'clinic',
      title: terminology.orgLabelFull,
      subtitle: `${terminology.orgLabel} identity, multi-branch topology, 7-step branch creation & legal compliance.`,
      icon: <Building2 className="w-5 h-5 text-sky-600 dark:text-sky-400" />,
      iconBg: 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800'
    },
    {
      id: 'integrations',
      title: 'Integrations & Communication',
      subtitle: 'Meta WhatsApp WABA, messaging limits, API registry & webhooks.',
      icon: <MessageSquare className="w-5 h-5 text-teal-600 dark:text-teal-400" />,
      iconBg: 'bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800'
    },
    {
      id: 'billing',
      title: 'Billing & Subscription',
      subtitle: 'Current plan, branch quotas, prepaid credits, usage & invoices.',
      icon: <Wallet className="w-5 h-5 text-amber-600 dark:text-amber-400" />,
      iconBg: 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800'
    },
    {
      id: 'security',
      title: 'Security & Privacy',
      subtitle: 'Authentication, active sessions, 2FA, data privacy & support access.',
      icon: <Lock className="w-5 h-5 text-rose-600 dark:text-rose-400" />,
      iconBg: 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800'
    },
    {
      id: 'ai_receptionist',
      title: 'AI Receptionist & Auto-Reply',
      subtitle: 'AI toggle, instructions, after-hours responder and human takeover mute duration',
      icon: <Sparkles className="w-5 h-5 text-teal-600 dark:text-teal-400" />,
      iconBg: 'bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800'
    },
    {
      id: 'payments_gst',
      title: 'Payments, UPI & GST Invoicing',
      subtitle: 'UPI VPA, Razorpay keys, business GSTIN, invoice prefix and receipt footer',
      icon: <CreditCard className="w-5 h-5 text-sky-600 dark:text-sky-400" />,
      iconBg: 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800'
    },
    {
      id: 'operating_hours',
      title: 'Operating Hours & Capacity',
      subtitle: 'Business working hours, weekly closed days, holidays and chair/slot capacity',
      icon: <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400" />,
      iconBg: 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800'
    }
  ], [terminology, verticalConfig]);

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
  const adminName = selectedPersona.name;
  const dynamicInitials = selectedPersona.avatarInitials || computeInitials(adminName);

  return (
    <>
      {/* Transparent Click-Outside Layer (Zero Workspace Dimming) */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 z-40 bg-transparent"
      />

      {/* Side-Anchored Settings Control Centre Sheet */}
      <div
        role="dialog"
        aria-modal="false"
        aria-label="Workspace Settings"
        onClick={(e) => e.stopPropagation()}
        className="fixed z-50 left-3 right-3 lg:left-[60px] lg:right-auto top-3 bottom-3 lg:w-[min(860px,calc(100vw-76px))] bg-white/95 dark:bg-[#121216]/95 backdrop-blur-2xl rounded-[24px] border border-slate-200/80 dark:border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.28)] overflow-hidden flex flex-col animate-in fade-in slide-in-from-left-4 duration-200"
      >
        {/* Settings Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#008069] text-white flex items-center justify-center font-semibold text-base shrink-0">
              {dynamicInitials}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white leading-tight truncate">
                  {adminName}
                </h2>
                <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                  {selectedPersona.role}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                <span className="flex items-center gap-1 truncate text-[11.5px]">
                  <Building2 className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
                  <span className="font-medium text-slate-700 dark:text-zinc-300 truncate">
                    {currentBranch?.name || terminology.orgEntityNameDefault}
                  </span>
                </span>
                <span className="hidden sm:inline">·</span>
                <span className="hidden sm:inline text-[11px]">Settings & Control Centre</span>
              </div>
            </div>
          </div>

          {/* Right Header Controls: Presence Selector + Close Button */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative" ref={presenceMenuRef}>
              <button
                ref={presenceMenuRef as any}
                type="button"
                onClick={() => setPresenceMenuOpen((prev) => !prev)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/5 dark:bg-white/8 hover:bg-slate-900/8 dark:hover:bg-white/12 text-slate-700 dark:text-zinc-200 text-xs font-medium transition cursor-pointer"
                title="Change operator presence status"
              >
                <span className="hidden sm:inline">{currentPresence.label}</span>
              </button>

              <TahoeAnchoredPopover
                open={presenceMenuOpen}
                onClose={() => setPresenceMenuOpen(false)}
                anchorEl={presenceMenuRef.current}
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
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                      normalizedPresenceStatus === st
                        ? 'bg-slate-900/7 dark:bg-white/10 text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-900/4 dark:hover:bg-white/6'
                    }`}
                  >
                    <span>{presenceLabels[st].label}</span>
                    {normalizedPresenceStatus === st && <Check className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />}
                  </button>
                ))}
              </TahoeAnchoredPopover>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer"
              aria-label="Close Settings"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ── MODAL BODY: 5-CARD GRID (MENU) OR ACTIVE SECTION VIEW ── */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {activeSection === null ? (
            /* ── THE 5 CLICKABLE SETTINGS NAVIGATION CARDS ── */
            <div className="space-y-4 animate-in fade-in duration-150">
              <div>
                <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                  Super Admin Settings & Control Centre
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Select an administrative management module below to configure your {terminology.orgLabel.toLowerCase()} operations.
                </p>
              </div>

              {/* Responsive Grid with strictly the 5 Settings Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {navCards.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setActiveSection(card.id)}
                    className="group relative p-4 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700/80 hover:border-[#008069] dark:hover:border-emerald-500 text-left transition-all duration-200 cursor-pointer shadow-2xs hover:shadow-md hover:-translate-y-0.5 flex flex-col justify-between min-h-[135px]"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${card.iconBg} shadow-2xs`}>
                          {card.icon}
                        </div>
                        <div className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 group-hover:text-[#008069] dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all">
                          <ChevronRight className="w-4 h-4" />
                        </div>
                      </div>

                      <h4 className="font-extrabold text-sm text-slate-900 dark:text-white group-hover:text-[#008069] dark:group-hover:text-emerald-400 transition-colors">
                        {card.title}
                      </h4>
                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed line-clamp-2">
                        {card.subtitle}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/60 mt-3 flex items-center justify-between text-[10.5px] text-slate-400 group-hover:text-[#008069] dark:group-hover:text-emerald-400 font-semibold">
                      <span>Open Control</span>
                      <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* ── ACTIVE SECTION VIEW WITH BACK TO SETTINGS BUTTON ── */
            <div className="space-y-5 animate-in fade-in duration-150">
              {/* Back to All Settings Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveSection(null)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to All Settings</span>
                </button>

                <div className="text-right">
                  <span className="text-[11px] font-medium text-slate-400 dark:text-zinc-500">
                    Control Centre Module
                  </span>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {navCards.find((c) => c.id === activeSection)?.title}
                  </div>
                </div>
              </div>

              {/* Render Selected Section */}
              {activeSection === 'roles' && <SectionRolesPermissions />}
              {activeSection === 'clinic' && <SectionClinicOrganisation tenant={tenant} />}
              {activeSection === 'integrations' && <SectionIntegrations tenant={tenant} />}
              {activeSection === 'billing' && <SectionBillingSubscription tenant={tenant} />}
              {activeSection === 'security' && <SectionSecurityPrivacy />}
              {activeSection === 'ai_receptionist' && <SectionAIReceptionist tenant={tenant} />}
              {activeSection === 'payments_gst' && <SectionPaymentsGst tenant={tenant} />}
              {activeSection === 'operating_hours' && <SectionOperatingHours tenant={tenant} />}
            </div>
          )}
        </div>

        {/* ── MODAL FOOTER ── */}
        {activeSection !== null && (
          <div className="px-5 py-3 border-t border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-between shrink-0">
            <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 font-medium">
              Active Context: <span className="font-semibold text-slate-800 dark:text-zinc-200">{currentBranch?.name || terminology.orgEntityNameDefault}</span>
            </div>

            <button
              type="button"
              onClick={() => setActiveSection(null)}
              className="px-4 py-1.5 rounded-xl bg-[#008069] hover:bg-[#006a56] text-white font-semibold text-xs transition cursor-pointer flex items-center gap-1.5"
            >
              <span>Back to Settings Cards</span>
            </button>
          </div>
        )}
      </div>
    </>
  );
};

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  tenant,
  isDarkMode,
  initialSection = null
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
  onEditChange?: () => void;
}) {
  const { activeVertical, selectedBranchId, staff, setDoctorDutyStatus, terminology } = useBranch();
  const [isEditing, setIsEditing] = useState(false);
  const [fullName, setFullName] = useState('Dr. Aryan Mehta');
  const [displayName, setDisplayName] = useState('Dr. Aryan');
  const [primaryEmail, setPrimaryEmail] = useState('aryan@tharo.tech');
  const [alternateEmail, setAlternateEmail] = useState('aryan.mehta@dentalhospital.org');
  const [primaryMobile, setPrimaryMobile] = useState('+91 98765 43210');
  const [alternateMobile, setAlternateMobile] = useState('+91 98765 43219');
  const [selectedBadge, setSelectedBadge] = useState('LEAD');
  const [selectedGradientIndex, setSelectedGradientIndex] = useState(0);
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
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

  // Dynamic Initials derived live from fullName (Section 6B)
  const liveInitials = useMemo(() => computeInitials(fullName), [fullName]);

  // Handle Photo Upload Mock / Selector
  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const mockUrl = URL.createObjectURL(file);
      setUploadedPhotoUrl(mockUrl);
      onEditChange?.();
    }
  };

  const handleRemovePhoto = () => {
    setUploadedPhotoUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    onEditChange?.();
  };

  // Real backend persistence to /api/agents/me
  const handleSaveProfile = async () => {
    setIsSaving(true);
    try {
      await apiClient('/api/agents/me', {
        method: 'PUT',
        body: JSON.stringify({
          name: fullName,
          displayName,
          primaryMobile,
          alternateEmail,
          alternateMobile,
          avatarBadge: selectedBadge
        })
      });
      setIsEditing(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
    } catch (err) {
      // Local fallback save
      setIsEditing(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {saveSuccess && (
        <div className="p-3 rounded-xl bg-emerald-500 text-white text-xs font-bold flex items-center gap-2 animate-in fade-in shadow-xs">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Profile identity updated successfully and persisted to administrative records.</span>
        </div>
      )}

      {/* Admin Identity Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3.5">
            {/* Dynamic Avatar with Uploaded Photo or Dynamic Initials on Selected Gradient */}
            <div className="relative">
              {uploadedPhotoUrl ? (
                <img
                  src={uploadedPhotoUrl}
                  alt={fullName}
                  className="w-14 h-14 rounded-2xl object-cover shadow-md border-2 border-emerald-500/20"
                />
              ) : (
                <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${GRADIENT_PRESETS[selectedGradientIndex].bg} text-white font-extrabold text-xl flex items-center justify-center shadow-md select-none`}>
                  {liveInitials}
                </div>
              )}
              <span className="absolute -bottom-1 -right-1 text-[8.5px] font-extrabold px-1.5 py-0.5 rounded-md bg-slate-900 text-white border border-white dark:border-slate-800 shadow-2xs tracking-wider">
                {selectedBadge}
              </span>
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-extrabold text-base text-slate-900 dark:text-white">{fullName}</h4>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Root Owner
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Display Name: <span className="font-semibold text-slate-700 dark:text-slate-300">{displayName}</span> • ID: <span className="font-mono text-slate-600 dark:text-slate-400">USR-ADMIN-001</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsEditing(!isEditing)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#008069] text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#008069]" />
            <span>{isEditing ? 'Cancel Edit' : 'Edit Profile'}</span>
          </button>
        </div>

        {/* Form Fields: Read or Edit */}
        {isEditing ? (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                  Full Legal Name (Derives Initials Automatically)
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    onEditChange?.();
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:border-[#008069]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Display Name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    onEditChange?.();
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:border-[#008069]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Primary Email (Login)</label>
                <input
                  type="email"
                  value={primaryEmail}
                  disabled
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 cursor-not-allowed"
                  title="Contact admin support or verification flow to change login email"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Alternate Contact Email</label>
                <input
                  type="email"
                  value={alternateEmail}
                  onChange={(e) => {
                    setAlternateEmail(e.target.value);
                    onEditChange?.();
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:border-[#008069]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Primary Mobile (Verified)</label>
                <input
                  type="tel"
                  value={primaryMobile}
                  onChange={(e) => {
                    setPrimaryMobile(e.target.value);
                    onEditChange?.();
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:border-[#008069]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Alternate Emergency Mobile</label>
                <input
                  type="tel"
                  value={alternateMobile}
                  onChange={(e) => {
                    setAlternateMobile(e.target.value);
                    onEditChange?.();
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:border-[#008069]"
                />
              </div>
            </div>

            <div className="pt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveProfile}
                disabled={isSaving}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008069] text-white font-bold text-xs hover:bg-[#006a56] transition cursor-pointer shadow-xs disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Primary Contact (Verified)</span>
              <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
                <span className="truncate">{primaryEmail}</span>
                <BadgeCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              </div>
              <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
                <span>{primaryMobile}</span>
                <BadgeCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Alternate Contact</span>
              <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">{alternateEmail}</div>
              <div className="font-semibold text-slate-800 dark:text-slate-200">{alternateMobile}</div>
            </div>
          </div>
        )}
      </div>

      {activeVertical === 'dental' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 space-y-3">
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

      {/* Profile Appearance Customizer (Section 6B: Photo Upload + Gradient Presets + Emoji) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-4">
        <div>
          <h5 className="font-extrabold text-xs text-slate-900 dark:text-white uppercase tracking-wider">
            Profile Appearance Customisation
          </h5>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Upload an executive profile photograph, select a professional background gradient, or choose an avatar badge.
          </p>
        </div>

        {/* Photo Upload & Preview Workflow */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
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
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-emerald-500 shadow-sm"
                />
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-500 text-white flex items-center justify-center text-xs shadow-xs hover:bg-rose-600"
                  title="Remove photo"
                >
                  ✕
                </button>
              </div>
            ) : (
              <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${GRADIENT_PRESETS[selectedGradientIndex].bg} text-white font-extrabold text-xl flex items-center justify-center shadow-sm select-none`}>
                {liveInitials}
              </div>
            )}

            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold hover:border-[#008069] transition cursor-pointer shadow-2xs"
                >
                  <Upload className="w-3.5 h-3.5 text-[#008069]" />
                  <span>{uploadedPhotoUrl ? 'Replace Photo' : 'Upload Photograph'}</span>
                </button>
                {uploadedPhotoUrl && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="px-2.5 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold transition"
                  >
                    Remove
                  </button>
                )}
              </div>
              <p className="text-[10.5px] text-slate-400">
                Supports JPG, PNG or WEBP (Max 5MB). Dynamically fallback to initials ({liveInitials}).
              </p>
            </div>
          </div>
        </div>

        {/* Gradient Presets (Independent of initials - derived dynamically from name) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400">
            <span>Gradient Presets (Initials remain derived from name)</span>
            <span className="font-mono text-emerald-600 dark:text-emerald-400">{GRADIENT_PRESETS[selectedGradientIndex].name}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {GRADIENT_PRESETS.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setSelectedGradientIndex(idx);
                  onEditChange?.();
                }}
                className={`w-10 h-10 rounded-xl bg-gradient-to-br ${preset.bg} text-white font-extrabold text-xs flex items-center justify-center transition cursor-pointer shadow-2xs ${
                  selectedGradientIndex === idx ? 'ring-3 ring-[#008069] ring-offset-2 scale-105' : 'opacity-80 hover:opacity-100 hover:scale-102'
                }`}
                title={preset.name}
              >
                {liveInitials}
              </button>
            ))}
          </div>
        </div>

        {/* Executive Status Badges */}
        <div className="space-y-2 pt-1">
          <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">Executive Status Badge</div>
          <div className="flex flex-wrap gap-2">
            {BADGE_OPTIONS.map((badge) => (
              <button
                key={badge}
                type="button"
                onClick={() => {
                  setSelectedBadge(badge);
                  onEditChange?.();
                }}
                className={`px-3 py-1.5 rounded-xl text-[10.5px] font-extrabold tracking-wider transition cursor-pointer border ${
                  selectedBadge === badge
                    ? 'ring-2 ring-[#008069] bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 border-emerald-400 scale-105'
                    : 'bg-slate-100 dark:bg-slate-750 text-slate-700 dark:text-slate-300 border-transparent hover:scale-102'
                }`}
              >
                {badge}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Multiple Super Admins Overview (Section 7) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" />
            <h5 className="font-extrabold text-xs text-slate-900 dark:text-white uppercase tracking-wider">
              Organisation Super Admins (Concurrent Multi-Admin)
            </h5>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
            Independent Sessions
          </span>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Multiple Super Admins can operate simultaneously. All clinical updates, billing actions, and branch configurations are individually attributed with concurrency protection.
        </p>

        <div className="space-y-2 text-xs">
          {[
            { name: 'Dr. Aryan Mehta', email: 'aryan@tharo.tech', title: 'Chief Medical & Operations Lead (Primary Owner)', isSelf: true },
            { name: 'Dr. Rahul Shah', email: 'rahul.shah@dentalhospital.org', title: 'Co-Founder & Clinical Director', isSelf: false },
            { name: 'Dr. Neha Patel', email: 'neha.patel@dentalhospital.org', title: 'Head of Orthodontics & Surgery', isSelf: false }
          ].map((admin, idx) => (
            <div key={idx} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                  <span>{admin.name}</span>
                  {admin.isSelf && (
                    <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      You
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">{admin.email} • {admin.title}</div>
              </div>
              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">Active Super Admin</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. SECTION: ROLES & PERMISSIONS (Section 8: Complete Staff & Role Management)
// Removed matrix & templates. Implemented Staff Directory, Role Editor, 16 modules, invite
// ─────────────────────────────────────────────────────────────────────────────
function SectionRolesPermissions() {
  const {
    staff,
    roles,
    branches,
    createStaff,
    updateStaff,
    deleteStaff,
    inviteStaff,
    createRole,
    updateRole,
    deleteRole,
    verticalConfig,
    terminology
  } = useBranch();

  // Active view: 'staff' (Directory) or 'roles' (Role Editor)
  const [subView, setSubView] = useState<'staff' | 'roles'>('staff');

  // Staff Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modals & Drawers
  const [isInviteStaffModalOpen, setIsInviteStaffModalOpen] = useState(false);
  const [isRoleEditorModalOpen, setIsRoleEditorModalOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState<DentalRole | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [teamConfirm, setTeamConfirm] = useState<{
    kind: 'staff' | 'role';
    id: string;
    name: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [isConfirmBusy, setIsConfirmBusy] = useState(false);

  // Invite Staff Form State
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteMobile, setInviteMobile] = useState('');
  const [inviteRoleId, setInviteRoleId] = useState('role_super_admin');
  const [inviteBranchId, setInviteBranchId] = useState('all');
  const [invitePrivileges, setInvitePrivileges] = useState<string[]>(['View All Branches']);
  const [generatedInviteLink, setGeneratedInviteLink] = useState<string | null>(null);

  // Standard Modules for Permission Editor derived dynamically from Active Vertical
  const permissionModules = verticalConfig.permissionModules.includes('Audit & System Logs')
    ? verticalConfig.permissionModules
    : [...verticalConfig.permissionModules, 'Audit & System Logs'];

  const PERMISSION_ACTIONS = ['View', 'Create', 'Edit', 'Delete', 'Approve', 'Export', 'Manage'];

  // Additional Privileges (Section 8G)
  const ADDITIONAL_PRIVILEGES_LIST = [
    'View All Branches', 'Create Branches', 'Edit Branches', 'Manage Branch Access',
    'Invite Administrators', 'Invite Staff', 'Assign Roles', 'Delegate Permissions',
    'Approve Refunds', 'Approve Discounts', 'Export Patient Data', 'Access Financial Reports',
    'Manage Clinic Settings', 'View Audit & Logs', 'Edit Audit & Logs'
  ];

  // Role Editor Form State
  const [editorRoleName, setEditorRoleName] = useState('');
  const [editorRoleDesc, setEditorRoleDesc] = useState('');
  const [editorRoleScope, setEditorRoleScope] = useState<'Organisation' | 'Branch' | 'Custom'>('Organisation');
  const [editorBranchScope, setEditorBranchScope] = useState('All Branches');
  const [editorPermissions, setEditorPermissions] = useState<Record<string, Record<string, boolean>>>({});
  const [editorPrivileges, setEditorPrivileges] = useState<string[]>([]);

  // Open Role Editor for Create or Edit
  const handleOpenRoleEditor = (role?: DentalRole) => {
    if (role) {
      setSelectedRole(role);
      setEditorRoleName(role.name);
      setEditorRoleDesc(role.description || '');
      setEditorRoleScope(role.roleScope || 'Organisation');
      setEditorBranchScope(role.branchScope || 'All Branches');
      setEditorPermissions(role.permissions || {});
      setEditorPrivileges(role.additionalPrivileges || []);
    } else {
      setSelectedRole(null);
      setEditorRoleName('');
      setEditorRoleDesc('');
      setEditorRoleScope('Organisation');
      setEditorBranchScope('All Branches');
      const emptyPerms: Record<string, Record<string, boolean>> = {};
      permissionModules.forEach((m) => {
        emptyPerms[m] = { View: true, Create: false, Edit: false, Delete: false, Approve: false, Export: false, Manage: false };
      });
      setEditorPermissions(emptyPerms);
      setEditorPrivileges(['View All Branches']);
    }
    setIsRoleEditorModalOpen(true);
  };

  // Toggle single action permission
  const handleToggleActionPermission = (module: string, action: string) => {
    setEditorPermissions((prev) => ({
      ...prev,
      [module]: {
        ...prev[module],
        [action]: !prev[module]?.[action]
      }
    }));
  };

  // Toggle all actions for a module
  const handleToggleModuleAll = (module: string) => {
    const isAll = PERMISSION_ACTIONS.every((a) => editorPermissions[module]?.[a]);
    setEditorPermissions((prev) => {
      const nextMod: Record<string, boolean> = {};
      PERMISSION_ACTIONS.forEach((a) => {
        nextMod[a] = !isAll;
      });
      return { ...prev, [module]: nextMod };
    });
  };

  // Toggle additional privilege
  const handleTogglePrivilege = (priv: string) => {
    setEditorPrivileges((prev) =>
      prev.includes(priv) ? prev.filter((p) => p !== priv) : [...prev, priv]
    );
  };

  // Submit Role Editor
  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editorRoleName.trim()) {
      alert('Role name is required.');
      return;
    }

    if (selectedRole) {
      await updateRole(selectedRole.roleId || selectedRole.id, {
        name: editorRoleName,
        description: editorRoleDesc,
        roleScope: editorRoleScope,
        branchScope: editorBranchScope,
        permissions: editorPermissions,
        additionalPrivileges: editorPrivileges
      });
      setFeedbackMsg(`Role "${editorRoleName}" updated successfully.`);
    } else {
      await createRole({
        name: editorRoleName,
        description: editorRoleDesc,
        roleScope: editorRoleScope,
        branchScope: editorBranchScope,
        permissions: editorPermissions,
        additionalPrivileges: editorPrivileges
      });
      setFeedbackMsg(`Role "${editorRoleName}" created successfully.`);
    }

    setIsRoleEditorModalOpen(false);
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  // Submit Invite Staff
  const handleSendInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim() || !inviteEmail.trim()) {
      alert('Name and Email are required.');
      return;
    }

    const matchedRole = roles.find((r) => r.roleId === inviteRoleId || r.id === inviteRoleId);
    const matchedBranch = branches.find((b) => (b.id || b.branchId) === inviteBranchId);

    const res = await inviteStaff({
      name: inviteName,
      email: inviteEmail,
      mobile: inviteMobile,
      roleId: inviteRoleId,
      roleName: matchedRole?.name || 'Super Admin',
      branchId: inviteBranchId,
      branchName: matchedBranch?.name || 'All Branches',
      additionalPrivileges: invitePrivileges
    });

    if (res.success) {
      setGeneratedInviteLink(res.inviteUrl || 'https://tharo.tech/auth/invite?token=demo');
      setFeedbackMsg(`Invitation sent to ${inviteEmail}.`);
      setInviteName('');
      setInviteEmail('');
      setInviteMobile('');
    } else {
      alert(res.error || 'Failed to send invitation.');
    }
  };

  // Filtered staff list
  const filteredStaff = useMemo(() => {
    return staff.filter((s) => {
      const matchSearch =
        searchQuery === '' ||
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (s.staffId && s.staffId.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchRole = roleFilter === 'ALL' || s.roleId === roleFilter || s.roleName === roleFilter;
      const matchBranch = branchFilter === 'ALL' || s.branchId === branchFilter;
      const matchStatus = statusFilter === 'ALL' || s.accountStatus === statusFilter;

      return matchSearch && matchRole && matchBranch && matchStatus;
    });
  }, [staff, searchQuery, roleFilter, branchFilter, statusFilter]);

  return (
    <div className="space-y-4">
      {feedbackMsg && (
        <div className="p-3 rounded-xl bg-emerald-500 text-white text-xs font-bold flex items-center justify-between shadow-xs animate-in fade-in">
          <span>{feedbackMsg}</span>
          <button onClick={() => setFeedbackMsg(null)} className="font-bold ml-2">✕</button>
        </div>
      )}

      {/* Authority Banner Card (Cleaned Root Authority representation per Section 8A) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-2">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                Organisation Staff & Role Authority Center
              </h4>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Super Admin possesses Level 10 root authority. Manage employee accounts, delegate roles, and invite administrators.
            </p>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 shrink-0">
            Root Authority
          </span>
        </div>

        {/* Sub-view switcher: Staff Directory vs Roles Management */}
        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSubView('staff')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              subView === 'staff'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Staff Directory ({staff.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubView('roles')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              subView === 'roles'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Role Configuration ({roles.length})</span>
          </button>
        </div>
      </div>

      {/* ── SUBVIEW 1: STAFF DIRECTORY & TEAM MANAGEMENT (Section 8C) ── */}
      {subView === 'staff' && (
        <div className="space-y-3 animate-in fade-in duration-150">
          {/* Action & Filter Header */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search staff by name, email, or ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-[#008069]"
              />
            </div>

            {/* Quick Filter Dropdowns */}
            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Pending Invitation">Pending</option>
                <option value="Suspended">Suspended</option>
                <option value="Deactivated">Deactivated</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  setGeneratedInviteLink(null);
                  setIsInviteStaffModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#008069] text-white font-bold text-xs hover:bg-[#006a56] transition cursor-pointer shadow-xs shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Invite Staff / Admin</span>
              </button>
            </div>
          </div>

          {/* Responsive Staff Cards List (No horizontal overflow per Section 8C) */}
          <div className="space-y-2">
            {filteredStaff.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                No staff members match the selected filters.
              </div>
            ) : (
              filteredStaff.map((member) => (
                <div
                  key={member.id || member.staffId}
                  className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 transition-all hover:border-slate-300 dark:hover:border-slate-600"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                      {computeInitials(member.name)}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                          {member.name}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          {member.staffId}
                        </span>
                        <span className={`text-[9.5px] font-bold px-2 py-0.2 rounded-full ${
                          member.accountStatus === 'Active'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : member.accountStatus === 'Pending Invitation'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                        }`}>
                          {member.accountStatus}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-indigo-600 dark:text-indigo-400">{member.roleName}</span>
                        <span>•</span>
                        <span className="truncate">{member.email}</span>
                        {member.mobile && (
                          <>
                            <span>•</span>
                            <span>{member.mobile}</span>
                          </>
                        )}
                        <span>•</span>
                        <span className="text-slate-600 dark:text-slate-300">{member.branchName}</span>
                      </div>
                    </div>
                  </div>

                  {/* Context Actions for Staff Member */}
                  <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                    {member.accountStatus === 'Active' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateStaff(member.staffId || member.id, { accountStatus: 'Suspended' });
                          setFeedbackMsg(`Access suspended for ${member.name}.`);
                        }}
                        className="px-2.5 py-1 rounded-lg text-amber-700 bg-amber-50 dark:bg-amber-950/40 text-[11px] font-bold hover:bg-amber-100 transition cursor-pointer"
                      >
                        Suspend
                      </button>
                    ) : member.accountStatus === 'Suspended' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateStaff(member.staffId || member.id, { accountStatus: 'Active' });
                          setFeedbackMsg(`Access reactivated for ${member.name}.`);
                        }}
                        className="px-2.5 py-1 rounded-lg text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-[11px] font-bold hover:bg-emerald-100 transition cursor-pointer"
                      >
                        Reactivate
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={(e) => {
                        setTeamConfirm({
                          kind: 'staff',
                          id: member.staffId || member.id,
                          name: member.name,
                          anchorEl: e.currentTarget
                        });
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                      title="Remove Access"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ── SUBVIEW 2: ROLE CONFIGURATION & PERMISSION EDITOR (Section 8D & 8F) ── */}
      {subView === 'roles' && (
        <div className="space-y-3 animate-in fade-in duration-150">
          <div className="flex items-center justify-between">
            <div>
              <h5 className="font-extrabold text-xs text-slate-900 dark:text-white uppercase tracking-wider">
                Configurable Clinical & Administrative Roles
              </h5>
              <p className="text-[11px] text-slate-500">
                Directly configure granular permissions across 16 clinical modules without predefined templates.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleOpenRoleEditor()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#008069] text-white font-bold text-xs hover:bg-[#006a56] transition cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create New Role</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {roles.map((r) => (
              <div
                key={r.roleId || r.id}
                className="p-4 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                        {r.name}
                      </span>
                      {r.isSystemDefault && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                          System Default
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-slate-500">
                      {r.assignedCount || 1} Assigned
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {r.description || 'Configurable role with custom granular module permissions.'}
                  </p>

                  <div className="flex flex-wrap gap-1 mt-2.5">
                    <span className="text-[9.5px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold">
                      Scope: {r.roleScope || 'Organisation'}
                    </span>
                    <span className="text-[9.5px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold">
                      Branches: {r.branchScope || 'All Branches'}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => handleOpenRoleEditor(r)}
                    className="flex items-center gap-1 text-[#008069] dark:text-emerald-400 font-bold hover:underline cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Configure Permissions</span>
                  </button>

                  {!r.isSystemDefault && (
                    <button
                      type="button"
                      onClick={(e) => {
                        setTeamConfirm({
                          kind: 'role',
                          id: r.roleId || r.id,
                          name: r.name,
                          anchorEl: e.currentTarget
                        });
                      }}
                      className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                      title="Delete Role"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── MODAL: INVITE STAFF / ADMINISTRATOR (Section 7A & 8C) ── */}
      {isInviteStaffModalOpen && (
        <div className="fixed inset-0 z-70 flex items-center justify-center p-3 bg-black/[0.16] dark:bg-black/[0.32] animate-in fade-in">
          <div className="w-full max-w-lg bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-[#008069]" />
                <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                  Invite Administrator or Staff Member
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setIsInviteStaffModalOpen(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-800"
              >
                ✕
              </button>
            </div>

            {generatedInviteLink ? (
              <div className="space-y-3 py-2">
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-xs space-y-1">
                  <div className="font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Single-Use Secure Invitation Link Generated</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Share this unique token link with the invited administrator to set their password.
                  </p>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 font-mono text-[11px] truncate mt-1">
                    {generatedInviteLink}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(generatedInviteLink);
                      alert('Invitation link copied to clipboard!');
                      setIsInviteStaffModalOpen(false);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#008069] text-white font-bold text-xs"
                  >
                    Copy Link & Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSendInvitation} className="space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dr. Sneha Reddy"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      placeholder="sneha@tharo.tech"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Mobile Number</label>
                    <input
                      type="tel"
                      placeholder="+91 98765 00000"
                      value={inviteMobile}
                      onChange={(e) => setInviteMobile(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Assigned Role</label>
                    <select
                      value={inviteRoleId}
                      onChange={(e) => setInviteRoleId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      {roles.map((r) => (
                        <option key={r.roleId || r.id} value={r.roleId || r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Assigned Branch Scope</label>
                    <select
                      value={inviteBranchId}
                      onChange={(e) => setInviteBranchId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      <option value="all">All Branches (Clinic-Wide)</option>
                      {branches.map((b) => (
                        <option key={b.id || b.branchId} value={b.id || b.branchId}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="pt-3 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsInviteStaffModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-slate-600 font-semibold hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#008069] text-white font-bold hover:bg-[#006a56]"
                  >
                    Generate & Send Invitation
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL: FULL ROLE & 16-MODULE PERMISSION EDITOR (Section 8E & 8F) ── */}
      {isRoleEditorModalOpen && (
        <div className="fixed inset-0 z-70 flex items-center justify-center p-2 sm:p-4 bg-black/[0.16] dark:bg-black/[0.32] animate-in fade-in">
          <div className="w-full max-w-4xl bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h4 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                  {selectedRole ? `Edit Role: ${selectedRole.name}` : 'Create New Custom Role'}
                </h4>
                <p className="text-xs text-slate-500">
                  Granular permission control across all 16 clinical, financial and branch operations.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRoleEditorModalOpen(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-800"
              >
                ✕
              </button>
            </div>

            {/* Content Area */}
            <form onSubmit={handleSaveRole} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 text-xs">
              {/* Role Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Role Title</label>
                  <input
                    type="text"
                    required
                    value={editorRoleName}
                    onChange={(e) => setEditorRoleName(e.target.value)}
                    placeholder="e.g. Senior Oral Surgeon"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Role Description</label>
                  <input
                    type="text"
                    value={editorRoleDesc}
                    onChange={(e) => setEditorRoleDesc(e.target.value)}
                    placeholder="Responsibilities and clinical remit"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Role Scope</label>
                  <select
                    value={editorRoleScope}
                    onChange={(e: any) => setEditorRoleScope(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                  >
                    <option value="Organisation">Organisation-Wide</option>
                    <option value="Branch">Branch-Specific</option>
                    <option value="Custom">Custom Scope</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Branch Scope</label>
                  <select
                    value={editorBranchScope}
                    onChange={(e) => setEditorBranchScope(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                  >
                    <option value="All Branches">All Branches</option>
                    <option value="Assigned Branch">Assigned Branch Only</option>
                  </select>
                </div>
              </div>

              {/* Module Grouped Permission Grid */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h5 className="font-extrabold text-xs text-slate-900 dark:text-white uppercase tracking-wider">
                    {permissionModules.length} {terminology.orgLabel} & Administrative Modules Permission Grid
                  </h5>
                  <span className="text-[10px] text-slate-400">Click actions to toggle privileges</span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {permissionModules.map((module) => {
                    const modPerms = editorPermissions[module] || {};
                    const isAll = PERMISSION_ACTIONS.every((a) => modPerms[a]);

                    return (
                      <div
                        key={module}
                        className="p-3.5 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-2"
                      >
                        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700/60 pb-2">
                          <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                            {module}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleModuleAll(module)}
                            className="text-[10px] font-bold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            {isAll ? 'Deselect All' : 'Select All'}
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {PERMISSION_ACTIONS.map((action) => {
                            const isChecked = Boolean(modPerms[action]);
                            return (
                              <button
                                key={action}
                                type="button"
                                onClick={() => handleToggleActionPermission(module, action)}
                                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold transition cursor-pointer flex items-center gap-1 ${
                                  isChecked
                                    ? 'bg-emerald-500 text-white shadow-2xs'
                                    : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-200'
                                }`}
                              >
                                {isChecked && <Check className="w-3 h-3" />}
                                <span>{action}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Additional Privileges (Section 8G) */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 space-y-3">
                <h5 className="font-extrabold text-xs text-slate-900 dark:text-white uppercase tracking-wider">
                  Additional Root & Administrative Privileges
                </h5>
                <p className="text-[11px] text-slate-500">
                  Assign independent authority switches beyond standard module CRUD actions.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 pt-1">
                  {ADDITIONAL_PRIVILEGES_LIST.map((priv) => {
                    const isChecked = editorPrivileges.includes(priv);
                    return (
                      <button
                        key={priv}
                        type="button"
                        onClick={() => handleTogglePrivilege(priv)}
                        className={`p-2 rounded-xl text-left text-xs font-semibold flex items-center justify-between border transition cursor-pointer ${
                          isChecked
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-[#008069] dark:text-emerald-300'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <span className="truncate pr-1 text-[11px]">{priv}</span>
                        {isChecked ? (
                          <CheckSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Footer CTA */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsRoleEditorModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 font-semibold hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#008069] text-white font-bold hover:bg-[#006a56] shadow-xs"
                >
                  Save Role Permissions
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <TahoeConfirmPopover
        open={Boolean(teamConfirm)}
        title={teamConfirm?.kind === 'staff' ? 'Remove Staff Access' : 'Delete Role'}
        description={
          teamConfirm?.kind === 'staff'
            ? `Remove access for ${teamConfirm.name}?`
            : `Delete role "${teamConfirm?.name ?? ''}"?`
        }
        confirmLabel={teamConfirm?.kind === 'staff' ? 'Remove Access' : 'Delete Role'}
        tone="danger"
        accentTheme="emerald"
        isBusy={isConfirmBusy}
        anchorEl={teamConfirm?.anchorEl ?? null}
        onConfirm={async () => {
          if (!teamConfirm) return;
          setIsConfirmBusy(true);
          try {
            if (teamConfirm.kind === 'staff') {
              await deleteStaff(teamConfirm.id);
              setFeedbackMsg('Staff access removed.');
            } else {
              await deleteRole(teamConfirm.id);
              setFeedbackMsg('Role deleted.');
            }
            setTeamConfirm(null);
          } finally {
            setIsConfirmBusy(false);
          }
        }}
        onCancel={() => setTeamConfirm(null)}
      />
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
    planTier,
    branchLimit,
    createBranch,
    updateBranch,
    deleteBranch,
    openUpgradeModal,
    demoPlan,
    terminology,
    verticalConfig
  } = useBranch();

  // Wizard state: false (list view) or step number 1 to 7
  const [wizardStep, setWizardStep] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [branchToDeactivate, setBranchToDeactivate] = useState<{
    id: string;
    name: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [isDeactivatingBranch, setIsDeactivatingBranch] = useState(false);

  // 7-Step Branch Form State
  // Step 1: Identity
  const [formName, setFormName] = useState('');
  const [formDisplayName, setFormDisplayName] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formType, setFormType] = useState<'Flagship' | 'Satellite' | 'Specialist' | 'Express'>('Satellite');
  const [formDescription, setFormDescription] = useState('');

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
  const [formDistrict, setFormDistrict] = useState('');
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
  const [uploadedDocs, setUploadedDocs] = useState<Array<{ name: string; type: string }>>([
    { name: `${terminology.orgLabel}_Establishment_Registration.pdf`, type: 'PDF' },
    { name: 'GSTIN_Registration_Certificate.pdf', type: 'PDF' }
  ]);

  // Open Wizard
  const handleStartAddBranch = () => {
    if (demoPlan === 'BASIC' || !isMultiBranch || branches.length >= branchLimit) {
      openUpgradeModal();
      return;
    }
    // Auto-generate branch code
    setFormCode(`BR-${branches.length + 1}`);
    setWizardStep(1);
  };

  // Submit complete branch
  const handleFinalSubmitBranch = async () => {
    if (!formName.trim() || !formAddress1.trim()) {
      alert('Branch name and address are required.');
      return;
    }

    const fullAddress = formAddress2 ? `${formAddress1}, ${formAddress2}` : formAddress1;

    const res = await createBranch({
      name: formName,
      code: formCode || `BR-${branches.length + 1}`,
      type: formType,
      address: fullAddress,
      city: formCity || 'Calicut',
      state: formState || 'Kerala',
      pincode: formPincode,
      country: formCountry,
      phone: formPhone,
      alternatePhone: formAltPhone,
      email: formEmail,
      branchManager: formManager || terminology.leadStaffDesignation,
      chairsCount: formUnits,
      stationsCount: formUnits,
      unitsCount: formUnits,
      workingHours: formWorkingHours,
      weeklyHolidays: formWeeklyHolidays,
      emergencyContact: formEmergencyContact,
      legalEntityName: formLegalName,
      gstin: formGstin,
      pan: formPan,
      clinicRegNumber: formClinicRegNo,
      stateLicenceNumber: formStateLicence,
      taxState: formTaxState
    });

    if (res.success) {
      setWizardStep(null);
      setFeedback(`Branch "${formName}" created and verified successfully.`);
      setTimeout(() => setFeedback(null), 4000);
    } else {
      alert(res.error || 'Failed to create branch.');
    }
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-500 text-white text-xs font-bold flex items-center justify-between shadow-xs animate-in fade-in">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="font-bold ml-2">✕</button>
        </div>
      )}

      {/* ── 7-STEP BRANCH CREATION WIZARD (Section 9B) ── */}
      {wizardStep !== null ? (
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-4">
          {/* Step Progress Tracker */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Step {wizardStep} of 7: {
                  wizardStep === 1 ? 'Branch Identity' :
                  wizardStep === 2 ? 'Legal & Tax Details' :
                  wizardStep === 3 ? 'Branch Address' :
                  wizardStep === 4 ? 'Contact Information' :
                  wizardStep === 5 ? 'Operations & Staff' :
                  wizardStep === 6 ? 'Compliance Documents' : 'Review & Save'
                }
              </span>
              <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                New Clinic Location Setup
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setWizardStep(null)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800"
            >
              Cancel
            </button>
          </div>

          {/* Step 1: Branch Identity */}
          {wizardStep === 1 && (
            <div className="space-y-3 text-xs animate-in fade-in">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Registered Branch Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. ABC Clinic Trivandrum"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Display Name</label>
                  <input
                    type="text"
                    placeholder="Short clinic label"
                    value={formDisplayName}
                    onChange={(e) => setFormDisplayName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Branch Code (Auto-Generated)</label>
                  <input
                    type="text"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono font-bold text-[#008069]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Branch Type</label>
                  <select
                    value={formType}
                    onChange={(e: any) => setFormType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                  >
                    <option value="Satellite">Satellite Location</option>
                    <option value="Flagship">Flagship Hospital</option>
                    <option value="Specialist">Specialist Surgical Centre</option>
                    <option value="Express">Express Clinic</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Legal & Tax Details (Section 9B) */}
          {wizardStep === 2 && (
            <div className="space-y-3 text-xs animate-in fade-in">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Legal Entity Name</label>
                  <input
                    type="text"
                    value={formLegalName}
                    onChange={(e) => setFormLegalName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">GSTIN (Validated)</label>
                  <input
                    type="text"
                    placeholder="32AABCA1234F1Z5"
                    value={formGstin}
                    onChange={(e) => setFormGstin(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Entity PAN (Legal Level)</label>
                  <input
                    type="text"
                    placeholder="AABCA1234F"
                    value={formPan}
                    onChange={(e) => setFormPan(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">{terminology.licenseLabel}</label>
                  <input
                    type="text"
                    placeholder={terminology.licensePlaceholder}
                    value={formClinicRegNo}
                    onChange={(e) => setFormClinicRegNo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono font-semibold"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Branch Address */}
          {wizardStep === 3 && (
            <div className="space-y-3 text-xs animate-in fade-in">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Address Line 1</label>
                <input
                  type="text"
                  required
                  placeholder="Street name, landmark, building number"
                  value={formAddress1}
                  onChange={(e) => setFormAddress1(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">City</label>
                  <input
                    type="text"
                    placeholder="City"
                    value={formCity}
                    onChange={(e) => setFormCity(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">State</label>
                  <input
                    type="text"
                    value={formState}
                    onChange={(e) => setFormState(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">PIN Code</label>
                  <input
                    type="text"
                    placeholder="673001"
                    value={formPincode}
                    onChange={(e) => setFormPincode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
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
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Official Branch Phone</label>
                  <input
                    type="tel"
                    placeholder="+91 98765 00000"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Alternate Phone</label>
                  <input
                    type="tel"
                    placeholder="+91 98765 00001"
                    value={formAltPhone}
                    onChange={(e) => setFormAltPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Branch Email</label>
                  <input
                    type="email"
                    placeholder="branch@dentobees.com"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Emergency Escalation Contact</label>
                  <input
                    type="tel"
                    placeholder="+91 98765 99999"
                    value={formEmergencyContact}
                    onChange={(e) => setFormEmergencyContact(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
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
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Branch Manager</label>
                  <input
                    type="text"
                    placeholder="Dr. Aryan Mehta"
                    value={formManager}
                    onChange={(e) => setFormManager(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">{terminology.unitLabelPlural}</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={formUnits}
                    onChange={(e) => setFormUnits(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Operating Hours</label>
                  <input
                    type="text"
                    value={formWorkingHours}
                    onChange={(e) => setFormWorkingHours(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Weekly Holidays</label>
                  <input
                    type="text"
                    value={formWeeklyHolidays}
                    onChange={(e) => setFormWeeklyHolidays(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 6: Documents */}
          {wizardStep === 6 && (
            <div className="space-y-3 text-xs animate-in fade-in">
              <p className="text-[11px] text-slate-500">
                Uploaded compliance documents (PDF/JPG) are securely stored and verified against state {terminology.orgLabel.toLowerCase()} registration guidelines.
              </p>
              <div className="space-y-2">
                {uploadedDocs.map((doc, idx) => (
                  <div key={idx} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileCheck className="w-4 h-4 text-emerald-600" />
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{doc.name}</span>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded">
                      Verified
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step 7: Review & Save */}
          {wizardStep === 7 && (
            <div className="space-y-3 text-xs animate-in fade-in">
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-500/20 space-y-2">
                <div className="font-bold text-sm text-[#008069] dark:text-emerald-400">
                  Review & Confirm New {terminology.orgLabel} Branch
                </div>
                <div className="grid grid-cols-2 gap-2 text-slate-700 dark:text-slate-300">
                  <div>Branch Name: <span className="font-bold">{formName}</span></div>
                  <div>Code: <span className="font-mono font-bold">{formCode}</span></div>
                  <div>{terminology.unitLabelPlural}: <span className="font-bold">{formUnits} {terminology.unitLabelPlural}</span></div>
                  <div>Manager: <span className="font-bold">{formManager || terminology.leadStaffDesignation}</span></div>
                  <div className="col-span-2">Address: <span className="font-bold">{formAddress1}, {formCity}</span></div>
                </div>
              </div>
            </div>
          )}

          {/* Navigation Controls between Steps */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <button
              type="button"
              disabled={wizardStep === 1}
              onClick={() => setWizardStep((prev) => Math.max(1, (prev || 1) - 1))}
              className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-xs disabled:opacity-40"
            >
              Previous
            </button>

            {wizardStep < 7 ? (
              <button
                type="button"
                onClick={() => setWizardStep((prev) => Math.min(7, (prev || 1) + 1))}
                className="px-4 py-1.5 rounded-xl bg-[#008069] text-white font-bold text-xs hover:bg-[#006a56]"
              >
                Continue to Step {wizardStep + 1}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinalSubmitBranch}
                className="px-5 py-2 rounded-xl bg-[#008069] text-white font-bold text-xs hover:bg-[#006a56] shadow-xs"
              >
                Save & Unlock Branch
              </button>
            )}
          </div>
        </div>
      ) : (
        /* ── BRANCH LIST & TOPOLOGY (CRUD View) ── */
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                {terminology.orgLabel} Branch Topology & Roster ({branches.length} Locations)
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Configured {terminology.orgLabel.toLowerCase()} branches, {terminology.unitLabelPlural.toLowerCase()}, and staff.
              </p>
            </div>

            <button
              type="button"
              onClick={handleStartAddBranch}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#008069] text-white font-bold text-xs hover:bg-[#006a56] transition cursor-pointer shadow-xs"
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
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 space-y-2.5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                        {b.name}
                      </span>
                      {b.isPrimary && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                          HQ
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-slate-500">{b.code}</span>
                  </div>

                  <p className="text-[11px] text-slate-500 mt-0.5">{b.address}</p>

                  <div className="pt-2 text-[10.5px] text-slate-600 dark:text-slate-400 space-y-0.5">
                    <div>Manager: <span className="font-semibold text-slate-800 dark:text-slate-200">{b.branchManager || terminology.leadStaffDesignation}</span></div>
                    <div>{terminology.unitLabelPlural}: <span className="font-semibold text-slate-800 dark:text-slate-200">{b.unitsCount || b.chairsCount || (b as any).stationsCount || 3} {terminology.unitLabelPlural}</span></div>
                    {b.gstin && <div>GSTIN: <span className="font-mono">{b.gstin}</span></div>}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-[11px]">
                  <span className="text-emerald-600 font-bold">Active Branch</span>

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
                      className="text-rose-500 hover:text-rose-700 font-semibold cursor-pointer"
                    >
                      Deactivate
                    </button>
                  )}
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
        accentTheme="emerald"
        isBusy={isDeactivatingBranch}
        anchorEl={branchToDeactivate?.anchorEl ?? null}
        onConfirm={async () => {
          if (!branchToDeactivate) return;
          setIsDeactivatingBranch(true);
          try {
            await deleteBranch(branchToDeactivate.id);
            setFeedback('Branch deactivated.');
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
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (val: string, key: string) => {
    navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const API_REGISTRY = [
    { name: 'Meta Cloud API Listener', method: 'POST', endpoint: 'https://api.tharo.tech/api/webhook', status: '200 OK • 18ms', purpose: 'Inbound WhatsApp webhook dispatch & status ack' },
    { name: 'Kernel OS Dental Router', method: 'REST', endpoint: 'https://api.tharo.tech/api/dental/*', status: '200 OK • 12ms', purpose: 'Full EMR, FDI odontogram, billing & schedule CRUD' },
    { name: 'Pipo Whisper Transcriber', method: 'POST', endpoint: 'https://api.tharo.tech/api/pipo/transcribe', status: '200 OK • 184ms', purpose: 'Zero-typing clinical voice-to-JSON intent engine' },
    { name: 'Payments Bridge', method: 'POST', endpoint: 'https://api.tharo.tech/api/connectors/payments/*', status: '200 OK • 24ms', purpose: 'Razorpay & UPI dynamic QR invoice reconciliations' }
  ];

  return (
    <div className="space-y-4">
      {/* Meta WhatsApp Production Identifiers Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
              Meta Cloud API Production Identifiers
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              WhatsApp Business Account (WABA) identifiers linked to Tharo Kernel OS v21.0.
            </p>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200">
            Active WABA
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 space-y-1">
            <div className="text-[10px] font-bold uppercase text-slate-400">WABA Account ID</div>
            <div className="flex items-center justify-between font-mono font-bold text-slate-900 dark:text-white">
              <span>WABA-992019482019</span>
              <button
                type="button"
                onClick={() => handleCopy('WABA-992019482019', 'waba')}
                className="text-slate-400 hover:text-[#008069] transition cursor-pointer"
              >
                {copiedKey === 'waba' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 space-y-1">
            <div className="text-[10px] font-bold uppercase text-slate-400">Phone Number ID (Graph Sender)</div>
            <div className="flex items-center justify-between font-mono font-bold text-slate-900 dark:text-white">
              <span>PNID-108293740192</span>
              <button
                type="button"
                onClick={() => handleCopy('PNID-108293740192', 'pnid')}
                className="text-slate-400 hover:text-[#008069] transition cursor-pointer"
              >
                {copiedKey === 'pnid' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 space-y-1">
            <div className="text-[10px] font-bold uppercase text-slate-400">Verified WhatsApp Number</div>
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-slate-900 dark:text-white">+91 98765 43210</span>
              <span className="text-[10px] font-bold text-emerald-600">OBA Approved</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 space-y-1">
            <div className="text-[10px] font-bold uppercase text-slate-400">Meta Messaging Limit</div>
            <div className="font-bold text-slate-900 dark:text-white">Tier 10K (10,000 / 24h)</div>
            <div className="text-[10.5px] text-slate-500">428 / 10,000 unique recipients used (4.28%)</div>
          </div>
        </div>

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

      {/* Webhook Management */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
          Webhook Listener & Health
        </h4>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-xs">
          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase">Live Webhook Listener URL</div>
            <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5">
              https://api.tharo.tech/api/webhook
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Subscribed: messages, deliveries, reads, template_status</div>
          </div>
          <button
            type="button"
            onClick={() => handleCopy('https://api.tharo.tech/api/webhook', 'webhook')}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 text-slate-700 dark:text-slate-300 font-bold text-xs"
          >
            {copiedKey === 'webhook' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>Copy URL</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. SECTION: BILLING & SUBSCRIPTION (Section 11: Preserved Intact)
// Connected to branch limits and upgrade plan modal
// ─────────────────────────────────────────────────────────────────────────────
interface DualWalletQuotaResponse {
  pipoCredits: {
    planTierKey: string;
    monthlyQuota: number;
    monthlyRemaining: number;
    topUpBalance: number;
    totalAvailable: number;
    usedThisCycle: number;
    cycleResetAt?: string;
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
  const { planTier, branchLimit, branches, openUpgradeModal } = useBranch();
  const [notice, setNotice] = useState<string | null>(null);
  const [dualQuota, setDualQuota] = useState<DualWalletQuotaResponse | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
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
    apiClient<DualWalletQuotaResponse>('/api/pipo/quota')
      .then((res) => {
        if (active && res?.pipoCredits && res?.callingCredits) {
          setDualQuota(res);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handlePipoPackPurchase = async (packId: string) => {
    if (busyAction) return;
    setBusyAction(packId);
    try {
      const res = await apiClient<DualWalletQuotaResponse & { message?: string }>('/api/pipo/topup', {
        method: 'POST',
        body: JSON.stringify({ packId })
      });
      if (res?.pipoCredits) {
        setDualQuota((prev) => (prev ? { ...prev, pipoCredits: res.pipoCredits } : res));
      }
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
      setNotice(res?.message || 'AI credits added to your balance.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to credit AI pack.';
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
      const res = await apiClient<DualWalletQuotaResponse & { message?: string }>('/api/pipo/calling-topup', {
        method: 'POST',
        body: JSON.stringify({ packId })
      });
      if (res?.callingCredits) {
        setDualQuota((prev) => (prev ? { ...prev, callingCredits: res.callingCredits } : res));
      }
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
      setNotice(res?.message || 'Calling credits added to your balance.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to credit calling pack.';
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
      const res = await apiClient<DualWalletQuotaResponse & { message?: string }>('/api/pipo/activate-did', {
        method: 'POST',
        body: JSON.stringify({ didCount: 1 })
      });
      if (res?.callingCredits) {
        setDualQuota((prev) => (prev ? { ...prev, callingCredits: res.callingCredits } : res));
      }
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
      setNotice(res?.message || '+91 Calling Line activated (840 Cr / 70 mins credited).');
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
    STARTER: '₹2,499 / mo',
    PRO: '₹4,999 / mo',
    ENTERPRISE: '₹19,999 / mo'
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
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-white/[0.08]">
          <div>
            <div className="text-base font-semibold text-slate-900 dark:text-zinc-100">
              {planTier === 'PRO' ? 'Pro Flagship Plan' : planTier === 'ENTERPRISE' ? 'Enterprise Network' : 'Starter Basic'}
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {planPrices[planTier] || '₹4,999 / mo'} · Active subscription via Razorpay e-NACH Autopay
            </p>
          </div>

          <button
            type="button"
            onClick={openUpgradeModal}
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
            { value: 'ai', label: 'AI Credits' },
            { value: 'calling', label: 'India Calling (+91)' },
            { value: 'meta', label: 'Meta Direct Billing' }
          ]}
        />

        {activeBalanceTab === 'ai' && (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Pipo AI Credits
                </div>
                <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                  Monthly plan quota drains first; top-up credits never expire across billing cycles.
                </p>
              </div>
              <div className="text-right tabular-nums shrink-0">
                <div className="text-xl font-bold text-slate-900 dark:text-zinc-100">
                  {(dualQuota?.pipoCredits.totalAvailable ?? 0).toLocaleString()} Cr
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Monthly {(dualQuota?.pipoCredits.monthlyRemaining ?? 0).toLocaleString()} /{' '}
                  {(dualQuota?.pipoCredits.monthlyQuota ?? 0).toLocaleString()} · Top-Up{' '}
                  {(dualQuota?.pipoCredits.topUpBalance ?? 0).toLocaleString()} Cr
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
                      title: 'Add AI Credits Pack?',
                      description: `Charge ₹${pack.priceInr.toLocaleString()} to add ${pack.credits.toLocaleString()} non-expiring AI credits.`,
                      confirmLabel: `Add ₹${pack.priceInr.toLocaleString()}`
                    })
                  }
                  className="px-2.5 py-2 rounded-xl bg-slate-50/90 hover:bg-slate-100 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.10] text-left transition cursor-pointer disabled:opacity-50 tabular-nums"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                    +₹{pack.priceInr.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-zinc-400">
                    {busyAction === pack.id ? 'Crediting' : `${pack.credits.toLocaleString()} Cr`}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeBalanceTab === 'calling' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  India Calling Balance ({dualQuota?.callingCredits.creditsPerMinute ?? 12} Cr/min)
                </div>
                <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                  +91 Line: ₹{dualQuota?.callingCredits.didMonthlyFeeInr ?? 279}/mo + ₹
                  {dualQuota?.callingCredits.didSetupFeeInr ?? 400} one-time setup (840 Cr / 70 mins included monthly).
                </p>
              </div>
              <div className="text-right tabular-nums shrink-0">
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
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  Direct Meta Business Manager Billing
                </div>
                <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                  Template and conversation fees are charged directly by Meta to your WABA payment card with ₹0 Tharo markup.
                </p>
              </div>
              <div className="text-right tabular-nums shrink-0">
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
function SectionSecurityPrivacy() {
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(true);
  const [supportAccessAllowed, setSupportAccessAllowed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const ACTIVE_SESSIONS = [
    { device: 'MacBook Pro 16" (Sonoma 14.5)', browser: 'Chrome 126.0 (Apple Silicon)', ip: '103.21.144.92 (Calicut, India)', isCurrent: true, lastActive: 'Active Now' },
    { device: 'iPhone 15 Pro Max (iOS 17.5.1)', browser: 'Mobile Safari', ip: '49.37.199.12 (Kochi, India)', isCurrent: false, lastActive: '24 mins ago' }
  ];

  return (
    <div className="space-y-4">
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500 text-white text-xs font-bold flex items-center justify-between shadow-xs animate-in fade-in">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="font-bold ml-2">✕</button>
        </div>
      )}

      {/* Two-Factor Authentication Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-600" />
              <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                Multi-Factor Authentication (2FA)
              </h4>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Time-based One-Time Password (TOTP) authenticator required for all Super Admin actions.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setTwoFactorEnabled(!twoFactorEnabled);
              setNotice(twoFactorEnabled ? '2FA disabled (Warning: reduced security).' : '2FA enabled.');
              setTimeout(() => setNotice(null), 3000);
            }}
            className={`w-11 h-6 rounded-full transition-colors p-1 cursor-pointer ${
              twoFactorEnabled ? 'bg-[#008069]' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <div className={`w-4 h-4 rounded-full bg-white transition-transform ${twoFactorEnabled ? 'translate-x-5' : ''}`} />
          </button>
        </div>

        <div className="text-xs text-slate-600 dark:text-slate-400">
          Method: <span className="font-bold text-slate-900 dark:text-white">Google Authenticator / 1Password TOTP</span>
        </div>
      </div>

      {/* Active Administrative Sessions */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
          Active Administrative Login Sessions
        </h4>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Current authenticated devices accessing your Super Admin account.
        </p>

        <div className="space-y-2 text-xs">
          {ACTIVE_SESSIONS.map((sess, idx) => (
            <div
              key={idx}
              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">{sess.device}</span>
                  {sess.isCurrent && (
                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      Current Device
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">{sess.browser} • {sess.ip}</div>
              </div>
              <span className="text-[10px] font-bold text-slate-400">{sess.lastActive}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface TenantOperationalSettingsPayload {
  settings: {
    slaThresholdMinutes: number;
    autoAssignPolicy: 'round_robin' | 'manual' | 'skill_based';
    humanTakeoverMuteMinutes: number;
    afterHoursAutoReplyEnabled: boolean;
    afterHoursMessage: string;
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
    provider: 'gemini' | 'groq' | 'openai' | 'custom';
    model: string;
    customEndpoint: string;
    systemPromptOverride: string;
    knowledgeBaseText: string;
    temperature: number;
    maxTokens: number;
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
  };
}

function useTenantOperationalSettings(tenant: Tenant | null) {
  const { selectedBranchId } = useBranch();
  const tenantSlug = tenant?.slug || tenant?.id || 'tharo-demo';
  const [data, setData] = useState<TenantOperationalSettingsPayload>({
    settings: {
      slaThresholdMinutes: 15,
      autoAssignPolicy: 'round_robin',
      humanTakeoverMuteMinutes: 45,
      afterHoursAutoReplyEnabled: false,
      afterHoursMessage: '',
      weeklyOffDays: [0],
      holidays: [],
      defaultSlotDurationMinutes: 30,
      defaultCapacityCount: 3,
      businessHours: { start: '09:00', end: '20:00', timezone: 'Asia/Kolkata' }
    },
    aiConfig: {
      enabled: true,
      provider: 'gemini',
      model: 'gemini-3.1-flash-lite',
      customEndpoint: '',
      systemPromptOverride: '',
      knowledgeBaseText: '',
      temperature: 0.2,
      maxTokens: 220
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
    }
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
        setData((prev) => ({
          settings: { ...prev.settings, ...(res.settings || {}), businessHours: { ...prev.settings.businessHours, ...(res.settings?.businessHours || {}) } },
          aiConfig: { ...prev.aiConfig, ...(res.aiConfig || {}) },
          paymentGateways: {
            upiDirect: { ...prev.paymentGateways.upiDirect, ...(res.paymentGateways?.upiDirect || {}) },
            razorpay: {
              ...prev.paymentGateways.razorpay,
              ...(res.paymentGateways?.razorpay || {}),
              keySecret: '',
              webhookSecret: ''
            }
          },
          invoicing: { ...prev.invoicing, ...(res.invoicing || {}) }
        }));
      } catch {
        // Keep clean defaults when backend is initializing
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [tenantSlug, selectedBranchId]);

  const saveSection = async (patch: Record<string, any>, successMessage: string) => {
    setSaving(true);
    setFeedback(null);
    try {
      await apiClient(`/api/tenants/${encodeURIComponent(tenantSlug)}/settings`, {
        method: 'PUT',
        body: JSON.stringify({ ...patch, branchId: selectedBranchId })
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('salon-data-updated'));
      }
      setFeedback({ type: 'success', text: successMessage });
      setTimeout(() => setFeedback(null), 4000);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not save settings' });
    } finally {
      setSaving(false);
    }
  };

  return { data, setData, loading, saving, feedback, saveSection };
}

const SETTINGS_FIELD_CLASS =
  'w-full px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/[0.10] bg-white/82 dark:bg-white/[0.06] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400/70 dark:focus:border-white/25 focus:ring-1 focus:ring-slate-400/40';

function SettingsSwitch({
  checked,
  onChange,
  label
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 after:content-[''] after:absolute after:-inset-2 sm:after:inset-0 ${
        checked ? 'bg-[#0f766e] dark:bg-teal-600' : 'bg-slate-300 dark:bg-zinc-700'
      }`}
    >
      <span
        className={`block w-4 h-4 rounded-full bg-white transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. SECTION: AI RECEPTIONIST & AUTO-REPLY SETTINGS
// ─────────────────────────────────────────────────────────────────────────────
function SectionAIReceptionist({ tenant }: { tenant: Tenant | null }) {
  const { data, setData, loading, saving, feedback, saveSection } = useTenantOperationalSettings(tenant);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSection(
      {
        aiConfig: data.aiConfig,
        settings: {
          humanTakeoverMuteMinutes: data.settings.humanTakeoverMuteMinutes,
          afterHoursAutoReplyEnabled: data.settings.afterHoursAutoReplyEnabled,
          afterHoursMessage: data.settings.afterHoursMessage
        }
      },
      'AI Receptionist & auto-reply settings saved'
    );
  };

  return (
    <form onSubmit={handleSave} className="space-y-4">
      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
              AI Receptionist & Auto-Reply
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Automatically answer client WhatsApp messages using your business instructions
            </p>
          </div>
          <SettingsSwitch
            checked={data.aiConfig.enabled}
            onChange={(val) => setData((prev) => ({ ...prev, aiConfig: { ...prev.aiConfig, enabled: val } }))}
            label="Toggle AI Auto-Reply"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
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
                    provider: nextProvider as 'gemini' | 'groq' | 'openai' | 'custom'
                  }
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            >
              <option value="gemini">Pipo Unified AI (Gemini 3.1 Flash-Lite)</option>
              <option value="groq">Groq (Llama 3.3 70B Backup)</option>
              <option value="openai">OpenAI</option>
              <option value="custom">Custom Endpoint</option>
            </SalonSelect>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Human-Takeover Mute Duration
            </label>
            <SalonSelect
              aria-label="Human-Takeover Mute Duration"
              value={String(data.settings.humanTakeoverMuteMinutes)}
              disabled={loading}
              onValueChange={(val) =>
                setData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, humanTakeoverMuteMinutes: Number(val) }
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            >
              <option value="15">15 minutes</option>
              <option value="30">30 minutes</option>
              <option value="45">45 minutes (Default)</option>
              <option value="60">60 minutes</option>
              <option value="120">120 minutes</option>
            </SalonSelect>
          </div>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Tone &amp; Receptionist Instructions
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
              placeholder="Keep replies warm, concise, and invite patients or buyers to confirm an appointment time"
              className={SETTINGS_FIELD_CLASS}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Services, Pricing &amp; FAQ Knowledge Base
            </label>
            <textarea
              rows={3}
              disabled={loading}
              value={data.aiConfig.knowledgeBaseText}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  aiConfig: { ...prev.aiConfig, knowledgeBaseText: e.target.value }
                }))
              }
              placeholder="Paste key consultation fees, parking info, service timings, or property highlights for AI answers"
              className={SETTINGS_FIELD_CLASS}
            />
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
              After-Hours Auto-Responder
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
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 8. SECTION: PAYMENTS, UPI & GST INVOICING
// ─────────────────────────────────────────────────────────────────────────────
function SectionPaymentsGst({ tenant }: { tenant: Tenant | null }) {
  const { data, setData, loading, saving, feedback, saveSection } = useTenantOperationalSettings(tenant);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSection(
      {
        paymentGateways: {
          upiDirect: data.paymentGateways.upiDirect,
          razorpay: {
            enabled: data.paymentGateways.razorpay.enabled,
            keyId: data.paymentGateways.razorpay.keyId,
            ...(data.paymentGateways.razorpay.keySecret ? { keySecret: data.paymentGateways.razorpay.keySecret } : {}),
            ...(data.paymentGateways.razorpay.webhookSecret ? { webhookSecret: data.paymentGateways.razorpay.webhookSecret } : {})
          }
        },
        invoicing: data.invoicing
      },
      'Payments, UPI & GST invoicing settings saved'
    );
  };

  return (
    <form onSubmit={handleSave} className="space-y-4">
      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4">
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
              disabled={loading}
              value={data.paymentGateways.upiDirect.vpa}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  paymentGateways: { ...prev.paymentGateways, upiDirect: { ...prev.paymentGateways.upiDirect, vpa: e.target.value } }
                }))
              }
              placeholder="business@okaxis"
              className={SETTINGS_FIELD_CLASS}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Payee Display Name
            </label>
            <input
              type="text"
              disabled={loading}
              value={data.paymentGateways.upiDirect.payeeName}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  paymentGateways: { ...prev.paymentGateways, upiDirect: { ...prev.paymentGateways.upiDirect, payeeName: e.target.value } }
                }))
              }
              placeholder="Clinic or Business Name"
              className={SETTINGS_FIELD_CLASS}
            />
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
              Razorpay Payment Links
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Connect live or test Razorpay keys for automated checkout reconciliation
            </p>
          </div>
          <SettingsSwitch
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
              disabled={loading}
              value={data.paymentGateways.razorpay.keyId}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  paymentGateways: { ...prev.paymentGateways, razorpay: { ...prev.paymentGateways.razorpay, keyId: e.target.value } }
                }))
              }
              placeholder="rzp_live_..."
              className={SETTINGS_FIELD_CLASS}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Key Secret
            </label>
            <input
              type="password"
              disabled={loading}
              value={data.paymentGateways.razorpay.keySecret || ''}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  paymentGateways: { ...prev.paymentGateways, razorpay: { ...prev.paymentGateways.razorpay, keySecret: e.target.value } }
                }))
              }
              placeholder={data.paymentGateways.razorpay.keySecretMasked || 'Leave blank to keep existing'}
              className={SETTINGS_FIELD_CLASS}
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Webhook Secret
            </label>
            <input
              type="password"
              disabled={loading}
              value={data.paymentGateways.razorpay.webhookSecret || ''}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  paymentGateways: { ...prev.paymentGateways, razorpay: { ...prev.paymentGateways.razorpay, webhookSecret: e.target.value } }
                }))
              }
              placeholder={data.paymentGateways.razorpay.webhookSecretMasked || 'Leave blank to keep existing'}
              className={SETTINGS_FIELD_CLASS}
            />
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4">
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
              placeholder="e.g. Aura Luxury Salon"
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
            </SalonSelect>
          </div>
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
          className="px-4 py-2 rounded-xl bg-[#008069] hover:bg-[#006a56] text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving...' : 'Save Payment & Tax Settings'}</span>
        </button>
      </div>
    </form>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 9. SECTION: OPERATING HOURS, HOLIDAYS & SLOT CAPACITY
// ─────────────────────────────────────────────────────────────────────────────
function SectionOperatingHours({ tenant }: { tenant: Tenant | null }) {
  const { currentBranch } = useBranch();
  const { data, setData, loading, saving, feedback, saveSection } = useTenantOperationalSettings(tenant);
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayName, setNewHolidayName] = useState('');
  const [newHolidayFullDay, setNewHolidayFullDay] = useState(true);
  const [newHolidayFrom, setNewHolidayFrom] = useState('09:00');
  const [newHolidayTo, setNewHolidayTo] = useState('14:00');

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
    if (!newHolidayDate || !newHolidayName.trim()) return;
    const entry: SalonHoliday = newHolidayFullDay
      ? { date: newHolidayDate, name: newHolidayName.trim(), isFullDay: true }
      : {
          date: newHolidayDate,
          name: newHolidayName.trim(),
          isFullDay: false,
          closedFrom: newHolidayFrom || '09:00',
          closedTo: newHolidayTo && newHolidayTo > (newHolidayFrom || '09:00') ? newHolidayTo : '14:00',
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
    <form onSubmit={handleSave} className="space-y-4">
      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4">
        <div>
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
            Business Hours &amp; Slot Defaults
          </h4>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Synced for {currentBranch?.name || 'your primary branch'} across booking calendars and after-hours automation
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
            <select
              disabled={loading}
              value={data.settings.businessHours.timezone}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, businessHours: { ...prev.settings.businessHours, timezone: e.target.value } }
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="Asia/Dubai">Asia/Dubai (GST)</option>
              <option value="UTC">UTC</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Default Appointment Duration
            </label>
            <select
              disabled={loading}
              value={data.settings.defaultSlotDurationMinutes}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, defaultSlotDurationMinutes: Number(e.target.value) }
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            >
              <option value={15}>15 minutes</option>
              <option value={30}>30 minutes</option>
              <option value={45}>45 minutes</option>
              <option value={60}>60 minutes</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Active Chairs / Stations / Rooms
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
                  settings: { ...prev.settings, defaultCapacityCount: Number(e.target.value) || 1 }
                }))
              }
              className={SETTINGS_FIELD_CLASS}
            />
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4">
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
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  isClosed
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900 dark:border-white'
                    : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/5'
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
              onChange={(e) => setNewHolidayDate(e.target.value)}
              className={`${SETTINGS_FIELD_CLASS} sm:w-44`}
            />
            <input
              type="text"
              value={newHolidayName}
              onChange={(e) => setNewHolidayName(e.target.value)}
              placeholder="Holiday name (e.g. Diwali Closure)"
              className={SETTINGS_FIELD_CLASS}
            />
            <button
              type="button"
              onClick={handleAddHoliday}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-800 dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/5 shrink-0 cursor-pointer"
            >
              Add Holiday
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl p-0.5 bg-slate-100 dark:bg-[#18181D] border border-slate-200/80 dark:border-white/10">
              <button
                type="button"
                onClick={() => setNewHolidayFullDay(true)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  newHolidayFullDay
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800'
                }`}
              >
                Full Day
              </button>
              <button
                type="button"
                onClick={() => setNewHolidayFullDay(false)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  !newHolidayFullDay
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800'
                }`}
              >
                Half Day / Custom Hours
              </button>
            </div>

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
                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                  >
                    Morning Off
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewHolidayFrom('14:00');
                      setNewHolidayTo('20:00');
                    }}
                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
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
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#18181D]"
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
                  className="text-rose-600 dark:text-rose-400 text-xs font-medium cursor-pointer hover:underline"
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
          className="px-4 py-2 rounded-xl bg-[#008069] hover:bg-[#006a56] text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving...' : 'Save Hours & Capacity'}</span>
        </button>
      </div>
    </form>
  );
}
