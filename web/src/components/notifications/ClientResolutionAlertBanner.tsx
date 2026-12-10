'use client';

import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, AlertTriangle, ExternalLink, X, ChevronRight, CheckCircle2 } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';

export interface ClientAlertItem {
  _id: string;
  timestamp: string;
  level: string;
  category: string;
  action: string;
  summary: string;
  clientResolution?: {
    friendlyTitle: string;
    plainExplanation: string;
    operationalImpact: string;
    incidentReferenceCode: string;
    actionSteps: string[];
    actionCta?: {
      label: string;
      url?: string;
      actionType?: string;
      route?: string;
    };
  };
}

interface ClientResolutionAlertBannerProps {
  tenantId?: string | null;
  onNavigateToTab?: (tab: string) => void;
}

export const ClientResolutionAlertBanner: React.FC<ClientResolutionAlertBannerProps> = ({
  tenantId,
  onNavigateToTab
}) => {
  const { isSuperAdmin } = useBranch();
  const [alerts, setAlerts] = useState<ClientAlertItem[]>([]);
  const [isDismissed, setIsDismissed] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    if (!tenantId || !isSuperAdmin) {
      setAlerts([]);
      return;
    }

    let isMounted = true;
    const fetchAlerts = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await apiClient(`/api/admin/tenant-alerts/${tenantId}`);
        if (isMounted && res?.alerts && res.alerts.length > 0) {
          setAlerts(res.alerts);
        }
      } catch (err) {
        // Silently skip if user is not tenant admin or endpoint is pending
      }
    };

    const handleVisibility = () => {
      if (!document.hidden) void fetchAlerts();
    };

    fetchAlerts();
    const interval = setInterval(fetchAlerts, 60000); // 1-minute background check
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      isMounted = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [tenantId, isSuperAdmin]);

  const currentAlert = alerts[0];
  const resolution = currentAlert?.clientResolution;
  const shouldShow = !isDismissed && alerts.length > 0 && Boolean(resolution?.friendlyTitle);

  const handleCtaClick = () => {
    if (!resolution) return;
    const rawUrl = resolution.actionCta?.url;
    if (rawUrl && /^https?:\/\//i.test(rawUrl.trim())) {
      window.open(rawUrl.trim(), '_blank', 'noopener,noreferrer');
    } else if (resolution.actionCta?.route && onNavigateToTab) {
      onNavigateToTab(resolution.actionCta.route);
    }
  };

  return (
    <AnimatePresence initial={false}>
      {shouldShow && resolution && (
        <motion.div
          key={currentAlert._id}
          initial={{ height: 0, opacity: 0 }}
          animate={{
            height: 'auto',
            opacity: 1,
            transition: {
              height: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
              opacity: { duration: 0.18, delay: 0.03, ease: 'easeOut' },
            },
          }}
          exit={{
            height: 0,
            opacity: 0,
            transition: {
              height: { duration: 0.2, ease: [0.32, 0.72, 0, 1] },
              opacity: { duration: 0.14, ease: 'easeIn' },
            },
          }}
          className="w-full overflow-hidden shrink-0"
        >
          <div className="w-full bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200/80 dark:border-amber-800/80 px-3 sm:px-4 lg:pr-3 lg:pl-0 py-2.5 select-none font-sans">
            <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              {/* Left: Icon + Title + Plain Explanation */}
              <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                <div className="p-1 rounded-lg bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5 sm:mt-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div className="text-xs text-amber-900 dark:text-amber-200 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold">{resolution.friendlyTitle}</span>
                    <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-amber-200/70 dark:bg-amber-900/80 text-amber-800 dark:text-amber-300 font-bold">
                      {resolution.incidentReferenceCode}
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-800/90 dark:text-amber-300/80 truncate max-w-xl mt-0.5">
                    {resolution.plainExplanation}
                  </p>
                </div>
              </div>

              {/* Right: Action CTA & Close Button */}
              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                {resolution.actionCta && (
                  <button
                    type="button"
                    onClick={handleCtaClick}
                    className="px-3 py-1 rounded-lg bg-amber-900 hover:bg-amber-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-amber-950 text-xs font-bold transition flex items-center gap-1 shadow-2xs cursor-pointer"
                  >
                    <span>{resolution.actionCta.label}</span>
                    {resolution.actionCta.url ? <ExternalLink className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsDismissed(true)}
                  className="p-1 rounded-md text-amber-600 hover:text-amber-900 dark:text-amber-400 dark:hover:text-amber-100 transition cursor-pointer"
                  title="Dismiss Notice"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

