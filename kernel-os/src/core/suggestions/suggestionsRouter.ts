import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { requireAuth } from '../auth/authMiddleware';
import { enforceTenantScope, resolveScopedTenantId } from '../auth/enforceTenantScope';
import Tenant, { isCoexConnectionMode } from '../tenant/Tenant';
import User from '../auth/User';
import Membership from '../auth/Membership';
import Invite from '../auth/Invite';
import Customer from '../messaging/Customer';
import MetaTemplate from '../templates/MetaTemplate';
import BroadcastCampaign from '../campaign/BroadcastCampaign';
import Workflow from '../automation/Workflow';
import WorkflowRun from '../automation/WorkflowRun';
import { validateWorkflowGraph } from '../automation/workflowValidator';
import {
  applyCustomerPrivacyMask,
  buildVisibilityFilterForUser,
  resolvePodUserIds,
} from '../messaging/leadRoutingService';
import { buildSalonFilter, normalizeSalonBranchId } from '../salon/salonHelpers';
import SalonAppointment from '../../models/salon/SalonAppointment';
import SalonWaitlist from '../../models/salon/SalonWaitlist';
import SalonProduct from '../../models/salon/SalonProduct';
import SalonPurchaseOrder from '../../models/salon/SalonPurchaseOrder';
import SalonInvoice from '../../models/salon/SalonInvoice';
import SalonPayroll from '../../models/salon/SalonPayroll';
import { SalonFormSubmission } from '../../models/salon/SalonDigitalForm';
import SalonPackageTemplate from '../../models/salon/SalonPackage';
import SalonService from '../../models/salon/SalonService';
import SalonStaff from '../../models/salon/SalonStaff';
import DentalAppointment from '../../models/dental/DentalAppointment';
import DentalLabOrder from '../../models/dental/DentalLabOrder';
import DentalInvoice from '../../models/dental/DentalInvoice';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import RealEstateSiteVisit from '../../models/real_estate/RealEstateSiteVisit';
import RealEstateMilestone from '../../models/real_estate/RealEstateMilestone';
import RealEstateBuyerRequirement from '../../models/real_estate/RealEstateBuyerRequirement';

import {
  getCachedSuggestionsTelemetry,
  setCachedSuggestionsTelemetry,
} from './suggestionsCache';

const router = Router();
router.use(requireAuth);
router.use(enforceTenantScope);

function getIstTodayBounds(): { start: Date; end: Date } {
  const istOffsetMs = 330 * 60 * 1000;
  const nowIst = new Date(Date.now() + istOffsetMs);
  const startUtcMs =
    Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate(), 0, 0, 0, 0) -
    istOffsetMs;
  const endUtcMs = startUtcMs + 24 * 60 * 60 * 1000 - 1;
  return { start: new Date(startUtcMs), end: new Date(endUtcMs) };
}

function buildCoexActivitySummary(channels: any[]) {
  const nowMs = Date.now();
  const list = Array.isArray(channels) ? channels : [];
  let needsReauthCount = 0;
  let billingIssueCount = 0;
  let redQualityCount = 0;
  let coexWarning11dCount = 0;
  let coexCritical14dCount = 0;
  let pendingHistorySyncCount = 0;

  const flaggedChannels: Array<{
    channelId: string;
    label: string;
    displayPhoneNumber: string;
    issue: 'billing_131042' | 'needs_reauth' | 'red_quality' | 'coex_14d' | 'coex_11d' | 'history_sync';
    daysInactive?: number;
    historySyncStatus?: string;
  }> = [];

  for (const ch of list) {
    const chId = String(ch.channelId || '');
    const label = String(ch.label || ch.displayPhoneNumber || 'WhatsApp Line');
    const displayPhone = String(ch.displayPhoneNumber || '');
    const isCoex = isCoexConnectionMode(ch.connectionMode);

    if (ch.status === 'PAYMENT_ISSUE' || String(ch.circuitBreakerReason || '').includes('131042')) {
      billingIssueCount += 1;
      flaggedChannels.push({ channelId: chId, label, displayPhoneNumber: displayPhone, issue: 'billing_131042' });
    }
    if (ch.healthStatus === 'needs_reauth') {
      needsReauthCount += 1;
      flaggedChannels.push({ channelId: chId, label, displayPhoneNumber: displayPhone, issue: 'needs_reauth' });
    }
    if (ch.qualityRating === 'RED') {
      redQualityCount += 1;
      flaggedChannels.push({ channelId: chId, label, displayPhoneNumber: displayPhone, issue: 'red_quality' });
    }
    if (isCoex && ch.healthStatus !== 'disconnected') {
      const ref = ch.lastAppActivityAt || ch.connectedAt;
      if (ref) {
        const daysInactive = Math.floor((nowMs - new Date(ref).getTime()) / (24 * 60 * 60 * 1000));
        if (daysInactive >= 14) {
          coexCritical14dCount += 1;
          flaggedChannels.push({
            channelId: chId,
            label,
            displayPhoneNumber: displayPhone,
            issue: 'coex_14d',
            daysInactive,
          });
        } else if (daysInactive >= 11) {
          coexWarning11dCount += 1;
          flaggedChannels.push({
            channelId: chId,
            label,
            displayPhoneNumber: displayPhone,
            issue: 'coex_11d',
            daysInactive,
          });
        }
      }
      const connectedAtMs = ch.connectedAt ? new Date(ch.connectedAt).getTime() : 0;
      const within24h = connectedAtMs > 0 && nowMs - connectedAtMs <= 24 * 60 * 60 * 1000;
      if (
        within24h &&
        (ch.historySyncStatus === 'pending' ||
          ch.historySyncStatus === 'in_progress' ||
          ch.historySyncStatus === 'failed' ||
          ch.historySyncStatus === 'not_requested')
      ) {
        pendingHistorySyncCount += 1;
        flaggedChannels.push({
          channelId: chId,
          label,
          displayPhoneNumber: displayPhone,
          issue: 'history_sync',
          historySyncStatus: ch.historySyncStatus,
        });
      }
    }
  }

  return {
    totalChannels: list.length,
    coexChannelsCount: list.filter((c) => isCoexConnectionMode(c.connectionMode)).length,
    needsReauthCount,
    billingIssueCount,
    redQualityCount,
    coexWarning11dCount,
    coexCritical14dCount,
    pendingHistorySyncCount,
    flaggedChannels: flaggedChannels.slice(0, 6),
  };
}

/**
 * GET /api/suggestions/telemetry
 * Aggregates role-scoped customer SLA, Meta CoEx & billing health, team invite onboarding,
 * workflow health, templates, campaigns, and live vertical operational counts in a single call.
 */
router.get('/telemetry', async (req: Request, res: Response) => {
  try {
    const tenantIdStr = resolveScopedTenantId(req);
    if (!tenantIdStr || !mongoose.Types.ObjectId.isValid(tenantIdStr)) {
      return res.status(400).json({ error: 'Valid workspace tenantId is required.' });
    }

    const tenantObjId = new mongoose.Types.ObjectId(tenantIdStr);
    const tenant: any = await Tenant.findById(tenantObjId)
      .select(
        'name slug vertical billingStatus subscriptionStatus settings.multiNumberEnabled settings.leadAssignmentEnabled settings.allowMemberSelfConnectWhatsapp settings.chatVisibilityMode channels entitlements walletBalance'
      )
      .lean();
    if (!tenant) {
      return res.status(404).json({ error: 'Workspace not found.' });
    }

    const activeVertical = String(req.query.vertical || tenant.vertical || 'general').trim() || 'general';
    const rawBranch = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : 'main';
    const branchId = rawBranch === 'all' ? 'all' : normalizeSalonBranchId(rawBranch);
    const force = req.query.force === '1' || req.query.force === 'true';

    const cacheKey = `${tenantIdStr}:${req.user?.userId || 'anon'}:${activeVertical}:${branchId}`;
    const now = Date.now();
    if (!force) {
      const cachedPayload = getCachedSuggestionsTelemetry(cacheKey, now);
      if (cachedPayload) {
        return res.status(200).json(cachedPayload);
      }
    }

    const [dbUser, membership] = await Promise.all([
      req.user?.userId
        ? User.findById(req.user.userId)
            .select('_id name role assignedChannelId chatVisibilityOverride assignedQueues managerId maskPhoneNumbers maskPiiFields')
            .lean()
        : Promise.resolve(null),
      req.user?.userId
        ? Membership.findOne({ userId: req.user.userId, tenantId: tenantObjId, status: 'active' })
            .select('role assignedChannelIds')
            .lean()
        : Promise.resolve(null),
    ]);

    const effectiveRole = req.user?.role || (dbUser as any)?.role || 'AGENT';
    const isAdminCaller = effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'TENANT_ADMIN';
    const isViewerCaller = String(effectiveRole).toUpperCase() === 'VIEWER';
    const maskUser = {
      role: effectiveRole as any,
      maskPhoneNumbers: dbUser ? Boolean((dbUser as any).maskPhoneNumbers) : !isAdminCaller,
      maskPiiFields: Boolean((dbUser as any)?.maskPiiFields),
    };

    const enrichedUser = dbUser
      ? {
          ...dbUser,
          role: effectiveRole as any,
          membershipRole: (membership as any)?.role || null,
          assignedChannelIds: Array.isArray((membership as any)?.assignedChannelIds)
            ? (membership as any).assignedChannelIds
            : [],
        }
      : null;

    const podUserIds = await resolvePodUserIds(enrichedUser as any, tenantIdStr);
    const visFilter = buildVisibilityFilterForUser({
      user: enrichedUser,
      tenant,
      podUserIds,
    });

    // Scoped Customer query matching /api/customers/summary
    const isDemoMultiVertical = tenant.slug === 'tharo-demo';
    const customerMatch: Record<string, any> = {
      tenantId: tenantObjId,
      isDeleted: { $ne: true },
    };
    const verticalOr = (() => {
      if (['dental', 'salon', 'developer_os', 'broker_os', 'real_estate', 'wedding_os'].includes(activeVertical)) {
        if (!isDemoMultiVertical && activeVertical === String(tenant.vertical || '')) {
          return {
            $or: [
              { 'customFields.vertical': activeVertical },
              { 'customFields.vertical': { $exists: false } },
              { 'customFields.vertical': null },
            ],
          };
        }
        if (activeVertical === 'dental') {
          return { $or: [{ 'customFields.vertical': 'dental' }, { 'customFields.vertical': { $exists: false } }] };
        }
        return { 'customFields.vertical': activeVertical };
      }
      return null;
    })();
    if (verticalOr && (verticalOr as any).$or) {
      customerMatch.$and = [...(customerMatch.$and || []), verticalOr];
    } else if (verticalOr) {
      Object.assign(customerMatch, verticalOr);
    }
    if (effectiveRole === 'AGENT' && Array.isArray((dbUser as any)?.assignedQueues) && (dbUser as any).assignedQueues.length > 0) {
      customerMatch.chatQueue = { $in: (dbUser as any).assignedQueues };
    }
    if (Object.keys(visFilter).length > 0) {
      customerMatch.$and = [...(customerMatch.$and || []), visFilter];
    }

    const wfQuery: Record<string, any> = { tenantId: tenantObjId };
    if (!isDemoMultiVertical && activeVertical === String(tenant.vertical || '')) {
      wfQuery.$or = [{ vertical: activeVertical }, { vertical: { $exists: false } }, { vertical: null }];
    } else if (activeVertical === 'dental') {
      wfQuery.$or = [{ vertical: 'dental' }, { vertical: { $exists: false } }];
    } else if (activeVertical) {
      wfQuery.vertical = activeVertical;
    }

    const since24h = new Date(now - 24 * 60 * 60 * 1000);
    const { start: istTodayStart, end: istTodayEnd } = getIstTodayBounds();

    // Channels visible to current caller (admin sees all; rep sees their own or tenant channels summary)
    const allChannels = Array.isArray(tenant.channels) ? tenant.channels : [];
    const myAssignedChannel =
      !isAdminCaller && req.user?.userId
        ? allChannels.find((c: any) => c.assignedAgentId && String(c.assignedAgentId) === String(req.user!.userId)) || null
        : null;
    const scopedChannels = isAdminCaller ? allChannels : myAssignedChannel ? [myAssignedChannel] : [];
    const channelSummary = buildCoexActivitySummary(scopedChannels);
    const canSelfConnectOwnLine =
      !isAdminCaller &&
      effectiveRole !== 'VIEWER' &&
      tenant.settings?.allowMemberSelfConnectWhatsapp !== false &&
      !myAssignedChannel;

    // Parallel core telemetry queries
    const [
      customerFacetArr,
      awaitingCustomers,
      workflows,
      templates,
      campaigns,
      pendingInvitesCount,
      membersWithoutLineCount,
    ] = await Promise.all([
      Customer.aggregate([
        { $match: customerMatch },
        {
          $facet: {
            total: [{ $count: 'count' }],
            optedOut: [{ $match: { optOut: true } }, { $count: 'count' }],
            tagged: [{ $match: { optOut: { $ne: true }, 'tags.0': { $exists: true } } }, { $count: 'count' }],
            unlabeled: [
              {
                $match: {
                  optOut: { $ne: true },
                  $or: [{ tags: { $exists: false } }, { tags: { $size: 0 } }],
                },
              },
              { $count: 'count' },
            ],
            awaiting: [
              {
                $match: {
                  optOut: { $ne: true },
                  $or: [{ slaBreached: true }, { chatStatus: 'awaiting_reply' }],
                },
              },
              { $count: 'count' },
            ],
            slaBreached: [
              { $match: { optOut: { $ne: true }, slaBreached: true } },
              { $count: 'count' },
            ],
          },
        },
      ]),
      Customer.find({
        ...customerMatch,
        optOut: { $ne: true },
        $or: [{ slaBreached: true }, { chatStatus: 'awaiting_reply' }],
      })
        .sort({ slaBreached: -1, lastMessageReceivedAt: 1, updatedAt: -1 })
        .limit(5)
        .select('_id name whatsappName phone chatStatus slaBreached lastMessageReceivedAt ctwaFreeEntryPointExpiresAt assignedChannelId channelLabel')
        .lean(),
      Workflow.find(wfQuery).sort({ updatedAt: -1 }).lean(),
      MetaTemplate.find({ tenantId: tenantObjId }).select('name status category wabaId').lean(),
      BroadcastCampaign.find({ tenantId: tenantObjId })
        .sort({ createdAt: -1 })
        .limit(40)
        .select('_id name status pauseReason scheduledAt')
        .lean(),
      isAdminCaller ? Invite.countDocuments({ tenantId: tenantObjId, status: 'pending' }) : Promise.resolve(0),
      isAdminCaller && tenant.settings?.allowMemberSelfConnectWhatsapp !== false
        ? Membership.countDocuments({
            tenantId: tenantObjId,
            status: 'active',
            role: { $in: ['sales_rep', 'event_host'] },
            $or: [{ assignedChannelIds: { $exists: false } }, { assignedChannelIds: { $size: 0 } }],
          })
        : Promise.resolve(0),
    ]);

    const facet = customerFacetArr?.[0] || {};
    const getCount = (k: string) => Number(facet?.[k]?.[0]?.count || 0);
    const customersSummary = {
      total: getCount('total'),
      optedOut: getCount('optedOut'),
      tagged: getCount('tagged'),
      unlabeled: getCount('unlabeled'),
      awaiting: getCount('awaiting'),
      slaBreached: getCount('slaBreached'),
    };

    const workflowIds = workflows.map((wf: any) => wf._id);
    const [recentFailures, activeRuns] =
      workflowIds.length === 0
        ? [[], []]
        : await Promise.all([
            WorkflowRun.find({
              tenantId: tenantObjId,
              workflowId: { $in: workflowIds },
              status: 'failed',
              $or: [{ completedAt: { $gte: since24h } }, { createdAt: { $gte: since24h } }],
            })
              .sort({ createdAt: -1 })
              .limit(50)
              .lean(),
            WorkflowRun.find({
              tenantId: tenantObjId,
              workflowId: { $in: workflowIds },
              status: { $in: ['running', 'waiting_reply', 'scheduled_delay'] },
            })
              .sort({ updatedAt: 1 })
              .limit(100)
              .lean(),
          ]);

    const failureMap = new Map<string, any[]>();
    for (const run of recentFailures) {
      const wfKey = String(run.workflowId);
      const list = failureMap.get(wfKey) || [];
      list.push(run);
      failureMap.set(wfKey, list);
    }

    const activeMap = new Map<string, { total: number; stuck24h: number }>();
    for (const run of activeRuns) {
      const wfKey = String(run.workflowId);
      const curr = activeMap.get(wfKey) || { total: 0, stuck24h: 0 };
      curr.total += 1;
      const updatedTime = run.updatedAt ? new Date(run.updatedAt).getTime() : 0;
      if (updatedTime > 0 && updatedTime < since24h.getTime()) {
        curr.stuck24h += 1;
      }
      activeMap.set(wfKey, curr);
    }

    const workflowHealth = workflows.map((wf: any) => {
      const wfId = String(wf._id);
      const validation = validateWorkflowGraph(wf.nodes || [], wf.edges || []);
      const wfFailures = failureMap.get(wfId) || [];
      const latestFailure = wfFailures[0];
      const latestFailedStep = (latestFailure?.steps || [])
        .slice()
        .reverse()
        .find((s: { status?: string }) => s.status === 'failed');
      const activeStats = activeMap.get(wfId) || { total: 0, stuck24h: 0 };

      return {
        _id: wfId,
        name: wf.name,
        enabled: Boolean(wf.enabled),
        triggerType: wf.triggerType,
        failedLast24h: wfFailures.length,
        lastFailedRunId: latestFailure ? String(latestFailure._id) : null,
        lastFailedAt: latestFailure?.completedAt || latestFailure?.createdAt || null,
        lastFailedNodeId: latestFailedStep?.nodeId || null,
        lastFailedNodeLabel: latestFailedStep?.nodeLabel || null,
        lastFailedMessage: latestFailedStep?.errorMessage || latestFailure?.errorMessage || null,
        activeWaitingRuns: activeStats.total,
        stuckWaitingRuns: activeStats.stuck24h,
        validatorErrorCount: validation.errors.length,
        validatorFirstErrorNodeId: validation.errors[0]?.nodeId || null,
        validatorFirstErrorMessage: validation.errors[0]?.message || null,
      };
    });

    const workflowSummary = {
      totalWorkflows: workflowHealth.length,
      activeWorkflows: workflowHealth.filter((w) => w.enabled).length,
      pausedWorkflows: workflowHealth.filter((w) => !w.enabled).length,
      failedLast24hTotal: workflowHealth.reduce((acc, w) => acc + w.failedLast24h, 0),
      activeWaitingTotal: workflowHealth.reduce((acc, w) => acc + w.activeWaitingRuns, 0),
      stuckWaitingTotal: workflowHealth.reduce((acc, w) => acc + w.stuckWaitingRuns, 0),
      validatorErrorWorkflows: workflowHealth.filter((w) => w.validatorErrorCount > 0).length,
    };

    // Vertical Operational Metrics (Extra deep for Salon OS; clean support for Dental / Real Estate)
    let verticalMetrics: Record<string, any> = { vertical: activeVertical };

    if (activeVertical === 'salon') {
      const salonBase = await buildSalonFilter(tenantIdStr, { branchId });
      const overdueCutoff = new Date(now - 15 * 60 * 1000);

      const [
        todayUnconfirmedAppointments,
        todayInChairCount,
        overdueAppointmentsCount,
        completedUnbilledCount,
        waitingWaitlistCount,
        lowStockProducts,
        outOfStockCount,
        openPurchaseOrdersCount,
        pendingInvoicesCount,
        draftPayrollsCount,
        flaggedOrPendingFormsCount,
        servicesCount,
        staffCount,
        activePackagesCount,
      ] = await Promise.all([
        SalonAppointment.countDocuments({
          ...salonBase,
          scheduledTime: { $gte: istTodayStart, $lte: istTodayEnd },
          status: { $in: ['pending', 'booked'] },
        }),
        SalonAppointment.countDocuments({
          ...salonBase,
          scheduledTime: { $gte: istTodayStart, $lte: istTodayEnd },
          status: { $in: ['checked_in', 'in_chair'] },
        }),
        SalonAppointment.countDocuments({
          ...salonBase,
          scheduledTime: { $gte: istTodayStart, $lte: overdueCutoff },
          status: { $in: ['pending', 'booked', 'confirmed'] },
        }),
        SalonAppointment.countDocuments({
          ...salonBase,
          scheduledTime: { $gte: istTodayStart, $lte: istTodayEnd },
          status: 'completed',
          crmRecordedByInvoice: { $ne: true },
        }),
        SalonWaitlist.countDocuments({
          ...salonBase,
          status: 'Waiting',
        }),
        SalonProduct.find({
          ...salonBase,
          $expr: { $lte: ['$stockLevel', '$lowStockThreshold'] },
        })
          .sort({ stockLevel: 1 })
          .limit(3)
          .select('name stockLevel lowStockThreshold sku')
          .lean(),
        SalonProduct.countDocuments({
          ...salonBase,
          stockLevel: { $lte: 0 },
        }),
        SalonPurchaseOrder.countDocuments({
          ...salonBase,
          status: { $in: ['draft', 'ordered', 'partially_received'] },
        }),
        SalonInvoice.countDocuments({
          ...salonBase,
          status: 'pending',
        }),
        SalonPayroll.countDocuments({
          ...salonBase,
          status: 'draft',
        }),
        SalonFormSubmission.countDocuments({
          ...salonBase,
          status: { $in: ['pending', 'flagged'] },
        }),
        SalonService.countDocuments({
          ...salonBase,
          isActive: { $ne: false },
        }),
        SalonStaff.countDocuments({
          ...salonBase,
          isActive: { $ne: false },
        }),
        SalonPackageTemplate.countDocuments({
          ...salonBase,
          isActive: true,
        }),
      ]);

      const lowStockTotalCount = await SalonProduct.countDocuments({
        ...salonBase,
        $expr: { $lte: ['$stockLevel', '$lowStockThreshold'] },
      });

      verticalMetrics = {
        vertical: 'salon',
        todayUnconfirmedAppointments,
        todayInChairCount,
        overdueAppointmentsCount,
        completedUnbilledCount,
        waitingWaitlistCount,
        lowStockCount: lowStockTotalCount,
        lowStockTopNames: lowStockProducts.map((p: any) => p.name).filter(Boolean),
        outOfStockCount,
        openPurchaseOrdersCount: isViewerCaller ? null : openPurchaseOrdersCount,
        pendingInvoicesCount: isViewerCaller ? null : pendingInvoicesCount,
        draftPayrollsCount: isViewerCaller ? null : draftPayrollsCount,
        flaggedOrPendingFormsCount,
        servicesCount,
        staffCount,
        activePackagesCount,
      };
    } else if (activeVertical === 'dental') {
      const [todayUnconfirmedAppointments, pendingLabOrdersCount, pendingInvoicesCount] = await Promise.all([
        DentalAppointment.countDocuments({
          tenantId: tenantIdStr,
          scheduledTime: { $gte: istTodayStart, $lte: istTodayEnd },
          status: { $in: ['requested', 'pending', 'booked'] },
        }),
        DentalLabOrder.countDocuments({
          tenantId: tenantIdStr,
          status: { $in: ['sent_to_lab', 'in_fabrication'] },
        }),
        DentalInvoice.countDocuments({
          tenantId: tenantIdStr,
          'patientPayment.status': { $in: ['pending', 'partial'] },
        }).catch(() => 0),
      ]);
      verticalMetrics = {
        vertical: 'dental',
        todayUnconfirmedAppointments,
        pendingLabOrdersCount,
        pendingInvoicesCount: isViewerCaller ? null : pendingInvoicesCount,
      };
    } else if (activeVertical === 'broker_os' || activeVertical === 'real_estate') {
      const [overdueOrTodaySiteVisits, submittedLeadsCount, openRequirementsCount] = await Promise.all([
        RealEstateSiteVisit.countDocuments({
          tenantId: tenantIdStr,
          scheduledAt: { $lte: istTodayEnd },
          status: { $in: ['Scheduled', 'Booked', 'Confirmed'] },
        }),
        RealEstateLead.countDocuments({
          tenantId: tenantIdStr,
          'developerRegistrations.status': 'Submitted',
        }),
        RealEstateBuyerRequirement.countDocuments({
          tenantId: tenantIdStr,
          status: 'Active',
        }),
      ]);
      verticalMetrics = {
        vertical: activeVertical,
        overdueOrTodaySiteVisits,
        submittedLeadsCount,
        openRequirementsCount,
      };
    } else if (activeVertical === 'developer_os') {
      const [delayedMilestonesCount, overdueOrTodaySiteVisits, submittedLeadsCount] = await Promise.all([
        RealEstateMilestone.countDocuments({
          tenantId: tenantIdStr,
          status: 'Delayed',
        }),
        RealEstateSiteVisit.countDocuments({
          tenantId: tenantIdStr,
          scheduledAt: { $lte: istTodayEnd },
          status: { $in: ['Scheduled', 'Booked', 'Confirmed'] },
        }),
        RealEstateLead.countDocuments({
          tenantId: tenantIdStr,
          'developerRegistrations.status': 'Submitted',
        }),
      ]);
      verticalMetrics = {
        vertical: 'developer_os',
        delayedMilestonesCount,
        overdueOrTodaySiteVisits,
        submittedLeadsCount,
      };
    } else if (activeVertical === 'wedding_os') {
      verticalMetrics = {
        vertical: 'wedding_os',
        source: 'wedding_planner_api',
      };
    }

    const payload = {
      generatedAt: new Date(now).toISOString(),
      workspace: {
        id: tenantIdStr,
        name: tenant.name,
        slug: tenant.slug,
        vertical: activeVertical,
        billingStatus: tenant.billingStatus || 'active',
        subscriptionStatus: tenant.subscriptionStatus || tenant.billingStatus || 'active',
        allowMemberSelfConnectWhatsapp: tenant.settings?.allowMemberSelfConnectWhatsapp !== false,
        canSelfConnectOwnLine,
        isAdminCaller,
        role: effectiveRole,
        walletBalance: isViewerCaller ? null : Number(tenant.walletBalance || 0),
      },
      channels: channelSummary,
      team: {
        pendingInvitesCount,
        membersWithoutLineCount,
      },
      customers: (awaitingCustomers || []).map((c: any) => applyCustomerPrivacyMask(c, maskUser)),
      customersSummary,
      workflowHealth,
      workflowSummary,
      templates,
      campaigns,
      verticalMetrics,
    };

    setCachedSuggestionsTelemetry(cacheKey, payload, now);

    return res.status(200).json(payload);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to load suggestions telemetry.' });
  }
});

export default router;
