import { z } from 'zod';
import SalonInvoice from '../../../../../models/salon/SalonInvoice';
import SalonExpense from '../../../../../models/salon/SalonExpense';
import SalonStaff from '../../../../../models/salon/SalonStaff';
import SalonPayroll from '../../../../../models/salon/SalonPayroll';
import { escapeRegex } from '../../../../real_estate/realEstateSecurity';
import { buildSalonFilter, generateSalonCode, normalizeSalonBranchId } from '../../../../salon/salonHelpers';
import { reconcileSalonPayrollForMonth } from '../../../../salon/salonStaffPayrollEngine';
import { getIstComponents } from '../../../../analytics/timeScopeBuckets';
import { BrokerToolDefinition } from '../../types';
import { formatINR, formatINRExact, formatIndianDate, parseIndianCurrency } from '../../formatters';
import { resolveSalonStaff } from '../../salonEntityResolver';

const EXPENSE_CATEGORIES = [
  'Rent & Lease',
  'Utilities & Electricity',
  'Salon Supplies & Products',
  'Staff Advance & Petty Cash',
  'Staff Payroll & Commissions',
  'Marketing & Ads',
  'Maintenance & Repairs',
  'Laundry & Towel Service',
  'Miscellaneous'
] as const;

export const salonFinanceStaffTools: BrokerToolDefinition[] = [
  {
    name: 'salon.invoices.list',
    vertical: 'salon',
    domain: 'SALON_POS_INVOICES',
    title: 'List Salon GST Invoices',
    description: 'Lists recent Salon GST invoices filtered by payment status or client name.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'invoices',
    handbookHint: '{ status?: "paid"|"pending"|"draft"|"refunded", clientQuery?: string, limit?: number }',
    inputSchema: z.object({
      status: z.enum(['paid', 'pending', 'draft', 'refunded']).optional(),
      clientQuery: z.string().optional(),
      limit: z.number().int().min(1).max(25).optional()
    }),
    execute: async (args, ctx) => {
      const extra: Record<string, any> = {};
      if (args.status) extra.status = args.status;
      const rx = args.clientQuery ? new RegExp(escapeRegex(args.clientQuery.trim()), 'i') : null;

      const invoices = await SalonInvoice.find(
        await buildSalonFilter(ctx.tenantId, {
          branchId: ctx.branchId,
          extra,
          searchOr: rx ? [{ clientName: rx }, { invoiceId: rx }, { clientPhone: rx }] : undefined
        })
      )
        .sort({ createdAt: -1 })
        .limit(args.limit || 10)
        .lean();

      const totalVal = (invoices as any[]).reduce((s, inv) => s + (Number(inv.totalAmount) || 0), 0);
      return {
        success: true,
        summary:
          invoices.length > 0
            ? `Showing ${invoices.length} invoice(s) totaling ${formatINRExact(totalVal)}.`
            : 'No salon invoices matched those filters.',
        deepLinkTab: 'invoices',
        data: { count: invoices.length, totalVal, invoices },
        cards: (invoices as any[]).map((inv) => ({
          title: `${inv.invoiceId} — ${inv.clientName}`,
          subtitle: `${formatIndianDate(inv.createdAt)} · ${(inv.paymentMethod || 'upi').toUpperCase()}`,
          badge: `${formatINRExact(inv.totalAmount)} · ${String(inv.status || 'paid').toUpperCase()}`,
          deepLinkTab: 'invoices',
          entityId: String(inv._id)
        }))
      };
    }
  },
  {
    name: 'salon.expenses.list',
    vertical: 'salon',
    domain: 'SALON_EXPENSES',
    title: 'List Salon Operating Expenses',
    description: 'Lists salon expenses filtered by category or status (paid/pending/cancelled).',
    riskTier: 'T0',
    minRole: 'finance',
    undoSupported: false,
    deepLinkTab: 'expenses',
    handbookHint: '{ category?: string, status?: "paid"|"pending"|"cancelled", limit?: number }',
    inputSchema: z.object({
      category: z.string().optional(),
      status: z.enum(['paid', 'pending', 'cancelled']).optional(),
      limit: z.number().int().min(1).max(25).optional()
    }),
    execute: async (args, ctx) => {
      const extra: Record<string, any> = {};
      if (args.category) extra.category = { $regex: escapeRegex(args.category.trim()), $options: 'i' };
      if (args.status) extra.status = args.status;

      const expenses = await SalonExpense.find(
        await buildSalonFilter(ctx.tenantId, { branchId: ctx.branchId, extra })
      )
        .sort({ expenseDate: -1 })
        .limit(args.limit || 10)
        .lean();

      const totalSpend = (expenses as any[]).reduce((s, e) => s + (Number(e.amount) || 0), 0);
      return {
        success: true,
        summary:
          expenses.length > 0
            ? `Found ${expenses.length} expense entry(s) totaling ${formatINRExact(totalSpend)}.`
            : 'No salon expenses found matching that filter.',
        deepLinkTab: 'expenses',
        data: { count: expenses.length, totalSpend, expenses },
        cards: (expenses as any[]).map((e) => ({
          title: e.title,
          subtitle: `${e.category} · ${formatIndianDate(e.expenseDate)} · ${(e.paymentMethod || 'upi').toUpperCase()}`,
          badge: `${formatINRExact(e.amount)} · ${String(e.status || 'paid').toUpperCase()}`,
          deepLinkTab: 'expenses',
          entityId: String(e._id)
        }))
      };
    }
  },
  {
    name: 'salon.expenses.create',
    vertical: 'salon',
    domain: 'SALON_EXPENSES',
    title: 'Log Salon Expense',
    description: 'Records a new salon operating expense (strict manual confirmation required).',
    riskTier: 'T3',
    minRole: 'finance',
    undoSupported: true,
    deepLinkTab: 'expenses',
    handbookHint:
      '{ title: string, amount: number, category?: "Rent & Lease"|"Utilities & Electricity"|"Salon Supplies & Products"|"Staff Advance & Petty Cash"|"Staff Payroll & Commissions"|"Marketing & Ads"|"Maintenance & Repairs"|"Laundry & Towel Service"|"Miscellaneous", paymentMethod?: "cash"|"upi"|"bank_transfer"|"card"|"petty_cash", paidTo?: string, status?: "paid"|"pending", notes?: string }',
    inputSchema: z.object({
      title: z.string().min(1),
      amount: z.union([z.number(), z.string()]),
      category: z.enum(EXPENSE_CATEGORIES).optional(),
      paymentMethod: z.enum(['cash', 'upi', 'bank_transfer', 'card', 'petty_cash']).optional(),
      paidTo: z.string().optional(),
      status: z.enum(['paid', 'pending']).optional(),
      notes: z.string().optional()
    }),
    prepare: async (args) => {
      const amountNum = parseIndianCurrency(args.amount);
      if (!amountNum || amountNum <= 0) {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: 'Please share the valid INR expense amount so I can log it.',
          missingFields: ['amount'],
          quickReplies: ['No, cancel']
        };
      }
      return {
        resolvedArgs: { ...args, amount: amountNum },
        previewFields: [
          { key: 'title', label: 'Expense Title', value: args.title.trim(), editable: true },
          { key: 'amount', label: 'Amount', value: formatINRExact(amountNum) },
          { key: 'category', label: 'Category', value: args.category || 'Miscellaneous' },
          { key: 'paymentMethod', label: 'Method', value: (args.paymentMethod || 'upi').toUpperCase() },
          ...(args.paidTo ? [{ key: 'paidTo', label: 'Paid To', value: args.paidTo, editable: true }] : [])
        ],
        preFlightWarnings: [],
        title: `Log Expense: ${formatINRExact(amountNum)}`,
        deepLinkTab: 'expenses'
      };
    },
    execute: async (args, ctx) => {
      const branchId = normalizeSalonBranchId(ctx.branchId);
      const amountNum = parseIndianCurrency(args.amount) || 0;
      const created = await SalonExpense.create({
        tenantId: ctx.tenantId,
        branchId,
        expenseId: generateSalonCode('EXP-SLN'),
        title: args.title.trim(),
        category: args.category || 'Miscellaneous',
        amount: amountNum,
        paymentMethod: args.paymentMethod || 'upi',
        paidTo: args.paidTo?.trim(),
        expenseDate: new Date(),
        status: args.status || 'paid',
        notes: args.notes || 'Logged via Pipo AI'
      });

      return {
        success: true,
        summary: `Logged expense "${created.title}" for ${formatINRExact(created.amount)} (${created.category}).`,
        affectedModel: 'SalonExpense',
        affectedId: String(created._id),
        deepLinkTab: 'expenses',
        outputs: { expenseId: String(created._id) },
        undo: { operation: 'DELETE', modelName: 'SalonExpense', documentId: String(created._id) }
      };
    }
  },
  {
    name: 'salon.staff.list_status',
    vertical: 'salon',
    domain: 'SALON_STAFF_PAYROLL',
    title: 'List Stylists & Floor Status',
    description: 'Lists salon staff/stylists with their chair number, floor availability (available/in_chair/break/off_duty), and specialties.',
    riskTier: 'T0',
    minRole: 'advisor',
    undoSupported: false,
    deepLinkTab: 'staff',
    handbookHint: '{ status?: "available"|"in_chair"|"break"|"off_duty", query?: string }',
    inputSchema: z.object({
      status: z.enum(['available', 'in_chair', 'break', 'off_duty']).optional(),
      query: z.string().optional()
    }),
    execute: async (args, ctx) => {
      const extra: Record<string, any> = { isActive: true };
      if (args.status) extra.status = args.status;
      const rx = args.query ? new RegExp(escapeRegex(args.query.trim()), 'i') : null;

      const staff = await SalonStaff.find(
        await buildSalonFilter(ctx.tenantId, {
          branchId: ctx.branchId,
          extra,
          searchOr: rx ? [{ name: rx }, { role: rx }, { chairNumber: rx }] : undefined
        })
      )
        .sort({ status: 1, name: 1 })
        .limit(20)
        .lean();

      return {
        success: true,
        summary:
          staff.length > 0
            ? `Showing ${staff.length} active staff member(s) on roster.`
            : 'No staff members matched that filter.',
        deepLinkTab: 'staff',
        data: { count: staff.length, staff },
        cards: (staff as any[]).map((s) => ({
          title: `${s.name} (${s.chairNumber || 'Station'})`,
          subtitle: `${s.role}${Array.isArray(s.specialties) && s.specialties.length ? ` · ${s.specialties.slice(0, 2).join(', ')}` : ''}`,
          badge: String(s.status || 'available').replace('_', ' ').toUpperCase(),
          deepLinkTab: 'staff',
          entityId: String(s._id),
          metrics: [{ label: 'Commission', value: `${s.commissionRate ?? 0}%` }]
        }))
      };
    }
  },
  {
    name: 'salon.staff.update_status',
    vertical: 'salon',
    domain: 'SALON_STAFF_PAYROLL',
    title: 'Update Stylist Floor Status',
    description: 'Updates a stylist/therapist floor status between available, in_chair, break, and off_duty.',
    riskTier: 'T1',
    minRole: 'manager',
    undoSupported: true,
    deepLinkTab: 'staff',
    handbookHint: '{ staffQuery: string, status: "available"|"in_chair"|"break"|"off_duty" }',
    inputSchema: z.object({
      staffQuery: z.string().min(1),
      status: z.enum(['available', 'in_chair', 'break', 'off_duty'])
    }),
    prepare: async (args, ctx) => {
      const stRes = await resolveSalonStaff(ctx.tenantId, ctx.branchId, args.staffQuery);
      if (stRes.status === 'AMBIGUOUS') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          disambiguation: {
            fieldKey: 'staffQuery',
            entityType: 'salon_staff',
            prompt: `Multiple staff matched "${args.staffQuery}". Select staff member:`,
            candidates: stRes.candidates!
          }
        };
      }
      if (stRes.status === 'NOT_FOUND') {
        return {
          resolvedArgs: args,
          previewFields: [],
          preFlightWarnings: [],
          missingInfoPrompt: `No active stylist matched "${args.staffQuery}".`
        };
      }
      const staff: any = stRes.doc;
      return {
        resolvedArgs: { ...args, staffId: String(staff._id) },
        previewFields: [
          { key: 'staffName', label: 'Staff Member', value: `${staff.name} (${staff.chairNumber})` },
          { key: 'status', label: 'Floor Status', value: args.status, previousValue: staff.status }
        ],
        preFlightWarnings: [],
        title: `Staff Status: ${staff.name} -> ${args.status}`,
        deepLinkTab: 'staff'
      };
    },
    execute: async (args, ctx) => {
      const doc = await SalonStaff.findOne(
        await buildSalonFilter(ctx.tenantId, { extra: { _id: args.staffId } })
      );
      if (!doc) return { success: false, summary: 'Staff member not found.' };
      const beforeSnapshot = { status: doc.status };
      doc.status = args.status;
      await doc.save();

      return {
        success: true,
        summary: `Updated ${doc.name}'s floor status to ${args.status.replace('_', ' ')}.`,
        affectedModel: 'SalonStaff',
        affectedId: String(doc._id),
        deepLinkTab: 'staff',
        outputs: { stylistId: String(doc._id), stylistName: doc.name },
        undo: { operation: 'RESTORE', modelName: 'SalonStaff', documentId: String(doc._id), beforeSnapshot }
      };
    }
  },
  {
    name: 'salon.payroll.summary',
    vertical: 'salon',
    domain: 'SALON_STAFF_PAYROLL',
    title: 'Salon Payroll & Payout Summary',
    description: 'Fetches payroll summary (gross earnings, service/product commissions, and net payable) for the current or requested YYYY-MM month.',
    riskTier: 'T0',
    minRole: 'finance',
    undoSupported: false,
    deepLinkTab: 'payroll',
    handbookHint: '{ month?: string }',
    inputSchema: z.object({ month: z.string().optional() }),
    execute: async (args, ctx) => {
      const targetMonth =
        args.month && /^\d{4}-\d{2}$/.test(String(args.month).trim())
          ? String(args.month).trim()
          : getIstComponents(new Date()).isoDate.slice(0, 7);

      await reconcileSalonPayrollForMonth({
        tenantId: ctx.tenantId,
        branchId: normalizeSalonBranchId(ctx.branchId),
        month: targetMonth,
      }).catch(() => {});

      const extra: Record<string, any> = {};
      if (args.month) extra.month = targetMonth;
      const entries = await SalonPayroll.find(
        await buildSalonFilter(ctx.tenantId, { branchId: ctx.branchId, extra })
      )
        .sort({ month: -1, netPayable: -1 })
        .limit(12)
        .lean();

      const totalNet = (entries as any[]).reduce((s, r) => s + (Number(r.netPayable) || 0), 0);
      return {
        success: true,
        summary:
          entries.length > 0
            ? `Found ${entries.length} payroll record(s) totaling ${formatINRExact(totalNet)} net payable.`
            : 'No payroll sheets generated for this period yet.',
        deepLinkTab: 'payroll',
        cards: (entries as any[]).slice(0, 6).map((p) => ({
          title: `${p.staffName} (${p.month})`,
          subtitle: `${p.role} · Commission: ${formatINR((p.serviceCommissionEarned || 0) + (p.productCommissionEarned || 0))}`,
          badge: `${formatINRExact(p.netPayable)} · ${String(p.status || 'draft').toUpperCase()}`,
          deepLinkTab: 'payroll',
          entityId: String(p._id)
        }))
      };
    }
  }
];
