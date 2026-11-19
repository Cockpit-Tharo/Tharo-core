'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { SalonSelect } from '../shared/SalonSelect';
import {
  ClipboardList,
  FileCheck2,
  AlertTriangle,
  Clock,
  Plus,
  Search,
  Filter,
  RefreshCw,
  Send,
  QrCode,
  Eye,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  User,
  Phone,
  Sparkles,
  Scissors,
  ArrowRight,
  ExternalLink,
  Share2,
  Trash2
} from 'lucide-react';
import { Tenant } from '@/types';
import {
  SalonFormTemplate,
  SalonFormSubmission,
  SalonFormsStats
} from '@/types/salon';
import { apiClient } from '@/lib/api';
import { FillFormModal } from './FillFormModal';
import { ViewSubmissionModal } from './ViewSubmissionModal';
import { DispatchWhatsAppModal } from './DispatchWhatsAppModal';
import { FormQrModal } from './FormQrModal';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';

interface SalonFormsViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToChats?: () => void;
  onNavigateToSchedule?: () => void;
}

export const SalonFormsView: React.FC<SalonFormsViewProps> = ({
  tenant,
  isDarkMode,
  onNavigateToChats,
  onNavigateToSchedule
}) => {
  const [activeTab, setActiveTab] = useState<'submissions' | 'templates' | 'allergies'>('submissions');
  const [templates, setTemplates] = useState<SalonFormTemplate[]>([]);
  const [submissions, setSubmissions] = useState<SalonFormSubmission[]>([]);
  const [stats, setStats] = useState<SalonFormsStats>({
    totalTemplates: 0,
    totalSubmissions: 0,
    signedToday: 0,
    pendingSignature: 0,
    flaggedAllergies: 0
  });

  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'signed' | 'pending' | 'flagged'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Modals / Split Inspector
  const [activeFillTemplate, setActiveFillTemplate] = useState<SalonFormTemplate | null>(null);
  const [activeDispatchTemplate, setActiveDispatchTemplate] = useState<SalonFormTemplate | null>(null);
  const [activeQrTemplate, setActiveQrTemplate] = useState<SalonFormTemplate | null>(null);
  const [activeViewSubmission, setActiveViewSubmission] = useState<SalonFormSubmission | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const closeAllFormInspectors = () => {
    setActiveFillTemplate(null);
    setActiveDispatchTemplate(null);
    setActiveQrTemplate(null);
    setActiveViewSubmission(null);
  };

  const handleToggleFillTemplate = (tpl: SalonFormTemplate) => {
    if (activeFillTemplate?._id === tpl._id) {
      closeAllFormInspectors();
      return;
    }
    closeAllFormInspectors();
    setActiveFillTemplate(tpl);
  };

  const handleToggleViewSubmission = (sub: SalonFormSubmission) => {
    if (activeViewSubmission?._id === sub._id) {
      closeAllFormInspectors();
      return;
    }
    closeAllFormInspectors();
    setActiveViewSubmission(sub);
  };

  const handleToggleDispatchTemplate = (tpl: SalonFormTemplate) => {
    if (activeDispatchTemplate?._id === tpl._id) {
      closeAllFormInspectors();
      return;
    }
    closeAllFormInspectors();
    setActiveDispatchTemplate(tpl);
  };

  const handleToggleQrTemplate = (tpl: SalonFormTemplate) => {
    if (activeQrTemplate?._id === tpl._id) {
      closeAllFormInspectors();
      return;
    }
    closeAllFormInspectors();
    setActiveQrTemplate(tpl);
  };

  const formsPanelKey = activeFillTemplate
    ? `form-fill-${activeFillTemplate._id}`
    : activeViewSubmission
    ? `form-sub-${activeViewSubmission._id}`
    : activeDispatchTemplate
    ? `form-dispatch-${activeDispatchTemplate._id}`
    : activeQrTemplate
    ? `form-qr-${activeQrTemplate._id}`
    : null;

  const isFormsInspectorOpen = Boolean(formsPanelKey);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const fetchFormsData = useCallback(async () => {
    try {
      setLoading(true);
      const queryParams = new URLSearchParams();
      if (selectedStatus !== 'all') queryParams.append('status', selectedStatus);
      if (selectedCategory !== 'all') queryParams.append('category', selectedCategory);
      if (searchQuery.trim()) queryParams.append('search', searchQuery.trim());

      const [tplRes, subRes] = await Promise.all([
        apiClient<{ success: boolean; templates: SalonFormTemplate[] }>('/api/salon/forms/templates'),
        apiClient<{
          success: boolean;
          submissions: SalonFormSubmission[];
          stats: SalonFormsStats;
        }>(`/api/salon/forms/submissions?${queryParams.toString()}`)
      ]);

      if (tplRes && tplRes.templates) {
        setTemplates(tplRes.templates);
      }
      if (subRes && subRes.submissions) {
        setSubmissions(subRes.submissions);
        if (subRes.stats) setStats(subRes.stats);
      }
    } catch (err) {
      console.warn('Could not fetch salon forms data:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedStatus, selectedCategory, searchQuery]);

  useEffect(() => {
    fetchFormsData();
  }, [fetchFormsData]);

  const handleFormSubmitted = (newSub: SalonFormSubmission) => {
    setSubmissions(prev => [newSub, ...prev]);
    setStats(prev => ({
      ...prev,
      totalSubmissions: prev.totalSubmissions + 1,
      signedToday: newSub.status === 'signed' ? prev.signedToday + 1 : prev.signedToday,
      flaggedAllergies: newSub.status === 'flagged' ? prev.flaggedAllergies + 1 : prev.flaggedAllergies
    }));
    showToast('Consultation form completed & signed successfully!');
  };

  const handleFormDispatched = (newSub: SalonFormSubmission) => {
    setSubmissions(prev => [newSub, ...prev]);
    setStats(prev => ({
      ...prev,
      totalSubmissions: prev.totalSubmissions + 1,
      pendingSignature: prev.pendingSignature + 1
    }));
    showToast('Direct consultation form link dispatched on WhatsApp!');
  };

  const handleDeleteSubmission = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await apiClient(`/api/salon/forms/submissions/${id}`, { method: 'DELETE' });
      setSubmissions(prev => prev.filter(s => s._id !== id));
      showToast('Submission deleted.');
    } catch (err: any) {
      showToast(err.message || 'Failed to delete submission');
    }
  };

  const categories = [
    { id: 'all', label: 'All Categories' },
    { id: 'Chemical & Color', label: 'Chemical & Color' },
    { id: 'Skin & Spa', label: 'Skin & Spa' },
    { id: 'Hair', label: 'Hair & Keratin' },
    { id: 'Nails & Lashes', label: 'Nails & Lashes' },
    { id: 'Body & Massage', label: 'Body & Massage' }
  ];

  return (
    <div className="flex items-start min-w-0 animate-in fade-in duration-200">
      <div className="flex-1 min-w-0 space-y-5">
      {/* ── TOP HEADER & ACTIONS ── */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0 shadow-2xs">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Digital Consultations & Consent Forms
              </h2>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/80">
                Salon Compliance & Safety
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Client health intake, chemical liability waivers, 48h patch tests & touch e-signatures
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => {
              if (templates.length > 0) handleToggleFillTemplate(templates[0]);
            }}
            className="px-3.5 py-1.5 rounded-xl bg-[#008069] hover:bg-[#00725c] active:scale-95 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Fill Form in Salon (Tablet)</span>
          </button>
        </div>
      </div>

      {/* ── 5 SUMMARY METRICS CARDS ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {/* 1. Templates */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Templates</span>
            <ClipboardList className="w-4 h-4 text-slate-400" />
          </div>
          <div className="my-2">
            <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
              {stats.totalTemplates || templates.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Active Consent Forms</div>
          </div>
          <div className="text-[10px] text-teal-600 font-semibold">100% Floor Compliant</div>
        </div>

        {/* 2. Total Signed */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Total Records</span>
            <FileCheck2 className="w-4 h-4 text-slate-400" />
          </div>
          <div className="my-2">
            <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
              {stats.totalSubmissions || submissions.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Stored in Client Vault</div>
          </div>
          <div className="text-[10px] text-slate-400">Encrypted E-Signatures</div>
        </div>

        {/* 3. Signed Today */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Signed Today</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="my-2">
            <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
              {stats.signedToday}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Completed Consultations</div>
          </div>
          <div className="text-[10px] text-emerald-600 font-semibold">+4 vs yesterday</div>
        </div>

        {/* 4. Pending WhatsApp */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Pending Links</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="my-2">
            <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400">
              {stats.pendingSignature}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Awaiting Client Sign</div>
          </div>
          <div className="text-[10px] text-amber-600 font-semibold">Sent via WhatsApp</div>
        </div>

        {/* 5. Flagged Allergies */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Allergy Flags</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="my-2">
            <div className="text-2xl font-bold font-mono text-rose-600 dark:text-rose-400">
              {stats.flaggedAllergies}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Requires Precaution</div>
          </div>
          <div className="text-[10px] text-rose-600 font-semibold">Pre-Treatment Alert</div>
        </div>
      </div>

      {/* ── MAIN TABBED VIEWS ── */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4">
        {/* Navigation Tabs Strip */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center bg-slate-100 dark:bg-slate-900/90 p-1 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('submissions')}
              className={`px-3 py-1.5 rounded-lg transition font-bold cursor-pointer ${
                activeTab === 'submissions'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Signed Submissions ({submissions.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('templates')}
              className={`px-3 py-1.5 rounded-lg transition font-bold cursor-pointer ${
                activeTab === 'templates'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Templates Library ({templates.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('allergies')}
              className={`px-3 py-1.5 rounded-lg transition font-bold cursor-pointer ${
                activeTab === 'allergies'
                  ? 'bg-white dark:bg-slate-800 text-rose-700 dark:text-rose-400 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Allergy Watchlist ({stats.flaggedAllergies})
            </button>
          </div>

          {/* Search & Status Filter Controls */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by client or form..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            {activeTab === 'submissions' && (
              <SalonSelect
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value as any)}
                className="px-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="signed">Signed & Verified</option>
                <option value="pending">Pending Client Sign</option>
                <option value="flagged">Allergy Flagged</option>
              </SalonSelect>
            )}
          </div>
        </div>

        {/* ── TAB 1: SUBMISSIONS FEED (REAL-TIME LOG) ── */}
        {activeTab === 'submissions' && (
          <div className="space-y-3">
            {loading ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                Loading digital consultation records...
              </div>
            ) : submissions.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                No consultation submissions found matching the selected filter.
              </div>
            ) : (
              submissions.map((sub) => (
                <div
                  key={sub._id}
                  onClick={() => handleToggleViewSubmission(sub)}
                  className={`p-3.5 sm:p-4 rounded-xl border transition-all cursor-pointer hover:shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                    sub.hasAllergies
                      ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/60 hover:border-rose-300'
                      : sub.status === 'pending'
                      ? 'bg-amber-50/30 dark:bg-amber-950/20 border-amber-200/80 dark:border-amber-900/50 hover:border-amber-300'
                      : 'bg-slate-50/60 dark:bg-slate-900/40 border-slate-200/70 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  {/* Left Client & Form Details */}
                  <div className="min-w-0 flex items-start gap-3">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                      sub.hasAllergies
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300'
                        : 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200/60'
                    }`}>
                      {sub.clientName.charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {sub.clientName}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          {sub.clientPhone}
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.2 rounded-md bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {sub.formTitle}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-3 flex-wrap">
                        <span>Stylist: <strong className="text-slate-700 dark:text-slate-300 font-semibold">{sub.stylistName}</strong></span>
                        <span>•</span>
                        <span>
                          {sub.submittedAt ? new Date(sub.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Today'}
                        </span>
                        <span>•</span>
                        <span className="text-teal-600 font-semibold">{sub.category}</span>
                      </div>

                      {/* Allergy Warning Chips */}
                      {sub.hasAllergies && sub.allergyDetails && sub.allergyDetails.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {sub.allergyDetails.map((a, i) => (
                            <span
                              key={i}
                              className="text-[9.5px] font-bold px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700"
                            >
                              ⚠️ {a}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Status Badge & Actions */}
                  <div className="flex items-center gap-3 shrink-0 self-end md:self-center">
                    <span className={`text-[10.5px] font-bold px-2.5 py-1 rounded-xl flex items-center gap-1.5 border shadow-2xs ${
                      sub.status === 'signed'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80'
                        : sub.status === 'flagged'
                        ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200/80'
                        : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/80'
                    }`}>
                      {sub.status === 'signed' ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>E-Signed</span>
                        </>
                      ) : sub.status === 'flagged' ? (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                          <span>Allergy Flagged</span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                          <span>Pending WhatsApp</span>
                        </>
                      )}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleViewSubmission(sub);
                      }}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 transition flex items-center gap-1 cursor-pointer shadow-2xs"
                    >
                      <Eye className="w-3.5 h-3.5 text-teal-600" />
                      <span>View Form</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => handleDeleteSubmission(sub._id, e)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                      title="Delete record"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ── TAB 2: TEMPLATES LIBRARY ── */}
        {activeTab === 'templates' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {templates.map((tpl) => (
              <div
                key={tpl._id}
                className="p-4 sm:p-5 rounded-2xl bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between space-y-4 hover:border-slate-300 dark:hover:border-slate-700 transition"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80">
                      {tpl.category}
                    </span>
                    <div className="flex items-center gap-2 text-[10.5px] text-slate-500 font-medium">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>{tpl.estimatedMinutes} mins</span>
                    </div>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                    {tpl.title}
                  </h3>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {tpl.description}
                  </p>

                  {tpl.requiresPatchTest && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800 text-[10.5px] font-bold text-amber-800 dark:text-amber-300">
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                      <span>48-Hour PPD Skin Patch Test Required</span>
                    </div>
                  )}

                  {/* Required services tags */}
                  {tpl.requiredForServices && tpl.requiredForServices.length > 0 && (
                    <div className="pt-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                        Required for treatments:
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {tpl.requiredForServices.map((srv, idx) => (
                          <span
                            key={idx}
                            className="text-[9.5px] font-medium px-1.5 py-0.2 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                          >
                            {srv}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* 1-Click Action Buttons */}
                <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 text-[11px] text-slate-400 font-mono">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{tpl.activeSubmissionsCount || 0} Signed</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleQrTemplate(tpl)}
                      className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer shadow-2xs"
                      title="Show In-Salon Scan QR Code"
                    >
                      <QrCode className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleDispatchTemplate(tpl)}
                      className="px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-2xs"
                      title="Send WhatsApp Link"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>WhatsApp Link</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleFillTemplate(tpl)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow-2xs"
                    >
                      <span>Fill in Salon</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ── TAB 3: ALLERGY & FLOOR WATCHLIST ── */}
        {activeTab === 'allergies' && (
          <div className="space-y-3">
            <div className="p-4 rounded-xl bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0 mt-0.5">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <h4 className="font-bold text-rose-900 dark:text-rose-100">
                  Floor Safety Precaution & Sensitivity Watchlist
                </h4>
                <p className="text-rose-700 dark:text-rose-300 mt-0.5 leading-relaxed">
                  Stylists and therapists must review this list before applying chemical hair dyes, bleach, acids, or deep pressure massage.
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900/50">
              {submissions.filter(s => s.hasAllergies).length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No active allergy or sensitivity flags reported today.
                </div>
              ) : (
                submissions
                  .filter(s => s.hasAllergies)
                  .map(s => (
                    <div
                      key={s._id}
                      onClick={() => handleToggleViewSubmission(s)}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white text-sm">
                            {s.clientName}
                          </span>
                          <span className="text-slate-400 font-mono text-[11px]">{s.clientPhone}</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                            {s.formTitle}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Attending Stylist: <strong className="text-slate-700 dark:text-slate-300">{s.stylistName}</strong>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {s.allergyDetails?.map((a, i) => (
                            <span key={i} className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                              ⚠️ {a}
                            </span>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleViewSubmission(s);
                        }}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-white text-xs font-semibold text-slate-700 dark:text-slate-300 self-end sm:self-center"
                      >
                        Inspect Precaution Notes
                      </button>
                    </div>
                  ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Toast Floating Notice ── */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xl text-xs font-semibold animate-in fade-in slide-in-from-bottom-3 duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}
      </div>

      <SalonSplitInspector
        isOpen={isFormsInspectorOpen}
        panelKey={formsPanelKey}
        onClose={closeAllFormInspectors}
        ariaLabel="Consultation Form Inspector"
      >
        {/* 1. Fill Form Modal (Tablet) */}
        {activeFillTemplate && (
          <FillFormModal
            template={activeFillTemplate}
            onClose={closeAllFormInspectors}
            onSuccess={handleFormSubmitted}
            tenantId={tenant?.id}
          />
        )}

        {/* 2. View Submission Document Modal */}
        {activeViewSubmission && (
          <ViewSubmissionModal
            submission={activeViewSubmission}
            onClose={closeAllFormInspectors}
            onSendWhatsApp={() => {
              showToast(`Copy sent to ${activeViewSubmission.clientPhone} via WhatsApp.`);
            }}
          />
        )}

        {/* 3. Dispatch Form via WhatsApp Modal */}
        {activeDispatchTemplate && (
          <DispatchWhatsAppModal
            template={activeDispatchTemplate}
            onClose={closeAllFormInspectors}
            onSuccess={handleFormDispatched}
            tenantId={tenant?.id}
          />
        )}

        {/* 4. In-Salon QR Scan Modal */}
        {activeQrTemplate && (
          <FormQrModal
            template={activeQrTemplate}
            onClose={closeAllFormInspectors}
          />
        )}
      </SalonSplitInspector>
    </div>
  );
};

