'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import {
  X,
  CheckCircle2,
  RefreshCw,
  Copy,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { SalonFormSubmission, SalonFormTemplate } from '@/types/salon';
import { apiClient } from '@/lib/api';
import { humanizeFormFieldKey } from './printSubmissionRecord';
import { MembershipTierValue, SalonClientTierName } from '../shared/SalonClientTierBadge';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { SalonListPagination } from '../shared/SalonToolbarPrimitives';
import {
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  useInspectorSubpageSize,
} from '../shared/SalonInspectorPrimitives';
import { getFormSubmissionStatusMeta } from '../shared/SalonStatusTheme';

interface ViewSubmissionModalProps {
  submission: SalonFormSubmission;
  membershipTier?: MembershipTierValue;
  template?: SalonFormTemplate | null;
  onClose: () => void;
  onStatusChange?: (updated: SalonFormSubmission, silent?: boolean) => void;
}

const formatCaptureDevice = (ua?: string): string => {
  if (!ua) return 'Digital Consent Terminal';
  const lower = ua.toLowerCase();
  if (lower.includes('iphone') || (lower.includes('android') && lower.includes('mobile'))) {
    return 'Client Smartphone (Mobile)';
  }
  if (lower.includes('ipad') || lower.includes('tablet')) {
    return 'iPad / Salon Tablet';
  }
  if (lower.includes('macintosh') || lower.includes('windows') || lower.includes('linux')) {
    return 'Salon Desk Browser';
  }
  return ua.slice(0, 40);
};

const formatShortDate = (raw?: string): string => {
  if (!raw) return '';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export const ViewSubmissionModal: React.FC<ViewSubmissionModalProps> = ({
  submission,
  membershipTier,
  template,
  onClose,
  onStatusChange,
}) => {
  const [prevSubId, setPrevSubId] = useState(submission._id);
  const [detailsPage, setDetailsPage] = useState<'overview' | 'declarations'>('overview');
  const [declarationsPage, setDeclarationsPage] = useState(1);
  const [syncedOverride, setSyncedOverride] = useState<{
    id: string;
    sub: SalonFormSubmission;
  } | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());

  const declarationsBodyRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const onStatusChangeRef = useRef(onStatusChange);

  useEffect(() => {
    onStatusChangeRef.current = onStatusChange;
  }, [onStatusChange]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (submission._id !== prevSubId) {
    setPrevSubId(submission._id);
    setDetailsPage('overview');
    setDeclarationsPage(1);
    setCopiedLink(false);
    setLocalError(null);
  }

  useEffect(() => {
    let cancelled = false;
    apiClient<{ success: boolean; submission: SalonFormSubmission }>(
      `/api/salon/forms/submissions/${submission._id}`
    )
      .then((res) => {
        if (!cancelled && res?.success && res.submission) {
          setSyncedOverride({ id: submission._id, sub: res.submission });
          if (
            res.submission.status !== submission.status ||
            res.submission.signatureData !== submission.signatureData
          ) {
            onStatusChangeRef.current?.(res.submission, true);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [submission._id, submission.status, submission.signatureData]);

  useEffect(() => {
    if (detailsPage !== 'declarations') return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setDetailsPage('overview');
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [detailsPage]);

  const activeSub =
    syncedOverride &&
    syncedOverride.id === submission._id &&
    (Boolean(syncedOverride.sub.signatureData) || !submission.signatureData)
      ? syncedOverride.sub
      : submission;

  const resolvedTier: MembershipTierValue =
    membershipTier && membershipTier !== 'None'
      ? membershipTier
      : activeSub.membershipTier ?? submission.membershipTier;

  const fieldMetaMap = useMemo(() => {
    const map = new Map<string, { label: string; isAllergyTrigger?: boolean }>();
    (template?.fields || []).forEach((f) => {
      if (f.id && f.label) {
        map.set(f.id, { label: f.label, isAllergyTrigger: f.isAllergyTrigger });
      }
    });
    return map;
  }, [template]);

  const answerEntries = useMemo(
    () => (activeSub.answers ? Object.entries(activeSub.answers) : []),
    [activeSub.answers]
  );

  const declarationsPageSize = useInspectorSubpageSize(
    detailsPage === 'declarations',
    declarationsBodyRef,
    62,
    2,
    7,
    4
  );

  const isExpired = Boolean(
    activeSub.expiresAt && new Date(activeSub.expiresAt).getTime() < nowMs
  );

  const handleCopySigningLink = () => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/forms/fill?id=${activeSub._id}${activeSub.publicToken ? `&token=${encodeURIComponent(activeSub.publicToken)}` : ''}`;
    navigator.clipboard.writeText(url).catch(() => {});
    setCopiedLink(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopiedLink(false), 3000);
  };

  const handleApproveOrResolve = async () => {
    setIsUpdatingStatus(true);
    setLocalError(null);
    try {
      const res = await apiClient<{ success: boolean; submission: SalonFormSubmission }>(
        `/api/salon/forms/submissions/${activeSub._id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: 'signed' }),
        }
      );
      if (res?.success && res.submission) {
        setSyncedOverride({ id: res.submission._id, sub: res.submission });
        onStatusChangeRef.current?.(res.submission);
      }
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : 'Could not update consultation status');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const statusMeta = getFormSubmissionStatusMeta(activeSub.status, activeSub.hasAllergies);

  const submittedValue =
    activeSub.status === 'pending'
      ? 'Awaiting signature'
      : activeSub.submittedAt
      ? `${new Date(activeSub.submittedAt).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
        })}, ${new Date(activeSub.submittedAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}`
      : 'Today';

  const expiryShort = formatShortDate(activeSub.expiresAt);
  const validityNode =
    activeSub.status === 'pending' ? (
      <span className="text-amber-700 dark:text-amber-400 font-medium">6m after sign</span>
    ) : isExpired ? (
      <span className="text-rose-600 dark:text-rose-400 font-semibold">
        Expired{expiryShort ? ` (${expiryShort})` : ''}
      </span>
    ) : (
      <span className="text-slate-900 dark:text-zinc-100 font-medium">
        Valid{expiryShort ? ` · ${expiryShort}` : ' (6m)'}
      </span>
    );

  const hasAllergyNotice = Boolean(
    activeSub.hasAllergies || (activeSub.allergyDetails && activeSub.allergyDetails.length > 0)
  );

  const allergyValueNode = hasAllergyNotice ? (
    <span className="inline-flex items-start justify-end gap-1 font-semibold text-rose-700 dark:text-rose-300">
      <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
      <span>
        {activeSub.allergyDetails && activeSub.allergyDetails.length > 0
          ? activeSub.allergyDetails.join(', ')
          : 'Sensitivity flagged'}
      </span>
    </span>
  ) : (
    <span className="text-slate-600 dark:text-zinc-300 font-medium">None</span>
  );

  const totalDeclarations = answerEntries.length;
  const totalDeclPages = Math.max(1, Math.ceil(totalDeclarations / declarationsPageSize));
  const safeDeclPage = Math.min(Math.max(1, declarationsPage), totalDeclPages);
  const declStart = (safeDeclPage - 1) * declarationsPageSize;
  const pagedAnswers = answerEntries.slice(declStart, declStart + declarationsPageSize);

  const canResolveFlagged = activeSub.status === 'flagged' && Boolean(activeSub.signatureData);

  return (
    <div className="flex flex-col flex-initial min-h-0 w-full max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-var(--keyboard-inset,0px)-1rem)] lg:max-h-full overflow-hidden overscroll-contain pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] [[data-inspector-mode=sheet]_&]:pl-0 [[data-inspector-mode=sheet]_&]:pr-0">
      {/* Unified Header */}
      <div className="shrink-0 px-4 pt-3 pb-1.5 flex items-center justify-between gap-2 no-print">
        <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
          <h2 className="min-w-0">
            <SalonClientTierName
              name={activeSub.clientName}
              tier={resolvedTier}
              variant="drawer"
            />
          </h2>
          <span className={statusMeta.badgeClass}>
            {statusMeta.label}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close submission modal"
          className="tahoe-touch-target relative w-9 h-9 lg:w-8 lg:h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-white/70 dark:text-zinc-400 dark:hover:text-zinc-200 dark:hover:bg-white/10 transition shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 2-Tab Segmented Pill Bar */}
      <div className="px-4 pb-2 shrink-0 no-print">
        <SalonSegmentedControl<'overview' | 'declarations'>
          layoutId={`form-sub-tabs-${activeSub._id}`}
          ariaLabel="Submission record sections"
          compact={false}
          shape="rect"
          equalWidth={true}
          className="w-full"
          buttonClassName="text-[10.5px] sm:text-[11px] min-h-[38px] lg:min-h-0 truncate"
          value={detailsPage}
          onChange={(nextPage) => {
            if (nextPage === 'declarations') setDeclarationsPage(1);
            setDetailsPage(nextPage);
          }}
          options={[
            { value: 'overview', label: 'Overview' },
            { value: 'declarations', label: `Declarations & Sign (${totalDeclarations})` },
          ]}
        />
      </div>

      <MotionConfig reducedMotion="user">
        <AnimatePresence mode="wait" initial={false}>
          {detailsPage === 'declarations' ? (
            <motion.div
              key="declarations"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
              className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden"
            >
              {/* E-Signature Verification & Audit Strip */}
              <div className="shrink-0 px-4 pb-2">
                <div className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-slate-700 dark:text-zinc-200">
                      Client E-Signature Verification
                    </span>
                    {activeSub.signatureData ? (
                      <span className="text-slate-800 dark:text-zinc-200 font-semibold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        <span>Verified Consent Stamp</span>
                      </span>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-400 font-semibold">
                        Signature Pending
                      </span>
                    )}
                  </div>

                  <div className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-zinc-900/60 border border-slate-200/80 dark:border-white/10 flex items-center justify-center min-h-[54px] max-h-[66px]">
                    {activeSub.signatureData?.startsWith('data:image') ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={activeSub.signatureData}
                        alt="Client Signature"
                        className="max-h-12 max-w-full object-contain"
                      />
                    ) : activeSub.signatureData ? (
                      <div className="font-serif italic text-sm font-bold text-slate-900 dark:text-white truncate">
                        {activeSub.signatureData}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 w-full text-[11px] text-slate-500 dark:text-zinc-400">
                        <span className="truncate">Awaiting signature on client phone</span>
                        {typeof window !== 'undefined' && (
                          <button
                            type="button"
                            onClick={handleCopySigningLink}
                            className="no-print shrink-0 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.06] hover:bg-slate-100 dark:hover:bg-white/10 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedLink ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{copiedLink ? 'Phone Link Copied' : 'Copy Phone Signing Link'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    <span className="truncate">{formatCaptureDevice(activeSub.device)}</span>
                    <span className="shrink-0">Audit ID: #{activeSub._id.slice(-8).toUpperCase()}</span>
                  </div>
                </div>
              </div>

              {/* ResizeObserver-Paginated Declaration Answers */}
              <div
                ref={declarationsBodyRef}
                className="salon-print-sheet flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 py-1"
              >
                {totalDeclarations === 0 ? (
                  <div className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3.5 text-center text-xs text-slate-500 dark:text-zinc-400">
                    {activeSub.status === 'pending'
                      ? 'Awaiting client response via secure mobile link.'
                      : 'Standard consent declarations acknowledged and agreed by client.'}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {pagedAnswers.map(([key, val], idx) => {
                      const meta = fieldMetaMap.get(key);
                      const isAllergyYes = Boolean(
                        meta?.isAllergyTrigger &&
                          (val === true ||
                            (typeof val === 'string' &&
                              val.trim() !== '' &&
                              !/^(no|none|nil|n\/a|na|false|negative)$/i.test(val.trim())))
                      );
                      const questionNumber = declStart + idx + 1;
                      return (
                        <div
                          key={key}
                          className="rounded-xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 px-3 py-2 flex items-start justify-between gap-2.5 text-xs"
                        >
                          <div className="text-slate-700 dark:text-zinc-300 font-medium break-words min-w-0 leading-snug">
                            <span className="text-slate-400 dark:text-zinc-500 mr-1.5 tabular-nums">
                              {questionNumber}.
                            </span>
                            <span>{meta?.label || humanizeFormFieldKey(key)}</span>
                          </div>
                          <div className="font-semibold shrink-0 text-[11px]">
                            {typeof val === 'boolean' ? (
                              val ? (
                                <span
                                  className={
                                    isAllergyYes
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-teal-700 dark:text-teal-400'
                                  }
                                >
                                  {isAllergyYes ? 'YES · Alert' : 'YES'}
                                </span>
                              ) : (
                                <span className="text-slate-500 dark:text-zinc-400">NO</span>
                              )
                            ) : (
                              <span className="text-slate-900 dark:text-white break-words">
                                {String(val || '—')}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {totalDeclarations > declarationsPageSize && (
                <div className="shrink-0 px-4 py-2.5 flex items-center justify-end gap-2 no-print">
                  <SalonListPagination
                    totalItems={totalDeclarations}
                    currentPage={safeDeclPage}
                    pageSize={declarationsPageSize}
                    onPageChange={setDeclarationsPage}
                  />
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="overview"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
              className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden"
            >
              {/* Page 1 Body: Overview Card + Encrypted Vault Notice */}
              <div
                data-testid="submission-overview-body"
                className="salon-print-sheet flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pt-1 pb-4 lg:py-1 space-y-2"
              >
                <SalonInspectorOverviewCard title="Submission Overview">
                  <SalonInspectorKvRow label="Client Name" value={activeSub.clientName} emphasis />
                  <SalonInspectorKvRow label="Form" value={activeSub.formTitle} />
                  <SalonInspectorKvRow label="Category" value={activeSub.category} />
                  <SalonInspectorKvRow
                    label="Phone"
                    tabular
                    value={
                      <a
                        href={`tel:${activeSub.clientPhone.replace(/\s+/g, '')}`}
                        className="font-medium text-slate-800 dark:text-zinc-200 hover:underline tabular-nums transition"
                      >
                        {activeSub.clientPhone}
                      </a>
                    }
                  />
                  <SalonInspectorKvRow
                    label="Email"
                    value={
                      activeSub.clientEmail?.trim() ? (
                        <a
                          href={`mailto:${activeSub.clientEmail.trim()}`}
                          className="font-medium text-slate-800 dark:text-zinc-200 hover:underline break-all transition"
                        >
                          {activeSub.clientEmail.trim()}
                        </a>
                      ) : undefined
                    }
                  />
                  <SalonInspectorKvRow
                    label="Membership Tier"
                    value={resolvedTier && resolvedTier !== 'None' ? resolvedTier : 'Standard'}
                  />
                  <SalonInspectorKvRow label="Stylist" value={activeSub.stylistName} />
                  <SalonInspectorKvRow label="Submitted" value={submittedValue} tabular />
                  <SalonInspectorKvRow label="Validity" value={validityNode} tabular />
                  <SalonInspectorKvRow
                    label="Patch Test"
                    value={activeSub.patchTestDate ? `${activeSub.patchTestDate} | Verified` : undefined}
                    tabular
                  />
                  <SalonInspectorKvRow label="Allergies" value={allergyValueNode} />
                  <SalonInspectorKvRow
                    label="Signature"
                    value={
                      activeSub.signatureData ? (
                        <span className="text-slate-900 dark:text-zinc-100 font-medium">
                          Verified Consent Stamp
                        </span>
                      ) : (
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          Signature Pending
                        </span>
                      )
                    }
                  />
                  <SalonInspectorKvRow
                    label="Audit ID"
                    value={`#${activeSub._id.slice(-8).toUpperCase()}`}
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Captured Via"
                    value={formatCaptureDevice(activeSub.device)}
                  />
                  <SalonInspectorKvRow label="Notes" value={activeSub.notes?.trim() || undefined} />
                </SalonInspectorOverviewCard>

                <div className="px-1 text-[11px] text-slate-500 dark:text-zinc-400">
                  Encrypted in Salon Records Vault
                </div>

                {localError && (
                  <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                    {localError}
                  </div>
                )}
              </div>

              {/* Resolve Footer (Only shown for Flagged records requiring sign-off approval) */}
              {canResolveFlagged && (
                <div className="shrink-0 px-4 pt-2 pb-3 sm:pb-4 lg:pb-3 bg-transparent no-print">
                  <button
                    type="button"
                    disabled={isUpdatingStatus}
                    onClick={handleApproveOrResolve}
                    title="Resolve & Approve"
                    className="tahoe-touch-target w-full min-h-[40px] md:min-h-0 md:h-9 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {isUpdatingStatus ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>Resolve &amp; Approve</span>
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </MotionConfig>
    </div>
  );
};
