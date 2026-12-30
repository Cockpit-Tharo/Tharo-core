import { Router, Request, Response } from 'express';
import { z } from 'zod';
import {
  devBootstrapPlannerSession,
  requestWeddingOtp,
  verifyPlannerOrHostOtp,
} from '../services/authService';
import {
  PLANNER_COOKIE_NAME,
  HOST_COOKIE_NAME,
  buildFirstPartyCookieOptions,
  buildClearCookieOptions,
  isLocalPlannerDevBypassEnabled,
  resolveLocalDevPlannerBypassUser,
  requireWeddingHostOrPlanner,
  signWeddingUserJwt,
} from '../middleware/weddingAuth';
import { weddingOtpRequestLimiter, weddingOtpVerifyLimiter } from '../middleware/weddingRateLimits';
import {
  detectNonWeddingCoreSession,
  resolveWeddingUserFromCoreToken,
} from '../services/coreBridgeService';

const router = Router();

const RequestOtpSchema = z.object({
  purpose: z.enum(['planner_auth', 'host_auth', 'guest_rsvp', 'guest_lookup']),
  identifier: z.string().min(3),
  identifierType: z.enum(['phone', 'email']),
  weddingId: z.string().optional(),
  householdId: z.string().optional(),
});

router.post('/otp/request', weddingOtpRequestLimiter, async (req: Request, res: Response) => {
  const parsed = RequestOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }
  try {
    const result = await requestWeddingOtp(parsed.data);
    return res.json(result);
  } catch (err: any) {
    return res.status(err.status || 400).json({
      error: err.message || 'Failed to send OTP.',
      ...(err.code ? { code: err.code } : {}),
    });
  }
});

const VerifyUserOtpSchema = z.object({
  role: z.enum(['planner', 'host']),
  challengeId: z.string().min(6),
  code: z.string().length(6),
  agencyName: z.string().optional(),
  name: z.string().optional(),
});

router.post('/otp/verify', weddingOtpVerifyLimiter, async (req: Request, res: Response) => {
  const parsed = VerifyUserOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  try {
    const result = await verifyPlannerOrHostOtp(parsed.data);
    const cookieName = parsed.data.role === 'planner' ? PLANNER_COOKIE_NAME : HOST_COOKIE_NAME;
    res.cookie(cookieName, result.token, buildFirstPartyCookieOptions(result.expiresAt, req));
    return res.json({ user: result.user, token: result.token });
  } catch (err: any) {
    return res.status(err.status || 401).json({
      error: err.message || 'OTP verification failed.',
      ...(err.code ? { code: err.code } : {}),
    });
  }
});

router.post('/logout', (req: Request, res: Response) => {
  const clearOpts = buildClearCookieOptions(req);
  res.clearCookie(PLANNER_COOKIE_NAME, clearOpts);
  res.clearCookie(HOST_COOKIE_NAME, clearOpts);
  if (req.cookies && typeof req.cookies === 'object') {
    for (const cookieName of Object.keys(req.cookies)) {
      if (cookieName.startsWith('wed_sid_')) {
        res.clearCookie(cookieName, clearOpts);
      }
    }
  }
  return res.json({ success: true });
});

router.get('/me', requireWeddingHostOrPlanner, (req: Request, res: Response) => {
  return res.json({ user: req.weddingUser });
});

/**
 * Core SSO -> Wedding Cookie Bridge (`POST /api/wedding/auth/core-sso`):
 * Exchanges a valid Core JWT (`Authorization: Bearer ...` or `accessToken` cookie) for
 * a matching `wed_planner_sid` / `wed_host_sid` HttpOnly cookie so Next.js SSR Host/Guest tabs
 * and Planner APIs stay 100% synced to the exact Core workspace.
 */
router.post('/core-sso', async (req: Request, res: Response) => {
  try {
    if (isLocalPlannerDevBypassEnabled()) {
      const ssoUser = await resolveWeddingUserFromCoreToken(req, { allowHost: true }).catch(() => null);
      if (ssoUser) {
        const token = signWeddingUserJwt(ssoUser);
        const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
        const cookieName = ssoUser.role === 'host' ? HOST_COOKIE_NAME : PLANNER_COOKIE_NAME;
        res.cookie(cookieName, token, buildFirstPartyCookieOptions(expiresAt, req));
        return res.json({ user: ssoUser, synced: true });
      }
      const bypassUser = await resolveLocalDevPlannerBypassUser();
      if (bypassUser) {
        const token = signWeddingUserJwt(bypassUser);
        const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
        res.cookie(PLANNER_COOKIE_NAME, token, buildFirstPartyCookieOptions(expiresAt, req));
        return res.json({ user: bypassUser, synced: true, devBypass: true });
      }
    }

    const ssoUser = await resolveWeddingUserFromCoreToken(req, { allowHost: true });
    if (ssoUser) {
      const token = signWeddingUserJwt(ssoUser);
      const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
      const cookieName = ssoUser.role === 'host' ? HOST_COOKIE_NAME : PLANNER_COOKIE_NAME;
      res.cookie(cookieName, token, buildFirstPartyCookieOptions(expiresAt, req));
      return res.json({ user: ssoUser, synced: true });
    }

    const coreCheck = await detectNonWeddingCoreSession(req).catch(() => ({
      isNonWedding: false,
      vertical: undefined,
    }));
    if (coreCheck.isNonWedding) {
      return res.status(401).json({
        error: 'Signed in to a non-Wedding workspace.',
        code: 'NON_WEDDING_CORE_TENANT',
        vertical: coreCheck.vertical,
      });
    }

    return res.status(401).json({
      error: 'Valid Core workspace session required.',
      code: 'CORE_SESSION_REQUIRED',
    });
  } catch (err: any) {
    return res.status(err.status || 401).json({
      error: err.message || 'Core SSO bridge failed.',
      code: err.code || 'CORE_SSO_FAILED',
    });
  }
});

/**
 * Local-Development-Only Planner Auto-Bootstrap (`POST /api/wedding/auth/dev-bootstrap`):
 * Strictly returns 403 in production (`NODE_ENV === 'production'`) OR whenever
 * `isLocalPlannerDevBypassEnabled()` returns `false` (`WEDDING_DEV_AUTH_BYPASS=false` / `WEDDING_REQUIRE_PLANNER_AUTH=true`).
 */
router.post('/dev-bootstrap', async (req: Request, res: Response) => {
  if (!isLocalPlannerDevBypassEnabled()) {
    return res.status(403).json({ error: 'Dev bootstrap is disabled.' });
  }
  try {
    const result = await devBootstrapPlannerSession();
    res.cookie(PLANNER_COOKIE_NAME, result.token, buildFirstPartyCookieOptions(result.expiresAt, req));
    return res.json({
      user: result.user,
      demoWeddingSlug: result.demoWeddingSlug,
      demoWeddingId: result.demoWeddingId,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message || 'Dev bootstrap failed.' });
  }
});

export default router;
