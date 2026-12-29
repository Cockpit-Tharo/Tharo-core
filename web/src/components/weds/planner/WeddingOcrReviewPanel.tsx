'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  FileText,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { WEDDING_API_BASE, weddingApiFetch } from '@/weds/lib/apiClient';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { WEDDING_SLATE_INPUT_CLASS } from './WeddingFormControls';

function containsRaw12DigitDomesticId(val: string): boolean {
  const digits = String(val || '').replace(/[\s-]/g, '');
  return /\d{12}/.test(digits);
}

function safeDobToIsoDate(dob?: string): string {
  const s = String(dob || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return '';
}

function isoDateToDdMmYyyy(iso?: string): string {
  const s = String(iso || '').trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return s;
}

export interface OcrReviewQueueItem {
  _id: string;
  householdId: string;
  householdName: string;
  side?: string;
  members: Array<{ _id: string; fullName: string }>;
  kind: 'travel_ticket' | 'id_doc';
  status: 'auto_applied' | 'needs_review' | 'confirmed' | 'discarded' | 'undone';
  confidence: number;
  sourceChannel: string;
  fileName: string;
  mimeType: string;
  hasFile: boolean;
  matchedMemberIds: string[];
  extractedTicket: {
    mode?: 'flight' | 'train' | 'bus' | 'road';
    direction?: 'arrival' | 'departure' | 'roundtrip';
    carrier?: string;
    flightOrTrainNumber?: string;
    originCity?: string;
    destinationCity?: string;
    terminalOrStation?: string;
    pnrOrBookingRef?: string;
    arrivalAtUtc?: string | null;
    departureAtUtc?: string | null;
    bookingStatus?: 'confirmed' | 'rac' | 'waitlisted' | 'cancelled' | 'unknown';
    bookingStatusDetail?: string;
    passengerNames?: string[];
    unmatchedNames?: string[];
  } | null;
  extractedId: {
    idDocType?: 'aadhaar_masked' | 'pan' | 'passport' | 'driving_license' | 'voter_id' | 'other';
    holderName?: string;
    dateOfBirth?: string;
    age?: number;
    gender?: 'male' | 'female' | 'other';
    idNumber?: string;
    maskedLast4?: string;
    last4Digits?: string;
    maskedOnServer?: boolean;
  } | null;
  createdAt: string;
}

interface WeddingOcrReviewPanelProps {
  weddingId: string;
  venueTimezone?: string;
  householdIdFilter?: string;
  isReadOnly?: boolean;
  onClose: () => void;
  onChanged: () => Promise<void> | void;
}

function toDatetimeLocal(iso?: string | null, tz = 'Asia/Kolkata'): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(dt);
    const map = new Map(parts.map((p) => [p.type, p.value]));
    const hh = map.get('hour') === '24' ? '00' : map.get('hour') || '00';
    return `${map.get('year')}-${map.get('month')}-${map.get('day')}T${hh}:${map.get('minute')}`;
  } catch {
    return '';
  }
}

function localToIso(localVal: string, tz = 'Asia/Kolkata'): string | null {
  if (!localVal || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(localVal)) return null;
  const [dPart, tPart] = localVal.split('T');
  const [y, mo, d] = dPart.split('-').map(Number);
  const [h, mi] = tPart.split(':').map(Number);
  const utcGuess = Date.UTC(y, mo - 1, d, h, mi);
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(new Date(utcGuess));
    const map = new Map(parts.map((p) => [p.type, p.value]));
    const tzAsUtc = Date.UTC(
      Number(map.get('year')),
      Number(map.get('month')) - 1,
      Number(map.get('day')),
      map.get('hour') === '24' ? 0 : Number(map.get('hour')),
      Number(map.get('minute')),
      Number(map.get('second'))
    );
    return new Date(utcGuess - (tzAsUtc - utcGuess)).toISOString();
  } catch {
    return new Date(localVal).toISOString();
  }
}

export function WeddingOcrReviewPanel({
  weddingId,
  venueTimezone = 'Asia/Kolkata',
  householdIdFilter,
  isReadOnly = false,
  onClose,
  onChanged,
}: WeddingOcrReviewPanelProps) {
  const [items, setItems] = useState<OcrReviewQueueItem[]>([]);
  const [tz, setTz] = useState(venueTimezone);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const dirtyIdsRef = useRef<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        memberIds: string[];
        mode: 'flight' | 'train' | 'bus' | 'road';
        direction: 'arrival' | 'departure' | 'roundtrip';
        carrierCode: string;
        originCity: string;
        destinationCity: string;
        terminalOrStation: string;
        pnrOrBookingRef: string;
        arrivalLocal: string;
        departureLocal: string;
        bookingStatus: 'confirmed' | 'rac' | 'waitlisted' | 'cancelled' | 'unknown';
        bookingStatusDetail: string;
        idDocType: 'aadhaar_masked' | 'pan' | 'passport' | 'driving_license' | 'voter_id' | 'other';
        holderName: string;
        dateOfBirth: string;
        age: string;
        gender: '' | 'male' | 'female' | 'other';
        idNumber: string;
      }
    >
  >({});

  const updateDraft = useCallback(
    (itemId: string, patch: (prev: (typeof drafts)[string]) => (typeof drafts)[string]) => {
      dirtyIdsRef.current.add(itemId);
      setDrafts((prev) => {
        const current = prev[itemId];
        if (!current) return prev;
        return { ...prev, [itemId]: patch(current) };
      });
    },
    []
  );

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await weddingApiFetch<{
        items: OcrReviewQueueItem[];
        venueTimezone?: string;
      }>(`/planner/weddings/${encodeURIComponent(weddingId)}/ocr-review-queue`);
      const nextTz = res.venueTimezone || venueTimezone;
      setTz(nextTz);
      const filtered = householdIdFilter
        ? (res.items || []).filter((i) => i.householdId === householdIdFilter)
        : res.items || [];
      setItems(filtered);
      setDrafts((prevDrafts) => {
        const nextDrafts: typeof prevDrafts = {};
        for (const it of filtered) {
          if (dirtyIdsRef.current.has(it._id) && prevDrafts[it._id]) {
            nextDrafts[it._id] = prevDrafts[it._id];
            continue;
          }
          const rawIdNumber = String(it.extractedId?.idNumber || '');
          const safeIdNumber = containsRaw12DigitDomesticId(rawIdNumber) ? '' : rawIdNumber;
          nextDrafts[it._id] = {
            memberIds:
              it.matchedMemberIds && it.matchedMemberIds.length > 0
                ? it.matchedMemberIds
                : it.members.length === 1
                ? [it.members[0]._id]
                : [],
            mode: it.extractedTicket?.mode || 'flight',
            direction:
              it.extractedTicket?.direction === 'departure'
                ? 'departure'
                : it.extractedTicket?.direction === 'roundtrip'
                ? 'roundtrip'
                : 'arrival',
            carrierCode: [it.extractedTicket?.carrier, it.extractedTicket?.flightOrTrainNumber]
              .filter(Boolean)
              .join(' ')
              .trim(),
            originCity: it.extractedTicket?.originCity || '',
            destinationCity:
              it.extractedTicket?.destinationCity ||
              (it.extractedTicket?.mode &&
              it.extractedTicket.mode !== 'flight' &&
              it.extractedTicket?.terminalOrStation &&
              !/^terminal\b/i.test(it.extractedTicket.terminalOrStation)
                ? it.extractedTicket.terminalOrStation
                : ''),
            terminalOrStation: it.extractedTicket?.terminalOrStation || '',
            pnrOrBookingRef: it.extractedTicket?.pnrOrBookingRef || '',
            arrivalLocal: toDatetimeLocal(it.extractedTicket?.arrivalAtUtc, nextTz),
            departureLocal: toDatetimeLocal(it.extractedTicket?.departureAtUtc, nextTz),
            bookingStatus: it.extractedTicket?.bookingStatus || 'unknown',
            bookingStatusDetail: it.extractedTicket?.bookingStatusDetail || '',
            idDocType: it.extractedId?.idDocType || 'aadhaar_masked',
            holderName: it.extractedId?.holderName || '',
            dateOfBirth: it.extractedId?.dateOfBirth || '',
            age: typeof it.extractedId?.age === 'number' ? String(it.extractedId.age) : '',
            gender: it.extractedId?.gender || '',
            idNumber: safeIdNumber,
          };
        }
        return nextDrafts;
      });
      if (filtered.length > 0) {
        const firstReview = filtered.find((i) => i.status === 'needs_review') || filtered[0];
        setExpandedId((prev) => (prev && filtered.some((x) => x._id === prev) ? prev : firstReview._id));
      }
    } catch (err: any) {
      setNotice(err?.message || 'Could not load document scan review queue.');
    } finally {
      setLoading(false);
    }
  }, [weddingId, venueTimezone, householdIdFilter]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const openFilePreview = async (item: OcrReviewQueueItem) => {
    try {
      const url = `${WEDDING_API_BASE}/planner/weddings/${encodeURIComponent(
        weddingId
      )}/households/${encodeURIComponent(item.householdId)}/ocr-review/${encodeURIComponent(item._id)}/preview`;
      if (item.kind === 'id_doc') {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        const res = await weddingApiFetch<{ url?: string }>(
          `/planner/weddings/${encodeURIComponent(weddingId)}/households/${encodeURIComponent(
            item.householdId
          )}/ocr-review/${encodeURIComponent(item._id)}/preview`
        );
        if (res?.url) window.open(res.url, '_blank', 'noopener,noreferrer');
      }
    } catch (err: any) {
      setNotice(err?.message || 'Could not open preview.');
    }
  };

  const handleConfirm = async (item: OcrReviewQueueItem) => {
    const d = drafts[item._id];
    if (!d) return;
    if (item.kind === 'id_doc' && d.idNumber && containsRaw12DigitDomesticId(d.idNumber)) {
      setNotice('Raw 12-digit national ID numbers cannot be saved here. Use masked last 4 digits only.');
      return;
    }
    setBusyId(item._id);
    setNotice(null);
    try {
      const edits =
        item.kind === 'travel_ticket'
          ? {
              memberIds: d.memberIds,
              mode: d.mode,
              direction: d.direction,
              carrierCode: d.carrierCode.trim(),
              originCity: d.originCity.trim(),
              destinationCity: d.destinationCity.trim(),
              terminalOrStation: d.terminalOrStation.trim(),
              pnrOrBookingRef: d.pnrOrBookingRef.trim(),
              arrivalTime: localToIso(d.arrivalLocal, tz),
              departureTime: localToIso(d.departureLocal, tz),
              bookingStatus: d.bookingStatus,
              bookingStatusDetail: d.bookingStatusDetail.trim(),
            }
          : {
              memberIds: d.memberIds,
              idDocType: d.idDocType,
              holderName: d.holderName.trim(),
              dateOfBirth: d.dateOfBirth.trim() || undefined,
              age: d.age.trim() ? Number(d.age) : null,
              gender: d.gender || undefined,
              ...(d.idNumber.trim() && !containsRaw12DigitDomesticId(d.idNumber)
                ? { idNumber: d.idNumber.trim() }
                : {}),
            };
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(weddingId)}/households/${encodeURIComponent(
          item.householdId
        )}/ocr-review/${encodeURIComponent(item._id)}/confirm`,
        { method: 'POST', body: JSON.stringify({ edits }) }
      );
      dirtyIdsRef.current.delete(item._id);
      setNotice(`Applied ${item.kind === 'travel_ticket' ? 'travel leg' : 'Guest ID Proof'} for ${item.householdName}.`);
      await loadQueue();
      await onChanged();
    } catch (err: any) {
      setNotice(err?.message || 'Could not apply scanned document.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDiscard = async (item: OcrReviewQueueItem) => {
    setBusyId(item._id);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(weddingId)}/households/${encodeURIComponent(
          item.householdId
        )}/ocr-review/${encodeURIComponent(item._id)}/discard`,
        { method: 'POST' }
      );
      dirtyIdsRef.current.delete(item._id);
      setNotice(`Discarded scanned item from ${item.householdName}.`);
      await loadQueue();
      await onChanged();
    } catch (err: any) {
      setNotice(err?.message || 'Could not discard item.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUndo = async (item: OcrReviewQueueItem) => {
    setBusyId(item._id);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(weddingId)}/households/${encodeURIComponent(
          item.householdId
        )}/ocr-review/${encodeURIComponent(item._id)}/undo`,
        { method: 'POST' }
      );
      dirtyIdsRef.current.delete(item._id);
      setNotice(`Reverted auto-filled entry for ${item.householdName}.`);
      await loadQueue();
      await onChanged();
    } catch (err: any) {
      setNotice(err?.message || 'Could not undo auto-filled entry.');
    } finally {
      setBusyId(null);
    }
  };

  const needsReviewCount = items.filter((i) => i.status === 'needs_review').length;

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-950 dark:text-white inline-flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-teal-600 dark:text-[#80ef80] shrink-0" />
            <span>Document Scan Review ({needsReviewCount})</span>
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            Review low-confidence tickets &amp; masked Guest ID Proofs · Times in {tz}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void loadQueue()}
            aria-label="Refresh review queue"
            className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review queue"
            className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>
      </div>

      {notice && (
        <div className="mx-4 mb-2 rounded-xl bg-amber-500/[0.09] border border-amber-500/25 px-3 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none px-4 pb-6 space-y-2.5 text-xs">
        {loading && items.length === 0 ? (
          <div className="rounded-xl bg-white/85 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-5 text-center text-slate-500 dark:text-zinc-400">
            Loading scanned documents...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl bg-white/85 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-5 text-center text-slate-500 dark:text-zinc-400">
            All WhatsApp &amp; portal scanned documents are verified!
          </div>
        ) : (
          items.map((item) => {
            const d = drafts[item._id];
            const isExpanded = expandedId === item._id;
            const confPct = Math.round((item.confidence || 0) * 100);
            const isPending = item.status === 'needs_review';
            const isAutoApplied = item.status === 'auto_applied';
            const isBusy = busyId === item._id;

            return (
              <article
                key={item._id}
                className="rounded-2xl bg-white/95 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5"
              >
                <div
                  className="flex items-start justify-between gap-2 cursor-pointer"
                  onClick={() => setExpandedId(isExpanded ? null : item._id)}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.kind === 'id_doc' ? (
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : (
                        <FileText className="w-3.5 h-3.5 text-teal-600 dark:text-[#80ef80] shrink-0" />
                      )}
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {item.householdName}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold tabular-nums ${
                          isPending
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : isAutoApplied
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-500/15 text-slate-600 dark:text-zinc-300'
                        }`}
                      >
                        {isPending ? `Needs Review · ${confPct}%` : isAutoApplied ? `Auto-Applied · ${confPct}%` : `Confirmed · ${confPct}%`}
                      </span>
                      {item.kind === 'travel_ticket' && item.extractedTicket?.pnrOrBookingRef && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-zinc-200 text-[10px] font-semibold tabular-nums">
                          PNR: {item.extractedTicket.pnrOrBookingRef}
                        </span>
                      )}
                      {item.kind === 'travel_ticket' &&
                        item.extractedTicket?.bookingStatus &&
                        item.extractedTicket.bookingStatus !== 'unknown' && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              item.extractedTicket.bookingStatus === 'confirmed'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : item.extractedTicket.bookingStatus === 'cancelled'
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {item.extractedTicket.bookingStatus === 'confirmed'
                              ? `Confirmed${item.extractedTicket.bookingStatusDetail ? ` · ${item.extractedTicket.bookingStatusDetail}` : ''}`
                              : item.extractedTicket.bookingStatus === 'rac'
                              ? `RAC${item.extractedTicket.bookingStatusDetail ? ` · ${item.extractedTicket.bookingStatusDetail}` : ''}`
                              : item.extractedTicket.bookingStatus === 'waitlisted'
                              ? `Waitlisted${item.extractedTicket.bookingStatusDetail ? ` · ${item.extractedTicket.bookingStatusDetail}` : ''}`
                              : `Cancelled${item.extractedTicket.bookingStatusDetail ? ` · ${item.extractedTicket.bookingStatusDetail}` : ''}`}
                          </span>
                        )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                      {item.kind === 'travel_ticket' ? 'Travel Ticket' : 'Masked Guest ID Proof'} · {item.fileName || item.sourceChannel}
                    </p>
                  </div>
                  {item.hasFile && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void openFilePreview(item);
                      }}
                      className="min-h-[36px] px-2.5 rounded-lg bg-slate-100 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Preview</span>
                    </button>
                  )}
                </div>

                {isExpanded && d && (
                  <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/10 space-y-2.5">
                    {item.kind === 'travel_ticket' &&
                      Array.isArray(item.extractedTicket?.unmatchedNames) &&
                      item.extractedTicket!.unmatchedNames!.length > 0 && (
                        <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-2.5 py-2 text-[11px] text-amber-900 dark:text-amber-200">
                          Unmatched passenger name(s):{' '}
                          <span className="font-semibold">
                            {item.extractedTicket!.unmatchedNames!.join(', ')}
                          </span>{' '}
                          — select the matching family member(s) below and confirm.
                        </div>
                      )}
                    {/* Member Picker */}
                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Apply to Family Member(s)
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {item.members.map((m) => {
                          const checked = d.memberIds.includes(m._id);
                          return (
                            <button
                              key={m._id}
                              type="button"
                              disabled={!isPending || isReadOnly}
                              onClick={() =>
                                setDrafts((prev) => ({
                                  ...prev,
                                  [item._id]: {
                                    ...d,
                                    memberIds: checked
                                      ? d.memberIds.filter((id) => id !== m._id)
                                      : [...d.memberIds, m._id],
                                  },
                                }))
                              }
                              className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer disabled:opacity-60 ${
                                checked
                                  ? 'bg-teal-600/15 border-teal-500/40 text-teal-800 dark:bg-[#80ef80]/15 dark:border-[#80ef80]/40 dark:text-[#80ef80]'
                                  : 'bg-white/80 dark:bg-[#17181b] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                              }`}
                            >
                              {m.fullName}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {item.kind === 'travel_ticket' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Mode</span>
                          <SalonSelect
                            disabled={!isPending || isReadOnly}
                            value={d.mode}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [item._id]: {
                                  ...d,
                                  mode: e.target.value as 'flight' | 'train' | 'bus' | 'road',
                                },
                              }))
                            }
                            className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                          >
                            <option value="flight">Flight</option>
                            <option value="train">Train</option>
                            <option value="bus">Bus</option>
                            <option value="road">Car / Road</option>
                          </SalonSelect>
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Direction</span>
                          <SalonSelect
                            disabled={!isPending || isReadOnly}
                            value={d.direction}
                            onChange={(e) =>
                              updateDraft(item._id, (cur) => ({
                                ...cur,
                                direction: e.target.value as 'arrival' | 'departure' | 'roundtrip',
                              }))
                            }
                            className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                          >
                            <option value="arrival">Arrival</option>
                            <option value="departure">Departure</option>
                            <option value="roundtrip">Round Trip</option>
                          </SalonSelect>
                        </label>
                        <label className="space-y-1 sm:col-span-2">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            Carrier &amp; Flight / Train / Bus No.
                          </span>
                          <input
                            type="text"
                            disabled={!isPending || isReadOnly}
                            value={d.carrierCode}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [item._id]: { ...d, carrierCode: e.target.value },
                              }))
                            }
                            className={`${WEDDING_SLATE_INPUT_CLASS} text-base md:text-xs`}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            From (Origin / Boarding)
                          </span>
                          <input
                            type="text"
                            disabled={!isPending || isReadOnly}
                            value={d.originCity}
                            placeholder="e.g. Mumbai / Borivali"
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [item._id]: { ...d, originCity: e.target.value },
                              }))
                            }
                            className={`${WEDDING_SLATE_INPUT_CLASS} text-base md:text-xs`}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            To (Arrival Destination)
                          </span>
                          <input
                            type="text"
                            disabled={!isPending || isReadOnly}
                            value={d.destinationCity}
                            placeholder="e.g. Udaipur City (UDZ)"
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [item._id]: { ...d, destinationCity: e.target.value },
                              }))
                            }
                            className={`${WEDDING_SLATE_INPUT_CLASS} text-base md:text-xs`}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            Station / Terminal / Bus Stand
                          </span>
                          <input
                            type="text"
                            disabled={!isPending || isReadOnly}
                            value={d.terminalOrStation}
                            placeholder="e.g. Terminal 1 / Platform / Bus Stand"
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [item._id]: { ...d, terminalOrStation: e.target.value },
                              }))
                            }
                            className={`${WEDDING_SLATE_INPUT_CLASS} text-base md:text-xs`}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            PNR / Booking Ref
                          </span>
                          <input
                            type="text"
                            disabled={!isPending || isReadOnly}
                            value={d.pnrOrBookingRef}
                            placeholder="e.g. 8255435352 / K8X92P"
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [item._id]: { ...d, pnrOrBookingRef: e.target.value },
                              }))
                            }
                            className={`${WEDDING_SLATE_INPUT_CLASS} text-base md:text-xs tabular-nums`}
                          />
                        </label>
                        <div className="space-y-1 sm:col-span-2">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            Arrival ({tz})
                          </span>
                          <div className="grid grid-cols-2 gap-2">
                            <SalonDatePicker
                              disabled={!isPending || isReadOnly}
                              value={d.arrivalLocal.slice(0, 10)}
                              onChange={(e) => {
                                const time = d.arrivalLocal.slice(11, 16) || '10:00';
                                updateDraft(item._id, (cur) => ({
                                  ...cur,
                                  arrivalLocal: e.target.value ? `${e.target.value}T${time}` : '',
                                }));
                              }}
                              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs tabular-nums"
                            />
                            <SalonTimePicker
                              disabled={!isPending || isReadOnly}
                              value={d.arrivalLocal.slice(11, 16) || '10:00'}
                              onChange={(e) => {
                                const date = d.arrivalLocal.slice(0, 10);
                                if (!date) return;
                                updateDraft(item._id, (cur) => ({
                                  ...cur,
                                  arrivalLocal: `${date}T${e.target.value}`,
                                }));
                              }}
                              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs tabular-nums"
                            />
                          </div>
                        </div>
                        <div className="space-y-1 sm:col-span-2">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            Departure ({tz})
                          </span>
                          <div className="grid grid-cols-2 gap-2">
                            <SalonDatePicker
                              disabled={!isPending || isReadOnly}
                              value={d.departureLocal.slice(0, 10)}
                              onChange={(e) => {
                                const time = d.departureLocal.slice(11, 16) || '18:00';
                                updateDraft(item._id, (cur) => ({
                                  ...cur,
                                  departureLocal: e.target.value ? `${e.target.value}T${time}` : '',
                                }));
                              }}
                              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs tabular-nums"
                            />
                            <SalonTimePicker
                              disabled={!isPending || isReadOnly}
                              value={d.departureLocal.slice(11, 16) || '18:00'}
                              onChange={(e) => {
                                const date = d.departureLocal.slice(0, 10);
                                if (!date) return;
                                updateDraft(item._id, (cur) => ({
                                  ...cur,
                                  departureLocal: `${date}T${e.target.value}`,
                                }));
                              }}
                              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs tabular-nums"
                            />
                          </div>
                        </div>
                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            Ticket Status
                          </span>
                          <SalonSelect
                            disabled={!isPending || isReadOnly}
                            value={d.bookingStatus}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [item._id]: { ...d, bookingStatus: e.target.value as any },
                              }))
                            }
                            className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                          >
                            <option value="confirmed">Confirmed (CNF)</option>
                            <option value="rac">RAC</option>
                            <option value="waitlisted">Waitlisted (WL)</option>
                            <option value="cancelled">Cancelled</option>
                            <option value="unknown">Unreserved / Not Listed</option>
                          </SalonSelect>
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            Seat / Coach / WL Code
                          </span>
                          <input
                            type="text"
                            disabled={!isPending || isReadOnly}
                            value={d.bookingStatusDetail}
                            placeholder="e.g. CNF/S5/22/UB or WL 14"
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [item._id]: { ...d, bookingStatusDetail: e.target.value },
                              }))
                            }
                            className={`${WEDDING_SLATE_INPUT_CLASS} text-base md:text-xs`}
                          />
                        </label>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            Document Type
                          </span>
                          <SalonSelect
                            disabled={!isPending || isReadOnly}
                            value={d.idDocType}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [item._id]: {
                                  ...d,
                                  idDocType: e.target.value as any,
                                },
                              }))
                            }
                            className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                          >
                            <option value="aadhaar_masked">Aadhaar</option>
                            <option value="pan">PAN Card</option>
                            <option value="passport">Passport</option>
                            <option value="driving_license">Driving Licence</option>
                            <option value="voter_id">Voter ID</option>
                            <option value="other">Other ID</option>
                          </SalonSelect>
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            Holder Name
                          </span>
                          <input
                            type="text"
                            disabled={!isPending || isReadOnly}
                            value={d.holderName}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [item._id]: { ...d, holderName: e.target.value },
                              }))
                            }
                            className={`${WEDDING_SLATE_INPUT_CLASS} text-base md:text-xs`}
                          />
                        </label>
                        <div className="space-y-1 sm:col-span-2">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            Date of Birth
                          </span>
                          <SalonDatePicker
                            disabled={!isPending || isReadOnly}
                            value={safeDobToIsoDate(d.dateOfBirth)}
                            onChange={(e) =>
                              updateDraft(item._id, (cur) => ({
                                ...cur,
                                dateOfBirth: e.target.value ? isoDateToDdMmYyyy(e.target.value) : '',
                              }))
                            }
                            className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs tabular-nums"
                          />
                        </div>
                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            Age
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={120}
                            disabled={!isPending || isReadOnly}
                            value={d.age}
                            placeholder="e.g. 34"
                            onChange={(e) =>
                              updateDraft(item._id, (cur) => ({
                                ...cur,
                                age: e.target.value,
                              }))
                            }
                            className={`${WEDDING_SLATE_INPUT_CLASS} text-base md:text-xs tabular-nums`}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            Gender
                          </span>
                          <SalonSelect
                            disabled={!isPending || isReadOnly}
                            value={d.gender}
                            onChange={(e) =>
                              updateDraft(item._id, (cur) => ({
                                ...cur,
                                gender: e.target.value as any,
                              }))
                            }
                            className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                          >
                            <option value="">Not specified</option>
                            <option value="male">Male</option>
                            <option value="female">Female</option>
                            <option value="other">Other</option>
                          </SalonSelect>
                        </label>
                        <div className="sm:col-span-2 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                              Masked ID Reference (Last 4 Digits Only)
                            </span>
                            {(item.extractedId?.maskedLast4 || item.extractedId?.last4Digits) && (
                              <span className="text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 tabular-nums">
                                <ShieldCheck className="w-3 h-3" />
                                XXXX-{item.extractedId.maskedLast4 || item.extractedId.last4Digits}
                              </span>
                            )}
                          </div>
                          {item.extractedId?.idDocType === 'aadhaar_masked' ? (
                            <p className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-2 text-[11px] text-emerald-800 dark:text-emerald-200 inline-flex items-center gap-1.5 w-full">
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                Raw 12-digit domestic ID numbers cannot be typed or stored. Only the masked server-side reference is kept.
                              </span>
                            </p>
                          ) : (
                            <input
                              type="text"
                              disabled={!isPending || isReadOnly}
                              value={d.idNumber}
                              placeholder="Last 4 digits or non-numeric reference (no 12-digit IDs)"
                              onChange={(e) => {
                                const next = e.target.value;
                                if (containsRaw12DigitDomesticId(next)) {
                                  setNotice(
                                    'Blocked: raw 12-digit domestic ID numbers cannot be entered. Keep only the last 4 digits.'
                                  );
                                  return;
                                }
                                updateDraft(item._id, (cur) => ({ ...cur, idNumber: next }));
                              }}
                              className={`${WEDDING_SLATE_INPUT_CLASS} text-base md:text-xs tabular-nums`}
                            />
                          )}
                        </div>
                      </div>
                    )}

                    {!isReadOnly && (
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        {isPending && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDiscard(item)}
                              className="min-h-[44px] px-3 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Discard</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || d.memberIds.length === 0}
                              onClick={() => void handleConfirm(item)}
                              className="min-h-[44px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Confirm &amp; Apply</span>
                            </button>
                          </>
                        )}
                        {isAutoApplied && item.kind === 'travel_ticket' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleUndo(item)}
                            className="min-h-[44px] px-3 rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Undo Auto-Fill</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
