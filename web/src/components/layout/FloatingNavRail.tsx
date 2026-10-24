'use client';

import React from 'react';
import { TabType, Tenant } from '@/types';
import {
  MessageSquare,
  Workflow,
  Users,
  FileText,
  Calendar,
  Megaphone,
  Plug,
  Play,
  Sun,
  Moon,
  Sliders,
  Sparkles
} from 'lucide-react';

interface FloatingNavRailProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenWorkspace: () => void;
  tenant: Tenant | null;
}

export const FloatingNavRail: React.FC<FloatingNavRailProps> = ({
  activeTab,
  onTabChange,
  isDarkMode,
  onToggleDarkMode,
  onOpenWorkspace,
  tenant
}) => {
  const navItems: { id: TabType; label: string; icon: React.ReactNode; badge?: string }[] = [
    { id: 'chats', label: 'Live Chats', icon: <MessageSquare className="w-4 h-4" />, badge: '3' },
    { id: 'automation', label: 'Bot Studio', icon: <Workflow className="w-4 h-4" /> },
    { id: 'segments', label: 'Audiences', icon: <Users className="w-4 h-4" /> },
    { id: 'templates', label: 'Templates', icon: <FileText className="w-4 h-4" /> },
    { id: 'calendar', label: 'Calendar', icon: <Calendar className="w-4 h-4" /> },
    { id: 'broadcast', label: 'Broadcast', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'connectors', label: 'Connectors', icon: <Plug className="w-4 h-4" /> },
    { id: 'simulator', label: 'Simulator', icon: <Play className="w-4 h-4" /> },
  ];

  return (
    <aside className="hidden lg:flex flex-col items-center justify-between w-[70px] shrink-0 my-3 ml-3 rounded-3xl bg-white/90 backdrop-blur-xl border border-slate-200/70 shadow-sm z-30 py-4 select-none transition-all duration-300">
      {/* Top Brand Logo */}
      <div className="flex flex-col items-center gap-3">
        <button
          onClick={onOpenWorkspace}
          title="Tharo Workspace Hub"
          className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#008069] to-[#005c4b] shadow-md shadow-[#008069]/25 flex items-center justify-center text-white hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer group"
        >
          <Sparkles className="w-5 h-5 text-emerald-200 group-hover:rotate-12 transition-transform duration-300" />
        </button>

        <div className="w-7 h-[1px] bg-slate-200/80 my-1" />
      </div>

      {/* Center Nav Pill Column */}
      <nav className="flex flex-col items-center gap-2 my-auto">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-250 relative group cursor-pointer ${
                isActive
                  ? 'bg-[#111b21] text-white shadow-md shadow-slate-900/20 scale-105'
                  : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100/80'
              }`}
            >
              {item.icon}

              {/* Unread badge dot */}
              {item.badge && !isActive && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#008069] ring-2 ring-white" />
              )}

              {/* Floating Tooltip matching Reference Image style */}
              <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-14 bg-[#111b21] text-white text-[11px] font-semibold py-1 px-2.5 rounded-lg whitespace-nowrap shadow-xl z-50 transition-all duration-150 -translate-x-1 group-hover:translate-x-0 flex items-center gap-1.5">
                <span>{item.label}</span>
                {item.badge && (
                  <span className="bg-[#008069] text-white text-[9px] px-1.5 py-0.2 rounded-full font-bold">
                    {item.badge}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </nav>

      {/* Bottom Controls: Theme Toggle Capsule + Workspace Settings */}
      <div className="flex flex-col items-center gap-3 pt-2">
        <div className="w-7 h-[1px] bg-slate-200/80 mb-1" />

        {/* Day / Night Capsule Switcher matching Image 1 & 2 */}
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

        {/* Settings / Workspace Drawer Button */}
        <button
          onClick={onOpenWorkspace}
          title="Workspace & Line Settings"
          className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 transition-all duration-200 flex items-center justify-center cursor-pointer group relative"
        >
          <Sliders className="w-4 h-4" />
          <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute left-14 bg-[#111b21] text-white text-[11px] font-semibold py-1 px-2.5 rounded-lg whitespace-nowrap shadow-xl z-50 transition-all duration-150 -translate-x-1 group-hover:translate-x-0">
            Workspace Hub
          </div>
        </button>
      </div>
    </aside>
  );
};
