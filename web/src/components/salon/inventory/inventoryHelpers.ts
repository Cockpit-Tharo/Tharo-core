import {
  SalonProduct,
  SalonPurchaseOrderStatus,
  SalonStockMovementType,
} from '@/types/salon';

export const DEFAULT_INVENTORY_CATEGORIES = [
  'Hair Care',
  'Color & Developer',
  'Skin & Facial',
  'Wax & Depilatory',
  'Nails & Lashes',
  'Sanitization & Tools',
  "Men's Grooming",
];

export const UNIT_OF_MEASURE_OPTIONS = [
  { value: 'pcs', label: 'Pieces (pcs)' },
  { value: 'bottle', label: 'Bottles' },
  { value: 'tube', label: 'Tubes' },
  { value: 'box', label: 'Boxes' },
  { value: 'pack', label: 'Packs' },
  { value: 'ml', label: 'Milliliters (ml)' },
  { value: 'g', label: 'Grams (g)' },
] as const;

export const GST_RATE_OPTIONS = [
  { value: '0', label: '0%' },
  { value: '5', label: '5%' },
  { value: '12', label: '12%' },
  { value: '18', label: '18%' },
  { value: '28', label: '28%' },
] as const;

export const PAYMENT_TERM_OPTIONS = [
  { value: 'immediate', label: 'Immediate / COD' },
  { value: 'net_7', label: 'Net 7 Days' },
  { value: 'net_15', label: 'Net 15 Days' },
  { value: 'net_30', label: 'Net 30 Days' },
] as const;

export const AUDIT_REASON_OPTIONS = [
  'Matched',
  'Spillage / Over-mixing',
  'Unlogged Backbar Use',
  'Damaged / Broken',
  'Expired Write-Off',
  'Missing / Shrinkage',
  'Counting Correction',
] as const;

export const USAGE_REASON_OPTIONS = [
  'Service Treatment Consumption',
  'Color Bowl Mixing',
  'Spillage / Over-mixing',
  'Damaged / Leaked Unit',
  'Expired Product Write-Off',
  'Tester / Client Sample',
  'Salon Hygiene & Sanitization',
] as const;

export function formatInr(amount: number | undefined | null): string {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return `₹${Math.round(safe).toLocaleString('en-IN')}`;
}

export function formatShortDate(dateValue?: string | Date | null): string {
  if (!dateValue) return '—';
  const d = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateValue?: string | Date | null): string {
  if (!dateValue) return '—';
  const d = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} · ${d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export function getStockVisualMeta(stockLevel: number, lowStockThreshold: number, parLevel?: number) {
  const qty = Math.max(0, Number(stockLevel || 0));
  const threshold = Math.max(0, Number(lowStockThreshold ?? 5));
  const par = Math.max(threshold * 2, Number(parLevel || 0), 10);
  const fillPct = qty === 0 ? 0 : Math.min(100, Math.round((qty / par) * 100));

  if (qty === 0) {
    return {
      tier: 'out' as const,
      label: 'Out of Stock',
      fillPct: 0,
      par,
      badgeCls:
        'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/12 dark:text-rose-300 dark:border-rose-500/25',
      barCls: 'bg-rose-500',
      textCls: 'text-rose-600 dark:text-rose-400',
    };
  }
  if (qty <= threshold) {
    return {
      tier: 'low' as const,
      label: 'Low Stock',
      fillPct: Math.max(8, fillPct),
      par,
      badgeCls:
        'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/12 dark:text-amber-300 dark:border-amber-500/25',
      barCls: 'bg-amber-500',
      textCls: 'text-amber-700 dark:text-amber-400',
    };
  }
  return {
    tier: 'healthy' as const,
    label: 'In Stock',
    fillPct: Math.max(12, fillPct),
    par,
    badgeCls:
      'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.06] dark:text-emerald-300 dark:border-white/[0.1]',
    barCls: 'bg-teal-600 dark:bg-teal-500',
    textCls: 'text-slate-900 dark:text-white',
  };
}

export function getExpiryMeta(expiryDate?: string | null) {
  if (!expiryDate) return null;
  const expMs = new Date(expiryDate).getTime();
  if (Number.isNaN(expMs)) return null;
  const daysLeft = Math.ceil((expMs - Date.now()) / (24 * 60 * 60 * 1000));
  if (daysLeft < 0) {
    return {
      status: 'expired' as const,
      label: `Expired ${Math.abs(daysLeft)}d ago`,
      cls: 'text-rose-700 bg-rose-50 border-rose-200/80 dark:bg-rose-500/12 dark:text-rose-300 dark:border-rose-500/25',
    };
  }
  if (daysLeft <= 30) {
    return {
      status: 'soon' as const,
      label: `Exp in ${daysLeft}d`,
      cls: 'text-amber-800 bg-amber-50 border-amber-200/80 dark:bg-amber-500/12 dark:text-amber-300 dark:border-amber-500/25',
    };
  }
  return {
    status: 'ok' as const,
    label: formatShortDate(expiryDate),
    cls: 'text-slate-600 bg-slate-100/80 border-slate-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/10',
  };
}

export function getSuggestedOrderQty(product: SalonProduct, onOrderQty = 0): number {
  const par = Math.max(Number(product.parLevel || 0), Number(product.lowStockThreshold || 5) * 2, 10);
  const needed = par - Math.max(0, Number(product.stockLevel || 0)) - Math.max(0, onOrderQty);
  return Math.max(1, Math.ceil(needed));
}

export function getPoStatusMeta(status: SalonPurchaseOrderStatus) {
  switch (status) {
    case 'received':
      return {
        label: 'Received',
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.06] dark:text-emerald-300 dark:border-white/[0.1]',
      };
    case 'partially_received':
      return {
        label: 'Partial GRN',
        cls: 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-white/[0.06] dark:text-sky-300 dark:border-white/[0.1]',
      };
    case 'ordered':
      return {
        label: 'Ordered',
        cls: 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/12 dark:text-amber-300 dark:border-amber-500/25',
      };
    case 'cancelled':
      return {
        label: 'Cancelled',
        cls: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/12 dark:text-rose-300 dark:border-rose-500/25',
      };
    default:
      return {
        label: 'Draft',
        cls: 'bg-slate-100 text-slate-700 border-slate-200/80 dark:bg-white/[0.06] dark:text-zinc-300 dark:border-white/[0.1]',
      };
  }
}

export function getMovementTypeMeta(type: SalonStockMovementType | string) {
  switch (type) {
    case 'grn_receipt':
      return { label: 'GRN Receipt', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.06] dark:text-emerald-300 dark:border-white/10' };
    case 'opening':
      return { label: 'Opening Stock', cls: 'bg-slate-100 text-slate-700 border-slate-200/80 dark:bg-white/[0.06] dark:text-zinc-300 dark:border-white/10' };
    case 'pos_sale':
      return { label: 'POS Sale', cls: 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-white/[0.06] dark:text-sky-300 dark:border-white/10' };
    case 'pos_return':
      return { label: 'POS Refund', cls: 'bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-white/[0.06] dark:text-teal-300 dark:border-white/10' };
    case 'service_consumption':
      return { label: 'Service Recipe', cls: 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/12 dark:text-amber-300 dark:border-amber-500/25' };
    case 'backbar_usage':
      return { label: 'Backbar Usage', cls: 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/12 dark:text-amber-300 dark:border-amber-500/25' };
    case 'wastage':
      return { label: 'Wastage', cls: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/12 dark:text-rose-300 dark:border-rose-500/25' };
    case 'audit_adjustment':
    case 'audit':
      return { label: 'Stock Audit', cls: 'bg-slate-100 text-slate-700 border-slate-200/80 dark:bg-white/[0.06] dark:text-zinc-300 dark:border-white/10' };
    case 'manual_add':
    case 'restock':
      return { label: 'Manual Add', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.06] dark:text-emerald-300 dark:border-white/10' };
    default:
      return { label: 'Manual Deduct', cls: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/12 dark:text-rose-300 dark:border-rose-500/25' };
  }
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvBody = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([`\uFEFF${csvBody}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
