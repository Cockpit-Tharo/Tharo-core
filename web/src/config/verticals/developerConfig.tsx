import React from 'react';
import {
  LayoutDashboard,
  Users,
  FileCheck,
  Layers,
  Sparkles,
  Grid3X3,
  Hammer,
  ShieldCheck,
  BrainCircuit,
  HardHat,
  Network,
  CalendarDays
} from 'lucide-react';
import { VerticalConfig } from './types';
import { Compass as VastuCompassIcon, PenTool as VastuBuilderIcon } from 'lucide-react';

export const developerConfig: VerticalConfig = {
  id: 'developer_os',
  tabKey: 'developer_os',
  displayName: 'Developer OS',
  shortName: 'Developer',
  tagline: 'Real Estate Developer & Builder Operating System',
  accentColor: 'blue',
  terminology: {
    orgLabel: 'Developer / Builder Firm',
    orgLabelFull: 'Real Estate Infrastructure & Developer Enterprise',
    orgDescription: 'Master projects, tower phases, unit inventory, cost sheets, and RERA/DLD compliance.',
    orgEntityNameDefault: 'Skyline Infrastructure & Developments LLC',
    unitLabel: 'Inventory Unit',
    unitLabelPlural: 'Inventory Units',
    customerLabel: 'Buyer / Allottee',
    customerLabelPlural: 'Buyers & Allottees',
    staffLabel: 'Project Director / Engineer',
    staffLabelPlural: 'Project Directors & Engineers',
    leadStaffDesignation: 'Director of Developer Sales & Delivery',
    licenseLabel: 'RERA / DLD Project Registration No',
    licensePlaceholder: 'MH-RERA-P51800049210 / DLD-10442',
    presenceInOfficeLabel: 'On Site'
  },
  navGroupTitle: 'Developer Operations',
  navPages: [
    { id: 'dashboard', label: 'Developer Cockpit', sublabel: 'GDV, Velocity & Escrow', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'projects', label: 'Master Projects', sublabel: 'Towers, Phases & Feasibility', icon: <Layers className="w-4 h-4" /> },
    { id: 'inventory', label: 'Unit Stacking Grid', sublabel: 'Stacking Plan & Micro-Listings', icon: <Grid3X3 className="w-4 h-4" />, badge: 'Live' },
    { id: 'leads', label: 'Inquiries & EOI', sublabel: 'Launch Campaigns & Tokens', icon: <Users className="w-4 h-4" /> },
    { id: 'site_visits', label: 'Site Visits', sublabel: 'Chauffeur & Tours', icon: <CalendarDays className="w-4 h-4" /> },
    { id: 'deals', label: 'Bookings & Allotments', sublabel: 'BBA & Payment Milestones', icon: <FileCheck className="w-4 h-4" /> },
    { id: 'construction', label: 'Civil Milestones', sublabel: 'Snagging & Key Delivery', icon: <HardHat className="w-4 h-4" /> },
    { id: 'channel_partners', label: 'CP Network', sublabel: 'Broker Sourcing & Payouts', icon: <Network className="w-4 h-4" /> },
    { id: 'society_land', label: 'Land & FSI', sublabel: 'Sec 79A Redevelopment', icon: <Hammer className="w-4 h-4" /> },
    { id: 'marketing', label: 'Launch Ads', sublabel: 'Direct Lead Acquisition', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'deal_room', label: 'RERA Deal Room', sublabel: 'Escrow & Legal Compliance', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'intelligence', label: 'Pipo AI Engine', sublabel: 'Absorption & Pricing', icon: <BrainCircuit className="w-4 h-4" />, badge: 'AI' },
    { id: 'vastu_analyse', label: 'Analyse Floor Plan', sublabel: 'Vastu Geometry & Compliance', icon: <VastuCompassIcon className="w-4 h-4" />, href: '/developer/vastu?mode=analysis' },
    { id: 'vastu_builder', label: 'Make Project', sublabel: 'CAD Floor Plan & Vastu Designer', icon: <VastuBuilderIcon className="w-4 h-4" />, href: '/developer/vastu?mode=map-builder' }
  ],
  permissionModules: [
    'Master Projects & Tower Hierarchy',
    'Unit Stacking Plan & 60-Min Holds',
    'Dynamic Cost Sheet & Tax Engine',
    'Launch Ads & Expression of Interest',
    'Bookings, BBA & Payment Schedules',
    'Civil Construction Milestones',
    'Snagging Inspection & Key Delivery',
    'Channel Partner Network Authorization',
    'Land Feasibility & Section 79A FSI',
    'RERA / DLD Escrow Bank Controls',
    'Pipo AI Absorption Forecasting',
    'Multi-Entity HoldCo Governance',
    'VastuFlow Studio',
    'Audit & System Logs'
  ],
  defaultRoles: [
    {
      id: 'role_dev_1',
      roleId: 'role_dev_managing_director',
      name: 'Managing Director & Developer Founder',
      description: 'Unrestricted authority across all master projects, land acquisitions, escrow accounts, and pricing.',
      roleScope: 'Organisation',
      branchScope: 'All Branches',
      assignedCount: 1,
      isSystemDefault: true,
      additionalPrivileges: ['Manage Projects', 'Approve Discounts', 'Release Inventory Tiers', 'Escrow Bank Oversight', 'View Audit & Logs', 'Edit Audit & Logs']
    },
    {
      id: 'role_dev_2',
      roleId: 'role_developer_director',
      name: 'Director of Developer Sales',
      description: 'Oversees project launches, tower inventory releases, pricing tiers, and channel partner relations.',
      roleScope: 'Organisation',
      branchScope: 'All Branches',
      assignedCount: 1,
      isSystemDefault: true,
      additionalPrivileges: ['Manage Inventory Pricing', 'Approve Special Discounts', 'Launch War Room Access']
    }
  ],
  defaultBranches: [
    {
      id: 'branch_dev_mumbai',
      branchId: 'branch_dev_mumbai',
      name: 'Skyline Developers BKC HQ (Mumbai)',
      code: 'DEV-BOM',
      type: 'Developer Corporate Headquarters',
      address: 'Tower 2, One BKC, Bandra Kurla Complex, Mumbai, Maharashtra',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      phone: '+91 98765 88001',
      branchManager: 'Vikram Singhania',
      unitsCount: 240,
      workingHours: 'Mon-Sat: 09:30 AM - 08:30 PM',
      legalEntityName: 'Skyline Infrastructure LLP',
      gstin: '27AABCS9999F1Z3',
      pan: 'AABCS9999F',
      regNumber: 'MH-RERA-P51800049210',
      stateLicenceNumber: 'RERA-MH-9901',
      taxState: 'Maharashtra',
      isPrimary: true,
      isActive: true
    },
    {
      id: 'branch_dev_dubai',
      branchId: 'branch_dev_dubai',
      name: 'Skyline Developments LLC (Dubai)',
      code: 'DEV-DXB',
      type: 'International Development Hub',
      address: 'Level 28, Boulevard Plaza Tower 1, Downtown Dubai, UAE',
      city: 'Dubai',
      state: 'Dubai',
      country: 'UAE',
      phone: '+971 4 398 7722',
      branchManager: 'Tariq Al-Mansoor',
      unitsCount: 180,
      workingHours: 'Mon-Sat: 09:00 AM - 07:00 PM',
      legalEntityName: 'Skyline Developments LLC',
      gstin: 'TRN-100293847500003',
      pan: 'DLD-10442',
      regNumber: 'DLD-10442',
      stateLicenceNumber: 'TRAKHEESI-2024-9902',
      taxState: 'Dubai',
      isPrimary: false,
      isActive: true
    }
  ],
  defaultStaff: [
    {
      id: 'dev_stf_1',
      staffId: 'STF-DEV-001',
      name: 'Vikram Singhania',
      email: 'vikram@skylinedevelopers.com',
      mobile: '+91 98765 88001',
      employeeId: 'EMP-DEV-01',
      roleId: 'role_dev_managing_director',
      roleName: 'Managing Director',
      branchId: 'all',
      branchName: 'All Projects',
      designation: 'Managing Director & Founder',
      accountStatus: 'Active',
      invitationStatus: 'Accepted',
      accountAccess: true,
      additionalPrivileges: ['View All Projects', 'Approve Discounts', 'Release Inventory']
    },
    {
      id: 'dev_stf_2',
      staffId: 'STF-DEV-002',
      name: 'Tariq Al-Mansoor',
      email: 'tariq@skylinedevelopers.com',
      mobile: '+971 50 123 4567',
      employeeId: 'EMP-DEV-02',
      roleId: 'role_developer_director',
      roleName: 'Director of Developer Sales',
      branchId: 'branch_dev_dubai',
      branchName: 'Skyline Developments LLC (Dubai)',
      designation: 'Director of Off-Plan Investments',
      accountStatus: 'Active',
      invitationStatus: 'Accepted',
      accountAccess: true,
      additionalPrivileges: ['Manage Inventory Pricing', 'Launch War Room Access']
    }
  ],
  seeder: {
    endpoint: '/api/real-estate/developer/seed-mock',
    resetParam: '?reset=true',
    successNotice: 'Developer OS demo environment loaded successfully.'
  },
  telemetry: {
    category: 'DEVELOPER_OS',
    label: 'Real Estate Developer Operations'
  }
};

