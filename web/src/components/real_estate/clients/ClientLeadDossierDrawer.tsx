'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Calendar,
  ChevronDown,
  ChevronUp,
  FileCheck,
  Loader2,
  MessageSquare,
  Pencil,
  Phone,
  PhoneCall,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Volume2,
  X,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { Customer, Message } from '@/types';
import { CallRecord, DeveloperStaffMember, RealEstateLead } from '@/types/realEstate';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import {
  BrokerSegmentedControl,
  BrokerSplitInspector,
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN,
} from '../broker/BrokerTahoePrimitives';
import { ReSelect } from '../shared/ReSelect';
import {
  type BrokerBuyerRequirement,
  formatInrRange,
} from '../broker/BrokerFrontOfficeInspectors';
import { extractErrorMessage, formatCompactMoney } from '../shared/realEstateUtils';
import {
  CLIENT_STAGES,
  PRESET_SEGMENTS,
  formatCallDuration,
  formatSentimentLabel,
  formatShortDateTime,
  getSentimentToneClass,
  getStageToneClass,
} from './clientHelpers';

export interface ClientLeadDossierPanelProps {
  lead: RealEstateLead | null;
  vertical?: 'developer_os' | 'broker_os';
  staffList: DeveloperStaffMember[];
  onClose: () => void;
  onLeadUpdated: (lead: RealEstateLead) => void;
  onOpenCallModal: (lead: RealEstateLead, mode: 'twilio' | 'manual') => void;
  onOpenChats: (lead: RealEstateLead) => void;
  onOpenQuickSiteVisit?: (lead: RealEstateLead) => void;
  onOpenQuickDeal?: (lead: RealEstateLead) => void;
  onOpenDeveloperRegister?: (lead: RealEstateLead) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

function splitIsoDateTime(iso?: string): { date: string; time: string } {
  if (!iso) return { date: '', time: '11:00' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: '', time: '11:00' };
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${mi}` };
}

export const ClientLeadDossierPanel: React.FC<ClientLeadDossierPanelProps> = ({
  lead,
  vertical = 'developer_os',
  staffList,
  onClose,
  onLeadUpdated,
  onOpenCallModal,
  onOpenChats,
  onOpenQuickSiteVisit,
  onOpenQuickDeal,
  onOpenDeveloperRegister,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<
    'calls' | 'requirements' | 'registrations' | 'overview' | 'timeline'
  >('calls');
  const [buyerRequirements, setBuyerRequirements] = useState<BrokerBuyerRequirement[]>([]);
  const [quickReqOpen, setQuickReqOpen] = useState(false);
  const [quickReqIntent, setQuickReqIntent] = useState<'Buy' | 'Rent' | 'Invest'>('Buy');
  const [quickReqBhk, setQuickReqBhk] = useState('3 BHK');
  const [quickReqLocations, setQuickReqLocations] = useState('');
  const [quickReqBudgetMax, setQuickReqBudgetMax] = useState('25000000');
  const [quickReqUrgency, setQuickReqUrgency] = useState<'Hot' | 'Warm' | 'Exploratory'>('Warm');
  const [savingQuickReq, setSavingQuickReq] = useState(false);
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [recentMessages, setRecentMessages] = useState<Message[]>([]);
  const [linkedCustomer, setLinkedCustomer] = useState<Customer | null>(null);
  const [isLoadingDossier, setIsLoadingDossier] = useState(false);
  const [expandedTranscripts, setExpandedTranscripts] = useState<Record<string, boolean>>({});
  const [newSegment, setNewSegment] = useState('');
  const [newNote, setNewNote] = useState('');
  const [eoiInput, setEoiInput] = useState('');
  const [notesEdit, setNotesEdit] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [followUpTime, setFollowUpTime] = useState('11:00');
  const [isSavingField, setIsSavingField] = useState(false);
  const [editingCallId, setEditingCallId] = useState<string | null>(null);
  const [editingCallSummary, setEditingCallSummary] = useState('');
  const [editingCallOutcome, setEditingCallOutcome] = useState('');
  const [retryingCallId, setRetryingCallId] = useState<string | null>(null);
  const [sendingFollowUpId, setSendingFollowUpId] = useState<string | null>(null);
  const [nowTs, setNowTs] = useState(0);

  const isCpOs = vertical === 'broker_os';
  const leadId = lead?._id;

  useEffect(() => {
    const t = setTimeout(() => setNowTs(Date.now()), 0);
    return () => clearTimeout(t);
  }, [leadId]);

  const onLeadUpdatedRef = useRef(onLeadUpdated);
  useEffect(() => {
    onLeadUpdatedRef.current = onLeadUpdated;
  }, [onLeadUpdated]);

  const loadDossier = useCallback(async (silent = false) => {
    if (!leadId) return;
    if (!silent) {
      setIsLoadingDossier(true);
    }
    try {
      const res = await apiClient(`/api/real-estate/leads/${leadId}/dossier?vertical=${vertical}`, {
        headers: { 'x-active-vertical': vertical },
      });
      if (res?.lead) {
        const normalizedLead: RealEstateLead = {
          ...res.lead,
          inContacts:
            typeof res.lead.inContacts === 'boolean'
              ? res.lead.inContacts
              : Boolean(res?.customer),
        };
        onLeadUpdatedRef.current(normalizedLead);
        setNotesEdit(normalizedLead.notes || '');
        const split = splitIsoDateTime(normalizedLead.nextFollowUpAt);
        setFollowUpDate(split.date);
        setFollowUpTime(split.time);
      }
      setLinkedCustomer(res?.customer || null);
      setCalls(Array.isArray(res?.calls) ? res.calls : []);
      setRecentMessages(Array.isArray(res?.recentMessages) ? res.recentMessages : []);
      if (vertical === 'broker_os') {
        const reqRes = await apiClient<{ requirements?: BrokerBuyerRequirement[] }>(
          `/api/real-estate/broker/front-office/requirements?leadId=${encodeURIComponent(leadId)}`
        ).catch(() => null);
        if (reqRes?.requirements) {
          setBuyerRequirements(reqRes.requirements);
        }
      }
    } catch {
      // Preserve loaded lead snapshot if refresh fails
    } finally {
      if (!silent) {
        setIsLoadingDossier(false);
      }
    }
  }, [leadId, vertical]);

  useEffect(() => {
    if (!leadId) return;
    const t = setTimeout(() => {
      void loadDossier(false);
    }, 0);
    return () => clearTimeout(t);
  }, [leadId, loadDossier]);

  useEffect(() => {
    if (!leadId) return;
    const onUpdated = () => {
      void loadDossier(true);
    };
    window.addEventListener('tharo:metadata_updated', onUpdated);
    return () => window.removeEventListener('tharo:metadata_updated', onUpdated);
  }, [leadId, loadDossier]);

  const tabOptions = useMemo(() => {
    const base = [
      { value: 'calls' as const, label: `Calls (${calls.length})` },
      ...(isCpOs
        ? [
            {
              value: 'requirements' as const,
              label: `Briefs (${buyerRequirements.length})`,
            },
          ]
        : []),
      ...(isCpOs || (lead?.developerRegistrations?.length || 0) > 0
        ? [
            {
              value: 'registrations' as const,
              label: `Tags (${lead?.developerRegistrations?.length || 0})`,
            },
          ]
        : []),
      { value: 'overview' as const, label: 'Profile' },
      { value: 'timeline' as const, label: 'Timeline' },
    ];
    return base;
  }, [buyerRequirements.length, calls.length, isCpOs, lead?.developerRegistrations?.length]);

  const staffOptions = useMemo(
    () => [
      { value: '', label: 'Unassigned Advisor' },
      ...staffList.map((s) => ({ value: s.name, label: s.name })),
    ],
    [staffList]
  );

  const stageOptions = useMemo(
    () => CLIENT_STAGES.map((st) => ({ value: st, label: st })),
    []
  );

  if (!lead) return null;

  const updateLeadFields = async (patch: Record<string, unknown>, toastMsg?: string) => {
    setIsSavingField(true);
    try {
      const res = await apiClient(`/api/real-estate/leads/${lead._id}`, {
        method: 'PUT',
        headers: { 'x-active-vertical': vertical },
        body: JSON.stringify(patch),
      });
      if (res?.lead) {
        onLeadUpdated(res.lead);
      }
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      if (toastMsg) onNotify(toastMsg);
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not save update.'), 'error');
    } finally {
      setIsSavingField(false);
    }
  };

  const handleAssignStaff = (staffName: string) => {
    const member = staffList.find((s) => s.name === staffName);
    void updateLeadFields(
      {
        assignedAgentName: staffName || '',
        assignedAgentId: member && !member.id.startsWith('roster:') ? member.id : '',
      },
      staffName ? `Assigned to ${staffName} and synced with Chats.` : 'Staff assignment cleared.'
    );
  };

  const handleAddSegments = async (segmentsToAdd: string[]) => {
    const clean = segmentsToAdd.map((s) => s.trim()).filter(Boolean);
    if (clean.length === 0) return;
    const merged = Array.from(new Set([...(lead.segments || []), ...clean]));
    await updateLeadFields({ segments: merged }, 'Segments updated and synced with Chats.');
    setNewSegment('');
  };

  const handleRemoveSegment = async (seg: string) => {
    const remaining = (lead.segments || []).filter((s) => s !== seg);
    await updateLeadFields({ segments: remaining }, `Removed segment "${seg}".`);
  };

  const handleAddActivity = async (type: 'Note' | 'EOI Token' | 'Site Visit') => {
    const summaryText =
      type === 'EOI Token'
        ? `Collected EOI token of ${formatCompactMoney(Number(eoiInput || 500000), lead.currency)}`
        : type === 'Site Visit'
        ? `Site visit scheduled for ${lead.interestedProject || 'tower showcase'}`
        : newNote.trim();

    if (!summaryText) return;
    try {
      const res = await apiClient(`/api/real-estate/leads/${lead._id}/activity`, {
        method: 'POST',
        headers: { 'x-active-vertical': vertical },
        body: JSON.stringify({
          type,
          summary: summaryText,
          ...(type === 'EOI Token' ? { eoiAmount: Number(eoiInput || 500000) } : {}),
        }),
      });
      if (res?.lead) onLeadUpdated(res.lead);
      setNewNote('');
      setEoiInput('');
      onNotify(`${type} recorded.`);
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Failed to add activity.'), 'error');
    }
  };

  const handleSaveEditedCall = async (callId: string) => {
    if (!editingCallSummary.trim()) return;
    setIsSavingField(true);
    try {
      const res = await apiClient(`/api/telephony/calls/${callId}`, {
        method: 'PUT',
        body: JSON.stringify({
          summary: editingCallSummary.trim(),
          outcome: editingCallOutcome || undefined,
        }),
      });
      if (res?.callRecord) {
        setCalls((prev) => prev.map((c) => (c._id === callId ? res.callRecord : c)));
      }
      if (res?.lead) onLeadUpdated(res.lead);
      setEditingCallId(null);
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      onNotify('Call summary updated and re-synced with Chats.');
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not update call summary.'), 'error');
    } finally {
      setIsSavingField(false);
    }
  };

  const handleRetryTranscription = async (callId: string) => {
    setRetryingCallId(callId);
    try {
      const res = await apiClient(`/api/telephony/calls/${callId}/retry-transcription`, {
        method: 'POST',
      });
      if (res?.callRecord) {
        setCalls((prev) => prev.map((c) => (c._id === callId ? res.callRecord : c)));
      }
      if (res?.lead) onLeadUpdated(res.lead);
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      onNotify('Transcription and AI summary refreshed.');
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not retry transcription.'), 'error');
    } finally {
      setRetryingCallId(null);
    }
  };

  const handleSendMissedCallWhatsApp = async (callId: string) => {
    setSendingFollowUpId(callId);
    try {
      await apiClient(`/api/real-estate/leads/${lead._id}/followup-whatsapp`, {
        method: 'POST',
        headers: { 'x-active-vertical': vertical },
        body: JSON.stringify({}),
      });
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      onNotify('WhatsApp follow-up dispatched and synced in Chats.');
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not send WhatsApp follow-up.'), 'error');
    } finally {
      setSendingFollowUpId(null);
    }
  };

  const handleSaveProfileDetails = () => {
    let nextFollowUpIso: string | undefined;
    if (followUpDate) {
      const safeTime = /^\d{2}:\d{2}$/.test(followUpTime) ? followUpTime : '11:00';
      nextFollowUpIso = `${followUpDate}T${safeTime}:00`;
    }
    void updateLeadFields(
      {
        notes: notesEdit,
        nextFollowUpAt: nextFollowUpIso,
      },
      'Profile details saved.'
    );
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      {/* Borderless matte slate header */}
      <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-[14px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
              {lead.name}
            </h3>
            <span className={`text-[11px] font-semibold ${getStageToneClass(lead.stage)}`}>
              {lead.stage}
            </span>
            {lead.rating && (
              <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                {lead.rating} ({lead.score}/100)
              </span>
            )}
          </div>
          <div className="text-[11.5px] text-slate-600 dark:text-zinc-400 mt-0.5 whitespace-normal break-words leading-snug tabular-nums">
            {lead.phone}
            {lead.email ? ` · ${lead.email}` : ''}
            {lead.interestedProject ? ` · ${lead.interestedProject}` : ''}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dossier"
          className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Compact routing selectors & quick handoff bar */}
      <div className="px-4 pb-2.5 space-y-2 shrink-0">
        <div className="grid grid-cols-2 gap-2">
          <ReSelect
            value={lead.assignedAgentName || ''}
            onChange={handleAssignStaff}
            options={staffOptions}
            ariaLabel="Assigned advisor"
          />
          <ReSelect
            value={lead.stage}
            onChange={(val) =>
              void updateLeadFields({ stage: val }, `Stage moved to ${val}.`)
            }
            options={stageOptions}
            ariaLabel="Lead stage"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => onOpenCallModal(lead, 'twilio')}
            className={`${CP_PRIMARY_BTN} h-7 px-2.5 text-[11px]`}
          >
            <PhoneCall className="w-3 h-3" />
            <span>Twilio</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenCallModal(lead, 'manual')}
            className={`${CP_SECONDARY_BTN} h-7 px-2.5 text-[11px]`}
          >
            <Phone className="w-3 h-3" />
            <span>Manual</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenChats(lead)}
            className={`${CP_SECONDARY_BTN} h-7 px-2.5 text-[11px]`}
          >
            <MessageSquare className="w-3 h-3 text-emerald-600" />
            <span>Chats</span>
          </button>
          {onOpenQuickSiteVisit && (
            <button
              type="button"
              onClick={() => onOpenQuickSiteVisit(lead)}
              className={`${CP_SECONDARY_BTN} h-7 px-2.5 text-[11px]`}
            >
              <Calendar className="w-3 h-3 text-sky-600" />
              <span>Visit</span>
            </button>
          )}
          {onOpenQuickDeal && (
            <button
              type="button"
              onClick={() => onOpenQuickDeal(lead)}
              className={`${CP_SECONDARY_BTN} h-7 px-2.5 text-[11px]`}
            >
              <Briefcase className="w-3 h-3 text-emerald-600" />
              <span>Deal</span>
            </button>
          )}
          {isCpOs && onOpenDeveloperRegister && (
            <button
              type="button"
              onClick={() => onOpenDeveloperRegister(lead)}
              className={`${CP_SECONDARY_BTN} h-7 px-2.5 text-[11px]`}
            >
              <ShieldCheck className="w-3 h-3 text-emerald-600" />
              <span>Register</span>
            </button>
          )}
        </div>

        <BrokerSegmentedControl
          layoutId="client-dossier-tabs"
          options={tabOptions}
          value={activeTab}
          onChange={setActiveTab}
          ariaLabel="Client dossier sections"
          compact={false}
          className="w-full"
        />
      </div>

      {/* Scrollable dossier body */}
      <div className="flex-1 min-h-0 px-4 pb-4 overflow-y-auto overscroll-contain space-y-3 text-xs">
        {activeTab === 'calls' && (
          <div className="space-y-3">
            {isLoadingDossier && calls.length === 0 ? (
              <div className="py-10 text-center text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading call intelligence</span>
              </div>
            ) : calls.length === 0 ? (
              <div className="p-4 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-center space-y-1.5">
                <div className="font-semibold text-slate-800 dark:text-zinc-200">
                  No calls recorded yet
                </div>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                  Place a Twilio call for recording and AI transcription, or log a manual call summary.
                </p>
              </div>
            ) : (
              calls.map((call) => {
                const isExpanded = Boolean(expandedTranscripts[call._id]);
                const unappliedSegments = (call.suggestedSegments || []).filter(
                  (s) => !(lead.segments || []).some((ls) => ls.toLowerCase() === s.toLowerCase())
                );

                return (
                  <div
                    key={call._id}
                    className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                          {call.mode === 'twilio' ? 'Twilio Voice Call' : 'Manual Call'} ·{' '}
                          {call.outcome || call.status}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                          {formatShortDateTime(call.createdAt)} ·{' '}
                          {formatCallDuration(call.durationSeconds)}
                          {call.agentName ? ` · ${call.agentName}` : ''}
                        </div>
                      </div>
                      <span
                        className={`font-semibold text-[11px] shrink-0 ${getSentimentToneClass(
                          call.sentiment
                        )}`}
                      >
                        {formatSentimentLabel(call.sentiment)}
                      </span>
                    </div>

                    {editingCallId === call._id ? (
                      <div className="space-y-2 p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10">
                        <input
                          type="text"
                          value={editingCallOutcome}
                          onChange={(e) => setEditingCallOutcome(e.target.value)}
                          placeholder="Outcome (e.g. Connected, Callback Requested)"
                          className={CP_INPUT}
                        />
                        <textarea
                          rows={3}
                          value={editingCallSummary}
                          onChange={(e) => setEditingCallSummary(e.target.value)}
                          className={CP_INPUT}
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingCallId(null)}
                            className={CP_SECONDARY_BTN}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSaveEditedCall(call._id)}
                            disabled={isSavingField}
                            className={CP_PRIMARY_BTN}
                          >
                            Save &amp; Sync
                          </button>
                        </div>
                      </div>
                    ) : (
                      call.summary && (
                        <p className="text-[11.5px] text-slate-700 dark:text-zinc-300 leading-relaxed whitespace-normal break-words">
                          {call.summary}
                        </p>
                      )
                    )}

                    {call.summaryBullets &&
                      call.summaryBullets.length > 0 &&
                      editingCallId !== call._id && (
                        <ul className="list-disc pl-4 space-y-1 text-[11.5px] text-slate-700 dark:text-zinc-300">
                          {call.summaryBullets.map((b, idx) => (
                            <li key={idx}>{b}</li>
                          ))}
                        </ul>
                      )}

                    {call.actionItems && call.actionItems.length > 0 && (
                      <div className="pt-1 space-y-0.5 text-[11px]">
                        <div className="font-semibold text-slate-600 dark:text-zinc-400">
                          Next Actions
                        </div>
                        <ul className="space-y-0.5 text-slate-700 dark:text-zinc-300">
                          {call.actionItems.map((item, idx) => (
                            <li key={idx}>• {item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {call.nextFollowUpAt && (
                      <div className="text-[11px] text-sky-700 dark:text-sky-400 flex items-center gap-1.5 tabular-nums">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Follow-Up: {formatShortDateTime(call.nextFollowUpAt)}</span>
                      </div>
                    )}

                    {unappliedSegments.length > 0 && (
                      <div className="flex items-center justify-between gap-2 text-[11px] bg-slate-100/80 dark:bg-white/[0.04] px-2.5 py-2 rounded-lg">
                        <span className="text-slate-600 dark:text-zinc-300 whitespace-normal break-words">
                          Suggested: {unappliedSegments.join(', ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleAddSegments(unappliedSegments)}
                          className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
                        >
                          Apply
                        </button>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        {call.transcript && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedTranscripts((prev) => ({
                                ...prev,
                                [call._id]: !prev[call._id],
                              }))
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                            <span>{isExpanded ? 'Hide Transcript' : 'Transcript'}</span>
                          </button>
                        )}
                        {call.mode === 'manual' && editingCallId !== call._id && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCallId(call._id);
                              setEditingCallSummary(call.summary || '');
                              setEditingCallOutcome(call.outcome || '');
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        )}
                        {call.mode === 'twilio' &&
                          (call.transcriptionStatus === 'failed' || call.recordingUrl) && (
                            <button
                              type="button"
                              onClick={() => void handleRetryTranscription(call._id)}
                              disabled={retryingCallId === call._id}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:text-emerald-700 cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`w-3 h-3 ${
                                  retryingCallId === call._id ? 'animate-spin' : ''
                                }`}
                              />
                              <span>Re-analyze</span>
                            </button>
                          )}
                        {['no-answer', 'busy', 'failed', 'canceled'].includes(call.status) && (
                          <button
                            type="button"
                            onClick={() => void handleSendMissedCallWhatsApp(call._id)}
                            disabled={sendingFollowUpId === call._id}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer disabled:opacity-50"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>WhatsApp Nudge</span>
                          </button>
                        )}
                      </div>
                      {call.recordingUrl && (
                        <a
                          href={call.recordingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Audio</span>
                        </a>
                      )}
                    </div>

                    {isExpanded && call.transcript && (
                      <pre className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed p-2.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200/70 dark:border-white/[0.07] text-slate-700 dark:text-zinc-300">
                        {call.transcript}
                      </pre>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'requirements' && isCpOs && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 dark:text-zinc-100">
                  Buyer Requirements
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Multiple active buy, invest, or rental briefs for this contact
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickReqOpen((prev) => !prev)}
                className={CP_PRIMARY_BTN}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{quickReqOpen ? 'Close' : 'Add Brief'}</span>
              </button>
            </div>

            {quickReqOpen && (
              <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-slate-200/85 dark:border-white/10 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Intent</label>
                    <ReSelect
                      value={quickReqIntent}
                      onChange={(v) => setQuickReqIntent(v as 'Buy' | 'Rent' | 'Invest')}
                      options={[
                        { value: 'Buy', label: 'Buy' },
                        { value: 'Invest', label: 'Invest' },
                        { value: 'Rent', label: 'Rent' },
                      ]}
                      ariaLabel="Quick requirement intent"
                    />
                  </div>
                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Configuration</label>
                    <ReSelect
                      value={quickReqBhk}
                      onChange={setQuickReqBhk}
                      options={[
                        { value: '2 BHK', label: '2 BHK' },
                        { value: '3 BHK', label: '3 BHK' },
                        { value: '4 BHK', label: '4 BHK' },
                        { value: '4+ BHK', label: '4+ BHK' },
                        { value: 'Office / Retail', label: 'Office / Retail' },
                        { value: 'Plot / Land', label: 'Plot / Land' },
                      ]}
                      ariaLabel="Quick requirement BHK"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Max Budget (₹)</label>
                    <input
                      type="number"
                      min={0}
                      step={500000}
                      value={quickReqBudgetMax}
                      onChange={(e) => setQuickReqBudgetMax(e.target.value)}
                      className={`${CP_INPUT} tabular-nums`}
                    />
                  </div>
                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Urgency</label>
                    <ReSelect
                      value={quickReqUrgency}
                      onChange={(v) =>
                        setQuickReqUrgency(v as 'Hot' | 'Warm' | 'Exploratory')
                      }
                      options={[
                        { value: 'Hot', label: 'Hot' },
                        { value: 'Warm', label: 'Warm' },
                        { value: 'Exploratory', label: 'Exploratory' },
                      ]}
                      ariaLabel="Quick requirement urgency"
                    />
                  </div>
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Preferred Micro-Markets</label>
                  <input
                    type="text"
                    value={quickReqLocations}
                    onChange={(e) => setQuickReqLocations(e.target.value)}
                    placeholder="Worli, Bandra West, Lower Parel"
                    className={CP_INPUT}
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setQuickReqOpen(false)}
                    className={CP_SECONDARY_BTN}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingQuickReq}
                    onClick={async () => {
                      setSavingQuickReq(true);
                      try {
                        const maxVal = Number(quickReqBudgetMax || 0);
                        const res = await apiClient<{ requirement?: BrokerBuyerRequirement }>(
                          '/api/real-estate/broker/front-office/requirements',
                          {
                            method: 'POST',
                            body: JSON.stringify({
                              leadId: lead._id,
                              intent: quickReqIntent,
                              bhkConfig: quickReqBhk,
                              budgetMin: Math.round(maxVal * 0.75),
                              budgetMax: maxVal,
                              preferredLocations: quickReqLocations
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                              urgency: quickReqUrgency,
                            }),
                          }
                        );
                        if (res?.requirement) {
                          setBuyerRequirements((prev) => [res.requirement!, ...prev]);
                          setQuickReqOpen(false);
                          setQuickReqLocations('');
                          onNotify('Buyer requirement added to contact.');
                        }
                      } catch (err: unknown) {
                        onNotify(extractErrorMessage(err, 'Could not add requirement.'), 'error');
                      } finally {
                        setSavingQuickReq(false);
                      }
                    }}
                    className={CP_PRIMARY_BTN}
                  >
                    {savingQuickReq ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>Save Brief</span>
                  </button>
                </div>
              </div>
            )}

            {buyerRequirements.length === 0 ? (
              <div className="p-4 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-center space-y-1.5">
                <div className="font-semibold text-slate-800 dark:text-zinc-200">
                  No structured briefs yet
                </div>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Add one or more buy, invest, or rental requirements to power inventory matching.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {buyerRequirements.map((req) => (
                  <div
                    key={req._id}
                    className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                        {req.title}
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 shrink-0">
                        {req.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                      {formatInrRange(req.budgetMin, req.budgetMax)} · {req.intent} ·{' '}
                      {req.bhkConfig || 'Any'} · {req.urgency}
                    </div>
                    {req.preferredLocations?.length > 0 && (
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                        Locations: {req.preferredLocations.join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'registrations' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 dark:text-zinc-100">
                  Developer Lead Registrations
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                  Time-stamped buyer protection tags with dedupe
                </div>
              </div>
              {onOpenDeveloperRegister && (
                <button
                  type="button"
                  onClick={() => onOpenDeveloperRegister(lead)}
                  className={CP_PRIMARY_BTN}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Register</span>
                </button>
              )}
            </div>

            {!lead.developerRegistrations || lead.developerRegistrations.length === 0 ? (
              <div className="p-4 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-center space-y-1.5">
                <div className="font-semibold text-slate-800 dark:text-zinc-200">
                  No developer registrations yet
                </div>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Register this buyer with developers before scheduling a site visit.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {[...lead.developerRegistrations].reverse().map((reg) => {
                  const expTs = reg.expiresAt ? new Date(reg.expiresAt).getTime() : 0;
                  const daysLeft =
                    nowTs > 0 && expTs > 0
                      ? Math.ceil((expTs - nowTs) / 86400000)
                      : reg.validityDays;
                  const isConflict = reg.status === 'Rejected - Duplicate';
                  const isExpired = daysLeft < 0 || reg.status === 'Expired';

                  return (
                    <div
                      key={reg.registrationCode}
                      className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                            {reg.developerName} · {reg.projectName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5 whitespace-normal break-words">
                            {reg.registrationCode} · {reg.acknowledgementRef || 'Issued'} ·{' '}
                            {formatShortDateTime(reg.submittedAt)}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            isConflict || isExpired
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {reg.status}
                        </span>
                      </div>

                      {reg.conflictReason && (
                        <div className="p-2 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 text-[11px] text-amber-800 dark:text-amber-300">
                          {reg.conflictReason}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 dark:border-white/[0.08] text-[11px]">
                        <span className="tabular-nums text-slate-600 dark:text-zinc-300">
                          {isExpired
                            ? `Expired ${Math.abs(daysLeft)}d ago`
                            : `${daysLeft}d remaining (${formatShortDateTime(reg.expiresAt)})`}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await apiClient(
                                `/api/real-estate/leads/${lead._id}/registrations/${reg.registrationCode}`,
                                {
                                  method: 'PATCH',
                                  headers: { 'x-active-vertical': vertical },
                                  body: JSON.stringify({ renewDays: 30 }),
                                }
                              );
                              if (res?.lead) onLeadUpdated(res.lead as RealEstateLead);
                              window.dispatchEvent(new Event('tharo:metadata_updated'));
                              onNotify(`Renewed ${reg.registrationCode} by 30 days.`);
                            } catch (err: unknown) {
                              onNotify(
                                extractErrorMessage(err, 'Could not renew registration.'),
                                'error'
                              );
                            }
                          }}
                          className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          Renew +30d
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'overview' && (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-zinc-100">
                  Segmentation
                </span>
                <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  Synced with Chats
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {!lead.segments || lead.segments.length === 0 ? (
                  <span className="text-slate-400">No segments assigned yet</span>
                ) : (
                  lead.segments.map((seg) => (
                    <span
                      key={seg}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] text-slate-800 dark:text-zinc-200 text-[11px] font-medium"
                    >
                      <span>{seg}</span>
                      <button
                        type="button"
                        onClick={() => void handleRemoveSegment(seg)}
                        aria-label={`Remove ${seg}`}
                        className="text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newSegment}
                  onChange={(e) => setNewSegment(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleAddSegments([newSegment]);
                    }
                  }}
                  placeholder="Add custom segment"
                  className={CP_INPUT}
                />
                <button
                  type="button"
                  onClick={() => void handleAddSegments([newSegment])}
                  disabled={isSavingField || !newSegment.trim()}
                  className={CP_SECONDARY_BTN}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {PRESET_SEGMENTS.filter(
                  (p) => !(lead.segments || []).some((s) => s.toLowerCase() === p.toLowerCase())
                )
                  .slice(0, 6)
                  .map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => void handleAddSegments([preset])}
                      className="px-2 py-1 rounded-lg border border-dashed border-slate-300 dark:border-white/[0.14] text-[11px] text-slate-600 dark:text-zinc-400 hover:border-emerald-500 hover:text-emerald-700 cursor-pointer"
                    >
                      + {preset}
                    </button>
                  ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Budget Range</div>
                <div className="font-semibold text-slate-900 dark:text-zinc-100 mt-0.5 tabular-nums whitespace-normal break-words">
                  {formatCompactMoney(lead.budgetMin, lead.currency)} to{' '}
                  {formatCompactMoney(lead.budgetMax, lead.currency)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Source &amp; Batch</div>
                <div className="font-semibold text-slate-900 dark:text-zinc-100 mt-0.5 whitespace-normal break-words">
                  {lead.source}
                  {lead.batchName ? ` · ${lead.batchName}` : ''}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Unit Interest</div>
                <div className="font-semibold text-slate-900 dark:text-zinc-100 mt-0.5 whitespace-normal break-words">
                  {lead.preferredType}
                  {lead.preferredLocations?.length ? ` · ${lead.preferredLocations.join(', ')}` : ''}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">EOI Token</div>
                <div className="font-semibold text-slate-900 dark:text-zinc-100 mt-0.5 tabular-nums whitespace-normal break-words">
                  {lead.eoiAmount && lead.eoiAmount > 0
                    ? `${formatCompactMoney(lead.eoiAmount, lead.currency)} (${
                        lead.eoiReceiptNumber || 'Issued'
                      })`
                    : 'None recorded'}
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Follow-Up Date</label>
                  <SalonDatePicker
                    value={followUpDate}
                    onValueChange={setFollowUpDate}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 dark:bg-white/[0.06] text-xs font-medium"
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Follow-Up Time</label>
                  <SalonTimePicker
                    value={followUpTime}
                    onValueChange={setFollowUpTime}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 dark:bg-white/[0.06] text-xs font-medium"
                  />
                </div>
              </div>

              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Temperature</label>
                <ReSelect
                  value={lead.rating || 'Warm'}
                  onChange={(val) =>
                    void updateLeadFields({ rating: val }, 'Temperature updated.')
                  }
                  options={[
                    { value: 'Hot', label: 'Hot' },
                    { value: 'Warm', label: 'Warm' },
                    { value: 'Cold', label: 'Cold' },
                  ]}
                />
              </div>

              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Client Dossier Notes</label>
                <textarea
                  rows={3}
                  value={notesEdit}
                  onChange={(e) => setNotesEdit(e.target.value)}
                  placeholder="Key preferences, decision makers, unit floor requirements"
                  className={CP_INPUT}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1000}
                    value={eoiInput}
                    onChange={(e) => setEoiInput(e.target.value)}
                    placeholder="EOI amount"
                    className={`${CP_INPUT} w-28`}
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddActivity('EOI Token')}
                    className={CP_SECONDARY_BTN}
                  >
                    <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>EOI</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleSaveProfileDetails}
                  disabled={isSavingField}
                  className={CP_PRIMARY_BTN}
                >
                  Save Details
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'timeline' && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddActivity('Note');
                  }
                }}
                placeholder="Log a quick note on client timeline"
                className={CP_INPUT}
              />
              <button
                type="button"
                onClick={() => void handleAddActivity('Note')}
                disabled={!newNote.trim()}
                className={CP_PRIMARY_BTN}
              >
                <Send className="w-3.5 h-3.5" />
                <span>Log</span>
              </button>
            </div>

            <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-zinc-100">
                  Chats Sync Status
                </span>
                <button
                  type="button"
                  onClick={() => onOpenChats(lead)}
                  className="text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Open in Chats
                </button>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                {linkedCustomer
                  ? `Linked to ${linkedCustomer.name} (${linkedCustomer.phone}) · Tags: ${
                      linkedCustomer.tags?.length ? linkedCustomer.tags.join(', ') : 'None'
                    }`
                  : 'Contact syncs automatically when opened in Chats or called'}
              </div>
              {recentMessages.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.08] max-h-48 overflow-y-auto">
                  {recentMessages.slice(-6).map((msg) => (
                    <div
                      key={msg._id}
                      className="p-2 rounded-lg bg-slate-50/90 dark:bg-white/[0.04] text-[11px] space-y-0.5"
                    >
                      <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400">
                        <span className="font-semibold text-slate-700 dark:text-zinc-200">
                          {msg.isInternalNote
                            ? `${msg.senderName || 'Internal'} (Team Note)`
                            : msg.direction === 'inbound'
                            ? lead.name
                            : msg.senderName || 'Team'}
                        </span>
                        <span className="tabular-nums">{formatShortDateTime(msg.createdAt)}</span>
                      </div>
                      <p className="text-slate-700 dark:text-zinc-300 whitespace-pre-line">
                        {msg.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-slate-900 dark:text-zinc-100">Activity Log</div>
              {!lead.activities || lead.activities.length === 0 ? (
                <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.04] text-slate-400">
                  No CRM activities logged yet
                </div>
              ) : (
                [...lead.activities].reverse().map((act, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 dark:text-zinc-200">
                        {act.type}
                      </div>
                      <div className="text-[11.5px] text-slate-600 dark:text-zinc-300 mt-0.5 whitespace-normal break-words">
                        {act.summary}
                      </div>
                    </div>
                    <div className="text-[10.5px] text-slate-400 text-right shrink-0">
                      <div>{act.actor}</div>
                      <div className="tabular-nums">{formatShortDateTime(act.createdAt)}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const ClientLeadDossierDrawer: React.FC<ClientLeadDossierPanelProps> = (props) => (
  <BrokerSplitInspector
    isOpen={Boolean(props.lead)}
    panelKey={props.lead ? `dossier-${props.lead._id}` : null}
    onClose={props.onClose}
    ariaLabel="Client Dossier Inspector"
    size="wide"
    surface="slate"
    workspaceId={props.vertical === 'broker_os' ? 'broker-os-workspace' : 'developer-os-workspace'}
  >
    <ClientLeadDossierPanel {...props} />
  </BrokerSplitInspector>
);
