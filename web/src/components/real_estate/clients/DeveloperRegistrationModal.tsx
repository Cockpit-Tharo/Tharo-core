'use client';

import React, { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, AlertTriangle, ExternalLink, Loader2 } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { DeveloperRegistration, RealEstateLead } from '@/types/realEstate';
import { ReModal } from '../shared/RealEstatePrimitives';
import { ReSelect } from '../shared/ReSelect';
import { extractErrorMessage } from '../shared/realEstateUtils';
import {
  CLEAN_BTN_PRIMARY,
  CLEAN_BTN_SECONDARY,
  CLEAN_INPUT_CLASS,
  FIELD_LABEL_CLASS,
  formatShortDateTime
} from './clientHelpers';

interface DeveloperRegistrationModalProps {
  open: boolean;
  lead: RealEstateLead | null;
  vertical?: 'developer_os' | 'broker_os';
  defaultPartnerName?: string;
  onClose: () => void;
  onRegistered: (updatedLead: RealEstateLead) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const DeveloperRegistrationModal: React.FC<DeveloperRegistrationModalProps> = ({
  open,
  lead,
  vertical = 'broker_os',
  defaultPartnerName,
  onClose,
  onRegistered,
  onNotify
}) => {
  const [developerName, setDeveloperName] = useState('');
  const [projectName, setProjectName] = useState('');
  const [validityDays, setValidityDays] = useState('45');
  const [submittedVia, setSubmittedVia] = useState<'Tharo Developer Portal' | 'WhatsApp' | 'Email / Portal'>(
    'Tharo Developer Portal'
  );
  const [channelPartnerName, setChannelPartnerName] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{
    registration: DeveloperRegistration;
    conflict: boolean;
    whatsappRegistrationUrl: string;
  } | null>(null);

  const leadId = lead?._id || '';

  useEffect(() => {
    if (!open || !leadId) return;
    const t = setTimeout(() => {
      setDeveloperName('Skyline Infrastructure & Developments');
      setProjectName(lead?.interestedProject || 'Skyline Elysium Towers');
      setValidityDays('45');
      setSubmittedVia('Tharo Developer Portal');
      setChannelPartnerName(lead?.channelPartnerName || defaultPartnerName || lead?.assignedAgentName || '');
      setNotes('');
      setResult(null);
    }, 0);
    return () => clearTimeout(t);
  }, [open, leadId, lead?.interestedProject, lead?.channelPartnerName, lead?.assignedAgentName, defaultPartnerName]);

  if (!lead) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!developerName.trim() || !projectName.trim()) {
      onNotify('Developer name and project name are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await apiClient(`/api/real-estate/leads/${lead._id}/registrations`, {
        method: 'POST',
        headers: { 'x-active-vertical': vertical },
        body: JSON.stringify({
          developerName: developerName.trim(),
          projectName: projectName.trim(),
          validityDays: Number(validityDays || 45),
          submittedVia,
          channelPartnerName: channelPartnerName.trim() || undefined,
          notes: notes.trim() || undefined
        })
      });
      if (res?.lead) {
        onRegistered(res.lead as RealEstateLead);
      }
      if (res?.registration) {
        setResult({
          registration: res.registration as DeveloperRegistration,
          conflict: Boolean(res.conflict),
          whatsappRegistrationUrl: String(res.whatsappRegistrationUrl || '')
        });
      }
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      onNotify(
        res?.conflict
          ? 'Registration flagged as duplicate conflict against existing claim.'
          : `Lead tagged with ${developerName.trim()} (${res?.registration?.registrationCode || 'Verified'}).`,
        res?.conflict ? 'info' : 'success'
      );
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not register lead with developer.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ReModal
      open={open}
      onClose={onClose}
      title={`Register Buyer with Developer · ${lead.name}`}
      subtitle={`${lead.phone} · Time-stamped First-to-Register dedupe and protection countdown`}
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className={CLEAN_BTN_SECONDARY}>
            {result ? 'Done' : 'Cancel'}
          </button>
          {!result && (
            <button type="submit" form="dev-reg-form" disabled={saving} className={CLEAN_BTN_PRIMARY}>
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              <span>Generate Lead Registration</span>
            </button>
          )}
        </div>
      }
    >
      <form id="dev-reg-form" onSubmit={handleSubmit} className="space-y-3.5 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={FIELD_LABEL_CLASS}>Developer / Builder Firm *</label>
            <input
              type="text"
              required
              value={developerName}
              onChange={(e) => setDeveloperName(e.target.value)}
              placeholder="e.g. Lodha Group, Skyline Developers"
              className={CLEAN_INPUT_CLASS}
            />
          </div>
          <div>
            <label className={FIELD_LABEL_CLASS}>Project Name *</label>
            <input
              type="text"
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. Skyline Elysium Towers"
              className={CLEAN_INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={FIELD_LABEL_CLASS}>Protection Window (Days)</label>
            <div className="flex items-center gap-1.5">
              {['30', '45', '60', '90'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setValidityDays(d)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                    validityDays === d
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white dark:bg-[#1a1a20] border-slate-200 dark:border-white/[0.1] text-slate-700 dark:text-zinc-200'
                  }`}
                >
                  {d}d
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={365}
                value={validityDays}
                onChange={(e) => setValidityDays(e.target.value)}
                className="w-16 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0d0e11] border border-slate-200 dark:border-white/[0.1] text-center tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className={FIELD_LABEL_CLASS}>Submission Channel</label>
            <ReSelect
              ariaLabel="Submission Channel"
              value={submittedVia}
              onChange={(val) =>
                setSubmittedVia(
                  val as 'Tharo Developer Portal' | 'WhatsApp' | 'Email / Portal'
                )
              }
              options={[
                { value: 'Tharo Developer Portal', label: 'Tharo Developer Portal' },
                { value: 'WhatsApp', label: 'WhatsApp' },
                { value: 'Email / Portal', label: 'Email / External Portal' }
              ]}
              triggerClassName={CLEAN_INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label className={FIELD_LABEL_CLASS}>Submitting CP / Advisor Name</label>
          <input
            type="text"
            value={channelPartnerName}
            onChange={(e) => setChannelPartnerName(e.target.value)}
            placeholder="Agency or advisor name on tag certificate"
            className={CLEAN_INPUT_CLASS}
          />
        </div>

        <div>
          <label className={FIELD_LABEL_CLASS}>Visit / Configuration Notes (Optional)</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Preferred floor, budget slab or expected walk-in date"
            className={CLEAN_INPUT_CLASS}
          />
        </div>

        {result && (
          <div
            className={`p-3.5 rounded-xl border space-y-2 ${
              result.conflict
                ? 'border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-500/40 text-amber-900 dark:text-amber-200'
                : 'border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span className="flex items-center gap-1.5">
                {result.conflict ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                )}
                <span>{result.registration.status}</span>
              </span>
              <span className="tabular-nums text-[11px]">{result.registration.registrationCode}</span>
            </div>
            <div className="text-[11px] space-y-0.5">
              <div>
                Valid until {formatShortDateTime(result.registration.expiresAt)} · Ref{' '}
                {result.registration.acknowledgementRef}
              </div>
              {result.registration.conflictReason && <div>{result.registration.conflictReason}</div>}
            </div>
            {result.whatsappRegistrationUrl && (
              <a
                href={result.whatsappRegistrationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline pt-1"
              >
                <span>Send Time-Stamped Registration Proof on WhatsApp</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}
      </form>
    </ReModal>
  );
};
