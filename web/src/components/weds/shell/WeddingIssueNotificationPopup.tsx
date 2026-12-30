'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';
import styles from '@/components/notifications/NotificationDrawer.module.css';

export interface WeddingIssueAlertCardItem {
  id: string;
  issueId?: string;
  weddingId?: string;
  familyName?: string;
  title: string;
  body: string;
  priority: 'normal' | 'high' | 'urgent';
  createdAt: number;
}

interface WeddingIssueNotificationPopupProps {
  alerts: WeddingIssueAlertCardItem[];
  isDarkMode?: boolean;
  onDismiss: (id: string) => void;
  onOpenIssue: (alert: WeddingIssueAlertCardItem) => void;
}

const AUTO_DISMISS_MS = 7000;

interface IssueToastCardProps {
  alert: WeddingIssueAlertCardItem;
  isDarkMode: boolean;
  onDismiss: (id: string) => void;
  onOpenIssue: (alert: WeddingIssueAlertCardItem) => void;
}

const IssueToastCard: React.FC<IssueToastCardProps> = ({
  alert,
  isDarkMode,
  onDismiss,
  onOpenIssue,
}) => {
  const [isPaused, setIsPaused] = useState(false);
  const timerRef = useRef<number | null>(null);
  const remainingRef = useRef<number>(AUTO_DISMISS_MS);
  const startedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isPaused) return;
    startedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      onDismiss(alert.id);
    }, Math.max(400, remainingRef.current));

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current));
    };
  }, [alert.id, isPaused, onDismiss]);

  const isUrgent = alert.priority === 'urgent';
  const summaryLine =
    alert.familyName && !alert.body.toLowerCase().startsWith(alert.familyName.toLowerCase())
      ? `${alert.familyName} · ${alert.body}`
      : alert.body;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.96 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      className={`pointer-events-auto relative rounded-[20px] p-3 cursor-pointer select-none transition-colors duration-150 ${
        isDarkMode ? styles.cardGlassDarkUnread : styles.cardGlassLightUnread
      } ${isUrgent ? styles.cardUrgentRing : ''}`}
      role="status"
      aria-live={isUrgent ? 'assertive' : 'polite'}
      onClick={() => onOpenIssue(alert)}
    >
      <div className="flex items-start gap-2.5">
        <div
          className={`w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0 ${
            isUrgent
              ? 'bg-rose-600 text-white shadow-[0_2px_8px_rgba(225,29,72,0.34)]'
              : 'bg-amber-600 text-white shadow-[0_2px_8px_rgba(217,119,6,0.3)]'
          }`}
        >
          <AlertTriangle className="w-[18px] h-[18px]" />
        </div>

        <div className="min-w-0 flex-1 pr-5">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[12.5px] font-semibold leading-tight truncate ${
                isDarkMode ? 'text-white' : 'text-slate-900'
              }`}
            >
              {alert.title}
            </span>
            <span
              className={`text-[10.5px] font-medium shrink-0 tabular-nums ${
                isDarkMode ? 'text-white/55' : 'text-slate-500'
              }`}
            >
              Now
            </span>
          </div>
          <p
            className={`mt-0.5 text-[12px] leading-snug line-clamp-2 break-words ${
              isDarkMode ? 'text-white/80' : 'text-slate-700'
            }`}
          >
            {summaryLine}
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss(alert.id);
          }}
          aria-label="Dismiss issue notification"
          className={`tahoe-touch-target absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            isDarkMode
              ? 'text-white/60 hover:text-white hover:bg-white/12'
              : 'text-slate-400 hover:text-slate-700 hover:bg-slate-900/6'
          }`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </motion.div>
  );
};

/**
 * Floating top-right Issue Notification card stack anchored strictly inside `#tharo-bento-viewport`
 * so it sits naturally below the top Issues icon and left of any docked right companion drawer
 * without ever polluting Notification Center (`All | Chats | System`) or its unread badge.
 */
export const WeddingIssueNotificationPopup: React.FC<WeddingIssueNotificationPopupProps> = ({
  alerts,
  isDarkMode = false,
  onDismiss,
  onOpenIssue,
}) => {
  if (alerts.length === 0) return null;

  return (
    <MotionConfig reducedMotion="user">
      <div
        aria-label="Incoming guest issue notifications"
        data-testid="wedding-issue-popups"
        className="pointer-events-none absolute top-3 right-3 z-[85] w-[min(340px,calc(100%-1.5rem))] flex flex-col gap-2"
      >
        <AnimatePresence initial={false}>
          {alerts.slice(0, 3).map((alert) => (
            <IssueToastCard
              key={alert.id}
              alert={alert}
              isDarkMode={isDarkMode}
              onDismiss={onDismiss}
              onOpenIssue={onOpenIssue}
            />
          ))}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
