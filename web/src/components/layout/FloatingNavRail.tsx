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
  Terminal,
  Plug
} from 'lucide-react';

interface FloatingNavRailProps {
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  tenant: Tenant | null;
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  dentalSubTab?: string;
  onDentalSubTabChange?: (subTab: string) => void;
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
  dentalSubTab = 'dashboard',
  onDentalSubTabChange,
  onSeedDemo,
  isLoadingDemo,
  isMobileOpen,
  onCloseMobile,
  onOpenSystemLogs
}) => {
  const [isExpanded, setIsExpanded] = useState(true);

  // Dental Clinic ERP navigation items (Dentobees-inspired hierarchy, 100% clean, no emojis)
  const dentalPages = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      sublabel: 'Cockpit & Daily Pulse',
      icon: <LayoutDashboard className="w-4 h-4" />
    },
    {
      id: 'appointments',
      label: 'Appointments',
      sublabel: 'Chairs & Calendar Grid',
      icon: <CalendarDays className="w-4 h-4" />,
      badge: '15 Today'
    },
    {
      id: 'patients',
      label: 'Patients',
      sublabel: 'EMR & Medical Alerts',
      icon: <Users className="w-4 h-4" />,
      badge: 'EMR'
    },
    {
      id: 'odontogram',
      label: 'FDI Odontogram',
      sublabel: 'Full-Arch 11-48 Chart',
      icon: <Layers className="w-4 h-4" />
    },
    {
      id: 'prescriptions',
      label: 'Pharmacy (Rx)',
      sublabel: 'Prescriptions & Safety',
      icon: <Pill className="w-4 h-4" />
    },
    {
      id: 'pos',
      label: 'Point of Sale (POS)',
      sublabel: 'Checkout & Dynamic Pay',
      icon: <CreditCard className="w-4 h-4" />
    },
    {
      id: 'invoices',
      label: 'Invoices',
      sublabel: 'Billing & Ledgers',
      icon: <FileText className="w-4 h-4" />,
      badge: '₹2,450'
    },
    {
      id: 'lab_tracker',
      label: 'Dental Lab',
      sublabel: 'Prosthetics & Shades',
      icon: <Truck className="w-4 h-4" />,
      badge: '3 Active'
    },
    {
      id: 'insurance',
      label: 'Insurance',
      sublabel: 'TPA Claims Ledger',
      icon: <ShieldCheck className="w-4 h-4" />
    }
  ];

  const handleDentalClick = (subTabId: string) => {
    onTabChange('dental');
    onDentalSubTabChange?.(subTabId);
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
        {/* Top of Sidebar: Brand Squircle + Dental Clinic ERP Header */}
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
                Dental Clinic ERP
              </div>
            </button>
          ) : (
            <div className="w-full flex items-center justify-between animate-in fade-in duration-200">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Stethoscope className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-black text-sm tracking-tight text-slate-950 dark:text-white leading-tight truncate">
                    Dental Clinic ERP
                  </div>
                  <div className="text-[10.5px] text-teal-600 dark:text-teal-400 font-semibold tracking-tight truncate flex items-center gap-1.5 mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{tenant?.name || 'Max Dental Studio'}</span>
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
          {/* Section 1: Dental Clinic Operations */}
          <div className="space-y-1">
            {isExpanded && (
              <div className="px-2.5 pt-1 pb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Clinic Operations
              </div>
            )}

            {dentalPages.map(page => {
              const isActive = activeTab === 'dental' && dentalSubTab === page.id;
              return (
                <button
                  key={page.id}
                  type="button"
                  onClick={() => handleDentalClick(page.id)}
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

        {/* Bottom Theme Appearance Switcher */}
        <div className={`p-2.5 shrink-0 border-t border-slate-100 dark:border-slate-800/80 ${
          isExpanded ? '' : 'overflow-visible'
        }`}>
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="w-full flex items-center p-1.5 rounded-xl hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition cursor-pointer group relative text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-amber-500 dark:text-cyan-400 flex items-center justify-center shrink-0 border border-slate-200/60 dark:border-slate-700/60 transition shadow-2xs">
              {isDarkMode ? <Moon className="w-4 h-4 text-cyan-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
            </div>

            {!isExpanded && (
              <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-[56px] top-1/2 -translate-y-1/2 bg-[#111b21] dark:bg-slate-800 text-white py-2 px-3 rounded-2xl whitespace-nowrap shadow-2xl z-50 transition -translate-x-2 group-hover:translate-x-0 border border-white/10 text-xs font-bold">
                {isDarkMode ? 'Light Mode' : 'Dark Mode'}
              </div>
            )}

            {isExpanded && (
              <div className="ml-2.5 flex-1 min-w-0 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">Appearance</div>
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
                <Stethoscope className="w-4 h-4" />
              </div>
              <div>
                <div className="font-extrabold text-sm text-slate-950 dark:text-white">Dental Clinic ERP</div>
                <div className="text-[10px] text-teal-600 font-semibold">{tenant?.name || 'Max Dental Studio'}</div>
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
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2">Clinic Operations</div>
            {dentalPages.map(page => (
              <button
                key={page.id}
                type="button"
                onClick={() => {
                  handleDentalClick(page.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl transition text-left relative ${
                  activeTab === 'dental' && dentalSubTab === page.id
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-2xs'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-600 dark:text-slate-400'
                }`}
              >
                {activeTab === 'dental' && dentalSubTab === page.id && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-teal-600 dark:bg-teal-400 rounded-r-full" />
                )}
                <div className="flex items-center gap-2.5">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    activeTab === 'dental' && dentalSubTab === page.id
                      ? 'text-teal-600 dark:text-teal-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}>
                    {page.icon}
                  </div>
                  <span className="text-xs">{page.label}</span>
                </div>
                {page.badge && (
                  <span className={`text-[9.5px] px-1.5 py-0.5 rounded-md ${
                    activeTab === 'dental' && dentalSubTab === page.id
                      ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200/60'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  }`}>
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
