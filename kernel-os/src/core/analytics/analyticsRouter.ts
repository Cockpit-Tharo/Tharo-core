import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import Message from '../messaging/Message';
import Customer from '../messaging/Customer';
import BroadcastCampaign from '../campaign/BroadcastCampaign';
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
            totalRecipients: { $sum: '$recipientCount' },
            totalSent: { $sum: '$sentCount' },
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
      { $match: { tenantId: tId, direction: 'outbound', createdAt: { $gte: thirtyDaysAgo } } },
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

export default router;
