import { z } from 'zod';
import RealEstateLead from '../../../../models/real_estate/RealEstateLead';
import RealEstateSiteVisit from '../../../../models/real_estate/RealEstateSiteVisit';
import RealEstateDeal from '../../../../models/real_estate/RealEstateDeal';
import RealEstateCpTag from '../../../../models/real_estate/RealEstateCpTag';
import RealEstateCommission from '../../../../models/real_estate/RealEstateCommission';
import RealEstateActivityTask from '../../../../models/real_estate/RealEstateActivityTask';
import RealEstateLease from '../../../../models/real_estate/RealEstateLease';
import { BrokerToolDefinition } from '../types';
import { formatINR, formatIndianDate } from '../formatters';

export const cockpitTools: BrokerToolDefinition[] = [
  {
    name: 'cockpit.get_briefing',
    domain: 'COCKPIT_TRIAGE',
    title: 'Daily Brokerage Briefing',
    description: 'Fetches today’s grounded KPIs: active leads, SLA breaches, site visits today, active deals, expiring CP tags, overdue tasks, and expected brokerage.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'dashboard',
    handbookHint: '{} (no required args)',
    inputSchema: z.object({}),
    execute: async (_args, ctx) => {
      const now = new Date();
      const startOfDay = new Date(now);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(now);
      endOfDay.setHours(23, 59, 59, 999);
      const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

      const [
        activeLeadsCount,
        hotLeadsCount,
        slaBreachedCount,
        todayVisitsCount,
        activeDealsAgg,
        expiringTagsCount,
        overdueTasksCount,
        commissionsAgg
      ] = await Promise.all([
        RealEstateLead.countDocuments({ tenantId: ctx.tenantId, stage: { $ne: 'Lost' } }),
        RealEstateLead.countDocuments({ tenantId: ctx.tenantId, rating: 'Hot', stage: { $ne: 'Lost' } }),
        RealEstateLead.countDocuments({ tenantId: ctx.tenantId, slaStatus: 'breached', stage: { $ne: 'Lost' } }),
        RealEstateSiteVisit.countDocuments({
          tenantId: ctx.tenantId,
          scheduledAt: { $gte: startOfDay, $lte: endOfDay },
          status: { $nin: ['Cancelled', 'cancelled'] }
        }),
        RealEstateDeal.aggregate([
          { $match: { tenantId: ctx.tenantId, stage: { $nin: ['Closed Lost', 'Cancelled'] } } },
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              totalDealValue: { $sum: { $ifNull: ['$dealValue', 0] } },
            },
          },
        ]),
        RealEstateCpTag.countDocuments({
          tenantId: ctx.tenantId,
          status: { $in: ['Active', 'Expiring Soon'] },
          expiresAt: { $gte: now, $lte: sevenDaysAhead }
        }),
        RealEstateActivityTask.countDocuments({
          tenantId: ctx.tenantId,
          status: { $nin: ['Completed', 'Cancelled', 'DONE'] },
          dueAt: { $lt: now }
        }),
        RealEstateCommission.aggregate([
          {
            $match: {
              tenantId: ctx.tenantId,
              status: { $nin: ['Paid', 'Cancelled'] },
            },
          },
          {
            $group: {
              _id: null,
              expectedBrokerage: {
                $sum: { $ifNull: ['$grossBrokerage', { $ifNull: ['$amount', 0] }] },
              },
            },
          },
        ])
      ]);

      const activeDealsCount = Number(activeDealsAgg?.[0]?.count || 0);
      const totalDealValue = Number(activeDealsAgg?.[0]?.totalDealValue || 0);
      const expectedBrokerage = Number(commissionsAgg?.[0]?.expectedBrokerage || 0);

      return {
        success: true,
        summary: `Here is your live brokerage briefing (${ctx.userRole} view): ${activeLeadsCount} active leads (${hotLeadsCount} hot), ${todayVisitsCount} site visits today, ${activeDealsCount} active deals (${formatINR(totalDealValue)}), and ${overdueTasksCount} overdue tasks.`,
        deepLinkTab: 'dashboard',
        data: {
          activeLeadsCount,
          hotLeadsCount,
          slaBreachedCount,
          todayVisitsCount,
          activeDealsCount,
          totalDealValue,
          expiringTagsCount,
          overdueTasksCount,
          expectedBrokerage
        },
        cards: [
          {
            title: 'Live Brokerage Snapshot',
            subtitle: `Verified from workspace database (${formatIndianDate(now)})`,
            badge: ctx.userRole.toUpperCase(),
            deepLinkTab: 'dashboard',
            metrics: [
              { label: 'Active Leads', value: `${activeLeadsCount} (${hotLeadsCount} Hot)` },
              { label: 'SLA Breaches', value: String(slaBreachedCount) },
              { label: 'Visits Today', value: String(todayVisitsCount) },
              { label: 'Active Deals', value: `${activeDealsCount} (${formatINR(totalDealValue)})` },
              { label: 'Expiring CP Tags (7d)', value: String(expiringTagsCount) },
              { label: 'Pending Brokerage', value: formatINR(expectedBrokerage) }
            ]
          }
        ],
        suggestedPrompts: [
          'Show AI triage alerts',
          'List hot leads with SLA breach',
          'Show today’s site visits'
        ]
      };
    }
  },
  {
    name: 'cockpit.get_triage',
    domain: 'COCKPIT_TRIAGE',
    title: 'Prioritized AI Triage Queue',
    description: 'Returns evidence-backed operational exceptions: SLA breached leads, expiring CP tags, conflicting tags, overdue tasks, pending invoices, and expiring leases.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'dashboard',
    handbookHint: '{ limit?: number }',
    inputSchema: z.object({
      limit: z.number().int().min(1).max(20).optional()
    }),
    execute: async (args, ctx) => {
      const now = new Date();
      const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      const thirtyDaysAhead = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      const maxItems = args.limit || 8;

      const [slaLeads, expiringTags, conflictTags, overdueTasks, expiringLeases] = await Promise.all([
        RealEstateLead.find({ tenantId: ctx.tenantId, slaStatus: 'breached', stage: { $ne: 'Lost' } })
          .sort({ updatedAt: -1 })
          .limit(3)
          .lean(),
        RealEstateCpTag.find({
          tenantId: ctx.tenantId,
          status: { $in: ['Active', 'Expiring Soon'] },
          expiresAt: { $gte: now, $lte: sevenDaysAhead }
        })
          .sort({ expiresAt: 1 })
          .limit(3)
          .lean(),
        RealEstateCpTag.find({ tenantId: ctx.tenantId, hasConflict: true, conflictResolvedAt: { $exists: false } })
          .limit(3)
          .lean(),
        RealEstateActivityTask.find({
          tenantId: ctx.tenantId,
          status: { $nin: ['Completed', 'Cancelled', 'DONE'] },
          dueAt: { $lt: now }
        })
          .sort({ dueAt: 1 })
          .limit(3)
          .lean(),
        RealEstateLease.find({
          tenantId: ctx.tenantId,
          leaseEndDate: { $gte: now, $lte: thirtyDaysAhead }
        })
          .sort({ leaseEndDate: 1 })
          .limit(2)
          .lean()
      ]);

      const cards: Array<{ title: string; subtitle?: string; badge?: string; deepLinkTab?: string }> = [];

      for (const l of slaLeads as any[]) {
        cards.push({
          title: `SLA Breach: ${l.name}`,
          subtitle: `${l.phone} · Stage: ${l.stage} · Action: Call or WhatsApp immediately`,
          badge: 'SLA',
          deepLinkTab: 'leads'
        });
      }
      for (const c of conflictTags as any[]) {
        cards.push({
          title: `Lead Conflict: ${c.leadName}`,
          subtitle: `${c.developerName} (${c.projectName}) · ${c.conflictReason || 'Duplicate CP tag detected'}`,
          badge: 'Conflict',
          deepLinkTab: 'leads'
        });
      }
      for (const t of expiringTags as any[]) {
        cards.push({
          title: `CP Tag Expiring: ${t.leadName}`,
          subtitle: `${t.developerName} · ${t.projectName} · Expires ${formatIndianDate(t.expiresAt)}`,
          badge: 'CP Tag',
          deepLinkTab: 'leads'
        });
      }
      for (const task of overdueTasks as any[]) {
        cards.push({
          title: `Overdue Task: ${task.title}`,
          subtitle: `Due ${formatIndianDate(task.dueAt)} · Priority: ${task.priority || 'Normal'}`,
          badge: 'Overdue',
          deepLinkTab: 'site_visits'
        });
      }
      for (const lease of expiringLeases as any[]) {
        cards.push({
          title: `Lease Renewal Due: ${lease.propertyTitle || 'Managed Unit'}`,
          subtitle: `Tenant: ${lease.tenantName || 'N/A'} · Ends ${formatIndianDate(lease.leaseEndDate)}`,
          badge: 'Renewal',
          deepLinkTab: 'rental_mgmt'
        });
      }

      const trimmed = cards.slice(0, maxItems);
      return {
        success: true,
        summary:
          trimmed.length > 0
            ? `Found ${trimmed.length} evidence-backed triage exception(s) requiring attention.`
            : 'Zero urgent triage exceptions right now — SLAs, CP tags, and tasks are healthy.',
        deepLinkTab: 'dashboard',
        cards: trimmed,
        data: { totalAlerts: trimmed.length },
        suggestedPrompts: trimmed.length > 0 ? ['Show calling queue', 'List expiring CP tags'] : ['Show my day briefing']
      };
    }
  },
  {
    name: 'cockpit.get_pipeline_summary',
    domain: 'COCKPIT_TRIAGE',
    title: 'Pipeline & Revenue Snapshot',
    description: 'Summarizes lead funnel counts by stage and active deal value by stage directly from MongoDB.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'deals',
    handbookHint: '{}',
    inputSchema: z.object({}),
    execute: async (_args, ctx) => {
      const [leadStages, dealStages] = await Promise.all([
        RealEstateLead.aggregate([
          { $match: { tenantId: ctx.tenantId } },
          { $group: { _id: '$stage', count: { $sum: 1 } } }
        ]),
        RealEstateDeal.aggregate([
          { $match: { tenantId: ctx.tenantId } },
          { $group: { _id: '$stage', count: { $sum: 1 }, value: { $sum: { $ifNull: ['$dealValue', 0] } } } }
        ])
      ]);

      const leadMetrics = leadStages.map((s: any) => ({ label: s._id || 'Unassigned', value: String(s.count) }));
      const dealMetrics = dealStages.map((s: any) => ({
        label: s._id || 'Draft',
        value: `${s.count} (${formatINR(s.value)})`
      }));

      return {
        success: true,
        summary: `Pipeline snapshot loaded: ${leadStages.reduce((a: number, b: any) => a + b.count, 0)} leads across ${leadStages.length} stages and ${dealStages.reduce((a: number, b: any) => a + b.count, 0)} deals.`,
        deepLinkTab: 'deals',
        cards: [
          {
            title: 'Lead Funnel by Stage',
            metrics: leadMetrics.length ? leadMetrics : [{ label: 'Leads', value: '0' }],
            deepLinkTab: 'leads'
          },
          {
            title: 'Deals Value by Stage',
            metrics: dealMetrics.length ? dealMetrics : [{ label: 'Deals', value: '0' }],
            deepLinkTab: 'deals'
          }
        ],
        data: { leadStages, dealStages }
      };
    }
  }
];
