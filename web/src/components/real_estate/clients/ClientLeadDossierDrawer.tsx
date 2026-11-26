'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  X,
  Phone,
  PhoneCall,
  MessageSquare,
  Calendar,
  FileCheck,
  Briefcase,
  ShieldCheck,
  Plus,
  ChevronDown,
  ChevronUp,
  Volume2,
  Loader2,
  Send,
  Pencil,
  RefreshCw
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { Customer, Message } from '@/types';
import { CallRecord, DeveloperStaffMember, RealEstateLead } from '@/types/realEstate';
import { extractErrorMessage, formatCompactMoney } from '../shared/realEstateUtils';
import {
  CLEAN_BTN_PRIMARY,
  CLEAN_BTN_SECONDARY,
  CLEAN_INPUT_CLASS,
  CLIENT_STAGES,
  FIELD_LABEL_CLASS,
  PRESET_SEGMENTS,
  formatCallDuration,
  formatSentimentLabel,
  formatShortDateTime,
  getSentimentToneClass,
  getStageToneClass
} from './clientHelpers';

interface ClientLeadDossierDrawerProps {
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

export const ClientLeadDossierDrawer: React.FC<ClientLeadDossierDrawerProps> = ({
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
  onNotify
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'calls' | 'registrations' | 'timeline'>('calls');
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [recentMessages, setRecentMessages] = useState<Message[]>([]);
  const [linkedCustomer, setLinkedCustomer] = useState<Customer | null>(null);
  const [isLoadingDossier, setIsLoadingDossier] = useState(false);
  const [expandedTranscripts, setExpandedTranscripts] = useState<Record<string, boolean>>({});
  const [newSegment, setNewSegment] = useState('');
  const [newNote, setNewNote] = useState('');
  const [eoiInput, setEoiInput] = useState('');
  const [notesEdit, setNotesEdit] = useState('');
  const [nextFollowUpEdit, setNextFollowUpEdit] = useState('');
  const [isSavingField, setIsSavingField] = useState(false);
  const [editingCallId, setEditingCallId] = useState<string | null>(null);
  const [editingCallSummary, setEditingCallSummary] = useState('');
  const [editingCallOutcome, setEditingCallOutcome] = useState('');
  const [retryingCallId, setRetryingCallId] = useState<string | null>(null);
  const [sendingFollowUpId, setSendingFollowUpId] = useState<string | null>(null);
  const [nowTs, setNowTs] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setNowTs(Date.now()), 0);
    return () => clearTimeout(t);
  }, [lead?._id]);

  useEffect(() => {
    if (!lead) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lead, onClose]);

  const onLeadUpdatedRef = useRef(onLeadUpdated);
  useEffect(() => {
    onLeadUpdatedRef.current = onLeadUpdated;
  }, [onLeadUpdated]);

  const leadId = lead?._id;

  const loadDossier = useCallback(async () => {
    if (!leadId) return;
    try {
      const res = await apiClient(`/api/real-estate/leads/${leadId}/dossier?vertical=${vertical}`, {
        headers: { 'x-active-vertical': vertical }
      });
      if (res?.lead) {
        onLeadUpdatedRef.current(res.lead);
        setNotesEdit(res.lead.notes || '');
        setNextFollowUpEdit(
          res.lead.nextFollowUpAt ? new Date(res.lead.nextFollowUpAt).toISOString().slice(0, 16) : ''
        );
      }
      setLinkedCustomer(res?.customer || null);
      setCalls(Array.isArray(res?.calls) ? res.calls : []);
      setRecentMessages(Array.isArray(res?.recentMessages) ? res.recentMessages : []);
    } catch {
      // Keep current lead view if dossier refresh hits transient error
    } finally {
      setIsLoadingDossier(false);
    }
  }, [leadId]);

  useEffect(() => {
    if (!leadId) return;
    const t = setTimeout(() => {
      void loadDossier();
    }, 0);
    return () => clearTimeout(t);
  }, [leadId, loadDossier]);

  useEffect(() => {
    if (!leadId) return;
    const onUpdated = () => {
      void loadDossier();
    };
    window.addEventListener('tharo:metadata_updated', onUpdated);
    return () => window.removeEventListener('tharo:metadata_updated', onUpdated);
  }, [leadId, loadDossier]);

  if (!lead) return null;

  const updateLeadFields = async (patch: Record<string, unknown>, toastMsg?: string) => {
    setIsSavingField(true);
    try {
      const res = await apiClient(`/api/real-estate/leads/${lead._id}`, {
        method: 'PUT',
        headers: { 'x-active-vertical': vertical },
        body: JSON.stringify(patch)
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
    updateLeadFields(
      {
        assignedAgentName: staffName || '',
        assignedAgentId: member && !member.id.startsWith('roster:') ? member.id : ''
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
          ...(type === 'EOI Token' ? { eoiAmount: Number(eoiInput || 500000) } : {})
        })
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
          outcome: editingCallOutcome || undefined
        })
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
        method: 'POST'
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
        body: JSON.stringify({})
      });
      window.dispatchEvent(new Event('tharo:metadata_updated'));
      onNotify('WhatsApp follow-up dispatched and synced in Chats.');
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not send WhatsApp follow-up.'), 'error');
    } finally {
      setSendingFollowUpId(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.14 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[95] flex justify-end bg-slate-950/35 backdrop-blur-xs"
    >
      <motion.div
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-2xl h-full bg-white/96 dark:bg-[#14151a]/96 backdrop-blur-xl border-l border-slate-200/90 dark:border-white/[0.12] flex flex-col shadow-2xl"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/[0.08] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100 truncate">
                {lead.name}
              </h2>
              <span className={`text-xs font-semibold ${getStageToneClass(lead.stage)}`}>
                {lead.stage}
              </span>
              {lead.rating && (
                <span className="text-xs text-slate-500 dark:text-zinc-400">
                  · {lead.rating} ({lead.score}/100)
                </span>
              )}
            </div>
            <div className="text-xs text-slate-500 dark:text-zinc-400 mt-1 flex flex-wrap items-center gap-2 tabular-nums">
              <span>{lead.phone}</span>
              {lead.email && <span>· {lead.email}</span>}
              {lead.interestedProject && <span>· {lead.interestedProject}</span>}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dossier"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:bg-white/[0.08] dark:hover:text-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Routing & Calling Bar */}
        <div className="px-6 py-3 bg-slate-50/70 dark:bg-white/[0.02] border-b border-slate-200/80 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={lead.assignedAgentName || ''}
              onChange={(e) => handleAssignStaff(e.target.value)}
              aria-label="Assigned Staff"
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#18181d] border border-slate-200 dark:border-white/[0.1] text-xs font-medium text-slate-800 dark:text-zinc-200 outline-none"
            >
              <option value="">Unassigned Staff</option>
              {staffList.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={lead.stage}
              onChange={(e) =>
                updateLeadFields({ stage: e.target.value }, `Stage moved to ${e.target.value}.`)
              }
              aria-label="Lead Stage"
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#18181d] border border-slate-200 dark:border-white/[0.1] text-xs font-medium text-slate-800 dark:text-zinc-200 outline-none"
            >
              {CLIENT_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenCallModal(lead, 'twilio')}
              className={CLEAN_BTN_PRIMARY}
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Twilio Call</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenCallModal(lead, 'manual')}
              className={CLEAN_BTN_SECONDARY}
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Manual Call</span>
            </button>
            {onOpenQuickSiteVisit && (
              <button
                type="button"
                onClick={() => onOpenQuickSiteVisit(lead)}
                className={CLEAN_BTN_SECONDARY}
              >
                <Calendar className="w-3.5 h-3.5 text-sky-600" />
                <span>Book Site Visit</span>
              </button>
            )}
            {onOpenQuickDeal && (
              <button
                type="button"
                onClick={() => onOpenQuickDeal(lead)}
                className={CLEAN_BTN_SECONDARY}
              >
                <Briefcase className="w-3.5 h-3.5 text-emerald-600" />
                <span>Convert to Deal</span>
              </button>
            )}
            {onOpenDeveloperRegister && (
              <button
                type="button"
                onClick={() => onOpenDeveloperRegister(lead)}
                className={CLEAN_BTN_SECONDARY}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Register with Developer</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenChats(lead)}
              className={CLEAN_BTN_SECONDARY}
            >
              <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
              <span>Open in Chats</span>
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200/80 dark:border-white/[0.08] flex items-center gap-5 text-xs overflow-x-auto">
          {[
            { id: 'calls', label: `Calls & Summaries (${calls.length})` },
            {
              id: 'registrations',
              label: `Developer Tags (${lead.developerRegistrations?.length || 0})`
            },
            { id: 'overview', label: 'Profile & Segments' },
            { id: 'timeline', label: 'Chats & Activity' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                setActiveTab(tab.id as 'overview' | 'calls' | 'registrations' | 'timeline')
              }
              className={`pb-2.5 font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {activeTab === 'calls' && (
            <div className="space-y-4">
              {isLoadingDossier && calls.length === 0 ? (
                <div className="py-10 text-center text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading call intelligence...</span>
                </div>
              ) : calls.length === 0 ? (
                <div className="p-6 rounded-xl border border-slate-200/80 dark:border-white/[0.08] text-center space-y-2">
                  <div className="font-semibold text-slate-800 dark:text-zinc-200">
                    No calls recorded yet
                  </div>
                  <p className="text-slate-500 dark:text-zinc-400">
                    Place a Twilio call for automatic recording and AI transcription summary, or log a Manual call summary.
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
                      className="p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#16161b] space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-zinc-100">
                            {call.mode === 'twilio'
                              ? 'Twilio Voice Call'
                              : 'Manual Call Summary'}
                            {' · '}
                            {call.outcome || call.status}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                            {formatShortDateTime(call.createdAt)} · Duration{' '}
                            {formatCallDuration(call.durationSeconds)}
                            {call.agentName ? ` · By ${call.agentName}` : ''}
                          </div>
                        </div>
                        <span className={`font-semibold text-[11px] ${getSentimentToneClass(call.sentiment)}`}>
                          {formatSentimentLabel(call.sentiment)}
                        </span>
                      </div>

                      {editingCallId === call._id ? (
                        <div className="space-y-2 p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08]">
                          <input
                            type="text"
                            value={editingCallOutcome}
                            onChange={(e) => setEditingCallOutcome(e.target.value)}
                            placeholder="Outcome (e.g. Connected, Callback Requested)"
                            className={CLEAN_INPUT_CLASS}
                          />
                          <textarea
                            rows={3}
                            value={editingCallSummary}
                            onChange={(e) => setEditingCallSummary(e.target.value)}
                            className={CLEAN_INPUT_CLASS}
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingCallId(null)}
                              className={CLEAN_BTN_SECONDARY}
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEditedCall(call._id)}
                              disabled={isSavingField}
                              className={CLEAN_BTN_PRIMARY}
                            >
                              Save &amp; Sync
                            </button>
                          </div>
                        </div>
                      ) : (
                        call.summary && (
                          <p className="text-slate-700 dark:text-zinc-300 leading-relaxed">
                            {call.summary}
                          </p>
                        )
                      )}

                      {call.summaryBullets && call.summaryBullets.length > 0 && editingCallId !== call._id && (
                        <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-zinc-300">
                          {call.summaryBullets.map((b, idx) => (
                            <li key={idx}>{b}</li>
                          ))}
                        </ul>
                      )}

                      {call.actionItems && call.actionItems.length > 0 && (
                        <div className="pt-1">
                          <div className="font-medium text-slate-600 dark:text-zinc-400 mb-1">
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
                        <div className="text-[11px] text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Follow-Up: {formatShortDateTime(call.nextFollowUpAt)}</span>
                        </div>
                      )}

                      {unappliedSegments.length > 0 && (
                        <div className="pt-1 flex items-center justify-between gap-2 text-[11px] bg-slate-50 dark:bg-white/[0.03] px-3 py-2 rounded-lg">
                          <span className="text-slate-600 dark:text-zinc-300">
                            Suggested segments: {unappliedSegments.join(', ')}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAddSegments(unappliedSegments)}
                            className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            Apply to Client &amp; Chats
                          </button>
                        </div>
                      )}

                      <div className="pt-1.5 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-3">
                          {call.transcript && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedTranscripts((prev) => ({
                                  ...prev,
                                  [call._id]: !prev[call._id]
                                }))
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            >
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                              <span>{isExpanded ? 'Hide Full Transcript' : 'View Full Transcript'}</span>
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
                              <span>Edit Summary</span>
                            </button>
                          )}
                          {call.mode === 'twilio' &&
                            (call.transcriptionStatus === 'failed' || call.recordingUrl) && (
                              <button
                                type="button"
                                onClick={() => handleRetryTranscription(call._id)}
                                disabled={retryingCallId === call._id}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:text-emerald-700 cursor-pointer disabled:opacity-50"
                              >
                                <RefreshCw
                                  className={`w-3 h-3 ${retryingCallId === call._id ? 'animate-spin' : ''}`}
                                />
                                <span>Re-analyze</span>
                              </button>
                            )}
                          {['no-answer', 'busy', 'failed', 'canceled'].includes(call.status) && (
                            <button
                              type="button"
                              onClick={() => handleSendMissedCallWhatsApp(call._id)}
                              disabled={sendingFollowUpId === call._id}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer disabled:opacity-50"
                            >
                              <MessageSquare className="w-3 h-3" />
                              <span>Send WhatsApp Follow-Up</span>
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
                            <span>Audio Recording</span>
                          </a>
                        )}
                      </div>

                      {isExpanded && call.transcript && (
                        <pre className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed p-3 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200/70 dark:border-white/[0.07] text-slate-700 dark:text-zinc-300">
                          {call.transcript}
                        </pre>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'registrations' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-zinc-100">
                    Developer Lead Registrations &amp; Validity
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Time-stamped developer protection tags with First-to-Register dedupe
                  </div>
                </div>
                {onOpenDeveloperRegister && (
                  <button
                    type="button"
                    onClick={() => onOpenDeveloperRegister(lead)}
                    className={CLEAN_BTN_PRIMARY}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Register Lead</span>
                  </button>
                )}
              </div>

              {(!lead.developerRegistrations || lead.developerRegistrations.length === 0) ? (
                <div className="p-6 rounded-xl border border-slate-200/80 dark:border-white/[0.08] text-center space-y-2">
                  <div className="font-semibold text-slate-800 dark:text-zinc-200">
                    No developer registrations yet
                  </div>
                  <p className="text-slate-500 dark:text-zinc-400">
                    Register this buyer with one or more developers to lock your CP claim window before scheduling a site visit.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {[...lead.developerRegistrations].reverse().map((reg) => {
                    const expTs = reg.expiresAt ? new Date(reg.expiresAt).getTime() : 0;
                    const daysLeft =
                      nowTs > 0 && expTs > 0 ? Math.ceil((expTs - nowTs) / 86400000) : reg.validityDays;
                    const isConflict = reg.status === 'Rejected - Duplicate';
                    const isExpired = daysLeft < 0 || reg.status === 'Expired';

                    return (
                      <div
                        key={reg.registrationCode}
                        className="p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#16161b] space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-zinc-100">
                              {reg.developerName} · {reg.projectName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                              {reg.registrationCode} · Ref {reg.acknowledgementRef || 'Issued'} · Submitted{' '}
                              {formatShortDateTime(reg.submittedAt)}
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-semibold ${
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

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-white/[0.06] text-[11px]">
                          <span className="tabular-nums text-slate-600 dark:text-zinc-300">
                            {isExpired
                              ? `Expired ${Math.abs(daysLeft)}d ago`
                              : `${daysLeft}d protection remaining (until ${formatShortDateTime(
                                  reg.expiresAt
                                )})`}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const res = await apiClient(
                                    `/api/real-estate/leads/${lead._id}/registrations/${reg.registrationCode}`,
                                    {
                                      method: 'PATCH',
                                      headers: { 'x-active-vertical': vertical },
                                      body: JSON.stringify({ renewDays: 30 })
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
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'overview' && (
            <div className="space-y-5">
              {/* Segments Section synced with Chats */}
              <div className="p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-zinc-100">
                    Segmentation
                  </span>
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    Synced with Chats Labels
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(!lead.segments || lead.segments.length === 0) ? (
                    <span className="text-slate-400">No segments assigned yet</span>
                  ) : (
                    lead.segments.map((seg) => (
                      <span
                        key={seg}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-white/[0.04] text-slate-800 dark:text-zinc-200 text-[11px] font-medium"
                      >
                        <span>{seg}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveSegment(seg)}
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
                        handleAddSegments([newSegment]);
                      }
                    }}
                    placeholder="Add custom segment (e.g. Penthouse, Q4 Closing)"
                    className={CLEAN_INPUT_CLASS}
                  />
                  <button
                    type="button"
                    onClick={() => handleAddSegments([newSegment])}
                    disabled={isSavingField || !newSegment.trim()}
                    className={CLEAN_BTN_SECONDARY}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {PRESET_SEGMENTS.filter(
                    (p) => !(lead.segments || []).some((s) => s.toLowerCase() === p.toLowerCase())
                  )
                    .slice(0, 6)
                    .map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleAddSegments([preset])}
                        className="px-2 py-1 rounded-md border border-dashed border-slate-300 dark:border-white/[0.14] text-[11px] text-slate-600 dark:text-zinc-400 hover:border-emerald-500 hover:text-emerald-700 cursor-pointer"
                      >
                        + {preset}
                      </button>
                    ))}
                </div>
              </div>

              {/* Requirements & EOI */}
              <div className="grid grid-cols-2 gap-3 p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">Budget Range</div>
                  <div className="font-semibold text-slate-900 dark:text-zinc-100 mt-0.5 tabular-nums">
                    {formatCompactMoney(lead.budgetMin, lead.currency)} to{' '}
                    {formatCompactMoney(lead.budgetMax, lead.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">Source &amp; Batch</div>
                  <div className="font-semibold text-slate-900 dark:text-zinc-100 mt-0.5">
                    {lead.source}
                    {lead.batchName ? ` · ${lead.batchName}` : ''}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">Unit Interest</div>
                  <div className="font-semibold text-slate-900 dark:text-zinc-100 mt-0.5">
                    {lead.preferredType}
                    {lead.preferredLocations?.length ? ` · ${lead.preferredLocations.join(', ')}` : ''}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">EOI Token</div>
                  <div className="font-semibold text-slate-900 dark:text-zinc-100 mt-0.5 tabular-nums">
                    {lead.eoiAmount && lead.eoiAmount > 0
                      ? `${formatCompactMoney(lead.eoiAmount, lead.currency)} (${lead.eoiReceiptNumber || 'Issued'})`
                      : 'None recorded'}
                  </div>
                </div>
              </div>

              {/* Editable Follow-Up & Notes */}
              <div className="p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={FIELD_LABEL_CLASS}>Next Follow-Up</label>
                    <input
                      type="datetime-local"
                      value={nextFollowUpEdit}
                      onChange={(e) => setNextFollowUpEdit(e.target.value)}
                      className={CLEAN_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={FIELD_LABEL_CLASS}>Temperature</label>
                    <select
                      value={lead.rating || 'Warm'}
                      onChange={(e) =>
                        updateLeadFields({ rating: e.target.value }, 'Temperature updated.')
                      }
                      className={CLEAN_INPUT_CLASS}
                    >
                      <option value="Hot">Hot</option>
                      <option value="Warm">Warm</option>
                      <option value="Cold">Cold</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className={FIELD_LABEL_CLASS}>Client Dossier Notes</label>
                  <textarea
                    rows={3}
                    value={notesEdit}
                    onChange={(e) => setNotesEdit(e.target.value)}
                    placeholder="Key preferences, decision makers, unit floor requirements..."
                    className={CLEAN_INPUT_CLASS}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1000}
                      value={eoiInput}
                      onChange={(e) => setEoiInput(e.target.value)}
                      placeholder="EOI amount"
                      className="w-32 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#0d0e11] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddActivity('EOI Token')}
                      className={CLEAN_BTN_SECONDARY}
                    >
                      <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Record EOI</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateLeadFields(
                        {
                          notes: notesEdit,
                          nextFollowUpAt: nextFollowUpEdit || undefined
                        },
                        'Profile details saved.'
                      )
                    }
                    disabled={isSavingField}
                    className={CLEAN_BTN_PRIMARY}
                  >
                    Save Details
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'timeline' && (
            <div className="space-y-5">
              {/* Quick Note */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddActivity('Note');
                    }
                  }}
                  placeholder="Log a quick note on client timeline..."
                  className={CLEAN_INPUT_CLASS}
                />
                <button
                  type="button"
                  onClick={() => handleAddActivity('Note')}
                  disabled={!newNote.trim()}
                  className={CLEAN_BTN_PRIMARY}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Log Note</span>
                </button>
              </div>

              {/* Linked Chat Preview */}
              <div className="p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-zinc-100">
                    Chats Sync Status
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenChats(lead)}
                    className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Open Full Thread in Chats
                  </button>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                  {linkedCustomer
                    ? `Linked to Chats contact ${linkedCustomer.name} (${linkedCustomer.phone}) · Tags: ${
                        linkedCustomer.tags?.length ? linkedCustomer.tags.join(', ') : 'None'
                      }`
                    : 'Contact will sync automatically when opened in Chats or called.'}
                </div>
                {recentMessages.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-white/[0.06] max-h-48 overflow-y-auto">
                    {recentMessages.slice(-6).map((msg) => (
                      <div
                        key={msg._id}
                        className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] text-[11px] space-y-0.5"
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
                        <p className="text-slate-700 dark:text-zinc-300 whitespace-pre-line line-clamp-3">
                          {msg.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Activity Timeline */}
              <div className="space-y-2">
                <div className="font-semibold text-slate-900 dark:text-zinc-100">
                  Activity Log
                </div>
                {(!lead.activities || lead.activities.length === 0) ? (
                  <div className="text-slate-400">No CRM activities logged yet.</div>
                ) : (
                  [...lead.activities].reverse().map((act, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-slate-200/80 dark:border-white/[0.08] flex items-start justify-between gap-3"
                    >
                      <div>
                        <div className="font-medium text-slate-800 dark:text-zinc-200">
                          {act.type}
                        </div>
                        <div className="text-slate-600 dark:text-zinc-300 mt-0.5">{act.summary}</div>
                      </div>
                      <div className="text-[11px] text-slate-400 text-right shrink-0">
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
      </motion.div>
    </motion.div>
  );
};
