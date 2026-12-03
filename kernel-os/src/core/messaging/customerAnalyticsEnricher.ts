import Tenant from '../tenant/Tenant';
import SalonClient from '../../models/salon/SalonClient';
import SalonAppointment from '../../models/salon/SalonAppointment';
import SalonInvoice from '../../models/salon/SalonInvoice';
import SalonWaitlist from '../../models/salon/SalonWaitlist';
import { SalonFormSubmission } from '../../models/salon/SalonDigitalForm';
import DentalAppointment from '../../models/dental/DentalAppointment';
import DentalInvoice from '../../models/dental/DentalInvoice';
import DentalConsentForm from '../../models/dental/DentalConsentForm';
import RealEstateLead from '../../models/real_estate/RealEstateLead';
import RealEstateDeal from '../../models/real_estate/RealEstateDeal';
import RealEstateSiteVisit from '../../models/real_estate/RealEstateSiteVisit';

export interface CustomerAppointmentSummaryItem {
  id: string;
  date: string;
  serviceName: string;
  staffName: string;
  status: string;
  price: number;
}

export interface CustomerInvoiceSummaryItem {
  invoiceId: string;
  date: string;
  amount: number;
  paidAmount: number;
  pendingAmount: number;
  status: string;
  paymentMethod: string;
  itemsSummary: string;
}

export interface CustomerOperationalAnalytics {
  vertical: string;
  ltvAmount: number;
  ltvFormatted: string;
  ltvSource: 'invoices_paid' | 'client_ledger' | 'deal_payments' | 'crm_manual' | 'none';
  appointments: {
    total: number;
    completed: number;
    upcoming: number;
    cancelledOrNoShow: number;
    lastAppointmentAt: string;
    lastService: string;
    nextAppointmentAt: string;
    nextService: string;
    recent: CustomerAppointmentSummaryItem[];
  };
  billing: {
    invoicesCount: number;
    paidCount: number;
    pendingCount: number;
    refundedCount: number;
    totalPaidAmount: number;
    pendingDueAmount: number;
    refundedAmount: number;
    lastPaymentAt: string;
    preferredPaymentMethod: string;
    recent: CustomerInvoiceSummaryItem[];
  };
  loyaltyAndProfile: {
    segment: string;
    membershipTier: string;
    loyaltyPoints: number;
    walletBalance: number;
    totalVisits: number;
    preferredStaff: string;
    activePackages: string[];
    waitlistCount: number;
    waitlistSummary: string;
    formsCount: number;
    signedFormsCount: number;
    allergiesOrAlerts: string;
    treatmentNotes: string;
  };
}

function normalizePhoneKey(raw?: string): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits || digits.length < 7) return '';
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function normalizeNameKey(raw?: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function normalizeEmailKey(raw?: string): string {
  return String(raw || '').trim().toLowerCase();
}

function parseNumericBudget(raw?: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const cleaned = String(raw || '').replace(/[^0-9.]/g, '');
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatInrCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₹${safe.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function normalizeCustomFieldsRecord(cf: unknown): Record<string, any> {
  if (!cf) return {};
  if (cf instanceof Map) return Object.fromEntries(cf.entries());
  if (typeof cf === 'object') return { ...(cf as Record<string, any>) };
  return {};
}

function indexUniqueByName<T extends Record<string, any>>(rows: T[], nameField: string): Map<string, T> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const k = normalizeNameKey(row?.[nameField]);
    if (!k) continue;
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const map = new Map<string, T>();
  for (const row of rows) {
    const k = normalizeNameKey(row?.[nameField]);
    if (k && counts.get(k) === 1) {
      map.set(k, row);
    }
  }
  return map;
}

/**
 * Computes real database-backed revenue/LTV, paid vs pending invoices, appointments,
 * loyalty balances, packages, consent forms, and waitlist records for a batch of Customer docs.
 */
export async function buildCustomerOperationalAnalyticsMap(
  tenantId: string,
  customers: any[],
  verticalHint?: string
): Promise<Map<string, CustomerOperationalAnalytics>> {
  const resultMap = new Map<string, CustomerOperationalAnalytics>();
  if (!customers || customers.length === 0) return resultMap;

  const tenantDoc: any = await Tenant.findById(tenantId).select('_id slug vertical').lean().catch(() => null);
  const resolvedVertical = String(verticalHint || tenantDoc?.vertical || 'salon').toLowerCase();

  const tenantCandidates = Array.from(
    new Set(
      [
        tenantId,
        tenantDoc?._id ? String(tenantDoc._id) : '',
        tenantDoc?.slug === 'tharo-demo' ? 'tharo-demo' : '',
      ].filter(Boolean)
    )
  );
  const tenantFilter = tenantCandidates.length > 1 ? { $in: tenantCandidates } : tenantId;

  const [
    salonClients,
    salonAppts,
    salonInvoices,
    salonWaitlists,
    salonForms,
    dentalAppts,
    dentalInvoices,
    dentalForms,
    reLeads,
    reDeals,
    reVisits,
  ] = await Promise.all([
    resolvedVertical === 'salon'
      ? SalonClient.find({ tenantId: tenantFilter }).lean()
      : Promise.resolve([]),
    resolvedVertical === 'salon'
      ? SalonAppointment.find({ tenantId: tenantFilter }).sort({ scheduledTime: -1 }).lean()
      : Promise.resolve([]),
    resolvedVertical === 'salon'
      ? SalonInvoice.find({ tenantId: tenantFilter }).sort({ createdAt: -1 }).lean()
      : Promise.resolve([]),
    resolvedVertical === 'salon'
      ? SalonWaitlist.find({ tenantId: tenantFilter }).sort({ createdAt: -1 }).lean()
      : Promise.resolve([]),
    resolvedVertical === 'salon'
      ? SalonFormSubmission.find({ tenantId: tenantFilter }).sort({ createdAt: -1 }).lean()
      : Promise.resolve([]),
    resolvedVertical === 'dental'
      ? DentalAppointment.find({ tenantId: tenantFilter }).sort({ scheduledTime: -1 }).lean()
      : Promise.resolve([]),
    resolvedVertical === 'dental'
      ? DentalInvoice.find({ tenantId: tenantFilter }).sort({ date: -1 }).lean()
      : Promise.resolve([]),
    resolvedVertical === 'dental'
      ? DentalConsentForm.find({ tenantId: tenantFilter }).sort({ createdAt: -1 }).lean()
      : Promise.resolve([]),
    resolvedVertical === 'developer_os' || resolvedVertical === 'broker_os'
      ? RealEstateLead.find({ tenantId: tenantFilter }).lean()
      : Promise.resolve([]),
    resolvedVertical === 'developer_os' || resolvedVertical === 'broker_os'
      ? RealEstateDeal.find({ tenantId: tenantFilter }).sort({ createdAt: -1 }).lean()
      : Promise.resolve([]),
    resolvedVertical === 'developer_os' || resolvedVertical === 'broker_os'
      ? RealEstateSiteVisit.find({ tenantId: tenantFilter }).sort({ scheduledAt: -1 }).lean()
      : Promise.resolve([]),
  ]);

  const salonClientByPhone = new Map<string, any>();
  const salonClientByEmail = new Map<string, any>();
  const salonClientByUniqueName = indexUniqueByName(salonClients as any[], 'name');
  for (const sc of salonClients as any[]) {
    const pk = normalizePhoneKey(sc.phone);
    if (pk && !salonClientByPhone.has(pk)) salonClientByPhone.set(pk, sc);
    const ek = normalizeEmailKey(sc.email);
    if (ek && !salonClientByEmail.has(ek)) salonClientByEmail.set(ek, sc);
  }

  const reLeadByCustomerId = new Map<string, any>();
  const reLeadByPhone = new Map<string, any>();
  const reLeadByEmail = new Map<string, any>();
  const reLeadByUniqueName = indexUniqueByName(reLeads as any[], 'name');
  for (const lead of reLeads as any[]) {
    if (lead.customerId) reLeadByCustomerId.set(String(lead.customerId), lead);
    const pk = normalizePhoneKey(lead.phone);
    if (pk && !reLeadByPhone.has(pk)) reLeadByPhone.set(pk, lead);
    const ek = normalizeEmailKey(lead.email);
    if (ek && !reLeadByEmail.has(ek)) reLeadByEmail.set(ek, lead);
  }

  // Unique customer name count to ensure name fallback never leaks across duplicates
  const customerNameCounts = new Map<string, number>();
  for (const cust of customers) {
    const nk = normalizeNameKey(cust.name);
    if (nk) customerNameCounts.set(nk, (customerNameCounts.get(nk) || 0) + 1);
  }

  const nowMs = Date.now();

  for (const customer of customers) {
    const cIdStr = String(customer._id);
    const cf = normalizeCustomFieldsRecord(customer.customFields);
    const cPhoneKey = normalizePhoneKey(customer.phone);
    const cEmailKey = normalizeEmailKey(customer.email);
    const cNameKey = normalizeNameKey(customer.name);
    const allowNameFallback = Boolean(cNameKey && customerNameCounts.get(cNameKey) === 1);

    const matchedSalonClient =
      (cPhoneKey && salonClientByPhone.get(cPhoneKey)) ||
      (cEmailKey && salonClientByEmail.get(cEmailKey)) ||
      (allowNameFallback ? salonClientByUniqueName.get(cNameKey) : null) ||
      null;

    const matchedLead =
      reLeadByCustomerId.get(cIdStr) ||
      (cPhoneKey && reLeadByPhone.get(cPhoneKey)) ||
      (cEmailKey && reLeadByEmail.get(cEmailKey)) ||
      (allowNameFallback ? reLeadByUniqueName.get(cNameKey) : null) ||
      null;

    const matchIds = new Set<string>(
      [
        cIdStr,
        matchedSalonClient?._id ? String(matchedSalonClient._id) : '',
        matchedLead?._id ? String(matchedLead._id) : '',
      ].filter(Boolean)
    );
    const matchPhones = new Set<string>(
      [
        cPhoneKey,
        normalizePhoneKey(matchedSalonClient?.phone),
        normalizePhoneKey(matchedLead?.phone),
      ].filter(Boolean)
    );
    const matchEmails = new Set<string>(
      [
        cEmailKey,
        normalizeEmailKey(matchedSalonClient?.email),
        normalizeEmailKey(matchedLead?.email),
      ].filter(Boolean)
    );

    const matchesRecord = (rec: {
      idFields?: Array<string | undefined>;
      phoneField?: string;
      emailField?: string;
      nameField?: string;
    }) => {
      for (const idVal of rec.idFields || []) {
        if (idVal && matchIds.has(String(idVal))) return true;
      }
      const pk = normalizePhoneKey(rec.phoneField);
      if (pk && matchPhones.has(pk)) return true;
      const ek = normalizeEmailKey(rec.emailField);
      if (ek && matchEmails.has(ek)) return true;
      if (allowNameFallback && rec.nameField && normalizeNameKey(rec.nameField) === cNameKey) {
        return true;
      }
      return false;
    };

    // Gather matched appointments / visits across vertical
    const matchedAppointments: CustomerAppointmentSummaryItem[] = [];
    for (const appt of salonAppts as any[]) {
      if (
        matchesRecord({
          idFields: [appt.clientId],
          phoneField: appt.clientPhone,
          nameField: appt.clientName,
        })
      ) {
        matchedAppointments.push({
          id: String(appt._id),
          date: appt.scheduledTime ? new Date(appt.scheduledTime).toISOString() : '',
          serviceName: appt.serviceName || 'Salon Service',
          staffName: appt.stylistName || '',
          status: String(appt.status || 'confirmed'),
          price: Number(appt.price || 0),
        });
      }
    }
    for (const appt of dentalAppts as any[]) {
      if (
        matchesRecord({
          idFields: [appt.customerId],
          phoneField: appt.patientPhone,
          nameField: appt.patientName,
        })
      ) {
        matchedAppointments.push({
          id: String(appt._id),
          date: appt.scheduledTime ? new Date(appt.scheduledTime).toISOString() : '',
          serviceName: appt.reasonForVisit || 'Dental Consultation',
          staffName: appt.doctorName || '',
          status: String(appt.status || 'confirmed'),
          price: 0,
        });
      }
    }
    for (const visit of reVisits as any[]) {
      if (
        matchesRecord({
          idFields: [visit.leadId],
          phoneField: visit.clientPhone,
          nameField: visit.clientName,
        })
      ) {
        matchedAppointments.push({
          id: String(visit._id),
          date: visit.scheduledAt ? new Date(visit.scheduledAt).toISOString() : '',
          serviceName: visit.projectNameOrProperty || 'Site Visit',
          staffName: visit.agentName || '',
          status: String(visit.status || 'Scheduled'),
          price: 0,
        });
      }
    }

    // Appointment KPIs
    let completedCount = 0;
    let upcomingCount = 0;
    let cancelledCount = 0;
    let lastAppointmentAt = '';
    let lastService = '';
    let nextAppointmentAt = '';
    let nextService = '';

    const completedOrPastStatuses = new Set(['completed', 'Completed']);
    const cancelledStatuses = new Set(['cancelled', 'no_show', 'Cancelled', 'No Show']);

    for (const appt of matchedAppointments) {
      const apptMs = appt.date ? new Date(appt.date).getTime() : 0;
      if (completedOrPastStatuses.has(appt.status)) {
        completedCount += 1;
        if (!lastAppointmentAt) {
          lastAppointmentAt = appt.date;
          lastService = appt.serviceName;
        }
      } else if (cancelledStatuses.has(appt.status)) {
        cancelledCount += 1;
      } else {
        if (apptMs >= nowMs || ['checked_in', 'in_chair', 'in_process', 'On Site', 'In Chair', 'confirmed', 'booked', 'pending'].includes(appt.status)) {
          upcomingCount += 1;
          if (!nextAppointmentAt || (apptMs > 0 && apptMs < new Date(nextAppointmentAt).getTime())) {
            nextAppointmentAt = appt.date;
            nextService = appt.serviceName;
          }
        }
      }
    }

    // Also include SalonClient.treatmentHistory if completed appointments list didn't capture historical visits
    if (!lastAppointmentAt && Array.isArray(matchedSalonClient?.treatmentHistory) && matchedSalonClient.treatmentHistory.length > 0) {
      const sortedHist = [...matchedSalonClient.treatmentHistory].sort(
        (a: any, b: any) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
      );
      lastAppointmentAt = sortedHist[0]?.date ? new Date(sortedHist[0].date).toISOString() : '';
      lastService = sortedHist[0]?.serviceName || '';
    }

    // Gather invoices / deals
    const matchedInvoices: CustomerInvoiceSummaryItem[] = [];
    let paidInvoicesCount = 0;
    let pendingInvoicesCount = 0;
    let refundedInvoicesCount = 0;
    let totalPaidAmount = 0;
    let pendingDueAmount = 0;
    let refundedAmount = 0;
    let lastPaymentAt = '';
    const methodCounts = new Map<string, number>();

    for (const inv of salonInvoices as any[]) {
      if (
        matchesRecord({
          idFields: [inv.clientId],
          phoneField: inv.clientPhone,
          emailField: inv.clientEmail,
          nameField: inv.clientName,
        })
      ) {
        const status = String(inv.status || 'paid');
        const total = Number(inv.totalAmount || 0);
        const paidAmt = status === 'paid' ? total : 0;
        const pendingAmt = status === 'pending' ? total : 0;

        if (status === 'paid') {
          paidInvoicesCount += 1;
          totalPaidAmount += total;
          const paidDate = inv.paidAt || inv.createdAt;
          if (paidDate && (!lastPaymentAt || new Date(paidDate).getTime() > new Date(lastPaymentAt).getTime())) {
            lastPaymentAt = new Date(paidDate).toISOString();
          }
          const m = String(inv.paymentMethod || '').toLowerCase();
          if (m) methodCounts.set(m, (methodCounts.get(m) || 0) + 1);
        } else if (status === 'pending') {
          pendingInvoicesCount += 1;
          pendingDueAmount += total;
        } else if (status === 'refunded') {
          refundedInvoicesCount += 1;
          refundedAmount += total;
        }

        const itemNames = Array.isArray(inv.lineItems)
          ? inv.lineItems.map((li: any) => `${li.name}${li.quantity > 1 ? ` x${li.quantity}` : ''}`).join(', ')
          : '';

        matchedInvoices.push({
          invoiceId: inv.invoiceId || String(inv._id),
          date: inv.paidAt ? new Date(inv.paidAt).toISOString() : inv.createdAt ? new Date(inv.createdAt).toISOString() : '',
          amount: total,
          paidAmount: paidAmt,
          pendingAmount: pendingAmt,
          status,
          paymentMethod: String(inv.paymentMethod || ''),
          itemsSummary: itemNames,
        });
      }
    }

    for (const inv of dentalInvoices as any[]) {
      if (
        matchesRecord({
          idFields: [inv.customerId],
          phoneField: inv.patientPhone,
          nameField: inv.patientName,
        })
      ) {
        const paidAmt = Number(inv.paidAmount || 0);
        const pendingAmt = Number(inv.pendingDue || 0);
        const status = String(inv.status || 'pending');
        if (paidAmt > 0) paidInvoicesCount += 1;
        if (pendingAmt > 0 || status === 'pending') pendingInvoicesCount += 1;
        totalPaidAmount += paidAmt;
        pendingDueAmount += pendingAmt;
        const latestPay = Array.isArray(inv.payments) && inv.payments.length > 0 ? inv.payments[inv.payments.length - 1] : null;
        if (latestPay?.paidAt && (!lastPaymentAt || new Date(latestPay.paidAt).getTime() > new Date(lastPaymentAt).getTime())) {
          lastPaymentAt = new Date(latestPay.paidAt).toISOString();
        }
        if (latestPay?.mode) {
          const m = String(latestPay.mode).toLowerCase();
          methodCounts.set(m, (methodCounts.get(m) || 0) + 1);
        }

        matchedInvoices.push({
          invoiceId: inv.invoiceNumber || String(inv._id),
          date: inv.date ? new Date(inv.date).toISOString() : '',
          amount: Number(inv.grandTotal || inv.totalAmount || 0),
          paidAmount: paidAmt,
          pendingAmount: pendingAmt,
          status,
          paymentMethod: latestPay?.mode || '',
          itemsSummary: Array.isArray(inv.lineItems)
            ? inv.lineItems.map((li: any) => li.description || li.procedureCode).join(', ')
            : '',
        });
      }
    }

    let dealPaidTotal = 0;
    for (const deal of reDeals as any[]) {
      if (
        matchesRecord({
          idFields: [deal.leadId],
          phoneField: deal.clientPhone,
          emailField: deal.clientEmail,
          nameField: deal.clientName,
        })
      ) {
        const paid = Number(deal.totalPaid || 0);
        const val = Number(deal.dealValue || 0);
        dealPaidTotal += paid;
        totalPaidAmount += paid;
        if (paid > 0) paidInvoicesCount += 1;
        if (val > paid && !['Closed Lost', 'Dropped'].includes(deal.stage)) {
          pendingInvoicesCount += 1;
          pendingDueAmount += Math.max(0, val - paid);
        }
        matchedInvoices.push({
          invoiceId: deal.dealNumber || String(deal._id),
          date: deal.createdAt ? new Date(deal.createdAt).toISOString() : '',
          amount: val,
          paidAmount: paid,
          pendingAmount: Math.max(0, val - paid),
          status: String(deal.stage || ''),
          paymentMethod: deal.currency || 'INR',
          itemsSummary: deal.propertyOrUnitTitle || deal.projectName || 'Property Deal',
        });
      }
    }

    let preferredPaymentMethod = '';
    let maxMethodCount = 0;
    for (const [m, cnt] of methodCounts.entries()) {
      if (cnt > maxMethodCount) {
        maxMethodCount = cnt;
        preferredPaymentMethod = m.toUpperCase();
      }
    }

    // Waitlist & Forms
    const matchedWaitlist = (salonWaitlists as any[]).filter((w) =>
      matchesRecord({ idFields: [w.clientId], phoneField: w.clientPhone, nameField: w.clientName })
    );
    const matchedForms = [
      ...(salonForms as any[]).filter((f) =>
        matchesRecord({ phoneField: f.clientPhone, emailField: f.clientEmail, nameField: f.clientName })
      ),
      ...(dentalForms as any[]).filter((f) =>
        matchesRecord({ idFields: [f.patientId], phoneField: f.patientPhone, nameField: f.patientName })
      ),
    ];

    const allergyItems = new Set<string>();
    if (matchedSalonClient?.patchTestAlert) allergyItems.add(String(matchedSalonClient.patchTestAlert));
    for (const f of matchedForms) {
      if (Array.isArray(f.allergyDetails)) {
        for (const item of f.allergyDetails) {
          if (item) allergyItems.add(String(item));
        }
      }
    }

    const activePackages = Array.isArray(matchedSalonClient?.packages)
      ? matchedSalonClient.packages
          .filter((p: any) => p.isActive !== false)
          .map((p: any) => `${p.name} (${p.remainingSessions}/${p.totalSessions} left)`)
      : [];

    const clientLedgerSpend = Number(matchedSalonClient?.totalSpent || 0);
    const manualCrmBudget = parseNumericBudget(cf.budgetRange);

    let ltvAmount = 0;
    let ltvSource: CustomerOperationalAnalytics['ltvSource'] = 'none';
    if (clientLedgerSpend > 0 || totalPaidAmount > 0) {
      ltvAmount = Math.max(clientLedgerSpend, totalPaidAmount);
      ltvSource = clientLedgerSpend >= totalPaidAmount && clientLedgerSpend > 0
        ? 'client_ledger'
        : dealPaidTotal > 0
        ? 'deal_payments'
        : 'invoices_paid';
    } else if (manualCrmBudget > 0) {
      ltvAmount = manualCrmBudget;
      ltvSource = 'crm_manual';
    }

    const totalVisits = Math.max(
      completedCount,
      Number(matchedSalonClient?.totalVisits || 0)
    );

    const assignedStaffName =
      matchedSalonClient?.preferredStylist ||
      cf.preferredStylist ||
      cf.assignedStaffName ||
      (customer.assignedTo && typeof customer.assignedTo === 'object' ? customer.assignedTo.name : '') ||
      '';

    const treatmentNotes = [
      matchedSalonClient?.colorFormulaNotes ? `Formula: ${matchedSalonClient.colorFormulaNotes}` : '',
      cf.colorFormula && !matchedSalonClient?.colorFormulaNotes ? `Formula: ${cf.colorFormula}` : '',
      matchedSalonClient?.generalNotes || '',
    ]
      .filter(Boolean)
      .join(' | ');

    const signedFormsCount = matchedForms.filter((f) => f.status === 'signed').length;

    resultMap.set(cIdStr, {
      vertical: resolvedVertical,
      ltvAmount,
      ltvFormatted: formatInrCurrency(ltvAmount),
      ltvSource,
      appointments: {
        total: matchedAppointments.length,
        completed: completedCount,
        upcoming: upcomingCount,
        cancelledOrNoShow: cancelledCount,
        lastAppointmentAt,
        lastService,
        nextAppointmentAt,
        nextService,
        recent: matchedAppointments.slice(0, 10),
      },
      billing: {
        invoicesCount: matchedInvoices.length,
        paidCount: paidInvoicesCount,
        pendingCount: pendingInvoicesCount,
        refundedCount: refundedInvoicesCount,
        totalPaidAmount,
        pendingDueAmount,
        refundedAmount,
        lastPaymentAt,
        preferredPaymentMethod,
        recent: matchedInvoices.slice(0, 10),
      },
      loyaltyAndProfile: {
        segment: matchedSalonClient?.segment || '',
        membershipTier: matchedSalonClient?.membershipTier || 'None',
        loyaltyPoints: Number(matchedSalonClient?.loyaltyPoints || 0),
        walletBalance: Number(matchedSalonClient?.walletBalance || 0),
        totalVisits,
        preferredStaff: assignedStaffName,
        activePackages,
        waitlistCount: matchedWaitlist.length,
        waitlistSummary: matchedWaitlist
          .slice(0, 5)
          .map((w: any) => `${w.serviceName} (${w.requestedDate} · ${w.status})`)
          .join(' | '),
        formsCount: matchedForms.length,
        signedFormsCount,
        allergiesOrAlerts: Array.from(allergyItems).join(' | '),
        treatmentNotes,
      },
    });
  }

  return resultMap;
}
