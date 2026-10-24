'use client';

import React from 'react';
import { Tenant } from '@/types';
import {
  Phone,
  Cpu,
  Activity,
  Wallet,
  Play,
  Sun,
  Moon,
  Sliders,
  Sparkles,
  ShieldCheck
} from 'lucide-react';

interface FloatingNavRailProps {
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenWorkspace: (section?: string) => void;
  isWorkspaceOpen: boolean;
  tenant: Tenant | null;
}

export const FloatingNavRail: React.FC<FloatingNavRailProps> = ({
  isDarkMode,
  onToggleDarkMode,
  onOpenWorkspace,
  isWorkspaceOpen,
  tenant
}) => {
  // Dedicated Workspace Hub actions (Zero duplication with top navigation bar)
  const hubItems = [
    {
      id: 'lines',
      label: 'WhatsApp Lines',
      sublabel: tenant?.name || 'Primary Clinic Line',
      icon: <Phone className="w-4 h-4" />,
      badge: 'Live'
    },
    {
      id: 'adapters',
      label: 'Domain Adapters',
      sublabel: 'Dental & EHR Active',
      icon: <Cpu className="w-4 h-4" />,
      badge: undefined
    },
    {
      id: 'meta',
      label: 'Meta Cloud API',
      sublabel: 'Graph v21.0 Connected',
      icon: <ShieldCheck className="w-4 h-4" />,
      hasDot: true
    },
    {
      id: 'wallet',
      label: 'Credits & Billing',
      sublabel: `INR ${(tenant?.walletBalance ?? 0).toFixed(2)}`,
      icon: <Wallet className="w-4 h-4" />,
      badge: undefined
    },
    {
      id: 'simulator',
      label: 'Simulator Sandbox',
      sublabel: 'Live Webhook Testing',
      icon: <Play className="w-4 h-4" />,
      badge: undefined
    },
  ];

  return (
    <aside className="hidden lg:flex flex-col items-center justify-between w-[68px] shrink-0 my-3 ml-3 rounded-3xl bg-white/90 backdrop-blur-xl border border-slate-200/80 shadow-xs z-30 py-4 select-none transition-all duration-300">
      {/* Top Brand Logo - Toggles Workspace Hub */}
      <div className="flex flex-col items-center gap-3">
        <button
          onClick={() => onOpenWorkspace('lines')}
          title="Tharo Workspace Hub"
          className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#008069] to-[#005c4b] shadow-md shadow-[#008069]/25 flex items-center justify-center text-white hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer group"
        >
          <Sparkles className="w-5 h-5 text-emerald-200 group-hover:rotate-12 transition-transform duration-300" />
        </button>

        <div className="w-7 h-[1px] bg-slate-200/80 my-0.5" />
      </div>

      {/* Center: Workspace Hub Items */}
      <div className="flex flex-col items-center gap-2.5 my-auto">
        {hubItems.map((item) => {
          return (
            <button
              key={item.id}
              onClick={() => onOpenWorkspace(item.id)}
              className="w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-200 relative group cursor-pointer text-slate-500 hover:text-[#008069] hover:bg-[#008069]/10"
            >
              {item.icon}

              {/* Status indicator dot */}
              {item.hasDot && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white" />
              )}

              {/* Tooltip on hover */}
              <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-14 bg-[#111b21] text-white text-[11px] font-semibold py-1 px-2.5 rounded-lg whitespace-nowrap shadow-xl z-50 transition-all duration-150 -translate-x-1 group-hover:translate-x-0 flex flex-col items-start gap-0.5">
                <span>{item.label}</span>
                <span className="text-[9.5px] text-slate-400 font-normal">{item.sublabel}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Bottom Controls: Theme Toggle Capsule + Workspace Settings */}
      <div className="flex flex-col items-center gap-3 pt-2">
        <div className="w-7 h-[1px] bg-slate-200/80 mb-0.5" />

        {/* Day / Night Capsule Switcher */}
        <button
          onClick={onToggleDarkMode}
          title={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="w-8 h-15 rounded-full bg-slate-100/90 hover:bg-slate-200/80 border border-slate-200/80 p-1 flex flex-col items-center justify-between transition-all duration-300 relative cursor-pointer group shadow-2xs"
        >
          <div
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-all duration-300 ${
              !isDarkMode
                ? 'bg-white shadow-sm text-amber-500 font-bold scale-105'
                : 'text-slate-400 opacity-60'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
          </div>
          <div
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-all duration-300 ${
              isDarkMode
                ? 'bg-[#111b21] shadow-sm text-cyan-300 font-bold scale-105'
                : 'text-slate-400 opacity-60'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
          </div>
        </button>

        {/* Workspace Hub Full Settings Button */}
        <button
          onClick={() => onOpenWorkspace('settings')}
          title="Workspace Settings"
          className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 transition-all duration-200 flex items-center justify-center cursor-pointer group relative"
        >
          <Sliders className="w-4 h-4" />
          <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-14 bg-[#111b21] text-white text-[11px] font-semibold py-1 px-2.5 rounded-lg whitespace-nowrap shadow-xl z-50 transition-all duration-150 -translate-x-1 group-hover:translate-x-0">
            Workspace Hub Settings
          </div>
        </button>
      </div>
    </aside>
  );
};
