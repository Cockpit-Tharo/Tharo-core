import { Router, Request, Response } from 'express';
import { z } from 'zod';
import User from './User';
import {
  hashPassword,
  verifyPassword,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashRefreshToken
} from './authService';
import { requireAuth } from './authMiddleware';
import { systemLogService } from '../logging';

const router = Router();

// ── Validation Schemas ──────────────────────────────────────────────────────
const LoginSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters')
});

const RegisterSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  tenantId: z.string().optional(),
  role: z.enum(['TENANT_ADMIN', 'AGENT', 'VIEWER']).optional()
});

// ── POST /api/auth/login ───────────────────────────────────────────────────
router.post('/login', async (req: Request, res: Response) => {
  const parseResult = LoginSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ error: parseResult.error.flatten().fieldErrors });
  }

  const { email, password } = parseResult.data;

  try {
    // Include passwordHash (selected: false by default via mongoose is NOT set here :  it's required: true)
    const user = await User.findOne({ email, isActive: true });
    if (!user) {
      // Constant-time response to prevent email enumeration
      await bcryptDelay();
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const payload = {
      userId: user._id.toString(),
      tenantId: user.tenantId?.toString() || null,
      role: user.role,
      email: user.email,
      assignedQueues: user.assignedQueues || []
    };

    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);

    // Store hashed refresh token (rotation on next use)
    user.refreshTokenHash = hashRefreshToken(refreshToken);
    user.lastLogin = new Date();
    await user.save();

    // Set refresh token in httpOnly cookie (not accessible by JS)
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    if (user.role === 'SUPER_ADMIN') {
      systemLogService.logSecurity('AUTH', 'SUPERADMIN_LOGIN', `Super Admin "${user.name}" (${user.email}) authenticated into platform.`, {
        actor: {
          userId: user._id,
          name: user.name,
          email: user.email,
          role: user.role
        },
        req
      });
    }

    return res.status(200).json({
      accessToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId
      }
    });
  } catch (err: any) {
    console.error('[Auth] Login error:', err.message);
    return res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

// ── POST /api/auth/refresh ─────────────────────────────────────────────────
router.post('/refresh', async (req: Request, res: Response) => {
  const refreshToken = req.cookies?.refreshToken;
  if (!refreshToken) {
    return res.status(401).json({ error: 'No refresh token provided.' });
  }

  try {
    const payload = verifyRefreshToken(refreshToken);
    const user = await User.findById(payload.userId).select('+refreshTokenHash');
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'User not found or inactive.' });
    }

    // Verify stored hash matches incoming token (rotation security)
    const incomingHash = hashRefreshToken(refreshToken);
    if (user.refreshTokenHash !== incomingHash) {
      // Possible token theft :  invalidate all sessions
      user.refreshTokenHash = undefined;
      await user.save();
      return res.status(401).json({ error: 'Refresh token compromised. Please login again.' });
    }

    // Issue new token pair
    const newPayload = {
      userId: user._id.toString(),
      tenantId: user.tenantId?.toString() || null,
      role: user.role,
      email: user.email,
      assignedQueues: user.assignedQueues || []
    };
    const newAccessToken = signAccessToken(newPayload);
    const newRefreshToken = signRefreshToken(newPayload);

    user.refreshTokenHash = hashRefreshToken(newRefreshToken);
    await user.save();

    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    return res.status(200).json({ accessToken: newAccessToken });
  } catch (err: any) {
    return res.status(401).json({ error: 'Invalid or expired refresh token.' });
  }
});

// ── POST /api/auth/logout ──────────────────────────────────────────────────
router.post('/logout', requireAuth, async (req: Request, res: Response) => {
  try {
    await User.findByIdAndUpdate(req.user!.userId, { refreshTokenHash: null });
    res.clearCookie('refreshToken');
    return res.status(200).json({ message: 'Logged out successfully.' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Logout failed.' });
  }
});

// ── GET /api/auth/me ───────────────────────────────────────────────────────
router.get('/me', requireAuth, async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.user!.userId).populate('tenantId', 'name slug vertical');
    if (!user) return res.status(404).json({ error: 'User not found.' });

    return res.status(200).json({
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
      assignedQueues: user.assignedQueues,
      lastLogin: user.lastLogin
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── POST /api/auth/change-password ────────────────────────────────────────
router.post('/change-password', requireAuth, async (req: Request, res: Response) => {
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8).max(128)
  });

  const parse = schema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  try {
    const user = await User.findById(req.user!.userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const isValid = await verifyPassword(parse.data.currentPassword, user.passwordHash);
    if (!isValid) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    user.passwordHash = await hashPassword(parse.data.newPassword);
    user.refreshTokenHash = undefined; // Invalidate all sessions
    await user.save();

    res.clearCookie('refreshToken');
    return res.status(200).json({ message: 'Password changed. Please login again.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Helper: constant-time delay to prevent timing attacks on email enumeration
async function bcryptDelay() {
  await new Promise(r => setTimeout(r, 200 + Math.random() * 100));
}

export default router;
