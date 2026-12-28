'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { DentalBranch, DentalStaff, DentalRole } from '@/types/dental';
import { apiClient } from '@/lib/api';
import { IndustryVerticalId, VerticalTerminology, VerticalConfig } from '@/config/verticals/types';
import { getVerticalConfig } from '@/config/verticals';
import { normalizeFrontendVertical, resolveVerticalFromHostname } from '@/lib/verticalHostConfig';

export type PresenceStatus = 'online' | 'inclinic' | 'away' | 'offline';
export type DemoPlanTier = 'BASIC' | 'PRO' | 'ULTRA';
export type AppLanguage = 'en' | 'hi';

export function isDentalDoctorStaff(member: {
  name?: string;
  roleId?: string;
  roleName?: string;
  designation?: string;
}): boolean {
  const roleText = `${member.roleId || ''} ${member.roleName || ''} ${member.designation || ''}`.toLowerCase();
  const nameText = (member.name || '').trim().toLowerCase();
  return (
    nameText.startsWith('dr.') ||
    nameText.startsWith('dr ') ||
    member.roleId === 'role_dentist' ||
    /doctor|dentist|surgeon|orthodontist|endodontist|prosthodontist|periodontist|medical/.test(roleText)
  );
}

export function isDoctorDutyActive(member: {
  accountStatus?: string;
  dutyStatus?: string;
}): boolean {
  if (member.accountStatus === 'Suspended' || member.accountStatus === 'Deactivated') {
    return false;
  }
  return member.dutyStatus !== 'away' && member.dutyStatus !== 'offline';
}

export function getBranchDoctors(staffList: DentalStaff[], branchId: string): DentalStaff[] {
  return staffList.filter(
    (member) =>
      isDentalDoctorStaff(member) &&
      member.accountStatus !== 'Suspended' &&
      member.accountStatus !== 'Deactivated' &&
      (branchId === 'all' || member.branchId === 'all' || member.branchId === branchId)
  );
}

const IS_NON_PROD = process.env.NODE_ENV !== 'production';

export interface DemoPersona {
  id: string;
  name: string;
  role: string;
  designation: string;
  avatarInitials: string;
  description: string;
}

export const DEMO_PERSONAS: DemoPersona[] = [
  {
    id: 'super_admin',
    name: 'Workspace Admin',
    role: 'Super Admin',
    designation: 'Operations & Managing Director',
    avatarInitials: 'WA',
    description: 'Full unconstrained system authority across legal entities & financial controls.'
  },
  {
    id: 'developer_lead',
    name: 'Vikram Singhania',
    role: 'VP Developer Projects',
    designation: 'Real Estate Developer Lead & Master Asset Admin',
    avatarInitials: 'VS',
    description: 'Stacking plans, unit micro-listings, civil milestones & CP networks.'
  },
  {
    id: 'broker_admin',
    name: 'Rajesh Nair',
    role: 'Principal Broker',
    designation: 'Brokerage Ops & Commission Manager',
    avatarInitials: 'RN',
    description: 'Resale property inventory, viewing logistics & 50/50 split approvals.'
  },
  {
    id: 'branch_manager',
    name: 'Sarah Jenkins',
    role: 'Branch Manager',
    designation: 'Location Ops & Staff Lead',
    avatarInitials: 'SJ',
    description: 'Single-branch management, chair availability & daily receipts.'
  }
];

export type DemoDatasetSize = 'no_data' | 'medium' | 'large';

export interface BranchContextType {
  // Vertical Configuration & Terminology
  activeVertical: IndustryVerticalId;
  setActiveVertical: (vertical: IndustryVerticalId) => void;
  verticalConfig: VerticalConfig;
  terminology: VerticalTerminology;

  // Global Preferences & Persona Simulation
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  selectedPersona: DemoPersona;
  setSelectedPersona: (persona: DemoPersona) => void;
  authUserProfile: {
    id?: string;
    name?: string;
    email?: string;
    role?: string;
    avatarUrl?: string;
    assignedBranchId?: string | null;
  } | null;

  // Multi-Branch Management
  branches: DentalBranch[];
  currentBranch: DentalBranch | null;
  selectedBranchId: string;
  isMultiBranch: boolean;
  isSuperAdmin: boolean;
  isPlatformDeveloper: boolean;
  canViewAuditLogs: boolean;
  canEditAuditLogs: boolean;
  canSwitchBranches: boolean;
  planTier: 'BASIC' | 'PRO' | 'ULTRA' | 'CUSTOM' | 'STARTER' | 'ENTERPRISE';
  canonicalPlanTier: 'basic' | 'pro' | 'ultra' | 'custom';
  capabilities: Record<string, boolean>;
  salonPersona: 'owner' | 'branch_manager' | 'receptionist' | 'stylist' | 'accountant' | 'viewer';
  isExplicitSalonPersona: boolean;
  salonStaffId: string | null;
  salonStaffName: string | null;
  maxWhatsAppNumbers: number;
  maxAgentSeats: number;
  maxRosterStaff: number;
  maxAutomationWorkflows: number;
  monthlyPipoCredits: number;
  hasSalonFeature: (featureKey: string) => boolean;
  demoPlan: DemoPlanTier;
  setDemoPlan: (plan: DemoPlanTier) => void;
  demoSizeByOs: Record<IndustryVerticalId, DemoDatasetSize>;
  activeDemoSize: DemoDatasetSize;
  setDemoSizeForOs: (vertical: IndustryVerticalId, size: DemoDatasetSize) => void;
  applyBranchesAndStaffForSize: (vertical: IndustryVerticalId, size: DemoDatasetSize) => void;
  branchLimit: number;
  canAddBranch: boolean;
  isLoadingBranches: boolean;
  presenceStatus: PresenceStatus;
  setPresenceStatus: (status: PresenceStatus) => Promise<void>;
  setDoctorDutyStatus: (staffId: string, status: PresenceStatus) => Promise<void>;
  switchBranch: (branchId: string) => Promise<boolean>;
  refreshBranches: () => Promise<void>;
  createBranch: (data: Partial<DentalBranch>) => Promise<{ success: boolean; branch?: DentalBranch; error?: string; upgradeRequired?: boolean }>;
  updateBranch: (branchId: string, data: Partial<DentalBranch>) => Promise<{ success: boolean; branch?: DentalBranch; error?: string }>;
  deleteBranch: (branchId: string) => Promise<{ success: boolean; error?: string }>;

  // Staff & Roles Management
  staff: DentalStaff[];
  roles: DentalRole[];
  refreshStaff: () => Promise<void>;
  refreshRoles: () => Promise<void>;
  createStaff: (data: Partial<DentalStaff>) => Promise<{ success: boolean; staff?: DentalStaff; error?: string }>;
  updateStaff: (id: string, data: Partial<DentalStaff>) => Promise<{ success: boolean; staff?: DentalStaff; error?: string }>;
  deleteStaff: (id: string) => Promise<{ success: boolean; error?: string }>;
  inviteStaff: (data: any) => Promise<{ success: boolean; inviteUrl?: string; staff?: DentalStaff; error?: string }>;
  createStaffCredentials: (data: any) => Promise<{
    success: boolean;
    loginUrl?: string;
    existingAccountLinked?: boolean;
    staff?: DentalStaff;
    error?: string;
  }>;
  createRole: (data: Partial<DentalRole>) => Promise<{ success: boolean; role?: DentalRole; error?: string }>;
  updateRole: (id: string, data: Partial<DentalRole>) => Promise<{ success: boolean; role?: DentalRole; error?: string }>;
  deleteRole: (id: string) => Promise<{ success: boolean; error?: string }>;

  // Feature Module Visibility (Super-Admin Controlled per OS)
  vastuEnabledByOs: {
    developer_os: boolean;
    broker_os: boolean;
  };
  toggleVastuModule: (os: 'developer_os' | 'broker_os', enabled?: boolean) => void;

  // Upgrade Modal
  isUpgradeModalOpen: boolean;
  upgradeReason: string | null;
  openUpgradeModal: (reason?: string) => void;
  closeUpgradeModal: () => void;
  simulateUpgrade: (newPlan: 'BASIC' | 'PRO' | 'ULTRA' | 'CUSTOM' | 'ENTERPRISE') => Promise<void>;
}

export interface BranchProviderProps {
  children: React.ReactNode;
  activeVertical?: IndustryVerticalId;
  onVerticalChange?: (vertical: IndustryVerticalId) => void;
}

const DEFAULT_DEMO_SIZE_MAP: Record<IndustryVerticalId, DemoDatasetSize> = {
  dental: 'medium',
  salon: 'medium',
  developer_os: 'medium',
  broker_os: 'medium',
  real_estate: 'medium',
  wedding_os: 'medium'
};

function isStoredNoDataTier(verticalId: IndustryVerticalId): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem('tharo_demo_size_by_os');
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return parsed?.[verticalId] === 'no_data';
  } catch {
    return false;
  }
}

function getDefaultBranchesForVertical(verticalId: IndustryVerticalId, size?: DemoDatasetSize): DentalBranch[] {
  if (size === 'no_data') return [];
  const cfg = getVerticalConfig(verticalId);
  const mapped = cfg.defaultBranches.map((b) => ({
    id: b.id,
    branchId: b.branchId,
    name: b.name,
    code: b.code,
    type: b.type as any,
    address: b.address,
    city: b.city,
    state: b.state,
    country: b.country,
    phone: b.phone,
    branchManager: b.branchManager,
    chairsCount: b.chairsCount ?? b.unitsCount,
    stationsCount: b.stationsCount ?? b.unitsCount,
    unitsCount: b.unitsCount,
    workingHours: b.workingHours,
    legalEntityName: b.legalEntityName,
    gstin: b.gstin,
    pan: b.pan,
    clinicRegNumber: b.regNumber,
    stateLicenceNumber: b.stateLicenceNumber,
    taxState: b.taxState,
    isPrimary: b.isPrimary,
    isActive: b.isActive
  }));
  if (size === 'medium') return mapped.slice(0, 2);
  return mapped;
}

function getStoredBranchesForVertical(verticalId: IndustryVerticalId): DentalBranch[] {
  const defaults = getDefaultBranchesForVertical(
    verticalId,
    isStoredNoDataTier(verticalId) ? 'no_data' : undefined
  );
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(`tharo_branches_${verticalId}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && (parsed.length > 0 || isStoredNoDataTier(verticalId))) {
          // Guard against stale cross-vertical cache pollution (e.g. dental branch_calicut/branch_kochi saved inside another vertical)
          if (
            verticalId !== 'dental' &&
            parsed.some(
              (b: any) =>
                ['branch_calicut', 'branch_kochi', 'branch_bangalore'].includes(String(b?.id || b?.branchId || '')) ||
                /abc clinic/i.test(String(b?.name || ''))
            )
          ) {
            localStorage.setItem(`tharo_branches_${verticalId}`, JSON.stringify(defaults));
            return defaults;
          }
          // Guard wedding_os against stale Salon/Dental branch cache pollution
          if (
            verticalId === 'wedding_os' &&
            parsed.some(
              (b: any) =>
                ['main', 'branch_hansnagar', 'branch_charai', 'branch_naupada', 'salon_main', 'salon_calicut'].includes(
                  String(b?.id || b?.branchId || '')
                ) || /salon|clinic|dental/i.test(String(b?.name || ''))
            )
          ) {
            localStorage.setItem(`tharo_branches_${verticalId}`, JSON.stringify(defaults));
            return defaults;
          }
          if (
            verticalId === 'broker_os' &&
            parsed.some((b: { name?: string }) =>
              [
                'Apex Realty Advisory Worli (Mumbai)',
                'Apex Real Estate Marina Plaza (Dubai)',
                'Channel Partner OS',
                'Channel Partner OS (Bengaluru)'
              ].includes(String(b?.name || ''))
            )
          ) {
            const migrated = parsed.map((b: DentalBranch) =>
              b.name === 'Apex Realty Advisory Worli (Mumbai)' || b.name === 'Channel Partner OS'
                ? { ...b, name: 'Rajeshiv Realty', code: 'RR-BOM' }
                : b.name === 'Apex Real Estate Marina Plaza (Dubai)' || b.name === 'Channel Partner OS (Bengaluru)'
                  ? { ...b, name: 'Rajeshiv Realty (Bengaluru)', code: 'RR-BLR' }
                  : b
            );
            localStorage.setItem(`tharo_branches_${verticalId}`, JSON.stringify(migrated));
            return migrated;
          }
          return parsed;
        }
      }
    } catch {}
  }
  return defaults;
}

function getDefaultStaffForVertical(verticalId: IndustryVerticalId, size?: DemoDatasetSize): DentalStaff[] {
  if (size === 'no_data') return [];
  const cfg = getVerticalConfig(verticalId);
  const mapped: DentalStaff[] = cfg.defaultStaff.map((s) => ({
    id: s.id,
    staffId: s.staffId,
    name: s.name,
    email: s.email,
    mobile: s.mobile,
    employeeId: s.employeeId,
    roleId: s.roleId,
    roleName: s.roleName,
    branchId: s.branchId,
    branchName: s.branchName,
    designation: s.designation,
    accountStatus: s.accountStatus,
    invitationStatus: s.invitationStatus,
    accountAccess: s.accountAccess,
    additionalPrivileges: s.additionalPrivileges || [],
    dutyStatus: 'inclinic'
  }));
  if (size === 'medium') return mapped.slice(0, Math.min(4, mapped.length));
  return mapped;
}

function getStoredStaffForVertical(verticalId: IndustryVerticalId): DentalStaff[] {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(`tharo_staff_${verticalId}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && (parsed.length > 0 || isStoredNoDataTier(verticalId))) return parsed;
      }
    } catch {}
  }
  return getDefaultStaffForVertical(verticalId, isStoredNoDataTier(verticalId) ? 'no_data' : undefined);
}

function buildFallbackPermissionsForRole(
  roleId: string,
  modules: string[]
): Record<string, Record<string, boolean>> {
  const perms: Record<string, Record<string, boolean>> = {};
  const isAdmin = roleId.includes('super_admin') || roleId.includes('managing_director');
  const isManager = roleId.includes('manager') || roleId.includes('director');
  modules.forEach((mod, idx) => {
    const lower = mod.toLowerCase();
    const isAdminOnly =
      lower.includes('audit') ||
      lower.includes('system') ||
      lower.includes('integration') ||
      lower.includes('backup') ||
      lower.includes('branch');
    if (isAdmin) {
      perms[mod] = { View: true, Create: true, Edit: true, Delete: true, Approve: true, Export: true, Manage: true };
    } else if (isManager && !isAdminOnly) {
      perms[mod] = { View: true, Create: true, Edit: true, Delete: false, Approve: true, Export: true, Manage: false };
    } else if (idx < 6 && !isAdminOnly) {
      perms[mod] = { View: true, Create: idx < 4, Edit: idx < 4, Delete: false, Approve: false, Export: false, Manage: false };
    }
  });
  return perms;
}

function getDefaultRolesForVertical(verticalId: IndustryVerticalId, size?: DemoDatasetSize): DentalRole[] {
  if (size === 'no_data') return [];
  const cfg = getVerticalConfig(verticalId);
  const mapped: DentalRole[] = cfg.defaultRoles.map((r) => ({
    id: r.id,
    roleId: r.roleId,
    name: r.name,
    description: r.description,
    roleScope: r.roleScope,
    branchScope: r.branchScope,
    assignedCount: r.assignedCount,
    permissions: r.permissions || buildFallbackPermissionsForRole(r.roleId, cfg.permissionModules),
    additionalPrivileges: r.additionalPrivileges || [],
    isSystemDefault: r.isSystemDefault,
    isActive: true
  }));
  if (size === 'medium') return mapped.slice(0, Math.min(3, mapped.length));
  return mapped;
}

function getStoredRolesForVertical(verticalId: IndustryVerticalId): DentalRole[] {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(`tharo_roles_${verticalId}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && (parsed.length > 0 || isStoredNoDataTier(verticalId))) return parsed;
      }
    } catch {}
  }
  return getDefaultRolesForVertical(verticalId, isStoredNoDataTier(verticalId) ? 'no_data' : undefined);
}

function resolveInitialDefaultVertical(controlledVertical?: IndustryVerticalId): IndustryVerticalId {
  return controlledVertical || 'salon';
}

const BranchContext = createContext<BranchContextType | undefined>(undefined);

export const BranchProvider: React.FC<BranchProviderProps> = ({
  children,
  activeVertical: controlledVertical,
  onVerticalChange
}) => {
  const [internalVertical, setInternalVertical] = useState<IndustryVerticalId>(() =>
    resolveInitialDefaultVertical(controlledVertical)
  );

  const activeVertical = controlledVertical || internalVertical;
  const activeVerticalRef = React.useRef<IndustryVerticalId>(activeVertical);
  const verticalConfig = getVerticalConfig(activeVertical);
  const terminology = verticalConfig.terminology;

  const [branches, setBranches] = useState<DentalBranch[]>([]);
  const [staff, setStaff] = useState<DentalStaff[]>([]);
  const [roles, setRoles] = useState<DentalRole[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');

  const [demoPlan, setDemoPlanState] = useState<DemoPlanTier>('PRO');
  const [isMultiBranch, setIsMultiBranch] = useState<boolean>(true);
  const [planTier, setPlanTier] = useState<'BASIC' | 'PRO' | 'ULTRA' | 'CUSTOM' | 'STARTER' | 'ENTERPRISE'>('PRO');
  const [canonicalPlanTier, setCanonicalPlanTier] = useState<'basic' | 'pro' | 'ultra' | 'custom'>('pro');
  const [capabilities, setCapabilities] = useState<Record<string, boolean>>({});
  const [salonPersona, setSalonPersona] = useState<'owner' | 'branch_manager' | 'receptionist' | 'stylist' | 'accountant' | 'viewer'>('owner');
  const [isExplicitSalonPersona, setIsExplicitSalonPersona] = useState<boolean>(false);
  const [salonStaffId, setSalonStaffId] = useState<string | null>(null);
  const [salonStaffName, setSalonStaffName] = useState<string | null>(null);
  const [maxWhatsAppNumbers, setMaxWhatsAppNumbers] = useState<number>(3);
  const [maxAgentSeats, setMaxAgentSeats] = useState<number>(15);
  const [maxRosterStaff, setMaxRosterStaff] = useState<number>(45);
  const [maxAutomationWorkflows, setMaxAutomationWorkflows] = useState<number>(15);
  const [monthlyPipoCredits, setMonthlyPipoCredits] = useState<number>(2500);
  const [branchLimit, setBranchLimit] = useState<number>(3);
  const [canAddBranch, setCanAddBranch] = useState<boolean>(true);
  const [isLoadingBranches, setIsLoadingBranches] = useState<boolean>(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState<boolean>(false);
  const [upgradeReason, setUpgradeReason] = useState<string | null>(null);
  const [presenceStatus, setLocalPresenceStatus] = useState<PresenceStatus>('online');
  const [language, setLanguageState] = useState<AppLanguage>('en');
  const [selectedPersona, setSelectedPersonaState] = useState<DemoPersona>(DEMO_PERSONAS[0]);
  const [authUserRole, setAuthUserRole] = useState<string | null>(null);
  const [authUserProfile, setAuthUserProfile] = useState<{
    id?: string;
    name?: string;
    email?: string;
    role?: string;
    avatarUrl?: string;
    assignedBranchId?: string | null;
  } | null>(null);
  const [vastuEnabledByOs, setVastuEnabledByOs] = useState<{
    developer_os: boolean;
    broker_os: boolean;
  }>({ developer_os: true, broker_os: true });
  const [demoSizeByOs, setDemoSizeByOs] = useState<Record<IndustryVerticalId, DemoDatasetSize>>(
    () => ({ ...DEFAULT_DEMO_SIZE_MAP })
  );

  const activeDemoSize: DemoDatasetSize = demoSizeByOs[activeVertical] || 'medium';

  const applyBranchesAndStaffForSize = useCallback(
    (verticalId: IndustryVerticalId, size: DemoDatasetSize) => {
      const nextBranches = getDefaultBranchesForVertical(verticalId, size);
      const nextStaff = getDefaultStaffForVertical(verticalId, size);
      const nextRoles = getDefaultRolesForVertical(verticalId, size);

      try {
        localStorage.setItem(`tharo_branches_${verticalId}`, JSON.stringify(nextBranches));
        localStorage.setItem(`tharo_staff_${verticalId}`, JSON.stringify(nextStaff));
        localStorage.setItem(`tharo_roles_${verticalId}`, JSON.stringify(nextRoles));
      } catch {}

      if (verticalId === activeVertical) {
        setBranches(nextBranches);
        setStaff(nextStaff);
        setRoles(nextRoles);
        const primary = nextBranches.find((b) => b.isPrimary) || nextBranches[0];
        if (primary) {
          const newId = primary.id || primary.branchId || '';
          setSelectedBranchId(newId);
          try {
            localStorage.setItem('tharo_active_branch_id', newId);
          } catch {}
        }
      }
    },
    [activeVertical]
  );

  const setDemoSizeForOs = useCallback(
    (verticalId: IndustryVerticalId, size: DemoDatasetSize) => {
      setDemoSizeByOs((prev) => {
        const next = { ...prev, [verticalId]: size };
        try {
          localStorage.setItem('tharo_demo_size_by_os', JSON.stringify(next));
        } catch {}
        return next;
      });
      applyBranchesAndStaffForSize(verticalId, size);
    },
    [applyBranchesAndStaffForSize]
  );

  const toggleVastuModule = useCallback((os: 'developer_os' | 'broker_os', enabled?: boolean) => {
    setVastuEnabledByOs((prev) => {
      const next = {
        ...prev,
        [os]: typeof enabled === 'boolean' ? enabled : !prev[os]
      };
      try {
        localStorage.setItem('tharo_vastu_module_visibility', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  // Switch vertical handler
  const setActiveVertical = useCallback(
    (newVertical: IndustryVerticalId) => {
      activeVerticalRef.current = newVertical;
      if (newVertical === activeVertical) return;

      if (!controlledVertical) {
        setInternalVertical(newVertical);
      }
      if (onVerticalChange) {
        onVerticalChange(newVertical);
      }

      try {
        localStorage.setItem('tharo_active_vertical', newVertical);
        window.dispatchEvent(new CustomEvent('tharo:vertical_changed', { detail: { vertical: newVertical } }));
      } catch {}

      // Re-hydrate branches, staff, and roles for the newly selected vertical
      const nextBranches = getStoredBranchesForVertical(newVertical);
      const nextStaff = getStoredStaffForVertical(newVertical);
      const nextRoles = getStoredRolesForVertical(newVertical);

      setBranches(nextBranches);
      setStaff(nextStaff);
      setRoles(nextRoles);

      const primary = nextBranches.find((b) => b.isPrimary) || nextBranches[0];
      const newBranchId = primary?.id || primary?.branchId || 'branch_calicut';
      setSelectedBranchId(newBranchId);
      try {
        localStorage.setItem('tharo_active_branch_id', newBranchId);
      } catch {}
    },
    [activeVertical, controlledVertical, onVerticalChange]
  );

  // Sync state if controlled vertical changes from above
  useEffect(() => {
    if (controlledVertical && controlledVertical !== internalVertical) {
      setInternalVertical(controlledVertical);
      const nextBranches = getStoredBranchesForVertical(controlledVertical);
      setBranches(nextBranches);
      setStaff(getStoredStaffForVertical(controlledVertical));
      setRoles(getStoredRolesForVertical(controlledVertical));
      const primary = nextBranches.find((b) => b.isPrimary) || nextBranches[0];
      if (primary) {
        const nextPrimaryId = primary.id || primary.branchId || '';
        setSelectedBranchId(nextPrimaryId);
        try {
          if (nextPrimaryId) localStorage.setItem('tharo_active_branch_id', nextPrimaryId);
        } catch {}
      }
    }
  }, [controlledVertical, internalVertical]);

  // Persist branches per vertical when updated
  const persistBranches = useCallback(
    (updated: DentalBranch[]) => {
      try {
        localStorage.setItem(`tharo_branches_${activeVertical}`, JSON.stringify(updated));
      } catch {}
    },
    [activeVertical]
  );

  const persistStaff = useCallback(
    (updated: DentalStaff[]) => {
      try {
        localStorage.setItem(`tharo_staff_${activeVertical}`, JSON.stringify(updated));
      } catch {}
    },
    [activeVertical]
  );

  const persistRoles = useCallback(
    (updated: DentalRole[]) => {
      try {
        localStorage.setItem(`tharo_roles_${activeVertical}`, JSON.stringify(updated));
      } catch {}
    },
    [activeVertical]
  );

  // Hydrate presence status, active vertical, branch selection and custom data from URL/localStorage post-mount
  useEffect(() => {
    try {
      let currentActive = activeVertical;

      // 1. Check URL ?vertical= and hostname first, then localStorage
      if (!controlledVertical) {
        const urlVert = normalizeFrontendVertical(
          new URLSearchParams(window.location.search).get('vertical')
        ) as IndustryVerticalId | null;
        const hostVert = resolveVerticalFromHostname(window.location.hostname) as IndustryVerticalId | null;
        const storedVert = normalizeFrontendVertical(
          localStorage.getItem('tharo_active_vertical')
        ) as IndustryVerticalId | null;
        const resolvedVert = urlVert || hostVert || storedVert;
        if (resolvedVert && ['dental', 'salon', 'developer_os', 'broker_os', 'real_estate', 'wedding_os'].includes(resolvedVert)) {
          currentActive = resolvedVert;
          activeVerticalRef.current = resolvedVert;
          setInternalVertical(resolvedVert);
        }
      }

      // 2. Hydrate custom branches/staff/roles (Salon starts empty when unauthenticated; other OSes keep demo defaults)
      const hasToken = Boolean(localStorage.getItem('tharo_jwt_token'));
      const isUnauthSalon = currentActive === 'salon' && !hasToken;
      if (!isUnauthSalon) {
        const nextBranches = getStoredBranchesForVertical(currentActive);
        const nextStaff = getStoredStaffForVertical(currentActive);
        const nextRoles = getStoredRolesForVertical(currentActive);
        setBranches(nextBranches);
        setStaff(nextStaff);
        setRoles(nextRoles);

        const storedBranch = localStorage.getItem('tharo_active_branch_id');
        if (storedBranch && nextBranches.some(b => b.id === storedBranch || b.branchId === storedBranch)) {
          setSelectedBranchId(storedBranch);
        } else {
          const primary = nextBranches.find((b) => b.isPrimary) || nextBranches[0];
          if (primary) {
            const nextPrimaryId = primary.id || primary.branchId || '';
            setSelectedBranchId(nextPrimaryId);
            if (nextPrimaryId) {
              localStorage.setItem('tharo_active_branch_id', nextPrimaryId);
            }
          }
        }
      } else {
        setBranches([]);
        setStaff([]);
        setRoles([]);
        setSelectedBranchId('');
      }

      const storedStatus = localStorage.getItem('tharo_presence_status') as PresenceStatus | null;
      if (storedStatus && ['online', 'inclinic', 'away', 'offline'].includes(storedStatus)) {
        setLocalPresenceStatus(storedStatus);
      }

      if (IS_NON_PROD) {
        const storedDemo = localStorage.getItem('tharo_demo_plan') as DemoPlanTier | null;
        if (storedDemo && ['BASIC', 'PRO', 'ULTRA'].includes(storedDemo)) {
          setDemoPlanState(storedDemo);
          applyPlanEntitlements(storedDemo);
        }
      }

      const storedLanguage = localStorage.getItem('tharo_language') as AppLanguage | null;
      if (storedLanguage === 'en' || storedLanguage === 'hi') {
        setLanguageState(storedLanguage);
      }

      if (IS_NON_PROD) {
        const storedPersonaRaw = localStorage.getItem('tharo_demo_persona');
        if (storedPersonaRaw) {
          const parsedPersona = JSON.parse(storedPersonaRaw) as DemoPersona;
          if (parsedPersona && parsedPersona.id) {
            setSelectedPersonaState(parsedPersona);
          }
        }
      }

      const storedRole = localStorage.getItem('tharo_user_role');
      if (storedRole) {
        queueMicrotask(() => {
          setAuthUserRole(storedRole);
        });
      }

      const storedVastuVis = localStorage.getItem('tharo_vastu_module_visibility');
      if (storedVastuVis) {
        const parsedVis = JSON.parse(storedVastuVis) as { developer_os?: boolean; broker_os?: boolean };
        queueMicrotask(() => {
          setVastuEnabledByOs({
            developer_os: parsedVis?.developer_os !== false,
            broker_os: parsedVis?.broker_os !== false
          });
        });
      }

      const normalizeTierMap = (rawMap: Record<string, unknown>) => {
        const sanitized: Partial<Record<IndustryVerticalId, DemoDatasetSize>> = {};
        for (const [k, v] of Object.entries(rawMap)) {
          sanitized[k as IndustryVerticalId] =
            v === 'large' ? 'large' : v === 'no_data' ? 'no_data' : 'medium';
        }
        return sanitized;
      };

      const storedSizesRaw = localStorage.getItem('tharo_demo_size_by_os');
      if (storedSizesRaw) {
        const parsedSizes = JSON.parse(storedSizesRaw) as Record<string, unknown>;
        if (parsedSizes && typeof parsedSizes === 'object') {
          const normalized = normalizeTierMap(parsedSizes);
          queueMicrotask(() => {
            setDemoSizeByOs((prev) => ({ ...prev, ...normalized }));
          });
        }
      }
    } catch {
      // Safe fallback
    }

    // Reconcile per-OS dataset tier from backend tenant record for non-Salon demo OSes
    if (activeVerticalRef.current !== 'salon') {
      void (async () => {
        try {
          const res = await apiClient('/api/dev/demo-seed-state');
          if (res?.success && res?.demoSeedState && typeof res.demoSeedState === 'object') {
            const normalized: Partial<Record<IndustryVerticalId, DemoDatasetSize>> = {};
            for (const [k, v] of Object.entries(res.demoSeedState as Record<string, unknown>)) {
              if (k === 'salon') continue;
              normalized[k as IndustryVerticalId] =
                v === 'large' ? 'large' : v === 'no_data' ? 'no_data' : 'medium';
            }
            setDemoSizeByOs((prev) => {
              const next = { ...prev, ...normalized };
              try {
                localStorage.setItem('tharo_demo_size_by_os', JSON.stringify(next));
              } catch {}
              return next;
            });
            for (const [k, v] of Object.entries(normalized)) {
              if (v === 'no_data') {
                applyBranchesAndStaffForSize(k as IndustryVerticalId, 'no_data');
              }
            }
          }
        } catch {
          // Optional when offline or unauthenticated
        }
      })();
    }
  }, []);

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('tharo_language', lang);
      window.dispatchEvent(new CustomEvent('tharo:language_changed', { detail: { language: lang } }));
    } catch {}
  }, []);

  const syncActiveBranchSelection = useCallback((branchId: string) => {
    if (!branchId) return;
    setSelectedBranchId((prev) => {
      if (prev === branchId) return prev;
      try {
        localStorage.setItem('tharo_active_branch_id', branchId);
        window.dispatchEvent(new CustomEvent('tharo:branch_changed', { detail: { branchId } }));
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      } catch {}
      return branchId;
    });
  }, []);

  const setSelectedPersona = useCallback(
    (persona: DemoPersona) => {
      setSelectedPersonaState(persona);
      try {
        localStorage.setItem('tharo_demo_persona', JSON.stringify(persona));
      } catch {}

      const personaLower = persona.name?.trim().toLowerCase().replace(/^dr\.?\s+/, '') || '';
      const matchedStaff = staff.find((s) => {
        const sLower = s.name?.trim().toLowerCase().replace(/^dr\.?\s+/, '') || '';
        return Boolean(personaLower && sLower && (sLower === personaLower || sLower.includes(personaLower)));
      });
      const staffBranchId = matchedStaff?.branchId;
      const isPersonaAdmin =
        persona.id === 'super_admin' || /super\s*admin/i.test(persona.role || '');

      if (
        staffBranchId &&
        staffBranchId !== 'all' &&
        branches.some((b) => (b.id || b.branchId) === staffBranchId)
      ) {
        syncActiveBranchSelection(staffBranchId);
      } else if (!isPersonaAdmin && branches.length > 0) {
        const primary = branches.find((b) => b.isPrimary) || branches[0];
        const primaryId = primary?.id || primary?.branchId;
        if (primaryId) {
          syncActiveBranchSelection(primaryId);
        }
      }
    },
    [branches, staff, syncActiveBranchSelection]
  );

  const applyPlanEntitlements = (plan: DemoPlanTier) => {
    if (plan === 'BASIC') {
      setIsMultiBranch(false);
      setPlanTier('STARTER');
      setBranchLimit(1);
      setCanAddBranch(false);
      setSelectedBranchId((prev) => {
        const primary = branches.find((b) => b.isPrimary) || branches[0];
        const nextId = primary?.id || primary?.branchId || prev;
        if (nextId && nextId !== prev) {
          try {
            localStorage.setItem('tharo_active_branch_id', nextId);
            window.dispatchEvent(new CustomEvent('tharo:branch_changed', { detail: { branchId: nextId } }));
            window.dispatchEvent(new CustomEvent('salon-data-updated'));
          } catch {}
        }
        return nextId;
      });
    } else if (plan === 'PRO') {
      setIsMultiBranch(true);
      setPlanTier('PRO');
      setBranchLimit(3);
      setCanAddBranch(true);
    } else if (plan === 'ULTRA') {
      setIsMultiBranch(true);
      setPlanTier('ENTERPRISE');
      setBranchLimit(15);
      setCanAddBranch(true);
    }
  };

  const setDemoPlan = useCallback((plan: DemoPlanTier) => {
    if (!IS_NON_PROD) return;
    setDemoPlanState(plan);
    applyPlanEntitlements(plan);
    try {
      localStorage.setItem('tharo_demo_plan', plan);
      window.dispatchEvent(new CustomEvent('tharo:demo_plan_changed', { detail: { plan } }));
    } catch {}
  }, []);

  // Fetch branches from backend API if active vertical is dental or salon
  const refreshBranches = useCallback(async () => {
    const requestedVertical = activeVerticalRef.current;
    if (requestedVertical !== 'dental' && requestedVertical !== 'salon') {
      return;
    }
    setIsLoadingBranches(true);
    try {
      const endpoint = requestedVertical === 'salon' ? '/api/salon/branches' : '/api/dental/branches';
      const res = await apiClient(endpoint);
      // Prevent stale async branch response from overwriting another OS after mount switch
      if (activeVerticalRef.current !== requestedVertical) {
        return;
      }
      if (res && res.branches && Array.isArray(res.branches)) {
        setBranches(res.branches);
        persistBranches(res.branches);
        if (res.canonicalPlanTier) {
          setCanonicalPlanTier(res.canonicalPlanTier);
        }
        if (res.capabilities && typeof res.capabilities === 'object') {
          setCapabilities(res.capabilities);
        }
        if (res.salonPersona && typeof res.salonPersona === 'object') {
          setSalonPersona(res.salonPersona.persona || 'owner');
          setIsExplicitSalonPersona(Boolean(res.salonPersona.isExplicitPersona));
          setSalonStaffId(res.salonPersona.salonStaffId || null);
          setSalonStaffName(res.salonPersona.salonStaffName || null);
        }
        if (typeof res.maxWhatsAppNumbers === 'number') setMaxWhatsAppNumbers(res.maxWhatsAppNumbers);
        if (typeof res.maxAgentSeats === 'number') setMaxAgentSeats(res.maxAgentSeats);
        if (typeof res.maxRosterStaff === 'number') setMaxRosterStaff(res.maxRosterStaff);
        if (typeof res.maxAutomationWorkflows === 'number') setMaxAutomationWorkflows(res.maxAutomationWorkflows);
        if (typeof res.monthlyPipoCredits === 'number') setMonthlyPipoCredits(res.monthlyPipoCredits);

        if (!res.canonicalPlanTier && demoPlan === 'BASIC') {
          setIsMultiBranch(false);
          setBranchLimit(1);
          setCanAddBranch(false);
        } else {
          setIsMultiBranch(Boolean(res.isMultiBranch));
          if (res.planTier) setPlanTier(res.planTier);
          if (res.branchLimit) setBranchLimit(res.branchLimit);
          if (res.canAddBranch !== undefined) setCanAddBranch(res.canAddBranch);
        }

        const assignedSalonBranchId =
          res.salonPersona && typeof res.salonPersona.assignedBranchId === 'string' && res.salonPersona.assignedBranchId.trim()
            ? res.salonPersona.assignedBranchId.trim()
            : null;
        setSelectedBranchId((prevId) => {
          if (
            requestedVertical === 'salon' &&
            assignedSalonBranchId &&
            res.salonPersona?.persona &&
            res.salonPersona.persona !== 'owner'
          ) {
            const hasAssigned = res.branches.some(
              (b: DentalBranch) => (b.id || b.branchId) === assignedSalonBranchId
            );
            if (hasAssigned) {
              try {
                localStorage.setItem('tharo_active_branch_id', assignedSalonBranchId);
              } catch {}
              return assignedSalonBranchId;
            }
          }
          const exists = res.branches.some((b: DentalBranch) => (b.id || b.branchId) === prevId);
          if (exists) return prevId;
          const primary = res.branches.find((b: DentalBranch) => b.isPrimary) || res.branches[0];
          const newId =
            primary?.id ||
            primary?.branchId ||
            (requestedVertical === 'salon' ? 'main' : 'branch_calicut');
          try {
            localStorage.setItem('tharo_active_branch_id', newId);
          } catch {}
          return newId;
        });
      }
    } catch (err: unknown) {
      const apiErr = err as { status?: number };
      if (!(requestedVertical === 'salon' && apiErr?.status === 404)) {
        console.warn('[BranchContext] Falling back to local branch state:', err);
      }
    } finally {
      setIsLoadingBranches(false);
    }
  }, [demoPlan, persistBranches]);

  // Fetch staff from backend API if active vertical is dental or salon
  const refreshStaff = useCallback(async () => {
    const requestedVertical = activeVerticalRef.current;
    if (requestedVertical !== 'dental' && requestedVertical !== 'salon') {
      return;
    }
    try {
      if (requestedVertical === 'salon') {
        const res = await apiClient<{ staff?: Array<Record<string, unknown>> }>('/api/salon/staff');
        if (activeVerticalRef.current !== 'salon') {
          return;
        }
        if (res && Array.isArray(res.staff)) {
          const mappedStaff: DentalStaff[] = res.staff.map((st: Record<string, unknown>) => {
            const rawRole = String(st.role || 'Stylist');
            const duty =
              st.status === 'off_duty' || st.status === 'break' || st.dutyStatus === 'offline'
                ? 'offline'
                : 'online';
            return {
              id: String(st._id || st.id || ''),
              staffId: String(st.employeeCode || st.staffId || st._id || ''),
              name: String(st.name || ''),
              email: String(st.email || ''),
              mobile: String(st.phone || st.mobile || ''),
              employeeId: String(st.employeeCode || ''),
              roleId: /admin|owner|director/i.test(rawRole) ? 'role_super_admin' : 'role_salon_staff',
              roleName: rawRole,
              branchId: String(st.branchId || 'main'),
              branchName: String(st.branchName || 'Main Salon'),
              designation: String(st.chairNumber || rawRole),
              accountStatus: st.isActive === false ? 'Deactivated' : 'Active',
              invitationStatus: 'Accepted',
              accountAccess: st.isActive !== false,
              dutyStatus: duty,
              permissions: (st.permissions as DentalStaff['permissions']) || {},
              additionalPrivileges: [],
            };
          });
          setStaff(mappedStaff);
          persistStaff(mappedStaff);
        }
        return;
      }

      const res = await apiClient('/api/dental/staff');
      if (activeVerticalRef.current !== 'dental') {
        return;
      }
      if (res && res.staff && Array.isArray(res.staff)) {
        setStaff(res.staff);
        persistStaff(res.staff);
      }
    } catch (err) {
      console.warn('[BranchContext] Falling back to local staff state:', err);
    }
  }, [persistStaff]);

  // Fetch roles from backend MongoDB API across all 4 OS verticals
  const refreshRoles = useCallback(async () => {
    try {
      const res = await apiClient(`/api/roles?vertical=${encodeURIComponent(activeVertical)}`);
      if (res && res.roles && Array.isArray(res.roles)) {
        setRoles(res.roles);
        persistRoles(res.roles);
      }
    } catch (err) {
      console.warn('[BranchContext] Falling back to local roles state:', err);
    }
  }, [activeVertical, persistRoles]);

  useEffect(() => {
    activeVerticalRef.current = activeVertical;
    const hasToken = typeof window !== 'undefined' && Boolean(localStorage.getItem('tharo_jwt_token'));
    if (activeVertical === 'salon' && !hasToken) {
      queueMicrotask(() => {
        setBranches([]);
        setStaff([]);
        setRoles([]);
        setSelectedBranchId('');
      });
      return;
    }
    // Ensure cross-vertical branch lists never leak across OS boundaries (e.g. dental or salon branches staying loaded under wedding_os)
    if (activeVertical === 'wedding_os') {
      const wedCleanBranches = getStoredBranchesForVertical('wedding_os');
      const wedCleanStaff = getStoredStaffForVertical('wedding_os');
      const wedCleanRoles = getStoredRolesForVertical('wedding_os');
      const expectedWedIds = new Set(wedCleanBranches.map((b) => String(b.id || b.branchId || '')));
      const hasForeignBranch =
        branches.length === 0 ||
        branches.some(
          (b) =>
            !expectedWedIds.has(String(b?.id || b?.branchId || '')) ||
            /salon|clinic|dental/i.test(String(b?.name || ''))
        );
      if (hasForeignBranch) {
        setBranches(wedCleanBranches);
        setStaff(wedCleanStaff);
        setRoles(wedCleanRoles);
        const primary = wedCleanBranches.find((b) => b.isPrimary) || wedCleanBranches[0];
        if (primary) {
          const nextId = primary.id || primary.branchId || '';
          setSelectedBranchId(nextId);
          try {
            localStorage.setItem('tharo_active_branch_id', nextId);
          } catch {}
        }
      }
    } else if (activeVertical !== 'dental') {
      const hasDentalBranch = branches.some(
        (b) =>
          ['branch_calicut', 'branch_kochi', 'branch_bangalore'].includes(
            String(b?.id || b?.branchId || '')
          ) || /abc clinic/i.test(String(b?.name || ''))
      );
      if (hasDentalBranch || branches.length === 0) {
        const cleanBranches = getStoredBranchesForVertical(activeVertical);
        const cleanStaff = getStoredStaffForVertical(activeVertical);
        const cleanRoles = getStoredRolesForVertical(activeVertical);
        setBranches(cleanBranches);
        setStaff(cleanStaff);
        setRoles(cleanRoles);
        const primary = cleanBranches.find((b) => b.isPrimary) || cleanBranches[0];
        if (primary) {
          const nextId = primary.id || primary.branchId || '';
          setSelectedBranchId(nextId);
          try {
            localStorage.setItem('tharo_active_branch_id', nextId);
          } catch {}
        }
      }
    }
    refreshBranches();
    refreshStaff();
    refreshRoles();
  }, [activeVertical, refreshBranches, refreshStaff, refreshRoles]);

  // Synchronize live authenticated operator profile & assigned branch (SUPER_ADMIN / TENANT_ADMIN / AGENT / VIEWER)
  useEffect(() => {
    let active = true;
    const syncAuthOperator = async () => {
      const hasToken = typeof window !== 'undefined' && Boolean(localStorage.getItem('tharo_jwt_token'));
      if (!hasToken) return;
      try {
        const res = await apiClient<{
          user?: {
            _id?: string;
            id?: string;
            name?: string;
            displayName?: string;
            email?: string;
            role?: string;
            avatarUrl?: string;
            assignedBranchId?: string | null;
          };
        }>('/api/agents/me');
        if (!active || !res?.user) return;
        const userRole = res.user.role ? String(res.user.role) : null;
        if (userRole) {
          setAuthUserRole(userRole);
          try {
            localStorage.setItem('tharo_user_role', userRole);
          } catch {}
        }
        try {
          if (res.user.email) localStorage.setItem('tharo_user_email', res.user.email);
          if (res.user.displayName || res.user.name) {
            localStorage.setItem('tharo_user_name', String(res.user.displayName || res.user.name));
          }
        } catch {}
        setAuthUserProfile({
          id: res.user._id || res.user.id,
          name: res.user.displayName || res.user.name,
          email: res.user.email,
          role: res.user.role,
          avatarUrl: res.user.avatarUrl,
          assignedBranchId: res.user.assignedBranchId || null,
        });
      } catch {
        // Offline / pre-auth fallback stays harmless
      }
    };

    syncAuthOperator();
    const onAuthChanged = () => {
      const hasToken = typeof window !== 'undefined' && Boolean(localStorage.getItem('tharo_jwt_token'));
      if (!hasToken) {
        if (activeVerticalRef.current === 'salon') {
          setBranches([]);
          setStaff([]);
          setRoles([]);
          setSelectedBranchId('');
        }
        setAuthUserRole(null);
        setAuthUserProfile(null);
        return;
      }
      try {
        const storedRole = localStorage.getItem('tharo_user_role');
        if (storedRole) setAuthUserRole(storedRole);
      } catch {}
      void syncAuthOperator();
      void refreshBranches();
      void refreshStaff();
      void refreshRoles();
    };
    window.addEventListener('tharo:auth_changed', onAuthChanged);
    window.addEventListener('storage', onAuthChanged);
    return () => {
      active = false;
      window.removeEventListener('tharo:auth_changed', onAuthChanged);
      window.removeEventListener('storage', onAuthChanged);
    };
  }, [activeVertical]);

  // Enforce assigned branch for restricted authenticated users (e.g. AGENT / VIEWER)
  useEffect(() => {
    const roleUpper = String(authUserRole || '').toUpperCase();
    const isRestricted = Boolean(roleUpper && !/SUPER[\s_-]*ADMIN|TENANT[\s_-]*ADMIN/.test(roleUpper));
    if (!isRestricted) return;

    const emailLower = authUserProfile?.email?.trim().toLowerCase() || '';
    const nameLower = authUserProfile?.name?.trim().toLowerCase().replace(/^dr\.?\s+/, '') || '';
    const matchedStaff = staff.find((s) => {
      if (emailLower && s.email && s.email.trim().toLowerCase() === emailLower) return true;
      const sName = s.name?.trim().toLowerCase().replace(/^dr\.?\s+/, '') || '';
      return Boolean(nameLower && sName && sName === nameLower);
    });

    const candidateBranchId =
      authUserProfile?.assignedBranchId && authUserProfile.assignedBranchId !== 'all'
        ? authUserProfile.assignedBranchId
        : matchedStaff?.branchId && matchedStaff.branchId !== 'all'
          ? matchedStaff.branchId
          : null;

    if (
      candidateBranchId &&
      branches.some((b) => (b.id || b.branchId) === candidateBranchId)
    ) {
      queueMicrotask(() => {
        syncActiveBranchSelection(candidateBranchId);
      });
    }
  }, [authUserRole, authUserProfile, staff, branches, syncActiveBranchSelection]);

  const isAuthRoleAdmin = Boolean(
    authUserRole && /super[\s_-]*admin|tenant[\s_-]*admin/i.test(authUserRole)
  );
  const isAuthRoleStaff = Boolean(authUserRole && !isAuthRoleAdmin);
  const isPersonaSuperAdmin =
    selectedPersona.id === 'super_admin' || /super\s*admin/i.test(selectedPersona.role || '');
  const isSuperAdmin = IS_NON_PROD
    ? isPersonaSuperAdmin && !isAuthRoleStaff
    : isAuthRoleAdmin;
  const isPlatformDeveloper = IS_NON_PROD
    ? Boolean((!authUserRole || authUserRole === 'SUPER_ADMIN') && selectedPersona.id === 'super_admin')
    : authUserRole === 'SUPER_ADMIN';

  const [serverAuditAccess, setServerAuditAccess] = useState<{
    canView: boolean;
    canEdit: boolean;
  } | null>(null);

  useEffect(() => {
    if (!isAuthRoleStaff) {
      return;
    }
    let cancelled = false;
    apiClient(`/api/roles/audit-access?vertical=${encodeURIComponent(activeVertical)}`)
      .then((res) => {
        if (!cancelled && res) {
          setServerAuditAccess({
            canView: Boolean(res.canView),
            canEdit: Boolean(res.canEdit)
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setServerAuditAccess({ canView: false, canEdit: false });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthRoleStaff, activeVertical, roles]);

  const personaStaffMatch = staff.find((s) => {
    const pName = selectedPersona.name?.trim().toLowerCase();
    const sName = s.name?.trim().toLowerCase();
    return Boolean(pName && sName && (sName === pName || sName.includes(pName)));
  });

  const personaRoleMatch = roles.find((r) => {
    if (personaStaffMatch?.roleId && r.roleId === personaStaffMatch.roleId) return true;
    if (selectedPersona.id === 'branch_manager' && r.roleId === 'role_branch_manager') return true;
    if (selectedPersona.id === 'developer_lead' && r.roleId === 'role_developer_director') return true;
    if (selectedPersona.id === 'broker_admin' && r.roleId === 'role_principal_broker') return true;
    return r.name?.trim().toLowerCase() === selectedPersona.role?.trim().toLowerCase();
  });

  const hasDelegatedAuditView = Boolean(
    personaStaffMatch?.additionalPrivileges?.includes('View Audit & Logs') ||
      personaStaffMatch?.additionalPrivileges?.includes('Edit Audit & Logs') ||
      personaStaffMatch?.permissions?.['Audit & System Logs']?.View ||
      personaStaffMatch?.permissions?.['Audit & System Logs']?.Edit ||
      personaStaffMatch?.permissions?.['Audit & System Logs']?.Manage ||
      personaRoleMatch?.additionalPrivileges?.includes('View Audit & Logs') ||
      personaRoleMatch?.additionalPrivileges?.includes('Edit Audit & Logs') ||
      personaRoleMatch?.permissions?.['Audit & System Logs']?.View ||
      personaRoleMatch?.permissions?.['Audit & System Logs']?.Edit ||
      personaRoleMatch?.permissions?.['Audit & System Logs']?.Manage
  );

  const hasDelegatedAuditEdit = Boolean(
    personaStaffMatch?.additionalPrivileges?.includes('Edit Audit & Logs') ||
      personaStaffMatch?.permissions?.['Audit & System Logs']?.Edit ||
      personaStaffMatch?.permissions?.['Audit & System Logs']?.Manage ||
      personaRoleMatch?.additionalPrivileges?.includes('Edit Audit & Logs') ||
      personaRoleMatch?.permissions?.['Audit & System Logs']?.Edit ||
      personaRoleMatch?.permissions?.['Audit & System Logs']?.Manage
  );

  const canViewAuditLogs = isAuthRoleStaff
    ? Boolean(serverAuditAccess?.canView)
    : isSuperAdmin || hasDelegatedAuditView;

  const canEditAuditLogs = isAuthRoleStaff
    ? Boolean(serverAuditAccess?.canEdit)
    : isSuperAdmin || hasDelegatedAuditEdit;
  const canSwitchBranches =
    isSuperAdmin && demoPlan !== 'BASIC' && isMultiBranch && branches.length > 1;

  // Current active branch object
  const currentBranch = branches.find((b) => (b.id || b.branchId) === selectedBranchId) || branches[0] || null;

  // Switch Branch action
  const switchBranch = useCallback(
    async (branchId: string): Promise<boolean> => {
      if (!isSuperAdmin) {
        return false;
      }

      if (activeVerticalRef.current === 'salon' && branchId === 'all') {
        if (
          !capabilities ||
          Object.keys(capabilities).length === 0 ||
          capabilities.consolidatedAllBranchesAnalytics === false
        ) {
          setUpgradeReason('Consolidated All-Branches analytics and switcher require Salon Ultra.');
          setIsUpgradeModalOpen(true);
          return false;
        }
      } else if (demoPlan === 'BASIC' || (!isMultiBranch && branches.length > 0)) {
        const primary = branches.find((b) => b.isPrimary) || branches[0];
        const primaryId = primary.id || primary.branchId;
        if (branchId !== primaryId) {
          setIsUpgradeModalOpen(true);
          return false;
        }
      }

      const targetBranch = branches.find((b) => (b.id || b.branchId) === branchId);
      if (!targetBranch) {
        console.warn('[BranchContext] Target branch does not exist:', branchId);
        return false;
      }

      setSelectedBranchId(branchId);
      try {
        localStorage.setItem('tharo_active_branch_id', branchId);
        window.dispatchEvent(new CustomEvent('tharo:branch_changed', { detail: { branchId } }));
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      } catch (e) {
        console.warn('Could not persist active branch:', e);
      }
      return true;
    },
    [branches, isMultiBranch, demoPlan, isSuperAdmin, capabilities]
  );

  // Set per-doctor duty status & sync to local state + backend
  const setDoctorDutyStatus = useCallback(
    async (staffId: string, newStatus: PresenceStatus) => {
      setStaff((prev) => {
        const updated = prev.map((s) =>
          s.id === staffId || s.staffId === staffId ? { ...s, dutyStatus: newStatus } : s
        );
        persistStaff(updated);
        return updated;
      });
      try {
        window.dispatchEvent(
          new CustomEvent('tharo:staff_duty_changed', { detail: { staffId, status: newStatus } })
        );
        if (activeVertical === 'dental') {
          await apiClient(`/api/dental/staff/${encodeURIComponent(staffId)}/duty`, {
            method: 'PATCH',
            body: JSON.stringify({ dutyStatus: newStatus })
          });
        } else if (activeVertical === 'salon') {
          await apiClient('/api/salon/staff/status', {
            method: 'PATCH',
            body: JSON.stringify({
              staffId,
              status: newStatus === 'offline' ? 'off_duty' : 'available',
            })
          });
        }
      } catch (err) {
        console.warn('[BranchContext] Could not sync doctor duty status to backend:', err);
      }
    },
    [activeVertical, persistStaff]
  );

  // Set presence status and persist (syncs matching signed-in doctor duty status)
  const setPresenceStatus = useCallback(
    async (newStatus: PresenceStatus) => {
      const normalizedStatus: PresenceStatus =
        activeVertical === 'dental' || activeVertical === 'salon'
          ? newStatus === 'offline' || newStatus === 'away'
            ? 'offline'
            : 'online'
          : newStatus;
      setLocalPresenceStatus(normalizedStatus);
      const matchingDoctor = staff.find((s) => {
        const nameMatch =
          s.name?.trim().toLowerCase() === selectedPersona.name?.trim().toLowerCase();
        const rootMatch =
          selectedPersona.id === 'super_admin' && s.roleId === 'role_super_admin';
        return nameMatch || rootMatch;
      });
      if (matchingDoctor) {
        void setDoctorDutyStatus(matchingDoctor.staffId || matchingDoctor.id, normalizedStatus);
      }
      try {
        localStorage.setItem('tharo_presence_status', normalizedStatus);
        window.dispatchEvent(new CustomEvent('tharo:presence_changed', { detail: { status: normalizedStatus } }));
        await apiClient('/api/agents/status', {
          method: 'PUT',
          body: JSON.stringify({ presenceStatus: normalizedStatus })
        });
      } catch (err) {
        console.warn('[BranchContext] Could not sync presence to backend:', err);
      }
    },
    [activeVertical, staff, selectedPersona, setDoctorDutyStatus]
  );

  // Create Branch
  const createBranch = useCallback(
    async (data: Partial<DentalBranch>): Promise<{ success: boolean; branch?: DentalBranch; error?: string; upgradeRequired?: boolean }> => {
      if (demoPlan === 'BASIC' || !isMultiBranch) {
        setIsUpgradeModalOpen(true);
        return {
          success: false,
          error: 'Multi-branch management requires an eligible subscription (Pro or Ultra Plan).',
          upgradeRequired: true
        };
      }

      if (branches.length >= branchLimit) {
        setIsUpgradeModalOpen(true);
        return {
          success: false,
          error: `Your current plan allows up to ${branchLimit} branches. Upgrade to Ultra for enterprise multi-branch capacity.`,
          upgradeRequired: true
        };
      }

      try {
        if (activeVertical === 'dental' || activeVertical === 'salon') {
          const endpoint = activeVertical === 'salon' ? '/api/salon/branches' : '/api/dental/branches';
          const res = await apiClient(endpoint, {
            method: 'POST',
            body: JSON.stringify(data)
          });
          if (res?.branch) {
            await refreshBranches();
            return { success: true, branch: res.branch };
          }
        }
      } catch (err: unknown) {
        const apiErr = err as { status?: number; message?: string; data?: { upgradeRequired?: boolean } };
        if (
          activeVertical === 'dental' ||
          (activeVertical === 'salon' && apiErr?.status !== 404) ||
          (activeVertical !== 'salon' && typeof apiErr?.status === 'number')
        ) {
          return {
            success: false,
            error: apiErr?.message || 'Failed to create branch.',
            upgradeRequired: Boolean(apiErr?.data?.upgradeRequired || apiErr?.status === 403)
          };
        }
      }

      const newId = `branch_${Date.now()}`;
      const newBranch: DentalBranch = {
        id: newId,
        branchId: newId,
        name: data.name || `New ${terminology.orgLabel} Branch`,
        code: data.code || `BR-${branches.length + 1}`,
        type: data.type || 'Satellite',
        address: data.address || '',
        city: data.city || '',
        state: data.state || '',
        phone: data.phone || '',
        branchManager: data.branchManager || '',
        chairsCount: data.chairsCount || data.unitsCount || 3,
        stationsCount: data.stationsCount || data.unitsCount || 3,
        unitsCount: data.unitsCount || data.chairsCount || 3,
        workingHours: data.workingHours || 'Mon-Sat: 09:00 AM - 08:00 PM',
        legalEntityName: data.legalEntityName || terminology.orgEntityNameDefault,
        gstin: data.gstin || '',
        pan: data.pan || '',
        clinicRegNumber: data.clinicRegNumber || '',
        stateLicenceNumber: data.stateLicenceNumber || '',
        isPrimary: false,
        isActive: true
      };
      setBranches((prev) => {
        const updated = [...prev, newBranch];
        persistBranches(updated);
        return updated;
      });
      return { success: true, branch: newBranch };
    },
    [isMultiBranch, branchLimit, branches.length, refreshBranches, demoPlan, activeVertical, terminology, persistBranches]
  );

  // Update Branch
  const updateBranch = useCallback(
    async (branchId: string, data: Partial<DentalBranch>): Promise<{ success: boolean; branch?: DentalBranch; error?: string }> => {
      try {
        if (activeVertical === 'dental' || activeVertical === 'salon') {
          const endpoint =
            activeVertical === 'salon'
              ? `/api/salon/branches/${encodeURIComponent(branchId)}`
              : `/api/dental/branches/${encodeURIComponent(branchId)}`;
          const res = await apiClient(endpoint, {
            method: 'PUT',
            body: JSON.stringify(data)
          });
          if (res?.branch) {
            await refreshBranches();
            return { success: true, branch: res.branch };
          }
        }
      } catch (err: unknown) {
        const apiErr = err as { status?: number; message?: string };
        if (
          activeVertical === 'dental' ||
          (activeVertical === 'salon' && apiErr?.status !== 404) ||
          (activeVertical !== 'salon' && typeof apiErr?.status === 'number')
        ) {
          return { success: false, error: apiErr?.message || 'Failed to update branch.' };
        }
      }

      setBranches((prev) => {
        const updated = prev.map((b) => ((b.id || b.branchId) === branchId ? { ...b, ...data } : b));
        persistBranches(updated);
        return updated;
      });
      return { success: true };
    },
    [refreshBranches, activeVertical, persistBranches]
  );

  // Delete / Archive Branch
  const deleteBranch = useCallback(
    async (branchId: string): Promise<{ success: boolean; error?: string }> => {
      const target = branches.find((b) => (b.id || b.branchId) === branchId);
      if (target?.isPrimary) {
        return { success: false, error: 'Cannot deactivate the primary flagship branch.' };
      }

      try {
        if (activeVertical === 'dental' || activeVertical === 'salon') {
          const endpoint =
            activeVertical === 'salon'
              ? `/api/salon/branches/${encodeURIComponent(branchId)}`
              : `/api/dental/branches/${encodeURIComponent(branchId)}`;
          await apiClient(endpoint, { method: 'DELETE' });
          await refreshBranches();
          return { success: true };
        }
      } catch (err: unknown) {
        const apiErr = err as { status?: number; message?: string };
        if (
          activeVertical === 'dental' ||
          (activeVertical === 'salon' && apiErr?.status !== 404) ||
          (activeVertical !== 'salon' && typeof apiErr?.status === 'number')
        ) {
          return { success: false, error: apiErr?.message || 'Failed to archive branch.' };
        }
      }

      setBranches((prev) => {
        const updated = prev.filter((b) => (b.id || b.branchId) !== branchId);
        persistBranches(updated);
        return updated;
      });
      return { success: true };
    },
    [branches, refreshBranches, activeVertical, persistBranches]
  );

  // Staff CRUD Operations
  const createStaff = useCallback(async (data: Partial<DentalStaff>) => {
    try {
      if (activeVertical === 'salon') {
        const res = await apiClient<{ success?: boolean; staff?: DentalStaff }>('/api/salon/staff', {
          method: 'POST',
          body: JSON.stringify({
            name: data.name,
            phone: data.mobile || '',
            email: data.email || undefined,
            role: data.roleName || data.designation || 'Stylist',
            employeeCode: data.employeeId || undefined,
            chairNumber: data.designation || undefined,
            isActive: data.accountStatus !== 'Deactivated' && data.accountStatus !== 'Suspended',
          })
        });
        if (res?.staff) {
          await refreshStaff();
          return { success: true, staff: res.staff };
        }
        return { success: false, error: 'Failed to create staff member.' };
      }
      if (activeVertical === 'dental') {
        const res = await apiClient('/api/dental/staff', {
          method: 'POST',
          body: JSON.stringify(data)
        });
        if (res?.staff) {
          await refreshStaff();
          return { success: true, staff: res.staff };
        }
      }
    } catch (err: unknown) {
      const apiErr = err as { status?: number; message?: string };
      if (typeof apiErr?.status === 'number' || activeVertical === 'dental' || activeVertical === 'salon') {
        return { success: false, error: apiErr?.message || 'Failed to create staff member.' };
      }
    }

    const newStaff: DentalStaff = {
      id: `stf_${Date.now()}`,
      staffId: `STF-${String(staff.length + 1).padStart(3, '0')}`,
      name: data.name || 'New Staff',
      email: data.email || '',
      mobile: data.mobile || '',
      employeeId: data.employeeId || '',
      roleId: data.roleId || 'role_custom',
      roleName: data.roleName || 'Staff',
      branchId: data.branchId || 'all',
      branchName: data.branchName || 'All Branches',
      designation: data.designation || '',
      accountStatus: data.accountStatus || 'Active',
      invitationStatus: 'Accepted',
      accountAccess: true,
      permissions: data.permissions || {},
      additionalPrivileges: data.additionalPrivileges || []
    };
    setStaff((prev) => {
      const updated = [...prev, newStaff];
      persistStaff(updated);
      return updated;
    });
    return { success: true, staff: newStaff };
  }, [refreshStaff, staff.length, activeVertical, persistStaff]);

  const updateStaff = useCallback(async (id: string, data: Partial<DentalStaff>) => {
    try {
      if (activeVertical === 'salon') {
        const res = await apiClient<{ success?: boolean; staff?: DentalStaff }>(
          `/api/salon/staff/${encodeURIComponent(id)}`,
          {
            method: 'PUT',
            body: JSON.stringify({
              ...(data.name !== undefined ? { name: data.name } : {}),
              ...(data.mobile !== undefined ? { phone: data.mobile } : {}),
              ...(data.email !== undefined ? { email: data.email } : {}),
              ...(data.roleName !== undefined ? { role: data.roleName } : {}),
              ...(data.designation !== undefined ? { chairNumber: data.designation } : {}),
              ...(data.employeeId !== undefined ? { employeeCode: data.employeeId } : {}),
              ...(data.accountStatus !== undefined
                ? { isActive: data.accountStatus !== 'Deactivated' && data.accountStatus !== 'Suspended' }
                : {}),
            })
          }
        );
        if (res?.staff) {
          await refreshStaff();
          return { success: true, staff: res.staff };
        }
        return { success: false, error: 'Failed to update staff member.' };
      }
      if (activeVertical === 'dental') {
        const res = await apiClient(`/api/dental/staff/${id}`, {
          method: 'PUT',
          body: JSON.stringify(data)
        });
        if (res?.staff) {
          await refreshStaff();
          return { success: true, staff: res.staff };
        }
      }
    } catch (err: unknown) {
      const apiErr = err as { status?: number; message?: string };
      if (typeof apiErr?.status === 'number' || activeVertical === 'dental' || activeVertical === 'salon') {
        return { success: false, error: apiErr?.message || 'Failed to update staff member.' };
      }
    }

    setStaff((prev) => {
      const updated = prev.map((s) => (s.id === id || s.staffId === id ? { ...s, ...data } : s));
      persistStaff(updated);
      return updated;
    });
    return { success: true };
  }, [refreshStaff, activeVertical, persistStaff]);

  const deleteStaff = useCallback(async (id: string) => {
    try {
      if (activeVertical === 'salon') {
        await apiClient(`/api/salon/staff/${encodeURIComponent(id)}`, { method: 'DELETE' });
        await refreshStaff();
        return { success: true };
      }
      if (activeVertical === 'dental') {
        await apiClient(`/api/dental/staff/${id}`, { method: 'DELETE' });
        await refreshStaff();
        return { success: true };
      }
    } catch (err: unknown) {
      const apiErr = err as { status?: number; message?: string };
      if (typeof apiErr?.status === 'number' || activeVertical === 'dental' || activeVertical === 'salon') {
        return { success: false, error: apiErr?.message || 'Failed to remove staff member.' };
      }
    }

    setStaff((prev) => {
      const updated = prev.filter((s) => s.id !== id && s.staffId !== id);
      persistStaff(updated);
      return updated;
    });
    return { success: true };
  }, [refreshStaff, activeVertical, persistStaff]);

  const inviteStaff = useCallback(async (data: any) => {
    const mapRoleToTeamInviteRole = (roleId?: string, roleName?: string): string => {
      const id = String(roleId || '').toLowerCase();
      const name = String(roleName || '').toLowerCase();
      if (id === 'role_super_admin' || name.includes('super admin') || name === 'owner') return 'super_admin';
      if (name.includes('event') || name.includes('host') || name.includes('planner')) return 'event_host';
      if (name.includes('sales') || name.includes('rep') || name.includes('broker') || name.includes('advisor')) return 'sales_rep';
      if (id.includes('manager') || name.includes('manager') || name.includes('director')) return 'manager';
      if (id.includes('viewer') || name.includes('viewer') || name.includes('read')) return 'viewer';
      return 'agent';
    };

    try {
      const teamRes = await apiClient<{
        success?: boolean;
        invite?: { id?: string; email?: string; role?: string };
        inviteUrl?: string;
      }>('/api/team/invites', {
        method: 'POST',
        body: JSON.stringify({
          name: data?.name,
          email: data?.email,
          role: mapRoleToTeamInviteRole(data?.roleId, data?.roleName),
          branchId: data?.branchId && data.branchId !== 'all' ? data.branchId : undefined,
          subEntityId: data?.subEntityId || undefined,
        }),
      });

      let createdStaff: DentalStaff | null = null;
      if (activeVertical === 'dental') {
        try {
          const dentalRes = await apiClient('/api/dental/staff/invite', {
            method: 'POST',
            body: JSON.stringify(data),
          });
          if (dentalRes?.staff) {
            createdStaff = dentalRes.staff;
            await refreshStaff();
          }
        } catch {
          // Non-fatal: real Membership Invite is already created on /api/team/invites
        }
      } else if (activeVertical === 'salon') {
        try {
          const salonRes = await apiClient<{ success?: boolean; staff?: Record<string, unknown> }>('/api/salon/staff', {
            method: 'POST',
            body: JSON.stringify({
              name: data?.name,
              email: data?.email,
              phone: data?.mobile || data?.phone || '',
              role: data?.roleName || mapRoleToTeamInviteRole(data?.roleId, data?.roleName),
              branchId: data?.branchId && data.branchId !== 'all' ? data.branchId : undefined,
              isActive: true,
            }),
          });
          if (salonRes?.staff) {
            const rawStaff = salonRes.staff;
            const resolvedStaffId = String(rawStaff._id || rawStaff.id || teamRes?.invite?.id || `stf_${Date.now()}`);
            createdStaff = {
              id: resolvedStaffId,
              staffId: resolvedStaffId,
              name: String(rawStaff.name || data?.name || ''),
              email: String(rawStaff.email || data?.email || ''),
              mobile: String(rawStaff.phone || data?.mobile || ''),
              roleId: data?.roleId || 'role_super_admin',
              roleName: String(rawStaff.role || data?.roleName || teamRes?.invite?.role || 'Member'),
              branchId: String(rawStaff.branchId || data?.branchId || 'all'),
              branchName: data?.branchName || 'All Branches',
              accountStatus: 'Pending Invitation',
              invitationStatus: 'Pending',
              inviteToken: teamRes?.inviteUrl || '',
              accountAccess: true,
              additionalPrivileges: data?.additionalPrivileges || [],
            };
            await refreshStaff();
          }
        } catch {
          // Non-fatal: Membership Invite is already persisted on /api/team/invites
        }
      }

      if (!createdStaff) {
        createdStaff = {
          id: teamRes?.invite?.id || `stf_${Date.now()}`,
          staffId: `STF-${String(staff.length + 1).padStart(3, '0')}`,
          name: data.name,
          email: data.email,
          mobile: data.mobile || '',
          roleId: data.roleId || 'role_super_admin',
          roleName: data.roleName || teamRes?.invite?.role || 'Member',
          branchId: data.branchId || 'all',
          branchName: data.branchName || 'All Branches',
          accountStatus: 'Pending Invitation',
          invitationStatus: 'Pending',
          inviteToken: teamRes?.inviteUrl || '',
          accountAccess: true,
          additionalPrivileges: data.additionalPrivileges || [],
        };
        setStaff((prev) => {
          const updated = [...prev, createdStaff as DentalStaff];
          persistStaff(updated);
          return updated;
        });
      }

      return { success: true, inviteUrl: teamRes?.inviteUrl, staff: createdStaff };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to invite staff member.' };
    }
  }, [refreshStaff, staff.length, activeVertical, persistStaff]);

  const createStaffCredentials = useCallback(async (data: any) => {
    const mapRoleToTeamRole = (roleId?: string, roleName?: string): string => {
      const id = String(roleId || '').toLowerCase();
      const name = String(roleName || '').toLowerCase();
      if (id === 'role_super_admin' || name.includes('super admin') || name === 'owner') return 'super_admin';
      if (name.includes('event') || name.includes('host') || name.includes('planner')) return 'event_host';
      if (name.includes('sales') || name.includes('rep') || name.includes('broker') || name.includes('advisor')) return 'sales_rep';
      if (id.includes('manager') || name.includes('manager') || name.includes('director')) return 'manager';
      if (id.includes('viewer') || name.includes('viewer') || name.includes('read')) return 'viewer';
      return 'agent';
    };

    try {
      const res = await apiClient<{
        success?: boolean;
        existingAccountLinked?: boolean;
        loginUrl?: string;
        user?: {
          id?: string;
          name?: string;
          email?: string;
          phone?: string;
          role?: string;
          branchId?: string | null;
        };
      }>('/api/team/credentials', {
        method: 'POST',
        body: JSON.stringify({
          name: data?.name,
          email: data?.email,
          phone: data?.mobile || data?.phone || undefined,
          password: data?.password,
          role: mapRoleToTeamRole(data?.roleId, data?.roleName),
          roleId: data?.roleId || undefined,
          roleName: data?.roleName || undefined,
          branchId: data?.branchId && data.branchId !== 'all' ? data.branchId : undefined,
          subEntityId: data?.subEntityId || undefined,
        }),
      });

      await refreshStaff();

      const createdStaff: DentalStaff = {
        id: res?.user?.id || `stf_${Date.now()}`,
        staffId: res?.user?.id || `STF-${String(staff.length + 1).padStart(3, '0')}`,
        name: String(res?.user?.name || data?.name || ''),
        email: String(res?.user?.email || data?.email || ''),
        mobile: String(res?.user?.phone || data?.mobile || ''),
        roleId: data?.roleId || 'role_salon_director',
        roleName: data?.roleName || res?.user?.role || 'Manager',
        branchId: String(res?.user?.branchId || data?.branchId || 'main'),
        branchName: data?.branchName || 'Assigned Branch',
        accountStatus: 'Active',
        invitationStatus: 'Accepted',
        accountAccess: true,
        additionalPrivileges: data?.additionalPrivileges || [],
      };

      return {
        success: true,
        loginUrl: res?.loginUrl,
        existingAccountLinked: Boolean(res?.existingAccountLinked),
        staff: createdStaff,
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to create login credentials.' };
    }
  }, [refreshStaff, staff.length]);

  // Role CRUD Operations (MongoDB-backed across all 4 OS verticals)
  const createRole = useCallback(async (data: Partial<DentalRole>) => {
    try {
      const res = await apiClient('/api/roles', {
        method: 'POST',
        body: JSON.stringify({ ...data, vertical: activeVertical })
      });
      if (res?.role) {
        await refreshRoles();
        return { success: true, role: res.role };
      }
    } catch (err: unknown) {
      const typedErr = err as { status?: number; message?: string };
      if (typeof typedErr?.status === 'number') {
        return { success: false, error: typedErr?.message || 'Failed to create role.' };
      }
    }

    const newRole: DentalRole = {
      id: `role_${Date.now()}`,
      roleId: `role_${data.name?.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now().toString(36)}`,
      name: data.name || 'New Role',
      description: data.description || '',
      roleScope: data.roleScope || 'Organisation',
      branchScope: data.branchScope || 'All Branches',
      assignedCount: 0,
      permissions: data.permissions || {},
      additionalPrivileges: data.additionalPrivileges || [],
      isSystemDefault: false,
      isActive: true
    };
    setRoles((prev) => {
      const updated = [...prev, newRole];
      persistRoles(updated);
      return updated;
    });
    return { success: true, role: newRole };
  }, [refreshRoles, activeVertical, persistRoles]);

  const updateRole = useCallback(async (id: string, data: Partial<DentalRole>) => {
    try {
      const res = await apiClient(`/api/roles/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({ ...data, vertical: activeVertical })
      });
      if (res?.role) {
        await refreshRoles();
        return { success: true, role: res.role };
      }
    } catch (err: unknown) {
      const typedErr = err as { status?: number; message?: string };
      if (typeof typedErr?.status === 'number') {
        return { success: false, error: typedErr?.message || 'Failed to update role.' };
      }
    }

    setRoles((prev) => {
      const updated = prev.map((r) => (r.id === id || r.roleId === id ? { ...r, ...data } : r));
      persistRoles(updated);
      return updated;
    });
    return { success: true };
  }, [refreshRoles, activeVertical, persistRoles]);

  const deleteRole = useCallback(async (id: string) => {
    try {
      await apiClient(`/api/roles/${encodeURIComponent(id)}?vertical=${encodeURIComponent(activeVertical)}`, {
        method: 'DELETE'
      });
      await refreshRoles();
      return { success: true };
    } catch (err: unknown) {
      const typedErr = err as { status?: number; message?: string };
      if (typeof typedErr?.status === 'number') {
        return { success: false, error: typedErr?.message || 'Failed to delete role.' };
      }
    }

    setRoles((prev) => {
      const updated = prev.filter((r) => r.id !== id && r.roleId !== id);
      persistRoles(updated);
      return updated;
    });
    return { success: true };
  }, [refreshRoles, activeVertical, persistRoles]);

  const hasSalonFeature = useCallback(
    (featureKey: string): boolean => {
      if (activeVerticalRef.current !== 'salon') return true;
      if (!capabilities || Object.keys(capabilities).length === 0) return true;
      return capabilities[featureKey] !== false;
    },
    [capabilities]
  );

  // Simulate upgrade or switch plan in dev/sandbox mode
  const simulateUpgrade = useCallback(
    async (newPlan: 'BASIC' | 'PRO' | 'ULTRA' | 'CUSTOM' | 'ENTERPRISE') => {
      if (!IS_NON_PROD) {
        throw new Error('Plan upgrades require verified billing checkout in production.');
      }
      if (activeVerticalRef.current === 'salon') {
        try {
          await apiClient('/api/salon/plan', {
            method: 'PUT',
            body: JSON.stringify({ planTier: newPlan.toLowerCase() }),
          });
          await refreshBranches();
        } catch {
          // Fall back to local demo plan update when unauthenticated
        }
      }
      const demo =
        newPlan === 'BASIC' ? 'BASIC' : newPlan === 'ULTRA' || newPlan === 'CUSTOM' || newPlan === 'ENTERPRISE' ? 'ULTRA' : 'PRO';
      setDemoPlan(demo);
      setIsUpgradeModalOpen(false);
      setUpgradeReason(null);
    },
    [setDemoPlan, refreshBranches]
  );

  const openUpgradeModal = useCallback((reasonText?: string) => {
    setUpgradeReason(typeof reasonText === 'string' && reasonText.trim() ? reasonText.trim() : null);
    setIsUpgradeModalOpen(true);
  }, []);
  const closeUpgradeModal = useCallback(() => {
    setIsUpgradeModalOpen(false);
    setUpgradeReason(null);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPlanUpgradeRequired = (e: Event) => {
      const detail = (e as CustomEvent<{ message?: string }>).detail;
      if (activeVerticalRef.current === 'salon') {
        openUpgradeModal(detail?.message);
      }
    };
    window.addEventListener('tharo:plan-upgrade-required', onPlanUpgradeRequired);
    return () => window.removeEventListener('tharo:plan-upgrade-required', onPlanUpgradeRequired);
  }, [openUpgradeModal]);

  return (
    <BranchContext.Provider
      value={{
        activeVertical,
        setActiveVertical,
        verticalConfig,
        terminology,
        language,
        setLanguage,
        selectedPersona,
        setSelectedPersona,
        authUserProfile,
        branches,
        currentBranch,
        selectedBranchId,
        isMultiBranch,
        isSuperAdmin,
        isPlatformDeveloper,
        canViewAuditLogs,
        canEditAuditLogs,
        canSwitchBranches,
        planTier,
        canonicalPlanTier,
        capabilities,
        salonPersona,
        isExplicitSalonPersona,
        salonStaffId,
        salonStaffName,
        maxWhatsAppNumbers,
        maxAgentSeats,
        maxRosterStaff,
        maxAutomationWorkflows,
        monthlyPipoCredits,
        hasSalonFeature,
        demoPlan,
        setDemoPlan,
        demoSizeByOs,
        activeDemoSize,
        setDemoSizeForOs,
        applyBranchesAndStaffForSize,
        branchLimit,
        canAddBranch,
        isLoadingBranches,
        presenceStatus,
        setPresenceStatus,
        setDoctorDutyStatus,
        switchBranch,
        refreshBranches,
        createBranch,
        updateBranch,
        deleteBranch,
        staff,
        roles,
        refreshStaff,
        refreshRoles,
        createStaff,
        updateStaff,
        deleteStaff,
        inviteStaff,
        createStaffCredentials,
        createRole,
        updateRole,
        deleteRole,
        isUpgradeModalOpen,
        upgradeReason,
        openUpgradeModal,
        closeUpgradeModal,
        simulateUpgrade,
        vastuEnabledByOs,
        toggleVastuModule
      }}
    >
      {children}
    </BranchContext.Provider>
  );
};

export const useBranch = (): BranchContextType => {
  const context = useContext(BranchContext);
  if (!context) {
    throw new Error('useBranch must be used within a BranchProvider');
  }
  return context;
};

/** Safe optional variant for shared components that may render outside BranchProvider */
export const useOptionalBranch = (): BranchContextType | null => {
  return useContext(BranchContext) ?? null;
};
