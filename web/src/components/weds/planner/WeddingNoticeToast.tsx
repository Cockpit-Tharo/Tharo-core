'use client';

import React, { useCallback, useMemo, useRef } from 'react';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';

export type WeddingNoticeInput =
  | string
  | {
      id?: string;
      message?: string;
      text?: string;
      tone?: 'info' | 'success' | 'error';
      kind?: 'ok' | 'err';
    }
  | null
  | undefined;

interface WeddingNoticeToastProps {
  notice: WeddingNoticeInput;
  onDismiss: () => void;
}

const ERROR_MESSAGE_PATTERN =
  /^(unable|failed|could not|error|invalid|please |enter |select |must |no valid|cannot |blocked|missing|not found|denied|allow pop-ups|at least |unknown )/i;

const ERROR_KEYWORD_PATTERN =
  /\b(failed|unable|could not|error|invalid|expired|denied|cannot)\b/i;

function inferWeddingNoticeTone(message: string): 'info' | 'success' | 'error' {
  const trimmed = message.trim();
  if (ERROR_MESSAGE_PATTERN.test(trimmed) || ERROR_KEYWORD_PATTERN.test(trimmed)) {
    return 'error';
  }
  return 'success';
}

/**
 * Floating top-right Apple Liquid Glass feedback toast for Event Planner OS.
 * Replaces inline notice bars below toolbars/headers so tables and workspaces
 * never shift when actions succeed, toggle, copy, or report errors.
 */
export const WeddingNoticeToast: React.FC<WeddingNoticeToastProps> = ({ notice, onDismiss }) => {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const handleDismiss = useCallback(() => {
    onDismissRef.current();
  }, []);

  const normalized = useMemo<{
    id?: string;
    message: string;
    tone: 'info' | 'success' | 'error';
  } | null>(() => {
    if (!notice) return null;
    if (typeof notice === 'string') {
      const trimmed = notice.trim();
      if (!trimmed) return null;
      return {
        message: trimmed,
        tone: inferWeddingNoticeTone(trimmed),
      };
    }
    const text = String(notice.message ?? notice.text ?? '').trim();
    if (!text) return null;
    const tone: 'info' | 'success' | 'error' =
      notice.tone ??
      (notice.kind === 'err' ? 'error' : notice.kind === 'ok' ? 'success' : inferWeddingNoticeTone(text));
    return {
      id: notice.id,
      message: text,
      tone,
    };
  }, [notice]);

  return <SalonNoticeToast notice={normalized} onDismiss={handleDismiss} />;
};
