import { DemoDatasetSize, isSmallSeedMode, normalizeDemoSize } from '../tenant/Tenant';
import { isDemoTenantId } from '../salon/salonHelpers';
import { seedSharedOsMessaging } from './sharedOsSeed';
import SalonService from '../../models/salon/SalonService';
import SalonClient from '../../models/salon/SalonClient';
import SalonStaff from '../../models/salon/SalonStaff';
import SalonAttendance from '../../models/salon/SalonAttendance';
import SalonPayroll from '../../models/salon/SalonPayroll';
import { ensureStaffStatutoryFields } from '../salon/salonStaffPayrollEngine';
import SalonProduct from '../../models/salon/SalonProduct';
import SalonInventoryBatch from '../../models/salon/SalonInventoryBatch';
import SalonInventorySettings from '../../models/salon/SalonInventorySettings';
import SalonPurchaseOrder from '../../models/salon/SalonPurchaseOrder';
import SalonStockAudit from '../../models/salon/SalonStockAudit';
import SalonStockMovement from '../../models/salon/SalonStockMovement';
import SalonSupplier from '../../models/salon/SalonSupplier';
import SalonCoupon from '../../models/salon/SalonCoupon';
import SalonGiftCard from '../../models/salon/SalonGiftCard';
import SalonCashShift from '../../models/salon/SalonCashShift';
import SalonInvoice from '../../models/salon/SalonInvoice';
import SalonExpense from '../../models/salon/SalonExpense';
import SalonWaitlist from '../../models/salon/SalonWaitlist';
import SalonPackageTemplate from '../../models/salon/SalonPackage';
import SalonSettings from '../../models/salon/SalonSettings';
import { SalonFormTemplate, SalonFormSubmission } from '../../models/salon/SalonDigitalForm';
import SalonAppointment from '../../models/salon/SalonAppointment';
import {
  DEFAULT_INVENTORY_SETTINGS,
  calculateBatchHierarchy,
  inferNetContentFromVolume,
  round2,
  round4,
} from '../salon/salonInventoryAccounting';

export interface SalonSeedSummary {
  size: DemoDatasetSize;
  servicesCount: number;
  clientsCount: number;
  staffCount: number;
  attendanceCount: number;
  productsCount: number;
  appointmentsCount: number;
  invoicesCount: number;
  expensesCount: number;
  waitlistCount: number;
  packagesCount: number;
  formTemplatesCount: number;
  formSubmissionsCount: number;
}

export async function seedSalonDataset(
  tenantId: string,
  rawSize: DemoDatasetSize = 'medium',
  reset = true,
  options: { preserveBranches?: boolean } = {}
): Promise<SalonSeedSummary> {
  const size = normalizeDemoSize(rawSize, 'medium');
  const targetCount = size === 'medium' ? 10 : 100;
  const demo = await isDemoTenantId(tenantId);
  const preserveBranches = options.preserveBranches ?? !demo;
  const tenantIdsToClean = demo ? Array.from(new Set([tenantId, 'tharo-demo'])) : [tenantId];

  if (reset) {
    for (const tid of tenantIdsToClean) {
      clearSecondarySalonBranchSeedCache(tid);
    }
    const cleanOps: Promise<any>[] = [
      SalonService.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonClient.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonStaff.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonAttendance.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonPayroll.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonProduct.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonInventoryBatch.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonAppointment.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonInvoice.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonExpense.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonWaitlist.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonPackageTemplate.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonFormSubmission.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonFormTemplate.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonPurchaseOrder.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonStockAudit.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonStockMovement.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonSupplier.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonCoupon.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonGiftCard.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
      SalonCashShift.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
    ];
    if (!preserveBranches) {
      cleanOps.push(
        SalonInventorySettings.deleteMany({ tenantId: { $in: tenantIdsToClean } }),
        SalonSettings.deleteMany({ tenantId: { $in: tenantIdsToClean } })
      );
    }
    await Promise.all(cleanOps);
  }

  // 1. Seed Shared OS Customers/Messages/Templates/Campaigns/Workflows/Roles (0 / 10 / 100 each)
  await seedSharedOsMessaging(tenantId, 'salon', size, reset);

  if (size === 'no_data') {
    return {
      size,
      servicesCount: 0,
      clientsCount: 0,
      staffCount: 0,
      attendanceCount: 0,
      productsCount: 0,
      appointmentsCount: 0,
      invoicesCount: 0,
      expensesCount: 0,
      waitlistCount: 0,
      packagesCount: 0,
      formTemplatesCount: 0,
      formSubmissionsCount: 0
    };
  }

  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];
  const slotTime = (dayOffset: number, hr: number, mn: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + dayOffset);
    d.setHours(hr, mn, 0, 0);
    return d;
  };

  // 2. Salon Settings (main, branch_juhu, branch_powai) & Singleton SalonInventorySettings upsert
  const branchSettingsCatalog = [
    {
      branchId: 'main',
      branchName: 'Aura Flagship Salon & Spa (Bandra)',
      gstin: '27AABCA8124K1Z2',
      address: '14th Road, Khar-Bandra West, Mumbai 400050',
      weeklyOffDays: [] as number[],
      holidays: [{ date: slotTime(14, 0, 0).toISOString().split('T')[0], name: 'Annual Studio Retreat' }],
      googleProfile: {
        businessName: 'Aura Flagship Salon & Spa',
        placeId: 'ChIJ_aura_bandra_01',
        rating: 4.9,
        reviewCount: 428,
        directCount: 96,
        mapsUrl: 'https://maps.google.com/?q=Aura+Salon+Bandra',
        reviewUrl: 'https://g.page/r/aura-bandra/review',
        lastSyncedAt: now
      }
    },
    {
      branchId: 'branch_juhu',
      branchName: 'Aura Boutique & Bridal Lounge (Juhu)',
      gstin: '27AABCA8124K1Z2',
      address: 'Juhu Tara Road, Next to JW Marriott, Mumbai 400049',
      weeklyOffDays: [1],
      holidays: [],
      googleProfile: {
        businessName: 'Aura Bridal Lounge Juhu',
        placeId: 'ChIJ_aura_juhu_02',
        rating: 4.8,
        reviewCount: 215,
        directCount: 44,
        mapsUrl: 'https://maps.google.com/?q=Aura+Juhu',
        reviewUrl: 'https://g.page/r/aura-juhu/review',
        lastSyncedAt: now
      }
    },
    {
      branchId: 'branch_powai',
      branchName: 'Aura Express Nail & Brow Bar (Powai)',
      gstin: '27AABCA8124K1Z2',
      address: 'Hiranandani Gardens, Galleria Arcade, Mumbai 400076',
      weeklyOffDays: [],
      holidays: [],
      googleProfile: {
        businessName: 'Aura Express Powai',
        placeId: 'ChIJ_aura_powai_03',
        rating: 4.7,
        reviewCount: 164,
        directCount: 31,
        mapsUrl: 'https://maps.google.com/?q=Aura+Powai',
        reviewUrl: 'https://g.page/r/aura-powai/review',
        lastSyncedAt: now
      }
    }
  ];
  const secondaryCatalogSettings = [
    {
      branchId: 'branch_sal_calicut',
      branchName: 'Aura Luxury Salon Calicut',
      gstin: '32AABCA5555F1Z1',
      address: 'RP Mall, Mavoor Road, Calicut, Kerala',
      weeklyOffDays: [] as number[],
      holidays: [{ date: slotTime(14, 0, 0).toISOString().split('T')[0], name: 'Annual Studio Retreat' }],
      googleProfile: {
        businessName: 'Aura Luxury Salon Calicut',
        placeId: 'ChIJ_aura_calicut_01',
        rating: 4.9,
        reviewCount: 428,
        directCount: 96,
        mapsUrl: 'https://maps.google.com/?q=Aura+Salon+Calicut',
        reviewUrl: 'https://g.page/r/aura-calicut/review',
        lastSyncedAt: now
      }
    },
    {
      branchId: 'branch_sal_kochi',
      branchName: 'Aura Luxury Spa Kochi',
      gstin: '32AABCA5555F1Z1',
      address: 'Lulu Mall Road, Edappally, Kochi, Kerala',
      weeklyOffDays: [] as number[],
      holidays: [],
      googleProfile: {
        businessName: 'Aura Luxury Spa Kochi',
        placeId: 'ChIJ_aura_kochi_02',
        rating: 4.8,
        reviewCount: 215,
        directCount: 44,
        mapsUrl: 'https://maps.google.com/?q=Aura+Spa+Kochi',
        reviewUrl: 'https://g.page/r/aura-kochi/review',
        lastSyncedAt: now
      }
    },
    {
      branchId: 'branch_sal_bangalore',
      branchName: 'Aura Studio Bangalore',
      gstin: '29AABCA5555F1Z2',
      address: '100ft Road, Koramangala, Bangalore, Karnataka',
      weeklyOffDays: [] as number[],
      holidays: [],
      googleProfile: {
        businessName: 'Aura Studio Bangalore',
        placeId: 'ChIJ_aura_bangalore_03',
        rating: 4.8,
        reviewCount: 164,
        directCount: 31,
        mapsUrl: 'https://maps.google.com/?q=Aura+Studio+Bangalore',
        reviewUrl: 'https://g.page/r/aura-bangalore/review',
        lastSyncedAt: now
      }
    }
  ];
  const settingsToUpsert = [
    ...(size === 'medium' ? branchSettingsCatalog.slice(0, 2) : branchSettingsCatalog),
    ...secondaryCatalogSettings,
  ];
  if (!preserveBranches) {
    for (const s of settingsToUpsert) {
      await SalonSettings.findOneAndUpdate(
        { tenantId, branchId: s.branchId },
        { $set: { ...s, tenantId } },
        { upsert: true, new: true }
      );
    }
  } else {
    const existingBranchCount = await SalonSettings.countDocuments({ tenantId });
    if (existingBranchCount === 0) {
      const s = branchSettingsCatalog[0];
      await SalonSettings.findOneAndUpdate(
        { tenantId, branchId: 'main' },
        { $setOnInsert: { ...s, branchId: 'main', isPrimary: true, tenantId } },
        { upsert: true, new: true }
      );
    }
  }

  await SalonInventorySettings.findOneAndUpdate(
    { tenantId, branchId: 'main' },
    {
      $setOnInsert: {
        tenantId,
        branchId: 'main',
        ...DEFAULT_INVENTORY_SETTINGS,
      }
    },
    { upsert: true, new: true }
  );

  // All operational records target the active flagship studio ('main') so default Salon views always render 10 / 100
  const branchId = 'main';

  // 3. Salon Services (10 in medium, 100 in large)
  const serviceCatalog = [
    { name: 'Precision Layer Cut & Blow Dry', category: 'Haircuts & Styling', description: 'Tailored section cutting, wash, and blowout finish.', durationMinutes: 45, price: 950, costPrice: 50, commissionRate: 20, bufferTimeMinutes: 5, isActive: true },
    { name: 'Classic Scissor Cut & Texture Beard Trim', category: 'Haircuts & Styling', description: 'Shear taper, fade edgework, and soothing mist.', durationMinutes: 40, price: 750, costPrice: 40, commissionRate: 20, bufferTimeMinutes: 5, isActive: true },
    { name: 'French Balayage & Gloss Toner', category: 'Hair Color & Balayage', description: 'Freehand dimensional color painting with ammonia-free gloss.', durationMinutes: 120, price: 4500, costPrice: 650, commissionRate: 18, bufferTimeMinutes: 10, isActive: true },
    { name: 'Express Root Touch-Up & Color Lock', category: 'Hair Color & Balayage', description: 'Complete grey coverage touch-up with post-color seal.', durationMinutes: 45, price: 1650, costPrice: 200, commissionRate: 15, bufferTimeMinutes: 5, isActive: true },
    { name: 'Hydra-Gloss Keratin Spa & Smoothing', category: 'Keratin & Hair Spa', description: 'Formaldehyde-free nano-keratin smoothing treatment.', durationMinutes: 90, price: 3800, costPrice: 480, commissionRate: 20, bufferTimeMinutes: 10, isActive: true },
    { name: 'Moroccan Oil Hydrating Hair Spa', category: 'Keratin & Hair Spa', description: 'Deep argan oil scalp massage and botanical steam mask.', durationMinutes: 60, price: 1800, costPrice: 250, commissionRate: 15, bufferTimeMinutes: 5, isActive: true },
    { name: 'Hydra-Oxygen Glow Facial', category: 'Facial & Skin Aesthetics', description: 'Multi-step ultrasonic extraction and peptide cryo-infusion.', durationMinutes: 75, price: 2800, costPrice: 400, commissionRate: 18, bufferTimeMinutes: 10, isActive: true },
    { name: 'Bridal HD Airbrush Makeup & Royal Hairdo', category: 'Bridal & Makeup', description: 'Sweatproof airbrush finish, lash styling, and saree drape.', durationMinutes: 150, price: 14500, costPrice: 1800, commissionRate: 25, bufferTimeMinutes: 15, isActive: true },
    { name: 'Russian Manicure & BIAB Gel Overlay', category: 'Nail Studio & Lashes', description: 'E-file cuticle refinement with builder-in-a-bottle gel finish.', durationMinutes: 60, price: 1950, costPrice: 240, commissionRate: 18, bufferTimeMinutes: 5, isActive: true },
    { name: 'Aroma Spa Pedicure & Reflexology', category: 'Spa & Body', description: 'Essential oil soak, foot exfoliation, and reflexology.', durationMinutes: 60, price: 1500, costPrice: 180, commissionRate: 15, bufferTimeMinutes: 5, isActive: true }
  ];
  const servicesToSeed: any[] = [];
  for (let i = 0; i < targetCount; i++) {
    const src = serviceCatalog[i % serviceCatalog.length];
    servicesToSeed.push({
      ...src,
      name: i < serviceCatalog.length ? src.name : `${src.name} — Signature #${i + 1}`,
      price: src.price + (i < serviceCatalog.length ? 0 : (i % 5) * 150),
      tenantId,
      branchId
    });
  }
  const insertedServices = await SalonService.insertMany(servicesToSeed);

  // 4. Salon Staff (10 in medium, 100 in large)
  const staffCatalog = [
    { tenantId, branchId, name: 'Zoya Khan', phone: '+919820009001', email: 'zoya.khan@aurasalon.in', role: 'Creative Director & Master Colorist', chairNumber: 'Station 1', specialties: ['Balayage', 'Bridal Styling', 'Precision Cuts'], commissionRate: 22, salaryBase: 42000, status: 'in_chair' as const, rating: 4.9, avatarColor: 'teal', shiftHours: { start: '10:00', end: '20:00' }, isActive: true },
    { tenantId, branchId, name: 'Rahul Verma', phone: '+919820009002', email: 'rahul.v@aurasalon.in', role: 'Senior Barber & Grooming Specialist', chairNumber: 'Station 2', specialties: ['Classic Cuts', 'Beard Sculpting'], commissionRate: 18, salaryBase: 26000, status: 'available' as const, rating: 4.8, avatarColor: 'blue', shiftHours: { start: '10:00', end: '20:00' }, isActive: true },
    { tenantId, branchId, name: 'Priya Nair', phone: '+919820009003', email: 'priya.n@aurasalon.in', role: 'Lead Aesthetician & Skin Therapist', chairNumber: 'Spa Suite 1', specialties: ['Hydra-Facials', 'Microdermabrasion'], commissionRate: 18, salaryBase: 30000, status: 'available' as const, rating: 4.8, avatarColor: 'indigo', shiftHours: { start: '09:30', end: '19:30' }, isActive: true },
    { tenantId, branchId, name: 'Meera Thomas', phone: '+919820009004', email: 'meera.t@aurasalon.in', role: 'Keratin & Smoothing Expert', chairNumber: 'Station 3', specialties: ['Nano Keratin', 'Hair Spa'], commissionRate: 20, salaryBase: 28000, status: 'break' as const, rating: 4.8, avatarColor: 'amber', shiftHours: { start: '10:30', end: '20:30' }, isActive: true },
    { tenantId, branchId, name: 'Ananya Sengupta', phone: '+919820009005', email: 'ananya.nail@aurasalon.in', role: 'Nail Artist & Lash Technician', chairNumber: 'Nail Bar 1', specialties: ['Russian Manicure', 'Volume Lashes'], commissionRate: 18, salaryBase: 25000, status: 'off_duty' as const, rating: 4.9, avatarColor: 'rose', shiftHours: { start: '11:00', end: '21:00' }, isActive: true },
    { tenantId, branchId, name: 'Kabir Shaikh', phone: '+919820009006', email: 'kabir.s@aurasalon.in', role: 'Senior Hair Stylist', chairNumber: 'Station 4', specialties: ['Textured Layers', 'Blowouts'], commissionRate: 18, salaryBase: 27000, status: 'available' as const, rating: 4.7, avatarColor: 'emerald', shiftHours: { start: '10:00', end: '20:00' }, isActive: true },
    { tenantId, branchId, name: 'Neha Chawla', phone: '+919820009007', email: 'neha.c@aurasalon.in', role: 'Bridal Makeup Director', chairNumber: 'Bridal Studio 1', specialties: ['Airbrush HD', 'Saree Draping'], commissionRate: 24, salaryBase: 38000, status: 'in_chair' as const, rating: 4.9, avatarColor: 'violet', shiftHours: { start: '09:00', end: '19:00' }, isActive: true },
    { tenantId, branchId, name: 'Sana Merchant', phone: '+919820009008', email: 'sana.m@aurasalon.in', role: 'Nail Extension Specialist', chairNumber: 'Nail Bar 2', specialties: ['BIAB Overlay', 'Chrome Art'], commissionRate: 18, salaryBase: 24000, status: 'available' as const, rating: 4.8, avatarColor: 'pink', shiftHours: { start: '11:00', end: '21:00' }, isActive: true },
    { tenantId, branchId, name: 'Devika Joshi', phone: '+919820009009', email: 'devika.j@aurasalon.in', role: 'Holistic Spa Therapist', chairNumber: 'Spa Suite 2', specialties: ['Hot Stone', 'Reflexology'], commissionRate: 18, salaryBase: 26000, status: 'break' as const, rating: 4.8, avatarColor: 'cyan', shiftHours: { start: '10:00', end: '20:00' }, isActive: true },
    { tenantId, branchId, name: 'Riya Chatterjee', phone: '+919820009010', email: 'riya.c@aurasalon.in', role: 'Color Technician', chairNumber: 'Station 5', specialties: ['Babylights', 'Gloss Toning'], commissionRate: 16, salaryBase: 23000, status: 'available' as const, rating: 4.7, avatarColor: 'amber', shiftHours: { start: '10:30', end: '20:30' }, isActive: true }
  ];
  const staffStatuses = ['available', 'in_chair', 'break', 'off_duty'] as const;
  const staffToSeed: any[] = [...staffCatalog];
  while (staffToSeed.length < targetCount) {
    const i = staffToSeed.length;
    const src = staffCatalog[i % staffCatalog.length];
    staffToSeed.push({
      tenantId,
      branchId,
      name: `Stylist Specialist #${i + 1}`,
      phone: `+9198200${String(9001 + i).padStart(5, '0')}`,
      email: `stylist${i + 1}@aurasalon.in`,
      role: src.role,
      chairNumber: `Station ${(i % 12) + 1}`,
      specialties: src.specialties,
      commissionRate: src.commissionRate,
      salaryBase: src.salaryBase,
      status: staffStatuses[i % staffStatuses.length],
      rating: 4.8,
      avatarColor: src.avatarColor,
      shiftHours: { start: '10:00', end: '20:00' },
      isActive: true
    });
  }
  const insertedStaff = await SalonStaff.insertMany(staffToSeed.slice(0, targetCount));
  await ensureStaffStatutoryFields(insertedStaff);

  // 5. Salon Attendance (10 in medium, 100 in large; 1 per seeded staff member on todayStr -> unique { tenantId, date, staffId })
  const attStatuses: Array<'Present' | 'Late' | 'Half_Day' | 'On_Leave' | 'Absent'> = ['Present', 'Present', 'Late', 'Half_Day', 'On_Leave', 'Absent'];
  const attendanceDocs = insertedStaff.map((st: any, idx: number) => ({
    tenantId,
    branchId,
    staffId: String(st._id),
    staffName: st.name,
    staffRole: st.role,
    date: todayStr,
    checkInTime: idx % 6 < 4 ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 30 + (idx % 4) * 10) : undefined,
    status: attStatuses[idx % attStatuses.length],
    workingHours: idx % 6 === 3 ? 4.5 : idx % 6 >= 4 ? 0 : 8.5,
    notes: idx % 6 === 4 ? 'Approved weekly leave' : idx % 6 === 2 ? 'Checked in 18 mins late' : 'On floor'
  }));
  await SalonAttendance.insertMany(attendanceDocs);

  // 6. Salon Clients (10 in medium, 100 in large)
  const baseClients = [
    { tenantId, branchId, name: 'Kavita Sundaram', phone: '+919820002001', email: 'kavita.sundaram@example.in', gender: 'female' as const, dateOfBirth: '1994-05-14', segment: 'Regular' as const, membershipTier: 'None' as const, loyaltyPoints: 640, walletBalance: 1200, totalVisits: 9, totalSpent: 28400, lastVisit: now, preferredStylist: 'Zoya Khan', colorFormulaNotes: "L'Oreal Majirel 7.1 + 20 Vol", tags: ['salon', 'balayage'], treatmentHistory: [{ date: slotTime(-25, 11, 0), serviceName: 'French Balayage & Gloss Toner', stylistName: 'Zoya Khan', price: 4500, colorFormula: 'Majirel 7.1 + 20 Vol' }] },
    { tenantId, branchId, name: 'Ananya Sharma', phone: '+919820002002', email: 'ananya.sharma@example.in', gender: 'female' as const, dateOfBirth: '1997-09-22', segment: 'VIP' as const, membershipTier: 'Gold' as const, loyaltyPoints: 1420, walletBalance: 3500, totalVisits: 14, totalSpent: 46200, lastVisit: slotTime(-4, 12, 0), preferredStylist: 'Priya Nair', colorFormulaNotes: 'Facial & cryo serum rituals only', tags: ['salon', 'vip', 'facial'], packages: [{ name: 'Glow Facial Quarterly Membership', totalSessions: 4, remainingSessions: 2, discountPercentage: 20, purchasedAt: slotTime(-55, 10, 0), expiryDate: slotTime(5, 10, 0), isActive: true }] },
    { tenantId, branchId, name: 'Rohan Deshmukh', phone: '+919820002003', email: 'rohan.d@example.in', gender: 'male' as const, dateOfBirth: '1996-11-08', segment: 'Regular' as const, membershipTier: 'Silver' as const, loyaltyPoints: 480, walletBalance: 500, totalVisits: 6, totalSpent: 9400, lastVisit: slotTime(-10, 15, 0), preferredStylist: 'Rahul Verma', patchTestAlert: 'Mild scalp sensitivity to ammonia dyes', tags: ['salon', 'grooming'] },
    { tenantId, branchId, name: 'Deepika Patel', phone: '+919820002004', email: 'deepika.p@example.in', gender: 'female' as const, dateOfBirth: '1992-03-19', segment: 'VIP' as const, membershipTier: 'Platinum' as const, loyaltyPoints: 3250, walletBalance: 8500, totalVisits: 18, totalSpent: 94500, lastVisit: slotTime(-2, 14, 0), preferredStylist: 'Zoya Khan', tags: ['salon', 'bridal', 'platinum'], packages: [{ name: 'Bridal Radiance & Wellness Ritual', totalSessions: 5, remainingSessions: 3, discountPercentage: 25, purchasedAt: slotTime(-78, 10, 0), expiryDate: slotTime(11, 10, 0), isActive: true }] },
    { tenantId, branchId, name: 'Vikram Malhotra', phone: '+919820002005', email: 'vikram.m@example.in', gender: 'male' as const, dateOfBirth: '1999-07-03', segment: 'New' as const, membershipTier: 'None' as const, loyaltyPoints: 120, walletBalance: 0, totalVisits: 1, totalSpent: 1500, preferredStylist: 'Rahul Verma', tags: ['salon', 'new'] },
    { tenantId, branchId, name: 'Meenakshi Iyer', phone: '+919820002006', email: 'meenakshi.i@example.in', gender: 'female' as const, dateOfBirth: '1989-12-11', segment: 'At-Risk' as const, membershipTier: 'Silver' as const, loyaltyPoints: 390, walletBalance: 400, totalVisits: 4, totalSpent: 15200, lastVisit: slotTime(-62, 11, 0), preferredStylist: 'Meera Thomas', tags: ['salon', 'keratin', 'at_risk'] },
    { tenantId, branchId, name: 'Shruti Kulkarni', phone: '+919820002007', email: 'shruti.k@example.in', gender: 'other' as const, dateOfBirth: '2001-04-28', segment: 'Inactive' as const, membershipTier: 'None' as const, loyaltyPoints: 80, walletBalance: 0, totalVisits: 2, totalSpent: 3900, lastVisit: slotTime(-120, 14, 0), preferredStylist: 'Ananya Sengupta', tags: ['salon', 'nails'] },
    { tenantId, branchId, name: 'Neha Singhania', phone: '+919820002008', email: 'neha.s@example.in', gender: 'female' as const, dateOfBirth: '1995-08-17', segment: 'Regular' as const, membershipTier: 'Gold' as const, loyaltyPoints: 890, walletBalance: 2200, totalVisits: 8, totalSpent: 21400, lastVisit: slotTime(-7, 13, 0), preferredStylist: 'Zoya Khan', tags: ['salon', 'color'] }
  ];
  const segments = ['VIP', 'Regular', 'New', 'At-Risk', 'Inactive'] as const;
  const tiers = ['None', 'Silver', 'Gold', 'Platinum'] as const;
  const clientGenders = ['female', 'male', 'other'] as const;
  const clientsList: any[] = [...baseClients];
  while (clientsList.length < targetCount) {
    const i = clientsList.length;
    const idxStr = String(2001 + i).padStart(4, '0');
    const st = insertedStaff[i % insertedStaff.length];
    clientsList.push({
      tenantId,
      branchId,
      name: `Aura Client #${i + 1}`,
      phone: `+91982000${idxStr}`,
      email: `client.${i + 1}@example.in`,
      gender: clientGenders[i % clientGenders.length],
      dateOfBirth: `${1982 + (i % 24)}-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 26) + 1).padStart(2, '0')}`,
      segment: segments[i % segments.length],
      membershipTier: tiers[i % tiers.length],
      loyaltyPoints: 100 + (i % 15) * 180,
      walletBalance: i % 3 === 0 ? 1500 : 0,
      totalVisits: 1 + (i % 16),
      totalSpent: 1500 + (i % 14) * 3200,
      lastVisit: slotTime(-(i % 45), 12, 0),
      preferredStylist: st.name,
      tags: ['salon', segments[i % segments.length].toLowerCase()]
    });
  }
  const insertedClients = await SalonClient.insertMany(clientsList.slice(0, targetCount));

  // 7. Salon Products (10 in medium, 100 in large; Professional_Supply backbar STRICTLY commissionRate: 0)
  const baseProducts = [
    {
      tenantId, branchId, name: 'MoroccanOil Treatment Original (100ml)', sku: 'MOR-TRT-100',
      category: 'Retail' as const, subCategory: 'Hair Care', brand: 'Moroccanoil', volume: '100ml',
      unitOfMeasure: 'bottle' as const, netContentValue: 100, contentUnit: 'ml' as const, defaultPiecesPerBatch: 6,
      stockLevel: 18, lowStockThreshold: 4, parLevel: 24, mrp: 3800, sellingPrice: 3600, price: 3600, costPrice: 2350,
      costPerContentUnit: 23.5, activeBatchCount: 2, totalBatchValue: 42300, commissionRate: 10,
      batchNumber: 'MOR-LOT-24A', expiryDate: slotTime(160, 0, 0),
      stockHistory: [{ date: now, type: 'restock' as const, delta: 18, previousStock: 0, newStock: 18, reason: 'Initial studio batches (3×6 pcs)' }],
      isActive: true,
    },
    {
      tenantId, branchId, name: "L'Oreal Majirel 20 Vol Oxydant Developer (1000ml)", sku: 'OXY-DEV-020',
      category: 'Professional_Supply' as const, subCategory: 'Color & Developer', brand: "L'Oreal Professional", volume: '1000ml',
      unitOfMeasure: 'bottle' as const, netContentValue: 1000, contentUnit: 'ml' as const, defaultPiecesPerBatch: 6,
      stockLevel: 3, lowStockThreshold: 5, parLevel: 18, mrp: 0, sellingPrice: 0, price: 0, costPrice: 780,
      costPerContentUnit: 0.78, activeBatchCount: 1, totalBatchValue: 2340, commissionRate: 0,
      batchNumber: 'LOR-OXY-014', expiryDate: slotTime(14, 0, 0), isActive: true,
    },
    {
      tenantId, branchId, name: 'Olaplex No. 4 Bond Maintenance Shampoo (250ml)', sku: 'OLA-NO4-250',
      category: 'Retail' as const, subCategory: 'Hair Care', brand: 'Olaplex', volume: '250ml',
      unitOfMeasure: 'bottle' as const, netContentValue: 250, contentUnit: 'ml' as const, defaultPiecesPerBatch: 6,
      stockLevel: 2, lowStockThreshold: 5, parLevel: 18, mrp: 3100, sellingPrice: 2950, price: 2950, costPrice: 1850,
      costPerContentUnit: 7.4, activeBatchCount: 1, totalBatchValue: 3700, commissionRate: 12,
      batchNumber: 'OLA-4B-09', autoRestockEnabled: true, autoRestockQuantity: 12, autoRestockInterval: 'biweekly' as const,
      expiryDate: slotTime(180, 0, 0), isActive: true,
    },
    {
      tenantId, branchId, name: 'Wella Blondor Multi-Blonde Lightening Powder (800g)', sku: 'WEL-BLN-800',
      category: 'Professional_Supply' as const, subCategory: 'Color & Developer', brand: 'Wella Professionals', volume: '800g',
      unitOfMeasure: 'pack' as const, netContentValue: 800, contentUnit: 'g' as const, defaultPiecesPerBatch: 4,
      stockLevel: 2, lowStockThreshold: 4, parLevel: 12, mrp: 0, sellingPrice: 0, price: 0, costPrice: 2900,
      costPerContentUnit: 3.625, activeBatchCount: 1, totalBatchValue: 5800, commissionRate: 0,
      batchNumber: 'WEL-BLN-22', autoRestockEnabled: true, autoRestockQuantity: 6, autoRestockInterval: 'monthly' as const,
      expiryDate: slotTime(22, 0, 0), isActive: true,
    },
    {
      tenantId, branchId, name: 'Dyson Supersonic Wide-Tooth Comb Attachment', sku: 'DYS-ATT-001',
      category: 'Retail' as const, subCategory: 'Sanitization & Tools', brand: 'Dyson Pro', volume: '1 Unit',
      unitOfMeasure: 'pcs' as const, netContentValue: 1, contentUnit: 'pcs' as const, defaultPiecesPerBatch: 5,
      stockLevel: 0, lowStockThreshold: 3, parLevel: 10, mrp: 1990, sellingPrice: 1800, price: 1800, costPrice: 1100,
      costPerContentUnit: 1100, activeBatchCount: 0, totalBatchValue: 0, commissionRate: 8,
      autoRestockEnabled: true, autoRestockQuantity: 10, autoRestockInterval: 'weekly' as const, isActive: true,
    },
    {
      tenantId, branchId, name: 'O3+ Seaweed Cryo Facial Peel Kit (500ml)', sku: 'O3-SWD-500',
      category: 'Professional_Supply' as const, subCategory: 'Skin & Facial', brand: 'O3+ Professional', volume: '500ml',
      unitOfMeasure: 'bottle' as const, netContentValue: 500, contentUnit: 'ml' as const, defaultPiecesPerBatch: 6,
      stockLevel: 9, lowStockThreshold: 3, parLevel: 18, mrp: 0, sellingPrice: 0, price: 0, costPrice: 2300,
      costPerContentUnit: 4.6, activeBatchCount: 2, totalBatchValue: 20700, commissionRate: 0,
      batchNumber: 'O3-CRYO-09', expiryDate: slotTime(9, 0, 0), isActive: true,
    },
    {
      tenantId, branchId, name: 'Rica White Chocolate Liposoluble Wax (800ml)', sku: 'RIC-WAX-012',
      category: 'Professional_Supply' as const, subCategory: 'Wax & Depilatory', brand: 'Rica Italy', volume: '800ml',
      unitOfMeasure: 'pack' as const, netContentValue: 800, contentUnit: 'ml' as const, defaultPiecesPerBatch: 6,
      stockLevel: 14, lowStockThreshold: 4, parLevel: 24, mrp: 0, sellingPrice: 0, price: 0, costPrice: 920,
      costPerContentUnit: 1.15, activeBatchCount: 2, totalBatchValue: 12880, commissionRate: 0,
      batchNumber: 'RIC-WC-112', isActive: true,
    },
    {
      tenantId, branchId, name: 'The Man Company Beard Sculpt Matte Wax (50g)', sku: 'BRD-WAX-050',
      category: 'Retail' as const, subCategory: "Men's Grooming", brand: 'The Man Company', volume: '50g',
      unitOfMeasure: 'pcs' as const, netContentValue: 50, contentUnit: 'g' as const, defaultPiecesPerBatch: 12,
      stockLevel: 16, lowStockThreshold: 4, parLevel: 24, mrp: 799, sellingPrice: 750, price: 750, costPrice: 320,
      costPerContentUnit: 6.4, activeBatchCount: 2, totalBatchValue: 5120, commissionRate: 15,
      batchNumber: 'TMC-WAX-50',
      stockHistory: [{ date: now, type: 'pos_sale' as const, delta: -2, previousStock: 18, newStock: 16, reason: 'POS Checkout INV-SLN-2026-002' }],
      isActive: true,
    },
  ];
  const restockIntervals = ['none', 'weekly', 'biweekly', 'monthly'] as const;
  const productsToSeed: any[] = [...baseProducts];
  while (productsToSeed.length < targetCount) {
    const i = productsToSeed.length;
    const isBackbar = i % 2 === 1;
    const unitCost = 600 + (i % 5) * 220;
    const stock = i % 6 === 0 ? 1 : 8 + (i % 14);
    const pcsPerBatch = isBackbar ? 6 : 12;
    const netVal = isBackbar ? 1000 : 150;
    const mrpVal = isBackbar ? 0 : Math.max(unitCost + 550, 1450 + (i % 6) * 450);
    const sellVal = isBackbar ? 0 : i % 4 === 0 ? Math.round(mrpVal * 0.9) : mrpVal;
    productsToSeed.push({
      tenantId,
      branchId,
      name: isBackbar ? `Studio Backbar Formula #${i + 1}` : `Client Home Care Serum #${i + 1}`,
      sku: `SLN-SKU-${101 + i}`,
      category: isBackbar ? ('Professional_Supply' as const) : ('Retail' as const),
      subCategory: isBackbar ? 'Color & Developer' : 'Hair Care',
      brand: i % 3 === 0 ? "L'Oreal Professional" : i % 3 === 1 ? 'Kerastase' : 'Olaplex',
      volume: isBackbar ? '1000ml' : '150ml',
      unitOfMeasure: 'bottle' as const,
      netContentValue: netVal,
      contentUnit: 'ml' as const,
      defaultPiecesPerBatch: pcsPerBatch,
      stockLevel: stock,
      lowStockThreshold: 4,
      parLevel: 20,
      mrp: mrpVal,
      sellingPrice: sellVal,
      price: sellVal,
      costPrice: unitCost,
      costPerContentUnit: round4(unitCost / netVal),
      activeBatchCount: stock > 0 ? 1 : 0,
      totalBatchValue: round2(stock * unitCost),
      batchNumber: `LOT-${101 + i}`,
      commissionRate: isBackbar ? 0 : 10,
      autoRestockEnabled: i % 4 === 0,
      autoRestockInterval: restockIntervals[i % restockIntervals.length],
      isActive: true
    });
  }
  const insertedProducts = await SalonProduct.insertMany(productsToSeed.slice(0, targetCount));

  // Seed Multi-Lot SalonInventoryBatch records & sample Stock Movements so Batch Totals, FEFO, & Statistical Velocity work out of the box
  const batchesToInsert: any[] = [];
  const seedMovements: any[] = [];
  for (let idx = 0; idx < insertedProducts.length; idx++) {
    const p: any = insertedProducts[idx];
    const pcs = Number(p.stockLevel || 0);
    if (pcs <= 0) continue;
    const netContent = Number(p.netContentValue || 1) || 1;
    const cUnit = p.contentUnit || 'pcs';
    const pcsPerBatch = Math.max(1, Number(p.defaultPiecesPerBatch || 1));

    // Create 2 distinct FEFO batches on flagship SKUs so multi-batch WAC + carton math are visibly demonstrated
    if (idx === 0 || idx === 5 || idx === 6 || idx === 7) {
      const splitA = Math.ceil(pcs / 2);
      const splitB = pcs - splitA;
      const costA = round2(Number(p.costPrice) * 0.96);
      const costB = splitB > 0 ? round2((pcs * Number(p.costPrice) - splitA * costA) / splitB) : costA;
      const hA = calculateBatchHierarchy({
        explicitTotalPieces: splitA,
        piecesPerBatch: pcsPerBatch,
        netContentPerPiece: netContent,
        contentUnit: cUnit,
        landedCostPerPiece: costA,
      });
      batchesToInsert.push({
        tenantId, branchId, productId: String(p._id), sku: p.sku,
        batchNumber: `${p.batchNumber || p.sku}-A`,
        receivedAt: slotTime(-25, 10, 0),
        expiryDate: p.expiryDate || slotTime(160, 0, 0),
        batchCount: round4(splitA / pcsPerBatch),
        piecesPerBatch: pcsPerBatch,
        totalPieces: splitA,
        remainingPieces: splitA,
        unitOfMeasure: p.unitOfMeasure || 'pcs',
        netContentPerPiece: netContent,
        contentUnit: cUnit,
        totalContent: hA.totalContent,
        remainingContent: hA.totalContent,
        purchaseUnitCost: costA,
        gstRate: 18,
        itcApplied: true,
        landedCostPerPiece: costA,
        costPerContentUnit: hA.costPerContentUnit,
        batchTotalCost: hA.batchTotalCost,
        remainingValue: hA.batchTotalCost,
        status: 'active',
        notes: 'Batch Lot A (Earlier receipt)',
      });
      if (splitB > 0) {
        const hB = calculateBatchHierarchy({
          explicitTotalPieces: splitB,
          piecesPerBatch: pcsPerBatch,
          netContentPerPiece: netContent,
          contentUnit: cUnit,
          landedCostPerPiece: costB,
        });
        batchesToInsert.push({
          tenantId, branchId, productId: String(p._id), sku: p.sku,
          batchNumber: `${p.batchNumber || p.sku}-B`,
          receivedAt: slotTime(-7, 14, 0),
          expiryDate: p.expiryDate ? new Date(new Date(p.expiryDate).getTime() + 90 * 86400000) : slotTime(260, 0, 0),
          batchCount: round4(splitB / pcsPerBatch),
          piecesPerBatch: pcsPerBatch,
          totalPieces: splitB,
          remainingPieces: splitB,
          unitOfMeasure: p.unitOfMeasure || 'pcs',
          netContentPerPiece: netContent,
          contentUnit: cUnit,
          totalContent: hB.totalContent,
          remainingContent: hB.totalContent,
          purchaseUnitCost: costB,
          gstRate: 18,
          itcApplied: true,
          landedCostPerPiece: costB,
          costPerContentUnit: hB.costPerContentUnit,
          batchTotalCost: hB.batchTotalCost,
          remainingValue: hB.batchTotalCost,
          status: 'active',
          notes: 'Batch Lot B (Latest replenishment)',
        });
      }
    } else {
      const h = calculateBatchHierarchy({
        explicitTotalPieces: pcs,
        piecesPerBatch: pcsPerBatch,
        netContentPerPiece: netContent,
        contentUnit: cUnit,
        landedCostPerPiece: Number(p.costPrice || 0),
      });
      batchesToInsert.push({
        tenantId, branchId, productId: String(p._id), sku: p.sku,
        batchNumber: p.batchNumber || `OPEN-${p.sku}`,
        receivedAt: slotTime(-14, 11, 0),
        expiryDate: p.expiryDate || null,
        batchCount: h.batchCount,
        piecesPerBatch: pcsPerBatch,
        totalPieces: pcs,
        remainingPieces: pcs,
        unitOfMeasure: p.unitOfMeasure || 'pcs',
        netContentPerPiece: netContent,
        contentUnit: cUnit,
        totalContent: h.totalContent,
        remainingContent: h.totalContent,
        purchaseUnitCost: Number(p.costPrice || 0),
        gstRate: 18,
        itcApplied: true,
        landedCostPerPiece: Number(p.costPrice || 0),
        costPerContentUnit: h.costPerContentUnit,
        batchTotalCost: h.batchTotalCost,
        remainingValue: h.batchTotalCost,
        status: p.expiryDate && new Date(p.expiryDate).getTime() < now.getTime() ? 'expired' : 'active',
        notes: 'Opening studio batch lot',
      });
    }

    if (idx < 8) {
      seedMovements.push({
        tenantId, branchId, productId: String(p._id), productName: p.name, sku: p.sku, category: p.category,
        type: p.category === 'Retail' ? 'pos_sale' : 'service_consumption',
        delta: -2,
        previousStock: pcs + 2,
        newStock: pcs,
        unitCost: Number(p.costPrice || 0),
        totalCostImpact: -round2(2 * Number(p.costPrice || 0)),
        reason: p.category === 'Retail' ? 'Retail POS Burn (30d Sample)' : 'Backbar Service Consumption',
        performedBy: 'System Seed',
        createdAt: slotTime(-3 - idx, 16, 0),
      });
    }
  }
  if (batchesToInsert.length > 0) await SalonInventoryBatch.insertMany(batchesToInsert);
  if (seedMovements.length > 0) await SalonStockMovement.insertMany(seedMovements);

  // Wire backbar Service Recipes & auto-computed Product Load onto seeded SalonServices
  const devProd = insertedProducts[1];
  const blndProd = insertedProducts[3];
  const facialProd = insertedProducts[5];
  const waxProd = insertedProducts[6];
  if (devProd && blndProd) {
    const devLoad = round2((60 / 1000) * Number(devProd.costPrice) + (40 / 800) * Number(blndProd.costPrice));
    await SalonService.updateMany(
      { tenantId, branchId, name: /Balayage|Root Touch-Up/i },
      {
        $set: {
          consumables: [
            { productId: String(devProd._id), productName: devProd.name, sku: devProd.sku, qtyPerService: 60, unit: 'ml' },
            { productId: String(blndProd._id), productName: blndProd.name, sku: blndProd.sku, qtyPerService: 40, unit: 'g' },
          ],
          productLoadCost: devLoad,
          costPrice: devLoad,
        },
      }
    );
  }
  if (facialProd) {
    const facLoad = round2((30 / 500) * Number(facialProd.costPrice));
    await SalonService.updateMany(
      { tenantId, branchId, name: /Facial/i },
      {
        $set: {
          consumables: [
            { productId: String(facialProd._id), productName: facialProd.name, sku: facialProd.sku, qtyPerService: 30, unit: 'ml' },
          ],
          productLoadCost: facLoad,
          costPrice: facLoad,
        },
      }
    );
  }
  if (waxProd) {
    const waxLoad = round2((80 / 800) * Number(waxProd.costPrice));
    await SalonService.updateMany(
      { tenantId, branchId, name: /Pedicure/i },
      {
        $set: {
          consumables: [
            { productId: String(waxProd._id), productName: waxProd.name, sku: waxProd.sku, qtyPerService: 80, unit: 'ml' },
          ],
          productLoadCost: waxLoad,
          costPrice: waxLoad,
        },
      }
    );
  }

  // 8. Salon Appointments (10 in medium, 100 in large covering all 7 statuses)
  const svc0 = insertedServices[0];
  const st0 = insertedStaff[0];
  const baseAppts = [
    { tenantId, branchId, clientName: 'Kavita Sundaram', clientPhone: '+919820002001', serviceId: String(svc0._id), serviceName: svc0.name, stylistId: String(st0._id), stylistName: st0.name, chairNumber: st0.chairNumber, scheduledTime: slotTime(0, 11, 0), durationMinutes: 45, price: 950, status: 'confirmed' as const, clientConfirmedAt: slotTime(-1, 18, 0), clientConfirmedVia: 'whatsapp_button' },
    { tenantId, branchId, clientName: 'Kavita Sundaram', clientPhone: '+919820002001', serviceId: String(insertedServices[1]?._id || svc0._id), serviceName: 'Classic Scissor Cut & Texture Beard Trim', stylistId: String(insertedStaff[1]?._id || st0._id), stylistName: insertedStaff[1]?.name || 'Rahul Verma', chairNumber: 'Station 2', scheduledTime: slotTime(1, 15, 0), durationMinutes: 40, price: 750, status: 'pending' as const },
    { tenantId, branchId, clientName: 'Ananya Sharma', clientPhone: '+919820002002', serviceId: String(insertedServices[6]?._id || svc0._id), serviceName: 'Hydra-Oxygen Glow Facial', stylistId: String(insertedStaff[2]?._id || st0._id), stylistName: insertedStaff[2]?.name || 'Priya Nair', chairNumber: 'Spa Suite 1', scheduledTime: slotTime(0, 12, 30), durationMinutes: 75, price: 2800, status: 'checked_in' as const, clientConfirmedAt: slotTime(-1, 19, 0), clientConfirmedVia: 'whatsapp_reply', notes: 'Consent signed on smartphone' },
    { tenantId, branchId, clientName: 'Deepika Patel', clientPhone: '+919820002004', serviceId: String(insertedServices[2]?._id || svc0._id), serviceName: 'French Balayage & Gloss Toner', stylistId: String(st0._id), stylistName: 'Zoya Khan', chairNumber: 'Station 1', scheduledTime: slotTime(0, 13, 0), durationMinutes: 120, price: 4500, status: 'in_chair' as const, clientConfirmedAt: slotTime(-1, 20, 0), clientConfirmedVia: 'whatsapp_button' },
    { tenantId, branchId, clientName: 'Rohan Deshmukh', clientPhone: '+919820002003', serviceId: String(insertedServices[1]?._id || svc0._id), serviceName: 'Classic Scissor Cut & Texture Beard Trim', stylistId: String(insertedStaff[1]?._id || st0._id), stylistName: 'Rahul Verma', chairNumber: 'Station 2', scheduledTime: slotTime(0, 10, 0), durationMinutes: 40, price: 750, status: 'completed' as const, completionProcessed: true, crmRecordedByInvoice: false },
    { tenantId, branchId, clientName: 'Meenakshi Iyer', clientPhone: '+919820002006', serviceId: String(insertedServices[4]?._id || svc0._id), serviceName: 'Hydra-Gloss Keratin Spa & Smoothing', stylistId: String(insertedStaff[3]?._id || st0._id), stylistName: 'Meera Thomas', chairNumber: 'Station 3', scheduledTime: slotTime(2, 11, 30), durationMinutes: 90, price: 3800, status: 'cancelled' as const, notes: 'Client rescheduled for next week' },
    { tenantId, branchId, clientName: 'Shruti Kulkarni', clientPhone: '+919820002007', serviceId: String(insertedServices[5]?._id || svc0._id), serviceName: 'Moroccan Oil Hydrating Hair Spa', stylistId: String(st0._id), stylistName: 'Zoya Khan', chairNumber: 'Station 1', scheduledTime: slotTime(-2, 14, 0), durationMinutes: 60, price: 1800, status: 'no_show' as const },
    { tenantId, branchId, clientName: 'Vikram Malhotra', clientPhone: '+919820002005', serviceId: String(insertedServices[1]?._id || svc0._id), serviceName: 'Classic Scissor Cut & Texture Beard Trim', stylistId: String(insertedStaff[1]?._id || st0._id), stylistName: 'Rahul Verma', chairNumber: 'Station 2', scheduledTime: slotTime(0, 16, 0), durationMinutes: 40, price: 750, status: 'confirmed' as const },
    { tenantId, branchId, clientName: 'Neha Singhania', clientPhone: '+919820002008', serviceId: String(insertedServices[3]?._id || svc0._id), serviceName: 'Express Root Touch-Up & Color Lock', stylistId: String(insertedStaff[3]?._id || st0._id), stylistName: 'Meera Thomas', chairNumber: 'Station 3', scheduledTime: slotTime(0, 10, 30), durationMinutes: 45, price: 1650, status: 'completed' as const, completionProcessed: true, crmRecordedByInvoice: false },
    { tenantId, branchId, clientName: 'Ananya Sharma', clientPhone: '+919820002002', serviceId: String(insertedServices[7]?._id || svc0._id), serviceName: 'Bridal HD Airbrush Makeup & Royal Hairdo', stylistId: String(st0._id), stylistName: 'Zoya Khan', chairNumber: 'Station 1', scheduledTime: slotTime(3, 10, 0), durationMinutes: 150, price: 14500, status: 'confirmed' as const }
  ];
  const salonApptStatuses = ['pending', 'confirmed', 'checked_in', 'in_chair', 'completed', 'cancelled', 'no_show'] as const;
  const apptsToSeed: any[] = [...baseAppts];
  while (apptsToSeed.length < targetCount) {
    const i = apptsToSeed.length;
    const cli = insertedClients[i % insertedClients.length];
    const svc = insertedServices[i % insertedServices.length];
    const st = insertedStaff[i % insertedStaff.length];
    const apSt = salonApptStatuses[i % salonApptStatuses.length];
    apptsToSeed.push({
      tenantId,
      branchId,
      clientName: cli.name,
      clientPhone: cli.phone,
      serviceId: String(svc._id),
      serviceName: svc.name,
      stylistId: String(st._id),
      stylistName: st.name,
      chairNumber: st.chairNumber,
      scheduledTime: slotTime((i % 20) - 9, 10 + (i % 9), (i % 2) * 30),
      durationMinutes: svc.durationMinutes,
      price: svc.price,
      status: apSt,
      completionProcessed: apSt === 'completed'
    });
  }
  await SalonAppointment.insertMany(apptsToSeed.slice(0, targetCount));

  // 9. Salon Invoices (10 in medium, 100 in large covering cash, card, upi, wallet, split & paid, pending, draft, refunded)
  const prod0 = insertedProducts[0];
  const baseInv = [
    { tenantId, branchId, invoiceId: 'INV-SLN-2026-001', clientId: String(insertedClients[0]?._id || ''), clientName: 'Kavita Sundaram', clientPhone: '+919820002001', lineItems: [{ itemId: String(svc0._id), itemType: 'service' as const, name: svc0.name, category: svc0.category, quantity: 1, unitPrice: 950, totalPrice: 950, staffId: String(st0._id), staffName: st0.name, commissionRate: 20 }], subtotal: 950, discountAmount: 0, taxPercentage: 18, cgstAmount: 85.5, sgstAmount: 85.5, totalAmount: 1121, paymentMethod: 'upi' as const, status: 'paid' as const, paidAt: slotTime(-1, 12, 0), whatsappReceiptSent: true },
    { tenantId, branchId, invoiceId: 'INV-SLN-2026-002', clientId: String(insertedClients[1]?._id || ''), clientName: 'Ananya Sharma', clientPhone: '+919820002002', lineItems: [{ itemId: String(insertedServices[6]?._id || svc0._id), itemType: 'service' as const, name: 'Hydra-Oxygen Glow Facial', category: 'Facial & Skin Aesthetics', quantity: 1, unitPrice: 2800, totalPrice: 2800, staffId: String(insertedStaff[2]?._id || st0._id), staffName: 'Priya Nair', commissionRate: 18 }, { itemId: String(prod0._id), itemType: 'product' as const, name: prod0.name, category: 'Retail', quantity: 1, unitPrice: 3600, totalPrice: 3600, staffId: String(st0._id), staffName: st0.name, commissionRate: 10 }], subtotal: 6400, discountType: 'percentage' as const, discountValue: 10, discountAmount: 640, couponCode: 'GLOW10', taxPercentage: 18, cgstAmount: 518.4, sgstAmount: 518.4, totalAmount: 6796.8, paymentMethod: 'split' as const, splitDetails: { card: 4796.8, wallet: 2000 }, status: 'paid' as const, paidAt: slotTime(-2, 16, 30), whatsappReceiptSent: true },
    { tenantId, branchId, invoiceId: 'INV-SLN-2026-003', clientId: String(insertedClients[3]?._id || ''), clientName: 'Deepika Patel', clientPhone: '+919820002004', lineItems: [{ itemId: String(insertedServices[7]?._id || svc0._id), itemType: 'service' as const, name: 'Bridal HD Airbrush Makeup & Royal Hairdo', category: 'Bridal & Makeup', quantity: 1, unitPrice: 14500, totalPrice: 14500, staffId: String(st0._id), staffName: st0.name, commissionRate: 25 }], subtotal: 14500, discountType: 'fixed' as const, discountValue: 500, discountAmount: 500, couponCode: 'THARO500', taxPercentage: 18, cgstAmount: 1260, sgstAmount: 1260, totalAmount: 16520, paymentMethod: 'card' as const, status: 'pending' as const, notes: 'Bridal advance awaiting final swipe' },
    { tenantId, branchId, invoiceId: 'INV-SLN-2026-004', clientId: String(insertedClients[2]?._id || ''), clientName: 'Rohan Deshmukh', clientPhone: '+919820002003', lineItems: [{ itemId: String(insertedServices[1]?._id || svc0._id), itemType: 'service' as const, name: 'Classic Scissor Cut & Texture Beard Trim', category: 'Haircuts & Styling', quantity: 1, unitPrice: 750, totalPrice: 750, staffId: String(insertedStaff[1]?._id || st0._id), staffName: 'Rahul Verma', commissionRate: 20 }], subtotal: 750, discountAmount: 0, taxPercentage: 18, cgstAmount: 67.5, sgstAmount: 67.5, totalAmount: 885, paymentMethod: 'cash' as const, status: 'paid' as const, paidAt: slotTime(-3, 18, 0) },
    { tenantId, branchId, invoiceId: 'INV-SLN-2026-005', clientId: String(insertedClients[5]?._id || ''), clientName: 'Meenakshi Iyer', clientPhone: '+919820002006', lineItems: [{ itemId: String(insertedServices[4]?._id || svc0._id), itemType: 'service' as const, name: 'Hydra-Gloss Keratin Spa & Smoothing', category: 'Keratin & Hair Spa', quantity: 1, unitPrice: 3800, totalPrice: 3800, staffId: String(insertedStaff[3]?._id || st0._id), staffName: 'Meera Thomas', commissionRate: 20 }], subtotal: 3800, discountAmount: 0, taxPercentage: 18, cgstAmount: 342, sgstAmount: 342, totalAmount: 4484, paymentMethod: 'wallet' as const, status: 'refunded' as const, notes: 'Refunded back to wallet credit due to slot reschedule' },
    { tenantId, branchId, invoiceId: 'INV-SLN-2026-006', clientName: 'Vikram Malhotra', clientPhone: '+919820002005', lineItems: [{ itemId: String(prod0._id), itemType: 'product' as const, name: prod0.name, category: 'Retail', quantity: 1, unitPrice: prod0.sellingPrice || 3600, totalPrice: prod0.sellingPrice || 3600 }], subtotal: prod0.sellingPrice || 3600, discountAmount: 0, taxPercentage: 18, cgstAmount: round2((prod0.sellingPrice || 3600) * 0.09), sgstAmount: round2((prod0.sellingPrice || 3600) * 0.09), totalAmount: round2((prod0.sellingPrice || 3600) * 1.18), paymentMethod: 'upi' as const, status: 'draft' as const }
  ];
  const invMethods = ['upi', 'card', 'cash', 'wallet', 'split'] as const;
  const invStatuses = ['paid', 'paid', 'paid', 'pending', 'draft', 'refunded'] as const;
  const invoicesToSeed: any[] = [...baseInv];
  while (invoicesToSeed.length < targetCount) {
    const i = invoicesToSeed.length;
    const cli = insertedClients[i % insertedClients.length];
    const svc = insertedServices[i % insertedServices.length];
    const st = insertedStaff[i % insertedStaff.length];
    const method = invMethods[i % invMethods.length];
    const invStatus = invStatuses[i % invStatuses.length];
    const taxHalf = Number((svc.price * 0.09).toFixed(2));
    const total = Number((svc.price * 1.18).toFixed(2));
    invoicesToSeed.push({
      tenantId,
      branchId,
      invoiceId: `INV-SLN-2026-${String(i + 1).padStart(3, '0')}`,
      clientId: String(cli._id),
      clientName: cli.name,
      clientPhone: cli.phone,
      lineItems: [{ itemId: String(svc._id), itemType: 'service' as const, name: svc.name, category: svc.category, quantity: 1, unitPrice: svc.price, totalPrice: svc.price, staffId: String(st._id), staffName: st.name, commissionRate: svc.commissionRate }],
      subtotal: svc.price,
      discountAmount: 0,
      taxPercentage: 18,
      cgstAmount: taxHalf,
      sgstAmount: taxHalf,
      totalAmount: total,
      paymentMethod: method,
      splitDetails: method === 'split' ? { card: Number((total * 0.6).toFixed(2)), wallet: Number((total * 0.4).toFixed(2)) } : undefined,
      status: invStatus,
      paidAt: invStatus === 'paid' ? slotTime(-(i % 15), 14, 0) : undefined,
      whatsappReceiptSent: invStatus === 'paid'
    });
  }
  await SalonInvoice.insertMany(invoicesToSeed.slice(0, targetCount));

  // 10. Expenses (10 in medium, 100 in large covering all 8 categories & 5 paymentMethods)
  const expCategories = ['Rent & Lease', 'Utilities & Electricity', 'Salon Supplies & Products', 'Staff Advance & Petty Cash', 'Marketing & Ads', 'Maintenance & Repairs', 'Laundry & Towel Service', 'Miscellaneous'] as const;
  const expMethods = ['bank_transfer', 'upi', 'card', 'petty_cash', 'cash'] as const;
  const expStatuses = ['paid', 'paid', 'paid', 'pending', 'cancelled'] as const;
  const expsToSeed: any[] = [];
  for (let i = 0; i < targetCount; i++) {
    const cat = expCategories[i % expCategories.length];
    expsToSeed.push({
      tenantId,
      branchId,
      expenseId: `EXP-SLN-${1001 + i}`,
      title: `${cat} Cycle #${i + 1}`,
      category: cat,
      amount: cat === 'Rent & Lease' ? 145000 : 3200 + (i % 8) * 3500,
      paymentMethod: expMethods[i % expMethods.length],
      paidTo: cat === 'Rent & Lease' ? 'Linking Road Properties LLP' : `Vendor ${cat.split(' ')[0]}`,
      invoiceRefNumber: `SLN-EXP-${7001 + i}`,
      expenseDate: slotTime(-(i % 20), 11, 0),
      status: expStatuses[i % expStatuses.length]
    });
  }
  await SalonExpense.insertMany(expsToSeed);

  // 11. Waitlist (10 in medium, 100 in large covering all 4 statuses)
  const waitStatuses = ['Waiting', 'Notified', 'Booked', 'Cancelled'] as const;
  const waitsToSeed: any[] = [];
  for (let i = 0; i < targetCount; i++) {
    const cli = insertedClients[i % insertedClients.length];
    const svc = insertedServices[i % insertedServices.length];
    const st = insertedStaff[i % insertedStaff.length];
    const ws = waitStatuses[i % waitStatuses.length];
    waitsToSeed.push({
      tenantId,
      branchId,
      clientName: cli.name,
      clientPhone: cli.phone,
      serviceName: svc.name,
      stylistName: st.name,
      requestedDate: slotTime(i % 4, 10, 0).toISOString().split('T')[0],
      preferredTime: i % 2 === 0 ? 'Afternoon (1:00 PM - 5:00 PM)' : 'Evening (5:00 PM - 8:30 PM)',
      notes: `Priority slot watch #${i + 1}`,
      status: ws,
      notifiedAt: ws === 'Notified' ? new Date(Date.now() - 3600000) : undefined,
      notifiedMessage: ws === 'Notified' ? 'Slot opened at 6:15 PM today' : undefined
    });
  }
  await SalonWaitlist.insertMany(waitsToSeed);

  // 12. Package Templates (10 in medium, 100 in large)
  const pkgCatalog = [
    { tenantId, branchId, name: 'Bridal Radiance & Wellness Ritual', category: 'Bridal & Wellness', description: 'Pre-bridal facial, HD hair spa rituals, and wedding trial makeup.', sessionsCount: 5, validityDays: 180, price: 18500, originalValue: 24000, savingsAmount: 5500, badgeText: 'Most Loved', servicesIncluded: [{ serviceName: 'Hydra-Gloss Keratin Spa & Smoothing', quantity: 2 }, { serviceName: 'Bridal HD Airbrush Makeup & Royal Hairdo', quantity: 1 }], isActive: true },
    { tenantId, branchId, name: 'Keratin & Scalp Detox Pass', category: 'Hair Therapy', description: '3 sessions of nano-keratin smoothing and scalp detox.', sessionsCount: 3, validityDays: 90, price: 9200, originalValue: 12000, savingsAmount: 2800, badgeText: 'Popular Pass', servicesIncluded: [{ serviceName: 'Hydra-Gloss Keratin Spa & Smoothing', quantity: 3 }], isActive: true },
    { tenantId, branchId, name: "Gentleman's Signature Grooming Club", category: "Men's Grooming", description: '6 sessions of shear cuts and hot-towel beard sculpting.', sessionsCount: 6, validityDays: 120, price: 3900, originalValue: 5400, savingsAmount: 1500, badgeText: 'Best Value', servicesIncluded: [{ serviceName: 'Classic Scissor Cut & Texture Beard Trim', quantity: 6 }], isActive: true },
    { tenantId, branchId, name: 'Glow Facial Quarterly Membership', category: 'Skin Aesthetics', description: '4 Hydra-Oxygen facial sessions every month.', sessionsCount: 4, validityDays: 120, price: 9600, originalValue: 11200, savingsAmount: 1600, badgeText: 'Studio Favorite', servicesIncluded: [{ serviceName: 'Hydra-Oxygen Glow Facial', quantity: 4 }], isActive: true }
  ];
  const pkgsToSeed: any[] = [...pkgCatalog];
  while (pkgsToSeed.length < targetCount) {
    const i = pkgsToSeed.length;
    const svc = insertedServices[i % insertedServices.length];
    pkgsToSeed.push({
      tenantId,
      branchId,
      name: `${svc.category} Value Series #${i + 1}`,
      category: svc.category,
      description: `Bundled ${3 + (i % 4)} sessions of ${svc.name}.`,
      sessionsCount: 3 + (i % 4),
      validityDays: 90 + (i % 3) * 30,
      price: Math.round(svc.price * 2.5),
      originalValue: Math.round(svc.price * 3.2),
      savingsAmount: Math.round(svc.price * 0.7),
      badgeText: 'Member Pick',
      servicesIncluded: [{ serviceName: svc.name, quantity: 3 + (i % 4) }],
      isActive: true
    });
  }
  await SalonPackageTemplate.insertMany(pkgsToSeed.slice(0, targetCount));

  // 13. Digital Forms (10 in medium, 100 in large across all 5 categories)
  const formCategories = ['Chemical & Color', 'Skin & Spa', 'Hair', 'Nails & Lashes', 'Body & Massage'] as const;
  const formTplCatalog = [
    { tenantId, branchId, title: 'Chemical Hair Color & Lightening Consent', category: 'Chemical & Color' as const, description: 'PPD patch test verification and henna metallic salt check.', estimatedMinutes: 3, requiresPatchTest: true, requiredForServices: ['French Balayage & Gloss Toner'], activeSubmissionsCount: 2, isPopular: true, fields: [{ id: 'f1', label: 'Had PPD patch test within 48h?', type: 'boolean' as const, required: true, isAllergyTrigger: true }] },
    { tenantId, branchId, title: 'Hydra-Oxygen Facial & Skin Care Consultation', category: 'Skin & Spa' as const, description: 'Retinoid, isotretinoin, and dermatological screening.', estimatedMinutes: 4, requiresPatchTest: false, requiredForServices: ['Hydra-Oxygen Glow Facial'], activeSubmissionsCount: 2, isPopular: true, fields: [{ id: 'f1', label: 'Currently on Retin-A?', type: 'boolean' as const, required: true, isAllergyTrigger: true }] },
    { tenantId, branchId, title: 'Keratin Smoothing & Thermal Steam Waiver', category: 'Hair' as const, description: 'Hair texture evaluation & 72h post-care consent.', estimatedMinutes: 2, requiresPatchTest: false, requiredForServices: ['Hydra-Gloss Keratin Spa & Smoothing'], activeSubmissionsCount: 1, fields: [{ id: 'f1', label: 'Hair Texture', type: 'select' as const, options: ['Fine', 'Medium', 'Coarse'], required: true }] },
    { tenantId, branchId, title: 'Nail Enhancements & Lash Adhesive Release', category: 'Nails & Lashes' as const, description: 'Cyanoacrylate & latex allergy clearance.', estimatedMinutes: 2, requiresPatchTest: true, requiredForServices: ['Russian Manicure & BIAB Gel Overlay'], activeSubmissionsCount: 1, fields: [{ id: 'f1', label: 'Allergic to acrylates or latex?', type: 'boolean' as const, required: true, isAllergyTrigger: true }] },
    { tenantId, branchId, title: 'Deep Tissue & Aromatherapy Body Health Intake', category: 'Body & Massage' as const, description: 'Pressure preference & essential oil allergy screening.', estimatedMinutes: 3, requiresPatchTest: false, requiredForServices: ['Aroma Spa Pedicure & Reflexology'], activeSubmissionsCount: 1, fields: [{ id: 'f1', label: 'Preferred Pressure', type: 'select' as const, options: ['Gentle', 'Medium', 'Firm'], required: true }] }
  ];
  const tplsToSeed: any[] = [...formTplCatalog];
  while (tplsToSeed.length < targetCount) {
    const i = tplsToSeed.length;
    const cat = formCategories[i % formCategories.length];
    tplsToSeed.push({
      tenantId,
      branchId,
      title: `${cat} Safety & Client Intake #${i + 1}`,
      category: cat,
      description: `Digital consent & contraindication check for ${cat}.`,
      estimatedMinutes: 3,
      requiresPatchTest: cat === 'Chemical & Color' || cat === 'Nails & Lashes',
      requiredForServices: [insertedServices[i % insertedServices.length].name],
      activeSubmissionsCount: 2,
      fields: [{ id: 'f1', label: 'Any known product sensitivity?', type: 'boolean' as const, required: true, isAllergyTrigger: true }]
    });
  }
  const insertedTpls = await SalonFormTemplate.insertMany(tplsToSeed.slice(0, targetCount));

  // 14. Digital Form Submissions (10 in medium, 100 in large covering signed | pending | flagged)
  const subStatuses = ['signed', 'flagged', 'pending', 'signed'] as const;
  const subsToSeed: any[] = [];
  for (let i = 0; i < targetCount; i++) {
    const tpl = insertedTpls[i % insertedTpls.length];
    const cli = insertedClients[i % insertedClients.length];
    const st = insertedStaff[i % insertedStaff.length];
    const subStatus = subStatuses[i % subStatuses.length];
    subsToSeed.push({
      tenantId,
      branchId,
      templateId: String(tpl._id),
      formTitle: tpl.title,
      category: tpl.category,
      clientName: cli.name,
      clientPhone: cli.phone,
      stylistName: st.name,
      status: subStatus,
      hasAllergies: subStatus === 'flagged',
      allergyDetails: subStatus === 'flagged' ? ['Sensitivity to ammonia or retinoids'] : [],
      signatureData: subStatus === 'pending' ? undefined : 'Signed via Studio Terminal / WhatsApp',
      answers: subStatus === 'pending' ? {} : { f1: subStatus === 'flagged' }
    });
  }
  await SalonFormSubmission.insertMany(subsToSeed);

  // 14b. Suppliers, Purchase Orders (including overdue) & Stock Audit (for live Inventory Blind-Spot Radar)
  const seededSuppliers = await SalonSupplier.insertMany([
    {
      tenantId,
      branchId,
      name: 'Luxe Pro Beauty Distributors',
      contactPerson: 'Vikrant Joshi',
      phone: '+919820112233',
      email: 'orders@luxepro.example.in',
      categories: ['Color & Developer', 'Hair Care'],
      paymentTerms: 'net_15',
      leadTimeDays: 3,
      isActive: true
    },
    {
      tenantId,
      branchId,
      name: 'DermaCare Salon Supplies',
      contactPerson: 'Sneha Rao',
      phone: '+919820445566',
      email: 'supply@dermacare.example.in',
      categories: ['Skin & Facial', 'Sanitization & Tools'],
      paymentTerms: 'net_7',
      leadTimeDays: 2,
      isActive: true
    }
  ]);

  const lowProdA = insertedProducts[1] || insertedProducts[0];
  const lowProdB = insertedProducts[2] || insertedProducts[0];
  const lowProdC = insertedProducts[4] || insertedProducts[0];
  const poSuffix = String(Date.now()).slice(-4);

  await SalonPurchaseOrder.insertMany([
    {
      tenantId,
      branchId,
      poNumber: `PO-SLN-${poSuffix}-01`,
      supplierId: String(seededSuppliers[0]._id),
      supplierName: seededSuppliers[0].name,
      status: 'ordered',
      expectedDeliveryDate: slotTime(-3, 12, 0),
      orderedAt: slotTime(-7, 10, 0),
      items: [
        {
          productId: String(lowProdA._id),
          sku: lowProdA.sku || 'OXY-DEV-020',
          productName: lowProdA.name,
          category: lowProdA.category,
          orderedQty: 10,
          receivedQty: 0,
          damagedQty: 0,
          unitCost: Number(lowProdA.costPrice || 780),
          gstRate: 18,
          lineTotal: round2(Number(lowProdA.costPrice || 780) * 10 * 1.18)
        }
      ],
      subtotal: Number(lowProdA.costPrice || 780) * 10,
      taxAmount: Math.round(Number(lowProdA.costPrice || 780) * 10 * 0.18),
      totalAmount: Math.round(Number(lowProdA.costPrice || 780) * 10 * 1.18),
      paymentMethod: 'bank_transfer',
      paymentStatus: 'pending',
      notes: 'Backbar restock overdue from vendor'
    },
    {
      tenantId,
      branchId,
      poNumber: `PO-SLN-${poSuffix}-02`,
      supplierId: String(seededSuppliers[1]._id),
      supplierName: seededSuppliers[1].name,
      status: 'partially_received',
      expectedDeliveryDate: slotTime(-1, 15, 0),
      orderedAt: slotTime(-5, 11, 0),
      items: [
        {
          productId: String(lowProdB._id),
          sku: lowProdB.sku || 'OLA-NO4-250',
          productName: lowProdB.name,
          category: lowProdB.category,
          orderedQty: 8,
          receivedQty: 4,
          damagedQty: 0,
          unitCost: Number(lowProdB.costPrice || 1850),
          gstRate: 18,
          lineTotal: round2(Number(lowProdB.costPrice || 1850) * 8 * 1.18)
        }
      ],
      subtotal: Number(lowProdB.costPrice || 1850) * 8,
      taxAmount: Math.round(Number(lowProdB.costPrice || 1850) * 8 * 0.18),
      totalAmount: Math.round(Number(lowProdB.costPrice || 1850) * 8 * 1.18),
      paymentMethod: 'upi',
      paymentStatus: 'pending',
      notes: 'Remaining 4 units pending courier dispatch'
    }
  ]);

  await SalonStockAudit.create({
    tenantId,
    branchId,
    auditCode: `AUD-SLN-${poSuffix}-01`,
    scope: 'Professional_Supply',
    status: 'in_progress',
    performedBy: insertedStaff[0]?.name || 'Floor Manager',
    entries: [
      {
        productId: String(lowProdA._id),
        sku: lowProdA.sku || 'OXY-DEV-020',
        productName: lowProdA.name,
        category: lowProdA.category,
        unitCost: Number(lowProdA.costPrice || 780),
        systemQty: Number(lowProdA.stockLevel || 3),
        countedQty: Math.max(0, Number(lowProdA.stockLevel || 3) - 1),
        varianceQty: -1,
        varianceValue: -Number(lowProdA.costPrice || 780),
        reason: 'Shelf recount in progress'
      }
    ],
    totalSkusCounted: 1,
    totalVarianceUnits: -1,
    totalVarianceValue: -Number(lowProdA.costPrice || 780),
    notes: 'Weekly backbar shrinkage check'
  });

  // 14c. Coupons, Gift Cards & Cash Shifts (complete Loyalty/POS/Register coverage)
  const couponsToSeed = [
    {
      tenantId,
      branchId,
      code: 'GLOW10',
      title: '10% Glow Facial & Spa Privilege',
      description: '10% off facials, spa rituals & retail serums above Rs. 1,500.',
      type: 'percentage' as const,
      value: 10,
      maxDiscountAmount: 1000,
      minSubtotal: 1500,
      applicableTo: 'all' as const,
      perUserLimit: 3,
      totalMaxUses: 500,
      usedCount: 2,
      active: true,
    },
    {
      tenantId,
      branchId,
      code: 'THARO500',
      title: 'Bridal & Luxury Colour Flat ₹500 Off',
      description: 'Flat Rs. 500 instant privilege on high-ticket salon bills above Rs. 5,000.',
      type: 'fixed' as const,
      value: 500,
      maxDiscountAmount: 500,
      minSubtotal: 5000,
      applicableTo: 'services' as const,
      perUserLimit: 2,
      totalMaxUses: 250,
      usedCount: 1,
      active: true,
    },
    {
      tenantId,
      branchId,
      code: 'WELCOME20',
      title: 'First Visit 20% Welcome Offer',
      description: 'Valid on first appointment across all studio services.',
      type: 'percentage' as const,
      value: 20,
      maxDiscountAmount: 1200,
      minSubtotal: 900,
      applicableTo: 'services' as const,
      firstVisitOnly: true,
      perUserLimit: 1,
      totalMaxUses: 300,
      usedCount: 0,
      active: true,
    },
  ];
  await SalonCoupon.insertMany(couponsToSeed);

  const giftCardMethods = ['upi', 'card', 'cash', 'upi'] as const;
  const giftCardsToSeed: any[] = [];
  for (let i = 0; i < Math.min(targetCount, 20); i++) {
    const cli = insertedClients[i % insertedClients.length];
    const st = insertedStaff[i % insertedStaff.length];
    const initialAmt = [2500, 5000, 10000, 3000][i % 4];
    const usedAmt = i % 3 === 0 ? 1000 : 0;
    giftCardsToSeed.push({
      tenantId,
      branchId,
      code: `SLN-GC-${String(202600 + i + 1)}`,
      initialBalance: initialAmt,
      remainingBalance: Math.max(0, initialAmt - usedAmt),
      expiresAt: slotTime(180 + (i % 6) * 30, 23, 59),
      status: usedAmt >= initialAmt ? ('redeemed' as const) : ('active' as const),
      purchaserName: cli.name,
      purchaserPhone: cli.phone,
      recipientName: i % 2 === 0 ? cli.name : `Guest of ${cli.name.split(' ')[0]}`,
      recipientPhone: cli.phone,
      issuedBy: st.name,
      paymentMethod: giftCardMethods[i % giftCardMethods.length],
      notes: 'Studio Gift Voucher',
    });
  }
  await SalonGiftCard.insertMany(giftCardsToSeed);

  await SalonCashShift.create({
    tenantId,
    branchId,
    openedAt: slotTime(-1, 9, 30),
    closedAt: slotTime(-1, 21, 15),
    status: 'closed',
    openingCash: 5000,
    cashSales: 4850,
    giftCardCashSales: 2500,
    pettyCashExpenses: 1200,
    cashRefunds: 0,
    expectedCash: 11150,
    countedNotes: { 500: 18, 200: 6, 100: 7, 50: 4, 20: 2, 10: 1, coins: 0 },
    actualCash: 11150,
    variance: 0,
    openedBy: insertedStaff[0]?.name || 'Floor Manager',
    closedBy: insertedStaff[0]?.name || 'Floor Manager',
    notes: 'Reconciled evening drawer shift (Z-Report)',
  });

  // 15. Secondary catalog branches (Kochi & Bangalore) isolated baseline data (only for generic demo branch layout)
  if (!preserveBranches) {
    await seedSecondaryCatalogBranchRecords(tenantId, 'branch_sal_kochi', size);
    await seedSecondaryCatalogBranchRecords(tenantId, 'branch_sal_bangalore', size);
  }

  return {
    size,
    servicesCount: insertedServices.length,
    clientsCount: insertedClients.length,
    staffCount: insertedStaff.length,
    attendanceCount: attendanceDocs.length,
    productsCount: insertedProducts.length,
    appointmentsCount: apptsToSeed.length,
    invoicesCount: invoicesToSeed.length,
    expensesCount: expsToSeed.length,
    waitlistCount: waitsToSeed.length,
    packagesCount: pkgsToSeed.length,
    formTemplatesCount: insertedTpls.length,
    formSubmissionsCount: subsToSeed.length
  };
}

const secondaryBranchSeedCache = new Set<string>();
const secondaryBranchSeedPromises = new Map<string, Promise<void>>();

export function clearSecondarySalonBranchSeedCache(tenantId?: string) {
  if (!tenantId) {
    secondaryBranchSeedCache.clear();
    return;
  }
  for (const key of Array.from(secondaryBranchSeedCache)) {
    if (key.startsWith(`${tenantId}:`)) {
      secondaryBranchSeedCache.delete(key);
    }
  }
}

export async function ensureSecondaryCatalogSalonBranch(tenantId: string, branchId: string): Promise<void> {
  if (branchId !== 'branch_sal_kochi' && branchId !== 'branch_sal_bangalore') return;
  const cacheKey = `${tenantId}:${branchId}`;
  if (secondaryBranchSeedCache.has(cacheKey)) return;

  const inflight = secondaryBranchSeedPromises.get(cacheKey);
  if (inflight) {
    await inflight;
    return;
  }

  const work = (async () => {
    try {
      if (await isSmallSeedMode(tenantId, 'salon')) {
        secondaryBranchSeedCache.add(cacheKey);
        return;
      }
      const [branchStaffCount, branchSvcCount, flagshipSvcCount] = await Promise.all([
        SalonStaff.countDocuments({ tenantId, branchId }),
        SalonService.countDocuments({ tenantId, branchId }),
        SalonService.countDocuments({ tenantId, branchId: { $in: ['main', 'branch_sal_calicut'] } }),
      ]);
      if (flagshipSvcCount > 0 && branchStaffCount === 0 && branchSvcCount === 0) {
        await seedSecondaryCatalogBranchRecords(tenantId, branchId, 'medium');
      }
      secondaryBranchSeedCache.add(cacheKey);
    } finally {
      secondaryBranchSeedPromises.delete(cacheKey);
    }
  })();

  secondaryBranchSeedPromises.set(cacheKey, work);
  await work;
}

async function seedSecondaryCatalogBranchRecords(
  tenantId: string,
  branchId: 'branch_sal_kochi' | 'branch_sal_bangalore',
  size: DemoDatasetSize
) {
  if (size === 'no_data') return;
  const isKochi = branchId === 'branch_sal_kochi';
  const codePrefix = isKochi ? 'KCH' : 'BLR';
  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];
  const slotTime = (dayOffset: number, hr: number, mn: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + dayOffset);
    d.setHours(hr, mn, 0, 0);
    return d;
  };

  await SalonSettings.findOneAndUpdate(
    { tenantId, branchId },
    {
      $setOnInsert: {
        tenantId,
        branchId,
        branchName: isKochi ? 'Aura Luxury Spa Kochi' : 'Aura Studio Bangalore',
        gstin: isKochi ? '32AABCA5555F1Z1' : '29AABCA5555F1Z2',
        address: isKochi
          ? 'Lulu Mall Road, Edappally, Kochi, Kerala'
          : '100ft Road, Koramangala, Bangalore, Karnataka',
        weeklyOffDays: [],
        holidays: [],
      },
    },
    { upsert: true, new: true }
  );

  const branchServices = await SalonService.insertMany(
    isKochi
      ? [
          { tenantId, branchId, name: 'Kochi Backwater Marine Facial', category: 'Facial & Skin Aesthetics', description: 'Sea-kelp hydrating facial and cooling jade roller therapy.', durationMinutes: 75, price: 3200, costPrice: 450, commissionRate: 18, bufferTimeMinutes: 10, isActive: true },
          { tenantId, branchId, name: 'Keratin Gloss & Frizz Control Spa', category: 'Keratin & Hair Spa', description: 'Coastal humidity-shield botanical keratin treatment.', durationMinutes: 90, price: 4100, costPrice: 520, commissionRate: 20, bufferTimeMinutes: 10, isActive: true },
          { tenantId, branchId, name: 'Signature Shear Cut & Botanical Wash', category: 'Haircuts & Styling', description: 'Precision haircut, scalp cleanse, and blowout.', durationMinutes: 45, price: 1100, costPrice: 70, commissionRate: 20, bufferTimeMinutes: 5, isActive: true },
          { tenantId, branchId, name: 'Deep Aroma Spice Reflexology', category: 'Spa & Body', description: 'Warm herbal oil foot and shoulder decompression.', durationMinutes: 60, price: 1850, costPrice: 220, commissionRate: 16, bufferTimeMinutes: 5, isActive: true },
        ]
      : [
          { tenantId, branchId, name: 'Koramangala Signature Balayage', category: 'Hair Color & Balayage', description: 'Dimensional hand-painted color with bond repair.', durationMinutes: 120, price: 5200, costPrice: 720, commissionRate: 20, bufferTimeMinutes: 10, isActive: true },
          { tenantId, branchId, name: 'Cryo-Peptide Studio Glass Facial', category: 'Facial & Skin Aesthetics', description: 'High-frequency dermal infusion and LED recovery.', durationMinutes: 75, price: 3600, costPrice: 500, commissionRate: 18, bufferTimeMinutes: 10, isActive: true },
          { tenantId, branchId, name: 'Executive Taper & Beard Architecture', category: 'Haircuts & Styling', description: 'Razor fade, hot cedar towel, and styling finish.', durationMinutes: 45, price: 950, costPrice: 60, commissionRate: 20, bufferTimeMinutes: 5, isActive: true },
          { tenantId, branchId, name: 'BIAB Gel Overlay & Lash Lift', category: 'Nail Studio & Lashes', description: 'Reinforced builder gel overlay with keratin lash tint.', durationMinutes: 60, price: 2400, costPrice: 310, commissionRate: 18, bufferTimeMinutes: 5, isActive: true },
        ]
  );

  const branchStaff = await SalonStaff.insertMany(
    isKochi
      ? [
          { tenantId, branchId, name: 'Nandini Menon', phone: '+919847001001', email: 'nandini.kochi@auraluxury.com', role: 'Spa Manager & Lead Therapist', chairNumber: 'Suite K1', specialties: ['Marine Facial', 'Aroma Reflexology'], commissionRate: 20, salaryBase: 36000, status: 'in_chair' as const, rating: 4.9, avatarColor: 'teal', shiftHours: { start: '10:00', end: '20:30' }, isActive: true },
          { tenantId, branchId, name: 'Arjun Pillai', phone: '+919847001002', email: 'arjun.kochi@auraluxury.com', role: 'Senior Hair Director', chairNumber: 'Station K1', specialties: ['Keratin Shield', 'Precision Cuts'], commissionRate: 18, salaryBase: 29000, status: 'available' as const, rating: 4.8, avatarColor: 'blue', shiftHours: { start: '10:00', end: '20:30' }, isActive: true },
          { tenantId, branchId, name: 'Fathima Nizar', phone: '+919847001003', email: 'fathima.kochi@auraluxury.com', role: 'Skin & Bridal Specialist', chairNumber: 'Suite K2', specialties: ['Bridal Glow', 'Hydra Facial'], commissionRate: 18, salaryBase: 28000, status: 'available' as const, rating: 4.8, avatarColor: 'indigo', shiftHours: { start: '10:00', end: '20:00' }, isActive: true },
        ]
      : [
          { tenantId, branchId, name: 'Natasha Sen', phone: '+919880001001', email: 'natasha@auraluxury.com', role: 'Spa Manager', chairNumber: 'Suite B1', specialties: ['Cryo Facial', 'Balayage Finish'], commissionRate: 22, salaryBase: 40000, status: 'in_chair' as const, rating: 4.9, avatarColor: 'teal', shiftHours: { start: '10:00', end: '20:00' }, isActive: true },
          { tenantId, branchId, name: 'Siddharth Rao', phone: '+919880001002', email: 'siddharth.blr@auraluxury.com', role: 'Master Colorist', chairNumber: 'Station B1', specialties: ['Balayage', 'Taper Architecture'], commissionRate: 20, salaryBase: 32000, status: 'available' as const, rating: 4.8, avatarColor: 'blue', shiftHours: { start: '10:00', end: '20:00' }, isActive: true },
          { tenantId, branchId, name: 'Tanya Hegde', phone: '+919880001003', email: 'tanya.blr@auraluxury.com', role: 'Nail & Lash Specialist', chairNumber: 'Nail Bar B1', specialties: ['BIAB Gel', 'Lash Lift'], commissionRate: 18, salaryBase: 27000, status: 'break' as const, rating: 4.8, avatarColor: 'rose', shiftHours: { start: '11:00', end: '21:00' }, isActive: true },
        ]
  );
  await ensureStaffStatutoryFields(branchStaff);

  await SalonAttendance.insertMany(
    branchStaff.map((st: any, idx: number) => ({
      tenantId,
      branchId,
      staffId: String(st._id),
      staffName: st.name,
      staffRole: st.role,
      date: todayStr,
      checkInTime: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 45 + idx * 10),
      status: idx === 2 ? ('Late' as const) : ('Present' as const),
      workingHours: 8,
      notes: `${isKochi ? 'Kochi' : 'Bangalore'} floor shift`
    }))
  );

  const branchClients = await SalonClient.insertMany(
    isKochi
      ? [
          { tenantId, branchId, name: 'Lakshmi Kurian', phone: '+919847002001', email: 'lakshmi.k@example.in', gender: 'female' as const, segment: 'VIP' as const, membershipTier: 'Gold' as const, loyaltyPoints: 980, walletBalance: 2500, totalVisits: 11, totalSpent: 31200, lastVisit: slotTime(-3, 14, 0), preferredStylist: branchStaff[0].name, tags: ['salon', 'kochi', 'vip'] },
          { tenantId, branchId, name: 'Vivek George', phone: '+919847002002', email: 'vivek.g@example.in', gender: 'male' as const, segment: 'Regular' as const, membershipTier: 'Silver' as const, loyaltyPoints: 410, walletBalance: 600, totalVisits: 6, totalSpent: 9800, lastVisit: slotTime(-8, 17, 0), preferredStylist: branchStaff[1].name, tags: ['salon', 'kochi'] },
          { tenantId, branchId, name: 'Aishwarya Varma', phone: '+919847002003', email: 'aishwarya.v@example.in', gender: 'female' as const, segment: 'New' as const, membershipTier: 'None' as const, loyaltyPoints: 150, walletBalance: 0, totalVisits: 1, totalSpent: 3200, preferredStylist: branchStaff[2].name, tags: ['salon', 'kochi', 'new'] },
        ]
      : [
          { tenantId, branchId, name: 'Ritika Deshpande', phone: '+919880002001', email: 'ritika.d@example.in', gender: 'female' as const, segment: 'VIP' as const, membershipTier: 'Platinum' as const, loyaltyPoints: 2150, walletBalance: 4500, totalVisits: 15, totalSpent: 54000, lastVisit: slotTime(-2, 13, 0), preferredStylist: branchStaff[0].name, tags: ['salon', 'bangalore', 'platinum'] },
          { tenantId, branchId, name: 'Karan Johar', phone: '+919880002002', email: 'karan.j@example.in', gender: 'male' as const, segment: 'Regular' as const, membershipTier: 'Gold' as const, loyaltyPoints: 720, walletBalance: 1000, totalVisits: 9, totalSpent: 19400, lastVisit: slotTime(-6, 18, 0), preferredStylist: branchStaff[1].name, tags: ['salon', 'bangalore'] },
          { tenantId, branchId, name: 'Diya Shetty', phone: '+919880002003', email: 'diya.s@example.in', gender: 'female' as const, segment: 'New' as const, membershipTier: 'None' as const, loyaltyPoints: 200, walletBalance: 0, totalVisits: 2, totalSpent: 4800, preferredStylist: branchStaff[2].name, tags: ['salon', 'bangalore', 'new'] },
        ]
  );

  const branchProducts = await SalonProduct.insertMany([
    { tenantId, branchId, name: `${isKochi ? 'Kochi' : 'Bangalore'} Humidity Shield Serum (150ml)`, sku: `${codePrefix}-SER-101`, category: 'Retail' as const, subCategory: 'Hair Care', brand: 'Kerastase', volume: '150ml', unitOfMeasure: 'bottle' as const, netContentValue: 150, contentUnit: 'ml' as const, defaultPiecesPerBatch: 6, stockLevel: 14, lowStockThreshold: 4, parLevel: 20, mrp: 2900, sellingPrice: 2900, price: 2900, costPrice: 1800, costPerContentUnit: 12, activeBatchCount: 1, totalBatchValue: 25200, commissionRate: 10, isActive: true },
    { tenantId, branchId, name: `${isKochi ? 'Kochi' : 'Bangalore'} Botanical Cryo Mask (500ml)`, sku: `${codePrefix}-MSK-102`, category: 'Professional_Supply' as const, subCategory: 'Skin & Facial', brand: 'O3+ Professional', volume: '500ml', unitOfMeasure: 'bottle' as const, netContentValue: 500, contentUnit: 'ml' as const, defaultPiecesPerBatch: 6, stockLevel: 3, lowStockThreshold: 5, parLevel: 12, mrp: 0, sellingPrice: 0, price: 0, costPrice: 2100, costPerContentUnit: 4.2, activeBatchCount: 1, totalBatchValue: 6300, commissionRate: 0, autoRestockEnabled: true, autoRestockQuantity: 8, isActive: true },
    { tenantId, branchId, name: `${isKochi ? 'Kochi' : 'Bangalore'} Bond Elixir Mist (100ml)`, sku: `${codePrefix}-ELX-103`, category: 'Retail' as const, subCategory: 'Hair Care', brand: 'Olaplex', volume: '100ml', unitOfMeasure: 'bottle' as const, netContentValue: 100, contentUnit: 'ml' as const, defaultPiecesPerBatch: 6, stockLevel: 11, lowStockThreshold: 3, parLevel: 18, mrp: 2750, sellingPrice: 2600, price: 2600, costPrice: 1650, costPerContentUnit: 16.5, activeBatchCount: 1, totalBatchValue: 18150, commissionRate: 12, isActive: true },
  ]);

  await SalonAppointment.insertMany([
    { tenantId, branchId, clientName: branchClients[0].name, clientPhone: branchClients[0].phone, serviceId: String(branchServices[0]._id), serviceName: branchServices[0].name, stylistId: String(branchStaff[0]._id), stylistName: branchStaff[0].name, chairNumber: branchStaff[0].chairNumber, scheduledTime: slotTime(0, 11, 30), durationMinutes: branchServices[0].durationMinutes, price: branchServices[0].price, status: 'confirmed' as const },
    { tenantId, branchId, clientName: branchClients[1].name, clientPhone: branchClients[1].phone, serviceId: String(branchServices[2]._id), serviceName: branchServices[2].name, stylistId: String(branchStaff[1]._id), stylistName: branchStaff[1].name, chairNumber: branchStaff[1].chairNumber, scheduledTime: slotTime(0, 15, 0), durationMinutes: branchServices[2].durationMinutes, price: branchServices[2].price, status: 'checked_in' as const },
    { tenantId, branchId, clientName: branchClients[2].name, clientPhone: branchClients[2].phone, serviceId: String(branchServices[1]._id), serviceName: branchServices[1].name, stylistId: String(branchStaff[0]._id), stylistName: branchStaff[0].name, chairNumber: branchStaff[0].chairNumber, scheduledTime: slotTime(-1, 14, 0), durationMinutes: branchServices[1].durationMinutes, price: branchServices[1].price, status: 'completed' as const, completionProcessed: true },
  ]);

  await SalonInvoice.insertMany([
    { tenantId, branchId, invoiceId: `INV-${codePrefix}-2026-001`, clientId: String(branchClients[0]._id), clientName: branchClients[0].name, clientPhone: branchClients[0].phone, lineItems: [{ itemId: String(branchServices[0]._id), itemType: 'service' as const, name: branchServices[0].name, category: branchServices[0].category, quantity: 1, unitPrice: branchServices[0].price, totalPrice: branchServices[0].price, staffId: String(branchStaff[0]._id), staffName: branchStaff[0].name, commissionRate: 18 }], subtotal: branchServices[0].price, discountAmount: 0, taxPercentage: 18, cgstAmount: Number((branchServices[0].price * 0.09).toFixed(2)), sgstAmount: Number((branchServices[0].price * 0.09).toFixed(2)), totalAmount: Number((branchServices[0].price * 1.18).toFixed(2)), paymentMethod: 'upi' as const, status: 'paid' as const, paidAt: slotTime(-1, 15, 0), whatsappReceiptSent: true },
    { tenantId, branchId, invoiceId: `INV-${codePrefix}-2026-002`, clientId: String(branchClients[1]._id), clientName: branchClients[1].name, clientPhone: branchClients[1].phone, lineItems: [{ itemId: String(branchProducts[0]._id), itemType: 'product' as const, name: branchProducts[0].name, category: 'Retail', quantity: 1, unitPrice: branchProducts[0].price, totalPrice: branchProducts[0].price, staffId: String(branchStaff[1]._id), staffName: branchStaff[1].name, commissionRate: 10 }], subtotal: branchProducts[0].price, discountAmount: 0, taxPercentage: 18, cgstAmount: Number((branchProducts[0].price * 0.09).toFixed(2)), sgstAmount: Number((branchProducts[0].price * 0.09).toFixed(2)), totalAmount: Number((branchProducts[0].price * 1.18).toFixed(2)), paymentMethod: 'card' as const, status: 'paid' as const, paidAt: slotTime(0, 12, 0), whatsappReceiptSent: true },
  ]);

  await SalonExpense.insertMany([
    { tenantId, branchId, expenseId: `EXP-${codePrefix}-101`, title: `${isKochi ? 'Edappally Mall' : 'Koramangala Studio'} Lease`, category: 'Rent & Lease' as const, amount: isKochi ? 115000 : 138000, paymentMethod: 'bank_transfer' as const, paidTo: isKochi ? 'Lulu Commercial Estates' : 'Koramangala Towers LLP', invoiceRefNumber: `${codePrefix}-EXP-01`, expenseDate: slotTime(-3, 11, 0), status: 'paid' as const },
    { tenantId, branchId, expenseId: `EXP-${codePrefix}-102`, title: `${isKochi ? 'Kochi' : 'Bangalore'} Backbar Replenishment`, category: 'Salon Supplies & Products' as const, amount: 18400, paymentMethod: 'upi' as const, paidTo: 'Aura Central Supply', invoiceRefNumber: `${codePrefix}-EXP-02`, expenseDate: slotTime(-1, 14, 0), status: 'paid' as const },
  ]);

  await SalonWaitlist.insertMany([
    { tenantId, branchId, clientName: branchClients[0].name, clientPhone: branchClients[0].phone, serviceName: branchServices[0].name, stylistName: branchStaff[0].name, requestedDate: todayStr, preferredTime: 'Evening (5:00 PM - 8:00 PM)', notes: `${isKochi ? 'Kochi' : 'Bangalore'} evening waitlist`, status: 'Waiting' as const },
  ]);

  await SalonPackageTemplate.insertMany([
    { tenantId, branchId, name: `${isKochi ? 'Kochi Coastal' : 'Bangalore Studio'} Care Series`, category: 'Skin Aesthetics', description: '4 curated signature studio sessions.', sessionsCount: 4, validityDays: 120, price: 10800, originalValue: 13200, savingsAmount: 2400, badgeText: 'Branch Exclusive', servicesIncluded: [{ serviceName: branchServices[0].name, quantity: 4 }], isActive: true },
  ]);

  await SalonFormTemplate.insertMany([
    { tenantId, branchId, title: `${isKochi ? 'Kochi' : 'Bangalore'} Client Skin & Color Consultation`, category: 'Skin & Spa' as const, description: 'Allergy screening and treatment consent.', estimatedMinutes: 3, requiresPatchTest: false, requiredForServices: [branchServices[0].name], activeSubmissionsCount: 1, isPopular: true, fields: [{ id: 'f1', label: 'Any known product sensitivity?', type: 'boolean' as const, required: true, isAllergyTrigger: true }] },
  ]);

  secondaryBranchSeedCache.add(`${tenantId}:${branchId}`);
}
