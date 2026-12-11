import mongoose from 'mongoose';
import Tenant, {
  DemoDatasetSize,
  DemoOsVertical,
  normalizeDemoSize,
  setTenantSeedMode
} from '../tenant/Tenant';
import User from '../auth/User';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import MetaTemplate, { TemplateCategory, TemplateStatus } from '../templates/MetaTemplate';
import BroadcastCampaign, { CampaignStatus } from '../campaign/BroadcastCampaign';
import Workflow from '../automation/Workflow';
import WorkspaceRole, { WorkspaceRoleVertical } from '../../models/WorkspaceRole';

export interface SharedSeedResult {
  vertical: DemoOsVertical;
  size: DemoDatasetSize;
  customersCount: number;
  messagesCount: number;
  templatesCount: number;
  campaignsCount: number;
  workflowsCount: number;
  rolesCount: number;
}

const PHONE_PREFIX_BY_OS: Record<DemoOsVertical, string> = {
  dental: '+91981000',
  salon: '+91982000',
  developer_os: '+91983000',
  broker_os: '+91984000'
};

const TEMPLATE_PREFIX_BY_OS: Record<DemoOsVertical, string> = {
  dental: 'dental_',
  salon: 'salon_',
  developer_os: 'dev_',
  broker_os: 'brk_'
};

async function resolveTenantContext(rawTenantId: string): Promise<{
  tenantObjId: mongoose.Types.ObjectId;
  tenantIdStr: string;
}> {
  let tenantDoc: any = null;
  if (rawTenantId && mongoose.Types.ObjectId.isValid(rawTenantId)) {
    tenantDoc = await Tenant.findById(rawTenantId).select('_id slug').lean();
  }
  if (!tenantDoc && rawTenantId) {
    tenantDoc = await Tenant.findOne({ slug: rawTenantId }).select('_id slug').lean();
  }
  if (!tenantDoc) {
    tenantDoc = await Tenant.findOne({ slug: 'tharo-demo' }).select('_id slug').lean();
  }
  const resolvedId = tenantDoc?._id
    ? new mongoose.Types.ObjectId(String(tenantDoc._id))
    : mongoose.Types.ObjectId.isValid(rawTenantId)
      ? new mongoose.Types.ObjectId(rawTenantId)
      : new mongoose.Types.ObjectId();

  return {
    tenantObjId: resolvedId,
    tenantIdStr: resolvedId.toString()
  };
}

function buildRoleSpecs(
  tenantId: string,
  vertical: WorkspaceRoleVertical,
  size: DemoDatasetSize
) {
  const fullByVertical: Record<WorkspaceRoleVertical, any[]> = {
    dental: [
      {
        tenantId,
        vertical: 'dental',
        roleId: 'role_super_admin',
        name: 'Super Admin',
        description: 'Full Dental OS governance across branches, clinical billing, compliance, and audit logs.',
        roleScope: 'Organisation',
        branchScope: 'All Branches',
        assignedCount: 1,
        permissions: {
          'Patients Management': { View: true, Create: true, Edit: true, Delete: true, Approve: true, Export: true, Manage: true },
          'Appointments & Queue': { View: true, Create: true, Edit: true, Delete: true, Approve: true, Manage: true },
          'Audit & System Logs': { View: true, Edit: true, Manage: true }
        },
        additionalPrivileges: [
          'View All Branches', 'Create Branches', 'Edit Branches', 'Manage Branch Access',
          'Invite Administrators', 'Invite Staff', 'Assign Roles', 'Delegate Permissions',
          'Approve Refunds', 'Approve Discounts', 'Export Patient Data', 'Access Financial Reports',
          'Manage Clinic Settings', 'View Audit & Logs', 'Edit Audit & Logs'
        ],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical: 'dental',
        roleId: 'role_branch_admin',
        name: 'Branch Admin',
        description: 'Operates assigned clinic floor, doctor scheduling, and stock requisitions.',
        roleScope: 'Branch',
        branchScope: 'Assigned Branch',
        assignedCount: 2,
        permissions: {
          'Patients Management': { View: true, Create: true, Edit: true },
          'Appointments & Queue': { View: true, Create: true, Edit: true, Manage: true },
          'Billing & Payments': { View: true, Create: true, Edit: true }
        },
        additionalPrivileges: ['Manage Branch Access', 'Approve Discounts'],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical: 'dental',
        roleId: 'role_doctor',
        name: 'Senior Dentist',
        description: 'Odontogram charting, digital prescriptions, clinical media, and treatment plan approvals.',
        roleScope: 'Branch',
        branchScope: 'All Branches',
        assignedCount: 5,
        permissions: {
          'Clinical Notes & EMR': { View: true, Create: true, Edit: true, Approve: true },
          'Treatment Plans': { View: true, Create: true, Edit: true, Approve: true },
          'Prescriptions & Rx': { View: true, Create: true, Edit: true }
        },
        additionalPrivileges: ['Clinical Sign-Off', 'Export Patient Data'],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical: 'dental',
        roleId: 'role_receptionist',
        name: 'Front Desk Coordinator',
        description: 'Patient check-in, chair triage, WhatsApp bookings, and GST collection.',
        roleScope: 'Branch',
        branchScope: 'Assigned Branch',
        assignedCount: 3,
        permissions: {
          'Appointments & Queue': { View: true, Create: true, Edit: true },
          'Billing & Payments': { View: true, Create: true }
        },
        additionalPrivileges: [],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical: 'dental',
        roleId: 'role_accountant',
        name: 'Accountant & TPA Desk',
        description: 'GST invoice ledgers, insurance TPA claims, vendor settlements, and payroll approval.',
        roleScope: 'Organisation',
        branchScope: 'All Branches',
        assignedCount: 1,
        permissions: {
          'Billing & Payments': { View: true, Create: true, Edit: true, Approve: true, Export: true },
          'Insurance Claims': { View: true, Create: true, Edit: true, Approve: true }
        },
        additionalPrivileges: ['Approve Refunds', 'Access Financial Reports'],
        isSystemDefault: true,
        isActive: true
      }
    ],
    salon: [
      {
        tenantId,
        vertical: 'salon',
        roleId: 'role_super_admin',
        name: 'Studio Director',
        description: 'Full Salon & Spa OS access across locations, POS checkout, commission payroll, and audit logs.',
        roleScope: 'Organisation',
        branchScope: 'All Branches',
        assignedCount: 1,
        permissions: {
          'Client Management (CRM)': { View: true, Create: true, Edit: true, Manage: true },
          'Point of Sale (POS)': { View: true, Create: true, Edit: true, Approve: true, Manage: true },
          'Audit & System Logs': { View: true, Edit: true, Manage: true }
        },
        additionalPrivileges: [
          'View All Branches', 'Create Branches', 'Approve Refunds',
          'Approve Discounts', 'Access Financial Reports', 'View Audit & Logs', 'Edit Audit & Logs'
        ],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical: 'salon',
        roleId: 'role_salon_manager',
        name: 'Salon Floor Manager',
        description: 'Station roster, retail & backbar stock audits, waitlist dispatch, and daily POS tally.',
        roleScope: 'Branch',
        branchScope: 'Assigned Branch',
        assignedCount: 3,
        permissions: {
          'Appointments & Schedule': { View: true, Create: true, Edit: true, Manage: true },
          'Retail & Backbar Inventory': { View: true, Create: true, Edit: true }
        },
        additionalPrivileges: ['Approve Discounts', 'Access Financial Reports'],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical: 'salon',
        roleId: 'role_senior_stylist',
        name: 'Creative Stylist & Colorist',
        description: 'Manages chair queue, digital patch-test waivers, color formulas, and add-on retail.',
        roleScope: 'Branch',
        branchScope: 'Assigned Branch',
        assignedCount: 6,
        permissions: {
          'Appointments & Schedule': { View: true, Edit: true },
          'Digital Consultation Forms': { View: true, Create: true }
        },
        additionalPrivileges: [],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical: 'salon',
        roleId: 'role_front_desk_salon',
        name: 'Concierge & Front Desk',
        description: 'Guest reception, WhatsApp booking confirmations, wallet top-ups, and invoice checkout.',
        roleScope: 'Branch',
        branchScope: 'Assigned Branch',
        assignedCount: 2,
        permissions: {
          'Appointments & Schedule': { View: true, Create: true, Edit: true },
          'Point of Sale (POS)': { View: true, Create: true }
        },
        additionalPrivileges: [],
        isSystemDefault: true,
        isActive: true
      }
    ],
    developer_os: [
      {
        tenantId,
        vertical: 'developer_os',
        roleId: 'role_dev_managing_director',
        name: 'Managing Director',
        description: 'Full Developer OS governance across RERA projects, demand milestones, escrow, and audit logs.',
        roleScope: 'Organisation',
        branchScope: 'All Projects',
        assignedCount: 1,
        permissions: {
          'Project Master & RERA': { View: true, Create: true, Edit: true, Approve: true, Manage: true },
          'Demand Notes & Escrow': { View: true, Create: true, Edit: true, Approve: true, Manage: true },
          'Audit & System Logs': { View: true, Edit: true, Manage: true }
        },
        additionalPrivileges: [
          'View All Branches', 'Assign Roles', 'Delegate Permissions',
          'Approve Discounts', 'Access Financial Reports', 'View Audit & Logs', 'Edit Audit & Logs'
        ],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical: 'developer_os',
        roleId: 'role_developer_director',
        name: 'Director of Developer Sales',
        description: 'Controls tower pricing sheets, unit hold approvals, and channel partner allocations.',
        roleScope: 'Organisation',
        branchScope: 'All Projects',
        assignedCount: 2,
        permissions: {
          'Tower & Unit Inventory': { View: true, Create: true, Edit: true, Manage: true },
          'Channel Partner Desk': { View: true, Create: true, Edit: true }
        },
        additionalPrivileges: ['Approve Special Discounts'],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical: 'developer_os',
        roleId: 'role_rera_crm_lead',
        name: 'CRM & Escrow Controller',
        description: 'Issues construction-linked demand notes, verifies 70% RERA escrow reconciliation, and BBA execution.',
        roleScope: 'Branch',
        branchScope: 'Assigned Project',
        assignedCount: 3,
        permissions: {
          'Demand Notes & Escrow': { View: true, Create: true, Edit: true },
          'Allotment & BBA': { View: true, Create: true, Edit: true }
        },
        additionalPrivileges: ['Access Financial Reports'],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical: 'developer_os',
        roleId: 'role_project_engineer',
        name: 'QA & Possession Engineer',
        description: 'Certifies civil milestones and manages unit snag rectification prior to handover.',
        roleScope: 'Branch',
        branchScope: 'Assigned Project',
        assignedCount: 4,
        permissions: {
          'Construction Milestones': { View: true, Edit: true },
          'Site Snags & Possession': { View: true, Create: true, Edit: true }
        },
        additionalPrivileges: [],
        isSystemDefault: true,
        isActive: true
      }
    ],
    broker_os: [
      {
        tenantId,
        vertical: 'broker_os',
        roleId: 'role_principal_broker',
        name: 'Principal Broker',
        description: 'Full Broker OS authority across mandates, co-broking splits, GST/TDS commission ledger, and audit logs.',
        roleScope: 'Organisation',
        branchScope: 'All Desks',
        assignedCount: 1,
        permissions: {
          'Commission Splits & Payouts': { View: true, Create: true, Edit: true, Approve: true, Manage: true },
          'Mandates & Deal Room': { View: true, Create: true, Edit: true, Manage: true },
          'Audit & System Logs': { View: true, Edit: true, Manage: true }
        },
        additionalPrivileges: [
          'View All Branches', 'Assign Roles', 'Approve Commission Payouts',
          'Access Financial Reports', 'View Audit & Logs', 'Edit Audit & Logs'
        ],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical: 'broker_os',
        roleId: 'role_sales_director_broker',
        name: 'Territory Sales Director',
        description: 'Supervises luxury mandates, owner unmask approvals, and buyer walkthrough velocity.',
        roleScope: 'Branch',
        branchScope: 'Assigned Desk',
        assignedCount: 2,
        permissions: {
          'Buyer Leads & Walkthroughs': { View: true, Create: true, Edit: true, Manage: true },
          'Co-Broking & Splits': { View: true, Create: true, Edit: true }
        },
        additionalPrivileges: ['Approve Commission Payouts'],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical: 'broker_os',
        roleId: 'role_senior_advisor',
        name: 'Senior Property Advisor',
        description: 'Manages buyer matches, developer tagging locks, and 11-month Leave & License leases.',
        roleScope: 'Branch',
        branchScope: 'Assigned Desk',
        assignedCount: 5,
        permissions: {
          'Buyer Leads & Walkthroughs': { View: true, Create: true, Edit: true },
          'Lease & Portfolio Desk': { View: true, Create: true, Edit: true }
        },
        additionalPrivileges: [],
        isSystemDefault: true,
        isActive: true
      },
      {
        tenantId,
        vertical: 'broker_os',
        roleId: 'role_accounts_broker',
        name: 'Commission & GST Controller',
        description: 'Tracks developer invoice tranches, TDS Sec 194H reconciliation, and agent payout disbursal.',
        roleScope: 'Organisation',
        branchScope: 'All Desks',
        assignedCount: 1,
        permissions: {
          'Commission Splits & Payouts': { View: true, Edit: true, Approve: true }
        },
        additionalPrivileges: ['Access Financial Reports'],
        isSystemDefault: true,
        isActive: true
      }
    ]
  };

  const list = fullByVertical[vertical];
  const targetCount = size === 'medium' ? 10 : 100;
  const roles: any[] = [];
  for (let i = 0; i < targetCount; i++) {
    const src = list[i % list.length];
    roles.push({
      ...src,
      roleId: i < list.length ? src.roleId : `${src.roleId}_${i + 1}`,
      name: i < list.length ? src.name : `${src.name} Tier ${i + 1}`
    });
  }
  return roles;
}

const FIRST_NAMES_IN = [
  'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan', 'Krishna', 'Ishaan',
  'Diya', 'Ananya', 'Aadhya', 'Pari', 'Saanvi', 'Anvi', 'Myra', 'Riya', 'Kavya', 'Navya',
  'Rohan', 'Siddharth', 'Karan', 'Vikram', 'Nikhil', 'Meera', 'Priya', 'Sneha', 'Pooja', 'Neha',
  'Tariq', 'Zaid', 'Elena', 'Rajesh', 'Deepak', 'Shruti', 'Manish', 'Nandini', 'Harsh', 'Komal',
  'Pranav', 'Divya', 'Gaurav', 'Tanya', 'Kunal'
];

const LAST_NAMES_IN = [
  'Sharma', 'Menon', 'Nair', 'Patel', 'Deshmukh', 'Kulkarni', 'Iyer', 'Verma', 'Kapoor', 'Rao',
  'Malhotra', 'Sundaram', 'Gupta', 'Sen', 'Chopra', 'Hegde', 'Goenka', 'Al-Mansoor', 'Rostova', 'Kurian'
];

function buildOsCustomers(vertical: DemoOsVertical, size: DemoDatasetSize) {
  const prefix = PHONE_PREFIX_BY_OS[vertical];
  const count = size === 'medium' ? 10 : 100;
  const now = Date.now();
  const min = 60 * 1000;
  const hr = 60 * min;
  const day = 24 * hr;

  const presetsByOs: Record<
    DemoOsVertical,
    Array<{
      name: string;
      stage: string;
      queue: string;
      channel: string;
      tags: string[];
      cf: Record<string, string>;
      inbound: string;
      outbound: string;
    }>
  > = {
    dental: [
      { name: 'Ajith Kumar P', stage: 'in_treatment', queue: 'Endodontics', channel: 'Calicut Flagship Clinic', tags: ['dental', 'rct', 'vip'], cf: { vertical: 'dental', toothNumber: '36', chiefComplaint: 'Molar sensitivity' }, inbound: 'Sensitivity in my lower left molar started again after cold water.', outbound: 'Dr. Manoj reserved Chair 1 today at 11:00 AM for Tooth #36.' },
      { name: 'Priya Menon', stage: 'consultation_booked', queue: 'Prosthodontics', channel: 'Calicut Flagship Clinic', tags: ['dental', 'crown'], cf: { vertical: 'dental', toothNumber: '21', plannedTreatment: 'Zirconia Crown' }, inbound: 'Can you share cost comparison for Zirconia vs E.max crown?', outbound: 'Shared shade A1 crown estimate approved by Dr. Priya.' },
      { name: 'Mohammed Irfan', stage: 'quoted', queue: 'Orthodontics', channel: 'Kochi Studio', tags: ['dental', 'aligners', 'emi'], cf: { vertical: 'dental', plannedTreatment: 'Clear Aligners' }, inbound: 'Interested in 0% EMI aligners at Kochi Panampilly branch.', outbound: 'Saturday 10:30 AM 3D scan confirmed with Dr. Suresh.' },
      { name: 'Meera Nair', stage: 'won', queue: 'Implantology', channel: 'Calicut Flagship Clinic', tags: ['dental', 'implant', 'insurance'], cf: { vertical: 'dental', plannedTreatment: 'Titanium Implant 46' }, inbound: 'Star Health pre-authorization letter received!', outbound: 'Attached pre-auth to INV-DEN-2026-104.' },
      { name: 'Ramesh Gupta', stage: 'new_lead', queue: 'Cosmetic', channel: 'Bangalore Hub', tags: ['dental', 'whitening'], cf: { vertical: 'dental', plannedTreatment: 'Laser Whitening' }, inbound: 'Is laser whitening safe for mild sensitivity?', outbound: 'Yes, we apply desensitizing barrier prior to activation.' },
      { name: 'Lakshmi Devi', stage: 'recall_due', queue: 'Hygiene', channel: 'Kochi Studio', tags: ['dental', 'recall'], cf: { vertical: 'dental', lastRecallMonthsAgo: '6' }, inbound: 'Remind me for my 6-month scaling checkup.', outbound: 'Scheduled ultrasonic scaling recall reminder.' },
      { name: 'Vikramjit Singh', stage: 'post_op', queue: 'Oral Surgery', channel: 'Bangalore Hub', tags: ['dental', 'extraction'], cf: { vertical: 'dental', toothNumber: '48' }, inbound: 'Swelling reduced nicely after wisdom tooth extraction.', outbound: 'Keep cold compresses and see you Friday for suture review.' },
      { name: 'Nandini Rao', stage: 'consultation_booked', queue: 'Cosmetic', channel: 'Bangalore Hub', tags: ['dental', 'veneers', 'vip'], cf: { vertical: 'dental', plannedTreatment: 'Smile Design' }, inbound: 'Sharing frontal smile photo for veneer mockup.', outbound: 'Dr. Anil Verma will share your smile mockup shortly.' }
    ],
    salon: [
      { name: 'Kavita Sundaram', stage: 'booked', queue: 'Color Lounge', channel: 'Bandra Flagship Studio', tags: ['salon', 'vip', 'balayage'], cf: { vertical: 'salon', preferredStylist: 'Zoya Khan', colorFormula: 'Majirel 7.1 + 20V' }, inbound: 'Can we refresh French Balayage Friday 11 AM?', outbound: 'Reserved Chair 1 with Zoya Khan Friday at 11:00 AM.' },
      { name: 'Ananya Sharma', stage: 'consultation_booked', queue: 'Skin & Aesthetics', channel: 'Bandra Flagship Studio', tags: ['salon', 'facial', 'gold'], cf: { vertical: 'salon', preferredStylist: 'Priya Nair' }, inbound: 'Signed digital facial consent form from mobile.', outbound: 'Received signed waiver! Spa Suite 1 prepped at 12:30 PM.' },
      { name: 'Rohan Deshmukh', stage: 'in_chair', queue: 'Grooming Bar', channel: 'Juhu Boutique Spa', tags: ['salon', 'grooming'], cf: { vertical: 'salon', preferredStylist: 'Rahul Verma' }, inbound: 'Does Gentleman Pass cover beard spa + charcoal peel?', outbound: 'Yes Rohan, 6 full cut & beard spa sessions included.' },
      { name: 'Deepika Patel', stage: 'won', queue: 'Bridal Suite', channel: 'Bandra Flagship Studio', tags: ['salon', 'bridal', 'platinum'], cf: { vertical: 'salon', packageName: 'Bridal Radiance Ritual' }, inbound: 'Loved the HD airbrush trial look! Confirm December.', outbound: 'Bridal Suite locked and ₹4,500 wallet privilege added.' },
      { name: 'Vikram Malhotra', stage: 'waitlist_notified', queue: 'Grooming Bar', channel: 'Juhu Boutique Spa', tags: ['salon', 'waitlist'], cf: { vertical: 'salon', favoriteProduct: 'Beard Matte Wax' }, inbound: 'Confirm 6:15 PM cancellation slot + hold Matte Wax.', outbound: 'Station 2 at 6:15 PM confirmed with Rahul Verma.' },
      { name: 'Meenakshi Iyer', stage: 'dormant', queue: 'Hair Therapy', channel: 'Powai Express Bar', tags: ['salon', 'keratin', 'at_risk'], cf: { vertical: 'salon', lastService: 'Keratin Spa' }, inbound: 'When should I book my next keratin refresh?', outbound: 'Sent 12-week smoothing privilege pass.' },
      { name: 'Shruti Kulkarni', stage: 'booked', queue: 'Nail Atelier', channel: 'Powai Express Bar', tags: ['salon', 'nails', 'lashes'], cf: { vertical: 'salon', preferredStylist: 'Ananya Sengupta' }, inbound: 'Can we add BIAB gel overlay tomorrow?', outbound: 'Extended Nail Bar 1 session by 45 mins with Ananya.' },
      { name: 'Arjun Kapoor', stage: 'unsubscribed', queue: 'General', channel: 'Bandra Flagship Studio', tags: ['salon', 'opt_out'], cf: { vertical: 'salon', stopRequested: 'true' }, inbound: 'STOP weekend promo broadcasts.', outbound: 'Paused promotional WhatsApp alerts cleanly.' }
    ],
    developer_os: [
      { name: 'Rajeshwari Deshmukh', stage: 'eoi_paid', queue: 'Direct Tower Sales', channel: 'Skyline Experience Lounge', tags: ['developer_os', 'eoi_vip', 'worli'], cf: { vertical: 'developer_os', project: 'Skyline Elysium Towers', targetUnit: 'A-1404' }, inbound: 'Share Vastu scorecard & payment sheet for A-1404.', outbound: 'Dispatched A-1404 Vastu 94/100 sheet & plinth plan.' },
      { name: 'Al-Mansoor Holdings', stage: 'site_visit_done', queue: 'Dubai NRI Desk', channel: 'Dubai Creek Pavilion', tags: ['developer_os', 'dubai_aed', 'penthouse'], cf: { vertical: 'developer_os', project: 'Creek Horizon Residences', currency: 'AED' }, inbound: 'Confirm DLD Oqood escrow IBAN for 10% deposit.', outbound: 'Uploaded verified DLD escrow letter to Deal Room.' },
      { name: 'Siddharth Goenka', stage: 'negotiation', queue: 'CP Desk', channel: 'Skyline Experience Lounge', tags: ['developer_os', 'cp_tagged', 'demand_due'], cf: { vertical: 'developer_os', cpAgency: 'Knight Frank India' }, inbound: 'Is Form-1 Architect Cert ready for 10th slab demand?', outbound: 'Form-1 Cert attached to Demand Note #DMD-2026-002.' },
      { name: 'Ketan Mehta', stage: 'possession_ready', queue: 'Snag & Possession', channel: 'Azure Bayfront Bandra', tags: ['developer_os', 'snag_closed'], cf: { vertical: 'developer_os', unit: 'BAY-1602' }, inbound: 'Sealant snag resolved. Ready for handover sign-off.', outbound: 'Snag Verified Closed — Saturday handover confirmed.' },
      { name: 'Neha Singhania', stage: 'site_visit_scheduled', queue: 'Direct Tower Sales', channel: 'Skyline Experience Lounge', tags: ['developer_os', 'chauffeur'], cf: { vertical: 'developer_os', pickup: 'Cuffe Parade' }, inbound: 'Confirm Mercedes pickup at 10:30 AM tomorrow.', outbound: 'Chauffeur Suresh assigned for 10:30 AM tour.' },
      { name: 'Prakash Kulkarni', stage: 'society_member', queue: 'Redevelopment', channel: 'Bandra Redevelopment Office', tags: ['developer_os', 'redevelopment'], cf: { vertical: 'developer_os', society: 'Sea Breeze CHS' }, inbound: 'Received Q4 transit rent NEFT credit.', outbound: 'Updated member corpus & transit rent ledger.' },
      { name: 'Rohan Jhaveri', stage: 'new_lead', queue: 'Direct Tower Sales', channel: 'Skyline Experience Lounge', tags: ['developer_os', '2bhk'], cf: { vertical: 'developer_os', budget: '5.5 Cr INR' }, inbound: 'Share 2BHK East-facing floor plans in Tower B.', outbound: 'Sent B-902 & B-1202 carpet floor plans.' },
      { name: 'Sandeep Bedi', stage: 'lost', queue: 'Direct Tower Sales', channel: 'Skyline Experience Lounge', tags: ['developer_os', 'deferred'], cf: { vertical: 'developer_os', status: 'Hold' }, inbound: 'Holding purchase plan for next quarter.', outbound: 'Added to Phase 2 pre-launch priority alerts.' }
    ],
    broker_os: [
      { name: 'Karanvir Malhotra', stage: 'shortlisted', queue: 'South Mumbai Advisory', channel: 'Worli Desk', tags: ['broker_os', 'hot_buyer', 'worli'], cf: { vertical: 'broker_os', budget: '4.5 Cr INR', property: 'PROP-MUM-101' }, inbound: 'Available tomorrow 4 PM for Parkside 3BHK walkthrough?', outbound: 'Key in hand tomorrow 4:00 PM with Vastu report.' },
      { name: 'Elena Rostova', stage: 'offer_made', queue: 'Dubai Advisory', channel: 'Dubai Marina Desk', tags: ['broker_os', 'dubai_aed', 'form_f'], cf: { vertical: 'broker_os', property: 'PROP-DXB-001' }, inbound: 'Ready to execute Form F at AED 3.15M.', outbound: 'Counter-offer AED 3.15M logged in Deal Room.' },
      { name: 'Dr. Ashwin Deshpande', stage: 'walkthrough_done', queue: 'Bandra Resale', channel: 'Bandra West Desk', tags: ['broker_os', 'co_broke', 'bandra'], cf: { vertical: 'broker_os', coBroker: 'PropCraft Advisory' }, inbound: 'Requesting owner Society NOC & carpet sheet.', outbound: '50:50 split verified; sharing NOC & floor plan.' },
      { name: 'Zoya Merchant', stage: 'lease_active', queue: 'Leasing Desk', channel: 'Worli Desk', tags: ['broker_os', 'leave_license'], cf: { vertical: 'broker_os', leaseNumber: 'LL-MUM-2026-14' }, inbound: 'Leave & License e-stamp signed successfully.', outbound: 'Police verification & 5% escalation logged.' },
      { name: 'Vikramaditya Singhania', stage: 'won', queue: 'Primary Mandates', channel: 'Juhu Desk', tags: ['broker_os', 'villa', 'vip'], cf: { vertical: 'broker_os', property: 'PROP-MUM-104' }, inbound: 'Tranche 1 brokerage GST invoice settled.', outbound: 'Uploaded Form 26AS & RERA tagging certificate.' },
      { name: 'Ritu Chopra', stage: 'follow_up', queue: 'Bandra Resale', channel: 'Bandra West Desk', tags: ['broker_os', '99acres'], cf: { vertical: 'broker_os', source: '99acres' }, inbound: 'Notify when garden 2BHK lists under 3.5 Cr.', outbound: 'Configured smart alert on Mandate Matcher.' },
      { name: 'Meridian Wealth', stage: 'new_buyer', queue: 'Commercial Leasing', channel: 'Worli Desk', tags: ['broker_os', 'bkc', 'office'], cf: { vertical: 'broker_os', property: 'PROP-MUM-103' }, inbound: 'Seeking 2,000+ sq.ft plug & play floor in BKC.', outbound: 'Sent One BKC Executive Floor terms & lease sheet.' },
      { name: 'Julian Vance', stage: 'renewal_due', queue: 'Dubai Leasing', channel: 'Dubai Marina Desk', tags: ['broker_os', 'ejari'], cf: { vertical: 'broker_os', ejari: 'EJARI-0126992841' }, inbound: 'Reviewing Ejari renewal notice at Marina Crown.', outbound: 'Shared Ejari renewal draft with 5% market index.' }
    ]
  };

  const baseList = presetsByOs[vertical];
  const statuses: Array<'open' | 'awaiting_reply' | 'resolved' | 'expired'> = ['open', 'awaiting_reply', 'resolved', 'expired'];
  const items: any[] = [];

  for (let i = 0; i < count; i++) {
    const base = baseList[i % baseList.length];
    const numSuffix = String(1001 + i).padStart(4, '0');
    const name = i < baseList.length
      ? base.name
      : `${FIRST_NAMES_IN[i % FIRST_NAMES_IN.length]} ${LAST_NAMES_IN[(i * 3) % LAST_NAMES_IN.length]}`;
    const chatStatus = statuses[i % statuses.length];
    const isWindowOpen = i % 3 !== 2;
    const lastMsgMs = isWindowOpen ? now - ((i * 7 + 15) * min) : now - ((i % 7 + 2) * day);
    const hasOptOut = size === 'large' && i % 15 === 14;
    const isSlaBreached = chatStatus === 'awaiting_reply' || (i % 5 === 1);

    items.push({
      name,
      whatsappName: name.split(' ')[0],
      phone: `${prefix}${numSuffix}`,
      email: `${name.toLowerCase().replace(/[^a-z0-9]/g, '.')}@example.in`,
      ...(i % 3 === 1 ? { metaLeadId: `meta_${vertical}_lg_${i + 1}`, metaAdId: `ad_${vertical}_${(i % 4) + 1}` } : {}),
      channelLabel: base.channel,
      chatStatus: hasOptOut ? 'expired' : chatStatus,
      leadStage: base.stage,
      chatQueue: base.queue,
      tags: [...base.tags],
      lastMessageReceivedAt: new Date(lastMsgMs),
      lastInteraction: new Date(lastMsgMs + 2 * min),
      slaBreached: isSlaBreached && !hasOptOut,
      optOut: hasOptOut,
      customFields: { ...base.cf, vertical, tierIndex: String(i + 1) },
      inboundText: i < baseList.length ? base.inbound : `[${vertical.toUpperCase()} Inquiry #${i + 1}] ${base.inbound}`,
      outboundText: i < baseList.length ? base.outbound : `${base.outbound} (Ref #${i + 1})`
    });
  }

  return items;
}

function buildOsTemplates(
  tenantId: mongoose.Types.ObjectId,
  vertical: DemoOsVertical,
  size: DemoDatasetSize
) {
  const prefix = TEMPLATE_PREFIX_BY_OS[vertical];
  const baseCatalog: Record<
    DemoOsVertical,
    Array<{
      name: string;
      displayName: string;
      language: string;
      category: TemplateCategory;
      status: TemplateStatus;
      headerType: string;
      headerText: string;
      bodyText: string;
      footerText: string;
      bodyVariableCount: number;
      buttons: Array<{ type: string; text: string }>;
      rejectionReason?: string;
    }>
  > = {
    dental: [
      { name: `${prefix}appt_reminder`, displayName: 'Dental Appointment Reminder', language: 'en', category: 'UTILITY', status: 'APPROVED', headerType: 'TEXT', headerText: 'Appointment Reminder', bodyText: 'Hello {{1}}, your visit with {{2}} is confirmed on {{3}} at {{4}}.', footerText: 'Dental Care Desk', bodyVariableCount: 4, buttons: [{ type: 'QUICK_REPLY', text: 'Confirm Visit' }, { type: 'QUICK_REPLY', text: 'Reschedule' }] },
      { name: `${prefix}recall_checkup`, displayName: '6-Month Hygiene Scaling Recall', language: 'en', category: 'MARKETING', status: 'APPROVED', headerType: 'IMAGE', headerText: 'Preventive Care', bodyText: 'Hi {{1}}, time for your 6-month scaling with {{2}}.', footerText: 'Reply STOP to opt out', bodyVariableCount: 2, buttons: [{ type: 'QUICK_REPLY', text: 'Book Scaling' }] },
      { name: `${prefix}treatment_quote`, displayName: 'Treatment Cost Estimate & EMI', language: 'en', category: 'UTILITY', status: 'APPROVED', headerType: 'DOCUMENT', headerText: 'Treatment Quote', bodyText: 'Dear {{1}}, attached is your plan of {{2}} from {{3}}.', footerText: '0% EMI Available', bodyVariableCount: 3, buttons: [{ type: 'QUICK_REPLY', text: 'Approve Plan' }] },
      { name: `${prefix}otp_verify`, displayName: 'Digital Consent OTP', language: 'en', category: 'AUTHENTICATION', status: 'PENDING', headerType: 'TEXT', headerText: 'Verification Code', bodyText: '{{1}} is your OTP to sign dental consent.', footerText: 'Expires in 10 mins', bodyVariableCount: 1, buttons: [] },
      { name: `${prefix}implant_flash`, displayName: 'Same-Day Implant Promo', language: 'en', category: 'MARKETING', status: 'REJECTED', headerType: 'TEXT', headerText: 'Limited Offer', bodyText: 'Guaranteed instant implants for {{1}} today!', footerText: 'T&C Apply', bodyVariableCount: 1, buttons: [], rejectionReason: 'Guaranteed surgical outcomes violate Meta policy.' }
    ],
    salon: [
      { name: `${prefix}booking_confirm`, displayName: 'Salon Chair Confirmation', language: 'en', category: 'UTILITY', status: 'APPROVED', headerType: 'TEXT', headerText: 'Appointment Confirmed', bodyText: 'Hi {{1}}, your {{2}} with {{3}} is booked for {{4}}.', footerText: 'Aura Salon & Spa', bodyVariableCount: 4, buttons: [{ type: 'QUICK_REPLY', text: 'Confirm Chair' }, { type: 'QUICK_REPLY', text: 'Reschedule' }] },
      { name: `${prefix}bridal_consult`, displayName: 'Bridal Trial & Privilege Offer', language: 'en', category: 'MARKETING', status: 'APPROVED', headerType: 'IMAGE', headerText: 'Bridal Season', bodyText: 'Dear {{1}}, claim complimentary patch test & ₹{{2}} privilege.', footerText: 'Reply STOP to opt out', bodyVariableCount: 2, buttons: [{ type: 'QUICK_REPLY', text: 'Reserve Trial' }] },
      { name: `${prefix}waitlist_slot`, displayName: 'Waitlist Cancellation Opening', language: 'en', category: 'UTILITY', status: 'APPROVED', headerType: 'TEXT', headerText: 'Slot Open', bodyText: 'Hi {{1}}, {{2}} with {{3}} opened at {{4}}.', footerText: 'Aura Concierge', bodyVariableCount: 4, buttons: [{ type: 'QUICK_REPLY', text: 'Claim Slot' }] },
      { name: `${prefix}wallet_otp`, displayName: 'Package Redemption OTP', language: 'en', category: 'AUTHENTICATION', status: 'PAUSED', headerType: 'TEXT', headerText: 'Wallet OTP', bodyText: 'Enter {{1}} to redeem 1 package session.', footerText: 'Private code', bodyVariableCount: 1, buttons: [] },
      { name: `${prefix}keratin_rebook`, displayName: '12-Week Smoothing Refresh', language: 'hi', category: 'MARKETING', status: 'PENDING', headerType: 'TEXT', headerText: 'Smoothing Refresh', bodyText: 'Namaste {{1}}, keratin refresh slot book karein.', footerText: 'Reply STOP', bodyVariableCount: 1, buttons: [] }
    ],
    developer_os: [
      { name: `${prefix}site_visit_vip`, displayName: 'Chauffeur Site Visit Pass', language: 'en', category: 'UTILITY', status: 'APPROVED', headerType: 'TEXT', headerText: 'Lounge Pass', bodyText: 'Dear {{1}}, VIP tour of {{2}} on {{3}} with Chauffeur {{4}}.', footerText: 'Experience Desk', bodyVariableCount: 4, buttons: [{ type: 'QUICK_REPLY', text: 'Share Location' }, { type: 'QUICK_REPLY', text: 'Reschedule' }] },
      { name: `${prefix}milestone_demand`, displayName: 'RERA Construction Demand Notice', language: 'en', category: 'UTILITY', status: 'APPROVED', headerType: 'DOCUMENT', headerText: 'Demand & Architect Cert', bodyText: 'Dear {{1}}, milestone {{2}} for Unit {{3}} complete. Pay {{4}}.', footerText: 'MahaRERA Escrow', bodyVariableCount: 4, buttons: [{ type: 'QUICK_REPLY', text: 'View Escrow' }] },
      { name: `${prefix}nri_investor_deck`, displayName: 'Sky-Villa Investor Release', language: 'en', category: 'MARKETING', status: 'APPROVED', headerType: 'IMAGE', headerText: 'Pre-Launch Tower', bodyText: 'Hello {{1}}, explore Vastu corner units at {{2}}.', footerText: 'Reply STOP', bodyVariableCount: 2, buttons: [{ type: 'QUICK_REPLY', text: 'Floor Plan' }] },
      { name: `${prefix}kyc_otp`, displayName: 'Allotment E-Sign OTP', language: 'en', category: 'AUTHENTICATION', status: 'APPROVED', headerType: 'TEXT', headerText: 'Allotment E-Sign', bodyText: 'Enter {{1}} for Digital Allotment & BBA e-sign.', footerText: 'Valid 5 mins', bodyVariableCount: 1, buttons: [] },
      { name: `${prefix}roi_guarantee`, displayName: 'Fixed Appreciation Ad', language: 'en', category: 'MARKETING', status: 'REJECTED', headerType: 'TEXT', headerText: 'Guaranteed Return', bodyText: 'Invest with {{1}} for guaranteed appreciation.', footerText: 'T&C', bodyVariableCount: 1, buttons: [], rejectionReason: 'Guaranteed returns prohibited.' }
    ],
    broker_os: [
      { name: `${prefix}shortlist_tour`, displayName: 'Buyer Walkthrough Itinerary', language: 'en', category: 'UTILITY', status: 'APPROVED', headerType: 'TEXT', headerText: 'Viewing Itinerary', bodyText: 'Hi {{1}}, tour {{2}} with Advisor {{3}} on {{4}}.', footerText: 'Mandate Advisory', bodyVariableCount: 4, buttons: [{ type: 'QUICK_REPLY', text: 'Confirm Tour' }, { type: 'QUICK_REPLY', text: 'Add Property' }] },
      { name: `${prefix}mandate_drop`, displayName: 'Sea-View Exclusive Mandate Alert', language: 'en', category: 'MARKETING', status: 'APPROVED', headerType: 'IMAGE', headerText: 'New Mandate', bodyText: 'Dear {{1}}, Vastu-scored {{2}} listed at {{3}}.', footerText: 'Reply STOP', bodyVariableCount: 3, buttons: [{ type: 'QUICK_REPLY', text: 'Vastu Sheet' }] },
      { name: `${prefix}leave_license_renew`, displayName: '11-Month Leave & License Renewal', language: 'en', category: 'UTILITY', status: 'APPROVED', headerType: 'DOCUMENT', headerText: 'Renewal Notice', bodyText: 'Hi {{1}}, lease for {{2}} renews at {{3}} (+{{4}}%).', footerText: 'Portfolio Desk', bodyVariableCount: 4, buttons: [{ type: 'QUICK_REPLY', text: 'Confirm Renewal' }] },
      { name: `${prefix}unmask_otp`, displayName: 'Co-Broker Contact Unmask OTP', language: 'en', category: 'AUTHENTICATION', status: 'PENDING', headerType: 'TEXT', headerText: 'Co-Broker Code', bodyText: 'Code {{1}} unlocks RERA-logged split terms.', footerText: '50:50 Split Protected', bodyVariableCount: 1, buttons: [] },
      { name: `${prefix}dxb_yield_alert`, displayName: 'Dubai Waterfront Portfolio', language: 'en', category: 'MARKETING', status: 'PAUSED', headerType: 'IMAGE', headerText: 'Waterfront Units', bodyText: 'Explore {{1}} waterfront properties with Trakheesi verification.', footerText: 'Cross-Border Desk', bodyVariableCount: 1, buttons: [] }
    ]
  };

  const base = baseCatalog[vertical];
  const targetCount = size === 'medium' ? 10 : 100;
  const statuses: TemplateStatus[] = ['APPROVED', 'PENDING', 'REJECTED', 'PAUSED', 'DISABLED'];
  const cats: TemplateCategory[] = ['UTILITY', 'MARKETING', 'AUTHENTICATION'];
  const result: any[] = [];

  for (let i = 0; i < targetCount; i++) {
    const src = base[i % base.length];
    const name = i < base.length ? src.name : `${src.name}_v${i + 1}`;
    const status = i < base.length ? src.status : statuses[i % statuses.length];
    const category = i < base.length ? src.category : cats[i % cats.length];
    const language = i >= base.length && i % 4 === 3 ? 'hi' : src.language;

    const components: any[] = [
      { type: 'HEADER', format: src.headerType, text: src.headerType === 'TEXT' ? src.headerText : undefined },
      { type: 'BODY', text: src.bodyText },
      { type: 'FOOTER', text: src.footerText }
    ];
    if (src.buttons.length > 0) {
      components.push({ type: 'BUTTONS', buttons: src.buttons });
    }

    result.push({
      tenantId,
      vertical,
      wabaId: `waba_${vertical}_demo`,
      metaTemplateId: `meta_${vertical}_${i + 1}`,
      name,
      displayName: i < base.length ? src.displayName : `${src.displayName} Variant ${i + 1}`,
      language,
      category,
      status,
      bodyVariableCount: src.bodyVariableCount,
      headerType: src.headerType,
      hasButtons: src.buttons.length > 0,
      components,
      rejectionReason: status === 'REJECTED' ? (src.rejectionReason || 'Policy review feedback attached.') : undefined,
      syncedAt: new Date()
    });
  }

  return result;
}

function buildOsCampaigns(
  tenantId: mongoose.Types.ObjectId,
  createdBy: mongoose.Types.ObjectId,
  vertical: DemoOsVertical,
  size: DemoDatasetSize
) {
  const tplPrefix = TEMPLATE_PREFIX_BY_OS[vertical];
  const day = 24 * 60 * 60 * 1000;
  const targetCount = size === 'medium' ? 10 : 100;

  const baseTitles: Record<DemoOsVertical, string[]> = {
    dental: ['6-Month Scaling Recall Wave', 'Clear Aligners Ortho Drive', 'Same-Day Chair Confirmations', 'Festival Whitening Campaign'],
    salon: ['Bridal & Balayage Privilege Drop', 'Weekend Keratin Reminders', 'Waitlist Flash Fill Wave', 'Seasonal Spa Pedicure Series'],
    developer_os: ['Tower A Sky-Villa Investor Drop', '10th Slab Escrow Demand Wave', 'Chauffeur Site Tour Confirmations', 'Possession Handover Schedule'],
    broker_os: ['Worli Sea-View Mandate Broadcast', 'Q4 11-Month Lease Renewal Wave', 'Sunday Private Viewing Tour', 'Dubai Waterfront Golden Visa Drop']
  };

  const statuses: CampaignStatus[] = ['completed', 'scheduled', 'running', 'draft', 'paused', 'cancelled'];
  const list: any[] = [];

  for (let i = 0; i < targetCount; i++) {
    const titleBase = baseTitles[vertical][i % 4];
    const status = statuses[i % statuses.length];
    const recipients = 20 + i * 6;
    const sent = status === 'completed' ? recipients : status === 'running' ? Math.floor(recipients * 0.6) : 0;

    list.push({
      tenantId,
      vertical,
      createdBy,
      name: i < 4 ? titleBase : `${titleBase} — Wave ${Math.floor(i / 4) + 1}`,
      description: `Automated ${vertical} WhatsApp broadcast wave #${i + 1}`,
      templateName: `${tplPrefix}${vertical === 'dental' ? 'appt_reminder' : vertical === 'salon' ? 'booking_confirm' : vertical === 'developer_os' ? 'site_visit_vip' : 'shortlist_tour'}`,
      templateLanguage: 'en',
      templateParams: ['Client', 'Lead Advisor', 'Tomorrow', '11:00 AM'],
      domainContext: { industry: vertical },
      pacing: { ratePerSecond: 60, quietHoursEnabled: true },
      segmentFilters: { tags: [vertical], excludeOptedOut: true },
      scheduledAt: new Date(Date.now() + (status === 'completed' ? -2 - i : 1 + i) * day),
      timezone: 'Asia/Kolkata',
      status,
      totalRecipients: recipients,
      queuedCount: status === 'completed' || status === 'running' ? recipients : 0,
      sentCount: sent,
      deliveredCount: Math.max(0, sent - (sent > 5 ? 2 : 0)),
      readCount: Math.round(sent * 0.78),
      failedCount: sent > 5 ? 2 : 0,
      optOutCount: 1,
      estimatedCost: Number((recipients * 0.85).toFixed(2)),
      walletBalanceAtCreation: 5000,
      walletSufficientAtCreation: true
    });
  }

  return list;
}

function buildOsWorkflows(
  tenantId: mongoose.Types.ObjectId,
  vertical: DemoOsVertical,
  size: DemoDatasetSize
) {
  const baseCatalog: Record<DemoOsVertical, Array<{ name: string; desc: string; triggerType: string }>> = {
    dental: [
      { name: 'CTWA Patient Triage & Slot Booking', desc: 'Welcomes Instagram/Meta Dental leads and proposes doctor availability.', triggerType: 'ctwa_lead' },
      { name: 'Post-Op 24h Pain Check-In', desc: 'Follows up 24 hours after RCT or wisdom tooth extraction.', triggerType: 'appointment_completed' },
      { name: '6-Month Hygiene Recall Nurture', desc: 'Schedules ultrasonic scaling reminders via utility template.', triggerType: 'recall_due' },
      { name: 'Unpaid Treatment EMI Recovery', desc: 'Sends Razorpay installment reminder for overdue treatment plans.', triggerType: 'invoice_overdue' }
    ],
    salon: [
      { name: 'Pre-Color Digital Patch Test Gate', desc: 'Dispatches chemical color liability & patch-test form 48h prior.', triggerType: 'appointment_booked' },
      { name: 'Waitlist Cancellation Flash Fill', desc: 'Notifies matching waiting guests immediately when a chair opens.', triggerType: 'waitlist_opened' },
      { name: 'Instagram Balayage Lead Concierge', desc: 'Qualifies color leads and attaches stylist portfolio cards.', triggerType: 'ctwa_lead' },
      { name: 'VIP Membership Renewal Nudge', desc: 'Sends wallet privilege top-up offer 15 days before expiry.', triggerType: 'package_expiring' }
    ],
    developer_os: [
      { name: 'Channel Partner Lead Tagging Shield', desc: 'Locks 45-day CP protection timestamp and issues QR gate pass.', triggerType: 'ctwa_lead' },
      { name: 'Milestone Form-1 Demand & Escrow Notice', desc: 'Generates RERA 70:30 split demand letter once milestone completes.', triggerType: 'milestone_completed' },
      { name: 'EOI Allotment & BBA Signature Chase', desc: 'Follows up for digital BBA execution within 72h of token.', triggerType: 'deal_stage_changed' },
      { name: 'Chauffeur Pickup 2-Hour Confirmation', desc: 'Dispatches driver coordinates to VIP showroom tour guests.', triggerType: 'site_visit_scheduled' }
    ],
    broker_os: [
      { name: '99acres & MagicBricks Instant Lead Match', desc: 'Matches portal inquiries to Vastu-ranked mandates within 45s.', triggerType: 'portal_lead' },
      { name: 'Co-Broking Split Lock & Unmask Audit', desc: 'Logs 50:50 RERA split agreement before revealing owner contact.', triggerType: 'cobroke_requested' },
      { name: '11-Month Leave & License Renewal Engine', desc: 'Sends 60-day and 30-day renewal notices with auto escalation.', triggerType: 'lease_expiring' },
      { name: 'Developer Tranche Invoice Chase', desc: 'Nudges builder billing desk when commission tranche turns Due.', triggerType: 'tranche_due' }
    ]
  };

  const targetCount = size === 'medium' ? 10 : 100;
  const base = baseCatalog[vertical];
  const result: any[] = [];

  for (let idx = 0; idx < targetCount; idx++) {
    const wf = base[idx % base.length];
    const runs = 18 + idx * 9;
    result.push({
      tenantId,
      vertical,
      name: idx < base.length ? wf.name : `${wf.name} — Flow ${idx + 1}`,
      description: wf.desc,
      enabled: idx % 3 !== 2,
      triggerType: wf.triggerType,
      nodes: [
        { id: `n-${vertical}-${idx}-1`, type: 'trigger_ctwa', label: wf.name, category: 'trigger' as const, x: 60, y: 120, config: { triggerType: wf.triggerType, vertical } },
        { id: `n-${vertical}-${idx}-2`, type: 'send_text', label: 'Send OS Smart Reply', category: 'messaging' as const, x: 420, y: 120, config: { message: `Automated ${vertical} response for ${wf.name}` } },
        { id: `n-${vertical}-${idx}-3`, type: 'condition', label: 'Verify SLA Window', category: 'logic' as const, x: 780, y: 120, config: { slaMinutes: 15 } }
      ],
      edges: [
        { id: `e-${vertical}-${idx}-1`, source: `n-${vertical}-${idx}-1`, target: `n-${vertical}-${idx}-2` },
        { id: `e-${vertical}-${idx}-2`, source: `n-${vertical}-${idx}-2`, target: `n-${vertical}-${idx}-3` }
      ],
      executionStats: {
        totalRuns: runs,
        successfulRuns: runs - (idx % 3),
        failedRuns: idx % 3,
        lastRunAt: new Date()
      }
    });
  }

  return result;
}

export async function seedSharedOsMessaging(
  rawTenantId: string,
  vertical: DemoOsVertical,
  rawSize: DemoDatasetSize = 'medium',
  reset = true
): Promise<SharedSeedResult> {
  const size = normalizeDemoSize(rawSize, 'medium');
  const { tenantObjId, tenantIdStr } = await resolveTenantContext(rawTenantId);
  const phonePrefix = PHONE_PREFIX_BY_OS[vertical];
  const tplPrefix = TEMPLATE_PREFIX_BY_OS[vertical];

  if (reset) {
    const existingCusts = await Customer.find({
      tenantId: tenantObjId,
      $or: [
        { 'customFields.vertical': vertical },
        { tags: vertical },
        { phone: new RegExp(`^\\${phonePrefix}`) }
      ]
    })
      .select('_id')
      .lean();

    const custIds = existingCusts.map((c: any) => c._id);
    if (custIds.length > 0) {
      await Message.deleteMany({ tenantId: tenantObjId, customerId: { $in: custIds } });
      await Customer.deleteMany({ tenantId: tenantObjId, _id: { $in: custIds } });
    }

    await MetaTemplate.deleteMany({
      tenantId: tenantObjId,
      $or: [
        { vertical },
        { name: new RegExp(`^${tplPrefix}`) },
        ...(vertical === 'dental' ? [{ vertical: { $exists: false } }] : [])
      ]
    });

    await BroadcastCampaign.deleteMany({
      tenantId: tenantObjId,
      ...(vertical === 'dental'
        ? { $or: [{ vertical: 'dental' }, { vertical: { $exists: false } }] }
        : { vertical })
    });
    await Workflow.deleteMany({
      tenantId: tenantObjId,
      ...(vertical === 'dental'
        ? { $or: [{ vertical: 'dental' }, { vertical: { $exists: false } }] }
        : { vertical })
    });
    await WorkspaceRole.deleteMany({ tenantId: tenantIdStr, vertical });
  }

  if (size === 'no_data') {
    await setTenantSeedMode(tenantIdStr, vertical, 'no_data');
    return {
      vertical,
      size: 'no_data',
      customersCount: 0,
      messagesCount: 0,
      templatesCount: 0,
      campaignsCount: 0,
      workflowsCount: 0,
      rolesCount: 0
    };
  }

  // 1. Seed OS-isolated Customers & Messages
  // Ensure medium creates <= 10 messages total (1 per 6 custs + 2 per 2 custs = 10), large creates 2 * 45 = 90 <= 100
  const custSpecs = buildOsCustomers(vertical, size);
  let customersCount = 0;
  let messagesCount = 0;

  for (let idx = 0; idx < custSpecs.length; idx++) {
    const spec = custSpecs[idx];
    const customFieldsMap = new Map<string, any>(Object.entries(spec.customFields || { vertical }));
    let customer = await Customer.findOne({ tenantId: tenantObjId, phone: spec.phone });
    if (!customer) {
      customer = await Customer.create({
        tenantId: tenantObjId,
        name: spec.name,
        whatsappName: spec.whatsappName || spec.name,
        phone: spec.phone,
        email: spec.email,
        ...(spec.metaLeadId ? { metaLeadId: spec.metaLeadId, metaAdId: spec.metaAdId } : {}),
        channelLabel: spec.channelLabel,
        tags: spec.tags,
        customFields: customFieldsMap,
        chatStatus: spec.chatStatus,
        leadStage: spec.leadStage,
        chatQueue: spec.chatQueue || 'General',
        lastMessageReceivedAt: spec.lastMessageReceivedAt,
        lastMessageSentAt: new Date(Date.now() - 10 * 60 * 1000),
        lastInteraction: spec.lastInteraction,
        slaBreached: Boolean(spec.slaBreached),
        optOut: Boolean(spec.optOut),
        isDeleted: false
      });
      customersCount += 1;

      const isOutbound = idx % 3 === 2;
      const msgsToCreate: any[] = [
        isOutbound
          ? {
              tenantId: tenantObjId,
              customerId: customer._id,
              senderType: size === 'large' && idx % 4 === 3 ? 'agent' : 'bot',
              senderName: size === 'large' && idx % 4 === 3 ? 'OS Supervisor' : `Pipo ${vertical.toUpperCase()} Concierge`,
              direction: 'outbound',
              isInternalNote: size === 'large' && idx % 8 === 7,
              messageType: 'text',
              status: 'read',
              content: spec.outboundText,
              createdAt: new Date(spec.lastMessageReceivedAt.getTime() + 60 * 1000)
            }
          : {
              tenantId: tenantObjId,
              customerId: customer._id,
              senderType: 'customer',
              senderName: spec.name,
              direction: 'inbound',
              isInternalNote: false,
              messageType: size === 'large' && idx % 6 === 5 ? 'audio' : 'text',
              status: 'received',
              content: spec.inboundText,
              createdAt: spec.lastMessageReceivedAt
            }
      ];

      await Message.insertMany(msgsToCreate);
      messagesCount += msgsToCreate.length;
    } else {
      customersCount += 1;
    }
  }

  // 2. Seed OS-isolated MetaTemplates
  const templates = buildOsTemplates(tenantObjId, vertical, size);
  if (templates.length > 0) {
    await MetaTemplate.insertMany(templates, { ordered: false }).catch(() => undefined);
  }

  // 3. Seed OS-isolated BroadcastCampaigns
  const anyUser =
    (await User.findOne({ tenantId: tenantObjId }).select('_id').lean()) ||
    (await User.findOne({}).select('_id').lean());
  const creatorId = anyUser?._id
    ? new mongoose.Types.ObjectId(String(anyUser._id))
    : new mongoose.Types.ObjectId();

  const campaigns = buildOsCampaigns(tenantObjId, creatorId, vertical, size);
  if (campaigns.length > 0) {
    await BroadcastCampaign.insertMany(campaigns);
  }

  // 4. Seed OS-isolated Workflows
  const workflows = buildOsWorkflows(tenantObjId, vertical, size);
  if (workflows.length > 0) {
    await Workflow.insertMany(workflows);
  }

  // 5. Seed OS-isolated WorkspaceRoles
  const roleDocs = buildRoleSpecs(tenantIdStr, vertical, size);
  if (roleDocs.length > 0) {
    await WorkspaceRole.insertMany(roleDocs, { ordered: false }).catch(() => undefined);
  }

  await setTenantSeedMode(tenantIdStr, vertical, size);

  return {
    vertical,
    size,
    customersCount,
    messagesCount,
    templatesCount: templates.length,
    campaignsCount: campaigns.length,
    workflowsCount: workflows.length,
    rolesCount: roleDocs.length
  };
}
