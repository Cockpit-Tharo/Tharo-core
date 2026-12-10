import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireRole } from '../auth/authMiddleware';
import Tenant from '../tenant/Tenant';
import Customer from '../messaging/Customer';
import SupportAccessRequest from './SupportAccessRequest';
import UnmaskAuditLog from '../logging/UnmaskAuditLog';
import { systemLogService } from '../logging/systemLogService';
import {
  isSecretFieldName,
  revokeActiveJitSession,
} from './supportImpersonationMiddleware';

const router = Router();

/**
 * GET /api/admin/support/requests
 * Client Transparency: Lists support access requests + recent unmask audit trail for the tenant.
 */
router.get(
  '/requests',
  requireAuth,
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    try {
      const tenantId = req.user?.impersonatingTenantId || req.user?.tenantId;
      if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
        return res.status(400).json({ error: 'Valid tenant scope is required.' });
      }
      const tenantObjId = new mongoose.Types.ObjectId(tenantId);

      const [requests, unmaskHistory, tenant] = await Promise.all([
        SupportAccessRequest.find({ targetTenantId: tenantObjId })
          .sort({ createdAt: -1 })
          .limit(30)
          .lean(),
        UnmaskAuditLog.find({ tenantId: tenantObjId })
          .sort({ createdAt: -1 })
          .limit(40)
          .lean(),
        Tenant.findById(tenantObjId).select('settings.supportAccessAllowed').lean(),
      ]);

      return res.status(200).json({
        supportAccessAllowed: Boolean((tenant as any)?.settings?.supportAccessAllowed),
        requests,
        unmaskHistory,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to load support access history.' });
    }
  }
);

/**
 * POST /api/admin/support/requests/:id/respond
 * Client Tenant Admin approves or denies a pending JIT support request (1-4h expiry window).
 */
router.post(
  '/requests/:id/respond',
  requireAuth,
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    try {
      // Prevent an active JIT support session from approving its own requests
      if (req.user?.supportSessionId) {
        return res.status(403).json({
          error: 'Impersonation sessions cannot approve support access requests.',
        });
      }
      const tenantId = req.user?.tenantId;
      if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
        return res.status(403).json({ error: 'Tenant admin scope required to respond.' });
      }
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ error: 'Invalid request ID.' });
      }

      const decision = String(req.body?.decision || '').trim().toLowerCase();
      if (decision !== 'approve' && decision !== 'deny') {
        return res.status(400).json({ error: 'decision must be "approve" or "deny".' });
      }

      const accessReq = await SupportAccessRequest.findOne({
        _id: req.params.id,
        targetTenantId: new mongoose.Types.ObjectId(tenantId),
      });
      if (!accessReq) {
        return res.status(404).json({ error: 'Support access request not found.' });
      }
      if (accessReq.status !== 'pending') {
        return res.status(409).json({ error: `Request is already ${accessReq.status}.` });
      }

      if (decision === 'deny') {
        accessReq.status = 'denied';
        accessReq.approvedByUserId = new mongoose.Types.ObjectId(req.user!.userId);
        accessReq.approvedByEmail = req.user!.email;
        await accessReq.save();

        systemLogService.logMajorEvent({
          level: 'SECURITY',
          category: 'AUTH',
          action: 'SUPPORT_ACCESS_DENIED',
          summary: `Client admin ${req.user!.email} denied support access request from ${accessReq.requestedByEmail}`,
          tenantId: accessReq.targetTenantId.toString(),
          tenantSlug: accessReq.targetTenantSlug,
          source: 'supportAccessRouter',
        });

        return res.status(200).json({ request: accessReq });
      }

      const requestedHours = Number(req.body?.durationHours || accessReq.durationHours || 2);
      const durationHours = Math.max(1, Math.min(4, Number.isFinite(requestedHours) ? requestedHours : 2));
      const now = new Date();
      const expiresAt = new Date(now.getTime() + durationHours * 60 * 60 * 1000);

      accessReq.status = 'approved';
      accessReq.durationHours = durationHours;
      accessReq.approvedByUserId = new mongoose.Types.ObjectId(req.user!.userId);
      accessReq.approvedByEmail = req.user!.email;
      accessReq.approvedAt = now;
      accessReq.expiresAt = expiresAt;
      await accessReq.save();

      await Tenant.updateOne(
        { _id: accessReq.targetTenantId },
        { $set: { 'settings.supportAccessAllowed': true } }
      );

      systemLogService.logMajorEvent({
        level: 'SECURITY',
        category: 'AUTH',
        action: 'SUPPORT_ACCESS_APPROVED',
        summary: `Client admin ${req.user!.email} approved ${accessReq.mode} support access for ${durationHours}h`,
        tenantId: accessReq.targetTenantId.toString(),
        tenantSlug: accessReq.targetTenantSlug,
        details: { requestId: accessReq._id.toString(), mode: accessReq.mode, expiresAt },
        source: 'supportAccessRouter',
      });

      return res.status(200).json({ request: accessReq });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to respond to support request.' });
    }
  }
);

/**
 * POST /api/admin/support/requests/:id/revoke
 * Client Tenant Admin immediately revokes an approved/active JIT support session.
 */
router.post(
  '/requests/:id/revoke',
  requireAuth,
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
        return res.status(403).json({ error: 'Tenant scope required.' });
      }
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ error: 'Invalid request ID.' });
      }

      const accessReq = await SupportAccessRequest.findOne({
        _id: req.params.id,
        targetTenantId: new mongoose.Types.ObjectId(tenantId),
      });
      if (!accessReq) {
        return res.status(404).json({ error: 'Support access request not found.' });
      }

      accessReq.status = 'revoked';
      accessReq.revokedByEmail = req.user?.email || 'client_admin';
      accessReq.revokedAt = new Date();
      await accessReq.save();

      if (accessReq.supportSessionId) {
        await revokeActiveJitSession(accessReq.supportSessionId);
      }

      await Tenant.updateOne(
        { _id: accessReq.targetTenantId },
        { $set: { 'settings.supportAccessAllowed': false } }
      );

      return res.status(200).json({ revoked: true, request: accessReq });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to revoke support access.' });
    }
  }
);

/**
 * POST /api/admin/support/exit
 * Immediately terminates the caller's active JIT impersonation session (Redis + DB).
 */
router.post('/exit', requireAuth, async (req: Request, res: Response) => {
  try {
    const sessionId = req.user?.supportSessionId;
    if (!sessionId) {
      return res.status(400).json({ error: 'No active JIT support session on this token.' });
    }

    await revokeActiveJitSession(sessionId);
    await SupportAccessRequest.updateOne(
      { supportSessionId: sessionId },
      {
        $set: {
          status: 'revoked',
          revokedByEmail: req.user?.email || 'support_exit',
          revokedAt: new Date(),
        },
      }
    );

    return res.status(200).json({ exited: true, supportSessionId: sessionId });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to exit support session.' });
  }
});

/**
 * POST /api/admin/support/unmask
 * Audited single-field PII reveal during an active JIT support session.
 * Permanently blocks revealing any API/payment/auth secret field.
 */
router.post('/unmask', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.impersonatingTenantId || req.user?.tenantId;
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(403).json({ error: 'Tenant scope required for audited unmask.' });
    }

    const targetType = String(req.body?.targetType || 'customer').trim().toLowerCase();
    const targetId = String(req.body?.targetId || '').trim();
    const fieldName = String(req.body?.fieldName || '').trim();
    const justification = String(req.body?.justification || '').trim();

    if (!targetId || !mongoose.Types.ObjectId.isValid(targetId)) {
      return res.status(400).json({ error: 'Valid targetId is required.' });
    }
    if (!fieldName) {
      return res.status(400).json({ error: 'fieldName is required.' });
    }
    if (justification.length < 8) {
      return res.status(400).json({ error: 'Justification must be at least 8 characters.' });
    }

    // Secrets are PERMANENTLY non-revealable
    if (isSecretFieldName(fieldName)) {
      return res.status(403).json({
        error: `Field "${fieldName}" is a protected secret and can never be unmasked.`,
        code: 'SECRET_NON_REVEALABLE',
      });
    }

    const ALLOWED_CUSTOMER_FIELDS = new Set(['phone', 'email', 'name', 'notes', 'address']);
    if (targetType !== 'customer' || !ALLOWED_CUSTOMER_FIELDS.has(fieldName)) {
      return res.status(400).json({
        error: `Unsupported unmask targetType/fieldName (${targetType}.${fieldName}).`,
      });
    }

    const customer = await Customer.findOne({
      _id: new mongoose.Types.ObjectId(targetId),
      tenantId: new mongoose.Types.ObjectId(tenantId),
    })
      .select(fieldName)
      .lean();

    if (!customer) {
      return res.status(404).json({ error: 'Target record not found in tenant scope.' });
    }

    const auditEntry = await UnmaskAuditLog.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      userId: new mongoose.Types.ObjectId(req.user!.userId),
      userName: req.user!.email,
      customerId: new mongoose.Types.ObjectId(targetId),
      targetType,
      targetId,
      supportSessionId: req.user?.supportSessionId || null,
      fieldType: fieldName,
      reason: justification.slice(0, 500),
      ip: req.ip || req.socket?.remoteAddress || '',
    });

    return res.status(200).json({
      auditId: auditEntry._id,
      targetType,
      targetId,
      fieldName,
      value: (customer as any)[fieldName] ?? null,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to perform audited unmask.' });
  }
});

export default router;
