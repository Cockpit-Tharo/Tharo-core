'use client';

import React, { useState, useEffect } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Copy,
  Check,
  ExternalLink,
  Send,
  CalendarDays,
  FileSignature,
  CreditCard,
  UserPlus,
  MessageSquare,
  CheckCircle2
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { DentalConsentForm, DentalInvoice, DentalPatientEMR } from '@/types/dental';

const SHEET_SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.85 };

interface DentalDemoLinksModalProps {
  isOpen: boolean;
  onClose: () => void;
  clinicSlug: string;
  clinicName: string;
  branchId: string;
  patients: DentalPatientEMR[];
  invoices: DentalInvoice[];
  forms?: DentalConsentForm[];
  onRefresh?: () => void;
}

export const DentalDemoLinksModal: React.FC<DentalDemoLinksModalProps> = ({
  isOpen,
  onClose,
  clinicSlug,
  clinicName,
  branchId,
  patients,
  invoices,
  forms = [],
  onRefresh
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState<string>(patients[0]?.customerId || '');
  const [sendingKey, setSendingKey] = useState<string | null>(null);
  const [simulatedPreview, setSimulatedPreview] = useState<{
    recipient: string;
    phone: string;
    message: string;
    link: string;
    dispatchedLive?: boolean;
  } | null>(null);
  const [quickInviteName, setQuickInviteName] = useState('');
  const [quickInviteEmail, setQuickInviteEmail] = useState('');
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [liveForms, setLiveForms] = useState<DentalConsentForm[]>(forms);

  useEffect(() => {
    if (forms && forms.length > 0) {
      setLiveForms(forms);
      return;
    }
    if (!isOpen) return;
    apiClient<{ forms: DentalConsentForm[] }>(`/api/dental/forms?branchId=${encodeURIComponent(branchId)}`)
      .then(res => {
        if (Array.isArray(res?.forms)) setLiveForms(res.forms);
      })
      .catch(() => {});
  }, [isOpen, branchId, forms]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const bookingUrl = `${origin}/book/${encodeURIComponent(clinicSlug || 'calicut-dental')}`;

  const unpaidInvoices = invoices.filter(inv => Number(inv.pendingDue || 0) > 0).slice(0, 4);
  const pendingForms = liveForms.filter(f => f.status === 'pending_signature').slice(0, 4);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(prev => (prev === key ? null : prev)), 2200);
    } catch {
      setErrorMsg('Clipboard access blocked. Copy the link directly from the field.');
    }
  };

  const handleSendBookingLinkWhatsApp = async () => {
    const patient = patients.find(p => p.customerId === selectedPatientId) || patients[0];
    if (!patient) {
      setErrorMsg('Add at least one patient to send a WhatsApp booking link.');
      return;
    }
    setSendingKey('booking');
    setErrorMsg(null);
    try {
      const res = await apiClient<{ dispatchedLive?: boolean; bookingUrl?: string }>('/api/dental/appointments/send-booking-link', {
        method: 'POST',
        body: JSON.stringify({
          patientName: patient.name,
          patientPhone: patient.phone,
          branchId,
          bookingUrl
        })
      });
      setSimulatedPreview({
        recipient: patient.name,
        phone: patient.phone,
        link: res?.bookingUrl || bookingUrl,
        dispatchedLive: res?.dispatchedLive,
        message: `Hello ${patient.name}, you can book your dental checkup or follow-up appointment online at ${clinicName} using this link:\n${res?.bookingUrl || bookingUrl}`
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to dispatch booking link');
    } finally {
      setSendingKey(null);
    }
  };

  const handleDispatchInvoicePayLink = async (inv: DentalInvoice) => {
    setSendingKey(`inv_${inv._id}`);
    setErrorMsg(null);
    try {
      const res = await apiClient<{ paymentLinkUrl?: string; dispatchedLive?: boolean }>(`/api/dental/invoices/${inv._id}/payment-link`, {
        method: 'POST',
        body: JSON.stringify({ sendWhatsApp: true })
      });
      const link = res?.paymentLinkUrl || inv.paymentLinkUrl || `${origin}/pay/${inv.invoiceNumber}`;
      setSimulatedPreview({
        recipient: inv.patientName,
        phone: inv.patientPhone,
        link,
        dispatchedLive: res?.dispatchedLive,
        message: `Hello ${inv.patientName}, please settle your pending balance of Rs.${Number(inv.pendingDue || inv.grandTotal).toLocaleString('en-IN')} for Invoice ${inv.invoiceNumber} at ${clinicName}:\n${link}`
      });
      if (onRefresh) onRefresh();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate payment link');
    } finally {
      setSendingKey(null);
    }
  };

  const handleGenerateTestStaffInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInviteName.trim() || !quickInviteEmail.trim()) {
      setErrorMsg('Enter doctor name and email to generate an onboarding link.');
      return;
    }
    setSendingKey('invite');
    setErrorMsg(null);
    try {
      const res = await apiClient<{ inviteUrl?: string; staff?: { inviteToken?: string } }>('/api/dental/staff/invite', {
        method: 'POST',
        body: JSON.stringify({
          name: quickInviteName.trim(),
          email: quickInviteEmail.trim(),
          roleName: 'Doctor',
          branchId: branchId === 'all' ? 'branch_calicut' : branchId,
          designation: 'Associate Dental Surgeon'
        })
      });
      const token = res?.staff?.inviteToken;
      const url = res?.inviteUrl || (token ? `${origin}/accept-invite?token=${token}` : `${origin}/accept-invite`);
      setGeneratedInviteUrl(url);
      setQuickInviteName('');
      setQuickInviteEmail('');
      if (onRefresh) onRefresh();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate staff invite link');
    } finally {
      setSendingKey(null);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md bg-slate-900/15 dark:bg-black/35"
            onClick={onClose}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 12 }}
              transition={SHEET_SPRING}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white/95 dark:bg-[#1C1C22]/95 border border-slate-200/80 dark:border-white/10 shadow-2xl p-5 space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Demo Links & Patient Sharing Hub
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Generate, test, copy, or simulate WhatsApp dispatch for live clinic patient links
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
                  {errorMsg}
                </div>
              )}

              {/* 1. Public Online Booking Link */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <CalendarDays className="w-4 h-4 text-teal-600" />
                    <span>Public Online Booking Page</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy('booking', bookingUrl)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500 flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === 'booking' ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'booking' ? 'Copied' : 'Copy URL'}</span>
                    </button>
                    <a
                      href={bookingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Demo Page</span>
                    </a>
                  </div>
                </div>

                <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 truncate">
                  {bookingUrl}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <select
                    value={selectedPatientId}
                    onChange={e => setSelectedPatientId(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-white"
                  >
                    {patients.length === 0 ? (
                      <option value="">No patients seeded</option>
                    ) : (
                      patients.map(p => (
                        <option key={p.customerId} value={p.customerId}>
                          {p.name} ({p.phone})
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    type="button"
                    disabled={sendingKey === 'booking' || patients.length === 0}
                    onClick={handleSendBookingLinkWhatsApp}
                    className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sendingKey === 'booking' ? 'Sending...' : 'Send Link on WhatsApp'}</span>
                  </button>
                </div>
              </div>

              {/* 2. Unpaid Invoices Payment Links */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <CreditCard className="w-4 h-4 text-teal-600" />
                  <span>Invoice & Balance Payment Links</span>
                </div>
                {unpaidInvoices.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No pending balance invoices available to share.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {unpaidInvoices.map(inv => (
                      <div
                        key={inv._id}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">
                            {inv.invoiceNumber} · {inv.patientName}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                            Balance Due Rs.{Number(inv.pendingDue || 0).toLocaleString('en-IN')}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={sendingKey === `inv_${inv._id}`}
                          onClick={() => handleDispatchInvoicePayLink(inv)}
                          className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold shrink-0 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3 h-3" />
                          <span>{sendingKey === `inv_${inv._id}` ? 'Generating...' : 'Send Pay Link'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. Pending Digital Consent Forms */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <FileSignature className="w-4 h-4 text-teal-600" />
                  <span>Pending Digital Consent Links</span>
                </div>
                {pendingForms.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    All created digital consent forms are signed. Create one in Digital Consent Forms to test e-signing.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {pendingForms.map(f => {
                      const formUrl = `${origin}/forms/${f._id}`;
                      return (
                        <div
                          key={f._id}
                          className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">
                              {f.title} · {f.patientName}
                            </div>
                            <div className="text-slate-500 dark:text-slate-400 truncate">{formUrl}</div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopy(`form_${f._id}`, formUrl)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                            >
                              {copiedKey === `form_${f._id}` ? 'Copied' : 'Copy'}
                            </button>
                            <a
                              href={formUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-teal-600 text-white font-semibold"
                            >
                              Open
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 4. Quick Staff Onboarding Link Generator */}
              <form
                onSubmit={handleGenerateTestStaffInvite}
                className="p-4 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                  <UserPlus className="w-4 h-4 text-teal-600" />
                  <span>Quick Staff Invite Link Generator</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="Doctor Full Name"
                    value={quickInviteName}
                    onChange={e => setQuickInviteName(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="email"
                    placeholder="doctor@clinic.in"
                    value={quickInviteEmail}
                    onChange={e => setQuickInviteEmail(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={sendingKey === 'invite'}
                    className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {sendingKey === 'invite' ? 'Creating...' : 'Generate Invite URL'}
                  </button>
                </div>
                {generatedInviteUrl && (
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#1C1C22] border border-teal-500/40 text-xs">
                    <span className="truncate text-teal-700 dark:text-teal-300">{generatedInviteUrl}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopy('invite_url', generatedInviteUrl)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 font-medium cursor-pointer"
                      >
                        {copiedKey === 'invite_url' ? 'Copied' : 'Copy'}
                      </button>
                      <a
                        href={generatedInviteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-teal-600 text-white font-semibold"
                      >
                        Test Onboarding
                      </a>
                    </div>
                  </div>
                )}
              </form>

              {/* Simulated WhatsApp Dispatch Preview */}
              {simulatedPreview && (
                <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/25 border border-teal-300/70 dark:border-teal-500/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-teal-800 dark:text-teal-200">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {simulatedPreview.dispatchedLive
                          ? `WhatsApp Dispatched Live to ${simulatedPreview.recipient}`
                          : `Demo WhatsApp Message Logged for ${simulatedPreview.recipient}`}
                      </span>
                    </div>
                    <span className="text-[11px] text-teal-700 dark:text-teal-300 tabular-nums">
                      {simulatedPreview.phone}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line">
                    {simulatedPreview.message}
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy('sim_msg', simulatedPreview.link)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs font-medium cursor-pointer"
                    >
                      {copiedKey === 'sim_msg' ? 'Link Copied' : 'Copy Link'}
                    </button>
                    <a
                      href={simulatedPreview.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 rounded-lg bg-teal-600 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>Open Shared Link</span>
                    </a>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
