'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateLead } from '@/types/realEstate';
import {
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN,
} from './BrokerTahoePrimitives';
import { ReConfirmDialog } from '../shared/RealEstatePrimitives';
import { ReSelect } from '../shared/ReSelect';
import { extractErrorMessage } from '../shared/realEstateUtils';

export interface BrokerBuyerRequirement {
  _id: string;
  leadId: string;
  contactName: string;
  contactPhone: string;
  title: string;
  intent: 'Buy' | 'Rent' | 'Invest';
  propertyTypes: string[];
  bhkConfig?: string;
  budgetMin: number;
  budgetMax: number;
  currency: 'INR';
  preferredLocations: string[];
  preferredCity?: string;
  possessionTimeline:
    | 'Immediate'
    | 'Within 6 Months'
    | 'Within 1 Year'
    | '1-3 Years'
    | 'Under Construction'
    | 'Flexible';
  fundingMode: 'Home Loan' | 'Self Funded' | 'Loan + Self' | 'Investor / Syndicate';
  urgency: 'Hot' | 'Warm' | 'Exploratory';
  status: 'Active' | 'Matched' | 'Visited' | 'Closed' | 'Paused';
  assignedAgentName?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface BrokerCpTagLogEntry {
  action: string;
  actor: string;
  note: string;
  createdAt: string;
}

export interface BrokerCpTag {
  _id: string;
  tagCode: string;
  leadId: string;
  leadName: string;
  leadPhone: string;
  normalizedPhone: string;
  developerName: string;
  projectId?: string;
  projectName: string;
  subBrokerId?: string;
  subBrokerName?: string;
  assignedAgentName?: string;
  taggedAt: string;
  validityDays: number;
  expiresAt: string;
  status: 'Active' | 'Expiring Soon' | 'Expired' | 'Disputed' | 'Converted';
  effectiveStatus?: 'Active' | 'Expiring Soon' | 'Expired' | 'Disputed' | 'Converted';
  daysRemaining?: number;
  proofChannel: 'Developer Portal' | 'WhatsApp' | 'Email' | 'Walk-in Slip';
  acknowledgementRef?: string;
  proofNote?: string;
  hasConflict: boolean;
  conflictReason?: string;
  conflictResolutionNote?: string;
  conflictResolvedAt?: string;
  resolutionLog?: BrokerCpTagLogEntry[];
}

export interface BrokerSubBroker {
  _id: string;
  subBrokerCode: string;
  agencyName: string;
  contactPerson: string;
  phone: string;
  email?: string;
  reraNumber?: string;
  panNumber?: string;
  gstin?: string;
  tdsSection: '194H' | '194M';
  defaultSplitPct: number;
  kycStatus: 'Verified' | 'Pending Review' | 'Suspended';
  active: boolean;
  notes?: string;
  createdAt?: string;
}

export interface BrokerDeveloperSummary {
  developerName: string;
  spocName?: string;
  spocPhone?: string;
  cities: string[];
  projectCount: number;
  projects: string[];
  mandateCount: number;
  avgCommissionPct: number;
  activeTagsCount: number;
  disputedTagsCount: number;
}

export interface BrokerDuplicateCollision {
  normalizedPhone: string;
  displayPhone: string;
  agents: string[];
  leads: Array<{
    _id: string;
    name: string;
    phone: string;
    assignedAgentName: string;
    channelPartnerName?: string;
    interestedProject?: string;
    stage?: string;
    createdAt?: string;
  }>;
}

export interface BrokerClientsSummaryMetrics {
  totalLeads: number;
  activeRequirements: number;
  hotRequirements: number;
  activeCpTags: number;
  expiringCpTags7d: number;
  expiredCpTags: number;
  openConflicts: number;
  disputedTags: number;
  duplicatePhoneConflicts: number;
  subBrokersCount: number;
  developersCount: number;
}

export function formatInrCompact(amount?: number | null): string {
  const n = Number(amount || 0);
  if (!Number.isFinite(n) || n <= 0) return '₹0';
  if (n >= 10000000) {
    const cr = n / 10000000;
    return `₹${cr % 1 === 0 ? cr.toFixed(0) : cr.toFixed(2)} Cr`;
  }
  if (n >= 100000) {
    const lac = n / 100000;
    return `₹${lac % 1 === 0 ? lac.toFixed(0) : lac.toFixed(1)} L`;
  }
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function formatInrRange(min?: number, max?: number): string {
  const a = Number(min || 0);
  const b = Number(max || 0);
  if (a <= 0 && b <= 0) return 'Budget TBD';
  if (a > 0 && b > 0 && a !== b) return `${formatInrCompact(a)} – ${formatInrCompact(b)}`;
  return formatInrCompact(Math.max(a, b));
}

export function formatShortDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

const SLATE_CARD =
  'p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10';

const CALM_BANNER =
  'px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-[11.5px] leading-snug';

// ── 1. Add / Edit Buyer Requirement Panel ────────────────────────────────────

export const RequirementFormPanel: React.FC<{
  initial?: BrokerBuyerRequirement | null;
  leads: Array<Pick<RealEstateLead, '_id' | 'name' | 'phone' | 'assignedAgentName'>>;
  presetLeadId?: string;
  onClose: () => void;
  onSaved: (req: BrokerBuyerRequirement) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ initial, leads, presetLeadId, onClose, onSaved, onNotify }) => {
  const isEdit = Boolean(initial?._id);
  const [leadId, setLeadId] = useState(initial?.leadId || presetLeadId || leads[0]?._id || '');
  const [title, setTitle] = useState(initial?.title || '');
  const [intent, setIntent] = useState<'Buy' | 'Rent' | 'Invest'>(initial?.intent || 'Buy');
  const [bhkConfig, setBhkConfig] = useState(initial?.bhkConfig || '3 BHK');
  const [propertyType, setPropertyType] = useState(initial?.propertyTypes?.[0] || 'Apartment');
  const [budgetMin, setBudgetMin] = useState(String(initial?.budgetMin ?? 15000000));
  const [budgetMax, setBudgetMax] = useState(String(initial?.budgetMax ?? 25000000));
  const [preferredLocations, setPreferredLocations] = useState(
    (initial?.preferredLocations || []).join(', ')
  );
  const [preferredCity, setPreferredCity] = useState(initial?.preferredCity || 'Mumbai');
  const [possessionTimeline, setPossessionTimeline] = useState<
    BrokerBuyerRequirement['possessionTimeline']
  >(initial?.possessionTimeline || 'Within 1 Year');
  const [fundingMode, setFundingMode] = useState<BrokerBuyerRequirement['fundingMode']>(
    initial?.fundingMode || 'Loan + Self'
  );
  const [urgency, setUrgency] = useState<BrokerBuyerRequirement['urgency']>(
    initial?.urgency || 'Warm'
  );
  const [status, setStatus] = useState<BrokerBuyerRequirement['status']>(
    initial?.status || 'Active'
  );
  const [notes, setNotes] = useState(initial?.notes || '');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const leadOptions = useMemo(
    () =>
      leads.map((l) => ({
        value: l._id,
        label: `${l.name} (${l.phone})`,
      })),
    [leads]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    if (!isEdit && !leadId) {
      setValidationError('Select a linked contact or lead before saving.');
      return;
    }
    const minVal = Number(budgetMin || 0);
    const maxVal = Number(budgetMax || 0);
    if (minVal < 0 || maxVal < 0) {
      setValidationError('Budget values cannot be negative.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        leadId,
        title: title.trim() || undefined,
        intent,
        bhkConfig,
        propertyTypes: [propertyType],
        budgetMin: minVal,
        budgetMax: Math.max(minVal, maxVal),
        preferredLocations: preferredLocations
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        preferredCity: preferredCity.trim() || undefined,
        possessionTimeline,
        fundingMode,
        urgency,
        status,
        notes: notes.trim() || undefined,
      };
      const res = await apiClient<{ requirement?: BrokerBuyerRequirement }>(
        isEdit
          ? `/api/real-estate/broker/front-office/requirements/${initial!._id}`
          : '/api/real-estate/broker/front-office/requirements',
        {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        }
      );
      if (res?.requirement) {
        onSaved(res.requirement);
        onNotify(isEdit ? 'Buyer requirement updated.' : 'Buyer requirement added.');
      }
    } catch (err: unknown) {
      setValidationError(extractErrorMessage(err, 'Could not save requirement.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-4 pt-3.5 pb-2 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-[14px] font-bold text-slate-900 dark:text-white leading-snug">
            {isEdit ? 'Edit Buyer Requirement' : 'New Buyer Requirement'}
          </h3>
          <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
            Attach multiple purchase or rental briefs to one contact
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 px-4 pb-3 overflow-y-auto overscroll-contain space-y-3">
        {validationError && <div className={CALM_BANNER}>{validationError}</div>}

        {!isEdit && (
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Linked Contact / Lead</label>
            {leadOptions.length > 0 ? (
              <ReSelect
                value={leadId}
                onChange={setLeadId}
                options={leadOptions}
                ariaLabel="Linked Contact"
              />
            ) : (
              <div className={CALM_BANNER}>
                No leads found yet. Create a lead in the Leads tab first.
              </div>
            )}
          </div>
        )}

        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Brief Title (optional — auto-fills if blank)</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. 3 BHK sea-facing in Worli"
            className={CP_INPUT}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Intent</label>
            <ReSelect
              value={intent}
              onChange={(v) => setIntent(v as 'Buy' | 'Rent' | 'Invest')}
              options={[
                { value: 'Buy', label: 'Buy (End-use)' },
                { value: 'Invest', label: 'Invest' },
                { value: 'Rent', label: 'Rent / Lease' },
              ]}
              ariaLabel="Requirement intent"
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Urgency</label>
            <ReSelect
              value={urgency}
              onChange={(v) => setUrgency(v as BrokerBuyerRequirement['urgency'])}
              options={[
                { value: 'Hot', label: 'Hot (Immediate)' },
                { value: 'Warm', label: 'Warm' },
                { value: 'Exploratory', label: 'Exploratory' },
              ]}
              ariaLabel="Urgency"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Configuration</label>
            <ReSelect
              value={bhkConfig}
              onChange={setBhkConfig}
              options={[
                { value: '1 BHK', label: '1 BHK' },
                { value: '2 BHK', label: '2 BHK' },
                { value: '3 BHK', label: '3 BHK' },
                { value: '4 BHK', label: '4 BHK' },
                { value: '4+ BHK', label: '4+ BHK / Duplex' },
                { value: 'Studio', label: 'Studio' },
                { value: 'Plot / Land', label: 'Plot / Land' },
                { value: 'Office / Retail', label: 'Office / Retail' },
              ]}
              ariaLabel="Configuration"
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Property Type</label>
            <ReSelect
              value={propertyType}
              onChange={setPropertyType}
              options={[
                { value: 'Apartment', label: 'Apartment' },
                { value: 'Villa', label: 'Villa / Row House' },
                { value: 'Penthouse', label: 'Penthouse' },
                { value: 'Commercial Office', label: 'Commercial Office' },
                { value: 'Retail Shop', label: 'Retail Shop' },
                { value: 'Plot', label: 'Plot' },
              ]}
              ariaLabel="Property type"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Min Budget (₹)</label>
            <input
              type="number"
              min={0}
              step={500000}
              value={budgetMin}
              onChange={(e) => setBudgetMin(e.target.value)}
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Max Budget (₹)</label>
            <input
              type="number"
              min={0}
              step={500000}
              value={budgetMax}
              onChange={(e) => setBudgetMax(e.target.value)}
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>
        </div>
        <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
          Band Preview: {formatInrRange(Number(budgetMin || 0), Number(budgetMax || 0))}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Preferred City</label>
            <input
              type="text"
              value={preferredCity}
              onChange={(e) => setPreferredCity(e.target.value)}
              placeholder="Mumbai / Bengaluru / Pune"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Status</label>
            <ReSelect
              value={status}
              onChange={(v) => setStatus(v as BrokerBuyerRequirement['status'])}
              options={[
                { value: 'Active', label: 'Active' },
                { value: 'Matched', label: 'Matched' },
                { value: 'Visited', label: 'Visited' },
                { value: 'Closed', label: 'Closed' },
                { value: 'Paused', label: 'Paused' },
              ]}
              ariaLabel="Requirement status"
            />
          </div>
        </div>

        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Micro-Markets (comma separated)</label>
          <input
            type="text"
            value={preferredLocations}
            onChange={(e) => setPreferredLocations(e.target.value)}
            placeholder="Worli, Prabhadevi, Lower Parel"
            className={CP_INPUT}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Possession</label>
            <ReSelect
              value={possessionTimeline}
              onChange={(v) =>
                setPossessionTimeline(v as BrokerBuyerRequirement['possessionTimeline'])
              }
              options={[
                { value: 'Immediate', label: 'Immediate / Ready' },
                { value: 'Within 6 Months', label: 'Within 6 Months' },
                { value: 'Within 1 Year', label: 'Within 1 Year' },
                { value: '1-3 Years', label: '1–3 Years' },
                { value: 'Under Construction', label: 'Under Construction' },
                { value: 'Flexible', label: 'Flexible' },
              ]}
              ariaLabel="Possession timeline"
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Funding Mode</label>
            <ReSelect
              value={fundingMode}
              onChange={(v) => setFundingMode(v as BrokerBuyerRequirement['fundingMode'])}
              options={[
                { value: 'Loan + Self', label: 'Loan + Self' },
                { value: 'Home Loan', label: 'Home Loan' },
                { value: 'Self Funded', label: 'Self Funded' },
                { value: 'Investor / Syndicate', label: 'Investor / Syndicate' },
              ]}
              ariaLabel="Funding mode"
            />
          </div>
        </div>

        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Specific Preferences / Notes</label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="East-facing entrance, high floor, 2 covered parkings, Vastu compliant"
            className={`${CP_INPUT} resize-none`}
          />
        </div>
      </div>

      <div className="px-4 py-3 flex items-center justify-end gap-2 shrink-0">
        <button type="button" onClick={onClose} className={CP_SECONDARY_BTN}>
          Cancel
        </button>
        <button type="submit" disabled={saving || (!isEdit && !leadId)} className={CP_PRIMARY_BTN}>
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{isEdit ? 'Save Changes' : 'Save Requirement'}</span>
        </button>
      </div>
    </form>
  );
};

// ── 2. Requirement Detail Panel ──────────────────────────────────────────────

export const RequirementDetailPanel: React.FC<{
  requirement: BrokerBuyerRequirement;
  onClose: () => void;
  onEdit: () => void;
  onUpdated: (req: BrokerBuyerRequirement) => void;
  onDeleted: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ requirement, onClose, onEdit, onUpdated, onDeleted, onNotify }) => {
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [deleteAnchor, setDeleteAnchor] = useState<HTMLElement | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleStatusChange = async (nextStatus: string) => {
    setUpdatingStatus(true);
    try {
      const res = await apiClient<{ requirement?: BrokerBuyerRequirement }>(
        `/api/real-estate/broker/front-office/requirements/${requirement._id}`,
        {
          method: 'PUT',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      if (res?.requirement) {
        onUpdated(res.requirement);
        onNotify(`Requirement marked ${nextStatus}.`);
      }
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not update status.'), 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await apiClient(`/api/real-estate/broker/front-office/requirements/${requirement._id}`, {
        method: 'DELETE',
      });
      setDeleteAnchor(null);
      onDeleted(requirement._id);
      onNotify('Requirement removed.');
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not delete requirement.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-[14px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
            {requirement.title}
          </h3>
          <div className="text-[11.5px] text-slate-600 dark:text-zinc-400 mt-0.5 tabular-nums whitespace-normal break-words">
            {requirement.contactName} · {requirement.contactPhone}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 px-4 pb-4 overflow-y-auto overscroll-contain space-y-3 text-xs">
        <div className={SLATE_CARD}>
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
              Requirement Status
            </span>
            <div className="w-36">
              <ReSelect
                value={requirement.status}
                onChange={(v) => void handleStatusChange(v)}
                disabled={updatingStatus}
                options={[
                  { value: 'Active', label: 'Active' },
                  { value: 'Matched', label: 'Matched' },
                  { value: 'Visited', label: 'Visited' },
                  { value: 'Closed', label: 'Closed' },
                  { value: 'Paused', label: 'Paused' },
                ]}
                ariaLabel="Requirement status"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.08]">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Budget Range</div>
              <div className="font-semibold text-slate-900 dark:text-zinc-100 tabular-nums mt-0.5">
                {formatInrRange(requirement.budgetMin, requirement.budgetMax)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Intent &amp; Urgency</div>
              <div className="font-semibold text-slate-900 dark:text-zinc-100 mt-0.5">
                {requirement.intent} · {requirement.urgency}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Configuration</div>
              <div className="font-medium text-slate-800 dark:text-zinc-200 mt-0.5">
                {requirement.bhkConfig || 'Any'} · {(requirement.propertyTypes || []).join(', ') || 'Residential'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Possession &amp; Funding</div>
              <div className="font-medium text-slate-800 dark:text-zinc-200 mt-0.5">
                {requirement.possessionTimeline} · {requirement.fundingMode}
              </div>
            </div>
          </div>
        </div>

        <div className={SLATE_CARD}>
          <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 mb-1.5">
            Preferred Locations
          </div>
          <div className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words leading-relaxed">
            {requirement.preferredLocations?.length > 0
              ? requirement.preferredLocations.join(', ')
              : 'Open to suggestions'}
            {requirement.preferredCity ? ` (${requirement.preferredCity})` : ''}
          </div>
          {requirement.assignedAgentName && (
            <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.08] text-[11.5px] text-slate-600 dark:text-zinc-400">
              Assigned Advisor:{' '}
              <span className="font-semibold text-slate-900 dark:text-zinc-100">
                {requirement.assignedAgentName}
              </span>
            </div>
          )}
        </div>

        {requirement.notes && (
          <div className={SLATE_CARD}>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 mb-1">
              Buyer Preferences &amp; Notes
            </div>
            <p className="text-slate-700 dark:text-zinc-300 whitespace-normal break-words leading-relaxed max-h-24 overflow-y-auto">
              {requirement.notes}
            </p>
          </div>
        )}
      </div>

      <div className="px-4 py-3 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={(e) => setDeleteAnchor(e.currentTarget)}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete</span>
        </button>
        <button type="button" onClick={onEdit} className={CP_PRIMARY_BTN}>
          <span>Edit Brief</span>
        </button>
      </div>

      <ReConfirmDialog
        open={Boolean(deleteAnchor)}
        anchorEl={deleteAnchor}
        title="Delete Buyer Requirement"
        description={`Remove "${requirement.title}" for ${requirement.contactName}? This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onCancel={() => setDeleteAnchor(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
};

// ── 3. Register New CP Tag Panel ─────────────────────────────────────────────

export const CpTagFormPanel: React.FC<{
  leads: Array<Pick<RealEstateLead, '_id' | 'name' | 'phone' | 'interestedProject'>>;
  developers: BrokerDeveloperSummary[];
  subBrokers: BrokerSubBroker[];
  presetLeadId?: string;
  onClose: () => void;
  onCreated: (tag: BrokerCpTag, conflictDetected: boolean) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ leads, developers, subBrokers, presetLeadId, onClose, onCreated, onNotify }) => {
  const [leadId, setLeadId] = useState(presetLeadId || leads[0]?._id || '');
  const [developerName, setDeveloperName] = useState(developers[0]?.developerName || '');
  const [projectName, setProjectName] = useState(
    leads.find((l) => l._id === (presetLeadId || leads[0]?._id))?.interestedProject || ''
  );
  const [validityDays, setValidityDays] = useState('45');
  const [proofChannel, setProofChannel] = useState<BrokerCpTag['proofChannel']>('Developer Portal');
  const [acknowledgementRef, setAcknowledgementRef] = useState('');
  const [subBrokerId, setSubBrokerId] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const leadOptions = useMemo(
    () => leads.map((l) => ({ value: l._id, label: `${l.name} (${l.phone})` })),
    [leads]
  );

  const subBrokerOptions = useMemo(
    () => [
      { value: '', label: 'Direct Desk (No Sub-Broker)' },
      ...subBrokers.map((sb) => ({
        value: sb._id,
        label: `${sb.agencyName} (${sb.defaultSplitPct}% split)`,
      })),
    ],
    [subBrokers]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    if (!leadId) {
      setValidationError('Select a lead to register with the developer.');
      return;
    }
    if (!developerName.trim() || !projectName.trim()) {
      setValidationError('Developer name and project name are required.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiClient<{ tag?: BrokerCpTag; conflictDetected?: boolean }>(
        '/api/real-estate/broker/front-office/cp-tags',
        {
          method: 'POST',
          body: JSON.stringify({
            leadId,
            developerName: developerName.trim(),
            projectName: projectName.trim(),
            validityDays: Number(validityDays || 45),
            proofChannel,
            acknowledgementRef: acknowledgementRef.trim() || undefined,
            subBrokerId: subBrokerId || undefined,
            proofNote: proofNote.trim() || undefined,
          }),
        }
      );
      if (res?.tag) {
        onCreated(res.tag, Boolean(res.conflictDetected));
        onNotify(
          res.conflictDetected
            ? 'CP Tag saved — overlapping claim conflict flagged for review.'
            : `CP Tag ${res.tag.tagCode} registered with ${res.tag.developerName}.`,
          res.conflictDetected ? 'info' : 'success'
        );
      }
    } catch (err: unknown) {
      setValidationError(extractErrorMessage(err, 'Could not register CP Tag.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-4 pt-3.5 pb-2 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-[14px] font-bold text-slate-900 dark:text-white leading-snug">
            Register Developer CP Tag
          </h3>
          <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
            Protect brokerage lock-in window &amp; auto-check duplicate claims
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 px-4 pb-3 overflow-y-auto overscroll-contain space-y-3">
        {validationError && <div className={CALM_BANNER}>{validationError}</div>}

        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Buyer Lead</label>
          {leadOptions.length > 0 ? (
            <ReSelect
              value={leadId}
              onChange={(val) => {
                setLeadId(val);
                const found = leads.find((l) => l._id === val);
                if (found?.interestedProject && !projectName) {
                  setProjectName(found.interestedProject);
                }
              }}
              options={leadOptions}
              ariaLabel="Buyer Lead"
            />
          ) : (
            <div className={CALM_BANNER}>Create a lead in the Leads tab first.</div>
          )}
        </div>

        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Developer / Builder Name</label>
          <input
            type="text"
            value={developerName}
            onChange={(e) => setDeveloperName(e.target.value)}
            placeholder="e.g. Lodha Group, Prestige, Godrej Properties"
            className={CP_INPUT}
          />
          {developers.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {developers.slice(0, 4).map((d) => (
                <button
                  key={d.developerName}
                  type="button"
                  onClick={() => setDeveloperName(d.developerName)}
                  className="px-2 py-0.5 rounded-lg text-[11px] font-medium bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:border-slate-400 transition cursor-pointer"
                >
                  {d.developerName}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Project Name</label>
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="e.g. Lodha World One / Prestige Lakeside"
            className={CP_INPUT}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Tag Validity</label>
            <ReSelect
              value={validityDays}
              onChange={setValidityDays}
              options={[
                { value: '30', label: '30 Days' },
                { value: '45', label: '45 Days (Standard)' },
                { value: '60', label: '60 Days' },
                { value: '90', label: '90 Days' },
              ]}
              ariaLabel="Tag validity days"
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Proof Channel</label>
            <ReSelect
              value={proofChannel}
              onChange={(v) => setProofChannel(v as BrokerCpTag['proofChannel'])}
              options={[
                { value: 'Developer Portal', label: 'Developer Portal' },
                { value: 'WhatsApp', label: 'WhatsApp' },
                { value: 'Email', label: 'Email' },
                { value: 'Walk-in Slip', label: 'Walk-in Slip' },
              ]}
              ariaLabel="Proof channel"
            />
          </div>
        </div>

        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Sub-Broker Attribution (optional)</label>
          <ReSelect
            value={subBrokerId}
            onChange={setSubBrokerId}
            options={subBrokerOptions}
            ariaLabel="Sub-broker attribution"
          />
        </div>

        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Developer Acknowledgement Ref / Ticket ID</label>
          <input
            type="text"
            value={acknowledgementRef}
            onChange={(e) => setAcknowledgementRef(e.target.value)}
            placeholder="e.g. LODHA-CP-99214"
            className={`${CP_INPUT} tabular-nums`}
          />
        </div>

        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Proof Notes</label>
          <textarea
            rows={2}
            value={proofNote}
            onChange={(e) => setProofNote(e.target.value)}
            placeholder="Shared WhatsApp screenshot with builder sourcing manager"
            className={`${CP_INPUT} resize-none`}
          />
        </div>
      </div>

      <div className="px-4 py-3 flex items-center justify-end gap-2 shrink-0">
        <button type="button" onClick={onClose} className={CP_SECONDARY_BTN}>
          Cancel
        </button>
        <button type="submit" disabled={saving || !leadId} className={CP_PRIMARY_BTN}>
          {saving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5" />
          )}
          <span>Register CP Tag</span>
        </button>
      </div>
    </form>
  );
};

// ── 4. CP Tag & Conflict Resolution Inspector ────────────────────────────────

export const CpTagDetailPanel: React.FC<{
  tag: BrokerCpTag;
  onClose: () => void;
  onUpdated: (tag: BrokerCpTag) => void;
  onDeleted: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ tag, onClose, onUpdated, onDeleted, onNotify }) => {
  const [resolutionNote, setResolutionNote] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [deleteAnchor, setDeleteAnchor] = useState<HTMLElement | null>(null);

  const effectiveStatus = tag.effectiveStatus || tag.status;
  const daysRemaining = tag.daysRemaining ?? 0;

  const runPatch = async (payload: Record<string, unknown>, label: string, successMsg: string) => {
    setBusyAction(label);
    try {
      const res = await apiClient<{ tag?: BrokerCpTag }>(
        `/api/real-estate/broker/front-office/cp-tags/${tag._id}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      );
      if (res?.tag) {
        onUpdated(res.tag);
        onNotify(successMsg);
        if (label === 'resolve') setResolutionNote('');
      }
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Action failed.'), 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDelete = async () => {
    setBusyAction('delete');
    try {
      await apiClient(`/api/real-estate/broker/front-office/cp-tags/${tag._id}`, {
        method: 'DELETE',
      });
      setDeleteAnchor(null);
      onDeleted(tag._id);
      onNotify('CP Tag removed.');
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not delete CP tag.'), 'error');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-[14px] font-bold text-slate-900 dark:text-white tabular-nums">
              {tag.tagCode}
            </h3>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                effectiveStatus === 'Disputed'
                  ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                  : effectiveStatus === 'Expiring Soon'
                  ? 'bg-amber-500/12 text-amber-800 dark:text-amber-300'
                  : effectiveStatus === 'Expired'
                  ? 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-zinc-400'
                  : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {effectiveStatus}
            </span>
          </div>
          <p className="text-[11.5px] text-slate-600 dark:text-zinc-400 mt-0.5 whitespace-normal break-words">
            {tag.developerName} · {tag.projectName}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 px-4 pb-4 overflow-y-auto overscroll-contain space-y-3 text-xs">
        {tag.hasConflict && (
          <div className={CALM_BANNER}>
            <div className="flex items-center gap-1.5 font-semibold mb-1">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Lead Tag Conflict Flagged</span>
            </div>
            <p className="whitespace-normal break-words">
              {tag.conflictReason || 'Overlapping lead registration detected.'}
            </p>
          </div>
        )}

        <div className={SLATE_CARD}>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Buyer Contact</div>
              <div className="font-semibold text-slate-900 dark:text-zinc-100 mt-0.5 whitespace-normal break-words">
                {tag.leadName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                {tag.leadPhone}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Protection Window</div>
              <div className="font-semibold text-slate-900 dark:text-zinc-100 tabular-nums mt-0.5">
                {effectiveStatus === 'Converted'
                  ? 'Converted'
                  : daysRemaining > 0
                  ? `${daysRemaining} days left`
                  : 'Expired'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                Ends {formatShortDate(tag.expiresAt)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Proof Channel</div>
              <div className="font-medium text-slate-800 dark:text-zinc-200 mt-0.5">
                {tag.proofChannel}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Owner / Sub-Broker</div>
              <div className="font-medium text-slate-800 dark:text-zinc-200 mt-0.5 whitespace-normal break-words">
                {tag.subBrokerName || tag.assignedAgentName || 'Direct Desk'}
              </div>
            </div>
          </div>
          {tag.acknowledgementRef && (
            <div className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.08] text-[11.5px] tabular-nums">
              <span className="text-slate-500 dark:text-zinc-400">Ref ID: </span>
              <span className="font-semibold text-slate-900 dark:text-zinc-100">
                {tag.acknowledgementRef}
              </span>
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              void runPatch(
                { action: 'extend', extendDays: 30 },
                'extend',
                'Extended CP tag validity by +30 days.'
              )
            }
            className={CP_SECONDARY_BTN}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Extend +30d</span>
          </button>
          {effectiveStatus !== 'Converted' && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                void runPatch(
                  { status: 'Converted' },
                  'convert',
                  'CP Tag marked as Converted.'
                )
              }
              className={CP_PRIMARY_BTN}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Mark Converted</span>
            </button>
          )}
          {!tag.hasConflict && effectiveStatus !== 'Converted' && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                void runPatch(
                  {
                    action: 'flag_conflict',
                    conflictReason: 'Flagged for brokerage ownership verification.',
                  },
                  'flag',
                  'Flagged for Conflict Centre review.'
                )
              }
              className={CP_SECONDARY_BTN}
            >
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
              <span>Flag Conflict</span>
            </button>
          )}
        </div>

        {/* Conflict Resolution Form */}
        {tag.hasConflict && (
          <div className={`${SLATE_CARD} space-y-2`}>
            <div className="text-[11.5px] font-semibold text-slate-800 dark:text-zinc-100">
              Resolve Ownership Conflict
            </div>
            <textarea
              rows={2}
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              placeholder="e.g. Builder confirmed our timestamp precedes direct walk-in; 50/50 split agreed"
              className={`${CP_INPUT} resize-none`}
            />
            <button
              type="button"
              disabled={!resolutionNote.trim() || busyAction !== null}
              onClick={() =>
                void runPatch(
                  {
                    action: 'resolve_conflict',
                    resolutionNote: resolutionNote.trim(),
                    resolvedStatus: 'Active',
                  },
                  'resolve',
                  'Conflict resolved and logged.'
                )
              }
              className={`${CP_PRIMARY_BTN} w-full`}
            >
              {busyAction === 'resolve' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              <span>Resolve &amp; Restore Protection</span>
            </button>
          </div>
        )}

        {/* Resolution Audit Trail */}
        {tag.resolutionLog && tag.resolutionLog.length > 0 && (
          <div className={`${SLATE_CARD} space-y-2`}>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
              Audit &amp; Resolution Trail
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {[...tag.resolutionLog].reverse().map((entry, idx) => (
                <div
                  key={`${entry.createdAt}-${idx}`}
                  className="text-[11.5px] pb-2 border-b last:border-b-0 last:pb-0 border-slate-200/70 dark:border-white/[0.08]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 dark:text-zinc-100">
                      {entry.action}
                    </span>
                    <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                      {formatShortDate(entry.createdAt)}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-zinc-300 mt-0.5 whitespace-normal break-words">
                    {entry.note}
                  </p>
                  <div className="text-[10.5px] text-slate-400 dark:text-zinc-500 mt-0.5">
                    by {entry.actor}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="px-4 py-3 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={(e) => setDeleteAnchor(e.currentTarget)}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete Tag</span>
        </button>
        <button type="button" onClick={onClose} className={CP_SECONDARY_BTN}>
          Done
        </button>
      </div>

      <ReConfirmDialog
        open={Boolean(deleteAnchor)}
        anchorEl={deleteAnchor}
        title="Delete CP Tag"
        description={`Delete registration ${tag.tagCode} for ${tag.leadName} with ${tag.developerName}?`}
        confirmLabel="Delete"
        destructive
        loading={busyAction === 'delete'}
        onCancel={() => setDeleteAnchor(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
};

// ── 5. Add / Edit Sub-Broker Panel ───────────────────────────────────────────

export const SubBrokerFormPanel: React.FC<{
  initial?: BrokerSubBroker | null;
  onClose: () => void;
  onSaved: (sb: BrokerSubBroker) => void;
  onDeleted?: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ initial, onClose, onSaved, onDeleted, onNotify }) => {
  const isEdit = Boolean(initial?._id);
  const [agencyName, setAgencyName] = useState(initial?.agencyName || '');
  const [contactPerson, setContactPerson] = useState(initial?.contactPerson || '');
  const [phone, setPhone] = useState(initial?.phone || '');
  const [email, setEmail] = useState(initial?.email || '');
  const [reraNumber, setReraNumber] = useState(initial?.reraNumber || '');
  const [panNumber, setPanNumber] = useState(initial?.panNumber || '');
  const [gstin, setGstin] = useState(initial?.gstin || '');
  const [tdsSection, setTdsSection] = useState<'194H' | '194M'>(initial?.tdsSection || '194H');
  const [defaultSplitPct, setDefaultSplitPct] = useState(String(initial?.defaultSplitPct ?? 50));
  const [kycStatus, setKycStatus] = useState<BrokerSubBroker['kycStatus']>(
    initial?.kycStatus || 'Verified'
  );
  const [notes, setNotes] = useState(initial?.notes || '');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteAnchor, setDeleteAnchor] = useState<HTMLElement | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    const digits = phone.replace(/[^0-9]/g, '');
    const last10 = digits.length > 10 ? digits.slice(-10) : digits;
    if (!agencyName.trim() || !contactPerson.trim()) {
      setValidationError('Agency name and contact person are required.');
      return;
    }
    if (last10.length !== 10) {
      setValidationError('Enter a valid 10-digit Indian mobile number (+91).');
      return;
    }
    setSaving(true);
    try {
      const res = await apiClient<{ subBroker?: BrokerSubBroker }>(
        isEdit
          ? `/api/real-estate/broker/front-office/partners/sub-brokers/${initial!._id}`
          : '/api/real-estate/broker/front-office/partners/sub-brokers',
        {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify({
            agencyName: agencyName.trim(),
            contactPerson: contactPerson.trim(),
            phone: last10,
            email: email.trim() || undefined,
            reraNumber: reraNumber.trim() || undefined,
            panNumber: panNumber.trim() || undefined,
            gstin: gstin.trim() || undefined,
            tdsSection,
            defaultSplitPct: Number(defaultSplitPct || 50),
            kycStatus,
            notes: notes.trim() || undefined,
          }),
        }
      );
      if (res?.subBroker) {
        onSaved(res.subBroker);
        onNotify(isEdit ? 'Sub-broker partner updated.' : 'Sub-broker partner added.');
      }
    } catch (err: unknown) {
      setValidationError(extractErrorMessage(err, 'Could not save sub-broker.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initial?._id) return;
    setDeleting(true);
    try {
      await apiClient(
        `/api/real-estate/broker/front-office/partners/sub-brokers/${initial._id}`,
        { method: 'DELETE' }
      );
      setDeleteAnchor(null);
      onDeleted?.(initial._id);
      onNotify('Sub-broker removed.');
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not delete sub-broker.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-4 pt-3.5 pb-2 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-[14px] font-bold text-slate-900 dark:text-white leading-snug">
            {isEdit ? 'Edit Sub-Broker Partner' : 'Add Sub-Broker Partner'}
          </h3>
          <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
            RERA, KYC, TDS &amp; default co-broking split terms
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 px-4 pb-3 overflow-y-auto overscroll-contain space-y-3">
        {validationError && <div className={CALM_BANNER}>{validationError}</div>}

        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Agency / Firm Name</label>
          <input
            type="text"
            value={agencyName}
            onChange={(e) => setAgencyName(e.target.value)}
            placeholder="e.g. Skyline Estates Realty"
            className={CP_INPUT}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Contact Person</label>
            <input
              type="text"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              placeholder="Vikram Sharma"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Mobile (+91)</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="98200 11223"
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>RERA Reg No</label>
            <input
              type="text"
              value={reraNumber}
              onChange={(e) => setReraNumber(e.target.value)}
              placeholder="A51800012345"
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Default Split %</label>
            <input
              type="number"
              min={0}
              max={100}
              value={defaultSplitPct}
              onChange={(e) => setDefaultSplitPct(e.target.value)}
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>PAN Number</label>
            <input
              type="text"
              value={panNumber}
              onChange={(e) => setPanNumber(e.target.value)}
              placeholder="ABCDE1234F"
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>GSTIN (optional)</label>
            <input
              type="text"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              placeholder="27AABCU9603R1ZM"
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>TDS Section</label>
            <ReSelect
              value={tdsSection}
              onChange={(v) => setTdsSection(v as '194H' | '194M')}
              options={[
                { value: '194H', label: 'Sec 194H (Commission)' },
                { value: '194M', label: 'Sec 194M (Individual)' },
              ]}
              ariaLabel="TDS section"
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>KYC Status</label>
            <ReSelect
              value={kycStatus}
              onChange={(v) => setKycStatus(v as BrokerSubBroker['kycStatus'])}
              options={[
                { value: 'Verified', label: 'Verified' },
                { value: 'Pending Review', label: 'Pending Review' },
                { value: 'Suspended', label: 'Suspended' },
              ]}
              ariaLabel="KYC Status"
            />
          </div>
        </div>

        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Email (optional)</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="partner@agency.in"
            className={CP_INPUT}
          />
        </div>

        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Strong South Mumbai & Bandra resale inventory"
            className={`${CP_INPUT} resize-none`}
          />
        </div>
      </div>

      <div className="px-4 py-3 flex items-center justify-between gap-2 shrink-0">
        {isEdit ? (
          <button
            type="button"
            onClick={(e) => setDeleteAnchor(e.currentTarget)}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          <button type="button" onClick={onClose} className={CP_SECONDARY_BTN}>
            Cancel
          </button>
          <button type="submit" disabled={saving} className={CP_PRIMARY_BTN}>
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <UserCheck className="w-3.5 h-3.5" />
            )}
            <span>{isEdit ? 'Save Partner' : 'Add Sub-Broker'}</span>
          </button>
        </div>
      </div>

      <ReConfirmDialog
        open={Boolean(deleteAnchor)}
        anchorEl={deleteAnchor}
        title="Remove Sub-Broker"
        description={`Remove ${initial?.agencyName} from your partner network?`}
        confirmLabel="Remove"
        destructive
        loading={deleting}
        onCancel={() => setDeleteAnchor(null)}
        onConfirm={() => void handleDelete()}
      />
    </form>
  );
};

// ── 6. Developer Detail Inspector ────────────────────────────────────────────

export const DeveloperDetailPanel: React.FC<{
  developer: BrokerDeveloperSummary;
  onClose: () => void;
  onQuickRegisterTag: (developerName: string) => void;
}> = ({ developer, onClose, onQuickRegisterTag }) => (
  <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
    <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
      <div className="min-w-0">
        <h3 className="text-[14px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
          {developer.developerName}
        </h3>
        <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
          {developer.cities.length > 0 ? developer.cities.join(', ') : 'India Developer Partner'}
        </p>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close inspector"
        className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>

    <div className="flex-1 min-h-0 px-4 pb-4 overflow-y-auto overscroll-contain space-y-3 text-xs">
      <div className={SLATE_CARD}>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Projects / Mandates</div>
            <div className="font-semibold text-slate-900 dark:text-zinc-100 tabular-nums mt-0.5">
              {developer.projectCount} projects · {developer.mandateCount} mandates
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Avg Mandate Slab</div>
            <div className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
              {developer.avgCommissionPct > 0 ? `${developer.avgCommissionPct}%` : 'Per project'}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Active CP Tags</div>
            <div className="font-semibold text-slate-900 dark:text-zinc-100 tabular-nums mt-0.5">
              {developer.activeTagsCount}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Disputed Tags</div>
            <div className="font-semibold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
              {developer.disputedTagsCount}
            </div>
          </div>
        </div>
        {(developer.spocName || developer.spocPhone) && (
          <div className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.08] text-[11.5px]">
            <span className="text-slate-500 dark:text-zinc-400">Sourcing SPOC: </span>
            <span className="font-semibold text-slate-900 dark:text-zinc-100">
              {developer.spocName || 'Builder Desk'}
            </span>
            {developer.spocPhone && (
              <span className="text-slate-500 dark:text-zinc-400 tabular-nums">
                {' '}
                · {developer.spocPhone}
              </span>
            )}
          </div>
        )}
      </div>

      <div className={SLATE_CARD}>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-zinc-400 mb-2">
          <Building2 className="w-3.5 h-3.5" />
          <span>Active Projects ({developer.projects.length})</span>
        </div>
        {developer.projects.length === 0 ? (
          <div className="text-slate-500 dark:text-zinc-400">No projects linked yet.</div>
        ) : (
          <div className="space-y-1.5">
            {developer.projects.map((p) => (
              <div
                key={p}
                className="px-2.5 py-1.5 rounded-lg bg-slate-50/90 dark:bg-white/[0.04] text-slate-800 dark:text-zinc-200 font-medium whitespace-normal break-words"
              >
                {p}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>

    <div className="px-4 py-3 flex items-center justify-end gap-2 shrink-0">
      <button type="button" onClick={onClose} className={CP_SECONDARY_BTN}>
        Close
      </button>
      <button
        type="button"
        onClick={() => onQuickRegisterTag(developer.developerName)}
        className={CP_PRIMARY_BTN}
      >
        <ShieldCheck className="w-3.5 h-3.5" />
        <span>Tag Lead with Builder</span>
      </button>
    </div>
  </div>
);
