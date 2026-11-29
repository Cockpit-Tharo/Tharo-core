'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/api';
import {
  DeveloperStaffMember,
  RealEstateLead,
  RealEstateProject,
  RealEstateSiteVisit
} from '@/types/realEstate';
import {
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  Star,
  Trash2
} from 'lucide-react';
import {
  RE_BTN_PRIMARY,
  RE_BTN_SECONDARY,
  RE_CARD,
  RE_INPUT,
  RE_LABEL,
  RE_PILL_ACTIVE,
  RE_PILL_BAR,
  RE_PILL_IDLE,
  RE_SURFACE,
  ReConfirmDialog,
  ReEmptyState,
  ReModal,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import { exportSafeCsv, extractErrorMessage } from '../shared/realEstateUtils';
import { SiteVisitPipoAssistant } from './SiteVisitPipoAssistant';
import { BrokerVisitsWorkspace } from '../broker/BrokerVisitsWorkspace';

export const RealEstateSiteVisitsView: React.FC<{ vertical?: 'developer_os' | 'broker_os' }> = ({
  vertical = 'developer_os'
}) => {
  if (vertical === 'broker_os') {
    return <BrokerVisitsWorkspace />;
  }
  return <DeveloperSiteVisitsInner vertical={vertical} />;
};

const DeveloperSiteVisitsInner: React.FC<{ vertical: 'developer_os' | 'broker_os' }> = ({
  vertical
}) => {
  const { toast, showToast, clearToast } = useReToast();
  const [visits, setVisits] = useState<RealEstateSiteVisit[]>([]);
  const [projects, setProjects] = useState<RealEstateProject[]>([]);
  const [staffList, setStaffList] = useState<DeveloperStaffMember[]>([]);
  const [clientOptions, setClientOptions] = useState<RealEstateLead[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [loading, setLoading] = useState(true);
  const [otpModalVisit, setOtpModalVisit] = useState<RealEstateSiteVisit | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Schedule / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RealEstateSiteVisit | null>(null);
  const [saving, setSaving] = useState(false);
  const [formClient, setFormClient] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formProperty, setFormProperty] = useState('Skyline Elysium Experience Centre');
  const [formDriver, setFormDriver] = useState('Mercedes V-Class · Chauffeur #12');
  const [formPickup, setFormPickup] = useState('Client Residence / BKC');
  const [formAgent, setFormAgent] = useState('');
  const [formScheduledAt, setFormScheduledAt] = useState('');

  // Check-in & Completion Modal
  const [feedbackVisit, setFeedbackVisit] = useState<RealEstateSiteVisit | null>(null);
  const [rating, setRating] = useState(5);
  const [feedbackNotes, setFeedbackNotes] = useState('');
  const [checkingIn, setCheckingIn] = useState(false);
  const [completionAction, setCompletionAction] = useState<
    'review_and_thank_you' | 'schedule_followup' | 'thank_you_only' | 'complete_only'
  >('review_and_thank_you');
  const [customCompletionMessage, setCustomCompletionMessage] = useState('');
  const [followUpPreset, setFollowUpPreset] = useState<'1w' | '2w' | '1m' | 'custom'>('1w');
  const [followUpDate, setFollowUpDate] = useState('');
  const [followUpTime, setFollowUpTime] = useState('11:00');

  const [deleteTarget, setDeleteTarget] = useState<{
    item: RealEstateSiteVisit;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const [visRes, prjRes, staffRes, leadsRes] = await Promise.all([
        apiClient<{ success: boolean; visits: RealEstateSiteVisit[] }>(
          `/api/real-estate/site-visits?vertical=${vertical}`
        ),
        apiClient<{ success: boolean; projects: RealEstateProject[] }>(
          `/api/real-estate/projects?vertical=${vertical}`
        ).catch(() => ({
          success: true,
          projects: [] as RealEstateProject[]
        })),
        apiClient<{ success: boolean; staff: DeveloperStaffMember[] }>(
          `/api/real-estate/leads/staff?vertical=${vertical}`
        ).catch(() => ({
          success: true,
          staff: [] as DeveloperStaffMember[]
        })),
        apiClient<{ success: boolean; leads: RealEstateLead[] }>(
          `/api/real-estate/leads?vertical=${vertical}&recordType=database&limit=100`
        ).catch(() => ({
          success: true,
          leads: [] as RealEstateLead[]
        }))
      ]);
      if (visRes?.visits) setVisits(visRes.visits);
      if (prjRes?.projects) setProjects(prjRes.projects);
      if (staffRes?.staff) setStaffList(staffRes.staff);
      if (leadsRes?.leads) setClientOptions(leadsRes.leads);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load site visits.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [vertical, showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchData(false));
    const onBrokerUpdated = () => {
      void fetchData(false);
    };
    window.addEventListener('tharo:broker_data_updated', onBrokerUpdated);
    return () => window.removeEventListener('tharo:broker_data_updated', onBrokerUpdated);
  }, [fetchData]);

  const filteredVisits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visits.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (q) {
        const hay = `${v.clientName} ${v.clientPhone} ${v.projectNameOrProperty} ${v.agentName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [visits, statusFilter, searchQuery]);

  const openCreateModal = () => {
    setEditing(null);
    setSelectedLeadId('');
    setFormClient('');
    setFormPhone('');
    setFormProperty(projects[0] ? `${projects[0].name} Experience Lounge` : 'Skyline Elysium Experience Centre');
    setFormDriver('Mercedes V-Class · Chauffeur #12');
    setFormPickup('Client Residence / BKC');
    setFormAgent(staffList[0]?.name || '');
    setFormScheduledAt(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
    setModalOpen(true);
  };

  const openEditModal = (v: RealEstateSiteVisit) => {
    setEditing(v);
    setSelectedLeadId('');
    setFormClient(v.clientName);
    setFormPhone(v.clientPhone);
    setFormProperty(v.projectNameOrProperty);
    setFormDriver(v.driverAssigned || '');
    setFormPickup(v.cabPickupLocation || '');
    setFormAgent(v.agentName);
    setFormScheduledAt(v.scheduledAt ? new Date(v.scheduledAt).toISOString().slice(0, 16) : '');
    setModalOpen(true);
  };

  const handleSaveVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formClient.trim() || !formPhone.trim() || !formProperty.trim()) {
      showToast('Buyer name, phone, and project destination are required.', 'error');
      return;
    }
    try {
      setSaving(true);
      const payload = {
        leadId: selectedLeadId || undefined,
        clientName: formClient.trim(),
        clientPhone: formPhone.trim(),
        projectNameOrProperty: formProperty.trim(),
        agentName: formAgent.trim() || 'Relationship Manager',
        driverAssigned: formDriver.trim(),
        cabPickupLocation: formPickup.trim(),
        scheduledAt: formScheduledAt ? new Date(formScheduledAt).toISOString() : new Date(Date.now() + 86400000).toISOString()
      };
      if (editing) {
        const res = await apiClient<{ success: boolean; visit: RealEstateSiteVisit }>(
          `/api/real-estate/site-visits/${editing._id}`,
          { method: 'PUT', body: JSON.stringify(payload) }
        );
        if (res?.visit) setVisits((prev) => prev.map((v) => (v._id === editing._id ? res.visit : v)));
        showToast(`Updated itinerary for ${formClient}.`);
      } else {
        const res = await apiClient<{ success: boolean; visit: RealEstateSiteVisit }>(
          '/api/real-estate/site-visits',
          { method: 'POST', body: JSON.stringify({ ...payload, vertical, status: 'Scheduled' }) }
        );
        if (res?.visit) setVisits((prev) => [res.visit, ...prev]);
        showToast(`Scheduled site visit & chauffeur pickup for ${formClient}.`);
      }
      setModalOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save site visit.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const computeFollowUpDate = (preset: '1w' | '2w' | '1m') => {
    const d = new Date();
    if (preset === '1w') d.setDate(d.getDate() + 7);
    else if (preset === '2w') d.setDate(d.getDate() + 14);
    else d.setMonth(d.getMonth() + 1);
    return d.toISOString().split('T')[0];
  };

  const buildSiteVisitCompletionPreview = (
    v: RealEstateSiteVisit,
    action: 'review_and_thank_you' | 'schedule_followup' | 'thank_you_only' | 'complete_only',
    fDate: string,
    fTime: string
  ) => {
    if (action === 'complete_only') return '';
    if (action === 'review_and_thank_you') {
      return `Hello ${v.clientName}, thank you for touring ${v.projectNameOrProperty} today! Hosted by ${v.agentName}. Share your experience with a quick review here: https://g.page/r/tharo-realty-review`;
    }
    if (action === 'thank_you_only') {
      return `Hello ${v.clientName}, thank you for visiting ${v.projectNameOrProperty} today! Let us know if you would like the floor plan, cost sheet, or payment schedule sent over WhatsApp.`;
    }
    return `Hello ${v.clientName}, thank you for your site tour today! Your 2nd visit at ${v.projectNameOrProperty} with ${v.agentName} is confirmed for ${fDate} at ${fTime}. Reply anytime if you need chauffeur pickup.`;
  };

  const openCompleteModal = (v: RealEstateSiteVisit) => {
    const defaultDate = computeFollowUpDate('1w');
    setFeedbackVisit(v);
    setRating(5);
    setFeedbackNotes('');
    setCompletionAction('review_and_thank_you');
    setFollowUpPreset('1w');
    setFollowUpDate(defaultDate);
    setFollowUpTime('11:00');
    setCustomCompletionMessage(buildSiteVisitCompletionPreview(v, 'review_and_thank_you', defaultDate, '11:00'));
  };

  const handleTransitionStatus = async (
    v: RealEstateSiteVisit,
    nextStatus: 'Booked' | 'Confirmed' | 'On Site' | 'Cancelled'
  ) => {
    try {
      const res = await apiClient<{ success: boolean; visit: RealEstateSiteVisit }>(
        `/api/real-estate/site-visits/${v._id}/status`,
        { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) }
      );
      if (res?.visit) setVisits((prev) => prev.map((item) => (item._id === v._id ? res.visit : item)));
      showToast(`Updated ${v.clientName} site visit to ${nextStatus}.`);
    } catch (err) {
      showToast(extractErrorMessage(err, `Failed to update status to ${nextStatus}.`), 'error');
    }
  };

  const handleCheckInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackVisit) return;
    try {
      setCheckingIn(true);
      const res = await apiClient<{
        success: boolean;
        visit: RealEstateSiteVisit;
        followUpVisit?: RealEstateSiteVisit | null;
      }>(`/api/real-estate/site-visits/${feedbackVisit._id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'Completed',
          feedbackRating: rating,
          feedbackNotes: feedbackNotes.trim() || 'Sample flat tour completed positively.',
          completionAction,
          customMessage: completionAction !== 'complete_only' ? customCompletionMessage : undefined,
          followUpBooking:
            completionAction === 'schedule_followup' && followUpDate
              ? {
                  date: followUpDate,
                  time: followUpTime,
                  projectNameOrProperty: feedbackVisit.projectNameOrProperty,
                  agentName: feedbackVisit.agentName
                }
              : undefined
        })
      });
      if (res?.visit) setVisits((prev) => prev.map((v) => (v._id === feedbackVisit._id ? res.visit : v)));
      if (res?.followUpVisit) setVisits((prev) => [res.followUpVisit!, ...prev]);
      const msg =
        completionAction === 'review_and_thank_you'
          ? `Site visit completed and thank-you + review link sent to ${feedbackVisit.clientName}.`
          : completionAction === 'thank_you_only'
          ? `Site visit completed and thank-you message sent to ${feedbackVisit.clientName}.`
          : completionAction === 'schedule_followup'
          ? `Site visit completed and 2nd visit scheduled for ${followUpDate}.`
          : `Site visit marked completed for ${feedbackVisit.clientName}.`;
      setFeedbackVisit(null);
      showToast(msg);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to complete site visit.'), 'error');
    } finally {
      setCheckingIn(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpModalVisit || !otpInput.trim()) return;
    setVerifyingOtp(true);
    try {
      const res = await apiClient<{ success: boolean; visit: RealEstateSiteVisit }>(
        `/api/real-estate/site-visits/${otpModalVisit._id}/verify-otp`,
        {
          method: 'POST',
          body: JSON.stringify({ otp: otpInput.trim() })
        }
      );
      if (res?.visit) {
        setVisits((prev) => prev.map((v) => (v._id === otpModalVisit._id ? res.visit : v)));
      }
      setOtpModalVisit(null);
      setOtpInput('');
      showToast(`Verified check-in OTP for ${otpModalVisit.clientName}.`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Invalid check-in OTP.'), 'error');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleDeleteVisit = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget.item;
    try {
      setDeleting(true);
      await apiClient(`/api/real-estate/site-visits/${target._id}`, { method: 'DELETE' });
      setVisits((prev) => prev.filter((v) => v._id !== target._id));
      setDeleteTarget(null);
      showToast('Site visit record removed.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to delete site visit.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    exportSafeCsv(
      'site-visits-chauffeur-log',
      ['Client Name', 'Phone', 'Experience Centre / Project', 'Scheduled At', 'Status', 'Chauffeur / Cab', 'Pickup', 'Host', 'Rating', 'Feedback'],
      filteredVisits.map((v) => [
        v.clientName,
        v.clientPhone,
        v.projectNameOrProperty,
        new Date(v.scheduledAt).toLocaleString(),
        v.status,
        v.driverAssigned || '',
        v.cabPickupLocation || '',
        v.agentName,
        v.feedbackRating || '',
        v.feedbackNotes || ''
      ])
    );
    showToast('Exported safe Site Visits CSV.');
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Calendar className="w-6 h-6 text-emerald-500 shrink-0" />
            Site Visits, Experience Centre &amp; Chauffeur Dispatch
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            VIP Client Pickup Fleet · Check-In Ratings · Relationship Manager Assignment
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleExportCsv} className={RE_BTN_SECONDARY}>
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button type="button" onClick={openCreateModal} className={RE_BTN_PRIMARY}>
            <Plus className="w-3.5 h-3.5" /> Schedule Site Visit
          </button>
        </div>
      </div>

      {/* Legacy SiteVisit test box hidden in broker_os (unified global Pipo AI Drawer handles all visits & tasks) */}
      {vertical !== 'broker_os' && (
        <SiteVisitPipoAssistant onVisitCreated={() => fetchData(false)} />
      )}

      {/* Filters */}
      <div className={`${RE_SURFACE} p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3`}>
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search buyer name, phone, experience centre or host..."
            className={`${RE_INPUT} pl-9`}
          />
        </div>
        <div className={RE_PILL_BAR}>
          {(['all', 'Booked', 'Confirmed', 'On Site', 'Completed', 'Cancelled'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                statusFilter === st ? RE_PILL_ACTIVE : RE_PILL_IDLE
              }`}
            >
              {st === 'all' ? 'All Visits' : st}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className={`${RE_CARD} h-48 animate-pulse`} />
          ))}
        </div>
      ) : filteredVisits.length === 0 ? (
        <ReEmptyState
          icon={<Car className="w-5 h-5" />}
          title="No site visits found"
          description="Schedule VIP buyer showroom tours with automatic chauffeur dispatch and post-visit rating feedback."
          action={
            <button type="button" onClick={openCreateModal} className={RE_BTN_PRIMARY}>
              <Plus className="w-3.5 h-3.5" /> Schedule First Tour
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredVisits.map((v) => (
            <div key={v._id} className={`${RE_CARD} p-4 sm:p-5 flex flex-col justify-between gap-3`}>
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">{v.clientName}</h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">{v.clientPhone}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                      v.status === 'Completed'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                        : v.status === 'Scheduled'
                        ? 'bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/30'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30'
                    }`}
                  >
                    {v.status}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06] text-xs space-y-1.5">
                  <div className="flex items-center gap-1.5 text-slate-800 dark:text-zinc-200 font-semibold">
                    <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="truncate">{v.projectNameOrProperty}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-500 dark:text-zinc-400">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>{new Date(v.scheduledAt).toLocaleString()}</span>
                  </div>
                  {v.driverAssigned && (
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-zinc-400">
                      <Car className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{v.driverAssigned}</span>
                    </div>
                  )}
                  {(v.visitProofOtp || v.otpVerifiedAt) && (
                    <div className="flex items-center justify-between pt-1 text-[11px] tabular-nums">
                      <span className="text-slate-600 dark:text-zinc-300 font-medium">
                        {v.otpVerifiedAt
                          ? `Check-in OTP verified`
                          : `Visit Proof OTP: ${v.visitProofOtp}`}
                      </span>
                      {!v.otpVerifiedAt && v.visitProofOtp && (
                        <button
                          type="button"
                          onClick={() => {
                            setOtpModalVisit(v);
                            setOtpInput('');
                          }}
                          className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          Verify OTP
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {v.feedbackRating && (
                  <div className="flex items-center gap-1.5 text-xs text-amber-500 font-semibold">
                    <Star className="w-3.5 h-3.5 fill-amber-400 shrink-0" />
                    <span>{v.feedbackRating}/5</span>
                    {v.feedbackNotes && (
                      <span className="text-slate-500 dark:text-zinc-400 font-normal truncate">{v.feedbackNotes}</span>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-2.5 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                  RM: <strong className="text-slate-700 dark:text-zinc-200">{v.agentName}</strong>
                </span>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {(v.status === 'Scheduled' || v.status === 'Booked' || v.status === 'Confirmed') && (
                    <button
                      type="button"
                      onClick={() => {
                        const phone = (v.clientPhone || '').replace(/[^0-9]/g, '');
                        const slotStr = new Date(v.scheduledAt).toLocaleString();
                        const otpLine = v.visitProofOtp ? `\nSite Check-In OTP: *${v.visitProofOtp}*` : '';
                        const pickupLine = v.cabPickupLocation ? `\nPickup: ${v.cabPickupLocation}` : '';
                        const msg = `Hi ${v.clientName}, confirming your site visit for *${v.projectNameOrProperty}* on ${slotStr} with ${v.agentName}.${pickupLine}${otpLine}\nReply here if you need to adjust timing.`;
                        window.open(`${phone ? `https://wa.me/${phone}` : 'https://wa.me/'}?text=${encodeURIComponent(msg)}`, '_blank');
                        showToast(`Opened WhatsApp visit reminder for ${v.clientName}.`);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold cursor-pointer"
                    >
                      <MessageSquare className="w-3 h-3" /> Reminder
                    </button>
                  )}
                  {(v.status === 'Scheduled' || v.status === 'Booked') && (
                    <button
                      type="button"
                      onClick={() => handleTransitionStatus(v, 'Confirmed')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Confirm
                    </button>
                  )}
                  {v.status === 'Confirmed' && (
                    <button
                      type="button"
                      onClick={() => handleTransitionStatus(v, 'On Site')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <MapPin className="w-3 h-3" /> On Site
                    </button>
                  )}
                  {(v.status === 'On Site' || v.status === 'In Chair' || v.status === 'Confirmed') && (
                    <button
                      type="button"
                      onClick={() => openCompleteModal(v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Complete
                    </button>
                  )}
                  {(v.status === 'Scheduled' || v.status === 'Booked' || v.status === 'Confirmed') && (
                    <button
                      type="button"
                      onClick={() => handleTransitionStatus(v, 'Cancelled')}
                      className={RE_BTN_SECONDARY}
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditModal(v)}
                    aria-label={`Edit visit for ${v.clientName}`}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => setDeleteTarget({ item: v, anchorEl: e.currentTarget })}
                    aria-label={`Delete visit for ${v.clientName}`}
                    className="p-1.5 rounded-lg border border-rose-200/80 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Schedule / Edit Modal */}
      <ReModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Tour - ${editing.clientName}` : 'Schedule Property Site Tour'}
        subtitle="Experience Lounge calendar and chauffeur assignment"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="visit-form" disabled={saving} className={RE_BTN_PRIMARY}>
              {saving ? 'Saving...' : editing ? 'Save Itinerary' : 'Book Site Visit'}
            </button>
          </>
        }
      >
        <form id="visit-form" onSubmit={handleSaveVisit} className="space-y-3">
          {!editing && clientOptions.length > 0 && (
            <div>
              <label className={RE_LABEL}>Pick from Existing Client (Optional)</label>
              <select
                value={selectedLeadId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedLeadId(id);
                  const match = clientOptions.find((c) => c._id === id);
                  if (match) {
                    setFormClient(match.name);
                    setFormPhone(match.phone);
                    if (match.interestedProject) setFormProperty(match.interestedProject);
                    if (match.assignedAgentName) setFormAgent(match.assignedAgentName);
                  }
                }}
                className={RE_INPUT}
              >
                <option value="">Manual entry or pick client...</option>
                {clientOptions.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.phone}){c.interestedProject ? ` · ${c.interestedProject}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Buyer Name *</label>
              <input
                type="text"
                required
                value={formClient}
                onChange={(e) => setFormClient(e.target.value)}
                placeholder="e.g. Vikramaditya Oberoi"
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Contact Phone *</label>
              <input
                type="text"
                required
                value={formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
                placeholder="+91 98200 77889"
                className={RE_INPUT}
              />
            </div>
          </div>

          <div>
            <label className={RE_LABEL}>Project / Experience Centre *</label>
            <input
              type="text"
              required
              list="visit-projects-list"
              value={formProperty}
              onChange={(e) => setFormProperty(e.target.value)}
              className={RE_INPUT}
            />
            <datalist id="visit-projects-list">
              {projects.map((p) => (
                <option key={p._id} value={`${p.name} Experience Centre`} />
              ))}
            </datalist>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Date &amp; Time</label>
              <input
                type="datetime-local"
                value={formScheduledAt}
                onChange={(e) => setFormScheduledAt(e.target.value)}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Relationship Manager</label>
              <input
                type="text"
                list="visit-staff-list"
                value={formAgent}
                onChange={(e) => setFormAgent(e.target.value)}
                className={RE_INPUT}
              />
              <datalist id="visit-staff-list">
                {staffList.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Chauffeur / Cab Details</label>
              <input
                type="text"
                value={formDriver}
                onChange={(e) => setFormDriver(e.target.value)}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Pickup Address</label>
              <input
                type="text"
                value={formPickup}
                onChange={(e) => setFormPickup(e.target.value)}
                className={RE_INPUT}
              />
            </div>
          </div>
        </form>
      </ReModal>

      {/* Complete Site Visit Modal */}
      <ReModal
        open={Boolean(feedbackVisit)}
        onClose={() => setFeedbackVisit(null)}
        title={`Complete Site Visit - ${feedbackVisit?.clientName}`}
        subtitle={feedbackVisit?.projectNameOrProperty}
        maxWidthClass="max-w-lg"
        footer={
          <>
            <button type="button" onClick={() => setFeedbackVisit(null)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="visit-feedback-form" disabled={checkingIn} className={RE_BTN_PRIMARY}>
              {checkingIn ? 'Processing...' : completionAction === 'schedule_followup' ? 'Complete and Schedule 2nd Visit' : 'Mark Completed'}
            </button>
          </>
        }
      >
        <form id="visit-feedback-form" onSubmit={handleCheckInSubmit} className="space-y-3.5">
          <div>
            <label className={RE_LABEL}>Completion Action</label>
            <div className="rounded-xl bg-slate-50/90 dark:bg-white/[0.04] overflow-hidden mt-1">
              {(
                [
                  { id: 'review_and_thank_you', label: 'Thank You and Review Link', sub: 'Recommended' },
                  { id: 'schedule_followup', label: 'Schedule Follow-Up / 2nd Visit', sub: '1W / 2W / 1M' },
                  { id: 'thank_you_only', label: 'Send Thank You Only', sub: '' },
                  { id: 'complete_only', label: 'Complete Only (No Message)', sub: '' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setCompletionAction(opt.id);
                    if (feedbackVisit) {
                      setCustomCompletionMessage(
                        buildSiteVisitCompletionPreview(feedbackVisit, opt.id, followUpDate, followUpTime)
                      );
                    }
                  }}
                  className={`w-full px-3 py-2 flex items-center justify-between text-xs text-left cursor-pointer ${
                    completionAction === opt.id
                      ? 'bg-emerald-500/12 text-emerald-950 dark:text-emerald-100 font-semibold'
                      : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-100/70 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <span>{opt.label}</span>
                  {opt.sub && <span className="text-[11px] text-emerald-700 dark:text-emerald-300">{opt.sub}</span>}
                </button>
              ))}
            </div>
          </div>

          {completionAction === 'schedule_followup' && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.04] space-y-2.5">
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: '1w', label: '1 Week' },
                    { id: '2w', label: '2 Weeks' },
                    { id: '1m', label: '1 Month' }
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setFollowUpPreset(preset.id);
                      const d = computeFollowUpDate(preset.id);
                      setFollowUpDate(d);
                      if (feedbackVisit) {
                        setCustomCompletionMessage(
                          buildSiteVisitCompletionPreview(feedbackVisit, 'schedule_followup', d, followUpTime)
                        );
                      }
                    }}
                    className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      followUpPreset === preset.id
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'bg-white dark:bg-[#1C1C22] text-slate-600 dark:text-zinc-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={RE_LABEL}>2nd Visit Date</label>
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => {
                      setFollowUpPreset('custom');
                      setFollowUpDate(e.target.value);
                      if (feedbackVisit) {
                        setCustomCompletionMessage(
                          buildSiteVisitCompletionPreview(feedbackVisit, 'schedule_followup', e.target.value, followUpTime)
                        );
                      }
                    }}
                    className={RE_INPUT}
                  />
                </div>
                <div>
                  <label className={RE_LABEL}>Time</label>
                  <input
                    type="time"
                    value={followUpTime}
                    onChange={(e) => {
                      setFollowUpTime(e.target.value);
                      if (feedbackVisit) {
                        setCustomCompletionMessage(
                          buildSiteVisitCompletionPreview(feedbackVisit, 'schedule_followup', followUpDate, e.target.value)
                        );
                      }
                    }}
                    className={RE_INPUT}
                  />
                </div>
              </div>
            </div>
          )}

          {completionAction !== 'complete_only' && (
            <div>
              <label className={RE_LABEL}>WhatsApp Message Preview</label>
              <textarea
                rows={3}
                value={customCompletionMessage}
                onChange={(e) => setCustomCompletionMessage(e.target.value)}
                className={RE_INPUT}
              />
            </div>
          )}

          <div>
            <label className={RE_LABEL}>Buyer Experience Rating (1–5)</label>
            <div className="flex items-center gap-2 pt-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer ${
                    rating >= star
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-400'
                      : 'border-slate-200 dark:border-white/[0.1] text-slate-400'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${rating >= star ? 'fill-amber-400' : ''}`} />
                  {star}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={RE_LABEL}>Site Tour Feedback Notes</label>
            <textarea
              rows={2}
              value={feedbackNotes}
              onChange={(e) => setFeedbackNotes(e.target.value)}
              placeholder="e.g. Liked Tower-A Sea View 3BHK layout, requested formal Cost Sheet."
              className={RE_INPUT}
            />
          </div>
        </form>
      </ReModal>

      <ReModal
        open={Boolean(otpModalVisit)}
        onClose={() => setOtpModalVisit(null)}
        title={`Verify Visit Proof OTP · ${otpModalVisit?.clientName}`}
        subtitle={otpModalVisit?.projectNameOrProperty}
        maxWidthClass="max-w-sm"
        footer={
          <>
            <button type="button" onClick={() => setOtpModalVisit(null)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="verify-visit-otp-form" disabled={verifyingOtp} className={RE_BTN_PRIMARY}>
              {verifyingOtp ? 'Verifying...' : 'Verify & Mark On Site'}
            </button>
          </>
        }
      >
        <form id="verify-visit-otp-form" onSubmit={handleVerifyOtp} className="space-y-3">
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Enter the 4-digit check-in OTP shared with the buyer and CP to timestamp visit proof.
          </p>
          <div>
            <label className={RE_LABEL}>4-Digit Check-In OTP *</label>
            <input
              type="text"
              required
              maxLength={6}
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value)}
              placeholder="e.g. 4829"
              className={`${RE_INPUT} text-center tracking-widest font-semibold`}
            />
          </div>
        </form>
      </ReModal>

      <ReConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Site Visit"
        description={`Remove scheduled tour for "${deleteTarget?.item.clientName}" at ${deleteTarget?.item.projectNameOrProperty}?`}
        confirmLabel="Remove Tour"
        destructive
        loading={deleting}
        anchorEl={deleteTarget?.anchorEl ?? null}
        onConfirm={handleDeleteVisit}
        onCancel={() => setDeleteTarget(null)}
      />

      <ReToastBanner toast={toast} onClose={clearToast} />
    </div>
  );
};
