import { DemoDatasetSize, normalizeDemoSize } from '../tenant/Tenant';
import { seedSharedOsMessaging } from './sharedOsSeed';
import RealEstateProperty from '../../models/real_estate/RealEstateProperty';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import RealEstateDeal from '../../models/real_estate/RealEstateDeal';
import RealEstateSiteVisit from '../../models/real_estate/RealEstateSiteVisit';
import RealEstateCommission from '../../models/real_estate/RealEstateCommission';
import RealEstateLease from '../../models/real_estate/RealEstateLease';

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
      RealEstateSiteVisit.deleteMany({ tenantId, vertical: 'broker_os' })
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

    return {
      tenantId,
      vertical: 'broker_os' as const,
      title: isDxb001
        ? 'Dubai Marina Waterfront Sky-Villa 2BHK'
        : i === 0
          ? 'Lodha Parkside 3BHK Sea View Higher Floor'
          : `${isAed ? 'Dubai Marina' : i % 2 === 0 ? 'Worli Sea Face' : 'Pali Hill Bandra'} ${propTypes[i % propTypes.length]} #${i + 1}`,
      propertyCode: isDxb001 ? 'PROP-DXB-001' : `${isAed ? 'PROP-DXB' : 'PROP-MUM'}-${String(101 + i).padStart(3, '0')}`,
      country: isAed ? ('AE' as const) : ('IN' as const),
      city: isAed ? 'Dubai' : 'Mumbai',
      community: isDxb001 ? 'Dubai Marina' : isAed ? 'Downtown Dubai' : i % 2 === 0 ? 'Worli' : 'Bandra West',
      address: isDxb001 ? 'Marina Crown Promenade, Plot 14, Dubai' : isAed ? 'Boulevard Plaza, Dubai' : 'Worli Sea Face, Mumbai 400018',
      propertyType: isDxb001 ? ('Apartment' as const) : propTypes[i % propTypes.length],
      listingType,
      bedrooms: propTypes[i % propTypes.length] === 'Office' || propTypes[i % propTypes.length] === 'Retail' ? 0 : 2 + (i % 3),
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
