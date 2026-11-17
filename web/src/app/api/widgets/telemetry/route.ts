import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { vertical, branchId, isSuperAdmin = true, widgetIds, timeScope = 'week' } = body;

    // Timeframe scaling multipliers for Clinic OS and Salon OS
    // day = 1x, week = 6x, month = 24x, quarter = 72x, year = 288x (approximate realistic business velocity)
    const scopeMultiplier =
      timeScope === 'day'
        ? 0.2
        : timeScope === 'month'
        ? 4.0
        : timeScope === 'quarter'
        ? 12.0
        : timeScope === 'year'
        ? 48.0
        : 1.0; // default week

    // Base production & collections for clinic
    const baseClinicProd = 245200;
    const baseClinicColl = 153328;
    const baseClinicVisits = 46;
    const baseClinicIntake = 37;

    // Base salon earnings & expenses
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

    // Simulated real-time telemetry dictionary with zero N+1 latency
    const telemetry: Record<string, unknown> = {
      // ─────────────────────────────────────────────────────────────────────────
      // 1. CLINIC OS
      // ─────────────────────────────────────────────────────────────────────────
      clinic_visits_appointments: {
        total: clinicVisitsScaled,
        formatted: `${clinicVisitsScaled} Nos`,
        change: '+16.8%',
        breakdown: {
          done: Math.round(clinicVisitsScaled * 0.72),
          inChair: Math.max(2, Math.round(clinicVisitsScaled * 0.08)),
          pending: Math.max(1, Math.round(clinicVisitsScaled * 0.04)),
          cancelled: Math.max(1, Math.round(clinicVisitsScaled * 0.02))
        },
        chartData: [4, 6, 8, 12, 10, 4, 2],
        unit: 'Nos',
        timeScope
      },
      clinic_patient_checkins: {
        total: clinicIntakeScaled,
        formatted: `${clinicIntakeScaled} Nos`,
        label: 'Intake Flow',
        chairIntakeRate: '84%',
        avgWaitTime: '8.2 mins',
        queue: [
          { name: 'Dr. Priya Mehta', procedure: 'Root Canal', chair: 1, status: 'In Procedure' },
          { name: 'Dr. Rahul Sharma', procedure: 'Extraction', chair: 2, status: 'Completed' },
          { name: 'Dr. Anita Roy', procedure: 'Consultation', chair: 3, status: 'In Chair' }
        ]
      },
      clinic_clinical_production: isSuperAdmin ? {
        amount: clinicProdScaled,
        formatted: `₹ ${clinicProdScaled.toLocaleString('en-IN')}`,
        change: `+16.8% vs last ${timeScope}`,
        avgCaseValue: 5330,
        currency: '₹',
        timeScope
      } : null,
      clinic_collections_received: isSuperAdmin ? {
        amount: clinicCollScaled,
        formatted: `₹ ${clinicCollScaled.toLocaleString('en-IN')}`,
        realizationRate: '63%',
        channels: 'UPI / Cash / Card / TPA',
        currency: '₹',
        timeScope
      } : null,
      clinic_operatory_telemetry: {
        activeChairsCount: 4,
        totalChairs: 4,
        formatted: '4 Chairs',
        occupancyRate: '100%',
        chairs: [
          { id: 'c1', name: 'Operatory 1', status: 'in_procedure', doctor: 'Dr. Priya Mehta', patient: 'Aditi Sharma', procedure: 'Root Canal', duration: '24m' },
          { id: 'c2', name: 'Operatory 2', status: 'cleaning', doctor: 'Staff', patient: 'None', procedure: 'Sanitizing Chair', duration: '5m' },
          { id: 'c3', name: 'Operatory 3', status: 'in_procedure', doctor: 'Dr. Rahul Sharma', patient: 'Amit Verma', procedure: 'Crown Fitting', duration: '12m' },
          { id: 'c4', name: 'Operatory 4', status: 'available', doctor: 'Dr. Anita Roy', patient: 'Next in Queue', procedure: 'Consultation', duration: 'Ready' }
        ]
      },
      clinic_hygiene_recalls: {
        dueCount: 18,
        formatted: '18 Recalls',
        contactedToday: 11,
        confirmed: 6,
        automatedSmsActive: true
      },
      clinic_production_trend: isSuperAdmin ? {
        weeklyGoal: clinicProdScaled * 1.25,
        currentWeek: clinicProdScaled,
        completionRate: '78.3%',
        formatted: '78.3%',
        points: [120000, 145000, 180000, 160000, 210000, 125000]
      } : null,
      clinic_doctor_split_payouts: isSuperAdmin ? {
        totalPayoutsDue: Math.round(clinicProdScaled * 0.35),
        formatted: `₹ ${Math.round(clinicProdScaled * 0.35).toLocaleString('en-IN')}`,
        doctors: [
          { name: 'Dr. Priya Mehta', split: '40%', gross: 110000, payout: 44000 },
          { name: 'Dr. Rahul Sharma', split: '35%', gross: 85000, payout: 29750 },
          { name: 'Dr. Anita Roy', split: '30%', gross: 28833, payout: 8650 }
        ]
      } : null,
      clinic_lab_cases_tracker: {
        pendingOrders: 7,
        formatted: '7 Orders',
        expectedToday: 3,
        delayed: 0
      },
      clinic_cross_branch_leaderboard: isSuperAdmin ? {
        branchCount: 3,
        formatted: '3 Branches',
        branches: [
          { name: 'Bandra Clinic', visits: 46, production: 245200, status: 'Peak' },
          { name: 'Andheri West', visits: 38, production: 189000, status: 'Normal' },
          { name: 'Juhu Studio', visits: 29, production: 164500, status: 'Normal' }
        ]
      } : null,

      // ─────────────────────────────────────────────────────────────────────────
      // 2. SALON OS
      // ─────────────────────────────────────────────────────────────────────────
      salon_gross_earnings: isSuperAdmin ? {
        amount: salonGrossScaled,
        formatted: `₹ ${salonGrossScaled.toLocaleString('en-IN')}`,
        serviceAmount: Math.round(salonGrossScaled * 0.8),
        retailAmount: Math.round(salonGrossScaled * 0.2),
        change: '+14.2% vs prev',
        currency: '₹',
        timeScope
      } : null,
      salon_operating_expenses: isSuperAdmin ? {
        amount: salonExpenseScaled,
        formatted: `₹ ${salonExpenseScaled.toLocaleString('en-IN')}`,
        supplies: Math.round(salonExpenseScaled * 0.55),
        utilities: Math.round(salonExpenseScaled * 0.35),
        percentOfGross: '22.8%',
        timeScope
      } : null,
      salon_net_profit: isSuperAdmin ? {
        amount: salonNetScaled,
        formatted: `₹ ${salonNetScaled.toLocaleString('en-IN')}`,
        margin: '77.2%',
        rating: 'High Net Margin',
        timeScope
      } : null,
      salon_total_bookings: {
        total: salonBookingsScaled,
        formatted: `${salonBookingsScaled} Bookings`,
        completed: Math.round(salonBookingsScaled * 0.68),
        inChair: Math.min(6, Math.round(salonBookingsScaled * 0.2)),
        upcoming: Math.max(1, Math.round(salonBookingsScaled * 0.12)),
        onTimeRate: '92%',
        timeScope
      },
      salon_avg_waiting_time: {
        avgMinutes: 14,
        formatted: '14 Mins',
        currentlyWaiting: 4,
        seatingTarget: '15 mins'
      },
      salon_chair_utilization: {
        totalStations: 6,
        inUse: 5,
        formatted: '83% Occ',
        utilizationRate: '83%',
        stations: [
          { station: 1, stylist: 'Kavita M.', service: 'Balayage Color', remaining: '35m' },
          { station: 2, stylist: 'Rohit K.', service: 'Fade Cut & Beard', remaining: '10m' },
          { station: 3, stylist: 'Simran S.', service: 'Keratin Infusion', remaining: '45m' },
          { station: 4, stylist: 'Arjun P.', service: 'Blowout', remaining: '15m' },
          { station: 5, stylist: 'Neha D.', service: 'Gel Nails', remaining: '20m' },
          { station: 6, stylist: 'Free', service: 'Cleaned', remaining: 'Ready' }
        ]
      },
      salon_stylist_commissions: isSuperAdmin ? {
        totalCommissionsDue: Math.round(salonGrossScaled * 0.18),
        formatted: `₹ ${Math.round(salonGrossScaled * 0.18).toLocaleString('en-IN')}`,
        stylists: [
          { name: 'Kavita M.', servicesDone: 6, commission: 2400 },
          { name: 'Simran S.', servicesDone: 5, commission: 1950 },
          { name: 'Rohit K.', servicesDone: 7, commission: 1250 }
        ]
      } : null,
      salon_retail_inventory_reorder: {
        lowStockCount: 4,
        formatted: '4 SKUs',
        items: [
          { name: 'L\'Oréal Serie Expert Shampoo', inStock: 2, threshold: 5 },
          { name: 'Olaplex No. 3 Hair Perfector', inStock: 1, threshold: 4 }
        ]
      },
      salon_membership_recurring_revenue: isSuperAdmin ? {
        monthlyRecurringRevenue: 64200,
        formatted: '₹ 64,200',
        activeVIPMembers: 142,
        newSignupsThisMonth: 8
      } : null,
      salon_multi_outlet_comparative: isSuperAdmin ? {
        outletCount: 3,
        formatted: '3 Outlets',
        outlets: [
          { name: 'Indiranagar Hub', bookings: 28, revenue: 38400 },
          { name: 'Koramangala Studio', bookings: 22, revenue: 29500 },
          { name: 'Whitefield Suite', bookings: 16, revenue: 21800 }
        ]
      } : null,

      // ─────────────────────────────────────────────────────────────────────────
      // 3. DEVELOPER OS (Aligned 1:1 with WidgetRegistry.ts & Live DB Overrides)
      // ─────────────────────────────────────────────────────────────────────────
      dev_developer_units: {
        totalAvailable: 6,
        formatted: '6 Avail',
        booked: 3,
        totalInventory: 9,
        absorptionRate: '14.5 units / mo'
      },
      dev_absorption_velocity: isSuperAdmin ? {
        percentage: 68,
        formatted: '14.5 / mo',
        velocity: '68% Tower A Sell-Through',
        status: 'On Track'
      } : null,
      dev_active_crm_inquiries: {
        total: 9,
        formatted: '9 Leads',
        avgSla: '4.2 mins',
        highIntent: 8,
        leads: [
          { name: 'Amit Verma', budget: '₹4.5 - 5 Cr', requirement: '3BHK Sea View', sla: '12m' },
          { name: 'Priya Patel', budget: '₹2.8 - 3.2 Cr', requirement: '2BHK Bandra', sla: '28m' },
          { name: 'Karan Singhal', budget: '₹6.5 - 7 Cr', requirement: 'Penthouse', sla: '4m' }
        ]
      },
      dev_site_visits_tour: {
        totalVisits: 38,
        formatted: '38 Visits',
        confirmedToday: 4,
        conversionRate: '28.9%'
      },
      dev_total_pipeline_value: isSuperAdmin ? {
        tokenedGrossValue: '4.85 Cr',
        formatted: '₹ 4.85 Cr',
        tokensReceivedCount: 3,
        avgTokenSize: '₹15.0 L'
      } : null,
      dev_recent_units_inventory_grid: {
        unitCount: 4,
        formatted: '4 Units',
        units: [
          { unit: 'A-1002', floor: 10, type: '3BHK', sqft: 1850, status: 'Available', price: '₹3.40 Cr' },
          { unit: 'A-1003', floor: 10, type: '3BHK', sqft: 1850, status: 'Reserved', price: '₹3.45 Cr' },
          { unit: 'B-1201', floor: 12, type: '4BHK', sqft: 2400, status: 'Available', price: '₹4.80 Cr' },
          { unit: 'B-1402', floor: 14, type: '4BHK', sqft: 2650, status: 'Available', price: '₹5.25 Cr' }
        ]
      },
      dev_construction_milestone_meter: isSuperAdmin ? {
        percentage: 75,
        formatted: '75%',
        slabCompleted: 24,
        totalSlabs: 32,
        reraDeadline: 'Dec 2027',
        status: 'On Track'
      } : null,
      dev_rera_escrow_balances: isSuperAdmin ? {
        designatedBalance: '₹14.85 Cr',
        formatted: '₹ 14.85 Cr',
        retentionPercent: '70%',
        complianceScore: '100% Compliant'
      } : null,
      dev_channel_partner_pipeline: {
        activeBrokers: 42,
        formatted: '42 Brokers',
        topPartnerBookings: [
          { agency: 'Knight Frank Mandate', bookings: 4, tokenedValue: '₹14.2 Cr' },
          { agency: 'Square Yards Premier', bookings: 3, tokenedValue: '₹9.8 Cr' }
        ]
      },
      dev_multi_project_portfolio: isSuperAdmin ? {
        projectCount: 2,
        formatted: '2 Sites',
        projects: [
          { name: 'Skyline Elysium', location: 'Worli', unitsLeft: 6, value: '₹22.5 Cr' },
          { name: 'Palm Horizon', location: 'Juhu', unitsLeft: 14, value: '₹48.0 Cr' }
        ]
      } : null,

      // ─────────────────────────────────────────────────────────────────────────
      // 4. BROKER OS
      // ─────────────────────────────────────────────────────────────────────────
      broker_active_leads: {
        total: 9,
        formatted: '9 Leads',
        avgSla: '4.2 mins',
        highIntent: 8,
        leads: [
          { name: 'Amit Verma', budget: '₹4.5 - 5 Cr', requirement: '3BHK Sea View', sla: '12m' },
          { name: 'Priya Patel', budget: '₹2.8 - 3.2 Cr', requirement: '2BHK Bandra', sla: '28m' },
          { name: 'Karan Singhal', budget: '₹6.5 - 7 Cr', requirement: 'Penthouse', sla: '4m' }
        ]
      },
      broker_today_showings: {
        scheduledShowings: 6,
        formatted: '6 Showings',
        confirmed: 5,
        upcomingNext: 'Skyline Elysium 1002 (3:30 PM)'
      },
      broker_gross_brokerage_revenue: isSuperAdmin ? {
        amount: 3543000,
        formatted: '₹ 35.43 L',
        payoutClearanceRate: '85%',
        currency: '₹'
      } : null,
      broker_payout_clearances: isSuperAdmin ? {
        payoutClearancePercent: 85,
        formatted: '85%',
        clearedThisMonth: '₹30.11 L',
        pendingDeveloperClearance: '₹5.32 L'
      } : null,
      broker_total_pipeline_value: isSuperAdmin ? {
        amount: 177100000,
        formatted: '₹ 17.71 Cr',
        velocity: '+18.4% MoM velocity',
        dealsInFlight: 4
      } : null,
      broker_live_deal_negotiations: {
        dealCount: 2,
        formatted: '2 Deals',
        deals: [
          { code: 'DL-2026-001', project: 'Skyline Elysium A-1002', buyer: 'Aditi Sharma', offer: '₹3.35 Cr', ask: '₹3.40 Cr', stage: 'Token In-Progress' },
          { code: 'DL-2026-004', project: 'Palm Vista B-804', buyer: 'Vikram Seth', offer: '₹2.70 Cr', ask: '₹2.75 Cr', stage: 'Agreement Review' }
        ]
      },
      broker_inventory_hot_picks: {
        pickCount: 2,
        formatted: '2 Picks',
        picks: [
          { project: 'Godrej Horizon', unit: '3BHK High Floor', commission: '2.5%', payoutSpeed: '7 Days' },
          { project: 'Lodha Park', unit: '2BHK Luxury', commission: '3.0%', payoutSpeed: '14 Days' }
        ]
      },
      broker_agent_closing_leaderboard: isSuperAdmin ? {
        agentCount: 3,
        formatted: '3 Agents',
        agents: [
          { name: 'Kunal R.', closed: 3, commission: '₹14.2 L', conversion: '38%' },
          { name: 'Pooja T.', closed: 2, commission: '₹11.5 L', conversion: '31%' },
          { name: 'Deepak S.', closed: 2, commission: '₹9.7 L', conversion: '26%' }
        ]
      } : null,
      broker_marketing_lead_roi: isSuperAdmin ? {
        conversionRate: '12.4%',
        formatted: '12.4%',
        costPerLead: '₹840',
        bestChannel: 'WhatsApp Click-to-Chat Meta Ads'
      } : null,
      broker_multi_office_network: isSuperAdmin ? {
        officeCount: 2,
        formatted: '2 Desks',
        offices: [
          { city: 'Mumbai Flagship', activeDeals: 18, revenue: '₹48.2 L' },
          { city: 'Dubai DIFC Desk', activeDeals: 9, revenue: '₹38.5 L' }
        ]
      } : null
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

    // Filter to requested widgetIds if provided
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

  return POST(new NextRequest(req.url, {
    method: 'POST',
    body: JSON.stringify({ vertical, isSuperAdmin, timeScope })
  }));
}
