import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import crypto from 'crypto';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs/promises';
import systemLogService from '../logging/systemLogService';
import { uploadDirectBufferToR2 } from '../media/r2StorageService';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import RealEstateProperty from '../../models/real_estate/RealEstateProperty';
import RealEstateProject from '../../models/real_estate/RealEstateProject';
import RealEstateUnit from '../../models/real_estate/RealEstateUnit';
import RealEstateDeal from '../../models/real_estate/RealEstateDeal';
import RealEstateSiteVisit from '../../models/real_estate/RealEstateSiteVisit';
import RealEstateCommission from '../../models/real_estate/RealEstateCommission';
import RealEstateLease from '../../models/real_estate/RealEstateLease';
import RealEstateSociety from '../../models/real_estate/RealEstateSociety';
import RealEstateDirectory, { IRealEstateDirectory } from '../../models/real_estate/RealEstateDirectory';
import {
  applyVisibilityPolicyToProject,
  applyVisibilityPolicyToProperty,
  applyVisibilityPolicyToUnit,
  collectVisibleSubtree,
  createDirectoryRouters,
  ensureDirectoriesSynced
} from './directoryRouter';

import { requireAuth, requireRole, requireTenantEntitlement } from '../auth/authMiddleware';
import { enforceTenantScope, rejectViewerMutations } from '../auth/enforceTenantScope';
import RealEstateMilestone from '../../models/real_estate/RealEstateMilestone';
import RealEstateSnag from '../../models/real_estate/RealEstateSnag';
import RealEstateChannelPartner from '../../models/real_estate/RealEstateChannelPartner';
import RealEstateDemand from '../../models/real_estate/RealEstateDemand';
import RealEstateCampaign from '../../models/real_estate/RealEstateCampaign';
import RealEstateMandate from '../../models/real_estate/RealEstateMandate';
import RealEstateSubBroker from '../../models/real_estate/RealEstateSubBroker';
import RealEstateManagedAsset from '../../models/real_estate/RealEstateManagedAsset';
import RealEstateSettings, {
  DEFAULT_LEGAL_DOCUMENT_TEMPLATES,
  DEFAULT_PARKING_TYPES,
  DEFAULT_TEN_POINT_CHECKLIST,
  DEFAULT_UNIT_TYPES,
  getOrCreateRealEstateSettings,
  INDIAN_STATE_TAX_PRESETS,
  IndianStateTaxPresetCode
} from '../../models/real_estate/RealEstateSettings';
import developerModulesRouter from './developerModulesRouter';
import developerClientsRouter from './developerClientsRouter';
import channelPartnerWorkspaceRouter from './channelPartnerWorkspaceRouter';
import brokerFrontOfficeRouter from './brokerFrontOfficeRouter';
import brokerOperationsRouter from './brokerOperationsRouter';
import { publicPortalRouter, authenticatedPortalRouter } from './portalIntegrationRouter';
import { createVastuRouter } from './vastuRouter';
import {
  allocateRoundRobinStaff,
  normalizeClientPhone,
  normalizeSegmentsList,
  softDeleteLinkedContactsForLeads,
  syncDeveloperLeadToCustomer,
  syncLeadFromDeal,
  syncLeadFromSiteVisit,
  syncUnlinkedContactsToDeveloperDatabase
} from './developerClientSyncService';
import User from '../auth/User';
import { ensureDeveloperModulesSeeded } from './developerDefaults';
import { isSmallSeedMode, normalizeDemoSize } from '../tenant/Tenant';
import { seedDeveloperDataset } from '../seed/developerSeed';
import { ensureBrokerModulesSeeded, seedBrokerDataset } from '../seed/brokerSeed';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import Tenant from '../tenant/Tenant';
import ScheduledMessage from '../queue/ScheduledMessage';
import {
  sendWhatsAppSmartMessage,
  resolveAppointmentConfirmationTemplate,
  buildCompletionWhatsAppCopy,
  BookingCompletionAction
} from '../messaging/smartInterceptor';
import { broadcastRealtimeEvent } from '../events/pusherService';
import {
  clampNumber,
  escapeRegex,
  pickFields,
  requireValidObjectId,
  resolvePublicDemoTenantId,
  resolveTenantId,
  sanitizeInput
} from './realEstateSecurity';

function resolveReVertical(req: Request): 'developer_os' | 'broker_os' | undefined {
  const raw = req.query.vertical ?? req.headers['x-active-vertical'];
  if (typeof raw !== 'string') return undefined;
  const val = raw.trim().toLowerCase();
  if (val === 'broker_os' || val === 'broker') return 'broker_os';
  if (val === 'developer_os' || val === 'developer' || val === 'real_estate') return 'developer_os';
  return undefined;
}

function buildVerticalMatch(vertical: 'developer_os' | 'broker_os') {
  return vertical === 'broker_os'
    ? { vertical: 'broker_os' }
    : { $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }] };
}

function normalizeRealEstatePhone(rawPhone: string): string {
  const trimmed = String(rawPhone || '').trim();
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (trimmed.startsWith('+')) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
}

async function dispatchRealEstateWhatsApp(params: {
  tenantId: string;
  clientName: string;
  clientPhone: string;
  text: string;
  templateName?: string;
  templateLanguage?: string;
  templateParams?: string[];
  sourceTag?: string;
}): Promise<{ dispatchedLive: boolean; cleanPhone: string; customerId?: string; messageId?: string; wamid?: string }> {
  const cleanPhone = normalizeRealEstatePhone(params.clientPhone);
  if (!cleanPhone || !mongoose.Types.ObjectId.isValid(params.tenantId)) {
    return { dispatchedLive: false, cleanPhone };
  }

  let customer = await Customer.findOne({ tenantId: params.tenantId, phone: cleanPhone });
  if (!customer) {
    customer = await Customer.create({
      tenantId: new mongoose.Types.ObjectId(params.tenantId),
      name: (params.clientName || 'Prospect').trim(),
      phone: cleanPhone,
      chatStatus: 'open',
      leadStage: 'site_visit_booked',
      tags: ['Real Estate', ...(params.sourceTag ? [params.sourceTag] : [])],
      lastInteraction: new Date(),
      slaBreached: false,
      optOut: false,
      customFields: new Map([['vertical', 'real_estate']])
    });
  }

  try {
    const smartRes = await sendWhatsAppSmartMessage({
      tenantId: params.tenantId,
      customerId: customer._id.toString(),
      customText: params.text,
      ...(params.templateName
        ? {
            templateName: params.templateName,
            templateLanguage: params.templateLanguage,
            templateParams: params.templateParams
          }
        : {}),
      senderRole: 'agent'
    });
    if (smartRes && smartRes.wamid) {
      return {
        dispatchedLive: true,
        cleanPhone,
        customerId: customer._id.toString(),
        messageId: smartRes.messageId,
        wamid: smartRes.wamid
      };
    }
  } catch (err: any) {
    console.warn('[RealEstateRouter] WhatsApp smart dispatch notice (falling back to CRM thread):', err.message);
  }

  try {
    const logged = await Message.create({
      tenantId: new mongoose.Types.ObjectId(params.tenantId),
      customerId: customer._id,
      senderType: 'agent',
      direction: 'outbound',
      messageType: 'text',
      status: 'sent',
      content: params.text,
      whatsappMessageId: `wamid.re_${Date.now()}`
    });
    customer.lastInteraction = new Date();
    customer.chatStatus = 'open';
    await customer.save();
    await broadcastRealtimeEvent(params.tenantId, 'message:new', {
      customerId: customer._id.toString(),
      message: logged
    }).catch(() => {});
    return {
      dispatchedLive: false,
      cleanPhone,
      customerId: customer._id.toString(),
      messageId: logged._id.toString()
    };
  } catch {
    return { dispatchedLive: false, cleanPhone, customerId: customer._id.toString() };
  }
}

const router = Router();
const { publicDirectoryRouter, authenticatedDirectoryRouter } = createDirectoryRouters((tId) =>
  ensureSeeded(tId)
);

// ── PUBLIC DYNAMIC MICRO-LISTING ROUTES (BEFORE ZERO-TRUST AUTH GUARD) ────────

router.get('/public/units/:unitIdOrSlug', async (req: Request, res: Response) => {
  try {
    const rawKey = typeof req.params.unitIdOrSlug === 'string' ? req.params.unitIdOrSlug.trim().slice(0, 120) : '';
    if (!rawKey) {
      return res.status(400).json({ success: false, error: 'Invalid unit identifier.' });
    }

    const demoTenantId = await resolvePublicDemoTenantId();
    await ensureSeeded(demoTenantId);

    const projectSlugParam =
      typeof req.query.project === 'string' ? req.query.project.trim().slice(0, 120) : '';
    const subIdParam =
      typeof req.query.sub === 'string' ? req.query.sub.trim().slice(0, 120) : '';

    let unit = null;
    if (mongoose.Types.ObjectId.isValid(rawKey)) {
      unit = await RealEstateUnit.findById(rawKey);
    }

    if (!unit && projectSlugParam && projectSlugParam !== 'project') {
      const matchedProjects = await RealEstateProject.find({
        $or: [{ slug: projectSlugParam }, { projectCode: projectSlugParam }]
      })
        .select('_id projectCode slug')
        .lean();
      const projMatchers: Record<string, any>[] = [
        { projectSlug: projectSlugParam },
        { projectId: projectSlugParam }
      ];
      for (const mp of matchedProjects) {
        if (mp.projectCode) projMatchers.push({ projectId: mp.projectCode });
        projMatchers.push({ projectId: String(mp._id) });
        if (mp.slug) projMatchers.push({ projectSlug: mp.slug });
      }
      unit = await RealEstateUnit.findOne({
        $and: [{ $or: projMatchers }, { $or: [{ slug: rawKey }, { unitNumber: rawKey }] }]
      });
    }

    if (!unit) {
      unit = await RealEstateUnit.findOne({
        $or: [{ slug: rawKey }, { unitNumber: rawKey }]
      });
    }

    if (!unit || unit.isPublicHidden) {
      return res.status(404).json({ success: false, error: 'Unit micro-listing not found or hidden.' });
    }

    const dirSlug = typeof req.query.dir === 'string' ? req.query.dir.trim().slice(0, 120) : '';
    let activeDirPolicy: any = null;
    let activeDirDoc: IRealEstateDirectory | null = null;
    let backDirectory: { name: string; shareSlug: string } | null = null;
    if (dirSlug) {
      const dir = await RealEstateDirectory.findOne({
        $or: [{ 'sharePolicy.shareSlug': dirSlug }, { slug: dirSlug }]
      }).lean<IRealEstateDirectory | null>();
      if (
        dir &&
        !dir.isPublicHidden &&
        dir.sharePolicy?.isEnabled &&
        !dir.sharePolicy?.revokedAt &&
        (!dir.sharePolicy?.expiresAt || new Date(dir.sharePolicy.expiresAt).getTime() >= Date.now())
      ) {
        activeDirPolicy = dir.sharePolicy;
        activeDirDoc = dir;
        backDirectory = {
          name: dir.sharePolicy.customTitle || dir.name,
          shareSlug: dir.sharePolicy.shareSlug
        };
      }
    }

    let project = await RealEstateProject.findOne({
      tenantId: unit.tenantId,
      $or: [{ projectCode: unit.projectId }, { name: unit.projectName }, { slug: unit.projectSlug }]
    });

    if (!project) {
      project = await RealEstateProject.findOne({ tenantId: unit.tenantId });
    }

    let similarQuery: Record<string, any> = {
      tenantId: unit.tenantId,
      projectId: unit.projectId,
      isPublicHidden: { $ne: true },
      _id: { $ne: unit._id }
    };

    if (activeDirDoc && String(activeDirDoc.tenantId) === String(unit.tenantId)) {
      const allScopeDirs = await RealEstateDirectory.find({
        tenantId: activeDirDoc.tenantId,
        scope: activeDirDoc.scope
      });
      const { dirById, visibleSubtreeSet } = collectVisibleSubtree(
        String(activeDirDoc._id),
        allScopeDirs
      );
      const scopedDir =
        subIdParam && visibleSubtreeSet.has(subIdParam) && dirById.get(subIdParam)
          ? dirById.get(subIdParam)!
          : activeDirDoc;

      if (scopedDir.kind === 'collection') {
        similarQuery = {
          tenantId: unit.tenantId,
          _id: { $in: scopedDir.linkedUnitIds || [], $ne: unit._id },
          isPublicHidden: { $ne: true }
        };
      } else {
        const { visibleSubtreeSet: activeBranchIds } = collectVisibleSubtree(
          String(scopedDir._id),
          allScopeDirs
        );
        const branchOr: Record<string, any>[] = [
          { folderId: { $in: Array.from(activeBranchIds) } }
        ];
        if (scopedDir.kind === 'project_root' && project) {
          branchOr.push({
            folderId: null,
            $or: [
              { projectId: project.projectCode },
              { projectId: String(project._id) },
              { projectName: project.name }
            ]
          });
        }
        similarQuery = {
          tenantId: unit.tenantId,
          isPublicHidden: { $ne: true },
          _id: { $ne: unit._id },
          $or: branchOr
        };
      }
    }

    const rawSimilarUnits = await RealEstateUnit.find(similarQuery).limit(20);

    const visibleCandidates = rawSimilarUnits
      .filter((su) => {
        if (activeDirPolicy?.hideSoldUnits && su.status === 'Sold') return false;
        if (activeDirPolicy?.hideHeldUnits && (su.status === 'Held' || su.status === 'Reserved' || su.status === 'Booked')) {
          return false;
        }
        return true;
      })
      .slice(0, 12)
      .map((su) => applyVisibilityPolicyToUnit(su, activeDirPolicy));

    const similarUnits = visibleCandidates.slice(0, 4);

    const redactedUnit: Record<string, any> = applyVisibilityPolicyToUnit(unit, activeDirPolicy);
    if (activeDirPolicy?.hideContactOwner && redactedUnit.salesContact) {
      redactedUnit.salesContact = { ...redactedUnit.salesContact, agentPhone: '' };
    }

    let taxContext: Record<string, any> | null = null;
    if (!activeDirPolicy?.hideCostSheet && !activeDirPolicy?.hideExactPrice) {
      const settings = await getOrCreateRealEstateSettings(String(unit.tenantId));
      taxContext = {
        activeStatePreset: project?.taxOverrides?.statePreset || settings.taxProfile.activeStatePreset,
        taxProfile: settings.taxProfile,
        presets: Object.values(INDIAN_STATE_TAX_PRESETS),
        projectOverrides: project?.taxOverrides || null
      };
    }

    res.json({
      success: true,
      unit: redactedUnit,
      project: applyVisibilityPolicyToProject(project, activeDirPolicy),
      similarUnits,
      comparisonUnits: visibleCandidates,
      taxContext,
      visibilityPolicy: activeDirPolicy,
      backDirectory
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/public/units/:unitIdOrSlug/inquire', async (req: Request, res: Response) => {
  try {
    const rawKey = typeof req.params.unitIdOrSlug === 'string' ? req.params.unitIdOrSlug.trim().slice(0, 120) : '';
    if (!rawKey) {
      return res.status(400).json({ success: false, error: 'Invalid unit identifier.' });
    }

    const body = pickFields<any>(req.body, [
      'name',
      'phone',
      'email',
      'type',
      'preferredDate',
      'preferredTime',
      'message',
      'agentPhone',
      'projectSlug'
    ]);

    const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 30) : '';
    if (!phone || phone.replace(/\D/g, '').length < 6) {
      return res.status(400).json({ success: false, error: 'Valid contact phone number is required.' });
    }
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 80) : 'Prospective Buyer';

    const projectSlugParam =
      typeof req.query.project === 'string'
        ? req.query.project.trim().slice(0, 120)
        : typeof body.projectSlug === 'string'
          ? body.projectSlug.trim().slice(0, 120)
          : '';

    let unit = null;
    if (mongoose.Types.ObjectId.isValid(rawKey)) {
      unit = await RealEstateUnit.findById(rawKey);
    }
    if (!unit && projectSlugParam && projectSlugParam !== 'project') {
      unit = await RealEstateUnit.findOne({
        $and: [
          { $or: [{ projectSlug: projectSlugParam }, { projectId: projectSlugParam }] },
          { $or: [{ slug: rawKey }, { unitNumber: rawKey }] }
        ]
      });
    }
    if (!unit) {
      unit = await RealEstateUnit.findOne({
        $or: [{ slug: rawKey }, { unitNumber: rawKey }]
      });
    }
    if (unit && (unit as any).isPublicHidden === true) {
      return res.status(404).json({ success: false, error: 'Listing is not publicly available.' });
    }
    if (!unit && (mongoose.Types.ObjectId.isValid(rawKey) || process.env.NODE_ENV === 'production')) {
      return res.status(404).json({ success: false, error: 'Listing not found.' });
    }

    const tenantId = unit?.tenantId || (await resolvePublicDemoTenantId());

    let lead = await RealEstateLead.findOne({ tenantId, phone });
    if (!lead) {
      lead = new RealEstateLead({
        tenantId,
        name,
        phone,
        email: typeof body.email === 'string' ? body.email.trim().slice(0, 120) : '',
        country: unit?.currency === 'AED' ? 'AE' : 'IN',
        source: 'Dynamic Micro-Listing',
        stage: body.type === 'site_visit' ? 'Site Visit Scheduled' : 'New',
        score: 88,
        budgetMin: unit ? Math.round(unit.totalAgreementValue * 0.9) : 5000000,
        budgetMax: unit ? Math.round(unit.totalAgreementValue * 1.1) : 7000000,
        currency: unit?.currency || 'INR',
        preferredType: unit?.unitType || 'Apartment',
        preferredLocations: [unit?.projectName || 'Prime Location'],
        interestedProject: unit?.projectName || undefined,
        assignedAgent: 'STF-RE-001',
        assignedAgentName: unit?.salesContact?.agentName || 'Advisory Desk',
        slaStatus: 'healthy',
        pipoInsight: `Direct visitor explored Unit ${unit?.unitNumber || ''} at ${unit?.projectName || ''}. High intent engagement.`,
        notes: `Inquiry via public micro-listing for Unit ${unit?.unitNumber || ''}. ${String(body.message || '').slice(0, 500)}`
      });
      await lead.save();
    }

    let siteVisitId: string | undefined;
    if (body.type === 'site_visit') {
      const parsedDate = body.preferredDate ? new Date(String(body.preferredDate)) : null;
      const scheduledAt = parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate
        : new Date(Date.now() + 86400000);

      const siteVisit = new RealEstateSiteVisit({
        tenantId,
        clientName: lead.name,
        clientPhone: lead.phone,
        agentName: unit?.salesContact?.agentName || 'Advisory Desk',
        projectNameOrProperty: `${unit?.projectName || 'Project'} · Unit ${unit?.unitNumber || ''}`,
        scheduledAt,
        status: 'Scheduled',
        nextStep: 'Send Cost Sheet'
      });
      await siteVisit.save();
      siteVisitId = siteVisit._id.toString();
    }

    const rawAgentPhone = body.agentPhone || unit?.salesContact?.agentPhone || '';
    const targetAgentPhone = String(rawAgentPhone).replace(/\D/g, '');
    const waText = encodeURIComponent(
      `Hello ${unit?.salesContact?.agentName || 'Team'}, I am viewing Unit ${unit?.unitNumber || ''} at ${unit?.projectName || ''}. My name is ${name}. I would like to ${body.type === 'site_visit' ? `schedule a viewing on ${body.preferredDate || 'this weekend'}` : 'discuss pricing and availability'}.`
    );
    const waDeepLink = targetAgentPhone ? `https://wa.me/${targetAgentPhone}?text=${waText}` : '';

    res.json({
      success: true,
      message: 'Inquiry received successfully.',
      leadId: lead._id,
      siteVisitId,
      whatsappUrl: waDeepLink
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── PUBLIC PROPERTY MICRO-LISTING ROUTES (BROKER OS SHAREABLE /p/property/:code) ──
router.get('/public/properties/:idOrCode', async (req: Request, res: Response) => {
  try {
    const rawKey = typeof req.params.idOrCode === 'string' ? req.params.idOrCode.trim().slice(0, 120) : '';
    if (!rawKey) {
      return res.status(400).json({ success: false, error: 'Invalid property identifier.' });
    }

    const demoTenantId = await resolvePublicDemoTenantId();
    await ensureSeeded(demoTenantId);

    let prop: any = null;
    if (mongoose.Types.ObjectId.isValid(rawKey)) {
      prop = await RealEstateProperty.findById(rawKey).lean();
    }
    if (!prop) {
      const safe = escapeRegex(rawKey);
      prop = await RealEstateProperty.findOne({
        propertyCode: { $regex: `^${safe}$`, $options: 'i' }
      }).lean();
    }
    if (!prop || prop.isPublicHidden) {
      return res.status(404).json({ success: false, error: 'Market listing micro-site not found or hidden.' });
    }

    const dirSlug = typeof req.query.dir === 'string' ? req.query.dir.trim().slice(0, 120) : '';
    const subIdParam = typeof req.query.sub === 'string' ? req.query.sub.trim().slice(0, 120) : '';
    let activeDirPolicy: any = null;
    let activeDirDoc: IRealEstateDirectory | null = null;
    let backDirectory: { name: string; shareSlug: string } | null = null;
    if (dirSlug) {
      const dir = await RealEstateDirectory.findOne({
        $or: [{ 'sharePolicy.shareSlug': dirSlug }, { slug: dirSlug }]
      }).lean<IRealEstateDirectory | null>();
      if (
        dir &&
        !dir.isPublicHidden &&
        dir.sharePolicy?.isEnabled &&
        !dir.sharePolicy?.revokedAt &&
        (!dir.sharePolicy?.expiresAt || new Date(dir.sharePolicy.expiresAt).getTime() >= Date.now())
      ) {
        activeDirPolicy = dir.sharePolicy;
        activeDirDoc = dir;
        backDirectory = {
          name: dir.sharePolicy.customTitle || dir.name,
          shareSlug: dir.sharePolicy.shareSlug
        };
      }
    }

    const toAdaptedPropertyUnit = (rawDoc: Record<string, any>) => {
      const rp = applyVisibilityPolicyToProperty(rawDoc, activeDirPolicy);
      const sqFt = rp.carpetAreaSqFt || rp.builtUpAreaSqFt || 1200;
      const pSqFt = rp.priceMasked ? 0 : rp.pricePerSqFt || Math.round((rp.price || 0) / Math.max(1, sqFt));
      const cat = rp.category || 'Residential';
      const unitTypeLabel =
        cat === 'Residential' && rp.bedrooms > 0
          ? `${rp.bedrooms}BHK ${rp.propertyType || 'Apartment'}`
          : rp.propertyType || (cat === 'Agricultural' ? 'Agricultural Land' : 'Commercial Space');
      return {
        _id: String(rp._id),
        tenantId: String(rp.tenantId),
        projectId: rp.propertyCode,
        projectName: rp.community ? `${rp.community}, ${rp.city}` : rp.city || 'Advisory Portfolio',
        projectSlug: 'property',
        unitNumber: rp.title || rp.propertyCode,
        slug: rp.propertyCode,
        category: cat,
        tower: rp.inventoryCategory || 'Brokerage Mandate',
        floor: 1,
        unitType: unitTypeLabel,
        carpetAreaSqFt: sqFt,
        superBuiltUpSqFt: rp.builtUpAreaSqFt || sqFt,
        balconyAreaSqFt: 0,
        areaUnit: rp.areaUnit || 'Sq.Ft',
        landAreaValue: rp.landAreaValue,
        surveyNumber: rp.surveyNumber,
        naStatus: rp.naStatus,
        camPerSqFt: rp.camPerSqFt,
        parkingType: rp.parkingType,
        parkingSlotsCount: rp.parkingSlotsCount,
        circleRatePerSqFt: rp.circleRatePerSqFt,
        isOcReceived: Boolean(rp.isOcReceived),
        orientation: rp.vastu?.entranceFacing || 'Balanced Orientation',
        facing: 'East',
        scenicViews: [rp.community, rp.furnishingStatus].filter(Boolean),
        baseRatePerSqFt: pSqFt,
        floorRisePerSqFt: 0,
        plcCharge: 0,
        carParkingCost: 0,
        totalAgreementValue: rp.priceMasked ? 0 : rp.price || 0,
        priceMasked: Boolean(rp.priceMasked),
        currency: rp.currency || 'INR',
        status: rp.status === 'Sold' ? 'Sold' : rp.status === 'Under Offer' ? 'Reserved' : 'Available',
        vastu:
          rp.vastu &&
          rp.vastu.showOnPublic !== false &&
          typeof rp.vastu.complianceScore === 'number'
            ? rp.vastu
            : undefined,
        comparativeInsights: rp.comparativeInsights || undefined,
        assets: {
          heroImage:
            (Array.isArray(rp.images) && rp.images[0]) ||
            'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1400&q=80',
          galleryImages: Array.isArray(rp.images) ? rp.images : [],
          floorPlanUrl: rp.floorPlanUrl || undefined,
          virtualTourUrl: rp.virtualTour360Url || undefined,
          interiorRenders: [],
          architecturalSpecs: Array.isArray(rp.architecturalSpecs) ? rp.architecturalSpecs : []
        },
        salesContact: {
          agentName: activeDirPolicy?.hideContactOwner
            ? 'Authorized Advisory Desk'
            : rp.assignedAgentName || 'Advisory Desk',
          agentPhone: activeDirPolicy?.hideContactOwner ? '' : rp.assignedAgentPhone || '',
          agentTitle: 'Principal Advisory Consultant'
        },
        createdAt: rp.createdAt,
        updatedAt: rp.updatedAt
      };
    };

    const redactedProp = applyVisibilityPolicyToProperty(prop, activeDirPolicy);
    const adaptedUnit = {
      ...toAdaptedPropertyUnit(prop),
      unitNumber: redactedProp.propertyCode
    };

    const adaptedProject = {
      _id: String(redactedProp._id),
      tenantId: String(redactedProp.tenantId),
      name: redactedProp.title,
      projectCode: redactedProp.propertyCode,
      slug: 'property',
      country: redactedProp.country || 'IN',
      city: redactedProp.city || 'Mumbai',
      location: `${redactedProp.community || ''}${redactedProp.city ? `, ${redactedProp.city}` : ''}`,
      locationCoordinates: redactedProp.locationCoordinates || undefined,
      developerBrand: activeDirPolicy?.hideContactOwner
        ? 'Authorized Advisory Partner'
        : redactedProp.developerDetails?.builderName || 'Advisory Portfolio',
      reraNumber: activeDirPolicy?.hideLegalDocs
        ? 'Verified Upon Inquiry'
        : redactedProp.developerDetails?.projectReraId || redactedProp.permitNumber || '',
      status: redactedProp.developerDetails?.constructionStatus || 'Ready to Move',
      totalUnits: 1,
      availableUnits: 1,
      proximityMatrix: Array.isArray(redactedProp.proximityMatrix) ? redactedProp.proximityMatrix : [],
      masterAssets: {
        sharedAmenities: [],
        sitePhotos: Array.isArray(redactedProp.images) ? redactedProp.images : [],
        videoWalkthroughUrl: redactedProp.videoWalkthroughUrl || undefined,
        virtualTour360Url: redactedProp.virtualTour360Url || undefined
      }
    };

    let comparisonUnits: ReturnType<typeof toAdaptedPropertyUnit>[] = [];
    if (activeDirDoc && String(activeDirDoc.tenantId) === String(prop.tenantId)) {
      const allScopeDirs = await RealEstateDirectory.find({
        tenantId: activeDirDoc.tenantId,
        scope: activeDirDoc.scope
      });
      const { dirById, visibleSubtreeSet } = collectVisibleSubtree(
        String(activeDirDoc._id),
        allScopeDirs
      );
      const scopedDir =
        subIdParam && visibleSubtreeSet.has(subIdParam) && dirById.get(subIdParam)
          ? dirById.get(subIdParam)!
          : activeDirDoc;

      const orBranches: Record<string, any>[] = [];
      if (scopedDir.kind === 'collection' || (scopedDir.linkedPropertyIds && scopedDir.linkedPropertyIds.length > 0)) {
        orBranches.push({ _id: { $in: scopedDir.linkedPropertyIds || [] } });
      }
      if (scopedDir.kind !== 'collection') {
        const { visibleSubtreeSet: branchIds } = collectVisibleSubtree(String(scopedDir._id), allScopeDirs);
        orBranches.push({ folderId: { $in: Array.from(branchIds) } });
      }
      if (orBranches.length > 0) {
        const siblingProps = await RealEstateProperty.find({
          tenantId: prop.tenantId,
          isPublicHidden: { $ne: true },
          _id: { $ne: prop._id },
          $or: orBranches
        })
          .limit(20)
          .lean();
        comparisonUnits = siblingProps
          .filter((sp) => {
            if (activeDirPolicy?.hideSoldUnits && (sp.status === 'Sold' || sp.status === 'Rented')) return false;
            if (activeDirPolicy?.hideHeldUnits && (sp.status === 'Under Offer' || sp.status === 'Draft')) return false;
            return true;
          })
          .slice(0, 12)
          .map(toAdaptedPropertyUnit);
      }
    }

    if (comparisonUnits.length === 0) {
      const fallbackProps = await RealEstateProperty.find({
        tenantId: prop.tenantId,
        isPublicHidden: { $ne: true },
        _id: { $ne: prop._id }
      })
        .limit(12)
        .lean();
      comparisonUnits = fallbackProps
        .filter((sp) => {
          if (activeDirPolicy?.hideSoldUnits && (sp.status === 'Sold' || sp.status === 'Rented')) return false;
          if (activeDirPolicy?.hideHeldUnits && (sp.status === 'Under Offer' || sp.status === 'Draft')) return false;
          return true;
        })
        .slice(0, 12)
        .map(toAdaptedPropertyUnit);
    }

    let taxContext: Record<string, any> | null = null;
    if (!activeDirPolicy?.hideCostSheet && !activeDirPolicy?.hideExactPrice) {
      const settings = await getOrCreateRealEstateSettings(String(prop.tenantId));
      taxContext = {
        activeStatePreset: settings.taxProfile.activeStatePreset,
        taxProfile: settings.taxProfile,
        presets: Object.values(INDIAN_STATE_TAX_PRESETS),
        projectOverrides: null
      };
    }

    return res.json({
      success: true,
      targetType: 'property',
      property: redactedProp,
      unit: adaptedUnit,
      project: adaptedProject,
      similarUnits: comparisonUnits.slice(0, 4),
      comparisonUnits,
      taxContext,
      visibilityPolicy: activeDirPolicy,
      backDirectory
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/public/properties/:idOrCode/inquire', async (req: Request, res: Response) => {
  try {
    const rawKey = typeof req.params.idOrCode === 'string' ? req.params.idOrCode.trim().slice(0, 120) : '';
    const body = pickFields<any>(req.body, ['name', 'phone', 'email', 'type', 'preferredDate', 'preferredTime', 'message']);
    const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 30) : '';
    if (!phone || phone.replace(/\D/g, '').length < 6) {
      return res.status(400).json({ success: false, error: 'Valid contact phone number is required.' });
    }
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 80) : 'Prospective Buyer';

    let prop: any = null;
    if (mongoose.Types.ObjectId.isValid(rawKey)) {
      prop = await RealEstateProperty.findById(rawKey).lean();
    }
    if (!prop) {
      const safe = escapeRegex(rawKey);
      prop = await RealEstateProperty.findOne({
        propertyCode: { $regex: `^${safe}$`, $options: 'i' }
      }).lean();
    }
    if (prop && prop.isPublicHidden === true) {
      return res.status(404).json({ success: false, error: 'Property listing is not publicly available.' });
    }
    if (!prop && (mongoose.Types.ObjectId.isValid(rawKey) || process.env.NODE_ENV === 'production')) {
      return res.status(404).json({ success: false, error: 'Property not found.' });
    }

    const tenantId = prop?.tenantId || (await resolvePublicDemoTenantId());
    let lead = await RealEstateLead.findOne({ tenantId, phone });
    if (!lead) {
      lead = new RealEstateLead({
        tenantId,
        name,
        phone,
        email: typeof body.email === 'string' ? body.email.trim().slice(0, 120) : '',
        country: prop?.currency === 'AED' ? 'AE' : 'IN',
        source: 'Dynamic Micro-Listing',
        stage: body.type === 'site_visit' ? 'Site Visit Scheduled' : 'New',
        score: 88,
        budgetMin: prop ? Math.round((prop.price || 5000000) * 0.9) : 5000000,
        budgetMax: prop ? Math.round((prop.price || 5000000) * 1.1) : 7000000,
        currency: prop?.currency || 'INR',
        preferredType: prop?.propertyType || 'Apartment',
        preferredLocations: [prop?.community || prop?.city || 'Prime Location'],
        interestedProject: prop?.title || undefined,
        assignedAgentName: prop?.assignedAgentName || 'Advisory Desk',
        slaStatus: 'healthy',
        notes: `Inquiry via public broker listing ${prop?.title || rawKey}. ${String(body.message || '').slice(0, 500)}`
      });
      await lead.save();
    }

    let siteVisitId: string | undefined;
    if (body.type === 'site_visit') {
      const parsedDate = body.preferredDate ? new Date(String(body.preferredDate)) : null;
      const scheduledAt =
        parsedDate && !Number.isNaN(parsedDate.getTime())
          ? parsedDate
          : new Date(Date.now() + 86400000);
      const siteVisit = new RealEstateSiteVisit({
        tenantId,
        clientName: lead.name,
        clientPhone: lead.phone,
        agentName: prop?.assignedAgentName || 'Advisory Desk',
        projectNameOrProperty: prop?.title || rawKey,
        scheduledAt,
        status: 'Scheduled',
        nextStep: 'Send Cost Sheet'
      });
      await siteVisit.save();
      siteVisitId = siteVisit._id.toString();
    }

    const targetAgentPhone = String(prop?.assignedAgentPhone || '').replace(/\D/g, '');
    const waText = encodeURIComponent(
      `Hello, I am interested in ${prop?.title || rawKey}. My name is ${name}. I would like to ${
        body.type === 'site_visit'
          ? `schedule a visit on ${body.preferredDate || 'this weekend'}`
          : 'discuss details and availability'
      }.`
    );
    const whatsappUrl = targetAgentPhone ? `https://wa.me/${targetAgentPhone}?text=${waText}` : '';

    return res.json({
      success: true,
      message: 'Inquiry received successfully.',
      leadId: lead._id,
      siteVisitId,
      whatsappUrl
    });
  } catch (error: any) {
    return res.status(400).json({ success: false, error: error.message });
  }
});

const REAL_ESTATE_MEDIA_DIR = path.resolve(process.cwd(), 'uploads', 'real-estate-media');
const ALLOWED_MEDIA_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf'
]);

const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

router.get('/public/media/:filename', async (req: Request, res: Response) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(404).json({ success: false, error: 'Media asset not found.' });
  }
  try {
    const rawName = typeof req.params.filename === 'string' ? req.params.filename : '';
    if (!rawName || rawName.includes('/') || rawName.includes('\\') || rawName.includes('..')) {
      return res.status(400).json({ success: false, error: 'Invalid media filename.' });
    }
    const safeFilename = path.basename(rawName);
    if (!safeFilename || safeFilename !== rawName) {
      return res.status(400).json({ success: false, error: 'Invalid media filename.' });
    }
    const resolvedPath = path.resolve(REAL_ESTATE_MEDIA_DIR, safeFilename);
    if (!resolvedPath.startsWith(REAL_ESTATE_MEDIA_DIR + path.sep)) {
      return res.status(400).json({ success: false, error: 'Invalid media path.' });
    }
    await fs.access(resolvedPath);
    return res.sendFile(resolvedPath);
  } catch {
    return res.status(404).json({ success: false, error: 'Media asset not found.' });
  }
});

router.use('/', publicDirectoryRouter);
router.use('/', publicPortalRouter);

// ── ZERO-TRUST AUTH & TENANT ISOLATION FIREWALL ─────────────────────────────
router.use(requireAuth);
router.use(requireTenantEntitlement('hasCustomDomainAdapter'));
router.use(enforceTenantScope);
router.use(rejectViewerMutations);
router.use('/', developerModulesRouter);
router.use('/', authenticatedDirectoryRouter);
router.use('/', authenticatedPortalRouter);

router.post('/media/upload', mediaUpload.single('file'), async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    if (!req.file) {
      return res.status(400).json({ success: false, error: 'Please select an image or PDF file to upload.' });
    }
    if (!ALLOWED_MEDIA_MIMES.has(req.file.mimetype)) {
      return res.status(400).json({
        success: false,
        error: 'Unsupported file format. Allowed formats: JPG, PNG, WebP, GIF, and PDF.'
      });
    }

    const baseName = path
      .basename(req.file.originalname || 'asset')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 80);
    const safeName = `re-${baseName}`;
    const url = await uploadDirectBufferToR2(tenantId, safeName, req.file.buffer, req.file.mimetype, {
      r2Subdir: 'real-estate-media',
      localSubdir: 'real-estate-media',
      localUrlPrefix: '/api/real-estate/public/media'
    });

    return res.status(201).json({
      success: true,
      url,
      mimeType: req.file.mimetype,
      originalName: req.file.originalname
    });
  } catch (error: any) {
    return res.status(400).json({ success: false, error: error.message || 'Upload failed.' });
  }
});

// ── DEFAULT SEED DATA ────────────────────────────────────────────────────────

const DEFAULT_PROPERTIES = [
  {
    title: 'Skyline Lumina 3BHK Luxury Residence',
    propertyCode: 'PROP-DXB-001',
    country: 'AE',
    city: 'Dubai',
    community: 'Downtown Dubai',
    address: 'Boulevard Point, Mohammed Bin Rashid Blvd, Downtown Dubai',
    propertyType: 'Apartment',
    listingType: 'Sale',
    bedrooms: 3,
    bathrooms: 4,
    builtUpAreaSqFt: 2150,
    carpetAreaSqFt: 1890,
    price: 3850000,
    currency: 'AED',
    pricePerSqFt: 1790,
    status: 'Active',
    images: ['https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80'],
    permitNumber: 'TRAKHEESI-2024-9102',
    furnishingStatus: 'Furnished',
    featured: true,
    assignedAgent: 'STF-RE-002',
    assignedAgentName: 'Tariq Al-Mansoor',
    portalSyndication: { propertyFinder: true, bayut: true }
  },
  {
    title: 'Marina Bayfront Signature Penthouse',
    propertyCode: 'PROP-DXB-002',
    country: 'AE',
    city: 'Dubai',
    community: 'Dubai Marina',
    address: 'Marina Gate 2, Dubai Marina Waterfront',
    propertyType: 'Penthouse',
    listingType: 'Sale',
    bedrooms: 4,
    bathrooms: 5,
    builtUpAreaSqFt: 4200,
    carpetAreaSqFt: 3750,
    price: 7200000,
    currency: 'AED',
    pricePerSqFt: 1714,
    status: 'Active',
    images: ['https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=800&q=80'],
    permitNumber: 'TRAKHEESI-2024-8841',
    furnishingStatus: 'Furnished',
    featured: true,
    assignedAgent: 'STF-RE-002',
    assignedAgentName: 'Tariq Al-Mansoor',
    portalSyndication: { propertyFinder: true, bayut: true }
  },
  {
    title: 'The Imperial BKC 4BHK Sky Mansion',
    propertyCode: 'PROP-BOM-001',
    country: 'IN',
    city: 'Mumbai',
    community: 'Bandra Kurla Complex',
    address: 'Signature Tower, G-Block, Bandra Kurla Complex, Mumbai',
    propertyType: 'Apartment',
    listingType: 'Sale',
    bedrooms: 4,
    bathrooms: 5,
    builtUpAreaSqFt: 3400,
    carpetAreaSqFt: 2850,
    price: 125000000,
    currency: 'INR',
    pricePerSqFt: 36764,
    status: 'Active',
    images: ['https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80'],
    permitNumber: 'MH-RERA-2024-8812',
    furnishingStatus: 'Semi-Furnished',
    featured: true,
    assignedAgent: 'STF-RE-001',
    assignedAgentName: 'Vikram Singhania',
    portalSyndication: { ninetyNineAcres: true, magicBricks: true }
  },
  {
    title: 'Cyber Heights Grade-A Commercial Floor',
    propertyCode: 'PROP-DEL-001',
    country: 'IN',
    city: 'Gurgaon',
    community: 'Golf Course Extension Road',
    address: 'Sector 58, Golf Course Ext Road, Gurgaon',
    propertyType: 'Office',
    listingType: 'Sale',
    bedrooms: 0,
    bathrooms: 4,
    builtUpAreaSqFt: 5500,
    carpetAreaSqFt: 4600,
    price: 45000000,
    currency: 'INR',
    pricePerSqFt: 8181,
    status: 'Active',
    images: ['https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=80'],
    permitNumber: 'HR-RERA-2024-1109',
    furnishingStatus: 'Furnished',
    featured: false,
    assignedAgent: 'STF-RE-001',
    assignedAgentName: 'Vikram Singhania',
    portalSyndication: { ninetyNineAcres: true, magicBricks: true }
  }
];

const DEFAULT_PROJECTS = [
  {
    name: 'Skyline Elysium Towers',
    slug: 'skyline-elysium-towers',
    projectCode: 'PRJ-MUM-01',
    developerName: 'Skyline Realty & Infrastructure',
    country: 'IN',
    city: 'Mumbai',
    location: 'Bandra Kurla Complex (BKC), Mumbai',
    reraNumber: 'P51800049210',
    projectType: 'Residential',
    launchDate: new Date('2024-03-01'),
    completionDate: new Date('2027-12-31'),
    status: 'Under Construction',
    totalUnits: 240,
    availableUnits: 142,
    totalLandAreaAcres: 4.8,
    grossDevelopmentValue: 4500000000, // INR 450 Cr
    estimatedConstructionCost: 2200000000, // INR 220 Cr
    projectedProfitMargin: 28.5,
    heroImage: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80',
    locationCoordinates: { lat: 19.0657, lng: 72.8687 },
    neighborhoodProfile: 'Bandra Kurla Complex (BKC) is Mumbai\'s premier global financial capital and business headquarters corridor, surrounded by Michelin-grade dining, diplomatic embassies, and immediate connections to Bandra and South Mumbai.',
    proximityMatrix: [
      { category: 'Transit', name: 'BKC Underground Metro Station (Line 3)', distance: '350 m · 4 mins walk', durationMins: 4 },
      { category: 'Highway', name: 'Bandra-Worli Sea Link / Coastal Road Access', distance: '3.2 km · 7 mins drive', durationMins: 7 },
      { category: 'Education', name: 'Dhirubhai Ambani International School', distance: '1.1 km · 4 mins drive', durationMins: 4 },
      { category: 'Healthcare', name: 'Asian Heart Institute & Research Hospital', distance: '1.8 km · 5 mins drive', durationMins: 5 },
      { category: 'Airport', name: 'Chhatrapati Shivaji Maharaj International Airport (T2)', distance: '6.8 km · 15 mins drive', durationMins: 15 },
      { category: 'Business', name: 'Jio World Convention Centre & BKC Corporate Hub', distance: '600 m · 6 mins walk', durationMins: 6 }
    ],
    environmentalContext: {
      naturalViews: ['Mahim Bay & Arabian Sea Sunset Horizon', 'Central Podium Garden & Zen Waterways', 'Bandra Heritage Cityscape'],
      waterBodiesDistance: '1.2 km to Arabian Sea Coastal Inlet',
      greeneryPercentage: 44,
      airQualityIndex: 'AQI 58 · Air-Purified Microclimate Canopy'
    },
    developerContext: {
      brandName: 'Skyline Realty & Infrastructure Group',
      experienceYears: 28,
      totalDeliveredSqFt: '14.5 Million Sq.Ft',
      pastProjectsCount: 34,
      reraRegistrationNumber: 'P51800049210',
      developerStory: 'Over 28 years of engineering excellence, delivering landmark residential high-rises and commercial towers across Mumbai, Pune, and Dubai with zero project delivery delays.',
      relatedProjects: [
        { name: 'Skyline Lumina Heights', city: 'Worli, Mumbai', startingPrice: '₹ 8.50 Cr', status: 'Ready to Move' },
        { name: 'Skyline Waterfront Bay', city: 'Downtown Dubai', startingPrice: 'AED 3.80 M', status: 'Under Construction' }
      ]
    },
    masterAssets: {
      masterLayoutPlanUrl: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80',
      sharedAmenities: [
        { title: 'Temperature-Controlled Sky Infinity Pool', description: 'Heated Olympic-length pool with skyline cabanas and sun loungers', category: 'Wellness' },
        { title: 'TechnoGym Wellness Arena & Spa Suite', description: 'Certified personal training, steam, sauna, and cryotherapy zones', category: 'Wellness' },
        { title: 'Private Resident Cinema & Business Screening Salon', description: 'Dolby Atmos acoustic screening room with bespoke leather recliners', category: 'Social' },
        { title: 'Rooftop Stargazing Deck & Observatory', description: 'High-magnification computerized telescopes with 360-degree city views', category: 'Leisure' },
        { title: 'Dedicated EV Fast-Charging Bays', description: 'Multi-car high-speed DC charging stations on all podium levels', category: 'Eco' }
      ],
      sitePhotos: [
        'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80'
      ],
      videoWalkthroughUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      virtualTour360Url: 'https://my.matterport.com/show/?m=sample'
    },
    phases: [
      { phaseName: 'Phase 1 - Tower Solitaire', towerName: 'Tower A', totalFloors: 32, unitsCount: 120, completionTarget: 'Dec 2026', wing: 'East Wing', elevationProfile: 'G + 4 Podium + 32 Habitable Floors', towerAmenities: ['Private High-Speed Destination Elevators', 'Sky Terrace on 30th Floor', 'Dedicated Double-Height Valet Lobby'] },
      { phaseName: 'Phase 2 - Tower Imperial', towerName: 'Tower B', totalFloors: 32, unitsCount: 120, completionTarget: 'Dec 2027', wing: 'West Wing', elevationProfile: 'G + 4 Podium + 32 Habitable Floors', towerAmenities: ['Private High-Speed Destination Elevators', 'Rooftop Tennis Court', 'Residents Cigar & Reading Lounge'] }
    ]
  },
  {
    name: 'The Grand Canal Residences',
    slug: 'the-grand-canal-residences',
    projectCode: 'PRJ-DXB-01',
    developerName: 'Emaar-Skyline JV',
    country: 'AE',
    city: 'Dubai',
    location: 'Business Bay Waterfront, Dubai',
    reraNumber: 'DLD-10442',
    projectType: 'Residential',
    launchDate: new Date('2024-06-01'),
    completionDate: new Date('2028-06-30'),
    status: 'Under Construction',
    totalUnits: 180,
    availableUnits: 98,
    totalLandAreaAcres: 2.2,
    grossDevelopmentValue: 650000000, // AED 650M
    estimatedConstructionCost: 320000000, // AED 320M
    projectedProfitMargin: 32.0,
    heroImage: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80',
    locationCoordinates: { lat: 25.1856, lng: 55.2758 },
    neighborhoodProfile: 'Positioned directly on the Dubai Water Canal promenade in Business Bay, seconds away from Downtown Dubai, the Burj Khalifa, and the Dubai Opera.',
    proximityMatrix: [
      { category: 'Transit', name: 'Business Bay Metro Station', distance: '800 m · 9 mins walk', durationMins: 9 },
      { category: 'Highway', name: 'Sheikh Zayed Road (E11) Direct Ramp', distance: '1.2 km · 3 mins drive', durationMins: 3 },
      { category: 'Business', name: 'Downtown Dubai & Burj Khalifa Promenade', distance: '1.9 km · 5 mins drive', durationMins: 5 },
      { category: 'Leisure', name: 'The Dubai Mall & Fashion Avenue', distance: '2.4 km · 6 mins drive', durationMins: 6 },
      { category: 'Airport', name: 'Dubai International Airport (DXB)', distance: '14.2 km · 16 mins drive', durationMins: 16 }
    ],
    environmentalContext: {
      naturalViews: ['Direct Dubai Water Canal Panorama', 'Unobstructed Burj Khalifa Skyline View', 'Sunset Horizon over Arabian Gulf'],
      waterBodiesDistance: 'Zero Distance · Direct Waterfront Quay Access',
      greeneryPercentage: 35,
      airQualityIndex: 'AQI 45 · Coastal Marine Breeze'
    },
    developerContext: {
      brandName: 'Emaar-Skyline Luxury Developments',
      experienceYears: 24,
      totalDeliveredSqFt: '22.0 Million Sq.Ft',
      pastProjectsCount: 48,
      reraRegistrationNumber: 'DLD-10442',
      developerStory: 'World-renowned master developer joint venture shaping iconic skylines with unparalleled architectural craftsmanship and investment yields.',
      relatedProjects: [
        { name: 'Skyline Downtown Views', city: 'Dubai', startingPrice: 'AED 2.90 M', status: 'Ready to Move' }
      ]
    },
    masterAssets: {
      masterLayoutPlanUrl: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80',
      sharedAmenities: [
        { title: 'Canal-Front Infinity Edge Lagoon Pool', description: 'Private floating sundeck and shaded cabanas', category: 'Wellness' },
        { title: 'Yacht Docking & Water Taxi Terminal', description: 'Direct nautical access to Dubai Marina and Canal', category: 'Leisure' }
      ],
      sitePhotos: [
        'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80'
      ]
    },
    phases: [
      { phaseName: 'Tower 1 Waterfront', towerName: 'Tower 1', totalFloors: 40, unitsCount: 90, completionTarget: 'June 2027', wing: 'Canal Front', elevationProfile: 'G + 5 Podium + 40 Floors', towerAmenities: ['Direct Boardwalk Access', 'Concierge & Chauffeur Staging Area'] },
      { phaseName: 'Tower 2 Sky Garden', towerName: 'Tower 2', totalFloors: 40, unitsCount: 90, completionTarget: 'June 2028', wing: 'Sky Garden Wing', elevationProfile: 'G + 5 Podium + 40 Floors', towerAmenities: ['Rooftop Infinity Pool', 'Sky Gym with Burj Views'] }
    ]
  }
];

const DEFAULT_UNITS = [
  {
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    projectSlug: 'skyline-elysium-towers',
    unitNumber: 'A-1001',
    slug: 'unit-a-1001',
    tower: 'Tower A',
    floor: 10,
    unitType: '3BHK',
    carpetAreaSqFt: 1450,
    superBuiltUpSqFt: 1950,
    balconyAreaSqFt: 180,
    orientation: 'North-East',
    facing: 'Sea View',
    scenicViews: ['Mahim Bay & Arabian Sea Sunset', 'Central Park Greens', 'Bandra Skyline'],
    baseRatePerSqFt: 35000,
    floorRisePerSqFt: 150,
    plcCharge: 500000,
    carParkingCost: 1500000,
    totalAgreementValue: 54225000,
    currency: 'INR',
    status: 'Available',
    vastu: {
      isCompliant: true,
      complianceScore: 96,
      entranceFacing: 'North-East (Ishanya) · Optimum Wealth & Serenity',
      kitchenPlacement: 'South-East (Agneya) · Fire Energy Harmony',
      masterBedroomPlacement: 'South-West (Nairutya) · Stability & Grounding',
      summary: 'Ranked in the top 3% for architectural Vastu alignment in South Mumbai high-rises. 100% rectangular footprint with zero negative corner cuts.'
    },
    comparativeInsights: {
      priceDiffPercent: -4.2,
      carpetEfficiencyPercent: 82,
      floorPremiumTag: '10th Floor Vantage: Zero street acoustic resonance with uninterrupted coastal sunset view.',
      vastuRank: 'Rank #1 Vastu Alignment in Tower A'
    },
    pricingDetails: {
      baseRatePerSqFt: 35000,
      floorRisePerSqFt: 150,
      plcCharge: 500000,
      carParkingCost: 1500000,
      clubhouseCharges: 450000,
      statutoryLevies: {
        stampDuty: 3253500,
        registration: 30000,
        gst: 2711250
      },
      allInclusiveAgreementValue: 60670000,
      currency: 'INR',
      estimatedMonthlyEmi: 395000,
      paymentMilestones: [
        { milestone: 'Token on Expression of Interest (EOI)', percentage: 10, amount: 6067000 },
        { milestone: 'Execution of Agreement for Sale', percentage: 15, amount: 9100500 },
        { milestone: 'Completion of 5th Habitable Slab', percentage: 15, amount: 9100500 },
        { milestone: 'Completion of 15th Habitable Slab', percentage: 20, amount: 12134000 },
        { milestone: 'Completion of Superstructure & Terrace', percentage: 20, amount: 12134000 },
        { milestone: 'Notice of Possession & Handover', percentage: 20, amount: 12134000 }
      ]
    },
    assets: {
      heroImage: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
      galleryImages: [
        'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600566752355-35792bedcfea?auto=format&fit=crop&w=1200&q=80'
      ],
      floorPlanUrl: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80',
      interiorRenders: [
        'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1200&q=80'
      ],
      virtualTourUrl: 'https://my.matterport.com/show/?m=sample',
      architecturalSpecs: [
        { spaceName: 'Grand Living & Dining Salon', dimensions: '24\'6" x 15\'2"', flooring: 'Italian Botticino Marble with Brass Inlay', fixtures: 'Floor-to-ceiling soundproof double-glazed Saint-Gobain facade' },
        { spaceName: 'Master Bedroom Suite', dimensions: '17\'0" x 14\'4"', flooring: 'Engineered American Oak Hardwood', fixtures: 'Walk-in wardrobe corridor & automated blackout drapes motorization' },
        { spaceName: 'En-suite Master Spa Bathroom', dimensions: '12\'0" x 9\'6"', flooring: 'Statuary White Marble & Travertine', fixtures: 'Hansgrohe Raindance shower, Duravit SensoWash, freestanding soaking tub' },
        { spaceName: 'Guest Bedroom & Executive Study', dimensions: '14\'6" x 12\'8"', flooring: 'Vitrified matte stoneware', fixtures: 'Built-in ergonomic workstation & acoustic door seals' },
        { spaceName: 'Gourmet Chef Kitchen', dimensions: '13\'4" x 10\'2"', flooring: 'Anti-skid Quartz Stone', fixtures: 'German Poggenpohl cabinetry, Miele hob, chimney & built-in dishwasher' },
        { spaceName: 'Open-Air Sunset Balcony Deck', dimensions: '18\'0" x 6\'6"', flooring: 'Weatherproof Teakwood Composite', fixtures: 'Frameless laminated safety glass balustrade with panoramic horizon' }
      ]
    },
    salesContact: {
      agentName: 'Vikram Singhania',
      agentPhone: '+91 98765 88001',
      agentEmail: 'vikram@skylinerealty.com',
      agentTitle: 'Managing Broker & Territory Director',
      agentAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80'
    }
  },
  {
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    projectSlug: 'skyline-elysium-towers',
    unitNumber: 'A-1002',
    slug: 'unit-a-1002',
    tower: 'Tower A',
    floor: 10,
    unitType: '3BHK',
    carpetAreaSqFt: 1450,
    superBuiltUpSqFt: 1950,
    balconyAreaSqFt: 160,
    orientation: 'East',
    facing: 'Park Facing',
    scenicViews: ['Central Podium Garden', 'Olympic Pool Deck View'],
    baseRatePerSqFt: 35000,
    floorRisePerSqFt: 150,
    plcCharge: 400000,
    carParkingCost: 1500000,
    totalAgreementValue: 54125000,
    currency: 'INR',
    status: 'Held',
    heldByBuyerName: 'Aditi Sharma',
    heldByAgentName: 'Vikram Singhania',
    vastu: {
      isCompliant: true,
      complianceScore: 91,
      entranceFacing: 'East (Purva) · Prosperity & Good Health',
      kitchenPlacement: 'South-East (Agneya)',
      masterBedroomPlacement: 'South-West (Nairutya)',
      summary: 'East-facing entrance greeting morning sunrise. Auspicious layout for families.'
    },
    comparativeInsights: {
      priceDiffPercent: -4.5,
      carpetEfficiencyPercent: 82,
      floorPremiumTag: 'Mid-floor overlooking lush green podium gardens.',
      vastuRank: 'Vastu Grade A'
    },
    pricingDetails: {
      baseRatePerSqFt: 35000,
      floorRisePerSqFt: 150,
      plcCharge: 400000,
      carParkingCost: 1500000,
      clubhouseCharges: 450000,
      statutoryLevies: {
        stampDuty: 3247500,
        registration: 30000,
        gst: 2706250
      },
      allInclusiveAgreementValue: 60558750,
      currency: 'INR',
      estimatedMonthlyEmi: 394000
    },
    assets: {
      heroImage: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
      galleryImages: [
        'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1200&q=80'
      ],
      floorPlanUrl: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80',
      interiorRenders: [],
      architecturalSpecs: [
        { spaceName: 'Living & Dining Room', dimensions: '23\'0" x 14\'6"', flooring: 'Italian Marble', fixtures: 'Saint-Gobain Glass' },
        { spaceName: 'Master Bedroom', dimensions: '16\'0" x 13\'6"', flooring: 'Hardwood Oak', fixtures: 'Walk-in Wardrobe' }
      ]
    },
    salesContact: {
      agentName: 'Vikram Singhania',
      agentPhone: '+91 98765 88001',
      agentEmail: 'vikram@skylinerealty.com',
      agentTitle: 'Managing Broker & Territory Director',
      agentAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80'
    }
  },
  {
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    projectSlug: 'skyline-elysium-towers',
    unitNumber: 'A-1404',
    slug: 'unit-a-1404',
    tower: 'Tower A',
    floor: 14,
    unitType: 'Penthouse',
    carpetAreaSqFt: 2800,
    superBuiltUpSqFt: 3750,
    balconyAreaSqFt: 450,
    orientation: 'North-East',
    facing: 'Sea View',
    scenicViews: ['Arabian Sea 270° Panorama', 'Worli Sea Link Lights', 'Mumbai Skyline'],
    baseRatePerSqFt: 38000,
    floorRisePerSqFt: 200,
    plcCharge: 1200000,
    carParkingCost: 3000000,
    totalAgreementValue: 113400000,
    currency: 'INR',
    status: 'Reserved',
    heldByBuyerName: 'Rajesh Agarwal',
    vastu: {
      isCompliant: true,
      complianceScore: 98,
      entranceFacing: 'North-East (Ishanya)',
      kitchenPlacement: 'South-East (Agneya)',
      masterBedroomPlacement: 'South-West (Nairutya)',
      summary: 'Signature duplex penthouse with ideal Vastu quadrants and private elevator lobby.'
    },
    comparativeInsights: {
      priceDiffPercent: 8.5,
      carpetEfficiencyPercent: 84,
      floorPremiumTag: 'Crown Penthouse with private plunge pool and 14ft ceiling heights.',
      vastuRank: 'Vastu Grade A++'
    },
    pricingDetails: {
      baseRatePerSqFt: 38000,
      floorRisePerSqFt: 200,
      plcCharge: 1200000,
      carParkingCost: 3000000,
      clubhouseCharges: 1000000,
      statutoryLevies: {
        stampDuty: 6804000,
        registration: 30000,
        gst: 5670000
      },
      allInclusiveAgreementValue: 126904000,
      currency: 'INR',
      estimatedMonthlyEmi: 820000
    },
    assets: {
      heroImage: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
      galleryImages: [
        'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1200&q=80'
      ],
      floorPlanUrl: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80',
      interiorRenders: [],
      architecturalSpecs: [
        { spaceName: 'Double-Height Living Salon', dimensions: '32\'0" x 20\'0"', flooring: 'Statuary Calacatta Gold Marble', fixtures: '14-foot ceiling curtain-wall' },
        { spaceName: 'Private Sky Plunge Pool', dimensions: '16\'0" x 10\'0"', flooring: 'Glass Mosaic Tile', fixtures: 'Infinity overflow with Sea Link view' }
      ]
    },
    salesContact: {
      agentName: 'Vikram Singhania',
      agentPhone: '+91 98765 88001',
      agentEmail: 'vikram@skylinerealty.com',
      agentTitle: 'Managing Broker & Territory Director',
      agentAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80'
    }
  },
  {
    projectId: 'PRJ-DXB-01',
    projectName: 'The Grand Canal Residences',
    projectSlug: 'the-grand-canal-residences',
    unitNumber: 'T1-1802',
    slug: 'unit-t1-1802',
    tower: 'Tower 1',
    floor: 18,
    unitType: '2BHK',
    carpetAreaSqFt: 1250,
    superBuiltUpSqFt: 1420,
    balconyAreaSqFt: 140,
    orientation: 'North',
    facing: 'Burj Khalifa View',
    scenicViews: ['Burj Khalifa Light Show View', 'Dubai Water Canal Panorama'],
    baseRatePerSqFt: 2200,
    floorRisePerSqFt: 25,
    plcCharge: 60000,
    carParkingCost: 50000,
    totalAgreementValue: 2860000,
    currency: 'AED',
    status: 'Available',
    vastu: {
      isCompliant: true,
      complianceScore: 89,
      entranceFacing: 'North · Career & Energy Flow',
      kitchenPlacement: 'South-East',
      masterBedroomPlacement: 'South-West',
      summary: 'North-facing balcony capturing iconic skyline vistas without harsh afternoon sun.'
    },
    comparativeInsights: {
      priceDiffPercent: -2.8,
      carpetEfficiencyPercent: 88,
      floorPremiumTag: 'High floor clear of adjacent lower podium towers.',
      vastuRank: 'Prime Skyline View Tier'
    },
    pricingDetails: {
      baseRatePerSqFt: 2200,
      floorRisePerSqFt: 25,
      plcCharge: 60000,
      carParkingCost: 50000,
      clubhouseCharges: 25000,
      statutoryLevies: {
        stampDuty: 0,
        registration: 0,
        gst: 0,
        oqoodOrDld: 114400 // 4% DLD
      },
      allInclusiveAgreementValue: 2999400,
      currency: 'AED',
      estimatedMonthlyEmi: 14200
    },
    assets: {
      heroImage: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80',
      galleryImages: [
        'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1200&q=80'
      ],
      floorPlanUrl: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80',
      interiorRenders: [],
      architecturalSpecs: [
        { spaceName: 'Living & Dining Room', dimensions: '21\'0" x 13\'6"', flooring: 'Porcelain Gres Tile', fixtures: 'Floor-to-ceiling glass' },
        { spaceName: 'Master Bedroom', dimensions: '15\'0" x 12\'6"', flooring: 'European Laminated Wood', fixtures: 'Built-in wardrobes' }
      ]
    },
    salesContact: {
      agentName: 'Tariq Al-Mansoor',
      agentPhone: '+971 50 123 4567',
      agentEmail: 'tariq@skylinerealty.com',
      agentTitle: 'Director of Off-Plan Investments',
      agentAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80'
    }
  },
  {
    projectId: 'PRJ-DXB-01',
    projectName: 'The Grand Canal Residences',
    projectSlug: 'the-grand-canal-residences',
    unitNumber: 'T2-2401',
    slug: 'unit-t2-2401',
    tower: 'Tower 2',
    floor: 24,
    unitType: '3BHK',
    carpetAreaSqFt: 1950,
    superBuiltUpSqFt: 2250,
    balconyAreaSqFt: 220,
    orientation: 'North-East',
    facing: 'Burj Khalifa View',
    scenicViews: ['Dubai Canal Promenade', 'Burj Khalifa Sunset'],
    baseRatePerSqFt: 2450,
    floorRisePerSqFt: 30,
    plcCharge: 90000,
    carParkingCost: 50000,
    totalAgreementValue: 4917500,
    currency: 'AED',
    status: 'Booked',
    heldByBuyerName: 'Mohammed Al-Zahrani',
    vastu: {
      isCompliant: true,
      complianceScore: 92,
      entranceFacing: 'North-East',
      kitchenPlacement: 'South-East',
      masterBedroomPlacement: 'South-West',
      summary: 'Corner luxury 3BHK with double terrace wrap-around.'
    },
    comparativeInsights: {
      priceDiffPercent: 3.2,
      carpetEfficiencyPercent: 86,
      floorPremiumTag: 'Sky Garden Tower 24th floor high-rise orientation.',
      vastuRank: 'Grade A Luxury Residence'
    },
    pricingDetails: {
      baseRatePerSqFt: 2450,
      floorRisePerSqFt: 30,
      plcCharge: 90000,
      carParkingCost: 50000,
      clubhouseCharges: 35000,
      statutoryLevies: {
        stampDuty: 0,
        registration: 0,
        gst: 0,
        oqoodOrDld: 196700
      },
      allInclusiveAgreementValue: 5149200,
      currency: 'AED',
      estimatedMonthlyEmi: 23800
    },
    assets: {
      heroImage: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80',
      galleryImages: [],
      floorPlanUrl: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80',
      interiorRenders: [],
      architecturalSpecs: []
    },
    salesContact: {
      agentName: 'Tariq Al-Mansoor',
      agentPhone: '+971 50 123 4567',
      agentEmail: 'tariq@skylinerealty.com',
      agentTitle: 'Director of Off-Plan Investments',
      agentAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80'
    }
  }
];

const DEFAULT_LEADS = [
  {
    name: 'Aditi Sharma',
    phone: '+91 98201 12345',
    email: 'aditi.sharma@investcorp.in',
    country: 'IN',
    source: 'Meta Ads',
    stage: 'Negotiation',
    score: 92,
    budgetMin: 50000000,
    budgetMax: 65000000,
    currency: 'INR',
    preferredType: 'Apartment',
    preferredLocations: ['BKC', 'Worli', 'Lower Parel'],
    assignedAgent: 'STF-RE-001',
    assignedAgentName: 'Vikram Singhania',
    slaStatus: 'healthy',
    pipoInsight: 'High intent investor with pre-approved HDFC wealth mortgage. Interested in high floor sea-facing 3BHK.',
    notes: 'Token negotiation scheduled this Thursday.'
  },
  {
    name: 'Mohammed Al-Zahrani',
    phone: '+971 50 882 9101',
    email: 'm.alzahrani@gulfcap.ae',
    country: 'AE',
    source: 'Bayut',
    stage: 'Site Visit Scheduled',
    score: 88,
    budgetMin: 3000000,
    budgetMax: 5500000,
    currency: 'AED',
    preferredType: 'Apartment',
    preferredLocations: ['Downtown Dubai', 'Business Bay'],
    assignedAgent: 'STF-RE-002',
    assignedAgentName: 'Tariq Al-Mansoor',
    slaStatus: 'healthy',
    pipoInsight: 'Seeking Golden Visa compliant off-plan investment with 60/40 payment plan.',
    notes: 'Site visit booked for tomorrow afternoon at Waterfront Suite.'
  },
  {
    name: 'Rajesh Agarwal',
    phone: '+91 98110 54321',
    email: 'rajesh@agarwaltex.com',
    country: 'IN',
    source: 'Google Ads',
    stage: 'Visited',
    score: 76,
    budgetMin: 40000000,
    budgetMax: 50000000,
    currency: 'INR',
    preferredType: 'Commercial Office',
    preferredLocations: ['Golf Course Ext', 'Cyber City'],
    assignedAgent: 'STF-RE-001',
    assignedAgentName: 'Vikram Singhania',
    slaStatus: 'warning',
    pipoInsight: 'Expansion for corporate legal firm. Needs minimum 4,500 sqft with 6 reserved parkings.',
    notes: 'Sent revised cost sheet including stamp duty exemption.'
  },
  {
    name: 'Elena Rostova',
    phone: '+971 52 443 2190',
    email: 'elena.rostova@dubaiholding.com',
    country: 'AE',
    source: 'PropertyFinder',
    stage: 'Booked',
    score: 96,
    budgetMin: 25000000,
    budgetMax: 35000000,
    currency: 'AED',
    preferredType: 'Villa',
    preferredLocations: ['Palm Jumeirah', 'Emirates Hills'],
    assignedAgent: 'STF-RE-002',
    assignedAgentName: 'Tariq Al-Mansoor',
    slaStatus: 'healthy',
    pipoInsight: 'Ultra-high-net-worth client. Contract signed for signature beachfront mansion.',
    notes: 'Initial 10% deposit cleared in Escrow.'
  }
];

const DEFAULT_DEALS = [
  {
    dealNumber: 'DL-2026-001',
    clientName: 'Aditi Sharma',
    clientPhone: '+91 98201 12345',
    agentName: 'Vikram Singhania',
    propertyOrUnitTitle: 'Skyline Elysium A-1002 (3BHK)',
    dealType: 'Sale',
    dealValue: 54125000,
    commissionPercentage: 2,
    grossCommission: 1082500,
    currency: 'INR',
    stage: 'Token Received',
    country: 'IN',
    expectedCloseDate: new Date(Date.now() + 15 * 86400000),
    offers: [
      { offeredBy: 'Buyer', amount: 52000000, terms: 'Immediate down payment 20%', date: new Date(), status: 'Countered' },
      { offeredBy: 'Developer', amount: 54125000, terms: 'Includes 2 car parks and club membership waiver', date: new Date(), status: 'Accepted' }
    ],
    notes: 'Allotment letter drafted; stamp duty payment link generated.'
  },
  {
    dealNumber: 'DL-2026-002',
    clientName: 'Mohammed Al-Zahrani',
    clientPhone: '+971 50 882 9101',
    agentName: 'Tariq Al-Mansoor',
    propertyOrUnitTitle: 'The Grand Canal T2-2401',
    dealType: 'Off-Plan Booking',
    dealValue: 4917500,
    commissionPercentage: 2,
    grossCommission: 98350,
    currency: 'AED',
    stage: 'Agreement Executed',
    country: 'AE',
    expectedCloseDate: new Date(Date.now() + 30 * 86400000),
    offers: [
      { offeredBy: 'Buyer', amount: 4917500, terms: 'Standard 40/60 post handover', date: new Date(), status: 'Accepted' }
    ],
    notes: 'DLD registration submitted on Oqood portal.'
  }
];

const DEFAULT_SITE_VISITS = [
  {
    clientName: 'Aditi Sharma',
    clientPhone: '+91 98201 12345',
    agentName: 'Vikram Singhania',
    projectNameOrProperty: 'Skyline Elysium Towers BKC',
    scheduledAt: new Date(Date.now() - 2 * 86400000),
    status: 'Completed',
    driverAssigned: 'Ramesh Patel (Innova Crysta MH-02-CB-1234)',
    cabPickupLocation: 'Oberoi Sky Heights, Worli',
    feedbackRating: 5,
    feedbackNotes: 'Loved the sample flat layout and clubhouse amenities. Requested customized floor payment schedule.',
    nextStep: 'Make Offer'
  },
  {
    clientName: 'Mohammed Al-Zahrani',
    clientPhone: '+971 50 882 9101',
    agentName: 'Tariq Al-Mansoor',
    projectNameOrProperty: 'The Grand Canal Waterfront Suite',
    scheduledAt: new Date(Date.now() + 1 * 86400000),
    status: 'Scheduled',
    driverAssigned: 'Karim Mansoor (Lexus ES300 DXB-H-8821)',
    cabPickupLocation: 'Armani Hotel, Burj Khalifa',
    nextStep: 'Send Cost Sheet'
  }
];

const DEFAULT_COMMISSIONS = [
  {
    dealNumber: 'DL-2026-002',
    clientName: 'Mohammed Al-Zahrani',
    propertyTitle: 'The Grand Canal T2-2401',
    developerName: 'Emaar Properties PJSC',
    dealValue: 4917500,
    grossCommission: 98350,
    agentName: 'Tariq Al-Mansoor',
    agentSharePercentage: 60,
    agentPayout: 59010,
    teamLeadOverride: 4917,
    brokerageRetention: 34423,
    tdsDeduction: 0,
    currency: 'AED',
    payoutStatus: 'Approved',
    tranches: [
      { trancheNumber: 1, name: 'Booking Token (20%)', percentage: 20, amount: 19670, dueMilestone: 'Booking Confirmed', status: 'Received', receivedDate: new Date('2026-02-15') },
      { trancheNumber: 2, name: 'SPA Registration (40%)', percentage: 40, amount: 39340, dueMilestone: 'DLD Registration', status: 'Due', dueDate: new Date(Date.now() + 14 * 86400000) },
      { trancheNumber: 3, name: 'Handover / Slab Disbursement (40%)', percentage: 40, amount: 39340, dueMilestone: 'Foundation Slab', status: 'Pending' }
    ],
    expenses: [],
    netProfit: 34423
  },
  {
    dealNumber: 'DL-2026-001',
    clientName: 'Aditi Sharma',
    propertyTitle: 'Skyline Elysium A-1002',
    developerName: 'Lodha Group / Macrotech Developers',
    dealValue: 54125000,
    grossCommission: 1082500,
    agentName: 'Vikram Singhania',
    agentSharePercentage: 55,
    agentPayout: 595375,
    teamLeadOverride: 54125,
    brokerageRetention: 433000,
    tdsDeduction: 54125,
    currency: 'INR',
    payoutStatus: 'Pending Approval',
    tranches: [
      { trancheNumber: 1, name: 'Token Advance (20%)', percentage: 20, amount: 216500, dueMilestone: 'Token Receipt & Verification', status: 'Received', receivedDate: new Date('2026-03-01'), invoiceNumber: 'INV-2026-001A' },
      { trancheNumber: 2, name: 'Agreement to Sale / Reg. (40%)', percentage: 40, amount: 433000, dueMilestone: 'Agreement to Sale (ATS) Registered', status: 'Due', dueDate: new Date(Date.now() + 7 * 86400000), invoiceNumber: 'INV-2026-001B' },
      { trancheNumber: 3, name: 'Bank Disbursement (40%)', percentage: 40, amount: 433000, dueMilestone: 'First Bank Disbursement 30%', status: 'Pending', invoiceNumber: 'INV-2026-001C' }
    ],
    gstDetails: {
      gstType: 'CGST+SGST',
      gstRate: 18,
      gstAmount: 194850,
      cgst: 97425,
      sgst: 97425,
      igst: 0,
      invoiceNumber: 'INV-2026-001-GST'
    },
    tdsDetails: {
      section: '194H',
      rate: 5,
      amount: 54125,
      form26asStatus: 'Matched',
      tanNumber: 'MUMD12345E'
    },
    expenses: [
      { expenseId: 'EXP-101', category: 'Fuel/Travel', description: 'Site visits to Lodha World One (Client Escort)', amount: 4500, date: new Date('2026-03-02') },
      { expenseId: 'EXP-102', category: 'Client Dining', description: 'Closing dinner at Taj Lands End with buyer family', amount: 8200, date: new Date('2026-03-05') }
    ],
    netProfit: 420300,
    ancillary: {
      homeLoanDsaPayout: 45000,
      interiorReferralPayout: 25000,
      legalRegistrationFee: 15000,
      totalAncillaryRevenue: 85000
    },
    coBroker: {
      partnerBrokerName: 'Kapadia Realtors',
      partnerReraId: 'MH-RERA-A51900098765',
      splitPercentage: 50,
      payoutAmount: 0,
      agreementHash: 'SHA256-CK88219-LOCKED'
    }
  }
];

const DEFAULT_LEASES = [
  {
    leaseNumber: 'LS-2026-081',
    propertyTitle: 'Marina Bayfront Signature Penthouse',
    tenantName: 'David Miller',
    tenantPhone: '+971 55 991 2288',
    tenantEmail: 'david.miller@fintechglobal.com',
    ownerName: 'Hamdan Al-Maktoum',
    monthlyRent: 35000,
    securityDeposit: 70000,
    leaseStartDate: new Date('2024-01-01'),
    leaseEndDate: new Date('2025-01-01'),
    currency: 'AED',
    status: 'Active',
    ejariOrRegistrationNumber: 'EJARI-2024-881290',
    rentPaymentFrequency: 'Quarterly',
    arrearsAmount: 0,
    nextRentDueDate: new Date(Date.now() + 25 * 86400000),
    workOrdersCount: 1
  },
  {
    leaseNumber: 'LS-2026-094',
    propertyTitle: 'Cyber Heights Grade-A Commercial Floor',
    tenantName: 'FinTech Innovations Pvt Ltd',
    tenantPhone: '+91 98100 88221',
    tenantEmail: 'admin@fintechinnovations.in',
    ownerName: 'Sunil Mittal',
    monthlyRent: 320000,
    securityDeposit: 1920000,
    leaseStartDate: new Date('2023-08-01'),
    leaseEndDate: new Date('2026-07-31'),
    currency: 'INR',
    status: 'Active',
    ejariOrRegistrationNumber: 'REG-GUR-2023-44102',
    rentPaymentFrequency: 'Monthly',
    arrearsAmount: 0,
    nextRentDueDate: new Date(Date.now() + 5 * 86400000),
    workOrdersCount: 2,
    agreementType: 'Leave & License (11 Months)',
    annualEscalationPercentage: 7,
    escalatedNewRent: 342400,
    renewalStatus: 'Renewal Reminder Sent',
    policeVerificationStatus: 'Completed',
    brokerRenewalCommission: 160000,
    stampDutyRegistrationPaid: true,
    renewalReminderSentAt: new Date(Date.now() - 2 * 86400000)
  }
];

const DEFAULT_SOCIETIES = [
  {
    societyName: 'Shri Ganesh Co-op Housing Society Ltd',
    societyRegistrationNumber: 'BOM/HSG/2910/1982',
    location: '14th Road, Khar West',
    city: 'Mumbai',
    totalMembers: 48,
    consentedMembers: 44,
    consentPercentage: 91.6,
    plotAreaSqMtrs: 2200,
    existingBuiltUpSqFt: 28500,
    baseFSI: 2.0,
    sanctionableFSI: 3.2,
    totalSaleableComponentSqFt: 46500,
    minimumCarpetEntitlementPct: 35,
    hardshipAllowancePerSqFtMonth: 85,
    corpusFundPerMember: 2500000,
    status: 'DA Executed',
    members: [
      { flatNumber: '101', memberName: 'Suresh Patil', existingCarpetSqFt: 650, entitledCarpetSqFt: 877, hasConsented: true },
      { flatNumber: '102', memberName: 'Meena Deshmukh', existingCarpetSqFt: 720, entitledCarpetSqFt: 972, hasConsented: true },
      { flatNumber: '201', memberName: 'Anand Kulkarni', existingCarpetSqFt: 650, entitledCarpetSqFt: 877, hasConsented: true },
      { flatNumber: '202', memberName: 'Ravi Merchant', existingCarpetSqFt: 750, entitledCarpetSqFt: 1012, hasConsented: false }
    ]
  }
];

// ── SEEDING ENDPOINT ─────────────────────────────────────────────────────────

const seedingInFlight = new Map<string, Promise<void>>();

const handleSeedMock = async (req: Request, res: Response, forcedVertical?: 'developer_os' | 'broker_os') => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const rawSize = req.query.size ?? req.body?.size;
    const size = normalizeDemoSize(rawSize, 'medium');
    const reset =
      req.query.reset === 'true' ||
      req.body?.reset === true ||
      rawSize !== undefined;
    const targetVertical = forcedVertical || resolveReVertical(req);

    const existingJob = seedingInFlight.get(tenantId);
    if (existingJob) await existingJob;

    const job = (async () => {
      if (targetVertical === 'developer_os') {
        await seedDeveloperDataset(tenantId, size, reset);
      } else if (targetVertical === 'broker_os') {
        await seedBrokerDataset(tenantId, size, reset);
      } else {
        await seedDeveloperDataset(tenantId, size, reset);
        await seedBrokerDataset(tenantId, size, reset);
      }
    })();

    seedingInFlight.set(tenantId, job);
    try {
      await job;
    } finally {
      seedingInFlight.delete(tenantId);
    }

    if (!targetVertical || targetVertical === 'developer_os') {
      systemLogService.logInfo(
        'REAL_ESTATE',
        'REAL_ESTATE_MOCK_SEEDED',
        `Seeded ${size} Developer OS portfolio, milestones, and inventory units.`,
        {
          tenantId,
          vertical: 'developer_os',
          req,
          details: { reset, size }
        }
      );
    }
    if (!targetVertical || targetVertical === 'broker_os') {
      systemLogService.logInfo(
        'REAL_ESTATE',
        'REAL_ESTATE_MOCK_SEEDED',
        `Seeded ${size} Broker OS buyer leads, deal room, and commissions.`,
        {
          tenantId,
          vertical: 'broker_os',
          req,
          details: { reset, size }
        }
      );
    }

    res.json({
      success: true,
      size,
      vertical: targetVertical || 'all',
      message: `${targetVertical === 'broker_os' ? 'Broker OS' : targetVertical === 'developer_os' ? 'Developer OS' : 'Real Estate OS'} (${size}) demo dataset loaded.`
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
};

const requireRealEstateAdmin = requireRole('TENANT_ADMIN', 'SUPER_ADMIN');

router.get('/seed-mock', (req, res) => handleSeedMock(req, res));
router.post('/seed-mock', requireRealEstateAdmin, (req, res) => handleSeedMock(req, res));
router.get('/developer/seed-mock', (req, res) => handleSeedMock(req, res, 'developer_os'));
router.post('/developer/seed-mock', requireRealEstateAdmin, (req, res) => handleSeedMock(req, res, 'developer_os'));
router.get('/broker/seed-mock', (req, res) => handleSeedMock(req, res, 'broker_os'));
router.post('/broker/seed-mock', requireRealEstateAdmin, (req, res) => handleSeedMock(req, res, 'broker_os'));

// Auto-seed helper (strictly isolated to single tenantId + concurrency locked)
const ensureSeeded = async (tenantId: string) => {
  const inflight = seedingInFlight.get(tenantId);
  if (inflight) {
    await inflight;
    return;
  }

  const runSeed = async () => {
    const [smallDev, smallBrk, projCount, propCount] = await Promise.all([
      isSmallSeedMode(tenantId, 'developer_os'),
      isSmallSeedMode(tenantId, 'broker_os'),
      RealEstateProject.countDocuments({ tenantId, vertical: { $ne: 'broker_os' } }),
      RealEstateProperty.countDocuments({ tenantId })
    ]);

    if (projCount === 0 && !smallDev) {
      await seedDeveloperDataset(tenantId, 'medium', false);
    }
    if (propCount === 0 && !smallBrk) {
      await seedBrokerDataset(tenantId, 'medium', false);
    } else if (!smallBrk) {
      await ensureBrokerModulesSeeded(tenantId);
    }
    if (!smallDev) {
      await ensureDeveloperModulesSeeded(tenantId);
    }
  };

  const p = runSeed();
  seedingInFlight.set(tenantId, p);
  try {
    await p;
  } finally {
    seedingInFlight.delete(tenantId);
  }
};

// ── 1. DASHBOARD & KPIS ──────────────────────────────────────────────────────

router.get('/kpis', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureSeeded(tenantId);

    const activeVertical = resolveReVertical(req) || 'developer_os';
    const vertFilter = buildVerticalMatch(activeVertical);

    const [leads, units, deals, visits, demands, snags, cps] = await Promise.all([
      RealEstateLead.find({ tenantId, ...vertFilter }),
      RealEstateUnit.find({ tenantId, ...vertFilter }),
      RealEstateDeal.find({ tenantId, ...vertFilter }),
      RealEstateSiteVisit.find({ tenantId, ...vertFilter }),
      RealEstateDemand.find({ tenantId, ...vertFilter }),
      RealEstateSnag.find({ tenantId, ...vertFilter, status: { $ne: 'Verified Closed' } }),
      RealEstateChannelPartner.countDocuments({ tenantId, verificationStatus: 'Verified' })
    ]);

    const activeLeadsCount = leads.filter(l => l.stage !== 'Lost' && l.stage !== 'Booked').length;
    const unitsAvailableCount = units.filter(u => u.status === 'Available').length;
    const unitsBookedCount = units.filter(u => u.status === 'Booked' || u.status === 'Sold').length;
    const totalPipelineValue = deals.reduce((acc, d) => acc + (d.dealValue || 0), 0);
    const grossCommissionEarned = deals.reduce((acc, d) => acc + (d.grossCommission || 0), 0);
    const escrowCollected = demands.reduce((acc, d) => acc + (d.paidAmount || 0), 0);

    res.json({
      success: true,
      kpis: {
        activeLeadsCount,
        unitsAvailableCount,
        unitsBookedCount,
        totalUnitsCount: units.length,
        totalPipelineValue,
        grossCommissionEarned,
        siteVisitsThisMonth: visits.length,
        salesVelocityUnitsPerMonth: unitsBookedCount > 0 ? Number((unitsBookedCount * 2.5).toFixed(1)) : 0,
        escrowProtectedBalance: Math.round(escrowCollected * 0.7),
        openSnagsCount: snags.length,
        verifiedChannelPartners: cps
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 2. LEADS / DEVELOPER CLIENTS CRUD & PIPELINE ─────────────────────────────

const ALLOWED_LEAD_FIELDS = [
  'vertical',
  'recordType',
  'customerId',
  'segments',
  'batchId',
  'batchName',
  'name',
  'fullName',
  'phone',
  'email',
  'country',
  'source',
  'stage',
  'score',
  'budgetMin',
  'budgetMax',
  'currency',
  'preferredType',
  'preferredLocations',
  'preferredCommunity',
  'preferredCity',
  'bedroomPreference',
  'propertyTypeInterest',
  'rating',
  'interestedProject',
  'channelPartnerName',
  'eoiAmount',
  'eoiReceiptNumber',
  'assignedAgent',
  'assignedAgentId',
  'assignedAgentName',
  'slaStatus',
  'slaDueAt',
  'nextFollowUpAt',
  'pipoInsight',
  'notes',
  'lastContactedAt'
] as const;

router.use('/', developerClientsRouter);
router.use('/', channelPartnerWorkspaceRouter);
router.use('/broker/front-office', brokerFrontOfficeRouter);
router.use('/broker/operations', brokerOperationsRouter);

router.get('/leads', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureSeeded(tenantId);

    const {
      search,
      stage,
      country,
      source,
      recordType,
      leadStatus,
      contactStatus,
      segment,
      assignedAgent,
      callMode,
      batchName,
      rating,
      deskScope
    } = req.query;
    const activeVertical = resolveReVertical(req);
    let activeContactLookup: { activeCustomerIds: Set<string>; activePhones: Set<string> } = {
      activeCustomerIds: new Set<string>(),
      activePhones: new Set<string>()
    };
    if (activeVertical === 'developer_os' || activeVertical === 'broker_os') {
      activeContactLookup = await syncUnlinkedContactsToDeveloperDatabase(tenantId, activeVertical).catch(() => ({
        activeCustomerIds: new Set<string>(),
        activePhones: new Set<string>()
      }));
    }

    const andClauses: any[] = [];
    if (activeVertical) {
      andClauses.push(buildVerticalMatch(activeVertical));
    }

    // Universal Database semantics:
    // - recordType === 'database' shows ALL clients (both not-in-leads & already-in-leads) for this vertical,
    //   optionally narrowed by `leadStatus` ('not_in_leads' | 'in_leads').
    // - recordType === 'lead' shows active Leads only.
    if (recordType === 'database') {
      if (leadStatus === 'not_in_leads') {
        andClauses.push({ recordType: 'database' });
      } else if (leadStatus === 'in_leads') {
        andClauses.push({ $or: [{ recordType: 'lead' }, { recordType: { $exists: false } }] });
      }
    } else if (recordType === 'lead' || (!recordType && activeVertical === 'developer_os')) {
      andClauses.push({ $or: [{ recordType: 'lead' }, { recordType: { $exists: false } }] });
    }

    if ((activeVertical === 'developer_os' || activeVertical === 'broker_os') && contactStatus && contactStatus !== 'all') {
      const activeIdsArr = Array.from(activeContactLookup.activeCustomerIds);
      const activePhonesArr = Array.from(activeContactLookup.activePhones);
      if (contactStatus === 'in_contacts') {
        andClauses.push({
          $or: [
            { customerId: { $in: activeIdsArr } },
            { phone: { $in: activePhonesArr } }
          ]
        });
      } else if (contactStatus === 'not_in_contacts') {
        andClauses.push({
          $and: [
            { $or: [{ customerId: { $exists: false } }, { customerId: null }, { customerId: '' }, { customerId: { $nin: activeIdsArr } }] },
            { phone: { $nin: activePhonesArr } }
          ]
        });
      }
    }

    const query: Record<string, any> = { tenantId };

    if (stage && stage !== 'all') query.stage = String(stage).slice(0, 40);
    if (country && country !== 'all') query.country = String(country).slice(0, 10);
    if (source && source !== 'all') query.source = String(source).slice(0, 40);
    if (segment && segment !== 'all') query.segments = String(segment).slice(0, 60);
    if (batchName && batchName !== 'all') query.batchName = String(batchName).slice(0, 100);
    if (rating && rating !== 'all') query.rating = String(rating).slice(0, 20);

    if (deskScope === 'my' && req.user) {
      const currentUser =
        req.user.userId && mongoose.Types.ObjectId.isValid(req.user.userId)
          ? await User.findById(req.user.userId).select('name email').lean()
          : null;
      const myClauses: any[] = [
        { assignedAgentName: { $exists: false } },
        { assignedAgentName: '' },
        { assignedAgentName: null }
      ];
      if (req.user.userId) myClauses.push({ assignedAgentId: String(req.user.userId) });
      if (currentUser?.name) myClauses.push({ assignedAgentName: String(currentUser.name).trim() });
      if (req.user.email) myClauses.push({ assignedAgentName: String(req.user.email).trim() });
      andClauses.push({ $or: myClauses });
    } else if (assignedAgent && assignedAgent !== 'all') {
      if (assignedAgent === 'unassigned') {
        andClauses.push({
          $or: [
            { assignedAgentName: { $exists: false } },
            { assignedAgentName: '' },
            { assignedAgentName: null }
          ]
        });
      } else {
        const safeAgent = String(assignedAgent).slice(0, 80);
        andClauses.push({
          $or: [{ assignedAgentName: safeAgent }, { assignedAgentId: safeAgent }]
        });
      }
    }

    if (callMode && callMode !== 'all') {
      if (callMode === 'twilio') {
        query.lastCallMode = 'twilio';
      } else if (callMode === 'manual') {
        query.lastCallMode = 'manual';
      } else if (callMode === 'called') {
        query.callCount = { $gt: 0 };
      } else if (callMode === 'uncalled') {
        andClauses.push({ $or: [{ callCount: { $exists: false } }, { callCount: 0 }] });
      } else if (callMode === 'overdue') {
        andClauses.push({
          nextFollowUpAt: { $lt: new Date() },
          stage: { $nin: ['Booked', 'Lost'] }
        });
      } else if (callMode === 'tat_breached') {
        andClauses.push({
          $or: [{ callCount: { $exists: false } }, { callCount: 0 }],
          createdAt: { $lt: new Date(Date.now() - 15 * 60000) },
          stage: { $nin: ['Booked', 'Lost'] }
        });
      }
    }

    if (search) {
      const safeSearch = escapeRegex(search);
      andClauses.push({
        $or: [
          { name: { $regex: safeSearch, $options: 'i' } },
          { fullName: { $regex: safeSearch, $options: 'i' } },
          { phone: { $regex: safeSearch, $options: 'i' } },
          { email: { $regex: safeSearch, $options: 'i' } },
          { interestedProject: { $regex: safeSearch, $options: 'i' } },
          { preferredCommunity: { $regex: safeSearch, $options: 'i' } },
          { batchName: { $regex: safeSearch, $options: 'i' } },
          { lastCallSummary: { $regex: safeSearch, $options: 'i' } }
        ]
      });
    }

    if (andClauses.length > 0) {
      query.$and = andClauses;
    }

    const baseScope: Record<string, any> = { tenantId };
    if (activeVertical) {
      Object.assign(baseScope, buildVerticalMatch(activeVertical));
    }

    const rawPage = Number(req.query.page || 1);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;
    const rawLimit = req.query.limit;
    const paginate = rawLimit !== undefined && rawLimit !== 'all';
    const limit = paginate
      ? Math.min(200, Math.max(1, Math.floor(Number(rawLimit) || 50)))
      : 0;

    const leadsQuery = RealEstateLead.find(query).sort({ updatedAt: -1 });
    if (paginate) {
      leadsQuery.skip((page - 1) * limit).limit(limit);
    }

    const [leads, totalMatching, allScopeDocs] = await Promise.all([
      leadsQuery,
      RealEstateLead.countDocuments(query),
      RealEstateLead.find(baseScope)
        .select('recordType customerId phone segments batchName assignedAgentName lastCallMode callCount nextFollowUpAt stage createdAt')
        .lean()
    ]);

    const isLeadInContacts = (doc: { customerId?: string; phone?: string }): boolean => {
      if (doc.customerId && activeContactLookup.activeCustomerIds.has(String(doc.customerId))) {
        return true;
      }
      const norm = normalizeClientPhone(doc.phone);
      return Boolean(norm && activeContactLookup.activePhones.has(norm));
    };

    const nowTs = Date.now();
    const tatCutoffTs = nowTs - 15 * 60000;
    let notInLeadsCount = 0;
    let notInContactsCount = 0;
    let leadsCount = 0;
    let unassignedLeadsCount = 0;
    let twilioCalledCount = 0;
    let manualCalledCount = 0;
    let overdueFollowUpsCount = 0;
    let tatBreachedCount = 0;
    const segmentCounts = new Map<string, number>();
    const batchSet = new Set<string>();

    for (const d of allScopeDocs as any[]) {
      const isDbOnly = d.recordType === 'database';
      if (isDbOnly) {
        notInLeadsCount++;
      } else {
        leadsCount++;
        if (!d.assignedAgentName) unassignedLeadsCount++;
        if (
          d.nextFollowUpAt &&
          new Date(d.nextFollowUpAt).getTime() < nowTs &&
          d.stage !== 'Booked' &&
          d.stage !== 'Lost'
        ) {
          overdueFollowUpsCount++;
        }
        if (
          Number(d.callCount || 0) === 0 &&
          d.stage !== 'Booked' &&
          d.stage !== 'Lost' &&
          d.createdAt &&
          new Date(d.createdAt).getTime() < tatCutoffTs
        ) {
          tatBreachedCount++;
        }
      }
      if ((activeVertical === 'developer_os' || activeVertical === 'broker_os') && !isLeadInContacts(d)) {
        notInContactsCount++;
      }
      if (d.lastCallMode === 'twilio') twilioCalledCount++;
      if (d.lastCallMode === 'manual') manualCalledCount++;
      if (d.batchName) batchSet.add(d.batchName);
      if (Array.isArray(d.segments)) {
        for (const seg of d.segments) {
          const clean = String(seg || '').trim();
          if (clean) segmentCounts.set(clean, (segmentCounts.get(clean) || 0) + 1);
        }
      }
    }

    const databaseCount = allScopeDocs.length; // Universal Database includes every client
    const enrichedLeads =
      activeVertical === 'developer_os' || activeVertical === 'broker_os'
        ? leads.map((l: any) => {
            const plain = typeof l.toObject === 'function' ? l.toObject() : l;
            return { ...plain, inContacts: isLeadInContacts(plain) };
          })
        : leads;

    res.json({
      success: true,
      leads: enrichedLeads,
      pagination: {
        page,
        limit: paginate ? limit : totalMatching || leads.length,
        total: totalMatching,
        totalPages: paginate ? Math.max(1, Math.ceil(totalMatching / limit)) : 1
      },
      summary: {
        databaseCount,
        notInLeadsCount,
        notInContactsCount,
        leadsCount,
        unassignedLeadsCount,
        twilioCalledCount,
        manualCalledCount,
        overdueFollowUpsCount,
        tatBreachedCount,
        segments: Array.from(segmentCounts.entries())
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count),
        batches: Array.from(batchSet).sort()
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/leads', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields<any>(req.body, ALLOWED_LEAD_FIELDS);
    clean.vertical = clean.vertical || resolveReVertical(req) || 'developer_os';
    clean.recordType = clean.recordType === 'database' ? 'database' : 'lead';
    if (!clean.name && clean.fullName) clean.name = clean.fullName;
    if (!clean.fullName && clean.name) clean.fullName = clean.name;
    if (clean.phone) {
      clean.phone = normalizeClientPhone(clean.phone) || clean.phone;
    }
    if (clean.segments !== undefined) {
      clean.segments = normalizeSegmentsList(clean.segments);
    }
    clean.score = clampNumber(clean.score, 0, 100, 75);
    clean.budgetMin = clampNumber(clean.budgetMin, 0, 100000000000, 0);
    clean.budgetMax = clampNumber(clean.budgetMax, clean.budgetMin, 100000000000, clean.budgetMin);
    if (clean.eoiAmount !== undefined) {
      clean.eoiAmount = clampNumber(clean.eoiAmount, 0, 1000000000, 0);
    }

    // Duplicate phone guard for Developer OS & Channel Partner OS clients
    const duplicateStrategy = req.body?.duplicateStrategy === 'merge' ? 'merge' : 'reject';
    const isClientsVertical = clean.vertical === 'developer_os' || clean.vertical === 'broker_os';
    if (isClientsVertical && clean.phone) {
      const digits = String(clean.phone).replace(/[^0-9]/g, '');
      const tail10 = digits.length >= 10 ? digits.slice(-10) : digits;
      const existing = await RealEstateLead.findOne({
        tenantId,
        ...buildVerticalMatch(clean.vertical),
        $and: [
          {
            $or: [
              { phone: clean.phone },
              ...(tail10 ? [{ phone: { $regex: `${tail10}$` } }] : [])
            ]
          }
        ]
      });

      if (existing) {
        if (duplicateStrategy === 'merge') {
          if (clean.name) {
            existing.name = clean.name;
            existing.fullName = clean.name;
          }
          if (clean.email) existing.email = clean.email;
          if (clean.interestedProject) existing.interestedProject = clean.interestedProject;
          if (clean.notes) existing.notes = clean.notes;
          if (clean.recordType === 'lead') existing.recordType = 'lead';
          if (clean.assignedAgentName) existing.assignedAgentName = clean.assignedAgentName;
          if (clean.assignedAgentId) existing.assignedAgentId = clean.assignedAgentId;
          if (Array.isArray(clean.segments) && clean.segments.length > 0) {
            existing.segments = normalizeSegmentsList([...(existing.segments || []), ...clean.segments]);
          }
          await existing.save();
          await syncDeveloperLeadToCustomer(existing, {
            createIfMissing: true,
            syncTagsReplace: false
          }).catch(() => null);
          await broadcastRealtimeEvent(tenantId, 'clients:updated', {
            action: 'merged',
            leadId: existing._id.toString()
          });
          return res.status(200).json({ success: true, merged: true, lead: existing });
        }

        return res.status(409).json({
          success: false,
          code: 'DUPLICATE_CLIENT',
          error: `A client with phone ${clean.phone} already exists (${existing.name} in ${
            existing.recordType === 'database' ? 'Database' : 'Leads'
          }).`,
          existingLead: existing
        });
      }
    }

    // Optional atomic Round-Robin auto-assign for newly created leads
    if (
      isClientsVertical &&
      clean.recordType === 'lead' &&
      !clean.assignedAgentName &&
      req.body?.autoAssignRoundRobin
    ) {
      const users = mongoose.Types.ObjectId.isValid(tenantId)
        ? await User.find({
            tenantId: new mongoose.Types.ObjectId(tenantId),
            isActive: true,
            role: { $in: ['TENANT_ADMIN', 'AGENT'] }
          })
            .select('name email isOnline')
            .sort({ name: 1 })
            .lean()
        : [];
      const roster =
        users.length > 0
          ? users.map((u) => ({
              id: String(u._id),
              name: String(u.name || u.email || 'Sales Advisor').trim(),
              isOnline: Boolean(u.isOnline)
            }))
          : [
              { id: 'roster:Arjun Deshmukh', name: 'Arjun Deshmukh', isOnline: true },
              { id: 'roster:Priya Sethi', name: 'Priya Sethi', isOnline: true },
              { id: 'roster:Tariq Al-Sayed', name: 'Tariq Al-Sayed', isOnline: true }
            ];
      const [allocated] = await allocateRoundRobinStaff(tenantId, roster, 1, {
        onlineOnly: Boolean(req.body?.roundRobinOnlineOnly)
      });
      if (allocated) {
        clean.assignedAgentName = allocated.name;
        if (allocated.id && mongoose.Types.ObjectId.isValid(allocated.id)) {
          clean.assignedAgentId = allocated.id;
        }
      }
    }

    const lead = new RealEstateLead({ ...clean, tenantId });
    await lead.save();

    // Sync to Contacts unless caller explicitly opted into Database-only (`addToContacts: false`)
    const shouldAddToContacts = req.body?.addToContacts !== false || lead.recordType !== 'database';
    if (isClientsVertical && shouldAddToContacts) {
      await syncDeveloperLeadToCustomer(lead, {
        createIfMissing: true,
        syncTagsReplace: true
      }).catch(() => null);
    }

    await broadcastRealtimeEvent(tenantId, 'clients:updated', {
      action: 'created',
      leadId: lead._id.toString()
    });

    res.status(201).json({ success: true, lead });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/leads/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'lead ID')) return;

    const clean = pickFields<any>(req.body, ALLOWED_LEAD_FIELDS);
    if (clean.phone) clean.phone = normalizeClientPhone(clean.phone) || clean.phone;
    if (clean.segments !== undefined) clean.segments = normalizeSegmentsList(clean.segments);
    if (clean.score !== undefined) clean.score = clampNumber(clean.score, 0, 100, 75);
    if (clean.budgetMin !== undefined) clean.budgetMin = clampNumber(clean.budgetMin, 0, 100000000000, 0);
    if (clean.budgetMax !== undefined) clean.budgetMax = clampNumber(clean.budgetMax, 0, 100000000000, 0);
    if (clean.eoiAmount !== undefined) clean.eoiAmount = clampNumber(clean.eoiAmount, 0, 1000000000, 0);

    const lead = await RealEstateLead.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!lead) return res.status(404).json({ success: false, error: 'Lead not found' });

    if (lead.vertical === 'developer_os' || lead.vertical === 'broker_os') {
      await syncDeveloperLeadToCustomer(lead, {
        createIfMissing: false,
        syncTagsReplace: clean.segments !== undefined
      }).catch(() => null);
    }

    res.json({ success: true, lead });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.post('/leads/:id/activity', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'lead ID')) return;

    const lead = await RealEstateLead.findOne({ _id: req.params.id, tenantId });
    if (!lead) return res.status(404).json({ success: false, error: 'Lead not found' });

    const allowedTypes = ['Note', 'Call', 'WhatsApp', 'Site Visit', 'EOI Token', 'Recovery Nudge'];
    const activityType = allowedTypes.includes(req.body?.type) ? req.body.type : 'Note';
    const summary = String(req.body?.summary || '').trim().slice(0, 600);
    if (!summary) {
      return res.status(400).json({ success: false, error: 'Activity summary is required.' });
    }

    lead.activities = lead.activities || [];
    lead.activities.push({
      type: activityType,
      summary,
      actor: String(req.body?.actor || req.user?.email || 'Sales Desk').slice(0, 80),
      createdAt: new Date()
    });
    lead.lastContactedAt = new Date();
    lead.slaStatus = 'healthy';

    if (activityType === 'EOI Token') {
      const eoiAmount = clampNumber(req.body?.eoiAmount, 1000, 500000000, 500000);
      lead.eoiAmount = (lead.eoiAmount || 0) + eoiAmount;
      lead.eoiReceiptNumber = String(req.body?.eoiReceiptNumber || `EOI-${Date.now().toString().slice(-6)}`).slice(0, 40);
      if (lead.stage === 'New' || lead.stage === 'Contacted') {
        lead.stage = 'Negotiation';
      }
      lead.score = Math.min(100, Math.max(lead.score || 0, 92));
    }

    await lead.save();
    res.status(201).json({ success: true, lead });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/leads/:id', requireRealEstateAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'lead ID')) return;

    const deleted = await RealEstateLead.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) return res.status(404).json({ success: false, error: 'Lead not found' });

    // One-way cascade: deleting from Developer Database also removes from Contacts
    if (deleted.vertical === 'developer_os' || !deleted.vertical) {
      await softDeleteLinkedContactsForLeads(tenantId, [deleted]).catch(() => 0);
    }

    res.json({ success: true, message: 'Lead deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 3. PROPERTIES CRUD ───────────────────────────────────────────────────────

const ALLOWED_PROPERTY_FIELDS = [
  'title',
  'propertyCode',
  'country',
  'city',
  'community',
  'address',
  'propertyType',
  'listingType',
  'bedrooms',
  'bathrooms',
  'builtUpAreaSqFt',
  'carpetAreaSqFt',
  'plotAreaSqFt',
  'price',
  'currency',
  'pricePerSqFt',
  'status',
  'images',
  'permitNumber',
  'furnishingStatus',
  'featured',
  'portalSyndication',
  'inventoryCategory',
  'ownerDetails',
  'developerDetails',
  'coBrokingDetails',
  'floorPlanUrl',
  'videoWalkthroughUrl',
  'virtualTour360Url',
  'locationCoordinates',
  'proximityMatrix',
  'architecturalSpecs',
  'vastu',
  'parkingType',
  'parkingSlotsCount',
  'circleRatePerSqFt',
  'isOcReceived',
  'legalDocuments',
  'tenPointChecklist',
  'folderId',
  'category',
  'isPublicHidden',
  'areaUnit',
  'landAreaValue',
  'surveyNumber',
  'naStatus',
  'camPerSqFt'
] as const;

router.get('/properties', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureSeeded(tenantId);

    const { search, country, propertyType, status } = req.query;
    const query: Record<string, any> = { tenantId };

    if (country && country !== 'all') query.country = String(country).slice(0, 10);
    if (propertyType && propertyType !== 'all') query.propertyType = String(propertyType).slice(0, 40);
    if (status && status !== 'all') query.status = String(status).slice(0, 40);
    if (search) {
      const safe = escapeRegex(search);
      query.$or = [
        { title: { $regex: safe, $options: 'i' } },
        { community: { $regex: safe, $options: 'i' } },
        { city: { $regex: safe, $options: 'i' } }
      ];
    }

    const properties = await RealEstateProperty.find(query).sort({ createdAt: -1 });
    res.json({ success: true, properties });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/properties', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields<any>(req.body, ALLOWED_PROPERTY_FIELDS);
    clean.price = clampNumber(clean.price, 0, 100000000000, 0);
    const property = new RealEstateProperty({ ...clean, tenantId });
    await property.save();
    res.status(201).json({ success: true, property });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/properties/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'property ID')) return;

    const clean = pickFields<any>(req.body, ALLOWED_PROPERTY_FIELDS);
    if (clean.price !== undefined) clean.price = clampNumber(clean.price, 0, 100000000000, 0);
    if (clean.portalSyndication && typeof clean.portalSyndication === 'object' && !Array.isArray(clean.portalSyndication)) {
      const synd = clean.portalSyndication as Record<string, unknown>;
      delete clean.portalSyndication;
      for (const flagKey of ['ninetyNineAcres', 'magicBricks', 'propertyFinder', 'bayut'] as const) {
        if (typeof synd[flagKey] === 'boolean') {
          clean[`portalSyndication.${flagKey}`] = synd[flagKey];
        }
      }
    }

    const updateDoc: Record<string, any> = {};
    if (req.body?.vastu === null) {
      delete clean.vastu;
      updateDoc.$unset = { vastu: 1 };
    } else if (typeof req.body?.vastuShowOnPublic === 'boolean') {
      delete clean.vastu;
      clean['vastu.showOnPublic'] = req.body.vastuShowOnPublic;
    }
    updateDoc.$set = clean;

    const property = await RealEstateProperty.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      updateDoc,
      { new: true, runValidators: true }
    );
    if (!property) return res.status(404).json({ success: false, error: 'Property not found' });
    res.json({ success: true, property });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/properties/:id', requireRealEstateAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'property ID')) return;

    const deleted = await RealEstateProperty.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) return res.status(404).json({ success: false, error: 'Property not found' });
    await RealEstateDirectory.updateMany(
      { tenantId, linkedPropertyIds: req.params.id },
      { $pull: { linkedPropertyIds: req.params.id } }
    );
    res.json({ success: true, message: 'Property removed' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 4. DEVELOPER PROJECTS CRUD & FEASIBILITY ─────────────────────────────────

const ALLOWED_PROJECT_FIELDS = [
  'name',
  'slug',
  'projectCode',
  'developerName',
  'country',
  'city',
  'location',
  'reraNumber',
  'projectType',
  'launchDate',
  'completionDate',
  'status',
  'totalUnits',
  'availableUnits',
  'totalLandAreaAcres',
  'permissibleFsi',
  'buildableLandPct',
  'openSpacePct',
  'grossDevelopmentValue',
  'estimatedConstructionCost',
  'projectedProfitMargin',
  'phases',
  'heroImage',
  'locationCoordinates',
  'proximityMatrix',
  'masterAssets',
  'neighborhoodProfile',
  'statutoryApprovals',
  'taxOverrides',
  'isPublicHidden',
  'corporateMeta',
  'agriculturalMeta'
] as const;

router.get('/projects', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureSeeded(tenantId);

    const { country, status, search } = req.query;
    const vertical = resolveReVertical(req) || 'developer_os';
    const query: Record<string, any> = { tenantId, ...buildVerticalMatch(vertical) };
    if (country && country !== 'all') query.country = String(country).slice(0, 10);
    if (status && status !== 'all') query.status = String(status).slice(0, 40);
    if (search) {
      const safe = escapeRegex(search);
      query.$or = [
        { name: { $regex: safe, $options: 'i' } },
        { projectCode: { $regex: safe, $options: 'i' } },
        { location: { $regex: safe, $options: 'i' } },
        { reraNumber: { $regex: safe, $options: 'i' } }
      ];
    }

    const projects = await RealEstateProject.find(query).sort({ createdAt: -1 });
    res.json({ success: true, projects });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/projects', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields<any>(req.body, ALLOWED_PROJECT_FIELDS);
    clean.totalUnits = clampNumber(clean.totalUnits, 1, 100000, 100);
    clean.availableUnits = clampNumber(clean.availableUnits, 0, clean.totalUnits, clean.totalUnits);
    clean.grossDevelopmentValue = clampNumber(clean.grossDevelopmentValue, 0, 1000000000000, 0);
    clean.estimatedConstructionCost = clampNumber(clean.estimatedConstructionCost, 0, 1000000000000, 0);
    if (!clean.launchDate) clean.launchDate = new Date();
    if (!clean.completionDate) clean.completionDate = new Date(Date.now() + 365 * 86400000);
    if (!clean.slug && clean.name) {
      clean.slug = String(clean.name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    }

    const vertical = req.body?.vertical === 'broker_os' ? 'broker_os' : 'developer_os';
    const project = new RealEstateProject({ ...clean, tenantId, vertical });
    await project.save();
    await ensureDirectoriesSynced(tenantId, vertical === 'broker_os' ? 'broker' : 'developer');
    systemLogService.logInfo('REAL_ESTATE', 'PROJECT_CREATED', `Created RERA project "${project.name}" (${project.totalUnits} units).`, {
      tenantId,
      vertical,
      req,
      target: { type: 'project', id: project._id.toString(), name: project.name }
    });
    res.status(201).json({ success: true, project });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/projects/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'project ID')) return;

    const clean = pickFields<any>(req.body, ALLOWED_PROJECT_FIELDS);
    if (clean.totalUnits !== undefined) clean.totalUnits = clampNumber(clean.totalUnits, 1, 100000, 100);
    if (clean.availableUnits !== undefined) {
      clean.availableUnits = clampNumber(clean.availableUnits, 0, clean.totalUnits ?? 100000, 0);
    }
    if (clean.grossDevelopmentValue !== undefined) {
      clean.grossDevelopmentValue = clampNumber(clean.grossDevelopmentValue, 0, 1000000000000, 0);
    }
    if (clean.estimatedConstructionCost !== undefined) {
      clean.estimatedConstructionCost = clampNumber(clean.estimatedConstructionCost, 0, 1000000000000, 0);
    }

    const project = await RealEstateProject.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!project) return res.status(404).json({ success: false, error: 'Project not found' });
    const projScope = project.vertical === 'broker_os' ? 'broker' : 'developer';
    if (project.vertical === 'broker_os') {
      await RealEstateMandate.updateMany(
        { tenantId, vertical: 'broker_os', projectId: project._id.toString() },
        {
          $set: {
            projectName: project.name,
            developerName: project.developerName,
            reraNumber: project.reraNumber
          }
        }
      );
    }
    await ensureDirectoriesSynced(tenantId, projScope);
    systemLogService.logInfo('REAL_ESTATE', 'PROJECT_UPDATED', `Updated RERA project "${project.name}".`, {
      tenantId,
      vertical: project.vertical === 'broker_os' ? 'broker_os' : 'developer_os',
      req,
      target: { type: 'project', id: project._id.toString(), name: project.name }
    });
    res.json({ success: true, project });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/projects/:id', requireRealEstateAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'project ID')) return;

    const deleted = await RealEstateProject.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) return res.status(404).json({ success: false, error: 'Project not found' });
    await Promise.all([
      RealEstateDirectory.deleteMany({ tenantId, projectId: deleted._id.toString() }),
      ...(deleted.vertical === 'broker_os'
        ? [RealEstateMandate.deleteMany({ tenantId, vertical: 'broker_os', projectId: deleted._id.toString() })]
        : []),
      RealEstateUnit.updateMany(
        { tenantId, $or: [{ projectId: deleted._id.toString() }, { projectId: deleted.projectCode }] },
        { $set: { folderId: null } }
      )
    ]);
    systemLogService.logWarn('REAL_ESTATE', 'PROJECT_DELETED', `Archived/removed project "${deleted.name || req.params.id}".`, {
      tenantId,
      vertical: deleted.vertical === 'broker_os' ? 'broker_os' : 'developer_os',
      req,
      target: { type: 'project', id: req.params.id, name: deleted.name }
    });
    res.json({ success: true, message: 'Project removed' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Feasibility calculation endpoint (bounds-clamped)
router.post('/calculate-feasibility', (req: Request, res: Response) => {
  try {
    const plotAreaSqMtrs = clampNumber(req.body?.plotAreaSqMtrs, 50, 10000000, 3000);
    const permissibleFSI = clampNumber(req.body?.permissibleFSI, 0.2, 25, 3.0);
    const avgSellingRatePerSqFt = clampNumber(req.body?.avgSellingRatePerSqFt, 100, 1000000, 25000);
    const constructionCostPerSqFt = clampNumber(req.body?.constructionCostPerSqFt, 100, 500000, 4500);
    const approvalCostPercent = clampNumber(req.body?.approvalCostPercent, 0, 50, 8);
    const loadingPercent = clampNumber(req.body?.loadingPercent, 0, 60, 25);

    const plotAreaSqFt = plotAreaSqMtrs * 10.7639;
    const totalBuiltUpAreaSqFt = Math.round(plotAreaSqFt * permissibleFSI);
    const saleableAreaSqFt = Math.round(totalBuiltUpAreaSqFt * (1 + loadingPercent / 100));

    const grossDevelopmentValue = Math.round(saleableAreaSqFt * avgSellingRatePerSqFt);
    const baseConstructionCost = Math.round(totalBuiltUpAreaSqFt * constructionCostPerSqFt);
    const approvalAndStatutoryCost = Math.round(baseConstructionCost * (approvalCostPercent / 100));
    const totalDevelopmentCost = baseConstructionCost + approvalAndStatutoryCost;
    const projectedProfit = grossDevelopmentValue - totalDevelopmentCost;
    const profitMarginPct = grossDevelopmentValue > 0 ? Number(((projectedProfit / grossDevelopmentValue) * 100).toFixed(1)) : 0;

    res.json({
      success: true,
      calculation: {
        plotAreaSqFt: Math.round(plotAreaSqFt),
        totalBuiltUpAreaSqFt,
        saleableAreaSqFt,
        grossDevelopmentValue,
        baseConstructionCost,
        approvalAndStatutoryCost,
        totalDevelopmentCost,
        projectedProfit,
        profitMarginPct
      }
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 5. INVENTORY & COST SHEET ENGINE ─────────────────────────────────────────

const ALLOWED_UNIT_FIELDS = [
  'projectId',
  'projectName',
  'projectSlug',
  'unitNumber',
  'slug',
  'tower',
  'floor',
  'unitType',
  'carpetAreaSqFt',
  'superBuiltUpSqFt',
  'balconyAreaSqFt',
  'orientation',
  'facing',
  'scenicViews',
  'baseRatePerSqFt',
  'floorRisePerSqFt',
  'plcCharge',
  'carParkingCost',
  'parkingType',
  'parkingSlotsCount',
  'circleRatePerSqFt',
  'isOcReceived',
  'totalAgreementValue',
  'currency',
  'status',
  'vastu',
  'comparativeInsights',
  'pricingDetails',
  'assets',
  'salesContact',
  'folderId',
  'isPublicHidden',
  'areaUnit',
  'landAreaValue',
  'surveyNumber',
  'naStatus',
  'camPerSqFt',
  'monthlyLeaseRent'
] as const;

router.get('/units/:id/share-preview', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'unit ID')) return;

    const unit = await RealEstateUnit.findOne({ _id: req.params.id, tenantId });
    if (!unit) return res.status(404).json({ success: false, error: 'Unit not found' });

    const project = await RealEstateProject.findOne({
      tenantId,
      $or: [{ projectCode: unit.projectId }, { name: unit.projectName }]
    });

    const host = req.get('host') || 'localhost:3000';
    const protocol = req.protocol === 'https' || host.includes('tharo') ? 'https' : 'http';
    const projectSlug = project?.slug || (unit.projectName || 'project').toLowerCase().replace(/\s+/g, '-');

    const publicUrl = `${protocol}://${host}/p/${projectSlug}/${unit.unitNumber}`;

    const formattedPrice = unit.currency === 'AED'
      ? `AED ${(unit.totalAgreementValue / 1000000).toFixed(2)}M`
      : `₹ ${(unit.totalAgreementValue / 10000000).toFixed(2)} Cr`;

    const shareMessage = `🏛️ *${unit.projectName} · Unit ${unit.unitNumber}*
✨ *${unit.unitType}* | ${unit.carpetAreaSqFt.toLocaleString()} sq.ft Usable Carpet
📍 ${project?.location || 'Prime Location'}
💰 *${formattedPrice}* (All-Inclusive Verified Pricing)

🧭 *${unit.vastu?.isCompliant ? `${unit.vastu.complianceScore}% Vastu Compliant` : 'Premium Orientation'}* (${unit.facing})
🚆 *${project?.proximityMatrix?.[0]?.name || 'Transit Hub'} · ${project?.proximityMatrix?.[0]?.distance || 'Walking distance'}*

Tap below to view the interactive Airbnb-style 3D gallery, verified floor plans, and distance matrix:
👉 ${publicUrl}`;

    res.json({
      success: true,
      publicUrl,
      shareMessage,
      whatsappShareUrl: `https://api.whatsapp.com/send?text=${encodeURIComponent(shareMessage)}`
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/inventory', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureSeeded(tenantId);

    // Lazily expire stale timed holds in DB so grid reflects true live availability
    await RealEstateUnit.updateMany(
      { tenantId, vertical: { $ne: 'broker_os' }, status: 'Held', holdExpiresAt: { $lte: new Date() } },
      { $set: { status: 'Available' }, $unset: { heldByBuyerName: '', heldByAgentName: '', holdExpiresAt: '' } }
    );

    const { projectId, projectName, tower, status, search } = req.query;
    const query: Record<string, any> = { tenantId, vertical: { $ne: 'broker_os' } };

    if (projectId && projectId !== 'all') query.projectId = String(projectId).slice(0, 60);
    if (projectName && projectName !== 'all') query.projectName = String(projectName).slice(0, 120);
    if (tower && tower !== 'all') query.tower = String(tower).slice(0, 80);
    if (status && status !== 'all') query.status = String(status).slice(0, 30);
    if (search) {
      const safe = escapeRegex(search);
      query.$or = [
        { unitNumber: { $regex: safe, $options: 'i' } },
        { projectName: { $regex: safe, $options: 'i' } },
        { tower: { $regex: safe, $options: 'i' } },
        { unitType: { $regex: safe, $options: 'i' } }
      ];
    }

    const units = await RealEstateUnit.find(query).sort({ floor: -1, unitNumber: 1 });
    res.json({ success: true, units });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/inventory', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields<any>(req.body, ALLOWED_UNIT_FIELDS);
    clean.floor = clampNumber(clean.floor, 0, 200, 1);
    clean.carpetAreaSqFt = clampNumber(clean.carpetAreaSqFt, 50, 100000, 1000);
    clean.superBuiltUpSqFt = clampNumber(clean.superBuiltUpSqFt, clean.carpetAreaSqFt, 200000, Math.round(clean.carpetAreaSqFt * 1.3));
    clean.baseRatePerSqFt = clampNumber(clean.baseRatePerSqFt, 100, 1000000, 25000);
    clean.floorRisePerSqFt = clampNumber(clean.floorRisePerSqFt, 0, 100000, 100);
    clean.plcCharge = clampNumber(clean.plcCharge, 0, 100000000, 0);
    clean.carParkingCost = clampNumber(clean.carParkingCost, 0, 50000000, 0);
    const computedAgreement =
      clean.carpetAreaSqFt * (clean.baseRatePerSqFt + Math.max(0, clean.floor - 1) * clean.floorRisePerSqFt) +
      clean.plcCharge +
      clean.carParkingCost;
    clean.totalAgreementValue = clampNumber(clean.totalAgreementValue, 0, 100000000000, Math.round(computedAgreement));

    if (!clean.slug && clean.unitNumber) {
      clean.slug = `unit-${String(clean.unitNumber).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    }

    const unitVertical = req.body?.vertical === 'broker_os' ? 'broker_os' : 'developer_os';
    const unit = new RealEstateUnit({ ...clean, tenantId, vertical: unitVertical });
    await unit.save();
    if (unitVertical === 'broker_os') {
      await ensureDirectoriesSynced(tenantId, 'broker');
    }
    systemLogService.logInfo('REAL_ESTATE', 'UNIT_CREATED', `Added inventory unit ${unit.unitNumber} in ${unit.projectName || 'Project'}.`, {
      tenantId,
      vertical: unitVertical,
      req,
      target: { type: 'unit', id: unit._id.toString(), name: unit.unitNumber }
    });
    res.status(201).json({ success: true, unit });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// Bulk Tower Floor/Series Unit Generator (Sell.do Stacking Grid Builder)
router.post('/inventory/bulk-generate', requireRealEstateAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const projectId = String(req.body?.projectId || 'PRJ-MUM-01').slice(0, 60);
    const projectName = String(req.body?.projectName || 'Skyline Elysium Towers').slice(0, 120);
    const projectSlug = String(req.body?.projectSlug || projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-')).slice(0, 120);
    const tower = String(req.body?.tower || 'Tower A').slice(0, 60);
    const startFloor = clampNumber(req.body?.startFloor, 1, 150, 1);
    const endFloor = clampNumber(req.body?.endFloor, startFloor, Math.min(150, startFloor + 24), startFloor + 2);
    const unitsPerFloor = clampNumber(req.body?.unitsPerFloor, 1, 8, 4);
    const prefix = String(req.body?.prefix || tower.replace(/[^A-Z0-9]/gi, '').slice(0, 2).toUpperCase() || 'A');
    const unitType = String(req.body?.unitType || '3BHK').slice(0, 30);
    const carpetAreaSqFt = clampNumber(req.body?.carpetAreaSqFt, 150, 30000, 1450);
    const baseRatePerSqFt = clampNumber(req.body?.baseRatePerSqFt, 100, 1000000, 32000);
    const floorRisePerSqFt = clampNumber(req.body?.floorRisePerSqFt, 0, 50000, 150);
    const plcCharge = clampNumber(req.body?.plcCharge, 0, 50000000, 250000);
    const carParkingCost = clampNumber(req.body?.carParkingCost, 0, 20000000, 1000000);
    const currency = req.body?.currency === 'AED' ? 'AED' : 'INR';
    const facingOptions = ['North', 'East', 'West', 'Sea View'] as const;

    const docs = [];
    for (let floor = startFloor; floor <= endFloor; floor++) {
      for (let series = 1; series <= unitsPerFloor; series++) {
        if (docs.length >= 100) break;
        const unitNumber = `${prefix}-${floor}${String(series).padStart(2, '0')}`;
        const agreementVal =
          carpetAreaSqFt * (baseRatePerSqFt + Math.max(0, floor - 1) * floorRisePerSqFt) + plcCharge + carParkingCost;

        docs.push({
          tenantId,
          projectId,
          projectName,
          projectSlug,
          unitNumber,
          slug: `unit-${unitNumber.toLowerCase()}`,
          tower,
          floor,
          unitType,
          carpetAreaSqFt,
          superBuiltUpSqFt: Math.round(carpetAreaSqFt * 1.32),
          orientation: 'North-East',
          facing: facingOptions[(series - 1) % facingOptions.length],
          baseRatePerSqFt,
          floorRisePerSqFt,
          plcCharge,
          carParkingCost,
          totalAgreementValue: Math.round(agreementVal),
          currency,
          status: 'Available'
        });
      }
    }

    const created = await RealEstateUnit.insertMany(docs);
    systemLogService.logInfo('REAL_ESTATE', 'UNIT_BULK_GENERATED', `Bulk-generated ${created.length} units in ${projectName} (${tower}).`, {
      tenantId,
      vertical: 'developer_os',
      req,
      target: { type: 'project', id: projectId, name: projectName },
      details: { tower, count: created.length }
    });
    res.status(201).json({ success: true, count: created.length, units: created });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/inventory/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'unit ID')) return;

    const clean = pickFields<any>(req.body, ALLOWED_UNIT_FIELDS);
    if (clean.floor !== undefined) clean.floor = clampNumber(clean.floor, 0, 200, 1);
    if (clean.carpetAreaSqFt !== undefined) clean.carpetAreaSqFt = clampNumber(clean.carpetAreaSqFt, 50, 100000, 1000);
    if (clean.baseRatePerSqFt !== undefined) clean.baseRatePerSqFt = clampNumber(clean.baseRatePerSqFt, 100, 1000000, 25000);
    if (clean.totalAgreementValue !== undefined) {
      clean.totalAgreementValue = clampNumber(clean.totalAgreementValue, 0, 100000000000, 0);
    }

    const updateDoc: Record<string, any> = {};
    if (req.body?.vastu === null) {
      delete clean.vastu;
      updateDoc.$unset = { vastu: 1 };
    } else if (typeof req.body?.vastuShowOnPublic === 'boolean') {
      delete clean.vastu;
      clean['vastu.showOnPublic'] = req.body.vastuShowOnPublic;
    }
    updateDoc.$set = clean;

    const unit = await RealEstateUnit.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      updateDoc,
      { new: true, runValidators: true }
    );
    if (!unit) return res.status(404).json({ success: false, error: 'Unit not found' });
    systemLogService.logInfo('REAL_ESTATE', 'UNIT_UPDATED', `Updated inventory unit ${unit.unitNumber} (${unit.projectName || 'Project'}).`, {
      tenantId,
      vertical: 'developer_os',
      req,
      target: { type: 'unit', id: unit._id.toString(), name: unit.unitNumber }
    });
    res.json({ success: true, unit });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/inventory/:id', requireRealEstateAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'unit ID')) return;

    const existing = await RealEstateUnit.findOne({ _id: req.params.id, tenantId });
    if (!existing) return res.status(404).json({ success: false, error: 'Unit not found' });
    if (existing.status === 'Sold') {
      return res.status(400).json({ success: false, error: 'Cannot delete a Sold unit with active title conveyance.' });
    }

    await RealEstateUnit.deleteOne({ _id: req.params.id, tenantId });
    await RealEstateDirectory.updateMany(
      { tenantId, linkedUnitIds: req.params.id },
      { $pull: { linkedUnitIds: req.params.id } }
    );
    systemLogService.logWarn('REAL_ESTATE', 'UNIT_DELETED', `Deleted inventory unit ${existing.unitNumber || req.params.id}.`, {
      tenantId,
      vertical: 'developer_os',
      req,
      target: { type: 'unit', id: req.params.id, name: existing.unitNumber }
    });
    res.json({ success: true, message: 'Unit deleted from inventory' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Atomic Hold / Status Transition (prevents double-hold race condition)
router.put('/inventory/:id/status', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'unit ID')) return;

    const allowedStatuses = ['Available', 'Held', 'Reserved', 'Booked', 'Sold'] as const;
    const status = req.body?.status;
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ success: false, error: 'Invalid unit status.' });
    }

    const buyerName = typeof req.body?.buyerName === 'string' ? req.body.buyerName.trim().slice(0, 100) : undefined;
    const agentName = typeof req.body?.agentName === 'string' ? req.body.agentName.trim().slice(0, 100) : undefined;
    const holdDurationMinutes = clampNumber(req.body?.holdDurationMinutes, 5, 10080, 60);
    const now = new Date();

    if (status === 'Held') {
      // Atomic conditional acquire: succeeds ONLY if Available OR hold has already expired
      const locked = await RealEstateUnit.findOneAndUpdate(
        {
          _id: req.params.id,
          tenantId,
          $or: [
            { status: 'Available' },
            { status: 'Held', holdExpiresAt: { $lte: now } },
            { status: 'Held', holdExpiresAt: { $exists: false } }
          ]
        },
        {
          $set: {
            status: 'Held',
            heldByBuyerName: buyerName || 'Prospective Buyer',
            heldByAgentName: agentName || req.user?.email || 'Sales Desk',
            holdExpiresAt: new Date(now.getTime() + holdDurationMinutes * 60000)
          }
        },
        { new: true }
      );

      if (!locked) {
        const current = await RealEstateUnit.findOne({ _id: req.params.id, tenantId });
        if (!current) return res.status(404).json({ success: false, error: 'Unit not found' });
        return res.status(409).json({
          success: false,
          error: `Unit ${current.unitNumber} is currently ${current.status}${current.heldByBuyerName ? ` for ${current.heldByBuyerName}` : ''}. Release it before placing another hold.`
        });
      }
      systemLogService.logInfo('REAL_ESTATE', 'UNIT_HOLD_ACQUIRED', `Locked atomic hold on unit ${locked.unitNumber} for ${locked.heldByBuyerName}.`, {
        tenantId,
        vertical: 'developer_os',
        req,
        target: { type: 'unit', id: locked._id.toString(), name: locked.unitNumber },
        details: { holdDurationMinutes, buyerName: locked.heldByBuyerName }
      });
      return res.json({ success: true, unit: locked });
    }

    const unit = await RealEstateUnit.findOne({ _id: req.params.id, tenantId });
    if (!unit) return res.status(404).json({ success: false, error: 'Unit not found' });

    if (unit.status === 'Sold' && status !== 'Available') {
      return res.status(400).json({ success: false, error: 'Cannot modify a sold unit without releasing it first.' });
    }

    unit.status = status;
    if (status === 'Available') {
      unit.heldByBuyerName = undefined;
      unit.heldByAgentName = undefined;
      unit.holdExpiresAt = undefined;
    } else {
      unit.heldByBuyerName = buyerName || unit.heldByBuyerName || 'Allottee';
      unit.heldByAgentName = agentName || unit.heldByAgentName || 'Sales Desk';
      unit.holdExpiresAt = undefined;
    }

    await unit.save();
    systemLogService.logInfo('REAL_ESTATE', 'UNIT_STATUS_UPDATED', `Updated unit ${unit.unitNumber} status to ${unit.status}.`, {
      tenantId,
      vertical: 'developer_os',
      req,
      target: { type: 'unit', id: unit._id.toString(), name: unit.unitNumber },
      details: { status: unit.status }
    });
    res.json({ success: true, unit });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// Dynamic India Cost Sheet calculation (State presets + Ready Reckoner Circle Rate floor + OC 0% GST)
router.post('/calculate-cost-sheet', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const settings = await getOrCreateRealEstateSettings(tenantId);
    const projectIdOrCode = typeof req.body?.projectId === 'string' ? req.body.projectId.trim().slice(0, 80) : '';
    const projectName = String(req.body?.projectName || 'Project').slice(0, 120);

    let project: any = null;
    if (projectIdOrCode) {
      if (mongoose.Types.ObjectId.isValid(projectIdOrCode)) {
        project = await RealEstateProject.findOne({ _id: projectIdOrCode, tenantId });
      }
      if (!project) {
        project = await RealEstateProject.findOne({ tenantId, projectCode: projectIdOrCode });
      }
    } else if (req.body?.projectName) {
      project = await RealEstateProject.findOne({ tenantId, name: projectName });
    }

    const carpetAreaSqFt = clampNumber(req.body?.carpetAreaSqFt, 50, 100000, 1450);
    const baseRatePerSqFt = clampNumber(req.body?.baseRatePerSqFt, 100, 1000000, 35000);
    const floor = clampNumber(req.body?.floor, 0, 200, 1);
    const floorRisePerSqFt = clampNumber(req.body?.floorRisePerSqFt, 0, 50000, 0);
    const plcCharge = clampNumber(req.body?.plcCharge, 0, 100000000, 0);
    const carParkingCost = clampNumber(req.body?.carParkingCost, 0, 50000000, 0);
    const parkingType = String(req.body?.parkingType || 'Stilt').slice(0, 40);
    const parkingSlotsCount = clampNumber(req.body?.parkingSlotsCount, 0, 20, carParkingCost > 0 ? 1 : 0);
    const clubhouseCharges = clampNumber(req.body?.clubhouseCharges, 0, 25000000, 0);
    const discountAmount = clampNumber(req.body?.discountAmount, 0, carpetAreaSqFt * baseRatePerSqFt * 0.5, 0);
    const tower = String(req.body?.tower || 'Tower A').slice(0, 60);
    const unitNumber = String(req.body?.unitNumber || '101').slice(0, 40);

    const requestedPreset = String(
      req.body?.statePreset || project?.taxOverrides?.statePreset || settings.taxProfile.activeStatePreset || 'MH'
    ).toUpperCase() as IndianStateTaxPresetCode;
    const presetConfig =
      INDIAN_STATE_TAX_PRESETS[requestedPreset] || INDIAN_STATE_TAX_PRESETS.MH;
    const usingTenantPresetRates = requestedPreset === settings.taxProfile.activeStatePreset;

    const stampDutyPct = clampNumber(
      req.body?.stampDutyPct ??
        project?.taxOverrides?.stampDutyPct ??
        (usingTenantPresetRates ? settings.taxProfile.stampDutyPct : presetConfig.stampDutyPct),
      0,
      15,
      presetConfig.stampDutyPct
    );
    const femaleRebatePct = req.body?.femaleBuyer
      ? clampNumber(
          usingTenantPresetRates ? settings.taxProfile.femaleBuyerRebatePct : presetConfig.femaleBuyerRebatePct,
          0,
          5,
          presetConfig.femaleBuyerRebatePct
        )
      : 0;
    const effectiveStampDutyPct = Math.max(0, Number((stampDutyPct - femaleRebatePct).toFixed(2)));

    const registrationPct = clampNumber(
      req.body?.registrationPct ??
        project?.taxOverrides?.registrationPct ??
        (usingTenantPresetRates ? settings.taxProfile.registrationPct : presetConfig.registrationPct),
      0,
      10,
      presetConfig.registrationPct
    );
    const registrationCap = clampNumber(
      req.body?.registrationCap ??
        project?.taxOverrides?.registrationCap ??
        (usingTenantPresetRates ? settings.taxProfile.registrationCap : presetConfig.registrationCap),
      0,
      5000000,
      presetConfig.registrationCap
    );

    const circleRatePerSqFt = clampNumber(
      req.body?.circleRatePerSqFt ?? project?.taxOverrides?.circleRatePerSqFt ?? settings.taxProfile.defaultCircleRatePerSqFt,
      0,
      1000000,
      0
    );

    const basePrice = Math.round(carpetAreaSqFt * baseRatePerSqFt);
    const floorRise = Math.round(carpetAreaSqFt * Math.max(0, floor - 1) * floorRisePerSqFt);
    const netAgreementValue = Math.max(
      0,
      basePrice + floorRise + plcCharge + carParkingCost + clubhouseCharges - discountAmount
    );

    const circleRateFloor = circleRatePerSqFt > 0 ? Math.round(carpetAreaSqFt * circleRatePerSqFt) : 0;
    const applyCircleFloor = settings.taxProfile.applyCircleRateFloor !== false;
    const stampDutyBase =
      applyCircleFloor && circleRateFloor > 0 ? Math.max(netAgreementValue, circleRateFloor) : netAgreementValue;
    const circleRateDelta =
      applyCircleFloor && circleRateFloor > netAgreementValue ? circleRateFloor - netAgreementValue : 0;

    const isOcGstExempt = Boolean(
      req.body?.isOcReceived || project?.statutoryApprovals?.ocVerified || project?.status === 'Ready to Move'
    );
    const isCommercial = Boolean(req.body?.isCommercial);
    const isAffordable = Boolean(req.body?.isAffordable);

    const effectiveGstPct = isOcGstExempt
      ? clampNumber(settings.taxProfile.readyToMoveOcGstPct, 0, 12, 0)
      : clampNumber(
          req.body?.gstPctOverride ??
            project?.taxOverrides?.gstPctOverride ??
            (isCommercial
              ? settings.taxProfile.commercialGstPct
              : isAffordable
              ? settings.taxProfile.affordableGstPct
              : settings.taxProfile.underConstructionGstPct),
          0,
          28,
          5
        );

    const stampDuty = Math.round(stampDutyBase * (effectiveStampDutyPct / 100));
    const rawRegistration = Math.round(stampDutyBase * (registrationPct / 100));
    const registration = registrationCap > 0 ? Math.min(registrationCap, rawRegistration) : rawRegistration;
    const gst = Math.round(netAgreementValue * (effectiveGstPct / 100));

    const statutoryCharges = [
      {
        label: `Stamp Duty (${presetConfig.code} ${effectiveStampDutyPct}%${circleRateDelta > 0 ? ' on Circle Rate' : ''})`,
        percentage: effectiveStampDutyPct,
        amount: stampDuty
      },
      {
        label: isOcGstExempt ? 'GST (0% Exempt — OC / Ready to Move)' : `GST (${effectiveGstPct}%)`,
        percentage: effectiveGstPct,
        amount: gst
      },
      {
        label:
          registrationCap > 0
            ? `Registration (${registrationPct}% capped ₹${registrationCap.toLocaleString('en-IN')})`
            : `Registration (${registrationPct}% uncapped)`,
        percentage: registrationPct,
        amount: registration
      }
    ];

    const otherCharges = [
      { label: 'Society Formation & Water Infrastructure', amount: 150000 },
      { label: 'Advance 24-Month Maintenance Corpus', amount: Math.round(carpetAreaSqFt * 72) }
    ];

    const statutoryTotal = statutoryCharges.reduce((acc, c) => acc + c.amount, 0);
    const otherTotal = otherCharges.reduce((acc, c) => acc + c.amount, 0);
    const grandTotal = netAgreementValue + statutoryTotal + otherTotal;

    const preBbaPct = clampNumber(settings.complianceRules.preBbaBookingCapPct, 1, 100, 10);
    const paymentSchedule = [
      {
        milestone: `Booking Token / EOI Allotment (Max ${preBbaPct}% Pre-BBA)`,
        percentage: preBbaPct,
        amount: Math.round(netAgreementValue * (preBbaPct / 100))
      },
      { milestone: 'Plinth & Agreement Execution (BBA)', percentage: 15, amount: Math.round(netAgreementValue * 0.15) },
      { milestone: 'Superstructure Slabs (Construction-Linked)', percentage: 35, amount: Math.round(netAgreementValue * 0.35) },
      { milestone: 'MEP, Glazing & Internal Finishing', percentage: 25, amount: Math.round(netAgreementValue * 0.25) },
      {
        milestone: 'Occupancy Certificate (OC) & Key Handover',
        percentage: Math.max(0, 100 - preBbaPct - 75),
        amount: Math.max(0, netAgreementValue - Math.round(netAgreementValue * ((preBbaPct + 75) / 100)))
      }
    ];

    res.json({
      success: true,
      costSheet: {
        unitNumber,
        projectName,
        tower,
        carpetAreaSqFt,
        basePrice,
        floorRise,
        plcCharge,
        carParkingCost,
        parkingType,
        parkingSlotsCount,
        clubhouseCharges,
        discountAmount,
        netAgreementValue,
        circleRatePerSqFt,
        circleRateFloor,
        circleRateDelta,
        stampDutyBase,
        isOcGstExempt,
        effectiveGstPct,
        statePresetUsed: presetConfig.code,
        statePresetName: presetConfig.name,
        effectiveTaxProfile: {
          stampDutyPct: effectiveStampDutyPct,
          registrationPct,
          registrationCap,
          gstPct: effectiveGstPct
        },
        statutoryCharges,
        otherCharges,
        grandTotal,
        paymentSchedule,
        currency: 'INR'
      }
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 6. DEALS & NEGOTIATION CRUD ──────────────────────────────────────────────

const ALLOWED_DEAL_FIELDS = [
  'vertical',
  'dealNumber',
  'allotmentNumber',
  'bbaStatus',
  'dealCategory',
  'unitId',
  'projectId',
  'projectName',
  'unitNumber',
  'clientName',
  'clientPhone',
  'clientEmail',
  'agentName',
  'channelPartnerName',
  'propertyOrUnitTitle',
  'dealType',
  'dealValue',
  'totalPaid',
  'tokenAmount',
  'tokenReceivedAt',
  'tokenExpiresAt',
  'preBbaCapOverrideApprovedBy',
  'circleRateValue',
  'legalChecklist',
  'tenPointChecklist',
  'commissionPercentage',
  'grossCommission',
  'currency',
  'stage',
  'country',
  'offers',
  'expectedCloseDate',
  'notes'
] as const;

function computeLegalClearanceSummary(docs?: Array<{ status?: string; required?: boolean }>) {
  const list = Array.isArray(docs) ? docs : [];
  const requiredDocs = list.filter((d) => d.required !== false);
  const verifiedCount = requiredDocs.filter((d) => d.status === 'Verified' || d.status === 'N/A').length;
  const hasFlagged = list.some((d) => d.status === 'Issue Flagged');
  const status: 'Incomplete' | 'Cleared' | 'Flagged' = hasFlagged
    ? 'Flagged'
    : requiredDocs.length > 0 && verifiedCount >= requiredDocs.length
    ? 'Cleared'
    : 'Incomplete';
  return { totalRequired: requiredDocs.length, verifiedCount, status };
}

function evaluateDealCompliance(dealData: any, settings: any): string[] {
  const warnings: string[] = [];
  const capPct = clampNumber(settings?.complianceRules?.preBbaBookingCapPct, 1, 100, 10);
  const dealVal = Number(dealData?.dealValue || 0);
  const totalPaid = Number(dealData?.totalPaid || 0);

  if (
    settings?.complianceRules?.requireBbaForDemandAboveCap !== false &&
    dealVal > 0 &&
    dealData?.bbaStatus !== 'Executed' &&
    totalPaid > Math.round(dealVal * (capPct / 100))
  ) {
    warnings.push(
      `Pre-BBA collection ₹${totalPaid.toLocaleString('en-IN')} exceeds RERA ${capPct}% cap (₹${Math.round(dealVal * (capPct / 100)).toLocaleString('en-IN')}) prior to Agreement Execution.`
    );
  }

  if (dealData?.stage === 'Token Received' && dealData?.tokenExpiresAt) {
    const exp = new Date(dealData.tokenExpiresAt);
    if (!Number.isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
      warnings.push(`Token hold window expired on ${exp.toLocaleDateString('en-IN')}. Renew token or release unit.`);
    }
  }

  if (dealData?.stage === 'Agreement Executed' || dealData?.stage === 'Closed Won') {
    const summary = computeLegalClearanceSummary(dealData?.legalChecklist);
    if (summary.status === 'Flagged') {
      warnings.push('One or more mandatory legal due-diligence documents are flagged with issues.');
    } else if (summary.totalRequired > 0 && summary.verifiedCount < summary.totalRequired) {
      warnings.push(
        `Only ${summary.verifiedCount}/${summary.totalRequired} mandatory legal due-diligence documents are verified before ${dealData.stage}.`
      );
    }
  }

  return warnings;
}

router.get('/deals', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureSeeded(tenantId);

    const activeVertical = resolveReVertical(req);
    const query: Record<string, any> = { tenantId };
    if (activeVertical) {
      Object.assign(query, buildVerticalMatch(activeVertical));
    }
    const deals = await RealEstateDeal.find(query).sort({ createdAt: -1 });
    res.json({ success: true, deals });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/deals', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const settings = await getOrCreateRealEstateSettings(tenantId);
    const clean = pickFields<any>(req.body, ALLOWED_DEAL_FIELDS);
    clean.vertical = clean.vertical || resolveReVertical(req) || 'developer_os';
    clean.dealValue = clampNumber(clean.dealValue, 1000, 100000000000, 0);
    clean.commissionPercentage = clampNumber(clean.commissionPercentage, 0, 25, 2);
    clean.grossCommission = clampNumber(
      clean.grossCommission,
      0,
      clean.dealValue,
      Math.round(clean.dealValue * (clean.commissionPercentage / 100))
    );
    clean.totalPaid = clampNumber(clean.totalPaid, 0, clean.dealValue, 0);

    if ((clean.stage === 'Token Received' || Number(clean.tokenAmount || 0) > 0) && !clean.tokenExpiresAt) {
      const receivedAt = clean.tokenReceivedAt ? new Date(clean.tokenReceivedAt) : new Date();
      const validDays = clampNumber(settings.complianceRules.tokenValidityDays, 1, 180, 30);
      clean.tokenReceivedAt = receivedAt;
      clean.tokenExpiresAt = new Date(receivedAt.getTime() + validDays * 86400000);
    }

    if (Array.isArray(clean.legalChecklist)) {
      clean.legalClearanceSummary = computeLegalClearanceSummary(clean.legalChecklist);
    }

    const complianceWarnings = evaluateDealCompliance(clean, settings);
    if (
      settings.complianceRules.enforcementMode === 'strict' &&
      complianceWarnings.length > 0 &&
      req.body?.confirmOverride !== true
    ) {
      return res.status(422).json({
        success: false,
        code: 'COMPLIANCE_BLOCKED',
        error: complianceWarnings[0],
        complianceWarnings
      });
    }

    // Sync unit booking lock if unitId provided and valid
    if (clean.unitId && mongoose.Types.ObjectId.isValid(clean.unitId)) {
      const unit = await RealEstateUnit.findOne({ _id: clean.unitId, tenantId });
      if (unit && unit.status !== 'Sold') {
        unit.status = clean.stage === 'Closed Won' || clean.stage === 'Agreement Executed' ? 'Booked' : 'Reserved';
        unit.heldByBuyerName = clean.clientName;
        unit.heldByAgentName = clean.agentName;
        unit.holdExpiresAt = undefined;
        await unit.save();
        if (!clean.projectName) clean.projectName = unit.projectName;
        if (!clean.projectId) clean.projectId = unit.projectId;
        if (!clean.unitNumber) clean.unitNumber = unit.unitNumber;
      }
    }

    const deal = new RealEstateDeal({ ...clean, tenantId });
    await deal.save();

    if (!deal.vertical || deal.vertical === 'developer_os' || deal.vertical === 'broker_os') {
      await syncLeadFromDeal({
        tenantId,
        vertical: deal.vertical === 'broker_os' ? 'broker_os' : 'developer_os',
        leadId: typeof req.body?.leadId === 'string' ? req.body.leadId : undefined,
        clientPhone: deal.clientPhone,
        dealNumber: deal.dealNumber,
        propertyOrUnitTitle: deal.propertyOrUnitTitle,
        projectName: deal.projectName,
        dealStage: deal.stage,
        dealValue: deal.dealValue,
        tokenAmount: deal.tokenAmount,
        agentName: deal.agentName,
        actor: req.user?.email || deal.agentName
      }).catch(() => null);
    }

    res.status(201).json({ success: true, deal, complianceWarnings });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/deals/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'deal ID')) return;

    const existing = await RealEstateDeal.findOne({ _id: req.params.id, tenantId });
    if (!existing) return res.status(404).json({ success: false, error: 'Deal not found' });

    const settings = await getOrCreateRealEstateSettings(tenantId);
    const clean = pickFields<any>(req.body, ALLOWED_DEAL_FIELDS);
    if (clean.dealValue !== undefined) clean.dealValue = clampNumber(clean.dealValue, 1000, 100000000000, 0);
    if (clean.commissionPercentage !== undefined) {
      clean.commissionPercentage = clampNumber(clean.commissionPercentage, 0, 25, 2);
    }
    if (clean.grossCommission !== undefined) {
      clean.grossCommission = clampNumber(clean.grossCommission, 0, 100000000000, 0);
    }
    if (clean.totalPaid !== undefined) {
      clean.totalPaid = clampNumber(clean.totalPaid, 0, 100000000000, 0);
    }

    const merged = { ...existing.toObject(), ...clean };
    if ((merged.stage === 'Token Received' || Number(merged.tokenAmount || 0) > 0) && !merged.tokenExpiresAt) {
      const receivedAt = merged.tokenReceivedAt ? new Date(merged.tokenReceivedAt) : new Date();
      const validDays = clampNumber(settings.complianceRules.tokenValidityDays, 1, 180, 30);
      clean.tokenReceivedAt = receivedAt;
      clean.tokenExpiresAt = new Date(receivedAt.getTime() + validDays * 86400000);
      merged.tokenExpiresAt = clean.tokenExpiresAt;
    }

    if (Array.isArray(clean.legalChecklist)) {
      clean.legalClearanceSummary = computeLegalClearanceSummary(clean.legalChecklist);
      merged.legalClearanceSummary = clean.legalClearanceSummary;
    }

    const complianceWarnings = evaluateDealCompliance(merged, settings);
    if (
      settings.complianceRules.enforcementMode === 'strict' &&
      complianceWarnings.length > 0 &&
      req.body?.confirmOverride !== true
    ) {
      return res.status(422).json({
        success: false,
        code: 'COMPLIANCE_BLOCKED',
        error: complianceWarnings[0],
        complianceWarnings
      });
    }

    const deal = await RealEstateDeal.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!deal) return res.status(404).json({ success: false, error: 'Deal not found' });

    if (deal.unitId && mongoose.Types.ObjectId.isValid(deal.unitId)) {
      if (deal.stage === 'Closed Lost') {
        await RealEstateUnit.findOneAndUpdate(
          { _id: deal.unitId, tenantId, status: { $ne: 'Sold' } },
          { $set: { status: 'Available' }, $unset: { heldByBuyerName: '', heldByAgentName: '', holdExpiresAt: '' } }
        );
      } else if (deal.stage === 'Agreement Executed' || deal.stage === 'Closed Won') {
        await RealEstateUnit.findOneAndUpdate(
          { _id: deal.unitId, tenantId },
          { $set: { status: 'Booked', heldByBuyerName: deal.clientName, heldByAgentName: deal.agentName } }
        );
      }
    }

    if (!deal.vertical || deal.vertical === 'developer_os' || deal.vertical === 'broker_os') {
      await syncLeadFromDeal({
        tenantId,
        vertical: deal.vertical === 'broker_os' ? 'broker_os' : 'developer_os',
        leadId: typeof req.body?.leadId === 'string' ? req.body.leadId : undefined,
        clientPhone: deal.clientPhone,
        dealNumber: deal.dealNumber,
        propertyOrUnitTitle: deal.propertyOrUnitTitle,
        projectName: deal.projectName,
        dealStage: deal.stage,
        dealValue: deal.dealValue,
        tokenAmount: deal.tokenAmount,
        agentName: deal.agentName,
        actor: req.user?.email || deal.agentName
      }).catch(() => null);
    }

    res.json({ success: true, deal, complianceWarnings });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.post('/deals/:id/generate-allotment', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'deal ID')) return;

    const deal = await RealEstateDeal.findOne({ _id: req.params.id, tenantId });
    if (!deal) return res.status(404).json({ success: false, error: 'Deal not found' });

    if (!deal.allotmentNumber) {
      deal.allotmentNumber = `ALT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`;
    }
    deal.bbaStatus = req.body?.markExecuted ? 'Executed' : 'Sent for Signature';
    if (req.body?.markExecuted) {
      deal.stage = 'Agreement Executed';
    } else if (deal.stage === 'Qualified' || deal.stage === 'Proposal' || deal.stage === 'Negotiation') {
      deal.stage = 'Token Received';
    }
    await deal.save();

    res.json({ success: true, deal });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.post('/deals/:id/offer', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'deal ID')) return;

    const allowedOfferedBy = ['Buyer', 'Developer', 'Seller'] as const;
    const offeredBy = allowedOfferedBy.includes(req.body?.offeredBy) ? req.body.offeredBy : 'Buyer';
    const amount = clampNumber(req.body?.amount, 1000, 100000000000, 0);
    const terms = String(req.body?.terms || 'Standard terms').slice(0, 400);

    const deal = await RealEstateDeal.findOne({ _id: req.params.id, tenantId });
    if (!deal) return res.status(404).json({ success: false, error: 'Deal not found' });

    deal.offers.push({
      offeredBy,
      amount,
      terms,
      date: new Date(),
      status: 'Pending'
    });
    deal.stage = 'Negotiation';
    await deal.save();

    res.json({ success: true, deal });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/deals/:id', requireRealEstateAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'deal ID')) return;

    const deal = await RealEstateDeal.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deal) return res.status(404).json({ success: false, error: 'Deal not found' });

    if (deal.unitId && mongoose.Types.ObjectId.isValid(deal.unitId)) {
      await RealEstateUnit.findOneAndUpdate(
        { _id: deal.unitId, tenantId, status: { $ne: 'Sold' } },
        { $set: { status: 'Available' }, $unset: { heldByBuyerName: '', heldByAgentName: '', holdExpiresAt: '' } }
      );
    }

    res.json({ success: true, message: 'Deal deleted' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 7. SITE VISITS CRUD ──────────────────────────────────────────────────────

const ALLOWED_VISIT_FIELDS = [
  'vertical',
  'clientName',
  'clientPhone',
  'agentName',
  'projectNameOrProperty',
  'scheduledAt',
  'status',
  'driverAssigned',
  'cabPickupLocation',
  'feedbackRating',
  'feedbackNotes',
  'nextStep',
  'completionAction',
  'channelPartnerName',
  'registrationCode',
  'notes'
] as const;

router.get('/site-visits', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureSeeded(tenantId);

    const { status, search } = req.query;
    const activeVertical = resolveReVertical(req);
    const andClauses: any[] = [];
    if (activeVertical) {
      andClauses.push(buildVerticalMatch(activeVertical));
    }

    const query: Record<string, any> = { tenantId };
    if (status && status !== 'all') query.status = String(status).slice(0, 30);
    if (search) {
      const safe = escapeRegex(search);
      andClauses.push({
        $or: [
          { clientName: { $regex: safe, $options: 'i' } },
          { clientPhone: { $regex: safe, $options: 'i' } },
          { projectNameOrProperty: { $regex: safe, $options: 'i' } }
        ]
      });
    }
    if (andClauses.length > 0) {
      query.$and = andClauses;
    }

    const visits = await RealEstateSiteVisit.find(query).sort({ scheduledAt: -1 });
    res.json({ success: true, visits });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

async function handleSiteVisitLifecycleTransition(params: {
  tenantId: string;
  visit: any;
  prevStatus: string;
  nextStatus: string;
  completionAction?: string;
  customMessage?: string;
  followUpBooking?: { date?: string; time?: string; projectNameOrProperty?: string; agentName?: string };
}) {
  const { tenantId, visit, prevStatus, nextStatus, completionAction, customMessage, followUpBooking } = params;
  const tenantDoc = await Tenant.findById(tenantId).select('name').lean();
  const orgName = (tenantDoc as any)?.name || 'Tharo Realty';
  const cleanPhone = normalizeRealEstatePhone(visit.clientPhone);

  let whatsappDispatch: any = { dispatchedLive: false, cleanPhone };
  let followUpVisit: any = null;

  const visitDateLabel = visit.scheduledAt
    ? new Date(visit.scheduledAt).toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'Asia/Kolkata' })
    : 'upcoming';
  const visitTimeLabel = visit.scheduledAt
    ? new Date(visit.scheduledAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })
    : '';

  if ((nextStatus === 'Confirmed' || nextStatus === 'Booked') && prevStatus !== nextStatus) {
    const tplOptions = await resolveAppointmentConfirmationTemplate({
      tenantId,
      customerName: visit.clientName,
      serviceName: `Property Tour (${visit.projectNameOrProperty})`,
      providerName: visit.agentName || 'Relationship Manager',
      dateTimeLabel: `${visitDateLabel} at ${visitTimeLabel}`,
      businessName: orgName
    });
    const cabInfo = visit.driverAssigned ? ` Chauffeur: ${visit.driverAssigned} (${visit.cabPickupLocation || 'Pickup confirmed'}).` : '';
    whatsappDispatch = await dispatchRealEstateWhatsApp({
      tenantId,
      clientName: visit.clientName,
      clientPhone: cleanPhone,
      text:
        customMessage ||
        `Hello ${visit.clientName}, your VIP site visit for ${visit.projectNameOrProperty} with ${visit.agentName} is confirmed for ${visitDateLabel} at ${visitTimeLabel}.${cabInfo} Reply here anytime if you need directions or to reschedule.`,
      ...tplOptions,
      sourceTag: 'Site Visit Confirmed'
    });
  } else if (nextStatus === 'Cancelled' && prevStatus !== 'Cancelled') {
    if (whatsappDispatch.cleanPhone) {
      await ScheduledMessage.updateMany(
        { tenantId: new mongoose.Types.ObjectId(tenantId), recipientPhone: cleanPhone, jobType: 'appointment_reminder', status: 'pending' },
        { $set: { status: 'cancelled' } }
      ).catch(() => {});
    }
    whatsappDispatch = await dispatchRealEstateWhatsApp({
      tenantId,
      clientName: visit.clientName,
      clientPhone: cleanPhone,
      text: `Hello ${visit.clientName}, your site visit for ${visit.projectNameOrProperty} has been cancelled. Reply here anytime when you'd like to pick another slot.`,
      sourceTag: 'Site Visit Cancelled'
    });
  } else if (nextStatus === 'Completed' && prevStatus !== 'Completed') {
    const normalizedAction = (completionAction || 'complete_only') as BookingCompletionAction;

    if (normalizedAction === 'schedule_followup' && followUpBooking?.date) {
      const timeStr = followUpBooking.time || '11:00';
      const followUpDate = new Date(`${followUpBooking.date}T${timeStr}:00+05:30`);
      followUpVisit = await RealEstateSiteVisit.create({
        tenantId,
        clientName: visit.clientName,
        clientPhone: cleanPhone,
        agentName: followUpBooking.agentName || visit.agentName || 'Relationship Manager',
        projectNameOrProperty: followUpBooking.projectNameOrProperty || visit.projectNameOrProperty,
        scheduledAt: followUpDate,
        status: 'Confirmed',
        driverAssigned: visit.driverAssigned,
        cabPickupLocation: visit.cabPickupLocation
      });
      await RealEstateSiteVisit.findByIdAndUpdate(visit._id, {
        $set: { followUpVisitId: followUpVisit._id.toString() }
      });
    }

    if (normalizedAction !== 'complete_only') {
      const followUpDateLabel = followUpBooking?.date
        ? new Date(`${followUpBooking.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
        : undefined;
      const autoCopy = buildCompletionWhatsAppCopy({
        vertical: 'real_estate',
        action: normalizedAction,
        customerName: visit.clientName,
        businessName: orgName,
        providerName: visit.agentName,
        followUpDateLabel,
        followUpTimeLabel: followUpBooking?.time,
        followUpSubject: followUpBooking?.projectNameOrProperty || visit.projectNameOrProperty
      });
      const textToSend = customMessage || autoCopy;
      if (textToSend) {
        whatsappDispatch = await dispatchRealEstateWhatsApp({
          tenantId,
          clientName: visit.clientName,
          clientPhone: cleanPhone,
          text: textToSend,
          sourceTag: 'Site Visit Completed'
        });
      }
    }
  }

  return { whatsappDispatch, followUpVisit };
}

router.post('/site-visits', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields<any>(req.body, ALLOWED_VISIT_FIELDS);
    clean.vertical = clean.vertical || resolveReVertical(req) || 'developer_os';
    if (clean.feedbackRating !== undefined) {
      clean.feedbackRating = clampNumber(clean.feedbackRating, 1, 5, 5);
    }
    if (!clean.status) clean.status = 'Booked';
    clean.visitProofOtp = String(Math.floor(1000 + Math.random() * 9000));

    const visit = new RealEstateSiteVisit({ ...clean, tenantId });
    await visit.save();

    if (!visit.vertical || visit.vertical === 'developer_os' || visit.vertical === 'broker_os') {
      await syncLeadFromSiteVisit({
        tenantId,
        vertical: visit.vertical === 'broker_os' ? 'broker_os' : 'developer_os',
        leadId: typeof req.body?.leadId === 'string' ? req.body.leadId : undefined,
        clientPhone: visit.clientPhone,
        clientName: visit.clientName,
        projectNameOrProperty: visit.projectNameOrProperty,
        agentName: visit.agentName,
        scheduledAt: visit.scheduledAt,
        status: visit.status,
        actor: req.user?.email || visit.agentName
      }).catch(() => null);
    }

    let whatsappConfirmation: any = { dispatchedLive: false };
    try {
      const tenantDoc = await Tenant.findById(tenantId).select('name').lean();
      const orgName = (tenantDoc as any)?.name || 'Tharo Realty';
      const dt = new Date(visit.scheduledAt);
      const dateStr = dt.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'Asia/Kolkata' });
      const timeStr = dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
      const cabInfo = visit.driverAssigned ? ` Chauffeur: ${visit.driverAssigned} (${visit.cabPickupLocation || 'Pickup scheduled'}).` : '';

      const tplOptions = await resolveAppointmentConfirmationTemplate({
        tenantId,
        customerName: visit.clientName,
        serviceName: `Site Visit (${visit.projectNameOrProperty})`,
        providerName: visit.agentName || 'Relationship Manager',
        dateTimeLabel: `${dateStr} at ${timeStr}`,
        businessName: orgName
      });

      whatsappConfirmation = await dispatchRealEstateWhatsApp({
        tenantId,
        clientName: visit.clientName,
        clientPhone: visit.clientPhone,
        text: `Hello ${visit.clientName}, your site visit for ${visit.projectNameOrProperty} with ${visit.agentName} is booked for ${dateStr} at ${timeStr}.${cabInfo} Site Visit Check-In OTP: ${visit.visitProofOtp}. Reply here anytime if you need directions.`,
        ...tplOptions,
        sourceTag: 'Site Visit Booked'
      });

      if (whatsappConfirmation.customerId && mongoose.Types.ObjectId.isValid(whatsappConfirmation.customerId)) {
        const twoHoursBefore = new Date(dt.getTime() - 2 * 60 * 60 * 1000);
        const reminderTarget = twoHoursBefore.getTime() > Date.now() ? twoHoursBefore : new Date(Date.now() + 2 * 60 * 1000);
        await ScheduledMessage.create({
          tenantId: new mongoose.Types.ObjectId(tenantId),
          customerId: new mongoose.Types.ObjectId(whatsappConfirmation.customerId),
          recipientPhone: whatsappConfirmation.cleanPhone || visit.clientPhone,
          jobType: 'appointment_reminder',
          priority: 1,
          scheduledAt: reminderTarget,
          status: 'pending',
          payload: {
            templateName: 'appointment_reminder',
            templateLanguage: 'en',
            customText: `Hello ${visit.clientName}, reminder: your site tour for ${visit.projectNameOrProperty} with ${visit.agentName} is coming up at ${timeStr}.`,
            components: [visit.clientName, visit.agentName, dateStr, timeStr]
          }
        });
      }
    } catch (msgErr: any) {
      console.warn('[RealEstateRouter] Warning sending site visit WhatsApp confirmation:', msgErr.message);
    }

    systemLogService.logInfo('REAL_ESTATE', 'SITE_VISIT_SCHEDULED', `Scheduled site walkthrough for ${(visit as any).clientName || 'Buyer'} at ${(visit as any).projectNameOrProperty || 'Property'}.`, {
      tenantId,
      vertical: (visit.vertical || 'developer_os') as any,
      req,
      target: { type: 'site_visit', id: visit._id.toString() }
    });
    res.status(201).json({ success: true, visit, whatsappConfirmation });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/site-visits/:id/status', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'site visit ID')) return;

    const { status, feedbackRating, feedbackNotes, nextStep, completionAction, customMessage, followUpBooking } = req.body;
    const allowedStatuses = ['Scheduled', 'Booked', 'Confirmed', 'On Site', 'In Chair', 'Completed', 'Cancelled', 'No Show'];
    if (!status || !allowedStatuses.includes(status)) {
      return res.status(400).json({ success: false, error: 'Invalid site visit status.' });
    }

    const existing = await RealEstateSiteVisit.findOne({ _id: req.params.id, tenantId });
    if (!existing) return res.status(404).json({ success: false, error: 'Site visit not found' });

    const prevStatus = existing.status;
    existing.status = status;
    if (feedbackRating !== undefined) existing.feedbackRating = clampNumber(feedbackRating, 1, 5, 5);
    if (feedbackNotes !== undefined) existing.feedbackNotes = String(feedbackNotes).trim();
    if (nextStep) existing.nextStep = nextStep;
    if ((status === 'On Site' || status === 'In Chair') && !existing.tourStartTime) {
      existing.tourStartTime = new Date();
      if (!existing.checkInTime) existing.checkInTime = new Date();
    }
    if (status === 'Completed') {
      existing.completedAt = existing.completedAt || new Date();
      existing.completionAction = (completionAction || 'complete_only') as any;
    }
    await existing.save();

    const { whatsappDispatch, followUpVisit } = await handleSiteVisitLifecycleTransition({
      tenantId,
      visit: existing,
      prevStatus,
      nextStatus: status,
      completionAction,
      customMessage,
      followUpBooking
    });

    if (status === 'Completed' && (!existing.vertical || existing.vertical === 'developer_os' || existing.vertical === 'broker_os')) {
      await syncLeadFromSiteVisit({
        tenantId,
        vertical: existing.vertical === 'broker_os' ? 'broker_os' : 'developer_os',
        clientPhone: existing.clientPhone,
        clientName: existing.clientName,
        projectNameOrProperty: existing.projectNameOrProperty,
        agentName: existing.agentName,
        status: 'Completed',
        feedbackNotes: existing.feedbackNotes,
        actor: req.user?.email || existing.agentName
      }).catch(() => null);
    }

    systemLogService.logInfo('REAL_ESTATE', 'SITE_VISIT_STATUS_UPDATED', `Updated site visit for ${existing.clientName} from ${prevStatus} to ${status}.`, {
      tenantId,
      vertical: (existing.vertical || 'developer_os') as any,
      req,
      target: { type: 'site_visit', id: existing._id.toString() }
    });

    res.json({ success: true, visit: existing, followUpVisit, whatsappDispatch });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.post('/site-visits/:id/verify-otp', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'site visit ID')) return;

    const visit = await RealEstateSiteVisit.findOne({ _id: req.params.id, tenantId });
    if (!visit) return res.status(404).json({ success: false, error: 'Site visit not found' });

    const submittedOtp = String(req.body?.otp || '').trim();
    if (!submittedOtp) {
      return res.status(400).json({ success: false, error: 'Enter the 4-digit site visit OTP.' });
    }
    if (visit.visitProofOtp && submittedOtp !== String(visit.visitProofOtp).trim()) {
      return res.status(400).json({ success: false, error: 'Invalid site visit OTP. Check with the buyer or CP pass.' });
    }

    visit.otpVerifiedAt = new Date();
    visit.otpVerifiedBy = req.user?.email || String(req.body?.verifiedBy || 'Site Desk');
    if (['Scheduled', 'Booked', 'Confirmed'].includes(visit.status)) {
      visit.status = 'On Site';
      visit.checkInTime = visit.checkInTime || new Date();
      visit.tourStartTime = visit.tourStartTime || new Date();
    }
    await visit.save();

    systemLogService.logInfo('REAL_ESTATE', 'SITE_VISIT_OTP_VERIFIED', `Verified check-in OTP for ${visit.clientName} at ${visit.projectNameOrProperty}.`, {
      tenantId,
      vertical: (visit.vertical || 'developer_os') as any,
      req,
      target: { type: 'site_visit', id: visit._id.toString() }
    });

    await broadcastRealtimeEvent(tenantId, 'clients:updated', {
      action: 'site_visit_otp_verified',
      visitId: visit._id.toString()
    });

    res.json({ success: true, visit });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/site-visits/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'site visit ID')) return;

    const existing = await RealEstateSiteVisit.findOne({ _id: req.params.id, tenantId });
    if (!existing) return res.status(404).json({ success: false, error: 'Site visit not found' });
    const prevStatus = existing.status;

    const clean = pickFields<any>(req.body, ALLOWED_VISIT_FIELDS);
    if (clean.feedbackRating !== undefined) {
      clean.feedbackRating = clampNumber(clean.feedbackRating, 1, 5, 5);
    }
    if ((clean.status === 'On Site' || clean.status === 'In Chair') && !existing.tourStartTime) {
      clean.tourStartTime = new Date();
    }
    if (clean.status === 'Completed') {
      clean.completedAt = new Date();
      if (req.body.completionAction) clean.completionAction = req.body.completionAction;
    }

    const visit = await RealEstateSiteVisit.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!visit) return res.status(404).json({ success: false, error: 'Site visit not found' });

    const { whatsappDispatch, followUpVisit } = clean.status
      ? await handleSiteVisitLifecycleTransition({
          tenantId,
          visit,
          prevStatus,
          nextStatus: clean.status,
          completionAction: req.body.completionAction,
          customMessage: req.body.customMessage,
          followUpBooking: req.body.followUpBooking
        })
      : { whatsappDispatch: { dispatchedLive: false }, followUpVisit: null };

    systemLogService.logInfo('REAL_ESTATE', 'SITE_VISIT_UPDATED', `Updated site visit status to ${(visit as any).status || 'Updated'}.`, {
      tenantId,
      vertical: 'broker_os',
      req,
      target: { type: 'site_visit', id: visit._id.toString() }
    });
    res.json({ success: true, visit, followUpVisit, whatsappDispatch });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/real-estate/whatsapp/send
 * Live WhatsApp Cloud API dispatcher for Developer OS & Broker OS (Leads, Buyers, Rentals, Inventory Brochures, Channel Partners).
 */
router.post('/whatsapp/send', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { clientName, phone, text, sourceTag } = req.body;
    if (!phone || !text) {
      return res.status(400).json({ success: false, error: 'Recipient phone and message text are required.' });
    }

    const dispatch = await dispatchRealEstateWhatsApp({
      tenantId,
      clientName: String(clientName || 'Prospect').trim(),
      clientPhone: String(phone).trim(),
      text: String(text).trim(),
      sourceTag: sourceTag ? String(sourceTag) : 'Real Estate Outreach'
    });

    systemLogService.logInfo('REAL_ESTATE', 'RE_WHATSAPP_DISPATCHED', `Dispatched WhatsApp (${sourceTag || 'Real Estate'}) to ${dispatch.cleanPhone}.`, {
      tenantId,
      vertical: 'broker_os',
      req,
      details: dispatch
    });

    return res.status(200).json({ success: true, ...dispatch });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/site-visits/:id', requireRealEstateAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'site visit ID')) return;

    const deleted = await RealEstateSiteVisit.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) return res.status(404).json({ success: false, error: 'Site visit not found' });
    systemLogService.logWarn('REAL_ESTATE', 'SITE_VISIT_CANCELLED', `Cancelled & removed site visit ${req.params.id}.`, {
      tenantId,
      vertical: 'broker_os',
      req,
      target: { type: 'site_visit', id: req.params.id }
    });
    res.json({ success: true, message: 'Site visit cancelled & removed' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 8. COMMISSIONS CRUD & CALCULATIONS ───────────────────────────────────────

router.get('/commissions', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureSeeded(tenantId);
    const commissions = await RealEstateCommission.find({ tenantId }).sort({ createdAt: -1 });
    res.json({ success: true, commissions });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/commissions', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields<any>(req.body, [
      'dealNumber',
      'clientName',
      'propertyTitle',
      'dealValue',
      'grossCommission',
      'agentName',
      'agentSharePercentage',
      'agentPayout',
      'teamLeadOverride',
      'brokerageRetention',
      'tdsDeduction',
      'currency',
      'payoutStatus'
    ] as const);

    clean.dealValue = clampNumber(clean.dealValue, 1000, 100000000000, 10000000);
    clean.grossCommission = clampNumber(clean.grossCommission, 0, clean.dealValue, Math.round(clean.dealValue * 0.02));
    clean.agentSharePercentage = clampNumber(clean.agentSharePercentage, 0, 100, 50);
    clean.agentPayout = clampNumber(clean.agentPayout, 0, clean.grossCommission, Math.round(clean.grossCommission * 0.5));
    clean.teamLeadOverride = clampNumber(clean.teamLeadOverride, 0, clean.grossCommission, 0);
    clean.tdsDeduction = clampNumber(clean.tdsDeduction, 0, clean.agentPayout, Math.round(clean.agentPayout * 0.05));
    clean.brokerageRetention = Math.max(0, clean.grossCommission - clean.agentPayout - clean.teamLeadOverride);

    const commission = await RealEstateCommission.create({ ...clean, tenantId });
    res.status(201).json({ success: true, commission });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.post('/calculate-commission', (req: Request, res: Response) => {
  try {
    const dealValue = clampNumber(req.body?.dealValue, 0, 100000000000, 50000000);
    const grossCommissionPct = clampNumber(req.body?.grossCommissionPct, 0, 25, 2);
    const agentSharePct = clampNumber(req.body?.agentSharePct, 0, 100, 50);
    const maxOverride = Math.max(0, 100 - agentSharePct);
    const teamLeadOverridePct = clampNumber(req.body?.teamLeadOverridePct, 0, maxOverride, Math.min(5, maxOverride));
    const tdsPct = clampNumber(req.body?.tdsPct, 0, 35, 5);

    const grossCommission = Math.round(dealValue * (grossCommissionPct / 100));
    const agentPayoutBeforeTax = Math.round(grossCommission * (agentSharePct / 100));
    const tdsDeduction = Math.round(agentPayoutBeforeTax * (tdsPct / 100));
    const agentNetPayout = agentPayoutBeforeTax - tdsDeduction;
    const teamLeadOverride = Math.round(grossCommission * (teamLeadOverridePct / 100));
    const brokerageRetention = Math.max(0, grossCommission - agentPayoutBeforeTax - teamLeadOverride);

    res.json({
      success: true,
      split: {
        dealValue,
        grossCommission,
        agentPayoutBeforeTax,
        tdsDeduction,
        agentNetPayout,
        teamLeadOverride,
        brokerageRetention
      }
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/commissions/:id/status', requireRealEstateAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'commission ID')) return;

    const allowed = ['Pending Approval', 'Approved', 'Disbursed'] as const;
    const payoutStatus = req.body?.payoutStatus;
    if (!allowed.includes(payoutStatus)) {
      return res.status(400).json({ success: false, error: 'Invalid payoutStatus' });
    }

    const comm = await RealEstateCommission.findOne({ _id: req.params.id, tenantId });
    if (!comm) return res.status(404).json({ success: false, error: 'Commission record not found' });

    comm.payoutStatus = payoutStatus;
    if (payoutStatus === 'Disbursed') {
      comm.disbursedAt = new Date();
    }
    await comm.save();

    res.json({ success: true, commission: comm });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/commissions/:id', requireRealEstateAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'commission ID')) return;

    const deleted = await RealEstateCommission.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) return res.status(404).json({ success: false, error: 'Commission record not found' });
    res.json({ success: true, message: 'Commission record deleted' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 9. PROPERTY MANAGEMENT & LEASES ──────────────────────────────────────────

const ALLOWED_LEASE_FIELDS = [
  'leaseNumber',
  'propertyTitle',
  'tenantName',
  'tenantPhone',
  'tenantEmail',
  'ownerName',
  'monthlyRent',
  'securityDeposit',
  'leaseStartDate',
  'leaseEndDate',
  'currency',
  'status',
  'ejariOrRegistrationNumber',
  'rentPaymentFrequency',
  'arrearsAmount',
  'nextRentDueDate',
  'workOrdersCount'
] as const;

router.get('/leases', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureSeeded(tenantId);
    const leases = await RealEstateLease.find({ tenantId }).sort({ createdAt: -1 });
    res.json({ success: true, leases });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/leases', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields<any>(req.body, ALLOWED_LEASE_FIELDS);
    clean.monthlyRent = clampNumber(clean.monthlyRent, 0, 100000000, 0);
    clean.securityDeposit = clampNumber(clean.securityDeposit, 0, 1000000000, 0);
    clean.arrearsAmount = clampNumber(clean.arrearsAmount, 0, 1000000000, 0);

    const lease = new RealEstateLease({ ...clean, tenantId });
    await lease.save();
    res.status(201).json({ success: true, lease });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/leases/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'lease ID')) return;

    const clean = pickFields<any>(req.body, ALLOWED_LEASE_FIELDS);
    const lease = await RealEstateLease.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!lease) return res.status(404).json({ success: false, error: 'Lease not found' });
    res.json({ success: true, lease });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/leases/:id', requireRealEstateAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'lease ID')) return;

    const deleted = await RealEstateLease.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) return res.status(404).json({ success: false, error: 'Lease not found' });
    res.json({ success: true, message: 'Lease removed' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 10. REDEVELOPMENT & SOCIETIES ────────────────────────────────────────────

router.get('/societies', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureSeeded(tenantId);
    const societies = await RealEstateSociety.find({ tenantId }).sort({ createdAt: -1 });
    res.json({ success: true, societies });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/societies', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields<any>(req.body, [
      'societyName',
      'societyRegistrationNumber',
      'location',
      'city',
      'totalMembers',
      'consentedMembers',
      'plotAreaSqMtrs',
      'existingBuiltUpSqFt',
      'baseFSI',
      'sanctionableFSI',
      'totalSaleableComponentSqFt',
      'minimumCarpetEntitlementPct',
      'hardshipAllowancePerSqFtMonth',
      'corpusFundPerMember',
      'status',
      'members'
    ] as const);

    clean.totalMembers = clampNumber(clean.totalMembers, 1, 10000, 20);
    clean.consentedMembers = clampNumber(clean.consentedMembers, 0, clean.totalMembers, 0);
    clean.consentPercentage = Number(((clean.consentedMembers / clean.totalMembers) * 100).toFixed(1));
    clean.plotAreaSqMtrs = clampNumber(clean.plotAreaSqMtrs, 50, 10000000, 1500);
    clean.existingBuiltUpSqFt = clampNumber(clean.existingBuiltUpSqFt, 500, 50000000, 18000);
    clean.baseFSI = clampNumber(clean.baseFSI, 0.5, 20, 1.33);
    clean.sanctionableFSI = clampNumber(clean.sanctionableFSI, clean.baseFSI, 30, 3.0);
    clean.totalSaleableComponentSqFt = clampNumber(clean.totalSaleableComponentSqFt, 0, 100000000, 45000);

    const society = new RealEstateSociety({ ...clean, tenantId });
    await society.save();
    res.status(201).json({ success: true, society });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 11. BROKER OS ERP & WHATSAPP-FIRST SUITE ─────────────────────────────────

// GET /api/real-estate/broker/cockpit-summary
router.get('/broker/cockpit-summary', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureSeeded(tenantId);

    const [
      commissions,
      leases,
      properties,
      deals,
      leads,
      mandates,
      mandateUnits,
      cpDemands,
      subBrokers,
      cpSnags,
      managedAssets
    ] = await Promise.all([
      RealEstateCommission.find({ tenantId }),
      RealEstateLease.find({ tenantId }),
      RealEstateProperty.find({ tenantId }),
      RealEstateDeal.find({ tenantId, vertical: 'broker_os' }),
      RealEstateLead.find({ tenantId, vertical: 'broker_os' }),
      RealEstateMandate.find({ tenantId, vertical: 'broker_os' }).lean(),
      RealEstateUnit.find({ tenantId, vertical: 'broker_os' }).select('status').lean(),
      RealEstateDemand.find({ tenantId, vertical: 'broker_os' }).select('totalDue paidAmount status').lean(),
      RealEstateSubBroker.countDocuments({ tenantId, vertical: 'broker_os', active: true }),
      RealEstateSnag.countDocuments({ tenantId, vertical: 'broker_os', status: { $ne: 'Verified Closed' } }),
      RealEstateManagedAsset.find({ tenantId, vertical: 'broker_os' }).select('mandateStatus maintenanceTickets').lean()
    ]);

    // Financial aggregates
    let totalGrossBrokerage = 0;
    let totalReceived = 0;
    let totalDueReceivables = 0;
    let totalOverdueReceivables = 0;
    let totalTdsDeducted = 0;
    let totalGstLiability = 0;
    let totalDealExpenses = 0;
    let totalTrueNetProfit = 0;
    let totalAncillaryRevenue = 0;
    let overdueTranchesList: any[] = [];

    commissions.forEach(c => {
      totalGrossBrokerage += c.grossCommission || 0;
      totalTdsDeducted += c.tdsDeduction || c.tdsDetails?.amount || 0;
      totalGstLiability += c.gstDetails?.gstAmount || 0;
      totalTrueNetProfit += c.netProfit || c.brokerageRetention || 0;
      totalAncillaryRevenue += c.ancillary?.totalAncillaryRevenue || 0;

      const exps = c.expenses || [];
      exps.forEach((e: any) => {
        totalDealExpenses += e.amount || 0;
      });

      const tranches = c.tranches || [];
      tranches.forEach((t: any) => {
        if (t.status === 'Received') {
          totalReceived += t.amount || 0;
        } else if (t.status === 'Due') {
          totalDueReceivables += t.amount || 0;
        } else if (t.status === 'Overdue') {
          totalOverdueReceivables += t.amount || 0;
          overdueTranchesList.push({
            dealNumber: c.dealNumber,
            clientName: c.clientName,
            propertyTitle: c.propertyTitle,
            developerName: c.developerName || 'Direct Owner',
            trancheNumber: t.trancheNumber,
            name: t.name,
            amount: t.amount,
            dueDate: t.dueDate
          });
        }
      });
    });

    // Leave & License Renewal Radar
    const now = new Date();
    const fortyFiveDaysLater = new Date(Date.now() + 45 * 86400000);
    const expiringLeases = leases.filter(l => {
      const end = new Date(l.leaseEndDate);
      return end >= now && end <= fortyFiveDaysLater;
    });

    let recurringRenewalPipelineValue = 0;
    expiringLeases.forEach(l => {
      // 1 month rent or custom broker commission
      recurringRenewalPipelineValue += l.brokerRenewalCommission || l.monthlyRent || 0;
    });

    // Co-Broking & Inventory categorization
    const inventorySummary = {
      primaryDeveloper: properties.filter(p => p.inventoryCategory === 'Primary Developer').length,
      resaleDirect: properties.filter(p => p.inventoryCategory === 'Resale Direct').length,
      rental: properties.filter(p => p.inventoryCategory === 'Rental').length,
      coBrokingNetwork: properties.filter(p => p.inventoryCategory === 'Co-Broking Network').length,
      totalStock: properties.length
    };

    // Co-brokered active deals
    const coBrokeredDealsCount = deals.filter(d => d.coBroker?.isCoBrokered).length;

    const pendingCollectionsAmount = cpDemands.reduce(
      (sum: number, d: any) => sum + Math.max(0, (d.totalDue || 0) - (d.paidAmount || 0)),
      0
    );
    const loansInProgressCount = deals.filter(
      (d: any) =>
        d.homeLoan?.required &&
        d.homeLoan?.stage &&
        d.homeLoan.stage !== 'Disbursed'
    ).length;
    const openMaintenanceTicketsCount = managedAssets.reduce(
      (sum: number, asset: any) =>
        sum +
        (asset.maintenanceTickets || []).filter((t: any) => t.status !== 'Completed').length,
      0
    );

    res.json({
      success: true,
      summary: {
        postDevelopment: {
          activeMandatesCount: mandates.filter((m: any) => m.status === 'Active').length,
          mandateUnitsAvailable: mandateUnits.filter((u: any) => u.status === 'Available').length,
          mandateUnitsTotal: mandateUnits.length,
          pendingCollectionsAmount,
          loansInProgressCount,
          subBrokersCount: subBrokers,
          managedAssetsCount: managedAssets.length,
          openSnagsCount: cpSnags,
          openMaintenanceTicketsCount
        },
        financials: {
          totalGrossBrokerage,
          totalReceived,
          totalDueReceivables,
          totalOverdueReceivables,
          totalTdsDeducted,
          totalGstLiability,
          totalDealExpenses,
          totalTrueNetProfit,
          totalAncillaryRevenue,
          collectionRatioPct: totalGrossBrokerage > 0 ? Number(((totalReceived / totalGrossBrokerage) * 100).toFixed(1)) : 0
        },
        overdueTranches: overdueTranchesList,
        rentalRenewals: {
          expiringCount: expiringLeases.length,
          pipelineValue: recurringRenewalPipelineValue,
          upcomingLeases: expiringLeases.map(l => ({
            leaseNumber: l.leaseNumber,
            tenantName: l.tenantName,
            propertyTitle: l.propertyTitle,
            monthlyRent: l.monthlyRent,
            escalatedNewRent: l.escalatedNewRent || Math.round(l.monthlyRent * 1.05),
            annualEscalationPercentage: l.annualEscalationPercentage || 5,
            leaseEndDate: l.leaseEndDate,
            renewalStatus: l.renewalStatus || 'Not Due'
          }))
        },
        inventorySummary,
        coBroking: {
          activeNetworkListings: inventorySummary.coBrokingNetwork,
          coBrokeredDealsCount
        },
        leadsTelemetry: {
          total: leads.length,
          hotLeads: leads.filter(l => l.rating === 'Hot').length,
          pendingSiteVisits: leads.filter(l => l.stage === 'Site Visit Scheduled').length
        }
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/real-estate/broker/parse-group-text
// Parses raw WhatsApp forwarded text into structured listing/lead
router.post('/broker/parse-group-text', async (req: Request, res: Response) => {
  try {
    const rawText = typeof req.body.rawText === 'string' ? req.body.rawText.trim() : '';
    if (!rawText) {
      return res.status(400).json({ success: false, error: 'Raw WhatsApp message text is required.' });
    }

    // 1. Detect Intent: Buy / Sell / Rent / Requirement
    let intent: 'Requirement' | 'Listing (Sale)' | 'Listing (Rent)' = 'Requirement';
    const lower = rawText.toLowerCase();

    const isRent = lower.includes('rent') || lower.includes('lease') || lower.includes('/mo') || lower.includes('per month') || lower.includes('deposit');
    const isDirectAvailable = lower.includes('available') || lower.includes('for sale') || lower.includes('direct inventory') || lower.includes('ready to move') || lower.includes('possession');
    const isRequirement = lower.includes('req') || lower.includes('required') || lower.includes('looking for') || lower.includes('need') || lower.includes('client wants');

    if (isRequirement) {
      intent = 'Requirement';
    } else if (isRent) {
      intent = 'Listing (Rent)';
    } else {
      intent = 'Listing (Sale)';
    }

    // 2. Detect BHK
    let bhk = '2 BHK';
    const bhkMatch = rawText.match(/(\d(?:\.5)?)\s*(?:bhk|rk|bed|bedroom)/i);
    if (bhkMatch) {
      bhk = `${bhkMatch[1]} BHK`;
    } else if (lower.includes('studio')) {
      bhk = 'Studio';
    } else if (lower.includes('penthouse')) {
      bhk = 'Penthouse';
    } else if (lower.includes('villa')) {
      bhk = 'Villa';
    }

    // 3. Detect Budget / Price
    let budgetDisplay = 'On Request';
    let budgetNumeric = 0;
    const crMatch = rawText.match(/(\d+(?:\.\d+)?)\s*(?:cr|crore|crores)/i);
    const lacMatch = rawText.match(/(\d+(?:\.\d+)?)\s*(?:lac|lacs|lakh|lakhs|l)/i);
    const kMatch = rawText.match(/(\d+(?:\.\d+)?)\s*(?:k|thousand)/i);

    if (crMatch) {
      const val = parseFloat(crMatch[1]);
      budgetNumeric = val * 10000000;
      budgetDisplay = `₹${val} Cr`;
    } else if (lacMatch) {
      const val = parseFloat(lacMatch[1]);
      budgetNumeric = val * 100000;
      budgetDisplay = `₹${val} Lakhs`;
    } else if (kMatch) {
      const val = parseFloat(kMatch[1]);
      budgetNumeric = val * 1000;
      budgetDisplay = `₹${val}k/mo`;
    }

    // 4. Detect Locality / Project
    let locality = 'Mumbai / MMR';
    const localities = [
      'Bandra West', 'Bandra East', 'BKC', 'Bandra Kurla Complex', 'Khar', 'Santacruz',
      'Juhu', 'Andheri West', 'Andheri East', 'Powai', 'Worli', 'Lower Parel',
      'Prabhadevi', 'Dadar', 'Thane West', 'Ghodbunder Road', 'Kalyan', 'Navi Mumbai',
      'Vashi', 'Nerul', 'Kharghar', 'Whitefield', 'Indiranagar', 'Gurugram', 'Golf Course Road'
    ];
    for (const loc of localities) {
      if (lower.includes(loc.toLowerCase())) {
        locality = loc;
        break;
      }
    }

    // 5. Detect Furnishing
    let furnishing = 'Semi-Furnished';
    if (lower.includes('fully') || lower.includes('furnished')) {
      furnishing = 'Furnished';
    } else if (lower.includes('raw') || lower.includes('unfurnished') || lower.includes('bare')) {
      furnishing = 'Unfurnished';
    }

    // 6. Detect Phone Numbers
    const phoneMatch = rawText.match(/(?:\+91[\-\s]?)?[6-9]\d{9}/);
    const contactPhone = phoneMatch ? phoneMatch[0] : '';

    res.json({
      success: true,
      parsed: {
        rawText,
        intent,
        bhk,
        budgetNumeric,
        budgetDisplay,
        locality,
        furnishing,
        contactPhone,
        confidenceScore: 92,
        suggestedTitle: `${bhk} ${intent === 'Listing (Rent)' ? 'Rental' : 'Apartment'} in ${locality}`,
        extractedAt: new Date()
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/real-estate/broker/lock-split
// 1-Tap Digital Co-Broking Split Lock with SHA-256 agreement stamp
router.post('/broker/lock-split', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const {
      dealId,
      dealNumber,
      partnerBrokerName,
      partnerReraId,
      splitRatio = '50:50',
      clientName,
      propertyTitle
    } = req.body;

    if (!partnerBrokerName || !partnerReraId) {
      return res.status(400).json({
        success: false,
        error: 'Partner broker name and RERA registration ID are required for digital split lock.'
      });
    }

    const timestamp = new Date().toISOString();
    const payload = `${tenantId}:${dealNumber || dealId}:${partnerBrokerName}:${partnerReraId}:${splitRatio}:${timestamp}`;
    const agreementHash = `SHA256-CB-${crypto.createHash('sha256').update(payload).digest('hex').substring(0, 16).toUpperCase()}`;

    // If dealId or dealNumber provided, update deal
    if (dealId && mongoose.Types.ObjectId.isValid(dealId)) {
      await RealEstateDeal.findOneAndUpdate(
        { _id: dealId, tenantId },
        {
          $set: {
            coBroker: {
              isCoBrokered: true,
              partnerBrokerName,
              partnerReraId,
              splitRatio,
              splitLockedAt: new Date(),
              agreementHash
            }
          }
        }
      );
    }

    systemLogService.logInfo(
      'REAL_ESTATE',
      'CO_BROKING_SPLIT_LOCKED',
      `Locked ${splitRatio} digital split agreement with ${partnerBrokerName} (${partnerReraId}) for deal ${dealNumber || propertyTitle}`,
      {
        tenantId,
        vertical: 'broker_os',
        req,
        details: { partnerBrokerName, partnerReraId, splitRatio, agreementHash }
      }
    );

    res.json({
      success: true,
      lockRecord: {
        agreementHash,
        partnerBrokerName,
        partnerReraId,
        splitRatio,
        clientName,
        propertyTitle,
        lockedAt: timestamp,
        status: 'Enforceable Timestamped Lock'
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/real-estate/broker/export-tally
// Generates Tally Prime XML for sales and journal vouchers
router.post('/broker/export-tally', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureSeeded(tenantId);

    const commissions = await RealEstateCommission.find({ tenantId, currency: 'INR' });

    // Generate valid Tally Prime XML structure
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    let vouchersXml = '';

    commissions.forEach((comm, idx) => {
      const invNo = comm.gstDetails?.invoiceNumber || `INV-${comm.dealNumber}`;
      const gstAmt = comm.gstDetails?.gstAmount || Math.round(comm.grossCommission * 0.18);
      const cgst = Math.round(gstAmt / 2);
      const sgst = Math.round(gstAmt / 2);
      const tdsAmt = comm.tdsDetails?.amount || Math.round(comm.grossCommission * 0.05);

      vouchersXml += `
    <VOUCHER VCHTYPE="Sales" ACTION="Create" OBJVIEW="Invoice Voucher View">
      <DATE>${dateStr}</DATE>
      <VOUCHERTYPENAME>Sales</VOUCHERTYPENAME>
      <VOUCHERNUMBER>${invNo}</VOUCHERNUMBER>
      <PARTYLEDGERNAME>${comm.developerName || comm.clientName}</PARTYLEDGERNAME>
      <NARRATION>Brokerage commission for ${comm.propertyTitle} Deal ${comm.dealNumber}. TDS 194H deducted: Rs.${tdsAmt}</NARRATION>
      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>${comm.developerName || comm.clientName}</LEDGERNAME>
        <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
        <AMOUNT>-${comm.grossCommission + gstAmt}</AMOUNT>
      </ALLLEDGERENTRIES.LIST>
      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>Real Estate Brokerage Income</LEDGERNAME>
        <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
        <AMOUNT>${comm.grossCommission}</AMOUNT>
      </ALLLEDGERENTRIES.LIST>
      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>Output CGST @ 9%</LEDGERNAME>
        <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
        <AMOUNT>${cgst}</AMOUNT>
      </ALLLEDGERENTRIES.LIST>
      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>Output SGST @ 9%</LEDGERNAME>
        <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
        <AMOUNT>${sgst}</AMOUNT>
      </ALLLEDGERENTRIES.LIST>
    </VOUCHER>
    <VOUCHER VCHTYPE="Journal" ACTION="Create">
      <DATE>${dateStr}</DATE>
      <VOUCHERTYPENAME>Journal</VOUCHERTYPENAME>
      <VOUCHERNUMBER>TDS-${comm.dealNumber}</VOUCHERNUMBER>
      <NARRATION>TDS Receivable Section 194H on ${comm.dealNumber}</NARRATION>
      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>TDS Receivable (Section 194H)</LEDGERNAME>
        <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
        <AMOUNT>-${tdsAmt}</AMOUNT>
      </ALLLEDGERENTRIES.LIST>
      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>${comm.developerName || comm.clientName}</LEDGERNAME>
        <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
        <AMOUNT>${tdsAmt}</AMOUNT>
      </ALLLEDGERENTRIES.LIST>
    </VOUCHER>`;
    });

    const fullTallyXml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
      </REQUESTDESC>
      <REQUESTDATA>
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          ${vouchersXml}
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;

    res.json({
      success: true,
      voucherCount: commissions.length * 2,
      xmlContent: fullTallyXml,
      generatedAt: new Date()
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/real-estate/broker/tag-developer-lead
// Generates developer CP tagging certificate proof
router.post('/broker/tag-developer-lead', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const {
      leadId,
      developerName,
      projectReraId,
      clientName,
      clientPhone,
      brokerReraId
    } = req.body;

    if (!developerName || !clientName || !clientPhone) {
      return res.status(400).json({
        success: false,
        error: 'Developer name, client name, and phone are required for CP Tagging.'
      });
    }

    const timestamp = new Date().toISOString();
    const payload = `${tenantId}:${developerName}:${clientName}:${clientPhone}:${timestamp}`;
    const certificateHash = `CPTAG-${crypto.createHash('sha256').update(payload).digest('hex').substring(0, 16).toUpperCase()}`;

    if (leadId && mongoose.Types.ObjectId.isValid(leadId)) {
      await RealEstateLead.findOneAndUpdate(
        { _id: leadId, tenantId },
        {
          $set: {
            channelPartnerNotes: `CP Tagged with ${developerName}. Hash: ${certificateHash}`
          }
        }
      );
    }

    res.json({
      success: true,
      certificate: {
        certificateHash,
        developerName,
        projectReraId: projectReraId || 'MH-RERA-P51800000001',
        clientName,
        clientPhone: clientPhone.replace(/(\d{2})\d{4}(\d{4})/, '$1****$2'),
        brokerReraId: brokerReraId || 'MH-RERA-A51800012345',
        taggedAt: timestamp,
        validityDays: 90,
        status: 'Active Protection'
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/real-estate/broker/add-deal-expense
// Adds deal-level expense & updates true net profit
router.post('/broker/add-deal-expense', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const {
      dealNumber,
      category = 'Fuel/Travel',
      description,
      amount,
      receiptUrl
    } = req.body;

    if (!dealNumber || !amount || !description) {
      return res.status(400).json({
        success: false,
        error: 'dealNumber, description, and amount are required.'
      });
    }

    const comm = await RealEstateCommission.findOne({ dealNumber, tenantId });
    if (!comm) {
      return res.status(404).json({ success: false, error: `Commission record for ${dealNumber} not found.` });
    }

    const expenseId = `EXP-${Date.now().toString().slice(-4)}`;
    comm.expenses.push({
      expenseId,
      category,
      description,
      amount: Number(amount),
      receiptUrl,
      date: new Date()
    });

    // Recalculate netProfit
    const totalExp = comm.expenses.reduce((sum: number, e: any) => sum + (e.amount || 0), 0);
    comm.netProfit = comm.brokerageRetention - totalExp - (comm.tdsDeduction || 0);

    await comm.save();

    res.json({
      success: true,
      commission: comm,
      message: `Expense ₹${amount} logged for deal ${dealNumber}. Net profit updated to ₹${comm.netProfit}.`
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 9. INDIA SETTINGS, LEGAL CLEARANCE & PROJECT STATUTORY APPROVALS ─────────

router.get('/settings', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const settings = await getOrCreateRealEstateSettings(tenantId);
    res.json({
      success: true,
      settings,
      statePresets: INDIAN_STATE_TAX_PRESETS,
      tenPointTemplate: DEFAULT_TEN_POINT_CHECKLIST
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/settings', requireRealEstateAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const settings = await getOrCreateRealEstateSettings(tenantId);
    const body = sanitizeInput(req.body || {});

    if (body.taxProfile && typeof body.taxProfile === 'object') {
      const requestedCode = String(body.taxProfile.activeStatePreset || settings.taxProfile.activeStatePreset).toUpperCase() as IndianStateTaxPresetCode;
      const preset = INDIAN_STATE_TAX_PRESETS[requestedCode] || INDIAN_STATE_TAX_PRESETS.MH;
      const applyPreset = Boolean(body.applyPresetDefaults);

      settings.taxProfile = {
        activeStatePreset: preset.code,
        stampDutyPct: applyPreset
          ? preset.stampDutyPct
          : clampNumber(body.taxProfile.stampDutyPct, 0, 15, settings.taxProfile.stampDutyPct),
        femaleBuyerRebatePct: applyPreset
          ? preset.femaleBuyerRebatePct
          : clampNumber(body.taxProfile.femaleBuyerRebatePct, 0, 5, settings.taxProfile.femaleBuyerRebatePct),
        registrationPct: applyPreset
          ? preset.registrationPct
          : clampNumber(body.taxProfile.registrationPct, 0, 10, settings.taxProfile.registrationPct),
        registrationCap: applyPreset
          ? preset.registrationCap
          : clampNumber(body.taxProfile.registrationCap, 0, 5000000, settings.taxProfile.registrationCap),
        underConstructionGstPct: applyPreset
          ? preset.underConstructionGstPct
          : clampNumber(body.taxProfile.underConstructionGstPct, 0, 28, settings.taxProfile.underConstructionGstPct),
        affordableGstPct: applyPreset
          ? preset.affordableGstPct
          : clampNumber(body.taxProfile.affordableGstPct, 0, 18, settings.taxProfile.affordableGstPct),
        commercialGstPct: applyPreset
          ? preset.commercialGstPct
          : clampNumber(body.taxProfile.commercialGstPct, 0, 28, settings.taxProfile.commercialGstPct),
        readyToMoveOcGstPct: applyPreset
          ? preset.readyToMoveOcGstPct
          : clampNumber(body.taxProfile.readyToMoveOcGstPct, 0, 12, settings.taxProfile.readyToMoveOcGstPct),
        applyCircleRateFloor:
          body.taxProfile.applyCircleRateFloor !== undefined
            ? Boolean(body.taxProfile.applyCircleRateFloor)
            : settings.taxProfile.applyCircleRateFloor,
        defaultCircleRatePerSqFt: clampNumber(
          body.taxProfile.defaultCircleRatePerSqFt,
          0,
          1000000,
          settings.taxProfile.defaultCircleRatePerSqFt
        )
      };
    }

    if (body.complianceRules && typeof body.complianceRules === 'object') {
      settings.complianceRules = {
        enforcementMode: body.complianceRules.enforcementMode === 'strict' ? 'strict' : 'warn',
        tokenValidityDays: clampNumber(
          body.complianceRules.tokenValidityDays,
          1,
          180,
          settings.complianceRules.tokenValidityDays
        ),
        preBbaBookingCapPct: clampNumber(
          body.complianceRules.preBbaBookingCapPct,
          1,
          100,
          settings.complianceRules.preBbaBookingCapPct
        ),
        requireBbaForDemandAboveCap:
          body.complianceRules.requireBbaForDemandAboveCap !== undefined
            ? Boolean(body.complianceRules.requireBbaForDemandAboveCap)
            : settings.complianceRules.requireBbaForDemandAboveCap
      };
    }

    if (Array.isArray(body.legalDocumentTemplates)) {
      const validCategories = new Set(['Primary Developer', 'Resale Direct', 'Plot / Land', 'Commercial', 'Rental']);
      settings.legalDocumentTemplates = body.legalDocumentTemplates
        .slice(0, 80)
        .filter((item: any) => item && typeof item.label === 'string' && validCategories.has(item.category))
        .map((item: any, idx: number) => ({
          docKey: String(item.docKey || `custom_doc_${idx}`).trim().slice(0, 60),
          label: String(item.label).trim().slice(0, 140),
          category: item.category,
          required: Boolean(item.required),
          description: item.description ? String(item.description).trim().slice(0, 260) : undefined
        }));
    }

    if (body.taxonomyConfig && typeof body.taxonomyConfig === 'object') {
      const customUnitTypes = Array.isArray(body.taxonomyConfig.customUnitTypes)
        ? body.taxonomyConfig.customUnitTypes
            .map((v: any) => String(v || '').trim().slice(0, 48))
            .filter(Boolean)
            .slice(0, 30)
        : settings.taxonomyConfig?.customUnitTypes || DEFAULT_UNIT_TYPES;

      const parkingTypes = Array.isArray(body.taxonomyConfig.parkingTypes)
        ? body.taxonomyConfig.parkingTypes
            .slice(0, 20)
            .filter((p: any) => p && typeof p.label === 'string')
            .map((p: any, idx: number) => ({
              key: String(p.key || `parking_${idx}`).trim().slice(0, 40),
              label: String(p.label).trim().slice(0, 80),
              defaultCostInr: clampNumber(p.defaultCostInr, 0, 50000000, 500000)
            }))
        : settings.taxonomyConfig?.parkingTypes || DEFAULT_PARKING_TYPES;

      settings.taxonomyConfig = { customUnitTypes, parkingTypes };
    }

    if (body.investmentBenchmarks && typeof body.investmentBenchmarks === 'object') {
      settings.investmentBenchmarks = {
        residentialRentalYieldPct: clampNumber(
          body.investmentBenchmarks.residentialRentalYieldPct,
          0,
          25,
          settings.investmentBenchmarks.residentialRentalYieldPct
        ),
        commercialRentalYieldPct: clampNumber(
          body.investmentBenchmarks.commercialRentalYieldPct,
          0,
          30,
          settings.investmentBenchmarks.commercialRentalYieldPct
        ),
        defaultAnnualAppreciationPct: clampNumber(
          body.investmentBenchmarks.defaultAnnualAppreciationPct,
          0,
          40,
          settings.investmentBenchmarks.defaultAnnualAppreciationPct
        ),
        defaultHoldYears: clampNumber(
          body.investmentBenchmarks.defaultHoldYears,
          1,
          40,
          settings.investmentBenchmarks.defaultHoldYears
        )
      };
    }

    if (body.publicShareDefaults && typeof body.publicShareDefaults === 'object') {
      const psd = body.publicShareDefaults;
      settings.publicShareDefaults = {
        hideSoldUnits:
          psd.hideSoldUnits !== undefined ? Boolean(psd.hideSoldUnits) : Boolean(settings.publicShareDefaults?.hideSoldUnits ?? true),
        hideHeldUnits:
          psd.hideHeldUnits !== undefined ? Boolean(psd.hideHeldUnits) : Boolean(settings.publicShareDefaults?.hideHeldUnits ?? false),
        hideExactPrice:
          psd.hideExactPrice !== undefined ? Boolean(psd.hideExactPrice) : Boolean(settings.publicShareDefaults?.hideExactPrice ?? false),
        hideCostSheet:
          psd.hideCostSheet !== undefined ? Boolean(psd.hideCostSheet) : Boolean(settings.publicShareDefaults?.hideCostSheet ?? false),
        hideLegalDocs:
          psd.hideLegalDocs !== undefined ? Boolean(psd.hideLegalDocs) : Boolean(settings.publicShareDefaults?.hideLegalDocs ?? false),
        hideContactOwner:
          psd.hideContactOwner !== undefined ? Boolean(psd.hideContactOwner) : Boolean(settings.publicShareDefaults?.hideContactOwner ?? false),
        defaultExpiryDays: clampNumber(
          psd.defaultExpiryDays,
          0,
          365,
          settings.publicShareDefaults?.defaultExpiryDays ?? 0
        )
      };
    }

    await settings.save();

    systemLogService.logInfo(
      'REAL_ESTATE',
      'RE_SETTINGS_UPDATED',
      `Updated India Real Estate tax & compliance settings (State: ${settings.taxProfile.activeStatePreset}, Enforcement: ${settings.complianceRules.enforcementMode}).`,
      {
        tenantId,
        vertical: 'developer_os',
        req,
        details: {
          statePreset: settings.taxProfile.activeStatePreset,
          enforcementMode: settings.complianceRules.enforcementMode,
          preBbaBookingCapPct: settings.complianceRules.preBbaBookingCapPct
        }
      }
    );

    res.json({ success: true, settings });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/properties/:id/legal-docs', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'property ID')) return;

    const clean = sanitizeInput(req.body || {});
    const updateDoc: Record<string, any> = {};

    if (Array.isArray(clean.legalDocuments)) {
      const validStatuses = new Set(['Pending', 'Verified', 'Issue Flagged', 'N/A']);
      updateDoc.legalDocuments = clean.legalDocuments.slice(0, 60).map((d: any, idx: number) => ({
        docKey: String(d.docKey || `doc_${idx}`).slice(0, 60),
        label: String(d.label || 'Document').slice(0, 140),
        status: validStatuses.has(d.status) ? d.status : 'Pending',
        referenceNo: d.referenceNo ? String(d.referenceNo).slice(0, 80) : undefined,
        verifiedAt: d.status === 'Verified' ? d.verifiedAt || new Date() : undefined,
        documentUrl: d.documentUrl ? String(d.documentUrl).slice(0, 300) : undefined,
        notes: d.notes ? String(d.notes).slice(0, 300) : undefined,
        required: Boolean(d.required !== false)
      }));
    }

    if (Array.isArray(clean.tenPointChecklist)) {
      updateDoc.tenPointChecklist = clean.tenPointChecklist.slice(0, 20).map((pt: any, idx: number) => ({
        pointKey: String(pt.pointKey || `point_${idx}`).slice(0, 60),
        title: String(pt.title || 'Check').slice(0, 180),
        verified: Boolean(pt.verified),
        notes: pt.notes ? String(pt.notes).slice(0, 300) : undefined
      }));
    }

    if (clean.isOcReceived !== undefined) updateDoc.isOcReceived = Boolean(clean.isOcReceived);
    if (clean.circleRatePerSqFt !== undefined) {
      updateDoc.circleRatePerSqFt = clampNumber(clean.circleRatePerSqFt, 0, 1000000, 0);
    }

    const property = await RealEstateProperty.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: updateDoc },
      { new: true, runValidators: true }
    );
    if (!property) return res.status(404).json({ success: false, error: 'Property not found' });

    systemLogService.logInfo(
      'REAL_ESTATE',
      'PROPERTY_LEGAL_DOCS_UPDATED',
      `Updated legal due-diligence checklist for property "${property.title}".`,
      {
        tenantId,
        vertical: 'broker_os',
        req,
        target: { type: 'property', id: property._id.toString(), name: property.title }
      }
    );

    res.json({ success: true, property });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/deals/:id/compliance', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'deal ID')) return;

    const settings = await getOrCreateRealEstateSettings(tenantId);
    const clean = sanitizeInput(req.body || {});
    const updateDoc: Record<string, any> = {};

    if (Array.isArray(clean.legalChecklist)) {
      const validStatuses = new Set(['Pending', 'Verified', 'Issue Flagged', 'N/A']);
      const normalized = clean.legalChecklist.slice(0, 60).map((d: any, idx: number) => ({
        docKey: String(d.docKey || `doc_${idx}`).slice(0, 60),
        label: String(d.label || 'Document').slice(0, 140),
        status: validStatuses.has(d.status) ? d.status : 'Pending',
        referenceNo: d.referenceNo ? String(d.referenceNo).slice(0, 80) : undefined,
        verifiedAt: d.status === 'Verified' ? d.verifiedAt || new Date() : undefined,
        documentUrl: d.documentUrl ? String(d.documentUrl).slice(0, 300) : undefined,
        notes: d.notes ? String(d.notes).slice(0, 300) : undefined,
        required: Boolean(d.required !== false)
      }));
      updateDoc.legalChecklist = normalized;
      updateDoc.legalClearanceSummary = computeLegalClearanceSummary(normalized);
    }

    if (Array.isArray(clean.tenPointChecklist)) {
      updateDoc.tenPointChecklist = clean.tenPointChecklist.slice(0, 20).map((pt: any, idx: number) => ({
        pointKey: String(pt.pointKey || `point_${idx}`).slice(0, 60),
        title: String(pt.title || 'Check').slice(0, 180),
        verified: Boolean(pt.verified),
        notes: pt.notes ? String(pt.notes).slice(0, 300) : undefined
      }));
    }

    if (clean.tokenAmount !== undefined) {
      updateDoc.tokenAmount = clampNumber(clean.tokenAmount, 0, 1000000000, 0);
    }
    if (clean.tokenReceivedAt) {
      const recDate = new Date(clean.tokenReceivedAt);
      if (!Number.isNaN(recDate.getTime())) {
        updateDoc.tokenReceivedAt = recDate;
        if (!clean.tokenExpiresAt) {
          const validDays = clampNumber(settings.complianceRules.tokenValidityDays, 1, 180, 30);
          updateDoc.tokenExpiresAt = new Date(recDate.getTime() + validDays * 86400000);
        }
      }
    }
    if (clean.tokenExpiresAt) {
      const expDate = new Date(clean.tokenExpiresAt);
      if (!Number.isNaN(expDate.getTime())) updateDoc.tokenExpiresAt = expDate;
    }
    if (clean.circleRateValue !== undefined) {
      updateDoc.circleRateValue = clampNumber(clean.circleRateValue, 0, 100000000000, 0);
    }

    const deal = await RealEstateDeal.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: updateDoc },
      { new: true, runValidators: true }
    );
    if (!deal) return res.status(404).json({ success: false, error: 'Deal not found' });

    systemLogService.logInfo(
      'REAL_ESTATE',
      'DEAL_COMPLIANCE_UPDATED',
      `Updated legal due-diligence & token compliance for deal ${deal.dealNumber}.`,
      {
        tenantId,
        vertical: 'broker_os',
        req,
        target: { type: 'deal', id: deal._id.toString(), name: deal.dealNumber }
      }
    );

    res.json({ success: true, deal });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/projects/:id/statutory-approvals', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'project ID')) return;

    const clean = sanitizeInput(req.body || {});
    const updateDoc: Record<string, any> = {};

    if (clean.permissibleFsi !== undefined) {
      updateDoc.permissibleFsi = clampNumber(clean.permissibleFsi, 0, 50, 1.33);
    }
    if (clean.buildableLandPct !== undefined) {
      const b = clampNumber(clean.buildableLandPct, 1, 100, 30);
      updateDoc.buildableLandPct = b;
      if (clean.openSpacePct === undefined) updateDoc.openSpacePct = Math.max(0, 100 - b);
    }
    if (clean.openSpacePct !== undefined) {
      updateDoc.openSpacePct = clampNumber(clean.openSpacePct, 0, 99, 70);
    }

    if (clean.statutoryApprovals && typeof clean.statutoryApprovals === 'object') {
      const sa = clean.statutoryApprovals;
      updateDoc.statutoryApprovals = {
        reraVerified: Boolean(sa.reraVerified),
        layoutApprovalNo: sa.layoutApprovalNo ? String(sa.layoutApprovalNo).slice(0, 80) : undefined,
        layoutApprovalUrl: sa.layoutApprovalUrl ? String(sa.layoutApprovalUrl).slice(0, 300) : undefined,
        commencementCertNo: sa.commencementCertNo ? String(sa.commencementCertNo).slice(0, 80) : undefined,
        commencementDate: sa.commencementDate ? String(sa.commencementDate).slice(0, 40) : undefined,
        ccVerified: Boolean(sa.ccVerified),
        occupancyCertNo: sa.occupancyCertNo ? String(sa.occupancyCertNo).slice(0, 80) : undefined,
        occupancyDate: sa.occupancyDate ? String(sa.occupancyDate).slice(0, 40) : undefined,
        ocVerified: Boolean(sa.ocVerified),
        landParcelNotes: sa.landParcelNotes ? String(sa.landParcelNotes).slice(0, 400) : undefined
      };
      if (sa.ocVerified && clean.markReadyToMove !== false) {
        updateDoc.status = 'Ready to Move';
      }
    }

    if (clean.taxOverrides && typeof clean.taxOverrides === 'object') {
      const to = clean.taxOverrides;
      updateDoc.taxOverrides = {
        statePreset: to.statePreset ? String(to.statePreset).toUpperCase().slice(0, 10) : undefined,
        circleRatePerSqFt:
          to.circleRatePerSqFt !== undefined ? clampNumber(to.circleRatePerSqFt, 0, 1000000, 0) : undefined,
        stampDutyPct: to.stampDutyPct !== undefined ? clampNumber(to.stampDutyPct, 0, 15, 6) : undefined,
        registrationPct:
          to.registrationPct !== undefined ? clampNumber(to.registrationPct, 0, 10, 1) : undefined,
        registrationCap:
          to.registrationCap !== undefined ? clampNumber(to.registrationCap, 0, 5000000, 30000) : undefined,
        gstPctOverride:
          to.gstPctOverride !== undefined ? clampNumber(to.gstPctOverride, 0, 28, 5) : undefined
      };
    }

    const project = await RealEstateProject.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: updateDoc },
      { new: true, runValidators: true }
    );
    if (!project) return res.status(404).json({ success: false, error: 'Project not found' });

    if (project.statutoryApprovals?.ocVerified) {
      await RealEstateUnit.updateMany(
        { tenantId, $or: [{ projectId: project.projectCode }, { projectId: project._id.toString() }, { projectName: project.name }] },
        { $set: { isOcReceived: true } }
      );
    }

    systemLogService.logInfo(
      'REAL_ESTATE',
      'PROJECT_APPROVALS_UPDATED',
      `Updated statutory approvals (CC: ${project.statutoryApprovals?.ccVerified ? 'Verified' : 'Pending'}, OC: ${project.statutoryApprovals?.ocVerified ? 'Verified' : 'Pending'}) for ${project.name}.`,
      {
        tenantId,
        vertical: 'developer_os',
        req,
        target: { type: 'project', id: project._id.toString(), name: project.name }
      }
    );

    res.json({ success: true, project });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.use('/', createVastuRouter((tId) => ensureSeeded(tId)));

export default router;
