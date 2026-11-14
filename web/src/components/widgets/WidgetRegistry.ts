import React from 'react';
import { IndustryVerticalId } from '@/config/verticals/types';

export type WidgetSize = 'sm' | 'md' | 'lg';
export type WidgetCategory = 'kpi' | 'operations' | 'analytics';

export interface WidgetDefinition {
  id: string;
  title: string;
  sublabel: string;
  category: WidgetCategory;
  vertical: IndustryVerticalId;
  iconName: string;
  supportedSizes: WidgetSize[];
  defaultSize: WidgetSize;
  isStaffDefault: boolean;
  isSuperAdminOnly: boolean;
  isMultiBranchOnly?: boolean;
  isCustomPlanOnly?: boolean;
  description: string;
}

export interface UserWidgetConfig {
  id: string;
  size: WidgetSize;
  stackId?: string; // Group ID if combined in an Apple Smart Stack
  stackOrder?: number;
}

export const WIDGET_REGISTRY: Record<string, WidgetDefinition> = {
  // ─────────────────────────────────────────────────────────────────────────────
  // 1. CLINIC OS (DENTAL & PRACTICE MANAGEMENT)
  // ─────────────────────────────────────────────────────────────────────────────
  clinic_visits_appointments: {
    id: 'clinic_visits_appointments',
    title: 'Visits & Appointments',
    sublabel: 'Daily scheduled patient flow',
    category: 'kpi',
    vertical: 'dental',
    iconName: 'Calendar',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Track today’s completed, in-chair, pending, and cancelled consultations in real time.'
  },
  clinic_patient_checkins: {
    id: 'clinic_patient_checkins',
    title: 'Patient Check-Ins',
    sublabel: 'Front-desk intake velocity',
    category: 'kpi',
    vertical: 'dental',
    iconName: 'Users',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Monitor waiting room arrivals, check-in conversion, and average lounge wait times.'
  },
  clinic_clinical_production: {
    id: 'clinic_clinical_production',
    title: 'Clinical Production',
    sublabel: 'Gross billable treatment value',
    category: 'kpi',
    vertical: 'dental',
    iconName: 'FileText',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Executive view of treatment plans delivered and gross production billed vs target.'
  },
  clinic_collections_received: {
    id: 'clinic_collections_received',
    title: 'Collections Received',
    sublabel: 'Realized clinical cashflow',
    category: 'kpi',
    vertical: 'dental',
    iconName: 'Banknote',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Cleared collections across UPI, credit card, cash, and health insurance realization.'
  },
  clinic_operatory_telemetry: {
    id: 'clinic_operatory_telemetry',
    title: 'Operatory Chair Telemetry',
    sublabel: 'Chairs 1-4 real-time occupancy',
    category: 'operations',
    vertical: 'dental',
    iconName: 'Activity',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Real-time telemetry showing active procedures, doctor occupancy, and chair turnover.'
  },
  clinic_hygiene_recalls: {
    id: 'clinic_hygiene_recalls',
    title: 'Hygiene & Recalls Radar',
    sublabel: '6-month preventive visits due',
    category: 'operations',
    vertical: 'dental',
    iconName: 'Smile',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Patients overdue for routine cleaning with one-tap automated WhatsApp recall dispatch.'
  },
  clinic_production_trend: {
    id: 'clinic_production_trend',
    title: 'Production vs Collections Trend',
    sublabel: 'Weekly velocity curve',
    category: 'analytics',
    vertical: 'dental',
    iconName: 'TrendingUp',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Multi-series curve charting billed treatments against incoming collections.'
  },
  clinic_doctor_split_payouts: {
    id: 'clinic_doctor_split_payouts',
    title: 'Associate Doctor Splits',
    sublabel: 'Consultant commission liabilities',
    category: 'analytics',
    vertical: 'dental',
    iconName: 'PieChart',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Real-time breakdown of associate dentist production and calculated payout commissions.'
  },
  clinic_lab_cases_tracker: {
    id: 'clinic_lab_cases_tracker',
    title: 'Dental Lab Orders',
    sublabel: 'Crowns, aligners & prosthetics',
    category: 'operations',
    vertical: 'dental',
    iconName: 'ShieldAlert',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Track external dental lab delivery dates, impressions in transit, and trial fittings.'
  },
  clinic_cross_branch_leaderboard: {
    id: 'clinic_cross_branch_leaderboard',
    title: 'Multi-Branch Clinical Comparison',
    sublabel: 'Pro & Enterprise Multi-Branch',
    category: 'analytics',
    vertical: 'dental',
    iconName: 'Building',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'lg',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    isMultiBranchOnly: true,
    description: 'Consolidated executive radar comparing patient throughput and revenue across all clinic branches.'
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. SALON OS (SALON, SPA & WELLNESS)
  // ─────────────────────────────────────────────────────────────────────────────
  salon_gross_earnings: {
    id: 'salon_gross_earnings',
    title: 'Gross Earnings',
    sublabel: 'Services + retail sales',
    category: 'kpi',
    vertical: 'salon',
    iconName: 'Banknote',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Today’s total salon revenue broken down by styling services and retail merchandise.'
  },
  salon_operating_expenses: {
    id: 'salon_operating_expenses',
    title: 'Operating Expenses',
    sublabel: 'Supplies, station cost & utilities',
    category: 'kpi',
    vertical: 'salon',
    iconName: 'Receipt',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Track daily professional product depletion, stylist commission reserves, and overheads.'
  },
  salon_net_profit: {
    id: 'salon_net_profit',
    title: 'Net Profit & Margins',
    sublabel: 'Real-time margin percentage',
    category: 'kpi',
    vertical: 'salon',
    iconName: 'TrendingUp',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Real-time profit realization after deducting station expenses and commissions.'
  },
  salon_total_bookings: {
    id: 'salon_total_bookings',
    title: 'Total Bookings & Flow',
    sublabel: 'Completed, in-chair & upcoming',
    category: 'kpi',
    vertical: 'salon',
    iconName: 'Calendar',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Overview of all salon appointments today with on-time start velocity.'
  },
  salon_avg_waiting_time: {
    id: 'salon_avg_waiting_time',
    title: 'Lounge Waiting Time',
    sublabel: 'Check-in to station seating',
    category: 'kpi',
    vertical: 'salon',
    iconName: 'Clock',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Monitor walk-in and booked client wait times in the reception lounge.'
  },
  salon_chair_utilization: {
    id: 'salon_chair_utilization',
    title: 'Styling Station Utilization',
    sublabel: 'Stations 1-6 & wash basins',
    category: 'operations',
    vertical: 'salon',
    iconName: 'Scissors',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Live occupancy map of haircut chairs, wash stations, and aesthetic treatment rooms.'
  },
  salon_rebook_retention_prompt: {
    id: 'salon_rebook_retention_prompt',
    title: 'Re-Booking Retention Prompt',
    sublabel: 'Departing clients without booking',
    category: 'operations',
    vertical: 'salon',
    iconName: 'Users',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Alerts front-desk staff to offer future appointments to clients checking out now.'
  },
  salon_stylist_leaderboard: {
    id: 'salon_stylist_leaderboard',
    title: 'Stylist Performance Tally',
    sublabel: 'Revenue & client satisfaction',
    category: 'analytics',
    vertical: 'salon',
    iconName: 'Sparkles',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Ranking of master stylists and juniors by services completed and commission tiers.'
  },
  salon_retail_product_depletion: {
    id: 'salon_retail_product_depletion',
    title: 'Retail & Backbar Inventory',
    sublabel: 'Low stock warnings',
    category: 'operations',
    vertical: 'salon',
    iconName: 'Package',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Warns when essential shampoos, developer bottles, and keratin treatments drop below threshold.'
  },
  salon_cross_branch_footfall: {
    id: 'salon_cross_branch_footfall',
    title: 'Cross-Branch Salon Footfall',
    sublabel: 'Pro & Enterprise Multi-Branch',
    category: 'analytics',
    vertical: 'salon',
    iconName: 'Building',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'lg',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    isMultiBranchOnly: true,
    description: 'Executive comparison of chair turnover and service billing across all branch locations.'
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // 3. DEVELOPER OS (REAL ESTATE DEVELOPERS & BUILDERS)
  // ─────────────────────────────────────────────────────────────────────────────
  dev_developer_units: {
    id: 'dev_developer_units',
    title: 'Developer Units Inventory',
    sublabel: 'Available vs booked/sold',
    category: 'kpi',
    vertical: 'developer_os',
    iconName: 'Building2',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Track real-time unit releases, blocked inventory, and booked apartments across phases.'
  },
  dev_absorption_velocity: {
    id: 'dev_absorption_velocity',
    title: 'Monthly Absorption Rate',
    sublabel: 'Units sold per month',
    category: 'kpi',
    vertical: 'developer_os',
    iconName: 'Activity',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Sales velocity benchmark measuring unit take-up rate against construction milestones.'
  },
  dev_active_crm_inquiries: {
    id: 'dev_active_crm_inquiries',
    title: 'Active Buyer Inquiries',
    sublabel: 'High-intent CRM leads',
    category: 'kpi',
    vertical: 'developer_os',
    iconName: 'Users',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Incoming investor and homeowner inquiries with SLA response time tracking.'
  },
  dev_site_visits_tour: {
    id: 'dev_site_visits_tour',
    title: 'Site Visits & Model Tours',
    sublabel: 'Walkthroughs scheduled today',
    category: 'kpi',
    vertical: 'developer_os',
    iconName: 'Calendar',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Scheduled site walkthroughs and show-apartment visits for verified buyers.'
  },
  dev_total_pipeline_value: {
    id: 'dev_total_pipeline_value',
    title: 'Gross Booking Pipeline',
    sublabel: 'Total inventory in negotiation',
    category: 'kpi',
    vertical: 'developer_os',
    iconName: 'TrendingUp',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Aggregated rupee valuation of active booking forms and token payments in flight.'
  },
  dev_recent_units_inventory_grid: {
    id: 'dev_recent_units_inventory_grid',
    title: 'Floor Plate Inventory Matrix',
    sublabel: 'Interactive unit stacking plan',
    category: 'operations',
    vertical: 'developer_os',
    iconName: 'Layers',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Visual grid displaying unit status (Available, Tokened, Sold) floor by floor.'
  },
  dev_construction_milestone_meter: {
    id: 'dev_construction_milestone_meter',
    title: 'Construction Slabs Progress',
    sublabel: 'Slab completion vs target',
    category: 'analytics',
    vertical: 'developer_os',
    iconName: 'HardHat',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Civil engineering milestone progress bar tracked against RERA delivery dates.'
  },
  dev_rera_escrow_balances: {
    id: 'dev_rera_escrow_balances',
    title: 'RERA Escrow & Compliance',
    sublabel: 'Bank regulatory reserve balance',
    category: 'analytics',
    vertical: 'developer_os',
    iconName: 'ShieldCheck',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Monitors designated escrow accounts, milestone disbursements, and statutory balances.'
  },
  dev_channel_partner_pipeline: {
    id: 'dev_channel_partner_pipeline',
    title: 'Channel Partner Bookings',
    sublabel: 'Top brokerage agencies',
    category: 'operations',
    vertical: 'developer_os',
    iconName: 'Briefcase',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Tracks bookings generated by external real estate brokers with verification status.'
  },
  dev_multi_project_portfolio: {
    id: 'dev_multi_project_portfolio',
    title: 'Multi-Project Master Portfolio',
    sublabel: 'Custom Enterprise Plan',
    category: 'analytics',
    vertical: 'developer_os',
    iconName: 'Building',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'lg',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    isCustomPlanOnly: true,
    description: 'Consolidated developer cockpit governing multiple land parcels, projects, and special purpose entities.'
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // 4. BROKER OS (REAL ESTATE AGENCIES & BROKERAGES)
  // ─────────────────────────────────────────────────────────────────────────────
  broker_active_leads: {
    id: 'broker_active_leads',
    title: 'Active CRM Inquiries',
    sublabel: 'Buyer inquiries in negotiation',
    category: 'kpi',
    vertical: 'broker_os',
    iconName: 'Users',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Active buyers and tenants looking for residential or commercial properties.'
  },
  broker_today_showings: {
    id: 'broker_today_showings',
    title: 'Site Visits & Showings',
    sublabel: 'Property walkthroughs today',
    category: 'kpi',
    vertical: 'broker_os',
    iconName: 'Calendar',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Scheduled property walkthroughs with buyer contact details and lockbox codes.'
  },
  broker_gross_brokerage_revenue: {
    id: 'broker_gross_brokerage_revenue',
    title: 'Gross Brokerage Revenue',
    sublabel: 'Commission bookings this month',
    category: 'kpi',
    vertical: 'broker_os',
    iconName: 'Banknote',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Total brokerage commission invoiced across primary developer sales and resales.'
  },
  broker_payout_clearances: {
    id: 'broker_payout_clearances',
    title: 'Developer Payout Clearance',
    sublabel: 'Cleared vs pending commissions',
    category: 'kpi',
    vertical: 'broker_os',
    iconName: 'CheckCircle2',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Percentage of earned builder commissions cleared into the agency operating account.'
  },
  broker_total_pipeline_value: {
    id: 'broker_total_pipeline_value',
    title: 'Total Deal Pipeline',
    sublabel: 'Gross property deal value',
    category: 'kpi',
    vertical: 'broker_os',
    iconName: 'TrendingUp',
    supportedSizes: ['sm', 'md', 'lg'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Total capital value of properties currently under negotiation or letter of intent.'
  },
  broker_live_deal_negotiations: {
    id: 'broker_live_deal_negotiations',
    title: 'Live Deal Negotiations',
    sublabel: 'Token & closing stage deals',
    category: 'operations',
    vertical: 'broker_os',
    iconName: 'FileSpreadsheet',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Deals approaching closing with buyer bid, seller counter-offer, and token advance.'
  },
  broker_inventory_hot_picks: {
    id: 'broker_inventory_hot_picks',
    title: 'Hot Inventory & Exclusive Mandates',
    sublabel: 'Highest commission mandates',
    category: 'operations',
    vertical: 'broker_os',
    iconName: 'Sparkles',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: true,
    isSuperAdminOnly: false,
    description: 'Exclusive properties with premium developer commissions and fast closing velocity.'
  },
  broker_agent_closing_leaderboard: {
    id: 'broker_agent_closing_leaderboard',
    title: 'Agent Closing Leaderboard',
    sublabel: 'Team volume & conversion rank',
    category: 'analytics',
    vertical: 'broker_os',
    iconName: 'Award',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'md',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Rankings of real estate agents by deal volume closed, commission generated, and lead SLA.'
  },
  broker_marketing_lead_roi: {
    id: 'broker_marketing_lead_roi',
    title: 'Lead Acquisition ROI',
    sublabel: 'Cost per lead & conversion rate',
    category: 'analytics',
    vertical: 'broker_os',
    iconName: 'Target',
    supportedSizes: ['sm', 'md'],
    defaultSize: 'sm',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    description: 'Tracks ad spend efficiency across property portals, Meta campaigns, and referrals.'
  },
  broker_multi_office_network: {
    id: 'broker_multi_office_network',
    title: 'Multi-City Brokerage Network',
    sublabel: 'Custom Enterprise Plan',
    category: 'analytics',
    vertical: 'broker_os',
    iconName: 'Building',
    supportedSizes: ['md', 'lg'],
    defaultSize: 'lg',
    isStaffDefault: false,
    isSuperAdminOnly: true,
    isCustomPlanOnly: true,
    description: 'Enterprise multi-city cockpit governing broker agents across regional hubs.'
  }
};

/**
 * Returns the default active widget configuration for a specific OS vertical and role.
 */
export function getDefaultWidgetsForVertical(
  vertical: IndustryVerticalId,
  isSuperAdmin: boolean = false
): UserWidgetConfig[] {
  const configs: UserWidgetConfig[] = [];

  const allWidgets = Object.values(WIDGET_REGISTRY).filter((w) => w.vertical === vertical);

  // 1. Staff Defaults (Visible to both Staff and Super Admin)
  const staffDefaults = allWidgets.filter((w) => w.isStaffDefault);
  staffDefaults.forEach((w) => {
    configs.push({
      id: w.id,
      size: w.defaultSize
    });
  });

  // 2. Super Admin Additional Defaults
  if (isSuperAdmin) {
    const adminDefaults = allWidgets.filter((w) => w.isSuperAdminOnly && !w.isMultiBranchOnly && !w.isCustomPlanOnly);
    adminDefaults.forEach((w) => {
      configs.push({
        id: w.id,
        size: w.defaultSize
      });
    });
  }

  return configs;
}

/**
 * Returns all available widgets for an OS vertical, filtered by user capabilities.
 */
export function getAvailableWidgetsForVertical(
  vertical: IndustryVerticalId,
  isSuperAdmin: boolean = false,
  isMultiBranch: boolean = false,
  isCustomPlan: boolean = false
): WidgetDefinition[] {
  return Object.values(WIDGET_REGISTRY).filter((w) => {
    if (w.vertical !== vertical) return false;
    if (w.isSuperAdminOnly && !isSuperAdmin) return false;
    return true;
  });
}
