'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Tenant } from '@/types';
import { DentalConsentForm } from '@/types/dental';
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
  FileText,
  User,
  Share2,
  PenTool,
  RotateCcw,
  ShieldCheck,
  MessageCircle
} from 'lucide-react';

interface DentalDigitalFormsViewProps {
  tenant: Tenant | null;
  isDarkMode?: boolean;
}

const FORM_TEMPLATES = [
  {
    type: 'rct_consent',
    label: 'Root Canal Treatment (RCT) Consent',
    defaultTitle: 'Informed Consent for Root Canal Treatment (RCT)',
    defaultContent: 'I hereby authorize my attending dentist to perform Single-Sitting Endodontic Therapy (Root Canal Treatment). The procedure, benefits, and foreseeable risks including transient post-operative tenderness, instrument separation, and the absolute necessity of a protective crown following therapy have been explained to me in detail.'
  },
  {
    type: 'surgical_extraction',
    label: 'Surgical Extraction / Wisdom Tooth Consent',
    defaultTitle: 'Informed Consent for Wisdom Tooth Surgical Disimpaction',
    defaultContent: 'I consent to the surgical removal of the indicated impacted tooth under local anesthesia. Foreseeable surgical risks including post-operative swelling, trismus (limited mouth opening), dry socket, and temporary nerve paresthesia have been explained to me.'
  },
  {
    type: 'implant_consent',
    label: 'Dental Implant Surgery Consent',
    defaultTitle: 'Informed Consent for Titanium Dental Implant Placement',
    defaultContent: 'I authorize the surgical placement of a biocompatible titanium dental implant fixture in the alveolar bone. I understand that smoking, poor oral hygiene, and systemic unmanaged conditions can compromise osseointegration.'
  },
  {
    type: 'ortho_agreement',
    label: 'Clear Aligners & Ortho Agreement',
    defaultTitle: 'Clear Aligners Protocol & Patient Compliance Agreement',
    defaultContent: 'I acknowledge that successful tooth alignment requires wearing the aligner trays for a minimum of 20-22 hours every day, removing them strictly for meals and brushing.'
  },
  {
    type: 'general_intake',
    label: 'Medical History & Systemic Intake',
    defaultTitle: 'Patient General Medical Health & Allergies Declaration',
    defaultContent: 'I certify that the medical history given is complete and accurate. I have disclosed any cardiovascular conditions, diabetes, bleeding tendencies, pregnancy, and drug allergies (Penicillin, Aspirin, Sulfa drugs).'
  }
];

export const DentalDigitalFormsView: React.FC<DentalDigitalFormsViewProps> = ({
  tenant,
  isDarkMode
}) => {
  const [forms, setForms] = useState<DentalConsentForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('All');

  // Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSignModalOpen, setIsSignModalOpen] = useState(false);
  const [viewingForm, setViewingForm] = useState<DentalConsentForm | null>(null);
  const [signingForm, setSigningForm] = useState<DentalConsentForm | null>(null);

  // New Form Data
  const [newFormData, setNewFormData] = useState({
    patientName: '',
    patientPhone: '+91 ',
    formType: 'rct_consent',
    title: FORM_TEMPLATES[0].defaultTitle,
    doctorName: 'Dr. Manoj',
    content: FORM_TEMPLATES[0].defaultContent,
    sendWhatsApp: true
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Canvas Signature Pad
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  const fetchForms = async () => {
    setLoading(true);
    try {
      const res = await apiClient('/api/dental/forms');
      if (res && res.forms) {
        setForms(res.forms);
      }
    } catch (err: any) {
      console.warn('Could not fetch digital consent forms:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchForms();
  }, []);

  const handleTemplateChange = (type: string) => {
    const tmpl = FORM_TEMPLATES.find(t => t.type === type) || FORM_TEMPLATES[0];
    setNewFormData({
      ...newFormData,
      formType: type,
      title: tmpl.defaultTitle,
      content: tmpl.defaultContent
    });
  };

  const handleCreateForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFormData.patientName.trim()) return;

    setIsSubmitting(true);
    try {
      const res = await apiClient('/api/dental/forms', {
        method: 'POST',
        body: JSON.stringify(newFormData)
      });
      setIsAddModalOpen(false);

      if (newFormData.sendWhatsApp && res?.form) {
        const cleanPhone = newFormData.patientPhone.replace(/[^0-9]/g, '');
        const text = encodeURIComponent(
          `Hello ${newFormData.patientName}, please review and digitally sign your ${newFormData.title} for ${tenant?.name || 'our dental clinic'}. Thank you!`
        );
        window.open(`https://wa.me/${cleanPhone}?text=${text}`, '_blank');
      }

      fetchForms();
    } catch (err: any) {
      alert(`Could not create consent form: ${err.message || 'Error'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Canvas Drawing Logic
  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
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
    ctx.strokeStyle = '#0d9488'; // Teal
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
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
      alert('Please sign on the signature canvas before confirming.');
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');

    try {
      await apiClient(`/api/dental/forms/${signingForm._id}/sign`, {
        method: 'PATCH',
        body: JSON.stringify({ signatureDataUrl: dataUrl })
      });
      setIsSignModalOpen(false);
      fetchForms();
    } catch (err: any) {
      alert(`Could not save signature: ${err.message || 'Error'}`);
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
      f.doctorName.toLowerCase().includes(q);
    return matchesFilter && matchesSearch;
  });

  return (
    <div className="space-y-4">
      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
            Total Clinical Forms
          </span>
          <div className="text-xl font-bold text-slate-900 dark:text-white mt-1">
            {totalCount} Forms
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 block flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Digitally Signed</span>
          </span>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {signedCount} Completed
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs col-span-2 sm:col-span-1">
          <span className="text-xs font-medium text-amber-600 dark:text-amber-400 block flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            <span>Pending Patient Signature</span>
          </span>
          <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">
            {pendingCount} Awaiting
          </div>
        </div>
      </div>

      {/* Action & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search forms by patient, procedure, or doctor..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchForms}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 transition cursor-pointer"
            title="Refresh Forms"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Dispatch New Consent Form</span>
          </button>
        </div>
      </div>

      {/* Forms Table */}
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs font-semibold">
              <tr>
                <th className="py-3 px-4 font-semibold">Patient and Phone</th>
                <th className="py-3 px-4 font-semibold">Consent Form Type</th>
                <th className="py-3 px-4 font-semibold">Attending Doctor</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Signed Date</th>
                <th className="py-3 px-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-3 px-4">
                      <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-28 mb-1" />
                      <div className="h-2.5 bg-slate-100 dark:bg-slate-850 rounded w-20" />
                    </td>
                    <td className="py-3 px-4"><div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-40" /></td>
                    <td className="py-3 px-4"><div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-24" /></td>
                    <td className="py-3 px-4"><div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-16" /></td>
                    <td className="py-3 px-4"><div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-20" /></td>
                    <td className="py-3 px-4 text-right"><div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-20 ml-auto" /></td>
                  </tr>
                ))
              ) : filteredForms.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No digital consent forms found.
                  </td>
                </tr>
              ) : (
                filteredForms.map(form => (
                  <tr
                    key={form._id}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition"
                  >
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-teal-600" />
                        <span>{form.patientName}</span>
                      </div>
                      <div className="text-[10.5px] text-slate-400 font-mono mt-0.5">
                        {form.patientPhone}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {form.title}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {form.dispatchedViaWhatsApp ? 'Dispatched via WhatsApp' : 'In-Clinic Paperless Intake'}
                      </div>
                    </td>

                    <td className="py-3 px-4 font-medium text-slate-700 dark:text-slate-300">
                      {form.doctorName}
                    </td>

                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-md text-xs font-medium capitalize ${
                          form.status === 'signed'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {form.status.replace('_', ' ')}
                      </span>
                    </td>

                    <td className="py-3 px-4 font-mono text-slate-500 text-[11px]">
                      {form.signedAt ? new Date(form.signedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Pending'}
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingForm(form)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium text-[11px] cursor-pointer"
                        >
                          View Form
                        </button>

                        {form.status !== 'signed' && (
                          <button
                            type="button"
                            onClick={() => handleOpenSignModal(form)}
                            className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-[11px] cursor-pointer shadow-xs flex items-center gap-1"
                          >
                            <PenTool className="w-3 h-3" />
                            <span>Sign Now</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── CREATE CONSENT FORM MODAL ── */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 shrink-0 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-600 flex items-center justify-center">
                  <FileSignature className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Dispatch Digital Consent Form
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Send paperless e-signature link to patient WhatsApp
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateForm} className="p-4 overflow-y-auto space-y-3 flex-1">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Patient Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newFormData.patientName}
                    onChange={e => setNewFormData({ ...newFormData, patientName: e.target.value })}
                    placeholder="e.g. Vinod K"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    WhatsApp Phone *
                  </label>
                  <input
                    type="text"
                    required
                    value={newFormData.patientPhone}
                    onChange={e => setNewFormData({ ...newFormData, patientPhone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Form Template *
                  </label>
                  <select
                    value={newFormData.formType}
                    onChange={e => handleTemplateChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 cursor-pointer"
                  >
                    {FORM_TEMPLATES.map(t => (
                      <option key={t.type} value={t.type}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Attending Doctor
                  </label>
                  <select
                    value={newFormData.doctorName}
                    onChange={e => setNewFormData({ ...newFormData, doctorName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 cursor-pointer"
                  >
                    <option value="Dr. Manoj">Dr. Manoj (Oral Surgery / RCT)</option>
                    <option value="Dr. Priya">Dr. Priya (Prosthodontics)</option>
                    <option value="Dr. Suresh">Dr. Suresh (Orthodontics)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Consent Title
                </label>
                <input
                  type="text"
                  required
                  value={newFormData.title}
                  onChange={e => setNewFormData({ ...newFormData, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Legal Informed Consent Body
                </label>
                <textarea
                  rows={4}
                  required
                  value={newFormData.content}
                  onChange={e => setNewFormData({ ...newFormData, content: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 resize-none font-sans leading-relaxed"
                />
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={newFormData.sendWhatsApp}
                  onChange={e => setNewFormData({ ...newFormData, sendWhatsApp: e.target.checked })}
                  className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
                />
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-white text-xs block">
                    Dispatch WhatsApp Notification
                  </span>
                  <span className="text-[11px] text-slate-400 block">
                    Sends secure e-signing link to {newFormData.patientPhone}
                  </span>
                </div>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
                >
                  {isSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>Generate & Dispatch</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DIGITAL SIGNATURE PAD MODAL (HTML5 Canvas E-Signature) ── */}
      {isSignModalOpen && signingForm && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-600 flex items-center justify-center">
                  <PenTool className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Sign Consent: {signingForm.patientName}
                  </h3>
                  <p className="text-[11px] text-slate-400">{signingForm.title}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSignModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  Draw signature with finger or mouse:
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

              {/* Signature Canvas Pad */}
              <div className="border-2 border-dashed border-teal-300 dark:border-teal-700/80 rounded-2xl p-1 bg-teal-50/20 dark:bg-teal-950/20 touch-none">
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
                  className="w-full bg-white dark:bg-slate-900 rounded-xl cursor-crosshair"
                />
              </div>
              <p className="text-[10px] text-slate-400 text-center">
                Legally binding electronic signature under the Information Technology Act.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsSignModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSignature}
                disabled={!hasDrawn}
                className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Affix Signature</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── VIEW SIGNED CONSENT FORM MODAL ── */}
      {viewingForm && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 shrink-0 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  {viewingForm.title}
                </h3>
                <p className="text-xs text-slate-400">
                  {viewingForm.patientName} • {viewingForm.patientPhone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingForm(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
              <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-slate-400 text-xs block font-medium">Attending Doctor</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{viewingForm.doctorName}</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-400 text-xs block font-medium">Status</span>
                  <span className={`px-2 py-0.5 rounded-md text-xs font-medium capitalize ${viewingForm.status === 'signed' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'}`}>
                    {viewingForm.status.replace('_', ' ')}
                  </span>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Informed Clinical Statement
                </label>
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50 text-slate-700 dark:text-slate-300 leading-relaxed font-sans">
                  {viewingForm.content}
                </div>
              </div>

              {viewingForm.signatureDataUrl && (
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                    Patient Digital Signature
                  </label>
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-col items-center justify-center">
                    <img
                      src={viewingForm.signatureDataUrl}
                      alt="Patient Electronic Signature"
                      className="h-16 object-contain"
                    />
                    <div className="text-[10px] font-mono text-slate-400 mt-2">
                      Signed: {viewingForm.signedAt ? new Date(viewingForm.signedAt).toLocaleString() : 'N/A'}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 shrink-0 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setViewingForm(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Consent Slip</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

