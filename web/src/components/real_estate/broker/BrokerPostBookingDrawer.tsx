'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Plus } from 'lucide-react';
import { apiClient } from '@/lib/api';
import type {
  DealHomeLoan,
  RealEstateDeal,
  RealEstatePaymentDemand,
  RealEstateSubBroker
} from '@/types/realEstate';
import { ReSelect } from '../shared/ReSelect';
import {
  ReModal,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import {
  BrokerCrossfade,
  BrokerSegmentedControl,
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN,
  CP_SUBTLE_PANEL,
} from './BrokerTahoePrimitives';
import { ToolbarCompactProvider } from '@/components/shared/ToolbarCompactContext';
import { formatMoney } from '../shared/realEstateUtils';

type PostBookingTab = 'loan' | 'registration' | 'demands' | 'subbroker';

interface BrokerPostBookingDrawerProps {
  deal: RealEstateDeal | null;
  onClose: () => void;
  onUpdated: (updated: RealEstateDeal) => void;
}

export const BrokerPostBookingDrawer: React.FC<BrokerPostBookingDrawerProps> = ({
  deal,
  onClose,
  onUpdated
}) => {
  const { toast, showToast, clearToast } = useReToast();
  const [activeTab, setActiveTab] = useState<PostBookingTab>('loan');
  const [saving, setSaving] = useState(false);

  const [subBrokers, setSubBrokers] = useState<RealEstateSubBroker[]>([]);
  const [demands, setDemands] = useState<RealEstatePaymentDemand[]>([]);

  // Form states
  const [loanRequired, setLoanRequired] = useState(true);
  const [bankName, setBankName] = useState('');
  const [dsaName, setDsaName] = useState('');
  const [dsaPhone, setDsaPhone] = useState('');
  const [loanStage, setLoanStage] = useState<NonNullable<DealHomeLoan['stage']>>('Not Started');
  const [sanctionedAmount, setSanctionedAmount] = useState('');
  const [applicationRef, setApplicationRef] = useState('');

  const [allotmentNumber, setAllotmentNumber] = useState('');
  const [bbaStatus, setBbaStatus] = useState<NonNullable<RealEstateDeal['bbaStatus']>>('Draft');
  const [allotmentIssuedAt, setAllotmentIssuedAt] = useState('');
  const [bbaExecutedAt, setBbaExecutedAt] = useState('');
  const [stampDutyPaid, setStampDutyPaid] = useState(false);
  const [stampDutyAmount, setStampDutyAmount] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [possessionStatus, setPossessionStatus] =
    useState<NonNullable<RealEstateDeal['possessionStatus']>>('Pre-Handover');

  const [subBrokerId, setSubBrokerId] = useState('');
  const [subBrokerSplitPct, setSubBrokerSplitPct] = useState('50');

  // Inline new demand
  const [newMilestoneName, setNewMilestoneName] = useState('');
  const [newBaseAmount, setNewBaseAmount] = useState('');

  const loadAuxData = useCallback(async (dealId: string) => {
    try {
      const [sbRes, dmRes] = await Promise.all([
        apiClient<{ success: boolean; subBrokers: RealEstateSubBroker[] }>('/api/real-estate/cp/sub-brokers').catch(
          () => ({ success: false, subBrokers: [] as RealEstateSubBroker[] })
        ),
        apiClient<{ success: boolean; demands: RealEstatePaymentDemand[] }>(
          `/api/real-estate/cp/demands?dealId=${encodeURIComponent(dealId)}`
        ).catch(() => ({ success: false, demands: [] as RealEstatePaymentDemand[] }))
      ]);
      setSubBrokers(sbRes.subBrokers || []);
      setDemands(dmRes.demands || []);
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    if (!deal) return;
    const t = setTimeout(() => {
      setLoanRequired(Boolean(deal.homeLoan?.required ?? true));
      setBankName(deal.homeLoan?.bankName || '');
      setDsaName(deal.homeLoan?.dsaName || '');
      setDsaPhone(deal.homeLoan?.dsaPhone || '');
      setLoanStage(deal.homeLoan?.stage || 'Not Started');
      setSanctionedAmount(deal.homeLoan?.sanctionedAmount ? String(deal.homeLoan.sanctionedAmount) : '');
      setApplicationRef(deal.homeLoan?.applicationRef || '');

      setAllotmentNumber(deal.allotmentNumber || '');
      setBbaStatus(deal.bbaStatus || 'Draft');
      setAllotmentIssuedAt(
        deal.registrationMilestone?.allotmentIssuedAt
          ? deal.registrationMilestone.allotmentIssuedAt.slice(0, 10)
          : ''
      );
      setBbaExecutedAt(
        deal.registrationMilestone?.bbaExecutedAt ? deal.registrationMilestone.bbaExecutedAt.slice(0, 10) : ''
      );
      setStampDutyPaid(Boolean(deal.registrationMilestone?.stampDutyPaid));
      setStampDutyAmount(
        deal.registrationMilestone?.stampDutyAmount ? String(deal.registrationMilestone.stampDutyAmount) : ''
      );
      setRegistrationNumber(deal.registrationMilestone?.registrationNumber || '');
      setPossessionStatus(deal.possessionStatus || 'Pre-Handover');

      setSubBrokerId(deal.subBrokerId || '');
      setSubBrokerSplitPct(deal.subBrokerSplitPct !== undefined ? String(deal.subBrokerSplitPct) : '50');
      void loadAuxData(deal._id);
    }, 0);
    return () => clearTimeout(t);
  }, [deal, loadAuxData]);

  if (!deal) return null;

  const handleSavePostBooking = async () => {
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; deal: RealEstateDeal }>(
        `/api/real-estate/cp/deals/${deal._id}/post-booking`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            allotmentNumber,
            bbaStatus,
            possessionStatus,
            subBrokerId: subBrokerId || '',
            subBrokerSplitPct: Number(subBrokerSplitPct || 50),
            homeLoan: {
              required: loanRequired,
              bankName,
              dsaName,
              dsaPhone,
              stage: loanStage,
              sanctionedAmount: sanctionedAmount ? Number(sanctionedAmount) : 0,
              applicationRef
            },
            registrationMilestone: {
              allotmentIssuedAt: allotmentIssuedAt || null,
              bbaExecutedAt: bbaExecutedAt || null,
              stampDutyPaid,
              stampDutyAmount: stampDutyAmount ? Number(stampDutyAmount) : 0,
              registrationNumber
            }
          })
        }
      );
      showToast('Post-booking details saved.');
      onUpdated(res.deal);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save post-booking changes.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleIssueInlineDemand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMilestoneName.trim() || Number(newBaseAmount) <= 0) {
      showToast('Enter milestone label and base amount.', 'error');
      return;
    }
    try {
      setSaving(true);
      await apiClient('/api/real-estate/cp/demands', {
        method: 'POST',
        body: JSON.stringify({
          dealId: deal._id,
          dealNumber: deal.dealNumber,
          mandateId: deal.mandateId,
          projectId: deal.projectId || 'CP-PRJ',
          projectName: deal.projectName || deal.propertyOrUnitTitle,
          unitNumber: deal.unitNumber || 'Unit',
          buyerName: deal.clientName,
          buyerPhone: deal.clientPhone,
          milestoneName: newMilestoneName.trim(),
          baseAmount: Number(newBaseAmount),
          gstRatePct: 5
        })
      });
      setNewMilestoneName('');
      setNewBaseAmount('');
      showToast('Milestone demand note issued.');
      await loadAuxData(deal._id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to issue demand.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkDemandPaid = async (demandId: string, remaining: number) => {
    try {
      setSaving(true);
      await apiClient(`/api/real-estate/cp/demands/${demandId}/record-payment`, {
        method: 'PUT',
        body: JSON.stringify({ amount: remaining, paymentMode: 'RTGS' })
      });
      showToast('Payment recorded on demand note.');
      await loadAuxData(deal._id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not record payment.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const grossComm = deal.grossCommission || Math.round(deal.dealValue * ((deal.commissionPercentage || 2) / 100));
  const previewSplitPct = Number(subBrokerSplitPct || 50);
  const previewGrossShare = Math.round(grossComm * (previewSplitPct / 100));
  const previewTds = Math.round(previewGrossShare * 0.05);

  return (
    <ReModal
      open={Boolean(deal)}
      onClose={onClose}
      title={`${deal.dealNumber} · Post-Booking Workspace`}
      subtitle={`${deal.clientName} · ${deal.propertyOrUnitTitle}`}
      maxWidthClass="max-w-2xl"
      footer={
        <>
          <button type="button" onClick={onClose} className={CP_SECONDARY_BTN}>
            Close
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSavePostBooking()}
            className={CP_PRIMARY_BTN}
          >
            {saving ? 'Saving...' : 'Save Post-Booking Updates'}
          </button>
        </>
      }
    >
      <ReToastBanner toast={toast} onClose={clearToast} />

      <ToolbarCompactProvider value={{ isCompact: false }}>
        <BrokerSegmentedControl<PostBookingTab>
          layoutId="broker-post-booking-tabs"
          ariaLabel="Post-booking workspace sections"
          equalWidth={false}
          value={activeTab}
          onChange={setActiveTab}
          className="mb-4"
          options={[
            { value: 'loan', label: 'Home Loan & DSA' },
            { value: 'registration', label: 'BBA & Registration' },
            { value: 'demands', label: 'Milestone Demands' },
            { value: 'subbroker', label: 'Sub-Broker Split' }
          ]}
        />
      </ToolbarCompactProvider>

      <BrokerCrossfade viewKey={activeTab}>
        {activeTab === 'loan' && (
          <div className="space-y-3 text-xs">
            <label className="flex items-center gap-2 font-medium text-slate-700 dark:text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={loanRequired}
                onChange={(e) => setLoanRequired(e.target.checked)}
                className="rounded border-slate-300"
              />
              Buyer requires Home Loan financing
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Loan Pipeline Stage</label>
                <ReSelect
                  value={loanStage}
                  onChange={(val) => setLoanStage(val as NonNullable<DealHomeLoan['stage']>)}
                  options={[
                    { value: 'Not Started', label: 'Not Started' },
                    { value: 'Docs Collected', label: 'Docs Collected' },
                    { value: 'Bank Logged In', label: 'Bank Logged In' },
                    { value: 'Sanctioned', label: 'Sanctioned' },
                    { value: 'Legal & Tech Done', label: 'Legal & Tech Done' },
                    { value: 'Disbursed', label: 'Disbursed' }
                  ]}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Bank / Housing Finance Co</label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="HDFC / SBI / ICICI"
                  className={CP_INPUT}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>DSA Partner Name</label>
                <input
                  type="text"
                  value={dsaName}
                  onChange={(e) => setDsaName(e.target.value)}
                  placeholder="Finance coordinator"
                  className={CP_INPUT}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>DSA Phone</label>
                <input
                  type="text"
                  value={dsaPhone}
                  onChange={(e) => setDsaPhone(e.target.value)}
                  placeholder="+91..."
                  className={CP_INPUT}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Sanctioned Amount (INR)</label>
                <input
                  type="number"
                  value={sanctionedAmount}
                  onChange={(e) => setSanctionedAmount(e.target.value)}
                  className={CP_INPUT}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Application Reference No</label>
                <input
                  type="text"
                  value={applicationRef}
                  onChange={(e) => setApplicationRef(e.target.value)}
                  className={CP_INPUT}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'registration' && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Allotment Number</label>
                <input
                  type="text"
                  value={allotmentNumber}
                  onChange={(e) => setAllotmentNumber(e.target.value)}
                  placeholder="ALT-2026-..."
                  className={CP_INPUT}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>BBA Execution Status</label>
                <ReSelect
                  value={bbaStatus}
                  onChange={(val) => setBbaStatus(val as NonNullable<RealEstateDeal['bbaStatus']>)}
                  options={[
                    { value: 'Draft', label: 'Draft' },
                    { value: 'Sent for Signature', label: 'Sent for Signature' },
                    { value: 'Executed', label: 'Executed' }
                  ]}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Allotment Date (YYYY-MM-DD)</label>
                <input
                  type="text"
                  value={allotmentIssuedAt}
                  onChange={(e) => setAllotmentIssuedAt(e.target.value)}
                  placeholder="2026-11-15"
                  className={CP_INPUT}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>BBA Signed Date (YYYY-MM-DD)</label>
                <input
                  type="text"
                  value={bbaExecutedAt}
                  onChange={(e) => setBbaExecutedAt(e.target.value)}
                  placeholder="2026-11-20"
                  className={CP_INPUT}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Stamp Duty Amount (INR)</label>
                <input
                  type="number"
                  value={stampDutyAmount}
                  onChange={(e) => setStampDutyAmount(e.target.value)}
                  className={CP_INPUT}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Sub-Registrar Index II / Reg No</label>
                <input
                  type="text"
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value)}
                  className={CP_INPUT}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-1">
              <label className="flex items-center gap-2 font-medium text-slate-700 dark:text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={stampDutyPaid}
                  onChange={(e) => setStampDutyPaid(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Stamp Duty & Registration Fee Paid
              </label>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Possession Stage</label>
                <ReSelect
                  value={possessionStatus}
                  onChange={(val) =>
                    setPossessionStatus(val as NonNullable<RealEstateDeal['possessionStatus']>)
                  }
                  options={[
                    { value: 'Pre-Handover', label: 'Pre-Handover' },
                    { value: 'Snagging Scheduled', label: 'Snagging Scheduled' },
                    { value: 'Snagging Cleared', label: 'Snagging Cleared' },
                    { value: 'Keys Handed Over', label: 'Keys Handed Over' },
                    { value: 'Converted to Managed Asset', label: 'Converted to Managed Asset' }
                  ]}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'demands' && (
          <div className="space-y-3 text-xs">
            <form onSubmit={handleIssueInlineDemand} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={newMilestoneName}
                onChange={(e) => setNewMilestoneName(e.target.value)}
                placeholder="Milestone name (e.g. Plinth)"
                className={CP_INPUT}
              />
              <input
                type="number"
                value={newBaseAmount}
                onChange={(e) => setNewBaseAmount(e.target.value)}
                placeholder="Base amount (INR)"
                className={CP_INPUT}
              />
              <button type="submit" disabled={saving} className={CP_SECONDARY_BTN}>
                <Plus className="w-3.5 h-3.5" />
                <span>Issue Demand</span>
              </button>
            </form>

            {demands.length === 0 ? (
              <div className="p-4 rounded-xl border border-slate-200/70 dark:border-white/[0.08] text-slate-600 dark:text-zinc-400 text-center">
                No payment demands linked to this deal yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {demands.map((d) => {
                  const rem = Math.max(0, (d.totalDue || 0) - (d.paidAmount || 0));
                  return (
                    <div
                      key={d._id}
                      className="p-3 rounded-xl border border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-zinc-100">
                          {d.milestoneName} · {d.demandNumber}
                        </div>
                        <div className="text-[11.5px] text-slate-600 dark:text-zinc-400 tabular-nums">
                          Due: {formatMoney(d.totalDue, d.currency)} · Paid: {formatMoney(d.paidAmount, d.currency)} ·{' '}
                          {d.status}
                        </div>
                      </div>
                      {rem > 0 ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleMarkDemandPaid(d._id, rem)}
                          className={CP_SECONDARY_BTN}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Collect Full</span>
                        </button>
                      ) : (
                        <span className="text-[11.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Cleared
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'subbroker' && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Attributed Sub-Broker</label>
                <ReSelect
                  value={subBrokerId}
                  onChange={(val) => {
                    setSubBrokerId(val);
                    const found = subBrokers.find((sb) => sb._id === val);
                    if (found) setSubBrokerSplitPct(String(found.defaultSplitPct));
                  }}
                  options={[
                    { value: '', label: 'Direct House Closing (No Sub-Broker)' },
                    ...subBrokers.map((sb) => ({
                      value: sb._id,
                      label: `${sb.agencyName} (${sb.defaultSplitPct}%)`
                    }))
                  ]}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Sub-Broker Split Share (%)</label>
                <input
                  type="number"
                  value={subBrokerSplitPct}
                  onChange={(e) => setSubBrokerSplitPct(e.target.value)}
                  className={CP_INPUT}
                />
              </div>
            </div>

            {subBrokerId && (
              <div className={`${CP_SUBTLE_PANEL} p-3.5 grid grid-cols-3 gap-3 tabular-nums`}>
                <div>
                  <span className="text-[11.5px] text-slate-600 dark:text-zinc-400 block">Gross Sub-Share</span>
                  <span className="font-semibold text-slate-900 dark:text-zinc-100">
                    {formatMoney(previewGrossShare, 'INR')}
                  </span>
                </div>
                <div>
                  <span className="text-[11.5px] text-slate-600 dark:text-zinc-400 block">TDS 194H (5%)</span>
                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                    {formatMoney(previewTds, 'INR')}
                  </span>
                </div>
                <div>
                  <span className="text-[11.5px] text-slate-600 dark:text-zinc-400 block">Net Sub-Payable</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatMoney(Math.max(0, previewGrossShare - previewTds), 'INR')}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </BrokerCrossfade>
    </ReModal>
  );
};
