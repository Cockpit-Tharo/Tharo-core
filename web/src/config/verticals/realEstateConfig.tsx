import React from 'react';
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  Building2,
  FileCheck,
  Receipt,
  Layers,
  Sparkles
} from 'lucide-react';
import { VerticalConfig } from './types';

export const realEstateConfig: VerticalConfig = {
  id: 'real_estate',
  tabKey: 'simulator', // placeholder until dedicated real estate view is mounted
  displayName: 'Real Estate CRM',
  shortName: 'Real Estate',
  tagline: 'End-to-End Real Estate Brokerage, Inventory & Pipeline OS',
  accentColor: 'blue',
  terminology: {
    orgLabel: 'Agency / Firm',
    orgLabelFull: 'Agency & Organisation',
    orgDescription: 'Brokerage identity, regional offices, desk allotments & RERA compliance.',
    orgEntityNameDefault: 'Skyline Realty Partners LLP',
    unitLabel: 'Active Desk / Unit',
    unitLabelPlural: 'Active Desks & Workstations',
    customerLabel: 'Lead / Buyer',
    customerLabelPlural: 'Leads & Buyers',
    staffLabel: 'Broker / Agent',
    staffLabelPlural: 'Brokers & Agents',
    leadStaffDesignation: 'Managing Broker & Territory Lead',
    licenseLabel: 'RERA Registration No',
    licensePlaceholder: 'RERA-KA-2024-8891',
    presenceInOfficeLabel: 'In Office'
  },
  navGroupTitle: 'Brokerage Operations',
  navPages: [
    { id: 'dashboard', label: 'Dashboard', sublabel: 'Deal Cockpit & Pipeline', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'leads', label: 'Leads & Buyers', sublabel: 'CRM & Property Inquiries', icon: <Users className="w-4 h-4" />, badge: 'New' },
    { id: 'site_visits', label: 'Site Visits', sublabel: 'Tour Calendar & Drivers', icon: <CalendarDays className="w-4 h-4" /> },
    { id: 'properties', label: 'Properties & Units', sublabel: 'Inventory & Floor Plans', icon: <Building2 className="w-4 h-4" /> },
    { id: 'deals', label: 'Deals & Contracts', sublabel: 'Allotments & Sale Deeds', icon: <FileCheck className="w-4 h-4" /> },
    { id: 'commissions', label: 'Commissions', sublabel: 'Broker Splits & Payouts', icon: <Receipt className="w-4 h-4" /> },
    { id: 'developers', label: 'Developer Portfolios', sublabel: 'Builder Mandates', icon: <Layers className="w-4 h-4" /> },
    { id: 'marketing', label: 'Campaigns & Portals', sublabel: '99acres & MagicBricks', icon: <Sparkles className="w-4 h-4" /> }
  ],
  permissionModules: [
    'Lead Management (CRM)',
    'Site Visits & Tours',
    'Brokers & Agents',
    'Property & Unit Inventory',
    'Booking & Allotments',
    'Commissions & Payouts',
    'Invoices & Escrow Ledgers',
    'Developer Mandates',
    'Brochures & Floor Plans',
    'Portal Syndication',
    'Finance & Tax Filings',
    'Reports & Analytics',
    'Office / Branch Management',
    'System Configuration',
    'Integrations & Webhooks',
    'Data Export & Backup'
  ],
  defaultRoles: [
    {
      id: 'role_re_1',
      roleId: 'role_super_admin',
      name: 'Super Admin',
      description: 'Unrestricted brokerage authority across all branches, deals, escrow ledgers, and agent splits.',
      roleScope: 'Organisation',
      branchScope: 'All Branches',
      assignedCount: 1,
      isSystemDefault: true,
      additionalPrivileges: ['View All Branches', 'Create Branches', 'Approve Commissions', 'Export Lead Data', 'Manage Agency Settings']
    },
    {
      id: 'role_re_2',
      roleId: 'role_managing_broker',
      name: 'Managing Broker',
      description: 'Territory lead managing agent quotas, developer inventory allocations, and site tour logistics.',
      roleScope: 'Branch',
      branchScope: 'All Branches',
      assignedCount: 1,
      isSystemDefault: true,
      additionalPrivileges: ['Manage Branch Access', 'Delegate Permissions']
    },
    {
      id: 'role_re_3',
      roleId: 'role_property_consultant',
      name: 'Property Consultant',
      description: 'Direct buyer consultations, property walkthroughs, WhatsApp brochure dispatch, and deal closing.',
      roleScope: 'Branch',
      branchScope: 'Assigned Branch',
      assignedCount: 1,
      isSystemDefault: true,
      additionalPrivileges: ['View Assigned Leads']
    }
  ],
  defaultBranches: [
    {
      id: 'branch_re_mumbai',
      branchId: 'branch_re_mumbai',
      name: 'Skyline Realty BKC',
      code: 'MUM-01',
      type: 'Flagship',
      address: 'Bandra Kurla Complex, Mumbai, Maharashtra',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      phone: '+91 98765 88001',
      branchManager: 'Vikram Singhania',
      unitsCount: 15,
      workingHours: 'Mon-Sat: 09:00 AM - 08:00 PM',
      legalEntityName: 'Skyline Realty Partners LLP',
      gstin: '27AABCS9999F1Z3',
      pan: 'AABCS9999F',
      regNumber: 'MH-RERA-2024-1101',
      stateLicenceNumber: 'RERA-MH-9901',
      taxState: 'Maharashtra',
      isPrimary: true,
      isActive: true
    }
  ],
  defaultStaff: [
    {
      id: 're_stf_1',
      staffId: 'STF-RE-001',
      name: 'Vikram Singhania',
      email: 'vikram@skylinerealty.com',
      mobile: '+91 98765 88001',
      employeeId: 'EMP-RE-01',
      roleId: 'role_super_admin',
      roleName: 'Super Admin',
      branchId: 'all',
      branchName: 'All Branches',
      designation: 'Managing Broker & Founder',
      accountStatus: 'Active',
      invitationStatus: 'Accepted',
      accountAccess: true,
      additionalPrivileges: ['View All Branches', 'Create Branches']
    }
  ],
  seeder: {
    endpoint: '/api/real-estate/seed-mock',
    resetParam: '?reset=true',
    successNotice: 'Real Estate demo environment loaded successfully.'
  },
  telemetry: {
    category: 'REAL_ESTATE',
    label: 'Real Estate Brokerage Operations'
  }
};

