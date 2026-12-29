/**
 * Launch Salon Workspaces & Founder Super-Admin Seeder
 *
 * Idempotently provisions two live Salon OS workspaces for launch testing:
 *   1. Central Salon Thane (Ultra, 3 branches: Maitri Garden (Flagship), Hansnagar Branch, Charai Branch)
 *      - Salon Chain Owner (`role: 'TENANT_ADMIN'`, Membership `'owner'`): Himank L (`himanklalani@gmail.com`, +919167672850)
 *      - Seeded dataset: `large` across all Salon pages/sections & all 3 branches
 *   2. Santosh Salon (Basic, 1 branch: Naupada Branch)
 *      - Salon Owner (`role: 'TENANT_ADMIN'`, Membership `'owner'`): Ronak R (`rathodronak006@gmail.com`, +918291345513)
 *      - Seeded dataset: `medium` (small-to-medium dataset across all Salon pages/sections)
 *
 * Also cleans up legacy `tharo-demo` and old test credentials (`himankl@tharo.tech`, `ronakr@tharo.tech`)
 * so unauthenticated sessions see an empty system rather than stale demo fixtures.
 *
 * Usage:
 *   cd kernel-os && npm run seed:launch-salons
 */

import dotenv from 'dotenv';
import mongoose from 'mongoose';
import User from '../core/auth/User';
import { hashPassword } from '../core/auth/authService';
import Membership, { upsertMembershipWithSafeUserSync } from '../core/auth/Membership';
import Tenant, { DemoDatasetSize, IWhatsAppChannel } from '../core/tenant/Tenant';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import SalonSettings from '../models/salon/SalonSettings';
import SalonInventorySettings from '../models/salon/SalonInventorySettings';
import SalonStaff from '../models/salon/SalonStaff';
import SalonService from '../models/salon/SalonService';
import SalonClient from '../models/salon/SalonClient';
import SalonAttendance from '../models/salon/SalonAttendance';
import SalonPayroll from '../models/salon/SalonPayroll';
import SalonProduct from '../models/salon/SalonProduct';
import SalonInventoryBatch from '../models/salon/SalonInventoryBatch';
import SalonStockMovement from '../models/salon/SalonStockMovement';
import SalonStockAudit from '../models/salon/SalonStockAudit';
import SalonPurchaseOrder from '../models/salon/SalonPurchaseOrder';
import SalonSupplier from '../models/salon/SalonSupplier';
import SalonAppointment from '../models/salon/SalonAppointment';
import SalonInvoice from '../models/salon/SalonInvoice';
import SalonExpense from '../models/salon/SalonExpense';
import SalonWaitlist from '../models/salon/SalonWaitlist';
import SalonPackageTemplate from '../models/salon/SalonPackage';
import SalonCoupon from '../models/salon/SalonCoupon';
import SalonGiftCard from '../models/salon/SalonGiftCard';
import SalonCashShift from '../models/salon/SalonCashShift';
import { SalonFormTemplate, SalonFormSubmission } from '../models/salon/SalonDigitalForm';
import {
  DEFAULT_INVENTORY_SETTINGS,
  calculateBatchHierarchy,
  round2,
} from '../core/salon/salonInventoryAccounting';
import { DEFAULT_SALON_POLICY } from '../core/salon/salonPolicy';
import { seedSalonDataset } from '../core/seed/salonSeed';
import { buildEntitlementsForPlanTier } from '../core/billing/planCatalog';

dotenv.config();

interface BranchBlueprint {
  branchId: string;
  branchName: string;
  code: string;
  type: 'Flagship' | 'Satellite';
  isPrimary: boolean;
  address: string;
  city: string;
  state: string;
  pincode: string;
  chairsCount: number;
  phone: string;
  email: string;
}

interface WorkspaceBlueprint {
  tenantName: string;
  slug: string;
  planTier: 'basic' | 'pro' | 'ultra' | 'custom' | 'enterprise' | 'standard_pro';
  hasMultiBranchRouting: boolean;
  datasetSize: DemoDatasetSize;
  owner: {
    username: string;
    name: string;
    email: string;
    password: string;
    phone: string;
  };
  branches: BranchBlueprint[];
}

export async function purgeLegacyDemoData(): Promise<void> {
  const demoTenant = await Tenant.findOne({ slug: 'tharo-demo' }).select('_id slug').lean();
  const demoTenantIds = ['tharo-demo'];
  if (demoTenant?._id) {
    demoTenantIds.push(String(demoTenant._id));
  }

  // Delete ONLY Salon mock records bound to tharo-demo (keep tharo-demo Tenant & Dental/Dev/Broker/Wedding OSes untouched)
  await Promise.all([
    SalonService.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonClient.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonStaff.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonAttendance.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonPayroll.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonProduct.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonInventoryBatch.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonInventorySettings.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonStockMovement.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonStockAudit.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonPurchaseOrder.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonSupplier.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonAppointment.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonInvoice.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonExpense.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonWaitlist.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonPackageTemplate.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonCoupon.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonGiftCard.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonCashShift.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonFormSubmission.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonFormTemplate.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
    SalonSettings.deleteMany({ tenantId: { $in: demoTenantIds } }).setOptions({ controlPlaneBypass: true }),
  ]);

  // Remove old Salon placeholder test credentials from prior launch drafts (keep demo@tharo.tech & tharo-demo intact for other OSes)
  const legacyEmails = ['himankl@tharo.tech', 'ronakr@tharo.tech'];
  const legacyUsers = await User.find({ email: { $in: legacyEmails } }).select('_id email').lean();
  if (legacyUsers.length > 0) {
    const legacyIds = legacyUsers.map((u: any) => u._id);
    await Membership.deleteMany({ userId: { $in: legacyIds } });
    await User.deleteMany({ _id: { $in: legacyIds } });
  }
  await SalonStaff.deleteMany({ email: { $in: legacyEmails } }).setOptions({ controlPlaneBypass: true });
}

async function seedSecondaryThaneBranch(
  tenantId: string,
  br: BranchBlueprint
): Promise<void> {
  const branchId = br.branchId;
  const tag = br.code.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const isHansnagar = branchId === 'branch_hansnagar';
  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];
  const monthKey = todayStr.slice(0, 7);
  const slotTime = (dayOffset: number, hr: number, mn: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + dayOffset);
    d.setHours(hr, mn, 0, 0);
    return d;
  };

  // Seed 12 services for this branch
  const baseServices = [
    { name: `${br.branchName.split(' ')[0]} Signature Haircut & Blowout`, category: 'Haircuts & Styling', durationMinutes: 45, price: 850, costPrice: 50, commissionRate: 20 },
    { name: 'Root Touch-Up & Botanical Lock', category: 'Hair Color & Balayage', durationMinutes: 60, price: 1850, costPrice: 240, commissionRate: 18 },
    { name: 'Dimensional French Balayage', category: 'Hair Color & Balayage', durationMinutes: 120, price: 4800, costPrice: 680, commissionRate: 20 },
    { name: 'Nano-Keratin Silk Smoothing', category: 'Keratin & Hair Spa', durationMinutes: 90, price: 3900, costPrice: 510, commissionRate: 20 },
    { name: 'Moroccan Argan Scalp Spa', category: 'Keratin & Hair Spa', durationMinutes: 60, price: 1750, costPrice: 230, commissionRate: 16 },
    { name: 'Hydra-Glow Radiance Facial', category: 'Facial & Skin Aesthetics', durationMinutes: 75, price: 2950, costPrice: 410, commissionRate: 18 },
    { name: 'Classic Grooming Cut & Beard Spa', category: 'Haircuts & Styling', durationMinutes: 45, price: 700, costPrice: 45, commissionRate: 20 },
    { name: 'Russian Manicure & BIAB Gel', category: 'Nail Studio & Lashes', durationMinutes: 60, price: 2100, costPrice: 260, commissionRate: 18 },
    { name: 'Deep Aroma Pedicure & Reflexology', category: 'Spa & Body', durationMinutes: 60, price: 1600, costPrice: 190, commissionRate: 16 },
    { name: 'De-Tan & Brightening Peel', category: 'Facial & Skin Aesthetics', durationMinutes: 45, price: 1450, costPrice: 180, commissionRate: 15 },
    { name: 'Bridal Trial & Saree Drape', category: 'Bridal & Makeup', durationMinutes: 90, price: 5500, costPrice: 700, commissionRate: 22 },
    { name: 'Bespoke Glass Skin Cryo Ritual', category: 'Facial & Skin Aesthetics', durationMinutes: 60, price: 3400, costPrice: 450, commissionRate: 18 },
  ];
  const insertedServices = await SalonService.insertMany(
    baseServices.map((s) => ({
      ...s,
      tenantId,
      branchId,
      description: `${s.name} at Central Salon Thane (${br.branchName}).`,
      bufferTimeMinutes: 5,
      gstRate: 18,
      taxInclusive: false,
      isActive: true,
    }))
  );

  // Seed 8 staff members
  const staffDefs = isHansnagar
    ? [
        { name: 'Aarti Kulkarni', role: 'Branch Manager & Colorist', chairNumber: 'Station HN1', specialties: ['Balayage', 'Bridal'], phone: '+919167110001', commissionRate: 22, salaryBase: 36000, status: 'in_chair' as const },
        { name: 'SiddheshSawant', role: 'Senior Hair Stylist', chairNumber: 'Station HN2', specialties: ['Haircuts', 'Keratin'], phone: '+919167110002', commissionRate: 18, salaryBase: 27000, status: 'available' as const },
        { name: 'Pallavi Deshmukh', role: 'Lead Skin Therapist', chairNumber: 'Suite HN1', specialties: ['Hydra-Facial', 'Peels'], phone: '+919167110003', commissionRate: 18, salaryBase: 29000, status: 'available' as const },
        { name: 'Nikhil Patwardhan', role: 'Barber & Grooming Expert', chairNumber: 'Station HN3', specialties: ['Beard Spa', 'Fades'], phone: '+919167110004', commissionRate: 18, salaryBase: 24000, status: 'available' as const },
        { name: 'Shruti Gokhale', role: 'Nail & Lash Specialist', chairNumber: 'Nail Bar HN1', specialties: ['BIAB Gel', 'Manicure'], phone: '+919167110005', commissionRate: 18, salaryBase: 25000, status: 'break' as const },
        { name: 'Tanvi Joshi', role: 'Keratin Technician', chairNumber: 'Station HN4', specialties: ['Hair Spa', 'Smoothing'], phone: '+919167110006', commissionRate: 16, salaryBase: 23000, status: 'available' as const },
        { name: 'Kunal Mhatre', role: 'Color Assistant', chairNumber: 'Station HN5', specialties: ['Root Touch-Up'], phone: '+919167110007', commissionRate: 15, salaryBase: 20000, status: 'available' as const },
        { name: 'Roshni Bane', role: 'Spa Therapist', chairNumber: 'Suite HN2', specialties: ['Reflexology', 'Pedicure'], phone: '+919167110008', commissionRate: 16, salaryBase: 22000, status: 'off_duty' as const },
      ]
    : [
        { name: 'Manasi Phadke', role: 'Branch Manager & Master Stylist', chairNumber: 'Station CH1', specialties: ['Bridal', 'Color'], phone: '+919167220001', commissionRate: 22, salaryBase: 37000, status: 'in_chair' as const },
        { name: 'Omkar Patil', role: 'Senior Barber & Stylist', chairNumber: 'Station CH2', specialties: ['Layer Cuts', 'Grooming'], phone: '+919167220002', commissionRate: 18, salaryBase: 26000, status: 'available' as const },
        { name: 'Neha Rane', role: 'Skin Aesthetician', chairNumber: 'Suite CH1', specialties: ['Cryo Facial', 'De-Tan'], phone: '+919167220003', commissionRate: 18, salaryBase: 28000, status: 'available' as const },
        { name: 'Pratik More', role: 'Keratin & Color Specialist', chairNumber: 'Station CH3', specialties: ['Nano Keratin', 'Balayage'], phone: '+919167220004', commissionRate: 20, salaryBase: 29000, status: 'available' as const },
        { name: 'Gauri Tendulkar', role: 'Nail Artist', chairNumber: 'Nail Bar CH1', specialties: ['Manicure', 'Nail Extensions'], phone: '+919167220005', commissionRate: 18, salaryBase: 24000, status: 'break' as const },
        { name: 'Rutuja Shinde', role: 'Spa & Pedicure Expert', chairNumber: 'Suite CH2', specialties: ['Reflexology', 'Aroma Spa'], phone: '+919167220006', commissionRate: 16, salaryBase: 23000, status: 'available' as const },
        { name: 'Harshal Kadam', role: 'Junior Hair Stylist', chairNumber: 'Station CH4', specialties: ['Blowouts', 'Hair Spa'], phone: '+919167220007', commissionRate: 15, salaryBase: 21000, status: 'available' as const },
        { name: 'komal Parab', role: 'Bridal Assistant', chairNumber: 'Station CH5', specialties: ['Draping', 'Styling'], phone: '+919167220008', commissionRate: 16, salaryBase: 22000, status: 'off_duty' as const },
      ];
  const insertedStaff = await SalonStaff.insertMany(
    staffDefs.map((s, idx) => ({
      ...s,
      name: s.name.replace('SiddheshSawant', 'Siddhesh Sawant').replace('komal Parab', 'Komal Parab'),
      tenantId,
      branchId,
      email: `${tag.toLowerCase()}.staff${idx + 1}@centralsalon.in`,
      employeeCode: `${tag}-EMP-${String(idx + 1).padStart(3, '0')}`,
      rating: 4.8,
      avatarColor: idx % 2 === 0 ? 'teal' : 'indigo',
      shiftHours: { start: '10:00', end: '20:30' },
      isActive: true,
    }))
  );

  // Attendance & Payroll for secondary branch
  await SalonAttendance.insertMany(
    insertedStaff.map((st: any, idx: number) => ({
      tenantId,
      branchId,
      staffId: String(st._id),
      staffName: st.name,
      staffRole: st.role,
      date: todayStr,
      checkInTime: slotTime(0, 9, 45 + idx * 5),
      status: idx === 5 ? ('Late' as const) : idx === 7 ? ('Absent' as const) : ('Present' as const),
      workingHours: idx === 7 ? 0 : 8.5,
      notes: `${br.branchName} shift`,
    }))
  );

  await SalonPayroll.insertMany(
    insertedStaff.map((st: any, idx: number) => {
      const salaryBase = Number(st.salaryBase || 24000);
      const commissionEarned = 2400 + idx * 650;
      const bonus = 500;
      const totalDeductions = 200;
      const grossEarnings = salaryBase + commissionEarned + bonus;
      return {
        tenantId,
        branchId,
        staffId: String(st._id),
        staffName: st.name,
        employeeCode: st.employeeCode,
        role: st.role,
        chairNumber: st.chairNumber,
        month: monthKey,
        salaryBase,
        basicWage: Math.round(salaryBase * 0.5),
        hraAllowance: Math.round(salaryBase * 0.3),
        otherAllowance: Math.round(salaryBase * 0.2),
        bonus,
        serviceCount: 6 + idx,
        serviceRevenue: (6 + idx) * 1850,
        serviceCommissionRate: Number(st.commissionRate || 18),
        serviceCommissionEarned: commissionEarned,
        productCommissionEarned: 0,
        totalDeductions,
        professionalTax: 200,
        grossEarnings,
        netPayable: grossEarnings - totalDeductions,
        status: idx % 2 === 0 ? ('paid' as const) : ('approved' as const),
        paidAt: idx % 2 === 0 ? slotTime(-2, 16, 0) : undefined,
      };
    })
  );

  // Seed 20 branch clients
  const clientFirstNames = ['Snehal', 'Vaibhav', 'Madhuri', 'Saurabh', 'ketaki', 'Pranav', 'Swati', 'Tejas', 'Aditi', 'Nilesh', 'Pooja', 'Amol', 'Sheetal', 'Kedar', 'Ashwini', 'Rohan', 'Bhakti', 'Sagar', 'Mrunal', 'Yogesh'];
  const clientLastNames = ['Joshi', 'Kulkarni', 'Desai', 'Gokhale', 'Patil', 'Chitale', 'Bhave', 'Sathe', 'Ranade', 'Naik'];
  const branchClients = await SalonClient.insertMany(
    clientFirstNames.map((fn, idx) => {
      const ln = clientLastNames[idx % clientLastNames.length];
      const tier = idx % 5 === 0 ? 'Platinum' : idx % 3 === 0 ? 'Gold' : idx % 2 === 0 ? 'Silver' : 'None';
      return {
        tenantId,
        branchId,
        name: `${fn.charAt(0).toUpperCase()}${fn.slice(1)} ${ln}`,
        phone: `+919167${isHansnagar ? '31' : '41'}${String(idx + 10).padStart(4, '0')}`,
        email: `${fn.toLowerCase()}.${tag.toLowerCase()}${idx + 1}@example.in`,
        gender: idx % 2 === 0 ? ('female' as const) : ('male' as const),
        segment: tier === 'Platinum' || tier === 'Gold' ? ('VIP' as const) : ('Regular' as const),
        membershipTier: tier,
        loyaltyPoints: 250 + idx * 140,
        walletBalance: idx % 3 === 0 ? 1500 : 0,
        totalVisits: 2 + (idx % 12),
        totalSpent: 4200 + idx * 2900,
        lastVisit: slotTime(-(idx % 14), 14, 0),
        preferredStylist: insertedStaff[idx % insertedStaff.length].name,
        tags: ['salon', br.branchId, tier.toLowerCase()],
      };
    })
  );

  // Products & Batches & Suppliers & PO & Audit
  const prodCatalog = [
    { name: 'Olaplex No.3 Hair Perfector (100ml)', sku: `${tag}-OLA-03`, category: 'Retail' as const, subCategory: 'Hair Care', brand: 'Olaplex', volume: '100ml', unitOfMeasure: 'bottle' as const, stockLevel: 18, lowStockThreshold: 5, mrp: 2950, sellingPrice: 2950, costPrice: 1820, commissionRate: 12 },
    { name: 'Loreal Inoa Ammonia-Free Developer (1L)', sku: `${tag}-LOR-DEV`, category: 'Professional_Supply' as const, subCategory: 'Color & Developer', brand: 'Loreal Pro', volume: '1000ml', unitOfMeasure: 'bottle' as const, stockLevel: 4, lowStockThreshold: 6, mrp: 0, sellingPrice: 0, costPrice: 920, commissionRate: 0 },
    { name: 'Kerastase Elixir Ultime Serum (100ml)', sku: `${tag}-KER-SER`, category: 'Retail' as const, subCategory: 'Hair Care', brand: 'Kerastase', volume: '100ml', unitOfMeasure: 'bottle' as const, stockLevel: 12, lowStockThreshold: 4, mrp: 3600, sellingPrice: 3600, costPrice: 2300, commissionRate: 10 },
    { name: 'O3+ Bridal Glow Facial Kit (Backbar)', sku: `${tag}-O3P-KIT`, category: 'Professional_Supply' as const, subCategory: 'Skin & Facial', brand: 'O3+', volume: '500g', unitOfMeasure: 'pack' as const, stockLevel: 8, lowStockThreshold: 3, mrp: 0, sellingPrice: 0, costPrice: 2150, commissionRate: 0 },
    { name: 'Moroccanoil Treatment Oil (100ml)', sku: `${tag}-MOR-OIL`, category: 'Retail' as const, subCategory: 'Hair Care', brand: 'Moroccanoil', volume: '100ml', unitOfMeasure: 'bottle' as const, stockLevel: 15, lowStockThreshold: 4, mrp: 3450, sellingPrice: 3450, costPrice: 2100, commissionRate: 12 },
    { name: 'Schwarzkopf Bonacure Keratin Mask (750ml)', sku: `${tag}-SCH-MSK`, category: 'Professional_Supply' as const, subCategory: 'Keratin & Spa', brand: 'Schwarzkopf', volume: '750ml', unitOfMeasure: 'pack' as const, stockLevel: 9, lowStockThreshold: 3, mrp: 0, sellingPrice: 0, costPrice: 1750, commissionRate: 0 },
  ];
  const branchProducts = await SalonProduct.insertMany(
    prodCatalog.map((p) => ({
      ...p,
      tenantId,
      branchId,
      price: p.sellingPrice,
      parLevel: p.stockLevel + 8,
      netContentValue: p.volume.includes('1000') ? 1000 : p.volume.includes('750') ? 750 : p.volume.includes('500') ? 500 : 100,
      contentUnit: p.volume.includes('g') ? ('g' as const) : ('ml' as const),
      defaultPiecesPerBatch: 6,
      activeBatchCount: 1,
      totalBatchValue: round2(p.stockLevel * p.costPrice),
      isActive: true,
    }))
  );

  await SalonInventoryBatch.insertMany(
    branchProducts.map((p: any) => {
      const h = calculateBatchHierarchy({
        explicitTotalPieces: p.stockLevel,
        piecesPerBatch: 6,
        netContentPerPiece: p.netContentValue || 100,
        contentUnit: p.contentUnit || 'ml',
        landedCostPerPiece: Number(p.costPrice || 500),
      });
      return {
        tenantId,
        branchId,
        productId: String(p._id),
        sku: p.sku,
        batchNumber: `LOT-${p.sku}`,
        receivedAt: slotTime(-12, 10, 0),
        expiryDate: slotTime(210, 0, 0),
        batchCount: h.batchCount,
        piecesPerBatch: 6,
        totalPieces: p.stockLevel,
        remainingPieces: p.stockLevel,
        unitOfMeasure: p.unitOfMeasure,
        netContentPerPiece: p.netContentValue || 100,
        contentUnit: p.contentUnit || 'ml',
        totalContent: h.totalContent,
        remainingContent: h.totalContent,
        purchaseUnitCost: Number(p.costPrice || 500),
        gstRate: 18,
        itcApplied: true,
        landedCostPerPiece: Number(p.costPrice || 500),
        costPerContentUnit: h.costPerContentUnit,
        batchTotalCost: h.batchTotalCost,
        remainingValue: h.batchTotalCost,
        status: 'active',
        notes: `${br.branchName} opening batch`,
      };
    })
  );

  const supplier = await SalonSupplier.create({
    tenantId,
    branchId,
    name: `${br.branchName.split(' ')[0]} Pro Salon Distributors`,
    contactPerson: 'Rajesh Sawant',
    phone: '+919820771122',
    email: `vendor.${tag.toLowerCase()}@example.in`,
    categories: ['Hair Care', 'Skin & Facial'],
    paymentTerms: 'net_15',
    leadTimeDays: 2,
    isActive: true,
  });

  await SalonPurchaseOrder.create({
    tenantId,
    branchId,
    poNumber: `PO-${tag}-2026-01`,
    supplierId: String(supplier._id),
    supplierName: supplier.name,
    status: 'ordered',
    expectedDeliveryDate: slotTime(2, 14, 0),
    orderedAt: slotTime(-3, 11, 0),
    items: [
      {
        productId: String(branchProducts[1]._id),
        sku: branchProducts[1].sku,
        productName: branchProducts[1].name,
        category: branchProducts[1].category,
        orderedQty: 12,
        receivedQty: 0,
        damagedQty: 0,
        unitCost: Number(branchProducts[1].costPrice),
        gstRate: 18,
        lineTotal: round2(Number(branchProducts[1].costPrice) * 12 * 1.18),
      },
    ],
    subtotal: Number(branchProducts[1].costPrice) * 12,
    taxAmount: Math.round(Number(branchProducts[1].costPrice) * 12 * 0.18),
    totalAmount: Math.round(Number(branchProducts[1].costPrice) * 12 * 1.18),
    paymentMethod: 'upi',
    paymentStatus: 'pending',
    notes: `${br.branchName} developer restock`,
  });

  await SalonStockAudit.create({
    tenantId,
    branchId,
    auditCode: `AUD-${tag}-2026-01`,
    scope: 'Professional_Supply',
    status: 'completed',
    performedBy: insertedStaff[0].name,
    entries: [
      {
        productId: String(branchProducts[1]._id),
        sku: branchProducts[1].sku,
        productName: branchProducts[1].name,
        category: branchProducts[1].category,
        unitCost: Number(branchProducts[1].costPrice),
        systemQty: 4,
        countedQty: 4,
        varianceQty: 0,
        varianceValue: 0,
        reason: 'Matched physical shelf count',
      },
    ],
    totalSkusCounted: 1,
    totalVarianceUnits: 0,
    totalVarianceValue: 0,
    notes: `${br.branchName} monthly audit`,
  });

  // Seed 20 appointments
  const apStChoices = ['confirmed', 'checked_in', 'in_chair', 'completed', 'booked'] as const;
  await SalonAppointment.insertMany(
    Array.from({ length: 20 }, (_, i) => {
      const cli = branchClients[i % branchClients.length];
      const svc = insertedServices[i % insertedServices.length];
      const st = insertedStaff[i % insertedStaff.length];
      const apSt = apStChoices[i % apStChoices.length];
      return {
        tenantId,
        branchId,
        clientName: cli.name,
        clientPhone: cli.phone,
        serviceId: String(svc._id),
        serviceName: svc.name,
        stylistId: String(st._id),
        stylistName: st.name,
        chairNumber: st.chairNumber,
        scheduledTime: slotTime((i % 7) - 3, 10 + (i % 8), (i % 2) * 30),
        durationMinutes: svc.durationMinutes,
        price: svc.price,
        status: apSt,
        completionProcessed: apSt === 'completed',
      };
    })
  );

  // Seed 16 invoices
  const methods = ['upi', 'card', 'cash', 'upi', 'split'] as const;
  await SalonInvoice.insertMany(
    Array.from({ length: 16 }, (_, i) => {
      const cli = branchClients[i % branchClients.length];
      const svc = insertedServices[i % insertedServices.length];
      const st = insertedStaff[i % insertedStaff.length];
      const method = methods[i % methods.length];
      const total = round2(svc.price * 1.18);
      return {
        tenantId,
        branchId,
        invoiceId: `INV-${tag}-2026-${String(i + 1).padStart(3, '0')}`,
        clientId: String(cli._id),
        clientName: cli.name,
        clientPhone: cli.phone,
        lineItems: [
          {
            itemId: String(svc._id),
            itemType: 'service' as const,
            name: svc.name,
            category: svc.category,
            quantity: 1,
            unitPrice: svc.price,
            totalPrice: svc.price,
            staffId: String(st._id),
            staffName: st.name,
            commissionRate: svc.commissionRate,
          },
        ],
        subtotal: svc.price,
        discountAmount: 0,
        taxPercentage: 18,
        cgstAmount: round2(svc.price * 0.09),
        sgstAmount: round2(svc.price * 0.09),
        totalAmount: total,
        paymentMethod: method,
        splitDetails: method === 'split' ? { upi: round2(total * 0.6), cash: round2(total * 0.4) } : undefined,
        status: i === 14 ? ('pending' as const) : ('paid' as const),
        paidAt: i === 14 ? undefined : slotTime(-(i % 10), 15, 0),
        whatsappReceiptSent: i !== 14,
      };
    })
  );

  // Seed expenses, waitlist, packages, coupons, gift cards, cash shift, forms
  await SalonExpense.insertMany([
    { tenantId, branchId, expenseId: `EXP-${tag}-01`, title: `${br.branchName} Lease`, category: 'Rent & Lease' as const, amount: 85000, paymentMethod: 'bank_transfer' as const, paidTo: 'Thane Estates LLP', invoiceRefNumber: `${tag}-RNT-01`, expenseDate: slotTime(-5, 11, 0), status: 'paid' as const },
    { tenantId, branchId, expenseId: `EXP-${tag}-02`, title: 'MSEDCL Electricity & HVAC', category: 'Utilities & Electricity' as const, amount: 14800, paymentMethod: 'upi' as const, paidTo: 'MSEDCL Thane', invoiceRefNumber: `${tag}-UTL-02`, expenseDate: slotTime(-3, 13, 0), status: 'paid' as const },
    { tenantId, branchId, expenseId: `EXP-${tag}-03`, title: 'Backbar Consumables & Towels', category: 'Salon Supplies & Products' as const, amount: 9400, paymentMethod: 'cash' as const, paidTo: 'Thane Salon Supply', invoiceRefNumber: `${tag}-SUP-03`, expenseDate: slotTime(-1, 16, 0), status: 'paid' as const },
  ]);

  await SalonWaitlist.insertMany([
    { tenantId, branchId, clientName: branchClients[0].name, clientPhone: branchClients[0].phone, serviceName: insertedServices[2].name, stylistName: insertedStaff[0].name, requestedDate: todayStr, preferredTime: 'Evening (5:00 PM - 8:00 PM)', status: 'Waiting' as const, notes: `${br.branchName} priority waitlist` },
    { tenantId, branchId, clientName: branchClients[1].name, clientPhone: branchClients[1].phone, serviceName: insertedServices[3].name, stylistName: insertedStaff[1].name, requestedDate: todayStr, preferredTime: 'Afternoon (1:00 PM - 5:00 PM)', status: 'Notified' as const, notifiedAt: slotTime(0, 10, 0), notifiedMessage: 'Chair opened at 4:00 PM' },
  ]);

  await SalonPackageTemplate.insertMany([
    { tenantId, branchId, name: `${br.branchName.split(' ')[0]} Glow & Keratin Series`, category: 'Hair Therapy', description: '4 signature salon sessions valid for 120 days.', sessionsCount: 4, validityDays: 120, price: 11200, originalValue: 14500, savingsAmount: 3300, badgeText: 'Branch Favorite', servicesIncluded: [{ serviceName: insertedServices[3].name, quantity: 4 }], isActive: true },
    { tenantId, branchId, name: `${br.branchName.split(' ')[0]} Executive Grooming Club`, category: "Men's Grooming", description: '5 grooming cut & beard spa passes.', sessionsCount: 5, validityDays: 150, price: 2900, originalValue: 3500, savingsAmount: 600, badgeText: 'Value Pass', servicesIncluded: [{ serviceName: insertedServices[6].name, quantity: 5 }], isActive: true },
  ]);

  await SalonCoupon.create({
    tenantId,
    branchId,
    code: `${tag}15`,
    title: `${br.branchName} 15% Privilege`,
    description: '15% off services above Rs. 1,200.',
    type: 'percentage',
    value: 15,
    maxDiscountAmount: 750,
    minSubtotal: 1200,
    applicableTo: 'services',
    perUserLimit: 2,
    totalMaxUses: 200,
    usedCount: 1,
    active: true,
  });

  await SalonGiftCard.insertMany([
    { tenantId, branchId, code: `${tag}-GC-1001`, initialBalance: 3000, remainingBalance: 3000, expiresAt: slotTime(180, 23, 59), status: 'active' as const, purchaserName: branchClients[0].name, purchaserPhone: branchClients[0].phone, recipientName: branchClients[2].name, recipientPhone: branchClients[2].phone, issuedBy: insertedStaff[0].name, paymentMethod: 'upi' as const, notes: `${br.branchName} Gift Card` },
    { tenantId, branchId, code: `${tag}-GC-1002`, initialBalance: 5000, remainingBalance: 3500, expiresAt: slotTime(240, 23, 59), status: 'active' as const, purchaserName: branchClients[3].name, purchaserPhone: branchClients[3].phone, recipientName: branchClients[4].name, recipientPhone: branchClients[4].phone, issuedBy: insertedStaff[1].name, paymentMethod: 'cash' as const, notes: `${br.branchName} Festive Voucher` },
  ]);

  await SalonCashShift.create({
    tenantId,
    branchId,
    openedAt: slotTime(-1, 10, 0),
    closedAt: slotTime(-1, 21, 0),
    status: 'closed',
    openingCash: 4000,
    cashSales: 3200,
    giftCardCashSales: 5000,
    pettyCashExpenses: 900,
    cashRefunds: 0,
    expectedCash: 11300,
    countedNotes: { 500: 18, 200: 8, 100: 6, 50: 2, 20: 0, 10: 0, coins: 0 },
    actualCash: 11300,
    variance: 0,
    openedBy: insertedStaff[0].name,
    closedBy: insertedStaff[0].name,
    notes: `${br.branchName} closed drawer`,
  });

  const tpl = await SalonFormTemplate.create({
    tenantId,
    branchId,
    title: `${br.branchName.split(' ')[0]} Color & Skin Consent`,
    category: 'Chemical & Color',
    description: 'Mandatory patch test and allergy declaration.',
    estimatedMinutes: 3,
    requiresPatchTest: true,
    requiredForServices: [insertedServices[2].name],
    activeSubmissionsCount: 2,
    isPopular: true,
    fields: [{ id: 'f1', label: 'Any known allergy to hair color or ammonium?', type: 'boolean', required: true, isAllergyTrigger: true }],
  });

  await SalonFormSubmission.insertMany([
    { tenantId, branchId, templateId: String(tpl._id), formTitle: tpl.title, category: tpl.category, clientName: branchClients[0].name, clientPhone: branchClients[0].phone, stylistName: insertedStaff[0].name, status: 'signed' as const, hasAllergies: false, allergyDetails: [], signatureData: 'Signed at studio desk', answers: { f1: false } },
    { tenantId, branchId, templateId: String(tpl._id), formTitle: tpl.title, category: tpl.category, clientName: branchClients[2].name, clientPhone: branchClients[2].phone, stylistName: insertedStaff[1].name, status: 'flagged' as const, hasAllergies: true, allergyDetails: ['Sensitive to PPD developer'], signatureData: 'Signed at studio desk', answers: { f1: true } },
  ]);

  await seedBranchWhatsAppConversations(tenantId, br, branchClients);
}

async function seedBranchWhatsAppConversations(
  tenantId: string,
  br: BranchBlueprint,
  branchClients?: Array<{ _id: any; name: string; phone: string; email?: string; membershipTier?: string; totalVisits?: number; totalSpent?: number }>
): Promise<void> {
  if (!mongoose.Types.ObjectId.isValid(tenantId)) return;
  const tenantObjId = new mongoose.Types.ObjectId(tenantId);
  const isHansnagar = br.branchId === 'branch_hansnagar';
  const isCharai = br.branchId === 'branch_charai';
  if (!isHansnagar && !isCharai) return;

  const phoneNumberId = isHansnagar ? 'cst_phone_hansnagar_02' : 'cst_phone_charai_03';
  const channelLabel = isHansnagar ? 'Hansnagar' : 'Charai';

  const sourceClients =
    branchClients && branchClients.length > 0
      ? branchClients.slice(0, 8)
      : await SalonClient.find({ tenantId, branchId: br.branchId })
          .select('_id name phone email membershipTier totalVisits totalSpent')
          .limit(8)
          .lean();

  const samplePrompts = isHansnagar
    ? [
        'Hi! Can I book French Balayage at Hansnagar tomorrow around 4 PM?',
        'Need an evening keratin smoothing slot this Friday at Hansnagar.',
        'Is Aarti available for bridal trial consultation today?',
        'Please share my invoice and loyalty points balance from last visit.',
        'Can I reschedule my 5 PM Hydra-Facial to 6:30 PM?',
        'Do you have Olaplex No.3 serum in stock at Hansnagar branch?',
        'Thank you so much for the blowout, loved it!',
        'Looking to book Russian Manicure with Shruti on Saturday morning.',
      ]
    : [
        'Hello Charai team, can you confirm my 11:30 AM haircut with Omkar?',
        'Hi! Any walk-in chair free right now at Charai Corner?',
        'Need a Cryo Facial + De-Tan combo pricing for this weekend.',
        'Please send the Charai branch Google location pin.',
        'Can we add my sister for nail extensions along with my hair spa?',
        'Shared my allergy consent form for hair color at Charai.',
        'Thanks! See you at 5 PM today.',
        'Do you have bridal drape & trial slots open next Thursday?',
      ];

  for (let i = 0; i < sourceClients.length; i++) {
    const cli = sourceClients[i];
    const cleanPhone = String(cli.phone || '').trim();
    if (!cleanPhone) continue;
    const nowMs = Date.now();
    const inboundAt = new Date(nowMs - (i * 42 + 8) * 60 * 1000);
    const needsReply = i < 4;
    const isResolved = i === 6;

    let customer = await Customer.findOne({ tenantId: tenantObjId, phone: cleanPhone });
    if (!customer) {
      customer = await Customer.create({
        tenantId: tenantObjId,
        lastChannelPhoneNumberId: phoneNumberId,
        channelLabel,
        name: cli.name,
        whatsappName: cli.name,
        phone: cleanPhone,
        email: cli.email,
        tags: ['salon', 'Salon Client', br.branchId],
        customFields: new Map<string, any>([
          ['vertical', 'salon'],
          ['branchId', br.branchId],
          ['salonClientId', String(cli._id)],
          ['membershipTier', String(cli.membershipTier || 'Standard')],
          ['totalVisits', Number(cli.totalVisits || 2)],
          ['totalSpent', Number(cli.totalSpent || 4500)],
        ]),
        chatStatus: isResolved ? 'resolved' : 'open',
        leadStage: i % 2 === 0 ? 'consultation_booked' : 'engaged',
        chatQueue: 'General',
        needsReply,
        slaBreached: false,
        optOut: false,
        lastMessageReceivedAt: inboundAt,
        lastMessageSentAt: isResolved ? new Date(inboundAt.getTime() + 4 * 60 * 1000) : undefined,
        lastInteraction: inboundAt,
        sourceChannel: 'whatsapp',
      });

      await Message.create({
        tenantId: tenantObjId,
        customerId: customer._id,
        direction: 'inbound',
        senderType: 'customer',
        messageType: 'text',
        content: samplePrompts[i % samplePrompts.length],
        status: 'delivered',
        createdAt: inboundAt,
      });

      if (!needsReply) {
        await Message.create({
          tenantId: tenantObjId,
          customerId: customer._id,
          direction: 'outbound',
          senderType: 'agent',
          messageType: 'text',
          content: `Hi ${cli.name.split(' ')[0]}, ${channelLabel} branch desk here! Your slot request has been noted and confirmed.`,
          status: 'read',
          createdAt: new Date(inboundAt.getTime() + 4 * 60 * 1000),
        });
      }
    }
  }
}

export async function seedLaunchSalonWorkspaces(options: {
  resetPassword?: boolean;
  forceReseed?: boolean;
  cleanLegacyDemo?: boolean;
  demoSize?: DemoDatasetSize;
  silent?: boolean;
} = {}) {
  const defaultPassword =
    process.env.SEED_LAUNCH_PASSWORD || 'TharoLaunch@2026!';

  if (options.cleanLegacyDemo !== false) {
    await purgeLegacyDemoData();
  }

  const blueprints: WorkspaceBlueprint[] = [
    {
      tenantName: 'Central Salon Thane',
      slug: 'central-salon-thane',
      planTier: 'ultra',
      hasMultiBranchRouting: true,
      datasetSize: options.demoSize || 'large',
      owner: {
        username: 'himankl',
        name: process.env.HIMANK_NAME || 'Himank L',
        email: (process.env.HIMANK_EMAIL || 'himanklalani@gmail.com').trim().toLowerCase(),
        password: process.env.HIMANK_PASSWORD || defaultPassword,
        phone: '+919167672850',
      },
      branches: [
        {
          branchId: 'main',
          branchName: 'Maitri Garden (Flagship)',
          code: 'CST-MG',
          type: 'Flagship',
          isPrimary: true,
          address: 'Shop 4-6, Maitri Garden, Pokhran Road No. 2, Thane West',
          city: 'Thane',
          state: 'Maharashtra',
          pincode: '400610',
          chairsCount: 8,
          phone: '+919167672850',
          email: 'maitrigarden@centralsalon.in',
        },
        {
          branchId: 'branch_hansnagar',
          branchName: 'Hansnagar Branch',
          code: 'CST-HN',
          type: 'Satellite',
          isPrimary: false,
          address: 'Ground Floor, Hansnagar CHS, Near Pratap Cinema, Thane West',
          city: 'Thane',
          state: 'Maharashtra',
          pincode: '400601',
          chairsCount: 5,
          phone: '+919820000102',
          email: 'hansnagar@centralsalon.in',
        },
        {
          branchId: 'branch_charai',
          branchName: 'Charai Branch',
          code: 'CST-CH',
          type: 'Satellite',
          isPrimary: false,
          address: 'Shop 2, Charai Corner, Near Talao Pali, Thane West',
          city: 'Thane',
          state: 'Maharashtra',
          pincode: '400601',
          chairsCount: 5,
          phone: '+919820000103',
          email: 'charai@centralsalon.in',
        },
      ],
    },
    {
      tenantName: 'Santosh Salon',
      slug: 'santosh-salon',
      planTier: 'basic',
      hasMultiBranchRouting: false,
      datasetSize: options.demoSize || 'medium',
      owner: {
        username: 'ronakr',
        name: process.env.RONAK_NAME || 'Ronak R',
        email: (process.env.RONAK_EMAIL || 'rathodronak006@gmail.com').trim().toLowerCase(),
        password: process.env.RONAK_PASSWORD || defaultPassword,
        phone: '+918291345513',
      },
      branches: [
        {
          branchId: 'main',
          branchName: 'Naupada Branch',
          code: 'SS-NP',
          type: 'Flagship',
          isPrimary: true,
          address: 'Gokhale Road, Near Gaondevi Mandir, Naupada, Thane West',
          city: 'Thane',
          state: 'Maharashtra',
          pincode: '400602',
          chairsCount: 6,
          phone: '+918291345513',
          email: 'naupada@santoshsalon.in',
        },
      ],
    },
  ];

  const results: Array<{
    tenantId: string;
    slug: string;
    tenantName: string;
    email: string;
    datasetSize: DemoDatasetSize;
    branches: string[];
  }> = [];

  for (const bp of blueprints) {
    const defaultChannels: Partial<IWhatsAppChannel>[] =
      bp.slug === 'central-salon-thane'
        ? [
            {
              channelId: 'cst_maitri_garden',
              label: 'Maitri Garden',
              branchId: 'main',
              wabaId: 'waba_cst_thane_01',
              phoneNumberId: 'cst_phone_maitri_01',
              displayPhoneNumber: '+919167672850',
              accessToken: 'mock_token_cst_maitri_01',
              webhookVerifyToken: 'kernel_verify_token',
              qualityRating: 'GREEN',
              messagingLimitTier: 'TIER_10K',
              isDefault: true,
              assignedQueues: ['general', 'vip'],
              status: 'CONNECTED',
              connectionMode: 'cloud_api',
              throughputMps: 80,
              coexStatus: 'active',
              healthStatus: 'active',
            },
            {
              channelId: 'cst_hansnagar',
              label: 'Hansnagar',
              branchId: 'branch_hansnagar',
              wabaId: 'waba_cst_thane_01',
              phoneNumberId: 'cst_phone_hansnagar_02',
              displayPhoneNumber: '+919820000102',
              accessToken: 'mock_token_cst_hansnagar_02',
              webhookVerifyToken: 'kernel_verify_token',
              qualityRating: 'GREEN',
              messagingLimitTier: 'TIER_10K',
              isDefault: false,
              assignedQueues: ['general'],
              status: 'CONNECTED',
              connectionMode: 'coex',
              throughputMps: 15,
              coexStatus: 'active',
              healthStatus: 'active',
            },
            {
              channelId: 'cst_charai',
              label: 'Charai',
              branchId: 'branch_charai',
              wabaId: 'waba_cst_thane_01',
              phoneNumberId: 'cst_phone_charai_03',
              displayPhoneNumber: '+919820000103',
              accessToken: 'mock_token_cst_charai_03',
              webhookVerifyToken: 'kernel_verify_token',
              qualityRating: 'GREEN',
              messagingLimitTier: 'TIER_10K',
              isDefault: false,
              assignedQueues: ['general'],
              status: 'CONNECTED',
              connectionMode: 'cloud_api',
              throughputMps: 80,
              coexStatus: 'active',
              healthStatus: 'active',
            },
          ]
        : [
            {
              channelId: 'ss_naupada',
              label: 'Naupada Branch',
              branchId: 'main',
              wabaId: 'waba_ss_naupada_01',
              phoneNumberId: 'ss_phone_naupada_01',
              displayPhoneNumber: '+918291345513',
              accessToken: 'mock_token_ss_naupada_01',
              webhookVerifyToken: 'kernel_verify_token',
              qualityRating: 'GREEN',
              messagingLimitTier: 'TIER_1K',
              isDefault: true,
              assignedQueues: ['general'],
              status: 'CONNECTED',
              connectionMode: 'cloud_api',
              throughputMps: 80,
              coexStatus: 'active',
              healthStatus: 'active',
            },
          ];

    const tierSpec = buildEntitlementsForPlanTier(bp.planTier);
    let tenant = await Tenant.findOne({ slug: bp.slug });
    if (!tenant) {
      tenant = await Tenant.create({
        name: bp.tenantName,
        slug: bp.slug,
        vertical: 'salon',
        active: true,
        planTier: bp.planTier,
        billingStatus: 'active',
        subscriptionStatus: 'active',
        entitlements: {
          ...tierSpec.entitlements,
          hasMultiBranchRouting: bp.hasMultiBranchRouting,
        },
        pipoCredits: {
          planTierKey: tierSpec.pipoTierKey,
          monthlyQuota: tierSpec.monthlyPipoCredits,
          monthlyRemaining: tierSpec.monthlyPipoCredits,
          topUpBalance: 0,
          usedThisCycle: 0,
          lifetimeUsed: 0,
          cycleResetAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          branchAllocationEnabled: bp.planTier === 'ultra',
        },
        channels: defaultChannels as any,
        settings: {
          multiNumberEnabled: bp.hasMultiBranchRouting,
          slaThresholdMinutes: 15,
          autoAssignPolicy: 'round_robin',
          humanTakeoverMuteMinutes: 45,
          defaultSlotDurationMinutes: 30,
          defaultCapacityCount: bp.branches[0]?.chairsCount || 4,
          businessHours: {
            start: '10:00',
            end: '21:00',
            timezone: 'Asia/Kolkata',
          },
          salonPolicy: { ...DEFAULT_SALON_POLICY },
        },
        paymentGateways: {
          upiDirect: { enabled: false, vpa: '', payeeName: bp.tenantName },
          razorpay: { enabled: false, keyId: '' },
          cashfree: { enabled: false, environment: 'sandbox', appId: '' },
          phonepe: { enabled: false, environment: 'sandbox', merchantId: '' },
          payu: { enabled: false, environment: 'sandbox', merchantKey: '' },
          bankDetails: { enabled: false, accountType: 'current' },
          vaultLock: { locked: false },
        },
        invoicing: {
          legalName: bp.tenantName,
          gstin: '',
          address: bp.branches[0]?.address || '',
          phone: bp.branches[0]?.phone || '',
          email: bp.branches[0]?.email || bp.owner.email,
          invoicePrefix: bp.slug === 'central-salon-thane' ? 'CST-INV' : 'SS-INV',
          defaultTaxRate: 18,
          receiptFooterText: `Thank you for visiting ${bp.tenantName}.`,
        },
      });
    } else {
      const hasLiveChannels = (tenant.channels || []).some(
        (c: any) =>
          c.accessToken &&
          !String(c.accessToken).startsWith('mock_') &&
          !String(c.accessToken).startsWith('demo_')
      );
      const needsChannelBackfill =
        !hasLiveChannels &&
        ((bp.slug === 'central-salon-thane' && (tenant.channels?.length || 0) < 3) ||
          (tenant.channels?.length || 0) === 0);

      await Tenant.updateOne(
        { _id: tenant._id },
        {
          $set: {
            name: bp.tenantName,
            vertical: 'salon',
            active: true,
            planTier: bp.planTier,
            billingStatus: 'active',
            subscriptionStatus: 'active',
            'entitlements.maxBranches': tierSpec.entitlements.maxBranches,
            'entitlements.maxRosterStaff': tierSpec.entitlements.maxRosterStaff,
            'entitlements.hasMultiBranchRouting': bp.hasMultiBranchRouting,
            'entitlements.maxWhatsAppNumbers': tierSpec.entitlements.maxWhatsAppNumbers,
            'entitlements.maxAgentSeats': tierSpec.entitlements.maxAgentSeats,
            ...(needsChannelBackfill
              ? {
                  channels: defaultChannels,
                  'settings.multiNumberEnabled': bp.hasMultiBranchRouting,
                }
              : {}),
          },
        }
      );
    }

    const tenantIdStr = tenant._id.toString();

    for (const br of bp.branches) {
      await SalonSettings.findOneAndUpdate(
        { tenantId: tenantIdStr, branchId: br.branchId },
        {
          $setOnInsert: {
            tenantId: tenantIdStr,
            branchId: br.branchId,
            branchName: br.branchName,
            code: br.code,
            type: br.type,
            isPrimary: br.isPrimary,
            isActive: true,
            address: br.address,
            city: br.city,
            state: br.state,
            pincode: br.pincode,
            chairsCount: br.chairsCount,
            stationsCount: br.chairsCount,
            branchManager: bp.owner.name,
            phone: br.phone,
            email: br.email,
            gstin: '',
            upiVpa: '',
            payeeName: `${bp.tenantName} - ${br.branchName}`,
            businessHours: {
              start: '10:00',
              end: '21:00',
              timezone: 'Asia/Kolkata',
            },
            defaultSlotDurationMinutes: 30,
            defaultCapacityCount: br.chairsCount,
            holidays: [],
            weeklyOffDays: [],
          },
        },
        { upsert: true, new: true }
      );

      await SalonInventorySettings.findOneAndUpdate(
        { tenantId: tenantIdStr, branchId: br.branchId },
        {
          $setOnInsert: {
            tenantId: tenantIdStr,
            branchId: br.branchId,
            ...DEFAULT_INVENTORY_SETTINGS,
          },
        },
        { upsert: true, new: true }
      );
    }

    // Ensure tenant-isolated Salon Chain Owner (`TENANT_ADMIN`, Membership `'owner'`)
    // Platform `SUPER_ADMIN` is reserved strictly for HQ founders (e.g. `cockpit@tharo.tech`).
    const platformOwnerEmails = new Set(
      [
        process.env.SUPER_ADMIN_EMAIL || '',
        ...(process.env.HQ_OWNER_EMAILS || '').split(','),
        'cockpit@tharo.tech',
      ]
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    );
    const isPlatformFounderEmail = platformOwnerEmails.has(bp.owner.email.trim().toLowerCase());
    let user = await User.findOne({ email: bp.owner.email });
    const passwordHash = await hashPassword(bp.owner.password);

    if (!user) {
      user = await User.create({
        name: bp.owner.name,
        email: bp.owner.email,
        passwordHash,
        tenantId: tenant._id,
        role: isPlatformFounderEmail ? 'SUPER_ADMIN' : 'TENANT_ADMIN',
        primaryMobile: bp.owner.phone,
        maskPhoneNumbers: false,
        canExportCsv: true,
        isActive: true,
        avatarBadge: 'OWNER',
      });
    } else {
      const updatePatch: Record<string, any> = {
        name: bp.owner.name,
        tenantId: tenant._id,
        role: isPlatformFounderEmail ? 'SUPER_ADMIN' : 'TENANT_ADMIN',
        primaryMobile: bp.owner.phone,
        maskPhoneNumbers: false,
        canExportCsv: true,
        isActive: true,
      };
      if (options.resetPassword) {
        updatePatch.passwordHash = passwordHash;
      }
      await User.updateOne({ _id: user._id }, { $set: updatePatch });
    }

    await upsertMembershipWithSafeUserSync({
      userId: user._id,
      tenantId: tenant._id,
      role: 'owner',
      branchId: 'main',
      syncUserPointerMode: 'force_switch',
    });

    const [existingSvcs, existingAppts] = await Promise.all([
      SalonService.countDocuments({ tenantId: tenantIdStr }),
      SalonAppointment.countDocuments({ tenantId: tenantIdStr }),
    ]);
    const shouldSeed =
      bp.datasetSize !== 'no_data' &&
      (Boolean(options.forceReseed) || (existingSvcs === 0 && existingAppts === 0));

    if (shouldSeed) {
      await seedSalonDataset(tenantIdStr, bp.datasetSize, true, { preserveBranches: true });
      for (const br of bp.branches) {
        if (br.branchId !== 'main') {
          await seedSecondaryThaneBranch(tenantIdStr, br);
        }
      }
    }

    if (bp.slug === 'central-salon-thane') {
      await Customer.updateMany(
        {
          tenantId: tenant._id,
          $or: [
            { lastChannelPhoneNumberId: { $exists: false } },
            { lastChannelPhoneNumberId: null },
            { lastChannelPhoneNumberId: '' },
          ],
          'customFields.branchId': { $nin: ['branch_hansnagar', 'branch_charai'] },
        },
        {
          $set: {
            lastChannelPhoneNumberId: 'cst_phone_maitri_01',
            channelLabel: 'Maitri Garden',
            'customFields.branchId': 'main',
          },
        }
      );
      for (const br of bp.branches) {
        if (br.branchId !== 'main') {
          await seedBranchWhatsAppConversations(tenantIdStr, br);
        }
      }
    } else if (bp.slug === 'santosh-salon') {
      await Customer.updateMany(
        {
          tenantId: tenant._id,
          $or: [
            { lastChannelPhoneNumberId: { $exists: false } },
            { lastChannelPhoneNumberId: null },
            { lastChannelPhoneNumberId: '' },
          ],
        },
        {
          $set: {
            lastChannelPhoneNumberId: 'ss_phone_naupada_01',
            channelLabel: 'Naupada Branch',
            'customFields.branchId': 'main',
          },
        }
      );
    }

    // Ensure founder SalonStaff entry exists on primary branch
    const existingStaff = await SalonStaff.findOne({
      tenantId: tenantIdStr,
      email: bp.owner.email,
    }).lean();

    if (!existingStaff) {
      await SalonStaff.create({
        tenantId: tenantIdStr,
        branchId: 'main',
        name: bp.owner.name,
        email: bp.owner.email,
        phone: bp.owner.phone,
        role: 'Manager',
        employeeCode: `${bp.owner.username.toUpperCase()}-001`,
        specialties: ['Salon Management', 'VIP Consultations'],
        commissionRate: 0,
        status: 'available',
        isActive: true,
        shiftStart: '10:00',
        shiftEnd: '21:00',
      });
    }

    results.push({
      tenantId: tenantIdStr,
      slug: bp.slug,
      tenantName: bp.tenantName,
      email: bp.owner.email,
      datasetSize: bp.datasetSize,
      branches: bp.branches.map((b) => `${b.branchName} (${b.branchId})`),
    });
  }

  if (!options.silent) {
    console.log('\nLaunch Salon workspaces and Tenant Admin owner accounts ready:');
    for (const r of results) {
      console.log(`  - ${r.tenantName} [${r.slug}] (${r.datasetSize}) -> ${r.email}`);
      console.log(`    Branches (${r.branches.length}): ${r.branches.join(', ')}`);
    }
    console.log(`\nPassword used (unless user already existed): ${defaultPassword}\n`);
  }

  return results;
}

if (require.main === module) {
  const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/whatsapp_kernel';
  const resetPassword = process.argv.includes('--reset-password');
  const keepExisting = process.argv.includes('--keep-existing');
  const sizeArg = process.argv.find((a) => a.startsWith('--size='));
  const rawArgSize = sizeArg ? sizeArg.split('=')[1] : undefined;
  const demoSize: DemoDatasetSize | undefined =
    rawArgSize === 'no_data' || rawArgSize === 'large' || rawArgSize === 'medium'
      ? rawArgSize
      : undefined;

  mongoose
    .connect(MONGO_URI)
    .then(async () => {
      await seedLaunchSalonWorkspaces({
        resetPassword,
        forceReseed: !keepExisting,
        cleanLegacyDemo: true,
        demoSize,
        silent: false,
      });
      await mongoose.disconnect();
    })
    .catch(async (err) => {
      console.error('Launch Salon seed failed:', err);
      await mongoose.disconnect().catch(() => {});
      process.exit(1);
    });
}
