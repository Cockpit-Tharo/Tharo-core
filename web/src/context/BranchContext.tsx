'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { DentalBranch, DentalStaff, DentalRole } from '@/types/dental';
import { apiClient } from '@/lib/api';

export type PresenceStatus = 'online' | 'inclinic' | 'away' | 'offline';
export type DemoPlanTier = 'BASIC' | 'PRO' | 'ULTRA';

export interface BranchContextType {
  branches: DentalBranch[];
  currentBranch: DentalBranch | null;
  selectedBranchId: string;
  isMultiBranch: boolean;
  planTier: 'STARTER' | 'PRO' | 'ENTERPRISE';
  demoPlan: DemoPlanTier;
  setDemoPlan: (plan: DemoPlanTier) => void;
  branchLimit: number;
  canAddBranch: boolean;
  isLoadingBranches: boolean;
  presenceStatus: PresenceStatus;
  setPresenceStatus: (status: PresenceStatus) => Promise<void>;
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
  createRole: (data: Partial<DentalRole>) => Promise<{ success: boolean; role?: DentalRole; error?: string }>;
  updateRole: (id: string, data: Partial<DentalRole>) => Promise<{ success: boolean; role?: DentalRole; error?: string }>;
  deleteRole: (id: string) => Promise<{ success: boolean; error?: string }>;
  // Upgrade Modal
  isUpgradeModalOpen: boolean;
  openUpgradeModal: () => void;
  closeUpgradeModal: () => void;
  simulateUpgrade: (newPlan: 'PRO' | 'ENTERPRISE') => Promise<void>;
}

const DEFAULT_BRANCHES: DentalBranch[] = [
  {
    id: 'branch_calicut',
    branchId: 'branch_calicut',
    name: 'ABC Clinic Calicut',
    code: 'CAL-01',
    type: 'Flagship',
    address: 'Mavoor Road, Calicut, Kerala',
    city: 'Calicut',
    state: 'Kerala',
    country: 'India',
    phone: '+91 98765 43210',
    branchManager: 'Dr. Aryan Mehta',
    chairsCount: 3,
    workingHours: 'Mon-Sat: 09:00 AM - 08:00 PM',
    legalEntityName: 'ABC Dental Healthcare LLP',
    gstin: '32AABCA1234F1Z5',
    pan: 'AABCA1234F',
    clinicRegNumber: 'KL-CL-2024-8841',
    stateLicenceNumber: 'DENT-KMC-9921',
    taxState: 'Kerala',
    isPrimary: true,
    isActive: true
  },
  {
    id: 'branch_kochi',
    branchId: 'branch_kochi',
    name: 'ABC Clinic Kochi',
    code: 'KOC-02',
    type: 'Satellite',
    address: 'Panampilly Nagar, Kochi, Kerala',
    city: 'Kochi',
    state: 'Kerala',
    country: 'India',
    phone: '+91 98765 43211',
    branchManager: 'Dr. Priya Sharma',
    chairsCount: 4,
    workingHours: 'Mon-Sat: 09:30 AM - 07:30 PM',
    legalEntityName: 'ABC Dental Healthcare LLP',
    gstin: '32AABCA1234F1Z5',
    pan: 'AABCA1234F',
    clinicRegNumber: 'KL-CL-2024-8842',
    stateLicenceNumber: 'DENT-KMC-9922',
    taxState: 'Kerala',
    isPrimary: false,
    isActive: true
  },
  {
    id: 'branch_bangalore',
    branchId: 'branch_bangalore',
    name: 'ABC Clinic Bangalore',
    code: 'BLR-03',
    type: 'Specialist',
    address: 'Indiranagar 100ft Rd, Bangalore, Karnataka',
    city: 'Bangalore',
    state: 'Karnataka',
    country: 'India',
    phone: '+91 98765 43212',
    branchManager: 'Dr. Anil Verma',
    chairsCount: 3,
    workingHours: 'Mon-Sat: 10:00 AM - 08:30 PM',
    legalEntityName: 'ABC Dental Healthcare LLP',
    gstin: '29AABCA1234F1Z8',
    pan: 'AABCA1234F',
    clinicRegNumber: 'KA-CL-2024-9103',
    stateLicenceNumber: 'DENT-KDC-8812',
    taxState: 'Karnataka',
    isPrimary: false,
    isActive: true
  }
];

const DEFAULT_STAFF: DentalStaff[] = [
  {
    id: 'stf_1',
    staffId: 'STF-001',
    name: 'Dr. Aryan Mehta',
    email: 'aryan@tharo.tech',
    mobile: '+91 98765 43210',
    employeeId: 'EMP-ADM-01',
    roleId: 'role_super_admin',
    roleName: 'Super Admin',
    branchId: 'all',
    branchName: 'All Branches',
    designation: 'Chief Medical & Operations Lead',
    accountStatus: 'Active',
    invitationStatus: 'Accepted',
    accountAccess: true,
    additionalPrivileges: ['View All Branches', 'Create Branches', 'Invite Administrators', 'Manage Clinic Settings']
  },
  {
    id: 'stf_2',
    staffId: 'STF-002',
    name: 'Dr. Priya Sharma',
    email: 'priya.sharma@dentobees.com',
    mobile: '+91 98765 43211',
    employeeId: 'EMP-DOC-02',
    roleId: 'role_clinic_admin',
    roleName: 'Clinic Admin',
    branchId: 'branch_calicut',
    branchName: 'ABC Clinic Calicut',
    designation: 'Senior Orthodontist & Branch Lead',
    accountStatus: 'Active',
    invitationStatus: 'Accepted',
    accountAccess: true,
    additionalPrivileges: ['Manage Branch Access', 'Delegate Permissions']
  },
  {
    id: 'stf_3',
    staffId: 'STF-003',
    name: 'Riya Mehta',
    email: 'riya.reception@dentobees.com',
    mobile: '+91 98765 43214',
    employeeId: 'EMP-REC-03',
    roleId: 'role_receptionist',
    roleName: 'Receptionist',
    branchId: 'branch_calicut',
    branchName: 'ABC Clinic Calicut',
    designation: 'Head Front-Desk Executive',
    accountStatus: 'Active',
    invitationStatus: 'Accepted',
    accountAccess: true
  },
  {
    id: 'stf_4',
    staffId: 'STF-004',
    name: 'Karan Patel',
    email: 'karan.patel@dentobees.com',
    mobile: '+91 98765 43215',
    employeeId: 'EMP-ACC-04',
    roleId: 'role_accountant',
    roleName: 'Accountant',
    branchId: 'all',
    branchName: 'All Branches',
    designation: 'Finance & Ledger Controller',
    accountStatus: 'Active',
    invitationStatus: 'Accepted',
    accountAccess: true,
    additionalPrivileges: ['Approve Refunds', 'Access Financial Reports']
  },
  {
    id: 'stf_5',
    staffId: 'STF-005',
    name: 'Dr. Anil Verma',
    email: 'anil.verma@dentobees.com',
    mobile: '+91 98765 43212',
    employeeId: 'EMP-DOC-05',
    roleId: 'role_branch_admin',
    roleName: 'Branch Admin',
    branchId: 'branch_bangalore',
    branchName: 'ABC Clinic Bangalore',
    designation: 'Prosthodontist & Clinic Manager',
    accountStatus: 'Active',
    invitationStatus: 'Accepted',
    accountAccess: true,
    additionalPrivileges: ['Manage Branch Access']
  }
];

const DEFAULT_ROLES: DentalRole[] = [
  {
    id: 'role_1',
    roleId: 'role_super_admin',
    name: 'Super Admin',
    description: 'Unrestricted clinic-wide authority across all 16 modules, financials, and multi-branch infrastructure.',
    roleScope: 'Organisation',
    branchScope: 'All Branches',
    assignedCount: 1,
    permissions: {},
    additionalPrivileges: [
      'View All Branches', 'Create Branches', 'Edit Branches', 'Manage Branch Access',
      'Invite Administrators', 'Invite Staff', 'Assign Roles', 'Delegate Permissions',
      'Approve Refunds', 'Approve Discounts', 'Export Patient Data', 'Access Financial Reports', 'Manage Clinic Settings'
    ],
    isSystemDefault: true,
    isActive: true
  },
  {
    id: 'role_2',
    roleId: 'role_clinic_admin',
    name: 'Clinic Admin',
    description: 'Day-to-day operations lead managing appointments, staff schedules, billing, and front-desk workflows.',
    roleScope: 'Branch',
    branchScope: 'All Branches',
    assignedCount: 1,
    permissions: {},
    additionalPrivileges: ['Manage Branch Access', 'Delegate Permissions', 'Approve Discounts'],
    isSystemDefault: true,
    isActive: true
  },
  {
    id: 'role_3',
    roleId: 'role_dentist',
    name: 'Dentist / Doctor',
    description: 'Clinical EMR charts, odontograms, prescription generation, diagnosis, and patient care management.',
    roleScope: 'Branch',
    branchScope: 'All Branches',
    assignedCount: 1,
    permissions: {},
    additionalPrivileges: ['Export Patient Data'],
    isSystemDefault: true,
    isActive: true
  },
  {
    id: 'role_4',
    roleId: 'role_receptionist',
    name: 'Receptionist',
    description: 'Front-desk operations, patient check-in, queue status, WhatsApp appointment booking, and customer triage.',
    roleScope: 'Branch',
    branchScope: 'Assigned Branch',
    assignedCount: 1,
    permissions: {},
    additionalPrivileges: [],
    isSystemDefault: true,
    isActive: true
  },
  {
    id: 'role_5',
    roleId: 'role_accountant',
    name: 'Accountant',
    description: 'Financial ledgers, GST invoices, payment reconciliation, doctor payouts, and expense management.',
    roleScope: 'Organisation',
    branchScope: 'All Branches',
    assignedCount: 1,
    permissions: {},
    additionalPrivileges: ['Approve Refunds', 'Access Financial Reports'],
    isSystemDefault: true,
    isActive: true
  }
];

const BranchContext = createContext<BranchContextType | undefined>(undefined);

export const BranchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [branches, setBranches] = useState<DentalBranch[]>(DEFAULT_BRANCHES);
  const [staff, setStaff] = useState<DentalStaff[]>(DEFAULT_STAFF);
  const [roles, setRoles] = useState<DentalRole[]>(DEFAULT_ROLES);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('branch_calicut');
  const [demoPlan, setDemoPlanState] = useState<DemoPlanTier>('PRO');
  const [isMultiBranch, setIsMultiBranch] = useState<boolean>(true);
  const [planTier, setPlanTier] = useState<'STARTER' | 'PRO' | 'ENTERPRISE'>('PRO');
  const [branchLimit, setBranchLimit] = useState<number>(3);
  const [canAddBranch, setCanAddBranch] = useState<boolean>(true);
  const [isLoadingBranches, setIsLoadingBranches] = useState<boolean>(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState<boolean>(false);
  const [presenceStatus, setLocalPresenceStatus] = useState<PresenceStatus>('online');

  // Hydrate presence status and branch selection from localStorage
  useEffect(() => {
    try {
      const storedStatus = localStorage.getItem('tharo_presence_status') as PresenceStatus | null;
      if (storedStatus && ['online', 'inclinic', 'away', 'offline'].includes(storedStatus)) {
        setLocalPresenceStatus(storedStatus);
      }
      const storedBranch = localStorage.getItem('tharo_active_branch_id');
      if (storedBranch) {
        setSelectedBranchId(storedBranch);
      }
      const storedDemo = localStorage.getItem('tharo_demo_plan') as DemoPlanTier | null;
      if (storedDemo && ['BASIC', 'PRO', 'ULTRA'].includes(storedDemo)) {
        setDemoPlanState(storedDemo);
        applyPlanEntitlements(storedDemo);
      }
    } catch {
      // Safe fallback
    }
  }, []);

  const applyPlanEntitlements = (plan: DemoPlanTier) => {
    if (plan === 'BASIC') {
      setIsMultiBranch(false);
      setPlanTier('STARTER');
      setBranchLimit(1);
      setCanAddBranch(false);
      // Auto snap to primary branch
      setSelectedBranchId('branch_calicut');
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
    setDemoPlanState(plan);
    applyPlanEntitlements(plan);
    try {
      localStorage.setItem('tharo_demo_plan', plan);
      window.dispatchEvent(new CustomEvent('tharo:demo_plan_changed', { detail: { plan } }));
    } catch {}
  }, []);

  // Fetch branches from backend API
  const refreshBranches = useCallback(async () => {
    setIsLoadingBranches(true);
    try {
      const res = await apiClient('/api/dental/branches');
      if (res && res.branches && Array.isArray(res.branches)) {
        setBranches(res.branches);
        if (demoPlan === 'BASIC') {
          setIsMultiBranch(false);
          setBranchLimit(1);
          setCanAddBranch(false);
        } else {
          setIsMultiBranch(Boolean(res.isMultiBranch));
          if (res.planTier) setPlanTier(res.planTier);
          if (res.branchLimit) setBranchLimit(res.branchLimit);
          if (res.canAddBranch !== undefined) setCanAddBranch(res.canAddBranch);
        }

        // Ensure current selection is valid
        setSelectedBranchId((prevId) => {
          const exists = res.branches.some((b: any) => (b.id || b.branchId) === prevId);
          if (exists) return prevId;
          const primary = res.branches.find((b: any) => b.isPrimary) || res.branches[0];
          const newId = primary?.id || primary?.branchId || 'branch_calicut';
          try {
            localStorage.setItem('tharo_active_branch_id', newId);
          } catch {}
          return newId;
        });
      }
    } catch (err) {
      console.warn('[BranchContext] Falling back to local branch state:', err);
    } finally {
      setIsLoadingBranches(false);
    }
  }, [demoPlan]);

  // Fetch staff from backend API
  const refreshStaff = useCallback(async () => {
    try {
      const res = await apiClient('/api/dental/staff');
      if (res && res.staff && Array.isArray(res.staff)) {
        setStaff(res.staff);
      }
    } catch (err) {
      console.warn('[BranchContext] Falling back to local staff state:', err);
    }
  }, []);

  // Fetch roles from backend API
  const refreshRoles = useCallback(async () => {
    try {
      const res = await apiClient('/api/dental/roles');
      if (res && res.roles && Array.isArray(res.roles)) {
        setRoles(res.roles);
      }
    } catch (err) {
      console.warn('[BranchContext] Falling back to local roles state:', err);
    }
  }, []);

  useEffect(() => {
    refreshBranches();
    refreshStaff();
    refreshRoles();
  }, [refreshBranches, refreshStaff, refreshRoles]);

  // Current active branch object
  const currentBranch = branches.find((b) => (b.id || b.branchId) === selectedBranchId) || branches[0] || null;

  // Switch Branch action (Subscription aware)
  const switchBranch = useCallback(
    async (branchId: string): Promise<boolean> => {
      // In Basic Plan mode, branch switching is restricted to only 1 primary branch
      if (demoPlan === 'BASIC' || (!isMultiBranch && branches.length > 0)) {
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
      } catch (e) {
        console.warn('Could not persist active branch:', e);
      }
      return true;
    },
    [branches, isMultiBranch, demoPlan]
  );

  // Set presence status and persist to backend
  const setPresenceStatus = useCallback(async (newStatus: PresenceStatus) => {
    setLocalPresenceStatus(newStatus);
    try {
      localStorage.setItem('tharo_presence_status', newStatus);
      window.dispatchEvent(new CustomEvent('tharo:presence_changed', { detail: { status: newStatus } }));
      await apiClient('/api/agents/status', {
        method: 'PUT',
        body: JSON.stringify({ presenceStatus: newStatus })
      });
    } catch (err) {
      console.warn('[BranchContext] Could not sync presence to backend:', err);
    }
  }, []);

  // Create Branch with subscription validation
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
        const res = await apiClient('/api/dental/branches', {
          method: 'POST',
          body: JSON.stringify(data)
        });

        if (res?.branch) {
          await refreshBranches();
          return { success: true, branch: res.branch };
        }
        return { success: false, error: res?.error || 'Failed to create branch.' };
      } catch (err: any) {
        // Resilient fallback
        const newId = `branch_${Date.now()}`;
        const newBranch: DentalBranch = {
          id: newId,
          branchId: newId,
          name: data.name || 'New Branch',
          code: data.code || `BR-${branches.length + 1}`,
          type: data.type || 'Satellite',
          address: data.address || '',
          city: data.city || '',
          state: data.state || '',
          phone: data.phone || '',
          branchManager: data.branchManager || '',
          chairsCount: data.chairsCount || 3,
          workingHours: data.workingHours || 'Mon-Sat: 09:00 AM - 08:00 PM',
          legalEntityName: data.legalEntityName || 'ABC Dental Healthcare LLP',
          gstin: data.gstin || '',
          pan: data.pan || '',
          isPrimary: false,
          isActive: true
        };
        setBranches((prev) => [...prev, newBranch]);
        return { success: true, branch: newBranch };
      }
    },
    [isMultiBranch, branchLimit, branches.length, refreshBranches, demoPlan]
  );

  // Update Branch
  const updateBranch = useCallback(
    async (branchId: string, data: Partial<DentalBranch>): Promise<{ success: boolean; branch?: DentalBranch; error?: string }> => {
      try {
        const res = await apiClient(`/api/dental/branches/${branchId}`, {
          method: 'PUT',
          body: JSON.stringify(data)
        });
        await refreshBranches();
        return { success: true, branch: res?.branch };
      } catch (err: any) {
        setBranches((prev) =>
          prev.map((b) => ((b.id || b.branchId) === branchId ? { ...b, ...data } : b))
        );
        return { success: true };
      }
    },
    [refreshBranches]
  );

  // Delete / Archive Branch
  const deleteBranch = useCallback(
    async (branchId: string): Promise<{ success: boolean; error?: string }> => {
      const target = branches.find((b) => (b.id || b.branchId) === branchId);
      if (target?.isPrimary) {
        return { success: false, error: 'Cannot deactivate the primary flagship branch.' };
      }

      try {
        await apiClient(`/api/dental/branches/${branchId}`, {
          method: 'DELETE'
        });
        await refreshBranches();
        return { success: true };
      } catch (err: any) {
        setBranches((prev) => prev.filter((b) => (b.id || b.branchId) !== branchId));
        return { success: true };
      }
    },
    [branches, refreshBranches]
  );

  // Staff CRUD Operations
  const createStaff = useCallback(async (data: Partial<DentalStaff>) => {
    try {
      const res = await apiClient('/api/dental/staff', {
        method: 'POST',
        body: JSON.stringify(data)
      });
      if (res?.staff) {
        await refreshStaff();
        return { success: true, staff: res.staff };
      }
      return { success: false, error: res?.error || 'Failed to create staff member.' };
    } catch (err: any) {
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
      setStaff((prev) => [...prev, newStaff]);
      return { success: true, staff: newStaff };
    }
  }, [refreshStaff, staff.length]);

  const updateStaff = useCallback(async (id: string, data: Partial<DentalStaff>) => {
    try {
      const res = await apiClient(`/api/dental/staff/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data)
      });
      await refreshStaff();
      return { success: true, staff: res?.staff };
    } catch (err: any) {
      setStaff((prev) => prev.map((s) => (s.id === id || s.staffId === id ? { ...s, ...data } : s)));
      return { success: true };
    }
  }, [refreshStaff]);

  const deleteStaff = useCallback(async (id: string) => {
    try {
      await apiClient(`/api/dental/staff/${id}`, { method: 'DELETE' });
      await refreshStaff();
      return { success: true };
    } catch (err: any) {
      setStaff((prev) => prev.filter((s) => s.id !== id && s.staffId !== id));
      return { success: true };
    }
  }, [refreshStaff]);

  const inviteStaff = useCallback(async (data: any) => {
    try {
      const res = await apiClient('/api/dental/staff/invite', {
        method: 'POST',
        body: JSON.stringify(data)
      });
      await refreshStaff();
      return { success: true, inviteUrl: res?.inviteUrl, staff: res?.staff };
    } catch (err: any) {
      const inviteUrl = `https://tharo.tech/auth/invite?token=inv_${Date.now().toString(36)}`;
      const newStaff: DentalStaff = {
        id: `stf_${Date.now()}`,
        staffId: `STF-${String(staff.length + 1).padStart(3, '0')}`,
        name: data.name,
        email: data.email,
        mobile: data.mobile || '',
        roleId: data.roleId || 'role_super_admin',
        roleName: data.roleName || 'Super Admin',
        branchId: data.branchId || 'all',
        branchName: data.branchName || 'All Branches',
        accountStatus: 'Pending Invitation',
        invitationStatus: 'Pending',
        inviteToken: inviteUrl,
        accountAccess: true,
        additionalPrivileges: data.additionalPrivileges || []
      };
      setStaff((prev) => [...prev, newStaff]);
      return { success: true, inviteUrl, staff: newStaff };
    }
  }, [refreshStaff, staff.length]);

  // Role CRUD Operations
  const createRole = useCallback(async (data: Partial<DentalRole>) => {
    try {
      const res = await apiClient('/api/dental/roles', {
        method: 'POST',
        body: JSON.stringify(data)
      });
      if (res?.role) {
        await refreshRoles();
        return { success: true, role: res.role };
      }
      return { success: false, error: res?.error || 'Failed to create role.' };
    } catch (err: any) {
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
      setRoles((prev) => [...prev, newRole]);
      return { success: true, role: newRole };
    }
  }, [refreshRoles]);

  const updateRole = useCallback(async (id: string, data: Partial<DentalRole>) => {
    try {
      const res = await apiClient(`/api/dental/roles/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data)
      });
      await refreshRoles();
      return { success: true, role: res?.role };
    } catch (err: any) {
      setRoles((prev) => prev.map((r) => (r.id === id || r.roleId === id ? { ...r, ...data } : r)));
      return { success: true };
    }
  }, [refreshRoles]);

  const deleteRole = useCallback(async (id: string) => {
    try {
      await apiClient(`/api/dental/roles/${id}`, { method: 'DELETE' });
      await refreshRoles();
      return { success: true };
    } catch (err: any) {
      setRoles((prev) => prev.filter((r) => r.id !== id && r.roleId !== id));
      return { success: true };
    }
  }, [refreshRoles]);

  // Simulate upgrade to Pro or Enterprise
  const simulateUpgrade = useCallback(async (newPlan: 'PRO' | 'ENTERPRISE') => {
    const demo = newPlan === 'ENTERPRISE' ? 'ULTRA' : 'PRO';
    setDemoPlan(demo);
    setIsUpgradeModalOpen(false);
  }, [setDemoPlan]);

  const openUpgradeModal = () => setIsUpgradeModalOpen(true);
  const closeUpgradeModal = () => setIsUpgradeModalOpen(false);

  return (
    <BranchContext.Provider
      value={{
        branches,
        currentBranch,
        selectedBranchId,
        isMultiBranch,
        planTier,
        demoPlan,
        setDemoPlan,
        branchLimit,
        canAddBranch,
        isLoadingBranches,
        presenceStatus,
        setPresenceStatus,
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
        createRole,
        updateRole,
        deleteRole,
        isUpgradeModalOpen,
        openUpgradeModal,
        closeUpgradeModal,
        simulateUpgrade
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
