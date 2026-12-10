import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Tenant from '../core/tenant/Tenant';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import WorkflowRun from '../core/automation/WorkflowRun';
import UserSession from '../core/auth/UserSession';
import AiUsageLog from '../core/ai/AiUsageLog';
import PipoAuditLog from '../core/pipo/PipoAuditLog';
import UnmaskAuditLog from '../core/logging/UnmaskAuditLog';
import DentalAuditLog from '../models/dental/DentalAuditLog';
import SystemEventLog from '../core/logging/SystemEventLog';
import ShortLink from '../core/campaign/ShortLink';
import WalletTransaction from '../core/wallet/WalletTransaction';
import PipoStagedAction from '../core/pipo/PipoStagedAction';
import { getTenantDb } from '../core/db/tenantDbRegistry';
import { exportTenantDataArchive } from '../core/tenant/tenantExportService';
import { encryptSecret } from '../core/security/secretCrypto';

function hasTtlIndex(model: any, fieldName: string): boolean {
  const indexes: Array<[Record<string, any>, Record<string, any>]> = model.schema.indexes();
  return indexes.some(
    ([keys, opts]) =>
      keys[fieldName] === 1 && typeof opts?.expireAfterSeconds === 'number'
  );
}

function hasCompoundIndex(model: any, expectedKeys: string[]): boolean {
  const indexes: Array<[Record<string, any>, Record<string, any>]> = model.schema.indexes();
  return indexes.some(([keys]) => {
    const kList = Object.keys(keys);
    return (
      kList.length === expectedKeys.length &&
      expectedKeys.every((k, idx) => kList[idx] === k)
    );
  });
}

async function runTests() {
  console.log('🧪 Starting P2-B M0 Survival, TTLs, Indexes & Tenant Portability Tests...');

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  try {
    // 1. Verify M0 TTL indexes across core noisy collections
    assert.equal(hasTtlIndex(ScheduledMessage, 'executedAt'), true, 'ScheduledMessage TTL');
    assert.equal(hasTtlIndex(WorkflowRun, 'completedAt'), true, 'WorkflowRun TTL');
    assert.equal(hasTtlIndex(UserSession, 'revokedAt'), true, 'UserSession revokedAt TTL');
    assert.equal(hasTtlIndex(UserSession, 'expiresAt'), true, 'UserSession expiresAt TTL');
    assert.equal(hasTtlIndex(AiUsageLog, 'createdAt'), true, 'AiUsageLog TTL');
    assert.equal(hasTtlIndex(PipoAuditLog, 'createdAt'), true, 'PipoAuditLog TTL');
    assert.equal(hasTtlIndex(UnmaskAuditLog, 'createdAt'), true, 'UnmaskAuditLog TTL');
    assert.equal(hasTtlIndex(DentalAuditLog, 'createdAt'), true, 'DentalAuditLog TTL');
    assert.equal(hasTtlIndex(SystemEventLog, 'createdAt'), true, 'SystemEventLog TTL');
    assert.equal(hasTtlIndex(ShortLink, 'expiresAt'), true, 'ShortLink TTL');
    assert.equal(hasTtlIndex(Message, 'deletedAt'), true, 'Message soft-delete TTL');

    // Verify key compound indexes
    assert.equal(hasCompoundIndex(ScheduledMessage, ['status', 'scheduledAt', 'priority']), true);
    assert.equal(hasCompoundIndex(ScheduledMessage, ['status', 'lockedAt']), true);
    assert.equal(hasCompoundIndex(WorkflowRun, ['status', 'resumeAt']), true);
    assert.equal(hasCompoundIndex(Customer, ['tenantId', 'isDeleted', 'lastInteraction']), true);
    assert.equal(hasCompoundIndex(WalletTransaction, ['tenantId', 'walletScope', 'createdAt']), true);
    assert.equal(hasCompoundIndex(PipoStagedAction, ['tenantId', 'userId', 'status']), true);
    console.log('  1. M0 TTL & compound indexes verified across all core collections.');

    // 2. Bounded array pre-save guard on ShortLink
    const tenantA = await Tenant.create({
      name: 'Export Alpha',
      slug: 'export-alpha-p2b',
      whatsappNumber: '+919944001100',
      aiConfig: { enabled: true, customApiKey: encryptSecret('sk-alpha-never-export') },
      channels: [
        {
          channelId: 'ch_exp_a',
          label: 'Alpha WA',
          phoneNumberId: 'PNID_EXP_A',
          displayPhoneNumber: '+919944001100',
          accessToken: encryptSecret('EAAG_NEVER_EXPORT_ALPHA'),
          wabaId: 'WABA_EXP_A',
        },
      ],
    });
    const tenantB = await Tenant.create({
      name: 'Export Beta',
      slug: 'export-beta-p2b',
      whatsappNumber: '+919944002200',
    });

    const sl = await ShortLink.create({
      shortCode: 'p2b_bound_1',
      tenantId: tenantA._id,
      targetUrl: 'https://example.com',
      clickCount: 600,
      clickedAtList: Array.from({ length: 600 }, (_, i) => new Date(Date.now() - i * 1000)),
    });
    assert.equal(sl.clickedAtList.length, 500, 'ShortLink.clickedAtList capped at 500');
    console.log('  2. Bounded array capping verified.');

    // 3. getTenantDb defaults to shared Atlas pool when dbClusterUriKey unset
    const dbConn = await getTenantDb(tenantA._id.toString());
    assert.equal(dbConn, mongoose.connection, 'getTenantDb returns shared connection by default');
    console.log('  3. getTenantDb Pool-to-Silo hook verified.');

    // 4. exportTenantDataArchive isolates Tenant A from Tenant B and strips secrets
    await Customer.create({ tenantId: tenantA._id, name: 'Alpha Client', phone: '+919811111111' });
    await Customer.create({ tenantId: tenantB._id, name: 'Beta Secret Client', phone: '+919822222222' });

    const bundle = await exportTenantDataArchive(tenantA._id.toString(), { includeR2Listing: false });
    assert.equal(bundle.manifest.tenantId, tenantA._id.toString());
    assert.equal(bundle.manifest.r2Prefix, `tenants/${tenantA._id.toString()}/`);
    assert.equal(bundle.manifest.collections.customers, 1);
    assert.ok(bundle.ndjsonByCollection.customers.includes('Alpha Client'));
    assert.ok(!bundle.ndjsonByCollection.customers.includes('Beta Secret Client'));
    assert.ok(!bundle.ndjsonByCollection.tenants.includes('sk-alpha-never-export'));
    assert.ok(!bundle.ndjsonByCollection.tenants.includes('EAAG_NEVER_EXPORT_ALPHA'));
    console.log('  4. Tenant-scoped NDJSON portability export verified (zero cross-tenant or secret leakage).');

    console.log('🎉 ALL P2-B M0 SURVIVAL & PORTABILITY TESTS PASSED!');
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

runTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ P2-B Tests failed:', err);
    process.exit(1);
  });
