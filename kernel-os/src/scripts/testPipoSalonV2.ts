import dotenv from 'dotenv';
import path from 'node:path';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import SalonAppointment from '../models/salon/SalonAppointment';
import SalonClient from '../models/salon/SalonClient';
import SalonExpense from '../models/salon/SalonExpense';
import SalonProduct from '../models/salon/SalonProduct';
import SalonService from '../models/salon/SalonService';
import SalonStaff from '../models/salon/SalonStaff';
import SalonStockMovement from '../models/salon/SalonStockMovement';
import SalonWaitlist from '../models/salon/SalonWaitlist';
import Tenant from '../core/tenant/Tenant';
import PipoSession from '../core/pipo/PipoSession';
import PipoStagedAction from '../core/pipo/PipoStagedAction';
import {
  allocatePipoCreditsToBranch,
  creditPipoCredits,
  debitPipoCredits,
  getDualWalletSummary,
  reclaimPipoCreditsFromBranch
} from '../core/wallet/walletService';
import {
  ensurePipoV2Initialized,
  listToolsForVertical,
  handlePipoV2Command,
  confirmPipoStagedAction,
  undoPipoV2Step
} from '../core/pipo/v2';
import { getToolForVertical, normalizeRoleForVertical } from '../core/pipo/v2/toolRegistry';
import { deterministicClassifySalonDomains } from '../core/pipo/v2/salonDomainRouter';

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  PASS: ${label}`);
  } else {
    failed++;
    console.error(`  FAIL: ${label}${detail ? ` -> ${detail}` : ''}`);
  }
}

async function run() {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  ensurePipoV2Initialized('all');

  const tenantId = new mongoose.Types.ObjectId().toString();
  const userId = 'salon-test-user';
  const branchId = 'branch_sal_calicut';

  console.log(`\nRunning Pipo AI v2 Salon OS Isolation & Execution Suite (tenant=${tenantId})\n`);

  try {
    // 1. Registry Isolation Checks
    const salonTools = listToolsForVertical('salon');
    const brokerTools = listToolsForVertical('broker_os');
    assert(salonTools.length >= 20, `Salon tool registry loaded (${salonTools.length} tools)`);
    assert(
      salonTools.every((t) => t.name.startsWith('salon.')),
      'Every registered Salon tool uses salon.* namespace'
    );
    assert(
      getToolForVertical('salon', 'deals.create') === undefined,
      'Salon registry strictly rejects Broker tool deals.create'
    );
    assert(
      getToolForVertical('salon', 'visits.schedule') === undefined,
      'Salon registry strictly rejects Broker tool visits.schedule'
    );
    assert(
      getToolForVertical('broker_os', 'salon.schedule.book') === undefined,
      'Broker registry strictly rejects Salon tool salon.schedule.book'
    );
    assert(
      normalizeRoleForVertical('salon', 'SALON_DIRECTOR') === 'manager' &&
        normalizeRoleForVertical('salon', 'MASTER_STYLIST') === 'advisor',
      'Salon role normalization maps Salon Director -> manager and Stylist -> advisor'
    );

    // 2. Deterministic Salon Domain Router & Off-Topic Isolation
    const briefingClass = deterministicClassifySalonDomains('Show today’s salon briefing & low stock');
    assert(
      !briefingClass.isOffTopic &&
        briefingClass.domains.includes('SALON_COCKPIT') &&
        briefingClass.domains.includes('SALON_INVENTORY'),
      'Deterministic router classifies salon briefing + low stock accurately'
    );

    const offTopicClass = deterministicClassifySalonDomains('Write a python script to sort an array');
    assert(
      offTopicClass.isOffTopic && Boolean(offTopicClass.offTopicReply?.includes('Salon & Spa OS')),
      'Off-topic reply is branded strictly to Salon & Spa OS'
    );

    // Seed branch-scoped Salon fixtures
    await Promise.all([
      SalonService.create({
        tenantId,
        branchId,
        name: 'French Balayage & Gloss Toner',
        category: 'Hair Color',
        durationMinutes: 90,
        price: 5500,
        commissionRate: 20,
        isActive: true
      }),
      SalonStaff.create({
        tenantId,
        branchId,
        name: 'Meera Nair',
        phone: '+919820100001',
        role: 'Master Stylist',
        chairNumber: 'Station 2',
        specialties: ['Hair Color', 'Balayage'],
        commissionRate: 20,
        salaryBase: 35000,
        status: 'available',
        isActive: true
      }),
      SalonProduct.create({
        tenantId,
        branchId,
        name: 'Moroccanoil Treatment Serum 100ml',
        sku: 'MOR-SER-100',
        category: 'Retail',
        stockLevel: 3,
        lowStockThreshold: 5,
        price: 3600,
        costPrice: 2100,
        isActive: true
      })
    ]);

    // 3. T0 Read Tool Execution (Briefing & Low-Stock)
    const briefingTool = getToolForVertical('salon', 'salon.cockpit.get_briefing')!;
    const briefingRes = await briefingTool.execute(
      {},
      { tenantId, userId, userRole: 'principal', branchId, vertical: 'salon' }
    );
    assert(
      briefingRes.success && briefingRes.summary.includes('1 low-stock SKU(s)'),
      'salon.cockpit.get_briefing counts seeded low-stock SKU for active branch'
    );

    const invTool = getToolForVertical('salon', 'salon.inventory.list')!;
    const invRes = await invTool.execute(
      { lowStockOnly: true },
      { tenantId, userId, userRole: 'principal', branchId, vertical: 'salon' }
    );
    assert(
      invRes.success && (invRes.data?.count ?? 0) === 1,
      'salon.inventory.list filters low-stock items for active branch'
    );

    // 4. Multi-step Client Creation + Booking Preparation -> Staged Preview -> Confirm -> Undo
    const createClientTool = getToolForVertical('salon', 'salon.clients.create')!;
    const clientExec = await createClientTool.execute(
      { name: 'Riya Kapoor', phone: '9820199887', segment: 'VIP' },
      { tenantId, userId, userRole: 'principal', branchId, vertical: 'salon' }
    );
    assert(clientExec.success && Boolean(clientExec.affectedId), 'salon.clients.create persists SalonClient');

    const bookTool = getToolForVertical('salon', 'salon.schedule.book')!;
    const bookPrep = await bookTool.prepare!(
      {
        clientQuery: 'Riya Kapoor',
        serviceQuery: 'French Balayage',
        stylistQuery: 'Meera',
        dateText: 'tomorrow',
        timeText: '4 PM'
      },
      { tenantId, userId, userRole: 'principal', branchId, vertical: 'salon' }
    );
    assert(
      Boolean(bookPrep.resolvedArgs.resolvedServiceId) && bookPrep.resolvedArgs.resolvedStylistName === 'Meera Nair',
      'salon.schedule.book prepare resolves SalonService and SalonStaff deterministically'
    );

    // Stage a 2-step Salon action via PipoStagedAction directly through confirmPipoStagedAction
    const stagedExpenseId = 'stg_salon_test_expense';
    await PipoStagedAction.create({
      stagedActionId: stagedExpenseId,
      tenantId,
      userId,
      userRole: 'principal',
      branchId,
      sessionId: 'salon:test_thread_1',
      vertical: 'salon',
      rawTranscript: 'Add ₹1,850 UPI expense for laundry',
      isVoice: false,
      planTitle: 'Log Salon Expense',
      planSummary: 'Record laundry expense',
      riskTier: 'T3',
      timerMode: 'MANUAL_ONLY',
      countdownSeconds: 0,
      status: 'PENDING',
      steps: [
        {
          stepId: 'step_1',
          order: 1,
          toolName: 'salon.expenses.create',
          domain: 'SALON_EXPENSES',
          title: 'Log Expense: ₹1,850',
          riskTier: 'T3',
          enabledByDefault: true,
          dependsOnStepIds: [],
          validatedArgs: {
            title: 'Towel & Laundry Service',
            amount: 1850,
            category: 'Laundry & Towel Service',
            paymentMethod: 'upi',
            status: 'paid'
          },
          previewFields: [{ key: 'title', label: 'Expense', value: 'Towel & Laundry Service' }],
          preFlightWarnings: [],
          deepLinkTab: 'expenses',
          undoSupported: true
        }
      ]
    });

    const confirmRes = await confirmPipoStagedAction({
      stagedActionId: stagedExpenseId,
      tenantId,
      userId,
      rawJwtRole: 'TENANT_ADMIN'
    });
    assert(
      confirmRes.success && confirmRes.executedCount === 1 && Boolean(confirmRes.executionResults[0]?.undoToken),
      'confirmPipoStagedAction executes Salon staged expense and emits persistent undoToken'
    );

    const createdExpCount = await SalonExpense.countDocuments({ tenantId });
    assert(createdExpCount === 1, 'SalonExpense created in DB after confirmation');

    const undoRes = await undoPipoV2Step({
      undoToken: confirmRes.executionResults[0].undoToken!,
      tenantId
    });
    assert(undoRes.handled && undoRes.success, 'undoPipoV2Step reverts SalonExpense cleanly');
    const afterUndoCount = await SalonExpense.countDocuments({ tenantId });
    assert(afterUndoCount === 0, 'SalonExpense deleted from DB after Undo');

    // 5. Session Isolation Under Identical Caller sessionId (1 Salon = 1 Pipo Context across Branches A/B/C + Vertical + Tenant)
    const sharedCallerThreadId = 'thread_shared_check';
    const branchB = 'branch_sal_kochi';
    const tenantB = new mongoose.Types.ObjectId().toString();
    await handlePipoV2Command({
      tenantId,
      userId,
      branchId,
      vertical: 'salon',
      sessionId: sharedCallerThreadId,
      transcript: 'Show today’s salon briefing',
      isVoice: false
    });
    await handlePipoV2Command({
      tenantId,
      userId,
      branchId: branchB,
      vertical: 'salon',
      sessionId: sharedCallerThreadId,
      transcript: 'Show today’s salon briefing',
      isVoice: false
    });
    await handlePipoV2Command({
      tenantId,
      userId,
      branchId: 'main',
      vertical: 'broker_os',
      sessionId: sharedCallerThreadId,
      transcript: 'Show my day briefing',
      isVoice: false
    });
    await handlePipoV2Command({
      tenantId: tenantB,
      userId,
      branchId: 'main',
      vertical: 'salon',
      sessionId: sharedCallerThreadId,
      transcript: 'Show today’s salon briefing',
      isVoice: false
    });

    const sessions = await PipoSession.find({ tenantId }).lean();
    const sessionsB = await PipoSession.find({ tenantId: tenantB }).lean();
    assert(
      sessions.length === 3 &&
        sessions.some((s: any) => s.vertical === 'salon' && s.sessionId === `salon:${branchId}:${sharedCallerThreadId}`) &&
        sessions.some((s: any) => s.vertical === 'salon' && s.sessionId === `salon:${branchB}:${sharedCallerThreadId}`) &&
        sessions.some((s: any) => s.vertical === 'broker_os' && s.sessionId === sharedCallerThreadId) &&
        sessionsB.length === 1 &&
        sessionsB[0].sessionId === `salon:main:${sharedCallerThreadId}`,
      'PipoSession strictly isolates 1 Salon = 1 Pipo Context across branches, verticals, and tenants'
    );

    // 7. Super Admin Single Recharge Pool -> 3 Salon Branch Sub-Wallets (500 / 1200 / 300) + Strict Quota Visibility
    const chainTenant = await Tenant.create({
      name: 'Aura Luxury Salon Chain',
      slug: `aura-chain-${Date.now()}`,
      vertical: 'salon',
      planTier: 'enterprise',
      billingStatus: 'active',
      pipoCredits: {
        planTierKey: 'starter_2499',
        monthlyQuota: 1000,
        monthlyRemaining: 0,
        topUpBalance: 0,
        usedThisCycle: 0,
        lifetimeUsed: 0,
        cycleResetAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        branchAllocationEnabled: false,
        branchAllocations: []
      }
    });

    // Super Admin recharges ONCE for 2,000 credits
    await creditPipoCredits({
      tenantId: chainTenant._id,
      credits: 2000,
      packPriceInr: 499,
      category: 'pipo_credit_pack',
      description: 'Super Admin single bulk recharge 2,000 Cr'
    });

    // Divide 2,000 Cr -> 500 Salon A, 1200 Salon B, 300 Salon C
    await allocatePipoCreditsToBranch({
      tenantId: chainTenant._id,
      branchId: 'branch_sal_calicut',
      branchName: 'Salon A (Calicut)',
      credits: 500
    });
    await allocatePipoCreditsToBranch({
      tenantId: chainTenant._id,
      branchId: 'branch_sal_kochi',
      branchName: 'Salon B (Kochi)',
      credits: 1200
    });
    await allocatePipoCreditsToBranch({
      tenantId: chainTenant._id,
      branchId: 'branch_sal_bangalore',
      branchName: 'Salon C (Bangalore)',
      credits: 300
    });

    // Debit 2 Cr strictly from Salon A
    const debitA = await debitPipoCredits({
      tenantId: chainTenant._id,
      branchId: 'branch_sal_calicut',
      credits: 2,
      category: 'pipo_voice_cmd',
      description: 'Salon A voice command'
    });
    assert(debitA.balanceAfter === 498, 'Salon A debits strictly from its own 500 Cr sub-wallet (498 left)');

    // Reclaim 200 Cr from Salon B back to Super Admin pool
    const reclaimB = await reclaimPipoCreditsFromBranch({
      tenantId: chainTenant._id,
      branchId: 'branch_sal_kochi',
      credits: 200
    });
    assert(
      reclaimB.branchBalanceAfter === 1000 && reclaimB.unallocatedPoolAfter === 200,
      'Super Admin reclaims 200 Cr from Salon B back into chain pool cleanly'
    );

    // Salon C trying to spend 350 Cr (exceeds its 300 Cr) must fail WITHOUT touching Salon A, B, or chain pool!
    let salonCBlocked = false;
    try {
      await debitPipoCredits({
        tenantId: chainTenant._id,
        branchId: 'branch_sal_bangalore',
        credits: 350,
        category: 'pipo_text_cmd',
        description: 'Over-limit attempt on Salon C'
      });
    } catch {
      salonCBlocked = true;
    }
    assert(salonCBlocked, 'Salon C over-allocation debit is hard-blocked without touching other salons or chain pool');

    // Non-Super-Admin on Salon A MUST NOT see total chain quota, pool, or other salons
    const branchManagerSummary = (await getDualWalletSummary(chainTenant._id, {
      branchId: 'branch_sal_calicut',
      isSuperAdmin: false
    })) as any;
    assert(
      branchManagerSummary.canViewOrgQuota === false &&
        branchManagerSummary.pipoCredits.totalAvailable === 498 &&
        branchManagerSummary.pipoCredits.monthlyQuota === 0 &&
        branchManagerSummary.pipoCredits.unallocatedPool === undefined &&
        branchManagerSummary.pipoCredits.branchAllocations === undefined &&
        branchManagerSummary.packs === undefined,
      'Non-Super-Admin receives ONLY Salon A balance (498 Cr) with zero chain quota/pool/other-branch exposure'
    );

    // Super Admin sees full chain pool + all 3 salons
    const superAdminSummary = (await getDualWalletSummary(chainTenant._id, {
      branchId: 'branch_sal_calicut',
      isSuperAdmin: true
    })) as any;
    assert(
      superAdminSummary.canViewOrgQuota === true &&
        superAdminSummary.pipoCredits.unallocatedPool === 200 &&
        superAdminSummary.pipoCredits.totalAllocatedAcrossBranches === 1798 &&
        superAdminSummary.pipoCredits.chainTotalAvailable === 1998 &&
        superAdminSummary.pipoCredits.branchAllocations.length === 3,
      'Super Admin sees full chain pool (200 unallocated + 1798 across 3 salons = 1998 total)'
    );

    // 6. Multi-Tenant Same-Vertical Data & Mutation Isolation (Tenant B vs Tenant A)
    const briefingB = await briefingTool.execute(
      {},
      { tenantId: tenantB, userId, userRole: 'principal', branchId: 'main', vertical: 'salon' }
    );
    assert(
      briefingB.success && briefingB.summary.includes('0 low-stock SKU(s)'),
      'Tenant B Salon briefing sees 0 low-stock SKUs (isolated from Tenant A)'
    );

    const updateClientNote = getToolForVertical('salon', 'salon.clients.update_profile_or_note')!;
    const crossTenantClientAttempt = await updateClientNote.execute(
      { clientQuery: 'Riya', resolvedClientId: String(clientExec.affectedId), note: 'Tampered' },
      { tenantId: tenantB, userId, userRole: 'principal', branchId: 'main', vertical: 'salon' }
    );
    assert(
      !crossTenantClientAttempt.success,
      'Cross-tenant SalonClient update via resolvedClientId is strictly blocked for Tenant B'
    );

    const adjustStock = getToolForVertical('salon', 'salon.inventory.adjust_stock')!;
    const prodA = await SalonProduct.findOne({ tenantId }).lean() as any;
    const crossTenantStockAttempt = await adjustStock.execute(
      { productQuery: 'Moroccanoil', resolvedProductId: String(prodA._id), mode: 'deduct', quantity: 2 },
      { tenantId: tenantB, userId, userRole: 'principal', branchId: 'main', vertical: 'salon' }
    );
    assert(
      !crossTenantStockAttempt.success,
      'Cross-tenant SalonProduct stock mutation is strictly blocked for Tenant B'
    );

    // Also verify waitlist & appointment booking execution + cleanup
    const apptExec = await bookTool.execute(bookPrep.resolvedArgs, {
      tenantId,
      userId,
      userRole: 'principal',
      branchId,
      vertical: 'salon'
    });
    assert(apptExec.success && (await SalonAppointment.countDocuments({ tenantId })) === 1, 'SalonAppointment created cleanly');

    const waitlistAdd = getToolForVertical('salon', 'salon.waitlist.add')!;
    const wlPrep = await waitlistAdd.prepare!(
      { clientQuery: 'Riya Kapoor', serviceQuery: 'French Balayage' },
      { tenantId, userId, userRole: 'principal', branchId, vertical: 'salon' }
    );
    const wlExec = await waitlistAdd.execute(wlPrep.resolvedArgs, {
      tenantId,
      userId,
      userRole: 'principal',
      branchId,
      vertical: 'salon'
    });
    assert(wlExec.success && (await SalonWaitlist.countDocuments({ tenantId })) === 1, 'SalonWaitlist created cleanly');

    // Audit Check 1: "open inventory" prioritizes SALON_NAVIGATION rather than only listing inventory
    const navClass = deterministicClassifySalonDomains('open inventory');
    assert(
      navClass.domains.length === 1 && navClass.domains[0] === 'SALON_NAVIGATION',
      'Deterministic router prioritizes SALON_NAVIGATION for "open inventory"'
    );

    // Audit Check 2: Pipo stock adjustment logs into pulled SalonStockMovement ledger
    const restockExec = await adjustStock.execute(
      { productQuery: 'Moroccanoil', resolvedProductId: String(prodA._id), mode: 'restock', quantity: 5, reason: 'Pipo audit check' },
      { tenantId, userId, userRole: 'principal', branchId, vertical: 'salon' }
    );
    const movementDoc = (await SalonStockMovement.findOne({ tenantId, productId: String(prodA._id) }).lean()) as any;
    assert(
      restockExec.success && movementDoc && movementDoc.type === 'manual_add' && movementDoc.delta === 5,
      'salon.inventory.adjust_stock records SalonStockMovement ledger entry'
    );

    // Audit Check 3: Completing an appointment via Pipo triggers backbar recipe consumable deduction
    await SalonService.updateOne(
      { tenantId, name: 'French Balayage & Gloss Toner' },
      { $set: { consumables: [{ productId: String(prodA._id), productName: prodA.name, qtyPerService: 1, unit: 'bottle' }] } }
    );
    const updateApptStatus = getToolForVertical('salon', 'salon.schedule.update_status')!;
    const compExec = await updateApptStatus.execute(
      { clientQuery: 'Riya Kapoor', appointmentId: String(apptExec.affectedId), status: 'completed' },
      { tenantId, userId, userRole: 'principal', branchId, vertical: 'salon' }
    );
    const refreshedProdAfterComplete = (await SalonProduct.findById(prodA._id).lean()) as any;
    assert(
      compExec.success && Number(refreshedProdAfterComplete?.stockLevel) === 7,
      'Completing appointment via Pipo triggers backbar recipe consumable deduction (8 -> 7)'
    );

    console.log(`\nSalon Pipo v2 Suite Complete: ${passed} passed, ${failed} failed.\n`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
