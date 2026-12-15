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
import { enforceTenantScope } from '../auth/enforceTenantScope';
import { getIstDayBounds } from '../salon/salonHelpers';

const router = Router();
router.use(requireAuth);
router.use(enforceTenantScope);

function getTenantId(req: Request): string | null {
  const candidate =
    req.user!.role === 'SUPER_ADMIN'
      ? (req.query.tenantId as string) || req.user!.tenantId
      : req.user!.tenantId;
  if (!candidate || !mongoose.Types.ObjectId.isValid(candidate)) {
    return null;
  }
  return candidate;
}

// ── GET /api/analytics/dashboard :  Overview Stats for Dashboard ─────────────
router.get('/dashboard', async (req: Request, res: Response) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

  try {
    const tId = new mongoose.Types.ObjectId(tenantId);
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const { start: todayStart } = getIstDayBounds(now);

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

    const [users, customerStatsAgg, resolvedArtAgg, frtByAgentAgg] =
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
        // Compute Average Resolution Time (ART) directly in MongoDB without loading raw customers
        Customer.aggregate([
          {
            $match: {
              tenantId: tId,
              isDeleted: { $ne: true },
              assignedTo: { $ne: null },
              chatStatus: 'resolved',
              $or: [
                { resolvedAt: { $gte: since } },
                { resolvedAt: { $exists: false }, updatedAt: { $gte: since } },
              ],
            },
          },
          {
            $project: {
              assignedTo: 1,
              resMins: {
                $max: [
                  0,
                  {
                    $divide: [
                      { $subtract: [{ $ifNull: ['$resolvedAt', '$updatedAt'] }, '$createdAt'] },
                      60000,
                    ],
                  },
                ],
              },
            },
          },
          {
            $group: {
              _id: '$assignedTo',
              avgResolutionMinutes: { $avg: '$resMins' },
            },
          },
        ]),
        // Compute First Response Time (FRT) directly in MongoDB without unbounded $push arrays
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
              firstOutboundAgentAt: {
                $min: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$direction', 'outbound'] },
                        { $eq: ['$senderType', 'agent'] },
                      ],
                    },
                    '$createdAt',
                    null,
                  ],
                },
              },
              firstOutboundAgentId: {
                $first: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$direction', 'outbound'] },
                        { $eq: ['$senderType', 'agent'] },
                        { $ne: ['$senderId', null] },
                      ],
                    },
                    '$senderId',
                    '$$REMOVE',
                  ],
                },
              },
            },
          },
          {
            $match: {
              firstInboundAt: { $ne: null },
              firstOutboundAgentAt: { $ne: null },
              $expr: { $gte: ['$firstOutboundAgentAt', '$firstInboundAt'] },
            },
          },
          {
            $lookup: {
              from: 'customers',
              localField: '_id',
              foreignField: '_id',
              pipeline: [{ $project: { assignedTo: 1 } }],
              as: 'cust',
            },
          },
          {
            $project: {
              agentId: {
                $ifNull: ['$firstOutboundAgentId', { $arrayElemAt: ['$cust.assignedTo', 0] }],
              },
              frtMins: {
                $max: [
                  0,
                  {
                    $divide: [
                      { $subtract: ['$firstOutboundAgentAt', '$firstInboundAt'] },
                      60000,
                    ],
                  },
                ],
              },
            },
          },
          { $match: { agentId: { $ne: null } } },
          {
            $group: {
              _id: '$agentId',
              avgFirstResponseMinutes: { $avg: '$frtMins' },
            },
          },
        ]),
      ]);

    const customerStatsByAgent = new Map<string, any>();
    for (const row of customerStatsAgg) {
      if (row._id) customerStatsByAgent.set(String(row._id), row);
    }

    const frtByAgent = new Map<string, number>();
    for (const row of frtByAgentAgg as any[]) {
      if (row._id && Number.isFinite(row.avgFirstResponseMinutes)) {
        frtByAgent.set(String(row._id), Number(row.avgFirstResponseMinutes.toFixed(1)));
      }
    }

    const artByAgent = new Map<string, number>();
    for (const row of resolvedArtAgg as any[]) {
      if (row._id && Number.isFinite(row.avgResolutionMinutes)) {
        artByAgent.set(String(row._id), Number(row.avgResolutionMinutes.toFixed(1)));
      }
    }

    const agents = (users as any[])
      .map((u) => {
        const uid = String(u._id);
        const cStats = customerStatsByAgent.get(uid);
        const avgFirstResponseMinutes = frtByAgent.get(uid) || 0;
        const avgResolutionMinutes = artByAgent.get(uid) || 0;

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
