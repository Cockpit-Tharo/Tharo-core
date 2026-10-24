'use client';

import React from 'react';
import { TabType } from '@/types';
import { Sparkles, Zap } from 'lucide-react';

interface FloatingBottomSwitchProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
}

export const FloatingBottomSwitch: React.FC<FloatingBottomSwitchProps> = ({
  activeTab,
  onTabChange,
}) => {
  const isSimulationMode = activeTab === 'simulator';

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 select-none animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="bg-[#111b21]/95 text-white backdrop-blur-md p-1.5 rounded-full border border-white/15 shadow-2xl flex items-center gap-1">
        {/* Mode 1: Production WhatsApp Core */}
        <button
          onClick={() => {
            if (activeTab === 'simulator') onTabChange('automation');
          }}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-300 cursor-pointer ${
            !isSimulationMode
              ? 'bg-[#008069] text-white shadow-md shadow-[#008069]/30 scale-102'
              : 'text-slate-300 hover:text-white hover:bg-white/10'
          }`}
        >
          <div className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
          <span className="flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-emerald-300" />
            <span>Tharo Core</span>
          </span>
        </button>

        {/* Mode 2: Interactive Studio Simulator (matching Fluenta / Ember toggle) */}
        <button
          onClick={() => onTabChange('simulator')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-300 cursor-pointer ${
            isSimulationMode
              ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/30 scale-102'
              : 'text-slate-300 hover:text-white hover:bg-white/10'
          }`}
        >
          <div className={`w-2 h-2 rounded-full ${isSimulationMode ? 'bg-amber-950' : 'bg-amber-400'}`} />
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Simulator</span>
          </span>
        </button>
      </div>
    </div>
  );
};
