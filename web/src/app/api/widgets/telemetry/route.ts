import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { vertical, branchId, isSuperAdmin, widgetIds } = body;

    // Simulated real-time telemetry dictionary with zero N+1 latency
    const telemetry: Record<string, any> = {
      // 1. CLINIC OS
      clinic_visits_appointments: {
        total: 46,
        change: '+16.8%',
        breakdown: { done: 33, inChair: 3, pending: 1, cancelled: 1 },
        chartData: [4, 6, 8, 12, 10, 4, 2],
        unit: 'Nos'
      },
      clinic_patient_checkins: {
        total: 37,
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
        amount: 245200,
        change: '+16.8% vs last week',
        avgCaseValue: 5330,
        currency: '₹'
      } : null,
      clinic_collections_received: isSuperAdmin ? {
        amount: 153328,
        realizationRate: '63%',
        channels: 'UPI / Cash / Card / TPA',
        currency: '₹'
      } : null,
      clinic_operatory_telemetry: {
        activeChairsCount: 4,
        chairs: [
          { id: 'c1', name: 'Operatory 1', status: 'in_procedure', doctor: 'Dr. Priya Mehta', patient: 'Aditi Sharma', procedure: 'Root Canal', duration: '24m' },
          { id: 'c2', name: 'Operatory 2', status: 'cleaning', doctor: 'Staff', patient: 'None', procedure: 'Sanitizing Chair', duration: '5m' },
          { id: 'c3', name: 'Operatory 3', status: 'in_procedure', doctor: 'Dr. Rahul Sharma', patient: 'Amit Verma', procedure: 'Crown Fitting', duration: '12m' },
          { id: 'c4', name: 'Operatory 4', status: 'available', doctor: 'Dr. Anita Roy', patient: 'Next in Queue', procedure: 'Consultation', duration: 'Ready' }
        ]
      },
      clinic_hygiene_recalls: {
        dueCount: 18,
        contactedToday: 11,
        confirmed: 6,
        automatedSmsActive: true
      },
      clinic_production_trend: isSuperAdmin ? {
        weeklyGoal: 1200000,
        currentWeek: 940000,
        completionRate: '78.3%',
        points: [120000, 145000, 180000, 160000, 210000, 125000]
      } : null,
      clinic_doctor_split_payouts: isSuperAdmin ? {
        totalPayoutsDue: 82400,
        doctors: [
          { name: 'Dr. Priya Mehta', split: '40%', gross: 110000, payout: 44000 },
          { name: 'Dr. Rahul Sharma', split: '35%', gross: 85000, payout: 29750 },
          { name: 'Dr. Anita Roy', split: '30%', gross: 28833, payout: 8650 }
        ]
      } : null,
      clinic_lab_cases_tracker: {
        pendingOrders: 7,
        expectedToday: 3,
        delayed: 0
      },
      clinic_cross_branch_leaderboard: isSuperAdmin ? {
        branches: [
          { name: 'Bandra Clinic', visits: 46, production: 245200, status: 'Peak' },
          { name: 'Andheri West', visits: 38, production: 189000, status: 'Normal' },
          { name: 'Juhu Studio', visits: 29, production: 164500, status: 'Normal' }
        ]
      } : null,

      // 2. SALON OS
      salon_gross_earnings: isSuperAdmin ? {
        amount: 18450,
        serviceAmount: 14850,
        retailAmount: 3600,
        change: '+14.2% vs yesterday',
        currency: '₹'
      } : null,
      salon_operating_expenses: isSuperAdmin ? {
        amount: 4200,
        supplies: 2100,
        utilities: 1400,
        percentOfGross: '22.8%'
      } : null,
      salon_net_profit: isSuperAdmin ? {
        amount: 14250,
        margin: '77.2%',
        rating: 'High Net Margin'
      } : null,
      salon_total_bookings: {
        total: 12,
        completed: 8,
        inChair: 3,
        upcoming: 1,
        onTimeRate: '92%'
      },
      salon_avg_waiting_time: {
        avgMinutes: 14,
        currentlyWaiting: 4,
        seatingTarget: '15 mins'
      },
      salon_chair_utilization: {
        totalStations: 6,
        inUse: 5,
        utilizationRate: '83%',
        stations: [
          { station: 1, stylist: 'Kavita M.', service: 'Balayage Color', remaining: '35m' },
          { station: 2, stylist: 'Rohit K.', service: 'Fade Cut & Beard', remaining: '10m' },
          { station: 3, stylist: 'Simran S.', service: 'Keratin Infusion', remaining: '45m' },
          { station: 4, stylist: 'Arjun P.', service: 'Blowout', remaining: '15m' },
          { station: 5, stylist: 'Available', service: 'Cleaned', remaining: 'Ready' }
        ]
      },
      salon_rebook_retention_prompt: {
        unbookedClientsToday: 4,
        oneClickRemindersActive: true
      },
      salon_stylist_leaderboard: isSuperAdmin ? {
        stylists: [
          { name: 'Kavita M.', clients: 6, revenue: 7800, tipAvg: '₹350' },
          { name: 'Rohit K.', clients: 5, revenue: 5400, tipAvg: '₹200' },
          { name: 'Simran S.', clients: 4, revenue: 5250, tipAvg: '₹400' }
        ]
      } : null,
      salon_retail_product_depletion: {
        lowStockAlerts: 3,
        items: ['Argan Moisture Shampoo', 'Bleach 40 Vol Powder', 'Matte Hair Clay']
      },
      salon_cross_branch_footfall: isSuperAdmin ? {
        branches: [
          { name: 'Bandra Salon', footfall: 38, revenue: 42000 },
          { name: 'Khar Spa Hub', footfall: 24, revenue: 29500 },
          { name: 'Powai Studio', footfall: 19, revenue: 21800 }
        ]
      } : null,

      // 3. DEVELOPER OS
      dev_developer_units: {
        totalAvailable: 6,
        bookedOrSold: 3,
        absorptionRate: '14.5 units / mo'
      },
      dev_absorption_velocity: isSuperAdmin ? {
        monthlyTakeUp: 14.5,
        targetTakeUp: 12.0,
        variance: '+20.8% ahead'
      } : null,
      dev_active_crm_inquiries: {
        total: 9,
        avgSla: '4.2 mins',
        highIntentHotBuyers: 8
      },
      dev_site_visits_tour: {
        visitsThisMonth: 6,
        scheduledToday: 2,
        tours: [
          { visitor: 'Rajesh Singhania', unitType: '3BHK Penthouse', time: '3:30 PM', agent: 'Kunal' },
          { visitor: 'Meera Kapoor', unitType: '4BHK Sky Villa', time: '5:00 PM', agent: 'Pooja' }
        ]
      },
      dev_total_pipeline_value: isSuperAdmin ? {
        amount: 177100000,
        formatted: '₹17.71 Cr',
        velocity: '+18.4% MoM velocity',
        activeDealsCount: 4
      } : null,
      dev_recent_units_inventory_grid: {
        units: [
          { unit: 'A-1002', floor: 10, type: '3BHK', sqft: 1840, status: 'Available', price: '₹3.40 Cr' },
          { unit: 'A-1003', floor: 10, type: '3BHK', sqft: 1840, status: 'Tokened', price: '₹3.45 Cr' },
          { unit: 'B-1401', floor: 14, type: '4BHK', sqft: 2650, status: 'Sold', price: '₹5.20 Cr' },
          { unit: 'B-1402', floor: 14, type: '4BHK', sqft: 2650, status: 'Available', price: '₹5.25 Cr' }
        ]
      },
      dev_construction_milestone_meter: isSuperAdmin ? {
        slabCompleted: 24,
        totalSlabs: 32,
        percentage: 75,
        reraDeadline: 'Dec 2027',
        status: 'On Track'
      } : null,
      dev_rera_escrow_balances: isSuperAdmin ? {
        designatedBalance: '₹14.85 Cr',
        retentionPercent: '70%',
        complianceScore: '100% Compliant'
      } : null,
      dev_channel_partner_pipeline: {
        activeBrokers: 42,
        topPartnerBookings: [
          { agency: 'Knight Frank Mandate', bookings: 4, tokenedValue: '₹14.2 Cr' },
          { agency: 'Square Yards Premier', bookings: 3, tokenedValue: '₹9.8 Cr' }
        ]
      },
      dev_multi_project_portfolio: isSuperAdmin ? {
        projects: [
          { name: 'Skyline Elysium', location: 'Worli', unitsLeft: 6, value: '₹22.5 Cr' },
          { name: 'Palm Horizon', location: 'Juhu', unitsLeft: 14, value: '₹48.0 Cr' }
        ]
      } : null,

      // 4. BROKER OS
      broker_active_leads: {
        total: 9,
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
        confirmed: 5,
        upcomingNext: 'Skyline Elysium 1002 (3:30 PM)'
      },
      broker_gross_brokerage_revenue: isSuperAdmin ? {
        amount: 3543000,
        formatted: '₹35.43 L',
        payoutClearanceRate: '85%',
        currency: '₹'
      } : null,
      broker_payout_clearances: isSuperAdmin ? {
        payoutClearancePercent: 85,
        clearedThisMonth: '₹30.11 L',
        pendingDeveloperClearance: '₹5.32 L'
      } : null,
      broker_total_pipeline_value: isSuperAdmin ? {
        amount: 177100000,
        formatted: '₹17.71 Cr',
        velocity: '+18.4% MoM velocity',
        dealsInFlight: 4
      } : null,
      broker_live_deal_negotiations: {
        deals: [
          { code: 'DL-2026-001', project: 'Skyline Elysium A-1002', buyer: 'Aditi Sharma', offer: '₹3.35 Cr', ask: '₹3.40 Cr', stage: 'Token In-Progress' },
          { code: 'DL-2026-004', project: 'Palm Vista B-804', buyer: 'Vikram Seth', offer: '₹2.70 Cr', ask: '₹2.75 Cr', stage: 'Agreement Review' }
        ]
      },
      broker_inventory_hot_picks: {
        picks: [
          { project: 'Godrej Horizon', unit: '3BHK High Floor', commission: '2.5%', payoutSpeed: '7 Days' },
          { project: 'Lodha Park', unit: '2BHK Luxury', commission: '3.0%', payoutSpeed: '14 Days' }
        ]
      },
      broker_agent_closing_leaderboard: isSuperAdmin ? {
        agents: [
          { name: 'Kunal R.', closed: 3, commission: '₹14.2 L', conversion: '38%' },
          { name: 'Pooja T.', closed: 2, commission: '₹11.5 L', conversion: '31%' },
          { name: 'Deepak S.', closed: 2, commission: '₹9.7 L', conversion: '26%' }
        ]
      } : null,
      broker_marketing_lead_roi: isSuperAdmin ? {
        costPerLead: '₹840',
        conversionRate: '12.4%',
        bestChannel: 'WhatsApp Click-to-Chat Meta Ads'
      } : null,
      broker_multi_office_network: isSuperAdmin ? {
        offices: [
          { city: 'Mumbai Flagship', activeDeals: 18, revenue: '₹48.2 L' },
          { city: 'Dubai DIFC Desk', activeDeals: 9, revenue: '₹38.5 L' }
        ]
      } : null
    };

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
      data: responseData
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Telemetry resolution failed' },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const vertical = searchParams.get('vertical') || 'dental';
  const isSuperAdmin = searchParams.get('isSuperAdmin') === 'true';

  // Delegate to POST logic with defaults
  return POST(new NextRequest(req.url, {
    method: 'POST',
    body: JSON.stringify({ vertical, isSuperAdmin })
  }));
}
