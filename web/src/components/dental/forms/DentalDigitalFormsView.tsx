'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Image from 'next/image';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Tenant } from '@/types';
import { DentalConsentForm, DentalPatientEMR } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import {
  FileSignature,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  X,
  RefreshCw,
  Printer,
  User,
  PenTool,
  RotateCcw,
  ShieldCheck,
  Copy,
  Check,
  ExternalLink,
  AlertCircle,
  MessageCircle
} from 'lucide-react';

interface DentalDigitalFormsViewProps {
  tenant?: Tenant | null;
  isDarkMode?: boolean;
  branchId?: string;
}

const FORM_TEMPLATES = [
  {
    type: 'rct_consent',
    label: 'Root Canal Treatment (RCT) Consent',
    defaultTitle: 'Informed Consent for Root Canal Treatment (RCT)',
    defaultContent:
      'I hereby authorize my attending dentist to perform Single-Sitting Endodontic Therapy (Root Canal Treatment). The procedure, benefits, and foreseeable risks including transient post-operative tenderness, instrument separation, and the necessity of a protective crown following therapy have been explained to me in detail.'
  },
  {
    type: 'surgical_extraction',
    label: 'Surgical Extraction / Wisdom Tooth Consent',
    defaultTitle: 'Informed Consent for Wisdom Tooth Surgical Disimpaction',
    defaultContent:
      'I consent to the surgical removal of the indicated impacted tooth under local anesthesia. Foreseeable surgical risks including post-operative swelling, trismus (limited mouth opening), dry socket, and temporary nerve paresthesia have been explained to me.'
  },
  {
    type: 'implant_consent',
    label: 'Dental Implant Surgery Consent',
    defaultTitle: 'Informed Consent for Titanium Dental Implant Placement',
    defaultContent:
      'I authorize the surgical placement of a biocompatible titanium dental implant fixture in the alveolar bone. I understand that smoking, poor oral hygiene, and systemic unmanaged conditions can compromise osseointegration.'
  },
  {
    type: 'ortho_agreement',
    label: 'Clear Aligners & Ortho Agreement',
    defaultTitle: 'Clear Aligners Protocol & Patient Compliance Agreement',
    defaultContent:
      'I acknowledge that successful tooth alignment requires wearing the aligner trays for a minimum of 20-22 hours every day, removing them strictly for meals and brushing.'
  },
  {
    type: 'general_intake',
    label: 'Medical History & Systemic Intake',
    defaultTitle: 'Patient General Medical Health & Allergies Declaration',
    defaultContent:
      'I certify that the medical history given is complete and accurate. I have disclosed any cardiovascular conditions, diabetes, bleeding tendencies, pregnancy, and drug allergies.'
  }
];

const SHEET_SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.85 };

function formatFormStatus(status: string): string {
  switch (status) {
    case 'signed':
      return 'Signed';
    case 'declined':
      return 'Declined';
    case 'pending_signature':
    default:
      return 'Pending Signature';
  }
}

export const DentalDigitalFormsView: React.FC<DentalDigitalFormsViewProps> = ({
  tenant,
  branchId: propBranchId
}) => {
  const { selectedBranchId, branches, staff } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || 'branch_calicut';

  const branchDoctors = staff.filter(
    s => activeBranchId === 'all' || s.branchId === activeBranchId || s.branchId === 'all'
  );

  const [forms, setForms] = useState<DentalConsentForm[]>([]);
  const [patients, setPatients] = useState<DentalPatientEMR[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('All');

  // Inline notice & copied state
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedFormId, setCopiedFormId] = useState<string | null>(null);

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice(prev => (prev?.text === text ? null : prev));
    }, 3800);
  }, []);

  // Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSignModalOpen, setIsSignModalOpen] = useState(false);
  const [viewingForm, setViewingForm] = useState<DentalConsentForm | null>(null);
  const [signingForm, setSigningForm] = useState<DentalConsentForm | null>(null);

  // New Form Data (no hardcoded fake defaults)
  const [newFormData, setNewFormData] = useState({
    patientName: '',
    patientPhone: '',
    formType: 'rct_consent',
    title: FORM_TEMPLATES[0].defaultTitle,
    doctorName: '',
    content: FORM_TEMPLATES[0].defaultContent,
    sendWhatsApp: true
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Canvas Signature Pad
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  const fetchForms = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient(
        `/api/dental/forms?branchId=${encodeURIComponent(activeBranchId)}`
      );
      if (res && Array.isArray(res.forms)) {
        setForms(res.forms);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not fetch digital consent forms';
      showNotice('error', msg);
    } finally {
      setLoading(false);
    }
  }, [activeBranchId, showNotice]);

  const fetchBranchPatients = useCallback(async () => {
    try {
      const res = await apiClient(
        `/api/dental/patients?branchId=${encodeURIComponent(activeBranchId)}`
      );
      if (res && Array.isArray(res.patients)) {
        setPatients(res.patients);
      }
    } catch {
      // Allow manual entry cleanly
    }
  }, [activeBranchId]);

  useEffect(() => {
    let active = true;
    apiClient(`/api/dental/forms?branchId=${encodeURIComponent(activeBranchId)}`)
      .then(res => {
        if (active && res && Array.isArray(res.forms)) {
          setForms(res.forms);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const msg = err instanceof Error ? err.message : 'Could not fetch digital consent forms';
          showNotice('error', msg);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    apiClient(`/api/dental/patients?branchId=${encodeURIComponent(activeBranchId)}`)
      .then(res => {
        if (active && res && Array.isArray(res.patients)) {
          setPatients(res.patients);
        }
      })
      .catch(() => {
        // Allow manual entry cleanly
      });

    return () => {
      active = false;
    };
  }, [activeBranchId, showNotice]);

  useEffect(() => {
    if (!isAddModalOpen && !isSignModalOpen && !viewingForm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsAddModalOpen(false);
        setIsSignModalOpen(false);
        setViewingForm(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAddModalOpen, isSignModalOpen, viewingForm]);

  const getPublicSigningUrl = (formId: string): string => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/consent/${formId}`;
  };

  const handleCopySigningLink = async (form: DentalConsentForm) => {
    const url = getPublicSigningUrl(form._id);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedFormId(form._id);
      setTimeout(() => setCopiedFormId(prev => (prev === form._id ? null : prev)), 2200);
      showNotice('success', `Copied signing link for ${form.patientName}`);
    } catch {
      showNotice('error', `Signing link: ${url}`);
    }
  };

  const handleOpenWhatsAppShare = (form: DentalConsentForm) => {
    const cleanPhone = (form.patientPhone || '').replace(/[^0-9]/g, '');
    const signUrl = getPublicSigningUrl(form._id);
    const clinicLabel = tenant?.name || 'our dental clinic';
    const text = encodeURIComponent(
      `Hello ${form.patientName}, please review and digitally sign your ${form.title} for ${clinicLabel}: ${signUrl}`
    );
    window.open(`https://wa.me/${cleanPhone}?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const handleOpenAddModal = () => {
    fetchBranchPatients();
    const defaultDoc = branchDoctors[0]?.name || '';
    setNewFormData({
      patientName: '',
      patientPhone: '',
      formType: FORM_TEMPLATES[0].type,
      title: FORM_TEMPLATES[0].defaultTitle,
      doctorName: defaultDoc,
      content: FORM_TEMPLATES[0].defaultContent,
      sendWhatsApp: true
    });
    setIsAddModalOpen(true);
  };

  const handleSelectPatient = (customerId: string) => {
    const pat = patients.find(p => (p._id || p.customerId) === customerId);
    if (!pat) return;
    setNewFormData(prev => ({
      ...prev,
      patientName: pat.name || '',
      patientPhone: pat.phone || ''
    }));
  };

  const handleTemplateChange = (type: string) => {
    const tmpl = FORM_TEMPLATES.find(t => t.type === type) || FORM_TEMPLATES[0];
    setNewFormData(prev => ({
      ...prev,
      formType: type,
      title: tmpl.defaultTitle,
      content: tmpl.defaultContent
    }));
  };

  const handleCreateForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFormData.patientName.trim()) {
      showNotice('error', 'Patient name is required');
      return;
    }

    const writeBranchId =
      activeBranchId !== 'all'
        ? activeBranchId
        : branches[0]?.id || branches[0]?.branchId || 'branch_calicut';

    setIsSubmitting(true);
    try {
      const res = await apiClient('/api/dental/forms', {
        method: 'POST',
        body: JSON.stringify({
          ...newFormData,
          branchId: writeBranchId,
          patientName: newFormData.patientName.trim(),
          patientPhone: newFormData.patientPhone.trim(),
          doctorName: newFormData.doctorName.trim() || branchDoctors[0]?.name || 'Attending Dentist'
        })
      });
      setIsAddModalOpen(false);
      const createdId = res?.form?._id;
      showNotice(
        'success',
        createdId
          ? `Consent form created for ${newFormData.patientName}. Signing link: /consent/${createdId}`
          : `Consent form created for ${newFormData.patientName}`
      );
      fetchForms();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not create consent form';
      showNotice('error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Canvas Drawing Logic
  const startDrawing = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setIsDrawing(true);
    setHasDrawn(true);
    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0d9488';
  };

  const draw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = 'touches' in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = 'touches' in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleOpenSignModal = (form: DentalConsentForm) => {
    setSigningForm(form);
    setIsSignModalOpen(true);
    setHasDrawn(false);
    setTimeout(() => {
      clearCanvas();
    }, 100);
  };

  const handleSaveSignature = async () => {
    if (!signingForm || !hasDrawn) {
      showNotice('error', 'Draw a signature on the canvas before confirming');
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');

    try {
      await apiClient(
        `/api/dental/forms/${signingForm._id}/sign?branchId=${encodeURIComponent(activeBranchId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ signatureDataUrl: dataUrl })
        }
      );
      setIsSignModalOpen(false);
      showNotice('success', `Signature recorded for ${signingForm.patientName}`);
      fetchForms();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not save signature';
      showNotice('error', msg);
    }
  };

  // Metrics
  const totalCount = forms.length;
  const signedCount = forms.filter(f => f.status === 'signed').length;
  const pendingCount = forms.filter(f => f.status === 'pending_signature').length;

  const filteredForms = forms.filter(f => {
    const matchesFilter = filterType === 'All' || f.formType === filterType;
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      f.patientName.toLowerCase().includes(q) ||
      f.title.toLowerCase().includes(q) ||
      (f.doctorName && f.doctorName.toLowerCase().includes(q));
    return matchesFilter && matchesSearch;
  });

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500';

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-4">
        {/* Inline Notice Banner */}
        <AnimatePresence>
          {notice && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className={`px-4 py-2.5 rounded-2xl border text-xs font-medium flex items-center justify-between gap-2 ${
                notice.type === 'success'
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {notice.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{notice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Dismiss message"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 block">
              Total Clinical Forms
            </span>
            <div className="text-xl font-semibold tabular-nums text-slate-900 dark:text-zinc-100 mt-1">
              {totalCount} Forms
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Digitally Signed</span>
            </span>
            <div className="text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
              {signedCount} Completed
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] col-span-2 sm:col-span-1">
            <span className="text-xs font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>Pending Patient Signature</span>
            </span>
            <div className="text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
              {pendingCount} Awaiting
            </div>
          </div>
        </div>

        {/* Action & Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#1C1C22] p-4 rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search forms by patient, procedure, or doctor"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={filterType}
              onChange={e => setFilterType(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#24242B] text-slate-700 dark:text-zinc-200 cursor-pointer focus:outline-none"
            >
              <option value="All">All Templates</option>
              {FORM_TEMPLATES.map(t => (
                <option key={t.type} value={t.type}>
                  {t.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={fetchForms}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer"
              title="Refresh Forms"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleOpenAddModal}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Dispatch Consent Form</span>
            </button>
          </div>
        </div>

        {/* Forms Table */}
        <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                <tr>
                  <th className="py-3 px-4 font-semibold">Patient and Phone</th>
                  <th className="py-3 px-4 font-semibold">Consent Form and Dispatch</th>
                  <th className="py-3 px-4 font-semibold">Attending Doctor</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Signed Date</th>
                  <th className="py-3 px-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                {loading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="py-3 px-4">
                        <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-28 mb-1" />
                        <div className="h-2.5 bg-slate-100 dark:bg-[#24242B] rounded w-20" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-40" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-24" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-16" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-20" />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="h-6 bg-slate-200 dark:bg-[#24242B] rounded w-20 ml-auto" />
                      </td>
                    </tr>
                  ))
                ) : filteredForms.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-zinc-400">
                      No digital consent forms found.
                    </td>
                  </tr>
                ) : (
                  filteredForms.map(form => {
                    const isCopied = copiedFormId === form._id;
                    const publicSigningHref = `/consent/${form._id}`;

                    return (
                      <tr
                        key={form._id}
                        className="hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60 transition"
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                            <span>{form.patientName}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                            {form.patientPhone || 'No phone recorded'}
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-zinc-100">
                            {form.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                            {form.dispatchedViaWhatsApp
                              ? 'WhatsApp signing link dispatched'
                              : 'In-clinic paperless intake'}
                          </div>
                        </td>

                        <td className="py-3 px-4 font-medium text-slate-700 dark:text-zinc-300">
                          {form.doctorName}
                        </td>

                        <td className="py-3 px-4">
                          <span
                            className={`text-xs font-semibold ${
                              form.status === 'signed'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {formatFormStatus(form.status)}
                          </span>
                        </td>

                        <td className="py-3 px-4 tabular-nums text-slate-500 dark:text-zinc-400 text-[11px]">
                          {form.signedAt
                            ? new Date(form.signedAt).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric'
                              })
                            : 'Pending'}
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopySigningLink(form)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] hover:bg-slate-100 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer"
                              title="Copy Public Signing Link"
                            >
                              {isCopied ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>

                            <a
                              href={publicSigningHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] hover:bg-slate-100 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition"
                              title="Open Public Signing Link"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>

                            {form.status !== 'signed' && form.patientPhone && (
                              <button
                                type="button"
                                onClick={() => handleOpenWhatsAppShare(form)}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] hover:bg-slate-100 dark:hover:bg-[#24242B] text-emerald-600 dark:text-emerald-400 transition cursor-pointer"
                                title="Share Link on WhatsApp"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setViewingForm(form)}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/[0.1] hover:bg-slate-100 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 font-medium text-[11px] cursor-pointer"
                            >
                              View Form
                            </button>

                            {form.status !== 'signed' && (
                              <button
                                type="button"
                                onClick={() => handleOpenSignModal(form)}
                                className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] cursor-pointer flex items-center gap-1"
                              >
                                <PenTool className="w-3 h-3" />
                                <span>Sign Now</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Create Consent Form Liquid Glass Sheet (Zero Dark Scrim) */}
        <AnimatePresence>
          {isAddModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              onMouseDown={e => {
                if (e.target === e.currentTarget) setIsAddModalOpen(false);
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 10 }}
                transition={SHEET_SPRING}
                className="bg-white/92 dark:bg-[#1C1C22]/92 backdrop-blur-2xl rounded-3xl border border-slate-200/90 dark:border-white/[0.12] max-w-lg w-full max-h-[90vh] flex flex-col shadow-[0_24px_60px_-12px_rgba(15,23,42,0.25)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)] overflow-hidden"
              >
                <div className="px-5 py-4 shrink-0 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                      <FileSignature className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                        Dispatch Digital Consent Form
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        Send paperless e-signature link or sign chairside
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form
                  onSubmit={handleCreateForm}
                  className="px-5 pb-5 overflow-y-auto space-y-3 flex-1"
                >
                  {patients.length > 0 && (
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Existing Patient (Optional)
                      </label>
                      <select
                        defaultValue=""
                        onChange={e => handleSelectPatient(e.target.value)}
                        className={`${inputClass} cursor-pointer`}
                      >
                        <option value="">Select from patient directory or enter manually</option>
                        {patients.map(pat => {
                          const id = pat._id || pat.customerId;
                          return (
                            <option key={id} value={id}>
                              {pat.name} ({pat.phone})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Patient Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={newFormData.patientName}
                        onChange={e =>
                          setNewFormData({ ...newFormData, patientName: e.target.value })
                        }
                        placeholder="Patient full name"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        WhatsApp Phone *
                      </label>
                      <input
                        type="text"
                        required
                        value={newFormData.patientPhone}
                        onChange={e =>
                          setNewFormData({ ...newFormData, patientPhone: e.target.value })
                        }
                        placeholder="+91 98765 43210"
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Form Template *
                      </label>
                      <select
                        value={newFormData.formType}
                        onChange={e => handleTemplateChange(e.target.value)}
                        className={`${inputClass} cursor-pointer`}
                      >
                        {FORM_TEMPLATES.map(t => (
                          <option key={t.type} value={t.type}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Attending Doctor *
                      </label>
                      <input
                        type="text"
                        required
                        list="dental-form-doctors"
                        value={newFormData.doctorName}
                        onChange={e =>
                          setNewFormData({ ...newFormData, doctorName: e.target.value })
                        }
                        placeholder="Select or enter doctor name"
                        className={inputClass}
                      />
                      <datalist id="dental-form-doctors">
                        {branchDoctors.map(doc => (
                          <option
                            key={doc.id || doc.staffId}
                            value={doc.name}
                          />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Consent Title
                    </label>
                    <input
                      type="text"
                      required
                      value={newFormData.title}
                      onChange={e => setNewFormData({ ...newFormData, title: e.target.value })}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Legal Informed Consent Body
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={newFormData.content}
                      onChange={e => setNewFormData({ ...newFormData, content: e.target.value })}
                      className={`${inputClass} resize-none leading-relaxed`}
                    />
                  </div>

                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/[0.08] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={newFormData.sendWhatsApp}
                      onChange={e =>
                        setNewFormData({ ...newFormData, sendWhatsApp: e.target.checked })
                      }
                      className="w-4 h-4 rounded accent-teal-600"
                    />
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-900 dark:text-zinc-100 text-xs block">
                        Dispatch WhatsApp Notification
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">
                        Sends secure e-signing link to{' '}
                        {newFormData.patientPhone || 'patient WhatsApp number'}
                      </span>
                    </div>
                  </label>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsAddModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
                    >
                      {isSubmitting ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>Generate & Dispatch</span>
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Digital Signature Pad Liquid Glass Sheet (Zero Dark Scrim) */}
        <AnimatePresence>
          {isSignModalOpen && signingForm && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              onMouseDown={e => {
                if (e.target === e.currentTarget) setIsSignModalOpen(false);
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 10 }}
                transition={SHEET_SPRING}
                className="bg-white/92 dark:bg-[#1C1C22]/92 backdrop-blur-2xl rounded-3xl border border-slate-200/90 dark:border-white/[0.12] max-w-md w-full p-5 space-y-4 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.25)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                      <PenTool className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                        Sign Consent: {signingForm.patientName}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        {signingForm.title}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSignModalOpen(false)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-zinc-300">
                      Draw signature with finger or mouse
                    </span>
                    <button
                      type="button"
                      onClick={clearCanvas}
                      className="text-[11px] text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  </div>

                  <div className="border-2 border-dashed border-teal-400/70 dark:border-teal-700/80 rounded-2xl p-1 bg-teal-50/20 dark:bg-teal-950/15 touch-none">
                    <canvas
                      ref={canvasRef}
                      width={380}
                      height={150}
                      onMouseDown={startDrawing}
                      onMouseMove={draw}
                      onMouseUp={stopDrawing}
                      onMouseLeave={stopDrawing}
                      onTouchStart={startDrawing}
                      onTouchMove={draw}
                      onTouchEnd={stopDrawing}
                      className="w-full bg-white dark:bg-[#121216] rounded-xl cursor-crosshair"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 text-center">
                    Electronic signature under the Information Technology Act
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsSignModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveSignature}
                    disabled={!hasDrawn}
                    className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Affix Signature</span>
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* View Consent Form Liquid Glass Sheet (Zero Dark Scrim) */}
        <AnimatePresence>
          {viewingForm && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              onMouseDown={e => {
                if (e.target === e.currentTarget) setViewingForm(null);
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 10 }}
                transition={SHEET_SPRING}
                className="bg-white/92 dark:bg-[#1C1C22]/92 backdrop-blur-2xl rounded-3xl border border-slate-200/90 dark:border-white/[0.12] max-w-lg w-full max-h-[90vh] flex flex-col shadow-[0_24px_60px_-12px_rgba(15,23,42,0.25)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)] overflow-hidden"
              >
                <div className="px-5 py-4 shrink-0 flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                      {viewingForm.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      {viewingForm.patientName} · {viewingForm.patientPhone}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewingForm(null)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="px-5 pb-4 overflow-y-auto space-y-4 flex-1 text-xs">
                  <div className="p-3.5 bg-slate-50 dark:bg-[#24242B] rounded-2xl border border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between">
                    <div>
                      <span className="text-slate-500 dark:text-zinc-400 text-xs block font-medium">
                        Attending Doctor
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-100">
                        {viewingForm.doctorName}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-500 dark:text-zinc-400 text-xs block font-medium">
                        Status
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          viewingForm.status === 'signed'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {formatFormStatus(viewingForm.status)}
                      </span>
                    </div>
                  </div>

                  {/* Public Signing Link Strip */}
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#121216] border border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 block">
                        Public Patient Signing Link
                      </span>
                      <span className="text-xs text-teal-700 dark:text-teal-300 truncate block">
                        /consent/{viewingForm._id}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopySigningLink(viewingForm)}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-white dark:hover:bg-[#24242B] text-xs font-medium text-slate-700 dark:text-zinc-200 flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </button>
                      <a
                        href={`/consent/${viewingForm._id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open</span>
                      </a>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1.5">
                      Informed Clinical Statement
                    </label>
                    <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/60 dark:bg-[#121216] text-slate-700 dark:text-zinc-300 leading-relaxed">
                      {viewingForm.content}
                    </div>
                  </div>

                  {viewingForm.signatureDataUrl && (
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block">
                        Patient Digital Signature
                      </label>
                      <div className="p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#24242B] flex flex-col items-center justify-center">
                        <Image
                          src={viewingForm.signatureDataUrl}
                          alt="Patient Electronic Signature"
                          width={380}
                          height={64}
                          unoptimized
                          className="h-16 w-auto object-contain"
                        />
                        <div className="text-[11px] tabular-nums text-slate-500 dark:text-zinc-400 mt-2">
                          Signed{' '}
                          {viewingForm.signedAt
                            ? new Date(viewingForm.signedAt).toLocaleString('en-IN')
                            : 'Verified'}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="px-5 py-4 shrink-0 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setViewingForm(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Consent Slip</span>
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
