'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { HeartHandshake, Loader2, LogOut, MessageSquarePlus, ShieldCheck, UserRound, X } from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { purgeAllWeddingClientCaches } from '@/weds/lib/offlineVault';
import { buildWeddingHref } from '@/weds/lib/routing';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { formatViewerRoleScope, formatWeddingDateRange } from './hostViewModel';

interface HostInfoSheetProps {
  open: boolean;
  onClose: () => void;
  slug: string;
  host: string;
  wedding: any;
  viewer?: { name?: string; role?: string; hostSide?: string } | null;
  isPlannerPreview?: boolean;
  largeText: boolean;
  onOpenStory?: () => void;
}

/**
 * Minimal, view-only Host Profile Info Sheet.
 * Shows Logged-in Host Name, Role Scope, Wedding Name & Dates, optional Couple Story trigger, and Sign Out.
 */
export function HostInfoSheet({
  open,
  onClose,
  slug,
  host,
  wedding,
  viewer,
  isPlannerPreview = false,
  largeText,
  onOpenStory,
}: HostInfoSheetProps) {
  const { t } = useWeddingLocale();
  const [mounted, setMounted] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const coupleTitle = [wedding?.coupleNames?.partner1, wedding?.coupleNames?.partner2]
    .filter(Boolean)
    .join(' & ');
  const venueTz = wedding?.venueTimezone || 'Asia/Kolkata';
  const datesLabel = formatWeddingDateRange(wedding?.startDate, wedding?.endDate, venueTz);
  const weddingMeta = [wedding?.venueCity, datesLabel].filter(Boolean).join(' · ');
  const hostName = String(viewer?.name || '').trim() || 'Family Host';
  const roleScope = formatViewerRoleScope(viewer, wedding, isPlannerPreview);
  const managedBy =
    String(wedding?.agencyName || '').trim() ||
    String(wedding?.leadPartnerName || '').trim() ||
    'your Wedding Planner';
  const canShowStory = Boolean(
    onOpenStory &&
      (wedding?.coupleStory?.enabled || wedding?.myAccess === 'edit' || isPlannerPreview)
  );

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await weddingApiFetch(`/${encodeURIComponent(slug)}/session/logout`, {
        method: 'POST',
        noRetry: true,
      });
    } catch {
      // Clear local caches even on degraded network
    } finally {
      await purgeAllWeddingClientCaches(wedding?._id ? String(wedding._id) : undefined);
      setSigningOut(false);
      if (typeof window !== 'undefined') {
        window.location.assign(buildWeddingHref(host, slug));
      }
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Host Information"
      onClick={onClose}
      className={`weds-host-root ${largeText ? 'weds-host-large' : ''} fixed inset-0 z-[120] bg-black/25 flex items-end sm:items-center justify-center p-0 sm:p-4`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="weds-sheet-panel w-full sm:max-w-md rounded-t-[24px] sm:rounded-[24px] bg-[#F7F5F0] border-t sm:border border-[#E7E2D8] shadow-2xl overflow-hidden text-[#1C1917]"
      >
        <div className="px-5 pt-4 pb-3 bg-white border-b border-[#E7E2D8] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#F5EFE6] border border-[#DECBB3] text-[#8C5A2B] inline-flex items-center justify-center shrink-0">
              <UserRound className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="host-fs-title font-semibold text-[#1C1917] truncate">
                Host Profile
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Host Info"
            className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-[#57534E] hover:bg-[#F4F1EA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="weds-host-card rounded-2xl p-4 space-y-3">
            <div>
              <p className="host-fs-meta text-[#78716C] font-medium">Logged-in Host</p>
              <p className="host-fs-title font-semibold text-[#1C1917] mt-0.5 break-words">
                {hostName}
              </p>
            </div>

            <div className="pt-3 border-t border-[#EFECE5]">
              <p className="host-fs-meta text-[#78716C] font-medium">Access Scope</p>
              <p className="host-fs-body font-medium text-[#8C5A2B] mt-0.5">{roleScope}</p>
            </div>

            <div className="pt-3 border-t border-[#EFECE5]">
              <p className="host-fs-meta text-[#78716C] font-medium">Wedding</p>
              <p className="host-fs-title font-semibold text-[#1C1917] mt-0.5 break-words">
                {coupleTitle || wedding?.title}
              </p>
              {weddingMeta && (
                <p className="host-fs-meta text-[#57534E] mt-0.5">{weddingMeta}</p>
              )}
            </div>
          </div>

          {canShowStory && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenStory?.();
              }}
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#F5EFE6] border border-[#DECBB3] text-[#8C5A2B] host-fs-meta font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#EFE4D3] transition-colors cursor-pointer"
            >
              <HeartHandshake className="w-4 h-4 shrink-0" />
              <span>{t('host_view_story')}</span>
            </button>
          )}

          {!isPlannerPreview && (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              className="w-full min-h-[44px] px-4 rounded-xl bg-white border border-[#E7E2D8] text-[#BE123C] host-fs-meta font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#FFF5F6] transition-colors cursor-pointer disabled:opacity-60"
            >
              {signingOut ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <LogOut className="w-4 h-4 shrink-0" />
              )}
              <span>{signingOut ? t('host_signing_out') : t('host_cta_sign_out')}</span>
            </button>
          )}

          <p className="host-fs-meta text-[#78716C] flex items-center justify-center gap-1.5 text-center pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#8C5A2B] shrink-0" />
            <span>View-Only Access · Managed by {managedBy}</span>
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}

interface HostLogIssueSheetProps {
  open: boolean;
  onClose: () => void;
  weddingId: string;
  households: any[];
  largeText: boolean;
  onCreated: () => Promise<void> | void;
}

const ISSUE_CATEGORIES = [
  { value: 'room_housekeeping', label: 'Room & Housekeeping' },
  { value: 'airport_delay', label: 'Airport & Transfer' },
  { value: 'dietary_meal', label: 'Meals & Dietary' },
  { value: 'elder_medical', label: 'Elder & Medical Care' },
  { value: 'rsvp_pass', label: 'Invite & RSVP Pass' },
  { value: 'other', label: 'Hospitality / Other' },
];

export function HostLogIssueSheet({
  open,
  onClose,
  weddingId,
  households,
  largeText,
  onCreated,
}: HostLogIssueSheetProps) {
  const { t } = useWeddingLocale();
  const [mounted, setMounted] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('room_housekeeping');
  const [priority, setPriority] = useState<'normal' | 'urgent'>('normal');
  const [householdId, setHouseholdId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await weddingApiFetch(`/host/weddings/${encodeURIComponent(weddingId)}/issues`, {
        method: 'POST',
        body: JSON.stringify({
          title: cleanTitle.slice(0, 180),
          category,
          priority,
          notes: notes.trim().slice(0, 1000) || undefined,
          householdId: householdId || undefined,
        }),
      });
      setTitle('');
      setNotes('');
      setHouseholdId('');
      setPriority('normal');
      await onCreated();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to send concern to planner desk.');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('host_log_concern_title')}
      onClick={onClose}
      className={`weds-host-root ${largeText ? 'weds-host-large' : ''} fixed inset-0 z-[125] bg-black/30 flex items-end sm:items-center justify-center p-0 sm:p-4`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="weds-sheet-panel w-full sm:max-w-lg rounded-t-[24px] sm:rounded-[24px] bg-[#F7F5F0] border-t sm:border border-[#E7E2D8] shadow-2xl overflow-hidden text-[#1C1917]"
      >
        <div className="px-5 pt-4 pb-3 bg-white border-b border-[#E7E2D8] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#F5EFE6] border border-[#DECBB3] text-[#8C5A2B] inline-flex items-center justify-center shrink-0">
              <MessageSquarePlus className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="host-fs-title font-semibold text-[#1C1917] truncate">
                {t('host_log_concern_title')}
              </h2>
              <p className="host-fs-meta text-[#78716C] truncate">
                {t('host_log_concern_subtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-[#57534E] hover:bg-[#F4F1EA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-5 space-y-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          {error && (
            <div className="rounded-xl bg-[#FFF5F6] border border-[#BE123C]/25 px-3 py-2 host-fs-meta text-[#BE123C] font-medium">
              {error}
            </div>
          )}

          <div className="space-y-1">
            <label className="block host-fs-meta font-semibold text-[#57534E]">
              {t('host_concern_summary_label')}
            </label>
            <input
              type="text"
              required
              maxLength={180}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('host_concern_summary_ph')}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-[#E7E2D8] text-base md:text-sm text-[#1C1917] placeholder:text-[#78716C] focus:border-[#8C5A2B] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block host-fs-meta font-semibold text-[#57534E]">
                {t('host_concern_category_label')}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#E7E2D8] text-base md:text-sm text-[#1C1917] focus:border-[#8C5A2B] focus:outline-none"
              >
                {ISSUE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block host-fs-meta font-semibold text-[#57534E]">
                {t('host_concern_priority_label')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['normal', 'urgent'] as const).map((p) => {
                  const active = priority === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`min-h-[44px] px-3 rounded-xl border host-fs-meta font-semibold cursor-pointer transition-colors ${
                        active
                          ? p === 'urgent'
                            ? 'bg-[#FFF5F6] border-[#BE123C] text-[#BE123C]'
                            : 'bg-[#F5EFE6] border-[#8C5A2B] text-[#8C5A2B]'
                          : 'bg-white border-[#E7E2D8] text-[#57534E]'
                      }`}
                    >
                      {p === 'urgent'
                        ? t('host_concern_priority_urgent')
                        : t('host_concern_priority_normal')}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {households.length > 0 && (
            <div className="space-y-1">
              <label className="block host-fs-meta font-semibold text-[#57534E]">
                Family (Optional)
              </label>
              <select
                value={householdId}
                onChange={(e) => setHouseholdId(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-[#E7E2D8] text-base md:text-sm text-[#1C1917] focus:border-[#8C5A2B] focus:outline-none"
              >
                <option value="">General Wedding Concern</option>
                {households.map((hh) => (
                  <option key={String(hh._id)} value={String(hh._id)}>
                    {hh.householdName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1">
            <label className="block host-fs-meta font-semibold text-[#57534E]">
              {t('host_concern_notes_label')}
            </label>
            <textarea
              rows={2}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E7E2D8] text-base md:text-sm text-[#1C1917] placeholder:text-[#78716C] focus:border-[#8C5A2B] focus:outline-none resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !title.trim()}
            className="w-full min-h-[44px] px-4 rounded-xl bg-[#8C5A2B] text-white host-fs-meta font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#7A4D23] transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{t('host_concern_submit')}</span>
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
}
