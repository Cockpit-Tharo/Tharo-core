import mongoose from 'mongoose';
import {
  ReportScope,
  ReportSection,
  SalonReportSectionId,
  VerticalReportPayload,
} from '../analytics/reportTypes';
import {
  buildRollingReportWindow,
  ReportBucket,
} from '../analytics/reportTimeWindows';
import {
  buildKpiDelta,
  computePctDelta,
  describeComparisonSentence,
  formatCount,
  formatInr,
  scopeNoun,
} from '../analytics/narrativeHelpers';
import { cacheGet, cacheSet, isRedisAvailable } from '../resilience/redisClient';
import {
  buildSalonFilter,
  getOrCreateSalonSettings,
  getTenantQueryValue,
  normalizeSalonBranchId,
} from './salonHelpers';
import SalonInvoice from '../../models/salon/SalonInvoice';
import SalonAppointment from '../../models/salon/SalonAppointment';
import SalonWaitlist from '../../models/salon/SalonWaitlist';
import SalonExpense from '../../models/salon/SalonExpense';
import SalonPayroll from '../../models/salon/SalonPayroll';
import SalonProduct from '../../models/salon/SalonProduct';
import SalonStockMovement from '../../models/salon/SalonStockMovement';
import SalonPurchaseOrder from '../../models/salon/SalonPurchaseOrder';
import SalonStockAudit from '../../models/salon/SalonStockAudit';
import SalonStaff from '../../models/salon/SalonStaff';
import Membership from '../auth/Membership';

const REPORT_CACHE_TTL_MS = 10 * 60 * 1000;
const REPORT_CACHE_TTL_SEC = 600;
const MAX_MEM_REPORT_CACHE = 200;

const memoryReportCache = new Map<
  string,
  { expiresAt: number; payload: VerticalReportPayload }
>();

export const ALL_SALON_REPORT_SECTIONS: SalonReportSectionId[] = [
  'overview_revenue',
  'schedule',
  'expenses',
  'payroll',
  'inventory',
];

export function invalidateSalonReportCache(tenantId?: string): void {
  if (!tenantId) {
    memoryReportCache.clear();
    return;
  }
  const prefix = `${tenantId}:`;
  for (const key of Array.from(memoryReportCache.keys())) {
    if (key.startsWith(prefix)) memoryReportCache.delete(key);
  }
}

function getFromMemoryCache(key: string): VerticalReportPayload | null {
  const hit = memoryReportCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    memoryReportCache.delete(key);
    return null;
  }
  return hit.payload;
}

function setInMemoryCache(key: string, payload: VerticalReportPayload): void {
  if (memoryReportCache.size >= MAX_MEM_REPORT_CACHE) {
    const oldest = memoryReportCache.keys().next().value;
    if (oldest !== undefined) memoryReportCache.delete(oldest);
  }
  memoryReportCache.set(key, {
    expiresAt: Date.now() + REPORT_CACHE_TTL_MS,
    payload,
  });
}

/**
 * Verifies Super Admin or Salon Manager authorization for financial/operational reports.
 * Junior stylists, receptionists without manager role, and VIEWER accounts are denied (403).
 */
export async function verifySalonReportAccess(params: {
  tenantId: string;
  user?: { userId?: string; role?: string; email?: string };
}): Promise<{ allowed: boolean; roleScope: 'admin' | 'manager' | 'denied' }> {
  const roleUpper = String(params.user?.role || '').toUpperCase();
  if (roleUpper === 'SUPER_ADMIN' || roleUpper === 'TENANT_ADMIN') {
    return { allowed: true, roleScope: 'admin' };
  }
  if (roleUpper === 'MANAGER') {
    return { allowed: true, roleScope: 'manager' };
  }
  if (roleUpper === 'VIEWER') {
    return { allowed: false, roleScope: 'denied' };
  }

  if (params.user?.userId && mongoose.Types.ObjectId.isValid(String(params.tenantId))) {
    const membership: any = await Membership.findOne({
      tenantId: params.tenantId,
      userId: params.user.userId,
      status: 'active',
    })
      .select('role')
      .lean()
      .catch(() => null);
    const mRole = String(membership?.role || '').toLowerCase();
    if (mRole === 'owner' || mRole === 'super_admin') {
      return { allowed: true, roleScope: 'admin' };
    }
    if (mRole === 'manager') {
      return { allowed: true, roleScope: 'manager' };
    }
  }

  if (params.user?.email) {
    const tenantScope = await getTenantQueryValue(params.tenantId);
    const staffDoc: any = await SalonStaff.findOne({
      tenantId: tenantScope,
      email: String(params.user.email).trim().toLowerCase(),
      isActive: { $ne: false },
    })
      .select('roleId role')
      .lean()
      .catch(() => null);

    const roleText = `${staffDoc?.roleId || ''} ${staffDoc?.role || ''}`.toLowerCase();
    if (/(super[_\s]?admin|owner|managing_director|\bmanager\b|accountant)/.test(roleText)) {
      return { allowed: true, roleScope: 'manager' };
    }
  }

  return { allowed: false, roleScope: 'denied' };
}

function buildBucketIndexExpr(dateFieldExpr: string | Record<string, any>, buckets: ReportBucket[]) {
  const branches = buckets.map((b, idx) => ({
    case: {
      $and: [{ $gte: [dateFieldExpr, b.start] }, { $lte: [dateFieldExpr, b.end] }],
    },
    then: idx,
  }));
  return { $switch: { branches, default: -1 } };
}

function enumerateIsoMonths(start: Date, end: Date): string[] {
  const months = new Set<string>();
  const istOffsetMs = 330 * 60 * 1000;
  const cursor = new Date(start.getTime() + istOffsetMs);
  const endTs = end.getTime() + istOffsetMs;
  while (cursor.getTime() <= endTs) {
    const ym = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}`;
    months.add(ym);
    cursor.setUTCDate(cursor.getUTCDate() + 14);
  }
  const endD = new Date(endTs);
  months.add(`${endD.getUTCFullYear()}-${String(endD.getUTCMonth() + 1).padStart(2, '0')}`);
  return Array.from(months).sort();
}

export async function generateSalonReport(params: {
  tenantId: string;
  branchId?: string;
  businessName?: string;
  scope: ReportScope;
  anchorDate?: string;
  requestedSections?: SalonReportSectionId[];
  roleScope: 'admin' | 'manager';
  wallNow?: Date;
}): Promise<VerticalReportPayload> {
  const normalizedBranch = normalizeSalonBranchId(params.branchId || 'main');
  const win = buildRollingReportWindow(params.scope, params.anchorDate, params.wallNow);
  const sectionsToInclude =
    params.requestedSections && params.requestedSections.length > 0
      ? params.requestedSections
      : ALL_SALON_REPORT_SECTIONS;

  const cacheKey = `${params.tenantId}:${normalizedBranch}:${win.scope}:${win.anchorDate}:${sectionsToInclude.join(',')}:${params.roleScope}:v1`;
  const memCached = getFromMemoryCache(cacheKey);
  if (memCached) return memCached;

  if (isRedisAvailable()) {
    const redisHit = await cacheGet<VerticalReportPayload>(`salon:report:${cacheKey}`).catch(() => null);
    if (redisHit) {
      setInMemoryCache(cacheKey, redisHit);
      return redisHit;
    }
  }

  const [
    invFilter,
    apptFilter,
    waitFilter,
    expFilter,
    payrollFilter,
    prodFilter,
    movFilter,
    poFilter,
    auditFilter,
    branchSettings,
  ] = await Promise.all([
    buildSalonFilter(params.tenantId, { branchId: normalizedBranch }),
    buildSalonFilter(params.tenantId, { branchId: normalizedBranch }),
    buildSalonFilter(params.tenantId, { branchId: normalizedBranch }),
    buildSalonFilter(params.tenantId, { branchId: normalizedBranch }),
    buildSalonFilter(params.tenantId, { branchId: normalizedBranch }),
    buildSalonFilter(params.tenantId, { branchId: normalizedBranch, extra: { isActive: { $ne: false } } }),
    buildSalonFilter(params.tenantId, { branchId: normalizedBranch }),
    buildSalonFilter(params.tenantId, { branchId: normalizedBranch }),
    buildSalonFilter(params.tenantId, { branchId: normalizedBranch }),
    getOrCreateSalonSettings(params.tenantId, normalizedBranch),
  ]);

  const invDateExpr = { $ifNull: ['$paidAt', '$createdAt'] };
  const expDateExpr = { $ifNull: ['$expenseDate', '$createdAt'] };
  const invBucketExpr = buildBucketIndexExpr(invDateExpr, win.buckets);
  const expBucketExpr = buildBucketIndexExpr(expDateExpr, win.buckets);
  const apptBucketExpr = buildBucketIndexExpr('$scheduledTime', win.buckets);
  const movBucketExpr = buildBucketIndexExpr('$createdAt', win.buckets);

  const rawCurMonths = enumerateIsoMonths(win.currentStart, win.currentEnd);
  const rawPrevMonths = enumerateIsoMonths(win.prevStart, win.prevEnd);
  const curMonths = win.scope === 'week' ? [rawCurMonths[rawCurMonths.length - 1]] : rawCurMonths;
  let prevMonths = rawPrevMonths;
  if (win.scope === 'week') {
    const [cy, cm] = curMonths[0].split('-').map(Number);
    const prevCycle = new Date(Date.UTC(cy, cm - 2, 15));
    prevMonths = [`${prevCycle.getUTCFullYear()}-${String(prevCycle.getUTCMonth() + 1).padStart(2, '0')}`];
  }
  const allMonths = Array.from(new Set([...curMonths, ...prevMonths]));

  const istNow = params.wallNow || new Date();
  const expiry30Cutoff = new Date(istNow.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [
    invAggArr,
    apptAggArr,
    waitAggArr,
    expAggArr,
    payrollAggArr,
    prodSnapshotArr,
    lowStockAlertRows,
    movAggArr,
    poAggArr,
    auditAggArr,
  ] = await Promise.all([
    // 1. Invoices Aggregation (strictly excludes draft & cancelled)
    SalonInvoice.aggregate([
      {
        $match: {
          ...invFilter,
          status: { $in: ['paid', 'pending', 'refunded'] },
        },
      },
      { $addFields: { effectiveDate: invDateExpr } },
      { $match: { effectiveDate: { $gte: win.prevStart, $lte: win.currentEnd } } },
      {
        $facet: {
          periods: [
            {
              $group: {
                _id: { $cond: [{ $gte: ['$effectiveDate', win.currentStart] }, 'current', 'previous'] },
                paidCount: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] } },
                paidRevenue: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, { $ifNull: ['$totalAmount', 0] }, 0] } },
                gstTotal: {
                  $sum: {
                    $cond: [
                      { $eq: ['$status', 'paid'] },
                      { $add: [{ $ifNull: ['$cgstAmount', 0] }, { $ifNull: ['$sgstAmount', 0] }] },
                      0,
                    ],
                  },
                },
                discountTotal: {
                  $sum: { $cond: [{ $eq: ['$status', 'paid'] }, { $ifNull: ['$discountAmount', 0] }, 0] },
                },
                pendingDues: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, { $ifNull: ['$totalAmount', 0] }, 0] } },
                pendingCount: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
                refundedAmount: { $sum: { $cond: [{ $eq: ['$status', 'refunded'] }, { $ifNull: ['$totalAmount', 0] }, 0] } },
                refundedCount: { $sum: { $cond: [{ $eq: ['$status', 'refunded'] }, 1, 0] } },
              },
            },
          ],
          buckets: [
            { $match: { status: 'paid', effectiveDate: { $gte: win.currentStart, $lte: win.currentEnd } } },
            { $group: { _id: invBucketExpr, revenue: { $sum: { $ifNull: ['$totalAmount', 0] } }, count: { $sum: 1 } } },
          ],
          tenders: [
            { $match: { status: 'paid', effectiveDate: { $gte: win.currentStart, $lte: win.currentEnd } } },
            { $group: { _id: { $ifNull: ['$paymentMethod', 'cash'] }, amount: { $sum: { $ifNull: ['$totalAmount', 0] } }, count: { $sum: 1 } } },
            { $sort: { amount: -1 } },
          ],
        },
      },
    ]),

    // 2. Schedule / Appointments Aggregation
    SalonAppointment.aggregate([
      { $match: { ...apptFilter, scheduledTime: { $gte: win.prevStart, $lte: win.currentEnd } } },
      {
        $facet: {
          periods: [
            {
              $group: {
                _id: { $cond: [{ $gte: ['$scheduledTime', win.currentStart] }, 'current', 'previous'] },
                total: { $sum: 1 },
                completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
                cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
                noShow: { $sum: { $cond: [{ $eq: ['$status', 'no_show'] }, 1, 0] } },
                unbilledCompleted: {
                  $sum: {
                    $cond: [
                      { $and: [{ $eq: ['$status', 'completed'] }, { $ne: ['$crmRecordedByInvoice', true] }] },
                      1,
                      0,
                    ],
                  },
                },
                scheduledValue: { $sum: { $ifNull: ['$price', 0] } },
              },
            },
          ],
          buckets: [
            { $match: { scheduledTime: { $gte: win.currentStart, $lte: win.currentEnd } } },
            {
              $group: {
                _id: apptBucketExpr,
                completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
                cancelledOrNoShow: { $sum: { $cond: [{ $in: ['$status', ['cancelled', 'no_show']] }, 1, 0] } },
                total: { $sum: 1 },
              },
            },
          ],
          topServices: [
            { $match: { status: { $ne: 'cancelled' } } },
            {
              $group: {
                _id: { $ifNull: ['$serviceName', 'Service'] },
                currentCount: { $sum: { $cond: [{ $gte: ['$scheduledTime', win.currentStart] }, 1, 0] } },
                prevCount: { $sum: { $cond: [{ $lt: ['$scheduledTime', win.currentStart] }, 1, 0] } },
                currentRevenue: {
                  $sum: { $cond: [{ $gte: ['$scheduledTime', win.currentStart] }, { $ifNull: ['$price', 0] }, 0] },
                },
              },
            },
            { $sort: { currentCount: -1, prevCount: -1 } },
            { $limit: 6 },
          ],
          topStylists: [
            { $match: { scheduledTime: { $gte: win.currentStart, $lte: win.currentEnd } } },
            {
              $group: {
                _id: { $ifNull: ['$stylistName', 'Stylist'] },
                completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
                cancelled: { $sum: { $cond: [{ $in: ['$status', ['cancelled', 'no_show']] }, 1, 0] } },
                total: { $sum: 1 },
                estValue: { $sum: { $ifNull: ['$price', 0] } },
              },
            },
            { $sort: { completed: -1, total: -1 } },
            { $limit: 6 },
          ],
        },
      },
    ]),

    // 3. Waitlist Aggregation
    SalonWaitlist.aggregate([
      { $match: { ...waitFilter, createdAt: { $gte: win.prevStart, $lte: win.currentEnd } } },
      {
        $group: {
          _id: { $cond: [{ $gte: ['$createdAt', win.currentStart] }, 'current', 'previous'] },
          total: { $sum: 1 },
          seated: { $sum: { $cond: [{ $in: ['$status', ['Booked', 'Seated']] }, 1, 0] } },
        },
      },
    ]),

    // 4. Expenses Aggregation (excludes cancelled)
    SalonExpense.aggregate([
      { $match: { ...expFilter, status: { $ne: 'cancelled' } } },
      { $addFields: { effectiveDate: expDateExpr } },
      { $match: { effectiveDate: { $gte: win.prevStart, $lte: win.currentEnd } } },
      {
        $facet: {
          periods: [
            {
              $group: {
                _id: { $cond: [{ $gte: ['$effectiveDate', win.currentStart] }, 'current', 'previous'] },
                total: { $sum: { $ifNull: ['$amount', 0] } },
                paidTotal: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, { $ifNull: ['$amount', 0] }, 0] } },
                pendingTotal: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, { $ifNull: ['$amount', 0] }, 0] } },
                invAssetOutlay: {
                  $sum: {
                    $cond: [
                      {
                        $or: [
                          { $gt: [{ $strLenCP: { $ifNull: ['$purchaseOrderId', ''] } }, 0] },
                          { $gt: [{ $strLenCP: { $ifNull: ['$stockMovementId', ''] } }, 0] },
                        ],
                      },
                      { $ifNull: ['$amount', 0] },
                      0,
                    ],
                  },
                },
                salaryExpense: {
                  $sum: {
                    $cond: [
                      { $in: ['$category', ['Salaries', 'Staff Payroll & Commissions']] },
                      { $ifNull: ['$amount', 0] },
                      0,
                    ],
                  },
                },
              },
            },
          ],
          buckets: [
            { $match: { effectiveDate: { $gte: win.currentStart, $lte: win.currentEnd } } },
            { $group: { _id: expBucketExpr, expenses: { $sum: { $ifNull: ['$amount', 0] } } } },
          ],
          categories: [
            {
              $group: {
                _id: { $ifNull: ['$category', 'Miscellaneous'] },
                currentAmount: { $sum: { $cond: [{ $gte: ['$effectiveDate', win.currentStart] }, { $ifNull: ['$amount', 0] }, 0] } },
                prevAmount: { $sum: { $cond: [{ $lt: ['$effectiveDate', win.currentStart] }, { $ifNull: ['$amount', 0] }, 0] } },
              },
            },
            { $sort: { currentAmount: -1, prevAmount: -1 } },
          ],
        },
      },
    ]),

    // 5. Payroll Aggregation (month-scoped, tracks unlinkedNet separately to prevent double counting)
    SalonPayroll.aggregate([
      { $match: { ...payrollFilter, month: { $in: allMonths } } },
      {
        $group: {
          _id: { $cond: [{ $in: ['$month', curMonths] }, 'current', 'previous'] },
          slipsCount: { $sum: 1 },
          paidSlips: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] } },
          draftSlips: { $sum: { $cond: [{ $eq: ['$status', 'draft'] }, 1, 0] } },
          approvedSlips: { $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] } },
          salaryBase: { $sum: { $ifNull: ['$salaryBase', 0] } },
          serviceComm: { $sum: { $ifNull: ['$serviceCommissionEarned', 0] } },
          productComm: { $sum: { $ifNull: ['$productCommissionEarned', 0] } },
          overtimePay: { $sum: { $ifNull: ['$overtimePay', 0] } },
          statutoryTotal: {
            $sum: {
              $add: [
                { $ifNull: ['$epfEmployee', 0] },
                { $ifNull: ['$esicEmployee', 0] },
                { $ifNull: ['$tdsAmount', 0] },
                { $ifNull: ['$professionalTax', 0] },
              ],
            },
          },
          netPayable: { $sum: { $ifNull: ['$netPayable', 0] } },
          unlinkedNetPayable: {
            $sum: {
              $cond: [
                { $eq: [{ $strLenCP: { $ifNull: ['$linkedExpenseId', ''] } }, 0] },
                { $ifNull: ['$netPayable', 0] },
                0,
              ],
            },
          },
        },
      },
    ]),

    // 6. Inventory Snapshot (Current Valuation & Risk ONLY — no fabricated history)
    SalonProduct.aggregate([
      { $match: prodFilter },
      {
        $group: {
          _id: null,
          totalSkus: { $sum: 1 },
          retailSkus: { $sum: { $cond: [{ $eq: ['$category', 'Retail'] }, 1, 0] } },
          backbarSkus: { $sum: { $cond: [{ $eq: ['$category', 'Professional_Supply'] }, 1, 0] } },
          lowStockCount: {
            $sum: { $cond: [{ $lte: ['$stockLevel', { $ifNull: ['$lowStockThreshold', 5] }] }, 1, 0] },
          },
          outOfStockCount: { $sum: { $cond: [{ $lte: ['$stockLevel', 0] }, 1, 0] } },
          retailCostValue: {
            $sum: {
              $cond: [
                { $eq: ['$category', 'Retail'] },
                { $multiply: [{ $ifNull: ['$costPrice', 0] }, { $ifNull: ['$stockLevel', 0] }] },
                0,
              ],
            },
          },
          retailSellingValue: {
            $sum: {
              $cond: [
                { $eq: ['$category', 'Retail'] },
                {
                  $multiply: [
                    { $ifNull: ['$sellingPrice', { $ifNull: ['$price', 0] }] },
                    { $ifNull: ['$stockLevel', 0] },
                  ],
                },
                0,
              ],
            },
          },
          backbarCostValue: {
            $sum: {
              $cond: [
                { $eq: ['$category', 'Professional_Supply'] },
                { $multiply: [{ $ifNull: ['$costPrice', 0] }, { $ifNull: ['$stockLevel', 0] }] },
                0,
              ],
            },
          },
          expiredCount: {
            $sum: {
              $cond: [
                { $and: [{ $ne: ['$expiryDate', null] }, { $lt: ['$expiryDate', istNow] }] },
                1,
                0,
              ],
            },
          },
          expiring30dCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $ne: ['$expiryDate', null] },
                    { $gte: ['$expiryDate', istNow] },
                    { $lte: ['$expiryDate', expiry30Cutoff] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),

    SalonProduct.find({
      ...prodFilter,
      $or: [
        { $expr: { $lte: ['$stockLevel', { $ifNull: ['$lowStockThreshold', 5] }] } },
        { expiryDate: { $lte: expiry30Cutoff } },
      ],
    })
      .sort({ stockLevel: 1 })
      .limit(8)
      .select('name category stockLevel lowStockThreshold expiryDate')
      .lean(),

    // 7. Stock Movements (Period-over-Period)
    SalonStockMovement.aggregate([
      { $match: { ...movFilter, createdAt: { $gte: win.prevStart, $lte: win.currentEnd } } },
      {
        $facet: {
          periods: [
            {
              $group: {
                _id: { $cond: [{ $gte: ['$createdAt', win.currentStart] }, 'current', 'previous'] },
                restockCost: {
                  $sum: {
                    $cond: [
                      { $in: ['$type', ['grn_receipt', 'manual_add', 'opening']] },
                      { $abs: { $ifNull: ['$totalCostImpact', 0] } },
                      0,
                    ],
                  },
                },
                restockUnits: {
                  $sum: {
                    $cond: [
                      { $in: ['$type', ['grn_receipt', 'manual_add', 'opening']] },
                      { $abs: { $ifNull: ['$delta', 0] } },
                      0,
                    ],
                  },
                },
                retailCogs: {
                  $sum: {
                    $cond: [
                      { $eq: ['$type', 'pos_sale'] },
                      { $abs: { $ifNull: ['$totalCostImpact', 0] } },
                      { $cond: [{ $eq: ['$type', 'pos_return'] }, { $multiply: [{ $abs: { $ifNull: ['$totalCostImpact', 0] } }, -1] }, 0] },
                    ],
                  },
                },
                retailUnitsSold: {
                  $sum: { $cond: [{ $eq: ['$type', 'pos_sale'] }, { $abs: { $ifNull: ['$delta', 0] } }, 0] },
                },
                backbarCost: {
                  $sum: {
                    $cond: [
                      { $in: ['$type', ['service_consumption', 'backbar_usage']] },
                      { $abs: { $ifNull: ['$totalCostImpact', 0] } },
                      0,
                    ],
                  },
                },
                shrinkageCost: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $in: ['$type', ['audit_adjustment', 'wastage', 'manual_deduct']] },
                          { $lt: ['$totalCostImpact', 0] },
                        ],
                      },
                      { $abs: { $ifNull: ['$totalCostImpact', 0] } },
                      0,
                    ],
                  },
                },
              },
            },
          ],
          buckets: [
            { $match: { createdAt: { $gte: win.currentStart, $lte: win.currentEnd } } },
            {
              $group: {
                _id: movBucketExpr,
                restocked: {
                  $sum: {
                    $cond: [
                      { $in: ['$type', ['grn_receipt', 'manual_add', 'opening']] },
                      { $abs: { $ifNull: ['$totalCostImpact', 0] } },
                      0,
                    ],
                  },
                },
                consumed: {
                  $sum: {
                    $cond: [
                      { $in: ['$type', ['pos_sale', 'service_consumption', 'backbar_usage']] },
                      { $abs: { $ifNull: ['$totalCostImpact', 0] } },
                      0,
                    ],
                  },
                },
              },
            },
          ],
        },
      },
    ]),

    // 8. Purchase Orders (Period + Open Snapshot)
    SalonPurchaseOrder.aggregate([
      { $match: { ...poFilter, status: { $ne: 'cancelled' } } },
      {
        $facet: {
          periods: [
            { $match: { createdAt: { $gte: win.prevStart, $lte: win.currentEnd } } },
            {
              $group: {
                _id: { $cond: [{ $gte: ['$createdAt', win.currentStart] }, 'current', 'previous'] },
                poCount: { $sum: 1 },
                poValue: { $sum: { $ifNull: ['$totalAmount', 0] } },
                receivedCount: { $sum: { $cond: [{ $eq: ['$status', 'received'] }, 1, 0] } },
              },
            },
          ],
          openSnapshot: [
            { $match: { status: { $in: ['draft', 'ordered', 'partially_received'] } } },
            {
              $group: {
                _id: null,
                openCount: { $sum: 1 },
                openValue: { $sum: { $ifNull: ['$totalAmount', 0] } },
                overdueCount: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $in: ['$status', ['ordered', 'partially_received']] },
                          { $ne: ['$expectedDeliveryDate', null] },
                          { $lt: ['$expectedDeliveryDate', istNow] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
          ],
        },
      },
    ]),

    // 9. Completed Stock Audits
    SalonStockAudit.aggregate([
      {
        $match: {
          ...auditFilter,
          status: 'completed',
          completedAt: { $gte: win.prevStart, $lte: win.currentEnd },
        },
      },
      {
        $group: {
          _id: { $cond: [{ $gte: ['$completedAt', win.currentStart] }, 'current', 'previous'] },
          auditCount: { $sum: 1 },
          varianceUnits: { $sum: { $abs: { $ifNull: ['$totalVarianceUnits', 0] } } },
          varianceValue: { $sum: { $abs: { $ifNull: ['$totalVarianceValue', 0] } } },
        },
      },
    ]),
  ]);

  const byPeriod = (rows: any[] | undefined, key: 'current' | 'previous') =>
    (rows || []).find((r) => r?._id === key) || {};

  const invFacet = invAggArr[0] || {};
  const invCur = byPeriod(invFacet.periods, 'current');
  const invPrev = byPeriod(invFacet.periods, 'previous');

  const apptFacet = apptAggArr[0] || {};
  const apptCur = byPeriod(apptFacet.periods, 'current');
  const apptPrev = byPeriod(apptFacet.periods, 'previous');

  const waitCur = byPeriod(waitAggArr, 'current');
  const waitPrev = byPeriod(waitAggArr, 'previous');

  const expFacet = expAggArr[0] || {};
  const expCur = byPeriod(expFacet.periods, 'current');
  const expPrev = byPeriod(expFacet.periods, 'previous');

  const payCur = byPeriod(payrollAggArr, 'current');
  const payPrev = byPeriod(payrollAggArr, 'previous');

  const movFacet = movAggArr[0] || {};
  const movCur = byPeriod(movFacet.periods, 'current');
  const movPrev = byPeriod(movFacet.periods, 'previous');

  const prodSnap = prodSnapshotArr[0] || {};
  const poFacet = poAggArr[0] || {};
  const poCur = byPeriod(poFacet.periods, 'current');
  const poPrev = byPeriod(poFacet.periods, 'previous');
  const poOpenSnap = (poFacet.openSnapshot || [])[0] || {};

  const auditCur = byPeriod(auditAggArr, 'current');
  const auditPrev = byPeriod(auditAggArr, 'previous');

  // Accrual COGS & Non-Double-Counted Operating Expense calculations
  const movCurCogs = Math.max(0, Number(movCur.retailCogs || 0)) + Number(movCur.backbarCost || 0);
  const movPrevCogs = Math.max(0, Number(movPrev.retailCogs || 0)) + Number(movPrev.backbarCost || 0);

  const curExpensesTotal = Number(expCur.total || 0);
  const prevExpensesTotal = Number(expPrev.total || 0);
  const curEffectiveOpEx =
    Math.max(0, curExpensesTotal - Number(expCur.invAssetOutlay || 0)) + movCurCogs;
  const prevEffectiveOpEx =
    Math.max(0, prevExpensesTotal - Number(expPrev.invAssetOutlay || 0)) + movPrevCogs;

  const curRevenue = Number(invCur.paidRevenue || 0);
  const prevRevenue = Number(invPrev.paidRevenue || 0);
  const curNetProfit = curRevenue - curEffectiveOpEx;
  const prevNetProfit = prevRevenue - prevEffectiveOpEx;
  const curAvgTicket = Number(invCur.paidCount || 0) > 0 ? Math.round(curRevenue / Number(invCur.paidCount)) : 0;
  const prevAvgTicket = Number(invPrev.paidCount || 0) > 0 ? Math.round(prevRevenue / Number(invPrev.paidCount)) : 0;

  const priorLabel = scopeNoun(win.scope);
  const sections: ReportSection[] = [];

  // SECTION 1: Overview Revenue & Cashflow
  if (sectionsToInclude.includes('overview_revenue')) {
    const revBucketMap = new Map<number, number>();
    for (const b of invFacet.buckets || []) {
      if (typeof b._id === 'number' && b._id >= 0) revBucketMap.set(b._id, Math.round(Number(b.revenue || 0)));
    }
    const expBucketMap = new Map<number, number>();
    for (const b of expFacet.buckets || []) {
      if (typeof b._id === 'number' && b._id >= 0) expBucketMap.set(b._id, Math.round(Number(b.expenses || 0)));
    }
    const revExpChartData = win.buckets.map((b, idx) => ({
      bucket: b.label,
      revenue: revBucketMap.get(idx) || 0,
      expenses: expBucketMap.get(idx) || 0,
    }));

    const tenderChartData = (invFacet.tenders || []).map((t: any) => ({
      mode: String(t._id || 'cash').replace(/_/g, ' ').toUpperCase(),
      amount: Math.round(Number(t.amount || 0)),
      bills: Number(t.count || 0),
    }));

    const curDiscountsRefunds = Number(invCur.discountTotal || 0) + Number(invCur.refundedAmount || 0);
    const prevDiscountsRefunds = Number(invPrev.discountTotal || 0) + Number(invPrev.refundedAmount || 0);

    const narratives: string[] = [
      describeComparisonSentence({
        subject: 'Settled revenue',
        current: curRevenue,
        previous: prevRevenue,
        kind: 'currency',
        priorLabel,
      }),
      describeComparisonSentence({
        subject: 'Average ticket size',
        current: curAvgTicket,
        previous: prevAvgTicket,
        kind: 'currency',
        priorLabel,
      }),
      describeComparisonSentence({
        subject: 'Net operating profit (revenue minus accrual-adjusted operating expenses, without double-counting stock purchases or linked payroll payouts)',
        current: curNetProfit,
        previous: prevNetProfit,
        kind: 'currency',
        priorLabel,
      }),
      `Collected GST on settled bills totaled ${formatInr(invCur.gstTotal || 0)}; pending unpaid bills stood at ${formatInr(invCur.pendingDues || 0)} across ${formatCount(invCur.pendingCount || 0)} invoice(s), while discounts and refunds totaled ${formatInr(curDiscountsRefunds)} versus ${formatInr(prevDiscountsRefunds)} in ${priorLabel}.`,
    ];

    sections.push({
      id: 'overview_revenue',
      title: 'Revenue, Cashflow & Billing',
      subtitle: 'Settled invoices (excluding drafts and cancelled bills), GST collected, tender mix, and operating margin',
      narratives,
      kpis: [
        buildKpiDelta({ id: 'rev_settled', label: 'Settled Revenue', currentValue: curRevenue, previousValue: prevRevenue, kind: 'currency' }),
        buildKpiDelta({ id: 'rev_net_profit', label: 'Net Operating Profit', currentValue: curNetProfit, previousValue: prevNetProfit, kind: 'currency' }),
        buildKpiDelta({ id: 'rev_avg_ticket', label: 'Average Ticket Size', currentValue: curAvgTicket, previousValue: prevAvgTicket, kind: 'currency' }),
        buildKpiDelta({ id: 'rev_gst', label: 'GST Collected', currentValue: Number(invCur.gstTotal || 0), previousValue: Number(invPrev.gstTotal || 0), kind: 'currency' }),
        buildKpiDelta({ id: 'rev_pending', label: 'Pending Invoice Dues', currentValue: Number(invCur.pendingDues || 0), previousValue: Number(invPrev.pendingDues || 0), kind: 'currency' }),
      ],
      charts: [
        {
          id: 'chart_rev_vs_exp',
          title: 'Revenue vs Operating Expenses by Period Bucket',
          kind: 'grouped_bar',
          valueFormat: 'currency',
          data: revExpChartData,
          seriesKeys: [
            { key: 'revenue', label: 'Settled Revenue', color: '#0f766e' },
            { key: 'expenses', label: 'Operating Expenses', color: '#e11d48' },
          ],
        },
        ...(tenderChartData.length > 0
          ? [
              {
                id: 'chart_tenders',
                title: 'Payment Tender Distribution',
                kind: 'horizontal_bar' as const,
                valueFormat: 'currency' as const,
                data: tenderChartData,
                seriesKeys: [{ key: 'amount', label: 'Settled Amount', color: '#2563eb' }],
              },
            ]
          : []),
      ],
    });
  }

  // SECTION 2: Schedule & Chair Utilization
  if (sectionsToInclude.includes('schedule')) {
    const curTotalAppts = Number(apptCur.total || 0);
    const prevTotalAppts = Number(apptPrev.total || 0);
    const curCompleted = Number(apptCur.completed || 0);
    const prevCompleted = Number(apptPrev.completed || 0);
    const curLost = Number(apptCur.cancelled || 0) + Number(apptCur.noShow || 0);
    const prevLost = Number(apptPrev.cancelled || 0) + Number(apptPrev.noShow || 0);
    const curLossRate = curTotalAppts > 0 ? Number(((curLost / curTotalAppts) * 100).toFixed(1)) : 0;
    const prevLossRate = prevTotalAppts > 0 ? Number(((prevLost / prevTotalAppts) * 100).toFixed(1)) : 0;

    const apptBucketMap = new Map<number, { completed: number; lost: number }>();
    for (const b of apptFacet.buckets || []) {
      if (typeof b._id === 'number' && b._id >= 0) {
        apptBucketMap.set(b._id, {
          completed: Number(b.completed || 0),
          lost: Number(b.cancelledOrNoShow || 0),
        });
      }
    }
    const scheduleTrend = win.buckets.map((b, idx) => ({
      bucket: b.label,
      completed: apptBucketMap.get(idx)?.completed || 0,
      cancelledOrNoShow: apptBucketMap.get(idx)?.lost || 0,
    }));

    const topServiceChartData = (apptFacet.topServices || []).map((s: any) => ({
      service: String(s._id || 'Service').slice(0, 26),
      current: Number(s.currentCount || 0),
      previous: Number(s.prevCount || 0),
    }));

    const topService = (apptFacet.topServices || [])[0];
    const narratives: string[] = [
      describeComparisonSentence({
        subject: 'Completed appointments',
        current: curCompleted,
        previous: prevCompleted,
        kind: 'count',
        unitLabel: 'visits',
        priorLabel,
      }),
      describeComparisonSentence({
        subject: 'Cancelled and no-show bookings',
        current: curLost,
        previous: prevLost,
        kind: 'count',
        unitLabel: 'slots',
        priorLabel,
      }),
      `Walk-in waitlist conversions totaled ${formatCount(waitCur.seated || 0)} seated guests out of ${formatCount(waitCur.total || 0)} entries (compared to ${formatCount(waitPrev.seated || 0)} seated in ${priorLabel}).${Number(apptCur.unbilledCompleted || 0) > 0 ? ` ${formatCount(apptCur.unbilledCompleted)} completed appointment(s) from this window remain unbilled.` : ''}`,
      ...(topService
        ? [
            `Top booked service was ${topService._id} with ${formatCount(topService.currentCount || 0)} booking(s) versus ${formatCount(topService.prevCount || 0)} in ${priorLabel}.`,
          ]
        : []),
    ];

    sections.push({
      id: 'schedule',
      title: 'Schedule & Chair Fulfillment',
      subtitle: 'Appointment throughput, cancellation/no-show trend, service demand, and stylist fulfillment',
      narratives,
      kpis: [
        buildKpiDelta({ id: 'sch_total', label: 'Scheduled Bookings', currentValue: curTotalAppts, previousValue: prevTotalAppts, kind: 'count' }),
        buildKpiDelta({ id: 'sch_done', label: 'Completed Visits', currentValue: curCompleted, previousValue: prevCompleted, kind: 'count' }),
        buildKpiDelta({ id: 'sch_lost_rate', label: 'Cancel / No-Show Rate', currentValue: curLossRate, previousValue: prevLossRate, kind: 'percent' }),
        buildKpiDelta({ id: 'sch_wait_seated', label: 'Waitlist Seated', currentValue: Number(waitCur.seated || 0), previousValue: Number(waitPrev.seated || 0), kind: 'count' }),
      ],
      charts: [
        {
          id: 'chart_sched_trend',
          title: 'Completed vs Cancelled & No-Show Slots',
          kind: 'grouped_bar',
          valueFormat: 'number',
          data: scheduleTrend,
          seriesKeys: [
            { key: 'completed', label: 'Completed', color: '#0f766e' },
            { key: 'cancelledOrNoShow', label: 'Cancelled / No-Show', color: '#f43f5e' },
          ],
        },
        ...(topServiceChartData.length > 0
          ? [
              {
                id: 'chart_top_services',
                title: 'Top Booked Treatments (Current vs Prior)',
                kind: 'horizontal_bar' as const,
                valueFormat: 'number' as const,
                data: topServiceChartData,
                seriesKeys: [
                  { key: 'current', label: 'Current Period', color: '#0d9488' },
                  { key: 'previous', label: 'Prior Period', color: '#94a3b8' },
                ],
              },
            ]
          : []),
      ],
      table:
        (apptFacet.topStylists || []).length > 0
          ? {
              columns: [
                { key: 'stylist', label: 'Stylist', align: 'left' },
                { key: 'completed', label: 'Completed', align: 'right' },
                { key: 'cancelled', label: 'Cancel / No-Show', align: 'right' },
                { key: 'value', label: 'Scheduled Value', align: 'right' },
              ],
              rows: (apptFacet.topStylists || []).map((st: any) => ({
                stylist: String(st._id || 'Stylist'),
                completed: Number(st.completed || 0),
                cancelled: Number(st.cancelled || 0),
                value: formatInr(st.estValue || 0),
              })),
            }
          : undefined,
    });
  }

  // SECTION 3: Operating Expenses
  if (sectionsToInclude.includes('expenses')) {
    const categories = expFacet.categories || [];
    const expChartData = categories.slice(0, 8).map((c: any) => ({
      category: String(c._id || 'Miscellaneous'),
      current: Math.round(Number(c.currentAmount || 0)),
      previous: Math.round(Number(c.prevAmount || 0)),
    }));

    let biggestIncrease: { name: string; diff: number } | null = null;
    let biggestDecrease: { name: string; diff: number } | null = null;
    for (const c of categories) {
      const diff = Number(c.currentAmount || 0) - Number(c.prevAmount || 0);
      const name = String(c._id || 'Miscellaneous');
      if (diff > 0 && (!biggestIncrease || diff > biggestIncrease.diff)) biggestIncrease = { name, diff };
      if (diff < 0 && (!biggestDecrease || diff < biggestDecrease.diff)) biggestDecrease = { name, diff };
    }

    const curExpRatioPct = curRevenue > 0 ? Number(((curExpensesTotal / curRevenue) * 100).toFixed(1)) : 0;
    const prevExpRatioPct = prevRevenue > 0 ? Number(((prevExpensesTotal / prevRevenue) * 100).toFixed(1)) : 0;

    const narratives: string[] = [
      describeComparisonSentence({
        subject: 'Recorded operating expenses',
        current: curExpensesTotal,
        previous: prevExpensesTotal,
        kind: 'currency',
        priorLabel,
      }),
      ...(categories.length > 0
        ? [
            `Largest expense head was ${categories[0]._id} at ${formatInr(categories[0].currentAmount || 0)} (versus ${formatInr(categories[0].prevAmount || 0)} in ${priorLabel}).`,
          ]
        : []),
      ...(biggestIncrease || biggestDecrease
        ? [
            [
              biggestIncrease ? `${biggestIncrease.name} rose the most (+${formatInr(biggestIncrease.diff)})` : null,
              biggestDecrease ? `${biggestDecrease.name} decreased the most (-${formatInr(Math.abs(biggestDecrease.diff))})` : null,
            ]
              .filter(Boolean)
              .join(', while ') + '.',
          ]
        : []),
      `Paid vendor/operating outflows settled at ${formatInr(expCur.paidTotal || 0)}, with ${formatInr(expCur.pendingTotal || 0)} still marked pending.`,
    ];

    sections.push({
      id: 'expenses',
      title: 'Operating Expenses',
      subtitle: 'Category spend deltas, settled vs pending payables, and expense-to-revenue ratio',
      narratives,
      kpis: [
        buildKpiDelta({ id: 'exp_total', label: 'Total Operating Spend', currentValue: curExpensesTotal, previousValue: prevExpensesTotal, kind: 'currency' }),
        buildKpiDelta({ id: 'exp_ratio', label: 'Spend % of Revenue', currentValue: curExpRatioPct, previousValue: prevExpRatioPct, kind: 'percent' }),
        buildKpiDelta({ id: 'exp_paid', label: 'Settled Expenses', currentValue: Number(expCur.paidTotal || 0), previousValue: Number(expPrev.paidTotal || 0), kind: 'currency' }),
        buildKpiDelta({ id: 'exp_pending', label: 'Pending Payables', currentValue: Number(expCur.pendingTotal || 0), previousValue: Number(expPrev.pendingTotal || 0), kind: 'currency' }),
      ],
      charts:
        expChartData.length > 0
          ? [
              {
                id: 'chart_exp_categories',
                title: 'Expense Categories (Current vs Prior Period)',
                kind: 'horizontal_bar',
                valueFormat: 'currency',
                data: expChartData,
                seriesKeys: [
                  { key: 'current', label: 'Current Period', color: '#e11d48' },
                  { key: 'previous', label: 'Prior Period', color: '#94a3b8' },
                ],
              },
            ]
          : [],
      table:
        categories.length > 0
          ? {
              columns: [
                { key: 'category', label: 'Category', align: 'left' },
                { key: 'current', label: 'Current', align: 'right' },
                { key: 'previous', label: 'Previous', align: 'right' },
                { key: 'variance', label: 'Variance', align: 'right' },
              ],
              rows: categories.map((c: any) => {
                const curA = Math.round(Number(c.currentAmount || 0));
                const prevA = Math.round(Number(c.prevAmount || 0));
                const diff = curA - prevA;
                const pct = computePctDelta(curA, prevA);
                return {
                  category: String(c._id || 'Miscellaneous'),
                  current: formatInr(curA),
                  previous: formatInr(prevA),
                  variance: `${diff >= 0 ? '+' : '-'}${formatInr(Math.abs(diff)).replace('₹', '₹')}${pct !== null ? ` (${pct >= 0 ? '+' : ''}${pct}%)` : ''}`,
                };
              }),
            }
          : undefined,
    });
  }

  // SECTION 4: Salaries & Payroll
  if (sectionsToInclude.includes('payroll')) {
    const curNetPay = Number(payCur.netPayable || 0);
    const prevNetPay = Number(payPrev.netPayable || 0);
    const curComm = Number(payCur.serviceComm || 0) + Number(payCur.productComm || 0);
    const prevComm = Number(payPrev.serviceComm || 0) + Number(payPrev.productComm || 0);
    const curBase = Number(payCur.salaryBase || 0);
    const prevBase = Number(payPrev.salaryBase || 0);

    const payrollChartData = [
      { component: 'Fixed Base', current: Math.round(curBase), previous: Math.round(prevBase) },
      { component: 'Commissions', current: Math.round(curComm), previous: Math.round(prevComm) },
      { component: 'Overtime', current: Math.round(Number(payCur.overtimePay || 0)), previous: Math.round(Number(payPrev.overtimePay || 0)) },
      { component: 'Statutories', current: Math.round(Number(payCur.statutoryTotal || 0)), previous: Math.round(Number(payPrev.statutoryTotal || 0)) },
    ];

    const scopeNote =
      win.scope === 'week'
        ? `Note: Salon payroll slips are reconciled monthly (${curMonths.join(', ')} compared to ${prevMonths.join(', ')}).`
        : `Payroll cycle comparison spans ${curMonths.join(', ')} against ${prevMonths.join(', ')}.`;

    const narratives: string[] = [
      scopeNote,
      describeComparisonSentence({
        subject: 'Total net payroll pool',
        current: curNetPay,
        previous: prevNetPay,
        kind: 'currency',
        priorLabel: `the earlier cycle (${prevMonths.join(', ')})`,
      }),
      describeComparisonSentence({
        subject: 'Service and retail commissions earned',
        current: curComm,
        previous: prevComm,
        kind: 'currency',
        priorLabel: `the earlier cycle`,
      }),
      `Out of ${formatCount(payCur.slipsCount || 0)} payroll slip(s) in the active cycle, ${formatCount(payCur.paidSlips || 0)} are paid, ${formatCount(payCur.approvedSlips || 0)} approved, and ${formatCount(payCur.draftSlips || 0)} remain in draft.`,
    ];

    sections.push({
      id: 'payroll',
      title: 'Salaries, Commissions & Payroll',
      subtitle: 'Monthly salary base, service/retail commissions, statutory deductions, and payout status',
      narratives,
      kpis: [
        buildKpiDelta({ id: 'pay_net', label: 'Net Payroll Pool', currentValue: curNetPay, previousValue: prevNetPay, kind: 'currency' }),
        buildKpiDelta({ id: 'pay_base', label: 'Fixed Salary Base', currentValue: curBase, previousValue: prevBase, kind: 'currency' }),
        buildKpiDelta({ id: 'pay_comm', label: 'Total Commissions', currentValue: curComm, previousValue: prevComm, kind: 'currency' }),
        buildKpiDelta({ id: 'pay_paid_slips', label: 'Paid Payslips', currentValue: Number(payCur.paidSlips || 0), previousValue: Number(payPrev.paidSlips || 0), kind: 'count' }),
      ],
      charts: [
        {
          id: 'chart_payroll_comp',
          title: 'Payroll Composition (Active Cycle vs Earlier Cycle)',
          kind: 'grouped_bar',
          valueFormat: 'currency',
          data: payrollChartData,
          seriesKeys: [
            { key: 'current', label: 'Active Cycle', color: '#0284c7' },
            { key: 'previous', label: 'Earlier Cycle', color: '#94a3b8' },
          ],
        },
      ],
    });
  }

  // SECTION 5: Consolidated Inventory & Stock Health (3 Distinct Sub-Sections in One Page)
  if (sectionsToInclude.includes('inventory')) {
    const retailCostVal = Math.round(Number(prodSnap.retailCostValue || 0));
    const retailSellVal = Math.round(Number(prodSnap.retailSellingValue || 0));
    const backbarCostVal = Math.round(Number(prodSnap.backbarCostValue || 0));
    const totalCostCapital = retailCostVal + backbarCostVal;
    const retailMarginPct =
      retailSellVal > 0 ? Number((((retailSellVal - retailCostVal) / retailSellVal) * 100).toFixed(1)) : 0;

    const movBucketMap = new Map<number, { restocked: number; consumed: number }>();
    for (const b of movFacet.buckets || []) {
      if (typeof b._id === 'number' && b._id >= 0) {
        movBucketMap.set(b._id, {
          restocked: Math.round(Number(b.restocked || 0)),
          consumed: Math.round(Number(b.consumed || 0)),
        });
      }
    }
    const movTrendChart = win.buckets.map((b, idx) => ({
      bucket: b.label,
      restocked: movBucketMap.get(idx)?.restocked || 0,
      consumed: movBucketMap.get(idx)?.consumed || 0,
    }));

    const curPoVal = Number(poCur.poValue || 0);
    const prevPoVal = Number(poPrev.poValue || 0);
    const curAuditVar = Number(auditCur.varianceValue || 0);
    const prevAuditVar = Number(auditPrev.varianceValue || 0);

    sections.push({
      id: 'inventory',
      title: 'Inventory, Consumption & Procurement',
      subtitle: 'Multi-section stock report covering live shelf valuation, period stock movements, purchase orders, expiry, and audits',
      narratives: [
        `Live inventory currently holds ${formatCount(prodSnap.totalSkus || 0)} active SKUs (${formatCount(prodSnap.retailSkus || 0)} Retail and ${formatCount(prodSnap.backbarSkus || 0)} Backbar) totaling ${formatInr(totalCostCapital)} at cost.`,
        describeComparisonSentence({
          subject: 'POS retail COGS & backbar consumption value',
          current: movCurCogs,
          previous: movPrevCogs,
          kind: 'currency',
          priorLabel,
        }),
      ],
      kpis: [
        buildKpiDelta({ id: 'inv_capital', label: 'Current Stock Cost Capital', currentValue: totalCostCapital, previousValue: null, kind: 'currency', isSnapshot: true }),
        buildKpiDelta({ id: 'inv_cogs_outflow', label: 'Period Retail + Backbar COGS', currentValue: movCurCogs, previousValue: movPrevCogs, kind: 'currency' }),
        buildKpiDelta({ id: 'inv_restock', label: 'Period Restock Value', currentValue: Number(movCur.restockCost || 0), previousValue: Number(movPrev.restockCost || 0), kind: 'currency' }),
        buildKpiDelta({ id: 'inv_low_skus', label: 'Low / Out-of-Stock SKUs', currentValue: Number(prodSnap.lowStockCount || 0), previousValue: null, kind: 'count', isSnapshot: true }),
      ],
      charts: [],
      subsections: [
        {
          id: 'inv_sub_valuation',
          title: '5A. Current Valuation & Shelf Split',
          badgeText: 'Current Snapshot',
          narratives: [
            `Current retail shelf inventory carries ${formatInr(retailSellVal)} in selling value against ${formatInr(retailCostVal)} in cost (${retailMarginPct}% potential gross margin).`,
            `Backbar professional supply holds ${formatInr(backbarCostVal)} at cost; ${formatCount(prodSnap.lowStockCount || 0)} SKU(s) sit at or below reorder threshold, including ${formatCount(prodSnap.outOfStockCount || 0)} completely out of stock.`,
          ],
          kpis: [
            buildKpiDelta({ id: 'inv_snap_retail', label: 'Retail Stock Cost', currentValue: retailCostVal, previousValue: null, kind: 'currency', isSnapshot: true }),
            buildKpiDelta({ id: 'inv_snap_backbar', label: 'Backbar Stock Cost', currentValue: backbarCostVal, previousValue: null, kind: 'currency', isSnapshot: true }),
            buildKpiDelta({ id: 'inv_snap_margin', label: 'Potential Retail Margin', currentValue: retailMarginPct, previousValue: null, kind: 'percent', isSnapshot: true }),
            buildKpiDelta({ id: 'inv_snap_oos', label: 'Out-of-Stock SKUs', currentValue: Number(prodSnap.outOfStockCount || 0), previousValue: null, kind: 'count', isSnapshot: true }),
          ],
          table:
            lowStockAlertRows.length > 0
              ? {
                  columns: [
                    { key: 'name', label: 'SKU Requiring Attention', align: 'left' },
                    { key: 'category', label: 'Type', align: 'left' },
                    { key: 'stock', label: 'Current / Threshold', align: 'right' },
                  ],
                  rows: lowStockAlertRows.map((p: any) => ({
                    name: String(p.name || 'SKU'),
                    category: p.category === 'Professional_Supply' ? 'Backbar' : 'Retail',
                    stock: `${Number(p.stockLevel || 0)} / ${Number(p.lowStockThreshold || 5)}`,
                  })),
                }
              : undefined,
        },
        {
          id: 'inv_sub_movements',
          title: '5B. Stock Movements & Consumption',
          badgeText: 'Period vs Prior',
          narratives: [
            describeComparisonSentence({
              subject: 'GRN & stock restock inflow value',
              current: Number(movCur.restockCost || 0),
              previous: Number(movPrev.restockCost || 0),
              kind: 'currency',
              priorLabel,
            }),
            describeComparisonSentence({
              subject: 'Retail POS COGS value',
              current: Number(movCur.retailCogs || 0),
              previous: Number(movPrev.retailCogs || 0),
              kind: 'currency',
              priorLabel,
            }),
            describeComparisonSentence({
              subject: 'Treatment backbar consumption cost',
              current: Number(movCur.backbarCost || 0),
              previous: Number(movPrev.backbarCost || 0),
              kind: 'currency',
              priorLabel,
            }),
          ],
          kpis: [
            buildKpiDelta({ id: 'mov_restock', label: 'Restock Inflow Cost', currentValue: Number(movCur.restockCost || 0), previousValue: Number(movPrev.restockCost || 0), kind: 'currency' }),
            buildKpiDelta({ id: 'mov_retail_cogs', label: 'Retail POS COGS', currentValue: Number(movCur.retailCogs || 0), previousValue: Number(movPrev.retailCogs || 0), kind: 'currency' }),
            buildKpiDelta({ id: 'mov_backbar', label: 'Backbar Usage Cost', currentValue: Number(movCur.backbarCost || 0), previousValue: Number(movPrev.backbarCost || 0), kind: 'currency' }),
            buildKpiDelta({ id: 'mov_shrinkage', label: 'Audit / Shrinkage Impact', currentValue: Number(movCur.shrinkageCost || 0), previousValue: Number(movPrev.shrinkageCost || 0), kind: 'currency' }),
          ],
          charts: [
            {
              id: 'chart_inv_movements',
              title: 'Stock Restocks vs Retail/Backbar Consumption Value',
              kind: 'grouped_bar',
              valueFormat: 'currency',
              data: movTrendChart,
              seriesKeys: [
                { key: 'restocked', label: 'Restock Inflow', color: '#0f766e' },
                { key: 'consumed', label: 'POS + Backbar Outflow', color: '#f59e0b' },
              ],
            },
          ],
        },
        {
          id: 'inv_sub_procurement',
          title: '5C. Purchase Orders, Expiry Risk & Audits',
          badgeText: 'Period + Live Open POs',
          narratives: [
            describeComparisonSentence({
              subject: 'Purchase orders raised value',
              current: curPoVal,
              previous: prevPoVal,
              kind: 'currency',
              priorLabel,
            }),
            `Currently ${formatCount(poOpenSnap.openCount || 0)} purchase order(s) remain open worth ${formatInr(poOpenSnap.openValue || 0)} (${formatCount(poOpenSnap.overdueCount || 0)} overdue). Stock expiry checks show ${formatCount(prodSnap.expiredCount || 0)} expired SKU(s) and ${formatCount(prodSnap.expiring30dCount || 0)} expiring within 30 days.`,
            describeComparisonSentence({
              subject: 'Completed stock audit variance value',
              current: curAuditVar,
              previous: prevAuditVar,
              kind: 'currency',
              priorLabel,
            }),
          ],
          kpis: [
            buildKpiDelta({ id: 'po_raised', label: 'Period POs Value', currentValue: curPoVal, previousValue: prevPoVal, kind: 'currency' }),
            buildKpiDelta({ id: 'po_open', label: 'Open PO Exposure', currentValue: Number(poOpenSnap.openValue || 0), previousValue: null, kind: 'currency', isSnapshot: true }),
            buildKpiDelta({ id: 'inv_expiry_risk', label: 'Expired + <=30d SKUs', currentValue: Number(prodSnap.expiredCount || 0) + Number(prodSnap.expiring30dCount || 0), previousValue: null, kind: 'count', isSnapshot: true }),
            buildKpiDelta({ id: 'audit_var', label: 'Audit Variance Value', currentValue: curAuditVar, previousValue: prevAuditVar, kind: 'currency' }),
          ],
        },
      ],
    });
  }

  const payload: VerticalReportPayload = {
    vertical: 'salon',
    businessName: params.businessName || branchSettings?.branchName || 'Salon & Spa',
    branchId: normalizedBranch,
    branchName: branchSettings?.branchName || (normalizedBranch === 'main' ? 'Main Branch' : normalizedBranch),
    scope: win.scope,
    periodLabel: win.periodLabel,
    previousPeriodLabel: win.previousPeriodLabel,
    anchorDate: win.anchorDate,
    generatedAt: new Date().toISOString(),
    sections,
  };

  setInMemoryCache(cacheKey, payload);
  if (isRedisAvailable()) {
    void cacheSet(`salon:report:${cacheKey}`, payload, REPORT_CACHE_TTL_SEC).catch(() => {});
  }

  return payload;
}
