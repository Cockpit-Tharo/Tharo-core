import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import Message from '../messaging/Message';
import Customer from '../messaging/Customer';
import User from '../auth/User';
import BroadcastCampaign from '../campaign/BroadcastCampaign';
import ShortLink from '../campaign/ShortLink';
import Tenant from '../tenant/Tenant';
import WalletTransaction from '../wallet/WalletTransaction';
import { requireAuth } from '../auth/authMiddleware';

const router = Router();
router.use(requireAuth);

function getTenantId(req: Request): string | null {
  if (req.user!.role === 'SUPER_ADMIN') {
    return (req.query.tenantId as string) || req.user!.tenantId;
  }
  return req.user!.tenantId;
}

// ── GET /api/analytics/dashboard :  Overview Stats for Dashboard ─────────────
router.get('/dashboard', async (req: Request, res: Response) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

  try {
    const tId = new mongoose.Types.ObjectId(tenantId);
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [
      totalCustomers,
      activeChats,
      slaBreachedCount,
      todayMessagesCount,
      thirtyDayOutbound,
      thirtyDayInbound,
      campaignStats,
      walletSpendStats
    ] = await Promise.all([
      // Total active customers
      Customer.countDocuments({ tenantId: tId, isDeleted: { $ne: true } }),

      // Active open conversations
      Customer.countDocuments({ tenantId: tId, chatStatus: 'open', isDeleted: { $ne: true } }),

      // SLA Breached count
      Customer.countDocuments({ tenantId: tId, slaBreached: true, isDeleted: { $ne: true } }),

      // Today's message count
      Message.countDocuments({ tenantId: tId, createdAt: { $gte: todayStart }, isDeleted: { $ne: true } }),

      // 30-Day Outbound messages
      Message.countDocuments({ tenantId: tId, direction: 'outbound', createdAt: { $gte: thirtyDaysAgo }, isDeleted: { $ne: true } }),

      // 30-Day Inbound messages
      Message.countDocuments({ tenantId: tId, direction: 'inbound', createdAt: { $gte: thirtyDaysAgo }, isDeleted: { $ne: true } }),

      // Broadcast Campaigns summary
      BroadcastCampaign.aggregate([
        { $match: { tenantId: tId } },
        {
          $group: {
            _id: null,
            totalCampaigns: { $sum: 1 },
            totalRecipients: { $sum: '$totalRecipients' },
            totalSent: { $sum: '$sentCount' },
            totalDelivered: { $sum: '$deliveredCount' },
            totalRead: { $sum: '$readCount' },
            totalReplied: { $sum: '$repliedCount' },
            totalButtonClicks: { $sum: '$buttonClickCount' },
            totalFailed: { $sum: '$failedCount' }
          }
        }
      ]),

      // 30-Day Wallet deductions
      WalletTransaction.aggregate([
        { $match: { tenantId: tId, type: 'debit', createdAt: { $gte: thirtyDaysAgo } } },
        {
          $group: {
            _id: null,
            totalDeducted: { $sum: '$amount' },
            transactionsCount: { $sum: 1 }
          }
        }
      ])
    ]);

    // Calculate delivery and read rates
    const statusCounts = await Message.aggregate([
      { $match: { tenantId: tId, direction: 'outbound', createdAt: { $gte: thirtyDaysAgo }, isDeleted: { $ne: true } } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);

    const statusMap: Record<string, number> = {};
    statusCounts.forEach(s => { statusMap[s._id] = s.count; });

    const totalSentOutbound = thirtyDayOutbound || 1;
    const deliveredCount = (statusMap['delivered'] || 0) + (statusMap['read'] || 0);
    const readCount = statusMap['read'] || 0;

    const deliveryRate = Math.min(100, Math.round((deliveredCount / totalSentOutbound) * 100));
    const readRate = Math.min(100, Math.round((readCount / totalSentOutbound) * 100));

    return res.status(200).json({
      overview: {
        totalCustomers,
        activeChats,
        slaBreachedCount,
        todayMessagesCount
      },
      messaging30Days: {
        inbound: thirtyDayInbound,
        outbound: thirtyDayOutbound,
        deliveryRate: `${deliveryRate}%`,
        readRate: `${readRate}%`,
        statusBreakdown: statusMap
      },
      campaigns: campaignStats[0] || {
        totalCampaigns: 0,
        totalRecipients: 0,
        totalSent: 0,
        totalDelivered: 0,
        totalRead: 0,
        totalReplied: 0,
        totalButtonClicks: 0,
        totalFailed: 0
      },
      walletSpend30Days: {
        totalDeductedINR: walletSpendStats[0]?.totalDeducted || 0,
        transactionsCount: walletSpendStats[0]?.transactionsCount || 0
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/analytics/pipeline :  Pipeline Funnel Breakdown ──────────────────
router.get('/pipeline', async (req: Request, res: Response) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

  try {
    const tId = new mongoose.Types.ObjectId(tenantId);
    const stages = await Customer.aggregate([
      { $match: { tenantId: tId, isDeleted: { $ne: true } } },
      { $group: { _id: '$leadStage', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);

    return res.status(200).json({ stages });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/analytics/agents : Per-Agent Performance Scorecards (FRT & ART) ──
router.get('/agents', async (req: Request, res: Response) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });
  if (!mongoose.Types.ObjectId.isValid(tenantId)) {
    return res.status(400).json({ error: 'Invalid tenantId.' });
  }

  try {
    const tId = new mongoose.Types.ObjectId(tenantId);
    const parsedDays = parseInt(String(req.query.days || '30'), 10);
    const days = Math.max(1, Math.min(365, Number.isFinite(parsedDays) ? parsedDays : 30));
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [users, customerStatsAgg, activeAssignedCustomers, resolvedCustomers, messageStatsAgg] =
      await Promise.all([
        User.find({ tenantId: tId, isActive: { $ne: false } })
          .select('_id name displayName role isOnline')
          .lean(),
        Customer.aggregate([
          {
            $match: {
              tenantId: tId,
              isDeleted: { $ne: true },
              assignedTo: { $ne: null },
              $or: [
                { lastInteraction: { $gte: since } },
                { createdAt: { $gte: since } },
                { updatedAt: { $gte: since } },
              ],
            },
          },
          {
            $group: {
              _id: '$assignedTo',
              assignedChats: { $sum: 1 },
              openChats: {
                $sum: {
                  $cond: [{ $in: ['$chatStatus', ['open', 'awaiting_reply']] }, 1, 0],
                },
              },
              closedChats: {
                $sum: { $cond: [{ $eq: ['$chatStatus', 'resolved'] }, 1, 0] },
              },
              pendingReplyCount: {
                $sum: { $cond: [{ $eq: ['$needsReply', true] }, 1, 0] },
              },
              slaBreachCount: {
                $sum: { $cond: [{ $eq: ['$slaBreached', true] }, 1, 0] },
              },
            },
          },
        ]),
        Customer.find({
          tenantId: tId,
          isDeleted: { $ne: true },
          assignedTo: { $ne: null },
        })
          .select('_id assignedTo')
          .lean(),
        Customer.find({
          tenantId: tId,
          isDeleted: { $ne: true },
          assignedTo: { $ne: null },
          chatStatus: 'resolved',
          updatedAt: { $gte: since },
        })
          .select('_id assignedTo createdAt updatedAt')
          .lean(),
        Message.aggregate([
          {
            $match: {
              tenantId: tId,
              isDeleted: { $ne: true },
              isInternalNote: { $ne: true },
              createdAt: { $gte: since },
              customerId: { $ne: null },
            },
          },
          { $sort: { customerId: 1, createdAt: 1 } },
          {
            $group: {
              _id: '$customerId',
              firstInboundAt: {
                $min: {
                  $cond: [{ $eq: ['$direction', 'inbound'] }, '$createdAt', null],
                },
              },
              outboundAgentMsgs: {
                $push: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$direction', 'outbound'] },
                        { $eq: ['$senderType', 'agent'] },
                      ],
                    },
                    { createdAt: '$createdAt', senderId: '$senderId' },
                    '$$REMOVE',
                  ],
                },
              },
            },
          },
        ]),
      ]);

    const customerStatsByAgent = new Map<string, any>();
    for (const row of customerStatsAgg) {
      if (row._id) customerStatsByAgent.set(String(row._id), row);
    }

    const customerAssignedMap = new Map<string, string>();
    for (const cust of activeAssignedCustomers as any[]) {
      if (cust._id && cust.assignedTo) {
        customerAssignedMap.set(String(cust._id), String(cust.assignedTo));
      }
    }

    const frtByAgent = new Map<string, number[]>();
    const firstInboundByCustomer = new Map<string, number>();

    for (const msgGroup of messageStatsAgg as any[]) {
      const custId = String(msgGroup._id || '');
      if (!custId || !msgGroup.firstInboundAt) continue;
      const firstInboundMs = new Date(msgGroup.firstInboundAt).getTime();
      if (!Number.isFinite(firstInboundMs)) continue;
      firstInboundByCustomer.set(custId, firstInboundMs);

      const replies: Array<{ createdAt: Date; senderId?: any }> = Array.isArray(msgGroup.outboundAgentMsgs)
        ? msgGroup.outboundAgentMsgs
        : [];
      const firstReply = replies.find((r) => {
        const ms = new Date(r.createdAt).getTime();
        return Number.isFinite(ms) && ms >= firstInboundMs;
      });
      if (!firstReply) continue;

      const agentId = firstReply.senderId
        ? String(firstReply.senderId)
        : customerAssignedMap.get(custId);
      if (!agentId) continue;

      const frtMins = Math.max(0, (new Date(firstReply.createdAt).getTime() - firstInboundMs) / 60000);
      const bucket = frtByAgent.get(agentId) || [];
      bucket.push(frtMins);
      frtByAgent.set(agentId, bucket);
    }

    const artByAgent = new Map<string, number[]>();
    for (const cust of resolvedCustomers as any[]) {
      const agentId = cust.assignedTo ? String(cust.assignedTo) : '';
      if (!agentId) continue;
      const startMs =
        firstInboundByCustomer.get(String(cust._id)) ??
        (cust.createdAt ? new Date(cust.createdAt).getTime() : NaN);
      const endMs = cust.updatedAt ? new Date(cust.updatedAt).getTime() : NaN;
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) continue;

      const resMins = Math.max(0, (endMs - startMs) / 60000);
      const bucket = artByAgent.get(agentId) || [];
      bucket.push(resMins);
      artByAgent.set(agentId, bucket);
    }

    const agents = (users as any[])
      .map((u) => {
        const uid = String(u._id);
        const cStats = customerStatsByAgent.get(uid);
        const frtSamples = frtByAgent.get(uid) || [];
        const artSamples = artByAgent.get(uid) || [];
        const avgFirstResponseMinutes =
          frtSamples.length > 0
            ? Number((frtSamples.reduce((sum, v) => sum + v, 0) / frtSamples.length).toFixed(1))
            : 0;
        const avgResolutionMinutes =
          artSamples.length > 0
            ? Number((artSamples.reduce((sum, v) => sum + v, 0) / artSamples.length).toFixed(1))
            : 0;

        return {
          agentId: uid,
          name: u.displayName || u.name,
          role: u.role,
          isOnline: Boolean(u.isOnline),
          assignedChats: cStats?.assignedChats || 0,
          openChats: cStats?.openChats || 0,
          closedChats: cStats?.closedChats || 0,
          pendingReplyCount: cStats?.pendingReplyCount || 0,
          slaBreachCount: cStats?.slaBreachCount || 0,
          avgFirstResponseMinutes,
          avgResolutionMinutes,
        };
      })
      .sort((a, b) => b.assignedChats - a.assignedChats || a.name.localeCompare(b.name));

    return res.status(200).json({
      days,
      agents,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/analytics/whatsapp-roi : Closed-Loop Revenue, Spend & Savings ──
router.get('/whatsapp-roi', async (req: Request, res: Response) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

  try {
    const tId = new mongoose.Types.ObjectId(tenantId);
    const [tenantDoc, campaignAgg, linkAgg] = await Promise.all([
      Tenant.findById(tId).select('metaBilling metaBillingStats').lean(),
      BroadcastCampaign.aggregate([
        { $match: { tenantId: tId } },
        {
          $group: {
            _id: null,
            totalCampaigns: { $sum: 1 },
            totalSent: { $sum: { $ifNull: ['$stats.sent', 0] } },
            totalDelivered: { $sum: { $ifNull: ['$stats.delivered', 0] } },
            totalRead: { $sum: { $ifNull: ['$stats.read', 0] } },
            totalReplied: { $sum: { $ifNull: ['$stats.replied', 0] } },
            totalFailed: { $sum: { $ifNull: ['$stats.failed', 0] } },
          },
        },
      ]),
      ShortLink.aggregate([
        { $match: { tenantId: tId } },
        { $group: { _id: null, totalClicks: { $sum: { $ifNull: ['$clickCount', 0] } } } },
      ]),
    ]);

    const mb = (tenantDoc as any)?.metaBilling || {};
    const stats = (tenantDoc as any)?.metaBillingStats || {};
    const attributedRevenueInr = Number(Number(stats.attributedRevenueInr || 0).toFixed(2));
    const estimatedMetaSpendInr = Number(
      Number(mb.syncedSpendAmount ?? mb.estimatedSpendInr ?? 0).toFixed(2)
    );
    const savedInr = Number(Number(stats.savedInr || 0).toFixed(2));
    const roiMultiple =
      estimatedMetaSpendInr > 0
        ? Number((attributedRevenueInr / estimatedMetaSpendInr).toFixed(2))
        : attributedRevenueInr > 0
        ? attributedRevenueInr
        : 0;

    return res.status(200).json({
      attributedRevenueInr,
      paymentsCollectedCount: Number(stats.paymentsCollectedCount || 0),
      bookingsConvertedCount: Number(stats.bookingsConvertedCount || 0),
      estimatedMetaSpendInr,
      savedInr,
      freeServiceConversations: Number(stats.freeServiceConversations || 0),
      ctwaFreeConversations: Number(stats.ctwaFreeConversations || 0),
      roiMultiple,
      campaignTotals: campaignAgg[0] || {
        totalCampaigns: 0,
        totalSent: 0,
        totalDelivered: 0,
        totalRead: 0,
        totalReplied: 0,
        totalFailed: 0,
      },
      shortLinkClicks: Number(linkAgg[0]?.totalClicks || 0),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
