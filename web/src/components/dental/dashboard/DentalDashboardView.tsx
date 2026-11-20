'use client';

import React, { useState, useMemo } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import {
  DentalAppointment,
  DentalInvoice,
  DoctorActivity,
  DentalBranch,
  DentalLabOrder,
  DentalPatientEMR
} from '@/types/dental';
import { ClaimRecord } from '../insurance/InsuranceClaimTracker';
import { Tenant } from '@/types';
import { useBranch } from '@/context/BranchContext';
import { DashboardWidgetGrid } from '@/components/widgets/DashboardWidgetGrid';
import { TAB_SPRING } from '../shared/DentalMotionAndUI';

export type DashboardTimeScope = 'day' | 'week' | 'month' | 'quarter' | 'year';

interface DentalDashboardViewProps {
  tenant: Tenant | null;
  selectedBranch: string;
  branches: DentalBranch[];
  metrics: {
    appointments: { total: number; cancelled: number; active: number };
    checkIns: number;
    billing: number;
    paymentsReceived: number;
  };
  liveQueue: DentalAppointment[];
  allAppointments: DentalAppointment[];
  allInvoices: DentalInvoice[];
  doctorsActivity: DoctorActivity[];
  patients: DentalPatientEMR[];
  insuranceClaims: ClaimRecord[];
  labOrders: DentalLabOrder[];
  onSelectChartPatient: (patient: {
    customerId: string;
    patientName: string;
    patientPhone: string;
    doctorName?: string;
  }) => void;
  onNavigateToTab(tab: string): void;
  onOpenInAppChat: (patient: { customerId?: string; name: string; phone: string }) => void;
  onRefresh: () => void;
}

export const DentalDashboardView: React.FC<DentalDashboardViewProps> = ({
  selectedBranch,
  branches,
  metrics: fallbackMetrics,
  liveQueue,
  allAppointments,
  allInvoices,
  doctorsActivity,
  patients,
  insuranceClaims,
  labOrders,
  onSelectChartPatient,
  onNavigateToTab,
  onOpenInAppChat
}) => {
  const { selectedPersona, staff } = useBranch();
  const [timeScope, setTimeScope] = useState<DashboardTimeScope>('week');

  const isSuperAdmin = useMemo(() => {
    const personaRoleId = (selectedPersona as { roleId?: string } | undefined)?.roleId;
    if (personaRoleId) {
      return personaRoleId === 'role_super_admin' || personaRoleId === 'role_clinic_admin';
    }
    const matchedStaff = staff.find(
      s => s.name?.toLowerCase() === selectedPersona?.name?.toLowerCase()
    );
    if (matchedStaff?.roleId) {
      return (
        matchedStaff.roleId === 'role_super_admin' ||
        matchedStaff.roleId === 'role_clinic_admin'
      );
    }
    const roleLabel = (selectedPersona?.role || '').toLowerCase();
    return (
      selectedPersona?.id === 'super_admin' ||
      roleLabel.includes('super admin') ||
      roleLabel.includes('clinic admin')
    );
  }, [selectedPersona, staff]);

  const currentBranchObj = useMemo(() => {
    return branches.find(b => b.id === selectedBranch);
  }, [branches, selectedBranch]);

  // 1. Dynamic timeframe aggregation strictly from real MongoDB invoices & appointments
  const scopeData = useMemo(() => {
    const now = new Date();

    const isInRange = (d: string | Date | undefined, start: Date, end: Date) => {
      if (!d) return false;
      const t = new Date(d).getTime();
      return t >= start.getTime() && t <= end.getTime();
    };

    const computeGrowthLabel = (currentBilled: number, prevStart: Date, prevEnd: Date) => {
      const prevBilled = allInvoices
        .filter(inv => isInRange(inv.date, prevStart, prevEnd))
        .reduce((acc, curr) => acc + (curr.grandTotal || 0), 0);
      if (prevBilled <= 0) return 'Live Ledger';
      const pct = Math.round(((currentBilled - prevBilled) / prevBilled) * 100);
      return `${pct >= 0 ? '+' : ''}${pct}% vs prior`;
    };

    const dayOfWeek = now.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday, 0, 0, 0);
    const endOfWeek = new Date(startOfWeek.getTime() + 7 * 86400000 - 1);

    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    let scopeStart = startOfWeek;
    let scopeEnd = endOfWeek;
    let prevStart = new Date(startOfWeek.getTime() - 7 * 86400000);
    let prevEnd = new Date(startOfWeek.getTime() - 1);
    let scopeTitle = 'This Week (Monday - Sunday)';
    let scopeSubtitle = 'Live production and collection trajectory across current 7-day schedule';
    let points: Array<{ label: string; subLabel: string; billed: number; collected: number; visits: number; isPeak: boolean }> = [];

    if (timeScope === 'day') {
      scopeStart = new Date(currentYear, currentMonth, now.getDate(), 0, 0, 0);
      scopeEnd = new Date(currentYear, currentMonth, now.getDate(), 23, 59, 59);
      prevStart = new Date(currentYear, currentMonth, now.getDate() - 1, 0, 0, 0);
      prevEnd = new Date(currentYear, currentMonth, now.getDate() - 1, 23, 59, 59);
      scopeTitle = 'Today Live Performance';
      scopeSubtitle = 'Intraday clinical queue, chair production, and cleared receipts';

      const windows = [
        { label: '9 AM', subLabel: '09-11', h1: 9, h2: 10 },
        { label: '11 AM', subLabel: '11-01', h1: 11, h2: 12 },
        { label: '1 PM', subLabel: '01-03', h1: 13, h2: 14 },
        { label: '3 PM', subLabel: '03-05', h1: 15, h2: 16 },
        { label: '5 PM', subLabel: '05-07', h1: 17, h2: 18 },
        { label: '7 PM', subLabel: '07-10', h1: 19, h2: 22 }
      ];
      points = windows.map(w => {
        const wStart = new Date(currentYear, currentMonth, now.getDate(), w.h1, 0, 0);
        const wEnd = new Date(currentYear, currentMonth, now.getDate(), w.h2, 59, 59);
        const wInvs = allInvoices.filter(inv => isInRange(inv.date, wStart, wEnd));
        const wAppts = allAppointments.filter(a => isInRange(a.scheduledTime, wStart, wEnd));
        return {
          label: w.label,
          subLabel: w.subLabel,
          billed: wInvs.reduce((acc, curr) => acc + (curr.grandTotal || 0), 0),
          collected: wInvs.reduce((acc, curr) => acc + (curr.paidAmount || 0), 0),
          visits: wAppts.length,
          isPeak: false
        };
      });
    } else if (timeScope === 'week') {
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      points = days.map((label, i) => {
        const dayStart = new Date(startOfWeek.getTime() + i * 86400000);
        const dayEnd = new Date(dayStart.getTime() + 86400000 - 1);
        const dayInvs = allInvoices.filter(inv => isInRange(inv.date, dayStart, dayEnd));
        const dayAppts = allAppointments.filter(a => isInRange(a.scheduledTime, dayStart, dayEnd));

        return {
          label,
          subLabel: `${dayStart.getDate()} ${dayStart.toLocaleDateString('en-US', { month: 'short' })}`,
          billed: dayInvs.reduce((acc, curr) => acc + (curr.grandTotal || 0), 0),
          collected: dayInvs.reduce((acc, curr) => acc + (curr.paidAmount || 0), 0),
          visits: dayAppts.length,
          isPeak: false
        };
      });
    } else if (timeScope === 'month') {
      scopeStart = new Date(currentYear, currentMonth, 1, 0, 0, 0);
      scopeEnd = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59);
      prevStart = new Date(currentYear, currentMonth - 1, 1, 0, 0, 0);
      prevEnd = new Date(currentYear, currentMonth, 0, 23, 59, 59);
      scopeTitle = `This Month (${now.toLocaleDateString('en-US', { month: 'long' })} Consolidated)`;
      scopeSubtitle = '4-Week monthly clinical billing cycle and practice gross production';

      const weeks = [
        { label: 'Week 1', start: new Date(currentYear, currentMonth, 1, 0, 0, 0), end: new Date(currentYear, currentMonth, 7, 23, 59, 59) },
        { label: 'Week 2', start: new Date(currentYear, currentMonth, 8, 0, 0, 0), end: new Date(currentYear, currentMonth, 14, 23, 59, 59) },
        { label: 'Week 3', start: new Date(currentYear, currentMonth, 15, 0, 0, 0), end: new Date(currentYear, currentMonth, 21, 23, 59, 59) },
        { label: 'Week 4', start: new Date(currentYear, currentMonth, 22, 0, 0, 0), end: new Date(currentYear, currentMonth + 1, 0, 23, 59, 59) }
      ];

      points = weeks.map(w => {
        const wInvs = allInvoices.filter(inv => isInRange(inv.date, w.start, w.end));
        const wAppts = allAppointments.filter(a => isInRange(a.scheduledTime, w.start, w.end));
        return {
          label: w.label,
          subLabel: `${w.start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${w.end.toLocaleDateString('en-US', { day: 'numeric' })}`,
          billed: wInvs.reduce((acc, curr) => acc + (curr.grandTotal || 0), 0),
          collected: wInvs.reduce((acc, curr) => acc + (curr.paidAmount || 0), 0),
          visits: wAppts.length,
          isPeak: false
        };
      });
    } else if (timeScope === 'quarter') {
      const currentQtr = Math.floor(currentMonth / 3);
      const qtrMonths = [currentQtr * 3, currentQtr * 3 + 1, currentQtr * 3 + 2];
      scopeStart = new Date(currentYear, qtrMonths[0], 1, 0, 0, 0);
      scopeEnd = new Date(currentYear, qtrMonths[2] + 1, 0, 23, 59, 59);
      prevStart = new Date(currentYear, qtrMonths[0] - 3, 1, 0, 0, 0);
      prevEnd = new Date(currentYear, qtrMonths[0], 0, 23, 59, 59);
      scopeTitle = `This Quarter (Q${currentQtr + 1} Performance)`;
      scopeSubtitle = 'Quarterly practice velocity across 3 operating monthly cycles';

      points = qtrMonths.map((mIdx, i) => {
        const mStart = new Date(currentYear, mIdx, 1, 0, 0, 0);
        const mEnd = new Date(currentYear, mIdx + 1, 0, 23, 59, 59);
        const mInvs = allInvoices.filter(inv => isInRange(inv.date, mStart, mEnd));
        const mAppts = allAppointments.filter(a => isInRange(a.scheduledTime, mStart, mEnd));
        return {
          label: mStart.toLocaleDateString('en-US', { month: 'short' }),
          subLabel: `Month ${i + 1}`,
          billed: mInvs.reduce((acc, curr) => acc + (curr.grandTotal || 0), 0),
          collected: mInvs.reduce((acc, curr) => acc + (curr.paidAmount || 0), 0),
          visits: mAppts.length,
          isPeak: false
        };
      });
    } else {
      scopeStart = new Date(currentYear, 0, 1, 0, 0, 0);
      scopeEnd = new Date(currentYear, 11, 31, 23, 59, 59);
      prevStart = new Date(currentYear - 1, 0, 1, 0, 0, 0);
      prevEnd = new Date(currentYear - 1, 11, 31, 23, 59, 59);
      scopeTitle = `Full Year (${currentYear} Annual Trajectory)`;
      scopeSubtitle = '12-Month practice production velocity, total collections, and annualized volume';

      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      points = monthNames.map((name, mIdx) => {
        const mStart = new Date(currentYear, mIdx, 1, 0, 0, 0);
        const mEnd = new Date(currentYear, mIdx + 1, 0, 23, 59, 59);
        const mInvs = allInvoices.filter(inv => isInRange(inv.date, mStart, mEnd));
        const mAppts = allAppointments.filter(a => isInRange(a.scheduledTime, mStart, mEnd));
        return {
          label: name,
          subLabel: `M${mIdx + 1}`,
          billed: mInvs.reduce((acc, curr) => acc + (curr.grandTotal || 0), 0),
          collected: mInvs.reduce((acc, curr) => acc + (curr.paidAmount || 0), 0),
          visits: mAppts.length,
          isPeak: false
        };
      });
    }

    let maxBilled = 0;
    let peakIdx = 0;
    points.forEach((p, idx) => {
      if (p.billed > maxBilled) {
        maxBilled = p.billed;
        peakIdx = idx;
      }
    });
    if (points[peakIdx] && maxBilled > 0) points[peakIdx].isPeak = true;

    const totalBilled = points.reduce((a, b) => a + b.billed, 0);
    const totalCollected = points.reduce((a, b) => a + b.collected, 0);
    const scopedAppointments = allAppointments.filter(a => isInRange(a.scheduledTime, scopeStart, scopeEnd));
    const totalVisits = scopedAppointments.length;

    const completed = scopedAppointments.filter(a => a.status === 'completed').length;
    const inChair = scopedAppointments.filter(a => a.status === 'in_process').length;
    const checkedIn = scopedAppointments.filter(a => a.status === 'checked_in').length;
    const cancelled = scopedAppointments.filter(a => a.status === 'cancelled').length;

    const finalBilled = allInvoices.length > 0 ? totalBilled : fallbackMetrics.billing;
    const finalCollected = allInvoices.length > 0 ? totalCollected : fallbackMetrics.paymentsReceived;

    return {
      scopeTitle,
      scopeSubtitle,
      points,
      totalAppointments: totalVisits,
      completed,
      inChair,
      checkedIn,
      cancelled,
      billing: finalBilled,
      paymentsReceived: finalCollected,
      collectionRate: finalBilled > 0 ? Math.round((finalCollected / finalBilled) * 100) : 0,
      avgTicket: totalVisits > 0 ? Math.round(finalBilled / totalVisits) : 0,
      growthPct: computeGrowthLabel(totalBilled, prevStart, prevEnd),
      peakLabel:
        maxBilled > 0 && points[peakIdx]
          ? `${points[peakIdx].label} (₹${Math.round(points[peakIdx].billed).toLocaleString('en-IN')})`
          : 'No billed visits yet'
    };
  }, [allAppointments, allInvoices, fallbackMetrics, timeScope]);

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. CLINICAL SERVICE LINES DISTRIBUTION COMPUTED FROM REAL INVOICE LINE ITEMS
  // ─────────────────────────────────────────────────────────────────────────────
  const serviceDistribution = useMemo(() => {
    const categories: Record<string, { count: number; revenue: number; color: string; textColor: string; bg: string }> = {
      'Endodontics & RCT': { count: 0, revenue: 0, color: '#6366f1', textColor: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-500' },
      'Prosthodontics & Crowns': { count: 0, revenue: 0, color: '#0284c7', textColor: 'text-sky-600 dark:text-sky-400', bg: 'bg-sky-500' },
      'Orthodontics & Aligners': { count: 0, revenue: 0, color: '#0d9488', textColor: 'text-teal-600 dark:text-teal-400', bg: 'bg-teal-500' },
      'Oral Surgery & Implants': { count: 0, revenue: 0, color: '#e11d48', textColor: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-500' },
      'Preventive & Hygiene': { count: 0, revenue: 0, color: '#10b981', textColor: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-500' },
      'Restorative & Aesthetic': { count: 0, revenue: 0, color: '#f59e0b', textColor: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-500' }
    };

    // 1. Scan real invoices
    for (const inv of allInvoices) {
      if (inv.lineItems && inv.lineItems.length > 0) {
        for (const item of inv.lineItems) {
          const desc = `${item.procedureCode || ''} ${item.description || ''}`.toLowerCase();
          const amt = item.netAmount || item.unitPrice || 0;

          if (desc.includes('rct') || desc.includes('canal') || desc.includes('pulpectomy') || desc.includes('obturation') || desc.includes('gp removal')) {
            categories['Endodontics & RCT'].count += 1;
            categories['Endodontics & RCT'].revenue += amt;
          } else if (desc.includes('crown') || desc.includes('zirconia') || desc.includes('pfm') || desc.includes('bridge') || desc.includes('veneer') || desc.includes('inlay')) {
            categories['Prosthodontics & Crowns'].count += 1;
            categories['Prosthodontics & Crowns'].revenue += amt;
          } else if (desc.includes('aligner') || desc.includes('invisalign') || desc.includes('ortho') || desc.includes('bracket') || desc.includes('retainer') || desc.includes('scan')) {
            categories['Orthodontics & Aligners'].count += 1;
            categories['Orthodontics & Aligners'].revenue += amt;
          } else if (desc.includes('implant') || desc.includes('surgery') || desc.includes('disimpaction') || desc.includes('extraction') || desc.includes('graft') || desc.includes('sinus')) {
            categories['Oral Surgery & Implants'].count += 1;
            categories['Oral Surgery & Implants'].revenue += amt;
          } else if (desc.includes('scaling') || desc.includes('clean') || desc.includes('polish') || desc.includes('fluoride') || desc.includes('periodont') || desc.includes('night guard')) {
            categories['Preventive & Hygiene'].count += 1;
            categories['Preventive & Hygiene'].revenue += amt;
          } else {
            categories['Restorative & Aesthetic'].count += 1;
            categories['Restorative & Aesthetic'].revenue += amt;
          }
        }
      }
    }

    // 2. Scan appointments for case counts without fabricating fake revenue
    for (const appt of allAppointments) {
      const reason = (appt.reasonForVisit || '').toLowerCase();
      if (reason.includes('canal') || reason.includes('toothache') || reason.includes('rct')) {
        categories['Endodontics & RCT'].count += 1;
      } else if (reason.includes('crown') || reason.includes('veneer') || reason.includes('bridge')) {
        categories['Prosthodontics & Crowns'].count += 1;
      } else if (reason.includes('aligner') || reason.includes('ortho') || reason.includes('retainer')) {
        categories['Orthodontics & Aligners'].count += 1;
      } else if (reason.includes('implant') || reason.includes('disimpaction') || reason.includes('surgical')) {
        categories['Oral Surgery & Implants'].count += 1;
      } else if (reason.includes('scaling') || reason.includes('polish') || reason.includes('cleaning')) {
        categories['Preventive & Hygiene'].count += 1;
      } else {
        categories['Restorative & Aesthetic'].count += 1;
      }
    }

    const totalRev = Object.values(categories).reduce((acc, c) => acc + c.revenue, 0);
    const totalCases = Object.values(categories).reduce((acc, c) => acc + c.count, 0);

    let accumulatedPct = 0;
    const slices = Object.entries(categories).map(([name, data]) => {
      const pctRevenue = totalRev > 0 ? Math.round((data.revenue / totalRev) * 100) : 0;
      const pctVolume = totalCases > 0 ? Math.round((data.count / totalCases) * 100) : 0;
      const startPct = accumulatedPct;
      accumulatedPct += pctRevenue;

      return {
        id: name.toLowerCase().replace(/[^a-z]/g, ''),
        name,
        cases: data.count,
        revenue: data.revenue,
        color: data.color,
        textColor: data.textColor,
        bg: data.bg,
        avgTicket: data.count > 0 && data.revenue > 0 ? Math.round(data.revenue / data.count) : 0,
        pctRevenue,
        pctVolume,
        startPct
      };
    });

    return { slices, totalRev: totalRev || 1, totalCases: totalCases || 1 };
  }, [allInvoices, allAppointments]);

  // 3. Hourly operatory density derived from real appointments
  const activeBranchChairsCount = useMemo(() => {
    if (selectedBranch === 'all') {
      const totalFromBranches = branches.reduce((sum, b) => sum + (b.chairsCount || 0), 0);
      return Math.max(totalFromBranches, 1);
    }
    return Math.max(currentBranchObj?.chairsCount || 2, 1);
  }, [branches, currentBranchObj, selectedBranch]);

  const hourlyFlow = useMemo(() => {
    const hours = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
    const totalChairs = activeBranchChairsCount;

    return hours.map(h => {
      const timeStr = `${h > 12 ? h - 12 : h}:00 ${h >= 12 ? 'PM' : 'AM'}`;
      const apptsInHour = allAppointments.filter(a => {
        const d = new Date(a.scheduledTime);
        return d.getHours() === h;
      });

      const count = apptsInHour.length;
      const calculatedOccupancy = Math.min(100, Math.round((count / totalChairs) * 100));

      let status = 'Normal Intake Flow';
      if (calculatedOccupancy >= 85) status = 'Peak Operatory Load';
      else if (calculatedOccupancy >= 60) status = 'Active Clinical Procedures';
      else if (calculatedOccupancy === 0) status = 'Available for Walk-ins';

      return {
        time: timeStr,
        occupancy: calculatedOccupancy,
        patients: count,
        status
      };
    });
  }, [allAppointments, activeBranchChairsCount]);

  // 4. Operatory chairs derived dynamically from branch chair topology & active doctors
  const [renderEpochMs] = useState(() => Date.now());

  const operatoryChairs = useMemo(() => {
    const chairIndices = Array.from({ length: Math.min(activeBranchChairsCount, 8) }, (_, i) => i + 1);

    return chairIndices.map((idx) => {
      const id = `chair_${idx}`;
      const activeAppt =
        allAppointments.find(a => a.chairId === id && a.status === 'in_process') ||
        liveQueue.find(a => a.chairId === id && a.status === 'in_process');

      const nextAppt =
        allAppointments.find(
          a => a.chairId === id && (a.status === 'checked_in' || a.status === 'pending')
        ) ||
        liveQueue.find(
          a => a.chairId === id && (a.status === 'checked_in' || a.status === 'pending')
        );

      const assignedDoc =
        activeAppt?.doctorName ||
        nextAppt?.doctorName ||
        doctorsActivity[(idx - 1) % Math.max(doctorsActivity.length, 1)]?.name ||
        'Unassigned';

      const docSpecialty =
        doctorsActivity[(idx - 1) % Math.max(doctorsActivity.length, 1)]?.specialization ||
        'General & Clinical Care';

      const chairApptsCount = allAppointments.filter(a => a.chairId === id).length;
      const utilization = Math.min(100, Math.round((chairApptsCount / 8) * 100));

      let turnaroundMins = 0;
      if (activeAppt?.chairStartTime) {
        const elapsed = Math.round(
          (renderEpochMs - new Date(activeAppt.chairStartTime).getTime()) / 60000
        );
        if (elapsed > 0 && elapsed < 180) turnaroundMins = elapsed;
      }

      let statusLabel: 'in_procedure' | 'patient_waiting' | 'ready_for_intake' = 'ready_for_intake';
      if (activeAppt) statusLabel = 'in_procedure';
      else if (nextAppt && nextAppt.status === 'checked_in') statusLabel = 'patient_waiting';

      return {
        id,
        name: `Chair ${idx}`,
        room: `Operatory ${idx}`,
        specialty: docSpecialty,
        doctor: assignedDoc,
        statusLabel,
        activeAppt,
        nextAppt,
        utilization,
        turnaroundMins
      };
    });
  }, [activeBranchChairsCount, allAppointments, liveQueue, doctorsActivity, renderEpochMs]);

  const activeAvgTurnoverLabel = useMemo(() => {
    const activeDurations = operatoryChairs.map(c => c.turnaroundMins).filter(m => m > 0);
    if (activeDurations.length === 0) return `${scopeData.inChair} In Chair`;
    const avg = Math.round(activeDurations.reduce((a, b) => a + b, 0) / activeDurations.length);
    return `${avg} Mins Elapsed`;
  }, [operatoryChairs, scopeData.inChair]);

  // 5. High-value patients derived strictly from real invoices
  const highValuePatients = useMemo(() => {
    const patientSpendMap: Record<
      string,
      {
        customerId: string;
        name: string;
        phone: string;
        totalBilled: number;
        pendingDue: number;
        doctorName: string;
        lastVisit: string;
        procedureNames: string[];
      }
    > = {};

    for (const inv of allInvoices) {
      const key = inv.patientName || inv.customerId || 'Patient';
      if (!patientSpendMap[key]) {
        patientSpendMap[key] = {
          customerId: inv.customerId || '',
          name: inv.patientName,
          phone: inv.patientPhone,
          totalBilled: 0,
          pendingDue: 0,
          doctorName: inv.doctorName || 'Attending Dentist',
          lastVisit: new Date(inv.date).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric'
          }),
          procedureNames: []
        };
      }
      patientSpendMap[key].totalBilled += inv.grandTotal || 0;
      patientSpendMap[key].pendingDue += inv.pendingDue || 0;
      if (inv.lineItems) {
        for (const itm of inv.lineItems) {
          if (itm.description && !patientSpendMap[key].procedureNames.includes(itm.description)) {
            patientSpendMap[key].procedureNames.push(itm.description);
          }
        }
      }
    }

    for (const appt of allAppointments) {
      const key = appt.patientName || appt.customerId;
      if (patientSpendMap[key]) {
        if (!patientSpendMap[key].phone && appt.patientPhone) {
          patientSpendMap[key].phone = appt.patientPhone;
        }
        if (!patientSpendMap[key].customerId && appt.customerId) {
          patientSpendMap[key].customerId = appt.customerId;
        }
        if (appt.doctorName) {
          patientSpendMap[key].doctorName = appt.doctorName;
        }
      }
    }

    const sorted = Object.values(patientSpendMap).sort((a, b) => b.totalBilled - a.totalBilled);
    return sorted.slice(0, 6).map(sp => {
      const emr = patients.find(p => p.name === sp.name || p.customerId === sp.customerId);
      const activePlan =
        sp.procedureNames[0] ||
        (emr?.medicalAlerts?.[0] ? `${emr.medicalAlerts[0]} Care` : 'Clinical Consultation');

      return {
        customerId: sp.customerId || emr?.customerId || `cust_${sp.phone?.replace(/[^0-9]/g, '')}`,
        name: sp.name,
        phone: sp.phone || emr?.phone || '',
        age: emr?.age,
        gender: emr?.gender === 'female' ? 'Female' : emr?.gender === 'male' ? 'Male' : '',
        totalBilled: sp.totalBilled,
        pendingDue: sp.pendingDue,
        primaryDoctor: sp.doctorName,
        activePlan,
        stage: sp.pendingDue > 0 ? 'Balance Due' : 'Settled',
        lastVisit: sp.lastVisit
      };
    });
  }, [allInvoices, allAppointments, patients]);

  // 6. Dynamic patient demographic & retention stats (zero fake placeholders)
  const demographicStats = useMemo(() => {
    const total = patients.length;
    if (total === 0) {
      return {
        newPct: 0,
        recallPct: 0,
        newCount: 0,
        recallCount: 0,
        pediatricPct: 0,
        youngAdultsPct: 0,
        adultsPct: 0,
        geriatricPct: 0
      };
    }

    const recallCount = patients.filter(p => (p.totalVisits || 0) > 1).length;
    const newCount = Math.max(total - recallCount, 0);
    const recallPct = Math.round((recallCount / total) * 100);
    const newPct = 100 - recallPct;

    const withAge = patients.filter(p => typeof p.age === 'number' && (p.age || 0) > 0);
    const ageDenom = Math.max(withAge.length, 1);
    const pediatric = withAge.filter(p => (p.age || 0) < 18).length;
    const youngAdults = withAge.filter(p => (p.age || 0) >= 18 && (p.age || 0) <= 35).length;
    const adults = withAge.filter(p => (p.age || 0) > 35 && (p.age || 0) <= 55).length;
    const geriatric = withAge.filter(p => (p.age || 0) > 55).length;

    return {
      newPct,
      recallPct,
      newCount,
      recallCount,
      pediatricPct: withAge.length > 0 ? Math.round((pediatric / ageDenom) * 100) : 0,
      youngAdultsPct: withAge.length > 0 ? Math.round((youngAdults / ageDenom) * 100) : 0,
      adultsPct: withAge.length > 0 ? Math.round((adults / ageDenom) * 100) : 0,
      geriatricPct: withAge.length > 0 ? Math.round((geriatric / ageDenom) * 100) : 0
    };
  }, [patients]);

  // Dynamic operational counts
  const recallDueCount = useMemo(() => {
    return patients.filter(p => {
      if (!p.lastVisitDate) return false;
      const days = (renderEpochMs - new Date(p.lastVisitDate).getTime()) / 86400000;
      return days > 180;
    }).length;
  }, [patients, renderEpochMs]);

  const activeClaimsDue = useMemo(() => {
    return insuranceClaims
      .filter(c => c.status === 'submitted' || c.status === 'pre_authorized' || c.status === 'approved')
      .reduce((sum, c) => sum + (c.claimAmount || 0), 0);
  }, [insuranceClaims]);

  const postOpFollowupsCount = useMemo(() => {
    return allAppointments.filter(
      a =>
        a.status === 'completed' &&
        /extract|implant|rct|surg|root|crown/i.test(a.reasonForVisit || '')
    ).length;
  }, [allAppointments]);

  const labTimingCounts = useMemo(() => {
    const todayIso = new Date(renderEpochMs).toISOString().slice(0, 10);
    const activeOrders = labOrders.filter(
      o => o.status !== 'received_at_clinic' && o.status !== 'cemented_fitted'
    );
    return {
      expectedToday: activeOrders.filter(
        o => String(o.expectedDate || '').slice(0, 10) === todayIso
      ).length,
      delayed: activeOrders.filter(
        o => o.expectedDate && String(o.expectedDate).slice(0, 10) < todayIso
      ).length
    };
  }, [labOrders, renderEpochMs]);

  // Unify all live clinic datasets into modular widgets inside DashboardWidgetGrid
  const dentalLiveWidgetData = useMemo(() => {
    const busyChairs = operatoryChairs.filter(c => c.statusLabel === 'in_procedure').length;
    const occupancyPct = Math.round((busyChairs / Math.max(operatoryChairs.length, 1)) * 100);
    const topSlice = [...serviceDistribution.slices].sort((a, b) => b.pctRevenue - a.pctRevenue)[0];
    const peakSlot = [...hourlyFlow].sort((a, b) => b.occupancy - a.occupancy)[0];

    const tenderAcc = { upi: 0, card: 0, cash: 0 };
    allInvoices.forEach(inv => {
      (inv.payments || []).forEach(p => {
        const amt = Number(p.amount || 0);
        if (p.mode === 'upi') tenderAcc.upi += amt;
        else if (p.mode === 'card') tenderAcc.card += amt;
        else tenderAcc.cash += amt;
      });
    });
    const tenderSum = Math.max(tenderAcc.upi + tenderAcc.card + tenderAcc.cash, 1);

    const surgicalFollowUps = allAppointments
      .filter(a => a.status === 'completed' && /implant|extract|surg|disimpact|flap|root canal/i.test(a.reasonForVisit || ''))
      .slice(0, 4)
      .map(a => ({
        patient: a.patientName,
        procedure: a.reasonForVisit,
        elapsed: '24h check',
        status: 'Follow-Up Due'
      }));

    return {
      clinic_visits_appointments: {
        total: scopeData.totalAppointments,
        formatted: `${scopeData.totalAppointments} Visits`,
        change: scopeData.growthPct,
        breakdown: {
          done: scopeData.completed,
          inChair: scopeData.inChair,
          pending: scopeData.checkedIn,
          cancelled: scopeData.cancelled
        },
        points: scopeData.points
      },
      clinic_patient_checkins: {
        total: scopeData.checkedIn + scopeData.inChair,
        formatted: `${scopeData.checkedIn + scopeData.inChair} Checked In`,
        chairIntakeRate: `${scopeData.collectionRate}%`,
        queue: liveQueue.slice(0, 4).map(a => ({
          name: a.patientName,
          procedure: a.reasonForVisit,
          doctor: a.doctorName,
          status: a.status === 'in_process' ? 'In Chair' : a.status === 'checked_in' ? 'Checked In' : 'Scheduled'
        }))
      },
      clinic_clinical_production: {
        amount: scopeData.billing,
        formatted: `₹ ${scopeData.billing.toLocaleString('en-IN')}`,
        change: `${scopeData.growthPct} vs prev`,
        avgCaseValue: scopeData.avgTicket,
        percentage: scopeData.collectionRate,
        points: scopeData.points
      },
      clinic_collections_received: {
        amount: scopeData.paymentsReceived,
        formatted: `₹ ${scopeData.paymentsReceived.toLocaleString('en-IN')}`,
        realizationRate: `${scopeData.collectionRate}% realized`,
        percentage: scopeData.collectionRate,
        channels: 'UPI / Card / Cash / TPA',
        tenders: [
          { label: 'UPI / QR', amount: `₹${tenderAcc.upi.toLocaleString('en-IN')}`, pct: Math.round((tenderAcc.upi / tenderSum) * 100), color: '#0d9488' },
          { label: 'Card / POS', amount: `₹${tenderAcc.card.toLocaleString('en-IN')}`, pct: Math.round((tenderAcc.card / tenderSum) * 100), color: '#0284c7' },
          { label: 'Cash / TPA', amount: `₹${tenderAcc.cash.toLocaleString('en-IN')}`, pct: Math.round((tenderAcc.cash / tenderSum) * 100), color: '#4f46e5' }
        ]
      },
      clinic_operatory_telemetry: {
        activeChairsCount: operatoryChairs.length,
        formatted: `${busyChairs} of ${operatoryChairs.length} In Chair`,
        occupancyRate: `${occupancyPct}% Occupancy`,
        chairs: operatoryChairs
      },
      clinic_live_queue: {
        activeCount: liveQueue.length,
        formatted: `${liveQueue.length} Queued`,
        breakdown: {
          done: scopeData.completed,
          inChair: scopeData.inChair,
          pending: scopeData.checkedIn,
          cancelled: scopeData.cancelled
        },
        items: liveQueue.slice(0, 6).map(a => ({
          id: a._id,
          customerId: a.customerId,
          patientName: a.patientName,
          patientPhone: a.patientPhone,
          time: new Date(a.scheduledTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
          doctorName: a.doctorName,
          reasonForVisit: a.reasonForVisit,
          toothNumbers: a.toothNumbers || [],
          status: a.status
        }))
      },
      clinic_doctors_on_duty: {
        totalDoctors: doctorsActivity.length,
        inChairCount: doctorsActivity.filter(d => d.status === 'in_chair').length,
        formatted: `${doctorsActivity.length} On Duty`,
        doctors: doctorsActivity
      },
      clinic_production_trend: {
        formatted: `${scopeData.collectionRate}%`,
        totalBilled: scopeData.billing,
        totalCollected: scopeData.paymentsReceived,
        growthPct: scopeData.growthPct,
        peakLabel: scopeData.peakLabel,
        points: scopeData.points
      },
      clinic_specialty_donut: {
        formatted: topSlice ? `${topSlice.pctRevenue}% ${topSlice.name.split(' ')[0]}` : 'Specialties',
        topSpecialty: topSlice ? `${topSlice.name} (${topSlice.pctRevenue}%)` : undefined,
        totalRev: serviceDistribution.totalRev,
        slices: serviceDistribution.slices
      },
      clinic_hourly_density: {
        formatted: peakSlot ? `${peakSlot.time} Peak` : 'Hourly Flow',
        peakHour: peakSlot ? `${peakSlot.time} (${peakSlot.occupancy}%)` : '11:00 AM',
        avgOccupancy: `${Math.round(hourlyFlow.reduce((s, h) => s + h.occupancy, 0) / Math.max(hourlyFlow.length, 1))}% avg`,
        slots: hourlyFlow.slice(0, 6)
      },
      clinic_patient_demographics: {
        formatted: `${demographicStats.recallPct}% Recall`,
        newPct: demographicStats.newPct,
        recallPct: demographicStats.recallPct,
        newCount: demographicStats.newCount,
        recallCount: demographicStats.recallCount,
        cohorts: [
          { cohort: 'Pediatric (<18 yrs)', pct: demographicStats.pediatricPct },
          { cohort: 'Young Adults (18–35)', pct: demographicStats.youngAdultsPct },
          { cohort: 'Adults (36–55)', pct: demographicStats.adultsPct },
          { cohort: 'Senior (55+ yrs)', pct: demographicStats.geriatricPct }
        ]
      },
      clinic_high_value_patients: {
        formatted: `${highValuePatients.length} Active Plans`,
        patients: highValuePatients
      },
      clinic_hygiene_recalls: {
        dueCount: recallDueCount,
        formatted: `${recallDueCount} Due`,
        contactedToday: 0,
        confirmed: 0
      },
      clinic_lab_cases_tracker: {
        pendingOrders: labOrders.length,
        formatted: `${labOrders.length} Cases`,
        expectedToday: labTimingCounts.expectedToday,
        delayed: labTimingCounts.delayed,
        items: labOrders.slice(0, 4).map(l => ({
          patient: l.patientName,
          procedure: `${l.itemType} (${l.labName})`,
          status: l.status === 'received_at_clinic' ? 'Arrived' : 'In Lab'
        }))
      },
      clinic_post_op_care: {
        formatted: `${postOpFollowupsCount} ${postOpFollowupsCount === 1 ? 'Follow-Up' : 'Follow-Ups'}`,
        dueCount: postOpFollowupsCount,
        respondedCount: 0,
        items: surgicalFollowUps
      },
      clinic_tpa_claims: {
        formatted: `₹ ${activeClaimsDue.toLocaleString('en-IN')}`,
        activeClaimsCount: insuranceClaims.length,
        pendingAmount: activeClaimsDue,
        claims: insuranceClaims.slice(0, 4).map(c => ({
          patient: c.patientName,
          insurer: c.tpaName,
          status: c.status,
          amount: `₹${Number(c.claimAmount || 0).toLocaleString('en-IN')}`
        }))
      }
    };
  }, [
    scopeData,
    liveQueue,
    operatoryChairs,
    doctorsActivity,
    serviceDistribution,
    hourlyFlow,
    demographicStats,
    highValuePatients,
    recallDueCount,
    labOrders,
    labTimingCounts,
    postOpFollowupsCount,
    insuranceClaims,
    activeClaimsDue,
    allInvoices,
    allAppointments
  ]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="@container w-full min-w-0 space-y-6 pb-10">
        {/* 1. TELEMETRY & TIMEFRAME BAR (No duplicate dashboard heading below main header) */}
        <div className="bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 rounded-2xl p-3.5 @[560px]:px-5 @[560px]:py-3.5 flex flex-col @[920px]:flex-row @[920px]:items-center justify-between gap-3">
          <div className="grid grid-cols-1 @[460px]:grid-cols-2 @[760px]:grid-cols-4 gap-3 @[760px]:gap-6 text-xs tabular-nums min-w-0">
            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
              <span>
                Operatories:{' '}
                <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                  {activeBranchChairsCount} {activeBranchChairsCount === 1 ? 'Chair' : 'Chairs'}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
              <span>
                Doctors Active:{' '}
                <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                  {doctorsActivity.length} {doctorsActivity.length === 1 ? 'Doctor' : 'Doctors'}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
              <span>
                Chair Status:{' '}
                <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                  {activeAvgTurnoverLabel}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
              <span>
                Prosthetic Lab:{' '}
                <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                  {labOrders.length} {labOrders.length === 1 ? 'Case' : 'Cases'} In-Flight
                </strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 text-xs font-semibold max-w-full overflow-x-auto scrollbar-none">
              {(['day', 'week', 'month', 'quarter', 'year'] as const).map((scope) => {
                const active = timeScope === scope;
                return (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => setTimeScope(scope)}
                    className={`relative px-3 py-1.5 rounded-lg capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="dental-dashboard-scope-control"
                        transition={TAB_SPRING}
                        className="absolute inset-0 rounded-lg bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{scope}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 2. 100% MODULAR MACOS TAHOE WIDGET ENGINE */}
        <div className="min-w-0 w-full">
          <DashboardWidgetGrid
            vertical="dental"
            isSuperAdmin={isSuperAdmin}
            branchId={selectedBranch}
            isMultiBranch={branches.length > 1}
            timeScope={timeScope}
            liveData={dentalLiveWidgetData}
            handlers={{
              onNavigateSubTab: onNavigateToTab,
              onSelectDentalChartPatient: onSelectChartPatient,
              onOpenInAppChat
            }}
          />
        </div>
      </div>
    </MotionConfig>
  );
};
