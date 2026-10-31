'use client';

import React, { useState } from 'react';
import { TabType, Tenant } from '@/types';
import {
  Phone,
  Wallet,
  Sun,
  Moon,
  MessageSquare,
  ChevronRight,
  ChevronDown,
  X,
  PanelLeftOpen,
  PanelLeftClose,
  Stethoscope,
  Scissors,
  Building2,
  CalendarClock,
  ClipboardList,
  HeartPulse,
  Sparkles,
  ArrowRight,
  Calendar,
  Layers,
  Plug,
  CheckCircle2,
  Clock,
  AlertCircle
} from 'lucide-react';

interface FloatingNavRailProps {
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  tenant: Tenant | null;
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  onSeedDemo: () => Promise<void>;
  isLoadingDemo: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export const FloatingNavRail: React.FC<FloatingNavRailProps> = ({
  isDarkMode,
  onToggleDarkMode,
  tenant,
  activeTab,
  onTabChange,
  onSeedDemo,
  isLoadingDemo,
  isMobileOpen,
  onCloseMobile
}) => {
  // Pure click-to-expand state (no automatic hover expansion)
  const [isExpanded, setIsExpanded] = useState(false);
  const [expandedSection, setExpandedSection] = useState<string | null>(null);

  // Active vertical adapter selection (defaults to tenant vertical, switchable live)
  const [selectedVertical, setSelectedVertical] = useState<'dental' | 'salon' | 'real_estate'>(
    (tenant?.vertical as 'dental' | 'salon' | 'real_estate') || 'dental'
  );

  // Vertical domain configuration
  const getVerticalConfig = (v: 'dental' | 'salon' | 'real_estate') => {
    switch (v) {
      case 'dental':
        return {
          id: 'dental',
          label: 'Dental Clinic Engine',
          sublabel: 'EHR, Appointments & Recalls',
          icon: <Stethoscope className="w-4 h-4" />,
          chairsLabel: 'Chair Scheduler',
          chairsSublabel: 'Dr. Saachi & Dr. Priya',
          chairsBadge: '8 Slots',
          recordsLabel: 'Patient EHR & Care',
          recordsSublabel: 'RCT, Implants, Aligners',
          recordsBadge: '142 Active',
          recallsLabel: 'Preventive Recalls',
          recallsSublabel: '6-Month Due Checkups',
          recallsBadge: '24 Due',
        };
      case 'salon':
        return {
          id: 'salon',
          label: 'Salon & Spa Hub',
          sublabel: 'Stylists & Beauty Menu',
          icon: <Scissors className="w-4 h-4" />,
          chairsLabel: 'Stylist Stations',
          chairsSublabel: 'Kabir & Ananya',
          chairsBadge: '6 Slots',
          recordsLabel: 'Client Hair & Skin',
          recordsSublabel: 'Balayage, Keratin, Facials',
          recordsBadge: '88 Active',
          recallsLabel: '4-Week Re-booking',
          recallsSublabel: 'Color Touch-up Cycle',
          recallsBadge: '18 Due',
        };
      case 'real_estate':
        return {
          id: 'real_estate',
          label: 'Real Estate Engine',
          sublabel: 'Units, Site Visits & Leads',
          icon: <Building2 className="w-4 h-4" />,
          chairsLabel: 'Site Visit Slots',
          chairsSublabel: 'Tower B Open House',
          chairsBadge: '12 Visits',
          recordsLabel: 'Buyer Unit Profiles',
          recordsSublabel: '2BHK, 3BHK Penthouse',
          recordsBadge: '64 Active',
          recallsLabel: 'Lead Re-engagement',
          recallsSublabel: 'Price Sheet Follow-ups',
          recallsBadge: '31 Leads',
        };
    }
  };

  const vConfig = getVerticalConfig(selectedVertical);

  // Navigation backbone items - 100% focused on business domain operations
  const navItems = [
    {
      id: 'lines',
      label: 'WhatsApp Line',
      sublabel: tenant?.name || 'Primary Clinic Line',
      icon: <Phone className="w-4 h-4" />,
      hasDot: true,
      badge: 'Live'
    },
    {
      id: 'wallet',
      label: 'Meta Wallet',
      sublabel: `INR ${(tenant?.walletBalance ?? 0).toFixed(2)}`,
      icon: <Wallet className="w-4 h-4" />,
      badge: `₹${(tenant?.walletBalance ?? 0).toFixed(0)}`
    },
    {
      id: 'adapters',
      label: vConfig.label,
      sublabel: vConfig.sublabel,
      icon: vConfig.icon,
      badge: 'Active'
    },
    {
      id: 'appointments',
      label: vConfig.chairsLabel,
      sublabel: vConfig.chairsSublabel,
      icon: <CalendarClock className="w-4 h-4" />,
      badge: vConfig.chairsBadge
    },
    {
      id: 'records',
      label: vConfig.recordsLabel,
      sublabel: vConfig.recordsSublabel,
      icon: <ClipboardList className="w-4 h-4" />,
      badge: vConfig.recordsBadge
    },
    {
      id: 'recalls',
      label: vConfig.recallsLabel,
      sublabel: vConfig.recallsSublabel,
      icon: <HeartPulse className="w-4 h-4" />,
      badge: vConfig.recallsBadge
    }
  ];

  const handleItemClick = (id: string) => {
    if (!isExpanded) {
      setIsExpanded(true);
      setExpandedSection(id);
    } else {
      setExpandedSection(prev => prev === id ? null : id);
    }
  };

  // Shared content for accordion details
  const renderAccordionContent = (id: string, isMobile = false) => {
    switch (id) {
      case 'lines':
        return (
          <div className="p-3 rounded-2xl border border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-950/40 dark:border-emerald-500/30 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-[#008069] dark:text-emerald-400 uppercase tracking-wider">
                ACTIVE WHATSAPP LINE
              </span>
              <span className="flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-300 font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </span>
            </div>
            <p className="font-bold text-xs text-slate-900 dark:text-white">
              {tenant?.name || 'Tharo Flagship Clinic & Salon'}
            </p>
            <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 font-mono">
              <Phone className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
              <span>+91 98765 43210</span>
            </div>
            <div className="flex items-center justify-between text-[10.5px] text-slate-600 dark:text-slate-400 pt-1.5 border-t border-emerald-500/15 dark:border-emerald-500/20">
              <span>Plan: {tenant?.planTier || 'enterprise'}</span>
              <span className="capitalize">Tier: 10K / 24h</span>
            </div>
          </div>
        );

      case 'wallet':
        return (
          <div className="p-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-800/95 space-y-2 text-xs shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                META MESSAGING BALANCE
              </span>
              <span className="text-[10px] text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 font-bold px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-700/60">
                Active
              </span>
            </div>
            <div className="text-lg font-black text-slate-950 dark:text-white font-mono tracking-tight">
              ₹{(tenant?.walletBalance ?? 1450.50).toFixed(2)}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-700/80">
              <span>CAPI prepaid credits</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">Auto-Recharge ON</span>
            </div>
          </div>
        );

      case 'adapters':
        return (
          <div className="space-y-2.5 text-xs">
            {/* 1-Click Vertical Adapter Switcher */}
            <div className="p-1 bg-slate-100 dark:bg-slate-900 rounded-xl grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => setSelectedVertical('dental')}
                className={`py-1.5 px-1 rounded-lg text-[10.5px] font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                  selectedVertical === 'dental'
                    ? 'bg-white dark:bg-slate-800 text-[#008069] dark:text-emerald-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <span>Dental</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedVertical('salon')}
                className={`py-1.5 px-1 rounded-lg text-[10.5px] font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                  selectedVertical === 'salon'
                    ? 'bg-white dark:bg-slate-800 text-[#008069] dark:text-emerald-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <span>Salon</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedVertical('real_estate')}
                className={`py-1.5 px-1 rounded-lg text-[10.5px] font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                  selectedVertical === 'real_estate'
                    ? 'bg-white dark:bg-slate-800 text-[#008069] dark:text-emerald-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <span>Real Estate</span>
              </button>
            </div>

            {/* Active Vertical Operating Card */}
            <div className="p-3 rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-800/95 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-white text-[11.5px] flex items-center gap-1.5">
                  {vConfig.icon}
                  {vConfig.label}
                </span>
                <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700/60">
                  Active
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {selectedVertical === 'dental' && 'Universal EHR schema, odontogram charting, chair booking & 6-month automated checkup recalls.'}
                {selectedVertical === 'salon' && 'Stylist chair stations, beauty service menus, hair color formulas & 4-week re-booking cycles.'}
                {selectedVertical === 'real_estate' && 'Site visit coordination, 2/3BHK unit inventory, buyer budget qualification & floor plan drops.'}
              </p>

              {/* Registered Domain Lifecycle Hooks */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-700/80 space-y-1">
                <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">Active Domain Hooks</div>
                <div className="grid grid-cols-2 gap-1 text-[10px] font-medium text-slate-700 dark:text-slate-300">
                  <div className="flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                    <span>Inbound NLP</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                    <span>Auto-Recalls</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                    <span>Slot Sync</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                    <span>Media Intake</span>
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onTabChange('connectors');
                if (isMobile) onCloseMobile();
              }}
              className="w-full py-2 px-3 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-xs cursor-pointer"
            >
              <Plug className="w-3.5 h-3.5" />
              <span>Manage Connectors Hub</span>
            </button>
          </div>
        );

      case 'appointments':
        return (
          <div className="p-3 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-800/95 space-y-2.5 text-xs shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                TODAY&apos;S SCHEDULE & CHAIRS
              </span>
              <span className="text-[10px] font-bold text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60 px-2 py-0.5 rounded-full border border-sky-200 dark:border-sky-800">
                {selectedVertical === 'dental' ? '4 Free Slots' : selectedVertical === 'salon' ? '3 Free Slots' : '6 Available Visits'}
              </span>
            </div>

            {selectedVertical === 'dental' ? (
              <div className="space-y-1.5">
                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-700/50 border border-slate-200/60 dark:border-slate-700/60">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-800 dark:text-slate-200">
                    <span>Chair 1: Dr. Saachi</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-mono text-[10px]">10:00 AM • RCT</span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Next open slot: <span className="font-semibold text-slate-700 dark:text-slate-300">11:30 AM (45 min)</span>
                  </div>
                </div>

                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-700/50 border border-slate-200/60 dark:border-slate-700/60">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-800 dark:text-slate-200">
                    <span>Chair 2: Dr. Priya</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-mono text-[10px]">10:30 AM • Consult</span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Next open slot: <span className="font-semibold text-slate-700 dark:text-slate-300">01:00 PM (Scaling)</span>
                  </div>
                </div>
              </div>
            ) : selectedVertical === 'salon' ? (
              <div className="space-y-1.5">
                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-700/50 border border-slate-200/60 dark:border-slate-700/60">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-800 dark:text-slate-200">
                    <span>Station 1: Kabir</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-mono text-[10px]">11:00 AM • Balayage</span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Next open slot: <span className="font-semibold text-slate-700 dark:text-slate-300">02:30 PM (Keratin)</span>
                  </div>
                </div>

                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-700/50 border border-slate-200/60 dark:border-slate-700/60">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-800 dark:text-slate-200">
                    <span>Station 2: Ananya</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-mono text-[10px]">10:00 AM • Facial</span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Next open slot: <span className="font-semibold text-slate-700 dark:text-slate-300">12:30 PM (Manicure)</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-700/50 border border-slate-200/60 dark:border-slate-700/60">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-800 dark:text-slate-200">
                    <span>Tower A: Penthouse</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-mono text-[10px]">11:00 AM • Mr. Gupta</span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Chauffeur: <span className="font-semibold text-slate-700 dark:text-slate-300">Confirmed via WhatsApp</span>
                  </div>
                </div>

                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-700/50 border border-slate-200/60 dark:border-slate-700/60">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-800 dark:text-slate-200">
                    <span>Tower B: 3BHK Flat</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-mono text-[10px]">02:00 PM • Dr. Sharma</span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Floor plan brochure: <span className="font-semibold text-slate-700 dark:text-slate-300">Delivered</span>
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                onTabChange('calendar');
                if (isMobile) onCloseMobile();
              }}
              className="w-full py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-700/80 hover:bg-slate-200/80 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Open Appointment Calendar</span>
            </button>
          </div>
        );

      case 'records':
        return (
          <div className="p-3 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-800/95 space-y-2.5 text-xs shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                {selectedVertical === 'dental' ? 'ACTIVE CLINICAL CASES' : selectedVertical === 'salon' ? 'VIP CLIENT PROFILES' : 'BUYER UNIT PROFILES'}
              </span>
              <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                {vConfig.recordsBadge}
              </span>
            </div>

            {selectedVertical === 'dental' ? (
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-700/50">
                    <div className="font-bold text-slate-900 dark:text-white">RCT (Root Canal)</div>
                    <div className="text-slate-500 dark:text-slate-400">18 cases in progress</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-700/50">
                    <div className="font-bold text-slate-900 dark:text-white">Dental Implants</div>
                    <div className="text-slate-500 dark:text-slate-400">12 surgical stages</div>
                  </div>
                </div>

                <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[10.5px]">
                  <div className="flex items-center gap-1 font-bold text-amber-800 dark:text-amber-300">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Medical Alert: Amit Verma</span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300 text-[10px] mt-0.5">
                    Upper Right #14 • Diabetic, Penicillin Allergy
                  </div>
                </div>
              </div>
            ) : selectedVertical === 'salon' ? (
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-700/50">
                    <div className="font-bold text-slate-900 dark:text-white">Balayage & Color</div>
                    <div className="text-slate-500 dark:text-slate-400">26 active clients</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-700/50">
                    <div className="font-bold text-slate-900 dark:text-white">Hydrafacials</div>
                    <div className="text-slate-500 dark:text-slate-400">22 glow sessions</div>
                  </div>
                </div>

                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-[10.5px]">
                  <div className="font-bold text-emerald-800 dark:text-emerald-300">
                    VIP Profile: Sneha Roy
                  </div>
                  <div className="text-slate-600 dark:text-slate-300 text-[10px] mt-0.5">
                    Formula: Ash Blonde 9.1 (Ammonia-free bleach only)
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-700/50">
                    <div className="font-bold text-slate-900 dark:text-white">3BHK Luxury</div>
                    <div className="text-slate-500 dark:text-slate-400">32 high-intent leads</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-700/50">
                    <div className="font-bold text-slate-900 dark:text-white">Penthouse Suite</div>
                    <div className="text-slate-500 dark:text-slate-400">8 pre-qualified</div>
                  </div>
                </div>

                <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 text-[10.5px]">
                  <div className="font-bold text-blue-800 dark:text-blue-300">
                    High-Budget: Vikram Malhotra
                  </div>
                  <div className="text-slate-600 dark:text-slate-300 text-[10px] mt-0.5">
                    Budget ₹2.2 Cr • Pre-approved HDFC Home Loan
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                onTabChange('segments');
                if (isMobile) onCloseMobile();
              }}
              className="w-full py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-700/80 hover:bg-slate-200/80 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Filter Audience Segments</span>
            </button>
          </div>
        );

      case 'recalls':
        return (
          <div className="p-3 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-800/95 space-y-2.5 text-xs shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                AUTOMATED CARE & RETENTION
              </span>
              <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 rounded-full border border-rose-200 dark:border-rose-800">
                {vConfig.recallsBadge}
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700/50 border border-slate-200/60 dark:border-slate-700/60 space-y-1">
              <div className="font-bold text-slate-900 dark:text-white text-[11px]">
                {selectedVertical === 'dental' ? '6-Month Preventive Checkup Cycle' : selectedVertical === 'salon' ? '4-Week Color Touch-up Cycle' : 'Site Visit Drip Nurture'}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {selectedVertical === 'dental' && 'Auto-scheduled 180 days post-procedure. Dispatches via approved WhatsApp template with 1-tap booking.'}
                {selectedVertical === 'salon' && 'Dispatched 25 days post-color with personalized stylist link & WhatsApp menu combo offer.'}
                {selectedVertical === 'real_estate' && 'Dispatches price comparison sheets and construction progress video 48h after site visits.'}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onTabChange('automation');
                  if (isMobile) onCloseMobile();
                }}
                className="py-2 px-2.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold flex items-center justify-center gap-1 transition shadow-xs cursor-pointer"
              >
                <span>View in Studio</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onTabChange('broadcast');
                  if (isMobile) onCloseMobile();
                }}
                className="py-2 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-700/80 hover:bg-slate-200/80 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer"
              >
                <span>Dispatch Batch</span>
              </button>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <>
      {/* ── MOBILE BACKDROP MODAL ── */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="lg:hidden fixed inset-0 bg-black/50 backdrop-blur-xs z-40 animate-in fade-in duration-200"
        />
      )}

      {/* ── DESKTOP SIDEBAR IN NORMAL FLEX FLOW (Pushes content on click, never on hover) ── */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 my-3 ml-3 rounded-3xl transition-[width] duration-300 ease-in-out select-none border border-slate-200/80 dark:border-slate-800 ${
          isExpanded ? 'overflow-hidden w-[320px] shadow-bento-lg' : 'overflow-visible w-[72px] shadow-bento'
        } ${isDarkMode ? 'bg-[#0f172a] text-slate-100' : 'bg-white text-slate-900'} relative`}
      >
        {/* 1. TOP OF SIDEBAR: SIDEBAR OPEN ICON (Click to expand / collapse) */}
        <div className="h-16 px-4 flex items-center shrink-0 border-b border-slate-100 dark:border-slate-800/80">
          {!isExpanded ? (
            /* Collapsed State: Centered 40x40 Sidebar Open Button with PanelLeftOpen icon */
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              className="w-10 h-10 rounded-2xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-[#008069] dark:hover:text-emerald-400 hover:bg-[#008069]/10 dark:hover:bg-emerald-500/15 flex items-center justify-center shrink-0 border border-slate-200/80 dark:border-slate-700/80 transition-all shadow-2xs cursor-pointer group relative"
              title="Open Domain Operations Hub"
            >
              <PanelLeftOpen className="w-5 h-5 transition-transform group-hover:scale-110 text-slate-600 dark:text-slate-300" />
              {/* Tooltip */}
              <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-[56px] top-1/2 -translate-y-1/2 bg-[#111b21] dark:bg-slate-800 text-white py-2 px-3 rounded-2xl whitespace-nowrap shadow-2xl z-50 transition-all duration-200 -translate-x-2 group-hover:translate-x-0 flex flex-col items-start gap-0.5 border border-white/10 drop-shadow-xl">
                <span className="font-bold text-xs text-white">Domain Operations Hub</span>
                <span className="text-[10px] text-slate-300 font-normal">Click to expand vertical tools</span>
              </div>
            </button>
          ) : (
            /* Expanded State: Brand Squircle + "Domain Hub" + Collapse Button */
            <div className="w-full flex items-center justify-between animate-in fade-in duration-200">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-[#008069] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <MessageSquare className="w-4 h-4 fill-white" />
                </div>
                <div className="min-w-0">
                  <div className="font-extrabold text-sm tracking-tight text-slate-950 dark:text-white leading-tight truncate">
                    Domain Hub
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold tracking-tight truncate capitalize">
                    {selectedVertical} Operations
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                title="Collapse Sidebar"
              >
                <PanelLeftClose className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>

        {/* 2. NAVIGATION RAIL BACKBONE: Vertical icons never jump or swap */}
        <div className={`flex-1 p-3 space-y-1.5 scrollbar-none ${
          isExpanded ? 'overflow-y-auto overflow-x-hidden' : 'overflow-visible'
        }`}>
          {navItems.map((item) => {
            const isOpen = isExpanded && expandedSection === item.id;
            return (
              <div key={item.id} className="w-full flex flex-col">
                <button
                  type="button"
                  onClick={() => handleItemClick(item.id)}
                  className={`w-full flex items-center p-1 rounded-2xl transition-all cursor-pointer group relative text-left ${
                    isOpen
                      ? 'bg-[#008069]/10 text-[#008069] dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                  }`}
                >
                  {/* Fixed Anchor Icon Container (40x40 perfectly centered when sidebar is 72px) */}
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all duration-200 relative ${
                      isOpen
                        ? 'bg-[#008069] text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 group-hover:text-[#008069] dark:group-hover:text-emerald-400 group-hover:bg-[#008069]/10 dark:group-hover:bg-emerald-500/15 group-hover:scale-105 shadow-2xs'
                    }`}
                  >
                    {item.icon}
                    {item.hasDot && (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0f172a]" />
                    )}
                  </div>

                  {/* Tooltip in Collapsed State */}
                  {!isExpanded && (
                    <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-[56px] top-1/2 -translate-y-1/2 bg-[#111b21] dark:bg-slate-800 text-white py-2 px-3.5 rounded-2xl whitespace-nowrap shadow-2xl z-50 transition-all duration-200 -translate-x-2 group-hover:translate-x-0 flex flex-col items-start gap-0.5 border border-white/10 drop-shadow-xl">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-xs text-white">{item.label}</span>
                        {item.badge && (
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-300 font-normal">{item.sublabel}</span>
                    </div>
                  )}

                  {/* Label & Details (Smoothly expands out to the right without moving icons) */}
                  <div
                    className={`ml-2.5 flex-1 min-w-0 flex items-center justify-between overflow-hidden transition-all duration-300 ${
                      isExpanded ? 'max-w-[240px] opacity-100' : 'max-w-0 opacity-0 pointer-events-none'
                    }`}
                  >
                    <div className="min-w-0 pr-1">
                      <div className={`text-xs font-bold truncate ${isOpen ? 'text-[#008069] dark:text-emerald-300' : 'text-slate-900 dark:text-white'}`}>
                        {item.label}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate">
                        {item.sublabel}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {item.badge && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60">
                          {item.badge}
                        </span>
                      )}
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#008069] dark:text-emerald-400' : ''
                        }`}
                      />
                    </div>
                  </div>
                </button>

                {/* 3. DEDICATED ACCORDION SUB-PANEL (Beneath navigation items, preserving rail backbone) */}
                {isOpen && (
                  <div className="ml-2 pl-3 border-l-2 border-[#008069]/30 dark:border-emerald-500/30 my-2 animate-in fade-in slide-in-from-top-1 duration-200">
                    {renderAccordionContent(item.id)}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 4. BOTTOM ANCHORED THEME SWITCHER: Stays in the exact same corner position */}
        <div className={`p-3 shrink-0 border-t border-slate-100 dark:border-slate-800/80 ${
          isExpanded ? '' : 'overflow-visible'
        }`}>
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="w-full flex items-center p-1 rounded-2xl hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors cursor-pointer group relative text-left"
          >
            {/* Anchored Theme Icon: Same 40x40 position at bottom-left in both states */}
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-amber-500 dark:text-cyan-400 flex items-center justify-center shrink-0 border border-slate-200/60 dark:border-slate-700/60 transition-all group-hover:scale-105 active:scale-95 shadow-2xs">
              {isDarkMode ? <Moon className="w-4 h-4 text-cyan-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
            </div>

            {/* Collapsed Tooltip */}
            {!isExpanded && (
              <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-[56px] top-1/2 -translate-y-1/2 bg-[#111b21] dark:bg-slate-800 text-white py-2 px-3 rounded-2xl whitespace-nowrap shadow-2xl z-50 transition-all duration-200 -translate-x-2 group-hover:translate-x-0 flex flex-col items-start gap-0.5 border border-white/10 drop-shadow-xl">
                <span className="font-bold text-xs text-white">{isDarkMode ? 'Light Mode' : 'Dark Mode'}</span>
                <span className="text-[10px] text-slate-300 font-normal">Switch appearance</span>
              </div>
            )}

            {/* Expanded Theme Label & Toggle Capsule */}
            <div
              className={`ml-2.5 flex-1 min-w-0 flex items-center justify-between overflow-hidden transition-all duration-300 ${
                isExpanded ? 'max-w-[240px] opacity-100' : 'max-w-0 opacity-0 pointer-events-none'
              }`}
            >
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Appearance
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                  {isDarkMode ? 'Dark Mode' : 'Light Mode'}
                </div>
              </div>

              {/* Toggle Switch */}
              <div
                className={`w-8 h-4.5 rounded-full p-0.5 transition-colors ${
                  isDarkMode ? 'bg-[#008069]' : 'bg-slate-300 dark:bg-slate-700'
                } flex items-center`}
              >
                <div
                  className={`w-3.5 h-3.5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                    isDarkMode ? 'translate-x-3.5' : 'translate-x-0'
                  }`}
                />
              </div>
            </div>
          </button>
        </div>
      </aside>

      {/* ── MOBILE SLIDE-IN DRAWER (On Phone, expands on click) ── */}
      {isMobileOpen && (
        <aside className="lg:hidden fixed inset-y-0 left-0 w-[320px] max-w-[85vw] bg-white dark:bg-[#0f172a] text-[#111b21] dark:text-slate-100 flex flex-col shadow-2xl z-50 animate-in slide-in-from-left duration-250">
          {/* Mobile Header */}
          <div className="h-16 px-4 flex items-center justify-between shrink-0 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#008069] text-white flex items-center justify-center shadow-xs">
                <MessageSquare className="w-4 h-4 fill-white" />
              </div>
              <div>
                <div className="font-extrabold text-sm tracking-tight text-slate-950 dark:text-white">
                  Domain Hub
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold capitalize">
                  {selectedVertical} Operations
                </div>
              </div>
            </div>

            <button
              onClick={onCloseMobile}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Mobile Scrollable Navigation List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2 text-xs">
            {navItems.map((item) => {
              const isOpen = expandedSection === item.id;
              return (
                <div key={item.id} className="w-full flex flex-col">
                  <button
                    type="button"
                    onClick={() => setExpandedSection(prev => prev === item.id ? null : item.id)}
                    className="w-full flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-white dark:bg-slate-700/80 flex items-center justify-center text-[#008069] dark:text-emerald-400 shadow-2xs">
                        {item.icon}
                      </div>
                      <div className="text-left">
                        <div className="font-bold text-xs text-slate-900 dark:text-white">
                          {item.label}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                          {item.sublabel}
                        </div>
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180 text-[#008069]' : ''}`}
                    />
                  </button>

                  {isOpen && (
                    <div className="ml-2 pl-3 border-l-2 border-[#008069]/30 dark:border-emerald-500/30 my-2 animate-in fade-in duration-200">
                      {renderAccordionContent(item.id, true)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Mobile Theme Toggle Footer */}
          <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 flex items-center justify-center text-amber-500 dark:text-cyan-400 shadow-2xs">
                {isDarkMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </div>
              <span className="text-xs font-bold text-slate-900 dark:text-white">Appearance</span>
            </div>
            <button
              onClick={onToggleDarkMode}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 shadow-2xs"
            >
              <span>{isDarkMode ? 'Dark' : 'Light'}</span>
            </button>
          </div>
        </aside>
      )}
    </>
  );
};
