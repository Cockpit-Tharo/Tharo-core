import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'phase-c5-scale-access-secret-32b!';
process.env.JWT_REFRESH_SECRET = 'phase-c5-scale-refresh-secret-32b!';
process.env.PUBLIC_LINK_SECRET = 'phase-c5-scale-public-link-32b!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'phase-c5-scale-connector-32byte!';
process.env.WEDDING_JWT_SECRET = 'phase-c5-scale-wedding-secret32!';
process.env.BULLMQ_ENABLED = 'false';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Membership from '../core/auth/Membership';
import Customer from '../core/messaging/Customer';
import CustomerUnmaskAudit from '../core/logging/CustomerUnmaskAudit';
import SalonClient from '../models/salon/SalonClient';
import SalonProduct from '../models/salon/SalonProduct';
import SalonInventoryBatch from '../models/salon/SalonInventoryBatch';
import SalonStockMovement from '../models/salon/SalonStockMovement';
import SalonGiftCard from '../models/salon/SalonGiftCard';
import SalonCashShift from '../models/salon/SalonCashShift';
import SalonService from '../models/salon/SalonService';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { syncProductRollupFromBatches } from '../core/salon/salonInventoryAccounting';
import { exportTenantDataArchive } from '../core/tenant/tenantExportService';
import { disconnectRedis } from '../core/resilience/redisClient';

async function httpJson(
  baseUrl: string,
  method: string,
  path: string,
  options: { headers?: Record<string, string>; body?: any } = {}
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = { ...(options.headers || {}) };
  let rawBody: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    rawBody = JSON.stringify(options.body);
  }
  const res = await fetch(`${baseUrl}${path}`, { method, headers, body: rawBody });
  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

async function run() {
  console.log('🧪 Starting Phase C5.2 Scale & Retention Tests (Transfers, Photo Vault, Gift Cards, Wallet, Export)...');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const passHash = await hashPassword('SecretPass123!');
    const tenant = await Tenant.create({
      name: 'Velvet Scale Salon',
      slug: 'velvet-scale-salon',
      vertical: 'salon',
      planTier: 'ultra',
      active: true,
      billingStatus: 'active',
      subscriptionStatus: 'active',
      seatLimit: 10,
      channelLimit: 5,
    });
    const tid = tenant._id.toString();

    const [adminUser, agentUser] = await Promise.all([
      User.create({
        name: 'Owner Scale',
        email: 'owner-scale@velvet.in',
        passwordHash: passHash,
        tenantId: tenant._id,
        role: 'TENANT_ADMIN',
        isActive: true,
      }),
      User.create({
        name: 'Stylist Agent',
        email: 'agent-scale@velvet.in',
        passwordHash: passHash,
        tenantId: tenant._id,
        role: 'AGENT',
        isActive: true,
      }),
    ]);

    await Promise.all([
      Membership.create({
        tenantId: tenant._id,
        userId: adminUser._id,
        role: 'owner',
        legacyRole: 'TENANT_ADMIN',
        status: 'active',
        subEntityId: 'main',
      }),
      Membership.create({
        tenantId: tenant._id,
        userId: agentUser._id,
        role: 'agent',
        legacyRole: 'AGENT',
        status: 'active',
        subEntityId: 'main',
      }),
    ]);

    const adminToken = signAccessToken({
      userId: adminUser._id.toString(),
      email: adminUser.email,
      role: 'TENANT_ADMIN',
      tenantId: tid,
    });
    const agentToken = signAccessToken({
      userId: agentUser._id.toString(),
      email: agentUser.email,
      role: 'AGENT',
      tenantId: tid,
    });

    const adminHeaders = {
      Authorization: `Bearer ${adminToken}`,
      'x-tenant-id': tid,
      'x-branch-id': 'main',
    };
    const agentHeaders = {
      Authorization: `Bearer ${agentToken}`,
      'x-tenant-id': tid,
      'x-branch-id': 'main',
    };

    // -------------------------------------------------------------------------
    // 1. Inter-Branch FEFO Stock Transfers
    // -------------------------------------------------------------------------
    console.log('  1. Testing POST /api/salon/inventory/transfers (FEFO + cost/expiry preservation)...');
    const mainProduct = await SalonProduct.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Olaplex No.3 Hair Perfector',
      brand: 'Olaplex',
      category: 'Retail',
      sku: 'OLP-NO3-100',
      stockLevel: 8,
      lowStockThreshold: 2,
      unitOfMeasure: 'bottle',
      netContentValue: 100,
      contentUnit: 'ml',
      mrp: 3200,
      sellingPrice: 3200,
      price: 3200,
      costPrice: 280,
      gstRate: 18,
      taxInclusive: true,
      isActive: true,
    });

    const earlierExp = new Date(Date.now() + 25 * 24 * 60 * 60 * 1000);
    const laterExp = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);

    const [batchOld, batchNew] = await Promise.all([
      SalonInventoryBatch.create({
        tenantId: tid,
        branchId: 'main',
        productId: mainProduct._id.toString(),
        sku: mainProduct.sku,
        batchNumber: 'BATCH-EARLY-25D',
        supplierName: 'BeautySupply Co',
        expiryDate: earlierExp,
        batchCount: 1,
        piecesPerBatch: 3,
        totalPieces: 3,
        remainingPieces: 3,
        unitOfMeasure: 'bottle',
        netContentPerPiece: 100,
        contentUnit: 'ml',
        totalContent: 300,
        remainingContent: 300,
        purchaseUnitCost: 240,
        gstRate: 18,
        landedCostPerPiece: 250,
        costPerContentUnit: 2.5,
        batchTotalCost: 750,
        remainingValue: 750,
        status: 'active',
      }),
      SalonInventoryBatch.create({
        tenantId: tid,
        branchId: 'main',
        productId: mainProduct._id.toString(),
        sku: mainProduct.sku,
        batchNumber: 'BATCH-LATER-180D',
        supplierName: 'LuxeDistributors',
        expiryDate: laterExp,
        batchCount: 1,
        piecesPerBatch: 5,
        totalPieces: 5,
        remainingPieces: 5,
        unitOfMeasure: 'bottle',
        netContentPerPiece: 100,
        contentUnit: 'ml',
        totalContent: 500,
        remainingContent: 500,
        purchaseUnitCost: 290,
        gstRate: 18,
        landedCostPerPiece: 300,
        costPerContentUnit: 3.0,
        batchTotalCost: 1500,
        remainingValue: 1500,
        status: 'active',
      }),
    ]);
    await syncProductRollupFromBatches(mainProduct._id.toString(), tid, 'main');

    // Non-manager blocked
    const forbiddenTransfer = await httpJson(baseUrl, 'POST', '/api/salon/inventory/transfers', {
      headers: agentHeaders,
      body: {
        fromBranchId: 'main',
        toBranchId: 'bandra_west',
        items: [{ productId: mainProduct._id.toString(), quantity: 2 }],
      },
    });
    assert.equal(forbiddenTransfer.status, 403, 'Non-manager must be blocked from stock transfers');

    // Admin transfers 5 pieces -> 3 from BATCH-EARLY-25D + 2 from BATCH-LATER-180D
    const transferRes = await httpJson(baseUrl, 'POST', '/api/salon/inventory/transfers', {
      headers: adminHeaders,
      body: {
        fromBranchId: 'main',
        toBranchId: 'bandra_west',
        items: [{ productId: mainProduct._id.toString(), quantity: 5 }],
        notes: 'Weekend festive restock for Bandra branch',
      },
    });
    assert.equal(transferRes.status, 200, `Expected 200 transfer, got ${JSON.stringify(transferRes.data)}`);
    assert.equal(transferRes.data.transfers.length, 1);
    assert.equal(transferRes.data.transfers[0].transferredQty, 5);
    assert.equal(transferRes.data.transfers[0].sourceRemainingQty, 3);
    assert.equal(transferRes.data.transfers[0].destinationNewQty, 5);

    const [srcBatch1After, srcBatch2After, destProd, destBatches, movements] = await Promise.all([
      SalonInventoryBatch.findOne({ _id: batchOld._id, tenantId: tid }).lean(),
      SalonInventoryBatch.findOne({ _id: batchNew._id, tenantId: tid }).lean(),
      SalonProduct.findOne({ tenantId: tid, branchId: 'bandra_west', sku: 'OLP-NO3-100' }).lean(),
      SalonInventoryBatch.find({ tenantId: tid, branchId: 'bandra_west' }).lean(),
      SalonStockMovement.find({ tenantId: tid, type: { $in: ['transfer_out', 'transfer_in'] } }).lean(),
    ]);

    assert.equal((srcBatch1After as any).remainingPieces, 0, 'Earliest expiry batch must be depleted first (FEFO)');
    assert.equal((srcBatch1After as any).status, 'depleted');
    assert.equal((srcBatch2After as any).remainingPieces, 3, 'Second batch must supply remaining 2 pieces');
    assert.ok(destProd, 'Destination branch product must be cloned/matched');
    assert.equal((destProd as any).stockLevel, 5);
    assert.equal(destBatches.length, 2, 'Destination must receive 2 batches matching FEFO consumed slices');
    const destEarly: any = destBatches.find((b: any) => String(b.batchNumber).includes('BATCH-EARLY-25D'));
    const destLate: any = destBatches.find((b: any) => String(b.batchNumber).includes('BATCH-LATER-180D'));
    assert.ok(destEarly && destLate);
    assert.equal(destEarly.remainingPieces, 3);
    assert.equal(destEarly.landedCostPerPiece, 250, 'Landed cost must carry over to destination batch');
    assert.equal(destEarly.supplierName, 'BeautySupply Co');
    assert.equal(new Date(destEarly.expiryDate).getTime(), earlierExp.getTime(), 'Expiry date must preserve FEFO slice');
    assert.equal(destLate.remainingPieces, 2);
    assert.equal(destLate.landedCostPerPiece, 300);
    assert.equal(movements.filter((m: any) => m.type === 'transfer_out').length, 1);
    assert.equal(movements.filter((m: any) => m.type === 'transfer_in').length, 1);

    // -------------------------------------------------------------------------
    // 2. Client Inline Wallet Adjust + Customer Sync
    // -------------------------------------------------------------------------
    console.log('  2. Testing POST /api/salon/clients/:id/wallet-adjust & Customer sync...');
    const client = await SalonClient.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Rhea Kapoor',
      phone: '+919820112233',
      walletBalance: 0,
      loyaltyPoints: 100,
    });

    const deniedWalletRes = await httpJson(baseUrl, 'POST', `/api/salon/clients/${client._id}/wallet-adjust`, {
      headers: agentHeaders,
      body: { amount: 500, type: 'credit', reason: 'Agent unauthorized test' },
    });
    assert.equal(deniedWalletRes.status, 403);

    const creditRes = await httpJson(baseUrl, 'POST', `/api/salon/clients/${client._id}/wallet-adjust`, {
      headers: adminHeaders,
      body: { amount: 500, type: 'credit', reason: 'Goodwill hair spa credit' },
    });
    assert.equal(creditRes.status, 200);
    assert.equal(creditRes.data.walletBalance, 500);

    const syncedCustomerAfterCredit: any = await Customer.findOne({ tenantId: tenant._id, phone: '+919820112233' }).lean();
    assert.ok(syncedCustomerAfterCredit, 'Customer record should be created/synced');
    const syncedWalletVal =
      syncedCustomerAfterCredit.customFields instanceof Map
        ? syncedCustomerAfterCredit.customFields.get('walletBalance')
        : syncedCustomerAfterCredit.customFields?.walletBalance;
    assert.equal(syncedWalletVal, 500);

    const debitOverdraft = await httpJson(baseUrl, 'POST', `/api/salon/clients/${client._id}/wallet-adjust`, {
      headers: adminHeaders,
      body: { amount: 900, type: 'debit', reason: 'Overdraft test' },
    });
    assert.equal(debitOverdraft.status, 400);
    assert.equal(debitOverdraft.data.code, 'INSUFFICIENT_WALLET_BALANCE');

    const debitOk = await httpJson(baseUrl, 'POST', `/api/salon/clients/${client._id}/wallet-adjust`, {
      headers: adminHeaders,
      body: { amount: 200, type: 'debit', reason: 'Manual adjustment' },
    });
    assert.equal(debitOk.status, 200);
    assert.equal(debitOk.data.walletBalance, 300);

    // -------------------------------------------------------------------------
    // 3. Before/After Photo Vault (Private R2 Key + Presigned GET)
    // -------------------------------------------------------------------------
    console.log('  3. Testing Before/After Photo Vault endpoints (private R2 key + presigned GET)...');
    const rawUrlReject = await httpJson(baseUrl, 'POST', `/api/salon/clients/${client._id}/gallery`, {
      headers: adminHeaders,
      body: { key: 'https://public-bucket.r2.dev/photo.jpg', category: 'before' },
    });
    assert.equal(rawUrlReject.status, 400);
    assert.equal(rawUrlReject.data.code, 'PUBLIC_URL_FORBIDDEN');

    const crossTenantReject = await httpJson(baseUrl, 'POST', `/api/salon/clients/${client._id}/gallery`, {
      headers: adminHeaders,
      body: { key: 'tenants/000000000000000000000000/salon-client-vault/leak.jpg', category: 'before' },
    });
    assert.equal(crossTenantReject.status, 403);
    assert.equal(crossTenantReject.data.code, 'INVALID_TENANT_R2_KEY');

    // Multipart upload via FormData
    const form = new FormData();
    form.append('file', new Blob([Buffer.from('fake-jpeg-bytes')], { type: 'image/jpeg' }), 'balayage-before.jpg');
    form.append('category', 'before');
    form.append('caption', 'Pre-balayage hair tone');
    const multipartRes = await fetch(`${baseUrl}/api/salon/clients/${client._id}/gallery`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${agentToken}`, 'x-tenant-id': tid, 'x-branch-id': 'main' },
      body: form,
    });
    const multipartJson: any = await multipartRes.json();
    assert.equal(multipartRes.status, 201, `Expected 201 vault upload, got ${JSON.stringify(multipartJson)}`);
    assert.ok(multipartJson.item.key.startsWith(`tenants/${tid}/salon-client-vault/`));
    assert.ok(!/^https?:\/\//.test(multipartJson.item.key), 'Stored key must never be a raw URL');

    // JSON R2 key upload (after photo)
    const afterKeyRes = await httpJson(baseUrl, 'POST', `/api/salon/clients/${client._id}/gallery`, {
      headers: adminHeaders,
      body: {
        key: `tenants/${tid}/salon-client-vault/after-gloss.png`,
        category: 'after',
        caption: 'Post gloss & blowout finish',
      },
    });
    assert.equal(afterKeyRes.status, 201);

    const galleryGetRes = await httpJson(baseUrl, 'GET', `/api/salon/clients/${client._id}/gallery`, {
      headers: adminHeaders,
    });
    assert.equal(galleryGetRes.status, 200);
    assert.equal(galleryGetRes.data.items.length, 2);
    assert.ok(
      galleryGetRes.data.items.every((it: any) => typeof it.signedUrl === 'string' && it.signedUrl.length > 0),
      'GET gallery must resolve signedUrl per item'
    );

    // -------------------------------------------------------------------------
    // 4. Gift Cards + POS Deduction + Refund Restoration
    // -------------------------------------------------------------------------
    console.log('  4. Testing Gift Cards CRUD, POS atomic deduction, full depletion & refund reversal...');
    const gcIssueRes = await httpJson(baseUrl, 'POST', '/api/salon/gift-cards', {
      headers: adminHeaders,
      body: {
        code: 'VELVET1000',
        initialBalance: 1000,
        purchaserName: 'Ananya',
        recipientName: 'Rhea Kapoor',
        recipientPhone: '+919820112233',
      },
    });
    assert.equal(gcIssueRes.status, 201);
    assert.equal(gcIssueRes.data.giftCard.remainingBalance, 1000);

    const gcLookup = await httpJson(baseUrl, 'GET', '/api/salon/gift-cards/lookup?code=VELVET1000', {
      headers: adminHeaders,
    });
    assert.equal(gcLookup.status, 200);
    assert.equal(gcLookup.data.giftCard.redeemable, true);

    const keratinSvc = await SalonService.create({
      tenantId: tid,
      branchId: 'main',
      name: 'Signature Keratin Treatment',
      category: 'Hair Care',
      price: 1000,
      gstRate: 0,
      taxInclusive: false,
      durationMinutes: 60,
      isActive: true,
    });

    // Invoice #1: ₹1000 settled with ₹700 gift card + ₹300 wallet
    const inv1Res = await httpJson(baseUrl, 'POST', '/api/salon/invoices', {
      headers: adminHeaders,
      body: {
        clientId: client._id.toString(),
        clientName: 'Rhea Kapoor',
        clientPhone: '+919820112233',
        lineItems: [
          {
            itemType: 'service',
            itemId: keratinSvc._id.toString(),
            name: 'Signature Keratin Treatment',
            quantity: 1,
            unitPrice: 1000,
            gstRate: 0,
          },
        ],
        applyGst: false,
        taxPercentage: 0,
        paymentMethod: 'wallet',
        giftCardCode: 'VELVET1000',
        giftCardAmount: 700,
      },
    });
    assert.equal(inv1Res.status, 201, `Invoice 1 failed: ${JSON.stringify(inv1Res.data)}`);
    assert.equal(inv1Res.data.invoice.giftCardCode, 'VELVET1000');
    assert.equal(inv1Res.data.invoice.giftCardAmount, 700);

    const [gcAfterInv1, clientAfterInv1] = await Promise.all([
      SalonGiftCard.findOne({ tenantId: tid, code: 'VELVET1000' }).lean(),
      SalonClient.findOne({ _id: client._id, tenantId: tid }).lean(),
    ]);
    assert.equal((gcAfterInv1 as any).remainingBalance, 300);
    assert.equal((gcAfterInv1 as any).status, 'active');
    assert.equal((clientAfterInv1 as any).walletBalance, 0, 'Remaining ₹300 deducted from ₹300 wallet');

    // Invoice #2: consume remaining ₹300 via gift card -> should transition status to 'redeemed'
    const inv2Res = await httpJson(baseUrl, 'POST', '/api/salon/invoices', {
      headers: adminHeaders,
      body: {
        clientId: client._id.toString(),
        clientName: 'Rhea Kapoor',
        clientPhone: '+919820112233',
        lineItems: [
          {
            itemType: 'service',
            itemId: keratinSvc._id.toString(),
            name: 'Signature Keratin Treatment',
            quantity: 1,
            unitPrice: 1000,
            gstRate: 0,
          },
        ],
        applyGst: false,
        taxPercentage: 0,
        paymentMethod: 'upi',
        giftCardCode: 'VELVET1000',
        giftCardAmount: 300,
      },
    });
    assert.equal(inv2Res.status, 201);
    const gcAfterInv2: any = await SalonGiftCard.findOne({ tenantId: tid, code: 'VELVET1000' }).lean();
    assert.equal(gcAfterInv2.remainingBalance, 0);
    assert.equal(gcAfterInv2.status, 'redeemed');

    // Refund Invoice #1 -> should restore ₹700 back to VELVET1000 & reactivate status + refund ₹300 wallet
    const refundRes = await httpJson(baseUrl, 'PATCH', `/api/salon/invoices/${inv1Res.data.invoice._id}/status`, {
      headers: adminHeaders,
      body: { status: 'refunded' },
    });
    assert.equal(refundRes.status, 200);

    const [gcAfterRefund, clientAfterRefund] = await Promise.all([
      SalonGiftCard.findOne({ tenantId: tid, code: 'VELVET1000' }).lean(),
      SalonClient.findOne({ _id: client._id, tenantId: tid }).lean(),
    ]);
    assert.equal((gcAfterRefund as any).remainingBalance, 700, 'Gift card ₹700 must be restored on invoice refund');
    assert.equal((gcAfterRefund as any).status, 'active', 'Gift card status must restore from redeemed to active on refund');
    assert.equal((clientAfterRefund as any).walletBalance, 300, 'Wallet portion (₹300) restored cleanly without double-refunding gift card');

    // Void remaining gift card
    assert.ok(gcAfterRefund, 'Refunded gift card must exist');
    const voidRes = await httpJson(baseUrl, 'PATCH', `/api/salon/gift-cards/${(gcAfterRefund as any)._id}/void`, {
      headers: adminHeaders,
      body: { notes: 'Lost card replacement' },
    });
    assert.equal(voidRes.status, 200);
    assert.equal(voidRes.data.giftCard.status, 'void');

    // -------------------------------------------------------------------------
    // 5. Complete Tenant Export (CustomerUnmaskAudit, SalonCashShift, SalonGiftCard)
    // -------------------------------------------------------------------------
    console.log('  5. Testing exportTenantDataArchive includes SalonCashShift, SalonGiftCard & CustomerUnmaskAudit...');
    await Promise.all([
      SalonCashShift.create({
        tenantId: tid,
        branchId: 'main',
        openedAt: new Date(),
        status: 'open',
        openingCash: 1500,
      }),
      CustomerUnmaskAudit.create({
        tenantId: tenant._id,
        actorUserId: adminUser._id,
        actorName: adminUser.name,
        actorRole: 'TENANT_ADMIN',
        targetType: 'salon_client',
        targetId: client._id.toString(),
        targetName: client.name,
      }),
    ]);

    const archive = await exportTenantDataArchive(tid);
    assert.equal(archive.manifest.collections.salonGiftCards, 1);
    assert.equal(archive.manifest.collections.salonCashShifts, 1);
    assert.equal(archive.manifest.collections.customerUnmaskAudits, 1);
    assert.ok(archive.ndjsonByCollection.salonGiftCards?.includes('VELVET1000'));
    assert.ok(archive.ndjsonByCollection.salonCashShifts?.includes('"openingCash":1500'));
    assert.ok(archive.ndjsonByCollection.customerUnmaskAudits?.includes('salon_client'));

    console.log('✅ All Phase C5.2 Scale & Retention Tests PASSED cleanly!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectRedis().catch(() => {});
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error('❌ Phase C5.2 Scale & Retention Test Failed:', err);
  process.exit(1);
});
