import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import systemLogService from '../logging/systemLogService';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import RealEstateProperty from '../../models/real_estate/RealEstateProperty';
import RealEstateProject from '../../models/real_estate/RealEstateProject';
import RealEstateUnit from '../../models/real_estate/RealEstateUnit';
import RealEstateDeal from '../../models/real_estate/RealEstateDeal';
import RealEstateSiteVisit from '../../models/real_estate/RealEstateSiteVisit';
import RealEstateCommission from '../../models/real_estate/RealEstateCommission';
import RealEstateLease from '../../models/real_estate/RealEstateLease';
import RealEstateSociety from '../../models/real_estate/RealEstateSociety';

const router = Router();

// Helper to extract tenantId from request
const getTenantId = (req: Request): string => {
  return (req.headers['x-tenant-id'] as string) || (req as any).tenantId || 'tharo-demo';
};

// ── DEFAULT SEED DATA ────────────────────────────────────────────────────────

const DEFAULT_PROPERTIES = [
  {
    title: 'Skyline Lumina 3BHK Luxury Residence',
    propertyCode: 'PROP-DXB-001',
    country: 'AE',
    city: 'Dubai',
    community: 'Downtown Dubai',
    address: 'Boulevard Point, Mohammed Bin Rashid Blvd, Downtown Dubai',
    propertyType: 'Apartment',
    listingType: 'Sale',
    bedrooms: 3,
    bathrooms: 4,
    builtUpAreaSqFt: 2150,
    carpetAreaSqFt: 1890,
    price: 3850000,
    currency: 'AED',
    pricePerSqFt: 1790,
    status: 'Active',
    images: ['https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80'],
    permitNumber: 'TRAKHEESI-2024-9102',
    furnishingStatus: 'Furnished',
    featured: true,
    assignedAgent: 'STF-RE-002',
    assignedAgentName: 'Tariq Al-Mansoor',
    portalSyndication: { propertyFinder: true, bayut: true }
  },
  {
    title: 'Marina Bayfront Signature Penthouse',
    propertyCode: 'PROP-DXB-002',
    country: 'AE',
    city: 'Dubai',
    community: 'Dubai Marina',
    address: 'Marina Gate 2, Dubai Marina Waterfront',
    propertyType: 'Penthouse',
    listingType: 'Sale',
    bedrooms: 4,
    bathrooms: 5,
    builtUpAreaSqFt: 4200,
    carpetAreaSqFt: 3750,
    price: 7200000,
    currency: 'AED',
    pricePerSqFt: 1714,
    status: 'Active',
    images: ['https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=800&q=80'],
    permitNumber: 'TRAKHEESI-2024-8841',
    furnishingStatus: 'Furnished',
    featured: true,
    assignedAgent: 'STF-RE-002',
    assignedAgentName: 'Tariq Al-Mansoor',
    portalSyndication: { propertyFinder: true, bayut: true }
  },
  {
    title: 'The Imperial BKC 4BHK Sky Mansion',
    propertyCode: 'PROP-BOM-001',
    country: 'IN',
    city: 'Mumbai',
    community: 'Bandra Kurla Complex',
    address: 'Signature Tower, G-Block, Bandra Kurla Complex, Mumbai',
    propertyType: 'Apartment',
    listingType: 'Sale',
    bedrooms: 4,
    bathrooms: 5,
    builtUpAreaSqFt: 3400,
    carpetAreaSqFt: 2850,
    price: 125000000,
    currency: 'INR',
    pricePerSqFt: 36764,
    status: 'Active',
    images: ['https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80'],
    permitNumber: 'MH-RERA-2024-8812',
    furnishingStatus: 'Semi-Furnished',
    featured: true,
    assignedAgent: 'STF-RE-001',
    assignedAgentName: 'Vikram Singhania',
    portalSyndication: { ninetyNineAcres: true, magicBricks: true }
  },
  {
    title: 'Cyber Heights Grade-A Commercial Floor',
    propertyCode: 'PROP-DEL-001',
    country: 'IN',
    city: 'Gurgaon',
    community: 'Golf Course Extension Road',
    address: 'Sector 58, Golf Course Ext Road, Gurgaon',
    propertyType: 'Office',
    listingType: 'Sale',
    bedrooms: 0,
    bathrooms: 4,
    builtUpAreaSqFt: 5500,
    carpetAreaSqFt: 4600,
    price: 45000000,
    currency: 'INR',
    pricePerSqFt: 8181,
    status: 'Active',
    images: ['https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=80'],
    permitNumber: 'HR-RERA-2024-1109',
    furnishingStatus: 'Furnished',
    featured: false,
    assignedAgent: 'STF-RE-001',
    assignedAgentName: 'Vikram Singhania',
    portalSyndication: { ninetyNineAcres: true, magicBricks: true }
  }
];

const DEFAULT_PROJECTS = [
  {
    name: 'Skyline Elysium Towers',
    slug: 'skyline-elysium-towers',
    projectCode: 'PRJ-MUM-01',
    developerName: 'Skyline Realty & Infrastructure',
    country: 'IN',
    city: 'Mumbai',
    location: 'Bandra Kurla Complex (BKC), Mumbai',
    reraNumber: 'P51800049210',
    projectType: 'Residential',
    launchDate: new Date('2024-03-01'),
    completionDate: new Date('2027-12-31'),
    status: 'Under Construction',
    totalUnits: 240,
    availableUnits: 142,
    totalLandAreaAcres: 4.8,
    grossDevelopmentValue: 4500000000, // INR 450 Cr
    estimatedConstructionCost: 2200000000, // INR 220 Cr
    projectedProfitMargin: 28.5,
    heroImage: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80',
    locationCoordinates: { lat: 19.0657, lng: 72.8687 },
    neighborhoodProfile: 'Bandra Kurla Complex (BKC) is Mumbai\'s premier global financial capital and business headquarters corridor, surrounded by Michelin-grade dining, diplomatic embassies, and immediate connections to Bandra and South Mumbai.',
    proximityMatrix: [
      { category: 'Transit', name: 'BKC Underground Metro Station (Line 3)', distance: '350 m · 4 mins walk', durationMins: 4 },
      { category: 'Highway', name: 'Bandra-Worli Sea Link / Coastal Road Access', distance: '3.2 km · 7 mins drive', durationMins: 7 },
      { category: 'Education', name: 'Dhirubhai Ambani International School', distance: '1.1 km · 4 mins drive', durationMins: 4 },
      { category: 'Healthcare', name: 'Asian Heart Institute & Research Hospital', distance: '1.8 km · 5 mins drive', durationMins: 5 },
      { category: 'Airport', name: 'Chhatrapati Shivaji Maharaj International Airport (T2)', distance: '6.8 km · 15 mins drive', durationMins: 15 },
      { category: 'Business', name: 'Jio World Convention Centre & BKC Corporate Hub', distance: '600 m · 6 mins walk', durationMins: 6 }
    ],
    environmentalContext: {
      naturalViews: ['Mahim Bay & Arabian Sea Sunset Horizon', 'Central Podium Garden & Zen Waterways', 'Bandra Heritage Cityscape'],
      waterBodiesDistance: '1.2 km to Arabian Sea Coastal Inlet',
      greeneryPercentage: 44,
      airQualityIndex: 'AQI 58 · Air-Purified Microclimate Canopy'
    },
    developerContext: {
      brandName: 'Skyline Realty & Infrastructure Group',
      experienceYears: 28,
      totalDeliveredSqFt: '14.5 Million Sq.Ft',
      pastProjectsCount: 34,
      reraRegistrationNumber: 'P51800049210',
      developerStory: 'Over 28 years of engineering excellence, delivering landmark residential high-rises and commercial towers across Mumbai, Pune, and Dubai with zero project delivery delays.',
      relatedProjects: [
        { name: 'Skyline Lumina Heights', city: 'Worli, Mumbai', startingPrice: '₹ 8.50 Cr', status: 'Ready to Move' },
        { name: 'Skyline Waterfront Bay', city: 'Downtown Dubai', startingPrice: 'AED 3.80 M', status: 'Under Construction' }
      ]
    },
    masterAssets: {
      masterLayoutPlanUrl: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80',
      sharedAmenities: [
        { title: 'Temperature-Controlled Sky Infinity Pool', description: 'Heated Olympic-length pool with skyline cabanas and sun loungers', category: 'Wellness' },
        { title: 'TechnoGym Wellness Arena & Spa Suite', description: 'Certified personal training, steam, sauna, and cryotherapy zones', category: 'Wellness' },
        { title: 'Private Resident Cinema & Business Screening Salon', description: 'Dolby Atmos acoustic screening room with bespoke leather recliners', category: 'Social' },
        { title: 'Rooftop Stargazing Deck & Observatory', description: 'High-magnification computerized telescopes with 360-degree city views', category: 'Leisure' },
        { title: 'Dedicated EV Fast-Charging Bays', description: 'Multi-car high-speed DC charging stations on all podium levels', category: 'Eco' }
      ],
      sitePhotos: [
        'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80'
      ],
      videoWalkthroughUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      virtualTour360Url: 'https://my.matterport.com/show/?m=sample'
    },
    phases: [
      { phaseName: 'Phase 1 - Tower Solitaire', towerName: 'Tower A', totalFloors: 32, unitsCount: 120, completionTarget: 'Dec 2026', wing: 'East Wing', elevationProfile: 'G + 4 Podium + 32 Habitable Floors', towerAmenities: ['Private High-Speed Destination Elevators', 'Sky Terrace on 30th Floor', 'Dedicated Double-Height Valet Lobby'] },
      { phaseName: 'Phase 2 - Tower Imperial', towerName: 'Tower B', totalFloors: 32, unitsCount: 120, completionTarget: 'Dec 2027', wing: 'West Wing', elevationProfile: 'G + 4 Podium + 32 Habitable Floors', towerAmenities: ['Private High-Speed Destination Elevators', 'Rooftop Tennis Court', 'Residents Cigar & Reading Lounge'] }
    ]
  },
  {
    name: 'The Grand Canal Residences',
    slug: 'the-grand-canal-residences',
    projectCode: 'PRJ-DXB-01',
    developerName: 'Emaar-Skyline JV',
    country: 'AE',
    city: 'Dubai',
    location: 'Business Bay Waterfront, Dubai',
    reraNumber: 'DLD-10442',
    projectType: 'Residential',
    launchDate: new Date('2024-06-01'),
    completionDate: new Date('2028-06-30'),
    status: 'Under Construction',
    totalUnits: 180,
    availableUnits: 98,
    totalLandAreaAcres: 2.2,
    grossDevelopmentValue: 650000000, // AED 650M
    estimatedConstructionCost: 320000000, // AED 320M
    projectedProfitMargin: 32.0,
    heroImage: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80',
    locationCoordinates: { lat: 25.1856, lng: 55.2758 },
    neighborhoodProfile: 'Positioned directly on the Dubai Water Canal promenade in Business Bay, seconds away from Downtown Dubai, the Burj Khalifa, and the Dubai Opera.',
    proximityMatrix: [
      { category: 'Transit', name: 'Business Bay Metro Station', distance: '800 m · 9 mins walk', durationMins: 9 },
      { category: 'Highway', name: 'Sheikh Zayed Road (E11) Direct Ramp', distance: '1.2 km · 3 mins drive', durationMins: 3 },
      { category: 'Business', name: 'Downtown Dubai & Burj Khalifa Promenade', distance: '1.9 km · 5 mins drive', durationMins: 5 },
      { category: 'Leisure', name: 'The Dubai Mall & Fashion Avenue', distance: '2.4 km · 6 mins drive', durationMins: 6 },
      { category: 'Airport', name: 'Dubai International Airport (DXB)', distance: '14.2 km · 16 mins drive', durationMins: 16 }
    ],
    environmentalContext: {
      naturalViews: ['Direct Dubai Water Canal Panorama', 'Unobstructed Burj Khalifa Skyline View', 'Sunset Horizon over Arabian Gulf'],
      waterBodiesDistance: 'Zero Distance · Direct Waterfront Quay Access',
      greeneryPercentage: 35,
      airQualityIndex: 'AQI 45 · Coastal Marine Breeze'
    },
    developerContext: {
      brandName: 'Emaar-Skyline Luxury Developments',
      experienceYears: 24,
      totalDeliveredSqFt: '22.0 Million Sq.Ft',
      pastProjectsCount: 48,
      reraRegistrationNumber: 'DLD-10442',
      developerStory: 'World-renowned master developer joint venture shaping iconic skylines with unparalleled architectural craftsmanship and investment yields.',
      relatedProjects: [
        { name: 'Skyline Downtown Views', city: 'Dubai', startingPrice: 'AED 2.90 M', status: 'Ready to Move' }
      ]
    },
    masterAssets: {
      masterLayoutPlanUrl: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80',
      sharedAmenities: [
        { title: 'Canal-Front Infinity Edge Lagoon Pool', description: 'Private floating sundeck and shaded cabanas', category: 'Wellness' },
        { title: 'Yacht Docking & Water Taxi Terminal', description: 'Direct nautical access to Dubai Marina and Canal', category: 'Leisure' }
      ],
      sitePhotos: [
        'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80'
      ]
    },
    phases: [
      { phaseName: 'Tower 1 Waterfront', towerName: 'Tower 1', totalFloors: 40, unitsCount: 90, completionTarget: 'June 2027', wing: 'Canal Front', elevationProfile: 'G + 5 Podium + 40 Floors', towerAmenities: ['Direct Boardwalk Access', 'Concierge & Chauffeur Staging Area'] },
      { phaseName: 'Tower 2 Sky Garden', towerName: 'Tower 2', totalFloors: 40, unitsCount: 90, completionTarget: 'June 2028', wing: 'Sky Garden Wing', elevationProfile: 'G + 5 Podium + 40 Floors', towerAmenities: ['Rooftop Infinity Pool', 'Sky Gym with Burj Views'] }
    ]
  }
];

const DEFAULT_UNITS = [
  {
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    projectSlug: 'skyline-elysium-towers',
    unitNumber: 'A-1001',
    slug: 'unit-a-1001',
    tower: 'Tower A',
    floor: 10,
    unitType: '3BHK',
    carpetAreaSqFt: 1450,
    superBuiltUpSqFt: 1950,
    balconyAreaSqFt: 180,
    orientation: 'North-East',
    facing: 'Sea View',
    scenicViews: ['Mahim Bay & Arabian Sea Sunset', 'Central Park Greens', 'Bandra Skyline'],
    baseRatePerSqFt: 35000,
    floorRisePerSqFt: 150,
    plcCharge: 500000,
    carParkingCost: 1500000,
    totalAgreementValue: 54225000,
    currency: 'INR',
    status: 'Available',
    vastu: {
      isCompliant: true,
      complianceScore: 96,
      entranceFacing: 'North-East (Ishanya) · Optimum Wealth & Serenity',
      kitchenPlacement: 'South-East (Agneya) · Fire Energy Harmony',
      masterBedroomPlacement: 'South-West (Nairutya) · Stability & Grounding',
      summary: 'Ranked in the top 3% for architectural Vastu alignment in South Mumbai high-rises. 100% rectangular footprint with zero negative corner cuts.'
    },
    comparativeInsights: {
      priceDiffPercent: -4.2,
      carpetEfficiencyPercent: 82,
      floorPremiumTag: '10th Floor Vantage: Zero street acoustic resonance with uninterrupted coastal sunset view.',
      vastuRank: 'Rank #1 Vastu Alignment in Tower A'
    },
    pricingDetails: {
      baseRatePerSqFt: 35000,
      floorRisePerSqFt: 150,
      plcCharge: 500000,
      carParkingCost: 1500000,
      clubhouseCharges: 450000,
      statutoryLevies: {
        stampDuty: 3253500,
        registration: 30000,
        gst: 2711250
      },
      allInclusiveAgreementValue: 60670000,
      currency: 'INR',
      estimatedMonthlyEmi: 395000,
      paymentMilestones: [
        { milestone: 'Token on Expression of Interest (EOI)', percentage: 10, amount: 6067000 },
        { milestone: 'Execution of Agreement for Sale', percentage: 15, amount: 9100500 },
        { milestone: 'Completion of 5th Habitable Slab', percentage: 15, amount: 9100500 },
        { milestone: 'Completion of 15th Habitable Slab', percentage: 20, amount: 12134000 },
        { milestone: 'Completion of Superstructure & Terrace', percentage: 20, amount: 12134000 },
        { milestone: 'Notice of Possession & Handover', percentage: 20, amount: 12134000 }
      ]
    },
    assets: {
      heroImage: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
      galleryImages: [
        'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600566752355-35792bedcfea?auto=format&fit=crop&w=1200&q=80'
      ],
      floorPlanUrl: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80',
      interiorRenders: [
        'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1200&q=80'
      ],
      virtualTourUrl: 'https://my.matterport.com/show/?m=sample',
      architecturalSpecs: [
        { spaceName: 'Grand Living & Dining Salon', dimensions: '24\'6" x 15\'2"', flooring: 'Italian Botticino Marble with Brass Inlay', fixtures: 'Floor-to-ceiling soundproof double-glazed Saint-Gobain facade' },
        { spaceName: 'Master Bedroom Suite', dimensions: '17\'0" x 14\'4"', flooring: 'Engineered American Oak Hardwood', fixtures: 'Walk-in wardrobe corridor & automated blackout drapes motorization' },
        { spaceName: 'En-suite Master Spa Bathroom', dimensions: '12\'0" x 9\'6"', flooring: 'Statuary White Marble & Travertine', fixtures: 'Hansgrohe Raindance shower, Duravit SensoWash, freestanding soaking tub' },
        { spaceName: 'Guest Bedroom & Executive Study', dimensions: '14\'6" x 12\'8"', flooring: 'Vitrified matte stoneware', fixtures: 'Built-in ergonomic workstation & acoustic door seals' },
        { spaceName: 'Gourmet Chef Kitchen', dimensions: '13\'4" x 10\'2"', flooring: 'Anti-skid Quartz Stone', fixtures: 'German Poggenpohl cabinetry, Miele hob, chimney & built-in dishwasher' },
        { spaceName: 'Open-Air Sunset Balcony Deck', dimensions: '18\'0" x 6\'6"', flooring: 'Weatherproof Teakwood Composite', fixtures: 'Frameless laminated safety glass balustrade with panoramic horizon' }
      ]
    },
    salesContact: {
      agentName: 'Vikram Singhania',
      agentPhone: '+91 98765 88001',
      agentEmail: 'vikram@skylinerealty.com',
      agentTitle: 'Managing Broker & Territory Director',
      agentAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80'
    }
  },
  {
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    projectSlug: 'skyline-elysium-towers',
    unitNumber: 'A-1002',
    slug: 'unit-a-1002',
    tower: 'Tower A',
    floor: 10,
    unitType: '3BHK',
    carpetAreaSqFt: 1450,
    superBuiltUpSqFt: 1950,
    balconyAreaSqFt: 160,
    orientation: 'East',
    facing: 'Park Facing',
    scenicViews: ['Central Podium Garden', 'Olympic Pool Deck View'],
    baseRatePerSqFt: 35000,
    floorRisePerSqFt: 150,
    plcCharge: 400000,
    carParkingCost: 1500000,
    totalAgreementValue: 54125000,
    currency: 'INR',
    status: 'Held',
    heldByBuyerName: 'Aditi Sharma',
    heldByAgentName: 'Vikram Singhania',
    vastu: {
      isCompliant: true,
      complianceScore: 91,
      entranceFacing: 'East (Purva) · Prosperity & Good Health',
      kitchenPlacement: 'South-East (Agneya)',
      masterBedroomPlacement: 'South-West (Nairutya)',
      summary: 'East-facing entrance greeting morning sunrise. Auspicious layout for families.'
    },
    comparativeInsights: {
      priceDiffPercent: -4.5,
      carpetEfficiencyPercent: 82,
      floorPremiumTag: 'Mid-floor overlooking lush green podium gardens.',
      vastuRank: 'Vastu Grade A'
    },
    pricingDetails: {
      baseRatePerSqFt: 35000,
      floorRisePerSqFt: 150,
      plcCharge: 400000,
      carParkingCost: 1500000,
      clubhouseCharges: 450000,
      statutoryLevies: {
        stampDuty: 3247500,
        registration: 30000,
        gst: 2706250
      },
      allInclusiveAgreementValue: 60558750,
      currency: 'INR',
      estimatedMonthlyEmi: 394000
    },
    assets: {
      heroImage: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
      galleryImages: [
        'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1200&q=80'
      ],
      floorPlanUrl: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80',
      interiorRenders: [],
      architecturalSpecs: [
        { spaceName: 'Living & Dining Room', dimensions: '23\'0" x 14\'6"', flooring: 'Italian Marble', fixtures: 'Saint-Gobain Glass' },
        { spaceName: 'Master Bedroom', dimensions: '16\'0" x 13\'6"', flooring: 'Hardwood Oak', fixtures: 'Walk-in Wardrobe' }
      ]
    },
    salesContact: {
      agentName: 'Vikram Singhania',
      agentPhone: '+91 98765 88001',
      agentEmail: 'vikram@skylinerealty.com',
      agentTitle: 'Managing Broker & Territory Director',
      agentAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80'
    }
  },
  {
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    projectSlug: 'skyline-elysium-towers',
    unitNumber: 'A-1404',
    slug: 'unit-a-1404',
    tower: 'Tower A',
    floor: 14,
    unitType: 'Penthouse',
    carpetAreaSqFt: 2800,
    superBuiltUpSqFt: 3750,
    balconyAreaSqFt: 450,
    orientation: 'North-East',
    facing: 'Sea View',
    scenicViews: ['Arabian Sea 270° Panorama', 'Worli Sea Link Lights', 'Mumbai Skyline'],
    baseRatePerSqFt: 38000,
    floorRisePerSqFt: 200,
    plcCharge: 1200000,
    carParkingCost: 3000000,
    totalAgreementValue: 113400000,
    currency: 'INR',
    status: 'Reserved',
    heldByBuyerName: 'Rajesh Agarwal',
    vastu: {
      isCompliant: true,
      complianceScore: 98,
      entranceFacing: 'North-East (Ishanya)',
      kitchenPlacement: 'South-East (Agneya)',
      masterBedroomPlacement: 'South-West (Nairutya)',
      summary: 'Signature duplex penthouse with ideal Vastu quadrants and private elevator lobby.'
    },
    comparativeInsights: {
      priceDiffPercent: 8.5,
      carpetEfficiencyPercent: 84,
      floorPremiumTag: 'Crown Penthouse with private plunge pool and 14ft ceiling heights.',
      vastuRank: 'Vastu Grade A++'
    },
    pricingDetails: {
      baseRatePerSqFt: 38000,
      floorRisePerSqFt: 200,
      plcCharge: 1200000,
      carParkingCost: 3000000,
      clubhouseCharges: 1000000,
      statutoryLevies: {
        stampDuty: 6804000,
        registration: 30000,
        gst: 5670000
      },
      allInclusiveAgreementValue: 126904000,
      currency: 'INR',
      estimatedMonthlyEmi: 820000
    },
    assets: {
      heroImage: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
      galleryImages: [
        'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=80'
      ],
      floorPlanUrl: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80',
      interiorRenders: [],
      architecturalSpecs: [
        { spaceName: 'Double-Height Living Salon', dimensions: '32\'0" x 20\'0"', flooring: 'Statuary Calacatta Gold Marble', fixtures: '14-foot ceiling curtain-wall' },
        { spaceName: 'Private Sky Plunge Pool', dimensions: '16\'0" x 10\'0"', flooring: 'Glass Mosaic Tile', fixtures: 'Infinity overflow with Sea Link view' }
      ]
    },
    salesContact: {
      agentName: 'Vikram Singhania',
      agentPhone: '+91 98765 88001',
      agentEmail: 'vikram@skylinerealty.com',
      agentTitle: 'Managing Broker & Territory Director',
      agentAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80'
    }
  },
  {
    projectId: 'PRJ-DXB-01',
    projectName: 'The Grand Canal Residences',
    projectSlug: 'the-grand-canal-residences',
    unitNumber: 'T1-1802',
    slug: 'unit-t1-1802',
    tower: 'Tower 1',
    floor: 18,
    unitType: '2BHK',
    carpetAreaSqFt: 1250,
    superBuiltUpSqFt: 1420,
    balconyAreaSqFt: 140,
    orientation: 'North',
    facing: 'Burj Khalifa View',
    scenicViews: ['Burj Khalifa Light Show View', 'Dubai Water Canal Panorama'],
    baseRatePerSqFt: 2200,
    floorRisePerSqFt: 25,
    plcCharge: 60000,
    carParkingCost: 50000,
    totalAgreementValue: 2860000,
    currency: 'AED',
    status: 'Available',
    vastu: {
      isCompliant: true,
      complianceScore: 89,
      entranceFacing: 'North · Career & Energy Flow',
      kitchenPlacement: 'South-East',
      masterBedroomPlacement: 'South-West',
      summary: 'North-facing balcony capturing iconic skyline vistas without harsh afternoon sun.'
    },
    comparativeInsights: {
      priceDiffPercent: -2.8,
      carpetEfficiencyPercent: 88,
      floorPremiumTag: 'High floor clear of adjacent lower podium towers.',
      vastuRank: 'Prime Skyline View Tier'
    },
    pricingDetails: {
      baseRatePerSqFt: 2200,
      floorRisePerSqFt: 25,
      plcCharge: 60000,
      carParkingCost: 50000,
      clubhouseCharges: 25000,
      statutoryLevies: {
        stampDuty: 0,
        registration: 0,
        gst: 0,
        oqoodOrDld: 114400 // 4% DLD
      },
      allInclusiveAgreementValue: 2999400,
      currency: 'AED',
      estimatedMonthlyEmi: 14200
    },
    assets: {
      heroImage: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80',
      galleryImages: [
        'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1200&q=80'
      ],
      floorPlanUrl: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80',
      interiorRenders: [],
      architecturalSpecs: [
        { spaceName: 'Living & Dining Room', dimensions: '21\'0" x 13\'6"', flooring: 'Porcelain Gres Tile', fixtures: 'Floor-to-ceiling glass' },
        { spaceName: 'Master Bedroom', dimensions: '15\'0" x 12\'6"', flooring: 'European Laminated Wood', fixtures: 'Built-in wardrobes' }
      ]
    },
    salesContact: {
      agentName: 'Tariq Al-Mansoor',
      agentPhone: '+971 50 123 4567',
      agentEmail: 'tariq@skylinerealty.com',
      agentTitle: 'Director of Off-Plan Investments',
      agentAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80'
    }
  },
  {
    projectId: 'PRJ-DXB-01',
    projectName: 'The Grand Canal Residences',
    projectSlug: 'the-grand-canal-residences',
    unitNumber: 'T2-2401',
    slug: 'unit-t2-2401',
    tower: 'Tower 2',
    floor: 24,
    unitType: '3BHK',
    carpetAreaSqFt: 1950,
    superBuiltUpSqFt: 2250,
    balconyAreaSqFt: 220,
    orientation: 'North-East',
    facing: 'Burj Khalifa View',
    scenicViews: ['Dubai Canal Promenade', 'Burj Khalifa Sunset'],
    baseRatePerSqFt: 2450,
    floorRisePerSqFt: 30,
    plcCharge: 90000,
    carParkingCost: 50000,
    totalAgreementValue: 4917500,
    currency: 'AED',
    status: 'Booked',
    heldByBuyerName: 'Mohammed Al-Zahrani',
    vastu: {
      isCompliant: true,
      complianceScore: 92,
      entranceFacing: 'North-East',
      kitchenPlacement: 'South-East',
      masterBedroomPlacement: 'South-West',
      summary: 'Corner luxury 3BHK with double terrace wrap-around.'
    },
    comparativeInsights: {
      priceDiffPercent: 3.2,
      carpetEfficiencyPercent: 86,
      floorPremiumTag: 'Sky Garden Tower 24th floor high-rise orientation.',
      vastuRank: 'Grade A Luxury Residence'
    },
    pricingDetails: {
      baseRatePerSqFt: 2450,
      floorRisePerSqFt: 30,
      plcCharge: 90000,
      carParkingCost: 50000,
      clubhouseCharges: 35000,
      statutoryLevies: {
        stampDuty: 0,
        registration: 0,
        gst: 0,
        oqoodOrDld: 196700
      },
      allInclusiveAgreementValue: 5149200,
      currency: 'AED',
      estimatedMonthlyEmi: 23800
    },
    assets: {
      heroImage: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80',
      galleryImages: [],
      floorPlanUrl: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80',
      interiorRenders: [],
      architecturalSpecs: []
    },
    salesContact: {
      agentName: 'Tariq Al-Mansoor',
      agentPhone: '+971 50 123 4567',
      agentEmail: 'tariq@skylinerealty.com',
      agentTitle: 'Director of Off-Plan Investments',
      agentAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80'
    }
  }
];

const DEFAULT_LEADS = [
  {
    name: 'Aditi Sharma',
    phone: '+91 98201 12345',
    email: 'aditi.sharma@investcorp.in',
    country: 'IN',
    source: 'Meta Ads',
    stage: 'Negotiation',
    score: 92,
    budgetMin: 50000000,
    budgetMax: 65000000,
    currency: 'INR',
    preferredType: 'Apartment',
    preferredLocations: ['BKC', 'Worli', 'Lower Parel'],
    assignedAgent: 'STF-RE-001',
    assignedAgentName: 'Vikram Singhania',
    slaStatus: 'healthy',
    pipoInsight: 'High intent investor with pre-approved HDFC wealth mortgage. Interested in high floor sea-facing 3BHK.',
    notes: 'Token negotiation scheduled this Thursday.'
  },
  {
    name: 'Mohammed Al-Zahrani',
    phone: '+971 50 882 9101',
    email: 'm.alzahrani@gulfcap.ae',
    country: 'AE',
    source: 'Bayut',
    stage: 'Site Visit Scheduled',
    score: 88,
    budgetMin: 3000000,
    budgetMax: 5500000,
    currency: 'AED',
    preferredType: 'Apartment',
    preferredLocations: ['Downtown Dubai', 'Business Bay'],
    assignedAgent: 'STF-RE-002',
    assignedAgentName: 'Tariq Al-Mansoor',
    slaStatus: 'healthy',
    pipoInsight: 'Seeking Golden Visa compliant off-plan investment with 60/40 payment plan.',
    notes: 'Site visit booked for tomorrow afternoon at Waterfront Suite.'
  },
  {
    name: 'Rajesh Agarwal',
    phone: '+91 98110 54321',
    email: 'rajesh@agarwaltex.com',
    country: 'IN',
    source: 'Google Ads',
    stage: 'Visited',
    score: 76,
    budgetMin: 40000000,
    budgetMax: 50000000,
    currency: 'INR',
    preferredType: 'Commercial Office',
    preferredLocations: ['Golf Course Ext', 'Cyber City'],
    assignedAgent: 'STF-RE-001',
    assignedAgentName: 'Vikram Singhania',
    slaStatus: 'warning',
    pipoInsight: 'Expansion for corporate legal firm. Needs minimum 4,500 sqft with 6 reserved parkings.',
    notes: 'Sent revised cost sheet including stamp duty exemption.'
  },
  {
    name: 'Elena Rostova',
    phone: '+971 52 443 2190',
    email: 'elena.rostova@dubaiholding.com',
    country: 'AE',
    source: 'PropertyFinder',
    stage: 'Booked',
    score: 96,
    budgetMin: 25000000,
    budgetMax: 35000000,
    currency: 'AED',
    preferredType: 'Villa',
    preferredLocations: ['Palm Jumeirah', 'Emirates Hills'],
    assignedAgent: 'STF-RE-002',
    assignedAgentName: 'Tariq Al-Mansoor',
    slaStatus: 'healthy',
    pipoInsight: 'Ultra-high-net-worth client. Contract signed for signature beachfront mansion.',
    notes: 'Initial 10% deposit cleared in Escrow.'
  }
];

const DEFAULT_DEALS = [
  {
    dealNumber: 'DL-2026-001',
    clientName: 'Aditi Sharma',
    clientPhone: '+91 98201 12345',
    agentName: 'Vikram Singhania',
    propertyOrUnitTitle: 'Skyline Elysium A-1002 (3BHK)',
    dealType: 'Sale',
    dealValue: 54125000,
    commissionPercentage: 2,
    grossCommission: 1082500,
    currency: 'INR',
    stage: 'Token Received',
    country: 'IN',
    expectedCloseDate: new Date(Date.now() + 15 * 86400000),
    offers: [
      { offeredBy: 'Buyer', amount: 52000000, terms: 'Immediate down payment 20%', date: new Date(), status: 'Countered' },
      { offeredBy: 'Developer', amount: 54125000, terms: 'Includes 2 car parks and club membership waiver', date: new Date(), status: 'Accepted' }
    ],
    notes: 'Allotment letter drafted; stamp duty payment link generated.'
  },
  {
    dealNumber: 'DL-2026-002',
    clientName: 'Mohammed Al-Zahrani',
    clientPhone: '+971 50 882 9101',
    agentName: 'Tariq Al-Mansoor',
    propertyOrUnitTitle: 'The Grand Canal T2-2401',
    dealType: 'Off-Plan Booking',
    dealValue: 4917500,
    commissionPercentage: 2,
    grossCommission: 98350,
    currency: 'AED',
    stage: 'Agreement Executed',
    country: 'AE',
    expectedCloseDate: new Date(Date.now() + 30 * 86400000),
    offers: [
      { offeredBy: 'Buyer', amount: 4917500, terms: 'Standard 40/60 post handover', date: new Date(), status: 'Accepted' }
    ],
    notes: 'DLD registration submitted on Oqood portal.'
  }
];

const DEFAULT_SITE_VISITS = [
  {
    clientName: 'Aditi Sharma',
    clientPhone: '+91 98201 12345',
    agentName: 'Vikram Singhania',
    projectNameOrProperty: 'Skyline Elysium Towers BKC',
    scheduledAt: new Date(Date.now() - 2 * 86400000),
    status: 'Completed',
    driverAssigned: 'Ramesh Patel (Innova Crysta MH-02-CB-1234)',
    cabPickupLocation: 'Oberoi Sky Heights, Worli',
    feedbackRating: 5,
    feedbackNotes: 'Loved the sample flat layout and clubhouse amenities. Requested customized floor payment schedule.',
    nextStep: 'Make Offer'
  },
  {
    clientName: 'Mohammed Al-Zahrani',
    clientPhone: '+971 50 882 9101',
    agentName: 'Tariq Al-Mansoor',
    projectNameOrProperty: 'The Grand Canal Waterfront Suite',
    scheduledAt: new Date(Date.now() + 1 * 86400000),
    status: 'Scheduled',
    driverAssigned: 'Karim Mansoor (Lexus ES300 DXB-H-8821)',
    cabPickupLocation: 'Armani Hotel, Burj Khalifa',
    nextStep: 'Send Cost Sheet'
  }
];

const DEFAULT_COMMISSIONS = [
  {
    dealNumber: 'DL-2026-002',
    clientName: 'Mohammed Al-Zahrani',
    propertyTitle: 'The Grand Canal T2-2401',
    dealValue: 4917500,
    grossCommission: 98350,
    agentName: 'Tariq Al-Mansoor',
    agentSharePercentage: 60,
    agentPayout: 59010,
    teamLeadOverride: 4917,
    brokerageRetention: 34423,
    tdsDeduction: 0,
    currency: 'AED',
    payoutStatus: 'Approved'
  },
  {
    dealNumber: 'DL-2026-001',
    clientName: 'Aditi Sharma',
    propertyTitle: 'Skyline Elysium A-1002',
    dealValue: 54125000,
    grossCommission: 1082500,
    agentName: 'Vikram Singhania',
    agentSharePercentage: 55,
    agentPayout: 595375,
    teamLeadOverride: 54125,
    brokerageRetention: 433000,
    tdsDeduction: 29768,
    currency: 'INR',
    payoutStatus: 'Pending Approval'
  }
];

const DEFAULT_LEASES = [
  {
    leaseNumber: 'LS-2026-081',
    propertyTitle: 'Marina Bayfront Signature Penthouse',
    tenantName: 'David Miller',
    tenantPhone: '+971 55 991 2288',
    tenantEmail: 'david.miller@fintechglobal.com',
    ownerName: 'Hamdan Al-Maktoum',
    monthlyRent: 35000,
    securityDeposit: 70000,
    leaseStartDate: new Date('2024-01-01'),
    leaseEndDate: new Date('2025-01-01'),
    currency: 'AED',
    status: 'Active',
    ejariOrRegistrationNumber: 'EJARI-2024-881290',
    rentPaymentFrequency: 'Quarterly',
    arrearsAmount: 0,
    nextRentDueDate: new Date(Date.now() + 25 * 86400000),
    workOrdersCount: 1
  },
  {
    leaseNumber: 'LS-2026-094',
    propertyTitle: 'Cyber Heights Grade-A Commercial Floor',
    tenantName: 'FinTech Innovations Pvt Ltd',
    tenantPhone: '+91 98100 88221',
    tenantEmail: 'admin@fintechinnovations.in',
    ownerName: 'Sunil Mittal',
    monthlyRent: 320000,
    securityDeposit: 1920000,
    leaseStartDate: new Date('2023-08-01'),
    leaseEndDate: new Date('2026-07-31'),
    currency: 'INR',
    status: 'Active',
    ejariOrRegistrationNumber: 'REG-GUR-2023-44102',
    rentPaymentFrequency: 'Monthly',
    arrearsAmount: 0,
    nextRentDueDate: new Date(Date.now() + 5 * 86400000),
    workOrdersCount: 2
  }
];

const DEFAULT_SOCIETIES = [
  {
    societyName: 'Shri Ganesh Co-op Housing Society Ltd',
    societyRegistrationNumber: 'BOM/HSG/2910/1982',
    location: '14th Road, Khar West',
    city: 'Mumbai',
    totalMembers: 48,
    consentedMembers: 44,
    consentPercentage: 91.6,
    plotAreaSqMtrs: 2200,
    existingBuiltUpSqFt: 28500,
    baseFSI: 2.0,
    sanctionableFSI: 3.2,
    totalSaleableComponentSqFt: 46500,
    minimumCarpetEntitlementPct: 35,
    hardshipAllowancePerSqFtMonth: 85,
    corpusFundPerMember: 2500000,
    status: 'DA Executed',
    members: [
      { flatNumber: '101', memberName: 'Suresh Patil', existingCarpetSqFt: 650, entitledCarpetSqFt: 877, hasConsented: true },
      { flatNumber: '102', memberName: 'Meena Deshmukh', existingCarpetSqFt: 720, entitledCarpetSqFt: 972, hasConsented: true },
      { flatNumber: '201', memberName: 'Anand Kulkarni', existingCarpetSqFt: 650, entitledCarpetSqFt: 877, hasConsented: true },
      { flatNumber: '202', memberName: 'Ravi Merchant', existingCarpetSqFt: 750, entitledCarpetSqFt: 1012, hasConsented: false }
    ]
  }
];

// ── SEEDING ENDPOINT ─────────────────────────────────────────────────────────

router.get('/seed-mock', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const reset = req.query.reset === 'true';

    if (reset) {
      await Promise.all([
        RealEstateLead.deleteMany({ tenantId }),
        RealEstateProperty.deleteMany({ tenantId }),
        RealEstateProject.deleteMany({ tenantId }),
        RealEstateUnit.deleteMany({ tenantId }),
        RealEstateDeal.deleteMany({ tenantId }),
        RealEstateSiteVisit.deleteMany({ tenantId }),
        RealEstateCommission.deleteMany({ tenantId }),
        RealEstateLease.deleteMany({ tenantId }),
        RealEstateSociety.deleteMany({ tenantId })
      ]);
    }

    await Promise.all([
      RealEstateProperty.insertMany(DEFAULT_PROPERTIES.map(p => ({ ...p, tenantId }))),
      RealEstateProject.insertMany(DEFAULT_PROJECTS.map(p => ({ ...p, tenantId }))),
      RealEstateUnit.insertMany(DEFAULT_UNITS.map(u => ({ ...u, tenantId }))),
      RealEstateLead.insertMany(DEFAULT_LEADS.map(l => ({ ...l, tenantId }))),
      RealEstateDeal.insertMany(DEFAULT_DEALS.map(d => ({ ...d, tenantId }))),
      RealEstateSiteVisit.insertMany(DEFAULT_SITE_VISITS.map(s => ({ ...s, tenantId }))),
      RealEstateCommission.insertMany(DEFAULT_COMMISSIONS.map(c => ({ ...c, tenantId }))),
      RealEstateLease.insertMany(DEFAULT_LEASES.map(l => ({ ...l, tenantId }))),
      RealEstateSociety.insertMany(DEFAULT_SOCIETIES.map(s => ({ ...s, tenantId })))
    ]);

    systemLogService.logInfo(
      'REAL_ESTATE',
      'REAL_ESTATE_MOCK_SEEDED',
      'Seeded comprehensive Dubai & India Real Estate demo data successfully.',
      {
        tenantId,
        vertical: 'real_estate',
        details: { reset }
      }
    );

    res.json({
      success: true,
      message: 'Real Estate OS demo environment loaded with realistic Dubai and India portfolios.'
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Auto-seed helper
const ensureSeeded = async (tenantId: string) => {
  const count = await RealEstateProperty.countDocuments({ tenantId: { $in: [tenantId, 'tharo-demo'] } });
  if (count === 0) {
    await Promise.all([
      RealEstateProperty.insertMany(DEFAULT_PROPERTIES.map(p => ({ ...p, tenantId }))),
      RealEstateProject.insertMany(DEFAULT_PROJECTS.map(p => ({ ...p, tenantId }))),
      RealEstateUnit.insertMany(DEFAULT_UNITS.map(u => ({ ...u, tenantId }))),
      RealEstateLead.insertMany(DEFAULT_LEADS.map(l => ({ ...l, tenantId }))),
      RealEstateDeal.insertMany(DEFAULT_DEALS.map(d => ({ ...d, tenantId }))),
      RealEstateSiteVisit.insertMany(DEFAULT_SITE_VISITS.map(s => ({ ...s, tenantId }))),
      RealEstateCommission.insertMany(DEFAULT_COMMISSIONS.map(c => ({ ...c, tenantId }))),
      RealEstateLease.insertMany(DEFAULT_LEASES.map(l => ({ ...l, tenantId }))),
      RealEstateSociety.insertMany(DEFAULT_SOCIETIES.map(s => ({ ...s, tenantId })))
    ]);
  }
};

// ── 1. DASHBOARD & KPIS ──────────────────────────────────────────────────────

router.get('/kpis', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await ensureSeeded(tenantId);

    const [leads, units, deals, visits] = await Promise.all([
      RealEstateLead.find({ tenantId: { $in: [tenantId, 'tharo-demo'] } }),
      RealEstateUnit.find({ tenantId: { $in: [tenantId, 'tharo-demo'] } }),
      RealEstateDeal.find({ tenantId: { $in: [tenantId, 'tharo-demo'] } }),
      RealEstateSiteVisit.find({ tenantId: { $in: [tenantId, 'tharo-demo'] } })
    ]);

    const activeLeadsCount = leads.filter(l => l.stage !== 'Lost' && l.stage !== 'Booked').length;
    const unitsAvailableCount = units.filter(u => u.status === 'Available').length;
    const unitsBookedCount = units.filter(u => u.status === 'Booked' || u.status === 'Sold').length;
    const totalPipelineValue = deals.reduce((acc, d) => acc + (d.dealValue || 0), 0);
    const grossCommissionEarned = deals.reduce((acc, d) => acc + (d.grossCommission || 0), 0);

    res.json({
      success: true,
      kpis: {
        activeLeadsCount,
        unitsAvailableCount,
        unitsBookedCount,
        totalPipelineValue,
        grossCommissionEarned,
        siteVisitsThisMonth: visits.length,
        salesVelocityUnitsPerMonth: 14.5
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 2. LEADS CRUD & PIPELINE ─────────────────────────────────────────────────

router.get('/leads', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await ensureSeeded(tenantId);

    const { search, stage, country } = req.query;
    const query: any = { tenantId: { $in: [tenantId, 'tharo-demo'] } };

    if (stage && stage !== 'all') query.stage = stage;
    if (country && country !== 'all') query.country = country;
    if (search) {
      query.$or = [
        { name: { $regex: String(search), $options: 'i' } },
        { phone: { $regex: String(search), $options: 'i' } },
        { email: { $regex: String(search), $options: 'i' } }
      ];
    }

    const leads = await RealEstateLead.find(query).sort({ updatedAt: -1 });
    res.json({ success: true, leads });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/leads', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const lead = new RealEstateLead({ ...req.body, tenantId });
    await lead.save();
    res.status(201).json({ success: true, lead });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/leads/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const lead = await RealEstateLead.findOneAndUpdate(
      { _id: req.params.id, tenantId: { $in: [tenantId, 'tharo-demo'] } },
      req.body,
      { new: true }
    );
    if (!lead) return res.status(404).json({ success: false, error: 'Lead not found' });
    res.json({ success: true, lead });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/leads/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await RealEstateLead.findOneAndDelete({ _id: req.params.id, tenantId: { $in: [tenantId, 'tharo-demo'] } });
    res.json({ success: true, message: 'Lead deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 3. PROPERTIES CRUD ───────────────────────────────────────────────────────

router.get('/properties', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await ensureSeeded(tenantId);

    const { search, country, propertyType, status } = req.query;
    const query: any = { tenantId: { $in: [tenantId, 'tharo-demo'] } };

    if (country && country !== 'all') query.country = country;
    if (propertyType && propertyType !== 'all') query.propertyType = propertyType;
    if (status && status !== 'all') query.status = status;
    if (search) {
      query.$or = [
        { title: { $regex: String(search), $options: 'i' } },
        { community: { $regex: String(search), $options: 'i' } },
        { city: { $regex: String(search), $options: 'i' } }
      ];
    }

    const properties = await RealEstateProperty.find(query).sort({ createdAt: -1 });
    res.json({ success: true, properties });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/properties', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const property = new RealEstateProperty({ ...req.body, tenantId });
    await property.save();
    res.status(201).json({ success: true, property });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/properties/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const property = await RealEstateProperty.findOneAndUpdate(
      { _id: req.params.id, tenantId: { $in: [tenantId, 'tharo-demo'] } },
      req.body,
      { new: true }
    );
    if (!property) return res.status(404).json({ success: false, error: 'Property not found' });
    res.json({ success: true, property });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/properties/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await RealEstateProperty.findOneAndDelete({ _id: req.params.id, tenantId: { $in: [tenantId, 'tharo-demo'] } });
    res.json({ success: true, message: 'Property removed' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 4. DEVELOPER PROJECTS CRUD & FEASIBILITY ─────────────────────────────────

router.get('/projects', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await ensureSeeded(tenantId);
    const projects = await RealEstateProject.find({ tenantId: { $in: [tenantId, 'tharo-demo'] } }).sort({ createdAt: -1 });
    res.json({ success: true, projects });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/projects', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const project = new RealEstateProject({ ...req.body, tenantId });
    await project.save();
    res.status(201).json({ success: true, project });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/projects/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const project = await RealEstateProject.findOneAndUpdate(
      { _id: req.params.id, tenantId: { $in: [tenantId, 'tharo-demo'] } },
      req.body,
      { new: true }
    );
    if (!project) return res.status(404).json({ success: false, error: 'Project not found' });
    res.json({ success: true, project });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/projects/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await RealEstateProject.findOneAndDelete({ _id: req.params.id, tenantId: { $in: [tenantId, 'tharo-demo'] } });
    res.json({ success: true, message: 'Project removed' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Feasibility calculation endpoint
router.post('/calculate-feasibility', (req: Request, res: Response) => {
  try {
    const { plotAreaSqMtrs, permissibleFSI, avgSellingRatePerSqFt, constructionCostPerSqFt, approvalCostPercent = 8 } = req.body;

    const plotAreaSqFt = plotAreaSqMtrs * 10.7639;
    const totalBuiltUpAreaSqFt = Math.round(plotAreaSqFt * permissibleFSI);
    const saleableAreaSqFt = Math.round(totalBuiltUpAreaSqFt * 1.25); // with 25% balcony/common loading

    const grossDevelopmentValue = saleableAreaSqFt * avgSellingRatePerSqFt;
    const baseConstructionCost = totalBuiltUpAreaSqFt * constructionCostPerSqFt;
    const approvalAndStatutoryCost = Math.round(baseConstructionCost * (approvalCostPercent / 100));
    const totalDevelopmentCost = baseConstructionCost + approvalAndStatutoryCost;
    const projectedProfit = grossDevelopmentValue - totalDevelopmentCost;
    const profitMarginPct = grossDevelopmentValue > 0 ? ((projectedProfit / grossDevelopmentValue) * 100).toFixed(1) : '0';

    res.json({
      success: true,
      calculation: {
        plotAreaSqFt: Math.round(plotAreaSqFt),
        totalBuiltUpAreaSqFt,
        saleableAreaSqFt,
        grossDevelopmentValue,
        baseConstructionCost,
        approvalAndStatutoryCost,
        totalDevelopmentCost,
        projectedProfit,
        profitMarginPct: Number(profitMarginPct)
      }
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 5. INVENTORY & COST SHEET ENGINE ─────────────────────────────────────────

// ── DYNAMIC MICRO-LISTING & PUBLIC AIRBNB-STYLE ROUTES ───────────────────────

router.get('/public/units/:unitIdOrSlug', async (req: Request, res: Response) => {
  try {
    const { unitIdOrSlug } = req.params;
    await ensureSeeded('tharo-demo');

    let unit = null;

    if (mongoose.Types.ObjectId.isValid(unitIdOrSlug)) {
      unit = await RealEstateUnit.findById(unitIdOrSlug);
    }

    if (!unit) {
      unit = await RealEstateUnit.findOne({
        $or: [
          { slug: unitIdOrSlug },
          { unitNumber: unitIdOrSlug }
        ]
      });
    }

    if (!unit) {
      return res.status(404).json({ success: false, error: 'Unit micro-listing not found or expired.' });
    }

    let project = await RealEstateProject.findOne({
      $or: [
        { projectCode: unit.projectId },
        { name: unit.projectName },
        { slug: unit.projectSlug }
      ]
    });

    if (!project) {
      project = await RealEstateProject.findOne();
    }

    const similarUnits = await RealEstateUnit.find({
      projectId: unit.projectId,
      _id: { $ne: unit._id }
    }).limit(4);

    res.json({
      success: true,
      unit,
      project,
      similarUnits
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/public/units/:unitIdOrSlug/inquire', async (req: Request, res: Response) => {
  try {
    const { unitIdOrSlug } = req.params;
    const { name, phone, email, type, preferredDate, preferredTime, message, agentPhone } = req.body;

    let unit = null;
    if (mongoose.Types.ObjectId.isValid(unitIdOrSlug)) {
      unit = await RealEstateUnit.findById(unitIdOrSlug);
    }
    if (!unit) {
      unit = await RealEstateUnit.findOne({
        $or: [{ slug: unitIdOrSlug }, { unitNumber: unitIdOrSlug }]
      });
    }

    const tenantId = unit?.tenantId || 'tharo-demo';

    let lead = await RealEstateLead.findOne({ tenantId, phone });
    if (!lead) {
      lead = new RealEstateLead({
        tenantId,
        name: name || 'Prospective Buyer',
        phone,
        email: email || '',
        country: unit?.currency === 'AED' ? 'AE' : 'IN',
        source: 'Dynamic Micro-Listing',
        stage: type === 'site_visit' ? 'Site Visit Scheduled' : 'Qualified',
        score: 88,
        budgetMin: unit ? unit.totalAgreementValue * 0.9 : 5000000,
        budgetMax: unit ? unit.totalAgreementValue * 1.1 : 7000000,
        currency: unit?.currency || 'INR',
        preferredType: unit?.unitType || 'Apartment',
        preferredLocations: [unit?.projectName || 'Prime Location'],
        assignedAgent: 'STF-RE-001',
        assignedAgentName: unit?.salesContact?.agentName || 'Vikram Singhania',
        slaStatus: 'healthy',
        pipoInsight: `Direct WhatsApp visitor explored Unit ${unit?.unitNumber || ''} at ${unit?.projectName || ''}. High intent engagement.`,
        notes: `Inquiry via public micro-listing for Unit ${unit?.unitNumber || ''}. ${message || ''}`
      });
      await lead.save();
    }

    if (type === 'site_visit') {
      const siteVisit = new RealEstateSiteVisit({
        tenantId,
        leadId: lead._id.toString(),
        leadName: lead.name,
        leadPhone: lead.phone,
        propertyTitle: `${unit?.projectName || 'Project'} · Unit ${unit?.unitNumber || ''}`,
        propertyCode: unit?.unitNumber || 'UNIT-VISIT',
        agentName: unit?.salesContact?.agentName || 'Vikram Singhania',
        agentPhone: unit?.salesContact?.agentPhone || '+91 98765 88001',
        visitDate: preferredDate ? new Date(preferredDate) : new Date(Date.now() + 86400000),
        timeSlot: preferredTime || '11:00 AM - 12:30 PM',
        cabRequested: true,
        pickupAddress: 'Customer residence',
        status: 'Scheduled',
        feedbackRating: 5
      });
      await siteVisit.save();
    }

    const targetAgentPhone = (agentPhone || unit?.salesContact?.agentPhone || '919876588001').replace(/\D/g, '');
    const waText = encodeURIComponent(
      `Hello ${unit?.salesContact?.agentName || 'Team'}, I am viewing Unit ${unit?.unitNumber || ''} at ${unit?.projectName || ''}. My name is ${name}. I would like to ${type === 'site_visit' ? `schedule a viewing on ${preferredDate || 'this weekend'}` : 'discuss pricing and availability'}.`
    );
    const waDeepLink = `https://wa.me/${targetAgentPhone}?text=${waText}`;

    res.json({
      success: true,
      message: 'Inquiry received successfully.',
      leadId: lead._id,
      whatsappUrl: waDeepLink
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.get('/units/:id/share-preview', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const unit = await RealEstateUnit.findOne({ _id: req.params.id, tenantId: { $in: [tenantId, 'tharo-demo'] } });
    if (!unit) return res.status(404).json({ success: false, error: 'Unit not found' });

    const project = await RealEstateProject.findOne({
      tenantId: { $in: [tenantId, 'tharo-demo'] },
      $or: [{ projectCode: unit.projectId }, { name: unit.projectName }]
    });

    const host = req.get('host') || 'localhost:3000';
    const protocol = req.protocol === 'https' || host.includes('tharo') ? 'https' : 'http';
    const projectSlug = project?.slug || (unit.projectName || 'project').toLowerCase().replace(/\s+/g, '-');

    const publicUrl = `${protocol}://${host}/p/${projectSlug}/${unit.unitNumber}`;

    const formattedPrice = unit.currency === 'AED'
      ? `AED ${(unit.totalAgreementValue / 1000000).toFixed(2)}M`
      : `₹ ${(unit.totalAgreementValue / 10000000).toFixed(2)} Cr`;

    const shareMessage = `🏛️ *${unit.projectName} · Unit ${unit.unitNumber}*
✨ *${unit.unitType}* | ${unit.carpetAreaSqFt.toLocaleString()} sq.ft Usable Carpet
📍 ${project?.location || 'Prime Location'}
💰 *${formattedPrice}* (All-Inclusive Verified Pricing)

🧭 *${unit.vastu?.isCompliant ? `${unit.vastu.complianceScore}% Vastu Compliant` : 'Premium Orientation'}* (${unit.facing})
🚆 *${project?.proximityMatrix?.[0]?.name || 'Transit Hub'} · ${project?.proximityMatrix?.[0]?.distance || 'Walking distance'}*

Tap below to view the interactive Airbnb-style 3D gallery, verified floor plans, and distance matrix:
👉 ${publicUrl}`;

    res.json({
      success: true,
      publicUrl,
      shareMessage,
      whatsappShareUrl: `https://api.whatsapp.com/send?text=${encodeURIComponent(shareMessage)}`
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/inventory/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const unit = await RealEstateUnit.findOneAndUpdate(
      { _id: req.params.id, tenantId: { $in: [tenantId, 'tharo-demo'] } },
      { $set: req.body },
      { new: true }
    );
    if (!unit) return res.status(404).json({ success: false, error: 'Unit not found' });
    res.json({ success: true, unit });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.get('/inventory', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await ensureSeeded(tenantId);

    const { projectId, tower, status } = req.query;
    const query: any = { tenantId: { $in: [tenantId, 'tharo-demo'] } };

    if (projectId && projectId !== 'all') query.projectId = projectId;
    if (tower && tower !== 'all') query.tower = tower;
    if (status && status !== 'all') query.status = status;

    const units = await RealEstateUnit.find(query).sort({ floor: -1, unitNumber: 1 });
    res.json({ success: true, units });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/inventory', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const unit = new RealEstateUnit({ ...req.body, tenantId });
    await unit.save();
    res.status(201).json({ success: true, unit });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/inventory/:id/status', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { status, buyerName, agentName, holdDurationMinutes = 60 } = req.body;

    const unit = await RealEstateUnit.findOne({ _id: req.params.id, tenantId: { $in: [tenantId, 'tharo-demo'] } });
    if (!unit) return res.status(404).json({ success: false, error: 'Unit not found' });

    if (unit.status === 'Sold' && status !== 'Available') {
      return res.status(400).json({ success: false, error: 'Cannot modify a sold unit without super-admin unbinding.' });
    }

    unit.status = status;
    if (status === 'Held') {
      unit.heldByBuyerName = buyerName;
      unit.heldByAgentName = agentName;
      unit.holdExpiresAt = new Date(Date.now() + holdDurationMinutes * 60000);
    } else if (status === 'Reserved' || status === 'Booked' || status === 'Sold') {
      unit.heldByBuyerName = buyerName;
      unit.heldByAgentName = agentName;
      unit.holdExpiresAt = undefined;
    } else {
      unit.heldByBuyerName = undefined;
      unit.heldByAgentName = undefined;
      unit.holdExpiresAt = undefined;
    }

    await unit.save();
    res.json({ success: true, unit });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// Dynamic Cost Sheet calculation
router.post('/calculate-cost-sheet', (req: Request, res: Response) => {
  try {
    const {
      carpetAreaSqFt,
      baseRatePerSqFt,
      floor = 1,
      floorRisePerSqFt = 0,
      plcCharge = 0,
      carParkingCost = 0,
      country = 'IN',
      projectName = 'Project',
      tower = 'Tower A',
      unitNumber = '101'
    } = req.body;

    const basePrice = carpetAreaSqFt * baseRatePerSqFt;
    const floorRise = carpetAreaSqFt * (floor * floorRisePerSqFt);
    const netAgreementValue = basePrice + floorRise + plcCharge + carParkingCost;

    let statutoryCharges = [];
    let otherCharges = [];

    if (country === 'AE') {
      // Dubai DLD 4% + Oqood registration
      const dldFee = Math.round(netAgreementValue * 0.04);
      statutoryCharges.push({ label: 'DLD (Dubai Land Dept) 4%', percentage: 4, amount: dldFee });
      statutoryCharges.push({ label: 'Oqood Admin / Registration Fee', percentage: 0, amount: 4200 });
      otherCharges.push({ label: 'Title Deed Issuance Fee', amount: 580 });
    } else {
      // India: Stamp Duty (6%), GST (5%), Registration (1% max 30k)
      const stampDuty = Math.round(netAgreementValue * 0.06);
      const gst = Math.round(netAgreementValue * 0.05);
      const registration = Math.min(30000, Math.round(netAgreementValue * 0.01));
      statutoryCharges.push({ label: 'Stamp Duty (6%)', percentage: 6, amount: stampDuty });
      statutoryCharges.push({ label: 'GST on Under-Construction (5%)', percentage: 5, amount: gst });
      statutoryCharges.push({ label: 'Registration Charges', percentage: 1, amount: registration });
      otherCharges.push({ label: 'Society Formation & Water Infrastructure', amount: 150000 });
      otherCharges.push({ label: 'Advance 24-Month Maintenance Corpus', amount: Math.round(carpetAreaSqFt * 72) });
    }

    const statutoryTotal = statutoryCharges.reduce((acc, c) => acc + c.amount, 0);
    const otherTotal = otherCharges.reduce((acc, c) => acc + c.amount, 0);
    const grandTotal = netAgreementValue + statutoryTotal + otherTotal;

    res.json({
      success: true,
      costSheet: {
        unitNumber,
        projectName,
        tower,
        carpetAreaSqFt,
        basePrice,
        floorRise,
        plcCharge,
        carParkingCost,
        netAgreementValue,
        statutoryCharges,
        otherCharges,
        grandTotal,
        currency: country === 'AE' ? 'AED' : 'INR'
      }
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 6. DEALS & NEGOTIATION CRUD ──────────────────────────────────────────────

router.get('/deals', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await ensureSeeded(tenantId);
    const deals = await RealEstateDeal.find({ tenantId: { $in: [tenantId, 'tharo-demo'] } }).sort({ createdAt: -1 });
    res.json({ success: true, deals });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/deals', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const deal = new RealEstateDeal({ ...req.body, tenantId });
    await deal.save();
    res.status(201).json({ success: true, deal });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.post('/deals/:id/offer', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { offeredBy, amount, terms } = req.body;

    const deal = await RealEstateDeal.findOne({ _id: req.params.id, tenantId: { $in: [tenantId, 'tharo-demo'] } });
    if (!deal) return res.status(404).json({ success: false, error: 'Deal not found' });

    deal.offers.push({
      offeredBy,
      amount,
      terms,
      date: new Date(),
      status: 'Pending'
    });
    deal.stage = 'Negotiation';
    await deal.save();

    res.json({ success: true, deal });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 7. SITE VISITS CRUD ──────────────────────────────────────────────────────

router.get('/site-visits', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await ensureSeeded(tenantId);
    const visits = await RealEstateSiteVisit.find({ tenantId: { $in: [tenantId, 'tharo-demo'] } }).sort({ scheduledAt: -1 });
    res.json({ success: true, visits });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/site-visits', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const visit = new RealEstateSiteVisit({ ...req.body, tenantId });
    await visit.save();
    res.status(201).json({ success: true, visit });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/site-visits/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const visit = await RealEstateSiteVisit.findOneAndUpdate(
      { _id: req.params.id, tenantId: { $in: [tenantId, 'tharo-demo'] } },
      req.body,
      { new: true }
    );
    if (!visit) return res.status(404).json({ success: false, error: 'Site visit not found' });
    res.json({ success: true, visit });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 8. COMMISSIONS CRUD & CALCULATIONS ───────────────────────────────────────

router.get('/commissions', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await ensureSeeded(tenantId);
    const commissions = await RealEstateCommission.find({ tenantId: { $in: [tenantId, 'tharo-demo'] } }).sort({ createdAt: -1 });
    res.json({ success: true, commissions });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/calculate-commission', (req: Request, res: Response) => {
  try {
    const { dealValue, grossCommissionPct = 2, agentSharePct = 50, teamLeadOverridePct = 5, tdsPct = 5 } = req.body;

    const grossCommission = Math.round(dealValue * (grossCommissionPct / 100));
    const agentPayoutBeforeTax = Math.round(grossCommission * (agentSharePct / 100));
    const tdsDeduction = Math.round(agentPayoutBeforeTax * (tdsPct / 100));
    const agentNetPayout = agentPayoutBeforeTax - tdsDeduction;
    const teamLeadOverride = Math.round(grossCommission * (teamLeadOverridePct / 100));
    const brokerageRetention = grossCommission - agentPayoutBeforeTax - teamLeadOverride;

    res.json({
      success: true,
      split: {
        dealValue,
        grossCommission,
        agentPayoutBeforeTax,
        tdsDeduction,
        agentNetPayout,
        teamLeadOverride,
        brokerageRetention
      }
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/commissions/:id/status', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { payoutStatus } = req.body;

    const comm = await RealEstateCommission.findOne({ _id: req.params.id, tenantId: { $in: [tenantId, 'tharo-demo'] } });
    if (!comm) return res.status(404).json({ success: false, error: 'Commission record not found' });

    comm.payoutStatus = payoutStatus;
    if (payoutStatus === 'Disbursed') {
      comm.disbursedAt = new Date();
    }
    await comm.save();

    res.json({ success: true, commission: comm });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 9. PROPERTY MANAGEMENT & LEASES ──────────────────────────────────────────

router.get('/leases', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await ensureSeeded(tenantId);
    const leases = await RealEstateLease.find({ tenantId: { $in: [tenantId, 'tharo-demo'] } }).sort({ createdAt: -1 });
    res.json({ success: true, leases });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/leases', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const lease = new RealEstateLease({ ...req.body, tenantId });
    await lease.save();
    res.status(201).json({ success: true, lease });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 10. REDEVELOPMENT & SOCIETIES ────────────────────────────────────────────

router.get('/societies', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await ensureSeeded(tenantId);
    const societies = await RealEstateSociety.find({ tenantId: { $in: [tenantId, 'tharo-demo'] } }).sort({ createdAt: -1 });
    res.json({ success: true, societies });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/societies', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const society = new RealEstateSociety({ ...req.body, tenantId });
    await society.save();
    res.status(201).json({ success: true, society });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

export default router;
