import { isSmallSeedMode } from '../tenant/Tenant';
import RealEstateMilestone from '../../models/real_estate/RealEstateMilestone';
import RealEstateSnag from '../../models/real_estate/RealEstateSnag';
import RealEstateChannelPartner from '../../models/real_estate/RealEstateChannelPartner';
import RealEstateDemand from '../../models/real_estate/RealEstateDemand';
import RealEstateCampaign from '../../models/real_estate/RealEstateCampaign';

export const DEFAULT_MILESTONES = [
  {
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    tower: 'Tower A',
    name: 'Excavation & Piling Foundation',
    sequence: 1,
    targetDate: 'Mar 2024',
    status: 'Completed',
    progress: 100,
    paymentPercentage: 10,
    architectCert: 'CERT-ARCH-01 (Verified)',
    reraFormNumber: 'Form-1 / Q1-24',
    demandIssuedCount: 14,
    demandBilledAmount: 42000000,
    currency: 'INR'
  },
  {
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    tower: 'Tower A',
    name: 'Basement & Podium Plinth Level',
    sequence: 2,
    targetDate: 'Jul 2024',
    status: 'Completed',
    progress: 100,
    paymentPercentage: 15,
    architectCert: 'CERT-ARCH-02 (Verified)',
    reraFormNumber: 'Form-1 / Q2-24',
    demandIssuedCount: 14,
    demandBilledAmount: 63000000,
    currency: 'INR'
  },
  {
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    tower: 'Tower A',
    name: 'Superstructure Slabs 1 to 15',
    sequence: 3,
    targetDate: 'Jan 2025',
    status: 'Completed',
    progress: 100,
    paymentPercentage: 25,
    architectCert: 'CERT-ARCH-03 (Verified)',
    reraFormNumber: 'Form-1 / Q1-25',
    demandIssuedCount: 12,
    demandBilledAmount: 85000000,
    currency: 'INR'
  },
  {
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    tower: 'Tower A',
    name: 'Top-Out Slabs 16 to 32 (Terrace)',
    sequence: 4,
    targetDate: 'Jun 2025',
    status: 'In Progress',
    progress: 76,
    paymentPercentage: 20,
    architectCert: 'Pending 32nd Slab Core Inspection',
    reraFormNumber: 'Form-1 Draft',
    demandIssuedCount: 0,
    demandBilledAmount: 0,
    currency: 'INR'
  },
  {
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    tower: 'Tower B',
    name: 'Internal MEP, Glazing & Snagging Audit',
    sequence: 5,
    targetDate: 'Dec 2025',
    status: 'Scheduled',
    progress: 28,
    paymentPercentage: 15,
    architectCert: 'Awaiting MEP Pressure Test',
    reraFormNumber: 'Pre-OC Form-2',
    demandIssuedCount: 0,
    demandBilledAmount: 0,
    currency: 'INR'
  },
  {
    projectId: 'PRJ-DXB-01',
    projectName: 'The Grand Canal Residences',
    tower: 'Waterfront Tower 1',
    name: 'Waterfront Podium & Marina Piling',
    sequence: 1,
    targetDate: 'Nov 2024',
    status: 'Completed',
    progress: 100,
    paymentPercentage: 20,
    architectCert: 'DLD-ESCROW-CERT-401',
    reraFormNumber: 'RERA-DXB-01',
    demandIssuedCount: 6,
    demandBilledAmount: 18500000,
    currency: 'AED'
  },
  {
    projectId: 'PRJ-DXB-01',
    projectName: 'The Grand Canal Residences',
    tower: 'Waterfront Tower 1',
    name: 'Façade Cladding & Infinity Pool Deck',
    sequence: 2,
    targetDate: 'Aug 2025',
    status: 'In Progress',
    progress: 64,
    paymentPercentage: 30,
    architectCert: 'In Review (Consultant DAR)',
    reraFormNumber: 'RERA-DXB-02',
    demandIssuedCount: 0,
    demandBilledAmount: 0,
    currency: 'AED'
  }
];

export const DEFAULT_SNAGS = [
  {
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    tower: 'Tower A',
    unitNumber: 'A-1002',
    title: 'Master Bath Concealed Valve Hydro-Pressure Calibration',
    category: 'MEP',
    severity: 'Major',
    status: 'Open',
    assignedContractor: 'Sterling MEP Associates',
    dueDate: new Date(Date.now() + 5 * 86400000),
    notes: 'Re-test at 6 bar prior to false ceiling closure.'
  },
  {
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    tower: 'Tower A',
    unitNumber: 'A-1201',
    title: 'Double-Glazed Slider Acoustic Seal Alignment',
    category: 'Carpentry & Glazing',
    severity: 'Minor',
    status: 'In Remediation',
    assignedContractor: 'Schuco Facade Systems',
    dueDate: new Date(Date.now() + 3 * 86400000),
    notes: 'Rubber gasket replacement scheduled with site engineer.'
  },
  {
    projectId: 'PRJ-DXB-01',
    projectName: 'The Grand Canal Residences',
    tower: 'Waterfront Tower 1',
    unitNumber: 'W-1801',
    title: 'Terrace Infinity Edge Waterproofing Pond Test',
    category: 'Waterproofing',
    severity: 'Critical',
    status: 'Verified Closed',
    assignedContractor: 'Gulf Shield Coatings LLC',
    resolvedAt: new Date(Date.now() - 2 * 86400000),
    notes: '48-hour ponding passed with zero seepage below slab.'
  }
];

export const DEFAULT_CHANNEL_PARTNERS = [
  {
    agencyName: 'Apex Premier Realty LLP',
    contactPerson: 'Siddharth Malhotra',
    phone: '+91 98200 44110',
    email: 'desk@apexpremier.in',
    reraNumber: 'MH-RERA-A51800012345',
    country: 'IN',
    tier: 'Platinum CP',
    commissionSlabPct: 3.0,
    bookingsCount: 14,
    bookedValue: 582000000,
    commissionDisbursed: 17460000,
    currency: 'INR',
    verificationStatus: 'Verified',
    taggingProtectionDays: 60,
    collateralBroadcastsCount: 5
  },
  {
    agencyName: 'Knight Frank India Desk',
    contactPerson: 'Ananya Deshmukh',
    phone: '+91 98199 00221',
    email: 'ananya.kf@knightfrank-cp.in',
    reraNumber: 'MH-RERA-A51800000892',
    country: 'IN',
    tier: 'Gold CP',
    commissionSlabPct: 2.5,
    bookingsCount: 8,
    bookedValue: 345000000,
    commissionDisbursed: 8625000,
    currency: 'INR',
    verificationStatus: 'Verified',
    taggingProtectionDays: 45,
    collateralBroadcastsCount: 4
  },
  {
    agencyName: 'Square Yards Partner Desk',
    contactPerson: 'Rohit Chawla',
    phone: '+91 98110 55662',
    email: 'partners@squareyards.com',
    reraNumber: 'MH-RERA-A51800088190',
    country: 'IN',
    tier: 'Silver CP',
    commissionSlabPct: 2.0,
    bookingsCount: 11,
    bookedValue: 214000000,
    commissionDisbursed: 4280000,
    currency: 'INR',
    verificationStatus: 'Verified',
    taggingProtectionDays: 30,
    collateralBroadcastsCount: 3
  },
  {
    agencyName: 'Better Homes Dubai CP Desk',
    contactPerson: 'Zayd Al-Hashimi',
    phone: '+971 4 456 9900',
    email: 'vip@bhomes-dubai.ae',
    reraNumber: 'DLD-ORN-10294',
    country: 'AE',
    tier: 'International CP',
    commissionSlabPct: 2.5,
    bookingsCount: 5,
    bookedValue: 18200000,
    commissionDisbursed: 455000,
    currency: 'AED',
    verificationStatus: 'Verified',
    taggingProtectionDays: 60,
    collateralBroadcastsCount: 2
  }
];

export const DEFAULT_DEMANDS = [
  {
    demandNumber: 'DM-2026-101',
    dealNumber: 'DL-2026-801',
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    unitNumber: 'A-1002',
    buyerName: 'Rohan Malhotra',
    buyerPhone: '+91 98201 11223',
    milestoneName: 'Superstructure Slabs 1 to 15 (25%)',
    dueDate: new Date(Date.now() + 10 * 86400000),
    baseAmount: 13750000,
    gstAmount: 687500,
    totalDue: 14437500,
    paidAmount: 14437500,
    escrowPercent: 70,
    currency: 'INR',
    status: 'Paid',
    paymentMode: 'RTGS',
    transactionRef: 'HDFCR5202611150091',
    paidAt: new Date(Date.now() - 3 * 86400000)
  },
  {
    demandNumber: 'DM-2026-102',
    dealNumber: 'DL-2026-801',
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    unitNumber: 'A-1002',
    buyerName: 'Rohan Malhotra',
    buyerPhone: '+91 98201 11223',
    milestoneName: 'Top-Out Slabs 16 to 32 (20%)',
    dueDate: new Date(Date.now() + 15 * 86400000),
    baseAmount: 11000000,
    gstAmount: 550000,
    totalDue: 11550000,
    paidAmount: 5000000,
    escrowPercent: 70,
    currency: 'INR',
    status: 'Partially Paid',
    paymentMode: 'NEFT',
    transactionRef: 'ICICN202611140042'
  },
  {
    demandNumber: 'DM-2026-103',
    dealNumber: 'DL-2026-802',
    projectId: 'PRJ-DXB-01',
    projectName: 'The Grand Canal Residences',
    unitNumber: 'W-1801',
    buyerName: 'Omar Bin Zayed',
    buyerPhone: '+971 50 555 8899',
    milestoneName: 'Façade Cladding & Infinity Pool Deck (30%)',
    dueDate: new Date(Date.now() + 7 * 86400000),
    baseAmount: 1455000,
    gstAmount: 0,
    totalDue: 1455000,
    paidAmount: 0,
    escrowPercent: 70,
    currency: 'AED',
    status: 'Issued'
  }
];

export const DEFAULT_CAMPAIGNS = [
  {
    name: 'Skyline Elysium BKC - Launch Campaign',
    channel: 'Meta Ads (Instagram / FB)',
    linkedProject: 'Skyline Elysium Towers',
    country: 'IN',
    currency: 'INR',
    budget: 450000,
    spent: 320000,
    leadsCount: 184,
    siteVisitsCount: 38,
    bookingsCount: 4,
    status: 'Active',
    reraDisclaimerText: 'MahaRERA Reg: P51800049210 · maharera.mahaonline.gov.in',
    adCopyHeadline: 'Sea-Facing 3 & 4 BHK Residences in BKC · 82% Carpet Efficiency',
    utmSource: 'meta_bkc_launch'
  },
  {
    name: 'The Grand Canal Dubai - Golden Visa HNIs',
    channel: 'Google Search & YouTube',
    linkedProject: 'The Grand Canal Residences',
    country: 'AE',
    currency: 'AED',
    budget: 35000,
    spent: 24500,
    leadsCount: 92,
    siteVisitsCount: 19,
    bookingsCount: 2,
    status: 'Active',
    trakheesiPermit: 'TRAKHEESI-2024-9102 · DLD-ORN-1294',
    adCopyHeadline: '10-Year UAE Golden Visa Qualifying Waterfront Penthouses',
    utmSource: 'gads_dxb_visa'
  },
  {
    name: 'South Mumbai & BKC NRI Roadshow',
    channel: 'PropertyFinder & Bayut',
    linkedProject: 'Marina Bayfront Penthouse',
    country: 'AE',
    currency: 'AED',
    budget: 18000,
    spent: 18000,
    leadsCount: 46,
    siteVisitsCount: 14,
    bookingsCount: 1,
    status: 'Completed',
    trakheesiPermit: 'TRAKHEESI-2024-8820',
    adCopyHeadline: 'Private Viewing · Zero DLD Commission Release',
    utmSource: 'portal_pf_syndication'
  }
];

export async function ensureDeveloperModulesSeeded(tenantId: string): Promise<void> {
  if (await isSmallSeedMode(tenantId, 'developer_os')) {
    return;
  }
  const [mCount, sCount, cpCount, dCount, cCount] = await Promise.all([
    RealEstateMilestone.countDocuments({ tenantId }),
    RealEstateSnag.countDocuments({ tenantId }),
    RealEstateChannelPartner.countDocuments({ tenantId }),
    RealEstateDemand.countDocuments({ tenantId }),
    RealEstateCampaign.countDocuments({ tenantId })
  ]);

  const tasks: Promise<any>[] = [];
  if (mCount === 0) tasks.push(RealEstateMilestone.insertMany(DEFAULT_MILESTONES.map((x) => ({ ...x, tenantId }))));
  if (sCount === 0) tasks.push(RealEstateSnag.insertMany(DEFAULT_SNAGS.map((x) => ({ ...x, tenantId }))));
  if (cpCount === 0) tasks.push(RealEstateChannelPartner.insertMany(DEFAULT_CHANNEL_PARTNERS.map((x) => ({ ...x, tenantId }))));
  if (dCount === 0) tasks.push(RealEstateDemand.insertMany(DEFAULT_DEMANDS.map((x) => ({ ...x, tenantId }))));
  if (cCount === 0) tasks.push(RealEstateCampaign.insertMany(DEFAULT_CAMPAIGNS.map((x) => ({ ...x, tenantId }))));

  if (tasks.length > 0) {
    await Promise.all(tasks);
  }
}
