import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import Tenant from '../tenant/Tenant';
import { decryptSecret } from '../security/secretCrypto';
import { safeAxiosRequest } from '../security/safeHttpClient';
import { logAiUsage } from '../ai/geminiService';
import RealEstateUnit, { IVastuDetails } from '../../models/real_estate/RealEstateUnit';
import RealEstateProperty from '../../models/real_estate/RealEstateProperty';
import RealEstateProject from '../../models/real_estate/RealEstateProject';
import { systemLogService } from '../logging';
import {
  clampNumber,
  requireValidObjectId,
  resolveTenantId,
  sanitizeInput
} from './realEstateSecurity';

const VastuSyncSchema = z.object({
  targetType: z.enum(['unit', 'property']),
  targetId: z.string().min(1),
  vertical: z.enum(['developer_os', 'broker_os']),
  compactPayload: z.record(z.string(), z.any()),
  fullSnapshot: z.record(z.string(), z.any()).optional(),
  floorPlanDataUrl: z.string().max(1600000).optional(),
  showOnPublic: z.boolean().optional()
});

function parseHarmoniousZones(raw: unknown): { harmonious: number; total: number } {
  if (typeof raw === 'string') {
    const match = raw.match(/(\d+)\s*\/\s*(\d+)/);
    if (match) {
      return {
        harmonious: clampNumber(Number(match[1]), 0, 16, 12),
        total: clampNumber(Number(match[2]), 1, 32, 16)
      };
    }
  }
  return { harmonious: 12, total: 16 };
}

function findRoomZoneText(
  placedRooms: any[],
  matcher: RegExp,
  fallback: string
): string {
  const match = placedRooms.find((r) => matcher.test(String(r?.room || '')));
  if (!match) return fallback;
  const zone = String(match.zone || '').trim();
  const devta = String(match.devta || '').trim();
  const status = String(match.alignment || '').trim();
  if (zone && devta && devta !== 'Main Grid') {
    return `${zone} (${devta}${status ? ` · ${status}` : ''})`;
  }
  return zone ? `${zone}${status ? ` · ${status}` : ''}` : fallback;
}

async function synthesizeComplianceSummary(
  tenantId: string,
  compactPayload: Record<string, any>,
  targetLabel: string
): Promise<{ summary: string; vastuRank: string; usedAiSynthesis: boolean }> {
  const overview = compactPayload?.harmonyOverview || {};
  const score = clampNumber(
    overview.overallSupportScore ?? overview.geometricBalanceScore,
    0,
    100,
    82
  );
  const { harmonious, total } = parseHarmoniousZones(overview.harmoniousZones);
  const brahmasthanOpen = compactPayload?.brahmasthan?.isOpen !== false;
  const entrance = compactPayload?.entrance || {};
  const entranceText = entrance.detected && entrance.direction
    ? `${entrance.direction}${entrance.devta ? ` (${entrance.devta})` : ''}`
    : 'Balanced Quadrant Alignment';
  const placedCount = Array.isArray(compactPayload?.placedRooms) ? compactPayload.placedRooms.length : 0;

  const fallbackRank =
    score >= 88
      ? 'Top 5% Prime Vastu Alignment'
      : score >= 78
      ? 'Grade A Verified Vastu Layout'
      : 'Balanced Modern Vastu Profile';

  const fallbackSummary =
    `${targetLabel} demonstrates ${score}% geometric Vastu compliance across ${harmonious}/${total} balanced directional sectors` +
    `${brahmasthanOpen ? ' with a clear, open Brahmasthan core' : ''}. ` +
    `Entrance geometry sits in ${entranceText}${placedCount > 0 ? ` with ${placedCount} verified room markers mapped against the Shakti Chakra.` : '.'}`;

  try {
    const tenant = await Tenant.findById(tenantId).select('aiConfig').lean<any>();
    const aiConfig = tenant?.aiConfig;
    if (aiConfig?.enabled === false) {
      return { summary: fallbackSummary, vastuRank: fallbackRank, usedAiSynthesis: false };
    }

    const provider = aiConfig?.provider;
    let apiUrl = '';
    let apiKey = '';
    let model = '';

    const decryptedCustomKey = decryptSecret(aiConfig?.customApiKey);
    if (provider === 'openai' && (decryptedCustomKey || process.env.OPENAI_API_KEY)) {
      apiUrl = 'https://api.openai.com/v1/chat/completions';
      apiKey = decryptedCustomKey || process.env.OPENAI_API_KEY || '';
      model = aiConfig?.model || 'gpt-4o-mini';
    } else if (provider === 'custom' && aiConfig?.customEndpoint) {
      apiUrl = aiConfig.customEndpoint;
      apiKey = decryptedCustomKey || 'internal-key';
      model = aiConfig.model || 'custom-model';
    } else if (process.env.OPENAI_API_KEY) {
      apiUrl = 'https://api.openai.com/v1/chat/completions';
      apiKey = process.env.OPENAI_API_KEY;
      model = 'gpt-4o-mini';
    }

    if (!apiUrl || (!apiKey && provider !== 'custom')) {
      return { summary: fallbackSummary, vastuRank: fallbackRank, usedAiSynthesis: false };
    }

    const systemPrompt =
      'You are an architectural Vastu compliance analyst summarizing verified geometric telemetry for a real-estate unit data card. ' +
      'NEVER mention remedies, dosh-fixing tips, demolition, food rituals, or fear language. ' +
      'Respond strictly in JSON with keys: "summary" (2 concise factual sentences describing directional balance, Brahmasthan, and key room compliance) and "vastuRank" (a short badge <= 6 words).';

    const llmStartedAt = Date.now();
    const resp = await safeAxiosRequest(apiUrl, {
      method: 'POST',
      data: {
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: JSON.stringify({ targetLabel, telemetry: compactPayload }) }
        ],
        response_format: { type: 'json_object' },
        temperature: 0.2
      },
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {})
      },
      timeout: 4500,
      allowHttp: process.env.NODE_ENV !== 'production'
    });

    const usage = resp.data?.usage || {};
    const rawContent = resp.data?.choices?.[0]?.message?.content;
    void logAiUsage({
      tenantId,
      mode: 'summary',
      operationType: 'llm',
      keySource: decryptedCustomKey ? 'byok' : 'default_pipo',
      provider: provider || 'openai',
      model,
      promptTokens: Number(usage.prompt_tokens || 0),
      completionTokens: Number(usage.completion_tokens || 0),
      totalTokens: Number(usage.total_tokens || 0),
      latencyMs: Date.now() - llmStartedAt,
      succeeded: Boolean(rawContent),
    });
    if (rawContent) {
      const parsed = JSON.parse(rawContent);
      const summary = typeof parsed.summary === 'string' && parsed.summary.trim() ? parsed.summary.trim().slice(0, 420) : fallbackSummary;
      const vastuRank = typeof parsed.vastuRank === 'string' && parsed.vastuRank.trim() ? parsed.vastuRank.trim().slice(0, 60) : fallbackRank;
      return { summary, vastuRank, usedAiSynthesis: true };
    }
  } catch {
    // Graceful deterministic fallback if LLM key absent or unreachable
  }

  return { summary: fallbackSummary, vastuRank: fallbackRank, usedAiSynthesis: false };
}

export function createVastuRouter(ensureSeeded: (tenantId: string) => Promise<void>) {
  const router = Router();

  // ── GET /api/real-estate/vastu/targets?vertical=developer_os|broker_os ───
  router.get('/vastu/targets', async (req: Request, res: Response) => {
    try {
      const tenantId = await resolveTenantId(req, res);
      if (!tenantId) return;
      await ensureSeeded(tenantId);

      const vertical = req.query.vertical === 'broker_os' ? 'broker_os' : 'developer_os';

      if (vertical === 'broker_os') {
        const properties = (await RealEstateProperty.find({ tenantId })
          .select('title propertyCode city community bedrooms price currency carpetAreaSqFt builtUpAreaSqFt furnishingStatus floorPlanUrl images vastu comparativeInsights')
          .sort({ updatedAt: -1 })
          .lean()) as any[];
        const targets = properties.map((p) => ({
          id: String(p._id),
          targetType: 'property' as const,
          code: p.propertyCode,
          label: `${p.title} (${p.bedrooms || 2}BHK)`,
          subtitle: `${p.community ? `${p.community}, ` : ''}${p.city || 'Portfolio'} · ${p.carpetAreaSqFt || p.builtUpAreaSqFt || 1200} sq ft`,
          floorPlanUrl: p.floorPlanUrl || (Array.isArray(p.images) ? p.images[0] : undefined),
          complianceScore: p.vastu?.complianceScore ?? null,
          publicUrl: `/p/property/${encodeURIComponent(p.propertyCode)}`
        }));
        return res.status(200).json({ success: true, vertical, targets, properties });
      }

      const [projects, units] = (await Promise.all([
        RealEstateProject.find({ tenantId })
          .select('name projectCode slug city location country assets')
          .sort({ createdAt: -1 })
          .lean(),
        RealEstateUnit.find({ tenantId })
          .select('projectId projectName projectSlug unitNumber slug tower floor unitType carpetAreaSqFt facing totalAgreementValue currency status vastu comparativeInsights assets.floorPlanUrl assets.heroImage')
          .sort({ projectName: 1, floor: -1, unitNumber: 1 })
          .lean()
      ])) as [any[], any[]];

      const projectSlugMap = new Map<string, string>();
      projects.forEach((proj) => {
        const pSlug = proj.slug || String(proj.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        if (proj.projectCode) projectSlugMap.set(String(proj.projectCode), pSlug);
        if (proj.name) projectSlugMap.set(String(proj.name), pSlug);
      });

      const targets = units.map((u) => {
        const pSlug =
          u.projectSlug ||
          projectSlugMap.get(String(u.projectId)) ||
          projectSlugMap.get(String(u.projectName)) ||
          String(u.projectName || 'project').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        return {
          id: String(u._id),
          targetType: 'unit' as const,
          code: u.unitNumber,
          label: `${u.projectName} · Unit ${u.unitNumber} (${u.unitType})`,
          subtitle: `${u.tower || 'Main Tower'} · Floor ${u.floor ?? 1}${u.facing ? ` · ${u.facing}` : ''}`,
          projectName: u.projectName,
          projectSlug: pSlug,
          floorPlanUrl: u.assets?.floorPlanUrl || u.assets?.heroImage,
          complianceScore: u.vastu?.complianceScore ?? null,
          publicUrl: `/p/${encodeURIComponent(pSlug)}/${encodeURIComponent(u.slug || u.unitNumber)}`
        };
      });

      return res.status(200).json({ success: true, vertical, targets, projects, units });
    } catch (error: any) {
      return res.status(500).json({ success: false, error: error.message });
    }
  });

  // ── POST /api/real-estate/vastu/sync : Sync Geometric JSON to Unit/Property
  router.post('/vastu/sync', async (req: Request, res: Response) => {
    try {
      const tenantId = await resolveTenantId(req, res);
      if (!tenantId) return;

      const parse = VastuSyncSchema.safeParse(req.body);
      if (!parse.success) {
        return res.status(400).json({ success: false, error: parse.error.flatten().fieldErrors });
      }

      const { targetType, targetId, vertical, floorPlanDataUrl } = parse.data;
      if (!requireValidObjectId(targetId, res, `${targetType} ID`)) return;

      const compactPayload = sanitizeInput(parse.data.compactPayload) as Record<string, any>;
      const fullSnapshot = parse.data.fullSnapshot ? (sanitizeInput(parse.data.fullSnapshot) as Record<string, any>) : undefined;

      const safePlanUrl =
        typeof floorPlanDataUrl === 'string' &&
        (floorPlanDataUrl.startsWith('https://') ||
          floorPlanDataUrl.startsWith('http://') ||
          floorPlanDataUrl.startsWith('data:image/'))
          ? floorPlanDataUrl.slice(0, 1600000)
          : undefined;

      if (targetType === 'unit') {
        const unit = await RealEstateUnit.findOne({ _id: targetId, tenantId });
        if (!unit) {
          return res.status(404).json({ success: false, error: 'Inventory unit not found in active tenant.' });
        }

        const targetLabel = `${unit.projectName} · Unit ${unit.unitNumber}`;
        const { summary, vastuRank, usedAiSynthesis } = await synthesizeComplianceSummary(
          tenantId,
          compactPayload,
          targetLabel
        );

        const overview = compactPayload?.harmonyOverview || {};
        const score = Math.round(clampNumber(overview.overallSupportScore ?? overview.geometricBalanceScore, 0, 100, 80));
        const { harmonious, total } = parseHarmoniousZones(overview.harmoniousZones);
        const placedRooms = Array.isArray(compactPayload?.placedRooms) ? compactPayload.placedRooms : [];
        const entrance = compactPayload?.entrance || {};

        const entranceFacing = entrance.detected && entrance.direction
          ? `${entrance.direction}${entrance.devta ? ` (${entrance.devta})` : ''}`
          : `${unit.facing || 'East'} Orientation`;

        const vastuDetails: IVastuDetails = {
          isCompliant: score >= 65,
          complianceScore: score,
          showOnPublic: parse.data.showOnPublic !== false,
          grade: String(overview.grade || (score >= 85 ? 'Prime Alignment' : 'Strong Support')),
          entranceFacing,
          kitchenPlacement: findRoomZoneText(placedRooms, /kitchen/i, unit.vastu?.kitchenPlacement || 'Mapped via Floor Plan'),
          masterBedroomPlacement: findRoomZoneText(
            placedRooms,
            /master\s*bedroom|bedroom/i,
            unit.vastu?.masterBedroomPlacement || 'Mapped via Floor Plan'
          ),
          summary,
          brahmasthanOpen: compactPayload?.brahmasthan?.isOpen !== false,
          brahmasthanNote: typeof compactPayload?.brahmasthan?.note === 'string'
            ? compactPayload.brahmasthan.note
            : 'Open central spatial core',
          harmoniousZones: harmonious,
          totalZones: total,
          entranceDegree: typeof entrance.degree === 'number' ? entrance.degree : null,
          lifeBenefits: Array.isArray(compactPayload?.lifeBenefits)
            ? compactPayload.lifeBenefits.slice(0, 4).map((p: any) => ({
                id: String(p.pillar || 'pillar').toLowerCase().replace(/[^a-z0-9]+/g, '_'),
                label: String(p.pillar || 'Life Benefit'),
                supportScore: Math.round(clampNumber(p.supportScore, 0, 100, score)),
                complianceBadge: String(p.badge || 'Supported'),
                highlights: Array.isArray(p.highlights) ? p.highlights.slice(0, 3).map((h: any) => String(h)) : []
              }))
            : [],
          roomAlignments: placedRooms.slice(0, 16).map((r: any) => ({
            room: String(r.room || 'Room'),
            zone: String(r.zone || 'Center'),
            devta: r.devta ? String(r.devta) : undefined,
            alignmentLabel: String(r.alignment || 'Balanced'),
            benefitPillar: r.benefitPillar ? String(r.benefitPillar) : undefined
          })),
          snapshotJson: fullSnapshot || compactPayload,
          verifiedAt: new Date(),
          verifiedByOs: vertical
        };

        unit.vastu = vastuDetails;
        unit.comparativeInsights = {
          priceDiffPercent: unit.comparativeInsights?.priceDiffPercent ?? 0,
          carpetEfficiencyPercent: unit.comparativeInsights?.carpetEfficiencyPercent ?? 78,
          floorPremiumTag: unit.comparativeInsights?.floorPremiumTag ?? 'Optimal elevation vantage point',
          vastuRank
        };
        if (safePlanUrl && unit.assets) {
          unit.assets.floorPlanUrl = safePlanUrl;
        }
        await unit.save();

        const project = (await RealEstateProject.findOne({
          tenantId,
          $or: [{ projectCode: unit.projectId }, { name: unit.projectName }]
        }).select('slug').lean()) as { slug?: string } | null;
        const projectSlug = unit.projectSlug || project?.slug || unit.projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const publicUrl = `/p/${projectSlug}/${unit.unitNumber}`;

        systemLogService.logInfo(
          'REAL_ESTATE',
          'VASTU_COMPLIANCE_SYNCED',
          `Synced Vastu compliance score (${score}%) to Unit ${unit.unitNumber} in ${unit.projectName}.`,
          {
            tenantId,
            vertical,
            req,
            target: { type: 'unit', id: unit._id.toString(), name: targetLabel },
            details: { complianceScore: score, grade: vastuDetails.grade, harmoniousZones: `${harmonious}/${total}`, usedAiSynthesis, publicUrl }
          }
        );

        return res.status(200).json({
          success: true,
          targetType: 'unit',
          record: unit,
          vastu: vastuDetails,
          publicUrl,
          usedAiSynthesis
        });
      }

      // ── Broker OS Property Target ──
      const property = await RealEstateProperty.findOne({ _id: targetId, tenantId });
      if (!property) {
        return res.status(404).json({ success: false, error: 'Market listing not found in active tenant.' });
      }

      const targetLabel = `${property.title} (${property.propertyCode})`;
      const { summary, vastuRank, usedAiSynthesis } = await synthesizeComplianceSummary(
        tenantId,
        compactPayload,
        targetLabel
      );

      const overview = compactPayload?.harmonyOverview || {};
      const score = Math.round(clampNumber(overview.overallSupportScore ?? overview.geometricBalanceScore, 0, 100, 80));
      const { harmonious, total } = parseHarmoniousZones(overview.harmoniousZones);
      const placedRooms = Array.isArray(compactPayload?.placedRooms) ? compactPayload.placedRooms : [];
      const entrance = compactPayload?.entrance || {};

      const entranceFacing = entrance.detected && entrance.direction
        ? `${entrance.direction}${entrance.devta ? ` (${entrance.devta})` : ''}`
        : 'Verified Directional Entrance';

      const vastuDetails: IVastuDetails = {
        isCompliant: score >= 65,
        complianceScore: score,
        showOnPublic: parse.data.showOnPublic !== false,
        grade: String(overview.grade || (score >= 85 ? 'Prime Alignment' : 'Strong Support')),
        entranceFacing,
        kitchenPlacement: findRoomZoneText(placedRooms, /kitchen/i, 'Mapped via Floor Plan'),
        masterBedroomPlacement: findRoomZoneText(placedRooms, /master\s*bedroom|bedroom/i, 'Mapped via Floor Plan'),
        summary,
        brahmasthanOpen: compactPayload?.brahmasthan?.isOpen !== false,
        brahmasthanNote: typeof compactPayload?.brahmasthan?.note === 'string'
          ? compactPayload.brahmasthan.note
          : 'Open central spatial core',
        harmoniousZones: harmonious,
        totalZones: total,
        entranceDegree: typeof entrance.degree === 'number' ? entrance.degree : null,
        lifeBenefits: Array.isArray(compactPayload?.lifeBenefits)
          ? compactPayload.lifeBenefits.slice(0, 4).map((p: any) => ({
              id: String(p.pillar || 'pillar').toLowerCase().replace(/[^a-z0-9]+/g, '_'),
              label: String(p.pillar || 'Life Benefit'),
              supportScore: Math.round(clampNumber(p.supportScore, 0, 100, score)),
              complianceBadge: String(p.badge || 'Supported'),
              highlights: Array.isArray(p.highlights) ? p.highlights.slice(0, 3).map((h: any) => String(h)) : []
            }))
          : [],
        roomAlignments: placedRooms.slice(0, 16).map((r: any) => ({
          room: String(r.room || 'Room'),
          zone: String(r.zone || 'Center'),
          devta: r.devta ? String(r.devta) : undefined,
          alignmentLabel: String(r.alignment || 'Balanced'),
          benefitPillar: r.benefitPillar ? String(r.benefitPillar) : undefined
        })),
        snapshotJson: fullSnapshot || compactPayload,
        verifiedAt: new Date(),
        verifiedByOs: vertical
      };

      property.vastu = vastuDetails;
      property.comparativeInsights = {
        ...property.comparativeInsights,
        vastuRank
      };
      if (safePlanUrl) {
        property.floorPlanUrl = safePlanUrl;
      }
      await property.save();

      const publicUrl = `/p/property/${encodeURIComponent(property.propertyCode || property._id.toString())}`;

      systemLogService.logInfo(
        'REAL_ESTATE',
        'VASTU_COMPLIANCE_SYNCED',
        `Synced Vastu compliance score (${score}%) to Market Listing ${property.propertyCode} (${property.title}).`,
        {
          tenantId,
          vertical,
          req,
          target: { type: 'property', id: property._id.toString(), name: targetLabel },
          details: { complianceScore: score, grade: vastuDetails.grade, harmoniousZones: `${harmonious}/${total}`, usedAiSynthesis, publicUrl }
        }
      );

      return res.status(200).json({
        success: true,
        targetType: 'property',
        record: property,
        vastu: vastuDetails,
        publicUrl,
        usedAiSynthesis
      });
    } catch (error: any) {
      return res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
}
