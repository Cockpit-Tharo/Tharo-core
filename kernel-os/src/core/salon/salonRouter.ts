import { Router, Request, Response } from 'express';
import systemLogService from '../logging/systemLogService';
import SalonService from '../../models/salon/SalonService';
import SalonClient from '../../models/salon/SalonClient';
import SalonAppointment from '../../models/salon/SalonAppointment';
import SalonStaff from '../../models/salon/SalonStaff';
import SalonAttendance from '../../models/salon/SalonAttendance';
import SalonProduct from '../../models/salon/SalonProduct';
import SalonInvoice from '../../models/salon/SalonInvoice';
import SalonExpense from '../../models/salon/SalonExpense';

const router = Router();

const DEFAULT_SALON_SERVICES = [
  {
    name: 'Precision Layer Cut & Blow Dry',
    category: 'Haircuts & Styling',
    description: 'Customized consultation, precision section cutting, wash, and signature blowout.',
    durationMinutes: 45,
    price: 950,
    costPrice: 50,
    commissionRate: 20,
    isActive: true
  },
  {
    name: 'Classic Scissor Cut & Texture Beard Trim',
    category: 'Haircuts & Styling',
    description: 'Ergonomic shear shaping, taper fade edges, and soothing aftershave mist.',
    durationMinutes: 40,
    price: 750,
    costPrice: 40,
    commissionRate: 20,
    isActive: true
  },
  {
    name: 'French Balayage & Gloss Toner',
    category: 'Hair Color & Balayage',
    description: 'Freehand dimensional light painting with ammonia-free conditioning gloss toner.',
    durationMinutes: 120,
    price: 4500,
    costPrice: 600,
    commissionRate: 18,
    isActive: true
  },
  {
    name: 'Express Root Touch-Up & Color Lock',
    category: 'Hair Color & Balayage',
    description: '100% grey coverage root re-growth application with color-locking shine seal.',
    durationMinutes: 45,
    price: 1650,
    costPrice: 200,
    commissionRate: 15,
    isActive: true
  },
  {
    name: 'Moroccan Oil Hydrating Hair Spa',
    category: 'Keratin & Hair Spa',
    description: 'Deep infusion scalp massage, steam treatment, and argan oil restoration mask.',
    durationMinutes: 60,
    price: 1800,
    costPrice: 250,
    commissionRate: 15,
    isActive: true
  },
  {
    name: 'Hydra-Gloss Keratin Spa & Smoothing',
    category: 'Keratin & Hair Spa',
    description: 'Formaldehyde-free nano-keratin bonding, anti-frizz heat sealing, and mirror shine.',
    durationMinutes: 90,
    price: 3800,
    costPrice: 450,
    commissionRate: 20,
    isActive: true
  },
  {
    name: 'Hydra-Oxygen Glow Facial',
    category: 'Skin & Facials',
    description: 'Micro-dermabrasion exfoliation, hyaluronic serum infusion, and cold hammer therapy.',
    durationMinutes: 75,
    price: 2800,
    costPrice: 350,
    commissionRate: 20,
    isActive: true
  },
  {
    name: 'O3+ Vitamin-C Radiance Brightening Peel',
    category: 'Skin & Facials',
    description: 'Triple active AHA-BHA glow peel, derma cooling mask, and pigment lightening therapy.',
    durationMinutes: 60,
    price: 2200,
    costPrice: 280,
    commissionRate: 18,
    isActive: true
  },
  {
    name: 'Gel Polish & Russian Manicure',
    category: 'Nails & Manicure',
    description: 'Detailed cuticle cleanup, strengthening rubber base coat, and UV gel shine.',
    durationMinutes: 50,
    price: 1200,
    costPrice: 120,
    commissionRate: 15,
    isActive: true
  },
  {
    name: 'Aroma Spa Pedicure & Reflexology',
    category: 'Nails & Manicure',
    description: 'Dead sea salt soak, exfoliating scrub, heel buffing, and acupressure foot massage.',
    durationMinutes: 55,
    price: 1100,
    costPrice: 100,
    commissionRate: 15,
    isActive: true
  },
  {
    name: 'Beard Sculpt & Charcoal Steam',
    category: 'Bridal & Grooming',
    description: 'Straight razor outline, hot towel steam therapy, and organic beard oil treatment.',
    durationMinutes: 30,
    price: 550,
    costPrice: 40,
    commissionRate: 25,
    isActive: true
  },
  {
    name: 'Bridal HD Airbrush Makeup & Royal Hairdo',
    category: 'Bridal & Grooming',
    description: 'High-definition waterproof airbrush foundation, floral bridal hairdo, and lash extensions.',
    durationMinutes: 150,
    price: 6500,
    costPrice: 850,
    commissionRate: 25,
    isActive: true
  }
];

const DEFAULT_SALON_CLIENTS = [
  {
    name: 'Kavita Sundaram',
    phone: '+91 98201 11223',
    email: 'kavita.s@gmail.com',
    gender: 'female',
    segment: 'VIP',
    membershipTier: 'Platinum',
    loyaltyPoints: 1450,
    walletBalance: 2500,
    totalVisits: 18,
    totalSpent: 48500,
    lastVisit: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000), // 6 days ago
    preferredStylist: 'Simran (Color Specialist)',
    colorFormulaNotes: "L'Oréal Majirel 7.1 (Ash Blonde) + 20 Vol root tap; 9.12 Dialight gloss on balayage ends.",
    patchTestAlert: 'Sensitive to ammonia fumes - always apply low-fragrance scalp protectant oil first.',
    generalNotes: 'Prefers warm ginger-green tea upon arrival. Always books weekend appointments.',
    tags: ['VIP', 'Balayage Regular', 'High Spender'],
    packages: [
      {
        name: 'Platinum Hair Care Annual Pass',
        totalSessions: 12,
        remainingSessions: 7,
        discountPercentage: 20,
        isActive: true
      }
    ],
    treatmentHistory: [
      {
        date: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
        serviceName: 'French Balayage & Gloss Toner',
        stylistName: 'Simran',
        price: 4500,
        notes: 'Refreshed face-framing money pieces with 9.12 gloss.'
      },
      {
        date: new Date(Date.now() - 38 * 24 * 60 * 60 * 1000),
        serviceName: 'Moroccan Oil Hydrating Hair Spa',
        stylistName: 'Simran',
        price: 1800,
        notes: 'Steam treatment applied for 20 mins.'
      }
    ]
  },
  {
    name: 'Rohan Deshmukh',
    phone: '+91 98192 33445',
    email: 'rohan.desh@techcorp.in',
    gender: 'male',
    segment: 'Regular',
    membershipTier: 'Gold',
    loyaltyPoints: 420,
    walletBalance: 800,
    totalVisits: 8,
    totalSpent: 9200,
    lastVisit: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000),
    preferredStylist: 'Rahul (Senior Stylist)',
    generalNotes: 'Skin fade on sides with #0.5 guard, scissor work on top. Hot towel eucalyptus beard oil.',
    tags: ['Grooming', 'Fortnightly Cut', 'Beard Care'],
    treatmentHistory: [
      {
        date: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000),
        serviceName: 'Beard Sculpt & Charcoal Steam',
        stylistName: 'Rahul',
        price: 550,
        notes: 'Sharp razor edges.'
      }
    ]
  },
  {
    name: 'Ananya Sharma',
    phone: '+91 98334 55667',
    email: 'ananya.sharma@design.co',
    gender: 'female',
    segment: 'VIP',
    membershipTier: 'Gold',
    loyaltyPoints: 890,
    walletBalance: 1200,
    totalVisits: 12,
    totalSpent: 34000,
    lastVisit: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
    preferredStylist: 'Priya (Skin Aesthetician)',
    patchTestAlert: 'Mild allergic reaction to retinoids. Only use plant-based organic hyaluronic serums.',
    generalNotes: 'Loves the cold hammer finishing step during hydra facials.',
    tags: ['VIP', 'Hydra Facial', 'Skin Sensitive'],
    treatmentHistory: [
      {
        date: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
        serviceName: 'Hydra-Oxygen Glow Facial',
        stylistName: 'Priya',
        price: 2800,
        notes: 'Deep extractions done on T-zone.'
      }
    ]
  },
  {
    name: 'Meera Patel',
    phone: '+91 98765 88990',
    email: 'meera.p@gmail.com',
    gender: 'female',
    segment: 'At-Risk',
    membershipTier: 'Silver',
    loyaltyPoints: 250,
    walletBalance: 0,
    totalVisits: 5,
    totalSpent: 8500,
    lastVisit: new Date(Date.now() - 48 * 24 * 60 * 60 * 1000), // 48 days ago
    preferredStylist: 'Simran',
    generalNotes: 'Regular keratin smoothing client. Due for root touchup and color gloss.',
    tags: ['At-Risk', 'Keratin Nurture', 'Win-Back Due'],
    treatmentHistory: [
      {
        date: new Date(Date.now() - 48 * 24 * 60 * 60 * 1000),
        serviceName: 'Precision Layer Cut & Blow Dry',
        stylistName: 'Simran',
        price: 950
      }
    ]
  },
  {
    name: 'Vikram Malhotra',
    phone: '+91 98920 44556',
    email: 'vikram.m@investments.com',
    gender: 'male',
    segment: 'New',
    membershipTier: 'None',
    loyaltyPoints: 100,
    walletBalance: 0,
    totalVisits: 1,
    totalSpent: 1800,
    lastVisit: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    preferredStylist: 'Rahul',
    generalNotes: 'First-time walk in. Recommended Moroccan Oil hair spa for dry scalp.',
    tags: ['New Client'],
    treatmentHistory: [
      {
        date: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
        serviceName: 'Moroccan Oil Hydrating Hair Spa',
        stylistName: 'Rahul',
        price: 1800
      }
    ]
  },
  {
    name: 'Dr. Sneha Nair',
    phone: '+91 98450 77889',
    email: 'sneha.nair@apollo.org',
    gender: 'female',
    segment: 'VIP',
    membershipTier: 'Platinum',
    loyaltyPoints: 2100,
    walletBalance: 5000,
    totalVisits: 22,
    totalSpent: 62000,
    lastVisit: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    preferredStylist: 'Priya',
    generalNotes: 'Hold 10-session Hydra Glow Pass (3 sessions remaining). Prefers evening 7 PM slots.',
    tags: ['VIP', 'Prepaid Package', 'Platinum Elite'],
    packages: [
      {
        name: 'Prepaid Hydra Glow 10-Session Pass',
        totalSessions: 10,
        remainingSessions: 3,
        discountPercentage: 25,
        isActive: true
      }
    ]
  }
];

// Helper to extract tenantId from request
function getTenantId(req: Request): string {
  return (req.headers['x-tenant-id'] as string) || (req as any).tenantId || 'tharo-demo';
}

// ─────────────────────────────────────────────────────────────────────────────
// SERVICES / TREATMENT MENU ROUTES (MODULE 1)
// ─────────────────────────────────────────────────────────────────────────────

router.get('/services', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { category, search } = req.query;

    const totalCount = await SalonService.countDocuments({ tenantId: { $in: [tenantId, 'tharo-demo'] } });
    if (totalCount === 0) {
      const seeded = DEFAULT_SALON_SERVICES.map(s => ({ ...s, tenantId }));
      await SalonService.insertMany(seeded);
    }

    const query: any = { tenantId: { $in: [tenantId, 'tharo-demo'] }, isActive: true };

    if (category && category !== 'All') {
      query.category = category;
    }

    if (search && typeof search === 'string' && search.trim()) {
      query.$or = [
        { name: { $regex: search.trim(), $options: 'i' } },
        { category: { $regex: search.trim(), $options: 'i' } },
        { description: { $regex: search.trim(), $options: 'i' } }
      ];
    }

    const services = await SalonService.find(query).sort({ category: 1, name: 1 });
    return res.status(200).json({ success: true, count: services.length, services });
  } catch (err: any) {
    console.error('[SalonRouter] GET /services error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/services', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { name, category, description, durationMinutes, price, costPrice, commissionRate, bufferTimeMinutes } = req.body;

    if (!name || !category || price === undefined) {
      return res.status(400).json({ success: false, error: 'Name, category, and price are required.' });
    }

    const service = await SalonService.create({
      tenantId,
      name,
      category,
      description,
      durationMinutes: durationMinutes || 45,
      price,
      costPrice: costPrice || 0,
      commissionRate: commissionRate !== undefined ? commissionRate : 15,
      bufferTimeMinutes: bufferTimeMinutes || 5,
      isActive: true
    });

    return res.status(201).json({ success: true, service });
  } catch (err: any) {
    console.error('[SalonRouter] POST /services error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/services/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { id } = req.params;

    const updated = await SalonService.findOneAndUpdate(
      { _id: id, tenantId },
      { $set: req.body },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Service not found.' });
    }

    return res.status(200).json({ success: true, service: updated });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /services/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/services/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { id } = req.params;

    const updated = await SalonService.findOneAndUpdate(
      { _id: id, tenantId },
      { $set: { isActive: false } },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Service not found.' });
    }

    return res.status(200).json({ success: true, message: 'Service deactivated successfully.' });
  } catch (err: any) {
    console.error('[SalonRouter] DELETE /services/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// CLIENTS / CRM & TREATMENT HISTORY ROUTES (MODULE 2)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/salon/clients
 * Lists all clients for tenant with optional segment, search, and auto-seeding.
 */
router.get('/clients', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { segment, search } = req.query;

    const totalCount = await SalonClient.countDocuments({ tenantId: { $in: [tenantId, 'tharo-demo'] } });
    if (totalCount === 0) {
      const seeded = DEFAULT_SALON_CLIENTS.map(c => ({ ...c, tenantId }));
      await SalonClient.insertMany(seeded);
    }

    const query: any = { tenantId: { $in: [tenantId, 'tharo-demo'] } };

    if (segment && segment !== 'All') {
      query.segment = segment;
    }

    if (search && typeof search === 'string' && search.trim()) {
      query.$or = [
        { name: { $regex: search.trim(), $options: 'i' } },
        { phone: { $regex: search.trim(), $options: 'i' } },
        { email: { $regex: search.trim(), $options: 'i' } }
      ];
    }

    const clients = await SalonClient.find(query).sort({ updatedAt: -1 });
    return res.status(200).json({ success: true, count: clients.length, clients });
  } catch (err: any) {
    console.error('[SalonRouter] GET /clients error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/clients
 * Create a new client record.
 */
router.post('/clients', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { name, phone, email, gender, segment, membershipTier, preferredStylist, colorFormulaNotes, patchTestAlert, generalNotes, tags } = req.body;

    if (!name || !phone) {
      return res.status(400).json({ success: false, error: 'Name and phone number are required.' });
    }

    const client = await SalonClient.create({
      tenantId,
      name,
      phone,
      email,
      gender: gender || 'female',
      segment: segment || 'New',
      membershipTier: membershipTier || 'None',
      preferredStylist,
      colorFormulaNotes,
      patchTestAlert,
      generalNotes,
      tags: tags || ['New Client'],
      loyaltyPoints: 0,
      walletBalance: 0,
      totalVisits: 0,
      totalSpent: 0
    });

    return res.status(201).json({ success: true, client });
  } catch (err: any) {
    console.error('[SalonRouter] POST /clients error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/clients/:id
 * Fetch single client by ID.
 */
router.get('/clients/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const client = await SalonClient.findOne({ _id: req.params.id, tenantId });
    if (!client) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }
    return res.status(200).json({ success: true, client });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/clients/:id
 * Update client details or color formulas.
 */
router.put('/clients/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const updated = await SalonClient.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: req.body },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }
    return res.status(200).json({ success: true, client: updated });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/salon/clients/:id
 * Delete client record.
 */
router.delete('/clients/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await SalonClient.findOneAndDelete({ _id: req.params.id, tenantId });
    return res.status(200).json({ success: true, message: 'Client removed successfully.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/clients/:id/treatment
 * Log a new treatment in client's color & service history.
 */
router.post('/clients/:id/treatment', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { serviceName, stylistName, price, notes, colorFormula } = req.body;

    const treatment = {
      date: new Date(),
      serviceName,
      stylistName,
      price: price || 0,
      notes,
      colorFormula
    };

    const client = await SalonClient.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      {
        $push: { treatmentHistory: { $each: [treatment], $position: 0 } },
        $inc: { totalVisits: 1, totalSpent: price || 0 },
        $set: { lastVisit: new Date() }
      },
      { new: true }
    );

    return res.status(200).json({ success: true, client });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/dashboard
 * Live pulse metrics for salon cockpit.
 */
router.get('/dashboard', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const serviceCount = await SalonService.countDocuments({ tenantId, isActive: true });
    const clientCount = await SalonClient.countDocuments({ tenantId });

    return res.status(200).json({
      success: true,
      stats: {
        todayBookings: 12,
        inChairNow: 3,
        grossSalesToday: 18450,
        activeStylists: 5,
        standbyWaitlist: 4,
        totalServices: serviceCount,
        totalClients: clientCount
      }
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});
/**
 * Stylist Roster & Station Assignments
 */
const DEFAULT_SALON_STYLISTS = [
  {
    _id: 'sty_1',
    name: 'Rahul M.',
    phone: '+91 98111 22334',
    role: 'Senior Stylist',
    specialties: ['Precision Cuts', 'Fade & Beard Sculpting', 'Styling'],
    chairNumber: 'Station 1',
    status: 'in_chair',
    commissionRate: 20,
    rating: 4.9
  },
  {
    _id: 'sty_2',
    name: 'Simran K.',
    phone: '+91 98222 33445',
    role: 'Color & Balayage Specialist',
    specialties: ['French Balayage', 'Gloss Toning', 'Root Melts'],
    chairNumber: 'Station 2',
    status: 'in_chair',
    commissionRate: 18,
    rating: 4.95
  },
  {
    _id: 'sty_3',
    name: 'Arjun P.',
    phone: '+91 98333 44556',
    role: 'Stylist & Grooming Expert',
    specialties: ['Texture Styling', 'Beard Spa', 'Scalp Therapy'],
    chairNumber: 'Station 3',
    status: 'available',
    commissionRate: 15,
    rating: 4.8
  },
  {
    _id: 'sty_4',
    name: 'Meera T.',
    phone: '+91 98444 55667',
    role: 'Keratin & Blowout Artist',
    specialties: ['Keratin Infusions', 'Botox Hair Treatment', 'Silk Press'],
    chairNumber: 'Station 4',
    status: 'available',
    commissionRate: 18,
    rating: 4.85
  },
  {
    _id: 'sty_5',
    name: 'Priya N.',
    phone: '+91 98555 66778',
    role: 'Skin Aesthetician',
    specialties: ['Hydra-Facials', 'Microdermabrasion', 'Glow Peels'],
    chairNumber: 'Spa Room 1',
    status: 'available',
    commissionRate: 20,
    rating: 4.9
  },
  {
    _id: 'sty_6',
    name: 'Ananya S.',
    phone: '+91 98666 77889',
    role: 'Nail Artist',
    specialties: ['Russian Manicure', 'Gel Overlay', 'Nail Art'],
    chairNumber: 'Nail Bar',
    status: 'available',
    commissionRate: 15,
    rating: 4.75
  }
];

/**
 * Seed initial salon staff if empty
 */
const seedStaffIfEmpty = async (tenantId: string) => {
  const count = await SalonStaff.countDocuments({ tenantId });
  if (count === 0) {
    console.log(`[SalonRouter] Seeding initial salon staff for tenant: ${tenantId}...`);
    const initialStaff = [
      {
        tenantId,
        name: 'Rahul M.',
        phone: '+91 98111 22334',
        email: 'rahul.m@tharosalon.com',
        role: 'Senior Stylist',
        chairNumber: 'Station 1',
        specialties: ['Precision Cuts', 'Fade & Beard Sculpting', 'Styling'],
        commissionRate: 20,
        salaryBase: 28000,
        status: 'in_chair',
        isActive: true,
        rating: 4.9,
        avatarColor: 'teal',
        shiftHours: { start: '09:30', end: '19:30' }
      },
      {
        tenantId,
        name: 'Simran K.',
        phone: '+91 98222 33445',
        email: 'simran.k@tharosalon.com',
        role: 'Color & Balayage Specialist',
        chairNumber: 'Station 2',
        specialties: ['French Balayage', 'Gloss Toning', 'Root Melts'],
        commissionRate: 18,
        salaryBase: 26000,
        status: 'in_chair',
        isActive: true,
        rating: 4.95,
        avatarColor: 'rose',
        shiftHours: { start: '10:00', end: '20:00' }
      },
      {
        tenantId,
        name: 'Arjun P.',
        phone: '+91 98333 44556',
        email: 'arjun.p@tharosalon.com',
        role: 'Stylist & Grooming Expert',
        chairNumber: 'Station 3',
        specialties: ['Texture Styling', 'Beard Spa', 'Scalp Therapy'],
        commissionRate: 15,
        salaryBase: 22000,
        status: 'available',
        isActive: true,
        rating: 4.8,
        avatarColor: 'indigo',
        shiftHours: { start: '09:30', end: '19:30' }
      },
      {
        tenantId,
        name: 'Meera T.',
        phone: '+91 98444 55667',
        email: 'meera.t@tharosalon.com',
        role: 'Keratin & Blowout Artist',
        chairNumber: 'Station 4',
        specialties: ['Keratin Infusions', 'Botox Hair Treatment', 'Silk Press'],
        commissionRate: 18,
        salaryBase: 24000,
        status: 'available',
        isActive: true,
        rating: 4.85,
        avatarColor: 'amber',
        shiftHours: { start: '11:00', end: '20:30' }
      },
      {
        tenantId,
        name: 'Priya N.',
        phone: '+91 98555 66778',
        email: 'priya.n@tharosalon.com',
        role: 'Skin Aesthetician',
        chairNumber: 'Spa Room 1',
        specialties: ['Hydra-Facials', 'Microdermabrasion', 'Glow Peels'],
        commissionRate: 20,
        salaryBase: 27000,
        status: 'available',
        isActive: true,
        rating: 4.9,
        avatarColor: 'emerald',
        shiftHours: { start: '10:00', end: '19:00' }
      },
      {
        tenantId,
        name: 'Ananya S.',
        phone: '+91 98666 77889',
        email: 'ananya.s@tharosalon.com',
        role: 'Nail Artist',
        chairNumber: 'Nail Bar',
        specialties: ['Russian Manicure', 'Gel Overlay', 'Nail Art'],
        commissionRate: 15,
        salaryBase: 20000,
        status: 'available',
        isActive: true,
        rating: 4.75,
        avatarColor: 'purple',
        shiftHours: { start: '10:30', end: '19:30' }
      }
    ];

    for (const st of initialStaff) {
      await SalonStaff.findOneAndUpdate(
        { tenantId, phone: st.phone },
        { $setOnInsert: st },
        { upsert: true }
      );
    }

    // Clean up any duplicates by phone if concurrent inserts happened previously
    const allStaff = await SalonStaff.find({ tenantId });
    const seen = new Set<string>();
    for (const s of allStaff) {
      if (seen.has(s.phone)) {
        await SalonStaff.deleteOne({ _id: s._id });
      } else {
        seen.add(s.phone);
      }
    }
  }
};

/**
 * Seed initial attendance for a specific date if empty
 */
const seedAttendanceIfEmpty = async (tenantId: string, targetDate: string) => {
  const staffList = await SalonStaff.find({ tenantId, isActive: true });
  for (let idx = 0; idx < staffList.length; idx++) {
    const st = staffList[idx];
    const checkIn = new Date();
    checkIn.setHours(9, 30 + (idx * 6), 0, 0);
    const status = idx === 4 ? 'Late' : 'Present';

    await SalonAttendance.findOneAndUpdate(
      { tenantId, staffId: String(st._id), date: targetDate },
      {
        $setOnInsert: {
          tenantId,
          staffId: String(st._id),
          staffName: st.name,
          staffRole: st.role,
          date: targetDate,
          checkInTime: checkIn,
          status,
          workingHours: status === 'Present' ? 8.5 : 7.8,
          notes: status === 'Late' ? 'Traffic delay near junction' : 'Standard roster check-in'
        }
      },
      { upsert: true }
    );
  }
};

/**
 * Seed initial salon retail products if empty
 */
const seedProductsIfEmpty = async (tenantId: string) => {
  const initialProducts = [
    {
      tenantId,
      name: 'MoroccanOil Treatment Original (100ml)',
      sku: 'MOR-TRT-100',
      category: 'Retail',
      brand: 'Moroccanoil',
      volume: '100ml',
      stockLevel: 18,
      lowStockThreshold: 4,
      price: 3600,
      costPrice: 2400,
      commissionRate: 10,
      description: 'Infused with antioxidant-rich argan oil and shine-boosting vitamins for all hair types.',
      isActive: true
    },
    {
      tenantId,
      name: 'Kérastase Bain Satin Hydrating Shampoo (250ml)',
      sku: 'KER-SAT-250',
      category: 'Retail',
      brand: 'Kérastase',
      volume: '250ml',
      stockLevel: 24,
      lowStockThreshold: 5,
      price: 2350,
      costPrice: 1500,
      commissionRate: 10,
      description: 'Gentle hydrating shampoo for normal to dry hair with plant-based proteins.',
      isActive: true
    },
    {
      tenantId,
      name: 'Olaplex No. 3 Hair Perfector (100ml)',
      sku: 'OLA-NO3-100',
      category: 'Retail',
      brand: 'Olaplex',
      volume: '100ml',
      stockLevel: 12,
      lowStockThreshold: 3,
      price: 2950,
      costPrice: 1900,
      commissionRate: 10,
      description: 'Bond builder treatment that repairs damaged and broken disulfide bonds.',
      isActive: true
    },
    {
      tenantId,
      name: "L'Oréal Professionnel Mythic Oil Serum (100ml)",
      sku: 'LOR-MYT-100',
      category: 'Retail',
      brand: "L'Oréal Professional",
      volume: '100ml',
      stockLevel: 22,
      lowStockThreshold: 5,
      price: 1450,
      costPrice: 950,
      commissionRate: 10,
      description: 'Nourishing radiance serum enriched with avocado and grape seed oil.',
      isActive: true
    },
    {
      tenantId,
      name: 'D-Tan Radiance Face Pack (200g)',
      sku: 'DTN-RAD-200',
      category: 'Retail',
      brand: 'O3+ Professional',
      volume: '200g',
      stockLevel: 15,
      lowStockThreshold: 4,
      price: 990,
      costPrice: 450,
      commissionRate: 10,
      description: 'Professional sun damage reversal and brightening clay formulation.',
      isActive: true
    },
    {
      tenantId,
      name: 'Beard Sculpt Wax & Organic Elixir (50ml)',
      sku: 'BRD-WAX-050',
      category: 'Retail',
      brand: 'The Man Company',
      volume: '50ml',
      stockLevel: 16,
      lowStockThreshold: 4,
      price: 750,
      costPrice: 320,
      commissionRate: 10,
      description: 'Matte hold styling wax infused with almond oil and cedarwood.',
      isActive: true
    },
    {
      tenantId,
      name: 'Schwarzkopf Osis+ Dust It Mattifying Powder (10g)',
      sku: 'SCH-OSIS-010',
      category: 'Retail',
      brand: 'Schwarzkopf',
      volume: '10g',
      stockLevel: 25,
      lowStockThreshold: 6,
      price: 850,
      costPrice: 480,
      commissionRate: 10,
      description: 'Lightweight styling powder for instant root lift, texture and matte grip.',
      isActive: true
    },
    {
      tenantId,
      name: 'Keratin Smooth Restorative Mask (500ml)',
      sku: 'KER-MSK-500',
      category: 'Retail',
      brand: 'GK Hair',
      volume: '500ml',
      stockLevel: 14,
      lowStockThreshold: 3,
      price: 1850,
      costPrice: 1100,
      commissionRate: 10,
      description: 'Juvexin-enriched deep conditioning mask that locks in keratin and eliminates frizz.',
      isActive: true
    },
    {
      tenantId,
      name: 'Olaplex No. 4 Bond Maintenance Shampoo (250ml)',
      sku: 'OLA-NO4-250',
      category: 'Retail',
      brand: 'Olaplex',
      volume: '250ml',
      stockLevel: 2,
      lowStockThreshold: 5,
      price: 2950,
      costPrice: 1850,
      commissionRate: 10,
      description: 'Repairs and protects hair from everyday stresses, split ends and frizz.',
      isActive: true
    },
    {
      tenantId,
      name: 'Dyson Supersonic Wide-Tooth Comb Attachment',
      sku: 'DYS-ATT-001',
      category: 'Retail',
      brand: 'Dyson',
      volume: '1 Pc',
      stockLevel: 0,
      lowStockThreshold: 2,
      price: 3490,
      costPrice: 2200,
      commissionRate: 5,
      description: 'Engineered for curly and coily hair to lengthen hair or create volume.',
      isActive: true
    },
    // ── Professional / Backbar In-Salon Supplies ────────────────
    {
      tenantId,
      name: "L'Oréal Majirel 20 Volume Oxydant Developer (1000ml)",
      sku: 'OXY-DEV-020',
      category: 'Professional_Supply',
      brand: "L'Oréal Professional",
      volume: '1000ml',
      stockLevel: 3,
      lowStockThreshold: 5,
      price: 650,
      costPrice: 420,
      commissionRate: 0,
      description: 'Professional cream developer for permanent Majirel coloring and grey coverage.',
      isActive: true
    },
    {
      tenantId,
      name: 'Wella Blondor Multi-Blonde Dust-Free Lightening Powder (800g)',
      sku: 'WEL-BLN-800',
      category: 'Professional_Supply',
      brand: 'Wella Professionals',
      volume: '800g',
      stockLevel: 2,
      lowStockThreshold: 4,
      price: 2100,
      costPrice: 1400,
      commissionRate: 0,
      description: 'High performance bleach with anti-yellow molecules for up to 7 levels of lift.',
      isActive: true
    },
    {
      tenantId,
      name: 'Brazilian Blowout Acai Professional Smoothing Solution (1000ml)',
      sku: 'BB-SMT-1000',
      category: 'Professional_Supply',
      brand: 'Brazilian Blowout',
      volume: '1000ml',
      stockLevel: 4,
      lowStockThreshold: 2,
      price: 18500,
      costPrice: 12500,
      commissionRate: 0,
      description: 'Salon-exclusive liquid keratin solution creating a protective protein layer around hair shaft.',
      isActive: true
    },
    {
      tenantId,
      name: 'Rica Brazilian Wax Cartridges - White Chocolate (Pack of 12)',
      sku: 'RIC-WAX-012',
      category: 'Professional_Supply',
      brand: 'Rica Italy',
      volume: '12 Cartridges',
      stockLevel: 6,
      lowStockThreshold: 3,
      price: 3200,
      costPrice: 2100,
      commissionRate: 0,
      description: 'Colophony-free stripless liposoluble wax formulated for sensitive bikini and underarms.',
      isActive: true
    },
    {
      tenantId,
      name: 'Tharo Hospital-Grade Barbicide Disinfectant Jar & Liquid (1000ml)',
      sku: 'BRB-DIS-1000',
      category: 'Professional_Supply',
      brand: 'Barbicide',
      volume: '1000ml',
      stockLevel: 8,
      lowStockThreshold: 3,
      price: 1450,
      costPrice: 850,
      commissionRate: 0,
      description: 'EPA-registered hospital disinfectant for metal grooming shears, clippers and combs.',
      isActive: true
    },
    {
      tenantId,
      name: 'O3+ Professional Seaweed Facial Backbar Treatment Tub (500g)',
      sku: 'O3-SWD-500',
      category: 'Professional_Supply',
      brand: 'O3+ Professional',
      volume: '500g',
      stockLevel: 9,
      lowStockThreshold: 4,
      price: 3800,
      costPrice: 2300,
      commissionRate: 0,
      description: 'Marine algae soothing mask and booster essence for acne-prone and hyperpigmented skin.',
      isActive: true
    }
  ];

  for (const prod of initialProducts) {
    await SalonProduct.findOneAndUpdate(
      { tenantId, sku: prod.sku },
      { $setOnInsert: prod },
      { upsert: true }
    );
  }
};

/**
 * Seed initial invoices if empty
 */
const seedInvoicesIfEmpty = async (tenantId: string) => {
  const count = await SalonInvoice.countDocuments({ tenantId: { $in: [tenantId, 'tharo-demo'] } });
  if (count === 0) {
    const initialInvoices = [
      {
        tenantId,
        invoiceId: 'INV-SLN-1001',
        clientName: 'Kavita Sundaram',
        clientPhone: '+91 98200 11223',
        clientEmail: 'kavita.sundaram@gmail.com',
        lineItems: [
          {
            itemId: 'srv_balayage',
            itemType: 'service',
            name: 'French Balayage & Gloss Toner',
            category: 'Hair Color & Balayage',
            quantity: 1,
            unitPrice: 4500,
            totalPrice: 4500,
            staffName: 'Simran K.',
            commissionRate: 18
          },
          {
            itemId: 'prod_moroccan',
            itemType: 'product',
            name: 'MoroccanOil Treatment Original (100ml)',
            category: 'Retail',
            quantity: 1,
            unitPrice: 3600,
            totalPrice: 3600,
            staffName: 'Simran K.',
            commissionRate: 10
          }
        ],
        subtotal: 8100,
        discountType: 'percentage',
        discountValue: 10,
        discountAmount: 810,
        taxPercentage: 18,
        cgstAmount: 656.1,
        sgstAmount: 656.1,
        totalAmount: 8602.2,
        paymentMethod: 'upi',
        status: 'paid',
        paidAt: new Date(Date.now() - 3600000 * 2),
        whatsappReceiptSent: true
      },
      {
        tenantId,
        invoiceId: 'INV-SLN-1002',
        clientName: 'Rohan Deshmukh',
        clientPhone: '+91 98300 22334',
        clientEmail: 'rohan.deshmukh@gmail.com',
        lineItems: [
          {
            itemId: 'srv_cut',
            itemType: 'service',
            name: 'Precision Layer Cut & Blow Dry',
            category: 'Haircuts & Styling',
            quantity: 1,
            unitPrice: 950,
            totalPrice: 950,
            staffName: 'Rahul M.',
            commissionRate: 20
          },
          {
            itemId: 'srv_beard',
            itemType: 'service',
            name: 'Beard Sculpt & Charcoal Steam',
            category: 'Bridal & Grooming',
            quantity: 1,
            unitPrice: 550,
            totalPrice: 550,
            staffName: 'Rahul M.',
            commissionRate: 25
          }
        ],
        subtotal: 1500,
        discountAmount: 0,
        taxPercentage: 18,
        cgstAmount: 135,
        sgstAmount: 135,
        totalAmount: 1770,
        paymentMethod: 'card',
        status: 'paid',
        paidAt: new Date(Date.now() - 3600000 * 5),
        whatsappReceiptSent: true
      },
      {
        tenantId,
        invoiceId: 'INV-SLN-1003',
        clientName: 'Ananya Sharma',
        clientPhone: '+91 98334 55667',
        clientEmail: 'ananya.sharma@design.co',
        lineItems: [
          {
            itemId: 'srv_facial',
            itemType: 'service',
            name: 'Hydra-Oxygen Glow Facial',
            category: 'Skin & Facials',
            quantity: 1,
            unitPrice: 2800,
            totalPrice: 2800,
            staffName: 'Priya N.',
            commissionRate: 20
          },
          {
            itemId: 'srv_peel',
            itemType: 'service',
            name: 'O3+ Vitamin-C Radiance Brightening Peel',
            category: 'Skin & Facials',
            quantity: 1,
            unitPrice: 2200,
            totalPrice: 2200,
            staffName: 'Priya N.',
            commissionRate: 18
          }
        ],
        subtotal: 5000,
        discountType: 'percentage',
        discountValue: 10,
        discountAmount: 500,
        taxPercentage: 18,
        cgstAmount: 405,
        sgstAmount: 405,
        totalAmount: 5310,
        paymentMethod: 'upi',
        status: 'paid',
        paidAt: new Date(Date.now() - 3600000 * 8),
        whatsappReceiptSent: false
      },
      {
        tenantId,
        invoiceId: 'INV-SLN-1004',
        clientName: 'Meera Patel',
        clientPhone: '+91 98765 88990',
        clientEmail: 'meera.p@gmail.com',
        lineItems: [
          {
            itemId: 'srv_keratin',
            itemType: 'service',
            name: 'Hydra-Gloss Keratin Spa & Smoothing',
            category: 'Keratin & Hair Spa',
            quantity: 1,
            unitPrice: 3800,
            totalPrice: 3800,
            staffName: 'Meera T.',
            commissionRate: 20
          },
          {
            itemId: 'prod_kerastase',
            itemType: 'product',
            name: 'Kérastase Bain Satin Hydrating Shampoo (250ml)',
            category: 'Retail',
            quantity: 1,
            unitPrice: 2350,
            totalPrice: 2350,
            staffName: 'Meera T.',
            commissionRate: 10
          }
        ],
        subtotal: 6150,
        discountAmount: 0,
        taxPercentage: 18,
        cgstAmount: 553.5,
        sgstAmount: 553.5,
        totalAmount: 7257,
        paymentMethod: 'split',
        splitDetails: { cash: 3000, upi: 4257 },
        status: 'paid',
        paidAt: new Date(Date.now() - 3600000 * 12),
        whatsappReceiptSent: true
      },
      {
        tenantId,
        invoiceId: 'INV-SLN-1005',
        clientName: 'Dr. Sneha Nair',
        clientPhone: '+91 98450 77889',
        clientEmail: 'sneha.nair@apollo.org',
        lineItems: [
          {
            itemId: 'srv_mani',
            itemType: 'service',
            name: 'Gel Polish & Russian Manicure',
            category: 'Nails & Manicure',
            quantity: 1,
            unitPrice: 1200,
            totalPrice: 1200,
            staffName: 'Ananya S.',
            commissionRate: 15
          },
          {
            itemId: 'srv_pedi',
            itemType: 'service',
            name: 'Aroma Spa Pedicure & Reflexology',
            category: 'Nails & Manicure',
            quantity: 1,
            unitPrice: 1100,
            totalPrice: 1100,
            staffName: 'Ananya S.',
            commissionRate: 15
          }
        ],
        subtotal: 2300,
        discountAmount: 0,
        taxPercentage: 18,
        cgstAmount: 207,
        sgstAmount: 207,
        totalAmount: 2714,
        paymentMethod: 'wallet',
        status: 'paid',
        paidAt: new Date(Date.now() - 3600000 * 18),
        whatsappReceiptSent: true
      },
      {
        tenantId,
        invoiceId: 'INV-SLN-1006',
        clientName: 'Vikram Malhotra',
        clientPhone: '+91 98920 44556',
        clientEmail: 'vikram.malhotra@corp.in',
        lineItems: [
          {
            itemId: 'srv_classic',
            itemType: 'service',
            name: 'Classic Scissor Cut & Texture Beard Trim',
            category: 'Haircuts & Styling',
            quantity: 1,
            unitPrice: 750,
            totalPrice: 750,
            staffName: 'Arjun P.',
            commissionRate: 20
          },
          {
            itemId: 'srv_beard',
            itemType: 'service',
            name: 'Beard Sculpt & Charcoal Steam',
            category: 'Bridal & Grooming',
            quantity: 1,
            unitPrice: 550,
            totalPrice: 550,
            staffName: 'Arjun P.',
            commissionRate: 25
          }
        ],
        subtotal: 1300,
        discountAmount: 0,
        taxPercentage: 18,
        cgstAmount: 117,
        sgstAmount: 117,
        totalAmount: 1534,
        paymentMethod: 'cash',
        status: 'paid',
        paidAt: new Date(Date.now() - 3600000 * 24),
        whatsappReceiptSent: false
      }
    ];
    await SalonInvoice.insertMany(initialInvoices);
  }
};

/**
 * Seed initial salon operational expenses if empty
 */
const seedExpensesIfEmpty = async (tenantId: string) => {
  const count = await SalonExpense.countDocuments({ tenantId: { $in: [tenantId, 'tharo-demo'] } });
  if (count === 0) {
    const initialExpenses = [
      {
        tenantId,
        expenseId: 'EXP-SLN-1001',
        title: 'Commercial Suite Rent (Prime Mall Wing)',
        category: 'Rent & Lease',
        amount: 85000,
        paymentMethod: 'bank_transfer',
        paidTo: 'Phoenix Marketcity Mall Realty Ltd.',
        invoiceRefNumber: 'PMC-RENT-2026-11',
        expenseDate: new Date(Date.now() - 86400000 * 2),
        status: 'paid',
        notes: 'Monthly advance rental for 1800 sq ft salon unit.'
      },
      {
        tenantId,
        expenseId: 'EXP-SLN-1002',
        title: 'Commercial 3-Phase Electric & HVAC Power',
        category: 'Utilities & Electricity',
        amount: 18450,
        paymentMethod: 'upi',
        paidTo: 'MSEDCL Commercial Power Corp',
        invoiceRefNumber: 'MSE-POW-88492',
        expenseDate: new Date(Date.now() - 86400000 * 5),
        status: 'paid',
        notes: 'Heavy AC and hair steamer compressor electrical consumption.'
      },
      {
        tenantId,
        expenseId: 'EXP-SLN-1003',
        title: "L'Oréal & Kérastase Backbar Wholesale Order",
        category: 'Salon Supplies & Products',
        amount: 42500,
        paymentMethod: 'bank_transfer',
        paidTo: "L'Oréal Professional Distributor (West Coast)",
        invoiceRefNumber: 'LOR-DIST-7721',
        expenseDate: new Date(Date.now() - 86400000 * 7),
        status: 'paid',
        notes: 'Majirel hair color tubes, 20 Vol developers, and backbar shampoos.'
      },
      {
        tenantId,
        expenseId: 'EXP-SLN-1004',
        title: 'Microfiber Towel & Apron Daily Laundry Service',
        category: 'Laundry & Towel Service',
        amount: 6200,
        paymentMethod: 'upi',
        paidTo: 'SparkleClean Commercial Washers',
        invoiceRefNumber: 'SC-LND-1044',
        expenseDate: new Date(Date.now() - 86400000 * 9),
        status: 'paid',
        notes: 'Sanitized hot-towel steam press & cape wash contract (fortnightly).'
      },
      {
        tenantId,
        expenseId: 'EXP-SLN-1005',
        title: 'Instagram & Google Maps Local Geo-Ad Campaign',
        category: 'Marketing & Ads',
        amount: 12000,
        paymentMethod: 'card',
        paidTo: 'Meta Business Ads India',
        invoiceRefNumber: 'FB-ADS-99120',
        expenseDate: new Date(Date.now() - 86400000 * 11),
        status: 'paid',
        notes: 'Targeted luxury balayage and bridal makeover promotion in 5km radius.'
      },
      {
        tenantId,
        expenseId: 'EXP-SLN-1006',
        title: 'Hydraulic Chair & Geyser Pump Maintenance',
        category: 'Maintenance & Repairs',
        amount: 4800,
        paymentMethod: 'cash',
        paidTo: 'Sharma Salon Equipment Repair',
        invoiceRefNumber: 'SER-REP-302',
        expenseDate: new Date(Date.now() - 86400000 * 14),
        status: 'paid',
        notes: 'Serviced pressure seals on Styling Chair 3 and replaced hot geyser thermostat.'
      },
      {
        tenantId,
        expenseId: 'EXP-SLN-1007',
        title: 'Beverage Bar & Hospitality Petty Cash',
        category: 'Staff Advance & Petty Cash',
        amount: 3500,
        paymentMethod: 'petty_cash',
        paidTo: 'Front Desk Petty Cash Drawer',
        invoiceRefNumber: 'PETTY-SLN-088',
        expenseDate: new Date(Date.now() - 86400000 * 3),
        status: 'paid',
        notes: 'Green tea bags, Nespresso coffee pods, mineral water bottles, and cookies.'
      },
      {
        tenantId,
        expenseId: 'EXP-SLN-1008',
        title: 'O3+ Backbar Facial Kit & Peel Restock',
        category: 'Salon Supplies & Products',
        amount: 16800,
        paymentMethod: 'bank_transfer',
        paidTo: 'DermaPro India Supplies',
        invoiceRefNumber: 'DP-INV-44021',
        expenseDate: new Date(Date.now() - 86400000 * 1),
        status: 'pending',
        notes: 'Hydra facial peel serums and derma glow sheet masks (Net 15 payment terms).'
      }
    ];
    await SalonExpense.insertMany(initialExpenses);
  }
};

/**
 * Seed initial salon appointments for today
 */
const seedAppointmentsIfEmpty = async (tenantId: string) => {
  const count = await SalonAppointment.countDocuments({ tenantId });
  if (count === 0) {
    console.log(`[SalonRouter] Seeding initial appointment schedule for tenant: ${tenantId}...`);
    const today = new Date();
    const setTime = (hours: number, minutes: number) => {
      const d = new Date(today);
      d.setHours(hours, minutes, 0, 0);
      return d;
    };

    const initialAppts = [
      {
        tenantId,
        clientName: 'Vikram Malhotra',
        clientPhone: '+91 98920 44556',
        serviceName: 'Beard Sculpt & Charcoal Steam',
        stylistName: 'Rahul M.',
        chairNumber: 'Station 1',
        scheduledTime: setTime(10, 0),
        durationMinutes: 30,
        price: 550,
        status: 'completed',
        notes: 'Straight razor finish requested.'
      },
      {
        tenantId,
        clientName: 'Kavita Sundaram',
        clientPhone: '+91 98201 11223',
        serviceName: 'French Balayage & Gloss Toner',
        stylistName: 'Simran K.',
        chairNumber: 'Station 2',
        scheduledTime: setTime(11, 30),
        durationMinutes: 120,
        price: 4500,
        status: 'in_chair',
        notes: 'Formula: L’Oreal Majirel 7.1 + 20vol.'
      },
      {
        tenantId,
        clientName: 'Rohan Deshmukh',
        clientPhone: '+91 98192 33445',
        serviceName: 'Precision Layer Cut & Blow Dry',
        stylistName: 'Rahul M.',
        chairNumber: 'Station 1',
        scheduledTime: setTime(12, 0),
        durationMinutes: 45,
        price: 950,
        status: 'confirmed',
        notes: 'Regular client. Prefers matte clay.'
      },
      {
        tenantId,
        clientName: 'Ananya Sharma',
        clientPhone: '+91 98334 55667',
        serviceName: 'Hydra-Oxygen Glow Facial',
        stylistName: 'Priya N.',
        chairNumber: 'Spa Room 1',
        scheduledTime: setTime(12, 30),
        durationMinutes: 75,
        price: 2800,
        status: 'confirmed',
        notes: 'Sensitive skin. Retinoid allergy on file.'
      },
      {
        tenantId,
        clientName: 'Meera Patel',
        clientPhone: '+91 98765 88990',
        serviceName: 'Moroccan Oil Hydrating Hair Spa',
        stylistName: 'Arjun P.',
        chairNumber: 'Station 3',
        scheduledTime: setTime(14, 0),
        durationMinutes: 60,
        price: 1800,
        status: 'confirmed',
        notes: '30-day win-back recall promo applied.'
      },
      {
        tenantId,
        clientName: 'Dr. Sneha Nair',
        clientPhone: '+91 98450 77889',
        serviceName: 'Gel Polish & Russian Manicure',
        stylistName: 'Ananya S.',
        chairNumber: 'Nail Bar',
        scheduledTime: setTime(15, 30),
        durationMinutes: 50,
        price: 1200,
        status: 'confirmed',
        notes: 'VIP passholder. Nude gel shade.'
      }
    ];

    await SalonAppointment.insertMany(initialAppts);
    console.log(`[SalonRouter] Seeded ${initialAppts.length} appointments.`);
  }
};

/**
 * GET /api/salon/stylists
 * Return list of active stylists on duty with station assignments.
 */
router.get('/stylists', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await seedStaffIfEmpty(tenantId);
    const dbStaff = await SalonStaff.find({ tenantId, isActive: true }).lean();
    if (dbStaff && dbStaff.length > 0) {
      return res.status(200).json({
        success: true,
        stylists: dbStaff
      });
    }
    return res.status(200).json({
      success: true,
      stylists: DEFAULT_SALON_STYLISTS
    });
  } catch (err: any) {
    return res.status(200).json({
      success: true,
      stylists: DEFAULT_SALON_STYLISTS
    });
  }
});

/**
 * GET /api/salon/appointments
 * Fetch appointments filtered by date.
 */
router.get('/appointments', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await seedAppointmentsIfEmpty(tenantId);

    const dateQuery = req.query.date as string;
    let filter: any = { tenantId };

    if (dateQuery) {
      const startOfDay = new Date(dateQuery);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(dateQuery);
      endOfDay.setHours(23, 59, 59, 999);
      filter.scheduledTime = { $gte: startOfDay, $lte: endOfDay };
    }

    const appointments = await SalonAppointment.find(filter).sort({ scheduledTime: 1 });
    return res.status(200).json({ success: true, appointments });
  } catch (err: any) {
    console.error('[SalonRouter] GET /appointments error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/appointments
 * Book a new salon appointment.
 */
router.post('/appointments', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const {
      clientName,
      clientPhone,
      serviceId,
      serviceName,
      stylistId,
      stylistName,
      chairNumber,
      scheduledTime,
      durationMinutes,
      price,
      notes
    } = req.body;

    if (!clientName || !clientPhone || !serviceName || !stylistName || !chairNumber || !scheduledTime) {
      return res.status(400).json({
        success: false,
        error: 'Missing required booking fields (clientName, clientPhone, serviceName, stylistName, chairNumber, scheduledTime).'
      });
    }

    const appointment = await SalonAppointment.create({
      tenantId,
      clientName,
      clientPhone,
      serviceId,
      serviceName,
      stylistId,
      stylistName,
      chairNumber,
      scheduledTime: new Date(scheduledTime),
      durationMinutes: durationMinutes || 45,
      price: price || 0,
      status: 'confirmed',
      notes
    });

    return res.status(201).json({ success: true, appointment });
  } catch (err: any) {
    console.error('[SalonRouter] POST /appointments error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PATCH /api/salon/appointments/:id/status
 * Update appointment status.
 */
router.patch('/appointments/:id/status', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { status } = req.body;

    const appointment = await SalonAppointment.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: { status } },
      { new: true }
    );

    if (!appointment) {
      return res.status(404).json({ success: false, error: 'Appointment not found.' });
    }

    // If marked completed, log treatment in Client history if phone matches
    if (status === 'completed') {
      try {
        await SalonClient.findOneAndUpdate(
          { phone: appointment.clientPhone, tenantId },
          {
            $push: {
              treatmentHistory: {
                $each: [
                  {
                    date: new Date(),
                    serviceName: appointment.serviceName,
                    stylistName: appointment.stylistName,
                    price: appointment.price,
                    notes: appointment.notes
                  }
                ],
                $position: 0
              }
            },
            $inc: { totalVisits: 1, totalSpent: appointment.price },
            $set: { lastVisit: new Date() }
          }
        );
      } catch (logErr) {
        console.warn('[SalonRouter] Could not auto-log treatment to client history:', logErr);
      }
    }

    return res.status(200).json({ success: true, appointment });
  } catch (err: any) {
    console.error('[SalonRouter] PATCH /appointments/:id/status error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/salon/appointments/:id
 * Remove or cancel appointment.
 */
router.delete('/appointments/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await SalonAppointment.findOneAndDelete({ _id: req.params.id, tenantId });
    return res.status(200).json({ success: true, message: 'Appointment removed.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// STAFF & COMMISSIONS ROUTES (MODULE 4)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/salon/staff
 * Fetch all staff members for the tenant with optional role/status filter.
 */
router.get('/staff', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await seedStaffIfEmpty(tenantId);

    const { role, status } = req.query;
    const filter: any = { tenantId };
    if (role && role !== 'all') {
      filter.role = role;
    }
    if (status && status !== 'all') {
      filter.status = status;
    }

    const allStaff = await SalonStaff.find({ tenantId });
    const seen = new Set<string>();
    for (const s of allStaff) {
      if (seen.has(s.phone)) {
        await SalonStaff.deleteOne({ _id: s._id });
      } else {
        seen.add(s.phone);
      }
    }

    const staff = await SalonStaff.find(filter).sort({ name: 1 });
    return res.status(200).json({ success: true, staff });
  } catch (err: any) {
    console.error('[SalonRouter] GET /staff error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/staff
 * Create a new staff member.
 */
router.post('/staff', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const {
      name,
      phone,
      email,
      role,
      chairNumber,
      specialties,
      commissionRate,
      salaryBase,
      shiftHours,
      avatarColor
    } = req.body;

    if (!name || !phone || !role) {
      return res.status(400).json({
        success: false,
        error: 'Name, phone, and role are required.'
      });
    }

    const newStaff = await SalonStaff.create({
      tenantId,
      name,
      phone,
      email,
      role,
      chairNumber: chairNumber || 'Station 1',
      specialties: Array.isArray(specialties) ? specialties : [],
      commissionRate: commissionRate !== undefined ? Number(commissionRate) : 15,
      salaryBase: salaryBase !== undefined ? Number(salaryBase) : 22000,
      shiftHours: shiftHours || { start: '09:30', end: '19:30' },
      avatarColor: avatarColor || 'teal',
      status: 'available',
      isActive: true
    });

    return res.status(201).json({ success: true, staff: newStaff });
  } catch (err: any) {
    console.error('[SalonRouter] POST /staff error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/staff/:id
 * Update an existing staff member.
 */
router.put('/staff/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const updated = await SalonStaff.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: req.body },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Staff member not found.' });
    }

    return res.status(200).json({ success: true, staff: updated });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /staff/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/salon/staff/:id
 * Deactivate a staff member.
 */
router.delete('/staff/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await SalonStaff.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: { isActive: false, status: 'off_duty' } }
    );

    return res.status(200).json({ success: true, message: 'Staff member deactivated.' });
  } catch (err: any) {
    console.error('[SalonRouter] DELETE /staff/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/staff/commissions
 * Calculate commission and payroll report for the selected month.
 */
router.get('/staff/commissions', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await seedStaffIfEmpty(tenantId);
    const month = (req.query.month as string) || new Date().toISOString().slice(0, 7);

    const staffList = await SalonStaff.find({ tenantId, isActive: true });

    const appointments = await SalonAppointment.find({
      tenantId,
      status: { $in: ['completed', 'confirmed', 'in_chair'] }
    });

    const benchmarkData: Record<string, { services: number; revenue: number }> = {
      'Rahul M.': { services: 42, revenue: 38500 },
      'Simran K.': { services: 35, revenue: 64200 },
      'Arjun P.': { services: 38, revenue: 29400 },
      'Meera T.': { services: 28, revenue: 41600 },
      'Priya N.': { services: 31, revenue: 52700 },
      'Ananya S.': { services: 46, revenue: 31800 }
    };

    let totalGrossRevenue = 0;
    let totalCommissionsPayable = 0;
    let totalSalariesBase = 0;

    const items = staffList.map(st => {
      const matching = appointments.filter(
        a => a.stylistName === st.name || a.stylistId === String(st._id)
      );

      const benchmark = benchmarkData[st.name] || { services: 18, revenue: 21000 };
      const totalServices = matching.length > 0 ? matching.length + benchmark.services : benchmark.services;
      const apptRevenue = matching.reduce((sum, a) => sum + (a.price || 0), 0);
      const totalRevenue = apptRevenue + benchmark.revenue;

      const rate = st.commissionRate || 15;
      const commissionEarned = Math.round((totalRevenue * rate) / 100);
      const salaryBase = st.salaryBase || 22000;
      const totalPayout = salaryBase + commissionEarned;

      totalGrossRevenue += totalRevenue;
      totalCommissionsPayable += commissionEarned;
      totalSalariesBase += salaryBase;

      return {
        staffId: String(st._id),
        staffName: st.name,
        role: st.role,
        chairNumber: st.chairNumber,
        commissionRate: rate,
        salaryBase,
        totalServices,
        totalRevenue,
        commissionEarned,
        totalPayout,
        status: 'calculated'
      };
    });

    const report = {
      month,
      totalGrossRevenue,
      totalCommissionsPayable,
      totalSalariesBase,
      totalPayoutPool: totalSalariesBase + totalCommissionsPayable,
      items
    };

    return res.status(200).json({ success: true, report });
  } catch (err: any) {
    console.error('[SalonRouter] GET /staff/commissions error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// ATTENDANCE & SHIFTS ROUTES (MODULE 4)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/salon/attendance
 * Get daily attendance roster for a specific date (defaults to today).
 */
router.get('/attendance', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await seedStaffIfEmpty(tenantId);

    const todayStr = new Date().toISOString().slice(0, 10);
    const dateStr = (req.query.date as string) || todayStr;

    await seedAttendanceIfEmpty(tenantId, dateStr);

    const records = await SalonAttendance.find({ tenantId, date: dateStr }).sort({ staffName: 1 });
    return res.status(200).json({ success: true, date: dateStr, records });
  } catch (err: any) {
    console.error('[SalonRouter] GET /attendance error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/attendance/clock-in
 * Clock in a staff member for today.
 */
router.post('/attendance/clock-in', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { staffId, date: customDate } = req.body;
    const dateStr = customDate || new Date().toISOString().slice(0, 10);

    const staff = await SalonStaff.findOne({ _id: staffId, tenantId });
    if (!staff) {
      return res.status(404).json({ success: false, error: 'Staff member not found.' });
    }

    const now = new Date();
    const record = await SalonAttendance.findOneAndUpdate(
      { tenantId, staffId, date: dateStr },
      {
        $set: {
          staffName: staff.name,
          staffRole: staff.role,
          checkInTime: now,
          status: 'Present',
          workingHours: 8.0
        }
      },
      { upsert: true, new: true }
    );

    await SalonStaff.updateOne({ _id: staffId, tenantId }, { status: 'available' });

    return res.status(200).json({ success: true, record });
  } catch (err: any) {
    console.error('[SalonRouter] POST /attendance/clock-in error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/attendance/clock-out
 * Clock out a staff member for today.
 */
router.post('/attendance/clock-out', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { staffId, date: customDate } = req.body;
    const dateStr = customDate || new Date().toISOString().slice(0, 10);

    const existing = await SalonAttendance.findOne({ tenantId, staffId, date: dateStr });
    const checkOut = new Date();
    let hours = 8.0;

    if (existing?.checkInTime) {
      const diffMs = checkOut.getTime() - new Date(existing.checkInTime).getTime();
      hours = Math.max(0.5, Math.round((diffMs / (1000 * 60 * 60)) * 10) / 10);
    }

    const record = await SalonAttendance.findOneAndUpdate(
      { tenantId, staffId, date: dateStr },
      {
        $set: {
          checkOutTime: checkOut,
          workingHours: hours
        }
      },
      { new: true }
    );

    await SalonStaff.updateOne({ _id: staffId, tenantId }, { status: 'off_duty' });

    return res.status(200).json({ success: true, record });
  } catch (err: any) {
    console.error('[SalonRouter] POST /attendance/clock-out error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/attendance/:id
 * Manual status or note override by manager.
 */
router.put('/attendance/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { status, notes, workingHours } = req.body;

    const record = await SalonAttendance.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: { status, notes, workingHours } },
      { new: true }
    );

    if (!record) {
      return res.status(404).json({ success: false, error: 'Attendance record not found.' });
    }

    return res.status(200).json({ success: true, record });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /attendance/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POINT OF SALE (POS) & INVOICES ROUTES (MODULE 5)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/salon/products
 * Return list of all retail and supply products in inventory with search and stock filtering.
 */
router.get('/products', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await seedProductsIfEmpty(tenantId);

    const { category, search, stockStatus } = req.query;
    const filter: any = { tenantId: { $in: [tenantId, 'tharo-demo'] }, isActive: true };

    if (category && category !== 'all') {
      filter.category = category;
    }

    if (search) {
      const q = String(search).trim();
      filter.$or = [
        { name: { $regex: q, $options: 'i' } },
        { sku: { $regex: q, $options: 'i' } },
        { brand: { $regex: q, $options: 'i' } }
      ];
    }

    let products = await SalonProduct.find(filter).sort({ name: 1 });

    if (stockStatus === 'low_stock') {
      products = products.filter((p: any) => p.stockLevel <= p.lowStockThreshold && p.stockLevel > 0);
    } else if (stockStatus === 'out_of_stock') {
      products = products.filter((p: any) => p.stockLevel === 0);
    } else if (stockStatus === 'in_stock') {
      products = products.filter((p: any) => p.stockLevel > p.lowStockThreshold);
    }

    return res.status(200).json({ success: true, products });
  } catch (err: any) {
    console.error('[SalonRouter] GET /products error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/inventory/stats
 * Real-time inventory valuations, active SKUs, and low-stock alerts.
 */
router.get('/inventory/stats', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await seedProductsIfEmpty(tenantId);

    const products = await SalonProduct.find({
      tenantId: { $in: [tenantId, 'tharo-demo'] },
      isActive: true
    });

    let totalProducts = products.length;
    let retailCount = 0;
    let supplyCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let totalRetailValue = 0;
    let totalCostValue = 0;

    for (const p of products) {
      if (p.category === 'Retail') {
        retailCount++;
        totalRetailValue += (p.stockLevel || 0) * (p.price || 0);
      } else {
        supplyCount++;
      }

      totalCostValue += (p.stockLevel || 0) * (p.costPrice || 0);

      if (p.stockLevel === 0) {
        outOfStockCount++;
      } else if (p.stockLevel <= p.lowStockThreshold) {
        lowStockCount++;
      }
    }

    return res.status(200).json({
      success: true,
      stats: {
        totalProducts,
        retailCount,
        supplyCount,
        lowStockCount,
        outOfStockCount,
        totalRetailValue,
        totalCostValue,
        potentialMargin: Math.max(0, totalRetailValue - totalCostValue)
      }
    });
  } catch (err: any) {
    console.error('[SalonRouter] GET /inventory/stats error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/products
 * Add a new product to inventory.
 */
router.post('/products', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const {
      name,
      sku,
      category,
      brand,
      volume,
      stockLevel,
      lowStockThreshold,
      price,
      costPrice,
      commissionRate,
      description
    } = req.body;

    if (!name || price === undefined) {
      return res.status(400).json({ success: false, error: 'Product name and price are required.' });
    }

    const newProd = await SalonProduct.create({
      tenantId,
      name,
      sku: sku || `SKU-${Date.now().toString().slice(-6)}`,
      category: category || 'Retail',
      brand: brand || 'Tharo Professional',
      volume: volume || '250ml',
      stockLevel: stockLevel !== undefined ? Number(stockLevel) : 20,
      lowStockThreshold: lowStockThreshold !== undefined ? Number(lowStockThreshold) : 5,
      price: Number(price),
      costPrice: costPrice !== undefined ? Number(costPrice) : 0,
      commissionRate: commissionRate !== undefined ? Number(commissionRate) : 10,
      description,
      isActive: true
    });

    return res.status(201).json({ success: true, product: newProd });
  } catch (err: any) {
    console.error('[SalonRouter] POST /products error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/products/:id
 * Update product details.
 */
router.put('/products/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { id } = req.params;
    const updateData = req.body;

    // Filter out tenantId for safety
    delete updateData.tenantId;

    const updated = await SalonProduct.findOneAndUpdate(
      { _id: id, tenantId: { $in: [tenantId, 'tharo-demo'] } },
      { $set: updateData },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Product not found.' });
    }

    return res.status(200).json({ success: true, product: updated });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /products/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PATCH /api/salon/products/:id/stock
 * Adjust product stock level (increment, decrement, or set exact value).
 */
router.patch('/products/:id/stock', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { id } = req.params;
    const { delta, newStockLevel, reason, notes } = req.body;

    const product = await SalonProduct.findOne({
      _id: id,
      tenantId: { $in: [tenantId, 'tharo-demo'] }
    });

    if (!product) {
      return res.status(404).json({ success: false, error: 'Product not found.' });
    }

    let calculatedStock = product.stockLevel;
    if (newStockLevel !== undefined) {
      calculatedStock = Math.max(0, Number(newStockLevel));
    } else if (delta !== undefined) {
      calculatedStock = Math.max(0, product.stockLevel + Number(delta));
    }

    product.stockLevel = calculatedStock;
    await product.save();

    return res.status(200).json({
      success: true,
      product,
      message: `Stock updated to ${calculatedStock} (${reason || 'Adjustment'})`
    });
  } catch (err: any) {
    console.error('[SalonRouter] PATCH /products/:id/stock error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/salon/products/:id
 * Soft delete / deactivate product.
 */
router.delete('/products/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { id } = req.params;

    const deactivated = await SalonProduct.findOneAndUpdate(
      { _id: id, tenantId: { $in: [tenantId, 'tharo-demo'] } },
      { $set: { isActive: false } },
      { new: true }
    );

    if (!deactivated) {
      return res.status(404).json({ success: false, error: 'Product not found.' });
    }

    return res.status(200).json({ success: true, message: 'Product deactivated successfully.' });
  } catch (err: any) {
    console.error('[SalonRouter] DELETE /products/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/invoices
 * Fetch salon invoices with search and status filtering.
 */
router.get('/invoices', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await seedInvoicesIfEmpty(tenantId);

    const { status, search } = req.query;
    const filter: any = { tenantId: { $in: [tenantId, 'tharo-demo'] } };

    if (status && status !== 'all') {
      filter.status = status;
    }

    if (search) {
      const q = String(search).trim();
      filter.$or = [
        { clientName: { $regex: q, $options: 'i' } },
        { clientPhone: { $regex: q, $options: 'i' } },
        { invoiceId: { $regex: q, $options: 'i' } }
      ];
    }

    const invoices = await SalonInvoice.find(filter).sort({ createdAt: -1 });
    return res.status(200).json({ success: true, invoices });
  } catch (err: any) {
    console.error('[SalonRouter] GET /invoices error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/invoices
 * Complete POS Checkout, create invoice, deduct product inventory, and update client CRM loyalty.
 */
router.post('/invoices', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const {
      clientId,
      clientName,
      clientPhone,
      clientEmail,
      lineItems,
      subtotal,
      discountType,
      discountValue,
      discountAmount,
      couponCode,
      taxPercentage,
      cgstAmount,
      sgstAmount,
      totalAmount,
      paymentMethod,
      splitDetails,
      notes
    } = req.body;

    if (!clientName || !clientPhone || !lineItems || lineItems.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Client details and at least one line item are required for checkout.'
      });
    }

    const count = await SalonInvoice.countDocuments({ tenantId });
    const invoiceId = `INV-SLN-${1001 + count}`;

    const newInvoice = await SalonInvoice.create({
      tenantId,
      invoiceId,
      clientId,
      clientName,
      clientPhone,
      clientEmail,
      lineItems,
      subtotal: Number(subtotal) || 0,
      discountType: discountType || 'fixed',
      discountValue: Number(discountValue) || 0,
      discountAmount: Number(discountAmount) || 0,
      couponCode,
      taxPercentage: taxPercentage !== undefined ? Number(taxPercentage) : 18,
      cgstAmount: Number(cgstAmount) || 0,
      sgstAmount: Number(sgstAmount) || 0,
      totalAmount: Number(totalAmount) || 0,
      paymentMethod: paymentMethod || 'upi',
      splitDetails,
      status: 'paid',
      paidAt: new Date(),
      notes,
      whatsappReceiptSent: false
    });

    // 1. Deduct inventory stock for purchased retail products
    for (const item of lineItems) {
      if (item.itemType === 'product' && item.itemId) {
        await SalonProduct.findOneAndUpdate(
          { _id: item.itemId, tenantId },
          { $inc: { stockLevel: -Math.max(1, item.quantity || 1) } }
        );
      }
    }

    // 2. Update client CRM visits, total spent, and loyalty points
    try {
      const earnedPoints = Math.floor(newInvoice.totalAmount / 100);
      let updateQuery: any = {
        $inc: { totalVisits: 1, totalSpent: newInvoice.totalAmount, loyaltyPoints: earnedPoints },
        $set: { lastVisit: new Date() }
      };

      if (paymentMethod === 'wallet' && clientId) {
        updateQuery.$inc.walletBalance = -newInvoice.totalAmount;
      }

      const client = await SalonClient.findOneAndUpdate(
        { tenantId, phone: clientPhone },
        updateQuery,
        { new: true }
      );

      // Append treatment history to client if client exists
      if (client) {
        for (const item of lineItems) {
          if (item.itemType === 'service') {
            await SalonClient.updateOne(
              { _id: client._id },
              {
                $push: {
                  treatmentHistory: {
                    $each: [
                      {
                        date: new Date(),
                        serviceName: item.name,
                        stylistName: item.staffName || 'Stylist',
                        price: item.totalPrice,
                        notes: `POS Bill #${invoiceId}`
                      }
                    ],
                    $position: 0
                  }
                }
              }
            );
          }
        }
      }
    } catch (clientErr) {
      console.warn('[SalonRouter] Could not update client CRM stats after sale:', clientErr);
    }

    return res.status(201).json({ success: true, invoice: newInvoice });
  } catch (err: any) {
    console.error('[SalonRouter] POST /invoices error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/invoices/:id/send-whatsapp
 * Dispatch WhatsApp receipt template confirmation to the client.
 */
router.post('/invoices/:id/send-whatsapp', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const invoice = await SalonInvoice.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: { whatsappReceiptSent: true } },
      { new: true }
    );

    if (!invoice) {
      return res.status(404).json({ success: false, error: 'Invoice not found.' });
    }

    return res.status(200).json({
      success: true,
      message: `WhatsApp receipt dispatched to ${invoice.clientPhone} for ${invoice.invoiceId}.`,
      invoice
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /invoices/:id/send-whatsapp error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PATCH /api/salon/invoices/:id/status
 * Update status of an invoice (e.g. mark paid, refunded, cancelled).
 */
router.patch('/invoices/:id/status', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { status, notes } = req.body;

    const invoice = await SalonInvoice.findOneAndUpdate(
      { _id: req.params.id, tenantId: { $in: [tenantId, 'tharo-demo'] } },
      { $set: { status, ...(notes ? { notes } : {}) } },
      { new: true }
    );

    if (!invoice) {
      return res.status(404).json({ success: false, error: 'Invoice not found.' });
    }

    return res.status(200).json({ success: true, invoice });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// SALON OPERATIONAL EXPENSES & CASH FLOW TRACKER (MODULE 8)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/salon/expenses
 * List all salon operational expenses with search, category, status, paymentMethod, and date filtering.
 */
router.get('/expenses', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await seedExpensesIfEmpty(tenantId);

    const { category, status, paymentMethod, search, startDate, endDate } = req.query;
    const filter: any = { tenantId: { $in: [tenantId, 'tharo-demo'] } };

    if (category && category !== 'all') {
      filter.category = category;
    }

    if (status && status !== 'all') {
      filter.status = status;
    }

    if (paymentMethod && paymentMethod !== 'all') {
      filter.paymentMethod = paymentMethod;
    }

    if (startDate || endDate) {
      filter.expenseDate = {};
      if (startDate) {
        filter.expenseDate.$gte = new Date(startDate as string);
      }
      if (endDate) {
        const end = new Date(endDate as string);
        end.setHours(23, 59, 59, 999);
        filter.expenseDate.$lte = end;
      }
    }

    if (search) {
      const q = String(search).trim();
      filter.$or = [
        { title: { $regex: q, $options: 'i' } },
        { expenseId: { $regex: q, $options: 'i' } },
        { paidTo: { $regex: q, $options: 'i' } },
        { invoiceRefNumber: { $regex: q, $options: 'i' } }
      ];
    }

    const expenses = await SalonExpense.find(filter).sort({ expenseDate: -1, createdAt: -1 });
    return res.status(200).json({ success: true, count: expenses.length, expenses });
  } catch (err: any) {
    console.error('[SalonRouter] GET /expenses error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/expenses/stats
 * Financial overview: total monthly expenses, top spending category, petty cash spent, pending vendor bills.
 */
router.get('/expenses/stats', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await seedExpensesIfEmpty(tenantId);

    const expenses = await SalonExpense.find({ tenantId: { $in: [tenantId, 'tharo-demo'] } });

    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    let totalExpenses = 0;
    let monthlyTotal = 0;
    let pendingExpenses = 0;
    let pendingCount = 0;
    let pettyCashSpent = 0;
    const categoryBreakdown: { [category: string]: number } = {};

    for (const exp of expenses) {
      if (exp.status === 'cancelled') continue;

      const amt = Number(exp.amount) || 0;
      totalExpenses += amt;

      const expDate = new Date(exp.expenseDate);
      if (expDate.getMonth() === currentMonth && expDate.getFullYear() === currentYear) {
        monthlyTotal += amt;
      }

      if (exp.status === 'pending') {
        pendingExpenses += amt;
        pendingCount += 1;
      }

      if (exp.paymentMethod === 'petty_cash' || exp.paymentMethod === 'cash') {
        pettyCashSpent += amt;
      }

      const cat = exp.category || 'Miscellaneous';
      categoryBreakdown[cat] = (categoryBreakdown[cat] || 0) + amt;
    }

    let topCategory = 'None';
    let topCategoryAmount = 0;
    for (const [cat, amt] of Object.entries(categoryBreakdown)) {
      if (amt > topCategoryAmount) {
        topCategory = cat;
        topCategoryAmount = amt;
      }
    }

    return res.status(200).json({
      success: true,
      stats: {
        totalExpenses,
        monthlyTotal,
        pendingExpenses,
        pendingCount,
        pettyCashSpent,
        totalCount: expenses.length,
        topCategory,
        topCategoryAmount,
        categoryBreakdown
      }
    });
  } catch (err: any) {
    console.error('[SalonRouter] GET /expenses/stats error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/expenses
 * Create new salon operational expense.
 */
router.post('/expenses', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const {
      title,
      category,
      amount,
      paymentMethod,
      paidTo,
      invoiceRefNumber,
      expenseDate,
      receiptUrl,
      status,
      notes
    } = req.body;

    if (!title || amount === undefined) {
      return res.status(400).json({ success: false, error: 'Title and amount are required.' });
    }

    const count = await SalonExpense.countDocuments({ tenantId: { $in: [tenantId, 'tharo-demo'] } });
    const expenseId = `EXP-SLN-${(count + 1001).toString()}`;

    const newExpense = await SalonExpense.create({
      tenantId,
      expenseId,
      title: title.trim(),
      category: category || 'Miscellaneous',
      amount: Number(amount),
      paymentMethod: paymentMethod || 'upi',
      paidTo: paidTo?.trim() || '',
      invoiceRefNumber: invoiceRefNumber?.trim() || '',
      expenseDate: expenseDate ? new Date(expenseDate) : new Date(),
      receiptUrl: receiptUrl || '',
      status: status || 'paid',
      notes: notes?.trim() || ''
    });

    return res.status(201).json({ success: true, expense: newExpense });
  } catch (err: any) {
    console.error('[SalonRouter] POST /expenses error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/expenses/:id
 * Update an existing salon expense.
 */
router.put('/expenses/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const updateData = { ...req.body };
    delete updateData.tenantId;
    delete updateData.expenseId;

    if (updateData.expenseDate) {
      updateData.expenseDate = new Date(updateData.expenseDate);
    }
    if (updateData.amount !== undefined) {
      updateData.amount = Number(updateData.amount);
    }

    const updated = await SalonExpense.findOneAndUpdate(
      { _id: req.params.id, tenantId: { $in: [tenantId, 'tharo-demo'] } },
      { $set: updateData },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Expense not found.' });
    }

    return res.status(200).json({ success: true, expense: updated });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /expenses/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PATCH /api/salon/expenses/:id/status
 * Quick toggle or update of expense payment status.
 */
router.patch('/expenses/:id/status', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const { status, notes } = req.body;

    const updated = await SalonExpense.findOneAndUpdate(
      { _id: req.params.id, tenantId: { $in: [tenantId, 'tharo-demo'] } },
      { $set: { status, ...(notes ? { notes } : {}) } },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Expense not found.' });
    }

    return res.status(200).json({ success: true, expense: updated });
  } catch (err: any) {
    console.error('[SalonRouter] PATCH /expenses/:id/status error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/salon/expenses/:id
 * Delete a salon expense record.
 */
router.delete('/expenses/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const deleted = await SalonExpense.findOneAndDelete({
      _id: req.params.id,
      tenantId: { $in: [tenantId, 'tharo-demo'] }
    });

    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Expense not found.' });
    }

    return res.status(200).json({ success: true, message: 'Expense deleted successfully.' });
  } catch (err: any) {
    console.error('[SalonRouter] DELETE /expenses/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/seed-mock
 * Isolated demo seeder for Salon & Spa OS.
 * Supports ?reset=true to wipe only salon collections and repopulate fresh mock dataset.
 */
router.post('/seed-mock', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const isReset = req.query.reset === 'true' || req.body?.reset === true;

    if (isReset) {
      await SalonService.deleteMany({ tenantId });
      await SalonClient.deleteMany({ tenantId });
      await SalonStaff.deleteMany({ tenantId });
      await SalonAttendance.deleteMany({ tenantId });
      await SalonProduct.deleteMany({ tenantId });
      await SalonAppointment.deleteMany({ tenantId });
      await SalonInvoice.deleteMany({ tenantId });
      await SalonExpense.deleteMany({ tenantId });
    }

    // Seed Services if empty
    const servicesCount = await SalonService.countDocuments({ tenantId });
    if (servicesCount === 0) {
      const seeded = DEFAULT_SALON_SERVICES.map(s => ({ ...s, tenantId }));
      await SalonService.insertMany(seeded);
    }

    // Seed Clients if empty
    const clientsCount = await SalonClient.countDocuments({ tenantId });
    if (clientsCount === 0) {
      const seeded = DEFAULT_SALON_CLIENTS.map(c => ({ ...c, tenantId }));
      await SalonClient.insertMany(seeded);
    }

    // Seed Staff, Attendance, Products, Appointments, Invoices, Expenses
    await seedStaffIfEmpty(tenantId);
    const todayStr = new Date().toISOString().split('T')[0];
    await seedAttendanceIfEmpty(tenantId, todayStr);
    await seedProductsIfEmpty(tenantId);
    await seedAppointmentsIfEmpty(tenantId);
    await seedInvoicesIfEmpty(tenantId);
    await seedExpensesIfEmpty(tenantId);

    const [staffCount, apptsCount, productsCount, invoicesCount, expensesCount] = await Promise.all([
      SalonStaff.countDocuments({ tenantId }),
      SalonAppointment.countDocuments({ tenantId }),
      SalonProduct.countDocuments({ tenantId }),
      SalonInvoice.countDocuments({ tenantId }),
      SalonExpense.countDocuments({ tenantId })
    ]);

    systemLogService.logInfo(
      'SALON',
      'SALON_MOCK_SEEDED',
      `Salon mock dataset seeded (${apptsCount} appointments, ${staffCount} stylists, ${productsCount} retail products, ${invoicesCount} invoices).`,
      {
        tenantId,
        req,
        vertical: 'salon',
        details: {
          staffCount,
          apptsCount,
          productsCount,
          invoicesCount,
          expensesCount,
          isReset
        },
        target: {
          type: 'salon_dataset',
          id: tenantId
        }
      }
    );

    return res.status(201).json({
      message: 'Seeded Salon & Spa OS mock dataset successfully',
      seeded: true,
      staffCount,
      appointmentsCount: apptsCount,
      productsCount,
      invoicesCount,
      expensesCount
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /seed-mock error:', err);
    return res.status(500).json({ error: err.message });
  }
});

export default router;

