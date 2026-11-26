import React from 'react';
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  Building2,
  FileCheck,
  Globe,
  Receipt,
  KeyRound,
  ShieldCheck
} from 'lucide-react';
import { VerticalConfig } from './types';
import { Compass as VastuCompassIcon } from 'lucide-react';

export const brokerConfig: VerticalConfig = {
  id: 'broker_os',
  tabKey: 'broker_os',
  displayName: 'Channel Partner OS',
  shortName: 'Partner',
  tagline: 'Real Estate Channel Partner, Agency & Mandate Operating System',
  accentColor: 'amber',
  terminology: {
    orgLabel: 'Channel Partner / Brokerage Firm',
    orgLabelFull: 'RERA Licensed Channel Partner & Real Estate Advisory',
    orgDescription: 'Developer lead registrations, resale listings, buyer CRM, site visit OTP proof, and brokerage payouts.',
    orgEntityNameDefault: 'Channel Partner OS · Advisory & Mandates',
    unitLabel: 'Property Listing',
    unitLabelPlural: 'Property Listings',
    customerLabel: 'Buyer / Tenant Prospect',
    customerLabelPlural: 'Buyers & Tenants',
    staffLabel: 'Partner Advisor / Sub-Broker',
    staffLabelPlural: 'Partner Advisors & Sub-Brokers',
    leadStaffDesignation: 'Principal Channel Partner & Managing Director',
    licenseLabel: 'RERA Agent / Partner Reg / DLD ORN No',
    licensePlaceholder: 'MH-RERA-A51800012345 / DLD-ORN-18290',
    presenceInOfficeLabel: 'In Field / On Site Visit'
  },
  navGroupTitle: 'Channel Partner Menu',
  navPages: [
    { id: 'dashboard', label: 'Overview', sublabel: 'Deals, sales and pipeline', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'properties', label: 'Properties', sublabel: 'Mandated projects, stacking and resale', icon: <Building2 className="w-4 h-4" /> },
    { id: 'leads', label: 'Clients', sublabel: 'Database, leads, tags and calls', icon: <Users className="w-4 h-4" /> },
    { id: 'deals', label: 'Deals', sublabel: 'Offers, tokens and closings', icon: <FileCheck className="w-4 h-4" /> },
    { id: 'site_visits', label: 'Site Visits', sublabel: 'Schedule and visit notes', icon: <CalendarDays className="w-4 h-4" /> },
    { id: 'commissions', label: 'Payouts', sublabel: 'Brokerage splits and TDS', icon: <Receipt className="w-4 h-4" /> },
    { id: 'rental_mgmt', label: 'Assets & Leases', sublabel: 'Handover snags, keys and renewals', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'marketing', label: 'Portals', sublabel: '99acres, MagicBricks and flyers', icon: <Globe className="w-4 h-4" /> },
    { id: 'deal_room', label: 'Documents & KYC', sublabel: 'Legal checks, tokens and ROI', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'vastu_analyse', label: 'Floor Plan Studio', sublabel: 'Check Vastu and draw layouts', icon: <VastuCompassIcon className="w-4 h-4" />, href: '/broker/vastu' }
  ],
  permissionModules: [
    'Property Catalog & Verified Seller Mandates',
    'Buyer / Tenant CRM & SLA Triggers',
    'AI Buyer-to-Inventory Matchmaker',
    'Viewing Tour Logistics & Chauffeur Tracking',
    'Deals Pipeline & Token Negotiation Room',
    'Agent Commission Split Engine (50/50, 70/30)',
    'Co-Broking Referral Waterfalls & TDS Ledger',
    'Rental Lease Lifecycle & Security Deposits',
    'Portal Feed Syndication (99acres, MagicBricks, Bayut)',
    'Brokerage KYC & Legal Verification Checklists',
    'Pipo AI Follow-up Copilot & Sentiment Recovery',
    'VastuFlow Studio',
    'Audit & System Logs'
  ],
  defaultRoles: [
    {
      id: 'role_brk_1',
      roleId: 'role_principal_broker',
      name: 'Principal Broker & Owner',
      description: 'Complete operational control across all brokerage offices, verified seller mandates, and agent commission splits.',
      roleScope: 'Organisation',
      branchScope: 'All Branches',
      assignedCount: 1,
      isSystemDefault: true,
      additionalPrivileges: ['View All Branches', 'Approve Commission Payouts', 'Edit Split Waterfalls', 'Export Client Database', 'View Audit & Logs', 'Edit Audit & Logs']
    },
    {
      id: 'role_brk_2',
      roleId: 'role_branch_manager_broker',
      name: 'Territory Sales Director',
      description: 'Manages branch desk agents, viewing schedule allocations, hot lead distribution, and developer primary mandates.',
      roleScope: 'Branch',
      branchScope: 'All Branches',
      assignedCount: 1,
      isSystemDefault: true,
      additionalPrivileges: ['Assign Inbound Leads', 'Approve Viewing Trips', 'Track Desk Quotas']
    },
    {
      id: 'role_brk_3',
      roleId: 'role_senior_agent',
      name: 'Senior Property Consultant',
      description: 'Conducts luxury walkthroughs, negotiates offers, secures seller exclusivity mandates, and closes transactions.',
      roleScope: 'Branch',
      branchScope: 'Assigned Branch',
      assignedCount: 4,
      isSystemDefault: true,
      additionalPrivileges: ['Publish Listings', 'Access Full Buyer CRM', 'Generate Offer Letters']
    }
  ],
  defaultBranches: [
    {
      id: 'branch_brk_mumbai',
      branchId: 'branch_brk_mumbai',
      name: 'Channel Partner OS',
      code: 'CP-BOM',
      type: 'Flagship Channel Partner Desk',
      address: 'Level 14, Altimus Tower, Worli Sea Face, Mumbai, Maharashtra',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      phone: '+91 98200 44110',
      branchManager: 'Rohan Deshmukh',
      unitsCount: 160,
      workingHours: 'Mon-Sat: 09:30 AM - 08:00 PM',
      legalEntityName: 'Channel Partner Advisory LLP',
      gstin: '27AABCA7712E1ZQ',
      pan: 'AABCA7712E',
      regNumber: 'MH-RERA-A51800012345',
      stateLicenceNumber: 'RERA-MH-AG-8812',
      taxState: 'Maharashtra',
      isPrimary: true,
      isActive: true
    },
    {
      id: 'branch_brk_dubai',
      branchId: 'branch_brk_dubai',
      name: 'Channel Partner OS (Dubai)',
      code: 'CP-DXB',
      type: 'International Channel Partner Hub',
      address: 'Suite 2102, Marina Plaza, Dubai Marina, Dubai, UAE',
      city: 'Dubai',
      state: 'Dubai',
      country: 'UAE',
      phone: '+971 4 456 9900',
      branchManager: 'Farhan Zaidi',
      unitsCount: 95,
      workingHours: 'Mon-Sat: 09:00 AM - 07:00 PM',
      legalEntityName: 'Channel Partner Real Estate LLC',
      gstin: 'TRN-100482910390003',
      pan: 'DLD-ORN-18290',
      regNumber: 'DLD-ORN-18290',
      stateLicenceNumber: 'TRAKHEESI-BRK-2024-5501',
      taxState: 'Dubai',
      isPrimary: false,
      isActive: true
    }
  ],
  defaultStaff: [
    {
      id: 'brk_stf_1',
      staffId: 'STF-BRK-001',
      name: 'Rohan Deshmukh',
      email: 'rohan@apexrealty.com',
      mobile: '+91 98200 44110',
      employeeId: 'EMP-BRK-01',
      roleId: 'role_principal_broker',
      roleName: 'Principal Broker',
      branchId: 'all',
      branchName: 'All Branches',
      designation: 'Managing Partner & Principal Broker',
      accountStatus: 'Active',
      invitationStatus: 'Accepted',
      accountAccess: true,
      additionalPrivileges: ['View All Branches', 'Approve Commission Payouts']
    },
    {
      id: 'brk_stf_2',
      staffId: 'STF-BRK-002',
      name: 'Farhan Zaidi',
      email: 'farhan@apexrealty.com',
      mobile: '+971 50 882 1928',
      employeeId: 'EMP-BRK-02',
      roleId: 'role_branch_manager_broker',
      roleName: 'Territory Sales Director',
      branchId: 'branch_brk_dubai',
      branchName: 'Channel Partner OS (Dubai)',
      designation: 'Director of Luxury Sales (Dubai)',
      accountStatus: 'Active',
      invitationStatus: 'Accepted',
      accountAccess: true,
      additionalPrivileges: ['Assign Inbound Leads', 'Approve Viewing Trips']
    }
  ],
  seeder: {
    endpoint: '/api/real-estate/broker/seed-mock',
    resetParam: '?reset=true',
    successNotice: 'Channel Partner OS demo listings, active clients, viewing tours, and commissions loaded successfully.'
  },
  telemetry: {
    category: 'BROKER_OS',
    label: 'Real Estate Brokerage Operations'
  }
};

