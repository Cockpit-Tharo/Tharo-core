'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DentalRole } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import {
  CheckCircle2,
  ChevronDown,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

const PERMISSION_ACTIONS = ['View', 'Create', 'Edit', 'Delete', 'Approve', 'Export', 'Manage'] as const;
type PermissionAction = (typeof PERMISSION_ACTIONS)[number];
type ModuleAccessTier = 'off' | 'view' | 'operate' | 'full' | 'custom';
type ModuleGroupKey = 'all' | 'operations' | 'billing' | 'admin';

const MODAL_FIELD_CLASS =
  'w-full px-3 py-2 rounded-xl border border-slate-200/85 dark:border-white/[0.10] bg-white/85 dark:bg-white/[0.06] text-xs font-medium text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-white/25 focus:ring-1 focus:ring-slate-400/40';

const LEGACY_MODULE_ALIASES: Record<string, string[]> = {
  'Client Management (CRM)': ['Patients Management', 'CRM & Lead Pipeline', 'Clients Management'],
  'Appointments & Schedule': ['Appointments & Queue', 'Appointments & Calendar', 'Site Visit Scheduler'],
  'Stylists & Attendance': ['Staff & Attendance', 'Staff Roster & Shifts'],
  'Service Menu & Packages': ['Treatments & Service Catalog', 'Service Catalog & Pricing'],
  'Billing & Invoices': ['Billing & Payments', 'Invoices & GST Ledgers', 'Commission Invoices & GST'],
  'Point of Sale (POS)': ['POS & Pharmacy', 'POS & Retail Checkout'],
  'Retail & Backbar Inventory': ['Inventory & Stock', 'Project & Inventory'],
  'Commissions & Payroll': ['Broker Commissions & Payouts', 'Commission & Payout Ledger'],
  'Loyalty & Gift Cards': ['Loyalty, Coupons & Packages'],
  'Reports & Analytics': ['Financial Reports & P&L'],
  'Branch Management': ['Branches & Multi-Office'],
  'System Configuration': ['System Settings'],
  'Integrations & APIs': ['WhatsApp & Integrations'],
};

function computeStaffInitials(name: string): string {
  if (!name || !name.trim()) return 'SA';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function classifyModuleGroup(moduleName: string): Exclude<ModuleGroupKey, 'all'> {
  const lower = moduleName.toLowerCase();
  if (
    lower.includes('audit') ||
    lower.includes('branch') ||
    lower.includes('system') ||
    lower.includes('integration') ||
    lower.includes('export') ||
    lower.includes('report') ||
    lower.includes('governance')
  ) {
    return 'admin';
  }
  if (
    lower.includes('billing') ||
    lower.includes('invoice') ||
    lower.includes('pos') ||
    lower.includes('point of sale') ||
    lower.includes('inventory') ||
    lower.includes('expense') ||
    lower.includes('payroll') ||
    lower.includes('commission') ||
    lower.includes('finance') ||
    lower.includes('gst') ||
    lower.includes('loyalty') ||
    lower.includes('escrow') ||
    lower.includes('demand')
  ) {
    return 'billing';
  }
  return 'operations';
}

function makeTierPerms(tier: 'off' | 'view' | 'operate' | 'full'): Record<PermissionAction, boolean> {
  if (tier === 'full') {
    return { View: true, Create: true, Edit: true, Delete: true, Approve: true, Export: true, Manage: true };
  }
  if (tier === 'operate') {
    return { View: true, Create: true, Edit: true, Delete: false, Approve: false, Export: true, Manage: false };
  }
  if (tier === 'view') {
    return { View: true, Create: false, Edit: false, Delete: false, Approve: false, Export: false, Manage: false };
  }
  return { View: false, Create: false, Edit: false, Delete: false, Approve: false, Export: false, Manage: false };
}

function detectAccessTier(modPerms?: Record<string, boolean>): ModuleAccessTier {
  if (!modPerms) return 'off';
  const enabled = PERMISSION_ACTIONS.filter((a) => Boolean(modPerms[a]));
  if (enabled.length === 0) return 'off';
  if (enabled.length === PERMISSION_ACTIONS.length) return 'full';
  if (enabled.length === 1 && modPerms.View) return 'view';
  if (
    modPerms.View &&
    modPerms.Create &&
    modPerms.Edit &&
    !modPerms.Delete &&
    !modPerms.Approve &&
    !modPerms.Manage
  ) {
    return 'operate';
  }
  return 'custom';
}

function normalizeRolePermissions(
  rawPermissions: Record<string, Record<string, boolean>> | undefined,
  permissionModules: string[],
  roleId?: string
): Record<string, Record<string, boolean>> {
  const source = rawPermissions || {};
  const result: Record<string, Record<string, boolean>> = {};

  permissionModules.forEach((mod) => {
    const direct = source[mod];
    if (direct && typeof direct === 'object') {
      result[mod] = { ...makeTierPerms('off'), ...direct };
      return;
    }
    const aliases = LEGACY_MODULE_ALIASES[mod] || [];
    const matchedAlias = aliases.find((a) => source[a] && typeof source[a] === 'object');
    if (matchedAlias) {
      result[mod] = { ...makeTierPerms('off'), ...source[matchedAlias] };
      return;
    }
    result[mod] = makeTierPerms('off');
  });

  // Backfill legacy seeded roles that shipped without per-module flags
  const enabledModulesCount = permissionModules.filter((m) =>
    PERMISSION_ACTIONS.some((a) => Boolean(result[m]?.[a]))
  ).length;

  if (enabledModulesCount === 0 && roleId) {
    if (roleId.includes('super_admin') || roleId.includes('managing_director')) {
      permissionModules.forEach((m) => {
        result[m] = makeTierPerms('full');
      });
    } else if (roleId.includes('front_desk') || roleId.includes('reception')) {
      permissionModules.forEach((m) => {
        const g = classifyModuleGroup(m);
        if (g === 'operations' || m.toLowerCase().includes('pos') || m.toLowerCase().includes('billing') || m.toLowerCase().includes('loyalty')) {
          result[m] = m.toLowerCase().includes('service') ? makeTierPerms('view') : makeTierPerms('operate');
        }
      });
    } else if (roleId.includes('manager') || roleId.includes('director')) {
      permissionModules.forEach((m) => {
        if (classifyModuleGroup(m) !== 'admin') {
          result[m] = makeTierPerms('operate');
        }
      });
    } else if (roleId.includes('stylist') || roleId.includes('dentist') || roleId.includes('advisor')) {
      permissionModules.forEach((m) => {
        if (classifyModuleGroup(m) === 'operations') {
          result[m] = { ...makeTierPerms('view'), Edit: true };
        }
      });
    }
  }

  return result;
}

export function SectionRolesPermissions() {
  const {
    staff,
    roles,
    branches,
    activeVertical,
    updateStaff,
    deleteStaff,
    inviteStaff,
    createStaffCredentials,
    createRole,
    updateRole,
    deleteRole,
    verticalConfig,
    terminology,
  } = useBranch();

  const isSalonOs = activeVertical === 'salon';

  const [subView, setSubView] = useState<'staff' | 'roles'>('staff');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [isInviteStaffModalOpen, setIsInviteStaffModalOpen] = useState(false);
  const [isRoleEditorOpen, setIsRoleEditorOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState<DentalRole | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [teamConfirm, setTeamConfirm] = useState<{
    kind: 'staff' | 'role';
    id: string;
    name: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [isConfirmBusy, setIsConfirmBusy] = useState(false);

  // Invite / Direct Credentials State
  const [provisionMode, setProvisionMode] = useState<'credentials' | 'invite'>(
    isSalonOs ? 'credentials' : 'invite'
  );
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteMobile, setInviteMobile] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [showInvitePassword, setShowInvitePassword] = useState(false);
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [inviteRoleId, setInviteRoleId] = useState('role_super_admin');
  const [inviteBranchId, setInviteBranchId] = useState('all');
  const [generatedInviteLink, setGeneratedInviteLink] = useState<string | null>(null);
  const [generatedCredentials, setGeneratedCredentials] = useState<{
    name: string;
    email: string;
    password: string;
    roleName: string;
    branchName: string;
    loginUrl: string;
    existingAccountLinked: boolean;
    mobile?: string;
  } | null>(null);

  // Salon Per-Branch Login Quota State (2/branch on Basic & Pro, 3/branch on Ultra & Custom)
  const [branchLoginQuota, setBranchLoginQuota] = useState<{
    planLabel: string;
    maxBranchLoginsPerBranch: number;
    byBranch: Record<string, { active: number; pending: number; used: number; limit: number }>;
  } | null>(null);

  const loadBranchLoginQuota = useCallback(async () => {
    if (!isSalonOs) return;
    try {
      const res = await apiClient<{
        success?: boolean;
        planLabel?: string;
        maxBranchLoginsPerBranch?: number;
        byBranch?: Record<string, { active: number; pending: number; used: number; limit: number }>;
      }>('/api/team/branch-login-quota');
      if (res?.success) {
        setBranchLoginQuota({
          planLabel: res.planLabel || 'Current Plan',
          maxBranchLoginsPerBranch: res.maxBranchLoginsPerBranch || 2,
          byBranch: res.byBranch || {},
        });
      }
    } catch {
      // Non-blocking UI helper
    }
  }, [isSalonOs]);

  useEffect(() => {
    void loadBranchLoginQuota();
  }, [loadBranchLoginQuota]);

  const generateStrongTempPassword = () => {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghjkmnpqrstuvwxyz';
    const digits = '23456789';
    const syms = '@#$!';
    const pick = (pool: string) => pool[Math.floor(Math.random() * pool.length)];
    const raw = `Tharo${pick(syms)}${pick(digits)}${pick(digits)}${pick(upper)}${pick(lower)}${pick(digits)}${pick(syms)}`;
    setInvitePassword(raw);
    setShowInvitePassword(true);
  };

  // Role Editor State
  const [editorRoleName, setEditorRoleName] = useState('');
  const [editorRoleDesc, setEditorRoleDesc] = useState('');
  const [editorRoleScope, setEditorRoleScope] = useState<'Organisation' | 'Branch' | 'Custom'>('Branch');
  const [editorBranchScope, setEditorBranchScope] = useState('Assigned Branch');
  const [editorPermissions, setEditorPermissions] = useState<Record<string, Record<string, boolean>>>({});
  const [editorPrivileges, setEditorPrivileges] = useState<string[]>([]);
  const [moduleGroupFilter, setModuleGroupFilter] = useState<ModuleGroupKey>('all');
  const [moduleSearch, setModuleSearch] = useState('');
  const [showEnabledOnly, setShowEnabledOnly] = useState(false);
  const [expandedCustomModule, setExpandedCustomModule] = useState<string | null>(null);
  const [isSavingRole, setIsSavingRole] = useState(false);

  const permissionModules = useMemo(
    () =>
      verticalConfig.permissionModules.includes('Audit & System Logs')
        ? verticalConfig.permissionModules
        : [...verticalConfig.permissionModules, 'Audit & System Logs'],
    [verticalConfig.permissionModules]
  );

  // Vertical-aware core privileges (concise, high-signal switches)
  const specialPrivilegesList = useMemo(() => {
    const customerPlural = terminology.customerLabelPlural || 'Clients';
    const orgLabel = terminology.orgLabel || 'Branch';
    return [
      { id: 'View All Branches', label: 'View All Branches' },
      { id: 'Manage Branch Access', label: 'Create & Manage Branches' },
      { id: 'Invite Staff', label: `Invite ${terminology.staffLabelPlural || 'Staff'} & Assign Roles` },
      { id: 'Approve Discounts', label: 'Approve Bill & Package Discounts' },
      { id: 'Approve Refunds', label: 'Approve Refunds & Voids' },
      { id: 'Access Financial Reports', label: 'Access GST & P&L Financial Reports' },
      { id: `Export ${customerPlural} Data`, label: `Export ${customerPlural} Directory` },
      { id: `Manage ${orgLabel} Settings`, label: `Manage ${orgLabel} System Settings` },
      { id: 'View Audit & Logs', label: 'View Audit & Activity Logs' },
      { id: 'Edit Audit & Logs', label: 'Manage & Export Audit Logs' },
    ];
  }, [terminology]);

  const showToastBanner = (text: string, type: 'success' | 'error' = 'success') => {
    setFeedbackBanner({ type, text });
    window.setTimeout(() => setFeedbackBanner(null), 3800);
  };

  const applyRolePreset = (
    preset: 'admin' | 'manager' | 'front_desk' | 'specialist' | 'finance' | 'readonly'
  ) => {
    const nextPerms: Record<string, Record<string, boolean>> = {};
    let nextPrivs: string[] = [];

    permissionModules.forEach((mod) => {
      const group = classifyModuleGroup(mod);
      const lower = mod.toLowerCase();
      if (preset === 'admin') {
        nextPerms[mod] = makeTierPerms('full');
      } else if (preset === 'manager') {
        nextPerms[mod] = group === 'admin' ? makeTierPerms(lower.includes('report') ? 'operate' : 'off') : makeTierPerms('operate');
      } else if (preset === 'front_desk') {
        const isFrontDeskBilling = lower.includes('pos') || lower.includes('billing') || lower.includes('invoice') || lower.includes('loyalty');
        nextPerms[mod] = group === 'operations' || isFrontDeskBilling ? makeTierPerms('operate') : makeTierPerms('off');
      } else if (preset === 'specialist') {
        nextPerms[mod] = group === 'operations' ? { ...makeTierPerms('view'), Edit: true } : makeTierPerms('off');
      } else if (preset === 'finance') {
        const isFinance = group === 'billing' || lower.includes('report') || lower.includes('export');
        nextPerms[mod] = isFinance ? makeTierPerms('operate') : makeTierPerms('off');
      } else {
        nextPerms[mod] = makeTierPerms('view');
      }
    });

    if (preset === 'admin') {
      nextPrivs = specialPrivilegesList.map((p) => p.id);
    } else if (preset === 'manager') {
      nextPrivs = ['Approve Discounts', 'Access Financial Reports', 'Invite Staff'];
    } else if (preset === 'finance') {
      nextPrivs = ['Approve Refunds', 'Access Financial Reports'];
    }

    setEditorPermissions(nextPerms);
    setEditorPrivileges(nextPrivs);
    setExpandedCustomModule(null);
  };

  const handleOpenRoleEditor = (role?: DentalRole, duplicateFrom?: DentalRole) => {
    setEditorError(null);
    setModuleGroupFilter('all');
    setModuleSearch('');
    setShowEnabledOnly(false);
    setExpandedCustomModule(null);

    if (role) {
      setSelectedRole(role);
      setEditorRoleName(role.name);
      setEditorRoleDesc(role.description || '');
      setEditorRoleScope(role.roleScope || 'Branch');
      setEditorBranchScope(role.branchScope || 'Assigned Branch');
      setEditorPermissions(
        normalizeRolePermissions(role.permissions, permissionModules, role.roleId || role.id)
      );
      setEditorPrivileges(role.additionalPrivileges || []);
    } else if (duplicateFrom) {
      setSelectedRole(null);
      setEditorRoleName(`${duplicateFrom.name} Copy`);
      setEditorRoleDesc(duplicateFrom.description || '');
      setEditorRoleScope(duplicateFrom.roleScope || 'Branch');
      setEditorBranchScope(duplicateFrom.branchScope || 'Assigned Branch');
      setEditorPermissions(
        normalizeRolePermissions(
          duplicateFrom.permissions,
          permissionModules,
          duplicateFrom.roleId || duplicateFrom.id
        )
      );
      setEditorPrivileges(duplicateFrom.additionalPrivileges || []);
    } else {
      setSelectedRole(null);
      setEditorRoleName('');
      setEditorRoleDesc('');
      setEditorRoleScope('Branch');
      setEditorBranchScope('Assigned Branch');
      const initial: Record<string, Record<string, boolean>> = {};
      permissionModules.forEach((m, idx) => {
        initial[m] = idx < 3 ? makeTierPerms('operate') : makeTierPerms('off');
      });
      setEditorPermissions(initial);
      setEditorPrivileges([]);
    }
    setIsRoleEditorOpen(true);
  };

  const handleSetModuleTier = (moduleName: string, tier: 'off' | 'view' | 'operate' | 'full') => {
    setEditorPermissions((prev) => ({
      ...prev,
      [moduleName]: makeTierPerms(tier),
    }));
  };

  const handleToggleModuleSwitch = (moduleName: string, enabled: boolean) => {
    handleSetModuleTier(moduleName, enabled ? 'operate' : 'off');
  };

  const handleToggleSingleAction = (moduleName: string, action: PermissionAction) => {
    setEditorPermissions((prev) => {
      const current = prev[moduleName] || makeTierPerms('off');
      const nextVal = !current[action];
      const nextMod: Record<string, boolean> = { ...current, [action]: nextVal };
      if (nextVal && action !== 'View') {
        nextMod.View = true;
      }
      if (!nextVal && action === 'View') {
        PERMISSION_ACTIONS.forEach((a) => {
          nextMod[a] = false;
        });
      }
      return { ...prev, [moduleName]: nextMod };
    });
  };

  const handleTogglePrivilege = (privId: string) => {
    setEditorPrivileges((prev) =>
      prev.includes(privId) ? prev.filter((p) => p !== privId) : [...prev, privId]
    );
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditorError(null);
    if (!editorRoleName.trim()) {
      setEditorError('Role title is required.');
      return;
    }

    setIsSavingRole(true);
    try {
      if (selectedRole) {
        const res = await updateRole(selectedRole.roleId || selectedRole.id, {
          name: editorRoleName.trim(),
          description: editorRoleDesc.trim(),
          roleScope: editorRoleScope,
          branchScope: editorBranchScope,
          permissions: editorPermissions,
          additionalPrivileges: editorPrivileges,
        });
        if (!res.success && res.error) {
          setEditorError(res.error);
          return;
        }
        showToastBanner(`Updated role "${editorRoleName.trim()}"`);
      } else {
        const res = await createRole({
          name: editorRoleName.trim(),
          description: editorRoleDesc.trim(),
          roleScope: editorRoleScope,
          branchScope: editorBranchScope,
          permissions: editorPermissions,
          additionalPrivileges: editorPrivileges,
        });
        if (!res.success && res.error) {
          setEditorError(res.error);
          return;
        }
        showToastBanner(`Created role "${editorRoleName.trim()}"`);
      }
      setIsRoleEditorOpen(false);
    } finally {
      setIsSavingRole(false);
    }
  };

  const isSelectedRoleOwner = useMemo(() => {
    const matched = roles.find((r) => (r.roleId || r.id) === inviteRoleId);
    const id = String(inviteRoleId || '').toLowerCase();
    const name = String(matched?.name || '').toLowerCase();
    return id === 'role_super_admin' || name.includes('super admin') || name === 'owner';
  }, [roles, inviteRoleId]);

  const selectedBranchQuotaStatus = useMemo(() => {
    if (!isSalonOs || isSelectedRoleOwner || !inviteBranchId || inviteBranchId === 'all') return null;
    const limit = branchLoginQuota?.maxBranchLoginsPerBranch ?? 2;
    const entry = branchLoginQuota?.byBranch?.[inviteBranchId];
    const used = entry?.used ?? 0;
    return { used, limit, isFull: used >= limit };
  }, [isSalonOs, isSelectedRoleOwner, inviteBranchId, branchLoginQuota]);

  const handleSendInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isProvisioning) return;
    setInviteError(null);
    if (!inviteName.trim() || !inviteEmail.trim()) {
      setInviteError('Full name and email address are required.');
      return;
    }

    const matchedRole = roles.find((r) => r.roleId === inviteRoleId || r.id === inviteRoleId);
    const matchedBranch = branches.find((b) => (b.id || b.branchId) === inviteBranchId);

    if (isSalonOs && !isSelectedRoleOwner && (!inviteBranchId || inviteBranchId === 'all')) {
      setInviteError('Please choose a specific salon branch for Manager or Front Desk credentials.');
      return;
    }

    if (provisionMode === 'credentials') {
      if (invitePassword.length < 8) {
        setInviteError('Temporary password must be at least 8 characters (or click Generate).');
        return;
      }
      setIsProvisioning(true);
      try {
        const res = await createStaffCredentials({
          name: inviteName.trim(),
          email: inviteEmail.trim(),
          mobile: inviteMobile.trim(),
          password: invitePassword,
          roleId: inviteRoleId,
          roleName: matchedRole?.name || 'Branch Manager',
          branchId: inviteBranchId,
          branchName: matchedBranch?.name || (isSelectedRoleOwner ? 'All Branches' : 'Main Branch'),
          additionalPrivileges: matchedRole?.additionalPrivileges || [],
        });
        if (res.success) {
          setGeneratedCredentials({
            name: inviteName.trim(),
            email: inviteEmail.trim().toLowerCase(),
            password: invitePassword,
            roleName: matchedRole?.name || 'Branch Manager',
            branchName: matchedBranch?.name || (isSelectedRoleOwner ? 'All Branches' : 'Main Branch'),
            loginUrl: res.loginUrl || `${window.location.origin}/login`,
            existingAccountLinked: Boolean(res.existingAccountLinked),
            mobile: inviteMobile.trim(),
          });
          showToastBanner(`Login credentials ready for ${inviteName.trim()}`);
          setInviteName('');
          setInviteEmail('');
          setInviteMobile('');
          setInvitePassword('');
          void loadBranchLoginQuota();
        } else {
          setInviteError(res.error || 'Could not create login credentials.');
        }
      } finally {
        setIsProvisioning(false);
      }
      return;
    }

    setIsProvisioning(true);
    try {
      const res = await inviteStaff({
        name: inviteName.trim(),
        email: inviteEmail.trim(),
        mobile: inviteMobile.trim(),
        roleId: inviteRoleId,
        roleName: matchedRole?.name || 'Super Admin',
        branchId: inviteBranchId,
        branchName: matchedBranch?.name || 'All Branches',
        additionalPrivileges: matchedRole?.additionalPrivileges || [],
      });

      if (res.success) {
        if (res.inviteUrl) {
          setGeneratedInviteLink(res.inviteUrl);
          showToastBanner(`Invitation link generated for ${inviteName.trim()}`);
        } else {
          setIsInviteStaffModalOpen(false);
          showToastBanner(`Invitation sent to ${inviteName.trim()}`);
        }
        setInviteName('');
        setInviteEmail('');
        setInviteMobile('');
        void loadBranchLoginQuota();
      } else {
        setInviteError(res.error || 'Could not generate staff invitation.');
      }
    } finally {
      setIsProvisioning(false);
    }
  };

  const filteredStaff = useMemo(() => {
    return staff.filter((s) => {
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.staffId && s.staffId.toLowerCase().includes(q));
      const matchStatus = statusFilter === 'ALL' || s.accountStatus === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [staff, searchQuery, statusFilter]);

  const filteredEditorModules = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    return permissionModules.filter((mod) => {
      if (moduleGroupFilter !== 'all' && classifyModuleGroup(mod) !== moduleGroupFilter) return false;
      if (q && !mod.toLowerCase().includes(q)) return false;
      if (showEnabledOnly && detectAccessTier(editorPermissions[mod]) === 'off') return false;
      return true;
    });
  }, [permissionModules, moduleGroupFilter, moduleSearch, showEnabledOnly, editorPermissions]);

  const enabledModulesTotal = useMemo(
    () => permissionModules.filter((m) => detectAccessTier(editorPermissions[m]) !== 'off').length,
    [permissionModules, editorPermissions]
  );

  return (
    <div className="space-y-4">
      {feedbackBanner && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25'
              : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25'
          }`}
        >
          <span>{feedbackBanner.text}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="p-0.5 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Clean Authority & Sub-view Switcher */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                {terminology.orgLabel} Staff &amp; Role Access Control
              </h4>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Invite team members, assign roles, and govern module access across {permissionModules.length} {terminology.orgLabel.toLowerCase()} modules
            </p>
          </div>
          <SalonSegmentedControl
            layoutId="settings-rbac-subview"
            ariaLabel="Roles and staff sections"
            equalWidth={false}
            value={subView}
            onChange={(val) => {
              setSubView(val as 'staff' | 'roles');
              if (val !== 'roles') setIsRoleEditorOpen(false);
            }}
            options={[
              { value: 'staff', label: `Staff (${staff.length})` },
              { value: 'roles', label: `Roles (${roles.length})` },
            ]}
          />
        </div>
      </div>

      {/* ── SUBVIEW 1: STAFF DIRECTORY ── */}
      {subView === 'staff' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search staff by name, email, or ID"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-9 pl-8 pr-3 rounded-xl bg-white dark:bg-[#14161c] border border-slate-200/85 dark:border-white/[0.1] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
              />
            </div>

            <div className="flex items-center gap-2">
              <SalonSelect
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter staff by status"
                className="h-9 px-3 rounded-xl bg-white dark:bg-[#14161c] border border-slate-200/85 dark:border-white/[0.1] text-xs font-semibold text-slate-800 dark:text-zinc-200 cursor-pointer"
              >
                <option value="ALL">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Pending Invitation">Pending</option>
                <option value="Suspended">Suspended</option>
                <option value="Deactivated">Deactivated</option>
              </SalonSelect>

              <button
                type="button"
                onClick={() => {
                  setGeneratedInviteLink(null);
                  setGeneratedCredentials(null);
                  setInviteError(null);
                  setInvitePassword('');
                  setShowInvitePassword(false);
                  setProvisionMode(isSalonOs ? 'credentials' : 'invite');
                  if (isSalonOs) {
                    const managerRole = roles.find((r) =>
                      /manager|director|front\s*desk|reception/i.test(String(r.name || r.roleId || ''))
                    );
                    if (managerRole) {
                      setInviteRoleId(managerRole.roleId || managerRole.id);
                    }
                    const firstBranch = branches[0];
                    if (firstBranch) {
                      setInviteBranchId(firstBranch.id || firstBranch.branchId || 'main');
                    }
                  }
                  void loadBranchLoginQuota();
                  setIsInviteStaffModalOpen(true);
                }}
                className="h-9 px-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{isSalonOs ? 'Add Login Access' : 'Invite Staff'}</span>
              </button>
            </div>
          </div>

          {isSalonOs && (
            <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11.5px]">
              <div className="text-slate-600 dark:text-zinc-300 leading-relaxed">
                <span className="font-semibold text-slate-900 dark:text-white">
                  1 Chain Super Admin + up to {branchLoginQuota?.maxBranchLoginsPerBranch ?? 2} optional logins per salon branch
                </span>{' '}
                (e.g. Branch Manager &amp; Front Desk). Stylists stay roster-only without needing portal logins.
              </div>
              {branches.length > 0 && branchLoginQuota && (
                <div className="flex flex-wrap items-center gap-1.5 shrink-0 tabular-nums">
                  {branches.slice(0, 4).map((b) => {
                    const bid = b.id || b.branchId || 'main';
                    const used = branchLoginQuota.byBranch?.[bid]?.used ?? 0;
                    const limit = branchLoginQuota.maxBranchLoginsPerBranch;
                    return (
                      <span
                        key={bid}
                        className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold border ${
                          used >= limit
                            ? 'bg-amber-50 text-amber-800 border-amber-300/70 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-500/30'
                            : 'bg-white text-slate-700 border-slate-200/80 dark:bg-white/[0.06] dark:text-zinc-200 dark:border-white/[0.1]'
                        }`}
                      >
                        {b.name}: {used}/{limit}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            {filteredStaff.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-zinc-400 rounded-2xl border border-dashed border-slate-300 dark:border-white/15">
                <Users className="w-6 h-6 mx-auto mb-1.5 opacity-40" />
                No team members match the selected filters.
              </div>
            ) : (
              filteredStaff.map((member) => (
                <div
                  key={member.id || member.staffId}
                  className="p-3.5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs flex items-center justify-center shrink-0">
                      {computeStaffInitials(member.name)}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white break-words">
                          {member.name}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                            member.accountStatus === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : member.accountStatus === 'Pending Invitation'
                              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {member.accountStatus}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                        <span className="font-semibold text-[#0f766e] dark:text-teal-400">{member.roleName}</span>
                        <span>·</span>
                        <span>{member.email}</span>
                        {member.mobile && (
                          <>
                            <span>·</span>
                            <span>{member.mobile}</span>
                          </>
                        )}
                        <span>·</span>
                        <span>{member.branchName}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                    {member.accountStatus === 'Active' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateStaff(member.staffId || member.id, { accountStatus: 'Suspended' });
                          showToastBanner(`Access suspended for ${member.name}`);
                        }}
                        className="px-2.5 py-1 rounded-lg text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300 text-[11px] font-semibold hover:bg-amber-100 transition cursor-pointer"
                      >
                        Suspend
                      </button>
                    ) : member.accountStatus === 'Suspended' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateStaff(member.staffId || member.id, { accountStatus: 'Active' });
                          showToastBanner(`Access reactivated for ${member.name}`);
                        }}
                        className="px-2.5 py-1 rounded-lg text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300 text-[11px] font-semibold hover:bg-emerald-100 transition cursor-pointer"
                      >
                        Reactivate
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={(e) =>
                        setTeamConfirm({
                          kind: 'staff',
                          id: member.staffId || member.id,
                          name: member.name,
                          anchorEl: e.currentTarget,
                        })
                      }
                      aria-label={`Remove ${member.name}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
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

      {/* ── SUBVIEW 2: ROLES & PERMISSIONS ── */}
      {subView === 'roles' && !isRoleEditorOpen && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h5 className="font-semibold text-xs text-slate-900 dark:text-white">
                Configured Roles ({roles.length})
              </h5>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Select any role to adjust module access with one toggle per module, or start from a preset
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleOpenRoleEditor()}
              className="h-8 px-3 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Role</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {roles.map((r) => {
              const normalized = normalizeRolePermissions(
                r.permissions,
                permissionModules,
                r.roleId || r.id
              );
              const enabledMods = permissionModules.filter(
                (m) => detectAccessTier(normalized[m]) !== 'off'
              );
              return (
                <div
                  key={r.roleId || r.id}
                  className="p-4 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center flex-wrap gap-1.5">
                          <span className="font-semibold text-sm text-slate-900 dark:text-white break-words">
                            {r.name}
                          </span>
                          {r.isSystemDefault && (
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.08] text-slate-600 dark:text-zinc-300">
                              Default
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">
                          {r.description || 'Custom access profile'}
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold text-[#0f766e] dark:text-teal-400 tabular-nums shrink-0">
                        {enabledMods.length}/{permissionModules.length} modules
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <span className="text-[10.5px] px-2 py-0.5 rounded-md bg-slate-100/90 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300 font-medium">
                        {r.roleScope === 'Organisation' ? 'Organisation-Wide' : 'Branch-Specific'}
                      </span>
                      <span className="text-[10.5px] px-2 py-0.5 rounded-md bg-slate-100/90 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300 font-medium">
                        {r.branchScope || 'All Branches'}
                      </span>
                      {(r.additionalPrivileges?.length || 0) > 0 && (
                        <span className="text-[10.5px] px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-medium tabular-nums">
                          {r.additionalPrivileges.length} authority privileges
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 dark:border-white/[0.07] flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => handleOpenRoleEditor(r)}
                      className="inline-flex items-center gap-1.5 text-[#0f766e] dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Manage Permissions</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenRoleEditor(undefined, r)}
                        title="Duplicate Role"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {!r.isSystemDefault && (
                        <button
                          type="button"
                          onClick={(e) =>
                            setTeamConfirm({
                              kind: 'role',
                              id: r.roleId || r.id,
                              name: r.name,
                              anchorEl: e.currentTarget,
                            })
                          }
                          title="Delete Role"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── CLEAN IN-SHEET ROLE EDITOR ── */}
      {subView === 'roles' && isRoleEditorOpen && (
        <form onSubmit={handleSaveRole} className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setIsRoleEditorOpen(false)}
              className="text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>← All Roles</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsRoleEditorOpen(false)}
                className="h-8 px-3 rounded-xl text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingRole}
                className="h-8 px-4 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
              >
                {isSavingRole ? 'Saving' : 'Save Role'}
              </button>
            </div>
          </div>

          {editorError && (
            <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium">
              {editorError}
            </div>
          )}

          {/* Role Metadata */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Role Title *
                </label>
                <input
                  type="text"
                  required
                  value={editorRoleName}
                  onChange={(e) => setEditorRoleName(e.target.value)}
                  placeholder="Front Desk Receptionist"
                  className={MODAL_FIELD_CLASS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={editorRoleDesc}
                  onChange={(e) => setEditorRoleDesc(e.target.value)}
                  placeholder="Scope of daily responsibilities"
                  className={MODAL_FIELD_CLASS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Role Scope
                </label>
                <SalonSelect
                  value={editorRoleScope}
                  onValueChange={(v) => setEditorRoleScope(v as 'Organisation' | 'Branch' | 'Custom')}
                  className={`${MODAL_FIELD_CLASS} cursor-pointer`}
                >
                  <option value="Organisation">Organisation-Wide</option>
                  <option value="Branch">Branch-Specific</option>
                  <option value="Custom">Custom Scope</option>
                </SalonSelect>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Branch Access
                </label>
                <SalonSelect
                  value={editorBranchScope}
                  onValueChange={setEditorBranchScope}
                  className={`${MODAL_FIELD_CLASS} cursor-pointer`}
                >
                  <option value="All Branches">All Branches</option>
                  <option value="Assigned Branch">Assigned Branch Only</option>
                </SalonSelect>
              </div>
            </div>

            {/* 1-Click Presets Bar */}
            <div className="pt-3 border-t border-slate-100 dark:border-white/[0.07] flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 mr-1 inline-flex items-center gap-1">
                <Sliders className="w-3 h-3" />
                Quick Presets:
              </span>
              {[
                { key: 'admin' as const, label: 'Full Admin' },
                { key: 'manager' as const, label: 'Manager' },
                { key: 'front_desk' as const, label: 'Front Desk' },
                { key: 'specialist' as const, label: terminology.staffLabel || 'Specialist' },
                { key: 'finance' as const, label: 'Finance & Stock' },
                { key: 'readonly' as const, label: 'View Only' },
              ].map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => applyRolePreset(preset.key)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.07] dark:hover:bg-white/[0.12] text-slate-700 dark:text-zinc-200 text-[11px] font-medium transition cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Grouped Module Permissions List */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h5 className="font-semibold text-xs text-slate-900 dark:text-white">
                  Module Access ({enabledModulesTotal} of {permissionModules.length} enabled)
                </h5>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Switch a module on, choose View / Operate / Full, or open Custom for individual actions
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div
                  onClick={() => setShowEnabledOnly(!showEnabledOnly)}
                  className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-zinc-300 cursor-pointer select-none"
                >
                  <span>Enabled only</span>
                  <TahoeSwitch
                    checked={showEnabledOnly}
                    onChange={setShowEnabledOnly}
                    label="Show enabled modules only"
                    size="mini"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <SalonSegmentedControl
                layoutId="role-editor-module-group"
                ariaLabel="Filter modules by area"
                equalWidth={false}
                value={moduleGroupFilter}
                onChange={(v) => setModuleGroupFilter(v as ModuleGroupKey)}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'operations', label: 'Operations' },
                  { value: 'billing', label: 'Billing & Stock' },
                  { value: 'admin', label: 'Admin' },
                ]}
              />

              <div className="relative sm:w-52">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={moduleSearch}
                  onChange={(e) => setModuleSearch(e.target.value)}
                  placeholder="Filter modules"
                  className="w-full h-8 pl-8 pr-3 rounded-xl bg-slate-50 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/[0.1] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-white/[0.07] border border-slate-200/75 dark:border-white/[0.08] rounded-xl overflow-hidden">
              {filteredEditorModules.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  No modules match this filter.
                </div>
              ) : (
                filteredEditorModules.map((modName) => {
                  const modPerms = editorPermissions[modName] || makeTierPerms('off');
                  const tier = detectAccessTier(modPerms);
                  const isOn = tier !== 'off';
                  const isCustomExpanded = expandedCustomModule === modName;
                  const enabledActionCount = PERMISSION_ACTIONS.filter((a) => Boolean(modPerms[a])).length;

                  return (
                    <div key={modName} className="bg-white dark:bg-transparent">
                      <div className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div
                          onClick={() => handleToggleModuleSwitch(modName, !isOn)}
                          className="flex items-center gap-3 min-w-0 cursor-pointer select-none"
                        >
                          <TahoeSwitch
                            checked={isOn}
                            onChange={(next) => handleToggleModuleSwitch(modName, next)}
                            label={`Toggle ${modName} access`}
                            size="mini"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-white break-words">
                              {modName}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                              {tier === 'off'
                                ? 'No access'
                                : tier === 'view'
                                ? 'View only'
                                : tier === 'operate'
                                ? 'View, Create, Edit'
                                : tier === 'full'
                                ? 'Full access (all actions)'
                                : `Custom · ${enabledActionCount} actions`}
                            </div>
                          </div>
                        </div>

                        {isOn && (
                          <div className="flex items-center gap-1.5 shrink-0 pl-11 sm:pl-0">
                            <div className="inline-flex items-center p-[2px] rounded-lg bg-slate-100 dark:bg-white/[0.07] border border-slate-200/70 dark:border-white/10">
                              {(
                                [
                                  { id: 'view', label: 'View' },
                                  { id: 'operate', label: 'Operate' },
                                  { id: 'full', label: 'Full' },
                                ] as const
                              ).map((opt) => {
                                const active = tier === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => handleSetModuleTier(modName, opt.id)}
                                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                                      active
                                        ? 'bg-white dark:bg-white/20 text-[#0f766e] dark:text-white shadow-2xs'
                                        : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCustomModule((prev) => (prev === modName ? null : modName))
                              }
                              className={`px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-0.5 transition cursor-pointer ${
                                isCustomExpanded || tier === 'custom'
                                  ? 'bg-slate-200/80 dark:bg-white/[0.12] text-slate-900 dark:text-white'
                                  : 'text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/[0.07]'
                              }`}
                            >
                              <span>Custom</span>
                              <ChevronDown
                                className={`w-3 h-3 transition-transform ${
                                  isCustomExpanded ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                          </div>
                        )}
                      </div>

                      {isOn && isCustomExpanded && (
                        <div className="px-3.5 pb-3 pt-1.5 bg-slate-50/70 dark:bg-white/[0.02] border-t border-slate-100 dark:border-white/[0.05] flex flex-wrap gap-3 pl-14">
                          {PERMISSION_ACTIONS.map((act) => (
                            <label
                              key={act}
                              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-zinc-300 cursor-pointer select-none"
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(modPerms[act])}
                                onChange={() => handleToggleSingleAction(modName, act)}
                                className="rounded border-slate-300 text-[#0f766e] accent-[#0f766e] cursor-pointer"
                              />
                              <span>{act}</span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Special Authority Switches */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3">
            <div>
              <h5 className="font-semibold text-xs text-slate-900 dark:text-white">
                Special Authority Switches ({editorPrivileges.length} active)
              </h5>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                High-privilege approvals and cross-branch governance controls
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {specialPrivilegesList.map((priv) => {
                const isEnabled = editorPrivileges.includes(priv.id);
                return (
                  <div
                    key={priv.id}
                    onClick={() => handleTogglePrivilege(priv.id)}
                    className="px-3 py-2 rounded-xl bg-slate-50/80 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] flex items-center justify-between gap-2.5 cursor-pointer select-none"
                  >
                    <span className="text-xs font-medium text-slate-800 dark:text-zinc-200">
                      {priv.label}
                    </span>
                    <TahoeSwitch
                      checked={isEnabled}
                      onChange={() => handleTogglePrivilege(priv.id)}
                      label={priv.label}
                      size="mini"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </form>
      )}

      {/* ── MODAL: INVITE / CREATE CREDENTIALS ── */}
      {isInviteStaffModalOpen && (
        <div className="fixed inset-0 z-70 flex items-center justify-center p-3 bg-black/[0.16] dark:bg-black/[0.32]">
          <div className="w-full max-w-lg bg-white dark:bg-[#14161c] rounded-3xl border border-slate-200 dark:border-white/15 shadow-2xl p-5 space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/10">
              <div className="flex items-center gap-2">
                {provisionMode === 'credentials' ? (
                  <KeyRound className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />
                ) : (
                  <UserPlus className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />
                )}
                <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                  {provisionMode === 'credentials' ? 'Create Login Credentials' : 'Invite Team Member'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setIsInviteStaffModalOpen(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {generatedCredentials ? (
              <div className="space-y-3 py-1">
                <div className="p-3.5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-300/80 dark:border-emerald-700/60 text-xs space-y-2.5">
                  <div className="font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>
                      {generatedCredentials.existingAccountLinked
                        ? 'Existing Tharo Account Linked'
                        : 'Login Credentials Created'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-300 leading-relaxed">
                    {generatedCredentials.existingAccountLinked
                      ? 'This email already has a Tharo account. Their workspace access is active immediately using their existing password.'
                      : 'Copy and share these credentials now. For security, the temporary password is not stored in plain text and cannot be viewed again after closing.'}
                  </p>
                  <div className="p-3 rounded-xl bg-white dark:bg-black/30 border border-slate-200/80 dark:border-white/10 space-y-1.5 text-[11.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-zinc-400">Login URL</span>
                      <span className="font-mono font-medium text-slate-900 dark:text-zinc-100 break-all text-right">
                        {generatedCredentials.loginUrl}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-zinc-400">Email</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100">
                        {generatedCredentials.email}
                      </span>
                    </div>
                    {!generatedCredentials.existingAccountLinked && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-zinc-400">Password</span>
                        <span className="font-mono font-bold text-[#0f766e] dark:text-teal-300">
                          {generatedCredentials.password}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-white/10">
                      <span className="text-slate-500 dark:text-zinc-400">Role &amp; Branch</span>
                      <span className="font-medium text-slate-800 dark:text-zinc-200">
                        {generatedCredentials.roleName} · {generatedCredentials.branchName}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const text = generatedCredentials.existingAccountLinked
                        ? `Hi ${generatedCredentials.name}, your access to ${generatedCredentials.branchName} (${generatedCredentials.roleName}) is now active.\nLogin: ${generatedCredentials.loginUrl}\nEmail: ${generatedCredentials.email}\nUse your existing Tharo password.`
                        : `Hi ${generatedCredentials.name}, here are your login credentials for ${generatedCredentials.branchName} (${generatedCredentials.roleName}):\nLogin: ${generatedCredentials.loginUrl}\nEmail: ${generatedCredentials.email}\nPassword: ${generatedCredentials.password}`;
                      const cleanDigits = (generatedCredentials.mobile || '').replace(/\D/g, '');
                      const waUrl = cleanDigits
                        ? `https://wa.me/${cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits}?text=${encodeURIComponent(text)}`
                        : `https://wa.me/?text=${encodeURIComponent(text)}`;
                      window.open(waUrl, '_blank', 'noopener,noreferrer');
                    }}
                    className="h-8 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-slate-800 dark:text-zinc-100 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Share on WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const text = generatedCredentials.existingAccountLinked
                        ? `Login: ${generatedCredentials.loginUrl}\nEmail: ${generatedCredentials.email}\nRole: ${generatedCredentials.roleName} (${generatedCredentials.branchName})\nPassword: Use existing Tharo password`
                        : `Login: ${generatedCredentials.loginUrl}\nEmail: ${generatedCredentials.email}\nPassword: ${generatedCredentials.password}\nRole: ${generatedCredentials.roleName} (${generatedCredentials.branchName})`;
                      try {
                        await navigator.clipboard.writeText(text);
                      } catch {}
                      showToastBanner('Credentials copied to clipboard');
                      setIsInviteStaffModalOpen(false);
                    }}
                    className="h-8 px-4 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy &amp; Close</span>
                  </button>
                </div>
              </div>
            ) : generatedInviteLink ? (
              <div className="space-y-3 py-1">
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-xs space-y-1.5">
                  <div className="font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Invitation Link Ready</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                    Share this single-use link with your team member so they can set their password.
                  </p>
                  <div className="p-2 rounded-lg bg-white dark:bg-black/30 border border-slate-200 dark:border-white/10 font-mono text-[11px] break-all">
                    {generatedInviteLink}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(generatedInviteLink);
                      } catch {}
                      showToastBanner('Invitation link copied to clipboard');
                      setIsInviteStaffModalOpen(false);
                    }}
                    className="h-8 px-4 rounded-xl bg-[#0f766e] text-white font-semibold text-xs cursor-pointer"
                  >
                    Copy Link &amp; Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSendInvitation} className="space-y-3 text-xs">
                <SalonSegmentedControl
                  layoutId="rbac-provision-mode"
                  ariaLabel="Account provisioning mode"
                  value={provisionMode}
                  onChange={(val) => {
                    setProvisionMode(val as 'credentials' | 'invite');
                    setInviteError(null);
                  }}
                  shape="rect"
                  className="w-full"
                  options={[
                    { value: 'credentials', label: 'Create Credentials' },
                    { value: 'invite', label: 'Send Invite Link' },
                  ]}
                />

                {inviteError && (
                  <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium">
                    {inviteError}
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ananya Verma"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    className={MODAL_FIELD_CLASS}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="ananya@salon.in"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      className={MODAL_FIELD_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                      Mobile Number
                    </label>
                    <input
                      type="tel"
                      placeholder="+91 98765 00000"
                      value={inviteMobile}
                      onChange={(e) => setInviteMobile(e.target.value)}
                      className={`${MODAL_FIELD_CLASS} tabular-nums`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                      Assigned Role
                    </label>
                    <SalonSelect
                      value={inviteRoleId}
                      onValueChange={(nextRoleId) => {
                        setInviteRoleId(nextRoleId);
                        const matched = roles.find((r) => (r.roleId || r.id) === nextRoleId);
                        const isOwnerRole =
                          String(nextRoleId).toLowerCase() === 'role_super_admin' ||
                          /super\s*admin|^owner$/i.test(String(matched?.name || ''));
                        if (isSalonOs && !isOwnerRole && inviteBranchId === 'all' && branches[0]) {
                          setInviteBranchId(branches[0].id || branches[0].branchId || 'main');
                        }
                      }}
                      className={`${MODAL_FIELD_CLASS} cursor-pointer`}
                    >
                      {roles.map((r) => (
                        <option key={r.roleId || r.id} value={r.roleId || r.id}>
                          {r.name}
                        </option>
                      ))}
                    </SalonSelect>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                      Assigned Branch{isSalonOs && !isSelectedRoleOwner ? ' *' : ''}
                    </label>
                    <SalonSelect
                      value={inviteBranchId}
                      onValueChange={setInviteBranchId}
                      className={`${MODAL_FIELD_CLASS} cursor-pointer`}
                    >
                      {(!isSalonOs || isSelectedRoleOwner) && (
                        <option value="all">All Branches</option>
                      )}
                      {branches.map((b) => (
                        <option key={b.id || b.branchId} value={b.id || b.branchId}>
                          {b.name}
                        </option>
                      ))}
                    </SalonSelect>
                  </div>
                </div>

                {selectedBranchQuotaStatus && (
                  <div
                    className={`px-3 py-2 rounded-xl border text-[11px] font-medium tabular-nums ${
                      selectedBranchQuotaStatus.isFull
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
                        : 'bg-slate-50/90 dark:bg-white/[0.04] border-slate-200/75 dark:border-white/[0.08] text-slate-600 dark:text-zinc-300'
                    }`}
                  >
                    Branch login seats used: <span className="font-semibold">{selectedBranchQuotaStatus.used} / {selectedBranchQuotaStatus.limit}</span>
                    {selectedBranchQuotaStatus.isFull
                      ? ' — Branch limit reached. Upgrade to Ultra for 3 logins per branch or remove an unused seat.'
                      : ' (Optional per-branch manager/desk quota)'}
                  </div>
                )}

                {provisionMode === 'credentials' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                        Temporary Password *
                      </label>
                      <button
                        type="button"
                        onClick={generateStrongTempPassword}
                        className="text-[11px] font-semibold text-[#0f766e] dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Generate</span>
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showInvitePassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        placeholder="Minimum 8 characters"
                        value={invitePassword}
                        onChange={(e) => setInvitePassword(e.target.value)}
                        className={`${MODAL_FIELD_CLASS} pr-9 font-mono`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowInvitePassword((prev) => !prev)}
                        aria-label={showInvitePassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        {showInvitePassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                )}

                <div className="pt-3 flex justify-end gap-2 border-t border-slate-100 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setIsInviteStaffModalOpen(false)}
                    className="h-8 px-3 rounded-xl text-slate-600 dark:text-zinc-300 font-medium hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isProvisioning || Boolean(selectedBranchQuotaStatus?.isFull)}
                    className="h-8 px-4 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {isProvisioning
                      ? 'Saving...'
                      : provisionMode === 'credentials'
                      ? 'Create Credentials'
                      : 'Generate Invite Link'}
                  </button>
                </div>
              </form>
            )}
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
        accentTheme="teal"
        isBusy={isConfirmBusy}
        anchorEl={teamConfirm?.anchorEl ?? null}
        onConfirm={async () => {
          if (!teamConfirm) return;
          setIsConfirmBusy(true);
          try {
            if (teamConfirm.kind === 'staff') {
              await deleteStaff(teamConfirm.id);
              void loadBranchLoginQuota();
              showToastBanner(`Removed access for ${teamConfirm.name}`);
            } else {
              await deleteRole(teamConfirm.id);
              showToastBanner(`Deleted role "${teamConfirm.name}"`);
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
