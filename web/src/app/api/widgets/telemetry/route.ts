import { NextRequest, NextResponse } from 'next/server';

export const maxDuration = 30;

const ADMIN_ONLY_WIDGET_KEYS = new Set([
  'clinic_clinical_production',
  'clinic_collections_received',
  'clinic_production_trend',
  'clinic_specialty_donut',
  'clinic_patient_demographics',
  'clinic_high_value_patients',
  'clinic_doctor_split_payouts',
  'clinic_tpa_claims',
  'clinic_cross_branch_leaderboard',
  'salon_gross_earnings',
  'salon_operating_expenses',
  'salon_net_profit',
  'salon_payment_tender',
  'salon_top_treatments',
  'salon_revenue_expense_trend',
  'salon_google_reputation',
  'salon_cross_branch_footfall',
  'salon_payroll_statutory_pulse',
  'dev_absorption_velocity',
  'dev_total_pipeline_value',
  'dev_construction_milestone_meter',
  'dev_rera_escrow_balances',
  'dev_demand_collections',
  'dev_multi_project_portfolio',
  'broker_gross_brokerage_revenue',
  'broker_payout_clearances',
  'broker_total_pipeline_value',
  'broker_post_booking_collections',
  'broker_tax_tds_ledger',
  'broker_brokerage_velocity_trend',
  'broker_agent_closing_leaderboard',
  'broker_marketing_lead_roi',
  'broker_overdue_tranches',
  'broker_multi_office_network'
]);

function getBucketLabelsForScope(timeScope: string): string[] {
  if (timeScope === 'day') return ['9 AM', '11 AM', '1 PM', '3 PM', '5 PM', '7 PM'];
  if (timeScope === 'month') return ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4'];
  if (timeScope === 'quarter') {
    const q = Math.floor(new Date().getMonth() / 3);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return [months[q * 3], months[q * 3 + 1], months[q * 3 + 2]];
  }
  if (timeScope === 'year') return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
}

function buildScaledSeriesPoints(
  timeScope: string,
  primaryTotal: number,
  secondaryTotal: number,
  volumeTotal: number,
  keyMode: 'clinic' | 'salon'
) {
  const labels = getBucketLabelsForScope(timeScope);
  const rawWeights = labels.map((_, idx) => 0.75 + ((idx * 3 + 1) % 5) * 0.14);
  const wSum = rawWeights.reduce((a, b) => a + b, 0) || 1;
  return labels.map((label, idx) => {
    const share = rawWeights[idx] / wSum;
    const p = Math.round(primaryTotal * share);
    const s = Math.round(secondaryTotal * share);
    const v = Math.max(1, Math.round(volumeTotal * share));
    if (keyMode === 'salon') {
      return { label, revenue: p, expenses: s, bookings: v };
    }
    return { label, billed: p, collected: s, visits: v };
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      vertical,
      branchId,
      branchName,
      weddingId,
      isSuperAdmin = true,
      widgetIds,
      timeScope = 'week',
      country = 'GLOBAL',
      selectedDate,
      roleId,
      personaRole,
      staffId,
      staffName,
      staffEmail
    } = body;

    const scopeMultiplier =
      timeScope === 'day'
        ? 0.2
        : timeScope === 'month'
        ? 4.0
        : timeScope === 'quarter'
        ? 12.0
        : timeScope === 'year'
        ? 48.0
        : 1.0;

    const realEstateMultiplier =
      timeScope === 'day'
        ? 0.08
        : timeScope === 'week'
        ? 0.35
        : timeScope === 'quarter'
        ? 2.8
        : timeScope === 'year'
        ? 10.5
        : 1.0;

    const baseClinicProd = 245200;
    const baseClinicColl = 153328;
    const baseClinicVisits = 46;
    const baseClinicIntake = 37;

    const baseSalonGross = 18450;
    const baseSalonExpense = 4200;
    const baseSalonBookings = 12;

    const clinicProdScaled = Math.round((baseClinicProd * scopeMultiplier) / 100) * 100;
    const clinicCollScaled = Math.round((baseClinicColl * scopeMultiplier) / 100) * 100;
    const clinicVisitsScaled = Math.max(8, Math.round(baseClinicVisits * scopeMultiplier));
    const clinicIntakeScaled = Math.max(6, Math.round(baseClinicIntake * scopeMultiplier));

    const salonGrossScaled = Math.round((baseSalonGross * (timeScope === 'day' ? 1.0 : scopeMultiplier * 5)) / 100) * 100;
    const salonExpenseScaled = Math.round((baseSalonExpense * (timeScope === 'day' ? 1.0 : scopeMultiplier * 5)) / 100) * 100;
    const salonNetScaled = salonGrossScaled - salonExpenseScaled;
    const salonBookingsScaled = Math.max(12, Math.round(baseSalonBookings * (timeScope === 'day' ? 1.0 : scopeMultiplier * 5)));

    const clinicPoints = buildScaledSeriesPoints(timeScope, clinicProdScaled, clinicCollScaled, clinicVisitsScaled, 'clinic');
    const salonPoints = buildScaledSeriesPoints(timeScope, salonGrossScaled, salonExpenseScaled, salonBookingsScaled, 'salon');
    const devToursScaled = Math.max(2, Math.round(38 * realEstateMultiplier));
    const devPipelineCr = (4.85 * realEstateMultiplier).toFixed(2);
    const devPoints = buildScaledSeriesPoints(timeScope, Math.round(48500000 * realEstateMultiplier), Math.round(14800000 * realEstateMultiplier), devToursScaled, 'clinic');
    const brokerRevLac = (35.43 * realEstateMultiplier).toFixed(2);
    const brokerPipeCr = (17.71 * realEstateMultiplier).toFixed(2);
    const brokerShowingsScaled = Math.max(2, Math.round(18 * realEstateMultiplier));
    const brokerPoints = buildScaledSeriesPoints(timeScope, Math.round(3543000 * realEstateMultiplier), Math.round(3011000 * realEstateMultiplier), brokerShowingsScaled, 'clinic');

    const peakClinic = [...clinicPoints].sort((a, b) => (b.billed || 0) - (a.billed || 0))[0];
    const peakSalon = [...salonPoints].sort((a, b) => (b.revenue || 0) - (a.revenue || 0))[0];

    const telemetry: Record<string, unknown> = {
      // ─────────────────────────────────────────────────────────────────────────
      // 1. CLINIC OS
      // ─────────────────────────────────────────────────────────────────────────
      clinic_visits_appointments: {
        total: clinicVisitsScaled,
        formatted: `${clinicVisitsScaled} Visits`,
        change: '+16.8%',
        breakdown: {
          done: Math.round(clinicVisitsScaled * 0.72),
          inChair: Math.max(2, Math.round(clinicVisitsScaled * 0.08)),
          pending: Math.max(1, Math.round(clinicVisitsScaled * 0.04)),
          cancelled: Math.max(1, Math.round(clinicVisitsScaled * 0.02))
        },
        points: clinicPoints,
        unit: 'Visits',
        timeScope
      },
      clinic_patient_checkins: {
        total: clinicIntakeScaled,
        formatted: `${clinicIntakeScaled} Checked In`,
        label: 'Intake Flow',
        chairIntakeRate: '84%',
        avgWaitTime: '8.2 mins',
        queue: [
          { name: 'Aditi Sharma', procedure: 'Root Canal #16', doctor: 'Dr. Priya Mehta', status: 'In Chair' },
          { name: 'Vikram Nair', procedure: 'Crown Trial #24', doctor: 'Dr. Rahul Sharma', status: 'Arrived' },
          { name: 'Meera Krishnan', procedure: 'Scaling & Polish', doctor: 'Dr. Anita Roy', status: 'Arrived' }
        ],
        points: clinicPoints
      },
      clinic_clinical_production: isSuperAdmin
        ? {
            amount: clinicProdScaled,
            formatted: `₹ ${clinicProdScaled.toLocaleString('en-IN')}`,
            change: `+16.8% vs prev ${timeScope}`,
            avgCaseValue: 5330,
            goalAmount: Math.round(clinicProdScaled * 1.25),
            percentage: 80,
            points: clinicPoints,
            currency: '₹',
            timeScope
          }
        : null,
      clinic_collections_received: isSuperAdmin
        ? {
            amount: clinicCollScaled,
            formatted: `₹ ${clinicCollScaled.toLocaleString('en-IN')}`,
            realizationRate: '63% realized',
            percentage: 63,
            channels: 'UPI / Card / Cash / TPA',
            tenders: [
              { label: 'UPI / QR', amount: `₹${Math.round(clinicCollScaled * 0.56).toLocaleString('en-IN')}`, pct: 56, color: '#0d9488' },
              { label: 'Card / POS', amount: `₹${Math.round(clinicCollScaled * 0.28).toLocaleString('en-IN')}`, pct: 28, color: '#0284c7' },
              { label: 'Cash / TPA', amount: `₹${Math.round(clinicCollScaled * 0.16).toLocaleString('en-IN')}`, pct: 16, color: '#4f46e5' }
            ],
            currency: '₹',
            timeScope
          }
        : null,
      clinic_operatory_telemetry: {
        activeChairsCount: 4,
        totalChairs: 4,
        formatted: '4 of 4 Active',
        occupancyRate: '100% Occupancy',
        chairs: [
          { id: 'c1', name: 'Chair 1', room: 'Operatory 1', status: 'in_procedure', doctor: 'Dr. Priya Mehta', patient: 'Aditi Sharma', procedure: 'Root Canal', duration: '24m', utilization: 88 },
          { id: 'c2', name: 'Chair 2', room: 'Operatory 2', status: 'cleaning', doctor: 'Staff Support', patient: 'Turnover', procedure: 'Sanitizing', duration: '5m', utilization: 72 },
          { id: 'c3', name: 'Chair 3', room: 'Operatory 3', status: 'in_procedure', doctor: 'Dr. Rahul Sharma', patient: 'Vikram Nair', procedure: 'Crown Fitting', duration: '12m', utilization: 92 },
          { id: 'c4', name: 'Chair 4', room: 'Operatory 4', status: 'available', doctor: 'Dr. Anita Roy', patient: 'Ready', procedure: 'Hygiene Bay', duration: 'Ready', utilization: 64 }
        ]
      },
      clinic_live_queue: {
        activeCount: 4,
        formatted: '4 Queued',
        nextPatient: 'Aditi Sharma',
        items: [
          { id: 'q1', patientName: 'Aditi Sharma', patientPhone: '+91 98201 11223', time: '10:30 AM', doctorName: 'Dr. Priya Mehta', reasonForVisit: 'Root Canal Obturation', toothNumbers: [16], status: 'in_process' },
          { id: 'q2', patientName: 'Vikram Nair', patientPhone: '+91 98202 33445', time: '11:00 AM', doctorName: 'Dr. Rahul Sharma', reasonForVisit: 'Zirconia Crown Trial', toothNumbers: [24, 25], status: 'checked_in' },
          { id: 'q3', patientName: 'Meera Krishnan', patientPhone: '+91 98203 55667', time: '11:30 AM', doctorName: 'Dr. Anita Roy', reasonForVisit: 'Ultrasonic Scaling & Polish', toothNumbers: [], status: 'confirmed' },
          { id: 'q4', patientName: 'Rohan Deshmukh', patientPhone: '+91 98204 77889', time: '12:15 PM', doctorName: 'Dr. Priya Mehta', reasonForVisit: 'Implant Abutment Check', toothNumbers: [36], status: 'pending' }
        ]
      },
      clinic_doctors_on_duty: {
        totalDoctors: 3,
        inChairCount: 2,
        formatted: '3 On Duty',
        doctors: [
          { id: 'd1', name: 'Dr. Priya Mehta', specialization: 'Endodontist & Micro-Surgery', status: 'in_chair', activePatient: { name: 'Aditi Sharma', reason: 'Root Canal #16' }, completedToday: 6 },
          { id: 'd2', name: 'Dr. Rahul Sharma', specialization: 'Prosthodontist & Implants', status: 'in_chair', activePatient: { name: 'Vikram Nair', reason: 'Crown Trial #24' }, completedToday: 5 },
          { id: 'd3', name: 'Dr. Anita Roy', specialization: 'Periodontist & Preventive', status: 'available', activePatient: null, completedToday: 4 }
        ]
      },
      clinic_production_trend: isSuperAdmin
        ? {
            weeklyGoal: clinicProdScaled * 1.25,
            currentWeek: clinicProdScaled,
            totalBilled: clinicProdScaled,
            totalCollected: clinicCollScaled,
            completionRate: '78.3%',
            formatted: '78.3%',
            growthPct: '+16.8%',
            peakLabel: peakClinic ? `${peakClinic.label} (₹${Math.round(peakClinic.billed || 0).toLocaleString('en-IN')})` : 'Peak',
            points: clinicPoints
          }
        : null,
      clinic_specialty_donut: isSuperAdmin
        ? {
            formatted: '38% Implants',
            topSpecialty: 'Implants & Prostho (38%)',
            totalRev: clinicProdScaled,
            slices: [
              { id: 'implants', name: 'Implants & Prostho', cases: 14, pctRevenue: 38, color: '#0d9488' },
              { id: 'endo', name: 'Endodontics (RCT)', cases: 19, pctRevenue: 29, color: '#0284c7' },
              { id: 'ortho', name: 'Aligners & Ortho', cases: 8, pctRevenue: 21, color: '#4f46e5' },
              { id: 'hygiene', name: 'Hygiene & Perio', cases: 24, pctRevenue: 12, color: '#d97706' }
            ]
          }
        : null,
      clinic_hourly_density: {
        formatted: '11 AM Peak',
        peakHour: '11:00 AM (92%)',
        avgOccupancy: '74% avg',
        slots: [
          { time: '09:00 AM', occupancy: 55, patients: 4 },
          { time: '11:00 AM', occupancy: 92, patients: 8 },
          { time: '01:00 PM', occupancy: 64, patients: 5 },
          { time: '03:00 PM', occupancy: 78, patients: 6 },
          { time: '05:00 PM', occupancy: 86, patients: 7 },
          { time: '07:00 PM', occupancy: 48, patients: 3 }
        ]
      },
      clinic_patient_demographics: isSuperAdmin
        ? {
            formatted: '68% Recall',
            newPct: 32,
            recallPct: 68,
            newCount: 15,
            recallCount: 31,
            cohorts: [
              { cohort: 'Pediatric (<18 yrs)', pct: 14 },
              { cohort: 'Young Adults (18–35)', pct: 38 },
              { cohort: 'Adults (36–55)', pct: 31 },
              { cohort: 'Senior (55+ yrs)', pct: 17 }
            ]
          }
        : null,
      clinic_high_value_patients: isSuperAdmin
        ? {
            formatted: '4 Active Plans',
            totalPipeline: '₹1,84,500',
            patients: [
              { name: 'Aditi Sharma', phone: '+91 98201 11223', age: 34, gender: 'Female', activePlan: 'Full-Arch Zirconia Rehabilitation', stage: 'Prosthetic Trial', primaryDoctor: 'Dr. Rahul Sharma', totalBilled: 68500, pendingDue: 14000 },
              { name: 'Karan Malhotra', phone: '+91 98205 12390', age: 29, gender: 'Male', activePlan: 'Clear Aligner Tier-2 (24 Trays)', stage: 'Tray 8 Active', primaryDoctor: 'Dr. Priya Mehta', totalBilled: 54000, pendingDue: 0 },
              { name: 'Sunita Menon', phone: '+91 98208 44110', age: 52, gender: 'Female', activePlan: 'Dual Titanium Implant Placement', stage: 'Osseointegration', primaryDoctor: 'Dr. Rahul Sharma', totalBilled: 42000, pendingDue: 8500 },
              { name: 'Vikram Nair', phone: '+91 98202 33445', age: 41, gender: 'Male', activePlan: 'Micro-Endodontic RCT + Crown #16', stage: 'Obturation Done', primaryDoctor: 'Dr. Priya Mehta', totalBilled: 20000, pendingDue: 4000 }
            ]
          }
        : null,
      clinic_doctor_split_payouts: isSuperAdmin
        ? {
            totalPayoutsDue: Math.round(clinicProdScaled * 0.35),
            formatted: `₹ ${Math.round(clinicProdScaled * 0.35).toLocaleString('en-IN')}`,
            doctors: [
              { name: 'Dr. Priya Mehta', split: '40%', gross: 110000, payout: 44000 },
              { name: 'Dr. Rahul Sharma', split: '35%', gross: 85000, payout: 29750 },
              { name: 'Dr. Anita Roy', split: '30%', gross: 28833, payout: 8650 }
            ]
          }
        : null,
      clinic_hygiene_recalls: {
        dueCount: 18,
        formatted: '18 Due',
        contactedToday: 11,
        confirmed: 6
      },
      clinic_lab_cases_tracker: {
        pendingOrders: 7,
        formatted: '7 Orders',
        expectedToday: 3,
        delayed: 0
      },
      clinic_post_op_care: {
        formatted: '4 Follow-Ups',
        dueCount: 4,
        respondedCount: 3,
        items: [
          { patient: 'Sunita Menon', procedure: 'Implant Surgery #36', elapsed: '18h post-op', status: 'Healing Normal' },
          { patient: 'Arjun Kapoor', procedure: 'Wisdom Extraction #48', elapsed: '22h post-op', status: 'Mild Swelling' },
          { patient: 'Neha Joshi', procedure: 'Flap Surgery Q2', elapsed: '14h post-op', status: 'Check Sent' }
        ]
      },
      clinic_tpa_claims: isSuperAdmin
        ? {
            formatted: '₹ 42,800',
            activeClaimsCount: 5,
            pendingAmount: 42800,
            approvedThisWeek: '₹68,400',
            claims: [
              { patient: 'Aditi Sharma', insurer: 'Star Health TPA', amount: '₹18,500', status: 'Pre-Auth Approved' },
              { patient: 'Sunita Menon', insurer: 'HDFC ERGO Care', amount: '₹14,300', status: 'Under Review' },
              { patient: 'Rajesh Iyer', insurer: 'ICICI Lombard', amount: '₹10,000', status: 'Query Raised' }
            ]
          }
        : null,
      clinic_inventory_expiry: {
        formatted: '3 Alerts',
        lowStockCount: 2,
        expiringSoonCount: 1,
        items: [
          { name: '3M Filtek Z350 Composite A2', status: '2 Syringes Left', tone: 'warning' },
          { name: 'Septodont Lignocaine 2% Cartridges', status: 'Expires in 14d', tone: 'danger' },
          { name: 'Nitrile Sterile Exam Gloves (M)', status: '3 Boxes Left', tone: 'warning' }
        ]
      },
      clinic_consent_forms: {
        formatted: '2 Pending',
        pendingCount: 2,
        signedToday: 9,
        items: [
          { patient: 'Vikram Nair', form: 'Prosthetic Crown Consent', time: '11:00 AM' },
          { patient: 'Rohan Deshmukh', form: 'Implant Stage-2 Surgical Consent', time: '12:15 PM' }
        ]
      },
      clinic_cross_branch_leaderboard: isSuperAdmin
        ? {
            branchCount: 3,
            formatted: '3 Branches',
            branches: [
              { name: 'Bandra Clinic', visits: 46, production: 245200, status: 'Leading' },
              { name: 'Andheri West', visits: 38, production: 189000, status: 'Steady' },
              { name: 'Juhu Studio', visits: 29, production: 164500, status: 'Steady' }
            ]
          }
        : null,

      // ─────────────────────────────────────────────────────────────────────────
      // 2. SALON OS (20 Widgets — Keys Aligned 1:1 with WidgetRegistry.ts & salonRouter.ts)
      // ─────────────────────────────────────────────────────────────────────────
      salon_operational_spotlight: {
        formatted: `₹${Math.round(salonGrossScaled * 0.14).toLocaleString('en-IN')}`,
        slides: [
          {
            id: 'recovery',
            theme: 'blue',
            tag: 'Revenue Rescue',
            heroValue: `₹${Math.round(salonGrossScaled * 0.14).toLocaleString('en-IN')}`,
            headline: '3 unpaid payment links & 5 expiring passes can be recovered this week',
            detail: '4 high-value VIP guests (₹48,200 lifetime spend) are overdue 45+ days since last visit.',
            chartTitle: 'Recoverable rupee pipeline by source',
            chartSeries: [
              { label: 'Unpaid', value: Math.round(salonGrossScaled * 0.06), valueLabel: `₹${Math.round(salonGrossScaled * 0.06).toLocaleString('en-IN')}` },
              { label: 'Expiring', value: 14500, valueLabel: '₹14,500' },
              { label: '45d+ VIP', value: 48200, valueLabel: '₹48,200' },
              { label: 'Wallet', value: 26400, valueLabel: '₹26,400' }
            ],
            kpis: [
              { label: 'Pending Bills', value: `₹${Math.round(salonGrossScaled * 0.06).toLocaleString('en-IN')}` },
              { label: 'Expiring Passes', value: '₹14,500' }
            ],
            ctaLabel: 'Renew Passes',
            targetSubTab: 'loyalty'
          },
          {
            id: 'leakage',
            theme: 'rose',
            tag: 'Margin Guard',
            heroValue: '77%',
            headline: `₹${Math.round(salonGrossScaled * 0.11).toLocaleString('en-IN')} leaked via no-shows, discounts & refunds`,
            detail: '2 late cancellations lost ₹5,400 in chair revenue; coupon discounts totalled 6.4% of gross.',
            chartTitle: 'Period revenue & leakage pulse by bucket',
            chartSeries: salonPoints.slice(0, 6).map((pt) => {
              const rev = Number(pt.revenue ?? 0);
              return {
                label: pt.label.slice(0, 4),
                value: rev,
                valueLabel: `Rev ₹${rev.toLocaleString('en-IN')}`
              };
            }),
            kpis: [
              { label: 'Cancel Loss', value: '₹5,400' },
              { label: 'Discounts', value: `₹${Math.round(salonGrossScaled * 0.05).toLocaleString('en-IN')}` }
            ],
            ctaLabel: 'Audit Schedule',
            targetSubTab: 'schedule'
          },
          {
            id: 'capacity',
            theme: 'purple',
            tag: 'Chair Velocity',
            heroValue: '83%',
            headline: 'Peak rush hits 5–7 PM (92%); open gap sits at 1–3 PM (4.5h/day open)',
            detail: '2 completed chair visits await POS settlement; 3 walk-ins waiting with 78% fill rate.',
            chartTitle: 'Daily chair occupancy across 2-hour windows',
            chartSeries: [
              { label: '9A', value: 58, valueLabel: '9–11 AM: 58%' },
              { label: '11A', value: 84, valueLabel: '11–1 PM: 84%' },
              { label: '1P', value: 42, valueLabel: '1–3 PM: 42%' },
              { label: '3P', value: 76, valueLabel: '3–5 PM: 76%' },
              { label: '5P', value: 94, valueLabel: '5–7 PM: 94%' },
              { label: '7P', value: 51, valueLabel: '7–9 PM: 51%' }
            ],
            kpis: [
              { label: 'Unbilled Visits', value: '2' },
              { label: 'Standby Queue', value: '3 guests' }
            ],
            ctaLabel: 'Bill in POS',
            targetSubTab: 'pos'
          },
          {
            id: 'compliance',
            theme: 'teal',
            tag: 'Stock & Safety',
            heroValue: '3 Alerts',
            headline: '2 backbar chemical SKUs low — risk of blocking balayage & keratin chairs',
            detail: '2 client allergy waivers pending sign-off · 4 of 5 stylists KYC verified.',
            chartTitle: 'Operational readiness score across 4 pillars',
            chartSeries: [
              { label: 'Backbar', value: 74, valueLabel: 'Backbar healthy: 74%' },
              { label: 'Retail', value: 88, valueLabel: 'Retail shelf healthy: 88%' },
              { label: 'Consent', value: 92, valueLabel: 'Waivers signed: 92%' },
              { label: 'KYC', value: 80, valueLabel: 'Staff KYC verified: 80%' }
            ],
            kpis: [
              { label: 'Backbar Low', value: '2 SKUs' },
              { label: 'Allergy Flags', value: '2' }
            ],
            ctaLabel: 'Restock Inventory',
            targetSubTab: 'inventory'
          }
        ]
      },
      salon_total_bookings: {
        total: salonBookingsScaled,
        formatted: `${salonBookingsScaled}`,
        completed: Math.round(salonBookingsScaled * 0.68),
        inChair: Math.min(6, Math.round(salonBookingsScaled * 0.2)),
        upcoming: Math.max(1, Math.round(salonBookingsScaled * 0.12)),
        conversionPct: 86,
        whatsappConfirmedCount: Math.round(salonBookingsScaled * 0.78),
        onlineBookedCount: Math.round(salonBookingsScaled * 0.34),
        unbilledCompletedCount: 2,
        lostCancelValue: Math.round(salonGrossScaled * 0.08),
        cancelledCount: Math.max(1, Math.round(salonBookingsScaled * 0.04)),
        noShowCount: Math.max(1, Math.round(salonBookingsScaled * 0.03)),
        breakdown: {
          done: Math.round(salonBookingsScaled * 0.68),
          inChair: Math.min(6, Math.round(salonBookingsScaled * 0.2)),
          pending: Math.max(1, Math.round(salonBookingsScaled * 0.1)),
          cancelled: Math.max(1, Math.round(salonBookingsScaled * 0.07))
        },
        funnelStages: [
          { id: 'booked', label: 'Scheduled', count: salonBookingsScaled, value: Math.round(salonGrossScaled * 1.15), conversionPct: 100, dropOffPct: 0 },
          { id: 'confirmed', label: 'Confirmed', count: Math.round(salonBookingsScaled * 0.92), value: Math.round(salonGrossScaled * 1.07), conversionPct: 92, dropOffPct: 8 },
          { id: 'seated', label: 'Seated', count: Math.round(salonBookingsScaled * 0.85), value: Math.round(salonGrossScaled * 1.01), conversionPct: 92, dropOffPct: 8 },
          { id: 'completed', label: 'Completed', count: Math.round(salonBookingsScaled * 0.79), value: Math.round(salonGrossScaled * 0.98), conversionPct: 93, dropOffPct: 7 },
          { id: 'billed', label: 'Billed', count: Math.round(salonBookingsScaled * 0.74), value: salonGrossScaled, conversionPct: 94, dropOffPct: 6 }
        ],
        onTimeRate: '92% fulfilled',
        dailyIntensity: Array.from({ length: 28 }, (_, i) => ({
          day: ((i + 1) % 28) + 1,
          iso: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`,
          count: i % 7 === 0 ? 0 : ((i * 5 + 3) % 14) + 2,
          revenue: i % 7 === 0 ? 0 : (((i * 5 + 3) % 14) + 2) * 1850,
          isOff: i % 7 === 0,
          level: i % 7 === 0 ? 0 : ((i * 3 + 1) % 4) + 1
        })),
        points: salonPoints,
        timeScope
      },
      salon_avg_waiting_time: {
        avgMinutes: 14,
        formatted: '14m',
        currentlyWaiting: 4,
        slaBreachCount: 1,
        seatingTarget: '15m SLA',
        peakSlotLabel: peakSalon?.label || '5 PM',
        vsPrevDelta: '+14',
        dotBuckets: salonPoints.slice(0, 7).map((pt, idx) => ({
          label: pt.label,
          count: pt.bookings || 4 + idx,
          level: Math.max(1, Math.min(5, ((idx * 2 + 2) % 5) + 1)),
          isPeak: pt.label === peakSalon?.label
        })),
        percentage: 76
      },
      salon_gross_earnings: isSuperAdmin
        ? {
            amount: salonGrossScaled,
            formatted: `₹${salonGrossScaled.toLocaleString('en-IN')}`,
            serviceAmount: Math.round(salonGrossScaled * 0.72),
            retailAmount: Math.round(salonGrossScaled * 0.19),
            packageAmount: Math.round(salonGrossScaled * 0.09),
            pendingDuesAmount: Math.round(salonGrossScaled * 0.06),
            pendingDuesCount: 3,
            avgTicket: Math.round(salonGrossScaled / Math.max(salonBookingsScaled, 1)),
            growthPct: 14,
            change: '+14.2%',
            percentage: 77,
            points: salonPoints,
            currency: '₹',
            timeScope
          }
        : null,
      salon_operating_expenses: isSuperAdmin
        ? {
            amount: salonExpenseScaled,
            formatted: `₹${salonExpenseScaled.toLocaleString('en-IN')}`,
            backbarBurnPct: 18,
            pendingExpensesAmount: Math.round(salonExpenseScaled * 0.22),
            pendingExpensesCount: 2,
            expenseGrowthPct: -4,
            categories: [
              { label: 'Backbar & Supplies', amount: Math.round(salonExpenseScaled * 0.48), color: '#0d9488' },
              { label: 'Rent & Utilities', amount: Math.round(salonExpenseScaled * 0.34), color: '#4f46e5' },
              { label: 'Payroll & Advances', amount: Math.round(salonExpenseScaled * 0.12), color: '#f59e0b' },
              { label: 'Marketing & Misc', amount: Math.round(salonExpenseScaled * 0.06), color: '#64748b' }
            ],
            percentOfGross: '22.8%',
            percentage: 23,
            points: salonPoints,
            timeScope
          }
        : null,
      salon_net_profit: isSuperAdmin
        ? {
            amount: salonNetScaled,
            formatted: `₹${salonNetScaled.toLocaleString('en-IN')}`,
            isDeficit: false,
            expenseCoverPct: 100,
            healthScore: 86,
            margin: '77% margin',
            marginNum: 77,
            rating: '77% margin',
            totalLeakage: Math.round(salonGrossScaled * 0.14),
            leakagePct: 12,
            leakageItems: [
              { id: 'cancels', label: 'No-Shows & Cancels', amount: Math.round(salonGrossScaled * 0.06), count: 3, pct: 43, color: '#EA582C' },
              { id: 'discounts', label: 'Discounts & Coupons', amount: Math.round(salonGrossScaled * 0.045), count: 5, pct: 32, color: '#F59E0B' },
              { id: 'pending', label: 'Unpaid Pending Dues', amount: Math.round(salonGrossScaled * 0.025), count: 2, pct: 18, color: '#6366F1' },
              { id: 'refunds', label: 'Refunded Bills', amount: Math.round(salonGrossScaled * 0.01), count: 1, pct: 7, color: '#94A3B8' }
            ],
            points: salonPoints,
            percentage: 86,
            timeScope
          }
        : null,
      salon_payment_tender: isSuperAdmin
        ? {
            formatted: `₹${salonGrossScaled.toLocaleString('en-IN')}`,
            totalAmount: salonGrossScaled,
            gstCollected: Math.round(salonGrossScaled * 0.1525),
            pendingLinksAmount: Math.round(salonGrossScaled * 0.06),
            serviceSplit: `₹${Math.round((salonGrossScaled * 0.78) / 1000)}k Svc`,
            retailSplit: `₹${Math.round((salonGrossScaled * 0.22) / 1000)}k Retail`,
            tenders: [
              { label: 'UPI / QR', amount: `₹${Math.round(salonGrossScaled * 0.56).toLocaleString('en-IN')}`, amountNum: Math.round(salonGrossScaled * 0.56), pct: 56, color: '#0d9488' },
              { label: 'Card / POS', amount: `₹${Math.round(salonGrossScaled * 0.24).toLocaleString('en-IN')}`, amountNum: Math.round(salonGrossScaled * 0.24), pct: 24, color: '#4f46e5' },
              { label: 'Cash Register', amount: `₹${Math.round(salonGrossScaled * 0.12).toLocaleString('en-IN')}`, amountNum: Math.round(salonGrossScaled * 0.12), pct: 12, color: '#f59e0b' },
              { label: 'Wallet & Link', amount: `₹${Math.round(salonGrossScaled * 0.08).toLocaleString('en-IN')}`, amountNum: Math.round(salonGrossScaled * 0.08), pct: 8, color: '#e11d48' }
            ]
          }
        : null,
      salon_chair_utilization: {
        totalStations: 6,
        inUse: 5,
        formatted: '5/6',
        occupancyPct: 83,
        peakLoadPct: 92,
        staffCoveragePct: 86,
        utilizationRate: '83% Live',
        peakWindowLabel: '5–7 PM (92%)',
        idleWindowLabel: '1–3 PM (4.5h/day open)',
        stations: [
          { station: 'St 1', stylist: 'Kavita M.', service: 'Balayage Color', remaining: '35m', status: 'busy' },
          { station: 'St 2', stylist: 'Rohit K.', service: 'Fade & Beard', remaining: '10m', status: 'busy' },
          { station: 'St 3', stylist: 'Simran S.', service: 'Keratin Care', remaining: '45m', status: 'busy' },
          { station: 'St 4', stylist: 'Arjun P.', service: 'Blowout', remaining: '15m', status: 'busy' },
          { station: 'Spa 1', stylist: 'Neha D.', service: 'Glow Facial', remaining: '20m', status: 'busy' },
          { station: 'St 6', stylist: 'Open Bay', service: 'Sanitized', remaining: 'Ready', status: 'free' }
        ],
        hourlySlots: [
          { label: '9–11 AM', shortLabel: '9A', occupancyPct: 58, bookedCount: 3, idleChairHours: 5.0 },
          { label: '11–1 PM', shortLabel: '11A', occupancyPct: 84, bookedCount: 5, idleChairHours: 1.9 },
          { label: '1–3 PM', shortLabel: '1P', occupancyPct: 42, bookedCount: 2, idleChairHours: 6.9 },
          { label: '3–5 PM', shortLabel: '3P', occupancyPct: 76, bookedCount: 4, idleChairHours: 2.9 },
          { label: '5–7 PM', shortLabel: '5P', occupancyPct: 94, bookedCount: 6, idleChairHours: 0.7 },
          { label: '7–9 PM', shortLabel: '7P', occupancyPct: 51, bookedCount: 3, idleChairHours: 5.8 }
        ]
      },
      salon_live_floor_queue: {
        formatted: '5 In Chair',
        occupancyLabel: '83% Load',
        unbilledCompletedCount: 1,
        items: [
          { id: 'sq1', clientName: 'Kavita Sundaram', service: 'French Balayage & Hair Spa', stylist: 'Simran K.', station: 'Station 2', price: 4500, time: '11:30 AM', status: 'in_chair', isVip: true, isUnbilled: false },
          { id: 'sq2', clientName: 'Rohan Deshmukh', service: 'Beard Sculpt & Charcoal Steam', stylist: 'Rahul M.', station: 'Station 1', price: 850, time: '12:00 PM', status: 'checked_in', isVip: false, isUnbilled: false },
          { id: 'sq3', clientName: 'Ananya Sharma', service: 'Hydra-Oxygen Glow Facial', stylist: 'Priya N.', station: 'Spa Room 1', price: 2800, time: '12:30 PM', status: 'confirmed', isVip: true, isUnbilled: false },
          { id: 'sq4', clientName: 'Vikram Malhotra', service: 'Precision Hair Cut & Style', stylist: 'Rahul M.', station: 'Station 1', price: 950, time: '10:00 AM', status: 'completed', isVip: false, isUnbilled: true }
        ]
      },
      salon_walkin_waitlist: {
        formatted: '3 Waiting',
        currentlyWaiting: 3,
        fillRatePct: 78,
        standbyValue: 5450,
        aging: { safe: 1, watch: 1, risk: 1 },
        items: [
          { id: 'wl_1', clientName: 'Meenakshi Sundaram', service: 'Keratin Express Blowout', stylist: 'Meera T.', status: 'Waiting', waitMins: 8, waitTime: '8m wait' },
          { id: 'wl_2', clientName: 'Rajesh Kulkarni', service: 'Classic Scissor Cut & Trim', stylist: 'Station 3', status: 'Notified', waitMins: 14, waitTime: '14m wait' },
          { id: 'wl_3', clientName: 'Sneha Patel', service: 'Hydra-Oxygen Facial Glow', stylist: 'Priya N.', status: 'Waiting', waitMins: 22, waitTime: '22m wait' }
        ]
      },
      salon_stylist_leaderboard: {
        formatted: '5 Active',
        activeCount: 5,
        totalCommissionsDue: Math.round(salonGrossScaled * 0.18),
        stylists: [
          { id: 'sty_1', name: 'Simran K.', role: 'Color Specialist', station: 'Station 2', rating: '4.9', servicesDone: 6, revenue: '₹6,800', revenueNum: 6800, workedHours: 7.5, revPerHour: 907, commissionEarned: 1224, commissionPct: 18, status: 'in_chair' },
          { id: 'sty_2', name: 'Priya N.', role: 'Aesthetician', station: 'Spa Room 1', rating: '4.9', servicesDone: 5, revenue: '₹4,500', revenueNum: 4500, workedHours: 6.5, revPerHour: 692, commissionEarned: 900, commissionPct: 20, status: 'available' },
          { id: 'sty_3', name: 'Rahul M.', role: 'Senior Stylist', station: 'Station 1', rating: '4.9', servicesDone: 4, revenue: '₹3,400', revenueNum: 3400, workedHours: 7.0, revPerHour: 486, commissionEarned: 680, commissionPct: 20, status: 'in_chair' },
          { id: 'sty_4', name: 'Arjun P.', role: 'Grooming', station: 'Station 3', rating: '4.8', servicesDone: 3, revenue: '₹2,100', revenueNum: 2100, workedHours: 5.5, revPerHour: 382, commissionEarned: 315, commissionPct: 15, status: 'available' },
          { id: 'sty_5', name: 'Meera T.', role: 'Keratin Artist', station: 'Station 4', rating: '4.8', servicesDone: 2, revenue: '₹1,650', revenueNum: 1650, workedHours: 4.0, revPerHour: 412, commissionEarned: 248, commissionPct: 15, status: 'break' }
        ]
      },
      salon_payroll_statutory_pulse: isSuperAdmin
        ? {
            month: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`,
            formatted: '₹1,68,400',
            totalNetPool: 168400,
            paidAmount: 98200,
            unpaidAmount: 70200,
            fixedBase: 126000,
            commissionsTotal: 34800,
            overtimePay: 7600,
            statutoryBurden: 19400,
            draftCount: 2,
            approvedCount: 1,
            paidCount: 3,
            totalStaff: 6,
            totalOvertimeHours: 11.5,
            kycVerifiedCount: 5,
            kycPendingCount: 1,
            disbursedPct: 58
          }
        : null,
      salon_top_treatments: isSuperAdmin
        ? {
            formatted: '42% Color',
            totalRev: Math.round(salonGrossScaled * 0.78),
            slices: [
              { id: 'color', name: 'Hair Color & Balayage', revenue: 18000, pctRevenue: 42, cases: 4, color: '#0d9488' },
              { id: 'skin', name: 'Skin & Facials', revenue: 10200, pctRevenue: 24, cases: 4, color: '#4f46e5' },
              { id: 'haircuts', name: 'Haircuts & Styling', revenue: 7700, pctRevenue: 18, cases: 8, color: '#f59e0b' },
              { id: 'spa', name: 'Keratin & Hair Spa', revenue: 6900, pctRevenue: 16, cases: 3, color: '#e11d48' }
            ],
            services: [
              { name: 'French Balayage & Gloss', category: 'Hair Color', count: 4, revenue: '₹18,000', revenueNum: 18000, pct: 42, durationMins: 120, revenuePerMin: 38 },
              { name: 'Hydra-Oxygen Glow Facial', category: 'Skin & Facials', count: 3, revenue: '₹8,400', revenueNum: 8400, pct: 24, durationMins: 75, revenuePerMin: 37 },
              { name: 'Precision Layer Cut', category: 'Haircuts', count: 6, revenue: '₹5,700', revenueNum: 5700, pct: 18, durationMins: 45, revenuePerMin: 21 },
              { name: 'Moroccan Hair Spa', category: 'Keratin & Spa', count: 3, revenue: '₹5,400', revenueNum: 5400, pct: 16, durationMins: 60, revenuePerMin: 30 }
            ]
          }
        : null,
      salon_rebook_retention_prompt: {
        formatted: '75%',
        sameDayRebookPct: 75,
        recallPct: 68,
        newPct: 32,
        recallCount: 42,
        newCount: 20,
        atRiskCount: 4,
        atRiskSpendTotal: 48200,
        segmentCounts: { VIP: 14, Regular: 28, New: 16, AtRisk: 4 },
        retentionSeries: [
          { label: 'W1', pct: 58, repeatCount: 14, newCount: 10 },
          { label: 'W2', pct: 64, repeatCount: 16, newCount: 9 },
          { label: 'W3', pct: 62, repeatCount: 15, newCount: 9 },
          { label: 'W4', pct: 74, repeatCount: 20, newCount: 7 },
          { label: 'W5', pct: 78, repeatCount: 21, newCount: 6 },
          { label: 'W6', pct: 71, repeatCount: 17, newCount: 7 }
        ],
        atRiskClients: [
          { name: 'Kavita Sundaram', phone: '+91 98201 11223', totalSpent: 21400, daysSinceVisit: 54, segment: 'At-Risk', preferredStylist: 'Simran K.' },
          { name: 'Meera Patel', phone: '+91 98765 88990', totalSpent: 14800, daysSinceVisit: 49, segment: 'At-Risk', preferredStylist: 'Priya N.' },
          { name: 'Pooja Hegde', phone: '+91 98765 43124', totalSpent: 12000, daysSinceVisit: 46, segment: 'At-Risk', preferredStylist: 'Simran K.' }
        ],
        cohorts: [
          { cohort: 'Returning Guests', pct: 68 },
          { cohort: 'First-Time Visitors', pct: 32 }
        ]
      },
      salon_revenue_expense_trend: isSuperAdmin
        ? {
            formatted: '77%',
            netMargin: '77%',
            totalBilled: salonGrossScaled,
            totalCollected: salonExpenseScaled,
            netProfit: salonNetScaled,
            peakLabel: peakSalon ? `${peakSalon.label} (₹${Math.round(peakSalon.revenue || 0).toLocaleString('en-IN')})` : 'Peak',
            points: salonPoints.map((pt) => {
              const net = (pt.revenue || 0) - (pt.expenses || 0);
              return {
                ...pt,
                net,
                marginPct: pt.revenue ? Math.round((net / pt.revenue) * 100) : 77
              };
            })
          }
        : null,
      salon_retail_product_depletion: {
        lowStockCount: 3,
        outOfStockCount: 1,
        backbarLowCount: 2,
        retailLowCount: 1,
        healthyCount: 24,
        totalProducts: 27,
        autoRestockProtected: 1,
        retailPotentialMarginPct: 44,
        formatted: '3 Low',
        items: [
          { name: 'Schwarzkopf BlondMe Developer', category: 'Backbar Supply', inStock: 0, threshold: 3, marginPct: 0, autoRestockEnabled: false },
          { name: 'Olaplex No. 3 Perfector', category: 'Backbar Supply', inStock: 1, threshold: 4, marginPct: 38, autoRestockEnabled: true },
          { name: "L'Oréal Serie Expert Shampoo", category: 'Retail Product', inStock: 2, threshold: 5, marginPct: 46, autoRestockEnabled: false }
        ]
      },
      salon_google_reputation: isSuperAdmin
        ? {
            formatted: '4.9',
            rating: '4.9',
            reviewCount: 186,
            directFiveStar: 142,
            interceptedCount: '8',
            invitesSent: '248',
            conversionLabel: '68% to Google',
            starDistribution: [
              { stars: 5, pct: 86 },
              { stars: 4, pct: 9 },
              { stars: 3, pct: 3 },
              { stars: 2, pct: 1 },
              { stars: 1, pct: 1 }
            ]
          }
        : null,
      salon_loyalty_expiries: {
        formatted: '3 Expiring',
        dueCount: 3,
        totalBalanceAtRisk: '₹14,500',
        totalWalletLiability: 24800,
        totalPointsOutstanding: 6420,
        urgencyBuckets: { urgent3d: 1, soon7d: 1, upcoming15d: 1 },
        items: [
          { client: 'Ananya Sharma', package: 'Bridal Glow 6-Session Pass', remaining: '2/6 left', remainingSessions: 2, totalSessions: 6, expires: '3d left', daysLeft: 3, sessionsValue: 6400 },
          { client: 'Meera Nair', package: 'Keratin Care Pack', remaining: '1/4 left', remainingSessions: 1, totalSessions: 4, expires: '6d left', daysLeft: 6, sessionsValue: 4200 },
          { client: 'Pooja Hegde', package: 'Hydra Facial Series', remaining: '2/5 left', remainingSessions: 2, totalSessions: 5, expires: '12d left', daysLeft: 12, sessionsValue: 3900 }
        ]
      },
      salon_consultation_alerts: {
        formatted: '2 Due',
        dueCount: 2,
        allergyCount: 2,
        signedToday: 7,
        compliancePct: 88,
        items: [
          { client: 'Sanya Malhotra', service: 'Glycolic Peel 30%', category: 'Skin & Spa', alert: 'Allergy Flagged', hasAllergies: true, status: 'flagged' },
          { client: 'Ananya Sharma', service: 'Ammonia-Free Balayage', category: 'Chemical & Color', alert: 'Waiver Pending', hasAllergies: false, status: 'pending' }
        ]
      },
      salon_cross_branch_footfall: isSuperAdmin
        ? {
            outletCount: 3,
            formatted: '3 Outlets',
            outlets: [
              { name: 'Calicut Flagship', bookings: 28, revenue: 38400, occupancy: '88%' },
              { name: 'Kochi Spa Studio', bookings: 22, revenue: 29500, occupancy: '76%' },
              { name: 'Bangalore Suite', bookings: 16, revenue: 21800, occupancy: '68%' }
            ]
          }
        : null,

      // ─────────────────────────────────────────────────────────────────────────
      // 3. DEVELOPER OS
      // ─────────────────────────────────────────────────────────────────────────
      dev_developer_units: {
        totalAvailable: 6,
        formatted: '6 Available',
        booked: 3,
        totalInventory: 9,
        absorptionRate: '14.5 units / mo'
      },
      dev_absorption_velocity: isSuperAdmin
        ? {
            percentage: 68,
            formatted: '14.5 / mo',
            velocity: '68% Tower A Sell-Through',
            status: 'On Track'
          }
        : null,
      dev_active_crm_inquiries: {
        total: 9,
        formatted: '9 Inquiries',
        avgSla: '4.2m avg SLA',
        highIntent: 8,
        leads: [
          { name: 'Amit Verma', requirement: '3BHK Sea View · Worli', budget: '₹4.5–5.0 Cr', score: 92, stage: 'Negotiation', country: 'IN' },
          { name: 'Priya Patel', requirement: '2BHK Terrace · Bandra', budget: '₹2.8–3.2 Cr', score: 86, stage: 'Site Visit Scheduled', country: 'IN' },
          { name: 'Karan Singhal', requirement: 'Skyline Penthouse', budget: '₹6.5–7.0 Cr', score: 96, stage: 'Booked', country: 'AE' },
          { name: 'Rohan Malhotra', requirement: '4BHK Corner Wing', budget: '₹5.1 Cr', score: 84, stage: 'Negotiation', country: 'IN' }
        ]
      },
      dev_site_visits_tour: {
        totalVisits: devToursScaled,
        formatted: `${devToursScaled} Tours`,
        confirmedToday: Math.max(1, Math.round(devToursScaled * 0.2)),
        conversionRate: '28.9% conversion',
        points: devPoints
      },
      dev_total_pipeline_value: isSuperAdmin
        ? {
            tokenedGrossValue: `${devPipelineCr} Cr`,
            formatted: `₹ ${devPipelineCr} Cr`,
            tokensReceivedCount: Math.max(1, Math.round(3 * realEstateMultiplier)),
            avgTokenSize: '₹15.0 L avg token',
            points: devPoints
          }
        : null,
      dev_recent_units_inventory_grid: {
        unitCount: 4,
        formatted: '4 Key Units',
        units: [
          { unit: 'A-1002', floor: 10, type: '3BHK', sqft: 1850, status: 'Available', price: '₹3.40 Cr' },
          { unit: 'A-1003', floor: 10, type: '3BHK', sqft: 1850, status: 'Reserved', price: '₹3.45 Cr' },
          { unit: 'B-1201', floor: 12, type: '4BHK', sqft: 2400, status: 'Available', price: '₹4.80 Cr' },
          { unit: 'B-1402', floor: 14, type: '4BHK', sqft: 2650, status: 'Available', price: '₹5.25 Cr' }
        ]
      },
      dev_booking_deals_bba: {
        formatted: '3 Allotments',
        totalValue: '₹11.85 Cr',
        deals: [
          { dealNumber: 'BBA-2026-104', project: 'Skyline Elysium A-1002', buyer: 'Aditi Sharma', value: '₹3.40 Cr', commission: '₹6.8 L split', stage: 'BBA Drafted', dealType: 'Primary Allotment' },
          { dealNumber: 'BBA-2026-108', project: 'Palm Horizon B-1201', buyer: 'Vikram Seth', value: '₹4.80 Cr', commission: '₹9.6 L split', stage: 'Token Cleared', dealType: 'Allotment' },
          { dealNumber: 'BBA-2026-112', project: 'Skyline Elysium A-1504', buyer: 'Karan Singhal', value: '₹3.65 Cr', commission: '₹7.3 L split', stage: 'Allotment Issued', dealType: 'Agreement Signed' }
        ]
      },
      dev_construction_milestone_meter: isSuperAdmin
        ? {
            percentage: 75,
            formatted: '75% Complete',
            slabCompleted: 24,
            totalSlabs: 32,
            reraDeadline: 'Dec 2027',
            status: 'On Schedule'
          }
        : null,
      dev_rera_escrow_balances: isSuperAdmin
        ? {
            designatedBalance: '₹14.85 Cr',
            formatted: '₹ 14.85 Cr',
            retentionPercent: '70% retained',
            complianceScore: '100% Compliant'
          }
        : null,
      dev_channel_partner_pipeline: {
        activeBrokers: 42,
        formatted: '42 Brokers',
        topPartnerBookings: [
          { agency: 'Knight Frank Mandate', bookings: 4, tokenedValue: '₹14.2 Cr' },
          { agency: 'Square Yards Premier', bookings: 3, tokenedValue: '₹9.8 Cr' }
        ]
      },
      dev_pipo_ai_insights: {
        formatted: '3 Signals',
        headline: '14.5 units/mo absorption across tracked towers',
        insights: [
          { label: 'Inventory Absorption', detail: '3 units booked out of 9 tracked; upper-floor 3BHK stock turning over 1.8x faster.' },
          { label: 'Inquiry & Tour SLA', detail: '9 qualified buyer inquiries active with 38 site tours logged this month.' },
          { label: 'Escrow & Snags', detail: '70% statutory escrow funded; 6 open pre-handover quality snags under contractor fix.' }
        ]
      },
      dev_demand_collections: isSuperAdmin
        ? {
            formatted: '₹ 2.85 Cr Due',
            collectedThisMonth: '₹6.40 Cr collected',
            overdueCount: 3,
            items: [
              { milestone: '24th Slab Casting Demand', raised: '₹4.20 Cr', collected: '78% Realized' },
              { milestone: 'Plinth & Podium Milestone', raised: '₹3.10 Cr', collected: '94% Realized' },
              { milestone: 'Brickwork & Plaster Call', raised: '₹1.95 Cr', collected: '62% Realized' }
            ]
          }
        : null,
      dev_snag_handover: {
        formatted: '6 Open Snags',
        readyForKeys: 4,
        clearanceRate: '91% cleared',
        items: [
          { unit: 'Tower A · 802', issue: 'Balcony UPVC seal alignment', status: 'Assigned' },
          { unit: 'Tower A · 904', issue: 'Final MEP pressure test', status: 'Ready for Keys' },
          { unit: 'Tower B · 401', issue: 'Master bath marble polish', status: 'In Progress' }
        ]
      },
      dev_multi_project_portfolio: isSuperAdmin
        ? {
            projectCount: 2,
            formatted: '2 Sites',
            projects: [
              { name: 'Skyline Elysium', location: 'Worli', unitsLeft: 6, value: '₹22.5 Cr' },
              { name: 'Palm Horizon', location: 'Juhu', unitsLeft: 14, value: '₹48.0 Cr' }
            ]
          }
        : null,

      // ─────────────────────────────────────────────────────────────────────────
      // 4. BROKER OS (19 Widgets)
      // ─────────────────────────────────────────────────────────────────────────
      broker_active_leads: {
        total: 9,
        formatted: '9 Buyers',
        avgSla: '4.2m avg SLA',
        highIntent: 8,
        leads: [
          { name: 'Amit Verma', budget: '₹4.5–5.0 Cr', requirement: '3BHK Sea View · Worli', score: 92, stage: 'Negotiation', country: 'IN' },
          { name: 'Priya Patel', budget: '₹2.8–3.2 Cr', requirement: '2BHK Bandra West', score: 85, stage: 'Site Visit Scheduled', country: 'IN' },
          { name: 'Karan Singhal', budget: '₹6.5–7.0 Cr', requirement: 'Luxury Penthouse', score: 96, stage: 'Booked', country: 'AE' },
          { name: 'Neha Malhotra', budget: '₹3.1 Cr', requirement: '3BHK High Floor', score: 81, stage: 'Shortlisted', country: 'IN' }
        ]
      },
      broker_today_showings: {
        scheduledShowings: brokerShowingsScaled,
        formatted: `${brokerShowingsScaled} Showings`,
        confirmed: Math.max(1, Math.round(brokerShowingsScaled * 0.8)),
        upcomingNext: 'Skyline Elysium 1002 · 3:30 PM',
        visits: [
          { clientName: 'Aditi Sharma', time: '03:30 PM', projectName: 'Skyline Elysium A-1002', agentName: 'Kunal R.', status: 'Scheduled' },
          { clientName: 'Rohan Malhotra', time: '05:15 PM', projectName: 'Palm Vista B-804', agentName: 'Pooja T.', status: 'Confirmed' },
          { clientName: 'Sneha Kapoor', time: '11:30 AM', projectName: 'One BKC Commercial', agentName: 'Deepak S.', status: 'Completed' }
        ],
        points: brokerPoints.map((pt) => ({
          ...pt,
          revenue: pt.billed ?? 0,
          expenses: Math.max(0, (pt.billed ?? 0) - (pt.collected ?? 0)),
          bookings: pt.visits ?? 0
        }))
      },
      broker_mandate_inventory_pulse: {
        activeMandatesCount: 4,
        mandateUnitsAvailable: 26,
        mandateUnitsTotal: 48,
        formatted: '26 Avail',
        bookedCount: 22,
        percentage: 46,
        status: '4 Mandates Active'
      },
      broker_gross_brokerage_revenue: isSuperAdmin
        ? {
            amount: Math.round(3543000 * realEstateMultiplier),
            formatted: `₹ ${brokerRevLac} L`,
            payoutClearanceRate: '85% cleared',
            percentage: 85,
            points: brokerPoints.map((pt) => ({
              ...pt,
              revenue: pt.billed ?? 0,
              expenses: Math.max(0, (pt.billed ?? 0) - (pt.collected ?? 0)),
              bookings: pt.visits ?? 0
            })),
            currency: '₹'
          }
        : null,
      broker_payout_clearances: isSuperAdmin
        ? {
            payoutClearancePercent: 85,
            formatted: '85% Cleared',
            clearedThisMonth: `₹${(30.11 * realEstateMultiplier).toFixed(2)} L`,
            pendingDeveloperClearance: `₹${(5.32 * realEstateMultiplier).toFixed(2)} L`,
            percentage: 85
          }
        : null,
      broker_total_pipeline_value: isSuperAdmin
        ? {
            amount: Math.round(177100000 * realEstateMultiplier),
            formatted: `₹ ${brokerPipeCr} Cr`,
            velocity: `+18.4% (${timeScope})`,
            dealsInFlight: Math.max(1, Math.round(4 * realEstateMultiplier)),
            points: brokerPoints
          }
        : null,
      broker_post_booking_collections: isSuperAdmin
        ? {
            amount: Math.round(1450000 * realEstateMultiplier),
            formatted: `₹${(14.5 * realEstateMultiplier).toFixed(1)} L`,
            pendingCollectionsAmount: Math.round(1450000 * realEstateMultiplier),
            loansInProgressCount: 5,
            subBrokersCount: 6,
            percentage: 72
          }
        : null,
      broker_tax_tds_ledger: isSuperAdmin
        ? {
            formatted: `₹${(6.38 * realEstateMultiplier).toFixed(2)} L`,
            gstLiability: `₹${(6.38 * realEstateMultiplier).toFixed(2)} L`,
            tdsDeducted: `₹${(1.77 * realEstateMultiplier).toFixed(2)} L`,
            ancillaryRevenue: `₹${(3.2 * realEstateMultiplier).toFixed(2)} L`,
            accountingStatus: 'Tally Prime XML'
          }
        : null,
      broker_live_deal_negotiations: {
        dealCount: 2,
        formatted: '2 Deals',
        deals: [
          { dealNumber: 'DL-2026-001', project: 'Skyline Elysium A-1002', buyer: 'Aditi Sharma', offer: '₹3.35 Cr', ask: '₹3.40 Cr', commission: '₹6.7 L split', stage: 'Token In-Progress', dealType: 'Primary' },
          { dealNumber: 'DL-2026-004', project: 'Palm Vista B-804', buyer: 'Vikram Seth', offer: '₹2.70 Cr', ask: '₹2.75 Cr', commission: '₹5.4 L split', stage: 'Agreement Review', dealType: 'Resale' }
        ]
      },
      broker_inventory_hot_picks: {
        pickCount: 2,
        formatted: '2 Mandates',
        picks: [
          { project: 'Godrej Horizon', unit: '3BHK High Floor', commission: '2.5% fee', payoutSpeed: '7 Days' },
          { project: 'Lodha Park', unit: '2BHK Luxury', commission: '3.0% fee', payoutSpeed: '14 Days' }
        ]
      },
      broker_handover_snags_assets: {
        openSnagsCount: 3,
        managedAssetsCount: 8,
        openMaintenanceTicketsCount: 2,
        formatted: '3 Snags',
        items: [
          { unit: 'Tower A · 1002', issue: 'Balcony glass gasket sealing', status: 'Assigned' },
          { unit: 'Marina Gate · 1404', issue: 'NRI lease painting inspection', status: 'In Progress' }
        ]
      },
      broker_brokerage_velocity_trend: isSuperAdmin
        ? {
            formatted: `₹ ${brokerRevLac} L`,
            revenueFormatted: `₹ ${brokerRevLac} L`,
            clearedFormatted: `₹${(30.11 * realEstateMultiplier).toFixed(2)} L`,
            dealsClosedCount: Math.max(1, Math.round(4 * realEstateMultiplier)),
            clearancePct: 85,
            points: brokerPoints.map((pt) => ({
              ...pt,
              revenue: pt.billed ?? 0,
              expenses: Math.max(0, (pt.billed ?? 0) - (pt.collected ?? 0)),
              bookings: pt.visits ?? 0
            }))
          }
        : null,
      broker_agent_closing_leaderboard: isSuperAdmin
        ? {
            agentCount: 3,
            formatted: '3 Agents',
            agents: [
              { name: 'Kunal R.', closed: 3, commission: '₹14.2 L', conversion: '38%' },
              { name: 'Pooja T.', closed: 2, commission: '₹11.5 L', conversion: '31%' },
              { name: 'Deepak S.', closed: 2, commission: '₹9.7 L', conversion: '26%' }
            ]
          }
        : null,
      broker_marketing_lead_roi: isSuperAdmin
        ? {
            conversionRate: '99acres + MB',
            formatted: 'Synced',
            costPerLead: 'Portal Feed',
            bestChannel: '99acres Featured Feed'
          }
        : null,
      broker_pipo_ai_insights: {
        formatted: '3 Signals',
        headline: '4 high-intent buyer matches identified',
        insights: [
          { label: 'Buyer Requirement Match', detail: 'Karan Singhal matches 96% with Skyline Elysium Penthouse mandate (₹6.5 Cr bracket).' },
          { label: 'Closing Momentum', detail: '2 negotiations approaching agreement clearance representing ₹12.1 L brokerage.' },
          { label: 'Portal Syndication', detail: '99acres & MagicBricks portal feeds live with masked developer flyers.' }
        ]
      },
      broker_rental_renewals: {
        formatted: '4 Renewals',
        expiring30d: 4,
        rentArrearsCount: 1,
        items: [
          { property: 'Marina Gate T1 · 1404', tenant: 'Omar Al-Futtaim', rent: 'AED 185,000/yr', status: 'Renews in 18d' },
          { property: 'Oberoi Woods · B-902', tenant: 'Rohan Kulkarni', rent: '₹1.45 L/mo', status: 'Renews in 24d' },
          { property: 'One BKC Commercial · 602', tenant: 'FinEdge Advisors', rent: '₹4.80 L/mo', status: 'Rent Due (4d)' }
        ]
      },
      broker_kyc_title_room: {
        formatted: '3 In Review',
        clearedCount: 11,
        pendingCount: 3,
        items: [
          { deal: 'Skyline Elysium A-1002', doc: 'Buyer PAN & NRI POA Attestation', status: 'Pending Buyer' },
          { deal: 'Palm Vista B-804', doc: 'Title Search & Society NOC', status: 'Verified' },
          { deal: 'Downtown Views II · 2208', doc: 'DLD Form F & Trakheesi Permit', status: 'Ready to Sign' }
        ]
      },
      broker_overdue_tranches: isSuperAdmin
        ? {
            formatted: '2 Overdue',
            count: 2,
            overdueAmount: Math.round(532000 * realEstateMultiplier),
            overdueAmountFormatted: `₹${(5.32 * realEstateMultiplier).toFixed(2)} L`,
            overdueTranches: [
              {
                developerName: 'Skyline Luxury Infra',
                dealNumber: 'DL-2026-001',
                propertyTitle: 'Skyline Elysium A-1002',
                trancheName: 'BBA Execution Split',
                amount: 320000,
                formattedAmount: '₹3.20 L'
              },
              {
                developerName: 'Palm Vista Developers',
                dealNumber: 'DL-2026-004',
                propertyTitle: 'Palm Vista B-804',
                trancheName: 'Plinth Release Tranche',
                amount: 212000,
                formattedAmount: '₹2.12 L'
              }
            ]
          }
        : null,
      broker_multi_office_network: isSuperAdmin
        ? {
            officeCount: 2,
            formatted: '2 Desks',
            offices: [
              { city: 'Mumbai Flagship', activeDeals: 18, revenue: '₹48.2 L' },
              { city: 'Dubai DIFC Desk', activeDeals: 9, revenue: 'AED 6.4M' }
            ]
          }
        : null,
      wedding_confirmed_guests: {
        formatted: '0 Guests',
        status: '0/0 families attending',
        percentage: 0,
        confirmedHh: 0,
        partialHh: 0,
        maybeHh: 0,
        pendingHh: 0,
        declinedHh: 0,
        items: []
      },
      wedding_room_readiness: {
        formatted: '0/0',
        status: '0 visible to guests',
        percentage: 0,
        totalRooms: 0,
        publishedRooms: 0,
        draftRooms: 0,
        availableRooms: 0,
        maintenanceRooms: 0,
        items: []
      },
      wedding_reply_triage: {
        formatted: 'All Caught Up',
        status: '0 voice · 0 text',
        totalPending: 0,
        audioReplies: 0,
        textReplies: 0,
        followUps: 0,
        unlinkedNums: 0,
        noReplyCount: 0,
        items: []
      },
      wedding_ceremony_pulse: {
        formatted: 'No Ceremonies Yet',
        status: '0 ceremonies',
        isLiveNow: false,
        items: []
      },
      wedding_readiness_radar: {
        formatted: '0 Blockers',
        status: 'Syncing live readiness',
        blockersCount: 0,
        items: []
      },
      wedding_catering_dietary: {
        formatted: '0 Plates',
        status: 'No confirmed plates yet',
        dietaryEntries: [],
        maybePax: 0,
        kidsCount: 0,
        items: []
      },
      wedding_pickup_batches: {
        formatted: '0 Vehicles',
        status: '0 active crew passes',
        activePasses: 0,
        batchesCount: 0,
        completedBatches: 0,
        items: []
      },
      wedding_host_approvals: {
        formatted: '0 Pending',
        status: 'All approvals clear',
        pendingCount: 0,
        totalGates: 3,
        items: []
      },
      wedding_id_and_tickets_tracker: {
        formatted: '0 / 0 IDs',
        status: '0 / 0 family tickets uploaded',
        idUploaded: 0,
        idMissing: 0,
        outstationMembers: 0,
        ticketsUploaded: 0,
        ticketsPending: 0,
        items: []
      },
      wedding_ground_crew_roster: {
        formatted: '0 Active Crew',
        status: '0 Free · 0 Busy · 0 Break',
        freeCount: 0,
        busyCount: 0,
        breakCount: 0,
        activeCount: 0,
        waitingArrivals: 0,
        items: []
      },
      wedding_moments_and_table_qr: {
        formatted: '0 Approved',
        status: '0 awaiting moderation · Table QR Active',
        pendingCount: 0,
        approvedCount: 0,
        hiddenCount: 0,
        tableQrEnabled: true,
        daysToArchiveLock: 45,
        items: []
      },
      wedding_whatsapp_delivery_health: {
        formatted: '0 Sent Today',
        status: '0 scheduled · 0 failed',
        sentToday: 0,
        scheduled24h: 0,
        failedCount: 0,
        optOutCount: 0,
        approvedTemplatesCount: 0,
        items: []
      }
    };

    const authHeader = req.headers.get('authorization');
    const cookieHeader = req.headers.get('cookie');
    const tenantHeader = req.headers.get('x-tenant-id');
    if (authHeader || (vertical === 'wedding_os' && cookieHeader)) {
      try {
        const apiBase = (
          process.env.KERNEL_API_URL ||
          process.env.NEXT_PUBLIC_API_URL ||
          'http://localhost:5000'
        ).replace(/\/+$/, '');
        let backendPath = '';
        if (vertical === 'dental') {
          backendPath = `/api/dental/widgets-telemetry?timeScope=${encodeURIComponent(timeScope)}&branchId=${encodeURIComponent(branchId || 'all')}`;
        } else if (vertical === 'salon') {
          const salonQs = new URLSearchParams({
            timeScope,
            branchId: String(branchId || 'all'),
            ...(branchName ? { branchName: String(branchName) } : {}),
            ...(selectedDate ? { selectedDate: String(selectedDate) } : {}),
            ...(roleId ? { roleId: String(roleId) } : {}),
            ...(personaRole ? { personaRole: String(personaRole) } : {}),
            ...(staffId ? { staffId: String(staffId) } : {}),
            ...(staffName ? { staffName: String(staffName) } : {}),
            ...(staffEmail ? { staffEmail: String(staffEmail) } : {})
          });
          backendPath = `/api/salon/widgets-telemetry?${salonQs.toString()}`;
        } else if (vertical === 'developer_os' || vertical === 'broker_os') {
          const qs = new URLSearchParams({
            vertical,
            timeScope,
            country: country || 'GLOBAL',
            ...(branchId ? { branchId: String(branchId) } : {}),
            ...(branchName ? { branchName: String(branchName) } : {}),
            ...(selectedDate ? { selectedDate: String(selectedDate) } : {}),
            ...(roleId ? { roleId: String(roleId) } : {}),
            ...(personaRole ? { personaRole: String(personaRole) } : {}),
            ...(staffId ? { staffId: String(staffId) } : {}),
            ...(staffName ? { staffName: String(staffName) } : {}),
            ...(staffEmail ? { staffEmail: String(staffEmail) } : {})
          });
          backendPath = `/api/real-estate/telemetry?${qs.toString()}`;
        } else if (vertical === 'wedding_os') {
          const wQs = new URLSearchParams({ timeScope });
          if (weddingId) wQs.set('weddingId', String(weddingId));
          backendPath = `/api/wedding/planner/widgets-telemetry?${wQs.toString()}`;
        }

        if (backendPath) {
          const liveRes = await fetch(`${apiBase}${backendPath}`, {
            headers: {
              ...(authHeader ? { Authorization: authHeader } : {}),
              ...(cookieHeader ? { cookie: cookieHeader } : {}),
              ...(tenantHeader ? { 'x-tenant-id': tenantHeader } : {})
            },
            signal: AbortSignal.timeout(8000)
          });
          if (liveRes.ok) {
            const liveJson = await liveRes.json();
            if (liveJson?.success && liveJson?.telemetry && typeof liveJson.telemetry === 'object') {
              for (const [k, v] of Object.entries(liveJson.telemetry)) {
                if (!isSuperAdmin && ADMIN_ONLY_WIDGET_KEYS.has(k)) {
                  (telemetry as Record<string, unknown>)[k] = null;
                } else {
                  (telemetry as Record<string, unknown>)[k] = v;
                }
              }
            }
          }
        }
      } catch {
        // Retain time-scoped fallback telemetry when backend is unreachable or unauthenticated
      }
    }

    let responseData = telemetry;
    if (Array.isArray(widgetIds) && widgetIds.length > 0) {
      responseData = {};
      widgetIds.forEach((id: string) => {
        responseData[id] = telemetry[id] !== undefined ? telemetry[id] : null;
      });
    }

    return NextResponse.json({
      success: true,
      timestamp: Date.now(),
      vertical,
      branchId: branchId || 'default',
      isSuperAdmin: !!isSuperAdmin,
      timeScope,
      data: responseData
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Telemetry resolution failed' },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const vertical = searchParams.get('vertical') || 'dental';
  const isSuperAdmin = searchParams.get('isSuperAdmin') === 'true';
  const timeScope = searchParams.get('timeScope') || 'week';
  const weddingId = searchParams.get('weddingId') || undefined;

  return POST(
    new NextRequest(req.url, {
      method: 'POST',
      headers: req.headers,
      body: JSON.stringify({ vertical, isSuperAdmin, timeScope, weddingId })
    })
  );
}
