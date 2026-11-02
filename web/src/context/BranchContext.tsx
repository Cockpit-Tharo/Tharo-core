'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { DentalBranch } from '@/types/dental';
import { apiClient } from '@/lib/api';

export type PresenceStatus = 'online' | 'inclinic' | 'away' | 'offline';

export interface BranchContextType {
  branches: DentalBranch[];
  currentBranch: DentalBranch | null;
  selectedBranchId: string;
  isMultiBranch: boolean;
  planTier: 'STARTER' | 'PRO' | 'ENTERPRISE';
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
    phone: '+91 98765 43210',
    branchManager: 'Dr. Aryan Mehta',
    chairsCount: 3,
    workingHours: 'Mon-Sat: 09:00 AM - 08:00 PM',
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
    phone: '+91 98765 43211',
    branchManager: 'Dr. Priya Sharma',
    chairsCount: 4,
    workingHours: 'Mon-Sat: 09:30 AM - 07:30 PM',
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
    phone: '+91 98765 43212',
    branchManager: 'Dr. Anil Verma',
    chairsCount: 3,
    workingHours: 'Mon-Sat: 10:00 AM - 08:30 PM',
    isPrimary: false,
    isActive: true
  }
];

const BranchContext = createContext<BranchContextType | undefined>(undefined);

export const BranchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [branches, setBranches] = useState<DentalBranch[]>(DEFAULT_BRANCHES);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('branch_calicut');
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
    } catch {
      // Safe fallback
    }
  }, []);

  // Fetch branches from backend API
  const refreshBranches = useCallback(async () => {
    setIsLoadingBranches(true);
    try {
      const res = await apiClient('/api/dental/branches');
      if (res && res.branches && Array.isArray(res.branches)) {
        setBranches(res.branches);
        setIsMultiBranch(Boolean(res.isMultiBranch));
        if (res.planTier) setPlanTier(res.planTier);
        if (res.branchLimit) setBranchLimit(res.branchLimit);
        if (res.canAddBranch !== undefined) setCanAddBranch(res.canAddBranch);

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
  }, []);

  useEffect(() => {
    refreshBranches();
  }, [refreshBranches]);

  // Current active branch object
  const currentBranch = branches.find((b) => (b.id || b.branchId) === selectedBranchId) || branches[0] || null;

  // Switch Branch action
  const switchBranch = useCallback(
    async (branchId: string): Promise<boolean> => {
      // If user is on Starter plan and attempting to switch to non-primary branch
      if (!isMultiBranch && branches.length > 0) {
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
        // Dispatch window event so all views trigger branch-specific reload
        window.dispatchEvent(new CustomEvent('tharo:branch_changed', { detail: { branchId } }));
      } catch (e) {
        console.warn('Could not persist active branch:', e);
      }
      return true;
    },
    [branches, isMultiBranch]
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
      if (!isMultiBranch) {
        setIsUpgradeModalOpen(true);
        return {
          success: false,
          error: 'Multi-branch management requires an eligible subscription (Pro or Enterprise).',
          upgradeRequired: true
        };
      }

      if (branches.length >= branchLimit) {
        setIsUpgradeModalOpen(true);
        return {
          success: false,
          error: `Your plan allows up to ${branchLimit} branches. Upgrade to Enterprise to add more.`,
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
        // Fallback local creation if offline/demo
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
          isPrimary: false,
          isActive: true
        };
        setBranches((prev) => [...prev, newBranch]);
        return { success: true, branch: newBranch };
      }
    },
    [isMultiBranch, branchLimit, branches.length, refreshBranches]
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

  // Simulate upgrade to Pro or Enterprise
  const simulateUpgrade = useCallback(async (newPlan: 'PRO' | 'ENTERPRISE') => {
    setPlanTier(newPlan);
    setIsMultiBranch(true);
    setBranchLimit(newPlan === 'ENTERPRISE' ? 15 : 3);
    setCanAddBranch(true);
    setIsUpgradeModalOpen(false);
    try {
      localStorage.setItem('tharo_plan_tier', newPlan);
    } catch {}
  }, []);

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

