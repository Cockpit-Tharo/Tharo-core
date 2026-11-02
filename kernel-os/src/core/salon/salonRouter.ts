import { Router, Request, Response } from 'express';
import SalonService from '../../models/salon/SalonService';
import SalonClient from '../../models/salon/SalonClient';
import SalonAppointment from '../../models/salon/SalonAppointment';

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
    name: 'Beard Sculpt & Charcoal Steam',
    category: 'Bridal & Grooming',
    description: 'Straight razor outline, hot towel steam therapy, and organic beard oil treatment.',
    durationMinutes: 30,
    price: 550,
    costPrice: 40,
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

    const query: any = { tenantId, isActive: true };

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

    let services = await SalonService.find(query).sort({ category: 1, name: 1 });

    if (services.length === 0 && (!category || category === 'All') && !search) {
      const seeded = DEFAULT_SALON_SERVICES.map(s => ({ ...s, tenantId }));
      services = await SalonService.insertMany(seeded);
    }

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

    const query: any = { tenantId };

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

    let clients = await SalonClient.find(query).sort({ updatedAt: -1 });

    // Auto-seed default clients if none exist
    if (clients.length === 0 && (!segment || segment === 'All') && !search) {
      const seeded = DEFAULT_SALON_CLIENTS.map(c => ({ ...c, tenantId }));
      clients = await SalonClient.insertMany(seeded);
    }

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
router.get('/stylists', async (_req: Request, res: Response) => {
  return res.status(200).json({
    success: true,
    stylists: DEFAULT_SALON_STYLISTS
  });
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

export default router;
