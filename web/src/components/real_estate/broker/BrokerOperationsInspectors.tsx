'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  FileCheck,
  LayoutGrid,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  ShieldCheck,
  Trash2,
  X
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  ActivityTaskType,
  DeveloperStaffMember,
  RealEstateActivityTask,
  RealEstateLead,
  RealEstateProperty,
  RealEstateSiteVisit,
  StructuredVisitFeedback
} from '@/types/realEstate';

type ActivityTaskPriority = RealEstateActivityTask['priority'];
import { useAdaptiveWorkspaceLayout } from '@/hooks/useAdaptiveWorkspaceLayout';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { extractErrorMessage, formatCompactMoney } from '../shared/realEstateUtils';
import { BrokerPagedPanelHeader } from './BrokerExplorerPagedPanels';
import {
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN
} from './BrokerTahoePrimitives';

const BROKER_WIDGETS_KEY = 'tharo_broker_properties_widgets_visible';
const BROKER_WIDGETS_EVENT = 'tharo-broker-properties-widgets-change';

const subscribeWidgetsStorage = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  window.addEventListener(BROKER_WIDGETS_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(BROKER_WIDGETS_EVENT, callback);
  };
};

export function useBrokerWidgetsVisibility(controlledProp?: boolean) {
  const storedVisible = useSyncExternalStore(
    subscribeWidgetsStorage,
    () => {
      try {
        return window.localStorage.getItem(BROKER_WIDGETS_KEY) !== 'false';
      } catch {
        return true;
      }
    },
    () => true
  );

  const visible = controlledProp !== undefined ? controlledProp : storedVisible;
  const toggle = () => {
    const next = !visible;
    try {
      window.localStorage.setItem(BROKER_WIDGETS_KEY, String(next));
      window.dispatchEvent(new Event(BROKER_WIDGETS_EVENT));
    } catch {
      // Ignore storage quota issues
    }
  };

  return { visible, toggle };
}

interface BrokerModuleActionHeaderProps {
  title: string;
  showKpiWidgets: boolean;
  onToggleKpiWidgets: () => void;
  rightAccessory?: React.ReactNode;
}

/**
 * Shared top action header matching BrokerOSHubView (`Properties`, `Clients`, `Assets & Leases`)
 * for standalone Plan B views without touching frozen `BrokerOSHubView.tsx`.
 */
export const BrokerModuleActionHeader: React.FC<BrokerModuleActionHeaderProps> = ({
  title,
  showKpiWidgets,
  onToggleKpiWidgets,
  rightAccessory
}) => {
  const { isPipoOpen } = useAdaptiveWorkspaceLayout('broker-os-workspace');

  return (
    <header className="px-3 sm:px-6 py-2.5 bg-white/75 dark:bg-[#121215]/80 backdrop-blur-xl border-b border-white/60 dark:border-white/10 flex flex-row items-center justify-between gap-2.5 sm:gap-3 min-w-0 shrink-0">
      <div className="min-w-0 flex-1 py-0.5">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-tight whitespace-normal break-words">
          {title}
        </h1>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {rightAccessory}
        <button
          type="button"
          onClick={onToggleKpiWidgets}
          aria-pressed={showKpiWidgets}
          data-tahoe-tooltip={showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
          aria-label={showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
          className={`h-8 px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0 ${
            showKpiWidgets
              ? 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#14161c] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-slate-700 dark:text-slate-300'
              : 'border-slate-300 dark:border-white/20 bg-slate-100/90 dark:bg-white/[0.08] hover:bg-slate-200/70 dark:hover:bg-white/[0.12] text-slate-800 dark:text-zinc-100'
          }`}
        >
          <LayoutGrid
            className={`w-3.5 h-3.5 shrink-0 ${
              showKpiWidgets
                ? 'text-slate-600 dark:text-slate-300'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          />
          {!isPipoOpen && (
            <span className="hidden md:inline whitespace-nowrap">
              {showKpiWidgets ? 'Hide Widgets' : 'Show Widgets'}
            </span>
          )}
          {showKpiWidgets ? (
            <ChevronUp className="w-3.5 h-3.5 shrink-0 opacity-75" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          )}
        </button>
      </div>
    </header>
  );
};

interface BrokerDateStepperProps {
  dateIso: string;
  onChangeDate: (nextIso: string) => void;
  stepDays?: number;
}

export const BrokerDateStepper: React.FC<BrokerDateStepperProps> = ({
  dateIso,
  onChangeDate,
  stepDays = 1
}) => {
  const shiftDate = (delta: number) => {
    const base = new Date(`${dateIso}T12:00:00`);
    if (Number.isNaN(base.getTime())) return;
    base.setDate(base.getDate() + delta);
    const yyyy = base.getFullYear();
    const mm = String(base.getMonth() + 1).padStart(2, '0');
    const dd = String(base.getDate()).padStart(2, '0');
    onChangeDate(`${yyyy}-${mm}-${dd}`);
  };

  return (
    <div className="inline-flex items-center h-8 rounded-xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-[#14161c] shadow-2xs overflow-hidden shrink-0">
      <button
        type="button"
        onClick={() => shiftDate(-stepDays)}
        aria-label="Previous date"
        data-tahoe-tooltip="Previous"
        className="w-7 h-full inline-flex items-center justify-center text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/[0.08] cursor-pointer"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
      </button>
      <div className="h-full flex items-center border-x border-slate-200/75 dark:border-white/10">
        <SalonDatePicker
          value={dateIso}
          onValueChange={onChangeDate}
          showIcon={false}
          align="center"
          className="h-full px-2.5 text-xs font-semibold text-slate-800 dark:text-zinc-100 bg-transparent border-0 tabular-nums cursor-pointer"
        />
      </div>
      <button
        type="button"
        onClick={() => shiftDate(stepDays)}
        aria-label="Next date"
        data-tahoe-tooltip="Next"
        className="w-7 h-full inline-flex items-center justify-center text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/[0.08] cursor-pointer"
      >
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

// ── 1. Site Visit Detail, Gate OTP, Location Proof & Feedback Inspector ──────

const FEEDBACK_OPTIONS: StructuredVisitFeedback[] = [
  'Interested',
  'Price Issue',
  'Layout Issue',
  'Location Issue',
  'Ready for Offer'
];

export const BrokerVisitDetailInspector: React.FC<{
  visit: RealEstateSiteVisit;
  onClose: () => void;
  onUpdated: (visit: RealEstateSiteVisit) => void;
  onConvertToDeal: (visit: RealEstateSiteVisit) => void;
  onEditVisit: (visit: RealEstateSiteVisit) => void;
  onDeleteVisit: (visit: RealEstateSiteVisit, anchorEl: HTMLElement | null) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({
  visit,
  onClose,
  onUpdated,
  onConvertToDeal,
  onEditVisit,
  onDeleteVisit,
  showToast
}) => {
  const [otpInput, setOtpInput] = useState('');
  const [locationNote, setLocationNote] = useState(
    visit.checkInLocationNote || visit.projectNameOrProperty || ''
  );
  const [gpsCoords, setGpsCoords] = useState<{ lat?: number; lng?: number } | undefined>(
    visit.checkInGps
  );
  const [structuredFeedback, setStructuredFeedback] = useState<StructuredVisitFeedback | ''>(
    visit.structuredFeedback || ''
  );
  const [feedbackNotes, setFeedbackNotes] = useState(visit.feedbackNotes || '');
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);

  const isOtpVerified = Boolean(
    visit.otpVerifiedAt || visit.otpVerificationStatus === 'Verified'
  );

  const handleCaptureGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('Browser location unavailable; using manual location note.', 'info');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5))
        };
        setGpsCoords(coords);
        setLocationNote((prev) =>
          prev ? prev : `${coords.lat}, ${coords.lng}`
        );
        setLocating(false);
        showToast('Captured GPS coordinates for visit proof.');
      },
      () => {
        setLocating(false);
        showToast('Location permission denied; enter landmark note manually.', 'info');
      },
      { timeout: 6000 }
    );
  };

  const handleSubmitCheckinProof = async (markCompleted: boolean) => {
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; visit: RealEstateSiteVisit }>(
        `/api/real-estate/broker/operations/visits/${visit._id}/checkin`,
        {
          method: 'POST',
          body: JSON.stringify({
            otp: otpInput.trim() || undefined,
            locationNote: locationNote.trim() || undefined,
            gps: gpsCoords,
            structuredFeedback: structuredFeedback || undefined,
            feedbackNotes: feedbackNotes.trim() || undefined,
            markCompleted
          })
        }
      );
      if (res?.visit) {
        onUpdated(res.visit);
        setOtpInput('');
        showToast(
          markCompleted
            ? `Saved visit proof & marked ${visit.clientName} visit completed.`
            : `Updated Gate OTP & check-in proof for ${visit.clientName}.`
        );
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to verify visit proof.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleWhatsAppShare = () => {
    const phoneDigits = (visit.clientPhone || '').replace(/[^0-9]/g, '');
    const slotStr = new Date(visit.scheduledAt).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
    const otpLine = visit.visitProofOtp ? `\nGate Check-In OTP: ${visit.visitProofOtp}` : '';
    const msg = `Namaste ${visit.clientName}, confirming your site visit at ${visit.projectNameOrProperty} on ${slotStr} with ${visit.agentName}.${otpLine}`;
    const target = phoneDigits ? `https://wa.me/${phoneDigits}` : 'https://wa.me/';
    window.open(`${target}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
            Site Visit · {visit.status}
          </div>
          <h3 className="text-[15px] md:text-sm font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
            {visit.clientName}
          </h3>
          <p className="text-xs md:text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug tabular-nums">
            {visit.clientPhone} · {visit.agentName}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          data-tahoe-tooltip="Close"
          className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 px-4 pb-4 overflow-y-auto overscroll-contain space-y-3 text-xs">
        <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-1.5">
          <div className="flex items-start gap-2 text-slate-900 dark:text-zinc-100 font-semibold whitespace-normal break-words leading-snug">
            <MapPin className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>{visit.projectNameOrProperty}</span>
          </div>
          <div className="flex items-center gap-2 text-[11.5px] text-slate-600 dark:text-zinc-400 tabular-nums">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>
              {new Date(visit.scheduledAt).toLocaleString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
              })}
            </span>
          </div>
          {visit.cabPickupLocation && (
            <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
              Pickup: {visit.cabPickupLocation}
            </div>
          )}
        </div>

        {/* Gate OTP & Location Proof */}
        <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-800 dark:text-zinc-200 inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Gate OTP &amp; Check-In Proof
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums ${
                isOtpVerified
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
              }`}
            >
              {isOtpVerified
                ? 'Verified'
                : `OTP: ${visit.visitProofOtp || 'Pending'}`}
            </span>
          </div>

          {!isOtpVerified && (
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Enter 4-Digit Gate OTP</label>
              <input
                type="text"
                maxLength={6}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value)}
                placeholder={visit.visitProofOtp ? `Pass code e.g. ${visit.visitProofOtp}` : '4-digit OTP'}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          )}

          <div className={CP_FIELD_CELL}>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11.5px] font-medium text-slate-600 dark:text-zinc-400">
                Check-In Location / GPS Proof
              </label>
              <button
                type="button"
                disabled={locating}
                onClick={handleCaptureGps}
                className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Navigation className="w-3 h-3" />
                <span>{locating ? 'Locating' : 'Capture GPS'}</span>
              </button>
            </div>
            <input
              type="text"
              value={locationNote}
              onChange={(e) => setLocationNote(e.target.value)}
              placeholder="Site reception / sample flat lobby"
              className={CP_INPUT}
            />
            {gpsCoords?.lat !== undefined && gpsCoords?.lng !== undefined && (
              <div className="mt-1 text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                GPS: {gpsCoords.lat}, {gpsCoords.lng}
              </div>
            )}
          </div>
        </div>

        {/* Structured Post-Visit Feedback */}
        <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Structured Buyer Feedback</label>
            <SalonSelect
              value={structuredFeedback}
              onValueChange={(val) => setStructuredFeedback(val as StructuredVisitFeedback)}
              className={CP_INPUT}
            >
              <option value="">Select post-visit outcome</option>
              {FEEDBACK_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </SalonSelect>
          </div>

          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Advisor Feedback Notes</label>
            <textarea
              rows={2}
              value={feedbackNotes}
              onChange={(e) => setFeedbackNotes(e.target.value)}
              placeholder="Floor preference, budget gap, or decision timeline"
              className={CP_INPUT}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmitCheckinProof(false)}
              className={CP_SECONDARY_BTN}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Save Check-In</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmitCheckinProof(true)}
              className={CP_PRIMARY_BTN}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Complete Visit</span>
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-2 pt-0.5">
          <button
            type="button"
            onClick={() => onConvertToDeal(visit)}
            className="w-full h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer"
          >
            <FileCheck className="w-3.5 h-3.5" />
            <span>{visit.dealId ? 'View / Update Deal Conversion' : 'Convert to Deal'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className={`${CP_SECONDARY_BTN} flex-1`}
            >
              <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
              <span>WhatsApp Pass</span>
            </button>
            <button
              type="button"
              onClick={() => onEditVisit(visit)}
              className={CP_SECONDARY_BTN}
            >
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={(e) => onDeleteVisit(visit, e.currentTarget)}
              aria-label="Delete visit"
              data-tahoe-tooltip="Delete visit"
              className="h-8 w-8 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/85 dark:bg-white/[0.06] text-slate-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400 inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ── 2. Convert Visit to Deal Pre-Filled Paged Form ───────────────────────────

export const BrokerVisitConvertDealInspector: React.FC<{
  visit: RealEstateSiteVisit;
  staffList: DeveloperStaffMember[];
  onClose: () => void;
  onConverted: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ visit, staffList, onClose, onConverted, showToast }) => {
  const [clientName, setClientName] = useState(visit.clientName);
  const [clientPhone, setClientPhone] = useState(visit.clientPhone);
  const [propertyTitle, setPropertyTitle] = useState(visit.projectNameOrProperty);
  const [agentName, setAgentName] = useState(visit.agentName || staffList[0]?.name || 'Rohan Deshmukh');
  const [dealValue, setDealValue] = useState('22500000');
  const [commissionPct, setCommissionPct] = useState('2');
  const [stage, setStage] = useState<'Offer' | 'Token' | 'Booking'>('Offer');
  const [saving, setSaving] = useState(false);

  const estimatedFee = useMemo(() => {
    const v = Number(dealValue || 0);
    const p = Number(commissionPct || 0);
    return Number.isFinite(v) && Number.isFinite(p) ? Math.round(v * (p / 100)) : 0;
  }, [dealValue, commissionPct]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; alreadyExisted?: boolean; deal?: { dealNumber?: string } }>(
        `/api/real-estate/broker/operations/visits/${visit._id}/convert-to-deal`,
        {
          method: 'POST',
          body: JSON.stringify({
            clientName: clientName.trim(),
            clientPhone: clientPhone.trim(),
            propertyOrUnitTitle: propertyTitle.trim(),
            agentName: agentName.trim(),
            dealValue: Number(dealValue || 22500000),
            commissionPercentage: Number(commissionPct || 2),
            stage
          })
        }
      );
      showToast(
        res?.alreadyExisted
          ? `Visit already linked to ${res?.deal?.dealNumber || 'deal'}.`
          : `Converted visit to Deal ${res?.deal?.dealNumber || ''} (${formatCompactMoney(Number(dealValue || 0), 'INR')}).`
      );
      await onConverted();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not convert visit to deal.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'conv-client',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Buyer Name *</label>
            <input
              type="text"
              required
              data-field-label="Buyer Name"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Phone *</label>
            <input
              type="tel"
              required
              data-salon-phone="true"
              data-field-label="Buyer Phone"
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>
        </div>
      )
    },
    {
      id: 'conv-property',
      content: (
        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Property / Project *</label>
          <input
            type="text"
            required
            data-field-label="Property"
            value={propertyTitle}
            onChange={(e) => setPropertyTitle(e.target.value)}
            className={CP_INPUT}
          />
        </div>
      )
    },
    {
      id: 'conv-financials',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Deal Value (₹) *</label>
            <input
              type="number"
              required
              min={100000}
              data-field-label="Deal Value"
              value={dealValue}
              onChange={(e) => setDealValue(e.target.value)}
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Brokerage (%)</label>
            <input
              type="number"
              step="0.25"
              min={0}
              max={25}
              value={commissionPct}
              onChange={(e) => setCommissionPct(e.target.value)}
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>
        </div>
      )
    },
    {
      id: 'conv-stage-advisor',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Initial Stage</label>
            <SalonSelect
              value={stage}
              onValueChange={(val) => setStage(val as 'Offer' | 'Token' | 'Booking')}
              className={CP_INPUT}
            >
              <option value="Offer">Offer</option>
              <option value="Token">Token</option>
              <option value="Booking">Booking</option>
            </SalonSelect>
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Advisor</label>
            {staffList.length > 0 ? (
              <SalonSelect
                value={agentName}
                onValueChange={setAgentName}
                className={CP_INPUT}
              >
                {staffList.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </SalonSelect>
            ) : (
              <input
                type="text"
                value={agentName}
                onChange={(e) => setAgentName(e.target.value)}
                className={CP_INPUT}
              />
            )}
          </div>
        </div>
      )
    }
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <BrokerPagedPanelHeader
        title="Convert Visit to Deal"
        subtitle={`Est. Brokerage ${formatCompactMoney(estimatedFee, 'INR')}`}
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`convert-${visit._id}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Create Deal"
        submittingLabel="Converting"
        isSubmitting={saving}
        submitButtonClassName="bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

// ── 3. Task / Callback Detail Inspector (Mark Done, Snooze, Quick Contact) ───

export const BrokerTaskDetailInspector: React.FC<{
  task: RealEstateActivityTask;
  onClose: () => void;
  onUpdated: (task: RealEstateActivityTask) => void;
  onDeleteTask: (task: RealEstateActivityTask, anchorEl: HTMLElement | null) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ task, onClose, onUpdated, onDeleteTask, showToast }) => {
  const [outcomeNote, setOutcomeNote] = useState(task.outcomeNote || '');
  const [customSnoozeDate, setCustomSnoozeDate] = useState(
    new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  );
  const [saving, setSaving] = useState(false);

  const handlePatchTask = async (payload: Record<string, unknown>, successMsg: string) => {
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; task: RealEstateActivityTask }>(
        `/api/real-estate/broker/operations/tasks/${task._id}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload)
        }
      );
      if (res?.task) {
        onUpdated(res.task);
        showToast(successMsg);
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to update task.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSnoozePreset = (preset: '1h' | 'tomorrow_10am' | 'custom') => {
    let nextDue: Date;
    if (preset === '1h') {
      nextDue = new Date(Date.now() + 3600000);
    } else if (preset === 'tomorrow_10am') {
      nextDue = new Date();
      nextDue.setDate(nextDue.getDate() + 1);
      nextDue.setHours(10, 0, 0, 0);
    } else {
      nextDue = new Date(`${customSnoozeDate}T10:00:00`);
    }
    void handlePatchTask(
      { snoozedUntil: nextDue.toISOString(), status: 'Snoozed' },
      `Snoozed "${task.title}" to ${nextDue.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      })}.`
    );
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
            {task.taskCode} · {task.type} · {task.priority}
          </div>
          <h3 className="text-[15px] md:text-sm font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
            {task.title}
          </h3>
          <p className="text-xs md:text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug tabular-nums">
            {task.assignedTo} · Due{' '}
            {new Date(task.dueAt).toLocaleString('en-IN', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit'
            })}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          data-tahoe-tooltip="Close"
          className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 px-4 pb-4 overflow-y-auto overscroll-contain space-y-3 text-xs">
        {(task.clientName || task.propertyTitle || task.notes) && (
          <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-1.5">
            {task.clientName && (
              <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                {task.clientName}{' '}
                {task.clientPhone && (
                  <span className="font-normal text-slate-500 dark:text-zinc-400 tabular-nums">
                    · {task.clientPhone}
                  </span>
                )}
              </div>
            )}
            {task.propertyTitle && (
              <div className="text-[11.5px] text-slate-600 dark:text-zinc-300 whitespace-normal break-words">
                {task.propertyTitle}
              </div>
            )}
            {task.notes && (
              <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 max-h-14 overflow-y-auto overscroll-contain scrollbar-none whitespace-normal break-words leading-snug">
                {task.notes}
              </div>
            )}
          </div>
        )}

        <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Completion Outcome Note</label>
            <textarea
              rows={2}
              value={outcomeNote}
              onChange={(e) => setOutcomeNote(e.target.value)}
              placeholder="Summary of call, document received, or next milestone"
              className={CP_INPUT}
            />
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void handlePatchTask(
                { status: 'Completed', outcomeNote: outcomeNote.trim() || 'Completed' },
                `Marked "${task.title}" completed.`
              )
            }
            className={`${CP_PRIMARY_BTN} w-full`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{task.status === 'Completed' ? 'Update Outcome Note' : 'Mark Completed'}</span>
          </button>
        </div>

        <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5">
          <div className="font-semibold text-slate-800 dark:text-zinc-200 inline-flex items-center gap-1.5">
            <CalendarClock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Snooze &amp; Reschedule</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSnoozePreset('1h')}
              className={CP_SECONDARY_BTN}
            >
              +1 Hour
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSnoozePreset('tomorrow_10am')}
              className={CP_SECONDARY_BTN}
            >
              Tomorrow 10 AM
            </button>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <SalonDatePicker
                value={customSnoozeDate}
                onValueChange={setCustomSnoozeDate}
                className={CP_INPUT}
              />
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSnoozePreset('custom')}
              className={CP_SECONDARY_BTN}
            >
              Reschedule
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {task.clientPhone && (
            <>
              <a
                href={`tel:${task.clientPhone.replace(/[^0-9+]/g, '')}`}
                className={`${CP_SECONDARY_BTN} flex-1`}
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  const digits = (task.clientPhone || '').replace(/[^0-9]/g, '');
                  const msg = `Namaste ${task.clientName || ''}, following up regarding ${task.propertyTitle || task.title}.`;
                  window.open(`https://wa.me/${digits}?text=${encodeURIComponent(msg)}`, '_blank');
                }}
                className={`${CP_SECONDARY_BTN} flex-1`}
              >
                <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                <span>WhatsApp</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={(e) => onDeleteTask(task, e.currentTarget)}
            aria-label="Delete task"
            data-tahoe-tooltip="Delete task"
            className="h-8 w-8 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/85 dark:bg-white/[0.06] text-slate-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400 inline-flex items-center justify-center cursor-pointer shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

// ── 4. Create / Edit Site Visit Paged Form ───────────────────────────────────

export const BrokerVisitFormInspector: React.FC<{
  editingVisit?: RealEstateSiteVisit | null;
  prefillDate?: string;
  prefillTime?: string;
  leads: RealEstateLead[];
  properties: RealEstateProperty[];
  staffList: DeveloperStaffMember[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({
  editingVisit,
  prefillDate,
  prefillTime,
  leads,
  properties,
  staffList,
  onClose,
  onSaved,
  showToast
}) => {
  const defaultDate = useMemo(() => {
    if (editingVisit?.scheduledAt) {
      return new Date(editingVisit.scheduledAt).toISOString().slice(0, 10);
    }
    return prefillDate || new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  }, [editingVisit, prefillDate]);

  const defaultTime = useMemo(() => {
    if (editingVisit?.scheduledAt) {
      const d = new Date(editingVisit.scheduledAt);
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }
    return prefillTime || '11:00';
  }, [editingVisit, prefillTime]);

  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [clientName, setClientName] = useState(editingVisit?.clientName || '');
  const [clientPhone, setClientPhone] = useState(editingVisit?.clientPhone || '');
  const [propertyTitle, setPropertyTitle] = useState(
    editingVisit?.projectNameOrProperty || properties[0]?.title || ''
  );
  const [agentName, setAgentName] = useState(
    editingVisit?.agentName || staffList[0]?.name || 'Rohan Deshmukh'
  );
  const [visitDate, setVisitDate] = useState(defaultDate);
  const [visitTime, setVisitTime] = useState(defaultTime);
  const [pickupLocation, setPickupLocation] = useState(editingVisit?.cabPickupLocation || '');
  const [notes, setNotes] = useState(editingVisit?.notes || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      setSaving(true);
      const scheduledIso = new Date(`${visitDate}T${visitTime || '11:00'}:00`).toISOString();
      const payload = {
        leadId: selectedLeadId || undefined,
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        projectNameOrProperty: propertyTitle.trim(),
        agentName: agentName.trim() || 'Rohan Deshmukh',
        scheduledAt: scheduledIso,
        cabPickupLocation: pickupLocation.trim() || undefined,
        notes: notes.trim() || undefined
      };
      if (editingVisit) {
        await apiClient(`/api/real-estate/broker/operations/visits/${editingVisit._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        showToast(`Updated site visit for ${clientName.trim()}.`);
      } else {
        await apiClient('/api/real-estate/broker/operations/visits', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        showToast(`Scheduled site visit & Gate OTP for ${clientName.trim()}.`);
      }
      await onSaved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save site visit.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const blocks: SalonPagedFormBlock[] = [
    ...(!editingVisit && leads.length > 0
      ? [
          {
            id: 'visit-lead-pick',
            content: (
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Select Client (Optional)</label>
                <SalonSelect
                  value={selectedLeadId}
                  onValueChange={(id) => {
                    setSelectedLeadId(id);
                    const match = leads.find((l) => l._id === id);
                    if (match) {
                      setClientName(match.fullName || match.name);
                      setClientPhone(match.phone);
                      if (match.interestedProject) setPropertyTitle(match.interestedProject);
                      if (match.assignedAgentName) setAgentName(match.assignedAgentName);
                    }
                  }}
                  className={CP_INPUT}
                >
                  <option value="">Manual entry or pick client</option>
                  {leads.slice(0, 60).map((l) => (
                    <option key={l._id} value={l._id}>
                      {l.fullName || l.name} ({l.phone})
                    </option>
                  ))}
                </SalonSelect>
              </div>
            )
          }
        ]
      : []),
    {
      id: 'visit-buyer-fields',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Buyer Name *</label>
            <input
              type="text"
              required
              data-field-label="Buyer Name"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Aarav Kulkarni"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>WhatsApp Phone *</label>
            <input
              type="tel"
              required
              data-salon-phone="true"
              data-field-label="Buyer Phone"
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              placeholder="+91 98200 11223"
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>
        </div>
      )
    },
    {
      id: 'visit-property-advisor',
      content: (
        <div className="space-y-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Project / Property *</label>
            <input
              type="text"
              required
              data-field-label="Property"
              value={propertyTitle}
              onChange={(e) => setPropertyTitle(e.target.value)}
              placeholder="Lodha World Crest · Worli"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Field Advisor</label>
            {staffList.length > 0 ? (
              <SalonSelect value={agentName} onValueChange={setAgentName} className={CP_INPUT}>
                {staffList.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </SalonSelect>
            ) : (
              <input
                type="text"
                value={agentName}
                onChange={(e) => setAgentName(e.target.value)}
                className={CP_INPUT}
              />
            )}
          </div>
        </div>
      )
    },
    {
      id: 'visit-datetime',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Visit Date *</label>
            <SalonDatePicker
              required
              value={visitDate}
              onValueChange={setVisitDate}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Start Time *</label>
            <SalonTimePicker
              required
              value={visitTime}
              onValueChange={setVisitTime}
              align="right"
              className={CP_INPUT}
            />
          </div>
        </div>
      )
    },
    {
      id: 'visit-pickup-notes',
      content: (
        <div className="space-y-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Pickup / Meeting Point</label>
            <input
              type="text"
              value={pickupLocation}
              onChange={(e) => setPickupLocation(e.target.value)}
              placeholder="Sales Lounge Gate 2 / BKC"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Prep Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Bring RERA sheet & floor plan"
              className={CP_INPUT}
            />
          </div>
        </div>
      )
    }
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <BrokerPagedPanelHeader
        title={editingVisit ? `Edit Visit · ${editingVisit.clientName}` : 'Schedule Site Visit'}
        subtitle="Generates 4-digit Gate OTP & calendar slot"
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={editingVisit?._id || `new-visit-${defaultDate}-${defaultTime}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel={editingVisit ? 'Save Changes' : 'Book Site Visit'}
        submittingLabel="Saving"
        isSubmitting={saving}
        submitButtonClassName="bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

// ── 5. Create Activity Task / Callback Paged Form ────────────────────────────

export const BrokerTaskFormInspector: React.FC<{
  prefillDate?: string;
  prefillTime?: string;
  leads: RealEstateLead[];
  staffList: DeveloperStaffMember[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ prefillDate, prefillTime, leads, staffList, onClose, onSaved, showToast }) => {
  const [title, setTitle] = useState('');
  const [type, setType] = useState<ActivityTaskType>('Callback');
  const [priority, setPriority] = useState<ActivityTaskPriority>('High');
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [propertyTitle, setPropertyTitle] = useState('');
  const [dueDate, setDueDate] = useState(
    prefillDate || new Date().toISOString().slice(0, 10)
  );
  const [dueTime, setDueTime] = useState(prefillTime || '16:00');
  const [assignedTo, setAssignedTo] = useState(staffList[0]?.name || 'Rohan Deshmukh');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      setSaving(true);
      const dueAt = new Date(`${dueDate}T${dueTime || '16:00'}:00`).toISOString();
      await apiClient('/api/real-estate/broker/operations/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          type,
          priority,
          leadId: selectedLeadId || undefined,
          clientName: clientName.trim() || undefined,
          clientPhone: clientPhone.trim() || undefined,
          propertyTitle: propertyTitle.trim() || undefined,
          dueAt,
          assignedTo: assignedTo.trim() || 'Rohan Deshmukh',
          notes: notes.trim() || undefined
        })
      });
      showToast(`Created ${type} task: ${title.trim()}.`);
      await onSaved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to create task.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'task-title-type',
      content: (
        <div className="space-y-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Task / Callback Title *</label>
            <input
              type="text"
              required
              data-field-label="Task Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Call back regarding 3BHK booking token"
              className={CP_INPUT}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Category</label>
              <SalonSelect
                value={type}
                onValueChange={(val) => setType(val as ActivityTaskType)}
                className={CP_INPUT}
              >
                <option value="Callback">Callback</option>
                <option value="Follow-up">Follow-up</option>
                <option value="Document Pickup">Document Pickup</option>
                <option value="Builder Meeting">Builder Meeting</option>
                <option value="Site Visit Prep">Site Visit Prep</option>
              </SalonSelect>
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Priority</label>
              <SalonSelect
                value={priority}
                onValueChange={(val) => setPriority(val as ActivityTaskPriority)}
                className={CP_INPUT}
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </SalonSelect>
            </div>
          </div>
        </div>
      )
    },
    ...(leads.length > 0
      ? [
          {
            id: 'task-lead',
            content: (
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Linked Client (Optional)</label>
                <SalonSelect
                  value={selectedLeadId}
                  onValueChange={(id) => {
                    setSelectedLeadId(id);
                    const hit = leads.find((l) => l._id === id);
                    if (hit) {
                      setClientName(hit.fullName || hit.name);
                      setClientPhone(hit.phone);
                      if (hit.interestedProject) setPropertyTitle(hit.interestedProject);
                    }
                  }}
                  className={CP_INPUT}
                >
                  <option value="">No client linked</option>
                  {leads.slice(0, 60).map((l) => (
                    <option key={l._id} value={l._id}>
                      {l.fullName || l.name} ({l.phone})
                    </option>
                  ))}
                </SalonSelect>
              </div>
            )
          }
        ]
      : []),
    {
      id: 'task-due-advisor',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Due Date *</label>
            <SalonDatePicker
              required
              value={dueDate}
              onValueChange={setDueDate}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Due Time *</label>
            <SalonTimePicker
              required
              value={dueTime}
              onValueChange={setDueTime}
              align="right"
              className={CP_INPUT}
            />
          </div>
        </div>
      )
    },
    {
      id: 'task-notes',
      content: (
        <div className="space-y-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Assigned Advisor</label>
            {staffList.length > 0 ? (
              <SalonSelect value={assignedTo} onValueChange={setAssignedTo} className={CP_INPUT}>
                {staffList.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </SalonSelect>
            ) : (
              <input
                type="text"
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className={CP_INPUT}
              />
            )}
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Context for callback or pickup"
              className={CP_INPUT}
            />
          </div>
        </div>
      )
    }
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <BrokerPagedPanelHeader
        title="New Task or Callback"
        subtitle="Syncs directly to unified field calendar"
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`new-task-${dueDate}-${dueTime}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Create Task"
        submittingLabel="Saving"
        isSubmitting={saving}
        submitButtonClassName="bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};
