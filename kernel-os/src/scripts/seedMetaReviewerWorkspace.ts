/**
 * Clean Meta App Review Workspace Seeder (Zero Demo Data)
 *
 * Idempotently provisions an isolated, empty Salon OS workspace & TENANT_ADMIN account
 * (`meta-reviewer@tharo.tech`) for Meta Tech Provider App Review:
 *   - Zero demo clients, zero demo appointments, zero fake channels, zero mock templates
 *   - `demoSeedState.salon = 'no_data'` so auto-seeding never populates dummy records
 *   - `role = 'TENANT_ADMIN'` (strictly isolated from HQ and other workspaces)
 *   - `twoFactorEnabled = false` so Meta reviewers never hit a 2FA wall
 *   - `planTier = 'pro'`, `billingStatus = 'active'`, `subscriptionStatus = 'active'`
 *
 * Usage:
 *   cd kernel-os && MONGO_URI="<atlas-uri>" META_REVIEWER_PASSWORD="<password>" npm run seed:meta-reviewer
 */

import dotenv from 'dotenv';
import mongoose from 'mongoose';
import User from '../core/auth/User';
import { hashPassword } from '../core/auth/authService';
import { upsertMembershipWithSafeUserSync } from '../core/auth/Membership';
import Tenant from '../core/tenant/Tenant';
import SalonSettings from '../models/salon/SalonSettings';
import SalonInventorySettings from '../models/salon/SalonInventorySettings';
import { DEFAULT_INVENTORY_SETTINGS } from '../core/salon/salonInventoryAccounting';
import { DEFAULT_SALON_POLICY } from '../core/salon/salonPolicy';
import { buildEntitlementsForPlanTier } from '../core/billing/planCatalog';

dotenv.config();

export async function seedMetaReviewerWorkspace(options?: {
  email?: string;
  password?: string;
  resetPassword?: boolean;
}) {
  const reviewerEmail = (
    options?.email ||
    process.env.META_REVIEWER_EMAIL ||
    'meta-reviewer@tharo.tech'
  )
    .trim()
    .toLowerCase();
  const reviewerPassword =
    options?.password ||
    process.env.META_REVIEWER_PASSWORD ||
    'TharoReview@2026!';
  const tenantSlug = 'tharo-meta-review';
  const tenantName = 'Tharo Review Salon';

  const tierSpec = buildEntitlementsForPlanTier('pro');

  let tenant = await Tenant.findOne({ slug: tenantSlug });
  if (!tenant) {
    tenant = await Tenant.create({
      name: tenantName,
      slug: tenantSlug,
      vertical: 'salon',
      active: true,
      planTier: 'pro',
      billingStatus: 'active',
      subscriptionStatus: 'active',
      demoSeedState: {
        salon: 'no_data',
        dental: 'no_data',
        developer_os: 'no_data',
        broker_os: 'no_data',
      },
      entitlements: {
        ...tierSpec.entitlements,
        maxWhatsAppNumbers: Math.max(3, tierSpec.entitlements.maxWhatsAppNumbers || 3),
        hasMultiBranchRouting: false,
      },
      pipoCredits: {
        planTierKey: tierSpec.pipoTierKey,
        monthlyQuota: tierSpec.monthlyPipoCredits,
        monthlyRemaining: tierSpec.monthlyPipoCredits,
        topUpBalance: 0,
        usedThisCycle: 0,
        lifetimeUsed: 0,
        cycleResetAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        branchAllocationEnabled: true,
        branchAllocations: [
          {
            branchId: 'main',
            branchName: 'Main Salon',
            balance: tierSpec.monthlyPipoCredits,
            allocatedTotal: tierSpec.monthlyPipoCredits,
            usedThisCycle: 0,
            lifetimeUsed: 0,
            updatedAt: new Date(),
          },
        ],
      },
      channels: [],
      settings: {
        multiNumberEnabled: false,
        allowMemberSelfConnectWhatsapp: true,
        slaThresholdMinutes: 15,
        autoAssignPolicy: 'round_robin',
        humanTakeoverMuteMinutes: 45,
        defaultSlotDurationMinutes: 30,
        defaultCapacityCount: 4,
        businessHours: {
          start: '10:00',
          end: '21:00',
          timezone: 'Asia/Kolkata',
        },
        salonPolicy: { ...DEFAULT_SALON_POLICY },
      },
      paymentGateways: {
        upiDirect: { enabled: false, vpa: '', payeeName: tenantName },
        razorpay: { enabled: false, keyId: '' },
        cashfree: { enabled: false, environment: 'sandbox', appId: '' },
        phonepe: { enabled: false, environment: 'sandbox', merchantId: '' },
        payu: { enabled: false, environment: 'sandbox', merchantKey: '' },
        bankDetails: { enabled: false, accountType: 'current' },
        vaultLock: { locked: false },
      },
      invoicing: {
        legalName: tenantName,
        gstin: '',
        address: 'Mumbai, Maharashtra, India',
        phone: '',
        email: reviewerEmail,
        invoicePrefix: 'TRS-INV',
        defaultTaxRate: 18,
        receiptFooterText: `Thank you for visiting ${tenantName}.`,
      },
    });
  } else {
    await Tenant.updateOne(
      { _id: tenant._id },
      {
        $set: {
          name: tenantName,
          vertical: 'salon',
          active: true,
          planTier: 'pro',
          billingStatus: 'active',
          subscriptionStatus: 'active',
          'demoSeedState.salon': 'no_data',
          'demoSeedState.dental': 'no_data',
          'demoSeedState.developer_os': 'no_data',
          'demoSeedState.broker_os': 'no_data',
          'entitlements.maxWhatsAppNumbers': Math.max(
            3,
            tierSpec.entitlements.maxWhatsAppNumbers || 3
          ),
          'settings.allowMemberSelfConnectWhatsapp': true,
          'pipoCredits.branchAllocationEnabled': true,
          'pipoCredits.branchAllocations': [
            {
              branchId: 'main',
              branchName: 'Main Salon',
              balance: tierSpec.monthlyPipoCredits,
              allocatedTotal: tierSpec.monthlyPipoCredits,
              usedThisCycle: 0,
              lifetimeUsed: 0,
              updatedAt: new Date(),
            },
          ],
        },
      }
    );
  }

  const tenantIdStr = tenant._id.toString();

  await SalonSettings.findOneAndUpdate(
    { tenantId: tenantIdStr, branchId: 'main' },
    {
      $setOnInsert: {
        tenantId: tenantIdStr,
        branchId: 'main',
        branchName: 'Main Salon',
        code: 'MAIN',
        type: 'Flagship',
        isPrimary: true,
        isActive: true,
        address: 'Mumbai, Maharashtra, India',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001',
        chairsCount: 4,
        stationsCount: 4,
        branchManager: 'Meta App Reviewer',
        phone: '',
        email: reviewerEmail,
        gstin: '',
        upiVpa: '',
        payeeName: tenantName,
        businessHours: {
          start: '10:00',
          end: '21:00',
          timezone: 'Asia/Kolkata',
        },
        defaultSlotDurationMinutes: 30,
        defaultCapacityCount: 4,
        holidays: [],
        weeklyOffDays: [],
        coupons: [],
      },
    },
    { upsert: true, new: true }
  );

  await SalonInventorySettings.findOneAndUpdate(
    { tenantId: tenantIdStr, branchId: 'main' },
    {
      $setOnInsert: {
        tenantId: tenantIdStr,
        branchId: 'main',
        ...DEFAULT_INVENTORY_SETTINGS,
      },
    },
    { upsert: true, new: true }
  );

  const passwordHash = await hashPassword(reviewerPassword);
  let user = await User.findOne({ email: reviewerEmail });

  if (!user) {
    user = await User.create({
      name: 'Meta App Reviewer',
      email: reviewerEmail,
      passwordHash,
      tenantId: tenant._id,
      role: 'TENANT_ADMIN',
      primaryMobile: '',
      maskPhoneNumbers: false,
      canExportCsv: true,
      isActive: true,
      twoFactorEnabled: false,
      avatarBadge: 'ADMIN',
    });
  } else {
    const patch: Record<string, any> = {
      name: 'Meta App Reviewer',
      tenantId: tenant._id,
      role: 'TENANT_ADMIN',
      isActive: true,
      twoFactorEnabled: false,
    };
    if (options?.resetPassword) {
      patch.passwordHash = passwordHash;
    }
    await User.updateOne({ _id: user._id }, { $set: patch });
  }

  await upsertMembershipWithSafeUserSync({
    userId: user._id,
    tenantId: tenant._id,
    role: 'owner',
    branchId: 'main',
    syncUserPointerMode: 'force_switch',
  });

  return {
    tenantId: tenantIdStr,
    tenantSlug,
    tenantName,
    reviewerEmail,
    userId: user._id.toString(),
  };
}

async function main() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGO_URI environment variable is required.');
  }
  await mongoose.connect(mongoUri);
  try {
    const res = await seedMetaReviewerWorkspace({ resetPassword: true });
    console.log('\n✅ Clean Meta App Review workspace provisioned (zero demo data):');
    console.log(`  • Workspace: ${res.tenantName} [${res.tenantSlug}] (id=${res.tenantId})`);
    console.log(`  • Email:     ${res.reviewerEmail} (role=TENANT_ADMIN, 2FA=OFF)`);
    console.log(`  • Branch:    Main Salon (main) — 0 demo clients, 0 demo bookings, 0 mock channels\n`);
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('❌ Failed to seed Meta reviewer workspace:', err);
    process.exit(1);
  });
}
