import { DemoDatasetSize, normalizeDemoSize } from '../tenant/Tenant';
import { seedSharedOsMessaging } from './sharedOsSeed';
import RealEstateProperty from '../../models/real_estate/RealEstateProperty';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import RealEstateDeal from '../../models/real_estate/RealEstateDeal';
import RealEstateSiteVisit from '../../models/real_estate/RealEstateSiteVisit';
import RealEstateCommission from '../../models/real_estate/RealEstateCommission';
import RealEstateLease from '../../models/real_estate/RealEstateLease';
import RealEstateProject from '../../models/real_estate/RealEstateProject';
import RealEstateUnit from '../../models/real_estate/RealEstateUnit';
import RealEstateMandate from '../../models/real_estate/RealEstateMandate';
import RealEstateSubBroker from '../../models/real_estate/RealEstateSubBroker';
import RealEstateDemand from '../../models/real_estate/RealEstateDemand';
import RealEstateSnag from '../../models/real_estate/RealEstateSnag';
import RealEstateManagedAsset from '../../models/real_estate/RealEstateManagedAsset';
import RealEstateDirectory from '../../models/real_estate/RealEstateDirectory';
import {
  ensureDirectoriesSynced,
  generateUniqueShareSlug,
  slugifyText
} from '../real_estate/directoryRouter';

export interface BrokerSeedSummary {
  size: DemoDatasetSize;
  propertiesCount: number;
  leadsCount: number;
  dealsCount: number;
  siteVisitsCount: number;
  commissionsCount: number;
  leasesCount: number;
}

const DXB_VASTU = {
  isCompliant: true,
  complianceScore: 91,
  grade: 'A',
  entranceFacing: 'North-East (Ishanya)',
  kitchenPlacement: 'South-East (Agneya)',
  masterBedroomPlacement: 'South-West (Nairutya)',
  summary: 'Waterfront Marina exposure with aligned North-East entry and South-East kitchen.',
  brahmasthanOpen: true,
  harmoniousZones: 14,
  totalZones: 16,
  entranceDegree: 38,
  verifiedAt: new Date(),
  verifiedByOs: 'broker_os' as const,
  lifeBenefits: [
    { id: 'wealth', label: 'Capital Appreciation & Yield', supportScore: 93, complianceBadge: 'Optimal', highlights: ['North-East water view boosts liquidity', 'South-West master anchors tenant stability'] }
  ],
  roomAlignments: [
    { room: 'Main Entrance', zone: 'N4-E2 (Ishanya)', alignmentLabel: 'Auspicious Morning Light', benefitPillar: 'Wealth' },
    { room: 'Open Kitchen', zone: 'S3-E3 (Agneya)', alignmentLabel: 'Agni Fire Alignment', benefitPillar: 'Health' }
  ]
};

export async function seedBrokerDataset(
  tenantId: string,
  rawSize: DemoDatasetSize = 'medium',
  reset = true
): Promise<BrokerSeedSummary> {
  const size = normalizeDemoSize(rawSize, 'medium');

  if (reset) {
    await Promise.all([
      RealEstateProperty.deleteMany({ tenantId }),
      RealEstateCommission.deleteMany({ tenantId }),
      RealEstateLease.deleteMany({ tenantId }),
      RealEstateLead.deleteMany({ tenantId, vertical: 'broker_os' }),
      RealEstateDeal.deleteMany({ tenantId, vertical: 'broker_os' }),
      RealEstateSiteVisit.deleteMany({ tenantId, vertical: 'broker_os' }),
      RealEstateMandate.deleteMany({ tenantId, vertical: 'broker_os' }),
      RealEstateSubBroker.deleteMany({ tenantId, vertical: 'broker_os' }),
      RealEstateManagedAsset.deleteMany({ tenantId, vertical: 'broker_os' }),
      RealEstateProject.deleteMany({ tenantId, vertical: 'broker_os' }),
      RealEstateUnit.deleteMany({ tenantId, vertical: 'broker_os' }),
      RealEstateDemand.deleteMany({ tenantId, vertical: 'broker_os' }),
      RealEstateSnag.deleteMany({ tenantId, vertical: 'broker_os' }),
      RealEstateDirectory.deleteMany({ tenantId, scope: 'broker' })
    ]);
  }

  await seedSharedOsMessaging(tenantId, 'broker_os', size, reset);

  if (size === 'no_data') {
    return {
      size,
      propertiesCount: 0,
      leadsCount: 0,
      dealsCount: 0,
      siteVisitsCount: 0,
      commissionsCount: 0,
      leasesCount: 0
    };
  }

  const now = new Date();
  const day = 86400000;

  // Starter Broker Finder Portfolio Folders (Resale, Co-Broking, Corporate & Rental Leasing)
  const [resaleSlug, coBrokeSlug, rentalSlug] = await Promise.all([
    generateUniqueShareSlug(`resale-direct-${tenantId.slice(-4)}`),
    generateUniqueShareSlug(`co-broking-network-${tenantId.slice(-4)}`),
    generateUniqueShareSlug(`rental-leasing-${tenantId.slice(-4)}`)
  ]);
  const [resaleFolder, coBrokeFolder, rentalFolder] = await RealEstateDirectory.insertMany([
    {
      tenantId,
      scope: 'broker',
      name: 'Resale Direct',
      slug: slugifyText('Resale Direct'),
      kind: 'folder',
      category: 'Residential',
      parentId: null,
      description: 'Exclusive owner resale mandates across South Mumbai & Marina',
      isPublicHidden: false,
      sharePolicy: {
        isEnabled: true,
        shareSlug: resaleSlug,
        hideSoldUnits: true,
        hideHeldUnits: false,
        hideExactPrice: false,
        hideCostSheet: false,
        hideLegalDocs: false,
        hideContactOwner: true
      },
      sortOrder: 1
    },
    {
      tenantId,
      scope: 'broker',
      name: 'Co-Broking Network',
      slug: slugifyText('Co-Broking Network'),
      kind: 'folder',
      category: 'Residential',
      parentId: null,
      description: 'Partner MLS shared inventory with owner masking controls',
      isPublicHidden: false,
      sharePolicy: {
        isEnabled: true,
        shareSlug: coBrokeSlug,
        hideSoldUnits: true,
        hideHeldUnits: false,
        hideExactPrice: false,
        hideCostSheet: false,
        hideLegalDocs: false,
        hideContactOwner: true
      },
      sortOrder: 2
    },
    {
      tenantId,
      scope: 'broker',
      name: 'Rental & Corporate Leasing',
      slug: slugifyText('Rental & Corporate Leasing'),
      kind: 'folder',
      category: 'Corporate',
      parentId: null,
      description: '11-month residential leases, BKC corporate suites & retail supply',
      isPublicHidden: false,
      sharePolicy: {
        isEnabled: true,
        shareSlug: rentalSlug,
        hideSoldUnits: true,
        hideHeldUnits: false,
        hideExactPrice: false,
        hideCostSheet: false,
        hideLegalDocs: false,
        hideContactOwner: true
      },
      sortOrder: 3
    }
  ]);

  // 1. Properties: 10 in medium, 100 in large (preserving PROP-DXB-001 with full Vastu)
  const targetCount = size === 'medium' ? 10 : 100;
  const propCount = targetCount;
  const invCats: Array<'Primary Developer' | 'Resale Direct' | 'Rental' | 'Co-Broking Network'> = ['Resale Direct', 'Primary Developer', 'Co-Broking Network', 'Rental'];
  const propTypes: Array<'Apartment' | 'Villa' | 'Townhouse' | 'Penthouse' | 'Office' | 'Retail' | 'Plot'> = ['Apartment', 'Penthouse', 'Villa', 'Townhouse', 'Office', 'Retail', 'Plot'];
  const propStatuses: Array<'Active' | 'Under Offer' | 'Sold' | 'Rented' | 'Draft'> = ['Active', 'Under Offer', 'Active', 'Rented', 'Sold', 'Draft'];
  const furnishings: Array<'Furnished' | 'Semi-Furnished' | 'Unfurnished'> = ['Furnished', 'Semi-Furnished', 'Unfurnished'];

  const propDocs = Array.from({ length: propCount }, (_, i) => {
    const isDxb001 = i === 1;
    const isAed = isDxb001 || i % 4 === 3;
    const cat = isDxb001 ? ('Primary Developer' as const) : invCats[i % invCats.length];
    const listingType = cat === 'Rental' ? ('Rent' as const) : cat === 'Primary Developer' && i % 2 === 1 ? ('Off-Plan' as const) : ('Sale' as const);
    const builtUp = isDxb001 ? 1640 : 1200 + (i % 8) * 350;
    const price = listingType === 'Rent'
      ? (isAed ? 18000 : 280000 + (i % 5) * 60000)
      : (isAed ? 2400000 + (i % 5) * 850000 : 38000000 + (i % 8) * 14000000);

    const propType = isDxb001 ? ('Apartment' as const) : propTypes[i % propTypes.length];
    const assignedFolderId =
      cat === 'Rental' || propType === 'Office' || propType === 'Retail'
        ? rentalFolder._id.toString()
        : cat === 'Co-Broking Network'
          ? coBrokeFolder._id.toString()
          : resaleFolder._id.toString();

    return {
      tenantId,
      vertical: 'broker_os' as const,
      folderId: assignedFolderId,
      title: isDxb001
        ? 'Dubai Marina Waterfront Sky-Villa 2BHK'
        : i === 0
          ? 'Lodha Parkside 3BHK Sea View Higher Floor'
          : `${isAed ? 'Dubai Marina' : i % 2 === 0 ? 'Worli Sea Face' : 'Pali Hill Bandra'} ${propType} #${i + 1}`,
      propertyCode: isDxb001 ? 'PROP-DXB-001' : `${isAed ? 'PROP-DXB' : 'PROP-MUM'}-${String(101 + i).padStart(3, '0')}`,
      country: isAed ? ('AE' as const) : ('IN' as const),
      city: isAed ? 'Dubai' : 'Mumbai',
      community: isDxb001 ? 'Dubai Marina' : isAed ? 'Downtown Dubai' : i % 2 === 0 ? 'Worli' : 'Bandra West',
      address: isDxb001 ? 'Marina Crown Promenade, Plot 14, Dubai' : isAed ? 'Boulevard Plaza, Dubai' : 'Worli Sea Face, Mumbai 400018',
      propertyType: propType,
      listingType,
      bedrooms: propType === 'Office' || propType === 'Retail' ? 0 : 2 + (i % 3),
      bathrooms: 2 + (i % 3),
      builtUpAreaSqFt: builtUp,
      carpetAreaSqFt: Math.round(builtUp * 0.74),
      price,
      currency: isAed ? ('AED' as const) : ('INR' as const),
      pricePerSqFt: Math.round(price / builtUp),
      status: isDxb001 ? ('Under Offer' as const) : listingType === 'Rent' ? ('Rented' as const) : propStatuses[i % propStatuses.length],
      permitNumber: isDxb001 ? 'TRK-7192834011' : `MAHARERA-A519000${18400 + i}`,
      furnishingStatus: furnishings[i % furnishings.length],
      featured: i < 4 || isDxb001,
      assignedAgentName: isAed ? 'Nadia Al-Qasimi' : i % 2 === 0 ? 'Vikram Roy' : 'Rohan Mehta',
      inventoryCategory: cat,
      portalSyndication: isAed
        ? { propertyFinder: true, bayut: true }
        : { ninetyNineAcres: true, magicBricks: i % 3 !== 2 },
      ...(cat === 'Resale Direct' || cat === 'Co-Broking Network'
        ? { ownerDetails: { name: `Owner Trust ${i + 1}`, phone: `+91984000${String(9001 + i).padStart(4, '0')}`, flatNumber: `Wing A-${1001 + i}`, isMaskedForCoBroking: true, unmaskRequested: i % 2 === 1 } }
        : {}),
      ...(cat === 'Primary Developer'
        ? { developerDetails: { builderName: 'Lodha / Emaar Mandate', projectReraId: `RERA-${1800 + i}`, possessionDate: 'Ready Now', constructionStatus: 'Ready to Move' as const } }
        : {}),
      ...(cat === 'Co-Broking Network'
        ? { coBrokingDetails: { isSharedOnNetwork: true, partnerBrokerName: 'PropCraft Advisory', partnerReraId: 'A51800021902', splitTerms: '50:50 Commission Split', listingLocked: false } }
        : {}),
      vastu: isDxb001 ? DXB_VASTU : { ...DXB_VASTU, complianceScore: 86 + (i % 10) },
      comparativeInsights: { vastuRank: 'Top 10% Vastu Mandate', carpetEfficiencyPercent: 74, floorPremiumTag: 'High-Floor Sea Breeze' },
      images: [isDxb001
        ? 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=1000&auto=format&fit=crop'
        : 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=1000&auto=format&fit=crop']
    };
  });
  await RealEstateProperty.insertMany(propDocs);

  // 2. Broker Buyers: 10 in medium, 100 in large
  const buyerCount = targetCount;
  const brkSources: Array<'99acres' | 'MagicBricks' | 'PropertyFinder' | 'Bayut' | 'Channel Partner' | 'Referral' | 'Walk-in'> = [
    '99acres', 'PropertyFinder', 'Channel Partner', 'MagicBricks', 'Bayut', 'Referral', 'Walk-in'
  ];
  const ratings: Array<'Hot' | 'Warm' | 'Cold'> = ['Hot', 'Warm', 'Cold'];
  const brkStages: Array<'New' | 'Contacted' | 'Site Visit Scheduled' | 'Visited' | 'Negotiation' | 'Booked' | 'Lost'> = [
    'Visited', 'Negotiation', 'Site Visit Scheduled', 'Booked', 'Contacted', 'New', 'Lost'
  ];

  const brkLeadDocs = Array.from({ length: buyerCount }, (_, i) => {
    const prop = propDocs[i % propDocs.length];
    const isAed = prop.country === 'AE';
    const fullName = i === 0 ? 'Karanvir Malhotra' : i === 1 ? 'Elena Rostova' : `Broker Buyer #${i + 1}`;
    return {
      tenantId,
      vertical: 'broker_os' as const,
      name: fullName,
      fullName,
      phone: `+91984000${String(4001 + i).padStart(4, '0')}`,
      email: `buyer${i + 1}@example.in`,
      country: prop.country,
      source: brkSources[i % brkSources.length],
      stage: brkStages[i % brkStages.length],
      score: Math.min(98, 52 + (i * 9) % 46),
      budgetMin: isAed ? 2200000 : 35000000,
      budgetMax: isAed ? 5500000 : 120000000,
      currency: prop.currency,
      preferredType: 'Apartment' as const,
      preferredLocations: [prop.community],
      preferredCommunity: prop.community,
      preferredCity: prop.city,
      bedroomPreference: prop.bedrooms > 0 ? `${prop.bedrooms} BHK` : 'Commercial',
      propertyTypeInterest: prop.propertyType,
      rating: ratings[i % ratings.length],
      assignedAgentName: prop.assignedAgentName,
      slaStatus: (i % 5 === 1 ? 'warning' : 'healthy') as 'healthy' | 'warning'
    };
  });
  await RealEstateLead.insertMany(brkLeadDocs);

  // 3. Broker Deals: 10 in medium, 100 in large
  const dealCount = targetCount;
  const dealCats: Array<'Primary Developer' | 'Resale' | 'Commercial' | 'Rental'> = ['Resale', 'Primary Developer', 'Resale', 'Commercial', 'Rental'];
  const dealStages: Array<'Qualified' | 'Proposal' | 'Negotiation' | 'Token Received' | 'Agreement Executed' | 'Closed Won' | 'Closed Lost'> = [
    'Proposal', 'Negotiation', 'Qualified', 'Closed Won', 'Token Received', 'Agreement Executed'
  ];

  const brkDealDocs = Array.from({ length: dealCount }, (_, i) => {
    const prop = propDocs[i % propDocs.length];
    const buyer = brkLeadDocs[i % brkLeadDocs.length];
    const isCoBroke = i % 3 === 2;
    return {
      tenantId,
      vertical: 'broker_os' as const,
      dealNumber: `BRK-DEAL-2026-${String(i + 1).padStart(3, '0')}`,
      clientName: buyer.fullName,
      clientPhone: buyer.phone,
      agentName: prop.assignedAgentName,
      propertyOrUnitTitle: prop.title,
      dealType: prop.listingType === 'Rent' ? ('Lease' as const) : ('Sale' as const),
      dealValue: prop.price,
      commissionPercentage: 2,
      grossCommission: Math.round(prop.price * 0.02),
      currency: prop.currency,
      stage: dealStages[i % dealStages.length],
      country: prop.country,
      dealCategory: dealCats[i % dealCats.length],
      ...(isCoBroke ? { coBroker: { isCoBrokered: true, partnerBrokerName: 'PropCraft Advisory', partnerReraId: 'A51800021902', splitRatio: '50:50', splitLockedAt: now } } : {}),
      offers: i % 2 === 1 ? [{ offeredBy: 'Buyer' as const, amount: Math.round(prop.price * 0.96), terms: '14-day NOC', date: now, status: 'Pending' as const }] : [],
      expectedCloseDate: new Date(now.getTime() + ((i % 30) + 5) * day)
    };
  });
  await RealEstateDeal.insertMany(brkDealDocs);

  // 4. Broker Site Visits: 10 in medium, 100 in large
  const visitCount = targetCount;
  const visitStatuses: Array<'Scheduled' | 'Completed' | 'Cancelled' | 'No Show'> = ['Scheduled', 'Completed', 'Cancelled', 'No Show'];
  const visitDocs = Array.from({ length: visitCount }, (_, i) => {
    const deal = brkDealDocs[i % brkDealDocs.length];
    const st = visitStatuses[i % visitStatuses.length];
    return {
      tenantId,
      vertical: 'broker_os' as const,
      clientName: deal.clientName,
      clientPhone: deal.clientPhone,
      agentName: deal.agentName,
      projectNameOrProperty: deal.propertyOrUnitTitle,
      scheduledAt: new Date(now.getTime() + ((i % 10) - 2) * day),
      status: st,
      ...(st === 'Completed' ? { feedbackRating: 5, feedbackNotes: 'High interest walkthrough' } : {}),
      nextStep: st === 'Completed' ? ('Make Offer' as const) : ('Schedule 2nd Visit' as const)
    };
  });
  await RealEstateSiteVisit.insertMany(visitDocs);

  // 5. Commissions: 10 in medium, 100 in large
  const commCount = targetCount;
  const payoutStatuses: Array<'Pending Approval' | 'Approved' | 'Disbursed'> = ['Disbursed', 'Pending Approval', 'Approved'];
  const trancheStates: Array<'Pending' | 'Due' | 'Overdue' | 'Received' | 'Clawed Back'> = ['Received', 'Due', 'Pending', 'Overdue', 'Clawed Back'];

  const commDocs = Array.from({ length: commCount }, (_, i) => {
    const deal = brkDealDocs[i % brkDealDocs.length];
    const gross = Math.max(100000, deal.grossCommission);
    const tds = Math.round(gross * 0.05);
    const gst = Math.round(gross * 0.18);
    const agentPay = Math.round(gross * 0.5);
    const retention = gross - agentPay;
    return {
      tenantId,
      dealNumber: deal.dealNumber,
      clientName: deal.clientName,
      propertyTitle: deal.propertyOrUnitTitle,
      developerName: i % 2 === 0 ? 'Lodha / JVPD Group' : 'Direct Resale Owner',
      dealValue: deal.dealValue,
      grossCommission: gross,
      agentName: deal.agentName,
      agentSharePercentage: 50,
      agentPayout: agentPay,
      teamLeadOverride: Math.round(gross * 0.05),
      brokerageRetention: retention,
      tdsDeduction: tds,
      currency: deal.currency === 'AED' ? ('AED' as const) : ('INR' as const),
      payoutStatus: payoutStatuses[i % payoutStatuses.length],
      ...(i % 3 === 0 ? { disbursedAt: new Date(now.getTime() - 2 * day) } : {}),
      netProfit: retention - tds,
      tranches: [
        { trancheNumber: 1, name: 'ATS Signing (50%)', percentage: 50, amount: Math.round(gross * 0.5), dueMilestone: 'Registration', status: trancheStates[i % trancheStates.length], dueDate: new Date(now.getTime() + 10 * day) },
        { trancheNumber: 2, name: 'Possession Slab (50%)', percentage: 50, amount: Math.round(gross * 0.5), dueMilestone: 'Handover', status: trancheStates[(i + 1) % trancheStates.length], dueDate: new Date(now.getTime() + 30 * day) }
      ],
      gstDetails: i % 2 === 0
        ? { gstType: 'CGST+SGST' as const, gstRate: 18, gstAmount: gst, cgst: Math.round(gst / 2), sgst: Math.round(gst / 2), invoiceNumber: `GST-26-${100 + i}` }
        : { gstType: 'IGST' as const, gstRate: 18, gstAmount: gst, igst: gst },
      tdsDetails: { section: (i % 2 === 0 ? '194H' : '194M') as '194H' | '194M', rate: 5, amount: tds, form26asStatus: (i % 2 === 0 ? 'Matched' : 'Pending') as 'Matched' | 'Pending' },
      expenses: [{ expenseId: `EXP-${100 + i}`, category: 'Site Branding' as const, description: 'Brochure & photography', amount: 18000, date: now }],
      ancillary: { homeLoanDsaPayout: 45000, interiorReferralPayout: 0, legalRegistrationFee: 15000, totalAncillaryRevenue: 60000 }
    };
  });
  await RealEstateCommission.insertMany(commDocs);

  // 6. Leases: 10 in medium, 100 in large
  const leaseCount = targetCount;
  const leaseStatuses: Array<'Active' | 'Expiring Soon' | 'Expired' | 'Terminated'> = ['Active', 'Expiring Soon', 'Active', 'Expired', 'Terminated'];
  const agrTypes: Array<'Leave & License (11 Months)' | 'Standard Commercial Lease' | 'Residential Long Term'> = [
    'Leave & License (11 Months)', 'Standard Commercial Lease', 'Residential Long Term'
  ];
  const renewStates: Array<'Not Due' | 'Renewal Reminder Sent' | 'Renewed' | 'Vacating'> = ['Not Due', 'Renewal Reminder Sent', 'Renewed', 'Vacating'];
  const policeStates: Array<'Pending' | 'Completed' | 'Exempt'> = ['Completed', 'Pending', 'Exempt'];

  const leaseDocs = Array.from({ length: leaseCount }, (_, i) => {
    const isAed = i % 5 === 4;
    const rent = isAed ? 16500 : 185000 + (i % 6) * 45000;
    const st = leaseStatuses[i % leaseStatuses.length];
    return {
      tenantId,
      leaseNumber: isAed ? `EJARI-DXB-2026-${10 + i}` : `LL-MUM-2026-${String(10 + i).padStart(2, '0')}`,
      propertyTitle: isAed ? `Dubai Marina Waterfront Suite #${i + 1}` : `Bandra & BKC Suite #${i + 1}`,
      tenantName: brkLeadDocs[i % brkLeadDocs.length].fullName,
      tenantPhone: brkLeadDocs[i % brkLeadDocs.length].phone,
      tenantEmail: brkLeadDocs[i % brkLeadDocs.length].email,
      ownerName: `Landlord Trust #${i + 1}`,
      monthlyRent: rent,
      securityDeposit: rent * 5,
      leaseStartDate: new Date(now.getTime() - 250 * day),
      leaseEndDate: new Date(now.getTime() + (st === 'Expired' ? -25 : st === 'Expiring Soon' ? 22 : 180) * day),
      currency: isAed ? ('AED' as const) : ('INR' as const),
      status: st,
      ejariOrRegistrationNumber: isAed ? `EJARI-${910000 + i}` : `IGRS-MUM-${88400 + i}`,
      rentPaymentFrequency: (isAed ? 'Quarterly' : 'Monthly') as 'Monthly' | 'Quarterly',
      arrearsAmount: st === 'Expired' ? rent : 0,
      nextRentDueDate: new Date(now.getTime() + 5 * day),
      workOrdersCount: i % 3,
      agreementType: agrTypes[i % agrTypes.length],
      annualEscalationPercentage: 5 + (i % 3) * 2,
      escalatedNewRent: Math.round(rent * 1.07),
      renewalStatus: renewStates[i % renewStates.length],
      policeVerificationStatus: policeStates[i % policeStates.length],
      brokerRenewalCommission: Math.round(rent * 0.5),
      stampDutyRegistrationPaid: true
    };
  });
  await RealEstateLease.insertMany(leaseDocs);

  // 7. Standalone Channel Partner Mandates, Units, Sub-Brokers, Demands, Snags & Managed Assets
  const mandateProjects = await RealEstateProject.insertMany([
    {
      tenantId,
      vertical: 'broker_os',
      name: 'Crestview Seafront Residences',
      slug: `crestview-seafront-${tenantId.slice(-4)}`,
      projectCode: 'CP-MND-001',
      developerName: 'Rustomjee / JV Partner Developers',
      country: 'IN',
      city: 'Mumbai',
      location: 'Worli Sea Face',
      reraNumber: 'MH-RERA-P51800051209',
      projectType: 'Residential',
      launchDate: new Date(now.getTime() - 180 * day),
      completionDate: new Date(now.getTime() + 365 * day),
      status: 'Under Construction',
      totalUnits: 12,
      availableUnits: 9,
      grossDevelopmentValue: 780000000,
      estimatedConstructionCost: 480000000,
      projectedProfitMargin: 32,
      phases: [
        { phaseName: 'Tower Solitaire', towerName: 'Tower A', totalFloors: 24, unitsCount: 12, completionTarget: 'Dec 2026' }
      ]
    },
    {
      tenantId,
      vertical: 'broker_os',
      name: 'Indiranagar Aurelia Suits',
      slug: `indiranagar-aurelia-${tenantId.slice(-4)}`,
      projectCode: 'CP-MND-002',
      developerName: 'Prestige Craft Infra LLP',
      country: 'IN',
      city: 'Bengaluru',
      location: '100 Feet Road, Indiranagar',
      reraNumber: 'KA-RERA-PRM-1251-446',
      projectType: 'Residential',
      launchDate: new Date(now.getTime() - 540 * day),
      completionDate: new Date(now.getTime() - 15 * day),
      status: 'Ready to Move',
      totalUnits: 6,
      availableUnits: 4,
      grossDevelopmentValue: 260000000,
      estimatedConstructionCost: 170000000,
      projectedProfitMargin: 29,
      phases: [
        { phaseName: 'OC Ready Wing', towerName: 'East Wing', totalFloors: 8, unitsCount: 6, completionTarget: 'Ready OC' }
      ]
    }
  ]);

  const mandateDocs = await RealEstateMandate.insertMany([
    {
      tenantId,
      vertical: 'broker_os',
      mandateCode: 'MND-2026-001',
      projectId: mandateProjects[0]._id.toString(),
      projectName: mandateProjects[0].name,
      developerName: mandateProjects[0].developerName,
      developerContactName: 'Siddharth Mehta',
      developerContactPhone: '+919820112233',
      reraNumber: mandateProjects[0].reraNumber,
      mandateType: 'Sole Selling',
      status: 'Active',
      commissionSlabPct: 3.0,
      volumeAcceleratorPct: 0.5,
      subBrokerDefaultSplitPct: 50,
      leadProtectionDays: 60,
      targetUnits: 12,
      unitsSoldCount: 2,
      validFrom: new Date(now.getTime() - 60 * day),
      validTo: new Date(now.getTime() + 240 * day),
      notes: 'Exclusive Worli South Wing sole-selling mandate including post-booking collections and NRI leasing.'
    },
    {
      tenantId,
      vertical: 'broker_os',
      mandateCode: 'MND-2026-002',
      projectId: mandateProjects[1]._id.toString(),
      projectName: mandateProjects[1].name,
      developerName: mandateProjects[1].developerName,
      developerContactName: 'Ananya Hegde',
      developerContactPhone: '+919845007788',
      reraNumber: mandateProjects[1].reraNumber,
      mandateType: 'Exclusive Post-OC',
      status: 'Active',
      commissionSlabPct: 2.5,
      volumeAcceleratorPct: 0.75,
      subBrokerDefaultSplitPct: 45,
      leadProtectionDays: 45,
      targetUnits: 6,
      unitsSoldCount: 1,
      validFrom: new Date(now.getTime() - 30 * day),
      validTo: new Date(now.getTime() + 180 * day),
      notes: 'Ready-to-move OC stock takeover with snagging clearance, key custody, and corporate leasing desk.'
    }
  ]);

  const seededUnits: any[] = [];
  for (let uIdx = 0; uIdx < 12; uIdx++) {
    const floor = 14 + Math.floor(uIdx / 4);
    const series = (uIdx % 4) + 1;
    const unitNum = `A-${floor}0${series}`;
    const st = uIdx === 0 ? 'Booked' : uIdx === 1 ? 'Sold' : uIdx === 2 ? 'Held' : 'Available';
    const val = 48500000 + uIdx * 1250000;
    seededUnits.push({
      tenantId,
      vertical: 'broker_os',
      projectId: mandateProjects[0]._id.toString(),
      projectName: mandateProjects[0].name,
      projectSlug: mandateProjects[0].slug,
      unitNumber: unitNum,
      slug: `${mandateProjects[0].slug}-${unitNum.toLowerCase()}`,
      tower: 'Tower A',
      floor,
      unitType: series % 2 === 0 ? '4BHK' : '3BHK',
      carpetAreaSqFt: series % 2 === 0 ? 1840 : 1420,
      superBuiltUpSqFt: series % 2 === 0 ? 2420 : 1890,
      facing: series % 2 === 0 ? 'Sea View' : 'East',
      baseRatePerSqFt: 24500,
      floorRisePerSqFt: 150,
      plcCharge: 750000,
      carParkingCost: 900000,
      isOcReceived: false,
      totalAgreementValue: val,
      currency: 'INR',
      status: st,
      ...(st === 'Held'
        ? {
            heldByBuyerName: 'Karanvir Malhotra',
            heldByAgentName: 'Rohan Deshmukh',
            holdExpiresAt: new Date(now.getTime() + 45 * 60000)
          }
        : {}),
      ...(st === 'Booked' || st === 'Sold'
        ? { heldByBuyerName: uIdx === 0 ? 'Elena Rostova' : 'Vikramaditya Rao', heldByAgentName: 'Rohan Deshmukh' }
        : {})
    });
  }
  for (let uIdx = 0; uIdx < 6; uIdx++) {
    const floor = 4 + Math.floor(uIdx / 2);
    const series = (uIdx % 2) + 1;
    const unitNum = `EW-${floor}0${series}`;
    const st = uIdx === 0 ? 'Booked' : uIdx === 1 ? 'Reserved' : 'Available';
    seededUnits.push({
      tenantId,
      vertical: 'broker_os',
      projectId: mandateProjects[1]._id.toString(),
      projectName: mandateProjects[1].name,
      projectSlug: mandateProjects[1].slug,
      unitNumber: unitNum,
      slug: `${mandateProjects[1].slug}-${unitNum.toLowerCase()}`,
      tower: 'East Wing',
      floor,
      unitType: '3BHK',
      carpetAreaSqFt: 1520,
      superBuiltUpSqFt: 1980,
      facing: 'Park Facing',
      baseRatePerSqFt: 19200,
      floorRisePerSqFt: 100,
      plcCharge: 350000,
      carParkingCost: 600000,
      isOcReceived: true,
      totalAgreementValue: 39800000 + uIdx * 800000,
      currency: 'INR',
      status: st,
      ...(st === 'Booked'
        ? { heldByBuyerName: 'Elena Rostova', heldByAgentName: 'Rohan Deshmukh' }
        : st === 'Reserved'
          ? { heldByBuyerName: 'Meera Krishnan', heldByAgentName: 'Vikram Joshi' }
          : {})
    });
  }
  const seededUnitDocs = await RealEstateUnit.insertMany(seededUnits);

  const subBrokers = await RealEstateSubBroker.insertMany([
    {
      tenantId,
      vertical: 'broker_os',
      subBrokerCode: 'SUB-1041',
      agencyName: 'PropCraft Advisory LLP',
      contactPerson: 'Nikhil Kulkarni',
      phone: '+919821044556',
      email: 'nikhil@propcraft.in',
      reraNumber: 'MH-RERA-A51800021902',
      panNumber: 'AABCP7721Q',
      tdsSection: '194H',
      defaultSplitPct: 50,
      kycStatus: 'Verified',
      active: true
    },
    {
      tenantId,
      vertical: 'broker_os',
      subBrokerCode: 'SUB-1042',
      agencyName: 'SouthPoint Realty Associates',
      contactPerson: 'Meenakshi Iyer',
      phone: '+919845123890',
      email: 'meenakshi@southpoint.in',
      reraNumber: 'KA-RERA-AG-008412',
      panNumber: 'AAICS3319L',
      tdsSection: '194H',
      defaultSplitPct: 45,
      kycStatus: 'Verified',
      active: true
    },
    {
      tenantId,
      vertical: 'broker_os',
      subBrokerCode: 'SUB-1043',
      agencyName: 'Harborline Homes',
      contactPerson: 'Samarth Joshi',
      phone: '+919819220045',
      reraNumber: 'MH-RERA-A51900018822',
      tdsSection: '194H',
      defaultSplitPct: 40,
      kycStatus: 'Pending Review',
      active: true
    }
  ]);

  const insertedDeals = await RealEstateDeal.find({ tenantId, vertical: 'broker_os' }).sort({ createdAt: 1 });
  const unitA1401 = seededUnitDocs.find((u) => u.unitNumber === 'A-1401');
  const unitEw401 = seededUnitDocs.find((u) => u.unitNumber === 'EW-401');
  const unitA1403 = seededUnitDocs.find((u) => u.unitNumber === 'A-1403');
  if (insertedDeals.length > 0) {
    await RealEstateDeal.updateOne(
      { _id: insertedDeals[0]._id },
      {
        $set: {
          mandateId: mandateDocs[0]._id.toString(),
          projectId: mandateProjects[0]._id.toString(),
          projectName: mandateProjects[0].name,
          unitId: unitA1401?._id.toString(),
          unitNumber: 'A-1401',
          subBrokerId: subBrokers[0]._id.toString(),
          subBrokerName: subBrokers[0].agencyName,
          subBrokerSplitPct: 50,
          allotmentNumber: 'ALT-CREST-1401',
          bbaStatus: 'Executed',
          totalPaid: 14550000,
          homeLoan: {
            required: true,
            bankName: 'HDFC Bank Home Loans',
            dsaName: 'Rajeshwari Finance Desk',
            dsaPhone: '+919820991100',
            stage: 'Sanctioned',
            sanctionedAmount: 36000000,
            applicationRef: 'HDFC-HL-882910',
            updatedAt: now
          },
          registrationMilestone: {
            allotmentIssuedAt: new Date(now.getTime() - 18 * day),
            bbaExecutedAt: new Date(now.getTime() - 9 * day),
            stampDutyPaid: true,
            stampDutyAmount: 2910000,
            registrationNumber: 'BBE-4-2026-8812'
          },
          possessionStatus: 'Snagging Scheduled'
        }
      }
    );
  }
  if (insertedDeals.length > 1) {
    await RealEstateDeal.updateOne(
      { _id: insertedDeals[1]._id },
      {
        $set: {
          mandateId: mandateDocs[1]._id.toString(),
          projectId: mandateProjects[1]._id.toString(),
          projectName: mandateProjects[1].name,
          unitId: unitEw401?._id.toString(),
          unitNumber: 'EW-401',
          allotmentNumber: 'ALT-AUR-401',
          bbaStatus: 'Executed',
          totalPaid: 39800000,
          homeLoan: {
            required: false,
            stage: 'Disbursed',
            updatedAt: now
          },
          possessionStatus: 'Converted to Managed Asset'
        }
      }
    );
  }
  if (insertedDeals.length > 2 && unitA1403) {
    await RealEstateDeal.updateOne(
      { _id: insertedDeals[2]._id },
      {
        $set: {
          mandateId: mandateDocs[0]._id.toString(),
          projectId: mandateProjects[0]._id.toString(),
          projectName: mandateProjects[0].name,
          unitId: unitA1403._id.toString(),
          unitNumber: 'A-1403',
          stage: 'Token Received'
        }
      }
    );
  }

  await RealEstateDemand.insertMany([
    {
      tenantId,
      vertical: 'broker_os',
      demandNumber: 'CP-DM-2026-1001',
      mandateId: mandateDocs[0]._id.toString(),
      dealId: insertedDeals[0]?._id.toString(),
      dealNumber: insertedDeals[0]?.dealNumber || 'BRK-DEAL-2026-001',
      projectId: mandateProjects[0]._id.toString(),
      projectName: mandateProjects[0].name,
      unitNumber: 'A-1401',
      buyerName: insertedDeals[0]?.clientName || 'Karanvir Malhotra',
      buyerPhone: insertedDeals[0]?.clientPhone || '+919840004001',
      milestoneName: 'Allotment & ATS 20% Tranche',
      dueDate: new Date(now.getTime() - 5 * day),
      baseAmount: 9700000,
      gstAmount: 485000,
      totalDue: 10185000,
      paidAmount: 10185000,
      escrowPercent: 70,
      currency: 'INR',
      status: 'Paid',
      paymentMode: 'RTGS',
      transactionRef: 'UTR-99281726',
      paidAt: new Date(now.getTime() - 6 * day)
    },
    {
      tenantId,
      vertical: 'broker_os',
      demandNumber: 'CP-DM-2026-1002',
      mandateId: mandateDocs[0]._id.toString(),
      dealId: insertedDeals[0]?._id.toString(),
      dealNumber: insertedDeals[0]?.dealNumber || 'BRK-DEAL-2026-001',
      projectId: mandateProjects[0]._id.toString(),
      projectName: mandateProjects[0].name,
      unitNumber: 'A-1401',
      buyerName: insertedDeals[0]?.clientName || 'Karanvir Malhotra',
      buyerPhone: insertedDeals[0]?.clientPhone || '+919840004001',
      milestoneName: '20th Floor Slab Completion',
      dueDate: new Date(now.getTime() - 2 * day),
      baseAmount: 7275000,
      gstAmount: 363750,
      totalDue: 7638750,
      paidAmount: 2500000,
      escrowPercent: 70,
      currency: 'INR',
      status: 'Overdue'
    },
    {
      tenantId,
      vertical: 'broker_os',
      demandNumber: 'CP-DM-2026-1003',
      mandateId: mandateDocs[1]._id.toString(),
      dealId: insertedDeals[1]?._id.toString(),
      dealNumber: insertedDeals[1]?.dealNumber || 'BRK-DEAL-2026-002',
      projectId: mandateProjects[1]._id.toString(),
      projectName: mandateProjects[1].name,
      unitNumber: 'EW-401',
      buyerName: insertedDeals[1]?.clientName || 'Elena Rostova',
      buyerPhone: insertedDeals[1]?.clientPhone || '+919840004002',
      milestoneName: 'OC Possession & Society Corpus',
      dueDate: new Date(now.getTime() + 10 * day),
      baseAmount: 3980000,
      gstAmount: 0,
      totalDue: 3980000,
      paidAmount: 0,
      escrowPercent: 70,
      currency: 'INR',
      status: 'Issued'
    }
  ]);

  const seededAssets = await RealEstateManagedAsset.insertMany([
    {
      tenantId,
      vertical: 'broker_os',
      assetCode: 'AST-2026-101',
      sourceDealId: insertedDeals[1]?._id.toString(),
      projectId: mandateProjects[1]._id.toString(),
      projectName: mandateProjects[1].name,
      tower: 'East Wing',
      unitNumber: 'EW-401',
      propertyTitle: 'Indiranagar Aurelia Suits · Unit EW-401',
      ownerName: 'Elena Rostova',
      ownerPhone: '+971504429910',
      ownerEmail: 'elena.nri@example.com',
      ownerType: 'NRI Investor',
      mandateStatus: 'Managed Leasing',
      managementFeePct: 8,
      keyCustody: {
        keysHeldCount: 3,
        accessCardsCount: 2,
        parkingStickersCount: 2,
        lockerSlot: 'Vault B-14',
        custodianName: 'Rohan Deshmukh'
      },
      snagClearanceStatus: 'Cleared',
      societyNocStatus: 'Society Formed',
      rentLedger: [
        {
          monthKey: new Date(now.getTime() - 30 * day).toISOString().slice(0, 7),
          rentDue: 145000,
          maintenanceDue: 12000,
          collectedAmount: 145000,
          managementFeeDeducted: 11600,
          netOwnerPayout: 133400,
          status: 'Disbursed to Owner',
          collectedAt: new Date(now.getTime() - 25 * day),
          payoutRef: 'NRE-REMIT-4410'
        },
        {
          monthKey: now.toISOString().slice(0, 7),
          rentDue: 145000,
          maintenanceDue: 12000,
          collectedAmount: 145000,
          managementFeeDeducted: 11600,
          netOwnerPayout: 133400,
          status: 'Collected',
          collectedAt: now
        }
      ],
      maintenanceTickets: [
        {
          ticketId: 'TCK-2201',
          title: 'Master bath concealed diverter pressure drop',
          category: 'Plumbing',
          reportedBy: 'Tenant',
          vendorName: 'UrbanFix Plumbing',
          estimatedCost: 4800,
          ownerApproved: true,
          status: 'In Progress',
          createdAt: new Date(now.getTime() - 2 * day)
        }
      ],
      resaleWatch: {
        purchasePrice: 39800000,
        targetExitPrice: 54000000,
        holdSinceDate: new Date(now.getTime() - 400 * day),
        targetExitDate: new Date(now.getTime() + 330 * day),
        resaleMandateSigned: true
      }
    },
    {
      tenantId,
      vertical: 'broker_os',
      assetCode: 'AST-2026-102',
      projectId: mandateProjects[0]._id.toString(),
      projectName: mandateProjects[0].name,
      tower: 'Tower A',
      unitNumber: 'A-1401',
      propertyTitle: 'Crestview Seafront Residences · Unit A-1401',
      ownerName: 'Karanvir Malhotra',
      ownerPhone: '+919840004001',
      ownerType: 'Domestic Investor',
      mandateStatus: 'Handover In Progress',
      managementFeePct: 6,
      keyCustody: {
        keysHeldCount: 2,
        accessCardsCount: 2,
        parkingStickersCount: 1,
        lockerSlot: 'Vault A-03',
        custodianName: 'Vikram Joshi'
      },
      snagClearanceStatus: 'Open Snags',
      societyNocStatus: 'Pending Developer NOC',
      resaleWatch: {
        purchasePrice: 48500000,
        targetExitPrice: 66000000,
        holdSinceDate: new Date(now.getTime() - 800 * day),
        targetExitDate: new Date(now.getTime() + 90 * day),
        resaleMandateSigned: false
      }
    }
  ]);

  if (insertedDeals.length > 1) {
    await RealEstateDeal.updateOne(
      { _id: insertedDeals[1]._id },
      { $set: { managedAssetId: seededAssets[0]._id.toString() } }
    );
  }

  await RealEstateSnag.insertMany([
    {
      tenantId,
      vertical: 'broker_os',
      managedAssetId: seededAssets[1]._id.toString(),
      projectId: mandateProjects[0]._id.toString(),
      projectName: mandateProjects[0].name,
      tower: 'Tower A',
      unitNumber: 'A-1401',
      title: 'Balcony sliding track alignment stiff near sea-facing corner',
      category: 'Carpentry & Glazing',
      severity: 'Major',
      status: 'Open',
      assignedContractor: 'AluGlass Facade Crew',
      reportedByName: 'Vikram Joshi (CP Handover)',
      dueDate: new Date(now.getTime() + 4 * day)
    },
    {
      tenantId,
      vertical: 'broker_os',
      managedAssetId: seededAssets[1]._id.toString(),
      projectId: mandateProjects[0]._id.toString(),
      projectName: mandateProjects[0].name,
      tower: 'Tower A',
      unitNumber: 'A-1401',
      title: 'Utility duct waterproofing touch-up before kitchen modular fitout',
      category: 'Waterproofing',
      severity: 'Critical',
      status: 'In Remediation',
      assignedContractor: 'BuildShield Engineers',
      reportedByName: 'Karanvir Malhotra (Buyer Walkthrough)',
      dueDate: new Date(now.getTime() + 2 * day)
    },
    {
      tenantId,
      vertical: 'broker_os',
      managedAssetId: seededAssets[0]._id.toString(),
      projectId: mandateProjects[1]._id.toString(),
      projectName: mandateProjects[1].name,
      tower: 'East Wing',
      unitNumber: 'EW-401',
      title: 'Pre-possession DB earthing & VRV AC commissioning verified',
      category: 'MEP',
      severity: 'Minor',
      status: 'Verified Closed',
      assignedContractor: 'VoltEdge MEP',
      reportedByName: 'Rohan Deshmukh (CP Handover)',
      resolvedAt: new Date(now.getTime() - 20 * day),
      buyerSignedOffAt: new Date(now.getTime() - 19 * day)
    }
  ]);

  await ensureDirectoriesSynced(tenantId, 'broker');

  return {
    size,
    propertiesCount: propDocs.length,
    leadsCount: brkLeadDocs.length,
    dealsCount: brkDealDocs.length,
    siteVisitsCount: visitDocs.length,
    commissionsCount: commDocs.length,
    leasesCount: leaseDocs.length
  };
}
