import mongoose from 'mongoose';
import { DemoDatasetSize, normalizeDemoSize } from '../tenant/Tenant';
import { seedSharedOsMessaging } from './sharedOsSeed';
import RealEstateProject from '../../models/real_estate/RealEstateProject';
import RealEstateUnit from '../../models/real_estate/RealEstateUnit';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import CallRecord from '../../models/telephony/CallRecord';
import {
  appendCallToLeadAndChat,
  syncDeveloperLeadToCustomer
} from '../real_estate/developerClientSyncService';
import RealEstateDeal from '../../models/real_estate/RealEstateDeal';
import RealEstateSiteVisit from '../../models/real_estate/RealEstateSiteVisit';
import RealEstateMilestone from '../../models/real_estate/RealEstateMilestone';
import RealEstateSnag from '../../models/real_estate/RealEstateSnag';
import RealEstateChannelPartner from '../../models/real_estate/RealEstateChannelPartner';
import RealEstateDemand from '../../models/real_estate/RealEstateDemand';
import RealEstateCampaign from '../../models/real_estate/RealEstateCampaign';
import RealEstateSociety from '../../models/real_estate/RealEstateSociety';

export interface DeveloperSeedSummary {
  size: DemoDatasetSize;
  projectsCount: number;
  unitsCount: number;
  leadsCount: number;
  dealsCount: number;
  siteVisitsCount: number;
  milestonesCount: number;
  snagsCount: number;
  channelPartnersCount: number;
  demandsCount: number;
  campaignsCount: number;
  societiesCount: number;
}

const FULL_VASTU_A1404 = {
  isCompliant: true,
  complianceScore: 94,
  grade: 'A+',
  entranceFacing: 'North-East (Ishanya)',
  kitchenPlacement: 'South-East (Agneya)',
  masterBedroomPlacement: 'South-West (Nairutya)',
  summary: 'Exceptional sunlight, open Brahmasthan core, and Vastu-compliant kitchen and master suite.',
  brahmasthanOpen: true,
  brahmasthanNote: 'Central living-dining atrium remains structurally unblocked.',
  harmoniousZones: 15,
  totalZones: 16,
  entranceDegree: 34,
  verifiedAt: new Date(),
  verifiedByOs: 'developer_os' as const,
  lifeBenefits: [
    { id: 'prosperity', label: 'Prosperity & Cashflow', supportScore: 95, complianceBadge: 'Optimal', highlights: ['North-East Ishanya foyer invites morning light', 'North Kubera balcony zone'] },
    { id: 'health', label: 'Health & Vitality', supportScore: 92, complianceBadge: 'Aligned', highlights: ['South-East Agneya modular kitchen'] },
    { id: 'harmony', label: 'Family Harmony', supportScore: 96, complianceBadge: 'Strong', highlights: ['South-West Nairutya Master Suite anchors stability'] }
  ],
  roomAlignments: [
    { room: 'Main Entrance', zone: 'N3-E1 (Ishanya)', devta: 'Shikhi', alignmentLabel: 'Auspicious Morning Influx', benefitPillar: 'Prosperity' },
    { room: 'Kitchen', zone: 'S3-E3 (Agneya)', devta: 'Agni', alignmentLabel: 'Fire Element Balance', benefitPillar: 'Health' },
    { room: 'Master Bedroom', zone: 'S6-W2 (Nairutya)', devta: 'Pitru', alignmentLabel: 'Stability & Rest', benefitPillar: 'Harmony' }
  ]
};

export async function seedDeveloperDataset(
  tenantId: string,
  rawSize: DemoDatasetSize = 'medium',
  reset = true
): Promise<DeveloperSeedSummary> {
  const size = normalizeDemoSize(rawSize, 'medium');

  if (reset) {
    await Promise.all([
      RealEstateProject.deleteMany({ tenantId, $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }] }),
      RealEstateUnit.deleteMany({ tenantId, $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }] }),
      RealEstateMilestone.deleteMany({ tenantId }),
      RealEstateSnag.deleteMany({ tenantId, $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }] }),
      RealEstateChannelPartner.deleteMany({ tenantId }),
      RealEstateDemand.deleteMany({ tenantId, $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }] }),
      RealEstateCampaign.deleteMany({ tenantId }),
      RealEstateSociety.deleteMany({ tenantId }),
      RealEstateLead.deleteMany({ tenantId, $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }] }),
      RealEstateDeal.deleteMany({ tenantId, $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }] }),
      RealEstateSiteVisit.deleteMany({ tenantId, $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }] }),
      ...(mongoose.Types.ObjectId.isValid(tenantId)
        ? [CallRecord.deleteMany({ tenantId: new mongoose.Types.ObjectId(tenantId), vertical: 'developer_os' })]
        : [])
    ]);
  }

  await seedSharedOsMessaging(tenantId, 'developer_os', size, reset);

  if (size === 'no_data') {
    return {
      size,
      projectsCount: 0,
      unitsCount: 0,
      leadsCount: 0,
      dealsCount: 0,
      siteVisitsCount: 0,
      milestonesCount: 0,
      snagsCount: 0,
      channelPartnersCount: 0,
      demandsCount: 0,
      campaignsCount: 0,
      societiesCount: 0
    };
  }

  const now = new Date();
  const day = 86400000;

  // 1. Projects: 2 in medium, 5 in large
  const projectTemplates = [
    {
      tenantId,
      name: 'Skyline Elysium Towers',
      slug: 'skyline-elysium-towers',
      projectCode: 'PRJ-MUM-001',
      developerName: 'Skyline Crest Developers',
      country: 'IN' as const,
      city: 'Mumbai',
      location: 'Worli Sea Face, South Mumbai',
      reraNumber: 'P51900051842',
      projectType: 'Residential' as const,
      launchDate: new Date(now.getTime() - 240 * day),
      completionDate: new Date(now.getTime() + 540 * day),
      status: 'Under Construction' as const,
      totalUnits: 160,
      availableUnits: 42,
      totalLandAreaAcres: 4.5,
      grossDevelopmentValue: 18500000000,
      estimatedConstructionCost: 9200000000,
      projectedProfitMargin: 50.2,
      heroImage: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=1200&auto=format&fit=crop',
      locationCoordinates: { lat: 19.0176, lng: 72.8162 },
      neighborhoodProfile: 'Ultra-prime Worli Sea Face promenade 4 mins from Bandra-Worli Sea Link.',
      proximityMatrix: [
        { category: 'Transit' as const, name: 'Bandra-Worli Sea Link', distance: '1.2 km', durationMins: 4 },
        { category: 'Business' as const, name: 'Lower Parel One World Centre', distance: '3.8 km', durationMins: 12 },
        { category: 'Airport' as const, name: 'CSMIA T2 International', distance: '14.5 km', durationMins: 28 }
      ],
      environmentalContext: { naturalViews: ['Arabian Sea Panorama'], waterBodiesDistance: '180m', greeneryPercentage: 38, airQualityIndex: '48 AQI' },
      developerContext: { brandName: 'Skyline Crest Developers', experienceYears: 24, totalDeliveredSqFt: '18.5M Sq.Ft', pastProjectsCount: 19, reraRegistrationNumber: 'P51900051842', developerStory: 'Coastal luxury high-rises across South Mumbai.' },
      phases: [
        { phaseName: 'Phase 1 Luxury Residences', towerName: 'Tower A', totalFloors: 45, unitsCount: 90, completionTarget: 'Dec 2027' },
        { phaseName: 'Phase 2 Sky Suites', towerName: 'Tower B', totalFloors: 42, unitsCount: 70, completionTarget: 'Jun 2028' }
      ]
    },
    {
      tenantId,
      name: 'Creek Horizon Residences',
      slug: 'creek-horizon-residences',
      projectCode: 'PRJ-DXB-002',
      developerName: 'Skyline Gulf PJSC',
      country: 'AE' as const,
      city: 'Dubai',
      location: 'Dubai Creek Harbour',
      reraNumber: 'DLD-ESCROW-77210',
      projectType: 'Mixed-Use' as const,
      launchDate: new Date(now.getTime() - 120 * day),
      completionDate: new Date(now.getTime() + 420 * day),
      status: 'Pre-Launch' as const,
      totalUnits: 120,
      availableUnits: 86,
      totalLandAreaAcres: 3.2,
      grossDevelopmentValue: 940000000,
      estimatedConstructionCost: 510000000,
      projectedProfitMargin: 45.7,
      phases: [{ phaseName: 'Marina Waterfront Tower', towerName: 'Creek North', totalFloors: 38, unitsCount: 120, completionTarget: 'Q4 2028' }]
    },
    {
      tenantId,
      name: 'Azure Bayfront Bandra',
      slug: 'azure-bayfront-bandra',
      projectCode: 'PRJ-MUM-003',
      developerName: 'Skyline Crest Developers',
      country: 'IN' as const,
      city: 'Mumbai',
      location: 'Pali Hill & Carter Road, Bandra West',
      reraNumber: 'P51800049210',
      projectType: 'Residential' as const,
      launchDate: new Date(now.getTime() - 780 * day),
      completionDate: new Date(now.getTime() + 30 * day),
      status: 'Ready to Move' as const,
      totalUnits: 48,
      availableUnits: 6,
      totalLandAreaAcres: 1.8,
      grossDevelopmentValue: 7200000000,
      estimatedConstructionCost: 3400000000,
      projectedProfitMargin: 52.8,
      phases: [{ phaseName: 'Boutique OC Wing', towerName: 'Bay Wing', totalFloors: 18, unitsCount: 48, completionTarget: 'OC Received' }]
    },
    {
      tenantId,
      name: 'One BKC Commercial Plaza',
      slug: 'one-bkc-commercial-plaza',
      projectCode: 'PRJ-MUM-004',
      developerName: 'Skyline Enterprise Assets',
      country: 'IN' as const,
      city: 'Mumbai',
      location: 'G-Block, Bandra Kurla Complex',
      reraNumber: 'P51800060190',
      projectType: 'Commercial' as const,
      launchDate: new Date(now.getTime() - 180 * day),
      completionDate: new Date(now.getTime() + 360 * day),
      status: 'Under Construction' as const,
      totalUnits: 80,
      availableUnits: 34,
      totalLandAreaAcres: 2.1,
      grossDevelopmentValue: 11400000000,
      estimatedConstructionCost: 6100000000,
      projectedProfitMargin: 46.5,
      phases: [{ phaseName: 'Grade-A IT & BFSI Tower', towerName: 'Commercial West', totalFloors: 26, unitsCount: 80, completionTarget: 'Mar 2028' }]
    },
    {
      tenantId,
      name: 'Palm Lagoon Villa Estates',
      slug: 'palm-lagoon-villas',
      projectCode: 'PRJ-DXB-005',
      developerName: 'Skyline Gulf PJSC',
      country: 'AE' as const,
      city: 'Dubai',
      location: 'Tilal Al Ghaf Crescent, Dubai',
      reraNumber: 'DLD-ESCROW-88402',
      projectType: 'Plotted' as const,
      launchDate: new Date(now.getTime() - 90 * day),
      completionDate: new Date(now.getTime() + 480 * day),
      status: 'Under Construction' as const,
      totalUnits: 60,
      availableUnits: 28,
      totalLandAreaAcres: 12.0,
      grossDevelopmentValue: 780000000,
      estimatedConstructionCost: 420000000,
      projectedProfitMargin: 46.1,
      phases: [{ phaseName: 'Lagoon Enclave', towerName: 'Villa Crescent', totalFloors: 3, unitsCount: 60, completionTarget: 'Dec 2028' }]
    }
  ];
  const targetCount = size === 'medium' ? 10 : 100;
  const projectsToSeed: any[] = [...projectTemplates];
  while (projectsToSeed.length < targetCount) {
    const i = projectsToSeed.length;
    const src = projectTemplates[i % projectTemplates.length];
    projectsToSeed.push({
      ...src,
      name: `${src.name} Phase ${i + 1}`,
      slug: `${src.slug}-${i + 1}`,
      projectCode: `PRJ-${src.country}-${String(i + 1).padStart(3, '0')}`
    });
  }
  const insertedProjects = await RealEstateProject.insertMany(projectsToSeed.slice(0, targetCount));

  // 2. Units: 10 in medium, 100 in large (preserving A-1404 with full Vastu)
  const unitCount = targetCount;
  const unitTypes: Array<'1BHK' | '2BHK' | '3BHK' | '4BHK' | 'Penthouse' | 'Office Suite' | 'Retail Shop'> = ['1BHK', '2BHK', '3BHK', '4BHK', 'Penthouse', 'Office Suite', 'Retail Shop'];
  const facings: Array<'North' | 'East' | 'West' | 'South' | 'Park Facing' | 'Sea View' | 'Burj Khalifa View'> = ['Sea View', 'North', 'East', 'Park Facing', 'West', 'Burj Khalifa View', 'South'];
  const unitStatuses: Array<'Available' | 'Held' | 'Reserved' | 'Booked' | 'Sold'> = ['Available', 'Available', 'Booked', 'Held', 'Reserved', 'Sold'];
  const unitDocs: any[] = [];

  for (let i = 0; i < unitCount; i++) {
    const prj = insertedProjects[i % insertedProjects.length];
    const isA1404 = i === 0;
    const isAed = prj.country === 'AE';
    const floorNum = isA1404 ? 14 : (i % 34) + 2;
    const series = (i % 4) + 1;
    const towerLabel = prj.phases?.[0]?.towerName || 'Tower A';
    const unitNum = isA1404 ? 'A-1404' : `${towerLabel.charAt(0)}${floorNum}0${series}-${i + 1}`;
    const carpet = isA1404 ? 1420 : 820 + (i % 6) * 280;
    const superArea = Math.round(carpet * 1.38);
    const rate = isAed ? 2250 + (i % 5) * 150 : 41000 + (i % 6) * 2500;
    const agreementVal = rate * superArea;
    const status = isA1404 ? 'Available' : unitStatuses[i % unitStatuses.length];

    unitDocs.push({
      tenantId,
      projectId: String(prj._id),
      projectName: prj.name,
      projectSlug: prj.slug,
      unitNumber: unitNum,
      slug: isA1404 ? 'A-1404' : unitNum.toLowerCase(),
      tower: towerLabel,
      floor: floorNum,
      unitType: isA1404 ? '3BHK' : unitTypes[i % unitTypes.length],
      carpetAreaSqFt: carpet,
      superBuiltUpSqFt: superArea,
      balconyAreaSqFt: 110 + (i % 4) * 25,
      orientation: i % 2 === 0 ? 'North-East' : 'East',
      facing: isA1404 ? 'Sea View' : facings[i % facings.length],
      scenicViews: isAed ? ['Dubai Creek Harbour', 'Burj Khalifa Skyline'] : ['Arabian Sea', 'Worli Bandstand'],
      baseRatePerSqFt: rate,
      floorRisePerSqFt: floorNum * 65,
      plcCharge: i % 3 === 0 ? (isAed ? 120000 : 1800000) : 0,
      carParkingCost: isAed ? 0 : 1500000,
      totalAgreementValue: agreementVal,
      currency: isAed ? 'AED' : 'INR',
      status,
      ...(status === 'Held' || status === 'Booked' || status === 'Sold' ? { heldByBuyerName: `Allottee #${i + 1}`, heldByAgentName: 'Arjun Deshmukh' } : {}),
      vastu: isA1404 ? FULL_VASTU_A1404 : { ...FULL_VASTU_A1404, complianceScore: 84 + (i % 13) },
      comparativeInsights: {
        priceDiffPercent: -2.5,
        carpetEfficiencyPercent: 72 + (i % 10),
        floorPremiumTag: `Level ${floorNum} elevation vantage`,
        vastuRank: isA1404 ? 'Top 3% Vastu-Compliant Sea View Line' : 'Vastu Grade A'
      },
      pricingDetails: {
        baseRatePerSqFt: rate,
        floorRisePerSqFt: floorNum * 65,
        plcCharge: isA1404 ? 1800000 : 0,
        carParkingCost: isAed ? 0 : 1500000,
        clubhouseCharges: isAed ? 35000 : 750000,
        statutoryLevies: { stampDuty: Math.round(agreementVal * 0.06), registration: 30000, gst: Math.round(agreementVal * 0.05) },
        allInclusiveAgreementValue: Math.round(agreementVal * 1.11),
        currency: isAed ? 'AED' : 'INR',
        estimatedMonthlyEmi: Math.round(agreementVal * 0.007)
      },
      assets: {
        heroImage: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200&auto=format&fit=crop',
        galleryImages: ['https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=1000&auto=format&fit=crop'],
        floorPlanUrl: 'https://images.unsplash.com/photo-1574362848149-11496d93a7c7?w=1000&auto=format&fit=crop',
        interiorRenders: [],
        architecturalSpecs: [
          { spaceName: 'Living & Dining Deck', dimensions: '24ft x 16ft', flooring: 'Italian Satvario Marble', fixtures: 'Schuco Acoustic Glazing' }
        ]
      },
      salesContact: {
        agentName: 'Arjun Deshmukh',
        agentPhone: '+919830009001',
        agentEmail: 'arjun.d@skylinecrest.in',
        agentTitle: 'VP Direct Tower Sales'
      }
    });
  }
  const insertedUnits = await RealEstateUnit.insertMany(unitDocs);

  // 3. Developer Clients (Active Leads + Raw Database Prospects)
  const leadCount = targetCount;
  const leadSources: Array<'Meta Ads' | 'Google Ads' | 'Walk-in' | 'Referral' | 'Channel Partner' | 'Dynamic Micro-Listing' | 'Website'> = ['Meta Ads', 'Google Ads', 'Walk-in', 'Referral', 'Channel Partner', 'Dynamic Micro-Listing', 'Website'];
  const leadStages: Array<'New' | 'Contacted' | 'Site Visit Scheduled' | 'Visited' | 'Negotiation' | 'Booked' | 'Lost'> = ['New', 'Contacted', 'Site Visit Scheduled', 'Visited', 'Negotiation', 'Booked', 'Lost'];
  const prefTypes: Array<'Apartment' | 'Villa' | 'Penthouse' | 'Commercial Office' | 'Retail Shop' | 'Plot'> = ['Apartment', 'Penthouse', 'Commercial Office', 'Retail Shop', 'Villa', 'Plot'];
  const slaStates: Array<'healthy' | 'warning' | 'breached'> = ['healthy', 'healthy', 'warning', 'breached'];
  const segmentPresets = [
    ['High Budget', 'Site Visit Ready'],
    ['NRI Buyer', 'Investor'],
    ['Hot Prospect', 'Penthouse'],
    ['Callback Requested'],
    ['Loan Needed', '3BHK Buyer']
  ];

  const devLeadDocs = Array.from({ length: leadCount }, (_, i) => {
    const prj = insertedProjects[i % insertedProjects.length];
    const isAed = prj.country === 'AE';
    const stage = leadStages[i % leadStages.length];
    const name = i === 0 ? 'Rajeshwari Deshmukh' : i === 1 ? 'Al-Mansoor Holdings' : `Developer Prospect #${i + 1}`;
    const rating: 'Hot' | 'Warm' | 'Cold' = i % 3 === 0 ? 'Hot' : i % 3 === 1 ? 'Warm' : 'Cold';
    return {
      tenantId,
      vertical: 'developer_os' as const,
      recordType: 'lead' as const,
      segments: segmentPresets[i % segmentPresets.length],
      batchName: i < 4 ? 'Direct Launch Pipeline' : 'Q4 Tower Interest',
      name,
      fullName: name,
      phone: `+91983000${String(3001 + i).padStart(4, '0')}`,
      email: `dev.lead${i + 1}@example.in`,
      country: prj.country,
      source: leadSources[i % leadSources.length],
      ...(leadSources[i % leadSources.length] === 'Channel Partner' ? { channelPartnerName: 'Knight Frank India Pvt Ltd' } : {}),
      stage,
      rating,
      score: Math.min(99, 45 + (i * 7) % 54),
      budgetMin: isAed ? 2000000 : 40000000,
      budgetMax: isAed ? 12000000 : 120000000,
      currency: isAed ? 'AED' : 'INR',
      preferredType: prefTypes[i % prefTypes.length],
      preferredLocations: [prj.city, prj.location.split(',')[0]],
      interestedProject: prj.name,
      eoiAmount: stage === 'Booked' ? (isAed ? 150000 : 1000000) : 0,
      eoiReceiptNumber: stage === 'Booked' ? `EOI-DEV-${2026}-${100 + i}` : undefined,
      assignedAgentName: i % 5 === 4 ? undefined : i % 2 === 0 ? 'Arjun Deshmukh' : 'Priya Sethi',
      slaStatus: slaStates[i % slaStates.length],
      pipoInsight: `Matched to ${prj.name} (${prj.country})`
    };
  });
  const insertedLeads = await RealEstateLead.insertMany(devLeadDocs);

  // 3b. Raw Database Prospects (for Batch Promote -> Leads flow)
  const dbCount = size === 'large' ? 25 : 6;
  const dbDocs = Array.from({ length: dbCount }, (_, i) => {
    const prj = insertedProjects[i % insertedProjects.length];
    const isAed = prj.country === 'AE';
    return {
      tenantId,
      vertical: 'developer_os' as const,
      recordType: 'database' as const,
      batchId: i % 2 === 0 ? 'BATCH-MUM-EXPO-01' : 'BATCH-DXB-SHOW-02',
      batchName: i % 2 === 0 ? 'Q4 Mumbai Expo Import' : 'Dubai Property Show Batch',
      segments: i % 2 === 0 ? ['Expo Database', 'South Mumbai'] : ['NRI Pool', 'Off-Plan'],
      name: `Database Contact #${i + 1}`,
      fullName: `Database Contact #${i + 1}`,
      phone: `+91984000${String(4101 + i).padStart(4, '0')}`,
      email: `db.prospect${i + 1}@example.in`,
      country: prj.country,
      source: 'Database Import' as const,
      stage: 'New' as const,
      rating: i % 2 === 0 ? ('Warm' as const) : ('Cold' as const),
      score: 55 + (i * 5) % 35,
      budgetMin: isAed ? 1800000 : 35000000,
      budgetMax: isAed ? 6500000 : 85000000,
      currency: isAed ? 'AED' : 'INR',
      preferredType: prefTypes[i % prefTypes.length],
      preferredLocations: [prj.city],
      interestedProject: prj.name,
      slaStatus: 'healthy' as const
    };
  });
  const insertedDbDocs = await RealEstateLead.insertMany(dbDocs);

  // 3c. Sync all seeded Leads & Database contacts to Contacts/Chats + seed sample Twilio & Manual Call Intelligence records
  if (mongoose.Types.ObjectId.isValid(tenantId) && insertedLeads.length > 0) {
    const tenantObjId = new mongoose.Types.ObjectId(tenantId);
    for (const leadDoc of [...insertedLeads.slice(0, 4), ...insertedDbDocs.slice(0, 6)]) {
      await syncDeveloperLeadToCustomer(leadDoc, { createIfMissing: true, syncTagsReplace: false }).catch(
        () => null
      );
    }

    const firstLead = insertedLeads[0];
    const twilioCall = await CallRecord.create({
      tenantId: tenantObjId,
      vertical: 'developer_os',
      leadId: firstLead._id,
      phone: firstLead.phone,
      contactName: firstLead.name,
      mode: 'twilio',
      channel: 'TWILIO_PSTN',
      direction: 'outbound',
      callSid: `CA_SEED_TWILIO_${Date.now()}`,
      status: 'completed',
      outcome: 'Site Visit Booked',
      durationSeconds: 214,
      billedMinutes: 4,
      cost: 7.2,
      walletDebited: true,
      transcriptionStatus: 'completed',
      transcript:
        'Agent: Hello Rajeshwari, calling from Skyline Elysium Towers regarding your inquiry for sea-facing 3BHK residences on Floor 14.\nClient: Hi Arjun, yes we liked Unit A-1404 in the brochure. Our budget is around 8 Crore to 9.5 Crore INR.\nAgent: Wonderful, A-1404 has a clear sea view and Vastu Grade A alignment. Would Saturday morning work for a private lounge visit?\nClient: Yes, Saturday 11 AM works well. Please also send the payment schedule and floor plan on WhatsApp.',
      summary:
        'Confirmed strong interest in Skyline Elysium Towers 3BHK residences (₹8 Cr to ₹9.5 Cr budget) and scheduled a Saturday 11 AM experience lounge visit.',
      summaryBullets: [
        'Shortlisted Unit A-1404 (Floor 14 sea-facing 3BHK) with ₹8 Cr - ₹9.5 Cr budget range',
        'Confirmed Saturday 11:00 AM private site visit with family',
        'Requested official payment schedule and floor plan PDF on WhatsApp'
      ],
      sentiment: 'HIGH_BUYING_INTENT',
      suggestedStage: 'appointment_scheduled',
      suggestedSegments: ['High Budget', 'Site Visit Ready'],
      actionItems: [
        'Send Unit A-1404 floor plan and milestone payment schedule on WhatsApp',
        'Assign chauffeur pickup from Worli for Saturday 11:00 AM'
      ],
      agentName: 'Arjun Deshmukh'
    });
    await appendCallToLeadAndChat({
      tenantId,
      callRecord: twilioCall,
      lead: firstLead,
      applyStage: 'Site Visit Scheduled',
      addSegments: ['High Budget', 'Site Visit Ready']
    }).catch(() => null);

    if (insertedLeads.length > 1) {
      const secondLead = insertedLeads[1];
      const followUpDate = new Date(now.getTime() + 2 * day);
      const manualCall = await CallRecord.create({
        tenantId: tenantObjId,
        vertical: 'developer_os',
        leadId: secondLead._id,
        phone: secondLead.phone,
        contactName: secondLead.name,
        mode: 'manual',
        channel: 'MANUAL_PHONE',
        direction: 'outbound',
        status: 'completed',
        outcome: 'Callback Requested',
        durationSeconds: 145,
        billedMinutes: 0,
        cost: 0,
        walletDebited: false,
        transcriptionStatus: 'none',
        summary:
          'Spoke with acquisitions representative at Al-Mansoor Holdings regarding bulk floor inventory. Requested formal EOI commercial sheet before Tuesday investment committee call.',
        summaryBullets: [
          'Reviewing two contiguous commercial/penthouse floor plates',
          'Requested formal EOI allocation terms by Monday evening'
        ],
        sentiment: 'POSITIVE',
        suggestedSegments: ['NRI Buyer', 'Investor', 'Callback Requested'],
        actionItems: ['Share multi-unit EOI sheet and schedule Tuesday follow-up call'],
        notes: 'Connected directly on mobile. Committee review scheduled next week.',
        nextFollowUpAt: followUpDate,
        agentName: 'Priya Sethi'
      });
      await appendCallToLeadAndChat({
        tenantId,
        callRecord: manualCall,
        lead: secondLead,
        addSegments: ['NRI Buyer', 'Investor', 'Callback Requested'],
        nextFollowUpAt: followUpDate
      }).catch(() => null);
    }
  }

  // 4. Developer Deals: 10 in medium, 100 in large
  const dealCount = targetCount;
  const dealStages: Array<'Qualified' | 'Proposal' | 'Negotiation' | 'Token Received' | 'Agreement Executed' | 'Closed Won' | 'Closed Lost'> = [
    'Qualified', 'Proposal', 'Negotiation', 'Token Received', 'Agreement Executed', 'Closed Won', 'Closed Lost'
  ];
  const bbaStates: Array<'Draft' | 'Sent for Signature' | 'Executed'> = ['Draft', 'Sent for Signature', 'Executed'];
  const devDealDocs = Array.from({ length: dealCount }, (_, i) => {
    const unit = insertedUnits[i % insertedUnits.length];
    const dealValue = unit.totalAgreementValue;
    return {
      tenantId,
      vertical: 'developer_os' as const,
      dealNumber: `DEV-DEAL-2026-${String(i + 1).padStart(3, '0')}`,
      allotmentNumber: `ALT-${unit.unitNumber}`,
      bbaStatus: bbaStates[i % bbaStates.length],
      unitId: String(unit._id),
      projectId: unit.projectId,
      projectName: unit.projectName,
      unitNumber: unit.unitNumber,
      clientName: devLeadDocs[i % devLeadDocs.length].name,
      clientPhone: devLeadDocs[i % devLeadDocs.length].phone,
      agentName: i % 2 === 0 ? 'Arjun Deshmukh' : 'Tariq Al-Sayed',
      channelPartnerName: i % 3 === 1 ? 'Knight Frank India Pvt Ltd' : undefined,
      propertyOrUnitTitle: `${unit.projectName} · ${unit.unitNumber}`,
      dealType: 'Off-Plan Booking' as const,
      dealValue,
      totalPaid: Math.round(dealValue * 0.25),
      commissionPercentage: 2,
      grossCommission: Math.round(dealValue * 0.02),
      currency: unit.currency,
      stage: dealStages[i % dealStages.length],
      country: unit.currency === 'AED' ? ('AE' as const) : ('IN' as const),
      expectedCloseDate: new Date(now.getTime() + ((i % 45) + 5) * day)
    };
  });
  const insertedDeals = await RealEstateDeal.insertMany(devDealDocs);

  // 5. Site Visits: 10 in medium, 100 in large
  const visitCount = targetCount;
  const visitStatuses: Array<'Scheduled' | 'Completed' | 'Cancelled' | 'No Show'> = ['Scheduled', 'Completed', 'Cancelled', 'No Show'];
  const nextSteps: Array<'Send Cost Sheet' | 'Schedule 2nd Visit' | 'Make Offer' | 'Not Interested'> = ['Send Cost Sheet', 'Schedule 2nd Visit', 'Make Offer', 'Not Interested'];
  const visitDocs = Array.from({ length: visitCount }, (_, i) => {
    const lead = devLeadDocs[i % devLeadDocs.length];
    const prj = insertedProjects[i % insertedProjects.length];
    const status = visitStatuses[i % visitStatuses.length];
    return {
      tenantId,
      vertical: 'developer_os' as const,
      clientName: lead.name,
      clientPhone: lead.phone,
      agentName: lead.assignedAgentName,
      projectNameOrProperty: `${prj.name} · Experience Lounge`,
      scheduledAt: new Date(now.getTime() + ((i % 10) - 3) * day),
      status,
      driverAssigned: i % 2 === 0 ? 'Suresh (Mercedes E-Class)' : 'Hassan (BMW 740i)',
      cabPickupLocation: prj.country === 'AE' ? 'DIFC Gate Village' : 'Cuffe Parade Mumbai',
      ...(status === 'Completed' ? { feedbackRating: 4 + (i % 2), feedbackNotes: 'Liked elevation & Vastu layout.' } : {}),
      nextStep: nextSteps[i % nextSteps.length]
    };
  });
  await RealEstateSiteVisit.insertMany(visitDocs);

  // 6. Milestones: 10 in medium, 100 in large
  const msCount = targetCount;
  const msStatuses: Array<'Scheduled' | 'In Progress' | 'Completed' | 'Delayed'> = ['Completed', 'In Progress', 'Scheduled', 'Delayed'];
  const msNames = ['Excavation & Piling Foundation', 'Plinth & Podium RCC', '10th Habitable Slab', '25th Terrace Core', 'MEP & Glazing Handover'];
  const msDocs = Array.from({ length: msCount }, (_, i) => {
    const prj = insertedProjects[i % insertedProjects.length];
    const st = msStatuses[i % msStatuses.length];
    return {
      tenantId,
      projectId: String(prj._id),
      projectName: prj.name,
      tower: prj.phases?.[0]?.towerName || 'Tower A',
      name: `${msNames[i % msNames.length]} (Stage ${i + 1})`,
      sequence: i + 1,
      targetDate: `2026-${String(((i % 12) + 1)).padStart(2, '0')}-28`,
      status: st,
      progress: st === 'Completed' ? 100 : st === 'In Progress' ? 68 : st === 'Delayed' ? 45 : 10,
      paymentPercentage: 10 + (i % 3) * 5,
      architectCert: st === 'Completed' ? `Form-1 Cert #MUM-${101 + i}` : 'Pending Architect Inspection',
      reraFormNumber: 'Form-1 Architect Cert',
      demandIssuedCount: st === 'Completed' ? 24 : st === 'In Progress' ? 12 : 0,
      demandBilledAmount: st === 'Completed' ? 84000000 : st === 'In Progress' ? 42000000 : 0,
      currency: prj.country === 'AE' ? ('AED' as const) : ('INR' as const)
    };
  });
  const insertedMilestones = await RealEstateMilestone.insertMany(msDocs);

  // 7. Snags: 10 in medium, 100 in large
  const snagCount = targetCount;
  const snagCats: Array<'MEP' | 'Civil & Masonry' | 'Painting & Finish' | 'Carpentry & Glazing' | 'Waterproofing' | 'RERA Compliance'> = ['MEP', 'Civil & Masonry', 'Painting & Finish', 'Carpentry & Glazing', 'Waterproofing', 'RERA Compliance'];
  const snagSev: Array<'Critical' | 'Major' | 'Minor'> = ['Critical', 'Major', 'Minor'];
  const snagSt: Array<'Open' | 'In Remediation' | 'Verified Closed'> = ['Open', 'In Remediation', 'Verified Closed'];
  const snagDocs = Array.from({ length: snagCount }, (_, i) => {
    const unit = insertedUnits[i % insertedUnits.length];
    const st = snagSt[i % snagSt.length];
    return {
      tenantId,
      projectId: unit.projectId,
      projectName: unit.projectName,
      tower: unit.tower,
      unitNumber: unit.unitNumber,
      title: `QA Snag #${i + 1}: ${snagCats[i % snagCats.length]} checklist fix`,
      category: snagCats[i % snagCats.length],
      severity: snagSev[i % snagSev.length],
      status: st,
      assignedContractor: i % 2 === 0 ? 'Voltas MEP Crew' : 'L&T Finishing Team',
      dueDate: new Date(now.getTime() + ((i % 7) + 1) * day),
      ...(st === 'Verified Closed' ? { resolvedAt: now } : {})
    };
  });
  await RealEstateSnag.insertMany(snagDocs);

  // 8. Channel Partners: 10 in medium, 100 in large
  const cpCount = targetCount;
  const cpTiers: Array<'Platinum CP' | 'Gold CP' | 'Silver CP' | 'International CP'> = ['Platinum CP', 'Gold CP', 'Silver CP', 'International CP'];
  const cpStatuses: Array<'Verified' | 'Pending Review' | 'Suspended'> = ['Verified', 'Verified', 'Pending Review', 'Suspended'];
  const cpDocs = Array.from({ length: cpCount }, (_, i) => {
    const isIntl = i % 4 === 3;
    return {
      tenantId,
      agencyName: i === 0 ? 'Knight Frank India Pvt Ltd' : i === 1 ? 'ANAROCK Luxury Homes' : `Channel Partner Desk #${i + 1}`,
      contactPerson: `CP Director ${i + 1}`,
      phone: `+91983000${String(8001 + i).padStart(4, '0')}`,
      email: `cp${i + 1}@partnerrealty.in`,
      reraNumber: isIntl ? `ORN-${11900 + i}` : `A519000${String(180 + i).padStart(5, '0')}`,
      country: isIntl ? ('AE' as const) : ('IN' as const),
      tier: cpTiers[i % cpTiers.length],
      commissionSlabPct: 2 + (i % 3) * 0.5,
      bookingsCount: 2 + (i % 10),
      bookedValue: (isIntl ? 12000000 : 180000000) * ((i % 3) + 1),
      commissionDisbursed: isIntl ? 480000 : 3600000,
      currency: isIntl ? ('AED' as const) : ('INR' as const),
      verificationStatus: cpStatuses[i % cpStatuses.length],
      taggingProtectionDays: 30 + (i % 3) * 15,
      collateralBroadcastsCount: 3 + (i % 8)
    };
  });
  await RealEstateChannelPartner.insertMany(cpDocs);

  // 9. Escrow Demands: 10 in medium, 100 in large
  const demandCount = targetCount;
  const demStatuses: Array<'Issued' | 'Partially Paid' | 'Paid' | 'Overdue'> = ['Paid', 'Issued', 'Partially Paid', 'Overdue'];
  const demandDocs = Array.from({ length: demandCount }, (_, i) => {
    const deal = insertedDeals[i % insertedDeals.length];
    const ms = insertedMilestones[i % insertedMilestones.length];
    const st = demStatuses[i % demStatuses.length];
    const baseAmt = Math.round(deal.dealValue * 0.1);
    const gstAmt = deal.currency === 'INR' ? Math.round(baseAmt * 0.05) : 0;
    const totalDue = baseAmt + gstAmt;
    return {
      tenantId,
      demandNumber: `DMD-2026-${String(i + 1).padStart(3, '0')}`,
      dealId: String(deal._id),
      dealNumber: deal.dealNumber,
      milestoneId: String(ms._id),
      projectId: deal.projectId,
      projectName: deal.projectName,
      unitNumber: deal.unitNumber,
      buyerName: deal.clientName,
      buyerPhone: deal.clientPhone,
      milestoneName: ms.name,
      dueDate: new Date(now.getTime() + ((i % 20) - 7) * day),
      baseAmount: baseAmt,
      gstAmount: gstAmt,
      totalDue,
      paidAmount: st === 'Paid' ? totalDue : st === 'Partially Paid' ? Math.round(totalDue * 0.5) : 0,
      escrowPercent: deal.currency === 'AED' ? 100 : 70,
      currency: deal.currency,
      status: st,
      paymentMode: st === 'Paid' ? 'RTGS' : undefined
    };
  });
  await RealEstateDemand.insertMany(demandDocs);

  // 10. RE Campaigns: 10 in medium, 100 in large
  const campCount = targetCount;
  const campChannels: Array<'Meta Ads (Instagram / FB)' | 'Google Search & YouTube' | 'PropertyFinder & Bayut' | '99acres & MagicBricks' | 'CP Roadshow & Events' | 'Print & Hoarding'> = [
    'Meta Ads (Instagram / FB)', 'Google Search & YouTube', 'PropertyFinder & Bayut', '99acres & MagicBricks', 'CP Roadshow & Events', 'Print & Hoarding'
  ];
  const campStatuses: Array<'Draft' | 'Active' | 'Paused' | 'Completed'> = ['Active', 'Active', 'Completed', 'Paused', 'Draft'];
  const campDocs = Array.from({ length: campCount }, (_, i) => {
    const prj = insertedProjects[i % insertedProjects.length];
    const isAed = prj.country === 'AE';
    return {
      tenantId,
      name: `${prj.name} Campaign #${i + 1}`,
      channel: campChannels[i % campChannels.length],
      linkedProject: prj.name,
      country: prj.country,
      currency: isAed ? ('AED' as const) : ('INR' as const),
      budget: isAed ? 120000 : 650000,
      spent: isAed ? 72000 : 410000,
      leadsCount: 35 + i * 8,
      siteVisitsCount: 10 + i * 2,
      bookingsCount: i % 5,
      status: campStatuses[i % campStatuses.length],
      reraDisclaimerText: `Reg: ${prj.reraNumber}`
    };
  });
  await RealEstateCampaign.insertMany(campDocs);

  // 11. Redevelopment Societies: 10 in medium, 100 in large
  const socCount = targetCount;
  const socStatuses: Array<'Feasibility' | 'Tender Issued' | 'DA Executed' | 'Vacation & Demolition' | 'Construction' | 'Handover'> = [
    'DA Executed', 'Feasibility', 'Tender Issued', 'Vacation & Demolition', 'Construction', 'Handover'
  ];
  const socDocs = Array.from({ length: socCount }, (_, i) => ({
    tenantId,
    societyName: i === 0 ? 'Sea Breeze Co-Op Housing Society Ltd' : `Heritage CHS Redevelopment #${i + 1}`,
    societyRegistrationNumber: `MUM/HSG/REW/${4920 + i}`,
    location: i % 2 === 0 ? 'Carter Road, Bandra West' : 'Annie Besant Road, Worli',
    city: 'Mumbai',
    totalMembers: 32 + i * 4,
    consentedMembers: 22 + i * 3,
    consentPercentage: 68 + (i * 4) % 28,
    plotAreaSqMtrs: 2450 + i * 250,
    existingBuiltUpSqFt: 28400 + i * 2000,
    baseFSI: 1.33,
    sanctionableFSI: 3.6,
    totalSaleableComponentSqFt: 62500 + i * 5000,
    minimumCarpetEntitlementPct: 32,
    hardshipAllowancePerSqFtMonth: 95,
    corpusFundPerMember: 2500000,
    status: socStatuses[i % socStatuses.length],
    members: [
      { flatNumber: 'A-101', memberName: `Committee Lead ${i + 1}`, existingCarpetSqFt: 820, entitledCarpetSqFt: 1082, hasConsented: true },
      { flatNumber: 'B-202', memberName: `Member ${i + 2}`, existingCarpetSqFt: 940, entitledCarpetSqFt: 1240, hasConsented: i % 2 === 0 }
    ]
  }));
  await RealEstateSociety.insertMany(socDocs);

  return {
    size,
    projectsCount: projectsToSeed.length,
    unitsCount: unitDocs.length,
    leadsCount: devLeadDocs.length,
    dealsCount: devDealDocs.length,
    siteVisitsCount: visitDocs.length,
    milestonesCount: msDocs.length,
    snagsCount: snagDocs.length,
    channelPartnersCount: cpDocs.length,
    demandsCount: demandDocs.length,
    campaignsCount: campDocs.length,
    societiesCount: socDocs.length
  };
}
