import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import RealEstateProject from '../../models/real_estate/RealEstateProject';
import RealEstateProperty from '../../models/real_estate/RealEstateProperty';
import RealEstateUnit from '../../models/real_estate/RealEstateUnit';
import RealEstateSiteVisit from '../../models/real_estate/RealEstateSiteVisit';
import RealEstateDeal from '../../models/real_estate/RealEstateDeal';
import RealEstateCommission from '../../models/real_estate/RealEstateCommission';
import RealEstateCampaign from '../../models/real_estate/RealEstateCampaign';
import RealEstateMandate from '../../models/real_estate/RealEstateMandate';
import RealEstateSubBroker from '../../models/real_estate/RealEstateSubBroker';
import RealEstateListingImport, {
  ListingImportSource,
} from '../../models/real_estate/RealEstateListingImport';
import RealEstatePortalRequest, {
  PortalIntegrationTarget,
} from '../../models/real_estate/RealEstatePortalRequest';
import RealEstateBuyerRequirement, {
  BuyerFundingMode,
  BuyerPossessionTimeline,
  BuyerRequirementIntent,
  BuyerRequirementStatus,
  BuyerRequirementUrgency,
} from '../../models/real_estate/RealEstateBuyerRequirement';
import RealEstateCpTag, {
  CpTagProofChannel,
  CpTagStatus,
} from '../../models/real_estate/RealEstateCpTag';
import systemLogService from '../logging/systemLogService';
import { isSmallSeedMode } from '../tenant/Tenant';
import { ensureBrokerModulesSeeded } from '../seed/brokerSeed';
import {
  clampNumber,
  escapeRegex,
  requireValidObjectId,
  resolveTenantId,
  sanitizeInput,
} from './realEstateSecurity';

/**
 * Channel Partner OS (`broker_os`) — Plan A: Front Office & Acquisition Router
 * Owned exclusively by Developer A (Himank):
 * - Phase A1: Buyer Requirements, Contacts/Leads 2.0, CP Tags & Conflict Centre, Sub-Brokers/Developers
 * - Phase A2: Mandates, Co-Broking Pool, Matchmaker, Listing Import Review Queue
 * - Phase A3: Growth Attribution & Portal Setup Requests
 * - Phase A4: Role-Aware Cockpit & Pipo AI Triage
 *
 * Mounted at: /api/real-estate/broker/front-office
 */
const router = Router();
const CP_VERTICAL = 'broker_os' as const;

const VALID_INTENTS: readonly BuyerRequirementIntent[] = ['Buy', 'Rent', 'Invest'];
const VALID_URGENCIES: readonly BuyerRequirementUrgency[] = ['Hot', 'Warm', 'Exploratory'];
const VALID_REQ_STATUSES: readonly BuyerRequirementStatus[] = [
  'Active',
  'Matched',
  'Visited',
  'Closed',
  'Paused',
];
const VALID_POSSESSIONS: readonly BuyerPossessionTimeline[] = [
  'Immediate',
  'Within 6 Months',
  'Within 1 Year',
  '1-3 Years',
  'Under Construction',
  'Flexible',
];
const VALID_FUNDING: readonly BuyerFundingMode[] = [
  'Home Loan',
  'Self Funded',
  'Loan + Self',
  'Investor / Syndicate',
];
const VALID_PROOF_CHANNELS: readonly CpTagProofChannel[] = [
  'Developer Portal',
  'WhatsApp',
  'Email',
  'Walk-in Slip',
];
const VALID_TAG_STATUSES: readonly CpTagStatus[] = [
  'Active',
  'Expiring Soon',
  'Expired',
  'Disputed',
  'Converted',
];

function normalizePhoneLast10(raw: unknown): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function formatIndianPhone(raw: unknown): string {
  const trimmed = String(raw || '').trim();
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return trimmed.startsWith('+') ? trimmed : `+${digits}`;
}

function computeEffectiveTagState(tag: {
  status?: CpTagStatus | string;
  expiresAt?: Date | string;
  hasConflict?: boolean;
}): { effectiveStatus: CpTagStatus; daysRemaining: number } {
  const expMs = tag.expiresAt ? new Date(tag.expiresAt).getTime() : NaN;
  const daysRemaining = Number.isFinite(expMs)
    ? Math.ceil((expMs - Date.now()) / (1000 * 60 * 60 * 24))
    : 0;

  if (tag.status === 'Converted') {
    return { effectiveStatus: 'Converted', daysRemaining };
  }
  if (tag.hasConflict || tag.status === 'Disputed') {
    return { effectiveStatus: 'Disputed', daysRemaining };
  }
  if (daysRemaining <= 0) {
    return { effectiveStatus: 'Expired', daysRemaining };
  }
  if (daysRemaining <= 7) {
    return { effectiveStatus: 'Expiring Soon', daysRemaining };
  }
  return { effectiveStatus: 'Active', daysRemaining };
}

function generateTagCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `TAG-${yy}${mm}-${rand}`;
}

function generateSubBrokerCode(): string {
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `SB-${rand}`;
}

function getActorName(req: Request): string {
  const u = (req as Request & { user?: { name?: string; email?: string } }).user;
  return u?.name || u?.email || 'Channel Partner Desk';
}

// ── Health Check ─────────────────────────────────────────────────────────────

router.get('/health', async (req: Request, res: Response) => {
  const tenantId = await resolveTenantId(req, res);
  if (!tenantId) return;
  res.json({
    success: true,
    module: 'broker_front_office',
    plan: 'Plan A',
    tenantScoped: true,
  });
});

// ── Phase A1: Clients 2.0 Summary KPIs ──────────────────────────────────────

router.get('/clients/summary', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const now = new Date();
    const sevenDaysFromNow = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const [
      totalLeads,
      activeRequirements,
      hotRequirements,
      allTags,
      subBrokersCount,
      projectDevs,
      mandateDevs,
      leadsForDupes,
    ] = await Promise.all([
      RealEstateLead.countDocuments({ tenantId, vertical: CP_VERTICAL, recordType: { $ne: 'database' } }),
      RealEstateBuyerRequirement.countDocuments({
        tenantId,
        vertical: CP_VERTICAL,
        status: { $in: ['Active', 'Matched', 'Visited'] },
      }),
      RealEstateBuyerRequirement.countDocuments({
        tenantId,
        vertical: CP_VERTICAL,
        status: { $in: ['Active', 'Matched', 'Visited'] },
        urgency: 'Hot',
      }),
      RealEstateCpTag.find({ tenantId, vertical: CP_VERTICAL })
        .select('status expiresAt hasConflict')
        .lean(),
      RealEstateSubBroker.countDocuments({ tenantId, vertical: CP_VERTICAL, active: true }),
      RealEstateProject.distinct('developerName', { tenantId, vertical: CP_VERTICAL }),
      RealEstateMandate.distinct('developerName', { tenantId, vertical: CP_VERTICAL }),
      RealEstateLead.find({ tenantId, vertical: CP_VERTICAL, recordType: { $ne: 'database' } })
        .select('phone assignedAgentName')
        .lean(),
    ]);

    let activeCpTags = 0;
    let expiringCpTags7d = 0;
    let disputedTags = 0;
    let expiredCpTags = 0;

    for (const t of allTags) {
      const row = t as unknown as {
        status?: CpTagStatus;
        expiresAt?: Date;
        hasConflict?: boolean;
      };
      const { effectiveStatus } = computeEffectiveTagState(row);
      if (effectiveStatus === 'Disputed') {
        disputedTags += 1;
      } else if (effectiveStatus === 'Expired') {
        expiredCpTags += 1;
      } else if (effectiveStatus === 'Expiring Soon') {
        expiringCpTags7d += 1;
        activeCpTags += 1;
      } else if (effectiveStatus === 'Active') {
        activeCpTags += 1;
        if (row.expiresAt && new Date(row.expiresAt) >= now && new Date(row.expiresAt) <= sevenDaysFromNow) {
          expiringCpTags7d += 1;
        }
      }
    }

    // Count duplicate-phone collisions across different advisors
    const phoneAgentsMap = new Map<string, Set<string>>();
    for (const lead of leadsForDupes) {
      const key = normalizePhoneLast10((lead as { phone?: string }).phone);
      if (key.length < 7) continue;
      if (!phoneAgentsMap.has(key)) phoneAgentsMap.set(key, new Set());
      phoneAgentsMap.get(key)!.add(String((lead as { assignedAgentName?: string }).assignedAgentName || 'Unassigned'));
    }
    let duplicatePhoneConflicts = 0;
    for (const agents of phoneAgentsMap.values()) {
      if (agents.size > 1) duplicatePhoneConflicts += 1;
    }

    const devSet = new Set<string>();
    for (const d of [...projectDevs, ...mandateDevs]) {
      const cleaned = String(d || '').trim();
      if (cleaned) devSet.add(cleaned.toLowerCase());
    }

    res.json({
      success: true,
      summary: {
        totalLeads,
        activeRequirements,
        hotRequirements,
        activeCpTags,
        expiringCpTags7d,
        expiredCpTags,
        openConflicts: disputedTags + duplicatePhoneConflicts,
        disputedTags,
        duplicatePhoneConflicts,
        subBrokersCount,
        developersCount: devSet.size,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load clients summary';
    res.status(500).json({ success: false, error: message });
  }
});

// ── Phase A1: Buyer Requirements CRUD ───────────────────────────────────────

router.get('/requirements', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const {
      leadId,
      status,
      urgency,
      intent,
      assignedAgent,
      budgetBand,
      search,
      sort = 'newest',
    } = req.query as Record<string, string | undefined>;

    const filter: Record<string, unknown> = { tenantId, vertical: CP_VERTICAL };

    if (leadId && leadId.trim()) {
      filter.leadId = leadId.trim();
    }
    if (status && status !== 'all' && VALID_REQ_STATUSES.includes(status as BuyerRequirementStatus)) {
      filter.status = status;
    }
    if (urgency && urgency !== 'all' && VALID_URGENCIES.includes(urgency as BuyerRequirementUrgency)) {
      filter.urgency = urgency;
    }
    if (intent && intent !== 'all' && VALID_INTENTS.includes(intent as BuyerRequirementIntent)) {
      filter.intent = intent;
    }
    if (assignedAgent && assignedAgent !== 'all') {
      filter.assignedAgentName = assignedAgent;
    }

    if (budgetBand && budgetBand !== 'all') {
      if (budgetBand === 'under_1cr') {
        filter.budgetMax = { $gt: 0, $lte: 10000000 };
      } else if (budgetBand === '1cr_3cr') {
        filter.budgetMax = { $gt: 10000000, $lte: 30000000 };
      } else if (budgetBand === '3cr_7cr') {
        filter.budgetMax = { $gt: 30000000, $lte: 70000000 };
      } else if (budgetBand === 'above_7cr') {
        filter.budgetMax = { $gt: 70000000 };
      }
    }

    if (search && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [
        { title: rx },
        { contactName: rx },
        { contactPhone: rx },
        { preferredLocations: rx },
        { preferredCity: rx },
        { bhkConfig: rx },
        { notes: rx },
      ];
    }

    let sortSpec: Record<string, 1 | -1> = { createdAt: -1 };
    if (sort === 'budget_desc') sortSpec = { budgetMax: -1, createdAt: -1 };
    else if (sort === 'budget_asc') sortSpec = { budgetMin: 1, createdAt: -1 };
    else if (sort === 'urgency') sortSpec = { urgency: 1, createdAt: -1 };

    const requirements = await RealEstateBuyerRequirement.find(filter)
      .sort(sortSpec)
      .limit(250)
      .lean();

    res.json({ success: true, requirements });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch requirements';
    res.status(500).json({ success: false, error: message });
  }
});

router.post('/requirements', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = sanitizeInput(req.body || {}) as Record<string, unknown>;
    const leadId = String(clean.leadId || '').trim();

    let contactName = String(clean.contactName || '').trim();
    let contactPhone = String(clean.contactPhone || '').trim();
    let assignedAgentName = clean.assignedAgentName ? String(clean.assignedAgentName).trim() : undefined;
    let assignedAgentId = clean.assignedAgentId ? String(clean.assignedAgentId).trim() : undefined;

    if (leadId && requireValidObjectId(leadId, res, 'Lead ID')) {
      const lead = await RealEstateLead.findOne({ _id: leadId, tenantId }).lean() as
        | { name?: string; phone?: string; assignedAgentName?: string; assignedAgentId?: string }
        | null;
      if (!lead) {
        return res.status(404).json({ success: false, error: 'Linked contact/lead not found.' });
      }
      if (!contactName) contactName = lead.name || 'Unnamed Contact';
      if (!contactPhone) contactPhone = lead.phone || '';
      if (!assignedAgentName) assignedAgentName = lead.assignedAgentName;
      if (!assignedAgentId) assignedAgentId = lead.assignedAgentId;
    } else if (!leadId) {
      return res.status(400).json({ success: false, error: 'Please select a linked contact or lead.' });
    } else {
      return;
    }

    const intent = VALID_INTENTS.includes(clean.intent as BuyerRequirementIntent)
      ? (clean.intent as BuyerRequirementIntent)
      : 'Buy';
    const urgency = VALID_URGENCIES.includes(clean.urgency as BuyerRequirementUrgency)
      ? (clean.urgency as BuyerRequirementUrgency)
      : 'Warm';
    const status = VALID_REQ_STATUSES.includes(clean.status as BuyerRequirementStatus)
      ? (clean.status as BuyerRequirementStatus)
      : 'Active';
    const possessionTimeline = VALID_POSSESSIONS.includes(clean.possessionTimeline as BuyerPossessionTimeline)
      ? (clean.possessionTimeline as BuyerPossessionTimeline)
      : 'Flexible';
    const fundingMode = VALID_FUNDING.includes(clean.fundingMode as BuyerFundingMode)
      ? (clean.fundingMode as BuyerFundingMode)
      : 'Loan + Self';

    const budgetMin = clampNumber(clean.budgetMin, 0, 5000000000, 0);
    const budgetMaxRaw = clampNumber(clean.budgetMax, 0, 5000000000, budgetMin);
    const budgetMax = Math.max(budgetMin, budgetMaxRaw);

    const preferredLocations = Array.isArray(clean.preferredLocations)
      ? clean.preferredLocations.map((v) => String(v || '').trim()).filter(Boolean).slice(0, 12)
      : typeof clean.preferredLocations === 'string'
      ? clean.preferredLocations.split(',').map((v) => v.trim()).filter(Boolean).slice(0, 12)
      : [];

    const propertyTypes = Array.isArray(clean.propertyTypes)
      ? clean.propertyTypes.map((v) => String(v || '').trim()).filter(Boolean).slice(0, 6)
      : ['Apartment'];

    const bhkConfig = clean.bhkConfig ? String(clean.bhkConfig).trim().slice(0, 40) : undefined;
    const preferredCity = clean.preferredCity ? String(clean.preferredCity).trim().slice(0, 60) : undefined;

    const autoTitle = [
      intent,
      bhkConfig || propertyTypes[0] || 'Property',
      preferredLocations.length > 0 ? `in ${preferredLocations.slice(0, 2).join(', ')}` : preferredCity ? `in ${preferredCity}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const title = String(clean.title || '').trim().slice(0, 140) || autoTitle;

    const requirement = await RealEstateBuyerRequirement.create({
      tenantId,
      vertical: CP_VERTICAL,
      leadId,
      contactName,
      contactPhone: formatIndianPhone(contactPhone) || contactPhone,
      title,
      intent,
      propertyTypes: propertyTypes.length > 0 ? propertyTypes : ['Apartment'],
      bhkConfig,
      budgetMin,
      budgetMax,
      currency: 'INR',
      preferredLocations,
      preferredCity,
      possessionTimeline,
      fundingMode,
      urgency,
      status,
      assignedAgentId,
      assignedAgentName,
      notes: clean.notes ? String(clean.notes).trim().slice(0, 1500) : undefined,
    });

    // Log requirement creation on the parent lead timeline
    await RealEstateLead.updateOne(
      { _id: leadId, tenantId },
      {
        $push: {
          activities: {
            type: 'Note',
            summary: `Added ${intent} requirement: ${title}`,
            actor: getActorName(req),
            createdAt: new Date(),
          },
        },
      }
    );

    systemLogService.logInfo(
      'REAL_ESTATE',
      'BROKER_REQUIREMENT_CREATED',
      `Created buyer requirement "${title}" for ${contactName}.`,
      { tenantId, vertical: CP_VERTICAL, req, target: { type: 'requirement', id: requirement._id.toString(), name: title } }
    );

    res.status(201).json({ success: true, requirement });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create requirement';
    res.status(400).json({ success: false, error: message });
  }
});

router.put('/requirements/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'Requirement ID')) return;

    const clean = sanitizeInput(req.body || {}) as Record<string, unknown>;
    const updateDoc: Record<string, unknown> = {};

    if (clean.title !== undefined) updateDoc.title = String(clean.title).trim().slice(0, 140);
    if (VALID_INTENTS.includes(clean.intent as BuyerRequirementIntent)) updateDoc.intent = clean.intent;
    if (VALID_URGENCIES.includes(clean.urgency as BuyerRequirementUrgency)) updateDoc.urgency = clean.urgency;
    if (VALID_REQ_STATUSES.includes(clean.status as BuyerRequirementStatus)) updateDoc.status = clean.status;
    if (VALID_POSSESSIONS.includes(clean.possessionTimeline as BuyerPossessionTimeline)) {
      updateDoc.possessionTimeline = clean.possessionTimeline;
    }
    if (VALID_FUNDING.includes(clean.fundingMode as BuyerFundingMode)) {
      updateDoc.fundingMode = clean.fundingMode;
    }
    if (clean.bhkConfig !== undefined) updateDoc.bhkConfig = String(clean.bhkConfig).trim().slice(0, 40);
    if (clean.preferredCity !== undefined) updateDoc.preferredCity = String(clean.preferredCity).trim().slice(0, 60);
    if (clean.assignedAgentName !== undefined) {
      updateDoc.assignedAgentName = String(clean.assignedAgentName).trim().slice(0, 80);
    }
    if (clean.notes !== undefined) updateDoc.notes = String(clean.notes).trim().slice(0, 1500);

    if (clean.preferredLocations !== undefined) {
      updateDoc.preferredLocations = Array.isArray(clean.preferredLocations)
        ? clean.preferredLocations.map((v) => String(v || '').trim()).filter(Boolean).slice(0, 12)
        : String(clean.preferredLocations).split(',').map((v) => v.trim()).filter(Boolean).slice(0, 12);
    }
    if (clean.propertyTypes !== undefined && Array.isArray(clean.propertyTypes)) {
      updateDoc.propertyTypes = clean.propertyTypes.map((v) => String(v || '').trim()).filter(Boolean).slice(0, 6);
    }
    if (clean.budgetMin !== undefined) {
      updateDoc.budgetMin = clampNumber(clean.budgetMin, 0, 5000000000, 0);
    }
    if (clean.budgetMax !== undefined) {
      updateDoc.budgetMax = clampNumber(clean.budgetMax, 0, 5000000000, 0);
    }
    if (
      typeof updateDoc.budgetMin === 'number' &&
      typeof updateDoc.budgetMax === 'number' &&
      updateDoc.budgetMax < updateDoc.budgetMin
    ) {
      updateDoc.budgetMax = updateDoc.budgetMin;
    }

    const requirement = await RealEstateBuyerRequirement.findOneAndUpdate(
      { _id: req.params.id, tenantId, vertical: CP_VERTICAL },
      { $set: updateDoc },
      { new: true, runValidators: true }
    );
    if (!requirement) {
      return res.status(404).json({ success: false, error: 'Requirement not found.' });
    }

    res.json({ success: true, requirement });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update requirement';
    res.status(400).json({ success: false, error: message });
  }
});

router.delete('/requirements/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'Requirement ID')) return;

    const deleted = await RealEstateBuyerRequirement.findOneAndDelete({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL,
    });
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Requirement not found.' });
    }

    res.json({ success: true, deletedId: req.params.id });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete requirement';
    res.status(500).json({ success: false, error: message });
  }
});

// ── Phase A1: CP Tags & Conflict Centre ─────────────────────────────────────

router.get('/cp-tags', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { leadId, status, onlyConflicts, developer, search, sort = 'expiry_asc' } =
      req.query as Record<string, string | undefined>;

    const filter: Record<string, unknown> = { tenantId, vertical: CP_VERTICAL };
    if (leadId && leadId.trim()) filter.leadId = leadId.trim();
    if (onlyConflicts === 'true') filter.hasConflict = true;
    if (developer && developer !== 'all') filter.developerName = new RegExp(`^${escapeRegex(developer)}$`, 'i');
    if (search && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [
        { tagCode: rx },
        { leadName: rx },
        { leadPhone: rx },
        { developerName: rx },
        { projectName: rx },
        { acknowledgementRef: rx },
        { subBrokerName: rx },
      ];
    }

    let sortSpec: Record<string, 1 | -1> = { expiresAt: 1 };
    if (sort === 'newest') sortSpec = { taggedAt: -1 };
    else if (sort === 'developer') sortSpec = { developerName: 1, expiresAt: 1 };

    const rawTags = await RealEstateCpTag.find(filter).sort(sortSpec).limit(250).lean();

    const tags = rawTags
      .map((tag) => {
        const computed = computeEffectiveTagState(tag as unknown as {
          status?: CpTagStatus;
          expiresAt?: Date;
          hasConflict?: boolean;
        });
        return {
          ...tag,
          effectiveStatus: computed.effectiveStatus,
          daysRemaining: computed.daysRemaining,
        };
      })
      .filter((tag) => {
        if (!status || status === 'all') return true;
        return tag.effectiveStatus === status;
      });

    res.json({ success: true, tags });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch CP tags';
    res.status(500).json({ success: false, error: message });
  }
});

router.post('/cp-tags', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = sanitizeInput(req.body || {}) as Record<string, unknown>;
    const leadId = String(clean.leadId || '').trim();
    const developerName = String(clean.developerName || '').trim().slice(0, 120);
    const projectName = String(clean.projectName || '').trim().slice(0, 140);

    if (!leadId || !requireValidObjectId(leadId, res, 'Lead ID')) {
      if (!leadId) res.status(400).json({ success: false, error: 'Please select a lead to tag.' });
      return;
    }
    if (!developerName || !projectName) {
      return res.status(400).json({
        success: false,
        error: 'Developer name and project name are required.',
      });
    }

    const lead = (await RealEstateLead.findOne({ _id: leadId, tenantId }).lean()) as {
      _id: unknown;
      name?: string;
      phone?: string;
      assignedAgentName?: string;
    } | null;
    if (!lead) {
      return res.status(404).json({ success: false, error: 'Selected lead not found.' });
    }

    const leadName = String(lead.name || 'Unnamed Lead');
    const leadPhone = formatIndianPhone(lead.phone || '') || String(lead.phone || '');
    const normalizedPhone = normalizePhoneLast10(leadPhone);
    const validityDays = clampNumber(clean.validityDays, 1, 365, 45);
    const taggedAt = new Date();
    const expiresAt = new Date(taggedAt.getTime() + validityDays * 24 * 60 * 60 * 1000);
    const proofChannel = VALID_PROOF_CHANNELS.includes(clean.proofChannel as CpTagProofChannel)
      ? (clean.proofChannel as CpTagProofChannel)
      : 'Developer Portal';
    const assignedAgentName =
      (clean.assignedAgentName ? String(clean.assignedAgentName).trim() : '') ||
      lead.assignedAgentName ||
      getActorName(req);

    const subBrokerId = clean.subBrokerId ? String(clean.subBrokerId).trim() : undefined;
    let subBrokerName = clean.subBrokerName ? String(clean.subBrokerName).trim() : undefined;
    if (subBrokerId && !subBrokerName && requireValidObjectId(subBrokerId, res, 'Sub-Broker ID')) {
      const sb = (await RealEstateSubBroker.findOne({ _id: subBrokerId, tenantId }).lean()) as {
        agencyName?: string;
      } | null;
      if (sb?.agencyName) subBrokerName = sb.agencyName;
    }

    // Automatic Conflict Detection: check active/unexpired tags for same normalized phone & developer
    let hasConflict = false;
    let conflictReason: string | undefined;
    let conflictWithTagId: string | undefined;

    if (normalizedPhone.length >= 7) {
      const existingTag = (await RealEstateCpTag.findOne({
        tenantId,
        vertical: CP_VERTICAL,
        normalizedPhone,
        developerName: new RegExp(`^${escapeRegex(developerName)}$`, 'i'),
        expiresAt: { $gt: new Date() },
        status: { $ne: 'Expired' },
      })
        .sort({ taggedAt: -1 })
        .lean()) as {
        _id: unknown;
        tagCode?: string;
        projectName?: string;
        assignedAgentName?: string;
        subBrokerName?: string;
      } | null;

      if (existingTag) {
        hasConflict = true;
        conflictWithTagId = String(existingTag._id);
        const owner = existingTag.subBrokerName || existingTag.assignedAgentName || 'another advisor';
        conflictReason = `Overlapping active tag (${existingTag.tagCode}) already exists for ${developerName} (${existingTag.projectName}) under ${owner}.`;
      }
    }

    const tagCode = generateTagCode();
    const actor = getActorName(req);
    const status: CpTagStatus = hasConflict ? 'Disputed' : validityDays <= 7 ? 'Expiring Soon' : 'Active';

    const resolutionLog = [
      {
        action: hasConflict ? 'Conflict Flagged on Tagging' : 'CP Tag Registered',
        actor,
        note: hasConflict
          ? conflictReason || 'Duplicate developer tag detected.'
          : `Tagged with ${developerName} for ${projectName} (${validityDays}d validity via ${proofChannel}).`,
        createdAt: taggedAt,
      },
    ];

    const tag = await RealEstateCpTag.create({
      tenantId,
      vertical: CP_VERTICAL,
      tagCode,
      leadId,
      leadName,
      leadPhone,
      normalizedPhone,
      developerName,
      projectId: clean.projectId ? String(clean.projectId).trim() : undefined,
      projectName,
      subBrokerId,
      subBrokerName,
      assignedAgentName,
      taggedAt,
      validityDays,
      expiresAt,
      status,
      proofChannel,
      acknowledgementRef: clean.acknowledgementRef
        ? String(clean.acknowledgementRef).trim().slice(0, 120)
        : undefined,
      proofNote: clean.proofNote ? String(clean.proofNote).trim().slice(0, 800) : undefined,
      hasConflict,
      conflictReason,
      conflictWithTagId,
      resolutionLog,
    });

    // Mirror registration onto RealEstateLead.developerRegistrations for backwards compatibility
    await RealEstateLead.updateOne(
      { _id: leadId, tenantId },
      {
        $push: {
          developerRegistrations: {
            registrationCode: tagCode,
            developerName,
            projectName,
            submittedAt: taggedAt,
            validityDays,
            expiresAt,
            status: hasConflict ? 'Rejected - Duplicate' : 'Accepted',
            conflictReason,
            acknowledgementRef: tag.acknowledgementRef,
            registeredBy: actor,
            channelPartnerName: subBrokerName || assignedAgentName,
            submittedVia:
              proofChannel === 'WhatsApp'
                ? 'WhatsApp'
                : proofChannel === 'Email'
                ? 'Email / Portal'
                : 'Tharo Developer Portal',
            notes: tag.proofNote,
          },
          activities: {
            type: 'Note',
            summary: hasConflict
              ? `CP Tag conflict flagged (${tagCode}) with ${developerName} — ${projectName}`
              : `Registered CP Tag ${tagCode} with ${developerName} (${projectName}, valid ${validityDays}d)`,
            actor,
            createdAt: taggedAt,
          },
        },
      }
    );

    const computed = computeEffectiveTagState(tag);
    res.status(201).json({
      success: true,
      conflictDetected: hasConflict,
      tag: {
        ...tag.toObject(),
        effectiveStatus: computed.effectiveStatus,
        daysRemaining: computed.daysRemaining,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create CP tag';
    res.status(400).json({ success: false, error: message });
  }
});

router.patch('/cp-tags/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'CP Tag ID')) return;

    const existing = await RealEstateCpTag.findOne({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL,
    });
    if (!existing) {
      return res.status(404).json({ success: false, error: 'CP Tag not found.' });
    }

    const clean = sanitizeInput(req.body || {}) as Record<string, unknown>;
    const actor = getActorName(req);

    if (clean.action === 'extend') {
      const addDays = clampNumber(clean.extendDays, 1, 180, 30);
      const baseMs = Math.max(Date.now(), new Date(existing.expiresAt).getTime());
      existing.expiresAt = new Date(baseMs + addDays * 24 * 60 * 60 * 1000);
      existing.validityDays = (existing.validityDays || 45) + addDays;
      if (existing.status === 'Expired' || existing.status === 'Expiring Soon') {
        existing.status = 'Active';
      }
      existing.resolutionLog.push({
        action: `Validity Extended (+${addDays}d)`,
        actor,
        note: String(clean.note || `Extended developer tag protection by ${addDays} days.`).slice(0, 500),
        createdAt: new Date(),
      });
    } else if (clean.action === 'resolve_conflict') {
      const resolutionNote = String(clean.resolutionNote || '').trim().slice(0, 600);
      if (!resolutionNote) {
        return res.status(400).json({ success: false, error: 'Please enter a resolution note.' });
      }
      existing.hasConflict = false;
      existing.conflictResolvedAt = new Date();
      existing.conflictResolutionNote = resolutionNote;
      const nextStatus =
        clean.resolvedStatus && VALID_TAG_STATUSES.includes(clean.resolvedStatus as CpTagStatus)
          ? (clean.resolvedStatus as CpTagStatus)
          : 'Active';
      existing.status = nextStatus === 'Disputed' ? 'Active' : nextStatus;
      existing.resolutionLog.push({
        action: 'Conflict Resolved',
        actor,
        note: resolutionNote,
        createdAt: new Date(),
      });
    } else if (clean.action === 'flag_conflict') {
      const reason = String(clean.conflictReason || 'Flagged manually for brokerage review.').trim().slice(0, 500);
      existing.hasConflict = true;
      existing.conflictReason = reason;
      existing.status = 'Disputed';
      existing.resolutionLog.push({
        action: 'Conflict Flagged',
        actor,
        note: reason,
        createdAt: new Date(),
      });
    } else {
      if (clean.status && VALID_TAG_STATUSES.includes(clean.status as CpTagStatus)) {
        existing.status = clean.status as CpTagStatus;
        if (clean.status === 'Converted') existing.hasConflict = false;
        existing.resolutionLog.push({
          action: `Status Changed to ${clean.status}`,
          actor,
          note: String(clean.note || `Updated status to ${clean.status}.`).slice(0, 500),
          createdAt: new Date(),
        });
      }
      if (clean.acknowledgementRef !== undefined) {
        existing.acknowledgementRef = String(clean.acknowledgementRef).trim().slice(0, 120);
      }
      if (clean.proofNote !== undefined) {
        existing.proofNote = String(clean.proofNote).trim().slice(0, 800);
      }
    }

    await existing.save();
    const computed = computeEffectiveTagState(existing);
    res.json({
      success: true,
      tag: {
        ...existing.toObject(),
        effectiveStatus: computed.effectiveStatus,
        daysRemaining: computed.daysRemaining,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update CP tag';
    res.status(400).json({ success: false, error: message });
  }
});

router.delete('/cp-tags/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'CP Tag ID')) return;

    const deleted = await RealEstateCpTag.findOneAndDelete({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL,
    });
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'CP Tag not found.' });
    }
    res.json({ success: true, deletedId: req.params.id });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete CP tag';
    res.status(500).json({ success: false, error: message });
  }
});

router.get('/cp-tags/conflicts', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const [disputedTags, leads] = await Promise.all([
      RealEstateCpTag.find({
        tenantId,
        vertical: CP_VERTICAL,
        $or: [{ hasConflict: true }, { status: 'Disputed' }],
      })
        .sort({ updatedAt: -1 })
        .limit(100)
        .lean(),
      RealEstateLead.find({ tenantId, vertical: CP_VERTICAL, recordType: { $ne: 'database' } })
        .select('name phone assignedAgentName channelPartnerName interestedProject stage createdAt')
        .sort({ createdAt: -1 })
        .limit(500)
        .lean(),
    ]);

    const groupedByPhone = new Map<
      string,
      Array<{
        _id: string;
        name: string;
        phone: string;
        assignedAgentName: string;
        channelPartnerName?: string;
        interestedProject?: string;
        stage?: string;
        createdAt?: Date;
      }>
    >();

    for (const l of leads) {
      const row = l as {
        _id: unknown;
        name?: string;
        phone?: string;
        assignedAgentName?: string;
        channelPartnerName?: string;
        interestedProject?: string;
        stage?: string;
        createdAt?: Date;
      };
      const norm = normalizePhoneLast10(row.phone);
      if (norm.length < 7) continue;
      if (!groupedByPhone.has(norm)) groupedByPhone.set(norm, []);
      groupedByPhone.get(norm)!.push({
        _id: String(row._id),
        name: row.name || 'Unnamed',
        phone: row.phone || '',
        assignedAgentName: row.assignedAgentName || 'Unassigned',
        channelPartnerName: row.channelPartnerName,
        interestedProject: row.interestedProject,
        stage: row.stage,
        createdAt: row.createdAt,
      });
    }

    const duplicatePhoneCollisions: Array<{
      normalizedPhone: string;
      displayPhone: string;
      agents: string[];
      leads: Array<{
        _id: string;
        name: string;
        phone: string;
        assignedAgentName: string;
        channelPartnerName?: string;
        interestedProject?: string;
        stage?: string;
        createdAt?: Date;
      }>;
    }> = [];

    for (const [norm, group] of groupedByPhone.entries()) {
      const uniqueAgents = Array.from(new Set(group.map((g) => g.assignedAgentName)));
      if (group.length > 1 && uniqueAgents.length > 1) {
        duplicatePhoneCollisions.push({
          normalizedPhone: norm,
          displayPhone: formatIndianPhone(norm),
          agents: uniqueAgents,
          leads: group,
        });
      }
    }

    res.json({
      success: true,
      disputedTags: disputedTags.map((t) => ({
        ...t,
        ...computeEffectiveTagState(t as unknown as { status?: CpTagStatus; expiresAt?: Date; hasConflict?: boolean }),
      })),
      duplicatePhoneCollisions,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load conflict centre';
    res.status(500).json({ success: false, error: message });
  }
});

// ── Phase A1: Developers & Sub-Brokers Partners Directory ───────────────────

router.get('/partners', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { search, kycStatus } = req.query as Record<string, string | undefined>;
    const sbFilter: Record<string, unknown> = { tenantId, vertical: CP_VERTICAL };
    if (kycStatus && kycStatus !== 'all') sbFilter.kycStatus = kycStatus;
    if (search && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      sbFilter.$or = [
        { agencyName: rx },
        { contactPerson: rx },
        { phone: rx },
        { reraNumber: rx },
        { subBrokerCode: rx },
      ];
    }

    const [subBrokers, projects, mandates, cpTags] = await Promise.all([
      RealEstateSubBroker.find(sbFilter).sort({ createdAt: -1 }).limit(200).lean(),
      RealEstateProject.find({ tenantId, vertical: CP_VERTICAL })
        .select('name developerName city location reraNumber status totalUnits availableUnits')
        .lean(),
      RealEstateMandate.find({ tenantId, vertical: CP_VERTICAL })
        .select('projectName developerName developerContactName developerContactPhone mandateType baseCommissionPct status')
        .lean(),
      RealEstateCpTag.find({ tenantId, vertical: CP_VERTICAL })
        .select('developerName status hasConflict expiresAt')
        .lean(),
    ]);

    // Aggregate Developers from Projects + Mandates + CP Tags
    const devMap = new Map<
      string,
      {
        developerName: string;
        spocName?: string;
        spocPhone?: string;
        cities: Set<string>;
        projects: string[];
        mandateCount: number;
        avgCommissionPct: number;
        commissionSamples: number[];
        activeTagsCount: number;
        disputedTagsCount: number;
      }
    >();

    const ensureDev = (rawName: string) => {
      const trimmed = rawName.trim();
      const key = trimmed.toLowerCase();
      if (!devMap.has(key)) {
        devMap.set(key, {
          developerName: trimmed,
          cities: new Set<string>(),
          projects: [],
          mandateCount: 0,
          avgCommissionPct: 0,
          commissionSamples: [],
          activeTagsCount: 0,
          disputedTagsCount: 0,
        });
      }
      return devMap.get(key)!;
    };

    for (const p of projects) {
      const row = p as { name?: string; developerName?: string; city?: string };
      if (!row.developerName) continue;
      const entry = ensureDev(row.developerName);
      if (row.city) entry.cities.add(row.city);
      if (row.name && !entry.projects.includes(row.name)) entry.projects.push(row.name);
    }

    for (const m of mandates) {
      const row = m as {
        projectName?: string;
        developerName?: string;
        developerContactName?: string;
        developerContactPhone?: string;
        baseCommissionPct?: number;
      };
      if (!row.developerName) continue;
      const entry = ensureDev(row.developerName);
      entry.mandateCount += 1;
      if (row.projectName && !entry.projects.includes(row.projectName)) {
        entry.projects.push(row.projectName);
      }
      if (row.developerContactName && !entry.spocName) entry.spocName = row.developerContactName;
      if (row.developerContactPhone && !entry.spocPhone) entry.spocPhone = row.developerContactPhone;
      if (typeof row.baseCommissionPct === 'number' && row.baseCommissionPct > 0) {
        entry.commissionSamples.push(row.baseCommissionPct);
      }
    }

    for (const t of cpTags) {
      const row = t as unknown as { developerName?: string; status?: CpTagStatus; expiresAt?: Date; hasConflict?: boolean };
      if (!row.developerName) continue;
      const entry = ensureDev(row.developerName);
      const { effectiveStatus } = computeEffectiveTagState(row);
      if (effectiveStatus === 'Active' || effectiveStatus === 'Expiring Soon') {
        entry.activeTagsCount += 1;
      } else if (effectiveStatus === 'Disputed') {
        entry.disputedTagsCount += 1;
      }
    }

    const searchLower = (search || '').trim().toLowerCase();
    const developers = Array.from(devMap.values())
      .map((d) => ({
        developerName: d.developerName,
        spocName: d.spocName || '',
        spocPhone: d.spocPhone || '',
        cities: Array.from(d.cities),
        projectCount: d.projects.length,
        projects: d.projects,
        mandateCount: d.mandateCount,
        avgCommissionPct:
          d.commissionSamples.length > 0
            ? Number(
                (
                  d.commissionSamples.reduce((a, b) => a + b, 0) / d.commissionSamples.length
                ).toFixed(2)
              )
            : 0,
        activeTagsCount: d.activeTagsCount,
        disputedTagsCount: d.disputedTagsCount,
      }))
      .filter((d) => {
        if (!searchLower) return true;
        return (
          d.developerName.toLowerCase().includes(searchLower) ||
          d.spocName.toLowerCase().includes(searchLower) ||
          d.projects.some((p) => p.toLowerCase().includes(searchLower)) ||
          d.cities.some((c) => c.toLowerCase().includes(searchLower))
        );
      })
      .sort((a, b) => b.activeTagsCount + b.mandateCount - (a.activeTagsCount + a.mandateCount));

    res.json({ success: true, subBrokers, developers });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch partners';
    res.status(500).json({ success: false, error: message });
  }
});

router.post('/partners/sub-brokers', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = sanitizeInput(req.body || {}) as Record<string, unknown>;
    const agencyName = String(clean.agencyName || '').trim().slice(0, 120);
    const contactPerson = String(clean.contactPerson || '').trim().slice(0, 100);
    const phoneRaw = String(clean.phone || '').trim();
    const digits10 = normalizePhoneLast10(phoneRaw);

    if (!agencyName || !contactPerson || digits10.length !== 10) {
      return res.status(400).json({
        success: false,
        error: 'Agency name, contact person, and a valid 10-digit Indian mobile number are required.',
      });
    }

    const subBroker = await RealEstateSubBroker.create({
      tenantId,
      vertical: CP_VERTICAL,
      subBrokerCode: String(clean.subBrokerCode || '').trim() || generateSubBrokerCode(),
      agencyName,
      contactPerson,
      phone: formatIndianPhone(digits10),
      email: clean.email ? String(clean.email).trim().slice(0, 120) : undefined,
      reraNumber: clean.reraNumber ? String(clean.reraNumber).trim().toUpperCase().slice(0, 60) : undefined,
      panNumber: clean.panNumber ? String(clean.panNumber).trim().toUpperCase().slice(0, 20) : undefined,
      gstin: clean.gstin ? String(clean.gstin).trim().toUpperCase().slice(0, 20) : undefined,
      tdsSection: clean.tdsSection === '194M' ? '194M' : '194H',
      defaultSplitPct: clampNumber(clean.defaultSplitPct, 0, 100, 50),
      kycStatus:
        clean.kycStatus === 'Pending Review' || clean.kycStatus === 'Suspended'
          ? clean.kycStatus
          : 'Verified',
      active: clean.active !== false,
      notes: clean.notes ? String(clean.notes).trim().slice(0, 800) : undefined,
    });

    res.status(201).json({ success: true, subBroker });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create sub-broker';
    res.status(400).json({ success: false, error: message });
  }
});

router.put('/partners/sub-brokers/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'Sub-Broker ID')) return;

    const clean = sanitizeInput(req.body || {}) as Record<string, unknown>;
    const updateDoc: Record<string, unknown> = {};

    if (clean.agencyName !== undefined) updateDoc.agencyName = String(clean.agencyName).trim().slice(0, 120);
    if (clean.contactPerson !== undefined) {
      updateDoc.contactPerson = String(clean.contactPerson).trim().slice(0, 100);
    }
    if (clean.phone !== undefined) {
      const digits10 = normalizePhoneLast10(clean.phone);
      if (digits10.length !== 10) {
        return res.status(400).json({ success: false, error: 'Enter a valid 10-digit Indian mobile number.' });
      }
      updateDoc.phone = formatIndianPhone(digits10);
    }
    if (clean.email !== undefined) updateDoc.email = String(clean.email).trim().slice(0, 120);
    if (clean.reraNumber !== undefined) {
      updateDoc.reraNumber = String(clean.reraNumber).trim().toUpperCase().slice(0, 60);
    }
    if (clean.panNumber !== undefined) {
      updateDoc.panNumber = String(clean.panNumber).trim().toUpperCase().slice(0, 20);
    }
    if (clean.gstin !== undefined) {
      updateDoc.gstin = String(clean.gstin).trim().toUpperCase().slice(0, 20);
    }
    if (clean.tdsSection === '194H' || clean.tdsSection === '194M') {
      updateDoc.tdsSection = clean.tdsSection;
    }
    if (clean.defaultSplitPct !== undefined) {
      updateDoc.defaultSplitPct = clampNumber(clean.defaultSplitPct, 0, 100, 50);
    }
    if (
      clean.kycStatus === 'Verified' ||
      clean.kycStatus === 'Pending Review' ||
      clean.kycStatus === 'Suspended'
    ) {
      updateDoc.kycStatus = clean.kycStatus;
    }
    if (clean.active !== undefined) updateDoc.active = Boolean(clean.active);
    if (clean.notes !== undefined) updateDoc.notes = String(clean.notes).trim().slice(0, 800);

    const subBroker = await RealEstateSubBroker.findOneAndUpdate(
      { _id: req.params.id, tenantId, vertical: CP_VERTICAL },
      { $set: updateDoc },
      { new: true, runValidators: true }
    );
    if (!subBroker) {
      return res.status(404).json({ success: false, error: 'Sub-broker not found.' });
    }
    res.json({ success: true, subBroker });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update sub-broker';
    res.status(400).json({ success: false, error: message });
  }
});

router.delete('/partners/sub-brokers/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'Sub-Broker ID')) return;

    const deleted = await RealEstateSubBroker.findOneAndDelete({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL,
    });
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Sub-broker not found.' });
    }
    res.json({ success: true, deletedId: req.params.id });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete sub-broker';
    res.status(500).json({ success: false, error: message });
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// Phase A2: Deterministic Inventory Matchmaker, Co-Broking Pool & Import Queue
// ═════════════════════════════════════════════════════════════════════════════

interface MatchableListing {
  kind: 'property' | 'unit';
  id: string;
  code: string;
  title: string;
  city: string;
  community: string;
  propertyType: string;
  listingType: 'Sale' | 'Rent' | 'Off-Plan';
  inventoryCategory: string;
  bedrooms: number;
  areaSqFt: number;
  price: number;
  vastuScore?: number;
  isCoBroking?: boolean;
  splitTerms?: string;
}

function parseBhkNumber(raw?: string): number | null {
  if (!raw) return null;
  const m = raw.match(/(\d+)/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

function scoreListingAgainstRequirement(
  reqDoc: {
    intent?: string;
    bhkConfig?: string;
    propertyTypes?: string[];
    budgetMin?: number;
    budgetMax?: number;
    preferredLocations?: string[];
    preferredCity?: string;
  },
  listing: MatchableListing
): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];

  // 1. Intent fit (15 pts)
  const reqIntent = reqDoc.intent || 'Buy';
  const isRentReq = reqIntent === 'Rent';
  const isRentListing = listing.listingType === 'Rent' || listing.inventoryCategory === 'Rental';
  if (isRentReq === isRentListing) {
    score += 15;
    reasons.push(isRentReq ? 'Rental match' : 'Purchase match');
  } else {
    // Hard intent mismatch penalizes heavily
    return { score: 0, reasons: [] };
  }

  // 2. Budget fit (35 pts)
  const bMin = Number(reqDoc.budgetMin || 0);
  const bMax = Number(reqDoc.budgetMax || 0);
  const price = Number(listing.price || 0);
  if (price > 0 && (bMin > 0 || bMax > 0)) {
    const low = bMin > 0 ? bMin : 0;
    const high = bMax > 0 ? bMax : bMin * 1.25;
    if (price >= low * 0.9 && price <= high) {
      score += 35;
      reasons.push('Within budget band');
    } else if (price <= high * 1.15 && price >= low * 0.75) {
      score += 24;
      reasons.push('Within 15% stretch');
    } else if (price <= high * 1.3 && price >= low * 0.6) {
      score += 12;
      reasons.push('Near budget range');
    }
  } else {
    score += 18;
  }

  // 3. Location / Micro-Market fit (25 pts)
  const prefLocs = (reqDoc.preferredLocations || [])
    .map((l) => String(l).trim().toLowerCase())
    .filter(Boolean);
  const prefCity = String(reqDoc.preferredCity || '').trim().toLowerCase();
  const hayLocation = `${listing.community} ${listing.title} ${listing.city}`.toLowerCase();

  if (prefLocs.length > 0) {
    const exactLoc = prefLocs.find((loc) => hayLocation.includes(loc));
    if (exactLoc) {
      score += 25;
      reasons.push(`Micro-market match (${exactLoc})`);
    } else if (prefCity && listing.city.toLowerCase().includes(prefCity)) {
      score += 14;
      reasons.push(`Same city (${listing.city})`);
    }
  } else if (prefCity && listing.city.toLowerCase().includes(prefCity)) {
    score += 20;
    reasons.push(`City match (${listing.city})`);
  } else {
    score += 14;
  }

  // 4. Configuration / BHK & Property Type fit (25 pts)
  const reqBhk = parseBhkNumber(reqDoc.bhkConfig);
  const reqTypes = (reqDoc.propertyTypes || []).map((t) => String(t).toLowerCase());
  const listTypeLower = listing.propertyType.toLowerCase();
  const isCommercialReq =
    (reqDoc.bhkConfig || '').toLowerCase().includes('office') ||
    (reqDoc.bhkConfig || '').toLowerCase().includes('retail') ||
    reqTypes.some((t) => t.includes('office') || t.includes('retail') || t.includes('commercial'));
  const isPlotReq =
    (reqDoc.bhkConfig || '').toLowerCase().includes('plot') ||
    reqTypes.some((t) => t.includes('plot'));

  if (isCommercialReq && (listTypeLower.includes('office') || listTypeLower.includes('retail') || listTypeLower.includes('showroom'))) {
    score += 25;
    reasons.push('Commercial typology match');
  } else if (isPlotReq && (listTypeLower.includes('plot') || listTypeLower.includes('land'))) {
    score += 25;
    reasons.push('Plot / land match');
  } else if (reqBhk !== null && listing.bedrooms > 0) {
    if (listing.bedrooms === reqBhk) {
      score += 25;
      reasons.push(`Exact ${reqBhk} BHK`);
    } else if (Math.abs(listing.bedrooms - reqBhk) === 1) {
      score += 14;
      reasons.push(`${listing.bedrooms} BHK (±1 config)`);
    }
  } else if (reqTypes.some((t) => listTypeLower.includes(t) || t.includes(listTypeLower))) {
    score += 18;
    reasons.push(`${listing.propertyType} match`);
  } else {
    score += 10;
  }

  return { score: Math.min(100, score), reasons };
}

function parseIndianWhatsAppSnippet(snippet: string): {
  title: string;
  bedrooms: number;
  price: number;
  carpetAreaSqFt: number;
  listingType: 'Sale' | 'Rent' | 'Off-Plan';
  community: string;
} {
  const text = String(snippet || '').trim();
  const bhkMatch = text.match(/(\d+)\s*bhk/i);
  const bedrooms = bhkMatch ? Math.min(12, Number(bhkMatch[1])) : 2;

  const isRent = /\b(rent|lease|l&l|monthly|deposit)\b/i.test(text);
  const listingType: 'Sale' | 'Rent' | 'Off-Plan' = isRent ? 'Rent' : 'Sale';

  let price = 0;
  const crMatch = text.match(/(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)\s*(?:cr|crore)/i);
  const lacMatch = text.match(/(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)\s*(?:l|lac|lakh)/i);
  const kMatch = text.match(/(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)\s*k\b/i);
  if (crMatch) price = Math.round(Number(crMatch[1]) * 10000000);
  else if (lacMatch) price = Math.round(Number(lacMatch[1]) * 100000);
  else if (kMatch) price = Math.round(Number(kMatch[1]) * 1000);

  const areaMatch = text.match(/(\d{3,5})\s*(?:sq\.?\s*ft|sqft|sft|carpet)/i);
  const carpetAreaSqFt = areaMatch ? Number(areaMatch[1]) : 0;

  const locMatch = text.match(/\b(?:in|at|near)\s+([A-Za-z][A-Za-z\s]{2,28})/i);
  const community = locMatch ? locMatch[1].trim().split(/[,\n.]/)[0].trim() : '';

  const firstLine = text.split('\n').map((s) => s.trim()).find(Boolean) || '';
  const title =
    firstLine.slice(0, 96) ||
    `${bedrooms} BHK ${isRent ? 'Rental' : 'Resale'}${community ? ` in ${community}` : ''}`;

  return { title, bedrooms, price, carpetAreaSqFt, listingType, community };
}

router.get('/matchmaker', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { urgency, minScore = '45' } = req.query as Record<string, string | undefined>;
    const scoreFloor = clampNumber(minScore, 20, 95, 45);

    const reqFilter: Record<string, unknown> = {
      tenantId,
      vertical: CP_VERTICAL,
      status: { $in: ['Active', 'Matched', 'Visited'] },
    };
    if (urgency && urgency !== 'all') reqFilter.urgency = urgency;

    const [requirements, properties, units, projects] = await Promise.all([
      RealEstateBuyerRequirement.find(reqFilter).sort({ urgency: 1, createdAt: -1 }).limit(120).lean(),
      RealEstateProperty.find({
        tenantId,
        vertical: CP_VERTICAL,
        status: { $in: ['Active', 'Under Offer'] },
      })
        .limit(300)
        .lean(),
      RealEstateUnit.find({
        tenantId,
        vertical: CP_VERTICAL,
        status: { $in: ['Available', 'Blocked'] },
      })
        .limit(300)
        .lean(),
      RealEstateProject.find({ tenantId, vertical: CP_VERTICAL })
        .select('_id name city location projectCode')
        .lean(),
    ]);

    const projectByKey = new Map<string, { name?: string; city?: string; location?: string }>();
    for (const p of projects) {
      const row = p as unknown as { _id: unknown; name?: string; city?: string; location?: string; projectCode?: string };
      projectByKey.set(String(row._id), row);
      if (row.projectCode) projectByKey.set(row.projectCode, row);
      if (row.name) projectByKey.set(row.name, row);
    }

    const pool: MatchableListing[] = [];

    for (const p of properties) {
      const row = p as unknown as {
        _id: unknown;
        propertyCode?: string;
        title?: string;
        city?: string;
        community?: string;
        propertyType?: string;
        listingType?: 'Sale' | 'Rent' | 'Off-Plan';
        inventoryCategory?: string;
        bedrooms?: number;
        carpetAreaSqFt?: number;
        builtUpAreaSqFt?: number;
        price?: number;
        vastu?: { complianceScore?: number };
        coBrokingDetails?: { isSharedOnNetwork?: boolean; splitTerms?: string };
      };
      pool.push({
        kind: 'property',
        id: String(row._id),
        code: row.propertyCode || String(row._id).slice(-6).toUpperCase(),
        title: row.title || 'Property Listing',
        city: row.city || 'Mumbai',
        community: row.community || '',
        propertyType: row.propertyType || 'Apartment',
        listingType: row.listingType || 'Sale',
        inventoryCategory: row.inventoryCategory || 'Resale Direct',
        bedrooms: Number(row.bedrooms || 0),
        areaSqFt: Number(row.carpetAreaSqFt || row.builtUpAreaSqFt || 0),
        price: Number(row.price || 0),
        vastuScore: row.vastu?.complianceScore,
        isCoBroking: Boolean(row.coBrokingDetails?.isSharedOnNetwork),
        splitTerms: row.coBrokingDetails?.splitTerms,
      });
    }

    for (const u of units) {
      const row = u as unknown as {
        _id: unknown;
        unitNumber?: string;
        projectId?: string;
        projectName?: string;
        towerName?: string;
        configuration?: string;
        unitType?: string;
        carpetAreaSqFt?: number;
        superBuiltUpAreaSqFt?: number;
        basePrice?: number;
        totalPrice?: number;
        vastu?: { complianceScore?: number };
      };
      const proj =
        (row.projectId ? projectByKey.get(row.projectId) : undefined) ||
        (row.projectName ? projectByKey.get(row.projectName) : undefined);
      const bhk = parseBhkNumber(row.configuration || row.unitType) || 2;
      pool.push({
        kind: 'unit',
        id: String(row._id),
        code: row.unitNumber || String(row._id).slice(-5).toUpperCase(),
        title: `${row.projectName || proj?.name || 'Mandate Project'} · Unit ${row.unitNumber || ''}`.trim(),
        city: proj?.city || 'Mumbai',
        community: proj?.location || row.towerName || '',
        propertyType: row.unitType || 'Apartment',
        listingType: 'Sale',
        inventoryCategory: 'Primary Developer',
        bedrooms: bhk,
        areaSqFt: Number(row.carpetAreaSqFt || row.superBuiltUpAreaSqFt || 0),
        price: Number(row.totalPrice || row.basePrice || 0),
        vastuScore: row.vastu?.complianceScore,
      });
    }

    const results = requirements.map((reqDoc) => {
      const r = reqDoc as unknown as {
        _id: unknown;
        leadId: string;
        contactName: string;
        contactPhone: string;
        title: string;
        intent: string;
        bhkConfig?: string;
        propertyTypes?: string[];
        budgetMin: number;
        budgetMax: number;
        preferredLocations: string[];
        preferredCity?: string;
        urgency: string;
        status: string;
        assignedAgentName?: string;
      };

      const matches = pool
        .map((listing) => {
          const { score, reasons } = scoreListingAgainstRequirement(r, listing);
          return { ...listing, score, reasons };
        })
        .filter((m) => m.score >= scoreFloor)
        .sort((a, b) => b.score - a.score)
        .slice(0, 8);

      return {
        requirement: r,
        matchCount: matches.length,
        topScore: matches[0]?.score || 0,
        matches,
      };
    });

    res.json({
      success: true,
      totalPoolCount: pool.length,
      results,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to compute inventory matches';
    res.status(500).json({ success: false, error: message });
  }
});

router.get('/cobroking/pool', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const [properties, mandates] = await Promise.all([
      RealEstateProperty.find({ tenantId, vertical: CP_VERTICAL })
        .sort({ 'coBrokingDetails.isSharedOnNetwork': -1, updatedAt: -1 })
        .limit(200)
        .lean(),
      RealEstateMandate.find({ tenantId, vertical: CP_VERTICAL })
        .sort({ validTo: 1 })
        .limit(100)
        .lean(),
    ]);

    const mandateLaunches = mandates.map((m) => {
      const row = m as unknown as {
        _id: unknown;
        mandateCode: string;
        projectId: string;
        projectName: string;
        developerName: string;
        mandateType: string;
        status: string;
        commissionSlabPct: number;
        volumeAcceleratorPct?: number;
        subBrokerDefaultSplitPct?: number;
        leadProtectionDays: number;
        targetUnits: number;
        unitsSoldCount: number;
        validTo: Date;
      };
      const daysToExpiry = Math.ceil(
        (new Date(row.validTo).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
      );
      const progressPct =
        row.targetUnits > 0
          ? Math.min(100, Math.round((Number(row.unitsSoldCount || 0) / row.targetUnits) * 100))
          : 0;
      return {
        ...row,
        daysToExpiry,
        progressPct,
      };
    });

    res.json({
      success: true,
      properties,
      mandateLaunches,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load co-broking pool';
    res.status(500).json({ success: false, error: message });
  }
});

router.patch('/properties/:id/cobroking', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'Property ID')) return;

    const clean = sanitizeInput(req.body || {}) as Record<string, unknown>;
    const isShared = Boolean(clean.isSharedOnNetwork);
    const updateDoc: Record<string, unknown> = {
      'coBrokingDetails.isSharedOnNetwork': isShared,
      'ownerDetails.isMaskedForCoBroking': clean.isMaskedForCoBroking !== false,
    };

    if (clean.splitTerms !== undefined) {
      updateDoc['coBrokingDetails.splitTerms'] = String(clean.splitTerms).trim().slice(0, 40) || '50/50';
    }
    if (clean.partnerBrokerName !== undefined) {
      updateDoc['coBrokingDetails.partnerBrokerName'] = String(clean.partnerBrokerName).trim().slice(0, 100);
    }
    if (clean.partnerReraId !== undefined) {
      updateDoc['coBrokingDetails.partnerReraId'] = String(clean.partnerReraId).trim().toUpperCase().slice(0, 60);
    }
    if (clean.listingLocked !== undefined) {
      updateDoc['coBrokingDetails.listingLocked'] = Boolean(clean.listingLocked);
    }

    const property = await RealEstateProperty.findOneAndUpdate(
      { _id: req.params.id, tenantId, vertical: CP_VERTICAL },
      { $set: updateDoc },
      { new: true }
    );
    if (!property) {
      return res.status(404).json({ success: false, error: 'Property not found.' });
    }

    res.json({ success: true, property });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update co-broking settings';
    res.status(400).json({ success: false, error: message });
  }
});

// ── Listing Import Review Queue ──────────────────────────────────────────────

router.get('/import-queue', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { status } = req.query as Record<string, string | undefined>;
    const filter: Record<string, unknown> = { tenantId, vertical: CP_VERTICAL };
    if (status && status !== 'all') filter.status = status;

    const items = await RealEstateListingImport.find(filter)
      .sort({ createdAt: -1 })
      .limit(150)
      .lean();

    res.json({ success: true, items });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch import queue';
    res.status(500).json({ success: false, error: message });
  }
});

router.post('/import-queue', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = sanitizeInput(req.body || {}) as Record<string, unknown>;
    const rawSnippet = String(clean.rawSnippet || '').trim().slice(0, 2000);
    const parsed = rawSnippet ? parseIndianWhatsAppSnippet(rawSnippet) : null;

    const title =
      String(clean.title || '').trim().slice(0, 140) || parsed?.title || '';
    if (!title) {
      return res.status(400).json({
        success: false,
        error: 'Provide a listing title or paste a WhatsApp / CSV snippet to parse.',
      });
    }

    const validSources: readonly ListingImportSource[] = [
      'WhatsApp Group',
      'CSV Upload',
      'Portal Export',
      'Partner Forward',
    ];
    const sourceChannel: ListingImportSource = validSources.includes(
      clean.sourceChannel as ListingImportSource
    )
      ? (clean.sourceChannel as ListingImportSource)
      : 'WhatsApp Group';

    const listingType =
      clean.listingType === 'Rent' || clean.listingType === 'Off-Plan' || clean.listingType === 'Sale'
        ? clean.listingType
        : parsed?.listingType || 'Sale';

    const item = await RealEstateListingImport.create({
      tenantId,
      vertical: CP_VERTICAL,
      sourceChannel,
      rawSnippet: rawSnippet || undefined,
      title,
      city: String(clean.city || 'Mumbai').trim().slice(0, 60),
      community: String(clean.community || parsed?.community || '').trim().slice(0, 100),
      propertyType: String(clean.propertyType || 'Apartment').trim().slice(0, 40),
      listingType,
      inventoryCategory:
        listingType === 'Rent'
          ? 'Rental'
          : clean.inventoryCategory === 'Co-Broking Network'
          ? 'Co-Broking Network'
          : clean.inventoryCategory === 'Primary Developer'
          ? 'Primary Developer'
          : 'Resale Direct',
      bedrooms: clampNumber(clean.bedrooms ?? parsed?.bedrooms, 0, 20, 2),
      carpetAreaSqFt: clampNumber(clean.carpetAreaSqFt ?? parsed?.carpetAreaSqFt, 0, 100000, 0),
      price: clampNumber(clean.price ?? parsed?.price, 0, 5000000000, 0),
      currency: 'INR',
      ownerMasked: clean.ownerMasked !== false,
      partnerBrokerName: clean.partnerBrokerName
        ? String(clean.partnerBrokerName).trim().slice(0, 100)
        : undefined,
      splitTerms: String(clean.splitTerms || '50/50').trim().slice(0, 40),
      status: 'Pending Review',
      notes: clean.notes ? String(clean.notes).trim().slice(0, 800) : undefined,
    });

    res.status(201).json({ success: true, item });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to stage listing';
    res.status(400).json({ success: false, error: message });
  }
});

router.patch('/import-queue/:id/publish', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'Import Queue ID')) return;

    const queued = await RealEstateListingImport.findOne({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL,
    });
    if (!queued) {
      return res.status(404).json({ success: false, error: 'Queued listing not found.' });
    }
    if (queued.status === 'Published' && queued.publishedPropertyId) {
      return res.json({ success: true, item: queued, alreadyPublished: true });
    }

    const code = `CP-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const carpet = Number(queued.carpetAreaSqFt || 0);
    const builtUp = carpet > 0 ? Math.round(carpet * 1.25) : 1200;
    const price = Number(queued.price || 0);

    const property = await RealEstateProperty.create({
      tenantId,
      vertical: CP_VERTICAL,
      category:
        queued.propertyType === 'Office' || queued.propertyType === 'Retail'
          ? 'Corporate'
          : 'Residential',
      title: queued.title,
      propertyCode: code,
      country: 'IN',
      city: queued.city || 'Mumbai',
      community: queued.community || queued.city || 'Central',
      address: `${queued.community || 'Prime Location'}, ${queued.city || 'Mumbai'}`,
      propertyType: queued.propertyType || 'Apartment',
      listingType: queued.listingType || 'Sale',
      inventoryCategory: queued.inventoryCategory || 'Resale Direct',
      bedrooms: Number(queued.bedrooms || 2),
      bathrooms: Math.max(1, Number(queued.bedrooms || 2)),
      builtUpAreaSqFt: builtUp,
      carpetAreaSqFt: carpet || undefined,
      price,
      currency: 'INR',
      pricePerSqFt: builtUp > 0 && price > 0 ? Math.round(price / builtUp) : 0,
      status: 'Active',
      images: [],
      furnishingStatus: 'Semi-Furnished',
      featured: false,
      ownerDetails: {
        isMaskedForCoBroking: queued.ownerMasked !== false,
      },
      coBrokingDetails: {
        isSharedOnNetwork: queued.inventoryCategory === 'Co-Broking Network',
        partnerBrokerName: queued.partnerBrokerName,
        splitTerms: queued.splitTerms || '50/50',
      },
    });

    queued.status = 'Published';
    queued.publishedPropertyId = property._id.toString();
    queued.reviewedBy = getActorName(req);
    queued.reviewedAt = new Date();
    await queued.save();

    res.json({ success: true, item: queued, property });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to publish listing';
    res.status(400).json({ success: false, error: message });
  }
});

router.patch('/import-queue/:id/reject', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'Import Queue ID')) return;

    const item = await RealEstateListingImport.findOneAndUpdate(
      { _id: req.params.id, tenantId, vertical: CP_VERTICAL },
      {
        $set: {
          status: 'Rejected',
          reviewedBy: getActorName(req),
          reviewedAt: new Date(),
        },
      },
      { new: true }
    );
    if (!item) return res.status(404).json({ success: false, error: 'Queued listing not found.' });
    res.json({ success: true, item });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to reject listing';
    res.status(400).json({ success: false, error: message });
  }
});

router.delete('/import-queue/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'Import Queue ID')) return;

    const deleted = await RealEstateListingImport.findOneAndDelete({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL,
    });
    if (!deleted) return res.status(404).json({ success: false, error: 'Queued listing not found.' });
    res.json({ success: true, deletedId: req.params.id });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete queued listing';
    res.status(500).json({ success: false, error: message });
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// Phase A3: Growth & Portals — Real Attribution, Campaigns & Discovery Requests
// ═════════════════════════════════════════════════════════════════════════════

const VALID_PORTAL_TARGETS: readonly PortalIntegrationTarget[] = [
  '99acres',
  'MagicBricks',
  'Housing.com',
  'NoBroker',
  'Meta Lead Ads',
  'Google Ads',
];

const VALID_INDIA_CAMPAIGN_CHANNELS = [
  'Meta Ads (Instagram / FB)',
  'Google Search & YouTube',
  '99acres & MagicBricks',
  'CP Roadshow & Events',
  'Print & Hoarding',
] as const;

router.get('/growth/attribution', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const [leads, visits, deals] = await Promise.all([
      RealEstateLead.find({ tenantId, vertical: CP_VERTICAL, recordType: { $ne: 'database' } })
        .select('_id phone source stage createdAt')
        .lean(),
      RealEstateSiteVisit.find({ tenantId, vertical: CP_VERTICAL })
        .select('leadId clientPhone status')
        .lean(),
      RealEstateDeal.find({ tenantId, vertical: CP_VERTICAL })
        .select('leadId clientPhone stage dealValue')
        .lean(),
    ]);

    const leadSourceById = new Map<string, string>();
    const leadSourceByPhone = new Map<string, string>();

    const sourceMap = new Map<
      string,
      {
        source: string;
        leads: number;
        visits: number;
        deals: number;
        closedDeals: number;
        dealValue: number;
      }
    >();

    const ensureSource = (raw: unknown) => {
      const label = String(raw || 'Direct / Walk-in').trim() || 'Direct / Walk-in';
      if (!sourceMap.has(label)) {
        sourceMap.set(label, {
          source: label,
          leads: 0,
          visits: 0,
          deals: 0,
          closedDeals: 0,
          dealValue: 0,
        });
      }
      return sourceMap.get(label)!;
    };

    for (const l of leads) {
      const row = l as unknown as { _id: unknown; phone?: string; source?: string };
      const bucket = ensureSource(row.source);
      bucket.leads += 1;
      leadSourceById.set(String(row._id), bucket.source);
      const norm = normalizePhoneLast10(row.phone);
      if (norm.length >= 7) leadSourceByPhone.set(norm, bucket.source);
    }

    for (const v of visits) {
      const row = v as unknown as { leadId?: string; clientPhone?: string; status?: string };
      if (row.status === 'Cancelled') continue;
      const norm = normalizePhoneLast10(row.clientPhone);
      const src =
        (row.leadId ? leadSourceById.get(String(row.leadId)) : undefined) ||
        (norm ? leadSourceByPhone.get(norm) : undefined) ||
        'Direct / Walk-in';
      ensureSource(src).visits += 1;
    }

    let totalDealValue = 0;
    let totalClosedDeals = 0;

    for (const d of deals) {
      const row = d as unknown as {
        leadId?: string;
        clientPhone?: string;
        stage?: string;
        dealValue?: number;
      };
      if (row.stage === 'Closed Lost' || row.stage === 'Dropped') continue;
      const norm = normalizePhoneLast10(row.clientPhone);
      const src =
        (row.leadId ? leadSourceById.get(String(row.leadId)) : undefined) ||
        (norm ? leadSourceByPhone.get(norm) : undefined) ||
        'Direct / Walk-in';
      const bucket = ensureSource(src);
      bucket.deals += 1;
      const val = Number(row.dealValue || 0);
      bucket.dealValue += val;
      totalDealValue += val;
      if (row.stage === 'Closed Won' || row.stage === 'Closed' || row.stage === 'Registered') {
        bucket.closedDeals += 1;
        totalClosedDeals += 1;
      }
    }

    const breakdown = Array.from(sourceMap.values())
      .map((row) => ({
        ...row,
        visitRatePct: row.leads > 0 ? Math.min(100, Math.round((row.visits / row.leads) * 100)) : 0,
        dealRatePct: row.leads > 0 ? Math.min(100, Math.round((row.deals / row.leads) * 100)) : 0,
      }))
      .sort((a, b) => b.deals - a.deals || b.visits - a.visits || b.leads - a.leads);

    const totalLeads = leads.length;
    const totalVisits = breakdown.reduce((sum, r) => sum + r.visits, 0);
    const totalDeals = breakdown.reduce((sum, r) => sum + r.deals, 0);

    res.json({
      success: true,
      summary: {
        totalLeads,
        totalVisits,
        totalDeals,
        totalClosedDeals,
        totalDealValue,
        visitConversionPct: totalLeads > 0 ? Math.min(100, Math.round((totalVisits / totalLeads) * 100)) : 0,
        dealConversionPct: totalLeads > 0 ? Math.min(100, Math.round((totalDeals / totalLeads) * 100)) : 0,
        topChannel: breakdown[0]?.source || 'No leads yet',
      },
      breakdown,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to compute attribution';
    res.status(500).json({ success: false, error: message });
  }
});

router.get('/growth/campaigns', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const campaigns = await RealEstateCampaign.find({
      tenantId,
      country: { $ne: 'AE' },
      channel: { $ne: 'PropertyFinder & Bayut' },
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({ success: true, campaigns });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch campaigns';
    res.status(500).json({ success: false, error: message });
  }
});

router.post('/growth/campaigns', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = sanitizeInput(req.body || {}) as Record<string, unknown>;
    const name = String(clean.name || '').trim().slice(0, 120);
    const linkedProject = String(clean.linkedProject || '').trim().slice(0, 120);
    if (!name || !linkedProject) {
      return res.status(400).json({
        success: false,
        error: 'Campaign name and linked project are required.',
      });
    }

    const channel = VALID_INDIA_CAMPAIGN_CHANNELS.includes(
      clean.channel as (typeof VALID_INDIA_CAMPAIGN_CHANNELS)[number]
    )
      ? clean.channel
      : 'Meta Ads (Instagram / FB)';

    const campaign = await RealEstateCampaign.create({
      tenantId,
      name,
      channel,
      linkedProject,
      country: 'IN',
      currency: 'INR',
      budget: clampNumber(clean.budget, 0, 500000000, 0),
      spent: clampNumber(clean.spent, 0, 500000000, 0),
      leadsCount: clampNumber(clean.leadsCount, 0, 1000000, 0),
      siteVisitsCount: clampNumber(clean.siteVisitsCount, 0, 1000000, 0),
      bookingsCount: clampNumber(clean.bookingsCount, 0, 1000000, 0),
      status:
        clean.status === 'Draft' || clean.status === 'Paused' || clean.status === 'Completed'
          ? clean.status
          : 'Active',
      reraDisclaimerText: clean.reraDisclaimerText
        ? String(clean.reraDisclaimerText).trim().slice(0, 300)
        : undefined,
      utmSource: clean.utmSource ? String(clean.utmSource).trim().slice(0, 80) : undefined,
    });

    res.status(201).json({ success: true, campaign });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create campaign';
    res.status(400).json({ success: false, error: message });
  }
});

router.put('/growth/campaigns/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'Campaign ID')) return;

    const clean = sanitizeInput(req.body || {}) as Record<string, unknown>;
    const updateDoc: Record<string, unknown> = {};
    if (clean.name !== undefined) updateDoc.name = String(clean.name).trim().slice(0, 120);
    if (clean.linkedProject !== undefined) {
      updateDoc.linkedProject = String(clean.linkedProject).trim().slice(0, 120);
    }
    if (
      VALID_INDIA_CAMPAIGN_CHANNELS.includes(
        clean.channel as (typeof VALID_INDIA_CAMPAIGN_CHANNELS)[number]
      )
    ) {
      updateDoc.channel = clean.channel;
    }
    if (clean.budget !== undefined) updateDoc.budget = clampNumber(clean.budget, 0, 500000000, 0);
    if (clean.spent !== undefined) updateDoc.spent = clampNumber(clean.spent, 0, 500000000, 0);
    if (clean.leadsCount !== undefined) {
      updateDoc.leadsCount = clampNumber(clean.leadsCount, 0, 1000000, 0);
    }
    if (clean.siteVisitsCount !== undefined) {
      updateDoc.siteVisitsCount = clampNumber(clean.siteVisitsCount, 0, 1000000, 0);
    }
    if (clean.bookingsCount !== undefined) {
      updateDoc.bookingsCount = clampNumber(clean.bookingsCount, 0, 1000000, 0);
    }
    if (
      clean.status === 'Draft' ||
      clean.status === 'Active' ||
      clean.status === 'Paused' ||
      clean.status === 'Completed'
    ) {
      updateDoc.status = clean.status;
    }
    if (clean.utmSource !== undefined) {
      updateDoc.utmSource = String(clean.utmSource).trim().slice(0, 80);
    }

    const campaign = await RealEstateCampaign.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: updateDoc },
      { new: true, runValidators: true }
    );
    if (!campaign) return res.status(404).json({ success: false, error: 'Campaign not found.' });
    res.json({ success: true, campaign });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update campaign';
    res.status(400).json({ success: false, error: message });
  }
});

router.delete('/growth/campaigns/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'Campaign ID')) return;

    const deleted = await RealEstateCampaign.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) return res.status(404).json({ success: false, error: 'Campaign not found.' });
    res.json({ success: true, deletedId: req.params.id });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete campaign';
    res.status(500).json({ success: false, error: message });
  }
});

router.get('/growth/portal-requests', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const requests = await RealEstatePortalRequest.find({ tenantId, vertical: CP_VERTICAL })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ success: true, requests });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load portal requests';
    res.status(500).json({ success: false, error: message });
  }
});

router.post('/growth/portal-requests', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = sanitizeInput(req.body || {}) as Record<string, unknown>;
    const portalName = clean.portalName as PortalIntegrationTarget;
    if (!VALID_PORTAL_TARGETS.includes(portalName)) {
      return res.status(400).json({ success: false, error: 'Select a valid portal partner.' });
    }
    const contactPerson = String(clean.contactPerson || '').trim().slice(0, 100);
    const digits10 = normalizePhoneLast10(clean.contactPhone);
    if (!contactPerson || digits10.length !== 10) {
      return res.status(400).json({
        success: false,
        error: 'Contact person and a valid 10-digit Indian mobile number (+91) are required.',
      });
    }

    const requestDoc = await RealEstatePortalRequest.create({
      tenantId,
      vertical: CP_VERTICAL,
      portalName,
      city: String(clean.city || 'Mumbai').trim().slice(0, 60),
      monthlyLeadVolume: String(clean.monthlyLeadVolume || '100-500 / month').trim().slice(0, 60),
      contactPerson,
      contactPhone: formatIndianPhone(digits10),
      accountEmail: clean.accountEmail ? String(clean.accountEmail).trim().slice(0, 120) : undefined,
      notes: clean.notes ? String(clean.notes).trim().slice(0, 800) : undefined,
      status: 'Requested',
      requestedBy: getActorName(req),
    });

    res.status(201).json({ success: true, request: requestDoc });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to submit portal request';
    res.status(400).json({ success: false, error: message });
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// Phase A4: Role-Aware Dashboard Cockpit & Deterministic Pipo AI Triage Queue
// ═════════════════════════════════════════════════════════════════════════════

async function buildCockpitSnapshot(
  tenantId: string,
  perspective: 'my_day' | 'manager' | 'principal',
  staffName?: string
) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const cutoff24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const staffFilter =
    perspective === 'my_day' && staffName && staffName.trim()
      ? new RegExp(`^${escapeRegex(staffName.trim())}$`, 'i')
      : null;

  const leadBaseFilter: Record<string, unknown> = {
    tenantId,
    vertical: CP_VERTICAL,
    recordType: { $ne: 'database' },
  };
  if (staffFilter) leadBaseFilter.assignedAgentName = staffFilter;

  const [leads, requirements, cpTags, visitsToday, deals, commissions, pendingImports] =
    await Promise.all([
      RealEstateLead.find(leadBaseFilter)
        .select('name phone stage rating assignedAgentName lastContactedAt createdAt')
        .limit(400)
        .lean(),
      RealEstateBuyerRequirement.find({
        tenantId,
        vertical: CP_VERTICAL,
        status: { $in: ['Active', 'Matched', 'Visited'] },
        ...(staffFilter ? { assignedAgentName: staffFilter } : {}),
      })
        .select('urgency status assignedAgentName')
        .lean(),
      RealEstateCpTag.find({
        tenantId,
        vertical: CP_VERTICAL,
        ...(staffFilter ? { assignedAgentName: staffFilter } : {}),
      })
        .select('status expiresAt hasConflict assignedAgentName developerName')
        .lean(),
      RealEstateSiteVisit.find({
        tenantId,
        vertical: CP_VERTICAL,
        scheduledAt: { $gte: startOfToday, $lte: endOfToday },
        status: { $ne: 'Cancelled' },
      })
        .select('clientName projectNameOrProperty agentName status scheduledAt')
        .lean(),
      RealEstateDeal.find({
        tenantId,
        vertical: CP_VERTICAL,
        stage: { $nin: ['Closed Lost', 'Dropped'] },
      })
        .select('stage dealValue assignedAgentName')
        .lean(),
      RealEstateCommission.find({ tenantId })
        .select('grossCommission netProfit')
        .limit(200)
        .lean(),
      RealEstateListingImport.countDocuments({
        tenantId,
        vertical: CP_VERTICAL,
        status: 'Pending Review',
      }),
    ]);

  let untouchedHotLeads = 0;
  const advisorMap = new Map<
    string,
    { advisorName: string; activeLeads: number; hotLeads: number; activeTags: number }
  >();
  const ensureAdvisor = (nameRaw?: string) => {
    const label = String(nameRaw || 'Unassigned').trim() || 'Unassigned';
    if (!advisorMap.has(label)) {
      advisorMap.set(label, { advisorName: label, activeLeads: 0, hotLeads: 0, activeTags: 0 });
    }
    return advisorMap.get(label)!;
  };

  for (const l of leads) {
    const row = l as unknown as {
      rating?: string;
      stage?: string;
      assignedAgentName?: string;
      lastContactedAt?: Date;
      createdAt?: Date;
    };
    const adv = ensureAdvisor(row.assignedAgentName);
    if (row.stage !== 'Lost' && row.stage !== 'Booked') {
      adv.activeLeads += 1;
    }
    if (row.rating === 'Hot' && row.stage !== 'Lost' && row.stage !== 'Booked') {
      adv.hotLeads += 1;
      const lastTouch = row.lastContactedAt || row.createdAt;
      if (!lastTouch || new Date(lastTouch) < cutoff24h) {
        untouchedHotLeads += 1;
      }
    }
  }

  let activeCpTags = 0;
  let expiringCpTags7d = 0;
  let openConflicts = 0;

  for (const t of cpTags) {
    const row = t as unknown as {
      status?: CpTagStatus;
      expiresAt?: Date;
      hasConflict?: boolean;
      assignedAgentName?: string;
    };
    const { effectiveStatus } = computeEffectiveTagState(row);
    if (effectiveStatus === 'Disputed') {
      openConflicts += 1;
    } else if (effectiveStatus === 'Expiring Soon') {
      expiringCpTags7d += 1;
      activeCpTags += 1;
      ensureAdvisor(row.assignedAgentName).activeTags += 1;
    } else if (effectiveStatus === 'Active') {
      activeCpTags += 1;
      ensureAdvisor(row.assignedAgentName).activeTags += 1;
    }
  }

  const hotRequirements = requirements.filter(
    (r) => (r as unknown as { urgency?: string }).urgency === 'Hot'
  ).length;

  let activeDealsCount = 0;
  let negotiationDealsCount = 0;
  let pipelineValueInr = 0;
  for (const d of deals) {
    const row = d as unknown as { stage?: string; dealValue?: number };
    const isClosed = row.stage === 'Closed Won' || row.stage === 'Closed';
    if (!isClosed) {
      activeDealsCount += 1;
      pipelineValueInr += Number(row.dealValue || 0);
      if (row.stage === 'Negotiation' || row.stage === 'Token Received' || row.stage === 'Proposal') {
        negotiationDealsCount += 1;
      }
    }
  }

  const expectedBrokerageInr = commissions.reduce(
    (sum, c) => sum + Number((c as unknown as { grossCommission?: number }).grossCommission || 0),
    0
  );

  const pulse = {
    todaysVisits: visitsToday.length,
    activeLeads: leads.length,
    untouchedHotLeads,
    activeRequirements: requirements.length,
    hotRequirements,
    activeCpTags,
    expiringCpTags7d,
    openConflicts,
    pendingImports,
    activeDealsCount,
    negotiationDealsCount,
    pipelineValueInr,
    expectedBrokerageInr,
  };

  const triageItems: Array<{
    id: string;
    severity: 'urgent' | 'attention' | 'opportunity';
    category: string;
    title: string;
    detail: string;
    metric: string;
    actionLabel: string;
    targetTab: string;
  }> = [];

  if (pulse.openConflicts > 0) {
    triageItems.push({
      id: 'triage-cp-conflicts',
      severity: 'urgent',
      category: 'CP Protection',
      title: `${pulse.openConflicts} brokerage conflict${pulse.openConflicts === 1 ? '' : 's'} need resolution`,
      detail: 'Disputed developer tags are flagged in Clients -> CP Tags Conflict Centre.',
      metric: `${pulse.openConflicts} disputed`,
      actionLabel: 'Resolve Conflicts',
      targetTab: 'leads',
    });
  }

  if (pulse.expiringCpTags7d > 0) {
    triageItems.push({
      id: 'triage-expiring-tags',
      severity: 'urgent',
      category: 'CP Protection',
      title: `${pulse.expiringCpTags7d} developer tag${pulse.expiringCpTags7d === 1 ? '' : 's'} expire within 7 days`,
      detail: 'Extend validity or log a site visit before builder lock-in expires.',
      metric: `${pulse.expiringCpTags7d} expiring`,
      actionLabel: 'Extend Tags',
      targetTab: 'leads',
    });
  }

  if (pulse.untouchedHotLeads > 0) {
    triageItems.push({
      id: 'triage-hot-leads',
      severity: 'urgent',
      category: 'Lead SLA',
      title: `${pulse.untouchedHotLeads} hot lead${pulse.untouchedHotLeads === 1 ? '' : 's'} untouched for 24h+`,
      detail: 'Launch Calling Queue or WhatsApp follow-up to prevent lead decay.',
      metric: `${pulse.untouchedHotLeads} hot`,
      actionLabel: 'Open Leads',
      targetTab: 'leads',
    });
  }

  if (pulse.todaysVisits > 0) {
    triageItems.push({
      id: 'triage-todays-visits',
      severity: 'attention',
      category: 'Field Ops',
      title: `${pulse.todaysVisits} site visit${pulse.todaysVisits === 1 ? '' : 's'} scheduled today`,
      detail: 'Verify gate OTP and log post-visit feedback right after the walkthrough.',
      metric: `${pulse.todaysVisits} today`,
      actionLabel: 'View Visits',
      targetTab: 'site_visits',
    });
  }

  if (pulse.pendingImports > 0) {
    triageItems.push({
      id: 'triage-import-queue',
      severity: 'attention',
      category: 'Inventory',
      title: `${pulse.pendingImports} staged listing${pulse.pendingImports === 1 ? '' : 's'} awaiting review`,
      detail: 'Approve and publish WhatsApp / CSV stock in Properties -> Import Queue.',
      metric: `${pulse.pendingImports} pending`,
      actionLabel: 'Review Queue',
      targetTab: 'properties',
    });
  }

  if (pulse.hotRequirements > 0) {
    triageItems.push({
      id: 'triage-hot-matchmaker',
      severity: 'opportunity',
      category: 'Matchmaker',
      title: `${pulse.hotRequirements} hot buyer brief${pulse.hotRequirements === 1 ? '' : 's'} ready to match`,
      detail: 'Open Inventory Matchmaker to share ranked WhatsApp shortlists.',
      metric: `${pulse.hotRequirements} briefs`,
      actionLabel: 'Open Matchmaker',
      targetTab: 'properties',
    });
  }

  if (pulse.negotiationDealsCount > 0) {
    triageItems.push({
      id: 'triage-negotiation-deals',
      severity: 'opportunity',
      category: 'Closing',
      title: `${pulse.negotiationDealsCount} deal${pulse.negotiationDealsCount === 1 ? '' : 's'} in negotiation or token`,
      detail: 'Track token confirmation, home loan status, and legal checklist.',
      metric: `${pulse.negotiationDealsCount} active`,
      actionLabel: 'Open Deals',
      targetTab: 'deals',
    });
  }

  const advisorPulse = Array.from(advisorMap.values())
    .filter((a) => a.activeLeads > 0 || a.activeTags > 0)
    .sort((a, b) => b.hotLeads - a.hotLeads || b.activeLeads - a.activeLeads)
    .slice(0, 6);

  return { pulse, triageItems, advisorPulse };
}

router.get('/cockpit', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const smallBrk = await isSmallSeedMode(tenantId, 'broker_os');
    if (!smallBrk) {
      await ensureBrokerModulesSeeded(tenantId);
    }

    const rawPerspective = String(req.query.perspective || 'principal');
    const perspective: 'my_day' | 'manager' | 'principal' =
      rawPerspective === 'my_day' || rawPerspective === 'manager' ? rawPerspective : 'principal';
    const staffName = typeof req.query.staffName === 'string' ? req.query.staffName : undefined;

    const snapshot = await buildCockpitSnapshot(tenantId, perspective, staffName);
    res.json({
      success: true,
      perspective,
      ...snapshot,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load cockpit pulse';
    res.status(500).json({ success: false, error: message });
  }
});

router.get('/cockpit/triage', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const rawPerspective = String(req.query.perspective || 'principal');
    const perspective: 'my_day' | 'manager' | 'principal' =
      rawPerspective === 'my_day' || rawPerspective === 'manager' ? rawPerspective : 'principal';
    const staffName = typeof req.query.staffName === 'string' ? req.query.staffName : undefined;

    const snapshot = await buildCockpitSnapshot(tenantId, perspective, staffName);
    res.json({
      success: true,
      items: snapshot.triageItems,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load Pipo AI triage';
    res.status(500).json({ success: false, error: message });
  }
});

export default router;
