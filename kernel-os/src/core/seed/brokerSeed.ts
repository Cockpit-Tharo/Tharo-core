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
import RealEstateBuyerRequirement from '../../models/real_estate/RealEstateBuyerRequirement';
import RealEstateCpTag from '../../models/real_estate/RealEstateCpTag';
import RealEstateActivityTask from '../../models/real_estate/RealEstateActivityTask';
import RealEstateListingImport from '../../models/real_estate/RealEstateListingImport';
import RealEstateCampaign from '../../models/real_estate/RealEstateCampaign';
import RealEstatePortalRequest from '../../models/real_estate/RealEstatePortalRequest';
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
      RealEstateDirectory.deleteMany({ tenantId, scope: 'broker' }),
      RealEstateBuyerRequirement.deleteMany({ tenantId, vertical: 'broker_os' }),
      RealEstateCpTag.deleteMany({ tenantId, vertical: 'broker_os' }),
      RealEstateActivityTask.deleteMany({ tenantId, vertical: 'broker_os' }),
      RealEstateListingImport.deleteMany({ tenantId, vertical: 'broker_os' }),
      RealEstateCampaign.deleteMany({ tenantId }),
      RealEstatePortalRequest.deleteMany({ tenantId, vertical: 'broker_os' })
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
  const propTypes: Array<'Apartment' | 'Villa' | 'Townhouse' | 'Penthouse' | 'Office' | 'Retail' | 'Plot'> = ['Apartment', 'Apartment', 'Apartment', 'Penthouse', 'Apartment', 'Villa', 'Office', 'Apartment', 'Retail', 'Plot'];
  const propStatuses: Array<'Active' | 'Under Offer' | 'Sold' | 'Rented' | 'Draft'> = ['Active', 'Under Offer', 'Active', 'Rented', 'Sold', 'Draft'];
  const furnishings: Array<'Furnished' | 'Semi-Furnished' | 'Unfurnished'> = ['Furnished', 'Semi-Furnished', 'Unfurnished'];
  const mumbaiDemoTitles = [
    'Lodha Parkside 3BHK Sea View Higher Floor',
    'Dubai Marina Waterfront Sky-Villa 2BHK',
    'Oberoi Three Sixty West 3BHK Worli',
    'Rustomjee Crown 3BHK Prabhadevi',
    'Pali Hill 3BHK Residence — Bandra West',
    'Juhu Tara Road Seafront Villa',
    'Maker Maxity Grade-A Office Suite — BKC',
    'Lodha World View 2BHK — Lower Parel',
    'Linking Road Flagship Retail High-Street',
    'Alibaug Coastal Estate Plot'
  ];

  const propDocs = Array.from({ length: propCount }, (_, i) => {
    const isDxb001 = i === 1;
    const isAed = isDxb001 || (size === 'large' && i % 10 === 9);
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
      title: isAed
        ? isDxb001
          ? 'Dubai Marina Waterfront Sky-Villa 2BHK'
          : `Dubai Marina Residence #${i + 1}`
        : i < mumbaiDemoTitles.length
          ? mumbaiDemoTitles[i]
          : `${i % 2 === 0 ? 'Worli Sea Face' : 'Pali Hill Bandra'} ${propType} #${i + 1}`,
      propertyCode: isDxb001 ? 'PROP-DXB-001' : `${isAed ? 'PROP-DXB' : 'PROP-MUM'}-${String(101 + i).padStart(3, '0')}`,
      country: isAed ? ('AE' as const) : ('IN' as const),
      city: isAed ? 'Dubai' : 'Mumbai',
      community: isDxb001 ? 'Dubai Marina' : isAed ? 'Downtown Dubai' : i === 3 ? 'Prabhadevi' : i === 6 ? 'BKC' : i === 7 ? 'Lower Parel' : i % 2 === 0 ? 'Worli' : 'Bandra West',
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

  const demoBuyerNames = [
    'Karanvir Malhotra',
    'Elena Rostova',
    'Siddharth Kulkarni',
    'Meera Nair',
    'Ananya Deshpande',
    'Rajeshwar Singhania',
    'Priya Kapoor',
    'Vikramaditya Rao',
    'Nikhil Chawla',
    'Neha Joshi'
  ];

  const brkLeadDocs = Array.from({ length: buyerCount }, (_, i) => {
    const prop = propDocs[i % propDocs.length];
    const isAed = prop.country === 'AE';
    const fullName = i < demoBuyerNames.length ? demoBuyerNames[i] : `HNI Buyer #${i + 1}`;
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

  // Seed all front-office & growth collections so zero Channel Partner OS tabs are empty
  await ensureBrokerModulesSeeded(tenantId);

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

/**
 * Idempotently backfills front-office & growth Channel Partner OS collections
 * (Requirements, CP Tags & Conflicts, Follow-Up Tasks, Listing Import Queue,
 * Marketing Campaigns, and Portal Requests) without wiping existing tenant data.
 */
export async function ensureBrokerModulesSeeded(tenantId: string): Promise<void> {
  const [reqCount, tagCount, taskCount, importCount, campCount, portalCount] = await Promise.all([
    RealEstateBuyerRequirement.countDocuments({ tenantId, vertical: 'broker_os' }),
    RealEstateCpTag.countDocuments({ tenantId, vertical: 'broker_os' }),
    RealEstateActivityTask.countDocuments({ tenantId, vertical: 'broker_os' }),
    RealEstateListingImport.countDocuments({ tenantId, vertical: 'broker_os' }),
    RealEstateCampaign.countDocuments({ tenantId }),
    RealEstatePortalRequest.countDocuments({ tenantId, vertical: 'broker_os' })
  ]);

  if (
    reqCount > 0 &&
    tagCount > 0 &&
    taskCount > 0 &&
    importCount > 0 &&
    campCount > 0 &&
    portalCount > 0
  ) {
    return;
  }

  const now = new Date();
  const hour = 3600 * 1000;
  const day = 24 * hour;

  const [leads, deals, subBrokers, projects] = await Promise.all([
    RealEstateLead.find({ tenantId, vertical: 'broker_os' }).sort({ createdAt: 1 }).limit(10).lean() as Promise<any[]>,
    RealEstateDeal.find({ tenantId, vertical: 'broker_os' }).sort({ createdAt: 1 }).limit(6).lean() as Promise<any[]>,
    RealEstateSubBroker.find({ tenantId, vertical: 'broker_os' }).sort({ createdAt: 1 }).limit(4).lean() as Promise<any[]>,
    RealEstateProject.find({ tenantId, vertical: 'broker_os' }).sort({ createdAt: 1 }).limit(4).lean() as Promise<any[]>
  ]);

  const leadAt = (idx: number, fallbackName: string, fallbackPhone: string) => {
    const l = leads[idx];
    return {
      id: l?._id ? String(l._id) : `seed-lead-${idx + 1}`,
      name: l?.name || l?.fullName || fallbackName,
      phone: l?.phone || fallbackPhone,
      agent: l?.assignedAgentName || (idx % 2 === 0 ? 'Vikram Roy' : 'Rohan Mehta')
    };
  };

  const l0 = leadAt(0, 'Karanvir Malhotra', '+919840004001');
  const l1 = leadAt(1, 'Elena Rostova', '+919840004002');
  const l2 = leadAt(2, 'Siddharth Kulkarni', '+919840004003');
  const l3 = leadAt(3, 'Meera Nair', '+919840004004');
  const l4 = leadAt(4, 'Ananya Deshpande', '+919840004005');
  const l5 = leadAt(5, 'Rajeshwar Singhania', '+919840004006');

  const normPhone = (p: string) => String(p || '').replace(/\D/g, '').slice(-10);

  if (reqCount === 0) {
    await RealEstateBuyerRequirement.insertMany([
      {
        tenantId,
        vertical: 'broker_os',
        leadId: l0.id,
        contactName: l0.name,
        contactPhone: l0.phone,
        title: '3 BHK Sea-Facing High Floor in Worli / Lower Parel',
        intent: 'Buy',
        propertyTypes: ['Apartment', 'Penthouse'],
        bhkConfig: '3 BHK',
        budgetMin: 55000000,
        budgetMax: 75000000,
        currency: 'INR',
        preferredLocations: ['Worli', 'Lower Parel', 'Prabhadevi'],
        preferredCity: 'Mumbai',
        possessionTimeline: 'Immediate',
        fundingMode: 'Loan + Self',
        urgency: 'Hot',
        status: 'Active',
        assignedAgentName: l0.agent,
        notes: 'Prefers Vaastu-compliant North-East entry, 2 covered parking slots, higher than 25th floor.'
      },
      {
        tenantId,
        vertical: 'broker_os',
        leadId: l1.id,
        contactName: l1.name,
        contactPhone: l1.phone,
        title: 'Waterfront 2 BHK Investment Flat in Dubai Marina / Bandra West',
        intent: 'Invest',
        propertyTypes: ['Apartment'],
        bhkConfig: '2 BHK',
        budgetMin: 32000000,
        budgetMax: 48000000,
        currency: 'INR',
        preferredLocations: ['Bandra West', 'Pali Hill', 'Dubai Marina'],
        preferredCity: 'Mumbai',
        possessionTimeline: 'Within 6 Months',
        fundingMode: 'Self Funded',
        urgency: 'Hot',
        status: 'Matched',
        assignedAgentName: l1.agent,
        notes: 'NRI investor targeting 6%+ gross rental yield and turnkey furnishing.'
      },
      {
        tenantId,
        vertical: 'broker_os',
        leadId: l2.id,
        contactName: l2.name,
        contactPhone: l2.phone,
        title: '4 BHK Luxury Family Residence in Pali Hill / Bandra West',
        intent: 'Buy',
        propertyTypes: ['Apartment', 'Villa'],
        bhkConfig: '4 BHK',
        budgetMin: 85000000,
        budgetMax: 120000000,
        currency: 'INR',
        preferredLocations: ['Bandra West', 'Pali Hill', 'Khar West'],
        preferredCity: 'Mumbai',
        possessionTimeline: 'Within 1 Year',
        fundingMode: 'Loan + Self',
        urgency: 'Hot',
        status: 'Visited',
        assignedAgentName: l2.agent,
        notes: 'Family upgrade from 3 BHK; private lift lobby and quiet tree-lined lane preferred.'
      },
      {
        tenantId,
        vertical: 'broker_os',
        leadId: l3.id,
        contactName: l3.name,
        contactPhone: l3.phone,
        title: 'Grade-A Boutique Office Suite in BKC / Worli',
        intent: 'Rent',
        propertyTypes: ['Office', 'Commercial'],
        bhkConfig: 'Commercial',
        budgetMin: 400000,
        budgetMax: 850000,
        currency: 'INR',
        preferredLocations: ['BKC', 'Worli', 'Lower Parel'],
        preferredCity: 'Mumbai',
        possessionTimeline: 'Immediate',
        fundingMode: 'Self Funded',
        urgency: 'Warm',
        status: 'Active',
        assignedAgentName: l3.agent,
        notes: 'Needs 2,200–3,000 sq.ft warm-shell with 35+ workstations and visitor parking.'
      },
      {
        tenantId,
        vertical: 'broker_os',
        leadId: l4.id,
        contactName: l4.name,
        contactPhone: l4.phone,
        title: '3 BHK Ready-to-Move Apartment in Worli Sea Face',
        intent: 'Buy',
        propertyTypes: ['Apartment'],
        bhkConfig: '3 BHK',
        budgetMin: 45000000,
        budgetMax: 65000000,
        currency: 'INR',
        preferredLocations: ['Worli', 'Prabhadevi'],
        preferredCity: 'Mumbai',
        possessionTimeline: 'Immediate',
        fundingMode: 'Home Loan',
        urgency: 'Warm',
        status: 'Active',
        assignedAgentName: l4.agent,
        notes: 'HDFC pre-approved loan for ₹4.5 Cr; ready to visit this weekend.'
      },
      {
        tenantId,
        vertical: 'broker_os',
        leadId: l5.id,
        contactName: l5.name,
        contactPhone: l5.phone,
        title: '4 BHK Trophy Penthouse for Portfolio Diversification',
        intent: 'Invest',
        propertyTypes: ['Penthouse', 'Apartment'],
        bhkConfig: '4 BHK',
        budgetMin: 95000000,
        budgetMax: 150000000,
        currency: 'INR',
        preferredLocations: ['Worli', 'Bandra West'],
        preferredCity: 'Mumbai',
        possessionTimeline: '1-3 Years',
        fundingMode: 'Investor / Syndicate',
        urgency: 'Exploratory',
        status: 'Matched',
        assignedAgentName: l5.agent,
        notes: 'Evaluating Lodha Seaface & Oberoi Sky City top-floor inventory.'
      }
    ]);
  }

  if (tagCount === 0) {
    const primaryTag = await RealEstateCpTag.create({
      tenantId,
      vertical: 'broker_os',
      tagCode: 'TAG-2026-101',
      leadId: l0.id,
      leadName: l0.name,
      leadPhone: l0.phone,
      normalizedPhone: normPhone(l0.phone),
      developerName: 'Lodha Group',
      projectId: projects[0]?._id ? String(projects[0]._id) : undefined,
      projectName: projects[0]?.name || 'Lodha World Towers — Worli',
      assignedAgentName: l0.agent,
      taggedAt: new Date(now.getTime() - 10 * day),
      validityDays: 45,
      expiresAt: new Date(now.getTime() + 35 * day),
      status: 'Active',
      proofChannel: 'Developer Portal',
      acknowledgementRef: 'LDH-CP-88412',
      proofNote: 'OTP verified at Worli Experience Centre; 45-day CP protection active.',
      hasConflict: false,
      resolutionLog: [
        {
          action: 'Registered',
          actor: l0.agent,
          note: 'Initial CP tag submitted on Lodha Partner Portal.',
          createdAt: new Date(now.getTime() - 10 * day)
        }
      ]
    });

    const disputedPrimary = await RealEstateCpTag.create({
      tenantId,
      vertical: 'broker_os',
      tagCode: 'TAG-2026-102',
      leadId: l2.id,
      leadName: l2.name,
      leadPhone: l2.phone,
      normalizedPhone: normPhone(l2.phone),
      developerName: 'Oberoi Realty',
      projectId: projects[1]?._id ? String(projects[1]._id) : undefined,
      projectName: projects[1]?.name || 'Oberoi Three Sixty West',
      subBrokerId: subBrokers[0]?._id ? String(subBrokers[0]._id) : undefined,
      subBrokerName: subBrokers[0]?.agencyName || 'Skyline Realty Partners',
      assignedAgentName: l2.agent,
      taggedAt: new Date(now.getTime() - 6 * day),
      validityDays: 30,
      expiresAt: new Date(now.getTime() + 24 * day),
      status: 'Disputed',
      proofChannel: 'WhatsApp',
      acknowledgementRef: 'OBR-WA-44109',
      proofNote: 'Timestamped WhatsApp lead registration sent to Sourcing Manager.',
      hasConflict: true,
      conflictReason: 'Duplicate phone tagged by sub-broker desk within 30-day lock window.',
      resolutionLog: [
        {
          action: 'Conflict Flagged',
          actor: 'CP Compliance Desk',
          note: 'Overlap detected with TAG-2026-103 for Oberoi Three Sixty West.',
          createdAt: new Date(now.getTime() - 1 * day)
        }
      ]
    });

    const disputedSecondary = await RealEstateCpTag.create({
      tenantId,
      vertical: 'broker_os',
      tagCode: 'TAG-2026-103',
      leadId: l2.id,
      leadName: l2.name,
      leadPhone: l2.phone,
      normalizedPhone: normPhone(l2.phone),
      developerName: 'Oberoi Realty',
      projectId: projects[1]?._id ? String(projects[1]._id) : undefined,
      projectName: projects[1]?.name || 'Oberoi Three Sixty West',
      subBrokerId: subBrokers[1]?._id ? String(subBrokers[1]._id) : undefined,
      subBrokerName: subBrokers[1]?.agencyName || 'PropCraft Advisory',
      assignedAgentName: 'Rohan Mehta',
      taggedAt: new Date(now.getTime() - 2 * day),
      validityDays: 30,
      expiresAt: new Date(now.getTime() + 28 * day),
      status: 'Disputed',
      proofChannel: 'Walk-in Slip',
      acknowledgementRef: 'OBR-WLK-9921',
      proofNote: 'Walk-in gate slip uploaded 4 days after initial WhatsApp registration.',
      hasConflict: true,
      conflictReason: 'Overlaps with earlier active CP tag TAG-2026-102.',
      conflictWithTagId: String(disputedPrimary._id),
      resolutionLog: [
        {
          action: 'Conflict Flagged',
          actor: 'CP Compliance Desk',
          note: 'Escalated to Principal Broker for split or priority decision.',
          createdAt: new Date(now.getTime() - 1 * day)
        }
      ]
    });

    await RealEstateCpTag.updateOne(
      { _id: disputedPrimary._id },
      { $set: { conflictWithTagId: String(disputedSecondary._id) } }
    );

    await RealEstateCpTag.insertMany([
      {
        tenantId,
        vertical: 'broker_os',
        tagCode: 'TAG-2026-104',
        leadId: l3.id,
        leadName: l3.name,
        leadPhone: l3.phone,
        normalizedPhone: normPhone(l3.phone),
        developerName: 'Rustomjee Group',
        projectName: 'Rustomjee Crown — Prabhadevi',
        assignedAgentName: l3.agent,
        taggedAt: new Date(now.getTime() - 28 * day),
        validityDays: 30,
        expiresAt: new Date(now.getTime() + 36 * hour),
        status: 'Expiring Soon',
        proofChannel: 'Email',
        acknowledgementRef: 'RST-2026-552',
        proofNote: 'Renewal email needed before 48h expiry to retain 2.5% slab protection.',
        hasConflict: false,
        resolutionLog: [
          {
            action: 'Expiry Alert',
            actor: 'Pipo Triage Engine',
            note: 'Tag expires in 36 hours — schedule follow-up revisit or extension.',
            createdAt: now
          }
        ]
      },
      {
        tenantId,
        vertical: 'broker_os',
        tagCode: 'TAG-2026-105',
        leadId: l4.id,
        leadName: l4.name,
        leadPhone: l4.phone,
        normalizedPhone: normPhone(l4.phone),
        developerName: 'Godrej Properties',
        projectName: 'Godrej Horizon — Wadala',
        assignedAgentName: l4.agent,
        taggedAt: new Date(now.getTime() - 5 * day),
        validityDays: 60,
        expiresAt: new Date(now.getTime() + 55 * day),
        status: 'Active',
        proofChannel: 'Developer Portal',
        acknowledgementRef: 'GPL-CP-71023',
        proofNote: 'Confirmed on Godrej Partner Connect.',
        hasConflict: false,
        resolutionLog: []
      },
      {
        tenantId,
        vertical: 'broker_os',
        tagCode: 'TAG-2026-106',
        leadId: l1.id,
        leadName: l1.name,
        leadPhone: l1.phone,
        normalizedPhone: normPhone(l1.phone),
        developerName: 'Emaar / Prestige Mandate',
        projectName: 'Prestige Ocean Towers — Marine Lines',
        assignedAgentName: l1.agent,
        taggedAt: new Date(now.getTime() - 18 * day),
        validityDays: 45,
        expiresAt: new Date(now.getTime() + 27 * day),
        status: 'Converted',
        proofChannel: 'Developer Portal',
        acknowledgementRef: 'PRS-TOK-3091',
        proofNote: `Converted to booking alongside ${primaryTag.tagCode} luxury mandate pipeline.`,
        hasConflict: false,
        resolutionLog: []
      }
    ]);
  }

  if (taskCount === 0) {
    await RealEstateActivityTask.insertMany([
      {
        tenantId,
        vertical: 'broker_os',
        taskCode: 'TSK-2026-01',
        title: `Callback ${l0.name} — share Worli sea-facing floor plans`,
        type: 'Callback',
        leadId: l0.id,
        dealId: deals[0]?._id ? String(deals[0]._id) : undefined,
        clientName: l0.name,
        clientPhone: l0.phone,
        propertyTitle: 'Lodha Parkside 3BHK Sea View Higher Floor',
        dueAt: new Date(now.getTime() + 3 * hour),
        priority: 'High',
        assignedTo: l0.agent,
        status: 'Open',
        notes: 'Send revised payment schedule + 34th floor sea-view video walkthrough.'
      },
      {
        tenantId,
        vertical: 'broker_os',
        taskCode: 'TSK-2026-02',
        title: `Renew expiring CP Tag for ${l3.name} (Rustomjee Crown)`,
        type: 'Builder Meeting',
        leadId: l3.id,
        clientName: l3.name,
        clientPhone: l3.phone,
        propertyTitle: 'Rustomjee Crown — Prabhadevi',
        dueAt: new Date(now.getTime() - 4 * hour),
        priority: 'High',
        assignedTo: l3.agent,
        status: 'Open',
        notes: 'Protection expires in 36 hours; coordinate with Sourcing Head for 30-day extension.'
      },
      {
        tenantId,
        vertical: 'broker_os',
        taskCode: 'TSK-2026-03',
        title: `Collect PAN & Aadhaar KYC from ${l2.name} for Token Receipt`,
        type: 'Document Pickup',
        leadId: l2.id,
        dealId: deals[1]?._id ? String(deals[1]._id) : undefined,
        clientName: l2.name,
        clientPhone: l2.phone,
        propertyTitle: 'Oberoi Three Sixty West',
        dueAt: new Date(now.getTime() + 6 * hour),
        priority: 'High',
        assignedTo: l2.agent,
        status: 'Open',
        notes: 'Courier pickup scheduled from Bandra West office.'
      },
      {
        tenantId,
        vertical: 'broker_os',
        taskCode: 'TSK-2026-04',
        title: `Site Visit Prep — ${l4.name} weekend Worli tour`,
        type: 'Site Visit Prep',
        leadId: l4.id,
        clientName: l4.name,
        clientPhone: l4.phone,
        propertyTitle: 'Worli Sea Face Apartment #3',
        dueAt: new Date(now.getTime() + 1 * day),
        priority: 'Medium',
        assignedTo: l4.agent,
        status: 'Open',
        notes: 'Confirm valet slot and builder RM availability for 11:30 AM.'
      },
      {
        tenantId,
        vertical: 'broker_os',
        taskCode: 'TSK-2026-05',
        title: `Follow-up with ${l1.name} on Dubai Marina rental yield sheet`,
        type: 'Follow-up',
        leadId: l1.id,
        clientName: l1.name,
        clientPhone: l1.phone,
        propertyTitle: 'Dubai Marina Waterfront Sky-Villa 2BHK',
        dueAt: new Date(now.getTime() + 2 * day),
        priority: 'Medium',
        assignedTo: l1.agent,
        status: 'Open',
        notes: 'Share net post-service-charge ROI comparison vs Bandra West resale.'
      },
      {
        tenantId,
        vertical: 'broker_os',
        taskCode: 'TSK-2026-06',
        title: `Confirm HDFC sanction letter with ${l5.name}`,
        type: 'Follow-up',
        leadId: l5.id,
        clientName: l5.name,
        clientPhone: l5.phone,
        dueAt: new Date(now.getTime() - 2 * day),
        completedAt: new Date(now.getTime() - 1 * day),
        priority: 'Low',
        assignedTo: l5.agent,
        status: 'Completed',
        outcomeNote: 'Sanction letter received and attached to Deal Room.'
      }
    ]);
  }

  if (importCount === 0) {
    await RealEstateListingImport.insertMany([
      {
        tenantId,
        vertical: 'broker_os',
        sourceChannel: 'WhatsApp Group',
        rawSnippet: 'DIRECT OWNER: 3 BHK 1,680 sq.ft carpet @ Lodha Allura Worli, 42nd floor, 2 parks, Ask 6.40 Cr neg. Side-by-side 50/50.',
        title: 'Lodha Allura 3 BHK High Floor — 1,680 Sq.Ft Carpet',
        city: 'Mumbai',
        community: 'Worli',
        propertyType: 'Apartment',
        listingType: 'Sale',
        inventoryCategory: 'Co-Broking Network',
        bedrooms: 3,
        carpetAreaSqFt: 1680,
        price: 64000000,
        currency: 'INR',
        ownerMasked: true,
        partnerBrokerName: 'South Mumbai Luxury Desk',
        splitTerms: '50/50',
        status: 'Pending Review',
        notes: 'Keys with partner desk; inspection with 4h notice.'
      },
      {
        tenantId,
        vertical: 'broker_os',
        sourceChannel: 'Portal Export',
        rawSnippet: '99acres verified resale: 4 BHK Pali Hill Bandra West, 2,450 sq.ft, private deck, Ask 11.25 Cr.',
        title: 'Pali Hill Boutique 4 BHK with Private Deck',
        city: 'Mumbai',
        community: 'Bandra West',
        propertyType: 'Apartment',
        listingType: 'Sale',
        inventoryCategory: 'Resale Direct',
        bedrooms: 4,
        carpetAreaSqFt: 2450,
        price: 112500000,
        currency: 'INR',
        ownerMasked: true,
        splitTerms: '100% Direct',
        status: 'Pending Review',
        notes: 'Awaiting RERA / OC copy verification before publishing to live stock.'
      },
      {
        tenantId,
        vertical: 'broker_os',
        sourceChannel: 'Partner Forward',
        rawSnippet: 'Rustomjee Seasons BKC Annex — 3 BHK Furnished Lease, ₹2.65L/mo, corporate tenant preferred.',
        title: 'Rustomjee Seasons BKC 3 BHK Furnished Lease',
        city: 'Mumbai',
        community: 'BKC',
        propertyType: 'Apartment',
        listingType: 'Rent',
        inventoryCategory: 'Rental',
        bedrooms: 3,
        carpetAreaSqFt: 1320,
        price: 265000,
        currency: 'INR',
        ownerMasked: true,
        partnerBrokerName: 'BKC Corporate Relocations',
        splitTerms: '50/50',
        status: 'Pending Review',
        notes: 'Available from 1st of next month.'
      },
      {
        tenantId,
        vertical: 'broker_os',
        sourceChannel: 'CSV Upload',
        rawSnippet: 'Developer Mandate Q2 Batch — Oberoi Elysian Goregaon 3 BHK, 1,810 sq.ft, 4.35 Cr.',
        title: 'Oberoi Elysian 3 BHK Garden View — Primary Mandate',
        city: 'Mumbai',
        community: 'Goregaon East',
        propertyType: 'Apartment',
        listingType: 'Sale',
        inventoryCategory: 'Primary Developer',
        bedrooms: 3,
        carpetAreaSqFt: 1810,
        price: 43500000,
        currency: 'INR',
        ownerMasked: false,
        splitTerms: '2.5% Developer Slab',
        status: 'Published',
        reviewedBy: 'Vikram Roy',
        reviewedAt: new Date(now.getTime() - 2 * day),
        notes: 'Published directly to Primary Developer mandate catalog.'
      }
    ]);
  }

  if (campCount === 0) {
    await RealEstateCampaign.insertMany([
      {
        tenantId,
        name: 'Worli Sea-Face 3 & 4 BHK Ultra-Luxury Meta Funnel',
        channel: 'Meta Ads (Instagram / FB)',
        linkedProject: projects[0]?.name || 'Lodha World Towers — Worli',
        country: 'IN',
        currency: 'INR',
        budget: 450000,
        spent: 312000,
        leadsCount: 128,
        siteVisitsCount: 29,
        bookingsCount: 4,
        status: 'Active',
        reraDisclaimerText: 'MahaRERA Reg: P51900008345 · Channel Partner A51900018401',
        adCopyHeadline: 'Private Sea-Facing 3 & 4 BHK Residences Above the 30th Floor',
        utmSource: 'meta_worli_luxury'
      },
      {
        tenantId,
        name: 'Bandra West & Pali Hill High-Intent Search',
        channel: 'Google Search & YouTube',
        linkedProject: projects[1]?.name || 'Oberoi Three Sixty West',
        country: 'IN',
        currency: 'INR',
        budget: 350000,
        spent: 268000,
        leadsCount: 84,
        siteVisitsCount: 22,
        bookingsCount: 3,
        status: 'Active',
        reraDisclaimerText: 'MahaRERA Reg: P51900012904 · Authorized Channel Partner',
        adCopyHeadline: 'Ready-to-Move 4 BHK Luxury Homes in Bandra West',
        utmSource: 'google_bandra_4bhk'
      },
      {
        tenantId,
        name: '99acres & MagicBricks Platinum Featured Boost',
        channel: '99acres & MagicBricks',
        linkedProject: 'South Mumbai Verified Resale Catalog',
        country: 'IN',
        currency: 'INR',
        budget: 220000,
        spent: 195000,
        leadsCount: 162,
        siteVisitsCount: 34,
        bookingsCount: 5,
        status: 'Active',
        reraDisclaimerText: 'Verified Direct-Owner & Co-Broking Listings',
        adCopyHeadline: 'Verified High-Floor Resale Flats in Worli, Prabhadevi & BKC',
        utmSource: 'portals_platinum_mum'
      },
      {
        tenantId,
        name: 'Dubai NRI Investor Weekend Roadshow — Taj Lands End',
        channel: 'CP Roadshow & Events',
        linkedProject: 'Dubai Marina & South Mumbai Dual Portfolio',
        country: 'IN',
        currency: 'INR',
        budget: 600000,
        spent: 585000,
        leadsCount: 76,
        siteVisitsCount: 41,
        bookingsCount: 6,
        status: 'Completed',
        reraDisclaimerText: 'DLD & MahaRERA Compliant Showcase',
        adCopyHeadline: 'Private HNI Showcase: 7% Yield Dubai Marina + Trophy Mumbai Assets',
        utmSource: 'roadshow_taj_nri'
      }
    ]);
  }

  if (portalCount === 0) {
    await RealEstatePortalRequest.insertMany([
      {
        tenantId,
        vertical: 'broker_os',
        portalName: '99acres',
        city: 'Mumbai',
        monthlyLeadVolume: '500+ / month',
        contactPerson: 'Vikram Roy',
        contactPhone: '+91 98201 44510',
        accountEmail: 'leads@tharorealty.in',
        notes: 'Auto-sync webhook active; instant CP tag check enabled.',
        status: 'Active',
        requestedBy: 'Principal Desk'
      },
      {
        tenantId,
        vertical: 'broker_os',
        portalName: 'MagicBricks',
        city: 'Mumbai',
        monthlyLeadVolume: '250-500 / month',
        contactPerson: 'Rohan Mehta',
        contactPhone: '+91 98201 44511',
        accountEmail: 'desk@tharorealty.in',
        notes: 'API token mapping scheduled with MagicBricks account manager.',
        status: 'Discovery Scheduled',
        requestedBy: 'Principal Desk'
      },
      {
        tenantId,
        vertical: 'broker_os',
        portalName: 'Housing.com',
        city: 'Mumbai',
        monthlyLeadVolume: '100-500 / month',
        contactPerson: 'Vikram Roy',
        contactPhone: '+91 98201 44510',
        accountEmail: 'leads@tharorealty.in',
        notes: 'Requested Edge Verified lead feed for Worli & Bandra West.',
        status: 'Requested',
        requestedBy: 'Principal Desk'
      }
    ]);
  }
}
