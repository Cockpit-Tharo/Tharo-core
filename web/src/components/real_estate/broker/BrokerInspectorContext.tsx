'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import { X } from 'lucide-react';
import styles from './BrokerOS.module.css';

export type BrokerInspectorPanelType =
  | 'parser'
  | 'brochure'
  | 'split_lock'
  | 'expense'
  | 'tally'
  | null;

export interface BrokerInspectorState {
  activePanel: BrokerInspectorPanelType;
  contextData?: any;
}

interface BrokerInspectorContextType {
  activePanel: BrokerInspectorPanelType;
  contextData?: any;
  openInspector: (panel: NonNullable<BrokerInspectorPanelType>, contextData?: any) => void;
  closeInspector: () => void;
}

const BrokerInspectorContext = createContext<BrokerInspectorContextType>({
  activePanel: null,
  contextData: undefined,
  openInspector: () => {},
  closeInspector: () => {}
});

export const useBrokerInspector = () => useContext(BrokerInspectorContext);

export const INSPECTOR_SPRING = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 38,
  mass: 0.85
};

export const TAB_SPRING = {
  type: 'spring' as const,
  stiffness: 500,
  damping: 36
};

interface BrokerInspectorProviderProps {
  children: React.ReactNode;
}

export const BrokerInspectorProvider: React.FC<BrokerInspectorProviderProps> = ({ children }) => {
  const [inspectorState, setInspectorState] = useState<BrokerInspectorState>({
    activePanel: null,
    contextData: undefined
  });

  const openInspector = (panel: NonNullable<BrokerInspectorPanelType>, contextData?: any) => {
    setInspectorState({ activePanel: panel, contextData });
  };

  const closeInspector = () => {
    setInspectorState({ activePanel: null, contextData: undefined });
  };

  return (
    <BrokerInspectorContext.Provider
      value={{
        activePanel: inspectorState.activePanel,
        contextData: inspectorState.contextData,
        openInspector,
        closeInspector
      }}
    >
      {children}
    </BrokerInspectorContext.Provider>
  );
};

interface BrokerInspectorShellProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  onClose: () => void;
}

export const BrokerInspectorShell: React.FC<BrokerInspectorShellProps> = ({
  title,
  subtitle,
  icon,
  children,
  onClose
}) => {
  return (
    <div className="flex flex-col h-full overflow-hidden select-none">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-4 pb-3.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && <div className="shrink-0">{icon}</div>}
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[12px] text-slate-500 dark:text-zinc-400 truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className={`w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 transition-colors ${styles.hitTarget}`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-6 space-y-4">
        {children}
      </div>
    </div>
  );
};
