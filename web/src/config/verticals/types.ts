import React from 'react';
import { TabType } from '@/types';

export type IndustryVerticalId = 'dental' | 'salon' | 'developer_os' | 'broker_os' | 'real_estate' | 'wedding_os';

export interface VerticalTerminology {
  orgLabel: string;
  orgLabelFull: string;
  orgDescription: string;
  orgEntityNameDefault: string;
  unitLabel: string;
  unitLabelPlural: string;
  customerLabel: string;
  customerLabelPlural: string;
  staffLabel: string;
  staffLabelPlural: string;
  leadStaffDesignation: string;
  licenseLabel: string;
  licensePlaceholder: string;
  presenceInOfficeLabel: string;
}

export interface VerticalNavPage {
  id: string;
  label: string;
  sublabel: string;
  icon: React.ReactNode;
  badge?: string;
  href?: string;
  requiresActiveWedding?: boolean;
}

export interface VerticalNavGroup {
  id: string;
  label: string;
  pageIds: string[];
}

export interface VerticalRoleDefinition {
  id: string;
  roleId: string;
  name: string;
  description: string;
  roleScope: 'Organisation' | 'Branch' | 'Custom';
  branchScope: 'All Branches' | 'Assigned Branch';
  assignedCount: number;
  isSystemDefault: boolean;
  permissions?: Record<string, Record<string, boolean>>;
  additionalPrivileges: string[];
}

export interface VerticalBranchTemplate {
  id: string;
  branchId: string;
  name: string;
  code: string;
  type: string;
  address: string;
  city: string;
  state: string;
  country: string;
  phone: string;
  branchManager: string;
  unitsCount: number;
  workingHours: string;
  legalEntityName: string;
  gstin: string;
  pan: string;
  regNumber: string;
  stateLicenceNumber: string;
  taxState: string;
  isPrimary: boolean;
  isActive: boolean;
  chairsCount?: number;
  stationsCount?: number;
}

export interface VerticalStaffTemplate {
  id: string;
  staffId: string;
  name: string;
  email: string;
  mobile: string;
  employeeId: string;
  roleId: string;
  roleName: string;
  branchId: string;
  branchName: string;
  designation: string;
  accountStatus: 'Active' | 'Suspended' | 'Pending Invite';
  invitationStatus: 'Accepted' | 'Pending';
  accountAccess: boolean;
  additionalPrivileges?: string[];
}

export interface VerticalConfig {
  id: IndustryVerticalId;
  tabKey: TabType;
  displayName: string;
  shortName: string;
  tagline: string;
  accentColor: string;
  terminology: VerticalTerminology;
  navGroupTitle: string;
  navPages: VerticalNavPage[];
  navGroups?: VerticalNavGroup[];
  permissionModules: string[];
  defaultRoles: VerticalRoleDefinition[];
  defaultBranches: VerticalBranchTemplate[];
  defaultStaff: VerticalStaffTemplate[];
  seeder: {
    endpoint: string;
    resetParam: string;
    successNotice: string;
  };
  telemetry: {
    category: string;
    label: string;
  };
}

