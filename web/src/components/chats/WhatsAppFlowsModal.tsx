'use client';

import React, { useEffect, useState } from 'react';
import { Tenant, Customer } from '@/types';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import {
  X,
  ClipboardList,
  Plus,
  Send,
  Sparkles,
  AlertCircle,
  Trash2,
  CheckCircle2,
  Play,
} from 'lucide-react';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';

export interface WhatsAppFlowField {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'select' | 'date' | 'phone' | 'number';
  required?: boolean;
  placeholder?: string;
  options?: string[];
}

export interface WhatsAppFlowDoc {
  _id: string;
  name: string;
  description?: string;
  vertical: string;
  flowType: 'booking' | 'intake' | 'feedback' | 'site_visit' | 'custom';
  metaFlowId: string;
  screenId: string;
  headerText?: string;
  bodyText: string;
  footerText?: string;
  ctaLabel: string;
  fields: WhatsAppFlowField[];
  status: 'DRAFT' | 'PUBLISHED' | 'DEPRECATED';
  submissionCount?: number;
}

interface WhatsAppFlowsModalProps {
  tenant: Tenant | null;
  customer: Customer | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const WhatsAppFlowsModal: React.FC<WhatsAppFlowsModalProps> = ({
  tenant,
  customer,
  onClose,
  onSuccess,
}) => {
  const { activeVertical } = useBranch();
  const effectiveVertical = activeVertical || tenant?.vertical || 'general';

  const [flows, setFlows] = useState<WhatsAppFlowDoc[]>([]);
  const [selectedFlowId, setSelectedFlowId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [mode, setMode] = useState<'select' | 'create' | 'simulate'>('select');

  // Create custom flow state
  const [newName, setNewName] = useState('');
  const [newFlowType, setNewFlowType] = useState<'booking' | 'intake' | 'feedback' | 'site_visit' | 'custom'>('intake');
  const [newHeader, setNewHeader] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newCta, setNewCta] = useState('Open Form');
  const [newFields, setNewFields] = useState<Array<{ label: string; type: WhatsAppFlowField['type']; optionsText: string }>>([
    { label: 'Preferred Date', type: 'date', optionsText: '' },
    { label: 'Service / Notes', type: 'textarea', optionsText: '' },
  ]);
  const [isCreating, setIsCreating] = useState(false);

  // Simulation values state
  const [simResponses, setSimResponses] = useState<Record<string, string>>({});

  const loadFlows = async () => {
    if (!tenant) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiClient<{ flows?: WhatsAppFlowDoc[] }>(
        `/api/flows?tenantId=${tenant.id}&vertical=${encodeURIComponent(effectiveVertical)}`
      );
      const list = Array.isArray(res?.flows) ? res.flows : [];
      setFlows(list);
      if (list.length > 0 && !selectedFlowId) {
        setSelectedFlowId(list[0]._id);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load WhatsApp Flows.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadFlows();
  }, [tenant?.id, effectiveVertical]);

  const selectedFlow = flows.find((f) => f._id === selectedFlowId) || flows[0] || null;

  useEffect(() => {
    if (!selectedFlow) return;
    const defaults: Record<string, string> = {};
    for (const f of selectedFlow.fields || []) {
      if (f.type === 'select' && f.options?.[0]) {
        defaults[f.key] = f.options[0];
      } else if (f.type === 'date') {
        defaults[f.key] = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      } else {
        defaults[f.key] = '';
      }
    }
    setSimResponses(defaults);
  }, [selectedFlow?._id]);

  const handleSendFlow = async () => {
    if (!tenant || !customer || !selectedFlow) return;
    setIsSending(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await apiClient(`/api/flows/${selectedFlow._id}/send`, {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          customerId: customer._id,
        }),
      });
      setSuccessMsg(`Flow "${selectedFlow.name}" sent to ${customer.name || customer.phone}.`);
      onSuccess();
      setTimeout(() => onClose(), 700);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not send WhatsApp Flow.');
    } finally {
      setIsSending(false);
    }
  };

  const handleSimulateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !customer || !selectedFlow) return;
    setIsSimulating(true);
    setErrorMsg(null);
    try {
      await apiClient(`/api/flows/${selectedFlow._id}/simulate-submit`, {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          customerId: customer._id,
          responses: simResponses,
        }),
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to record simulated Flow submission.');
    } finally {
      setIsSimulating(false);
    }
  };

  const handleCreateFlow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !newName.trim() || !newBody.trim()) {
      setErrorMsg('Flow title and WhatsApp message prompt are required.');
      return;
    }
    setIsCreating(true);
    setErrorMsg(null);
    try {
      const res = await apiClient<{ flow: WhatsAppFlowDoc }>('/api/flows', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          vertical: effectiveVertical,
          flowType: newFlowType,
          name: newName.trim(),
          headerText: newHeader.trim() || newName.trim(),
          bodyText: newBody.trim(),
          ctaLabel: newCta.trim() || 'Open Form',
          fields: newFields
            .filter((f) => f.label.trim())
            .map((f) => ({
              label: f.label.trim(),
              type: f.type,
              options:
                f.type === 'select'
                  ? f.optionsText
                      .split(',')
                      .map((o) => o.trim())
                      .filter(Boolean)
                  : undefined,
            })),
        }),
      });
      if (res?.flow) {
        setFlows((prev) => [res.flow, ...prev]);
        setSelectedFlowId(res.flow._id);
      }
      setNewName('');
      setNewHeader('');
      setNewBody('');
      setMode('select');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not create WhatsApp Flow.');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/[0.08] dark:bg-black/[0.2] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSending && !isCreating && !isSimulating) onClose();
      }}
    >
      <div className="bg-white/95 dark:bg-[#1a1a1e]/95 backdrop-blur-2xl rounded-[24px] shadow-2xl max-w-2xl w-full flex flex-col max-h-[90vh] overflow-hidden border border-slate-200/80 dark:border-white/15">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between bg-white/60 dark:bg-white/[0.04]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-xl bg-[#008069] text-white flex items-center justify-center">
              <ClipboardList className="w-3.5 h-3.5" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                WhatsApp Flows
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Native in-chat booking &amp; intake forms for {customer?.name || customer?.phone}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {mode === 'select' ? (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setMode('create');
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-[#008069] dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 hover:bg-emerald-100/70 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Flow</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setMode('select');
                }}
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/10 hover:bg-slate-200/70 transition cursor-pointer"
              >
                Back to Flows
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {mode === 'select' && (
            <>
              {isLoading ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  Loading interactive Flows
                </div>
              ) : flows.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  No Flows found yet. Create a custom booking or intake Flow to begin.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  {/* Left: Flow List */}
                  <div className="md:col-span-5 space-y-2">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Available Flows
                    </div>
                    {flows.map((flow) => {
                      const active = selectedFlow?._id === flow._id;
                      return (
                        <button
                          key={flow._id}
                          type="button"
                          onClick={() => setSelectedFlowId(flow._id)}
                          className={`w-full text-left p-3 rounded-2xl border transition cursor-pointer ${
                            active
                              ? 'bg-[#008069]/10 dark:bg-emerald-500/15 border-[#008069]/50 dark:border-emerald-400/50'
                              : 'bg-slate-50/80 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 hover:bg-slate-100/80 dark:hover:bg-white/[0.08]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                              {flow.name}
                            </span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white/80 dark:bg-white/10 text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                              {flow.fields?.length || 0} fields
                            </span>
                          </div>
                          {flow.description && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                              {flow.description}
                            </p>
                          )}
                          <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
                            <span className="capitalize">{flow.flowType.replace('_', ' ')}</span>
                            <span>{flow.submissionCount || 0} submissions</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Right: Live WhatsApp Card + Native Screen Preview */}
                  <div className="md:col-span-7">
                    {selectedFlow && (
                      <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-[#efeae2] dark:bg-[#0b141a] p-4 space-y-3">
                        <div className="bg-white dark:bg-[#202c33] rounded-2xl p-3.5 shadow-xs space-y-2 max-w-sm">
                          {selectedFlow.headerText && (
                            <div className="text-xs font-bold text-slate-900 dark:text-white">
                              {selectedFlow.headerText}
                            </div>
                          )}
                          <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                            {selectedFlow.bodyText}
                          </p>
                          {selectedFlow.footerText && (
                            <div className="text-[10.5px] text-slate-400">
                              {selectedFlow.footerText}
                            </div>
                          )}
                          <div className="pt-2 border-t border-slate-100 dark:border-white/10 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#008069] dark:text-emerald-400">
                            <ClipboardList className="w-3.5 h-3.5" />
                            <span>{selectedFlow.ctaLabel || 'Open Form'}</span>
                          </div>
                        </div>

                        {/* Screen Fields Preview */}
                        <div className="rounded-2xl bg-white/90 dark:bg-[#181920]/95 border border-slate-200/70 dark:border-white/10 p-3.5 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                              <Sparkles className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                              In-Chat Form Screen ({selectedFlow.screenId})
                            </span>
                            <button
                              type="button"
                              onClick={() => setMode('simulate')}
                              className="text-[11px] font-semibold text-[#008069] dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Play className="w-3 h-3" />
                              <span>Simulate Submit</span>
                            </button>
                          </div>

                          <div className="space-y-1.5">
                            {(selectedFlow.fields || []).map((field, idx) => (
                              <div
                                key={`${field.key}_${idx}`}
                                className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 text-xs"
                              >
                                <span className="font-medium text-slate-800 dark:text-slate-200">
                                  {field.label}
                                  {field.required && <span className="text-rose-500 ml-0.5">*</span>}
                                </span>
                                <span className="text-[10.5px] text-slate-500 dark:text-slate-400 capitalize">
                                  {field.type}
                                  {field.type === 'select' && field.options?.length
                                    ? ` (${field.options.length})`
                                    : ''}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {mode === 'simulate' && selectedFlow && (
            <form onSubmit={handleSimulateSubmit} className="space-y-3">
              <div className="p-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-700/40 text-xs text-amber-900 dark:text-amber-200">
                Test how a customer&apos;s completed WhatsApp Flow (<code className="font-mono">nfm_reply</code>) appears in chat and saves to CRM custom fields.
              </div>

              {(selectedFlow.fields || []).map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {field.label}
                  </label>
                  {field.type === 'select' && field.options?.length ? (
                    <SalonSelect
                      value={simResponses[field.key] || ''}
                      onValueChange={(val) => setSimResponses((prev) => ({ ...prev, [field.key]: val }))}
                    >
                      {field.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </SalonSelect>
                  ) : field.type === 'textarea' ? (
                    <textarea
                      rows={2}
                      value={simResponses[field.key] || ''}
                      onChange={(e) =>
                        setSimResponses((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}`}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none"
                    />
                  ) : (
                    <input
                      type={field.type === 'date' ? 'date' : field.type === 'number' ? 'number' : 'text'}
                      value={simResponses[field.key] || ''}
                      onChange={(e) =>
                        setSimResponses((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}`}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none"
                    />
                  )}
                </div>
              ))}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMode('select')}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/10 hover:bg-slate-200/70 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSimulating}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#008069] hover:bg-[#00725c] disabled:opacity-50 transition cursor-pointer"
                >
                  {isSimulating ? 'Recording...' : 'Record Flow Submission'}
                </button>
              </div>
            </form>
          )}

          {mode === 'create' && (
            <form onSubmit={handleCreateFlow} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Flow Title *
                  </label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Bridal Consultation Intake"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Flow Type
                  </label>
                  <SalonSelect
                    value={newFlowType}
                    onValueChange={(v) => setNewFlowType(v as any)}
                  >
                    <option value="booking">Booking</option>
                    <option value="intake">Intake Form</option>
                    <option value="site_visit">Site Visit</option>
                    <option value="feedback">Feedback</option>
                    <option value="custom">Custom</option>
                  </SalonSelect>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Card Header
                  </label>
                  <input
                    type="text"
                    value={newHeader}
                    onChange={(e) => setNewHeader(e.target.value)}
                    placeholder="e.g. Book Your Visit"
                    maxLength={60}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Button CTA Label (Max 20 chars)
                  </label>
                  <input
                    type="text"
                    value={newCta}
                    onChange={(e) => setNewCta(e.target.value)}
                    maxLength={20}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Prompt Message *
                </label>
                <textarea
                  rows={2}
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                  placeholder="Tap below to choose your service and preferred time directly inside WhatsApp"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none"
                  required
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Form Screen Fields ({newFields.length}/10)
                  </label>
                  {newFields.length < 10 && (
                    <button
                      type="button"
                      onClick={() =>
                        setNewFields((prev) => [...prev, { label: '', type: 'text', optionsText: '' }])
                      }
                      className="text-xs font-semibold text-[#008069] dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Field</span>
                    </button>
                  )}
                </div>

                {newFields.map((field, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-slate-50/80 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={field.label}
                        onChange={(e) => {
                          const next = [...newFields];
                          next[idx] = { ...next[idx], label: e.target.value };
                          setNewFields(next);
                        }}
                        placeholder="Field label"
                        className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none"
                      />
                      <div className="w-32">
                        <SalonSelect
                          value={field.type}
                          onValueChange={(val) => {
                            const next = [...newFields];
                            next[idx] = { ...next[idx], type: val as any };
                            setNewFields(next);
                          }}
                        >
                          <option value="text">Text</option>
                          <option value="textarea">Notes</option>
                          <option value="select">Dropdown</option>
                          <option value="date">Date</option>
                          <option value="number">Number</option>
                        </SalonSelect>
                      </div>
                      {newFields.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setNewFields((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {field.type === 'select' && (
                      <input
                        type="text"
                        value={field.optionsText}
                        onChange={(e) => {
                          const next = [...newFields];
                          next[idx] = { ...next[idx], optionsText: e.target.value };
                          setNewFields(next);
                        }}
                        placeholder="Comma-separated options (e.g. Morning, Afternoon, Evening)"
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none"
                      />
                    )}
                  </div>
                ))}
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMode('select')}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/10 hover:bg-slate-200/70 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#008069] hover:bg-[#00725c] disabled:opacity-50 transition cursor-pointer"
                >
                  {isCreating ? 'Creating...' : 'Save Flow'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer for Select Mode */}
        {mode === 'select' && (
          <div className="px-5 py-3.5 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between bg-white/60 dark:bg-white/[0.04]">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Dispatched inside active 24h window via Meta Cloud API Flow v3
            </span>
            <button
              type="button"
              onClick={handleSendFlow}
              disabled={!selectedFlow || !customer || isSending}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#008069] hover:bg-[#00725c] disabled:opacity-50 transition cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSending ? 'Sending Flow...' : 'Send Flow to Chat'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
