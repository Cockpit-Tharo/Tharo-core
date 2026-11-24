import React from 'react';
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  Building2,
  FileCheck,
  Receipt,
  Sparkles,
  KeyRound,
  ShieldCheck,
  BrainCircuit
} from 'lucide-react';
import { VerticalConfig } from './types';
import { Compass as VastuCompassIcon, PenTool as VastuBuilderIcon } from 'lucide-react';

export const brokerConfig: VerticalConfig = {
  id: 'broker_os',
  tabKey: 'broker_os',
  displayName: 'Broker OS',
  shortName: 'Broker',
  tagline: 'Real Estate Brokerage, Agency & Mandate Operating System',
  accentColor: 'amber',
  terminology: {
    orgLabel: 'Real Estate Agency / Brokerage',
    orgLabelFull: 'Licensed Real Estate Brokerage Firm & Advisory',
    orgDescription: 'Resale listings, primary developer mandates, buyer CRM, viewing logistics, and split commissions.',
    orgEntityNameDefault: 'Apex Realty Advisory & Brokerage LLC',
    unitLabel: 'Property Listing',
    unitLabelPlural: 'Property Listings',
    customerLabel: 'Buyer / Tenant Prospect',
    customerLabelPlural: 'Buyers & Tenants',
    staffLabel: 'Broker / Property Consultant',
    staffLabelPlural: 'Brokers & Property Consultants',
    leadStaffDesignation: 'Principal Broker & Managing Partner',
    licenseLabel: 'RERA Broker Registration / DLD ORN No',
    licensePlaceholder: 'MH-RERA-A51800012345 / DLD-ORN-18290',
    presenceInOfficeLabel: 'In Field / On Viewing'
  },
  navGroupTitle: 'Brokerage Operations',
  navPages: [
    { id: 'dashboard', label: 'Brokerage Cockpit', sublabel: 'Pipeline, Closings & Velocity', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'properties', label: 'Market Listings', sublabel: 'Resale, Direct & Off-Plan', icon: <Building2 className="w-4 h-4" /> },
    { id: 'leads', label: 'Buyers & Tenants', sublabel: 'CRM, Requirements & Matching', icon: <Users className="w-4 h-4" /> },
    { id: 'deals', label: 'Deals & Negotiations', sublabel: 'Kanban, Offers & Tokens', icon: <FileCheck className="w-4 h-4" /> },
    { id: 'site_visits', label: 'Viewing Tours', sublabel: 'Schedule, Chauffeur & Notes', icon: <CalendarDays className="w-4 h-4" /> },
    { id: 'commissions', label: 'Commissions & Splits', sublabel: 'Agent Splits, TDS & Payouts', icon: <Receipt className="w-4 h-4" /> },
    { id: 'rental_mgmt', label: 'Rental & Leases', sublabel: 'Ejari, Rent Arrears & Renewals', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'marketing', label: 'Portals & Ads', sublabel: '99acres, Bayut & Meta Ads', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'deal_room', label: 'KYC & Legal Room', sublabel: 'Title Search & Token Agreements', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'intelligence', label: 'Pipo AI Closer', sublabel: 'Requirement Matcher & Copilot', icon: <BrainCircuit className="w-4 h-4" /> },
    { id: 'vastu_analyse', label: 'Analyse Floor Plan', sublabel: 'Vastu Geometry & Compliance', icon: <VastuCompassIcon className="w-4 h-4" />, href: '/broker/vastu?mode=analysis' },
    { id: 'vastu_builder', label: 'Make Project', sublabel: 'CAD Floor Plan & Vastu Designer', icon: <VastuBuilderIcon className="w-4 h-4" />, href: '/broker/vastu?mode=map-builder' }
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
      name: 'Apex Realty Advisory Worli (Mumbai)',
      code: 'APX-BOM',
      type: 'Flagship Luxury Advisory Desk',
      address: 'Level 14, Altimus Tower, Worli Sea Face, Mumbai, Maharashtra',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      phone: '+91 98200 44110',
      branchManager: 'Rohan Deshmukh',
      unitsCount: 160,
      workingHours: 'Mon-Sat: 09:30 AM - 08:00 PM',
      legalEntityName: 'Apex Realty Advisors LLP',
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
      name: 'Apex Real Estate Marina Plaza (Dubai)',
      code: 'APX-DXB',
      type: 'International Prime Brokerage Hub',
      address: 'Suite 2102, Marina Plaza, Dubai Marina, Dubai, UAE',
      city: 'Dubai',
      state: 'Dubai',
      country: 'UAE',
      phone: '+971 4 456 9900',
      branchManager: 'Farhan Zaidi',
      unitsCount: 95,
      workingHours: 'Mon-Sat: 09:00 AM - 07:00 PM',
      legalEntityName: 'Apex Real Estate Brokers LLC',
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
      branchName: 'Apex Real Estate Marina Plaza (Dubai)',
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
    successNotice: 'Broker OS demo listings, active buyers, viewing tours, and commissions loaded successfully.'
  },
  telemetry: {
    category: 'BROKER_OS',
    label: 'Real Estate Brokerage Operations'
  }
};

