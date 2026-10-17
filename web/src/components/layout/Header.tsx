'use client';

import React from 'react';
import { TabType, Tenant } from '@/types';
import { MessageSquare, Users, FileText, Play, Calendar, Megaphone, RotateCw, CheckCircle2 } from 'lucide-react';

interface HeaderProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  tenant: Tenant | null;
  onSeedDemo: () => Promise<void>;
  isLoadingDemo: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  tenant,
  onSeedDemo,
  isLoadingDemo,
}) => {
  return (
    <header className="h-[54px] bg-[#008069] text-white flex items-center justify-between px-4 select-none shrink-0 shadow-sm">
      {/* Brand & Connection State */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 font-bold text-[16px] tracking-tight">
          <MessageSquare className="w-5 h-5 fill-white text-[#008069]" />
          <span>Tharo WhatsApp</span>
        </div>
        <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-medium">
          <span className="w-2 h-2 rounded-full bg-[#25d366] animate-pulse"></span>
          <span>Online</span>
        </div>
      </div>

      {/* Apple-style Segmented Control Pills */}
      <nav className="flex items-center bg-black/15 p-1 rounded-lg gap-0.5 border border-white/10">
        <button
          onClick={() => onTabChange('chats')}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[13px] font-medium transition-all ${
            activeTab === 'chats'
              ? 'bg-white text-[#008069] shadow-sm font-semibold'
              : 'text-white/85 hover:text-white hover:bg-white/10'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Chats</span>
        </button>

        <button
          onClick={() => onTabChange('segments')}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[13px] font-medium transition-all ${
            activeTab === 'segments'
              ? 'bg-white text-[#008069] shadow-sm font-semibold'
              : 'text-white/85 hover:text-white hover:bg-white/10'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Segments</span>
        </button>

        <button
          onClick={() => onTabChange('templates')}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[13px] font-medium transition-all ${
            activeTab === 'templates'
              ? 'bg-white text-[#008069] shadow-sm font-semibold'
              : 'text-white/85 hover:text-white hover:bg-white/10'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Templates</span>
        </button>

        <button
          onClick={() => onTabChange('simulator')}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[13px] font-medium transition-all ${
            activeTab === 'simulator'
              ? 'bg-white text-[#008069] shadow-sm font-semibold'
              : 'text-white/85 hover:text-white hover:bg-white/10'
          }`}
        >
          <Play className="w-3.5 h-3.5" />
          <span>Simulator</span>
        </button>

        <button
          onClick={() => onTabChange('calendar')}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[13px] font-medium transition-all ${
            activeTab === 'calendar'
              ? 'bg-white text-[#008069] shadow-sm font-semibold'
              : 'text-white/85 hover:text-white hover:bg-white/10'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Calendar</span>
        </button>

        <button
          onClick={() => onTabChange('broadcast')}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-[13px] font-medium transition-all ${
            activeTab === 'broadcast'
              ? 'bg-white text-[#008069] shadow-sm font-semibold'
              : 'text-white/85 hover:text-white hover:bg-white/10'
          }`}
        >
          <Megaphone className="w-3.5 h-3.5" />
          <span>Broadcast</span>
        </button>
      </nav>

      {/* Account Info, Wallet, & Seed Action */}
      <div className="flex items-center gap-2.5">
        <div className="text-[12px] bg-white/10 px-2.5 py-1 rounded-md border border-white/10">
          <span className="opacity-80">Line: </span>
          <span className="font-semibold">{tenant?.name || 'Tharo Flagship Clinic'}</span>
        </div>

        <div className="text-[12px] bg-white/15 px-2.5 py-1 rounded-md font-medium border border-white/15">
          <span className="opacity-80 text-[11px]">Wallet: </span>
          <span className="font-semibold text-white">
            INR {(tenant?.walletBalance ?? 1450.5).toFixed(2)}
          </span>
        </div>

        <button
          onClick={onSeedDemo}
          disabled={isLoadingDemo}
          className="flex items-center gap-1.5 bg-white text-[#008069] hover:bg-white/95 px-3 py-1 rounded-md text-[12px] font-semibold transition-all shadow-sm disabled:opacity-50"
        >
          <RotateCw className={`w-3.5 h-3.5 ${isLoadingDemo ? 'animate-spin' : ''}`} />
          <span>{isLoadingDemo ? 'Loading...' : 'Load Demo Data'}</span>
        </button>
      </div>
    </header>
  );
};
