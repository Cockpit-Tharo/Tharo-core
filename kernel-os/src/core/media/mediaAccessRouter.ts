import { Router, Request, Response } from 'express';
import { requireAuth } from '../auth/authMiddleware';
import { enforceTenantScope } from '../auth/enforceTenantScope';
import { getPresignedR2ReadUrl } from './r2StorageService';

const router = Router();

router.use(requireAuth);
router.use(enforceTenantScope);

/**
 * GET /api/media/signed-url?key=tenants/{tenantId}/...&expiresIn=900
 * Issues a short-lived presigned Cloudflare R2 GET URL after verifying
 * strict tenant prefix ownership (zero egress through Render).
 */
router.get('/signed-url', async (req: Request, res: Response) => {
  try {
    const rawKey = String(req.query.key || '').trim();
    if (!rawKey) {
      return res.status(400).json({ error: 'key query parameter is required.' });
    }
    if (rawKey.includes('..') || rawKey.startsWith('/') || rawKey.includes('\\')) {
      return res.status(400).json({ error: 'Invalid media key.' });
    }

    const userTenantId = String(req.user?.tenantId || '').trim();
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN';

    if (!isSuperAdmin) {
      if (!userTenantId) {
        return res.status(403).json({ error: 'Access denied: No tenant context.' });
      }
      const expectedPrefix = `tenants/${userTenantId}/`;
      if (!rawKey.startsWith(expectedPrefix)) {
        return res.status(403).json({
          error: 'Access denied: Media key belongs to another tenant.',
          code: 'TENANT_MEDIA_ACCESS_DENIED',
        });
      }
    } else if (!rawKey.startsWith('tenants/')) {
      return res.status(403).json({ error: 'Access denied: Invalid media key namespace.' });
    }

    const requestedTtl = Number(req.query.expiresIn || 900);
    const expiresIn = Number.isFinite(requestedTtl) ? Math.max(60, Math.min(3600, Math.round(requestedTtl))) : 900;
    const signedUrl = await getPresignedR2ReadUrl(rawKey, expiresIn);

    return res.status(200).json({
      success: true,
      key: rawKey,
      url: signedUrl,
      expiresIn,
    });
  } catch (err: any) {
    console.error('[MediaAccessRouter] Signed URL error:', err?.message || err);
    return res.status(500).json({ error: err?.message || 'Failed to generate signed media URL.' });
  }
});

export default router;
