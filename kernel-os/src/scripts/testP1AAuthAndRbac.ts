import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { isIpAllowedByCidrs, requireAuth } from '../core/auth/authMiddleware';
import {
  enforceTenantScope,
  rejectViewerMutations,
  tenantFilter,
} from '../core/auth/enforceTenantScope';
import { signAccessToken } from '../core/auth/authService';
import rolesRouter from '../core/auth/rolesRouter';
import siteVisitRouter from '../core/pipo/siteVisitRouter';
import analyticsRouter from '../core/analytics/analyticsRouter';
import adminRouter from '../core/admin/adminRouter';
import { canUserAccessWedding } from '../wedding/middleware/weddingAuth';
import adminThemeRoutes from '../wedding/routes/adminThemeRoutes';
import { tenantQueryPlugin } from '../core/auth/tenantQueryPlugin';

async function httpJson(
  baseUrl: string,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: any
): Promise<{ status: number; data: any }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function runTests() {
  console.log('🧪 Starting P1-A Auth, RBAC & Tenant Scoping Tests...');
  const origNodeEnv = process.env.NODE_ENV;
  const origThemeKey = process.env.WEDDING_THEME_ADMIN_KEY;
  const origHmacKey = process.env.WEDDING_INTERNAL_HMAC_SECRET;

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const app = express();
  app.use(express.json());
  app.use('/api/roles', rolesRouter);
  app.use('/api/pipo/site-visit', siteVisitRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/wedding/admin/theme-presets', adminThemeRoutes);
  app.post('/api/viewer-test', requireAuth, enforceTenantScope, rejectViewerMutations, (_req, res) => {
    return res.status(200).json({ ok: true });
  });

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const tenantA = new mongoose.Types.ObjectId().toString();
    const tenantB = new mongoose.Types.ObjectId().toString();
    const userId = new mongoose.Types.ObjectId().toString();

    const viewerToken = signAccessToken({ userId, tenantId: tenantA, role: 'VIEWER', email: 'v@a.com' });
    const nullTenantAgentToken = signAccessToken({ userId, tenantId: null, role: 'AGENT', email: 'null@a.com' });
    const agentAToken = signAccessToken({ userId, tenantId: tenantA, role: 'AGENT', email: 'a@a.com' });

    // 1. Loopback CIDR bypass disabled in production
    process.env.NODE_ENV = 'production';
    assert.equal(isIpAllowedByCidrs('127.0.0.1', ['203.0.113.0/24']), false, 'Loopback must NOT bypass CIDR in prod');
    assert.equal(isIpAllowedByCidrs('::1', ['203.0.113.0/24']), false, 'IPv6 loopback must NOT bypass CIDR in prod');
    assert.equal(isIpAllowedByCidrs('203.0.113.42', ['203.0.113.0/24']), true, 'Matching CIDR must still pass');
    process.env.NODE_ENV = 'test';
    console.log('  1. Production IP CIDR allowlist checks passed.');

    // 2. Unauthenticated siteVisitRouter rejected with 401
    const svUnauth = await httpJson(baseUrl, 'POST', '/api/pipo/site-visit/chat', {}, { text: 'book visit' });
    assert.equal(svUnauth.status, 401, 'Unauthenticated /api/pipo/site-visit/chat must return 401');

    // 3. VIEWER blocked on mutations
    const viewerMut = await httpJson(
      baseUrl,
      'POST',
      '/api/viewer-test',
      { Authorization: `Bearer ${viewerToken}` },
      {}
    );
    assert.equal(viewerMut.status, 403, 'VIEWER mutation must return 403');
    assert.equal(viewerMut.data?.code, 'VIEWER_FORBIDDEN');

    // 4. Null-tenant user blocked from adminRouter cross-tenant alerts/logs
    const alertNull = await httpJson(
      baseUrl,
      'GET',
      `/api/admin/tenant-alerts/${tenantB}`,
      { Authorization: `Bearer ${nullTenantAgentToken}` }
    );
    assert.equal(alertNull.status, 403, 'Null-tenant user must be denied cross-tenant alerts');

    // 5. Analytics rejects cross-tenant query via enforceTenantScope
    const analyticsCross = await httpJson(
      baseUrl,
      'GET',
      `/api/analytics/dashboard?tenantId=${tenantB}`,
      { Authorization: `Bearer ${agentAToken}` }
    );
    assert.equal(analyticsCross.status, 403, 'Cross-tenant analytics query must return 403');
    console.log('  2-5. SiteVisit auth, VIEWER block, Admin null-tenant & Analytics scope passed.');

    // 6. tenantFilter & tenantQueryPlugin
    const filtered = tenantFilter({ user: { userId, tenantId: tenantA, role: 'AGENT', email: 'a@a.com' } } as any, {
      status: 'open',
    });
    assert.deepEqual(filtered, { status: 'open', tenantId: tenantA });

    const testSchema = new mongoose.Schema({
      tenantId: { type: String, required: true },
      label: String,
    });
    testSchema.plugin(tenantQueryPlugin);
    const ScopedTestModel = mongoose.model('P1AScopedTest', testSchema);
    await assert.rejects(
      () => ScopedTestModel.find({ label: 'x' }).exec(),
      /Missing required tenantId filter/i,
      'tenantQueryPlugin must reject unscoped find()'
    );
    const bypassed = await ScopedTestModel.find({ label: 'x' }).setOptions({ controlPlaneBypass: true }).exec();
    assert.ok(Array.isArray(bypassed), 'controlPlaneBypass option must allow explicit control-plane queries');
    console.log('  6. tenantFilter & tenantQueryPlugin passed.');

    // 7. Wedding scoped planner allowedWeddingIds + adminThemeRoutes fail-closed
    const scopedPlanner = {
      userId: 'u1',
      agencyId: 'ag1',
      role: 'planner' as const,
      email: 'p@ag.com',
      name: 'Lead Partner',
      allowedWeddingIds: ['wed_1'],
    };
    assert.equal(canUserAccessWedding(scopedPlanner, 'ag1', 'wed_1'), true);
    assert.equal(canUserAccessWedding(scopedPlanner, 'ag1', 'wed_2'), false, 'Scoped planner must not access unassigned wedding');

    process.env.NODE_ENV = 'production';
    delete process.env.WEDDING_THEME_ADMIN_KEY;
    delete process.env.WEDDING_INTERNAL_HMAC_SECRET;
    const themeUnauth = await httpJson(baseUrl, 'POST', '/api/wedding/admin/theme-presets', {}, {});
    assert.equal(themeUnauth.status, 401, 'Unauthenticated theme preset POST must fail');
    console.log('  7. Wedding scoped planner & adminThemeRoutes checks passed.');

    console.log('🎉 ALL P1-A AUTH, RBAC & TENANT SCOPING TESTS PASSED!');
  } finally {
    process.env.NODE_ENV = origNodeEnv;
    if (origThemeKey === undefined) delete process.env.WEDDING_THEME_ADMIN_KEY;
    else process.env.WEDDING_THEME_ADMIN_KEY = origThemeKey;
    if (origHmacKey === undefined) delete process.env.WEDDING_INTERNAL_HMAC_SECRET;
    else process.env.WEDDING_INTERNAL_HMAC_SECRET = origHmacKey;

    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close().catch(() => {});
    }
    await mongod.stop().catch(() => {});
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

runTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ P1-A Test Failure:', err);
    process.exit(1);
  });
