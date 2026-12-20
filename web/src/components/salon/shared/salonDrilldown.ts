import {
  createDefaultSalonDateFilterState,
  type SalonDateFilterState,
} from './SalonDateFilterSection';

export function buildSalonDateFilterFromWindow(
  win: 'today' | 'week' | 'month' | 'quarter' | 'year'
): SalonDateFilterState {
  const base = createDefaultSalonDateFilterState();
  const now = new Date();
  const toIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const todayIso = toIso(now);

  if (win === 'today') {
    return { ...base, mode: 'specific', specificDateIso: todayIso };
  }
  if (win === 'week') {
    const start = new Date(now);
    start.setDate(start.getDate() - 6);
    return { ...base, mode: 'range', rangeStartIso: toIso(start), rangeEndIso: todayIso };
  }
  if (win === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { ...base, mode: 'range', rangeStartIso: toIso(start), rangeEndIso: todayIso };
  }
  if (win === 'quarter') {
    const start = new Date(now);
    start.setDate(start.getDate() - 89);
    return { ...base, mode: 'range', rangeStartIso: toIso(start), rangeEndIso: todayIso };
  }
  return { ...base, mode: 'fy' };
}

export type SalonDrilldownTarget =
  | {
      tab: 'schedule';
      viewMode?: 'table' | 'calendar';
      calendarScale?: 'day' | 'week' | 'month';
      date?: string;
      statusFilter?:
        | 'all'
        | 'unbilled'
        | 'in_chair'
        | 'checked_in'
        | 'confirmed'
        | 'completed'
        | 'pending'
        | 'cancelled_or_no_show'
        | 'cancelled'
        | 'no_show';
      appointmentId?: string;
      label?: string;
    }
  | {
      tab: 'waitlist';
      status?: 'all' | 'Waiting' | 'Notified' | 'Booked' | 'Cancelled';
      aging?: 'all' | 'safe' | 'watch' | 'risk';
      entryId?: string;
      label?: string;
    }
  | {
      tab: 'clients';
      segment?: 'All' | 'VIP' | 'Regular' | 'At-Risk' | 'New' | 'Inactive';
      clientId?: string;
      openDossier?: boolean;
      label?: string;
    }
  | {
      tab: 'loyalty';
      subTab?: 'members' | 'templates' | 'active_packages' | 'coupons' | 'gift_cards';
      passStatus?: 'all' | 'active' | 'expiring_soon' | 'expired' | 'exhausted' | 'expired_or_exhausted';
      label?: string;
    }
  | {
      tab: 'forms';
      subTab?: 'submissions' | 'templates' | 'allergies';
      status?: 'all' | 'signed' | 'pending' | 'flagged';
      submissionId?: string;
      label?: string;
    }
  | {
      tab: 'services';
      status?: 'all' | 'active' | 'paused';
      category?: string;
      serviceId?: string;
      label?: string;
    }
  | {
      tab: 'pos';
      appointmentId?: string;
      catalogTab?: 'all' | 'services' | 'products' | 'packages';
      label?: string;
    }
  | {
      tab: 'invoices';
      status?: 'all' | 'paid' | 'pending' | 'draft' | 'refunded' | 'cancelled';
      paymentMethod?: string;
      invoiceId?: string;
      dateWindow?: 'today' | 'week' | 'month' | 'quarter' | 'year';
      openCashShift?: boolean;
      label?: string;
    }
  | {
      tab: 'expenses';
      status?: 'all' | 'paid' | 'pending' | 'cancelled';
      paymentMethod?: string;
      dateWindow?: 'today' | 'week' | 'month' | 'quarter' | 'year';
      label?: string;
    }
  | {
      tab: 'staff';
      subTab?: 'roster' | 'attendance';
      floorStatus?: 'all' | 'on_duty' | 'available' | 'in_chair' | 'break' | 'off_duty';
      kyc?: 'all' | 'verified' | 'pending';
      attendanceStatus?:
        | 'all'
        | 'unmarked'
        | 'Present'
        | 'Absent'
        | 'Late'
        | 'Half_Day'
        | 'On_Leave'
        | 'Weekly_Off';
      date?: string;
      label?: string;
    }
  | {
      tab: 'payroll';
      status?: 'all' | 'draft' | 'approved' | 'paid';
      month?: string;
      staffId?: string;
      label?: string;
    }
  | {
      tab: 'inventory';
      subPage?: 'catalog' | 'orders' | 'usage' | 'audit';
      ordersSection?: 'purchase_orders' | 'suppliers';
      channel?: 'all' | 'Retail' | 'Professional_Supply';
      stockFilter?: 'all' | 'healthy' | 'low' | 'out' | 'expiring_soon' | 'expired' | 'risk' | 'dead_stock';
      poStatus?: 'all' | 'draft' | 'ordered' | 'partially_received' | 'received' | 'cancelled';
      openWatchlist?: boolean;
      search?: string;
      orderId?: string;
      label?: string;
    };

export type SalonDrilldownPayload<T extends SalonDrilldownTarget['tab'] = SalonDrilldownTarget['tab']> = Extract<
  SalonDrilldownTarget,
  { tab: T }
> & { nonce: number };

let drilldownNonceCounter = 0;

export function nextDrilldownNonce(): number {
  drilldownNonceCounter += 1;
  return Date.now() * 1000 + (drilldownNonceCounter % 1000);
}

/**
 * Dispatches a structured Salon dashboard drill-down via `tharo:widget-drilldown`.
 */
export function dispatchSalonDrilldown(
  target: SalonDrilldownTarget,
  fallbackNavigate?: (tab: string) => void,
  widgetId?: string
): void {
  const payload = { ...target, nonce: nextDrilldownNonce() };
  if (typeof window !== 'undefined') {
    const event = new CustomEvent('tharo:widget-drilldown', {
      cancelable: true,
      detail: {
        vertical: 'salon',
        widgetId: widgetId || `salon_drilldown_${target.tab}`,
        targetSubTab: target.tab,
        payload,
      },
    });
    const handled = !window.dispatchEvent(event);
    if (handled) return;
  }
  fallbackNavigate?.(target.tab);
}
