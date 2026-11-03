'use client';

import React, { useState } from 'react';
import { TabType, Tenant } from '@/types';
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  Layers,
  Pill,
  CreditCard,
  FileText,
  Truck,
  ShieldCheck,
  Sun,
  Moon,
  X,
  PanelLeftOpen,
  PanelLeftClose,
  Stethoscope,
  Scissors,
  UserCheck,
  Package,
  Receipt,
  Clock,
  Sparkles,
  Star,
  ClipboardList,
  Shuffle,
  Terminal,
  Plug
} from 'lucide-react';

interface FloatingNavRailProps {
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  tenant: Tenant | null;
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  activeVertical?: 'dental' | 'salon';
  onVerticalChange?: (vertical: 'dental' | 'salon') => void;
  dentalSubTab?: string;
  onDentalSubTabChange?: (subTab: string) => void;
  salonSubTab?: string;
  onSalonSubTabChange?: (subTab: string) => void;
  onSeedDemo: () => Promise<void>;
  isLoadingDemo: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenSystemLogs?: () => void;
}

export const FloatingNavRail: React.FC<FloatingNavRailProps> = ({
  isDarkMode,
  onToggleDarkMode,
  tenant,
  activeTab,
  onTabChange,
  activeVertical = 'dental',
  onVerticalChange,
  dentalSubTab = 'dashboard',
  onDentalSubTabChange,
  salonSubTab = 'dashboard',
  onSalonSubTabChange,
  onSeedDemo,
  isLoadingDemo,
  isMobileOpen,
  onCloseMobile,
  onOpenSystemLogs
}) => {
  const [isExpanded, setIsExpanded] = useState(true);

  // Dental Clinic ERP navigation items (Dentobees-inspired hierarchy, 100% clean, preserved)
  const dentalPages = [
    { id: 'dashboard', label: 'Dashboard', sublabel: 'Cockpit & Pulse', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'appointments', label: 'Appointments', sublabel: 'Chairs & Calendar', icon: <CalendarDays className="w-4 h-4" />, badge: '15 Today' },
    { id: 'patients', label: 'Patients', sublabel: 'EMR & Medical Alerts', icon: <Users className="w-4 h-4" />, badge: 'EMR' },
    { id: 'odontogram', label: 'FDI Odontogram', sublabel: 'Full-Arch 11-48 Chart', icon: <Layers className="w-4 h-4" /> },
    { id: 'prescriptions', label: 'Pharmacy (Rx)', sublabel: 'Prescriptions & Safety', icon: <Pill className="w-4 h-4" /> },
    { id: 'pos', label: 'Point of Sale (POS)', sublabel: 'Checkout & Dynamic Pay', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'invoices', label: 'Invoices', sublabel: 'Billing & Ledgers', icon: <FileText className="w-4 h-4" />, badge: '₹2,450' },
    { id: 'lab_tracker', label: 'Dental Lab', sublabel: 'Prosthetics & Shades', icon: <Truck className="w-4 h-4" />, badge: '3 Active' },
    { id: 'insurance', label: 'Insurance', sublabel: 'TPA Claims Ledger', icon: <ShieldCheck className="w-4 h-4" /> }
  ];

  // Salon & Spa OS navigation items (100% clean operations - no duplicate chat or tour)
  const salonPages = [
    { id: 'dashboard', label: 'Dashboard', sublabel: 'Cockpit & Daily Pulse', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'schedule', label: 'Schedule', sublabel: 'Stylists & Chairs Grid', icon: <CalendarDays className="w-4 h-4" />, badge: 'Active' },
    { id: 'clients', label: 'Clients', sublabel: 'CRM & Treatment History', icon: <Users className="w-4 h-4" /> },
    { id: 'services', label: 'Service Menu', sublabel: 'Treatments & Pricing', icon: <Scissors className="w-4 h-4" /> },
    { id: 'staff', label: 'Staff & Shifts', sublabel: 'Attendance & Commissions', icon: <UserCheck className="w-4 h-4" /> },
    { id: 'pos', label: 'Point of Sale (POS)', sublabel: 'Checkout & Dynamic Pay', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'invoices', label: 'Invoices', sublabel: 'GST Billing & Ledgers', icon: <FileText className="w-4 h-4" /> },
    { id: 'inventory', label: 'Inventory', sublabel: 'Products & Reorder Alerts', icon: <Package className="w-4 h-4" /> },
    { id: 'expenses', label: 'Expenses', sublabel: 'Supplies & Operating Costs', icon: <Receipt className="w-4 h-4" /> },
    { id: 'waitlist', label: 'Waitlist', sublabel: 'Queue & Slot Openings', icon: <Clock className="w-4 h-4" /> },
    { id: 'loyalty', label: 'Loyalty & Packages', sublabel: 'Points & Prepaid Credits', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'reviews', label: 'Reputation', sublabel: 'Google Interceptor Flow', icon: <Star className="w-4 h-4" /> },
    { id: 'forms', label: 'Digital Forms', sublabel: 'Consultations & Consent', icon: <ClipboardList className="w-4 h-4" /> }
  ];

  const isSalon = activeVertical === 'salon';
  const currentPages = isSalon ? salonPages : dentalPages;

  const handleDentalClick = (subTabId: string) => {
    onTabChange('dental');
    onDentalSubTabChange?.(subTabId);
  };

  const handleSalonClick = (subTabId: string) => {
    onTabChange('salon');
    onSalonSubTabChange?.(subTabId);
  };

  const handleToggleVertical = () => {
    const nextVertical = isSalon ? 'dental' : 'salon';
    onVerticalChange?.(nextVertical);
    onTabChange(nextVertical);
  };

  return (
    <>
      {/* Mobile Backdrop Modal */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="lg:hidden fixed inset-0 bg-black/50 backdrop-blur-xs z-40 animate-in fade-in duration-200"
        />
      )}

      {/* Desktop Sidebar (Flex push in flow, no jump) */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 my-3 ml-3 rounded-3xl transition-[width] duration-300 ease-in-out select-none border border-slate-200/80 dark:border-slate-800 ${
          isExpanded ? 'overflow-hidden w-[270px] shadow-bento-lg' : 'overflow-visible w-[72px] shadow-bento'
        } ${isDarkMode ? 'bg-[#0f172a] text-slate-100' : 'bg-white text-slate-900'} relative`}
      >
        {/* Top of Sidebar: Brand Squircle + Active Vertical Name */}
        <div className="h-16 px-3.5 flex items-center shrink-0 border-b border-slate-100 dark:border-slate-800/80">
          {!isExpanded ? (
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              className="w-10 h-10 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900 flex items-center justify-center shrink-0 border border-teal-200/80 dark:border-teal-800/80 transition shadow-2xs cursor-pointer group relative"
              title="Expand Sidebar"
            >
              <PanelLeftOpen className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-[56px] top-1/2 -translate-y-1/2 bg-[#111b21] dark:bg-slate-800 text-white py-2 px-3 rounded-2xl whitespace-nowrap shadow-2xl z-50 transition -translate-x-2 group-hover:translate-x-0 border border-white/10 text-xs font-bold">
                {isSalon ? 'Salon & Spa OS' : 'Dental Clinic ERP'}
              </div>
            </button>
          ) : (
            <div className="w-full flex items-center justify-between animate-in fade-in duration-200">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  {isSalon ? <Scissors className="w-5 h-5" /> : <Stethoscope className="w-5 h-5" />}
                </div>
                <div className="min-w-0">
                  <div className="font-black text-sm tracking-tight text-slate-950 dark:text-white leading-tight truncate">
                    {isSalon ? 'Salon & Spa OS' : 'Dental Clinic ERP'}
                  </div>
                  <div className="text-[10.5px] text-teal-600 dark:text-teal-400 font-semibold tracking-tight truncate flex items-center gap-1.5 mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{isSalon ? (tenant?.name || 'Aura Luxury Salon') : (tenant?.name || 'Max Dental Studio')}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                title="Collapse Sidebar"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Navigation Body */}
        <div className={`flex-1 p-2.5 space-y-4 scrollbar-none ${
          isExpanded ? 'overflow-y-auto overflow-x-hidden' : 'overflow-visible'
        }`}>
          <div className="space-y-1">
            {isExpanded && (
              <div className="px-2.5 pt-1 pb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                {isSalon ? 'Salon Operations' : 'Clinic Operations'}
              </div>
            )}

            {currentPages.map(page => {
              const isActive = isSalon
                ? activeTab === 'salon' && salonSubTab === page.id
                : activeTab === 'dental' && dentalSubTab === page.id;

              return (
                <button
                  key={page.id}
                  type="button"
                  onClick={() => (isSalon ? handleSalonClick(page.id) : handleDentalClick(page.id))}
                  className={`w-full flex items-center ${isExpanded ? 'p-1.5' : 'justify-center p-1.5'} rounded-xl transition cursor-pointer group relative text-left ${
                    isActive
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-2xs'
                      : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {/* Subtle Left Accent Indicator Line */}
                  {isActive && (
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-teal-600 dark:bg-teal-400 rounded-r-full" />
                  )}

                  {/* Icon */}
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition ${
                      isActive
                        ? 'text-teal-600 dark:text-teal-400'
                        : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200'
                    }`}
                  >
                    {page.icon}
                  </div>

                  {/* Tooltip in Collapsed State */}
                  {!isExpanded && (
                    <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-[56px] top-1/2 -translate-y-1/2 bg-[#111b21] dark:bg-slate-800 text-white py-1.5 px-3 rounded-xl whitespace-nowrap shadow-2xl z-50 transition -translate-x-2 group-hover:translate-x-0 flex flex-col items-start gap-0.5 border border-white/10 text-xs">
                      <span className="font-bold">{page.label}</span>
                      <span className="text-[10px] text-slate-300">{page.sublabel}</span>
                    </div>
                  )}

                  {/* Expanded Label */}
                  {isExpanded && (
                    <div className="ml-2 flex-1 min-w-0 flex items-center justify-between">
                      <div className="min-w-0">
                        <div className={`text-xs font-semibold truncate ${isActive ? 'text-slate-900 dark:text-white font-bold' : 'text-slate-700 dark:text-slate-300'}`}>
                          {page.label}
                        </div>
                        <div className="text-[10px] truncate text-slate-400">
                          {page.sublabel}
                        </div>
                      </div>

                      {page.badge && (
                        <span
                          className={`text-[9.5px] font-semibold px-1.5 py-0.2 rounded-md ${
                            isActive
                              ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/60 dark:border-slate-700/60'
                          }`}
                        >
                          {page.badge}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Section 2: Integrations & Connectors Hub */}
          <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800/80">
            {isExpanded && (
              <div className="px-2.5 pt-1 pb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Integrations
              </div>
            )}
            <button
              type="button"
              onClick={() => onTabChange('connectors')}
              className={`w-full flex items-center ${isExpanded ? 'p-1.5' : 'justify-center p-1.5'} rounded-xl transition cursor-pointer group relative text-left ${
                activeTab === 'connectors'
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-2xs'
                  : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {activeTab === 'connectors' && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-teal-600 dark:bg-teal-400 rounded-r-full" />
              )}
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition ${
                  activeTab === 'connectors'
                    ? 'text-teal-600 dark:text-teal-400'
                    : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200'
                }`}
              >
                <Plug className="w-4 h-4 text-emerald-500" />
              </div>
              {!isExpanded && (
                <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-[56px] top-1/2 -translate-y-1/2 bg-[#111b21] dark:bg-slate-800 text-white py-1.5 px-3 rounded-xl whitespace-nowrap shadow-2xl z-50 transition -translate-x-2 group-hover:translate-x-0 flex flex-col items-start gap-0.5 border border-white/10 text-xs">
                  <span className="font-bold">Connectors Hub</span>
                  <span className="text-[10px] text-slate-300">Payment & Calendar Sync</span>
                </div>
              )}
              {isExpanded && (
                <div className="ml-2 flex-1 min-w-0 flex items-center justify-between">
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-semibold truncate ${
                        activeTab === 'connectors'
                          ? 'text-slate-900 dark:text-white font-bold'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      Connectors Hub
                    </div>
                    <div className="text-[10px] truncate text-slate-400">
                      Payment, Ads & Sync
                    </div>
                  </div>
                  <span className="text-[9.5px] font-semibold px-1.5 py-0.2 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60">
                    Active
                  </span>
                </div>
              )}
            </button>
          </div>

          {/* Section 3: System Governance & Logs */}
          <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800/80">
            {isExpanded && (
              <div className="px-2.5 pt-1 pb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                System Governance
              </div>
            )}

            <button
              type="button"
              onClick={onOpenSystemLogs}
              className={`w-full flex items-center ${isExpanded ? 'p-1.5' : 'justify-center p-1.5'} rounded-xl transition cursor-pointer group relative text-left hover:bg-indigo-50/80 dark:hover:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300`}
            >
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-indigo-600 dark:text-indigo-400 group-hover:scale-105 transition">
                <Terminal className="w-4 h-4" />
              </div>

              {/* Tooltip in Collapsed State */}
              {!isExpanded && (
                <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-[56px] top-1/2 -translate-y-1/2 bg-[#111b21] dark:bg-slate-800 text-white py-1.5 px-3 rounded-xl whitespace-nowrap shadow-2xl z-50 transition -translate-x-2 group-hover:translate-x-0 flex flex-col items-start gap-0.5 border border-white/10 text-xs">
                  <span className="font-bold">System Audit Logs</span>
                  <span className="text-[10px] text-slate-300">Milestones & Resolutions</span>
                </div>
              )}

              {/* Expanded Label */}
              {isExpanded && (
                <div className="ml-2 flex-1 min-w-0 flex items-center justify-between">
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate text-indigo-950 dark:text-indigo-200">
                      Audit & System Logs
                    </div>
                    <div className="text-[10px] truncate text-indigo-600/80 dark:text-indigo-400">
                      Milestones & Diagnostics
                    </div>
                  </div>

                  <span className="text-[9.5px] font-semibold px-1.5 py-0.2 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60">
                    Live
                  </span>
                </div>
              )}
            </button>
          </div>
        </div>

        {/* Bottom Switcher & Theme Control */}
        <div className={`p-2.5 shrink-0 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5 ${
          isExpanded ? '' : 'overflow-visible'
        }`}>
          {/* Vertical Switcher Button (Dental <-> Salon) */}
          <button
            type="button"
            onClick={handleToggleVertical}
            className="w-full flex items-center p-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/15 text-amber-700 dark:text-amber-400 transition cursor-pointer group relative text-left"
            title={`Switch to ${isSalon ? 'Dental Clinic' : 'Salon & Spa OS'}`}
          >
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
              <Shuffle className="w-4 h-4" />
            </div>

            {!isExpanded && (
              <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-[56px] top-1/2 -translate-y-1/2 bg-[#111b21] dark:bg-slate-800 text-white py-2 px-3 rounded-2xl whitespace-nowrap shadow-2xl z-50 transition -translate-x-2 group-hover:translate-x-0 border border-white/10 text-xs font-bold">
                Switch to {isSalon ? 'Dental Clinic' : 'Salon & Spa OS'}
              </div>
            )}

            {isExpanded && (
              <div className="ml-2 flex-1 min-w-0">
                <div className="text-[11px] font-bold truncate">Switch Vertical</div>
                <div className="text-[9.5px] text-amber-600/80 dark:text-amber-400/80 truncate">
                  Current: {isSalon ? 'Salon OS' : 'Dental Clinic'}
                </div>
              </div>
            )}
          </button>

          {/* Theme Appearance Switcher */}
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="w-full flex items-center p-1.5 rounded-xl hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition cursor-pointer group relative text-left"
          >
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-amber-500 dark:text-cyan-400 flex items-center justify-center shrink-0 border border-slate-200/60 dark:border-slate-700/60 transition shadow-2xs">
              {isDarkMode ? <Moon className="w-4 h-4 text-cyan-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
            </div>

            {!isExpanded && (
              <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-[56px] top-1/2 -translate-y-1/2 bg-[#111b21] dark:bg-slate-800 text-white py-2 px-3 rounded-2xl whitespace-nowrap shadow-2xl z-50 transition -translate-x-2 group-hover:translate-x-0 border border-white/10 text-xs font-bold">
                {isDarkMode ? 'Light Mode' : 'Dark Mode'}
              </div>
            )}

            {isExpanded && (
              <div className="ml-2 flex-1 min-w-0 flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-white">Appearance</div>
                  <div className="text-[10px] text-slate-400">{isDarkMode ? 'Dark Mode' : 'Light Mode'}</div>
                </div>

                <div
                  className={`w-7 h-4 rounded-full p-0.5 transition-colors ${
                    isDarkMode ? 'bg-teal-600' : 'bg-slate-300 dark:bg-slate-700'
                  } flex items-center`}
                >
                  <div
                    className={`w-3 h-3 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                      isDarkMode ? 'translate-x-3' : 'translate-x-0'
                    }`}
                  />
                </div>
              </div>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Slide-in Drawer */}
      {isMobileOpen && (
        <aside className="lg:hidden fixed inset-y-0 left-0 w-[280px] max-w-[85vw] bg-white dark:bg-[#0f172a] text-[#111b21] dark:text-slate-100 flex flex-col shadow-2xl z-50 animate-in slide-in-from-left duration-250">
          <div className="h-16 px-4 flex items-center justify-between shrink-0 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-xs">
                {isSalon ? <Scissors className="w-4 h-4" /> : <Stethoscope className="w-4 h-4" />}
              </div>
              <div>
                <div className="font-extrabold text-sm text-slate-950 dark:text-white">
                  {isSalon ? 'Salon & Spa OS' : 'Dental Clinic ERP'}
                </div>
                <div className="text-[10px] text-teal-600 font-semibold">{tenant?.name || (isSalon ? 'Aura Salon' : 'Max Dental')}</div>
              </div>
            </div>

            <button
              onClick={onCloseMobile}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
            <div className="flex items-center justify-between px-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {isSalon ? 'Salon Operations' : 'Clinic Operations'}
              </span>
              <button
                type="button"
                onClick={handleToggleVertical}
                className="text-[10px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1 bg-amber-500/10 px-2 py-0.5 rounded-lg"
              >
                <Shuffle className="w-3 h-3" />
                <span>Switch to {isSalon ? 'Dental' : 'Salon'}</span>
              </button>
            </div>

            {currentPages.map(page => (
              <button
                key={page.id}
                type="button"
                onClick={() => {
                  if (isSalon) {
                    handleSalonClick(page.id);
                  } else {
                    handleDentalClick(page.id);
                  }
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl transition text-left relative ${
                  (isSalon && activeTab === 'salon' && salonSubTab === page.id) ||
                  (!isSalon && activeTab === 'dental' && dentalSubTab === page.id)
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-2xs'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-600 dark:text-slate-400'
                }`}
              >
                {((isSalon && activeTab === 'salon' && salonSubTab === page.id) ||
                  (!isSalon && activeTab === 'dental' && dentalSubTab === page.id)) && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-teal-600 dark:bg-teal-400 rounded-r-full" />
                )}
                <div className="flex items-center gap-2.5">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    (isSalon && activeTab === 'salon' && salonSubTab === page.id) ||
                    (!isSalon && activeTab === 'dental' && dentalSubTab === page.id)
                      ? 'text-teal-600 dark:text-teal-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}>
                    {page.icon}
                  </div>
                  <span className="text-xs">{page.label}</span>
                </div>
                {page.badge && (
                  <span className="text-[9.5px] px-1.5 py-0.5 rounded-md bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200/60">
                    {page.badge}
                  </span>
                )}
              </button>
            ))}

            {/* Mobile Drawer Connectors Button */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  onTabChange('connectors');
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl transition text-left relative ${
                  activeTab === 'connectors'
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-2xs'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-600 dark:text-slate-400'
                }`}
              >
                {activeTab === 'connectors' && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-teal-600 dark:bg-teal-400 rounded-r-full" />
                )}
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-emerald-600">
                    <Plug className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-semibold">Connectors Hub</span>
                </div>
                <span className="text-[9.5px] px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60">
                  Active
                </span>
              </button>
            </div>

            {/* Mobile Section: System Governance */}
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              System Governance
            </div>
            <button
              type="button"
              onClick={() => {
                onOpenSystemLogs?.();
                onCloseMobile();
              }}
              className="w-full flex items-center justify-between p-2.5 rounded-xl transition text-left hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-indigo-600 dark:text-indigo-400">
                  <Terminal className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold">Audit & System Logs</div>
                  <div className="text-[10px] text-indigo-500/80">Milestones & Diagnostics</div>
                </div>
              </div>
              <span className="text-[9.5px] px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60">
                Live
              </span>
            </button>
          </div>
        </aside>
      )}
    </>
  );
};

export default FloatingNavRail;
