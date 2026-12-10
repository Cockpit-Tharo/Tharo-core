import crypto from 'node:crypto';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import getThemePresetModel from '../models/ThemePreset';
import { resolvePlannerSessionFromRequest } from '../middleware/weddingAuth';

const router = Router();

const ThemeTokenSchema = z.object({
  background: z.string().min(3).max(40),
  surface: z.string().min(3).max(40),
  primary: z.string().min(3).max(40),
  accent: z.string().min(3).max(40),
  ink: z.string().min(3).max(40),
  mutedInk: z.string().min(3).max(40),
  motifAsset: z.string().min(1).max(80).default('custom_motif'),
  headerBanner: z.string().max(500).optional(),
});

const AdminThemePresetUpsertSchema = z.object({
  presetKey: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9_-]+$/i, 'presetKey must contain only letters, numbers, underscores, or hyphens'),
  name: z.string().min(2).max(120),
  description: z.string().min(2).max(400),
  religionTag: z.string().max(120).optional(),
  defaultCrest: z.string().max(160).optional(),
  isActive: z.boolean().optional().default(true),
  isSystem: z.boolean().optional().default(false),
  ceremonySkins: z.object({
    pre_wedding: ThemeTokenSchema,
    haldi: ThemeTokenSchema.optional(),
    mehendi: ThemeTokenSchema.optional(),
    sangeet: ThemeTokenSchema.optional(),
    pheras: ThemeTokenSchema.optional(),
    reception: ThemeTokenSchema.optional(),
    post_wedding: ThemeTokenSchema.optional(),
  }),
});

function getThemeAdminKey(): string | null {
  const configured = (
    process.env.WEDDING_THEME_ADMIN_KEY ||
    process.env.WEDDING_INTERNAL_HMAC_SECRET ||
    ''
  ).trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') return null;
  return 'tharo_wedding_dev_internal_secret';
}

function hasValidThemeAdminKey(req: Request): boolean {
  const expectedKey = getThemeAdminKey();
  if (!expectedKey) return false;
  const adminKeyHeader = String(req.headers['x-wedding-admin-key'] || '').trim();
  if (!adminKeyHeader) return false;
  const a = Buffer.from(adminKeyHeader, 'utf8');
  const b = Buffer.from(expectedKey, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function requireThemeAdminOrPlanner(req: Request, res: Response, next: () => void) {
  if (hasValidThemeAdminKey(req)) {
    return next();
  }

  const planner = await resolvePlannerSessionFromRequest(req);
  if (planner) {
    req.weddingUser = planner;
    return next();
  }

  return res.status(401).json({ error: 'Planner session or valid x-wedding-admin-key required.' });
}

function requirePlatformThemeAdminKey(req: Request, res: Response, next: () => void) {
  const expectedKey = getThemeAdminKey();
  if (!expectedKey) {
    return res.status(503).json({ error: 'WEDDING_THEME_ADMIN_KEY is not configured.' });
  }
  if (!hasValidThemeAdminKey(req)) {
    return res.status(403).json({ error: 'Valid x-wedding-admin-key is required to modify global theme presets.' });
  }
  return next();
}

router.use(requireThemeAdminOrPlanner);

router.get('/', async (_req: Request, res: Response) => {
  const presets = await getThemePresetModel().find().sort({ isSystem: -1, createdAt: 1 }).lean();
  return res.json({ presets });
});

/**
 * Idempotent Creative-Team Theme Registration (`POST /api/wedding/admin/theme-presets`):
 * Restricted strictly to platform admin key so individual planners cannot overwrite global presets.
 */
router.post('/', requirePlatformThemeAdminKey, async (req: Request, res: Response) => {
  const parsed = AdminThemePresetUpsertSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  try {
    const data = parsed.data;
    const cleanKey = data.presetKey.toLowerCase().trim();
    const base = data.ceremonySkins.pre_wedding;

    const fullSkins = {
      pre_wedding: base,
      haldi: data.ceremonySkins.haldi || base,
      mehendi: data.ceremonySkins.mehendi || base,
      sangeet: data.ceremonySkins.sangeet || base,
      pheras: data.ceremonySkins.pheras || base,
      reception: data.ceremonySkins.reception || base,
      post_wedding: data.ceremonySkins.post_wedding || base,
    };

    const preset = await getThemePresetModel().findOneAndUpdate(
      { presetKey: cleanKey },
      {
        $set: {
          presetKey: cleanKey,
          name: data.name.trim(),
          description: data.description.trim(),
          religionTag: data.religionTag?.trim() || '',
          defaultCrest: data.defaultCrest?.trim() || '',
          isActive: data.isActive ?? true,
          isSystem: data.isSystem ?? false,
          ceremonySkins: fullSkins,
        },
      },
      { upsert: true, new: true }
    );

    return res.status(200).json({ preset });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

export default router;
