import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { vertical, branchId, isSuperAdmin = true, widgetIds, timeScope = 'week' } = body;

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
        chartData: [4, 6, 8, 12, 10, 4, 2],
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
        ]
      },
      clinic_clinical_production: isSuperAdmin
        ? {
            amount: clinicProdScaled,
            formatted: `₹ ${clinicProdScaled.toLocaleString('en-IN')}`,
            change: `+16.8% vs prev ${timeScope}`,
            avgCaseValue: 5330,
            goalAmount: Math.round(clinicProdScaled * 1.25),
            completionPct: 80,
            currency: '₹',
            timeScope
          }
        : null,
      clinic_collections_received: isSuperAdmin
        ? {
            amount: clinicCollScaled,
            formatted: `₹ ${clinicCollScaled.toLocaleString('en-IN')}`,
            realizationRate: '63% realized',
            realizationPct: 63,
            channels: 'UPI / Card / Cash / TPA',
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
            peakLabel: 'Wed (₹42,500)',
            points: [
              { label: 'Mon', subLabel: 'Day 1', billed: Math.round(clinicProdScaled * 0.14), collected: Math.round(clinicCollScaled * 0.14), visits: 7 },
              { label: 'Tue', subLabel: 'Day 2', billed: Math.round(clinicProdScaled * 0.16), collected: Math.round(clinicCollScaled * 0.15), visits: 8 },
              { label: 'Wed', subLabel: 'Peak', billed: Math.round(clinicProdScaled * 0.22), collected: Math.round(clinicCollScaled * 0.21), visits: 11, isPeak: true },
              { label: 'Thu', subLabel: 'Day 4', billed: Math.round(clinicProdScaled * 0.15), collected: Math.round(clinicCollScaled * 0.16), visits: 7 },
              { label: 'Fri', subLabel: 'Day 5', billed: Math.round(clinicProdScaled * 0.18), collected: Math.round(clinicCollScaled * 0.19), visits: 9 },
              { label: 'Sat', subLabel: 'Day 6', billed: Math.round(clinicProdScaled * 0.15), collected: Math.round(clinicCollScaled * 0.15), visits: 6 }
            ]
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
      // 2. SALON OS (Keys Aligned 1:1 with WidgetRegistry.ts)
      // ─────────────────────────────────────────────────────────────────────────
      salon_total_bookings: {
        total: salonBookingsScaled,
        formatted: `${salonBookingsScaled} Bookings`,
        completed: Math.round(salonBookingsScaled * 0.68),
        inChair: Math.min(6, Math.round(salonBookingsScaled * 0.2)),
        upcoming: Math.max(1, Math.round(salonBookingsScaled * 0.12)),
        breakdown: {
          done: Math.round(salonBookingsScaled * 0.68),
          inChair: Math.min(6, Math.round(salonBookingsScaled * 0.2)),
          pending: Math.max(1, Math.round(salonBookingsScaled * 0.1)),
          cancelled: Math.max(0, Math.round(salonBookingsScaled * 0.02))
        },
        onTimeRate: '92% on-time',
        timeScope
      },
      salon_avg_waiting_time: {
        avgMinutes: 14,
        formatted: '14 Mins',
        currentlyWaiting: 4,
        seatingTarget: '15 mins SLA'
      },
      salon_gross_earnings: isSuperAdmin
        ? {
            amount: salonGrossScaled,
            formatted: `₹ ${salonGrossScaled.toLocaleString('en-IN')}`,
            serviceAmount: Math.round(salonGrossScaled * 0.8),
            retailAmount: Math.round(salonGrossScaled * 0.2),
            change: `+14.2% vs prev ${timeScope}`,
            currency: '₹',
            timeScope
          }
        : null,
      salon_operating_expenses: isSuperAdmin
        ? {
            amount: salonExpenseScaled,
            formatted: `₹ ${salonExpenseScaled.toLocaleString('en-IN')}`,
            supplies: Math.round(salonExpenseScaled * 0.55),
            utilities: Math.round(salonExpenseScaled * 0.35),
            percentOfGross: '22.8%',
            timeScope
          }
        : null,
      salon_net_profit: isSuperAdmin
        ? {
            amount: salonNetScaled,
            formatted: `₹ ${salonNetScaled.toLocaleString('en-IN')}`,
            margin: '77.2%',
            rating: '77.2% Net Margin',
            timeScope
          }
        : null,
      salon_payment_tender: isSuperAdmin
        ? {
            formatted: '₹ 18,450',
            totalAmount: 18450,
            serviceSplit: '₹14.8k Services',
            retailSplit: '₹3.6k Retail',
            tenders: [
              { label: 'UPI / QR', amount: '₹11,200', pct: 61, color: '#0d9488' },
              { label: 'Cards / POS', amount: '₹4,850', pct: 26, color: '#4f46e5' },
              { label: 'Cash Register', amount: '₹2,400', pct: 13, color: '#d97706' }
            ]
          }
        : null,
      salon_chair_utilization: {
        totalStations: 6,
        inUse: 5,
        formatted: '5 of 6 Stations',
        utilizationRate: '83% Occupancy',
        stations: [
          { station: 1, stylist: 'Kavita M.', service: 'Balayage Color', remaining: '35m', status: 'busy' },
          { station: 2, stylist: 'Rohit K.', service: 'Fade & Beard', remaining: '10m', status: 'busy' },
          { station: 3, stylist: 'Simran S.', service: 'Keratin Care', remaining: '45m', status: 'busy' },
          { station: 4, stylist: 'Arjun P.', service: 'Blowout', remaining: '15m', status: 'busy' },
          { station: 5, stylist: 'Neha D.', service: 'Gel Nails', remaining: '20m', status: 'busy' },
          { station: 6, stylist: 'Open Bay', service: 'Sanitized', remaining: 'Ready', status: 'free' }
        ]
      },
      salon_live_floor_queue: {
        formatted: '6 of 8 Occupied',
        occupancyLabel: '75% Floor Occupancy',
        items: [
          { id: 'sq1', clientName: 'Kavita Sundaram', service: 'French Balayage & Hair Spa', stylist: 'Simran K.', station: 'Station 2', price: 4500, time: '11:30 AM', status: 'in_chair', isVip: true },
          { id: 'sq2', clientName: 'Rohan Deshmukh', service: 'Beard Sculpt & Charcoal Steam', stylist: 'Rahul M.', station: 'Station 1', price: 850, time: '12:00 PM', status: 'checked_in', isVip: false },
          { id: 'sq3', clientName: 'Ananya Sharma', service: 'Hydra-Oxygen Glow Facial', stylist: 'Priya N.', station: 'Spa Room 1', price: 2800, time: '12:30 PM', status: 'confirmed', isVip: true },
          { id: 'sq4', clientName: 'Vikram Malhotra', service: 'Precision Hair Cut & Style', stylist: 'Rahul M.', station: 'Station 1', price: 650, time: '10:00 AM', status: 'completed', isVip: false }
        ]
      },
      salon_walkin_waitlist: {
        formatted: '3 Waiting',
        waitingCount: 3,
        avgWait: '14 mins',
        items: [
          { id: 'wl_1', clientName: 'Meenakshi Sundaram', service: 'Keratin Express Blowout', stylist: 'Meera T.', waitTime: '8m wait' },
          { id: 'wl_2', clientName: 'Rajesh Kulkarni', service: 'Classic Scissor Cut & Trim', stylist: 'Station 3', waitTime: '14m wait' },
          { id: 'wl_3', clientName: 'Sneha Patel', service: 'Hydra-Oxygen Facial Glow', stylist: 'Priya N.', waitTime: '22m wait' }
        ]
      },
      salon_stylist_leaderboard: {
        formatted: '5 Stylists',
        activeCount: 5,
        totalCommissionsDue: Math.round(salonGrossScaled * 0.18),
        stylists: [
          { id: 'sty_1', name: 'Simran K.', station: 'Station 2', rating: '4.9', servicesDone: 6, revenue: '₹6,800', status: 'in_chair' },
          { id: 'sty_2', name: 'Priya N.', station: 'Spa Room 1', rating: '4.9', servicesDone: 5, revenue: '₹4,500', status: 'available' },
          { id: 'sty_3', name: 'Rahul M.', station: 'Station 1', rating: '4.9', servicesDone: 4, revenue: '₹3,400', status: 'in_chair' },
          { id: 'sty_4', name: 'Arjun P.', station: 'Station 3', rating: '4.8', servicesDone: 3, revenue: '₹2,100', status: 'available' },
          { id: 'sty_5', name: 'Meera T.', station: 'Station 4', rating: '4.8', servicesDone: 2, revenue: '₹1,650', status: 'break' }
        ]
      },
      salon_top_treatments: isSuperAdmin
        ? {
            formatted: '42% Balayage',
            topService: 'French Balayage',
            services: [
              { name: 'French Balayage & Gloss Toner', count: 4, revenue: '₹18,000', pct: 42 },
              { name: 'Hydra-Oxygen Glow Facial', count: 3, revenue: '₹8,400', pct: 24 },
              { name: 'Precision Layer Cut & Blow Dry', count: 6, revenue: '₹5,700', pct: 18 },
              { name: 'Classic Scissor Cut & Beard Trim', count: 5, revenue: '₹3,750', pct: 11 }
            ]
          }
        : null,
      salon_rebook_retention_prompt: {
        formatted: '75% Rebooked',
        sameDayRebookPct: 75,
        rebookedRatio: '9 of 12',
        repeatClientPct: 67,
        firstTimerPct: 33,
        loyaltyRedeemed: '₹1,850',
        activePackages: 14,
        change: '+5% vs target'
      },
      salon_revenue_expense_trend: isSuperAdmin
        ? {
            formatted: '76.8% Margin',
            netMargin: '76.8%',
            peakLabel: 'Sat (₹26,500)',
            points: [
              { label: 'Mon', subLabel: '2 Nov', revenue: 12400, expenses: 3200, bookings: 8, waitMins: 11 },
              { label: 'Tue', subLabel: '3 Nov', revenue: 14100, expenses: 3400, bookings: 9, waitMins: 12 },
              { label: 'Wed', subLabel: '4 Nov', revenue: 16500, expenses: 3800, bookings: 11, waitMins: 14 },
              { label: 'Thu', subLabel: '5 Nov', revenue: 15200, expenses: 3500, bookings: 10, waitMins: 13 },
              { label: 'Fri', subLabel: '6 Nov', revenue: 22800, expenses: 5100, bookings: 15, waitMins: 18 },
              { label: 'Sat', subLabel: 'Peak', revenue: 26500, expenses: 5900, bookings: 18, waitMins: 21, isPeak: true },
              { label: 'Sun', subLabel: '8 Nov', revenue: 20900, expenses: 4900, bookings: 13, waitMins: 16 }
            ]
          }
        : null,
      salon_retail_product_depletion: {
        lowStockCount: 3,
        formatted: '3 Low SKUs',
        healthyCount: 24,
        items: [
          { name: "L'Oréal Serie Expert Shampoo", category: 'Retail Product', inStock: 2, threshold: 5 },
          { name: 'Olaplex No. 3 Hair Perfector', category: 'Backbar Supply', inStock: 1, threshold: 4 },
          { name: 'Schwarzkopf BlondMe Developer', category: 'Backbar Supply', inStock: 0, threshold: 3 }
        ]
      },
      salon_google_reputation: isSuperAdmin
        ? {
            formatted: '4.9 / 5.0',
            rating: '4.9',
            reviewCount: '186',
            directFiveStar: '142',
            interceptedCount: '8 Handled',
            invitesSent: '248 Sent',
            conversionLabel: '68% conversion'
          }
        : null,
      salon_loyalty_expiries: {
        formatted: '5 Expiring',
        expiringCount: 5,
        totalBalanceAtRisk: '₹14,500',
        items: [
          { client: 'Ananya Sharma', package: 'Bridal Glow 6-Session Pass', remaining: '2 sessions left', expires: 'In 5 days' },
          { client: 'Meera Nair', package: 'Prepaid Gold Wallet', remaining: '₹4,200 credit', expires: 'In 9 days' },
          { client: 'Pooja Hegde', package: 'Keratin Annual Care Pack', remaining: '1 session left', expires: 'In 12 days' }
        ]
      },
      salon_consultation_alerts: {
        formatted: '2 Checks Due',
        dueCount: 2,
        clearedToday: 7,
        items: [
          { client: 'Ananya Sharma', service: 'Ammonia-Free Balayage', alert: '48h Patch Test Verified', status: 'Cleared' },
          { client: 'Sanya Malhotra', service: 'Glycolic Peel 30%', alert: 'Retinol Waiver Required', status: 'Pending Sign' }
        ]
      },
      salon_cross_branch_footfall: isSuperAdmin
        ? {
            outletCount: 3,
            formatted: '3 Outlets',
            outlets: [
              { name: 'Indiranagar Hub', bookings: 28, revenue: 38400, occupancy: '88%' },
              { name: 'Koramangala Studio', bookings: 22, revenue: 29500, occupancy: '76%' },
              { name: 'Whitefield Suite', bookings: 16, revenue: 21800, occupancy: '68%' }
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
        totalVisits: 38,
        formatted: '38 Tours',
        confirmedToday: 4,
        conversionRate: '28.9% conversion'
      },
      dev_total_pipeline_value: isSuperAdmin
        ? {
            tokenedGrossValue: '4.85 Cr',
            formatted: '₹ 4.85 Cr',
            tokensReceivedCount: 3,
            avgTokenSize: '₹15.0 L avg token'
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
      // 4. BROKER OS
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
        scheduledShowings: 6,
        formatted: '6 Showings',
        confirmed: 5,
        upcomingNext: 'Skyline Elysium 1002 · 3:30 PM'
      },
      broker_gross_brokerage_revenue: isSuperAdmin
        ? {
            amount: 3543000,
            formatted: '₹ 35.43 L',
            payoutClearanceRate: '85% cleared',
            currency: '₹'
          }
        : null,
      broker_payout_clearances: isSuperAdmin
        ? {
            payoutClearancePercent: 85,
            formatted: '85% Cleared',
            clearedThisMonth: '₹30.11 L',
            pendingDeveloperClearance: '₹5.32 L'
          }
        : null,
      broker_total_pipeline_value: isSuperAdmin
        ? {
            amount: 177100000,
            formatted: '₹ 17.71 Cr',
            velocity: '+18.4% MoM',
            dealsInFlight: 4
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
            conversionRate: '12.4%',
            formatted: '12.4%',
            costPerLead: '₹840 CPL',
            bestChannel: 'WhatsApp Click-to-Chat Ads'
          }
        : null,
      broker_pipo_ai_insights: {
        formatted: '3 Signals',
        headline: '4 high-intent buyer matches identified',
        insights: [
          { label: 'Buyer Requirement Match', detail: 'Karan Singhal matches 96% with Skyline Elysium Penthouse mandate (₹6.5 Cr bracket).' },
          { label: 'Closing Momentum', detail: '2 negotiations approaching agreement clearance representing ₹12.1 L brokerage.' },
          { label: 'Portal Ad Efficiency', detail: 'WhatsApp Click-to-Chat leads convert at 12.4% with ₹840 blended CPL.' }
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
      broker_multi_office_network: isSuperAdmin
        ? {
            officeCount: 2,
            formatted: '2 Desks',
            offices: [
              { city: 'Mumbai Flagship', activeDeals: 18, revenue: '₹48.2 L' },
              { city: 'Dubai DIFC Desk', activeDeals: 9, revenue: '₹38.5 L' }
            ]
          }
        : null
    };

    if (vertical === 'developer_os') {
      const authHeader = req.headers.get('authorization');
      const tenantHeader = req.headers.get('x-tenant-id');
      if (authHeader) {
        try {
          const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
          const liveRes = await fetch(`${apiBase}/api/real-estate/telemetry`, {
            headers: {
              Authorization: authHeader,
              ...(tenantHeader ? { 'x-tenant-id': tenantHeader } : {})
            },
            signal: AbortSignal.timeout(2500)
          });
          if (liveRes.ok) {
            const liveJson = await liveRes.json();
            if (liveJson?.success && liveJson?.telemetry && typeof liveJson.telemetry === 'object') {
              const adminOnlyKeys = new Set([
                'dev_absorption_velocity',
                'dev_total_pipeline_value',
                'dev_construction_milestone_meter',
                'dev_rera_escrow_balances',
                'dev_demand_collections',
                'dev_multi_project_portfolio'
              ]);
              for (const [k, v] of Object.entries(liveJson.telemetry)) {
                if (!isSuperAdmin && adminOnlyKeys.has(k)) {
                  (telemetry as Record<string, unknown>)[k] = null;
                } else {
                  (telemetry as Record<string, unknown>)[k] = v;
                }
              }
            }
          }
        } catch {
          // Retain fallback telemetry when backend is unreachable or unauthenticated
        }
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

  return POST(
    new NextRequest(req.url, {
      method: 'POST',
      body: JSON.stringify({ vertical, isSuperAdmin, timeScope })
    })
  );
}
