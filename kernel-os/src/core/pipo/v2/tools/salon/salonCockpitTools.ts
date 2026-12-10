import { z } from 'zod';
import SalonAppointment from '../../../../../models/salon/SalonAppointment';
import SalonWaitlist from '../../../../../models/salon/SalonWaitlist';
import SalonProduct from '../../../../../models/salon/SalonProduct';
import SalonStaff from '../../../../../models/salon/SalonStaff';
import SalonInvoice from '../../../../../models/salon/SalonInvoice';
import SalonExpense from '../../../../../models/salon/SalonExpense';
import { SalonFormSubmission } from '../../../../../models/salon/SalonDigitalForm';
import { buildSalonFilter } from '../../../../salon/salonHelpers';
import { BrokerToolDefinition } from '../../types';
import { formatINR, formatIndianDate, formatIndianDateTime } from '../../formatters';

function getIstDayBounds(now: Date = new Date()): { start: Date; end: Date } {
  const istDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now);
  return {
    start: new Date(`${istDate}T00:00:00+05:30`),
    end: new Date(`${istDate}T23:59:59+05:30`)
  };
}

export const salonCockpitTools: BrokerToolDefinition[] = [
  {
    name: 'salon.cockpit.get_briefing',
    vertical: 'salon',
    domain: 'SALON_COCKPIT',
    title: 'Daily Salon Briefing',
    description:
      'Fetches today’s grounded Salon & Spa KPIs: appointments today (booked, checked-in, in-chair, completed), completed/invoice revenue, waitlist queue, low-stock products, and stylists on floor.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'dashboard',
    handbookHint: '{} (no required args)',
    inputSchema: z.object({}),
    execute: async (_args, ctx) => {
      const now = new Date();
      const { start, end } = getIstDayBounds(now);

      const [
        apptFilter,
        invFilter,
        waitFilter,
        prodFilter,
        staffFilter,
        formFilter,
      ] = await Promise.all([
        buildSalonFilter(ctx.tenantId, {
          branchId: ctx.branchId,
          extra: {
            scheduledTime: { $gte: start, $lte: end },
            status: { $nin: ['cancelled', 'no_show'] }
          }
        }),
        buildSalonFilter(ctx.tenantId, {
          branchId: ctx.branchId,
          extra: { createdAt: { $gte: start, $lte: end }, status: 'paid' }
        }),
        buildSalonFilter(ctx.tenantId, {
          branchId: ctx.branchId,
          extra: { status: 'Waiting' }
        }),
        buildSalonFilter(ctx.tenantId, {
          branchId: ctx.branchId,
          extra: { isActive: true }
        }),
        buildSalonFilter(ctx.tenantId, {
          branchId: ctx.branchId,
          extra: { isActive: true }
        }),
        buildSalonFilter(ctx.tenantId, {
          branchId: ctx.branchId,
          extra: { status: { $in: ['pending', 'flagged'] } }
        })
      ]);

      const [
        apptAgg,
        invAgg,
        waitingCount,
        lowStockCount,
        staffAgg,
        flaggedOrPendingForms
      ] = await Promise.all([
        SalonAppointment.aggregate([
          { $match: apptFilter },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              inChairCount: { $sum: { $cond: [{ $eq: ['$status', 'in_chair'] }, 1, 0] } },
              checkedInCount: { $sum: { $cond: [{ $eq: ['$status', 'checked_in'] }, 1, 0] } },
              completedCount: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
              apptRevenue: {
                $sum: {
                  $cond: [{ $eq: ['$status', 'completed'] }, { $ifNull: ['$price', 0] }, 0]
                }
              }
            }
          }
        ]),
        SalonInvoice.aggregate([
          { $match: invFilter },
          { $group: { _id: null, invoiceRevenue: { $sum: { $ifNull: ['$totalAmount', 0] } } } }
        ]),
        SalonWaitlist.countDocuments(waitFilter),
        SalonProduct.countDocuments({
          ...prodFilter,
          $expr: { $lte: [{ $ifNull: ['$stockLevel', 0] }, { $ifNull: ['$lowStockThreshold', 5] }] }
        }),
        SalonStaff.aggregate([
          { $match: staffFilter },
          {
            $group: {
              _id: null,
              totalStaff: { $sum: 1 },
              staffOnFloor: {
                $sum: { $cond: [{ $in: ['$status', ['available', 'in_chair']] }, 1, 0] }
              }
            }
          }
        ]),
        SalonFormSubmission.countDocuments(formFilter)
      ]);

      const appointmentsToday = Number(apptAgg?.[0]?.total || 0);
      const completedCount = Number(apptAgg?.[0]?.completedCount || 0);
      const inChairCount = Number(apptAgg?.[0]?.inChairCount || 0);
      const checkedInCount = Number(apptAgg?.[0]?.checkedInCount || 0);
      const invoiceRevenue = Number(invAgg?.[0]?.invoiceRevenue || 0);
      const apptRevenue = Number(apptAgg?.[0]?.apptRevenue || 0);
      const totalRevenueToday = invoiceRevenue > 0 ? invoiceRevenue : apptRevenue;
      const totalStaff = Number(staffAgg?.[0]?.totalStaff || 0);
      const staffOnFloor = Number(staffAgg?.[0]?.staffOnFloor || 0);

      return {
        success: true,
        summary: `Salon briefing (${formatIndianDate(now)}): ${appointmentsToday} active bookings (${inChairCount} in chair, ${checkedInCount} checked in, ${completedCount} completed), today's revenue ${formatINR(totalRevenueToday)}, ${waitingCount} waitlist guest(s), ${lowStockCount} low-stock SKU(s), and ${staffOnFloor}/${totalStaff} staff on floor.`,
        deepLinkTab: 'dashboard',
        data: {
          appointmentsToday,
          inChairCount,
          checkedInCount,
          completedCount,
          totalRevenueToday,
          waitingCount,
          lowStockCount,
          staffOnFloor,
          totalStaff,
          flaggedOrPendingForms
        },
        cards: [
          {
            title: 'Live Salon Floor Pulse',
            subtitle: `Verified from Salon DB (${formatIndianDate(now)})`,
            badge: ctx.branchId === 'main' ? 'MAIN' : ctx.branchId.toUpperCase(),
            deepLinkTab: 'dashboard',
            metrics: [
              { label: 'Bookings Today', value: `${appointmentsToday} (${inChairCount} In Chair)` },
              { label: 'Today Revenue', value: formatINR(totalRevenueToday) },
              { label: 'Waitlist Queue', value: String(waitingCount) },
              { label: 'Low-Stock SKUs', value: String(lowStockCount) },
              { label: 'Staff on Floor', value: `${staffOnFloor} / ${totalStaff}` },
              { label: 'Pending / Flagged Forms', value: String(flaggedOrPendingForms) }
            ]
          }
        ],
        suggestedPrompts: [
          'Show salon floor alerts and low stock',
          'List today’s appointments',
          'Show staff availability on floor'
        ]
      };
    }
  },
  {
    name: 'salon.cockpit.get_alerts',
    vertical: 'salon',
    domain: 'SALON_COCKPIT',
    title: 'Salon Floor Alerts & Exceptions',
    description:
      'Surfaces operational exceptions: low-stock retail/backbar items, waiting walk-in guests, flagged allergy/pending consent forms, unpaid expenses, and un-checked-in past-due bookings.',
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
      const { start } = getIstDayBounds(now);
      const maxItems = args.limit || 8;

      const [products, waitingGuests, flaggedForms, pendingExpenses, overdueBookings] = await Promise.all([
        SalonProduct.find(
          await buildSalonFilter(ctx.tenantId, { branchId: ctx.branchId, extra: { isActive: true } })
        )
          .sort({ stockLevel: 1 })
          .limit(20)
          .lean(),
        SalonWaitlist.find(
          await buildSalonFilter(ctx.tenantId, { branchId: ctx.branchId, extra: { status: 'Waiting' } })
        )
          .sort({ createdAt: 1 })
          .limit(3)
          .lean(),
        SalonFormSubmission.find(
          await buildSalonFilter(ctx.tenantId, {
            branchId: ctx.branchId,
            extra: { status: { $in: ['pending', 'flagged'] } }
          })
        )
          .sort({ updatedAt: -1 })
          .limit(3)
          .lean(),
        SalonExpense.find(
          await buildSalonFilter(ctx.tenantId, { branchId: ctx.branchId, extra: { status: 'pending' } })
        )
          .sort({ expenseDate: 1 })
          .limit(3)
          .lean(),
        SalonAppointment.find(
          await buildSalonFilter(ctx.tenantId, {
            branchId: ctx.branchId,
            extra: {
              scheduledTime: { $gte: start, $lt: now },
              status: { $in: ['booked', 'confirmed'] }
            }
          })
        )
          .sort({ scheduledTime: 1 })
          .limit(3)
          .lean()
      ]);

      const lowStock = (products as any[])
        .filter((p) => Number(p.stockLevel ?? 0) <= Number(p.lowStockThreshold ?? 5))
        .slice(0, 3);

      const cards: Array<{
        title: string;
        subtitle?: string;
        badge?: string;
        metrics?: Array<{ label: string; value: string }>;
        deepLinkTab?: string;
      }> = [];

      for (const p of lowStock) {
        cards.push({
          title: `Low Stock: ${p.name}`,
          subtitle: `${p.category === 'Professional_Supply' ? 'Backbar' : 'Retail'} · SKU ${p.sku}`,
          badge: `${p.stockLevel} LEFT`,
          deepLinkTab: 'inventory',
          metrics: [{ label: 'Threshold', value: String(p.lowStockThreshold ?? 5) }]
        });
      }
      for (const w of waitingGuests as any[]) {
        cards.push({
          title: `Waitlist: ${w.clientName}`,
          subtitle: `${w.serviceName} (${w.stylistName}) · ${w.preferredTime}`,
          badge: 'WAITING',
          deepLinkTab: 'waitlist'
        });
      }
      for (const f of flaggedForms as any[]) {
        cards.push({
          title: `Consent Alert: ${f.clientName}`,
          subtitle: `${f.formTitle}${f.hasAllergies ? ' · Allergy flagged' : ''}`,
          badge: String(f.status || 'pending').toUpperCase(),
          deepLinkTab: 'forms'
        });
      }
      for (const a of overdueBookings as any[]) {
        cards.push({
          title: `Awaiting Check-In: ${a.clientName}`,
          subtitle: `${a.serviceName} with ${a.stylistName} at ${formatIndianDateTime(a.scheduledTime)}`,
          badge: 'OVERDUE',
          deepLinkTab: 'schedule'
        });
      }
      for (const e of pendingExpenses as any[]) {
        cards.push({
          title: `Pending Expense: ${e.title}`,
          subtitle: `${e.category} · ${e.paidTo || 'Vendor'}`,
          badge: formatINR(e.amount),
          deepLinkTab: 'expenses'
        });
      }

      const trimmed = cards.slice(0, maxItems);
      return {
        success: true,
        summary:
          trimmed.length > 0
            ? `Found ${trimmed.length} salon floor alert(s) across stock, waitlist, forms, bookings, and pending expenses.`
            : 'All clear — zero low-stock alerts, overdue check-ins, or flagged consent forms right now.',
        deepLinkTab: 'dashboard',
        cards: trimmed,
        suggestedPrompts: [
          'Show today’s salon briefing',
          'List low-stock inventory items',
          'Show waiting waitlist guests'
        ]
      };
    }
  }
];
