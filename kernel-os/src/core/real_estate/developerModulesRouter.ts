import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import RealEstateMilestone from '../../models/real_estate/RealEstateMilestone';
import RealEstateSnag from '../../models/real_estate/RealEstateSnag';
import RealEstateChannelPartner from '../../models/real_estate/RealEstateChannelPartner';
import RealEstateDemand from '../../models/real_estate/RealEstateDemand';
import RealEstateCampaign from '../../models/real_estate/RealEstateCampaign';
import RealEstateSociety from '../../models/real_estate/RealEstateSociety';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import RealEstateUnit from '../../models/real_estate/RealEstateUnit';
import RealEstateDeal from '../../models/real_estate/RealEstateDeal';
import RealEstateProject from '../../models/real_estate/RealEstateProject';
import RealEstateSiteVisit from '../../models/real_estate/RealEstateSiteVisit';
import RealEstateCommission from '../../models/real_estate/RealEstateCommission';
import RealEstateLease from '../../models/real_estate/RealEstateLease';
import RealEstateProperty from '../../models/real_estate/RealEstateProperty';
import RealEstateMandate from '../../models/real_estate/RealEstateMandate';
import RealEstateSubBroker from '../../models/real_estate/RealEstateSubBroker';
import RealEstateManagedAsset from '../../models/real_estate/RealEstateManagedAsset';
import { getOrCreateRealEstateSettings } from '../../models/real_estate/RealEstateSettings';
import { Tenant } from '../tenant/Tenant';
import User from '../auth/User';
import { buildTimeScopeWindow, isDateInRange, normalizeWidgetTimeScope } from '../analytics/timeScopeBuckets';
import {
  clampNumber,
  escapeRegex,
  pickFields,
  requireValidObjectId,
  resolveTenantId,
  sanitizeInput
} from './realEstateSecurity';
import { ensureDeveloperModulesSeeded } from './developerDefaults';
import { systemLogService } from '../logging';

function resolveModulesVertical(req: Request): 'developer_os' | 'broker_os' | undefined {
  const raw = req.query.vertical ?? req.headers['x-active-vertical'];
  if (typeof raw !== 'string') return undefined;
  const val = raw.trim().toLowerCase();
  if (val === 'broker_os' || val === 'broker') return 'broker_os';
  if (val === 'developer_os' || val === 'developer' || val === 'real_estate') return 'developer_os';
  return undefined;
}

function buildVerticalScope(vertical: 'developer_os' | 'broker_os') {
  return vertical === 'broker_os'
    ? { vertical: 'broker_os' }
    : { $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }] };
}

const router = Router();

// ── 1. CIVIL CONSTRUCTION MILESTONES & DEMAND GENERATION ─────────────────────

router.get('/milestones', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureDeveloperModulesSeeded(tenantId);

    const { projectName, status } = req.query;
    const query: Record<string, any> = { tenantId };
    if (projectName && projectName !== 'all') {
      query.projectName = String(projectName).slice(0, 120);
    }
    if (status && status !== 'all') {
      query.status = String(status).slice(0, 40);
    }

    const milestones = await RealEstateMilestone.find(query).sort({ projectName: 1, sequence: 1, createdAt: 1 });
    res.json({ success: true, milestones });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/milestones', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields(req.body, [
      'projectId',
      'projectName',
      'tower',
      'name',
      'sequence',
      'targetDate',
      'status',
      'progress',
      'paymentPercentage',
      'architectCert',
      'reraFormNumber',
      'currency',
      'notes'
    ] as const);

    const progress = clampNumber(clean.progress, 0, 100, 0);
    const status = progress >= 100 ? 'Completed' : (clean.status || (progress > 0 ? 'In Progress' : 'Scheduled'));

    const milestone = await RealEstateMilestone.create({
      ...clean,
      tenantId,
      projectId: clean.projectId || 'PRJ-CUSTOM',
      projectName: clean.projectName || 'Skyline Elysium Towers',
      tower: clean.tower || 'Tower A',
      sequence: clampNumber(clean.sequence, 1, 1000, 1),
      progress,
      paymentPercentage: clampNumber(clean.paymentPercentage, 0, 100, 10),
      status,
      completedAt: status === 'Completed' ? new Date() : undefined
    });

    res.status(201).json({ success: true, milestone });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/milestones/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'milestone ID')) return;

    const clean = pickFields(req.body, [
      'projectName',
      'tower',
      'name',
      'sequence',
      'targetDate',
      'status',
      'progress',
      'paymentPercentage',
      'architectCert',
      'reraFormNumber',
      'notes'
    ] as const);

    if (clean.progress !== undefined) {
      clean.progress = clampNumber(clean.progress, 0, 100, 0);
      if (clean.progress === 100 && !clean.status) clean.status = 'Completed';
    }
    if (clean.paymentPercentage !== undefined) {
      clean.paymentPercentage = clampNumber(clean.paymentPercentage, 0, 100, 10);
    }
    if (clean.status === 'Completed') {
      (clean as any).completedAt = new Date();
      if (clean.progress === undefined) clean.progress = 100;
    }

    const milestone = await RealEstateMilestone.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!milestone) return res.status(404).json({ success: false, error: 'Milestone not found' });

    res.json({ success: true, milestone });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/milestones/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'milestone ID')) return;

    const deleted = await RealEstateMilestone.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) return res.status(404).json({ success: false, error: 'Milestone not found' });

    res.json({ success: true, message: 'Milestone deleted' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/milestones/:id/issue-demand', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'milestone ID')) return;

    const milestone = await RealEstateMilestone.findOne({ _id: req.params.id, tenantId });
    if (!milestone) return res.status(404).json({ success: false, error: 'Milestone not found' });

    const dueDays = clampNumber(req.body?.dueDays, 1, 90, 15);
    const pct = clampNumber(req.body?.paymentPercentage ?? milestone.paymentPercentage, 1, 100, 10);

    // Find booked/sold units or active deals matching this project
    const matchingUnits = await RealEstateUnit.find({
      tenantId,
      projectName: milestone.projectName,
      status: { $in: ['Booked', 'Sold', 'Reserved'] }
    });

    const activeDeals = await RealEstateDeal.find({
      tenantId,
      stage: { $in: ['Token Received', 'Agreement Executed', 'Closed Won'] },
      propertyOrUnitTitle: { $regex: escapeRegex(milestone.projectName.split(' ')[0]), $options: 'i' }
    });

    const targets: Array<{
      dealId?: string;
      dealNumber?: string;
      unitNumber: string;
      buyerName: string;
      buyerPhone: string;
      agreementValue: number;
      currency: 'INR' | 'AED';
    }> = [];

    for (const unit of matchingUnits) {
      targets.push({
        unitNumber: unit.unitNumber,
        buyerName: unit.heldByBuyerName || 'Allottee on Record',
        buyerPhone: unit.salesContact?.agentPhone || '+91 98200 00000',
        agreementValue: unit.totalAgreementValue,
        currency: unit.currency === 'AED' ? 'AED' : 'INR'
      });
    }

    for (const deal of activeDeals) {
      if (!targets.some((t) => t.dealNumber === deal.dealNumber || (deal.unitNumber && t.unitNumber === deal.unitNumber))) {
        targets.push({
          dealId: deal._id.toString(),
          dealNumber: deal.dealNumber,
          unitNumber: deal.unitNumber || deal.propertyOrUnitTitle.slice(0, 18),
          buyerName: deal.clientName,
          buyerPhone: deal.clientPhone,
          agreementValue: deal.dealValue,
          currency: deal.currency === 'AED' ? 'AED' : 'INR'
        });
      }
    }

    // Ensure manual single-buyer override also supported if project has no booked units yet
    if (targets.length === 0 && req.body?.buyerName) {
      targets.push({
        unitNumber: String(req.body.unitNumber || 'A-1001').slice(0, 24),
        buyerName: String(req.body.buyerName).slice(0, 80),
        buyerPhone: String(req.body.buyerPhone || '+91 98200 00000').slice(0, 30),
        agreementValue: clampNumber(req.body.agreementValue, 100000, 10000000000, 35000000),
        currency: milestone.currency === 'AED' ? 'AED' : 'INR'
      });
    }

    if (targets.length === 0) {
      return res.status(400).json({
        success: false,
        error: `No Booked/Reserved units found in ${milestone.projectName} to bill.`
      });
    }

    const settings = await getOrCreateRealEstateSettings(tenantId);
    const matchingProject = await RealEstateProject.findOne({
      tenantId,
      $or: [{ projectCode: milestone.projectId }, { name: milestone.projectName }]
    });
    const isOcExempt = Boolean(matchingProject?.statutoryApprovals?.ocVerified || matchingProject?.status === 'Ready to Move');
    const gstPct = isOcExempt
      ? settings.taxProfile.readyToMoveOcGstPct
      : settings.taxProfile.underConstructionGstPct;

    const preBbaCapPct = clampNumber(settings.complianceRules.preBbaBookingCapPct, 1, 100, 10);
    const complianceWarnings: string[] = [];

    if (settings.complianceRules.requireBbaForDemandAboveCap !== false) {
      for (const t of targets) {
        if (t.dealId) {
          const linkedDeal = activeDeals.find((d) => d._id.toString() === t.dealId);
          if (linkedDeal && linkedDeal.bbaStatus !== 'Executed') {
            const priorBilled = await RealEstateDemand.aggregate([
              { $match: { tenantId, dealId: t.dealId } },
              { $group: { _id: null, sumBase: { $sum: '$baseAmount' } } }
            ]);
            const existingSum = priorBilled[0]?.sumBase || 0;
            const addBase = Math.round(t.agreementValue * (pct / 100));
            const capAmount = Math.round(linkedDeal.dealValue * (preBbaCapPct / 100));
            if (existingSum + addBase > capAmount) {
              complianceWarnings.push(
                `Deal ${linkedDeal.dealNumber} lacks executed BBA: billing ₹${(existingSum + addBase).toLocaleString('en-IN')} exceeds RERA ${preBbaCapPct}% cap (₹${capAmount.toLocaleString('en-IN')}).`
              );
            }
          }
        }
      }
    }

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

    const dueDate = new Date(Date.now() + dueDays * 86400000);
    const createdDemands = [];
    let batchBilled = 0;

    for (const t of targets) {
      const baseAmount = Math.round(t.agreementValue * (pct / 100));
      const gstAmount = Math.round(baseAmount * (gstPct / 100));
      const totalDue = baseAmount + gstAmount;
      batchBilled += totalDue;

      const demand = await RealEstateDemand.create({
        tenantId,
        demandNumber: `DM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`,
        dealId: t.dealId,
        dealNumber: t.dealNumber,
        milestoneId: milestone._id.toString(),
        projectId: milestone.projectId,
        projectName: milestone.projectName,
        unitNumber: t.unitNumber,
        buyerName: t.buyerName,
        buyerPhone: t.buyerPhone,
        milestoneName: `${milestone.name} (${pct}%)`,
        dueDate,
        baseAmount,
        gstAmount,
        totalDue,
        paidAmount: 0,
        escrowPercent: 70,
        currency: 'INR',
        status: 'Issued'
      });
      createdDemands.push(demand);
    }

    milestone.demandIssuedCount = (milestone.demandIssuedCount || 0) + createdDemands.length;
    milestone.demandBilledAmount = (milestone.demandBilledAmount || 0) + batchBilled;
    await milestone.save();

    systemLogService.logInfo('REAL_ESTATE', 'DEMAND_ISSUED', `Issued ${createdDemands.length} milestone demand notice(s) for ${milestone.projectName} — ${milestone.name} (₹${batchBilled.toLocaleString('en-IN')}).`, {
      vertical: 'developer_os',
      tenantId,
      req,
      target: { type: 'milestone', id: milestone._id.toString(), name: milestone.name },
      details: { projectName: milestone.projectName, count: createdDemands.length, batchBilled }
    });

    res.status(201).json({
      success: true,
      milestone,
      demands: createdDemands,
      count: createdDemands.length,
      batchBilled,
      complianceWarnings
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 2. QUALITY SNAGGING & KEY DELIVERY TICKETS ───────────────────────────────

router.get('/snags', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureDeveloperModulesSeeded(tenantId);

    const { projectName, status, severity } = req.query;
    const query: Record<string, any> = {
      tenantId,
      $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }]
    };
    if (projectName && projectName !== 'all') query.projectName = String(projectName).slice(0, 120);
    if (status && status !== 'all') query.status = String(status).slice(0, 40);
    if (severity && severity !== 'all') query.severity = String(severity).slice(0, 40);

    const snags = await RealEstateSnag.find(query).sort({ createdAt: -1 });
    res.json({ success: true, snags });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/snags', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields(req.body, [
      'projectId',
      'projectName',
      'tower',
      'unitNumber',
      'title',
      'category',
      'severity',
      'status',
      'assignedContractor',
      'dueDate',
      'notes'
    ] as const);

    const snag = await RealEstateSnag.create({
      ...clean,
      tenantId,
      projectId: clean.projectId || 'PRJ-MUM-01',
      projectName: clean.projectName || 'Skyline Elysium Towers',
      tower: clean.tower || 'Tower A',
      resolvedAt: clean.status === 'Verified Closed' ? new Date() : undefined
    });

    systemLogService.logInfo('REAL_ESTATE', 'SNAG_LOGGED', `Logged quality snag "${snag.title || 'Unit Defect'}" for ${snag.projectName} · Unit ${snag.unitNumber || 'N/A'} (${snag.severity || 'Standard'}).`, {
      vertical: 'developer_os',
      tenantId,
      req,
      target: { type: 'snag', id: snag._id.toString(), name: snag.title },
      details: { projectName: snag.projectName, tower: snag.tower, unitNumber: snag.unitNumber, severity: snag.severity }
    });

    res.status(201).json({ success: true, snag });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/snags/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'snag ID')) return;

    const clean = pickFields(req.body, [
      'unitNumber',
      'title',
      'category',
      'severity',
      'status',
      'assignedContractor',
      'dueDate',
      'notes'
    ] as const);

    if (clean.status === 'Verified Closed') {
      (clean as any).resolvedAt = new Date();
    }

    const snag = await RealEstateSnag.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!snag) return res.status(404).json({ success: false, error: 'Snag ticket not found' });

    systemLogService.logInfo(
      'REAL_ESTATE',
      snag.status === 'Verified Closed' ? 'SNAG_RESOLVED' : 'SNAG_UPDATED',
      `Updated snag "${snag.title || 'Unit Defect'}" status to ${snag.status} (${snag.projectName} · ${snag.unitNumber || 'Unit'}).`,
      {
        vertical: 'developer_os',
        tenantId,
        req,
        target: { type: 'snag', id: snag._id.toString(), name: snag.title },
        details: { status: snag.status, projectName: snag.projectName, unitNumber: snag.unitNumber }
      }
    );

    res.json({ success: true, snag });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/snags/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'snag ID')) return;

    const deleted = await RealEstateSnag.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) return res.status(404).json({ success: false, error: 'Snag ticket not found' });

    res.json({ success: true, message: 'Snag ticket removed' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 3. CHANNEL PARTNERS (CP NETWORK) CRUD & COLLATERAL BROADCAST ─────────────

router.get('/channel-partners', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureDeveloperModulesSeeded(tenantId);

    const { search, tier, country, status } = req.query;
    const query: Record<string, any> = { tenantId };
    if (tier && tier !== 'all') query.tier = String(tier).slice(0, 40);
    if (country && country !== 'all') query.country = String(country).slice(0, 10);
    if (status && status !== 'all') query.verificationStatus = String(status).slice(0, 30);
    if (search) {
      const safe = escapeRegex(search);
      query.$or = [
        { agencyName: { $regex: safe, $options: 'i' } },
        { contactPerson: { $regex: safe, $options: 'i' } },
        { reraNumber: { $regex: safe, $options: 'i' } },
        { phone: { $regex: safe, $options: 'i' } }
      ];
    }

    const partners = await RealEstateChannelPartner.find(query).sort({ bookedValue: -1, createdAt: -1 });
    res.json({ success: true, partners });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/channel-partners', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields(req.body, [
      'agencyName',
      'contactPerson',
      'phone',
      'email',
      'reraNumber',
      'country',
      'tier',
      'commissionSlabPct',
      'bookingsCount',
      'bookedValue',
      'commissionDisbursed',
      'currency',
      'verificationStatus',
      'taggingProtectionDays',
      'notes'
    ] as const);

    const country = clean.country === 'AE' ? 'AE' : 'IN';
    const partner = await RealEstateChannelPartner.create({
      ...clean,
      tenantId,
      country,
      currency: clean.currency || (country === 'AE' ? 'AED' : 'INR'),
      commissionSlabPct: clampNumber(clean.commissionSlabPct, 0, 25, 2.5),
      bookingsCount: clampNumber(clean.bookingsCount, 0, 100000, 0),
      bookedValue: clampNumber(clean.bookedValue, 0, 100000000000, 0),
      commissionDisbursed: clampNumber(clean.commissionDisbursed, 0, 10000000000, 0),
      taggingProtectionDays: clampNumber(clean.taggingProtectionDays, 0, 365, 45)
    });

    systemLogService.logInfo(
      'REAL_ESTATE',
      'PARTNER_CREATED',
      `Registered channel partner agency "${partner.agencyName}" (${partner.tier || 'Silver'} · RERA ${partner.reraNumber || 'Pending'}).`,
      {
        vertical: 'developer_os',
        tenantId,
        req,
        target: { type: 'channel_partner', id: partner._id.toString(), name: partner.agencyName },
        details: { country: partner.country, commissionSlabPct: partner.commissionSlabPct }
      }
    );

    res.status(201).json({ success: true, partner });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/channel-partners/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'channel partner ID')) return;

    const clean = pickFields(req.body, [
      'agencyName',
      'contactPerson',
      'phone',
      'email',
      'reraNumber',
      'country',
      'tier',
      'commissionSlabPct',
      'bookingsCount',
      'bookedValue',
      'commissionDisbursed',
      'verificationStatus',
      'taggingProtectionDays',
      'notes'
    ] as const);

    if (clean.commissionSlabPct !== undefined) clean.commissionSlabPct = clampNumber(clean.commissionSlabPct, 0, 25, 2.0);
    if (clean.bookingsCount !== undefined) clean.bookingsCount = clampNumber(clean.bookingsCount, 0, 100000, 0);
    if (clean.bookedValue !== undefined) clean.bookedValue = clampNumber(clean.bookedValue, 0, 100000000000, 0);
    if (clean.commissionDisbursed !== undefined) clean.commissionDisbursed = clampNumber(clean.commissionDisbursed, 0, 10000000000, 0);
    if (clean.taggingProtectionDays !== undefined) clean.taggingProtectionDays = clampNumber(clean.taggingProtectionDays, 0, 365, 45);

    const partner = await RealEstateChannelPartner.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!partner) return res.status(404).json({ success: false, error: 'Channel partner not found' });

    res.json({ success: true, partner });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/channel-partners/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'channel partner ID')) return;

    const deleted = await RealEstateChannelPartner.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) return res.status(404).json({ success: false, error: 'Channel partner not found' });

    res.json({ success: true, message: 'Channel partner removed' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/channel-partners/broadcast', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const body = sanitizeInput(req.body || {});
    const tier = typeof body.tier === 'string' ? body.tier : 'all';
    const message = typeof body.message === 'string' && body.message.trim()
      ? body.message.trim().slice(0, 1200)
      : 'Updated Floor Plans, Cost Sheet & Launch Slab Incentives now live for verified partners.';
    const projectName = typeof body.projectName === 'string' ? body.projectName.slice(0, 120) : 'Skyline Elysium Towers';

    const query: Record<string, any> = { tenantId, verificationStatus: 'Verified' };
    if (tier !== 'all') query.tier = tier;

    const recipients = await RealEstateChannelPartner.find(query);
    if (recipients.length === 0) {
      return res.status(400).json({ success: false, error: 'No verified channel partners match this tier.' });
    }

    const now = new Date();
    await RealEstateChannelPartner.updateMany(query, {
      $inc: { collateralBroadcastsCount: 1 },
      $set: { lastBroadcastAt: now }
    });

    const launchLinks = recipients.slice(0, 10).map((cp) => ({
      id: cp._id,
      agencyName: cp.agencyName,
      phone: cp.phone,
      whatsappUrl: `https://wa.me/${cp.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
        `*[${projectName} · Partner Kit]*\nHi ${cp.contactPerson},\n${message}`
      )}`
    }));

    systemLogService.logInfo('REAL_ESTATE', 'PARTNER_BROADCAST', `Broadcasted collateral kit for ${projectName} to ${recipients.length} verified channel partner(s).`, {
      vertical: 'developer_os',
      tenantId,
      req,
      target: { type: 'project', id: projectName, name: projectName },
      details: { projectName, tier, dispatchedCount: recipients.length }
    });

    res.json({
      success: true,
      dispatchedCount: recipients.length,
      projectName,
      broadcastedAt: now,
      launchLinks
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 4. DEMAND NOTICES & RERA 70/30 ESCROW LEDGER ───────────────────────────────

router.get('/demands', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureDeveloperModulesSeeded(tenantId);

    const { status, projectName, dealNumber } = req.query;
    const devVerticalFilter = { $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }] };
    const query: Record<string, any> = { tenantId, ...devVerticalFilter };
    if (status && status !== 'all') query.status = String(status).slice(0, 40);
    if (projectName && projectName !== 'all') query.projectName = String(projectName).slice(0, 120);
    if (dealNumber) query.dealNumber = String(dealNumber).slice(0, 40);

    const demands = await RealEstateDemand.find(query).sort({ dueDate: 1, createdAt: -1 });

    // Compute live escrow vault breakdown across all developer demands
    const allDemands = Object.keys(query).length === 2 ? demands : await RealEstateDemand.find({ tenantId, ...devVerticalFilter });
    let totalBilled = 0;
    let totalCollected = 0;
    let totalOutstanding = 0;
    for (const d of allDemands) {
      totalBilled += d.totalDue || 0;
      totalCollected += d.paidAmount || 0;
      totalOutstanding += Math.max(0, (d.totalDue || 0) - (d.paidAmount || 0));
    }

    res.json({
      success: true,
      demands,
      escrowSummary: {
        totalBilled,
        totalCollected,
        totalOutstanding,
        protectedEscrow70: Math.round(totalCollected * 0.7),
        developerOperating30: Math.round(totalCollected * 0.3),
        collectionEfficiencyPct: totalBilled > 0 ? Number(((totalCollected / totalBilled) * 100).toFixed(1)) : 0
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/demands', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields(req.body, [
      'dealId',
      'dealNumber',
      'projectId',
      'projectName',
      'unitNumber',
      'buyerName',
      'buyerPhone',
      'milestoneName',
      'dueDate',
      'baseAmount',
      'currency',
      'notes'
    ] as const);

    const settings = await getOrCreateRealEstateSettings(tenantId);
    const baseAmount = clampNumber(clean.baseAmount, 1000, 10000000000, 0);
    if (baseAmount <= 0) {
      return res.status(400).json({ success: false, error: 'Demand baseAmount must be greater than zero.' });
    }

    const projectNameStr = String(clean.projectName || 'Skyline Elysium Towers');
    const matchingProject = await RealEstateProject.findOne({
      tenantId,
      vertical: { $ne: 'broker_os' },
      $or: [{ projectCode: String(clean.projectId || '') }, { name: projectNameStr }]
    });
    const isOcExempt = Boolean(matchingProject?.statutoryApprovals?.ocVerified || matchingProject?.status === 'Ready to Move');
    const gstPct = isOcExempt
      ? settings.taxProfile.readyToMoveOcGstPct
      : settings.taxProfile.underConstructionGstPct;

    const complianceWarnings: string[] = [];
    if (settings.complianceRules.requireBbaForDemandAboveCap !== false) {
      let linkedDeal = null;
      if (clean.dealId && typeof clean.dealId === 'string') {
        linkedDeal = await RealEstateDeal.findOne({ _id: clean.dealId, tenantId });
      } else if (clean.dealNumber && typeof clean.dealNumber === 'string') {
        linkedDeal = await RealEstateDeal.findOne({ dealNumber: clean.dealNumber, tenantId });
      }
      if (linkedDeal && linkedDeal.bbaStatus !== 'Executed') {
        const capPct = clampNumber(settings.complianceRules.preBbaBookingCapPct, 1, 100, 10);
        const capAmount = Math.round(linkedDeal.dealValue * (capPct / 100));
        const priorBilled = await RealEstateDemand.aggregate([
          { $match: { tenantId, $or: [{ dealId: linkedDeal._id.toString() }, { dealNumber: linkedDeal.dealNumber }] } },
          { $group: { _id: null, sumBase: { $sum: '$baseAmount' } } }
        ]);
        const existingBase = priorBilled[0]?.sumBase || 0;
        if (existingBase + baseAmount > capAmount) {
          complianceWarnings.push(
            `Demand total (₹${(existingBase + baseAmount).toLocaleString('en-IN')}) exceeds RERA ${capPct}% Pre-BBA cap (₹${capAmount.toLocaleString('en-IN')}) on deal ${linkedDeal.dealNumber}.`
          );
        }
      }
    }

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

    const gstAmount = Math.round(baseAmount * (gstPct / 100));
    const totalDue = baseAmount + gstAmount;

    const demand = await RealEstateDemand.create({
      ...clean,
      tenantId,
      demandNumber: `DM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`,
      projectId: clean.projectId || 'PRJ-MUM-01',
      projectName: projectNameStr,
      dueDate: clean.dueDate ? new Date(clean.dueDate as any) : new Date(Date.now() + 15 * 86400000),
      baseAmount,
      gstAmount,
      totalDue,
      paidAmount: 0,
      escrowPercent: 70,
      currency: 'INR',
      status: 'Issued'
    });

    res.status(201).json({ success: true, demand, complianceWarnings });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/demands/:id/record-payment', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'demand ID')) return;

    const demand = await RealEstateDemand.findOne({ _id: req.params.id, tenantId });
    if (!demand) return res.status(404).json({ success: false, error: 'Demand notice not found' });

    const remaining = Math.max(0, demand.totalDue - demand.paidAmount);
    const paymentAmount = clampNumber(req.body?.amount, 1, remaining || demand.totalDue, remaining);
    if (paymentAmount <= 0) {
      return res.status(400).json({ success: false, error: 'This demand is already paid in full.' });
    }

    demand.paidAmount = Math.min(demand.totalDue, (demand.paidAmount || 0) + paymentAmount);
    demand.status = demand.paidAmount >= demand.totalDue ? 'Paid' : 'Partially Paid';
    demand.paymentMode = String(req.body?.paymentMode || 'RTGS').slice(0, 30);
    demand.transactionRef = String(req.body?.transactionRef || `UTR-${Date.now().toString().slice(-8)}`).slice(0, 60);
    demand.paidAt = new Date();
    await demand.save();

    if (demand.dealId && requireValidObjectId(demand.dealId, res, 'deal ID')) {
      await RealEstateDeal.findOneAndUpdate(
        { _id: demand.dealId, tenantId },
        { $inc: { totalPaid: paymentAmount } }
      );
    }

    systemLogService.logInfo('REAL_ESTATE', 'DEMAND_PAYMENT_RECORDED', `Recorded ${demand.paymentMode} payment of ${demand.currency} ${paymentAmount.toLocaleString('en-IN')} against ${demand.demandNumber} (${demand.buyerName}).`, {
      vertical: 'developer_os',
      tenantId,
      req,
      target: { type: 'demand', id: demand._id.toString(), name: demand.demandNumber },
      details: { paymentAmount, paymentMode: demand.paymentMode, transactionRef: demand.transactionRef, status: demand.status }
    });

    res.json({ success: true, demand });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/demands/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'demand ID')) return;

    const deleted = await RealEstateDemand.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) return res.status(404).json({ success: false, error: 'Demand notice not found' });

    res.json({ success: true, message: 'Demand notice deleted' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 5. MARKETING AD CAMPAIGNS CRUD ───────────────────────────────────────────

router.get('/campaigns', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureDeveloperModulesSeeded(tenantId);

    const { status, country } = req.query;
    const query: Record<string, any> = { tenantId };
    if (status && status !== 'all') query.status = String(status).slice(0, 30);
    if (country && country !== 'all') query.country = String(country).slice(0, 10);

    const campaigns = await RealEstateCampaign.find(query).sort({ createdAt: -1 });
    res.json({ success: true, campaigns });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/campaigns', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields(req.body, [
      'name',
      'channel',
      'linkedProject',
      'country',
      'currency',
      'budget',
      'spent',
      'leadsCount',
      'siteVisitsCount',
      'bookingsCount',
      'status',
      'reraDisclaimerText',
      'trakheesiPermit',
      'adCopyHeadline',
      'utmSource'
    ] as const);

    const country = clean.country === 'AE' ? 'AE' : 'IN';
    const campaign = await RealEstateCampaign.create({
      ...clean,
      tenantId,
      country,
      currency: clean.currency || (country === 'AE' ? 'AED' : 'INR'),
      budget: clampNumber(clean.budget, 0, 1000000000, 100000),
      spent: clampNumber(clean.spent, 0, 1000000000, 0),
      leadsCount: clampNumber(clean.leadsCount, 0, 1000000, 0),
      siteVisitsCount: clampNumber(clean.siteVisitsCount, 0, 1000000, 0),
      bookingsCount: clampNumber(clean.bookingsCount, 0, 100000, 0)
    });

    systemLogService.logInfo('REAL_ESTATE', 'RE_CAMPAIGN_CREATED', `Created ${campaign.channel || 'Meta'} campaign "${campaign.name}" for ${campaign.linkedProject || 'Portfolio'}.`, {
      vertical: 'developer_os',
      tenantId,
      req,
      target: { type: 'campaign', id: campaign._id.toString(), name: campaign.name },
      details: { country: campaign.country, currency: campaign.currency, budget: campaign.budget }
    });

    res.status(201).json({ success: true, campaign });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/campaigns/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'campaign ID')) return;

    const clean = pickFields(req.body, [
      'name',
      'channel',
      'linkedProject',
      'country',
      'budget',
      'spent',
      'leadsCount',
      'siteVisitsCount',
      'bookingsCount',
      'status',
      'reraDisclaimerText',
      'trakheesiPermit',
      'adCopyHeadline',
      'utmSource'
    ] as const);

    if (clean.budget !== undefined) clean.budget = clampNumber(clean.budget, 0, 1000000000, 0);
    if (clean.spent !== undefined) clean.spent = clampNumber(clean.spent, 0, 1000000000, 0);
    if (clean.leadsCount !== undefined) clean.leadsCount = clampNumber(clean.leadsCount, 0, 1000000, 0);
    if (clean.siteVisitsCount !== undefined) clean.siteVisitsCount = clampNumber(clean.siteVisitsCount, 0, 1000000, 0);
    if (clean.bookingsCount !== undefined) clean.bookingsCount = clampNumber(clean.bookingsCount, 0, 100000, 0);

    const campaign = await RealEstateCampaign.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!campaign) return res.status(404).json({ success: false, error: 'Campaign not found' });

    res.json({ success: true, campaign });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/campaigns/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'campaign ID')) return;

    const deleted = await RealEstateCampaign.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) return res.status(404).json({ success: false, error: 'Campaign not found' });

    res.json({ success: true, message: 'Campaign removed' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ── 6. SOCIETIES EXTENDED CRUD & MEMBER CONSENT ──────────────────────────────

router.put('/societies/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'society ID')) return;

    const clean = pickFields(req.body, [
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
      'status'
    ] as const);

    const society = await RealEstateSociety.findOne({ _id: req.params.id, tenantId });
    if (!society) return res.status(404).json({ success: false, error: 'Society not found' });

    Object.assign(society, clean);
    if (society.totalMembers > 0) {
      society.consentPercentage = Number(((society.consentedMembers / society.totalMembers) * 100).toFixed(1));
    }
    await society.save();

    systemLogService.logInfo(
      'REAL_ESTATE',
      'SOCIETY_UPDATED',
      `Updated redevelopment dossier "${society.societyName}" (Consent ${society.consentPercentage}% · ${society.status}).`,
      {
        vertical: 'developer_os',
        tenantId,
        req,
        target: { type: 'society', id: society._id.toString(), name: society.societyName },
        details: { consentPercentage: society.consentPercentage, status: society.status }
      }
    );

    res.json({ success: true, society });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/societies/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'society ID')) return;

    const deleted = await RealEstateSociety.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) return res.status(404).json({ success: false, error: 'Society not found' });

    res.json({ success: true, message: 'Society record removed' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/societies/:id/members', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'society ID')) return;

    const society = await RealEstateSociety.findOne({ _id: req.params.id, tenantId });
    if (!society) return res.status(404).json({ success: false, error: 'Society not found' });

    const existingCarpetSqFt = clampNumber(req.body?.existingCarpetSqFt, 100, 20000, 650);
    const pct = society.minimumCarpetEntitlementPct || 35;
    const entitledCarpetSqFt = clampNumber(
      req.body?.entitledCarpetSqFt,
      existingCarpetSqFt,
      50000,
      Math.round(existingCarpetSqFt * (1 + pct / 100))
    );

    society.members.push({
      flatNumber: String(req.body?.flatNumber || '101').slice(0, 20),
      memberName: String(req.body?.memberName || 'Society Member').slice(0, 100),
      existingCarpetSqFt,
      entitledCarpetSqFt,
      hasConsented: Boolean(req.body?.hasConsented)
    });

    const registeredConsented = society.members.filter((m: any) => m.hasConsented).length;
    society.totalMembers = Math.max(society.totalMembers, society.members.length);
    society.consentedMembers = Math.max(registeredConsented, society.consentedMembers + (req.body?.hasConsented ? 1 : 0));
    society.consentPercentage =
      society.totalMembers > 0
        ? Math.min(100, Number(((society.consentedMembers / society.totalMembers) * 100).toFixed(1)))
        : 0;

    await society.save();
    res.status(201).json({ success: true, society });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/societies/:id/members/:memberIdx/toggle-consent', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'society ID')) return;

    const idx = Number(req.params.memberIdx);
    const society = await RealEstateSociety.findOne({ _id: req.params.id, tenantId });
    if (!society) return res.status(404).json({ success: false, error: 'Society not found' });
    if (!Number.isInteger(idx) || idx < 0 || idx >= society.members.length) {
      return res.status(400).json({ success: false, error: 'Invalid member index' });
    }

    const prev = society.members[idx].hasConsented;
    society.members[idx].hasConsented = !prev;
    society.consentedMembers = Math.max(
      0,
      Math.min(society.totalMembers, (society.consentedMembers || 0) + (prev ? -1 : 1))
    );
    society.consentPercentage =
      society.totalMembers > 0 ? Number(((society.consentedMembers / society.totalMembers) * 100).toFixed(1)) : 0;

    await society.save();
    res.json({ success: true, society });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ── 7. PIPO AI INTELLIGENCE & TELEMETRY ENGINE ───────────────────────────────

router.get('/intelligence/summary', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureDeveloperModulesSeeded(tenantId);

    const activeVertical = resolveModulesVertical(req) || 'developer_os';
    const vertFilter = buildVerticalScope(activeVertical);

    const [leads, units, deals, demands, milestones, snags] = await Promise.all([
      RealEstateLead.find({ tenantId, ...vertFilter }),
      RealEstateUnit.find({ tenantId, ...vertFilter }),
      RealEstateDeal.find({ tenantId, ...vertFilter }),
      RealEstateDemand.find({ tenantId, ...vertFilter }),
      RealEstateMilestone.find({ tenantId }),
      RealEstateSnag.find({ tenantId, ...vertFilter })
    ]);

    const availableUnits = units.filter((u) => u.status === 'Available');
    const recoveryOpportunities = leads
      .filter((l) => l.stage !== 'Booked' && l.stage !== 'Lost')
      .map((l) => {
        const matchUnit = availableUnits.find(
          (u) =>
            u.currency === l.currency &&
            u.totalAgreementValue <= (l.budgetMax || Infinity) * 1.15 &&
            u.totalAgreementValue >= (l.budgetMin || 0) * 0.75
        ) || availableUnits.find((u) => u.currency === l.currency);

        const ageDays = Math.max(1, Math.round((Date.now() - new Date(l.updatedAt).getTime()) / 86400000));
        return {
          leadId: l._id,
          name: l.name,
          phone: l.phone,
          country: l.country,
          currency: l.currency,
          stage: l.stage,
          score: l.score,
          slaStatus: l.slaStatus,
          stalledDays: ageDays,
          lastInterest: `${l.preferredType} · ${l.preferredLocations.join(', ')}`,
          matchedUnit: matchUnit
            ? {
                unitId: matchUnit._id,
                unitNumber: matchUnit.unitNumber,
                projectName: matchUnit.projectName,
                totalAgreementValue: matchUnit.totalAgreementValue,
                currency: matchUnit.currency
              }
            : null,
          opportunity: matchUnit
            ? `Match with Unit ${matchUnit.unitNumber} at ${matchUnit.projectName} (${matchUnit.carpetAreaSqFt} sqft, ${matchUnit.facing})`
            : l.pipoInsight || 'Re-engage with updated payment plan & sample flat invite',
          suggestedAction: matchUnit
            ? `Send WhatsApp Cost Sheet for Unit ${matchUnit.unitNumber}`
            : 'Send 20:80 Flexi Payment Schedule Nudge'
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    const pricingRecommendations = units.reduce<Record<string, { projectName: string; available: number; booked: number; currency: string; avgRate: number }>>((acc, u) => {
      const key = u.projectName;
      if (!acc[key]) {
        acc[key] = { projectName: key, available: 0, booked: 0, currency: u.currency, avgRate: 0 };
      }
      if (u.status === 'Available') acc[key].available += 1;
      if (u.status === 'Booked' || u.status === 'Sold' || u.status === 'Reserved') acc[key].booked += 1;
      acc[key].avgRate = u.baseRatePerSqFt;
      return acc;
    }, {});

    const priceBenchmarks = Object.values(pricingRecommendations).map((p) => {
      const total = p.available + p.booked;
      const absorptionPct = total > 0 ? Math.round((p.booked / total) * 100) : 0;
      return {
        ...p,
        absorptionPct,
        recommendation:
          absorptionPct >= 60
            ? `High absorption (${absorptionPct}%). Recommend +4% floor-rise escalation on remaining ${p.available} units.`
            : absorptionPct >= 30
            ? `Healthy absorption (${absorptionPct}%). Introduce subvention / 2-year maintenance waiver to close fast.`
            : `Launch buildup (${absorptionPct}% booked). Activate CP 0.5% early-bird accelerator & Meta retargeting.`
      };
    });

    const overdueDemandsCount = demands.filter((d) => d.status !== 'Paid').length;
    const openSnagsCount = snags.filter((s) => s.status !== 'Verified Closed').length;
    const avgProgress =
      milestones.length > 0
        ? Math.round(milestones.reduce((acc, m) => acc + (m.progress || 0), 0) / milestones.length)
        : 0;

    res.json({
      success: true,
      summary: {
        recoveryOpportunities,
        priceBenchmarks,
        slaBreachesCount: leads.filter((l) => l.slaStatus === 'breached' || l.slaStatus === 'warning').length,
        activeDealsCount: deals.length,
        overdueDemandsCount,
        openSnagsCount,
        avgConstructionProgressPct: avgProgress
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/intelligence/nudge', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.body?.leadId, res, 'leadId')) return;

    const lead = await RealEstateLead.findOne({ _id: req.body.leadId, tenantId });
    if (!lead) return res.status(404).json({ success: false, error: 'Lead not found' });

    const noteText = String(req.body?.message || 'Dispatched Pipo AI automated WhatsApp unit match & cost sheet nudge.').slice(0, 500);

    lead.activities = lead.activities || [];
    lead.activities.push({
      type: 'Recovery Nudge',
      summary: noteText,
      actor: req.user?.email || 'Pipo AI Engine',
      createdAt: new Date()
    });
    lead.lastContactedAt = new Date();
    if (lead.slaStatus === 'breached' || lead.slaStatus === 'warning') {
      lead.slaStatus = 'healthy';
    }
    await lead.save();

    const cleanPhone = (lead.phone || '').replace(/\D/g, '');
    systemLogService.logInfo('REAL_ESTATE', 'BROKER_NUDGE_SENT', `Dispatched recovery nudge to buyer lead ${lead.name} (${lead.phone || 'no phone'}).`, {
      vertical: 'broker_os',
      tenantId,
      req,
      target: { type: 'lead', id: lead._id.toString(), name: lead.name },
      details: { slaStatus: lead.slaStatus }
    });
    res.json({
      success: true,
      lead,
      whatsappUrl: cleanPhone
        ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(`Hi ${lead.name}, ${noteText}`)}`
        : null
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

const BROKER_WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday'
];

interface NormalizedHolidayItem {
  date: string;
  name: string;
  isFullDay: boolean;
  closedFrom?: string;
  closedTo?: string;
}

function toLocalDateIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseBrokerAnchorDate(raw: unknown, now: Date): { anchorDate: Date; selectedDateIso: string } {
  const s = typeof raw === 'string' ? raw.trim() : '';
  const match = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const parsed = new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      now.getHours(),
      now.getMinutes(),
      now.getSeconds()
    );
    if (!Number.isNaN(parsed.getTime())) {
      return { anchorDate: parsed, selectedDateIso: s };
    }
  }
  return { anchorDate: now, selectedDateIso: toLocalDateIso(now) };
}

function normalizeHolidaysList(raw: unknown): NormalizedHolidayItem[] {
  if (!Array.isArray(raw)) return [];
  const out: NormalizedHolidayItem[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.trim())) {
      out.push({ date: item.trim(), name: 'Office Holiday', isFullDay: true });
    } else if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      const dateStr = typeof rec.date === 'string' ? rec.date.trim() : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;
      out.push({
        date: dateStr,
        name: typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : 'Office Holiday',
        isFullDay: rec.isFullDay !== false,
        closedFrom: typeof rec.closedFrom === 'string' ? rec.closedFrom : undefined,
        closedTo: typeof rec.closedTo === 'string' ? rec.closedTo : undefined
      });
    }
  }
  return out;
}

function evaluateBrokerHolidayStatus(
  dateIso: string,
  holidays: NormalizedHolidayItem[],
  weeklyOffDays: number[]
) {
  const m = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const dayName = BROKER_WEEKDAY_NAMES[d.getDay()] || '';
  const specific = holidays.find((h) => h.date === dateIso);
  if (specific) {
    return {
      isHoliday: true,
      isFullDay: specific.isFullDay !== false,
      name: specific.name || 'Office Holiday',
      dayName,
      closedFrom: !specific.isFullDay ? specific.closedFrom : undefined,
      closedTo: !specific.isFullDay ? specific.closedTo : undefined
    };
  }
  if (weeklyOffDays.includes(d.getDay())) {
    return {
      isHoliday: true,
      isFullDay: true,
      isWeeklyOff: true,
      name: `${dayName} Holiday`,
      dayName
    };
  }
  return null;
}

function formatMoneyShort(val: number, currency: 'INR' | 'AED' = 'INR'): string {
  if (currency === 'AED') {
    if (val >= 1000000) return `AED ${(val / 1000000).toFixed(2)}M`;
    if (val >= 1000) return `AED ${(val / 1000).toFixed(1)}K`;
    return `AED ${Math.round(val).toLocaleString('en-US')}`;
  }
  if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
  if (val >= 100000) return `₹${(val / 100000).toFixed(2)} L`;
  return `₹${Math.round(val).toLocaleString('en-IN')}`;
}

function inferServerBrokerRoleScope(
  roleId?: string,
  personaRole?: string,
  jwtRole?: string
): 'principal_broker' | 'sales_director' | 'advisor' {
  const combined = `${roleId || ''} ${personaRole || ''}`.toLowerCase();
  if (/(owner|super_admin|admin|principal|managing|partner)/.test(combined)) {
    return 'principal_broker';
  }
  if (/(director|manager|head|lead)/.test(combined)) {
    return 'sales_director';
  }
  if (/(advisor|agent|broker_rep|sales|viewer|staff)/.test(combined)) {
    return 'advisor';
  }
  const jwt = String(jwtRole || '').toUpperCase();
  if (jwt === 'OWNER' || jwt === 'ADMIN' || jwt === 'SUPER_ADMIN') return 'principal_broker';
  if (jwt === 'MANAGER') return 'sales_director';
  if (jwt === 'AGENT' || jwt === 'VIEWER') return 'advisor';
  return 'principal_broker';
}

router.get('/telemetry', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureDeveloperModulesSeeded(tenantId);

    const timeScope = normalizeWidgetTimeScope(req.query.timeScope, 'month');
    const rawCountry = typeof req.query.country === 'string' ? req.query.country.toUpperCase() : 'GLOBAL';
    const branchId = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : '';
    const branchName = typeof req.query.branchName === 'string' ? req.query.branchName.trim() : '';
    const roleIdQuery = typeof req.query.roleId === 'string' ? req.query.roleId.trim() : '';
    const personaRoleQuery = typeof req.query.personaRole === 'string' ? req.query.personaRole.trim() : '';
    const staffIdQuery = typeof req.query.staffId === 'string' ? req.query.staffId.trim() : '';
    const staffNameQuery = typeof req.query.staffName === 'string' ? req.query.staffName.trim() : '';
    const staffEmailQuery = typeof req.query.staffEmail === 'string' ? req.query.staffEmail.trim() : '';

    const activeVertical = resolveModulesVertical(req) || 'developer_os';
    const vertFilter = buildVerticalScope(activeVertical);
    const now = new Date();
    const { anchorDate, selectedDateIso } = parseBrokerAnchorDate(req.query.selectedDate, now);
    const localTodayIso = toLocalDateIso(now);
    const win = buildTimeScopeWindow(timeScope, anchorDate);
    const thirtyDaysLater = new Date(now.getTime() + 30 * 86400000);
    const fortyFiveDaysLater = new Date(now.getTime() + 45 * 86400000);

    const branchLower = branchName.toLowerCase();
    const resolvedBranchId =
      branchId && branchId !== 'all'
        ? branchId
        : rawCountry === 'AE' || branchLower.includes('dubai')
        ? 'branch_brk_dubai'
        : 'branch_brk_mumbai';
    const isDubaiScope =
      resolvedBranchId === 'branch_brk_dubai' || rawCountry === 'AE' || branchLower.includes('dubai');
    const isMumbaiScope =
      resolvedBranchId === 'branch_brk_mumbai' || rawCountry === 'IN' || branchLower.includes('mumbai');
    const effectiveCountry =
      branchId === 'all' && rawCountry === 'GLOBAL'
        ? 'GLOBAL'
        : isDubaiScope
        ? 'AE'
        : isMumbaiScope && branchId
        ? 'IN'
        : rawCountry;
    const brokerCurrency: 'INR' | 'AED' = isDubaiScope ? 'AED' : 'INR';
    const resolvedBranchName =
      branchName || (isDubaiScope ? 'Dubai DIFC Desk (DLD)' : 'Mumbai Flagship (BKC)');

    const tenantLookupPromise = mongoose.Types.ObjectId.isValid(tenantId)
      ? Tenant.findById(tenantId).select('settings.holidays settings.weeklyOffDays').lean().catch(() => null)
      : Tenant.findOne({ slug: tenantId }).select('settings.holidays settings.weeklyOffDays').lean().catch(() => null);

    const userLookupPromise =
      staffIdQuery && mongoose.Types.ObjectId.isValid(staffIdQuery)
        ? User.findById(staffIdQuery).select('name email role createdAt').lean().catch(() => null)
        : staffEmailQuery
        ? User.findOne({ email: staffEmailQuery.toLowerCase() }).select('name email role createdAt').lean().catch(() => null)
        : Promise.resolve(null);

    const [
      rawLeads,
      units,
      rawDeals,
      rawVisits,
      rawProjects,
      milestones,
      demands,
      cps,
      snags,
      rawCommissions,
      rawLeases,
      rawProperties,
      campaigns,
      rawMandates,
      subBrokers,
      rawAssets,
      tenantSettingsDoc,
      operatorDoc
    ] = await Promise.all([
      RealEstateLead.find({ tenantId, ...vertFilter }).lean(),
      RealEstateUnit.find({ tenantId, ...vertFilter }).lean(),
      RealEstateDeal.find({ tenantId, ...vertFilter }).lean(),
      RealEstateSiteVisit.find({ tenantId, ...vertFilter }).lean(),
      RealEstateProject.find({ tenantId, ...vertFilter }).lean(),
      RealEstateMilestone.find({ tenantId }).lean(),
      RealEstateDemand.find({ tenantId, ...vertFilter }).lean(),
      RealEstateChannelPartner.find({ tenantId }).lean(),
      RealEstateSnag.find({ tenantId, ...vertFilter }).lean(),
      RealEstateCommission.find({ tenantId }).lean(),
      RealEstateLease.find({ tenantId }).lean(),
      RealEstateProperty.find({ tenantId }).lean(),
      RealEstateCampaign.find({ tenantId }).lean(),
      RealEstateMandate.find({ tenantId, vertical: 'broker_os' }).lean(),
      RealEstateSubBroker.find({ tenantId, vertical: 'broker_os', active: true }).lean(),
      RealEstateManagedAsset.find({ tenantId, vertical: 'broker_os' }).lean(),
      tenantLookupPromise,
      userLookupPromise
    ]);

    const matchCountry = (item: any) => {
      if (effectiveCountry === 'GLOBAL') return true;
      if (item?.country) return String(item.country).toUpperCase() === effectiveCountry;
      if (item?.currency) {
        return effectiveCountry === 'AE'
          ? String(item.currency).toUpperCase() === 'AED'
          : String(item.currency).toUpperCase() !== 'AED';
      }
      return true;
    };

    const leads = rawLeads.filter(matchCountry);
    const deals = rawDeals.filter(matchCountry);
    const visits = rawVisits.filter(matchCountry);
    const projects = rawProjects.filter(matchCountry);
    const commissions = rawCommissions.filter(matchCountry);
    const leases = rawLeases.filter(matchCountry);
    const properties = rawProperties.filter((p: any) => p.status === 'Active' && matchCountry(p));
    const mandates = rawMandates.filter((m: any) => m.status === 'Active');

    const getVisitTimestamp = (v: any) => v.scheduledAt || v.visitDate || v.createdAt;

    const scopedLeads = leads.filter((l: any) => isDateInRange(l.createdAt, win.scopeStart, win.scopeEnd));
    const scopedDeals = deals.filter((d: any) => isDateInRange(d.createdAt, win.scopeStart, win.scopeEnd));
    const prevScopedDeals = deals.filter((d: any) => isDateInRange(d.createdAt, win.prevStart, win.prevEnd));
    const scopedVisits = visits.filter((v: any) => isDateInRange(getVisitTimestamp(v), win.scopeStart, win.scopeEnd));
    const prevScopedVisits = visits.filter((v: any) => isDateInRange(getVisitTimestamp(v), win.prevStart, win.prevEnd));
    const scopedCommissions = commissions.filter((c: any) => isDateInRange(c.createdAt, win.scopeStart, win.scopeEnd));

    const devPoints = win.buckets.map((b) => {
      const bDeals = deals.filter((d: any) => isDateInRange(d.createdAt, b.start, b.end));
      const bLeads = leads.filter((l: any) => isDateInRange(l.createdAt, b.start, b.end));
      const bVisits = visits.filter((v: any) => isDateInRange(getVisitTimestamp(v), b.start, b.end));
      const bVal = bDeals.reduce((s: number, d: any) => s + Number(d.dealValue || 0), 0);
      return {
        label: b.label,
        subLabel: b.subLabel,
        billed: bVal,
        collected: Math.round(bVal * 0.25),
        visits: bVisits.length || bLeads.length
      };
    });

    const brokerPoints = win.buckets.map((b) => {
      const bDeals = deals.filter((d: any) => isDateInRange(d.createdAt, b.start, b.end));
      const bLeads = leads.filter((l: any) => isDateInRange(l.createdAt, b.start, b.end));
      const bVisits = visits.filter((v: any) => isDateInRange(getVisitTimestamp(v), b.start, b.end));
      const bComms = commissions.filter((c: any) => isDateInRange(c.createdAt, b.start, b.end));
      const bGrossComm =
        bComms.reduce((s: number, c: any) => s + Number(c.grossCommission || 0), 0) ||
        bDeals.reduce(
          (s: number, d: any) =>
            s + Number(d.grossCommission || Math.round(Number(d.dealValue || 0) * ((Number(d.commissionPercentage || 2)) / 100))),
          0
        );
      let bClearedComm = 0;
      let bPendingComm = 0;
      bComms.forEach((c: any) => {
        (c.tranches || []).forEach((t: any) => {
          if (t.status === 'Received') bClearedComm += Number(t.amount || 0);
          else bPendingComm += Number(t.amount || 0);
        });
      });
      if (bComms.length === 0 && bGrossComm > 0) {
        bClearedComm = Math.round(bGrossComm * 0.65);
        bPendingComm = Math.max(0, bGrossComm - bClearedComm);
      }
      return {
        label: b.label,
        subLabel: b.subLabel,
        billed: bGrossComm,
        collected: bClearedComm,
        revenue: bGrossComm,
        expenses: bPendingComm,
        visits: bVisits.length || bLeads.length,
        bookings: bVisits.length + bDeals.length
      };
    });

    const availableUnits = units.filter((u: any) => u.status === 'Available').length;
    const bookedOrSold = units.filter((u: any) => u.status === 'Booked' || u.status === 'Sold' || u.status === 'Reserved').length;
    const activeDealsForPipeline = scopedDeals.length > 0 ? scopedDeals : deals;
    const pipelineVal = activeDealsForPipeline.reduce((acc: number, d: any) => acc + Number(d.dealValue || 0), 0);
    const totalCollected = demands.reduce((acc: number, d: any) => acc + Number(d.paidAmount || 0), 0);
    const totalDemandDue = demands.reduce((acc: number, d: any) => acc + Math.max(0, Number(d.totalDue || 0) - Number(d.paidAmount || 0)), 0);
    const escrow70 = Math.round(totalCollected * 0.7);
    const avgProgress =
      milestones.length > 0
        ? Math.round(milestones.reduce((acc: number, m: any) => acc + Number(m.progress || 0), 0) / milestones.length)
        : 0;
    const completedMilestones = milestones.filter((m: any) => m.status === 'Completed').length;

    const formatInrShort = (val: number) => formatMoneyShort(val, brokerCurrency);

    const openSnags = snags.filter((s: any) => s.status !== 'Verified Closed');
    const resolvedSnags = snags.filter((s: any) => s.status === 'Verified Closed');

    // Broker aggregates
    const activeCommissionSet =
      timeScope === 'month' || timeScope === 'quarter' || timeScope === 'year'
        ? scopedCommissions.length > 0
          ? scopedCommissions
          : commissions
        : commissions;

    let totalGrossBrokerage = activeCommissionSet.reduce((s: number, c: any) => s + Number(c.grossCommission || 0), 0);
    let clearedBrokerage = 0;
    let pendingBrokerage = 0;
    let totalTdsDeducted = 0;
    let totalGstLiability = 0;
    let totalAncillaryRevenue = 0;
    let totalOverdueAmount = 0;
    const overdueTranchesList: Array<{
      id: string;
      developerName: string;
      dealNumber: string;
      propertyTitle: string;
      trancheName: string;
      amount: number;
      formattedAmount: string;
      dueDate?: Date;
    }> = [];

    activeCommissionSet.forEach((c: any) => {
      totalTdsDeducted += Number(c.tdsDeduction || c.tdsDetails?.amount || 0);
      totalGstLiability += Number(c.gstDetails?.gstAmount || 0);
      totalAncillaryRevenue += Number(c.ancillary?.totalAncillaryRevenue || 0);
      (c.tranches || []).forEach((t: any, idx: number) => {
        if (t.status === 'Received') clearedBrokerage += Number(t.amount || 0);
        else {
          pendingBrokerage += Number(t.amount || 0);
          if (t.status === 'Overdue') {
            const amt = Number(t.amount || 0);
            totalOverdueAmount += amt;
            overdueTranchesList.push({
              id: `${String(c._id)}-${t.trancheNumber || idx}`,
              developerName: c.developerName || 'Developer Partner',
              dealNumber: c.dealNumber,
              propertyTitle: c.propertyTitle,
              trancheName: t.name || `Tranche #${t.trancheNumber || idx + 1}`,
              amount: amt,
              formattedAmount: formatInrShort(amt),
              dueDate: t.dueDate
            });
          }
        }
      });
    });

    if (totalGrossBrokerage === 0 && scopedDeals.length > 0) {
      totalGrossBrokerage = scopedDeals.reduce((s: number, d: any) => s + Number(d.grossCommission || 0), 0);
    }
    const clearancePct = totalGrossBrokerage > 0 ? Math.round((clearedBrokerage / totalGrossBrokerage) * 100) : 0;

    // Agent leaderboard from deals / commissions
    const agentMap = new Map<string, { name: string; closed: number; commission: number }>();
    commissions.forEach((c: any) => {
      const aName = c.agentName || 'Senior Advisor';
      const curr = agentMap.get(aName) || { name: aName, closed: 0, commission: 0 };
      curr.closed += 1;
      curr.commission += Number(c.grossCommission || 0);
      agentMap.set(aName, curr);
    });
    const agentLeaderboard = Array.from(agentMap.values())
      .sort((a, b) => b.commission - a.commission)
      .slice(0, 4)
      .map((a) => ({
        name: a.name,
        closed: a.closed,
        conversion: `${Math.min(68, 22 + a.closed * 6)}%`,
        commission: formatInrShort(a.commission)
      }));

    // Leases expiring within 45d + arrears
    const expiringLeases = leases.filter((l: any) => {
      const end = l.leaseEndDate ? new Date(l.leaseEndDate) : null;
      return (end && end >= now && end <= fortyFiveDaysLater) || Number(l.arrearsAmount || 0) > 0;
    });

    const hotProperties = properties.slice(0, 4);
    const totalCampaignLeads = campaigns.reduce((s: number, c: any) => s + Number(c.leadsGenerated || 0), 0);
    const totalCampaignSpend = campaigns.reduce((s: number, c: any) => s + Number(c.spend || 0), 0);
    const blendedCpl = totalCampaignLeads > 0 ? Math.round(totalCampaignSpend / totalCampaignLeads) : 840;

    // Post-booking, loans, snags, assets
    const mandateUnitsTotal =
      units.length > 0
        ? units.length
        : mandates.reduce((s: number, m: any) => s + Number(m.targetUnits || 0), 0);
    const mandateUnitsAvail =
      units.length > 0
        ? availableUnits
        : mandates.reduce(
            (s: number, m: any) => s + Math.max(0, Number(m.targetUnits || 0) - Number(m.unitsSoldCount || 0)),
            0
          );
    const loansInProgressCount = deals.filter(
      (dl: any) => dl.homeLoan?.required && dl.homeLoan?.stage && dl.homeLoan.stage !== 'Disbursed'
    ).length;
    const openMaintenanceTicketsCount = rawAssets.reduce(
      (sum: number, asset: any) =>
        sum + (asset.maintenanceTickets || []).filter((t: any) => t.status !== 'Completed').length,
      0
    );

    const snagAssetItems = [
      ...openSnags.slice(0, 3).map((s: any) => ({
        unit: `${s.tower || 'Tower'} · ${s.unitNumber || 'Unit'}`,
        issue: s.title,
        status: s.status
      })),
      ...rawAssets.slice(0, 2).map((a: any) => ({
        unit: `${a.unitNumber} · ${a.propertyTitle || a.projectName || 'Managed Asset'}`,
        issue: `${(a.maintenanceTickets || []).filter((t: any) => t.status !== 'Completed').length} open ticket(s) · ${a.ownerName}`,
        status: a.snagClearanceStatus || a.mandateStatus
      }))
    ].slice(0, 4);

    // Date windows for Today & SelectedDate (Greeting Engine + Day-scoped showings)
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const selectedStart = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate(), 0, 0, 0, 0);
    const selectedEnd = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate(), 23, 59, 59, 999);
    const yesterdayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0);
    const yesterdayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59, 999);
    const yesterdaySameHourEnd = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
      now.getHours(),
      now.getMinutes(),
      now.getSeconds(),
      999
    );
    const thirtyDaysAgoStart = new Date(now.getTime() - 30 * 86400000);

    const todayVisits = visits.filter((v: any) => isDateInRange(getVisitTimestamp(v), todayStart, todayEnd));
    const selectedDateVisits = visits.filter((v: any) => isDateInRange(getVisitTimestamp(v), selectedStart, selectedEnd));
    const yesterdayVisits = visits.filter((v: any) => isDateInRange(getVisitTimestamp(v), yesterdayStart, yesterdayEnd));
    const yesterdayVisitsByNow = visits.filter((v: any) =>
      isDateInRange(getVisitTimestamp(v), yesterdayStart, yesterdaySameHourEnd)
    );
    const last30dVisits = visits.filter((v: any) => isDateInRange(getVisitTimestamp(v), thirtyDaysAgoStart, now));

    const visitsToShow =
      timeScope === 'day'
        ? selectedDateVisits
        : scopedVisits.length > 0
        ? scopedVisits
        : visits;

    const formattedVisitsList = visitsToShow.slice(0, 8).map((v: any) => {
      const dt = new Date(getVisitTimestamp(v));
      const timeLabel = !Number.isNaN(dt.getTime())
        ? dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
        : '';
      return {
        id: String(v._id),
        clientName: v.clientName,
        clientPhone: v.clientPhone,
        projectName: v.projectNameOrProperty,
        agentName: v.agentName,
        status: v.status,
        scheduledAt: v.scheduledAt,
        time: timeLabel
      };
    });

    const roleScope = inferServerBrokerRoleScope(roleIdQuery, personaRoleQuery, (req as any).user?.role);
    const actorName = staffNameQuery || (operatorDoc as any)?.name || '';
    const isFinancialAllowed = roleScope === 'principal_broker' || roleScope === 'sales_director';

    const tenantHolidays = normalizeHolidaysList((tenantSettingsDoc as any)?.settings?.holidays);
    const tenantWeeklyOffs = Array.isArray((tenantSettingsDoc as any)?.settings?.weeklyOffDays)
      ? (tenantSettingsDoc as any).settings.weeklyOffDays
      : [];
    const holidayStatus = evaluateBrokerHolidayStatus(localTodayIso, tenantHolidays, tenantWeeklyOffs);
    const selectedDateHolidayStatus =
      selectedDateIso !== localTodayIso
        ? evaluateBrokerHolidayStatus(selectedDateIso, tenantHolidays, tenantWeeklyOffs)
        : holidayStatus;

    const prevClosedDealsCount = prevScopedDeals.filter((d: any) => d.stage === 'Closed Won').length;
    const closedDealsCount = scopedDeals.filter((d: any) => d.stage === 'Closed Won').length;
    const prevGrossComm = prevScopedDeals.reduce((s: number, d: any) => s + Number(d.grossCommission || 0), 0);
    const revGrowthPct =
      prevGrossComm > 0 ? Math.round(((totalGrossBrokerage - prevGrossComm) / prevGrossComm) * 100) : 0;

    const todayCompletedVisits = todayVisits.filter((v: any) => v.status === 'Completed').length;
    const todayScheduledVisits = todayVisits.filter(
      (v: any) => v.status !== 'Completed' && v.status !== 'Cancelled' && v.status !== 'No Show'
    ).length;

    const brokerGreetingBenchmarks = {
      roleScope,
      branchId: resolvedBranchId,
      branchName: resolvedBranchName,
      currency: brokerCurrency,
      holidayStatus,
      selectedDateHolidayStatus,
      personContext: {
        staffId: staffIdQuery || ((operatorDoc as any)?._id ? String((operatorDoc as any)._id) : undefined),
        staffName: actorName || undefined,
        deskLabel: isDubaiScope ? 'Dubai DIFC Desk' : 'Channel Partner Desk',
        specialtyFocus: roleScope === 'advisor' ? 'buyer tours & closings' : 'mandates & brokerage payouts',
        shiftStart: '09:30',
        shiftEnd: '20:00',
        workedMinutesToday: Math.max(0, Math.min(720, (now.getHours() - 9) * 60 + now.getMinutes())),
        workStyleTag:
          overdueTranchesList.length > 0 && isFinancialAllowed
            ? 'collection_focus'
            : activeDealsForPipeline.length >= 2
            ? 'mandate_closer'
            : todayScheduledVisits >= 2
            ? 'field_runner'
            : 'ready_desk'
      },
      today: {
        completedVisitsCount: todayCompletedVisits,
        scheduledVisitsCount: todayScheduledVisits,
        totalVisitsCount: todayVisits.length,
        activeLeadsCount: leads.length,
        hotLeadsCount: leads.filter((l: any) => Number(l.score || 0) >= 80).length,
        activeDealsCount: deals.filter((d: any) => d.stage !== 'Closed Won' && d.stage !== 'Closed Lost').length,
        tokenedDealsCount: deals.filter((d: any) => d.stage === 'Token Received').length,
        closedDealsCount: deals.filter((d: any) => d.stage === 'Closed Won').length,
        activeMandatesCount: mandates.length,
        mandateUnitsAvailable: mandateUnitsAvail,
        grossBrokerageAmount: isFinancialAllowed ? totalGrossBrokerage : 0,
        clearedBrokerageAmount: isFinancialAllowed ? clearedBrokerage : 0,
        overdueBrokerageAmount: isFinancialAllowed ? totalOverdueAmount : 0,
        overdueTranchesCount: isFinancialAllowed ? overdueTranchesList.length : 0,
        openSnagsCount: openSnags.length,
        expiringLeasesCount: expiringLeases.length
      },
      scopeStats: {
        scope: timeScope,
        completedVisitsCount: scopedVisits.filter((v: any) => v.status === 'Completed').length,
        totalVisitsCount: scopedVisits.length,
        activeDealsCount: activeDealsForPipeline.length,
        closedDealsCount,
        prevClosedDealsCount,
        grossBrokerageAmount: isFinancialAllowed ? totalGrossBrokerage : 0,
        clearedBrokerageAmount: isFinancialAllowed ? clearedBrokerage : 0,
        pipelineValueAmount: isFinancialAllowed ? pipelineVal : 0,
        revGrowthPct: isFinancialAllowed ? revGrowthPct : 0
      },
      selectedDateStats:
        selectedDateIso !== localTodayIso
          ? {
              dateIso: selectedDateIso,
              isPast: selectedDateIso < localTodayIso,
              isFuture: selectedDateIso > localTodayIso,
              completedVisitsCount: selectedDateVisits.filter((v: any) => v.status === 'Completed').length,
              totalVisitsCount: selectedDateVisits.length,
              dealsCount: deals.filter((d: any) => isDateInRange(d.createdAt, selectedStart, selectedEnd)).length,
              grossBrokerageAmount: isFinancialAllowed
                ? deals
                    .filter((d: any) => isDateInRange(d.createdAt, selectedStart, selectedEnd))
                    .reduce((s: number, d: any) => s + Number(d.grossCommission || 0), 0)
                : 0
            }
          : undefined,
      benchmarks: {
        yesterdayVisitsByNow: yesterdayVisitsByNow.length,
        yesterdayTotalVisits: yesterdayVisits.length,
        last30DaysAvgDailyVisits: Number((last30dVisits.length / 30).toFixed(1)),
        last30DaysAvgDailyBrokerage: isFinancialAllowed ? Math.round(totalGrossBrokerage / 30) : 0,
        paceDeltaSameHourVsYesterday: todayVisits.length - yesterdayVisitsByNow.length,
        paceDeltaVsMonthlyDailyAvg: Number((todayVisits.length - last30dVisits.length / 30).toFixed(1))
      }
    };

    const points = devPoints;

    res.json({
      success: true,
      timeScope,
      selectedDate: selectedDateIso,
      broker_greeting_benchmarks: brokerGreetingBenchmarks,
      telemetry: {
        // ── Developer OS (14 widgets) ──
        dev_developer_units: {
          totalAvailable: availableUnits,
          formatted: `${availableUnits} Avail`,
          booked: bookedOrSold,
          totalInventory: units.length,
          absorptionRate: units.length > 0 ? `${Math.round((bookedOrSold / units.length) * 100)}% Booked` : '0%',
          percentage: units.length > 0 ? Math.round((bookedOrSold / units.length) * 100) : 0
        },
        dev_absorption_velocity: {
          percentage: units.length > 0 ? Math.round((bookedOrSold / units.length) * 100) : 0,
          formatted: `${scopedDeals.length || Math.max(1, bookedOrSold)} Units / ${timeScope}`,
          velocity: `${deals.filter((d: any) => d.stage === 'Token Received' || d.stage === 'Agreement Executed').length} Tokened`,
          status: 'Live DB'
        },
        dev_active_crm_inquiries: {
          total: (scopedLeads.length || leads.length),
          formatted: `${scopedLeads.length || leads.length} Inquiries`,
          avgSla: `${leads.filter((l: any) => l.slaStatus === 'healthy').length}/${Math.max(leads.length, 1)} SLA OK`,
          highIntent: leads.filter((l: any) => l.score >= 75).length,
          leads: (scopedLeads.length > 0 ? scopedLeads : leads).slice(0, 5).map((l: any) => ({
            name: l.name,
            budget: `${l.currency} ${(l.budgetMax || 0).toLocaleString()}`,
            requirement: l.preferredType,
            stage: l.stage
          }))
        },
        dev_site_visits_tour: {
          totalVisits: scopedVisits.length || visits.length,
          formatted: `${scopedVisits.length || visits.length} Tours`,
          confirmedToday: visits.filter((v: any) => v.status === 'Scheduled').length,
          conversionRate:
            visits.length > 0
              ? `${Math.round((visits.filter((v: any) => v.status === 'Completed').length / visits.length) * 100)}% Done`
              : '0%',
          points
        },
        dev_total_pipeline_value: {
          amount: pipelineVal,
          formatted: formatInrShort(pipelineVal),
          change: `${activeDealsForPipeline.length} Active Deals (${timeScope})`,
          avgTokenSize: activeDealsForPipeline.length > 0 ? `${formatInrShort(pipelineVal / activeDealsForPipeline.length)} avg` : 'Live Pipeline',
          points
        },
        dev_recent_units_inventory_grid: {
          unitCount: units.length,
          formatted: `${units.length} Units`,
          units: units.slice(0, 6).map((u: any) => ({
            unit: u.unitNumber,
            floor: u.floor,
            type: u.unitType,
            sqft: u.carpetAreaSqFt,
            status: u.status,
            price: u.currency === 'AED' ? `AED ${(u.totalAgreementValue / 1000000).toFixed(2)}M` : formatInrShort(u.totalAgreementValue)
          }))
        },
        dev_booking_deals_bba: {
          formatted: `${activeDealsForPipeline.length} Allotments`,
          deals: activeDealsForPipeline.slice(0, 5).map((d: any) => ({
            dealNumber: d.dealNumber,
            project: d.propertyOrUnitTitle,
            buyer: d.clientName,
            value: d.currency === 'AED' ? `AED ${(d.dealValue / 1000000).toFixed(2)}M` : formatInrShort(d.dealValue),
            stage: d.stage
          }))
        },
        dev_channel_partner_pipeline: {
          activeBrokers: cps.filter((c: any) => c.verificationStatus === 'Verified').length,
          formatted: `${cps.length} CPs`,
          topPartnerBookings: cps.slice(0, 4).map((c: any) => ({
            agency: c.agencyName,
            bookings: c.bookingsCount,
            tokenedValue: c.currency === 'AED' ? `AED ${(c.bookedValue / 1000000).toFixed(1)}M` : formatInrShort(c.bookedValue)
          }))
        },
        dev_rera_escrow_balances: {
          designatedBalance: formatInrShort(escrow70),
          formatted: formatInrShort(escrow70),
          retentionPercent: '70% retained',
          complianceScore: 'RERA Protected',
          percentage: 70
        },
        dev_demand_collections: {
          formatted: `${formatInrShort(totalDemandDue)} Due`,
          clearedThisMonth: formatInrShort(totalCollected),
          items: demands.slice(0, 4).map((d: any) => ({
            milestone: `${d.unitNumber} · ${d.milestoneName}`,
            raised: formatInrShort(d.totalDue),
            collected: d.totalDue > 0 ? `${Math.round((d.paidAmount / d.totalDue) * 100)}% Paid` : 'Issued'
          }))
        },
        dev_construction_milestone_meter: {
          percentage: avgProgress,
          formatted: `${avgProgress}%`,
          slabCompleted: completedMilestones,
          totalSlabs: milestones.length,
          status: `${completedMilestones}/${milestones.length} Certified`
        },
        dev_pipo_ai_insights: {
          formatted: '3 Signals',
          headline: `${bookedOrSold} of ${units.length} units booked across tracked towers`,
          insights: [
            { label: 'Inventory Velocity', detail: `${availableUnits} available units across ${projects.length} project(s) with ${activeDealsForPipeline.length} deals in flight.` },
            { label: 'Buyer & Site SLA', detail: `${leads.length} qualified leads tracked; ${visits.length} site walkthroughs logged.` },
            { label: 'Escrow & Quality', detail: `${formatInrShort(escrow70)} statutory reserve held; ${openSnags.length} open snag item(s).` }
          ]
        },
        dev_snag_handover: {
          formatted: `${openSnags.length} Open Snags`,
          readyForKeys: resolvedSnags.length,
          items: snags.slice(0, 4).map((s: any) => ({
            unit: `${s.tower} · ${s.unitNumber}`,
            issue: s.title,
            status: s.status
          }))
        },
        dev_multi_project_portfolio: {
          projectCount: projects.length,
          formatted: `${projects.length} Sites`,
          projects: projects.slice(0, 4).map((p: any) => ({
            name: p.name,
            location: p.city,
            unitsLeft: p.availableUnits,
            value: p.country === 'AE' ? `AED ${(p.grossDevelopmentValue / 1000000).toFixed(1)}M` : formatInrShort(p.grossDevelopmentValue)
          }))
        },

        // ── Broker OS (19 widgets + Greeting Benchmarks) ──
        broker_greeting_benchmarks: brokerGreetingBenchmarks,
        broker_active_leads: {
          total: scopedLeads.length || leads.length,
          formatted: `${scopedLeads.length || leads.length} Buyers`,
          avgSla: `${leads.filter((l: any) => l.slaStatus === 'healthy').length}/${Math.max(leads.length, 1)} SLA OK`,
          highIntent: leads.filter((l: any) => Number(l.score || 0) >= 80).length,
          leads: (scopedLeads.length > 0 ? scopedLeads : leads).slice(0, 5).map((l: any) => ({
            name: l.name,
            budget: `${l.currency || brokerCurrency} ${(l.budgetMax || 0).toLocaleString()}`,
            requirement: `${l.preferredType || 'Apartment'} · ${(l.preferredLocations || []).slice(0, 2).join(', ')}`,
            score: l.score,
            stage: l.stage,
            country: l.country
          }))
        },
        broker_today_showings: {
          scheduledShowings: visitsToShow.length,
          formatted: `${visitsToShow.length} Showings`,
          confirmed: visitsToShow.filter((v: any) => v.status === 'Scheduled' || v.status === 'Confirmed').length,
          confirmedToday: todayScheduledVisits,
          upcomingNext: formattedVisitsList[0]
            ? `${formattedVisitsList[0].projectName || 'Property Tour'} · ${formattedVisitsList[0].time || formattedVisitsList[0].status}`
            : 'Schedule next tour',
          visits: formattedVisitsList,
          points: brokerPoints
        },
        broker_mandate_inventory_pulse: {
          activeMandatesCount: mandates.length,
          mandateUnitsAvailable: mandateUnitsAvail,
          mandateUnitsTotal,
          formatted: `${mandateUnitsAvail} Avail`,
          bookedCount: bookedOrSold,
          percentage:
            mandateUnitsTotal > 0
              ? Math.round(((mandateUnitsTotal - mandateUnitsAvail) / mandateUnitsTotal) * 100)
              : 0,
          status: `${mandates.length} Mandates Active`
        },
        broker_gross_brokerage_revenue: {
          amount: totalGrossBrokerage,
          formatted: formatInrShort(totalGrossBrokerage),
          clearedThisMonth: formatInrShort(clearedBrokerage),
          payoutClearanceRate: `${clearancePct}% cleared`,
          percentage: clearancePct,
          points: brokerPoints,
          currency: brokerCurrency === 'AED' ? 'AED' : '₹'
        },
        broker_payout_clearances: {
          payoutClearancePercent: clearancePct,
          formatted: `${clearancePct}% Cleared`,
          clearedThisMonth: formatInrShort(clearedBrokerage),
          pendingDeveloperClearance: formatInrShort(pendingBrokerage),
          channels: `${formatInrShort(pendingBrokerage)} pending`,
          percentage: clearancePct
        },
        broker_total_pipeline_value: {
          amount: pipelineVal,
          formatted: formatInrShort(pipelineVal),
          velocity: `${activeDealsForPipeline.length} Deals (${timeScope})`,
          dealsInFlight: activeDealsForPipeline.length,
          avgDealSize:
            activeDealsForPipeline.length > 0
              ? formatInrShort(pipelineVal / activeDealsForPipeline.length)
              : formatInrShort(0),
          percentage: Math.min(100, clearancePct || 64),
          points: brokerPoints
        },
        broker_post_booking_collections: {
          amount: totalDemandDue,
          formatted: formatInrShort(totalDemandDue),
          pendingCollectionsAmount: totalDemandDue,
          loansInProgressCount,
          subBrokersCount: subBrokers.length,
          percentage:
            totalDemandDue + totalCollected > 0
              ? Math.round((totalCollected / (totalDemandDue + totalCollected)) * 100)
              : 0
        },
        broker_tax_tds_ledger: {
          formatted: formatInrShort(totalGstLiability),
          gstLiability: formatInrShort(totalGstLiability),
          tdsDeducted: formatInrShort(totalTdsDeducted),
          ancillaryRevenue: formatInrShort(totalAncillaryRevenue),
          accountingStatus: commissions.some((c: any) => c.tdsDetails?.form26asStatus === 'Pending')
            ? 'Form 26AS Sync'
            : 'Tally Prime XML'
        },
        broker_live_deal_negotiations: {
          dealCount: activeDealsForPipeline.length,
          formatted: `${activeDealsForPipeline.length} Deals`,
          deals: activeDealsForPipeline.slice(0, 8).map((d: any) => ({
            id: String(d._id),
            dealNumber: d.dealNumber,
            project: d.propertyOrUnitTitle,
            buyer: d.clientName,
            offer: d.currency === 'AED' ? formatMoneyShort(Number(d.dealValue || 0), 'AED') : formatInrShort(Number(d.dealValue || 0)),
            commission: `${d.commissionPercentage || 2}% split`,
            stage: d.stage,
            dealType: d.dealCategory || d.dealType,
            isCoBrokered: Boolean(d.coBroker?.isCoBrokered)
          }))
        },
        broker_inventory_hot_picks: {
          pickCount: hotProperties.length || mandates.length,
          formatted: `${hotProperties.length || mandates.length} Mandates`,
          picks:
            hotProperties.length > 0
              ? hotProperties.map((p: any) => ({
                  id: String(p._id),
                  project: p.title,
                  unit: `${p.bedrooms || 3}BHK · ${p.city || 'Prime'}`,
                  payoutSpeed: p.listingType || 'Exclusive',
                  commission: p.currency === 'AED' ? formatMoneyShort(Number(p.price || 0), 'AED') : formatInrShort(Number(p.price || 0))
                }))
              : mandates.slice(0, 4).map((m: any) => ({
                  id: String(m._id),
                  project: m.projectName,
                  unit: `${m.mandateType} · ${m.developerName}`,
                  payoutSpeed: `${m.leadProtectionDays || 45}d Lock`,
                  commission: `${m.commissionSlabPct || 2.5}% fee`
                }))
        },
        broker_handover_snags_assets: {
          openSnagsCount: openSnags.length,
          managedAssetsCount: rawAssets.length,
          openMaintenanceTicketsCount,
          formatted: `${openSnags.length} Snags`,
          items: snagAssetItems
        },
        broker_brokerage_velocity_trend: {
          formatted: formatInrShort(totalGrossBrokerage),
          revenueFormatted: formatInrShort(totalGrossBrokerage),
          clearedFormatted: formatInrShort(clearedBrokerage),
          dealsClosedCount: closedDealsCount || deals.filter((d: any) => d.stage === 'Closed Won').length,
          clearancePct,
          points: brokerPoints
        },
        broker_agent_closing_leaderboard: {
          agentCount: agentLeaderboard.length || subBrokers.length,
          formatted: `${agentLeaderboard.length || subBrokers.length} Agents`,
          subBrokersCount: subBrokers.length,
          agents: agentLeaderboard
        },
        broker_marketing_lead_roi: {
          conversionRate: visits.length > 0 && leads.length > 0 ? `${Math.round((deals.length / Math.max(leads.length, 1)) * 100)}%` : '12.4%',
          formatted: visits.length > 0 && leads.length > 0 ? `${Math.round((deals.length / Math.max(leads.length, 1)) * 100)}%` : '12.4%',
          costPerLead: `${formatInrShort(blendedCpl)} CPL`,
          bestChannel: campaigns[0]?.platform ? `${campaigns[0].platform} · ${formatInrShort(blendedCpl)} CPL` : `WhatsApp Ads · ${formatInrShort(blendedCpl)} CPL`,
          percentage: Math.min(100, Math.round((deals.length / Math.max(leads.length, 1)) * 100) || 24)
        },
        broker_pipo_ai_insights: {
          formatted: '3 Signals',
          headline: `${leads.length} buyers · ${activeDealsForPipeline.length} deals in negotiation`,
          insights: [
            { label: 'Buyer Pipeline', detail: `${leads.filter((l: any) => l.score >= 75).length} high-intent buyers matched to ${hotProperties.length || mandates.length} active mandates.` },
            { label: 'Commission Recovery', detail: `${formatInrShort(clearedBrokerage)} cleared vs ${formatInrShort(pendingBrokerage)} due in builder tranches (${overdueTranchesList.length} overdue).` },
            { label: 'Assets & Renewals', detail: `${expiringLeases.length} lease(s) expiring within 45d · ${rawAssets.length} managed owner assets (${openSnags.length} open snags).` }
          ]
        },
        broker_rental_renewals: {
          formatted: `${expiringLeases.length} Renewals`,
          expiring30d: expiringLeases.length,
          rentArrearsCount: leases.filter((l: any) => Number(l.arrearsAmount || 0) > 0).length,
          items: (expiringLeases.length > 0 ? expiringLeases : leases).slice(0, 4).map((l: any) => ({
            property: l.propertyTitle,
            tenant: l.tenantName,
            rent: `${l.currency || brokerCurrency} ${Number(l.monthlyRent || 0).toLocaleString()}`,
            status: Number(l.arrearsAmount || 0) > 0 ? 'Rent Overdue' : l.renewalStatus || 'Expiring Soon'
          }))
        },
        broker_kyc_title_room: {
          formatted: `${activeDealsForPipeline.length} Active`,
          clearedCount: deals.filter((d: any) => d.stage === 'Closed Won').length,
          pendingCount: deals.filter((d: any) => d.stage !== 'Closed Won' && d.stage !== 'Closed Lost').length,
          items: activeDealsForPipeline.slice(0, 4).map((d: any) => ({
            deal: d.propertyOrUnitTitle,
            doc: `Form F / KYC · ${d.dealNumber}`,
            status: d.stage
          }))
        },
        broker_overdue_tranches: {
          formatted: `${overdueTranchesList.length} Overdue`,
          count: overdueTranchesList.length,
          overdueAmount: totalOverdueAmount,
          overdueAmountFormatted: formatInrShort(totalOverdueAmount),
          overdueTranches: overdueTranchesList.slice(0, 5)
        },
        broker_multi_office_network: {
          officeCount: 2,
          formatted: '2 Desks',
          offices: [
            { city: 'Mumbai Flagship (RERA)', activeDeals: rawDeals.filter((d: any) => d.country !== 'AE').length, revenue: formatMoneyShort(totalGrossBrokerage * 0.65, 'INR') },
            { city: 'Dubai DIFC Desk (DLD)', activeDeals: rawDeals.filter((d: any) => d.country === 'AE').length, revenue: formatMoneyShort(Math.round((totalGrossBrokerage * 0.35) / 22.5), 'AED') }
          ]
        }
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
