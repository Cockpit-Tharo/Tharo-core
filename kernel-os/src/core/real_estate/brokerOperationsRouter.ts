import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import RealEstateActivityTask, {
  ActivityTaskPriority,
  ActivityTaskStatus,
  ActivityTaskType
} from '../../models/real_estate/RealEstateActivityTask';
import RealEstateSiteVisit, {
  StructuredVisitFeedback
} from '../../models/real_estate/RealEstateSiteVisit';
import RealEstateDeal from '../../models/real_estate/RealEstateDeal';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import RealEstateProperty from '../../models/real_estate/RealEstateProperty';
import RealEstateCommission from '../../models/real_estate/RealEstateCommission';
import RealEstateSubBroker from '../../models/real_estate/RealEstateSubBroker';
import RealEstateManagedAsset from '../../models/real_estate/RealEstateManagedAsset';
import RealEstateSnag from '../../models/real_estate/RealEstateSnag';
import RealEstateLease from '../../models/real_estate/RealEstateLease';
import { getOrCreateRealEstateSettings } from '../../models/real_estate/RealEstateSettings';
import { emitTenantEvent } from '../events/realtimeEventHub';
import systemLogService from '../logging/systemLogService';
import {
  clampNumber,
  escapeRegex,
  pickFields,
  requireValidObjectId,
  resolveTenantId,
  sanitizeInput
} from './realEstateSecurity';

/**
 * Channel Partner OS (`broker_os`) — Plan B: Field Ops, Deals 360°, Finance & Post-Handover Router
 * Mounted at: /api/real-estate/broker/operations
 */
const router = Router();
const CP_VERTICAL = 'broker_os' as const;

export type BrokerPipelineStage =
  | 'Offer'
  | 'Token'
  | 'Booking'
  | 'Loan & Legal'
  | 'Registration'
  | 'Closed'
  | 'Dropped';

const BROKER_STAGE_ORDER: BrokerPipelineStage[] = [
  'Offer',
  'Token',
  'Booking',
  'Loan & Legal',
  'Registration',
  'Closed',
  'Dropped'
];

export function normalizeBrokerDealStage(rawStage?: string): BrokerPipelineStage {
  const val = String(rawStage || '').trim();
  if (val === 'Token Received' || val === 'Token') return 'Token';
  if (val === 'Booking') return 'Booking';
  if (val === 'Loan & Legal') return 'Loan & Legal';
  if (val === 'Agreement Executed' || val === 'Registration') return 'Registration';
  if (val === 'Closed Won' || val === 'Closed') return 'Closed';
  if (val === 'Closed Lost' || val === 'Dropped') return 'Dropped';
  return 'Offer';
}

const DEFAULT_INDIA_KYC_DOCS = [
  { docKey: 'rera_cert', label: 'MahaRERA / State RERA Registration Certificate', category: 'RERA', required: true },
  { docKey: 'title_ec', label: 'Title Deed & 30-Year Encumbrance Certificate (EC)', category: 'Title & EC', required: true },
  { docKey: 'oc_cc', label: 'Commencement / Occupancy Certificate (CC / OC)', category: 'OC / CC', required: true },
  { docKey: 'buyer_kyc', label: 'Buyer PAN & Aadhaar KYC Verification', category: 'PAN / Aadhaar KYC', required: true },
  { docKey: 'bba_allotment', label: 'Signed Allotment Letter & BBA Draft', category: 'BBA / Allotment', required: true }
] as const;

async function ensureBrokerOperationsSeeded(tenantId: string): Promise<void> {
  const existingTasksCount = await RealEstateActivityTask.countDocuments({
    tenantId,
    vertical: CP_VERTICAL
  });

  if (existingTasksCount === 0) {
    const [sampleLeads, sampleVisits, sampleDeals] = await Promise.all([
      RealEstateLead.find({ tenantId, vertical: CP_VERTICAL }).limit(5).lean<any[]>(),
      RealEstateSiteVisit.find({ tenantId, vertical: CP_VERTICAL }).limit(4).lean<any[]>(),
      RealEstateDeal.find({ tenantId, vertical: CP_VERTICAL }).limit(3).lean<any[]>()
    ]);

    const now = Date.now();
    const hour = 3600000;
    const starterTasks = [
      {
        taskCode: 'TSK-101',
        title: `Post-visit callback with ${sampleLeads[0]?.name || 'Aarav Kulkarni'}`,
        type: 'Callback' as ActivityTaskType,
        leadId: sampleLeads[0]?._id ? String(sampleLeads[0]._id) : undefined,
        visitId: sampleVisits[0]?._id ? String(sampleVisits[0]._id) : undefined,
        clientName: sampleLeads[0]?.name || 'Aarav Kulkarni',
        clientPhone: sampleLeads[0]?.phone || '+91 98201 55410',
        propertyTitle: sampleVisits[0]?.projectNameOrProperty || 'Lodha World Crest · Tower A 3BHK',
        dueAt: new Date(now + 2 * hour),
        priority: 'High' as ActivityTaskPriority,
        assignedTo: sampleLeads[0]?.assignedAgentName || 'Rohan Deshmukh',
        status: 'Open' as ActivityTaskStatus,
        notes: 'Confirm family feedback on Vastu entrance and share all-inclusive cost sheet.'
      },
      {
        taskCode: 'TSK-102',
        title: `Collect PAN & Aadhaar KYC for ${sampleDeals[0]?.clientName || 'Meera Singhania'}`,
        type: 'Document Pickup' as ActivityTaskType,
        dealId: sampleDeals[0]?._id ? String(sampleDeals[0]._id) : undefined,
        clientName: sampleDeals[0]?.clientName || 'Meera Singhania',
        clientPhone: sampleDeals[0]?.clientPhone || '+91 98192 77320',
        propertyTitle: sampleDeals[0]?.propertyOrUnitTitle || 'Oberoi Three Sixty West · 4BHK',
        dueAt: new Date(now + 4 * hour),
        priority: 'High' as ActivityTaskPriority,
        assignedTo: 'Aarav Mehta',
        status: 'Open' as ActivityTaskStatus,
        notes: 'Needed for SBI Home Loan login & BBA drafting.'
      },
      {
        taskCode: 'TSK-103',
        title: 'Builder CP Protection Renewal Meeting — Piramal Mahalaxmi Desk',
        type: 'Builder Meeting' as ActivityTaskType,
        clientName: 'Developer Mandate Desk',
        clientPhone: '+91 98204 11800',
        propertyTitle: 'Piramal Mahalaxmi South Tower',
        dueAt: new Date(now + 24 * hour),
        priority: 'Medium' as ActivityTaskPriority,
        assignedTo: 'Rohan Deshmukh',
        status: 'Open' as ActivityTaskStatus,
        notes: 'Lock Q3 brokerage slab accelerator and extend 45-day buyer tagging.'
      },
      {
        taskCode: 'TSK-104',
        title: `Share floor plan & RERA number with ${sampleLeads[1]?.name || 'Vikramaditya Rao'}`,
        type: 'Follow-up' as ActivityTaskType,
        leadId: sampleLeads[1]?._id ? String(sampleLeads[1]._id) : undefined,
        clientName: sampleLeads[1]?.name || 'Vikramaditya Rao',
        clientPhone: sampleLeads[1]?.phone || '+91 98450 66218',
        propertyTitle: 'Prestige Leela Residences · Penthouse',
        dueAt: new Date(now + 5 * hour),
        priority: 'Medium' as ActivityTaskPriority,
        assignedTo: 'Aarav Mehta',
        status: 'Open' as ActivityTaskStatus,
        notes: 'Client asked for 10-year yield projection and stamp duty breakup.'
      },
      {
        taskCode: 'TSK-105',
        title: 'Prepare gate OTP & keys for weekend NRI tour',
        type: 'Site Visit Prep' as ActivityTaskType,
        visitId: sampleVisits[1]?._id ? String(sampleVisits[1]._id) : undefined,
        clientName: sampleVisits[1]?.clientName || 'Siddharth Nair',
        clientPhone: sampleVisits[1]?.clientPhone || '+91 99203 88412',
        propertyTitle: sampleVisits[1]?.projectNameOrProperty || 'Rustomjee Crown · 3BHK Sea View',
        dueAt: new Date(now - 3 * hour),
        priority: 'High' as ActivityTaskPriority,
        assignedTo: 'Rohan Deshmukh',
        status: 'Open' as ActivityTaskStatus,
        notes: 'Coordinate security gate pass and confirm sample flat availability.'
      },
      {
        taskCode: 'TSK-106',
        title: 'Completed initial token receipt verification call',
        type: 'Callback' as ActivityTaskType,
        clientName: 'Ananya Deshpande',
        clientPhone: '+91 98220 34119',
        propertyTitle: 'Hiranandani Gardens · 2BHK',
        dueAt: new Date(now - 24 * hour),
        completedAt: new Date(now - 20 * hour),
        priority: 'Low' as ActivityTaskPriority,
        assignedTo: 'Rohan Deshmukh',
        status: 'Completed' as ActivityTaskStatus,
        outcomeNote: 'UTR verified by builder accounts team; receipt sent on WhatsApp.'
      }
    ];

    await RealEstateActivityTask.insertMany(
      starterTasks.map((t) => ({
        ...t,
        tenantId,
        vertical: CP_VERTICAL
      }))
    );
  }

  // Ensure existing broker_os visits have a 4-digit OTP code
  const visitsWithoutOtp = await RealEstateSiteVisit.find({
    tenantId,
    vertical: CP_VERTICAL,
    $or: [{ visitProofOtp: { $exists: false } }, { visitProofOtp: '' }, { visitProofOtp: null }]
  }).select('_id');

  if (visitsWithoutOtp.length > 0) {
    await Promise.all(
      visitsWithoutOtp.map((v) =>
        RealEstateSiteVisit.updateOne(
          { _id: v._id },
          {
            $set: {
              visitProofOtp: String(Math.floor(1000 + Math.random() * 9000)),
              otpVerificationStatus: 'Pending'
            }
          }
        )
      )
    );
  }
}

router.get('/health', async (req: Request, res: Response) => {
  const tenantId = await resolveTenantId(req, res);
  if (!tenantId) return;
  res.json({
    success: true,
    module: 'broker_operations',
    plan: 'Plan B',
    tenantScoped: true
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// PHASE B1: VISITS, TASKS & UNIFIED CALENDAR
// ═════════════════════════════════════════════════════════════════════════════

router.get('/tasks', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureBrokerOperationsSeeded(tenantId);

    const query: Record<string, any> = { tenantId, vertical: CP_VERTICAL };
    if (req.query.status && req.query.status !== 'all') {
      query.status = String(req.query.status).slice(0, 30);
    }
    if (req.query.type && req.query.type !== 'all') {
      query.type = String(req.query.type).slice(0, 40);
    }
    if (req.query.priority && req.query.priority !== 'all') {
      query.priority = String(req.query.priority).slice(0, 20);
    }
    if (req.query.assignedTo && req.query.assignedTo !== 'all') {
      query.assignedTo = String(req.query.assignedTo).slice(0, 80);
    }
    if (req.query.search) {
      const safe = escapeRegex(req.query.search);
      query.$or = [
        { title: { $regex: safe, $options: 'i' } },
        { clientName: { $regex: safe, $options: 'i' } },
        { propertyTitle: { $regex: safe, $options: 'i' } },
        { assignedTo: { $regex: safe, $options: 'i' } }
      ];
    }

    const tasks = await RealEstateActivityTask.find(query).sort({ dueAt: 1 }).lean();
    res.json({ success: true, tasks });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/tasks', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields<any>(req.body, [
      'title',
      'type',
      'leadId',
      'dealId',
      'propertyId',
      'visitId',
      'clientName',
      'clientPhone',
      'propertyTitle',
      'dueAt',
      'priority',
      'assignedTo',
      'status',
      'outcomeNote',
      'notes'
    ]);

    if (!clean.title || !String(clean.title).trim()) {
      return res.status(400).json({ success: false, error: 'Task title is required.' });
    }

    const task = await RealEstateActivityTask.create({
      ...clean,
      tenantId,
      vertical: CP_VERTICAL,
      taskCode: `TSK-${Math.floor(100 + Math.random() * 900)}`,
      title: String(clean.title).trim(),
      dueAt: clean.dueAt ? new Date(clean.dueAt) : new Date(Date.now() + 2 * 3600000),
      assignedTo: String(clean.assignedTo || 'Rohan Deshmukh').trim(),
      status: clean.status || 'Open'
    });

    emitTenantEvent(tenantId, 'clients:updated', { action: 'task_created', taskId: task._id.toString() });
    res.status(201).json({ success: true, task });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

const updateActivityTaskHandler = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'task ID')) return;

    const clean = pickFields<any>(req.body, [
      'title',
      'type',
      'leadId',
      'dealId',
      'propertyId',
      'visitId',
      'clientName',
      'clientPhone',
      'propertyTitle',
      'dueAt',
      'snoozedUntil',
      'priority',
      'assignedTo',
      'status',
      'outcomeNote',
      'notes'
    ]);

    if (clean.dueAt) clean.dueAt = new Date(clean.dueAt);
    if (clean.snoozedUntil) {
      clean.snoozedUntil = new Date(clean.snoozedUntil);
      clean.dueAt = clean.snoozedUntil;
      if (!clean.status) clean.status = 'Snoozed';
    }
    if (clean.status === 'Completed') {
      clean.completedAt = new Date();
    }

    const task = await RealEstateActivityTask.findOneAndUpdate(
      { _id: req.params.id, tenantId, vertical: CP_VERTICAL },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!task) return res.status(404).json({ success: false, error: 'Task not found.' });

    res.json({ success: true, task });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
};

router.put('/tasks/:id', updateActivityTaskHandler);
router.patch('/tasks/:id', updateActivityTaskHandler);

router.delete('/tasks/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'task ID')) return;

    const deleted = await RealEstateActivityTask.findOneAndDelete({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!deleted) return res.status(404).json({ success: false, error: 'Task not found.' });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/visits', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureBrokerOperationsSeeded(tenantId);

    const query: Record<string, any> = { tenantId, vertical: CP_VERTICAL };
    if (req.query.status && req.query.status !== 'all') {
      query.status = String(req.query.status).slice(0, 30);
    }
    if (req.query.agentName && req.query.agentName !== 'all') {
      query.agentName = String(req.query.agentName).slice(0, 80);
    }
    if (req.query.search) {
      const safe = escapeRegex(req.query.search);
      query.$or = [
        { clientName: { $regex: safe, $options: 'i' } },
        { clientPhone: { $regex: safe, $options: 'i' } },
        { projectNameOrProperty: { $regex: safe, $options: 'i' } },
        { agentName: { $regex: safe, $options: 'i' } }
      ];
    }

    const visits = await RealEstateSiteVisit.find(query).sort({ scheduledAt: -1 }).lean();
    res.json({ success: true, visits });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/visits', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields<any>(req.body, [
      'leadId',
      'propertyId',
      'clientName',
      'clientPhone',
      'agentName',
      'projectNameOrProperty',
      'scheduledAt',
      'status',
      'driverAssigned',
      'cabPickupLocation',
      'notes'
    ]);

    if (!clean.clientName || !clean.clientPhone || !clean.projectNameOrProperty) {
      return res.status(400).json({
        success: false,
        error: 'Client name, phone, and property destination are required.'
      });
    }

    const visit = await RealEstateSiteVisit.create({
      ...clean,
      tenantId,
      vertical: CP_VERTICAL,
      agentName: String(clean.agentName || 'Rohan Deshmukh').trim(),
      scheduledAt: clean.scheduledAt ? new Date(clean.scheduledAt) : new Date(Date.now() + 86400000),
      status: clean.status || 'Scheduled',
      visitProofOtp: String(Math.floor(1000 + Math.random() * 9000)),
      otpVerificationStatus: 'Pending'
    });

    res.status(201).json({ success: true, visit });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/visits/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'visit ID')) return;

    const clean = pickFields<any>(req.body, [
      'clientName',
      'clientPhone',
      'agentName',
      'projectNameOrProperty',
      'scheduledAt',
      'status',
      'driverAssigned',
      'cabPickupLocation',
      'structuredFeedback',
      'feedbackNotes',
      'feedbackRating',
      'notes'
    ]);
    if (clean.scheduledAt) clean.scheduledAt = new Date(clean.scheduledAt);
    if (clean.feedbackRating !== undefined) {
      clean.feedbackRating = clampNumber(clean.feedbackRating, 1, 5, 5);
    }

    const visit = await RealEstateSiteVisit.findOneAndUpdate(
      { _id: req.params.id, tenantId, vertical: CP_VERTICAL },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!visit) return res.status(404).json({ success: false, error: 'Site visit not found.' });

    res.json({ success: true, visit });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/visits/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'visit ID')) return;

    const deleted = await RealEstateSiteVisit.findOneAndDelete({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!deleted) return res.status(404).json({ success: false, error: 'Site visit not found.' });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/calendar', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    await ensureBrokerOperationsSeeded(tenantId);

    const startParam = typeof req.query.start === 'string' ? new Date(req.query.start) : null;
    const endParam = typeof req.query.end === 'string' ? new Date(req.query.end) : null;

    const visitQuery: Record<string, any> = { tenantId, vertical: CP_VERTICAL };
    const taskQuery: Record<string, any> = { tenantId, vertical: CP_VERTICAL };

    if (startParam && !Number.isNaN(startParam.getTime()) && endParam && !Number.isNaN(endParam.getTime())) {
      visitQuery.scheduledAt = { $gte: startParam, $lte: endParam };
      taskQuery.dueAt = { $gte: startParam, $lte: endParam };
    }

    const [visits, tasks, allVisits, allTasks] = await Promise.all([
      RealEstateSiteVisit.find(visitQuery).sort({ scheduledAt: 1 }).lean(),
      RealEstateActivityTask.find(taskQuery).sort({ dueAt: 1 }).lean(),
      RealEstateSiteVisit.find({ tenantId, vertical: CP_VERTICAL }).lean(),
      RealEstateActivityTask.find({ tenantId, vertical: CP_VERTICAL }).lean()
    ]);

    const todayStr = new Date().toISOString().slice(0, 10);
    const todaysVisits = allVisits.filter(
      (v: any) => v.scheduledAt && new Date(v.scheduledAt).toISOString().slice(0, 10) === todayStr
    ).length;
    const dueCallbacks = allTasks.filter((t: any) => t.status === 'Open' || t.status === 'Snoozed').length;
    const verifiedCheckins = allVisits.filter(
      (v: any) => Boolean(v.otpVerifiedAt) || v.otpVerificationStatus === 'Verified' || Boolean(v.checkInTime)
    ).length;
    const completedVisits = allVisits.filter((v: any) => v.status === 'Completed').length;
    const convertedOrInterested = allVisits.filter(
      (v: any) =>
        Boolean(v.dealId) ||
        v.structuredFeedback === 'Ready for Offer' ||
        v.structuredFeedback === 'Interested' ||
        v.status === 'Completed'
    ).length;
    const conversionRatePct =
      allVisits.length > 0
        ? Math.round((Math.max(convertedOrInterested, completedVisits) / allVisits.length) * 100)
        : 0;

    const events = [
      ...visits.map((v: any) => ({
        id: `visit_${v._id}`,
        kind: 'visit' as const,
        sourceId: String(v._id),
        title: `${v.clientName} · ${v.projectNameOrProperty}`,
        subtitle: v.agentName,
        startAt: v.scheduledAt,
        durationMinutes: 45,
        status: v.status,
        otpVerified: Boolean(v.otpVerifiedAt || v.otpVerificationStatus === 'Verified'),
        record: v
      })),
      ...tasks.map((t: any) => ({
        id: `task_${t._id}`,
        kind: 'task' as const,
        sourceId: String(t._id),
        title: t.title,
        subtitle: `${t.type} · ${t.assignedTo}`,
        startAt: t.dueAt,
        durationMinutes: 30,
        status: t.status,
        priority: t.priority,
        record: t
      }))
    ].sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

    res.json({
      success: true,
      visits,
      tasks,
      events,
      kpis: {
        todaysVisits,
        dueCallbacks,
        verifiedCheckins,
        conversionRatePct
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/visits/:id/checkin', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'visit ID')) return;

    const visit = await RealEstateSiteVisit.findOne({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!visit) return res.status(404).json({ success: false, error: 'Site visit not found.' });

    const safe = sanitizeInput(req.body || {});
    const submittedOtp = safe.otp ? String(safe.otp).trim() : '';

    if (submittedOtp) {
      if (visit.visitProofOtp && submittedOtp !== String(visit.visitProofOtp).trim()) {
        return res.status(400).json({
          success: false,
          error: 'Gate OTP does not match the scheduled visit pass.'
        });
      }
      visit.otpVerifiedAt = new Date();
      visit.otpVerifiedBy = req.user?.email || visit.agentName || 'Field Advisor';
      visit.otpVerificationStatus = 'Verified';
    } else if (safe.verifyOtp === true) {
      visit.otpVerifiedAt = new Date();
      visit.otpVerifiedBy = req.user?.email || visit.agentName || 'Field Advisor';
      visit.otpVerificationStatus = 'Verified';
    }

    visit.checkInTime = visit.checkInTime || new Date();
    if (safe.locationNote !== undefined) {
      visit.checkInLocationNote = String(safe.locationNote).trim().slice(0, 240);
    }
    if (safe.gps && typeof safe.gps === 'object') {
      const lat = Number(safe.gps.lat);
      const lng = Number(safe.gps.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        visit.checkInGps = { lat, lng };
      }
    }

    const allowedFeedback: StructuredVisitFeedback[] = [
      'Interested',
      'Price Issue',
      'Layout Issue',
      'Location Issue',
      'Ready for Offer'
    ];
    if (safe.structuredFeedback && allowedFeedback.includes(safe.structuredFeedback)) {
      visit.structuredFeedback = safe.structuredFeedback;
    }
    if (safe.feedbackNotes !== undefined) {
      visit.feedbackNotes = String(safe.feedbackNotes).trim().slice(0, 1000);
    }
    if (safe.feedbackRating !== undefined) {
      visit.feedbackRating = clampNumber(safe.feedbackRating, 1, 5, 5);
    }

    if (safe.markCompleted === true || safe.structuredFeedback) {
      visit.status = safe.markCompleted === false ? 'On Site' : 'Completed';
      if (visit.status === 'Completed') {
        visit.completedAt = visit.completedAt || new Date();
      }
    } else if (['Scheduled', 'Booked', 'Confirmed'].includes(visit.status)) {
      visit.status = 'On Site';
    }

    await visit.save();
    systemLogService.logInfo(
      'REAL_ESTATE',
      'BROKER_VISIT_CHECKIN',
      `Recorded field check-in proof for ${visit.clientName} at ${visit.projectNameOrProperty}.`,
      { tenantId, vertical: CP_VERTICAL, req, target: { type: 'site_visit', id: visit._id.toString() } }
    );
    res.json({ success: true, visit });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.post('/visits/:id/convert-to-deal', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'visit ID')) return;

    const visit = await RealEstateSiteVisit.findOne({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!visit) return res.status(404).json({ success: false, error: 'Site visit not found.' });

    const safe = sanitizeInput(req.body || {});
    if (visit.dealId && mongoose.Types.ObjectId.isValid(visit.dealId)) {
      const existingDeal = await RealEstateDeal.findOne({
        _id: visit.dealId,
        tenantId,
        vertical: CP_VERTICAL
      }).lean();
      if (existingDeal) {
        return res.json({ success: true, alreadyExisted: true, deal: existingDeal, visit });
      }
    }

    const dealValue = clampNumber(safe.dealValue, 100000, 100000000000, 22500000);
    const commissionPercentage = clampNumber(safe.commissionPercentage, 0, 25, 2);
    const grossCommission = Math.round(dealValue * (commissionPercentage / 100));
    const stage = normalizeBrokerDealStage(safe.stage || 'Offer');
    const dealNumber = `CP-DL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`;

    const deal = await RealEstateDeal.create({
      tenantId,
      vertical: CP_VERTICAL,
      dealNumber,
      visitId: visit._id.toString(),
      leadId: visit.leadId,
      propertyId: visit.propertyId,
      clientName: String(safe.clientName || visit.clientName).trim(),
      clientPhone: String(safe.clientPhone || visit.clientPhone).trim(),
      agentName: String(safe.agentName || visit.agentName || 'Rohan Deshmukh').trim(),
      propertyOrUnitTitle: String(safe.propertyOrUnitTitle || visit.projectNameOrProperty).trim(),
      dealType: 'Sale',
      dealCategory: safe.dealCategory || 'Primary Developer',
      dealValue,
      commissionPercentage,
      grossCommission,
      currency: 'INR',
      stage,
      country: 'IN',
      expectedCloseDate: new Date(Date.now() + 30 * 86400000),
      notes: safe.notes || `Converted from site visit (${visit.projectNameOrProperty}).`,
      kycDocuments: DEFAULT_INDIA_KYC_DOCS.map((d) => ({
        docKey: d.docKey,
        label: d.label,
        category: d.category,
        status: 'Pending'
      }))
    });

    visit.dealId = deal._id.toString();
    visit.status = 'Completed';
    visit.completedAt = visit.completedAt || new Date();
    visit.structuredFeedback = visit.structuredFeedback || 'Ready for Offer';
    await visit.save();

    await RealEstateCommission.create({
      tenantId,
      vertical: CP_VERTICAL,
      dealId: deal._id.toString(),
      dealNumber: deal.dealNumber,
      clientName: deal.clientName,
      propertyTitle: deal.propertyOrUnitTitle,
      dealValue,
      commissionPercentage,
      expectedAmount: grossCommission,
      receivedAmount: 0,
      ledgerStatus: 'Expected',
      grossCommission,
      agentName: deal.agentName,
      agentSharePercentage: 30,
      agentPayout: Math.round(grossCommission * 0.3),
      teamLeadOverride: 0,
      brokerageRetention: Math.round(grossCommission * 0.7),
      tdsDeduction: Math.round(grossCommission * 0.05),
      agencyShareAmount: Math.round(grossCommission * 0.7),
      advisorShareAmount: Math.round(grossCommission * 0.3),
      subBrokerShareAmount: 0,
      currency: 'INR',
      payoutStatus: 'Pending Approval'
    });

    emitTenantEvent(tenantId, 'clients:updated', { action: 'visit_converted_to_deal', dealId: deal._id.toString() });
    res.status(201).json({ success: true, deal, visit });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// PHASE B2: UNIFIED DEALS & LEGAL 360°
// ═════════════════════════════════════════════════════════════════════════════

router.get('/deals', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const query: Record<string, any> = { tenantId, vertical: CP_VERTICAL };
    if (req.query.agentName && req.query.agentName !== 'all') {
      query.agentName = String(req.query.agentName).slice(0, 80);
    }
    if (req.query.dealCategory && req.query.dealCategory !== 'all') {
      query.dealCategory = String(req.query.dealCategory).slice(0, 40);
    }
    if (req.query.search) {
      const safe = escapeRegex(req.query.search);
      query.$or = [
        { dealNumber: { $regex: safe, $options: 'i' } },
        { clientName: { $regex: safe, $options: 'i' } },
        { propertyOrUnitTitle: { $regex: safe, $options: 'i' } },
        { agentName: { $regex: safe, $options: 'i' } }
      ];
    }

    const rawDeals = await RealEstateDeal.find(query).sort({ updatedAt: -1 }).lean<any[]>();
    const deals = rawDeals
      .map((d) => {
        const pipelineStage = normalizeBrokerDealStage(d.stage);
        return {
          ...d,
          currency: 'INR' as const,
          country: 'IN' as const,
          pipelineStage
        };
      })
      .filter((d) => {
        if (req.query.stage && req.query.stage !== 'all' && d.pipelineStage !== req.query.stage) {
          return false;
        }
        return true;
      });

    const activeDeals = deals.filter((d) => d.pipelineStage !== 'Dropped');
    const activePipelineValue = activeDeals
      .filter((d) => d.pipelineStage !== 'Closed')
      .reduce((sum, d) => sum + (d.dealValue || 0), 0);
    const dealsInTokenBooking = deals.filter(
      (d) => d.pipelineStage === 'Token' || d.pipelineStage === 'Booking'
    ).length;
    const pendingLoanLegal = deals.filter((d) => d.pipelineStage === 'Loan & Legal').length;
    const closedThisQuarter = deals.filter(
      (d) => d.pipelineStage === 'Closed' || d.pipelineStage === 'Registration'
    ).length;

    res.json({
      success: true,
      deals,
      kpis: {
        activePipelineValue,
        dealsInTokenBooking,
        pendingLoanLegal,
        closedThisQuarter
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/deals', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const safe = sanitizeInput(req.body || {});
    if (!safe.clientName || !safe.propertyOrUnitTitle) {
      return res.status(400).json({
        success: false,
        error: 'Client name and property title are required.'
      });
    }

    const dealValue = clampNumber(safe.dealValue, 100000, 100000000000, 15000000);
    const commissionPercentage = clampNumber(safe.commissionPercentage, 0, 25, 2);
    const grossCommission = Math.round(dealValue * (commissionPercentage / 100));
    const stage = normalizeBrokerDealStage(safe.stage || 'Offer');

    const deal = await RealEstateDeal.create({
      tenantId,
      vertical: CP_VERTICAL,
      dealNumber: `CP-DL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`,
      clientName: String(safe.clientName).trim(),
      clientPhone: String(safe.clientPhone || '+91 98200 00000').trim(),
      clientEmail: safe.clientEmail ? String(safe.clientEmail).trim() : undefined,
      agentName: String(safe.agentName || 'Rohan Deshmukh').trim(),
      propertyOrUnitTitle: String(safe.propertyOrUnitTitle).trim(),
      dealType: safe.dealType || 'Sale',
      dealCategory: safe.dealCategory || 'Primary Developer',
      dealValue,
      commissionPercentage,
      grossCommission,
      tokenAmount: clampNumber(safe.tokenAmount, 0, dealValue, 0),
      currency: 'INR',
      country: 'IN',
      stage,
      expectedCloseDate: safe.expectedCloseDate
        ? new Date(safe.expectedCloseDate)
        : new Date(Date.now() + 30 * 86400000),
      notes: safe.notes ? String(safe.notes).trim() : undefined,
      kycDocuments: DEFAULT_INDIA_KYC_DOCS.map((d) => ({
        docKey: d.docKey,
        label: d.label,
        category: d.category,
        status: 'Pending'
      })),
      legalChecklist: DEFAULT_INDIA_KYC_DOCS.map((d) => ({
        docKey: d.docKey,
        label: d.label,
        status: 'Pending',
        required: d.required
      }))
    });

    res.status(201).json({
      success: true,
      deal: { ...deal.toObject(), pipelineStage: stage }
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.get('/deals/:id/360', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'deal ID')) return;

    const deal = await RealEstateDeal.findOne({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    }).lean<any>();
    if (!deal) return res.status(404).json({ success: false, error: 'Deal not found.' });

    const [linkedLead, linkedProperty, settings] = await Promise.all([
      deal.leadId && mongoose.Types.ObjectId.isValid(deal.leadId)
        ? RealEstateLead.findById(deal.leadId).select('name phone email stage rating assignedAgentName').lean()
        : RealEstateLead.findOne({ tenantId, vertical: CP_VERTICAL, phone: deal.clientPhone })
            .select('name phone email stage rating assignedAgentName')
            .lean(),
      deal.propertyId && mongoose.Types.ObjectId.isValid(deal.propertyId)
        ? RealEstateProperty.findById(deal.propertyId).select('title city community price permitNumber').lean()
        : Promise.resolve(null),
      getOrCreateRealEstateSettings(tenantId)
    ]);

    const normalizedStage = normalizeBrokerDealStage(deal.stage);
    const kycDocuments =
      Array.isArray(deal.kycDocuments) && deal.kycDocuments.length > 0
        ? deal.kycDocuments
        : Array.isArray(deal.legalChecklist) && deal.legalChecklist.length > 0
        ? deal.legalChecklist.map((item: any) => ({
            docKey: item.docKey,
            label: item.label,
            category: 'RERA',
            status: item.status,
            referenceNo: item.referenceNo,
            fileUrl: item.documentUrl,
            verifiedAt: item.verifiedAt,
            notes: item.notes
          }))
        : DEFAULT_INDIA_KYC_DOCS.map((d) => ({
            docKey: d.docKey,
            label: d.label,
            category: d.category,
            status: 'Pending'
          }));

    const negotiationOffers =
      Array.isArray(deal.negotiationOffers) && deal.negotiationOffers.length > 0
        ? deal.negotiationOffers
        : (deal.offers || []).map((o: any, idx: number) => ({
            offerId: `OFF-${idx + 1}`,
            buyerOfferAmount: o.amount,
            offeredBy: o.offeredBy,
            note: o.terms,
            status: o.status,
            createdAt: o.date
          }));

    res.json({
      success: true,
      deal: {
        ...deal,
        currency: 'INR',
        country: 'IN',
        pipelineStage: normalizedStage,
        kycDocuments,
        negotiationOffers,
        tokenAndBooking: {
          tokenAmount: deal.tokenAndBooking?.tokenAmount ?? deal.tokenAmount ?? 0,
          paymentMode: deal.tokenAndBooking?.paymentMode || 'NEFT/RTGS',
          receiptRef: deal.tokenAndBooking?.receiptRef || '',
          holdExpiresAt: deal.tokenAndBooking?.holdExpiresAt || deal.tokenExpiresAt,
          bookingFormRef: deal.tokenAndBooking?.bookingFormRef || deal.allotmentNumber || '',
          allotmentDate:
            deal.tokenAndBooking?.allotmentDate || deal.registrationMilestone?.allotmentIssuedAt,
          unitBlocked: Boolean(deal.tokenAndBooking?.unitBlocked)
        },
        registration: {
          bbaDraftedAt: deal.registration?.bbaDraftedAt,
          bbaSignedAt: deal.registration?.bbaSignedAt || deal.registrationMilestone?.bbaExecutedAt,
          stampDutyAmount:
            deal.registration?.stampDutyAmount ?? deal.registrationMilestone?.stampDutyAmount ?? 0,
          stampDutyPaid:
            deal.registration?.stampDutyPaid ?? deal.registrationMilestone?.stampDutyPaid ?? false,
          registrationDate:
            deal.registration?.registrationDate || deal.registrationMilestone?.registeredAt,
          subRegistrarOffice: deal.registration?.subRegistrarOffice || '',
          registryNumber:
            deal.registration?.registryNumber || deal.registrationMilestone?.registrationNumber || ''
        }
      },
      leadSummary: linkedLead,
      propertySummary: linkedProperty,
      complianceRules: settings?.complianceRules || null
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.patch('/deals/:id/stage', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'deal ID')) return;

    const requested = String(req.body?.stage || '').trim();
    if (!BROKER_STAGE_ORDER.includes(requested as BrokerPipelineStage)) {
      return res.status(400).json({
        success: false,
        error: `Stage must be one of: ${BROKER_STAGE_ORDER.join(', ')}`
      });
    }

    const deal = await RealEstateDeal.findOneAndUpdate(
      { _id: req.params.id, tenantId, vertical: CP_VERTICAL },
      { $set: { stage: requested } },
      { new: true, runValidators: true }
    );
    if (!deal) return res.status(404).json({ success: false, error: 'Deal not found.' });

    res.json({
      success: true,
      deal: { ...deal.toObject(), pipelineStage: requested }
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.post('/deals/:id/offers', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'deal ID')) return;

    const deal = await RealEstateDeal.findOne({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!deal) return res.status(404).json({ success: false, error: 'Deal not found.' });

    const safe = sanitizeInput(req.body || {});
    const buyerOfferAmount = clampNumber(safe.buyerOfferAmount ?? safe.amount, 10000, 100000000000, 0);
    if (buyerOfferAmount <= 0) {
      return res.status(400).json({ success: false, error: 'Offer amount must be positive.' });
    }
    const counterAmount =
      safe.counterAmount !== undefined ? clampNumber(safe.counterAmount, 0, 100000000000, 0) : undefined;

    const offerEntry = {
      offerId: `OFF-${Date.now().toString().slice(-5)}`,
      buyerOfferAmount,
      counterAmount,
      offeredBy: safe.offeredBy || 'Buyer',
      note: safe.note ? String(safe.note).trim() : '',
      status: safe.status || (counterAmount ? 'Countered' : 'Pending'),
      createdAt: new Date()
    };

    deal.negotiationOffers = [offerEntry, ...(deal.negotiationOffers || [])] as any;
    deal.offers.push({
      offeredBy: offerEntry.offeredBy,
      amount: buyerOfferAmount,
      terms: offerEntry.note,
      date: new Date(),
      status: offerEntry.status
    });
    if (offerEntry.status === 'Accepted') {
      deal.dealValue = counterAmount || buyerOfferAmount;
      deal.grossCommission = Math.round(deal.dealValue * ((deal.commissionPercentage || 2) / 100));
    }
    await deal.save();

    res.json({ success: true, deal });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/deals/:id/token', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'deal ID')) return;

    const deal = await RealEstateDeal.findOne({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!deal) return res.status(404).json({ success: false, error: 'Deal not found.' });

    const safe = sanitizeInput(req.body || {});
    const tokenAmount = clampNumber(safe.tokenAmount, 0, 1000000000, deal.tokenAmount || 0);
    const holdExpiresAt = safe.holdExpiresAt ? new Date(safe.holdExpiresAt) : deal.tokenExpiresAt;
    const allotmentDate = safe.allotmentDate ? new Date(safe.allotmentDate) : undefined;

    deal.tokenAmount = tokenAmount;
    if (tokenAmount > 0 && !deal.tokenReceivedAt) {
      deal.tokenReceivedAt = new Date();
    }
    if (holdExpiresAt && !Number.isNaN(holdExpiresAt.getTime())) {
      deal.tokenExpiresAt = holdExpiresAt;
    }
    if (safe.bookingFormRef) {
      deal.allotmentNumber = String(safe.bookingFormRef).trim();
    }
    if (safe.advanceStage) {
      deal.stage = safe.advanceStage === 'Booking' ? 'Booking' : 'Token';
    }

    deal.tokenAndBooking = {
      tokenAmount,
      paymentMode: safe.paymentMode || deal.tokenAndBooking?.paymentMode || 'UPI',
      receiptRef: safe.receiptRef !== undefined ? String(safe.receiptRef).trim() : deal.tokenAndBooking?.receiptRef,
      holdExpiresAt: deal.tokenExpiresAt,
      bookingFormRef:
        safe.bookingFormRef !== undefined
          ? String(safe.bookingFormRef).trim()
          : deal.tokenAndBooking?.bookingFormRef,
      allotmentDate: allotmentDate || deal.tokenAndBooking?.allotmentDate,
      unitBlocked: Boolean(safe.unitBlocked ?? true)
    };

    await deal.save();
    res.json({ success: true, deal });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/deals/:id/home-loan', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'deal ID')) return;

    const deal = await RealEstateDeal.findOne({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!deal) return res.status(404).json({ success: false, error: 'Deal not found.' });

    const safe = sanitizeInput(req.body || {});
    const status = safe.status || safe.stage || deal.homeLoan?.status || 'Not Started';
    deal.homeLoan = {
      required: safe.fundingMode ? safe.fundingMode === 'Home Loan' : Boolean(safe.required ?? true),
      fundingMode: safe.fundingMode || (safe.required === false ? 'Self-Funded' : 'Home Loan'),
      bankName: safe.bankName !== undefined ? String(safe.bankName).trim() : deal.homeLoan?.bankName,
      dsaName: safe.dsaName !== undefined ? String(safe.dsaName).trim() : deal.homeLoan?.dsaName,
      dsaPhone: safe.dsaPhone !== undefined ? String(safe.dsaPhone).trim() : deal.homeLoan?.dsaPhone,
      status,
      stage: status,
      sanctionedAmount:
        safe.sanctionedAmount !== undefined
          ? clampNumber(safe.sanctionedAmount, 0, 100000000000, 0)
          : deal.homeLoan?.sanctionedAmount,
      applicationRef:
        safe.applicationRef !== undefined
          ? String(safe.applicationRef).trim()
          : deal.homeLoan?.applicationRef,
      updatedAt: new Date()
    };

    await deal.save();
    res.json({ success: true, deal });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/deals/:id/registration', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'deal ID')) return;

    const deal = await RealEstateDeal.findOne({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!deal) return res.status(404).json({ success: false, error: 'Deal not found.' });

    const safe = sanitizeInput(req.body || {});
    const toDate = (v: unknown, cur?: Date) => {
      if (v === '' || v === null) return undefined;
      if (v === undefined) return cur;
      const d = new Date(String(v));
      return Number.isNaN(d.getTime()) ? cur : d;
    };

    const bbaDraftedAt = toDate(safe.bbaDraftedAt, deal.registration?.bbaDraftedAt);
    const bbaSignedAt = toDate(safe.bbaSignedAt, deal.registration?.bbaSignedAt);
    const registrationDate = toDate(safe.registrationDate, deal.registration?.registrationDate);
    const stampDutyAmount =
      safe.stampDutyAmount !== undefined
        ? clampNumber(safe.stampDutyAmount, 0, 1000000000, 0)
        : deal.registration?.stampDutyAmount || 0;
    const stampDutyPaid =
      safe.stampDutyPaid !== undefined ? Boolean(safe.stampDutyPaid) : Boolean(deal.registration?.stampDutyPaid);
    const subRegistrarOffice =
      safe.subRegistrarOffice !== undefined
        ? String(safe.subRegistrarOffice).trim()
        : deal.registration?.subRegistrarOffice;
    const registryNumber =
      safe.registryNumber !== undefined
        ? String(safe.registryNumber).trim()
        : deal.registration?.registryNumber;

    deal.registration = {
      bbaDraftedAt,
      bbaSignedAt,
      stampDutyAmount,
      stampDutyPaid,
      registrationDate,
      subRegistrarOffice,
      registryNumber
    };
    deal.registrationMilestone = {
      ...deal.registrationMilestone,
      bbaExecutedAt: bbaSignedAt,
      stampDutyAmount,
      stampDutyPaid,
      registeredAt: registrationDate,
      registrationNumber: registryNumber
    };
    if (safe.bbaStatus) {
      deal.bbaStatus = safe.bbaStatus;
    } else if (bbaSignedAt) {
      deal.bbaStatus = 'Executed';
    }
    if (safe.advanceStage) {
      deal.stage = normalizeBrokerDealStage(safe.advanceStage);
    }

    await deal.save();
    res.json({ success: true, deal });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/deals/:id/legal-checklist', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'deal ID')) return;

    const deal = await RealEstateDeal.findOne({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!deal) return res.status(404).json({ success: false, error: 'Deal not found.' });

    const safe = sanitizeInput(req.body || {});
    if (Array.isArray(safe.kycDocuments)) {
      deal.kycDocuments = safe.kycDocuments.map((doc: any) => ({
        docKey: String(doc.docKey || 'doc').trim(),
        label: String(doc.label || 'Document').trim(),
        category: doc.category || 'RERA',
        status: doc.status || 'Pending',
        referenceNo: doc.referenceNo ? String(doc.referenceNo).trim() : undefined,
        fileUrl: doc.fileUrl ? String(doc.fileUrl).trim() : undefined,
        verifiedAt: doc.status === 'Verified' ? doc.verifiedAt || new Date() : undefined,
        notes: doc.notes ? String(doc.notes).trim() : undefined
      }));
    }

    const docs = deal.kycDocuments || [];
    const verifiedCount = docs.filter((d: any) => d.status === 'Verified' || d.status === 'N/A').length;
    const flagged = docs.some((d: any) => d.status === 'Issue Flagged');
    deal.legalClearanceSummary = {
      totalRequired: docs.length,
      verifiedCount,
      status: flagged ? 'Flagged' : docs.length > 0 && verifiedCount === docs.length ? 'Cleared' : 'Incomplete'
    };

    await deal.save();
    res.json({ success: true, deal });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// PHASE B3: ASSETS, NRI OWNERS, SNAGS, LEASES & RENEWALS
// ═════════════════════════════════════════════════════════════════════════════

router.get('/assets', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const query: Record<string, any> = { tenantId, vertical: CP_VERTICAL };
    if (req.query.ownerType === 'NRI') {
      query.$or = [{ nriFlag: true }, { ownerType: 'NRI Investor' }];
    } else if (req.query.ownerType === 'Resident') {
      query.nriFlag = { $ne: true };
      query.ownerType = { $ne: 'NRI Investor' };
    }
    if (req.query.keyCustody && req.query.keyCustody !== 'all') {
      query['keyCustody.status'] = String(req.query.keyCustody).slice(0, 30);
    }
    if (req.query.mandateStatus && req.query.mandateStatus !== 'all') {
      query.mandateStatus = String(req.query.mandateStatus).slice(0, 40);
    }
    if (req.query.search) {
      const safe = escapeRegex(req.query.search);
      query.$and = [
        ...(query.$and || []),
        {
          $or: [
            { propertyTitle: { $regex: safe, $options: 'i' } },
            { ownerName: { $regex: safe, $options: 'i' } },
            { unitNumber: { $regex: safe, $options: 'i' } },
            { assetCode: { $regex: safe, $options: 'i' } }
          ]
        }
      ];
    }

    const assets = await RealEstateManagedAsset.find(query).sort({ updatedAt: -1 }).lean();
    res.json({ success: true, assets });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/assets', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const safe = sanitizeInput(req.body || {});
    if (!safe.propertyTitle || !safe.unitNumber || !safe.ownerName) {
      return res.status(400).json({
        success: false,
        error: 'Property title, unit number, and owner name are required.'
      });
    }

    const isNri = Boolean(safe.nriFlag || safe.ownerType === 'NRI Investor');
    const asset = await RealEstateManagedAsset.create({
      tenantId,
      vertical: CP_VERTICAL,
      assetCode: `AST-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      propertyTitle: String(safe.propertyTitle).trim(),
      unitNumber: String(safe.unitNumber).trim(),
      projectName: safe.projectName ? String(safe.projectName).trim() : undefined,
      ownerName: String(safe.ownerName).trim(),
      ownerPhone: String(safe.ownerPhone || '+91 98200 00000').trim(),
      ownerWhatsapp: String(safe.ownerWhatsapp || safe.ownerPhone || '+91 98200 00000').trim(),
      ownerType: isNri ? 'NRI Investor' : safe.ownerType || 'Domestic Investor',
      nriFlag: isNri,
      ownerTimezone: safe.ownerTimezone || (isNri ? 'GST / EST / GMT' : 'IST (UTC+05:30)'),
      handoverStatus: safe.handoverStatus || 'Pending Inspection',
      mandateStatus: safe.mandateStatus || 'Managed Leasing',
      managementFeePct: clampNumber(safe.managementFeePct, 0, 50, 8),
      resaleOpportunityFlag: Boolean(safe.resaleOpportunityFlag),
      keyCustody: {
        status: safe.keyCustodyStatus || 'With Office',
        keysHeldCount: clampNumber(safe.keysHeldCount, 0, 20, 2),
        accessCardsCount: clampNumber(safe.accessCardsCount, 0, 20, 2),
        parkingStickersCount: clampNumber(safe.parkingStickersCount, 0, 10, 1),
        lockerSlot: safe.lockerSlot ? String(safe.lockerSlot).trim() : undefined,
        custodianName: safe.custodianName ? String(safe.custodianName).trim() : 'Office Vault'
      },
      snagClearanceStatus: 'Inspection Pending',
      societyNocStatus: safe.societyNocStatus || 'Pending Developer NOC'
    });

    res.status(201).json({ success: true, asset });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/assets/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'asset ID')) return;

    const clean = pickFields<any>(req.body, [
      'ownerName',
      'ownerPhone',
      'ownerWhatsapp',
      'ownerType',
      'nriFlag',
      'ownerTimezone',
      'handoverStatus',
      'mandateStatus',
      'managementFeePct',
      'keyCustody',
      'snagClearanceStatus',
      'societyNocStatus',
      'resaleOpportunityFlag',
      'resaleWatch',
      'notes'
    ]);
    if (clean.ownerType === 'NRI Investor') clean.nriFlag = true;
    const asset = await RealEstateManagedAsset.findOneAndUpdate(
      { _id: req.params.id, tenantId, vertical: CP_VERTICAL },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!asset) return res.status(404).json({ success: false, error: 'Managed asset not found.' });
    res.json({ success: true, asset });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/assets/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'asset ID')) return;

    const deleted = await RealEstateManagedAsset.findOneAndDelete({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!deleted) return res.status(404).json({ success: false, error: 'Managed asset not found.' });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/snags', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const query: Record<string, any> = { tenantId, vertical: CP_VERTICAL };
    if (req.query.status && req.query.status !== 'all') query.status = String(req.query.status).slice(0, 40);
    if (req.query.severity && req.query.severity !== 'all') query.severity = String(req.query.severity).slice(0, 20);
    if (req.query.search) {
      const safe = escapeRegex(req.query.search);
      query.$or = [
        { title: { $regex: safe, $options: 'i' } },
        { projectName: { $regex: safe, $options: 'i' } },
        { unitNumber: { $regex: safe, $options: 'i' } },
        { roomArea: { $regex: safe, $options: 'i' } },
        { assignedContractor: { $regex: safe, $options: 'i' } }
      ];
    }

    const snags = await RealEstateSnag.find(query).sort({ createdAt: -1 }).lean();
    res.json({ success: true, snags });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/snags', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const safe = sanitizeInput(req.body || {});
    if (!safe.title || !safe.unitNumber) {
      return res.status(400).json({ success: false, error: 'Snag description and unit number are required.' });
    }

    const snag = await RealEstateSnag.create({
      tenantId,
      vertical: CP_VERTICAL,
      projectId: String(safe.projectId || 'CP-HANDOVER').trim(),
      projectName: String(safe.projectName || 'Mandated Project').trim(),
      tower: String(safe.tower || 'Tower A').trim(),
      unitNumber: String(safe.unitNumber).trim(),
      roomArea: safe.roomArea ? String(safe.roomArea).trim() : 'Living & Balcony',
      photoUrl: safe.photoUrl ? String(safe.photoUrl).trim() : undefined,
      title: String(safe.title).trim(),
      category: safe.category || 'Civil & Masonry',
      severity: safe.severity || 'Major',
      status: safe.status || 'Reported',
      assignedContractor: String(safe.assignedContractor || 'Developer Site Engineer').trim(),
      managedAssetId: safe.managedAssetId ? String(safe.managedAssetId).trim() : undefined,
      notes: safe.notes ? String(safe.notes).trim() : undefined
    });

    res.status(201).json({ success: true, snag });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/snags/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'snag ID')) return;

    const clean = pickFields<any>(req.body, [
      'status',
      'severity',
      'roomArea',
      'photoUrl',
      'assignedContractor',
      'notes',
      'buyerSignOff'
    ]);
    if (clean.buyerSignOff === true) {
      clean.status = 'Verified';
      clean.buyerSignedOffAt = new Date();
      clean.resolvedAt = new Date();
      delete clean.buyerSignOff;
    } else if (clean.status === 'Verified' || clean.status === 'Verified Closed') {
      clean.resolvedAt = new Date();
    }

    const snag = await RealEstateSnag.findOneAndUpdate(
      { _id: req.params.id, tenantId, vertical: CP_VERTICAL },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!snag) return res.status(404).json({ success: false, error: 'Snag not found.' });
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

    const deleted = await RealEstateSnag.findOneAndDelete({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!deleted) return res.status(404).json({ success: false, error: 'Snag not found.' });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/leases', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const leases = await RealEstateLease.find({ tenantId }).sort({ leaseEndDate: 1 }).lean<any[]>();
    const normalized = leases.map((l) => ({
      ...l,
      currency: 'INR' as const,
      registrationRef: l.registrationRef || l.ejariOrRegistrationNumber || '',
      lockInMonths: l.lockInMonths ?? 6,
      monthlyRentPaymentStatus:
        l.monthlyRentPaymentStatus || ((l.arrearsAmount || 0) > 0 ? 'Overdue' : 'Paid')
    }));

    res.json({ success: true, leases: normalized });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/leases', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const safe = sanitizeInput(req.body || {});
    if (!safe.propertyTitle || !safe.tenantName || !safe.ownerName) {
      return res.status(400).json({
        success: false,
        error: 'Property title, tenant name, and owner name are required.'
      });
    }

    const start = safe.leaseStartDate ? new Date(safe.leaseStartDate) : new Date();
    const end = safe.leaseEndDate
      ? new Date(safe.leaseEndDate)
      : new Date(start.getTime() + 335 * 86400000);

    const lease = await RealEstateLease.create({
      tenantId,
      leaseNumber: safe.leaseNumber || `LS-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      propertyTitle: String(safe.propertyTitle).trim(),
      tenantName: String(safe.tenantName).trim(),
      tenantPhone: String(safe.tenantPhone || '+91 98200 00000').trim(),
      ownerName: String(safe.ownerName).trim(),
      monthlyRent: clampNumber(safe.monthlyRent, 1000, 50000000, 65000),
      securityDeposit: clampNumber(safe.securityDeposit, 0, 200000000, 200000),
      leaseStartDate: start,
      leaseEndDate: end,
      currency: 'INR',
      status: safe.status || 'Active',
      registrationRef: safe.registrationRef ? String(safe.registrationRef).trim() : undefined,
      ejariOrRegistrationNumber: safe.registrationRef ? String(safe.registrationRef).trim() : undefined,
      lockInMonths: clampNumber(safe.lockInMonths, 0, 60, 6),
      annualEscalationPercentage: clampNumber(safe.annualEscalationPercentage, 0, 30, 7),
      monthlyRentPaymentStatus: safe.monthlyRentPaymentStatus || 'Paid',
      rentPaymentFrequency: safe.rentPaymentFrequency || 'Monthly',
      arrearsAmount: clampNumber(safe.arrearsAmount, 0, 100000000, 0),
      nextRentDueDate: new Date(Date.now() + 30 * 86400000),
      managedAssetId: safe.managedAssetId ? String(safe.managedAssetId).trim() : undefined
    });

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

    const clean = pickFields<any>(req.body, [
      'propertyTitle',
      'tenantName',
      'tenantPhone',
      'ownerName',
      'monthlyRent',
      'securityDeposit',
      'leaseStartDate',
      'leaseEndDate',
      'status',
      'registrationRef',
      'lockInMonths',
      'annualEscalationPercentage',
      'monthlyRentPaymentStatus',
      'renewalStatus',
      'arrearsAmount',
      'rentPaymentFrequency'
    ]);
    clean.currency = 'INR';
    if (clean.registrationRef !== undefined) {
      clean.ejariOrRegistrationNumber = clean.registrationRef;
    }
    if (clean.monthlyRentPaymentStatus === 'Paid') {
      clean.lastRentPaidAt = new Date();
      clean.arrearsAmount = 0;
    }

    const lease = await RealEstateLease.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!lease) return res.status(404).json({ success: false, error: 'Lease not found.' });
    res.json({ success: true, lease });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/leases/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'lease ID')) return;

    const deleted = await RealEstateLease.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) return res.status(404).json({ success: false, error: 'Lease not found.' });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/renewals-alerts', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const [assets, snags, leases] = await Promise.all([
      RealEstateManagedAsset.find({ tenantId, vertical: CP_VERTICAL }).lean<any[]>(),
      RealEstateSnag.find({ tenantId, vertical: CP_VERTICAL }).lean<any[]>(),
      RealEstateLease.find({ tenantId }).lean<any[]>()
    ]);

    const nowMs = Date.now();
    const sixtyDaysMs = 60 * 86400000;

    const expiringLeases = leases
      .filter((l) => {
        if (l.status === 'Terminated') return false;
        const endMs = l.leaseEndDate ? new Date(l.leaseEndDate).getTime() : 0;
        return l.status === 'Expiring Soon' || (endMs > 0 && endMs - nowMs <= sixtyDaysMs);
      })
      .map((l) => ({
        ...l,
        currency: 'INR' as const,
        daysRemaining: l.leaseEndDate
          ? Math.ceil((new Date(l.leaseEndDate).getTime() - nowMs) / 86400000)
          : 0
      }))
      .sort((a, b) => a.daysRemaining - b.daysRemaining);

    const resaleAssets = assets.filter(
      (a) =>
        a.resaleOpportunityFlag === true ||
        a.mandateStatus === 'Resale Watch' ||
        Boolean(a.resaleWatch?.targetExitPrice)
    );

    const nriOwnersCount = assets.filter(
      (a) => a.nriFlag === true || a.ownerType === 'NRI Investor'
    ).length;
    const openSnagsCount = snags.filter(
      (s) => s.status !== 'Verified Closed' && s.status !== 'Verified'
    ).length;

    res.json({
      success: true,
      expiringLeases,
      resaleAssets,
      kpis: {
        managedPropertiesCount: assets.length,
        nriOwnersCount,
        openSnagsCount,
        leasesExpiring60dCount: expiringLeases.length
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/renewals-alerts/convert-resale', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const safe = sanitizeInput(req.body || {});
    const propertyTitle = String(safe.propertyTitle || 'Managed Portfolio Unit').trim();
    const ownerName = String(safe.ownerName || 'Property Owner').trim();
    const ownerPhone = String(safe.ownerPhone || '+91 98200 00000').trim();
    const targetPrice = clampNumber(safe.targetPrice, 500000, 100000000000, 28000000);

    const lead = await RealEstateLead.create({
      tenantId,
      vertical: CP_VERTICAL,
      recordType: 'lead',
      name: ownerName,
      phone: ownerPhone,
      country: 'IN',
      source: 'Referral',
      stage: 'Negotiation',
      score: 90,
      budgetMin: Math.round(targetPrice * 0.92),
      budgetMax: Math.round(targetPrice * 1.05),
      currency: 'INR',
      preferredType: 'Apartment',
      preferredLocations: [propertyTitle],
      interestedProject: propertyTitle,
      assignedAgentName: 'Rohan Deshmukh',
      slaStatus: 'healthy',
      segments: ['Resale Mandate'],
      notes: `Converted from Post-Handover Resale Watch (${propertyTitle}).`
    });

    const deal = await RealEstateDeal.create({
      tenantId,
      vertical: CP_VERTICAL,
      dealNumber: `CP-RSL-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      leadId: lead._id.toString(),
      clientName: ownerName,
      clientPhone: ownerPhone,
      agentName: 'Rohan Deshmukh',
      propertyOrUnitTitle: propertyTitle,
      dealType: 'Sale',
      dealCategory: 'Resale',
      dealValue: targetPrice,
      commissionPercentage: 2,
      grossCommission: Math.round(targetPrice * 0.02),
      currency: 'INR',
      stage: 'Offer',
      country: 'IN',
      expectedCloseDate: new Date(Date.now() + 45 * 86400000),
      notes: 'Secondary resale mandate initiated from Assets & Leases radar.'
    });

    if (safe.assetId && mongoose.Types.ObjectId.isValid(safe.assetId)) {
      await RealEstateManagedAsset.updateOne(
        { _id: safe.assetId, tenantId, vertical: CP_VERTICAL },
        {
          $set: {
            mandateStatus: 'Resale Watch',
            resaleOpportunityFlag: true,
            'resaleWatch.targetExitPrice': targetPrice,
            'resaleWatch.resaleMandateSigned': true
          }
        }
      );
    }

    res.status(201).json({ success: true, lead, deal });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// PHASE B4: LIGHTWEIGHT FINANCE LEDGER & SUB-BROKER PAYOUTS
// ═════════════════════════════════════════════════════════════════════════════

router.get('/finance/ledger', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const [rawComms, subBrokers] = await Promise.all([
      RealEstateCommission.find({ tenantId }).sort({ createdAt: -1 }).lean<any[]>(),
      RealEstateSubBroker.find({ tenantId, vertical: CP_VERTICAL }).lean<any[]>()
    ]);

    const entries = rawComms.map((c) => {
      const dealValue = c.dealValue || 0;
      const expectedAmount = c.expectedAmount || c.grossCommission || 0;
      const commissionPercentage =
        c.commissionPercentage ||
        (dealValue > 0 ? Number(((expectedAmount / dealValue) * 100).toFixed(2)) : 2);
      const ledgerStatus: 'Expected' | 'Invoiced' | 'Received' =
        c.ledgerStatus ||
        (c.payoutStatus === 'Disbursed'
          ? 'Received'
          : c.payoutStatus === 'Approved'
          ? 'Invoiced'
          : 'Expected');
      const receivedAmount =
        c.receivedAmount !== undefined && c.receivedAmount > 0
          ? c.receivedAmount
          : ledgerStatus === 'Received'
          ? expectedAmount
          : 0;
      const agencyShareAmount =
        c.agencyShareAmount || c.brokerageRetention || Math.round(expectedAmount * 0.65);
      const advisorShareAmount =
        c.advisorShareAmount || c.agentPayout || Math.round(expectedAmount * 0.35);
      const subBrokerShareAmount =
        c.subBrokerShareAmount || c.subBrokerSplit?.netPayable || 0;

      return {
        ...c,
        currency: 'INR' as const,
        dealValue,
        commissionPercentage,
        expectedAmount,
        receivedAmount,
        ledgerStatus,
        invoiceRef: c.invoiceRef || c.gstDetails?.invoiceNumber || '',
        payoutRefNote: c.payoutRefNote || '',
        agencyShareAmount,
        advisorShareAmount,
        subBrokerShareAmount,
        gstEstimate: c.gstDetails?.gstAmount ?? Math.round(expectedAmount * 0.18),
        tdsEstimate: c.tdsDeduction || c.tdsDetails?.amount || Math.round(expectedAmount * 0.05)
      };
    });

    const totalExpected = entries.reduce((sum, e) => sum + e.expectedAmount, 0);
    const totalInvoiced = entries
      .filter((e) => e.ledgerStatus === 'Invoiced')
      .reduce((sum, e) => sum + e.expectedAmount, 0);
    const totalReceived = entries.reduce((sum, e) => sum + e.receivedAmount, 0);
    const pendingSubBrokerPayouts = entries
      .filter((e) => e.subBrokerSplit?.status !== 'Released')
      .reduce((sum, e) => sum + (e.subBrokerShareAmount || 0), 0);

    res.json({
      success: true,
      entries,
      subBrokers,
      kpis: {
        totalExpected,
        totalInvoiced,
        totalReceived,
        pendingSubBrokerPayouts
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/finance/ledger', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const safe = sanitizeInput(req.body || {});
    if (!safe.clientName || !safe.propertyTitle) {
      return res.status(400).json({
        success: false,
        error: 'Client name and property title are required.'
      });
    }

    const dealValue = clampNumber(safe.dealValue, 100000, 100000000000, 15000000);
    const commissionPercentage = clampNumber(safe.commissionPercentage, 0.1, 25, 2);
    const expectedAmount = Math.round(dealValue * (commissionPercentage / 100));
    const ledgerStatus = safe.ledgerStatus || 'Expected';
    const receivedAmount = clampNumber(
      safe.receivedAmount,
      0,
      expectedAmount * 2,
      ledgerStatus === 'Received' ? expectedAmount : 0
    );

    const advisorPct = clampNumber(safe.advisorSharePct, 0, 100, 30);
    const subBrokerPct = clampNumber(safe.subBrokerSharePct, 0, 100 - advisorPct, 0);
    const advisorShareAmount = Math.round(expectedAmount * (advisorPct / 100));
    const subBrokerShareAmount = Math.round(expectedAmount * (subBrokerPct / 100));
    const agencyShareAmount = Math.max(0, expectedAmount - advisorShareAmount - subBrokerShareAmount);

    const entry = await RealEstateCommission.create({
      tenantId,
      vertical: CP_VERTICAL,
      dealNumber: safe.dealNumber || `CP-DL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`,
      clientName: String(safe.clientName).trim(),
      propertyTitle: String(safe.propertyTitle).trim(),
      developerName: safe.developerName ? String(safe.developerName).trim() : undefined,
      dealValue,
      commissionPercentage,
      expectedAmount,
      receivedAmount,
      ledgerStatus,
      invoiceRef: safe.invoiceRef ? String(safe.invoiceRef).trim() : undefined,
      payoutRefNote: safe.payoutRefNote ? String(safe.payoutRefNote).trim() : undefined,
      grossCommission: expectedAmount,
      agentName: String(safe.agentName || 'Rohan Deshmukh').trim(),
      agentSharePercentage: advisorPct,
      agentPayout: advisorShareAmount,
      teamLeadOverride: 0,
      brokerageRetention: agencyShareAmount,
      agencyShareAmount,
      advisorShareAmount,
      subBrokerShareAmount,
      tdsDeduction: Math.round(expectedAmount * 0.05),
      currency: 'INR',
      payoutStatus:
        ledgerStatus === 'Received'
          ? 'Disbursed'
          : ledgerStatus === 'Invoiced'
          ? 'Approved'
          : 'Pending Approval',
      ...(safe.subBrokerName
        ? {
            subBrokerSplit: {
              subBrokerName: String(safe.subBrokerName).trim(),
              splitPercentage: subBrokerPct,
              grossShare: subBrokerShareAmount,
              tdsDeducted: Math.round(subBrokerShareAmount * 0.05),
              netPayable: Math.round(subBrokerShareAmount * 0.95),
              status: 'Pending'
            }
          }
        : {})
    });

    res.status(201).json({ success: true, entry });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/finance/ledger/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'commission ID')) return;

    const comm = await RealEstateCommission.findOne({ _id: req.params.id, tenantId });
    if (!comm) return res.status(404).json({ success: false, error: 'Brokerage entry not found.' });

    const safe = sanitizeInput(req.body || {});
    if (safe.dealValue !== undefined) comm.dealValue = clampNumber(safe.dealValue, 10000, 100000000000, comm.dealValue);
    if (safe.commissionPercentage !== undefined) {
      comm.commissionPercentage = clampNumber(safe.commissionPercentage, 0, 25, 2);
      comm.expectedAmount = Math.round(comm.dealValue * (comm.commissionPercentage / 100));
      comm.grossCommission = comm.expectedAmount;
    }
    if (safe.expectedAmount !== undefined) {
      comm.expectedAmount = clampNumber(safe.expectedAmount, 0, 10000000000, comm.expectedAmount || comm.grossCommission);
      comm.grossCommission = comm.expectedAmount;
    }
    if (safe.receivedAmount !== undefined) {
      comm.receivedAmount = clampNumber(safe.receivedAmount, 0, 10000000000, 0);
    }
    if (safe.ledgerStatus) {
      comm.ledgerStatus = safe.ledgerStatus;
      comm.payoutStatus =
        safe.ledgerStatus === 'Received'
          ? 'Disbursed'
          : safe.ledgerStatus === 'Invoiced'
          ? 'Approved'
          : 'Pending Approval';
      if (safe.ledgerStatus === 'Received') {
        comm.disbursedAt = new Date();
        if (!comm.receivedAmount) comm.receivedAmount = comm.expectedAmount || comm.grossCommission;
      }
    }
    if (safe.invoiceRef !== undefined) comm.invoiceRef = String(safe.invoiceRef).trim();
    if (safe.payoutRefNote !== undefined) comm.payoutRefNote = String(safe.payoutRefNote).trim();
    if (safe.agencyShareAmount !== undefined) {
      comm.agencyShareAmount = clampNumber(safe.agencyShareAmount, 0, 10000000000, 0);
      comm.brokerageRetention = comm.agencyShareAmount;
    }
    if (safe.advisorShareAmount !== undefined) {
      comm.advisorShareAmount = clampNumber(safe.advisorShareAmount, 0, 10000000000, 0);
      comm.agentPayout = comm.advisorShareAmount;
    }
    if (safe.subBrokerShareAmount !== undefined) {
      comm.subBrokerShareAmount = clampNumber(safe.subBrokerShareAmount, 0, 10000000000, 0);
    }
    if (safe.subBrokerPayoutStatus && comm.subBrokerSplit) {
      comm.subBrokerSplit.status = safe.subBrokerPayoutStatus;
    }

    await comm.save();
    res.json({ success: true, entry: comm });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/finance/ledger/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'commission ID')) return;

    const deleted = await RealEstateCommission.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) return res.status(404).json({ success: false, error: 'Brokerage entry not found.' });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get('/finance/sub-brokers', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const [subBrokers, deals, commissions] = await Promise.all([
      RealEstateSubBroker.find({ tenantId, vertical: CP_VERTICAL }).sort({ createdAt: -1 }).lean<any[]>(),
      RealEstateDeal.find({ tenantId, vertical: CP_VERTICAL, subBrokerId: { $exists: true, $ne: '' } })
        .select('subBrokerId dealNumber dealValue grossCommission subBrokerSplitPct')
        .lean<any[]>(),
      RealEstateCommission.find({ tenantId, 'subBrokerSplit.subBrokerId': { $exists: true } })
        .select('dealNumber grossCommission subBrokerSplit payoutRefNote')
        .lean<any[]>()
    ]);

    const enriched = subBrokers.map((sb) => {
      const sbId = String(sb._id);
      const sbDeals = deals.filter((d) => d.subBrokerId === sbId);
      const sbComms = commissions.filter((c) => c.subBrokerSplit?.subBrokerId === sbId);

      const attributedVolume = sbDeals.reduce((sum, d) => sum + (d.dealValue || 0), 0);
      let grossShare = sbComms.reduce((sum, c) => sum + (c.subBrokerSplit?.grossShare || 0), 0);
      if (grossShare === 0 && sbDeals.length > 0) {
        grossShare = sbDeals.reduce((sum, d) => {
          const pct = d.subBrokerSplitPct ?? sb.defaultSplitPct ?? 50;
          return sum + Math.round((d.grossCommission || 0) * (pct / 100));
        }, 0);
      }
      const tdsDeducted = Math.round(grossShare * 0.05);
      const netPayable = Math.max(0, grossShare - tdsDeducted);
      const anyPending = sbComms.some((c) => c.subBrokerSplit?.status !== 'Released');
      const payoutStatus: 'Pending' | 'Released' =
        sbComms.length > 0 && !anyPending ? 'Released' : 'Pending';
      const payoutRefNote =
        sbComms.find((c) => c.payoutRefNote)?.payoutRefNote || '';

      return {
        ...sb,
        payoutStatus,
        payoutRefNote,
        stats: {
          attributedDealsCount: sbDeals.length,
          attributedVolume,
          grossShare,
          tdsDeducted,
          netPayable
        }
      };
    });

    res.json({ success: true, subBrokers: enriched });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/finance/sub-brokers', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const clean = pickFields<any>(req.body, [
      'agencyName',
      'contactPerson',
      'phone',
      'email',
      'reraNumber',
      'panNumber',
      'gstin',
      'tdsSection',
      'defaultSplitPct',
      'kycStatus',
      'active',
      'notes'
    ]);
    if (!clean.agencyName || !clean.contactPerson || !clean.phone) {
      return res.status(400).json({
        success: false,
        error: 'Agency name, contact person, and phone are required.'
      });
    }

    const subBroker = await RealEstateSubBroker.create({
      ...clean,
      tenantId,
      vertical: CP_VERTICAL,
      subBrokerCode: `SUB-${Math.floor(1000 + Math.random() * 9000)}`,
      defaultSplitPct: clampNumber(clean.defaultSplitPct, 0, 100, 50)
    });
    res.status(201).json({ success: true, subBroker });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.patch('/finance/sub-brokers/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'sub-broker ID')) return;

    const safe = sanitizeInput(req.body || {});
    const clean = pickFields<any>(safe, [
      'agencyName',
      'contactPerson',
      'phone',
      'email',
      'reraNumber',
      'panNumber',
      'gstin',
      'tdsSection',
      'defaultSplitPct',
      'kycStatus',
      'active',
      'notes'
    ]);
    if (clean.defaultSplitPct !== undefined) {
      clean.defaultSplitPct = clampNumber(clean.defaultSplitPct, 0, 100, 50);
    }

    const subBroker = await RealEstateSubBroker.findOneAndUpdate(
      { _id: req.params.id, tenantId, vertical: CP_VERTICAL },
      { $set: clean },
      { new: true, runValidators: true }
    );
    if (!subBroker) return res.status(404).json({ success: false, error: 'Sub-broker not found.' });

    if (safe.payoutStatus === 'Pending' || safe.payoutStatus === 'Released' || safe.payoutRefNote !== undefined) {
      const updateComm: Record<string, any> = {};
      if (safe.payoutStatus) updateComm['subBrokerSplit.status'] = safe.payoutStatus;
      if (safe.payoutRefNote !== undefined) updateComm.payoutRefNote = String(safe.payoutRefNote).trim();
      await RealEstateCommission.updateMany(
        { tenantId, 'subBrokerSplit.subBrokerId': req.params.id },
        { $set: updateComm }
      );
    }

    res.json({ success: true, subBroker });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.delete('/finance/sub-brokers/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;
    if (!requireValidObjectId(req.params.id, res, 'sub-broker ID')) return;

    const deleted = await RealEstateSubBroker.findOneAndDelete({
      _id: req.params.id,
      tenantId,
      vertical: CP_VERTICAL
    });
    if (!deleted) return res.status(404).json({ success: false, error: 'Sub-broker not found.' });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
