import assert from 'assert';
import mongoose from 'mongoose';
import { enforceTenantScope, extractTenantCandidates } from './src/core/auth/enforceTenantScope';
import { requireRole } from './src/core/auth/authMiddleware';
import Customer from './src/core/messaging/Customer';
import { sendWhatsAppSmartMessage } from './src/core/messaging/smartInterceptor';

function mockReq(user: any, query = {}, body = {}, headers = {}) {
  return {
    user,
    query,
    body,
    headers
  } as any;
}

function mockRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    headersSent: false,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(data: any) {
      this.body = data;
      this.headersSent = true;
      return this;
    }
  };
  return res;
}

async function runTests() {
  console.log('🧪 Starting Security & Enterprise Architecture Test Suite...\n');

  // Test 1: Zero-Trust Tenant Scope Middleware
  console.log('1. Testing Zero-Trust Tenant Scoping...');
  {
    // Test 1a: Matching tenant -> passes
    const req1 = mockReq({ userId: 'u1', tenantId: 'tenant-123', role: 'AGENT' }, { tenantId: 'tenant-123' });
    const res1 = mockRes();
    let nextCalled = false;
    enforceTenantScope(req1, res1, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true, 'Matching tenantId should call next()');
    assert.strictEqual(res1.statusCode, 200);

    // Test 1b: Conflicting tenantId in query -> HTTP 403 TENANT_ACCESS_DENIED
    const req2 = mockReq({ userId: 'u1', tenantId: 'tenant-123', role: 'AGENT' }, { tenantId: 'tenant-evil' });
    const res2 = mockRes();
    let next2 = false;
    enforceTenantScope(req2, res2, () => { next2 = true; });
    assert.strictEqual(next2, false, 'Conflicting tenantId query must NOT call next()');
    assert.strictEqual(res2.statusCode, 403);
    assert.strictEqual(res2.body.code, 'TENANT_ACCESS_DENIED');

    // Test 1c: Conflicting tenantId in body -> HTTP 403 TENANT_ACCESS_DENIED
    const req3 = mockReq({ userId: 'u1', tenantId: 'tenant-123', role: 'TENANT_ADMIN' }, {}, { tenantId: 'tenant-evil' });
    const res3 = mockRes();
    let next3 = false;
    enforceTenantScope(req3, res3, () => { next3 = true; });
    assert.strictEqual(next3, false, 'Conflicting tenantId body must NOT call next()');
    assert.strictEqual(res3.statusCode, 403);
    assert.strictEqual(res3.body.code, 'TENANT_ACCESS_DENIED');

    // Test 1d: Conflicting tenantId in header -> HTTP 403 TENANT_ACCESS_DENIED
    const req4 = mockReq({ userId: 'u1', tenantId: 'tenant-123', role: 'VIEWER' }, {}, {}, { 'x-tenant-id': 'tenant-evil' });
    const res4 = mockRes();
    let next4 = false;
    enforceTenantScope(req4, res4, () => { next4 = true; });
    assert.strictEqual(next4, false, 'Conflicting tenantId header must NOT call next()');
    assert.strictEqual(res4.statusCode, 403);
    assert.strictEqual(res4.body.code, 'TENANT_ACCESS_DENIED');

    // Test 1e: Multi-Location Collision Attack: query matches but body has conflicting tenant -> MUST reject
    const reqMultiBody = mockReq(
      { userId: 'u1', tenantId: 'tenant-123', role: 'AGENT' },
      { tenantId: 'tenant-123' },
      { tenantId: 'tenant-evil' }
    );
    const resMultiBody = mockRes();
    let nextMultiBody = false;
    enforceTenantScope(reqMultiBody, resMultiBody, () => { nextMultiBody = true; });
    assert.strictEqual(nextMultiBody, false, 'Multi-location collision attack must NOT pass');
    assert.strictEqual(resMultiBody.statusCode, 403);
    assert.strictEqual(resMultiBody.body.code, 'TENANT_ACCESS_DENIED');

    // Test 1f: Multi-Location Collision Attack: query matches but header has conflicting tenant -> MUST reject
    const reqMultiHeader = mockReq(
      { userId: 'u1', tenantId: 'tenant-123', role: 'AGENT' },
      { tenantId: 'tenant-123' },
      {},
      { 'tenant-id': 'tenant-evil' }
    );
    const resMultiHeader = mockRes();
    let nextMultiHeader = false;
    enforceTenantScope(reqMultiHeader, resMultiHeader, () => { nextMultiHeader = true; });
    assert.strictEqual(nextMultiHeader, false, 'Conflicting tenant-id header must NOT pass');
    assert.strictEqual(resMultiHeader.statusCode, 403);
    assert.strictEqual(resMultiHeader.body.code, 'TENANT_ACCESS_DENIED');

    // Test 1g: Array query parameter injection attack -> MUST reject
    const reqArray = mockReq(
      { userId: 'u1', tenantId: 'tenant-123', role: 'AGENT' },
      { tenantId: ['tenant-123', 'tenant-evil'] }
    );
    const resArray = mockRes();
    let nextArray = false;
    enforceTenantScope(reqArray, resArray, () => { nextArray = true; });
    assert.strictEqual(nextArray, false, 'Array query param containing foreign tenant must NOT pass');
    assert.strictEqual(resArray.statusCode, 403);
    assert.strictEqual(resArray.body.code, 'TENANT_ACCESS_DENIED');

    // Test 1h: Non-superadmin with null tenantId -> rejected with 403
    const reqNoTenant = mockReq({ userId: 'u-orphan', tenantId: null, role: 'AGENT' }, {});
    const resNoTenant = mockRes();
    let nextNoTenant = false;
    enforceTenantScope(reqNoTenant, resNoTenant, () => { nextNoTenant = true; });
    assert.strictEqual(nextNoTenant, false);
    assert.strictEqual(resNoTenant.statusCode, 403);
    assert.strictEqual(resNoTenant.body.code, 'TENANT_ACCESS_DENIED');

    // Test 1i: SUPER_ADMIN bypasses tenant conflict check
    const req5 = mockReq({ userId: 'u-admin', tenantId: 'tenant-admin', role: 'SUPER_ADMIN' }, { tenantId: 'any-tenant' });
    const res5 = mockRes();
    let next5 = false;
    enforceTenantScope(req5, res5, () => { next5 = true; });
    assert.strictEqual(next5, true, 'SUPER_ADMIN should bypass isolation checks');
  }
  console.log('  Multi-Tenant Zero-Trust Isolation Passed.');

  // Test 2: Role-Based Access Control
  console.log('\n2. Testing RBAC Middleware...');
  {
    const guard = requireRole('TENANT_ADMIN', 'SUPER_ADMIN');

    // Test 2a: AGENT rejected with 403
    const reqAgent = mockReq({ userId: 'u1', role: 'AGENT' });
    const resAgent = mockRes();
    let nextAgent = false;
    guard(reqAgent, resAgent, () => { nextAgent = true; });
    assert.strictEqual(nextAgent, false);
    assert.strictEqual(resAgent.statusCode, 403);

    // Test 2b: VIEWER rejected with 403
    const reqViewer = mockReq({ userId: 'u2', role: 'VIEWER' });
    const resViewer = mockRes();
    let nextViewer = false;
    guard(reqViewer, resViewer, () => { nextViewer = true; });
    assert.strictEqual(nextViewer, false);
    assert.strictEqual(resViewer.statusCode, 403);

    // Test 2c: TENANT_ADMIN allowed
    const reqTenantAdmin = mockReq({ userId: 'u3', role: 'TENANT_ADMIN' });
    const resTenantAdmin = mockRes();
    let nextTenantAdmin = false;
    guard(reqTenantAdmin, resTenantAdmin, () => { nextTenantAdmin = true; });
    assert.strictEqual(nextTenantAdmin, true);

    // Test 2d: SUPER_ADMIN allowed
    const reqSuperAdmin = mockReq({ userId: 'u4', role: 'SUPER_ADMIN' });
    const resSuperAdmin = mockRes();
    let nextSuperAdmin = false;
    guard(reqSuperAdmin, resSuperAdmin, () => { nextSuperAdmin = true; });
    assert.strictEqual(nextSuperAdmin, true);
  }
  console.log('  RBAC Route Gating Passed.');

  // Test 3: Outbound Send Message Blocking for VIEWER
  console.log('\n3. Testing VIEWER Send Blocking in smartInterceptor...');
  {
    try {
      await sendWhatsAppSmartMessage({
        tenantId: 't1',
        customerId: 'c1',
        userRole: 'VIEWER'
      });
      assert.fail('Expected VIEWER send to throw 403 error');
    } catch (err: any) {
      assert.strictEqual(err.status, 403);
      assert.strictEqual(err.message, 'Access denied: Read-only accounts cannot send messages.');
    }
  }
  console.log('  VIEWER Outbound Dispatch Guard Passed.');

  // Test 4: Compound index for queue-scoped queries in CustomerSchema
  console.log('\n4. Testing Compound Database Index in Customer Schema...');
  {
    const indexes = Customer.schema.indexes();
    const hasQueueIndex = indexes.some((idx: any) => {
      const keys = idx[0];
      return keys.tenantId === 1 && keys.chatQueue === 1 && keys.chatStatus === 1;
    });
    assert.strictEqual(hasQueueIndex, true, 'CustomerSchema must have compound index { tenantId: 1, chatQueue: 1, chatStatus: 1 }');
  }
  console.log('  Compound Database Index Verified.');

  console.log('\n🎉 ALL SECURITY SUITE TESTS PASSED SUCCESSFULLY!\n');
}

runTests().catch(err => {
  console.error('Test Suite Failed:', err);
  process.exit(1);
});
