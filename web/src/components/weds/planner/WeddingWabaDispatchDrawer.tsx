'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Loader2,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { pluralize, WEDDING_SLATE_TEXTAREA_CLASS } from './WeddingFormControls';
import { getWeddingStatusClass } from './WeddingStatusTheme';

export interface WeddingWabaDispatchTarget {
  householdId: string;
  householdName: string;
  phoneE164: string;
  is24hFree: boolean;
  waMeLink: string;
  messageText: string;
}

export interface WeddingWabaDispatchPreview {
  wabaConnected: boolean;
  isDemo: boolean;
  senderLabel: string;
  senderPhoneDisplay?: string | null;
  senderMode?: string | null;
  campaignId?: string | null;
  totalRecipients: number;
  householdCount: number;
  free24hCount: number;
  utilityTemplateCount: number;
  skippedOptOutCount: number;
  queuedCount: number;
  dedupedCount: number;
  dispatched: boolean;
  messagePreview: string;
  samplePreviews: Array<{ householdName: string; text: string }>;
  targets: WeddingWabaDispatchTarget[];
}

export interface WeddingWabaDispatchDrawerProps {
  weddingId: string;
  mode: 'travel_reminder' | 'driver_card';
  direction: 'arrival' | 'departure';
  batch?: any;
  householdIds: string[];
  isReadOnly?: boolean;
  onClose: () => void;
  onDispatched: (noticeText: string, tone?: 'success' | 'info' | 'error') => Promise<void> | void;
}

export const WeddingWabaDispatchDrawer: React.FC<WeddingWabaDispatchDrawerProps> = ({
  weddingId,
  mode,
  direction,
  batch,
  householdIds,
  isReadOnly = false,
  onClose,
  onDispatched,
}) => {
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<WeddingWabaDispatchPreview | null>(null);
  const [customMessage, setCustomMessage] = useState('');
  const householdKey = householdIds.join(',');
  const batchId = batch?._id ? String(batch._id) : '';

  const loadPreview = useCallback(async () => {
    if (!weddingId) return;
    if (mode === 'driver_card' && !batchId) {
      setError('Select a vehicle first to preview its driver dispatch card.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res: WeddingWabaDispatchPreview =
        mode === 'driver_card'
          ? await weddingApiFetch(`/planner/weddings/${weddingId}/pickups/${batchId}/send-driver-card`, {
              method: 'POST',
              body: JSON.stringify({
                householdIds: householdIds.length > 0 ? householdIds : undefined,
                send: false,
              }),
            })
          : await weddingApiFetch(`/planner/weddings/${weddingId}/pickups/reminders/preview`, {
              method: 'POST',
              body: JSON.stringify({
                direction,
                householdIds: householdIds.length > 0 ? householdIds : undefined,
              }),
            });
      setPreview(res);
      setCustomMessage(res.messagePreview || '');
    } catch (err: any) {
      setError(err?.message || 'Unable to load WhatsApp dispatch preview.');
      setPreview(null);
    } finally {
      setLoading(false);
    }
  }, [weddingId, mode, batchId, direction, householdKey]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  const handleSend = async () => {
    if (isReadOnly || sending || !preview) return;
    setSending(true);
    setError(null);
    try {
      const trimmed = customMessage.trim();
      const res: WeddingWabaDispatchPreview =
        mode === 'driver_card'
          ? await weddingApiFetch(`/planner/weddings/${weddingId}/pickups/${batchId}/send-driver-card`, {
              method: 'POST',
              body: JSON.stringify({
                householdIds: householdIds.length > 0 ? householdIds : undefined,
                customMessage: trimmed && trimmed !== preview.messagePreview.trim() ? trimmed : undefined,
                send: true,
              }),
            })
          : await weddingApiFetch(`/planner/weddings/${weddingId}/pickups/reminders/send`, {
              method: 'POST',
              body: JSON.stringify({
                direction,
                householdIds: householdIds.length > 0 ? householdIds : undefined,
                customMessage: trimmed && trimmed !== preview.messagePreview.trim() ? trimmed : undefined,
              }),
            });

      const count = res.queuedCount || res.totalRecipients || 0;
      const summary =
        mode === 'driver_card'
          ? `Sent driver card to ${count} ${pluralize(count, 'family', 'families')} via ${res.senderLabel}.`
          : `Queued ${count} travel ${pluralize(count, 'reminder')} via ${res.senderLabel}.`;
      await onDispatched(summary, 'success');
    } catch (err: any) {
      setError(err?.message || 'Unable to dispatch WhatsApp messages.');
    } finally {
      setSending(false);
    }
  };

  const title =
    mode === 'driver_card' ? 'Send Driver Card via WhatsApp' : 'Send Travel Details Reminder';
  const subtitle =
    mode === 'driver_card'
      ? `${batch?.vehicleLabel || batch?.batchLabel || 'Vehicle'} · ${direction === 'departure' ? 'Departure' : 'Arrival'}`
      : `${direction === 'departure' ? 'Return Departures' : 'Arrivals'} · Official Event Number`;

  const wabaReady = Boolean(preview?.wabaConnected || preview?.isDemo);

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-[14px] font-semibold tracking-tight text-slate-900 dark:text-white leading-snug">
            {title}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">{subtitle}</p>
        </div>
        <button
          type="button"
          aria-label="Close WhatsApp dispatch drawer"
          data-tahoe-tooltip="Close"
          onClick={onClose}
          className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
        >
          <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3 scrollbar-none">
        {loading ? (
          <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-6 flex flex-col items-center justify-center gap-2 text-center">
            <Loader2 className="w-5 h-5 animate-spin text-teal-600 dark:text-teal-400" />
            <p className="text-xs text-slate-600 dark:text-zinc-300">
              Checking official WhatsApp window &amp; recipients...
            </p>
          </div>
        ) : error && !preview ? (
          <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-rose-300/70 dark:border-rose-500/35 p-4 space-y-2.5">
            <p className="text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </p>
            <button
              type="button"
              onClick={() => void loadPreview()}
              className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : preview ? (
          <>
            {error && (
              <div className="rounded-xl bg-rose-50/90 dark:bg-rose-950/35 border border-rose-300/70 dark:border-rose-500/35 px-3 py-2 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Sender Identity Card */}
            <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                    Wedding Sender Number
                  </p>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                    {preview.senderLabel}
                    {preview.senderPhoneDisplay ? ` · ${preview.senderPhoneDisplay}` : ''}
                  </p>
                </div>
                <span
                  className={getWeddingStatusClass(
                    preview.wabaConnected ? 'emerald' : preview.isDemo ? 'teal' : 'amber'
                  )}
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>
                    {preview.wabaConnected
                      ? 'WABA Active'
                      : preview.isDemo
                      ? 'Demo WABA'
                      : 'Not Connected'}
                  </span>
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-zinc-300 leading-snug">
                Dispatched directly from the event&apos;s configured WhatsApp channel — never from your personal phone.
              </p>
            </div>

            {/* Delivery Window & Recipients Breakdown */}
            <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  Recipient Breakdown
                </span>
                <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                  {preview.totalRecipients} eligible {pluralize(preview.totalRecipients, 'family', 'families')}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <span className={getWeddingStatusClass('emerald')}>
                  {preview.free24hCount} 24h Free Window
                </span>
                <span className={getWeddingStatusClass('teal')}>
                  {preview.utilityTemplateCount} Meta Utility
                </span>
                {preview.skippedOptOutCount > 0 && (
                  <span className={getWeddingStatusClass('neutral')}>
                    {preview.skippedOptOutCount} Opted Out Skipped
                  </span>
                )}
              </div>
              {preview.totalRecipients === 0 && (
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  No opted-in families match this selection.
                </p>
              )}
            </div>

            {/* Editable Dispatch Message */}
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Message Copy
              </span>
              <textarea
                rows={4}
                disabled={isReadOnly || sending}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder="Write a calm message for guests..."
                className={WEDDING_SLATE_TEXTAREA_CLASS}
              />
            </label>

            {preview.samplePreviews[0] && (
              <div className="rounded-xl bg-slate-50/90 dark:bg-[#14151a] border border-slate-200/75 dark:border-white/[0.08] p-2.5 space-y-1">
                <p className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                  Sample Render · {preview.samplePreviews[0].householdName}
                </p>
                <p className="text-[11px] text-slate-700 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap">
                  {customMessage.trim() && customMessage.trim() !== preview.messagePreview.trim()
                    ? customMessage.trim()
                    : preview.samplePreviews[0].text}
                </p>
              </div>
            )}

            {/* Honest Fallback when Official WABA Is Not Yet Connected */}
            {!wabaReady && (
              <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/25 border border-amber-300/70 dark:border-amber-500/30 p-3 space-y-2">
                <p className="text-[11px] font-medium text-amber-900 dark:text-amber-200 leading-snug">
                  Wedding WhatsApp Business is not connected yet. Connect it in{' '}
                  <strong className="font-semibold">Setup → Configure → WhatsApp Sender</strong> for 1-click official dispatch, or open individual links below:
                </p>
                {preview.targets.length > 0 && (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5 scrollbar-none">
                    {preview.targets.slice(0, 8).map((t) => (
                      <a
                        key={t.householdId}
                        href={t.waMeLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tahoe-touch-target relative w-full min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white/95 dark:bg-[#17181b] border border-amber-200/80 dark:border-white/10 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-800 dark:text-zinc-100 hover:bg-white transition"
                      >
                        <span className="truncate">{t.householdName}</span>
                        <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-300 shrink-0">
                          <MessageCircle className="w-3 h-3" />
                          <span>Open</span>
                          <ExternalLink className="w-3 h-3 opacity-70" />
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        ) : null}
      </div>

      <div className="px-4 py-3 flex items-center justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="h-9 px-3.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          data-wedding-mutating="true"
          disabled={
            loading ||
            sending ||
            isReadOnly ||
            !preview ||
            preview.totalRecipients === 0 ||
            !wabaReady
          }
          onClick={() => void handleSend()}
          className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
        >
          {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          <span>
            {mode === 'driver_card'
              ? `Send Driver Cards (${preview?.totalRecipients || 0})`
              : `Send Reminders (${preview?.totalRecipients || 0})`}
          </span>
        </button>
      </div>
    </div>
  );
};
