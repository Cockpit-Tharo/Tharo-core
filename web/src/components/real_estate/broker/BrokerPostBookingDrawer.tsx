'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileCheck2,
  IndianRupee,
  Landmark,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  BrokerDealStage,
  DealKycDocumentItem,
  DealNegotiationOffer,
  DeveloperStaffMember,
  RealEstateDeal
} from '@/types/realEstate';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { ReConfirmDialog } from '../shared/RealEstatePrimitives';
import { extractErrorMessage, formatCompactMoney, formatMoney } from '../shared/realEstateUtils';
import { BrokerPagedPanelHeader } from './BrokerExplorerPagedPanels';
import {
  BrokerCrossfade,
  BrokerSegmentedControl,
  BrokerSplitInspector,
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN
} from './BrokerTahoePrimitives';

export const BROKER_STAGE_FLOW: BrokerDealStage[] = [
  'Offer',
  'Token',
  'Booking',
  'Loan & Legal',
  'Registration',
  'Closed',
  'Dropped'
];

export const normalizeClientDealStage = (rawStage?: string): BrokerDealStage => {
  switch (rawStage) {
    case 'Qualified':
    case 'Proposal':
    case 'Negotiation':
    case 'Offer':
      return 'Offer';
    case 'Token Received':
    case 'Token':
      return 'Token';
    case 'Agreement Executed':
    case 'Booking':
      return 'Booking';
    case 'Loan & Legal':
      return 'Loan & Legal';
    case 'Registration':
      return 'Registration';
    case 'Closed Won':
    case 'Closed':
      return 'Closed';
    case 'Closed Lost':
    case 'Dropped':
      return 'Dropped';
    default:
      return 'Offer';
  }
};

type Deal360Tab = 'overview' | 'token' | 'loan' | 'legal';

interface Deal360Response {
  success: boolean;
  deal: RealEstateDeal;
  leadSummary?: {
    _id?: string;
    name?: string;
    phone?: string;
    email?: string;
    stage?: string;
    rating?: string;
    assignedAgentName?: string;
  } | null;
  propertySummary?: {
    _id?: string;
    title?: string;
    city?: string;
    community?: string;
    price?: number;
    permitNumber?: string;
  } | null;
}

const toIsoDateInput = (val?: string) => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
};

const OFFER_STATUS_BADGE: Record<string, string> = {
  Accepted: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  Countered: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  Rejected: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
  Pending: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25'
};

interface BrokerDeal360InspectorProps {
  deal: RealEstateDeal;
  initialTab?: Deal360Tab;
  onClose: () => void;
  onUpdated: (deal?: RealEstateDeal) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const BrokerDeal360Inspector: React.FC<BrokerDeal360InspectorProps> = ({
  deal: baseDeal,
  initialTab = 'overview',
  onClose,
  onUpdated,
  showToast
}) => {
  const [activeTab, setActiveTab] = useState<Deal360Tab>(initialTab);
  const [loading360, setLoading360] = useState(true);
  const [saving, setSaving] = useState(false);

  const [detail, setDetail] = useState<RealEstateDeal>(baseDeal);
  const [leadSummary, setLeadSummary] = useState<Deal360Response['leadSummary']>(null);
  const [propertySummary, setPropertySummary] = useState<Deal360Response['propertySummary']>(null);

  // Stage confirm dialog (Registration / Closed / Dropped)
  const [pendingStageConfirm, setPendingStageConfirm] = useState<{
    stage: BrokerDealStage;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [convertAssetConfirm, setConvertAssetConfirm] = useState<HTMLElement | null>(null);
  const stageTriggerRef = useRef<HTMLDivElement | null>(null);

  // Offer logger state
  const [offerBuyerAmt, setOfferBuyerAmt] = useState('');
  const [offerCounterAmt, setOfferCounterAmt] = useState('');
  const [offerBy, setOfferBy] = useState<'Buyer' | 'Seller/Developer' | 'Broker'>('Buyer');
  const [offerStatus, setOfferStatus] = useState<'Pending' | 'Countered' | 'Accepted' | 'Rejected'>(
    'Pending'
  );
  const [offerNote, setOfferNote] = useState('');

  // Token & Booking state
  const [tokenAmount, setTokenAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<
    'UPI' | 'Cheque' | 'NEFT/RTGS' | 'Demand Draft' | 'Cash'
  >('NEFT/RTGS');
  const [receiptRef, setReceiptRef] = useState('');
  const [holdExpiresAt, setHoldExpiresAt] = useState('');
  const [bookingFormRef, setBookingFormRef] = useState('');
  const [allotmentDate, setAllotmentDate] = useState('');
  const [unitBlocked, setUnitBlocked] = useState(true);

  // Home Loan state
  const [fundingMode, setFundingMode] = useState<'Home Loan' | 'Self-Funded'>('Home Loan');
  const [bankName, setBankName] = useState('');
  const [dsaName, setDsaName] = useState('');
  const [dsaPhone, setDsaPhone] = useState('');
  const [loanStatus, setLoanStatus] = useState<string>('Not Started');
  const [sanctionedAmount, setSanctionedAmount] = useState('');
  const [applicationRef, setApplicationRef] = useState('');

  // Registration & Legal Vault state
  const [bbaStatus, setBbaStatus] = useState<'Pending' | 'Drafted' | 'Executed'>('Pending');
  const [bbaDraftedAt, setBbaDraftedAt] = useState('');
  const [bbaSignedAt, setBbaSignedAt] = useState('');
  const [stampDutyAmount, setStampDutyAmount] = useState('');
  const [stampDutyPaid, setStampDutyPaid] = useState(false);
  const [registrationDate, setRegistrationDate] = useState('');
  const [subRegistrarOffice, setSubRegistrarOffice] = useState('');
  const [registryNumber, setRegistryNumber] = useState('');
  const [kycDocs, setKycDocs] = useState<DealKycDocumentItem[]>([]);

  const hydrateForms = useCallback((d: RealEstateDeal) => {
    setDetail(d);
    const tb = d.tokenAndBooking;
    setTokenAmount(String(tb?.tokenAmount ?? d.tokenAmount ?? ''));
    setPaymentMode((tb?.paymentMode as typeof paymentMode) || 'NEFT/RTGS');
    setReceiptRef(tb?.receiptRef || '');
    setHoldExpiresAt(toIsoDateInput(tb?.holdExpiresAt || d.tokenExpiresAt));
    setBookingFormRef(tb?.bookingFormRef || d.allotmentNumber || '');
    setAllotmentDate(toIsoDateInput(tb?.allotmentDate || d.registrationMilestone?.allotmentIssuedAt));
    setUnitBlocked(Boolean(tb?.unitBlocked ?? (d.tokenAmount ? true : false)));

    const hl = d.homeLoan;
    setFundingMode(
      hl?.fundingMode || (hl?.required === false ? 'Self-Funded' : 'Home Loan')
    );
    setBankName(hl?.bankName || '');
    setDsaName(hl?.dsaName || '');
    setDsaPhone(hl?.dsaPhone || '');
    setLoanStatus(hl?.status || hl?.stage || 'Not Started');
    setSanctionedAmount(hl?.sanctionedAmount ? String(hl.sanctionedAmount) : '');
    setApplicationRef(hl?.applicationRef || '');

    const reg = d.registration;
    setBbaStatus((d.bbaStatus as 'Pending' | 'Drafted' | 'Executed') || 'Pending');
    setBbaDraftedAt(toIsoDateInput(reg?.bbaDraftedAt));
    setBbaSignedAt(toIsoDateInput(reg?.bbaSignedAt || d.registrationMilestone?.bbaExecutedAt));
    setStampDutyAmount(
      reg?.stampDutyAmount !== undefined
        ? String(reg.stampDutyAmount)
        : d.registrationMilestone?.stampDutyAmount
        ? String(d.registrationMilestone.stampDutyAmount)
        : ''
    );
    setStampDutyPaid(Boolean(reg?.stampDutyPaid ?? d.registrationMilestone?.stampDutyPaid));
    setRegistrationDate(toIsoDateInput(reg?.registrationDate || d.registrationMilestone?.registeredAt));
    setSubRegistrarOffice(reg?.subRegistrarOffice || '');
    setRegistryNumber(reg?.registryNumber || d.registrationMilestone?.registrationNumber || '');

    setKycDocs(
      Array.isArray(d.kycDocuments) && d.kycDocuments.length > 0
        ? d.kycDocuments
        : [
            { docKey: 'pan_card', label: 'Buyer PAN Card', category: 'PAN / Aadhaar KYC', status: 'Pending' },
            { docKey: 'aadhaar_card', label: 'Buyer Aadhaar / Passport', category: 'PAN / Aadhaar KYC', status: 'Pending' },
            { docKey: 'rera_cert', label: 'State RERA Certificate', category: 'RERA', status: 'Pending' },
            { docKey: 'title_encumbrance', label: 'Title & Encumbrance Search', category: 'Title & EC', status: 'Pending' },
            { docKey: 'oc_cc', label: 'OC / CC / Commencement Cert', category: 'OC / CC', status: 'Pending' }
          ]
    );
  }, []);

  const loadDeal360 = useCallback(async () => {
    try {
      setLoading360(true);
      const res = await apiClient<Deal360Response>(
        `/api/real-estate/broker/operations/deals/${baseDeal._id}/360`
      );
      if (res?.deal) {
        hydrateForms(res.deal);
        setLeadSummary(res.leadSummary || null);
        setPropertySummary(res.propertySummary || null);
      }
    } catch {
      hydrateForms(baseDeal);
    } finally {
      setLoading360(false);
    }
  }, [baseDeal, hydrateForms]);

  useEffect(() => {
    setActiveTab(initialTab);
    void loadDeal360();
  }, [baseDeal._id, initialTab, loadDeal360]);

  const currentStage = normalizeClientDealStage(detail.pipelineStage || detail.stage);

  const nextRecommendedStage = useMemo((): BrokerDealStage | null => {
    const order: BrokerDealStage[] = [
      'Offer',
      'Token',
      'Booking',
      'Loan & Legal',
      'Registration',
      'Closed'
    ];
    const idx = order.indexOf(currentStage);
    if (idx === -1 || idx >= order.length - 1) return null;
    return order[idx + 1];
  }, [currentStage]);

  const executeStageChange = async (nextStage: BrokerDealStage) => {
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; deal: RealEstateDeal }>(
        `/api/real-estate/broker/operations/deals/${detail._id}/stage`,
        {
          method: 'PATCH',
          body: JSON.stringify({ stage: nextStage })
        }
      );
      if (res?.deal) {
        hydrateForms(res.deal);
        onUpdated(res.deal);
        showToast(`Deal ${detail.dealNumber} moved to ${nextStage}.`);
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to update deal stage.'), 'error');
    } finally {
      setSaving(false);
      setPendingStageConfirm(null);
    }
  };

  const requestStageChange = (nextStage: BrokerDealStage, anchorEl: HTMLElement | null) => {
    if (nextStage === currentStage) return;
    if (nextStage === 'Registration' || nextStage === 'Closed' || nextStage === 'Dropped') {
      setPendingStageConfirm({ stage: nextStage, anchorEl });
      return;
    }
    void executeStageChange(nextStage);
  };

  const handleLogOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    const buyerAmt = Number(offerBuyerAmt || 0);
    if (!Number.isFinite(buyerAmt) || buyerAmt <= 0) {
      showToast('Enter a valid buyer offer amount in INR.', 'error');
      return;
    }
    try {
      setSaving(true);
      const counter = offerCounterAmt ? Number(offerCounterAmt) : undefined;
      const res = await apiClient<{ success: boolean; deal: RealEstateDeal }>(
        `/api/real-estate/broker/operations/deals/${detail._id}/offers`,
        {
          method: 'POST',
          body: JSON.stringify({
            buyerOfferAmount: buyerAmt,
            counterAmount: Number.isFinite(counter) ? counter : undefined,
            offeredBy: offerBy,
            status: offerStatus,
            note: offerNote.trim() || undefined
          })
        }
      );
      if (res?.deal) {
        hydrateForms(res.deal);
        onUpdated(res.deal);
        setOfferBuyerAmt('');
        setOfferCounterAmt('');
        setOfferNote('');
        showToast('Logged negotiation offer.');
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to log offer.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAcceptExistingOffer = async (offer: DealNegotiationOffer) => {
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; deal: RealEstateDeal }>(
        `/api/real-estate/broker/operations/deals/${detail._id}/offers`,
        {
          method: 'POST',
          body: JSON.stringify({
            buyerOfferAmount: offer.counterAmount || offer.buyerOfferAmount,
            offeredBy: 'Broker',
            status: 'Accepted',
            note: `Accepted offer (${offer.note || offer.offeredBy})`
          })
        }
      );
      if (res?.deal) {
        hydrateForms(res.deal);
        onUpdated(res.deal);
        showToast('Offer marked Accepted & deal value updated.');
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not accept offer.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveToken = async (advanceStage?: 'Token' | 'Booking') => {
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; deal: RealEstateDeal }>(
        `/api/real-estate/broker/operations/deals/${detail._id}/token`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            tokenAmount: Number(tokenAmount || 0),
            paymentMode,
            receiptRef: receiptRef.trim(),
            holdExpiresAt: holdExpiresAt || undefined,
            bookingFormRef: bookingFormRef.trim(),
            allotmentDate: allotmentDate || undefined,
            unitBlocked,
            advanceStage
          })
        }
      );
      if (res?.deal) {
        hydrateForms(res.deal);
        onUpdated(res.deal);
        showToast(
          advanceStage
            ? `Saved token details & moved stage to ${advanceStage}.`
            : 'Saved token & booking details.'
        );
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to save token details.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveHomeLoan = async () => {
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; deal: RealEstateDeal }>(
        `/api/real-estate/broker/operations/deals/${detail._id}/home-loan`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            fundingMode,
            bankName: bankName.trim(),
            dsaName: dsaName.trim(),
            dsaPhone: dsaPhone.trim(),
            status: loanStatus,
            sanctionedAmount: Number(sanctionedAmount || 0),
            applicationRef: applicationRef.trim()
          })
        }
      );
      if (res?.deal) {
        hydrateForms(res.deal);
        onUpdated(res.deal);
        showToast('Updated Home Loan / DSA tracker.');
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to save Home Loan status.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRegistration = async (markBbaSigned?: boolean) => {
    const effectiveBbaSigned = markBbaSigned
      ? bbaSignedAt || new Date().toISOString().slice(0, 10)
      : bbaSignedAt;
    const effectiveBbaStatus = markBbaSigned ? 'Executed' : bbaStatus;
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; deal: RealEstateDeal }>(
        `/api/real-estate/broker/operations/deals/${detail._id}/registration`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            bbaDraftedAt: bbaDraftedAt || undefined,
            bbaSignedAt: effectiveBbaSigned || undefined,
            bbaStatus: effectiveBbaStatus,
            stampDutyAmount: Number(stampDutyAmount || 0),
            stampDutyPaid,
            registrationDate: registrationDate || undefined,
            subRegistrarOffice: subRegistrarOffice.trim(),
            registryNumber: registryNumber.trim()
          })
        }
      );
      if (res?.deal) {
        hydrateForms(res.deal);
        onUpdated(res.deal);
        showToast(markBbaSigned ? 'Marked BBA Signed.' : 'Saved registration & stamp duty details.');
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to save registration details.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveKycChecklist = async () => {
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; deal: RealEstateDeal }>(
        `/api/real-estate/broker/operations/deals/${detail._id}/legal-checklist`,
        {
          method: 'PATCH',
          body: JSON.stringify({ kycDocuments: kycDocs })
        }
      );
      if (res?.deal) {
        hydrateForms(res.deal);
        onUpdated(res.deal);
        showToast('Saved Deal KYC & legal verification checklist.');
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to save KYC checklist.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConvertToManagedAsset = async () => {
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; asset?: { assetCode?: string } }>(
        '/api/real-estate/broker/operations/assets',
        {
          method: 'POST',
          body: JSON.stringify({
            propertyTitle: detail.propertyOrUnitTitle,
            unitNumber: detail.tokenAndBooking?.bookingFormRef || detail.dealNumber,
            projectName: propertySummary?.community || propertySummary?.title || detail.propertyOrUnitTitle,
            ownerName: detail.clientName,
            ownerPhone: detail.clientPhone,
            ownerWhatsapp: detail.clientPhone,
            ownerType: 'Domestic Investor',
            handoverStatus: 'Pending Inspection',
            mandateStatus: 'Managed Leasing',
            managementFeePct: 8
          })
        }
      );
      showToast(
        `Added ${res?.asset?.assetCode || detail.propertyOrUnitTitle} to Managed Assets for handover & leasing.`
      );
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not convert deal to Managed Asset.'), 'error');
    } finally {
      setSaving(false);
      setConvertAssetConfirm(null);
    }
  };

  const verifiedKycCount = useMemo(
    () => kycDocs.filter((d) => d.status === 'Verified' || d.status === 'N/A').length,
    [kycDocs]
  );

  const openWhatsApp = () => {
    const phoneDigits = (detail.clientPhone || '').replace(/[^0-9]/g, '');
    const msg = `Namaste ${detail.clientName}, sharing an update on ${detail.propertyOrUnitTitle} (${detail.dealNumber}) — current stage: ${currentStage}.`;
    const base = phoneDigits ? `https://wa.me/${phoneDigits}` : 'https://wa.me/';
    window.open(`${base}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      {/* Header */}
      <div className="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2.5 shrink-0 border-b border-slate-200/70 dark:border-white/10">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
            <span>{detail.dealNumber}</span>
            <span>·</span>
            <span>{detail.dealCategory || 'Primary Developer'}</span>
          </div>
          <h3 className="text-[15px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug mt-0.5">
            {detail.propertyOrUnitTitle}
          </h3>
          <p className="text-xs text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug tabular-nums mt-0.5">
            {detail.clientName} · {detail.clientPhone} · Advisor: {detail.agentName}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadDeal360()}
            aria-label="Refresh deal 360"
            data-tahoe-tooltip="Refresh"
            className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading360 ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            data-tahoe-tooltip="Close"
            className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Pipeline Stage + Segmented Switcher */}
      <div className="px-4 py-2.5 space-y-2.5 shrink-0 border-b border-slate-200/60 dark:border-white/10">
        <div ref={stageTriggerRef} className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
              Stage
            </span>
            <div className="w-44">
              <SalonSelect
                value={currentStage}
                onValueChange={(val) =>
                  requestStageChange(val as BrokerDealStage, stageTriggerRef.current)
                }
                className={CP_INPUT}
              >
                {BROKER_STAGE_FLOW.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </SalonSelect>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {nextRecommendedStage && (
              <button
                type="button"
                disabled={saving}
                onClick={(e) => requestStageChange(nextRecommendedStage, e.currentTarget)}
                className="h-8 px-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer shadow-2xs"
              >
                <span>Move to {nextRecommendedStage}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={openWhatsApp}
              data-tahoe-tooltip="WhatsApp Buyer"
              aria-label="WhatsApp Buyer"
              className="h-8 w-8 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center hover:bg-emerald-500/15 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
            </button>
            <a
              href={`tel:${detail.clientPhone}`}
              data-tahoe-tooltip="Call Buyer"
              aria-label="Call Buyer"
              className="h-8 w-8 rounded-xl border border-slate-200/80 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center hover:bg-white dark:hover:bg-white/12"
            >
              <Phone className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        <BrokerSegmentedControl<Deal360Tab>
          layoutId="broker-deal360-tabs"
          ariaLabel="Deal 360 workspace sections"
          equalWidth={false}
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: 'overview', label: 'Overview & Offers' },
            { value: 'token', label: 'Token & Booking' },
            { value: 'loan', label: 'Home Loan / DSA' },
            { value: 'legal', label: 'BBA & Legal Vault' }
          ]}
        />
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 px-4 py-3 overflow-y-auto overscroll-contain text-xs space-y-3">
        <BrokerCrossfade viewKey={activeTab}>
          {activeTab === 'overview' && (
            <div className="space-y-3">
              {/* Summary Tiles */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10">
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">Deal Value</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {formatCompactMoney(detail.dealValue, 'INR')}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    {formatMoney(detail.dealValue, 'INR')}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10">
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Gross Brokerage ({detail.commissionPercentage || 2}%)
                  </div>
                  <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                    {formatCompactMoney(detail.grossCommission, 'INR')}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    Token: {formatCompactMoney(Number(tokenAmount || detail.tokenAmount || 0), 'INR')}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10">
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">Linked RERA / KYC</div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-zinc-100 whitespace-normal break-words mt-0.5">
                    {propertySummary?.permitNumber || 'Check RERA in Legal Vault'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                    KYC: {verifiedKycCount}/{kycDocs.length} Verified
                  </div>
                </div>
              </div>

              {(leadSummary || detail.notes) && (
                <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 space-y-1">
                  {leadSummary && (
                    <div className="text-[11.5px] text-slate-700 dark:text-zinc-300 flex flex-wrap gap-x-3 gap-y-1">
                      <span>Lead Rating: <strong>{leadSummary.rating || 'Hot'}</strong></span>
                      <span>Pipeline: <strong>{leadSummary.stage || 'Linked'}</strong></span>
                      {leadSummary.email && <span>{leadSummary.email}</span>}
                    </div>
                  )}
                  {detail.notes && (
                    <div className="text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words max-h-14 overflow-y-auto overscroll-contain scrollbar-none">
                      {detail.notes}
                    </div>
                  )}
                </div>
              )}

              {(currentStage === 'Registration' || currentStage === 'Closed') && (
                <div className="p-3 rounded-xl bg-teal-50/85 dark:bg-teal-950/30 border border-teal-500/25 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Ready for Post-Handover &amp; Leasing?</span>
                    </div>
                    <div className="text-[11px] text-teal-700 dark:text-teal-300 whitespace-normal break-words">
                      Convert this registered unit into Managed Assets for snag tracking, keys &amp; Leave &amp; License management.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={(e) => setConvertAssetConfirm(e.currentTarget)}
                    className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Convert to Managed Asset</span>
                  </button>
                </div>
              )}

              {/* Offer Log + Quick Counter Form */}
              <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <IndianRupee className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
                    Negotiation &amp; Counter Offers
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    {(detail.negotiationOffers || []).length} logged
                  </span>
                </div>

                {(detail.negotiationOffers || []).length > 0 ? (
                  <div className="space-y-2 max-h-48 overflow-y-auto overscroll-contain pr-0.5">
                    {(detail.negotiationOffers || []).map((offer, idx) => (
                      <div
                        key={offer.offerId || idx}
                        className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 tabular-nums">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              Buyer: {formatCompactMoney(offer.buyerOfferAmount, 'INR')}
                            </span>
                            {offer.counterAmount ? (
                              <span className="text-amber-700 dark:text-amber-300 font-semibold">
                                Counter: {formatCompactMoney(offer.counterAmount, 'INR')}
                              </span>
                            ) : null}
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${
                                OFFER_STATUS_BADGE[offer.status] || OFFER_STATUS_BADGE.Pending
                              }`}
                            >
                              {offer.status}
                            </span>
                          </div>
                          {offer.note && (
                            <div className="text-[11px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words">
                              {offer.note}
                            </div>
                          )}
                          <div className="text-[10.5px] text-slate-400 dark:text-zinc-500 tabular-nums">
                            By {offer.offeredBy || 'Buyer'}
                            {offer.createdAt
                              ? ` · ${new Date(offer.createdAt).toLocaleDateString('en-IN')}`
                              : ''}
                          </div>
                        </div>
                        {offer.status !== 'Accepted' && offer.status !== 'Rejected' && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleAcceptExistingOffer(offer)}
                            className="h-7 px-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold hover:bg-emerald-500/20 cursor-pointer shrink-0"
                          >
                            Accept
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
                    No price offers recorded yet. Log the buyer quote or builder counter below.
                  </p>
                )}

                <form onSubmit={handleLogOffer} className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Buyer Offer (₹) *</label>
                      <input
                        type="number"
                        min={10000}
                        required
                        value={offerBuyerAmt}
                        onChange={(e) => setOfferBuyerAmt(e.target.value)}
                        placeholder={String(detail.dealValue)}
                        className={`${CP_INPUT} tabular-nums`}
                      />
                    </div>
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Builder Counter (₹ Optional)</label>
                      <input
                        type="number"
                        min={0}
                        value={offerCounterAmt}
                        onChange={(e) => setOfferCounterAmt(e.target.value)}
                        placeholder="Optional counter"
                        className={`${CP_INPUT} tabular-nums`}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Submitted By</label>
                      <SalonSelect
                        value={offerBy}
                        onValueChange={(val) =>
                          setOfferBy(val as 'Buyer' | 'Seller/Developer' | 'Broker')
                        }
                        className={CP_INPUT}
                      >
                        <option value="Buyer">Buyer</option>
                        <option value="Seller/Developer">Seller / Developer</option>
                        <option value="Broker">Channel Partner</option>
                      </SalonSelect>
                    </div>
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Offer Status</label>
                      <SalonSelect
                        value={offerStatus}
                        onValueChange={(val) =>
                          setOfferStatus(val as 'Pending' | 'Countered' | 'Accepted' | 'Rejected')
                        }
                        className={CP_INPUT}
                      >
                        <option value="Pending">Pending</option>
                        <option value="Countered">Countered</option>
                        <option value="Accepted">Accepted</option>
                        <option value="Rejected">Rejected</option>
                      </SalonSelect>
                    </div>
                  </div>
                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Negotiation Remarks</label>
                    <input
                      type="text"
                      value={offerNote}
                      onChange={(e) => setOfferNote(e.target.value)}
                      placeholder="All-inclusive floor rise + 2 covered car parks"
                      className={CP_INPUT}
                    />
                  </div>
                  <div className="flex justify-end">
                    <button type="submit" disabled={saving} className={CP_PRIMARY_BTN}>
                      <Plus className="w-3.5 h-3.5" />
                      <span>{saving ? 'Logging' : 'Record Offer'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {activeTab === 'token' && (
            <div className="p-3.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-3">
              <div className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                <span>Token Receipt &amp; Unit Allotment</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Token Amount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={tokenAmount}
                    onChange={(e) => setTokenAmount(e.target.value)}
                    placeholder="500000"
                    className={`${CP_INPUT} tabular-nums`}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Payment Mode</label>
                  <SalonSelect
                    value={paymentMode}
                    onValueChange={(val) => setPaymentMode(val as typeof paymentMode)}
                    className={CP_INPUT}
                  >
                    <option value="UPI">UPI</option>
                    <option value="NEFT/RTGS">NEFT / RTGS</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Demand Draft">Demand Draft</option>
                    <option value="Cash">Cash</option>
                  </SalonSelect>
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Receipt / UTR Number</label>
                  <input
                    type="text"
                    value={receiptRef}
                    onChange={(e) => setReceiptRef(e.target.value)}
                    placeholder="UTR-HDFC20269921"
                    className={`${CP_INPUT} tabular-nums`}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Token Hold Expiry</label>
                  <SalonDatePicker
                    value={holdExpiresAt}
                    onValueChange={setHoldExpiresAt}
                    placeholder="Select expiry date"
                    className={CP_INPUT}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Booking Form / Allotment Ref</label>
                  <input
                    type="text"
                    value={bookingFormRef}
                    onChange={(e) => setBookingFormRef(e.target.value)}
                    placeholder="ALLOT-LODHA-1402"
                    className={`${CP_INPUT} tabular-nums`}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Allotment Date</label>
                  <SalonDatePicker
                    value={allotmentDate}
                    onValueChange={setAllotmentDate}
                    placeholder="Select allotment date"
                    className={CP_INPUT}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setUnitBlocked((v) => !v)}
                className={`w-full h-9 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer transition ${
                  unitBlocked
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200/80 dark:border-white/12 bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-zinc-300'
                }`}
              >
                <span>Unit Inventory Blocked in Builder ERP</span>
                <span>{unitBlocked ? 'Yes · Blocked' : 'Not Yet Blocked'}</span>
              </button>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveToken('Token')}
                  className={CP_SECONDARY_BTN}
                >
                  <span>Record Token</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveToken('Booking')}
                  className={CP_PRIMARY_BTN}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Save &amp; Move to Booking</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'loan' && (
            <div className="p-3.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-3">
              <div className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Landmark className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                <span>Home Loan &amp; DSA Sanction Tracker</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Funding Mode</label>
                  <SalonSelect
                    value={fundingMode}
                    onValueChange={(val) => setFundingMode(val as 'Home Loan' | 'Self-Funded')}
                    className={CP_INPUT}
                  >
                    <option value="Home Loan">Home Loan</option>
                    <option value="Self-Funded">Self-Funded / Cheque Purchase</option>
                  </SalonSelect>
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Loan Status</label>
                  <SalonSelect
                    value={loanStatus}
                    onValueChange={(val) => setLoanStatus(val as typeof loanStatus)}
                    className={CP_INPUT}
                  >
                    <option value="Not Started">Not Started</option>
                    <option value="Applied">Applied</option>
                    <option value="Sanctioned">Sanctioned</option>
                    <option value="Disbursed">Disbursed</option>
                  </SalonSelect>
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Bank / NBFC Name</label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="HDFC Bank / SBI / ICICI"
                    className={CP_INPUT}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Sanctioned Loan Amount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={sanctionedAmount}
                    onChange={(e) => setSanctionedAmount(e.target.value)}
                    placeholder="18000000"
                    className={`${CP_INPUT} tabular-nums`}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>DSA / Banker Contact Name</label>
                  <input
                    type="text"
                    value={dsaName}
                    onChange={(e) => setDsaName(e.target.value)}
                    placeholder="Ankit Kulkarni"
                    className={CP_INPUT}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>DSA Phone (+91)</label>
                  <input
                    type="tel"
                    data-salon-phone="true"
                    value={dsaPhone}
                    onChange={(e) => setDsaPhone(e.target.value)}
                    placeholder="+91 98201 44510"
                    className={`${CP_INPUT} tabular-nums`}
                  />
                </div>
                <div className={`${CP_FIELD_CELL} sm:col-span-2`}>
                  <label className={CP_LABEL}>Bank Application / LOS Ref</label>
                  <input
                    type="text"
                    value={applicationRef}
                    onChange={(e) => setApplicationRef(e.target.value)}
                    placeholder="HDFC-HL-2026-88412"
                    className={`${CP_INPUT} tabular-nums`}
                  />
                </div>
              </div>
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveHomeLoan()}
                  className={CP_PRIMARY_BTN}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving' : 'Save Loan Tracker'}</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'legal' && (
            <div className="space-y-3">
              {/* BBA & Sub-Registrar Registration */}
              <div className="p-3.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <FileCheck2 className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                    <span>BBA, Stamp Duty &amp; Sub-Registrar Filing</span>
                  </span>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveRegistration(true)}
                    className="h-7 px-2.5 rounded-lg border border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300 text-[11px] font-semibold hover:bg-teal-500/20 cursor-pointer"
                  >
                    Mark BBA Signed
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>BBA Execution Status</label>
                    <SalonSelect
                      value={bbaStatus}
                      onValueChange={(val) =>
                        setBbaStatus(val as 'Pending' | 'Drafted' | 'Executed')
                      }
                      className={CP_INPUT}
                    >
                      <option value="Pending">Pending</option>
                      <option value="Drafted">Drafted</option>
                      <option value="Executed">Executed / Signed</option>
                    </SalonSelect>
                  </div>
                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Stamp Duty Amount (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={stampDutyAmount}
                      onChange={(e) => setStampDutyAmount(e.target.value)}
                      placeholder="1350000"
                      className={`${CP_INPUT} tabular-nums`}
                    />
                  </div>
                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>BBA Drafted Date</label>
                    <SalonDatePicker
                      value={bbaDraftedAt}
                      onValueChange={setBbaDraftedAt}
                      placeholder="Select drafted date"
                      className={CP_INPUT}
                    />
                  </div>
                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>BBA Signed Date</label>
                    <SalonDatePicker
                      value={bbaSignedAt}
                      onValueChange={setBbaSignedAt}
                      placeholder="Select signed date"
                      className={CP_INPUT}
                    />
                  </div>
                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Registration Date</label>
                    <SalonDatePicker
                      value={registrationDate}
                      onValueChange={setRegistrationDate}
                      placeholder="Select registration date"
                      className={CP_INPUT}
                    />
                  </div>
                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Sub-Registrar Office</label>
                    <input
                      type="text"
                      value={subRegistrarOffice}
                      onChange={(e) => setSubRegistrarOffice(e.target.value)}
                      placeholder="Andheri-1 / Bandra Sub-Registrar"
                      className={CP_INPUT}
                    />
                  </div>
                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Registry / Document Number</label>
                    <input
                      type="text"
                      value={registryNumber}
                      onChange={(e) => setRegistryNumber(e.target.value)}
                      placeholder="MUM-BDR-4190-2026"
                      className={`${CP_INPUT} tabular-nums`}
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => setStampDutyPaid((v) => !v)}
                      className={`w-full h-9 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer transition ${
                        stampDutyPaid
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200/80 dark:border-white/12 bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-zinc-300'
                      }`}
                    >
                      <span>Stamp Duty &amp; GRAS Paid</span>
                      <span>{stampDutyPaid ? 'Paid' : 'Unpaid'}</span>
                    </button>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveRegistration(false)}
                    className={CP_PRIMARY_BTN}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Save Registration</span>
                  </button>
                </div>
              </div>

              {/* KYC & RERA Checklist */}
              <div className="p-3.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    KYC &amp; Legal Verification Checklist
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-teal-500/12 text-teal-700 dark:text-teal-300 text-[11px] font-semibold tabular-nums">
                    {verifiedKycCount}/{kycDocs.length} Cleared
                  </span>
                </div>

                <div className="space-y-2">
                  {kycDocs.map((doc, idx) => (
                    <div
                      key={doc.docKey || idx}
                      className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                            {doc.label}
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                            Category: {doc.category}
                          </div>
                        </div>
                        <div className="w-36 shrink-0">
                          <SalonSelect
                            value={doc.status}
                            onValueChange={(val) =>
                              setKycDocs((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? { ...item, status: val as DealKycDocumentItem['status'] }
                                    : item
                                )
                              )
                            }
                            className={CP_INPUT}
                          >
                            <option value="Pending">Pending</option>
                            <option value="Collected">Collected</option>
                            <option value="Verified">Verified</option>
                            <option value="Issue Flagged">Issue Flagged</option>
                            <option value="N/A">N/A</option>
                          </SalonSelect>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={doc.referenceNo || ''}
                          onChange={(e) =>
                            setKycDocs((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, referenceNo: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Doc / RERA / PAN ref no."
                          className={`${CP_INPUT} tabular-nums`}
                        />
                        <input
                          type="text"
                          value={doc.notes || ''}
                          onChange={(e) =>
                            setKycDocs((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, notes: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Verification note"
                          className={CP_INPUT}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveKycChecklist()}
                    className={CP_PRIMARY_BTN}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Save KYC &amp; Legal Audit</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </BrokerCrossfade>
      </div>

      <ReConfirmDialog
        open={Boolean(pendingStageConfirm)}
        title={`Move Deal to ${pendingStageConfirm?.stage || ''}?`}
        description={
          pendingStageConfirm?.stage === 'Dropped'
            ? `Mark ${detail.dealNumber} (${detail.clientName}) as Dropped? You can reopen it later if the buyer resumes.`
            : `Confirm transitioning ${detail.dealNumber} (${detail.propertyOrUnitTitle}) to ${pendingStageConfirm?.stage}?`
        }
        confirmLabel={`Confirm ${pendingStageConfirm?.stage || 'Stage'}`}
        destructive={pendingStageConfirm?.stage === 'Dropped'}
        loading={saving}
        anchorEl={pendingStageConfirm?.anchorEl || null}
        onConfirm={() =>
          pendingStageConfirm && void executeStageChange(pendingStageConfirm.stage)
        }
        onCancel={() => setPendingStageConfirm(null)}
      />

      <ReConfirmDialog
        open={Boolean(convertAssetConfirm)}
        title="Convert to Managed Asset?"
        description={`Create a Managed Asset profile for ${detail.propertyOrUnitTitle} (${detail.clientName}) for snagging, key custody, and Leave & License tracking?`}
        confirmLabel="Create Managed Asset"
        loading={saving}
        anchorEl={convertAssetConfirm}
        onConfirm={() => void handleConvertToManagedAsset()}
        onCancel={() => setConvertAssetConfirm(null)}
      />
    </div>
  );
};

// ── New Deal Paged Inspector (SalonPagedForm) ──────────────────────────────────

export const BrokerCreateDealInspector: React.FC<{
  staffList: DeveloperStaffMember[];
  onClose: () => void;
  onCreated: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ staffList, onClose, onCreated, showToast }) => {
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [propertyTitle, setPropertyTitle] = useState('');
  const [dealCategory, setDealCategory] = useState<
    'Primary Developer' | 'Resale' | 'Exclusive Mandate' | 'Commercial' | 'Land/Plot'
  >('Primary Developer');
  const [stage, setStage] = useState<BrokerDealStage>('Offer');
  const [dealValue, setDealValue] = useState('22500000');
  const [commissionPct, setCommissionPct] = useState('2');
  const [tokenAmount, setTokenAmount] = useState('');
  const [expectedCloseDate, setExpectedCloseDate] = useState(
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );
  const [agentName, setAgentName] = useState(staffList[0]?.name || 'Rohan Deshmukh');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const estBrokerage = useMemo(() => {
    const val = Number(dealValue || 0);
    const pct = Number(commissionPct || 0);
    return Number.isFinite(val) && Number.isFinite(pct) ? Math.round(val * (pct / 100)) : 0;
  }, [dealValue, commissionPct]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!clientName.trim() || !propertyTitle.trim()) {
      showToast('Buyer name and property title are required.', 'error');
      return;
    }
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; deal?: RealEstateDeal }>(
        '/api/real-estate/broker/operations/deals',
        {
          method: 'POST',
          body: JSON.stringify({
            clientName: clientName.trim(),
            clientPhone: clientPhone.trim() || '+91 98200 00000',
            clientEmail: clientEmail.trim() || undefined,
            propertyOrUnitTitle: propertyTitle.trim(),
            dealCategory,
            stage,
            dealValue: Number(dealValue || 15000000),
            commissionPercentage: Number(commissionPct || 2),
            tokenAmount: tokenAmount ? Number(tokenAmount) : 0,
            expectedCloseDate: expectedCloseDate || undefined,
            agentName: agentName.trim() || 'Rohan Deshmukh',
            notes: notes.trim() || undefined
          })
        }
      );
      showToast(`Created Deal ${res?.deal?.dealNumber || ''} for ${clientName.trim()}.`);
      await onCreated();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to create deal.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'deal-client',
      content: (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Buyer / Client Name *</label>
              <input
                type="text"
                required
                data-field-label="Buyer Name"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Vikramaditya Rao"
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Phone (+91) *</label>
              <input
                type="tel"
                required
                data-salon-phone="true"
                data-field-label="Phone"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="+91 98204 11220"
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Client Email (Optional)</label>
            <input
              type="email"
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
              placeholder="vikram@example.in"
              className={CP_INPUT}
            />
          </div>
        </div>
      )
    },
    {
      id: 'deal-property-stage',
      content: (
        <div className="space-y-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Project &amp; Unit Title *</label>
            <input
              type="text"
              required
              data-field-label="Property"
              value={propertyTitle}
              onChange={(e) => setPropertyTitle(e.target.value)}
              placeholder="Lodha World Crest · Tower B, Unit 1402"
              className={CP_INPUT}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Deal Category</label>
              <SalonSelect
                value={dealCategory}
                onValueChange={(val) => setDealCategory(val as typeof dealCategory)}
                className={CP_INPUT}
              >
                <option value="Primary Developer">Primary Developer</option>
                <option value="Resale">Resale</option>
                <option value="Exclusive Mandate">Exclusive Mandate</option>
                <option value="Commercial">Commercial</option>
                <option value="Land/Plot">Land / Plot</option>
              </SalonSelect>
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Starting Stage</label>
              <SalonSelect
                value={stage}
                onValueChange={(val) => setStage(val as BrokerDealStage)}
                className={CP_INPUT}
              >
                <option value="Offer">Offer</option>
                <option value="Token">Token</option>
                <option value="Booking">Booking</option>
                <option value="Loan & Legal">Loan &amp; Legal</option>
              </SalonSelect>
            </div>
          </div>
        </div>
      )
    },
    {
      id: 'deal-value-timeline',
      content: (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Agreement Value (₹) *</label>
              <input
                type="number"
                required
                min={100000}
                data-field-label="Agreement Value"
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
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Initial Token (₹)</label>
              <input
                type="number"
                min={0}
                value={tokenAmount}
                onChange={(e) => setTokenAmount(e.target.value)}
                placeholder="0"
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Target Close Date</label>
              <SalonDatePicker
                value={expectedCloseDate}
                onValueChange={setExpectedCloseDate}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Assigned Advisor</label>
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
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Deal Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="2% subvention scheme or floor preference"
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
        title="New Brokerage Deal"
        subtitle={`Est. Brokerage ${formatCompactMoney(estBrokerage, 'INR')}`}
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey="create-broker-deal"
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Create Deal"
        submittingLabel="Creating"
        isSubmitting={saving}
        submitButtonClassName="bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

// Backward-compatible wrapper preserving named export `BrokerPostBookingDrawer`
export const BrokerPostBookingDrawer: React.FC<{
  deal: RealEstateDeal | null;
  onClose: () => void;
  onUpdated: (deal?: RealEstateDeal) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ deal, onClose, onUpdated, showToast }) => (
  <BrokerSplitInspector
    isOpen={Boolean(deal)}
    panelKey={deal?._id || 'deal-360'}
    onClose={onClose}
    ariaLabel="Deal 360 Inspector"
    surface="slate"
    size="wide"
  >
    {deal && (
      <BrokerDeal360Inspector
        deal={deal}
        onClose={onClose}
        onUpdated={onUpdated}
        showToast={showToast}
      />
    )}
  </BrokerSplitInspector>
);
