'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Tenant } from '@/types';
import { DentalBranch } from '@/types/dental';
import { useBranch, PresenceStatus } from '@/context/BranchContext';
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
  Smartphone
} from 'lucide-react';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenant: Tenant | null;
  isDarkMode?: boolean;
}

type SectionId = 'profile' | 'roles' | 'clinic' | 'integrations' | 'billing' | 'security';

interface NavCard {
  id: SectionId;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  iconBg: string;
  badge?: string;
}

const NAV_CARDS: NavCard[] = [
  {
    id: 'profile',
    title: 'Personal Profile',
    subtitle: 'Admin identity, contact verification, profile appearance & account status.',
    icon: <User className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />,
    iconBg: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800'
  },
  {
    id: 'roles',
    title: 'Roles & Permissions',
    subtitle: '16-module permission cards, role delegation, full role editor & templates.',
    icon: <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />,
    iconBg: 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800'
  },
  {
    id: 'clinic',
    title: 'Clinic & Organisation',
    subtitle: 'Clinic identity, multi-branch topology, add branch & operating hours.',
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
  }
];

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  tenant,
  isDarkMode
}) => {
  const {
    branches,
    currentBranch,
    selectedBranchId,
    switchBranch,
    isMultiBranch,
    planTier,
    branchLimit,
    canAddBranch,
    presenceStatus,
    setPresenceStatus,
    createBranch,
    updateBranch,
    deleteBranch,
    openUpgradeModal
  } = useBranch();

  const [activeSection, setActiveSection] = useState<SectionId | null>(null);
  const [presenceMenuOpen, setPresenceMenuOpen] = useState(false);
  const presenceMenuRef = useRef<HTMLDivElement>(null);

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

  const presenceLabels: Record<PresenceStatus, { label: string; color: string; dot: string }> = {
    online: { label: 'Online', color: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700', dot: 'bg-emerald-500' },
    inclinic: { label: 'In Clinic', color: 'text-amber-700 bg-amber-50 dark:bg-amber-950 dark:text-amber-300 border-amber-300 dark:border-amber-700', dot: 'bg-amber-500' },
    away: { label: 'Away', color: 'text-slate-700 bg-slate-100 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700', dot: 'bg-slate-400' },
    offline: { label: 'Offline', color: 'text-rose-700 bg-rose-50 dark:bg-rose-950 dark:text-rose-300 border-rose-300 dark:border-rose-700', dot: 'bg-rose-500' }
  };

  const currentPresence = presenceLabels[presenceStatus] || presenceLabels.online;

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200"
      >
        {/* ── MODAL HEADER ── */}
        <div className="relative px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between bg-gradient-to-r from-emerald-50/50 via-white to-slate-50/50 dark:from-emerald-950/20 dark:via-[#0f172a] dark:to-slate-900/40">
          <div className="flex items-center gap-3 min-w-0">
            {/* Avatar with Presence Indicator Dot */}
            <div className="relative shrink-0">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-[#008069] to-[#005c4b] text-white flex items-center justify-center font-bold text-base shadow-xs ring-4 ring-emerald-500/10">
                AM
              </div>
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-[#0f172a] ${currentPresence.dot} shadow-xs`}
                title={`Status: ${currentPresence.label}`}
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h2 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white leading-tight truncate">
                  Dr. Aryan Mehta
                </h2>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  Super Admin
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-700/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Account Active
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1 truncate text-[11px] sm:text-xs">
                  <Building2 className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
                  <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                    {currentBranch?.name || 'ABC Clinic Calicut'}
                  </span>
                </span>
                <span className="hidden sm:inline">•</span>
                <span className="hidden sm:inline text-[11px]">Full System Authority</span>
              </div>
            </div>
          </div>

          {/* Right Header Controls: Presence Selector + Close Button */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Operator Availability Status Dropdown */}
            <div className="relative" ref={presenceMenuRef}>
              <button
                type="button"
                onClick={() => setPresenceMenuOpen((prev) => !prev)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer shadow-2xs ${currentPresence.color}`}
                title="Change operator presence status"
              >
                <span className={`w-2 h-2 rounded-full ${currentPresence.dot}`} />
                <span className="hidden sm:inline">{currentPresence.label}</span>
              </button>

              {presenceMenuOpen && (
                <div className="absolute right-0 mt-2 w-40 bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Operator Presence
                  </div>
                  {(['online', 'inclinic', 'away', 'offline'] as PresenceStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setPresenceStatus(st);
                        setPresenceMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        presenceStatus === st
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${presenceLabels[st].dot}`} />
                        <span>{presenceLabels[st].label}</span>
                      </div>
                      {presenceStatus === st && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Modal Close Button */}
            <button
              onClick={onClose}
              className="w-8.5 h-8.5 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              aria-label="Close Profile"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ── MODAL BODY: 6-CARD GRID (MENU) OR ACTIVE SECTION VIEW ── */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {activeSection === null ? (
            /* ── SECTION 2A: SIX CLICKABLE NAVIGATION CARDS ── */
            <div className="space-y-4 animate-in fade-in duration-150">
              <div>
                <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                  Super Admin Control Centre
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Select an administrative management module below to configure your clinic ERP.
                </p>
              </div>

              {/* Responsive Grid: Desktop 3 cols x 2 rows, Tablet 2 cols x 3 rows, Mobile 1 col */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {NAV_CARDS.map((card) => (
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
            /* ── ACTIVE SECTION VIEW WITH BACK TO NAVIGATION BUTTON ── */
            <div className="space-y-5 animate-in fade-in duration-150">
              {/* Back to All Sections Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveSection(null)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to All Sections</span>
                </button>

                <div className="text-right">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Control Centre Module
                  </span>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {NAV_CARDS.find((c) => c.id === activeSection)?.title}
                  </div>
                </div>
              </div>

              {/* Render Selected Section */}
              {activeSection === 'profile' && <SectionPersonalProfile tenant={tenant} currentBranch={currentBranch} />}
              {activeSection === 'roles' && <SectionRolesPermissions />}
              {activeSection === 'clinic' && <SectionClinicOrganisation tenant={tenant} />}
              {activeSection === 'integrations' && <SectionIntegrations tenant={tenant} />}
              {activeSection === 'billing' && <SectionBillingSubscription tenant={tenant} />}
              {activeSection === 'security' && <SectionSecurityPrivacy />}
            </div>
          )}
        </div>

        {/* ── MODAL FOOTER: MINIMAL CLEAN (NO FABRICATED FOOTER) ── */}
        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/40 flex items-center justify-between">
          <div className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
            Active Branch Context: <span className="font-bold text-slate-700 dark:text-slate-300">{currentBranch?.name || 'ABC Clinic Calicut'}</span>
          </div>

          <button
            onClick={activeSection !== null ? () => setActiveSection(null) : onClose}
            className="px-4 py-1.5 rounded-xl bg-[#008069] hover:bg-[#006a56] text-white font-bold text-xs transition cursor-pointer shadow-xs hover:scale-105 active:scale-95"
          >
            {activeSection !== null ? 'Back to Cards' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// 1. SECTION: PERSONAL PROFILE (Section 4)
// Administrative identity, contact verification, profile appearance, multi-admin
// ─────────────────────────────────────────────────────────────────────────────
function SectionPersonalProfile({ tenant, currentBranch }: { tenant: Tenant | null; currentBranch: DentalBranch | null }) {
  const [isEditing, setIsEditing] = useState(false);
  const [fullName, setFullName] = useState('Dr. Aryan Mehta');
  const [displayName, setDisplayName] = useState('Dr. Aryan');
  const [primaryEmail, setPrimaryEmail] = useState('aryan@tharo.tech');
  const [alternateEmail, setAlternateEmail] = useState('aryan.mehta@dentalhospital.org');
  const [primaryMobile, setPrimaryMobile] = useState('+91 98765 43210');
  const [alternateMobile, setAlternateMobile] = useState('+91 98765 43219');
  const [selectedEmoji, setSelectedEmoji] = useState('👨‍⚕️');
  const [selectedAvatarPreset, setSelectedAvatarPreset] = useState(0);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const AVATAR_PRESETS = [
    { bg: 'from-emerald-600 to-teal-700', initials: 'AM' },
    { bg: 'from-indigo-600 to-blue-700', initials: 'AM' },
    { bg: 'from-amber-600 to-orange-700', initials: 'AM' },
    { bg: 'from-purple-600 to-indigo-800', initials: 'AM' },
    { bg: 'from-rose-600 to-pink-700', initials: 'AM' },
    { bg: 'from-slate-700 to-slate-900', initials: 'AM' }
  ];

  const EMOJI_OPTIONS = ['👨‍⚕️', '👩‍⚕️', '🦷', '🏥', '⚡', '🛡️', '🌟', '💼'];

  const handleSave = () => {
    setIsEditing(false);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  return (
    <div className="space-y-4">
      {saveSuccess && (
        <div className="p-3 rounded-xl bg-emerald-500 text-white text-xs font-bold flex items-center gap-2 animate-in fade-in shadow-xs">
          <CheckCircle2 className="w-4 h-4" />
          <span>Profile updated successfully and persisted to administrative records.</span>
        </div>
      )}

      {/* Admin Identity Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3.5">
            <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${AVATAR_PRESETS[selectedAvatarPreset].bg} text-white font-extrabold text-xl flex items-center justify-center shadow-md relative`}>
              {AVATAR_PRESETS[selectedAvatarPreset].initials}
              <span className="absolute -bottom-1 -right-1 text-sm">{selectedEmoji}</span>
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
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Full Legal Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:border-[#008069]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Display Name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:border-[#008069]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Primary Email</label>
                <input
                  type="email"
                  value={primaryEmail}
                  onChange={(e) => setPrimaryEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:border-[#008069]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Alternate Email</label>
                <input
                  type="email"
                  value={alternateEmail}
                  onChange={(e) => setAlternateEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:border-[#008069]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Primary Mobile</label>
                <input
                  type="tel"
                  value={primaryMobile}
                  onChange={(e) => setPrimaryMobile(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:border-[#008069]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Alternate Mobile</label>
                <input
                  type="tel"
                  value={alternateMobile}
                  onChange={(e) => setAlternateMobile(e.target.value)}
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
                onClick={handleSave}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008069] text-white font-bold text-xs hover:bg-[#006a56] transition cursor-pointer shadow-xs"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Changes</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Primary Contact</span>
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

      {/* Profile Appearance Customizer */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <h5 className="font-extrabold text-xs text-slate-900 dark:text-white uppercase tracking-wider">
          Profile Appearance Customisation
        </h5>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Choose a preset avatar style or emoji badge to represent your administrative profile across activity logs and internal communications.
        </p>

        <div className="space-y-2 pt-1">
          <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">Gradient Avatar Presets</div>
          <div className="flex flex-wrap gap-2">
            {AVATAR_PRESETS.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedAvatarPreset(idx)}
                className={`w-9 h-9 rounded-xl bg-gradient-to-br ${preset.bg} text-white font-extrabold text-xs flex items-center justify-center transition cursor-pointer ${
                  selectedAvatarPreset === idx ? 'ring-2 ring-[#008069] ring-offset-2 scale-105' : 'opacity-80 hover:opacity-100'
                }`}
              >
                {preset.initials}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-2">
          <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">Emoji Status Badge</div>
          <div className="flex flex-wrap gap-2">
            {EMOJI_OPTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => setSelectedEmoji(emoji)}
                className={`w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-sm transition cursor-pointer ${
                  selectedEmoji === emoji ? 'ring-2 ring-[#008069] bg-emerald-50 dark:bg-emerald-950 scale-105' : 'hover:scale-105'
                }`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Multiple Super Admins Architecture Overview */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" />
            <h5 className="font-extrabold text-xs text-slate-900 dark:text-white uppercase tracking-wider">
              Organisation Super Admins (3 Registered)
            </h5>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
            Independent Attribution Enforced
          </span>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Every Super Admin operates under an independent user ID with separate credentials and session tokens. All administrative actions and overrides are individually attributed.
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
// 2. SECTION: ROLES & PERMISSIONS (Section 5)
// Responsive grouped permission cards, working action menu, full role editor, predefined templates
// ─────────────────────────────────────────────────────────────────────────────
function SectionRolesPermissions() {
  const [selectedRoleForEdit, setSelectedRoleForEdit] = useState<any | null>(null);
  const [isRoleEditorOpen, setIsRoleEditorOpen] = useState(false);
  const [activeActionsMenu, setActiveActionsMenu] = useState<number | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const MODULES = [
    'Patient Management', 'Appointments', 'Doctors & Staff', 'Dental Treatment Plans',
    'Billing & Invoices', 'Payments & Refunds', 'Pharmacy & Inventory', 'Laboratory Management',
    'CRM & Marketing', 'HR & Payroll', 'Finance & Accounting', 'Reports & Analytics',
    'Branch Management', 'System Configuration', 'Integrations & APIs', 'Data Export & Backup'
  ];

  const PERMISSION_KEYS = ['View', 'Create', 'Edit', 'Delete', 'Approve', 'Export', 'Manage'];

  const [permissionsState, setPermissionsState] = useState<Record<string, Record<string, boolean>>>(() => {
    const initial: Record<string, Record<string, boolean>> = {};
    MODULES.forEach((m) => {
      initial[m] = {};
      PERMISSION_KEYS.forEach((p) => {
        initial[m][p] = true; // Super Admin has all by default
      });
    });
    return initial;
  });

  const [delegatedUsers, setDelegatedUsers] = useState([
    { id: 1, name: 'Dr. Priya Sharma', role: 'Clinic Admin', branch: 'Main Branch', status: 'Active' },
    { id: 2, name: 'Riya Mehta', role: 'Receptionist', branch: 'Main Branch', status: 'Active' },
    { id: 3, name: 'Karan Patel', role: 'Accountant', branch: 'All Branches', status: 'Active' },
    { id: 4, name: 'Anil Verma', role: 'Branch Admin', branch: 'Andheri Branch', status: 'Active' }
  ]);

  const PREDEFINED_TEMPLATES = [
    {
      name: 'Clinic Admin',
      desc: 'Day-to-day operations lead across appointments, billing, staff scheduling and patients.',
      modules: ['Patient Management', 'Appointments', 'Doctors & Staff', 'Billing & Invoices']
    },
    {
      name: 'Dentist / Doctor',
      desc: 'Clinical EMR charts, odontograms, prescription creation and patient diagnosis.',
      modules: ['Patient Management', 'Appointments', 'Dental Treatment Plans', 'Laboratory Management']
    },
    {
      name: 'Receptionist',
      desc: 'Front desk check-ins, queue status, WhatsApp appointment booking and customer triage.',
      modules: ['Patient Management', 'Appointments', 'CRM & Marketing']
    },
    {
      name: 'Accountant',
      desc: 'Invoicing, payment reconciliation, GST reports, refunds and financial summaries.',
      modules: ['Billing & Invoices', 'Payments & Refunds', 'Finance & Accounting', 'Reports & Analytics']
    }
  ];

  const handleTogglePermission = (module: string, perm: string) => {
    setPermissionsState((prev) => ({
      ...prev,
      [module]: {
        ...prev[module],
        [perm]: !prev[module]?.[perm]
      }
    }));
  };

  const handleToggleAllForModule = (module: string) => {
    const currentAll = PERMISSION_KEYS.every((p) => permissionsState[module]?.[p]);
    setPermissionsState((prev) => {
      const nextMod: Record<string, boolean> = {};
      PERMISSION_KEYS.forEach((p) => {
        nextMod[p] = !currentAll;
      });
      return { ...prev, [module]: nextMod };
    });
  };

  const handleApplyTemplate = (tpl: any) => {
    setSelectedRoleForEdit({
      name: `${tpl.name} (Custom)`,
      desc: tpl.desc,
      branchScope: 'All Branches',
      modules: tpl.modules
    });
    setIsRoleEditorOpen(true);
  };

  return (
    <div className="space-y-5">
      {noticeMessage && (
        <div className="p-3 rounded-xl bg-emerald-500 text-white text-xs font-bold flex items-center justify-between shadow-xs animate-in fade-in">
          <span>{noticeMessage}</span>
          <button onClick={() => setNoticeMessage(null)} className="font-bold ml-2">✕</button>
        </div>
      )}

      {/* Authority Overview Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div>
            <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
              Super Admin Administrative Authority
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Full clinic-level authority across all 16 ERP modules, multi-branch topology, and financial ledgers.
            </p>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            Level 10 Root Authority
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 text-center">
            <div className="text-lg font-extrabold text-slate-900 dark:text-white">16 / 16</div>
            <div className="text-[10px] text-slate-400 uppercase font-bold">Modules Active</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 text-center">
            <div className="text-lg font-extrabold text-slate-900 dark:text-white">4 Staff</div>
            <div className="text-[10px] text-slate-400 uppercase font-bold">Delegated Roles</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 text-center">
            <div className="text-lg font-extrabold text-slate-900 dark:text-white">All Branches</div>
            <div className="text-[10px] text-slate-400 uppercase font-bold">Branch Scope</div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 text-center">
            <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">Enforced</div>
            <div className="text-[10px] text-slate-400 uppercase font-bold">Audit Logging</div>
          </div>
        </div>
      </div>

      {/* ── SECTION 5A: RESPONSIVE PERMISSION MANAGEMENT (GROUPED CARDS - NO TABLE) ── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
              Module Permission Control Matrix
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Each module is isolated into responsive grouped cards with granular permission switches.
            </p>
          </div>
        </div>

        {/* Responsive Grid: 2 Columns on Tablet/Desktop, 1 Column on Mobile */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {MODULES.map((module) => {
            const modPerms = permissionsState[module] || {};
            const activeCount = PERMISSION_KEYS.filter((p) => modPerms[p]).length;
            const isFull = activeCount === PERMISSION_KEYS.length;
            const isNone = activeCount === 0;

            return (
              <div
                key={module}
                className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
                    <span>{module}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-md ${
                        isFull
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : isNone
                          ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      {isFull ? 'Full Access' : isNone ? 'No Access' : `Partial (${activeCount}/${PERMISSION_KEYS.length})`}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleToggleAllForModule(module)}
                      className="text-[10px] text-slate-500 hover:text-[#008069] font-semibold underline cursor-pointer"
                    >
                      {isFull ? 'Clear' : 'Select All'}
                    </button>
                  </div>
                </div>

                {/* Compact Toggles for 7 Permissions */}
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 pt-1">
                  {PERMISSION_KEYS.map((perm) => {
                    const isChecked = Boolean(modPerms[perm]);
                    return (
                      <button
                        key={perm}
                        type="button"
                        onClick={() => handleTogglePermission(module, perm)}
                        className={`px-2 py-1.5 rounded-lg text-[10.5px] font-bold text-center transition cursor-pointer flex items-center justify-center gap-1 ${
                          isChecked
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                            : 'bg-slate-50 text-slate-400 border border-slate-200/60 dark:bg-slate-900/40 dark:border-slate-800 hover:text-slate-700'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${isChecked ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`} />
                        <span>{perm}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── SECTION 5B: ROLE DELEGATION WITH WORKING ACTIONS MENU ── */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
            Role Delegation & Staff Assignments
          </h4>
          <button
            type="button"
            onClick={() => {
              setSelectedRoleForEdit({ name: 'New Custom Role', desc: '', branchScope: 'All Branches' });
              setIsRoleEditorOpen(true);
            }}
            className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#008069] text-white font-bold text-xs hover:bg-[#006a56] transition cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Role</span>
          </button>
        </div>

        {/* Delegation Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-[10.5px] font-bold uppercase text-slate-400">
                <th className="pb-2">Staff Name</th>
                <th className="pb-2">Assigned Role</th>
                <th className="pb-2">Branch Scope</th>
                <th className="pb-2">Status</th>
                <th className="pb-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {delegatedUsers.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40 transition">
                  <td className="py-2.5 font-bold text-slate-900 dark:text-white">{u.name}</td>
                  <td className="py-2.5 text-slate-600 dark:text-slate-400">{u.role}</td>
                  <td className="py-2.5 text-slate-600 dark:text-slate-400">{u.branch}</td>
                  <td className="py-2.5">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      {u.status}
                    </span>
                  </td>
                  <td className="py-2.5 text-right relative">
                    <div className="inline-block text-left">
                      <button
                        type="button"
                        onClick={() => setActiveActionsMenu(activeActionsMenu === u.id ? null : u.id)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs hover:bg-slate-200 dark:hover:bg-slate-600 transition cursor-pointer"
                      >
                        Actions ▾
                      </button>

                      {/* Working Actions Dropdown */}
                      {activeActionsMenu === u.id && (
                        <div className="absolute right-0 mt-1 w-44 bg-white dark:bg-[#0f172a] rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl p-1 z-30">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRoleForEdit(u);
                              setIsRoleEditorOpen(true);
                              setActiveActionsMenu(null);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                          >
                            Edit Permissions
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setNoticeMessage(`Viewing details for ${u.role}.`);
                              setActiveActionsMenu(null);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                          >
                            View Role Summary
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setNoticeMessage(`Cloned role "${u.role} (Copy)".`);
                              setActiveActionsMenu(null);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                          >
                            Duplicate Role
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDelegatedUsers((prev) => prev.filter((item) => item.id !== u.id));
                              setNoticeMessage(`Deactivated role assignment for ${u.name}.`);
                              setActiveActionsMenu(null);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition cursor-pointer"
                          >
                            Deactivate Role
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── SECTION 5C: PREDEFINED ROLE TEMPLATES ── */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
          Predefined Role Templates (Instant Onboarding)
        </h4>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Select a template to pre-fill permission profiles when bringing new clinical or administrative staff onto Tharo OS.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {PREDEFINED_TEMPLATES.map((tpl) => (
            <div
              key={tpl.name}
              className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex flex-col justify-between space-y-2"
            >
              <div>
                <div className="font-bold text-xs text-slate-900 dark:text-white">{tpl.name}</div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">{tpl.desc}</p>
                <div className="flex flex-wrap gap-1 mt-2">
                  {tpl.modules.map((m) => (
                    <span key={m} className="text-[9.5px] font-medium px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      {m}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200/40 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleApplyTemplate(tpl)}
                  className="px-2.5 py-1 rounded-lg bg-[#008069] text-white font-bold text-[11px] hover:bg-[#006a56] transition cursor-pointer"
                >
                  Use Template
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Dedicated Role Editor Modal / Slide-Over */}
      {isRoleEditorOpen && selectedRoleForEdit && (
        <div className="fixed inset-0 z-70 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-lg bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                Edit Role & Permissions: {selectedRoleForEdit.name}
              </h4>
              <button onClick={() => setIsRoleEditorOpen(false)} className="text-slate-400 hover:text-slate-700">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Role Title</label>
                <input
                  type="text"
                  defaultValue={selectedRoleForEdit.name}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Branch Scope</label>
                <select
                  defaultValue={selectedRoleForEdit.branchScope || 'All Branches'}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-xs"
                >
                  <option value="All Branches">All Branches (Global)</option>
                  <option value="ABC Clinic Calicut">ABC Clinic Calicut Only</option>
                  <option value="ABC Clinic Kochi">ABC Clinic Kochi Only</option>
                  <option value="ABC Clinic Bangalore">ABC Clinic Bangalore Only</option>
                </select>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Included Privileges</span>
                <div className="space-y-1 text-[11.5px] text-slate-700 dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Patient EMR Read/Write</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Appointment Scheduling & Rescheduling</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span>WhatsApp Patient Notifications</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsRoleEditorOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsRoleEditorOpen(false);
                  setNoticeMessage(`Permissions saved for ${selectedRoleForEdit.name}.`);
                }}
                className="px-4 py-2 rounded-xl bg-[#008069] text-white font-bold text-xs hover:bg-[#006a56]"
              >
                Save Role Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. SECTION: CLINIC & ORGANISATION (Section 6 & 8)
// Clinic identity, appearance, branch management, add branch form, subscription checks
// ─────────────────────────────────────────────────────────────────────────────
function SectionClinicOrganisation({ tenant }: { tenant: Tenant | null }) {
  const {
    branches,
    currentBranch,
    isMultiBranch,
    planTier,
    branchLimit,
    createBranch,
    deleteBranch,
    openUpgradeModal
  } = useBranch();

  const [isAddingBranch, setIsAddingBranch] = useState(false);
  const [editingClinicInfo, setEditingClinicInfo] = useState(false);
  const [clinicName, setClinicName] = useState('ABC Dental & Maxillofacial Hospital');
  const [gstin, setGstin] = useState('32AAAAA0000A1Z5');
  const [officialPhone, setOfficialPhone] = useState('+91 98765 43210');
  const [officialEmail, setOfficialEmail] = useState('contact@abcdental.org');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // New branch form state
  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchAddress, setNewBranchAddress] = useState('');
  const [newBranchCity, setNewBranchCity] = useState('');
  const [newBranchState, setNewBranchState] = useState('');
  const [newBranchPhone, setNewBranchPhone] = useState('');
  const [newBranchChairs, setNewBranchChairs] = useState(3);
  const [newBranchType, setNewBranchType] = useState<'Flagship' | 'Satellite' | 'Specialist' | 'Express'>('Satellite');

  const handleCreateBranchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBranchName || !newBranchAddress) {
      alert('Please fill in Branch Name and Address.');
      return;
    }

    const res = await createBranch({
      name: newBranchName,
      address: newBranchAddress,
      city: newBranchCity,
      state: newBranchState,
      phone: newBranchPhone,
      chairsCount: newBranchChairs,
      type: newBranchType
    });

    if (res.success) {
      setIsAddingBranch(false);
      setNewBranchName('');
      setNewBranchAddress('');
      setStatusMsg(`Branch "${newBranchName}" created successfully and unlocked in switcher.`);
      setTimeout(() => setStatusMsg(null), 4000);
    } else if (res.upgradeRequired) {
      // Upgrade modal already triggered by context
    } else {
      alert(res.error || 'Failed to create branch.');
    }
  };

  const handleAddBranchClick = () => {
    if (!isMultiBranch || branches.length >= branchLimit) {
      openUpgradeModal();
    } else {
      setIsAddingBranch(true);
    }
  };

  return (
    <div className="space-y-5">
      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-500 text-white text-xs font-bold flex items-center justify-between shadow-xs animate-in fade-in">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg(null)} className="font-bold ml-2">✕</button>
        </div>
      )}

      {/* Clinic Identity Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
              Official Clinic Identity
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Registered business entity, legal taxation credentials & communication handles.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditingClinicInfo(!editingClinicInfo)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#008069] text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#008069]" />
            <span>{editingClinicInfo ? 'Cancel' : 'Edit Details'}</span>
          </button>
        </div>

        {editingClinicInfo ? (
          <div className="space-y-3 pt-1 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Display Clinic Name</label>
                <input
                  type="text"
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">GSTIN</label>
                <input
                  type="text"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Official Phone</label>
                <input
                  type="text"
                  value={officialPhone}
                  onChange={(e) => setOfficialPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Official Email</label>
                <input
                  type="email"
                  value={officialEmail}
                  onChange={(e) => setOfficialEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 font-semibold"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setEditingClinicInfo(false)}
                className="px-4 py-2 rounded-xl bg-[#008069] text-white font-bold text-xs"
              >
                Save Clinic Identity
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Clinic Name & GSTIN</span>
              <div className="font-bold text-slate-900 dark:text-white">{clinicName}</div>
              <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400">GSTIN: {gstin}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Official Contact</span>
              <div className="font-semibold text-slate-800 dark:text-slate-200">{officialPhone}</div>
              <div className="font-semibold text-slate-800 dark:text-slate-200">{officialEmail}</div>
            </div>
          </div>
        )}
      </div>

      {/* ── SECTION 6C: BRANCH MANAGEMENT ── */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                Multi-Branch Topology ({branches.length} / {branchLimit} Allocated)
              </h4>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                {planTier} Plan
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Each branch maintains independent chair queues, appointment scheduling, and localized staff routing.
            </p>
          </div>

          <button
            type="button"
            onClick={handleAddBranchClick}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#008069] hover:bg-[#006a56] text-white font-bold text-xs transition cursor-pointer shadow-xs shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Branch</span>
          </button>
        </div>

        {/* Add Branch Inline Form */}
        {isAddingBranch && (
          <form onSubmit={handleCreateBranchSubmit} className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-300/80 dark:border-emerald-700/80 space-y-3 animate-in fade-in text-xs">
            <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center justify-between">
              <span>Create New Clinic Branch</span>
              <button type="button" onClick={() => setIsAddingBranch(false)} className="text-slate-400 hover:text-slate-700">✕</button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-400 uppercase mb-1">Branch Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. ABC Clinic Mumbai Central"
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 font-semibold"
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-400 uppercase mb-1">Branch Type</label>
                <select
                  value={newBranchType}
                  onChange={(e) => setNewBranchType(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 font-semibold"
                >
                  <option value="Satellite">Satellite Clinic</option>
                  <option value="Specialist">Specialist Centre</option>
                  <option value="Flagship">Flagship Hospital</option>
                  <option value="Express">Express Consultation Desk</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-400 uppercase mb-1">Full Address *</label>
                <input
                  type="text"
                  required
                  placeholder="Street, Landmark, Area"
                  value={newBranchAddress}
                  onChange={(e) => setNewBranchAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 font-semibold"
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-400 uppercase mb-1">City</label>
                <input
                  type="text"
                  placeholder="e.g. Mumbai"
                  value={newBranchCity}
                  onChange={(e) => setNewBranchCity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 font-semibold"
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-400 uppercase mb-1">Dental Chairs Count</label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={newBranchChairs}
                  onChange={(e) => setNewBranchChairs(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 font-semibold"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddingBranch(false)}
                className="px-3 py-1.5 rounded-xl font-semibold text-slate-600 hover:bg-slate-200 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl bg-[#008069] text-white font-bold text-xs hover:bg-[#006a56]"
              >
                Save & Register Branch
              </button>
            </div>
          </form>
        )}

        {/* Branches Cards List */}
        <div className="space-y-3">
          {branches.map((b) => (
            <div
              key={b.id || b.branchId}
              className="p-3.5 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-sm text-slate-900 dark:text-white">{b.name}</span>
                  {b.isPrimary && (
                    <span className="text-[9.5px] font-extrabold uppercase px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                      Primary Flagship
                    </span>
                  )}
                  <span className="text-[10px] font-semibold text-slate-500">({b.type || 'Satellite'})</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{b.address}</p>
                <div className="flex items-center gap-3 text-[11px] text-slate-500 pt-0.5">
                  <span>Chairs: <strong className="text-slate-700 dark:text-slate-300">{b.chairsCount}</strong></span>
                  <span>•</span>
                  <span>Manager: <strong className="text-slate-700 dark:text-slate-300">{b.branchManager || 'Dr. Aryan Mehta'}</strong></span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!b.isPrimary && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (confirm(`Deactivate branch "${b.name}"?`)) {
                        await deleteBranch(b.id || b.branchId || '');
                      }
                    }}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition cursor-pointer"
                    title="Deactivate branch"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <span className="text-[10.5px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  Active
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. SECTION: INTEGRATIONS & COMMUNICATION (Section 9)
// WhatsApp Business API, factual metrics, API registry, webhook management (No Other Integrations)
// ─────────────────────────────────────────────────────────────────────────────
function SectionIntegrations({ tenant }: { tenant: Tenant | null }) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const API_REGISTRY = [
    {
      name: 'Meta Graph API v21.0',
      provider: 'Meta Cloud API',
      purpose: 'Outbound template dispatches, bidirectional media & status receipts',
      endpoint: 'https://graph.facebook.com/v21.0/{phone_number_id}/messages',
      method: 'POST / GET',
      status: 'Connected (200 OK)'
    },
    {
      name: 'Dental EHR Engine API',
      provider: 'Tharo Kernel OS',
      purpose: 'Branch-aware odontogram, appointments, invoice and queue endpoints',
      endpoint: '/api/dental',
      method: 'REST',
      status: 'Internal Secured'
    },
    {
      name: 'Realtime Event WebSocket Bus',
      provider: 'Pusher / Socket Engine',
      purpose: 'Live chat queue updates, new message pushes & presence sync',
      endpoint: '/api/events',
      method: 'WSS',
      status: 'Active Connection'
    },
    {
      name: 'Razorpay Payment Gateway',
      provider: 'Razorpay India',
      purpose: 'Prepaid Meta wallet recharges and customer treatment collections',
      endpoint: 'https://api.razorpay.com/v1',
      method: 'REST',
      status: 'Ready'
    }
  ];

  return (
    <div className="space-y-4">
      {/* WhatsApp Business API Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#008069]" />
            <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
              WhatsApp Business API (Official WABA)
            </h4>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            Graph API v21.0 Connected
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 space-y-1">
            <div className="text-[10px] font-bold uppercase text-slate-400">WhatsApp Business Account (WABA ID)</div>
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-slate-900 dark:text-white">WABA-982341098273</span>
              <button
                type="button"
                onClick={() => handleCopy('WABA-982341098273', 'waba')}
                className="text-slate-400 hover:text-[#008069] transition cursor-pointer"
              >
                {copiedKey === 'waba' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 space-y-1">
            <div className="text-[10px] font-bold uppercase text-slate-400">Phone Number ID</div>
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-slate-900 dark:text-white">PNID-108293740192</span>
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

      {/* ── SECTION 9D: API REGISTRY ── */}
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

      {/* ── SECTION 9E: WEBHOOK MANAGEMENT ── */}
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
// 5. SECTION: BILLING & SUBSCRIPTION (Section 10)
// Preserved structure, branch quota integration, top-ups, cost breakdown & ledger
// ─────────────────────────────────────────────────────────────────────────────
function SectionBillingSubscription({ tenant }: { tenant: Tenant | null }) {
  const { planTier, branchLimit, branches, openUpgradeModal } = useBranch();
  const [walletBalance, setWalletBalance] = useState(tenant?.walletBalance ?? 1450.5);
  const [notice, setNotice] = useState<string | null>(null);

  const handleTopUp = (amount: number) => {
    setWalletBalance((prev) => prev + amount);
    setNotice(`+₹${amount.toLocaleString()} credited to Meta Prepaid Balance (Razorpay Simulation).`);
    setTimeout(() => setNotice(null), 4000);
  };

  const planPrices: Record<string, string> = {
    STARTER: '₹2,499 / mo',
    PRO: '₹4,999 / mo',
    ENTERPRISE: '₹19,999 / mo'
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500 text-white text-xs font-bold flex items-center justify-between shadow-xs animate-in fade-in">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="font-bold ml-2">✕</button>
        </div>
      )}

      {/* Current Plan Overview Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-base text-slate-900 dark:text-white">
                {planTier === 'PRO' ? 'Pro Flagship Plan' : planTier === 'ENTERPRISE' ? 'Enterprise Network' : 'Starter Basic'}
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                Active Subscription
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {planPrices[planTier] || '₹4,999 / mo'} • Billed monthly via Razorpay e-NACH Autopay
            </p>
          </div>

          <button
            type="button"
            onClick={openUpgradeModal}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 font-bold text-xs transition cursor-pointer shadow-xs"
          >
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>Change / Upgrade Plan</span>
          </button>
        </div>

        {/* Branch Allocation Progress */}
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 space-y-2 text-xs">
          <div className="flex justify-between font-bold text-slate-900 dark:text-white">
            <span>Branch Entitlement Usage</span>
            <span className="text-[#008069] dark:text-emerald-400">
              {branches.length} of {branchLimit} Branches Active
            </span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
            <div
              className="bg-[#008069] h-full rounded-full transition-all"
              style={{ width: `${Math.min(100, (branches.length / branchLimit) * 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Prepaid Wallet Card (Dark Minimal Bento) */}
      <div className="p-5 rounded-3xl bg-gradient-to-br from-[#111b21] to-[#1e293b] text-white space-y-4 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-emerald-400" />
            <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
              Meta Prepaid Messaging Wallet
            </span>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            Auto-Recharge Active
          </span>
        </div>

        <div className="text-3xl sm:text-4xl font-extrabold tracking-tight">
          ₹{walletBalance.toFixed(2)}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-[11px] text-slate-300">
          <div>Auto-recharge trigger: <strong className="text-white">₹500.00</strong></div>
          <div className="text-right">Top-up amount: <strong className="text-white">₹2,000.00</strong></div>
        </div>
      </div>

      {/* Quick Add Funds Top-Up Simulation */}
      <div>
        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-2">
          Quick Credit Top-Up (Razorpay Gateway)
        </label>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => handleTopUp(500)}
            className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#008069] text-center font-bold text-xs transition cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700 shadow-2xs"
          >
            + ₹500
          </button>
          <button
            type="button"
            onClick={() => handleTopUp(1000)}
            className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#008069] text-center font-bold text-xs transition cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700 shadow-2xs"
          >
            + ₹1,000
          </button>
          <button
            type="button"
            onClick={() => handleTopUp(2500)}
            className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#008069] text-center font-bold text-xs transition cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700 shadow-2xs text-[#008069] dark:text-emerald-400"
          >
            + ₹2,500
          </button>
        </div>
      </div>

      {/* Unit Economics Breakdown */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 space-y-2 text-xs">
        <div className="font-bold text-xs text-slate-900 dark:text-white">Cost Breakdown per Conversation</div>
        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800 text-[11px]">
          <span className="text-slate-500">Marketing Template (Cold Outbound)</span>
          <span className="font-bold text-slate-800 dark:text-slate-200">₹0.85</span>
        </div>
        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800 text-[11px]">
          <span className="text-slate-500">Utility / Authentication Template</span>
          <span className="font-bold text-slate-800 dark:text-slate-200">₹0.35</span>
        </div>
        <div className="flex justify-between py-1 text-[11px]">
          <span className="text-slate-500">Service Response (Inside 24h Care Window)</span>
          <span className="font-bold text-emerald-600">₹0.00 (Free)</span>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. SECTION: SECURITY & PRIVACY (Section 11)
// Authentication, 2FA, active sessions, login alerts, emergency recovery, support access
// (Removed: Session Timeout completely, Audit Log UI completely)
// ─────────────────────────────────────────────────────────────────────────────
function SectionSecurityPrivacy() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [is2FaEnabled, setIs2FaEnabled] = useState(true);
  const [loginAlertsEnabled, setLoginAlertsEnabled] = useState(true);
  const [suspiciousAlertsEnabled, setSuspiciousAlertsEnabled] = useState(true);
  const [supportAccessActive, setSupportAccessActive] = useState(false);
  const [supportDuration, setSupportDuration] = useState('2');
  const [notice, setNotice] = useState<string | null>(null);

  const [activeSessions, setActiveSessions] = useState([
    { id: 1, device: 'macOS Sonoma • Chrome 124', ip: '127.0.0.1 (Current Machine)', location: 'Mumbai, India', lastActive: 'Active Now', current: true },
    { id: 2, device: 'iOS 17.4 • Safari Mobile', ip: '103.21.58.42', location: 'Calicut, Kerala', lastActive: '2 hours ago', current: false }
  ]);

  const handleRevokeSession = (id: number) => {
    setActiveSessions((prev) => prev.filter((s) => s.id !== id));
    setNotice('Session revoked successfully.');
    setTimeout(() => setNotice(null), 3000);
  };

  const handleRevokeAllOther = () => {
    setActiveSessions((prev) => prev.filter((s) => s.current));
    setNotice('Logged out from all other active devices.');
    setTimeout(() => setNotice(null), 3000);
  };

  const handlePasswordChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      alert('Passwords do not match.');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setNotice('Password updated successfully.');
    setTimeout(() => setNotice(null), 3000);
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500 text-white text-xs font-bold flex items-center justify-between shadow-xs animate-in fade-in">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="font-bold ml-2">✕</button>
        </div>
      )}

      {/* Authentication & Password */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
          Password & Credentials
        </h4>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Enforce strong bcrypt HMAC authentication across root Super Admin access.
        </p>

        <form onSubmit={handlePasswordChange} className="space-y-3 pt-1 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[10.5px] font-bold text-slate-500 uppercase mb-1">Current Password</label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  placeholder="••••••••"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 font-semibold text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                >
                  {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[10.5px] font-bold text-slate-500 uppercase mb-1">New Password</label>
              <input
                type={showPass ? 'text' : 'password'}
                required
                placeholder="••••••••"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 font-semibold text-xs"
              />
            </div>

            <div>
              <label className="block text-[10.5px] font-bold text-slate-500 uppercase mb-1">Confirm New Password</label>
              <input
                type={showPass ? 'text' : 'password'}
                required
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 font-semibold text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#008069] text-white font-bold text-xs hover:bg-[#006a56]"
            >
              Update Password
            </button>
          </div>
        </form>
      </div>

      {/* Two-Factor Authentication (2FA) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                Two-Factor Authentication (2FA)
              </h4>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Requires a 6-digit TOTP code (Google Authenticator / 1Password) on every login.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIs2FaEnabled(!is2FaEnabled)}
            className={`px-3 py-1.5 rounded-xl font-bold text-xs transition cursor-pointer ${
              is2FaEnabled
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            {is2FaEnabled ? 'Enabled' : 'Disabled'}
          </button>
        </div>
      </div>

      {/* Active Sessions Management */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
            Active Administrator Sessions ({activeSessions.length})
          </h4>
          <button
            type="button"
            onClick={handleRevokeAllOther}
            className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
          >
            Log Out From Other Devices
          </button>
        </div>

        <div className="space-y-2 text-xs">
          {activeSessions.map((s) => (
            <div
              key={s.id}
              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between"
            >
              <div>
                <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                  <span>{s.device}</span>
                  {s.current && (
                    <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      This Device
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">{s.ip} • {s.location} • {s.lastActive}</div>
              </div>

              {!s.current && (
                <button
                  type="button"
                  onClick={() => handleRevokeSession(s.id)}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition cursor-pointer"
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Temporary Support Access */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
              Temporary Tharo Technical Support Access
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Grant time-bound, read-only diagnostic access to authorized Tharo engineers. Automatically expires.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setSupportAccessActive(!supportAccessActive)}
            className={`px-3 py-1.5 rounded-xl font-bold text-xs transition cursor-pointer ${
              supportAccessActive
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            {supportAccessActive ? 'Access Granted' : 'Access Off'}
          </button>
        </div>

        {supportAccessActive && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs space-y-2">
            <div className="flex items-center gap-2">
              <span className="font-bold text-amber-900 dark:text-amber-200">Duration:</span>
              <select
                value={supportDuration}
                onChange={(e) => setSupportDuration(e.target.value)}
                className="px-2 py-1 rounded bg-white dark:bg-slate-800 font-semibold text-xs border border-amber-300"
              >
                <option value="2">2 Hours</option>
                <option value="12">12 Hours</option>
                <option value="24">24 Hours</option>
              </select>
            </div>
            <p className="text-[11px] text-amber-800 dark:text-amber-300">
              Engineers cannot modify clinic data, view unmasked patient personal credentials, or access payment secrets.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
