'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  Calculator,
  CheckCircle2,
  Download,
  IndianRupee,
  ListChecks,
  PanelLeftClose,
  Percent,
  Plus,
  ReceiptIndianRupee,
  RefreshCw,
  Trash2,
  Users,
  Wallet,
  X
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  DeveloperStaffMember,
  RealEstateCommission
} from '@/types/realEstate';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import {
  paginateSalonItems,
  useSalonDynamicPageSize
} from '@/components/salon/shared/SalonToolbarPrimitives';
import {
  ReConfirmDialog,
  ReEmptyState,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import { exportSafeCsv, extractErrorMessage, formatCompactMoney, formatMoney } from '../shared/realEstateUtils';
import { BrokerPagedPanelHeader } from './BrokerExplorerPagedPanels';
import {
  BrokerAdaptiveFilterDrawer,
  BrokerFilterDisclosureSection,
  BrokerFiltersToggleButton,
  BrokerListPagination,
  BrokerToolbarBar,
  BrokerToolbarOverflowMenu,
  BrokerToolbarPrimaryButton,
  BrokerToolbarSearch,
  useBrokerFilterController
} from './BrokerFilterPrimitives';
import {
  BrokerModuleActionHeader,
  useBrokerWidgetsVisibility
} from './BrokerOperationsInspectors';
import {
  BrokerSubBrokerDetailInspector,
  BrokerSubBrokerFormInspector,
  BrokerSubBrokersView,
  type EnrichedSubBroker
} from './BrokerSubBrokersView';
import {
  BrokerCrossfade,
  BrokerIconButton,
  BrokerKpiCard,
  BrokerKpiStrip,
  BrokerSegmentedControl,
  BrokerSplitInspector,
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN
} from './BrokerTahoePrimitives';

type FinanceTab = 'ledger' | 'calculator' | 'sub_brokers';

type LedgerEntry = RealEstateCommission & {
  commissionPercentage?: number;
  expectedAmount?: number;
  receivedAmount?: number;
  ledgerStatus?: 'Expected' | 'Invoiced' | 'Received';
  invoiceRef?: string;
  payoutRefNote?: string;
  agencyShareAmount?: number;
  advisorShareAmount?: number;
  subBrokerShareAmount?: number;
  gstEstimate?: number;
  tdsEstimate?: number;
};

type FinanceInspectorMode =
  | { kind: 'ledger_detail'; entry: LedgerEntry }
  | { kind: 'ledger_form' }
  | { kind: 'sub_broker_detail'; subBroker: EnrichedSubBroker }
  | { kind: 'sub_broker_form' }
  | null;

const LEDGER_BADGE: Record<string, string> = {
  Received: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  Invoiced: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
  Expected: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25'
};

// ── Ledger Entry Detail Inspector ─────────────────────────────────────────────

const BrokerLedgerDetailInspector: React.FC<{
  entry: LedgerEntry;
  onClose: () => void;
  onUpdated: (entry: LedgerEntry) => void;
  onDelete: (entry: LedgerEntry, anchorEl: HTMLElement | null) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ entry, onClose, onUpdated, onDelete, showToast }) => {
  const expected = entry.expectedAmount ?? entry.grossCommission;
  const [ledgerStatus, setLedgerStatus] = useState<'Expected' | 'Invoiced' | 'Received'>(
    entry.ledgerStatus || 'Expected'
  );
  const [receivedAmount, setReceivedAmount] = useState(
    String(entry.receivedAmount ?? (entry.ledgerStatus === 'Received' ? expected : 0))
  );
  const [invoiceRef, setInvoiceRef] = useState(entry.invoiceRef || '');
  const [payoutRefNote, setPayoutRefNote] = useState(entry.payoutRefNote || '');
  const [agencyShareAmount, setAgencyShareAmount] = useState(
    String(entry.agencyShareAmount ?? entry.brokerageRetention ?? Math.round(expected * 0.7))
  );
  const [advisorShareAmount, setAdvisorShareAmount] = useState(
    String(entry.advisorShareAmount ?? entry.agentPayout ?? Math.round(expected * 0.3))
  );
  const [subBrokerShareAmount, setSubBrokerShareAmount] = useState(
    String(entry.subBrokerShareAmount ?? 0)
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const exp = entry.expectedAmount ?? entry.grossCommission;
    setLedgerStatus(entry.ledgerStatus || 'Expected');
    setReceivedAmount(
      String(entry.receivedAmount ?? (entry.ledgerStatus === 'Received' ? exp : 0))
    );
    setInvoiceRef(entry.invoiceRef || '');
    setPayoutRefNote(entry.payoutRefNote || '');
    setAgencyShareAmount(
      String(entry.agencyShareAmount ?? entry.brokerageRetention ?? Math.round(exp * 0.7))
    );
    setAdvisorShareAmount(
      String(entry.advisorShareAmount ?? entry.agentPayout ?? Math.round(exp * 0.3))
    );
    setSubBrokerShareAmount(String(entry.subBrokerShareAmount ?? 0));
  }, [entry]);

  const handleSave = async (overrideStatus?: 'Expected' | 'Invoiced' | 'Received') => {
    const nextStatus = overrideStatus || ledgerStatus;
    const nextReceived =
      nextStatus === 'Received' && Number(receivedAmount || 0) === 0
        ? expected
        : Number(receivedAmount || 0);
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; entry: LedgerEntry }>(
        `/api/real-estate/broker/operations/finance/ledger/${entry._id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            ledgerStatus: nextStatus,
            receivedAmount: nextReceived,
            invoiceRef: invoiceRef.trim(),
            payoutRefNote: payoutRefNote.trim(),
            agencyShareAmount: Number(agencyShareAmount || 0),
            advisorShareAmount: Number(advisorShareAmount || 0),
            subBrokerShareAmount: Number(subBrokerShareAmount || 0)
          })
        }
      );
      if (res?.entry) {
        onUpdated(res.entry);
        showToast(`Updated brokerage entry ${entry.dealNumber} (${nextStatus}).`);
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to update brokerage ledger entry.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2 shrink-0 border-b border-slate-200/70 dark:border-white/10">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
            {entry.dealNumber} · {entry.commissionPercentage ?? 2}% Brokerage
          </div>
          <h3 className="text-[15px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug mt-0.5">
            {entry.propertyTitle || entry.clientName}
          </h3>
          <p className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums mt-0.5">
            Buyer: {entry.clientName} · Advisor: {entry.agentName}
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

      <div className="flex-1 min-h-0 px-4 py-3 overflow-y-auto overscroll-contain space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10">
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Expected Brokerage</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {formatMoney(expected, 'INR')}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
              On Deal {formatCompactMoney(entry.dealValue, 'INR')}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10">
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Tax Estimates (INR)</div>
            <div className="text-[11.5px] font-semibold text-slate-800 dark:text-zinc-200 tabular-nums mt-0.5">
              +18% GST: {formatCompactMoney(Math.round(expected * 0.18), 'INR')}
            </div>
            <div className="text-[11px] text-rose-600 dark:text-rose-400 tabular-nums">
              5% TDS (194H): {formatCompactMoney(Math.round(expected * 0.05), 'INR')}
            </div>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5">
          <div className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
            <ReceiptIndianRupee className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
            <span>Collection &amp; Invoice Status</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Ledger Status</label>
              <SalonSelect
                value={ledgerStatus}
                onValueChange={(val) =>
                  setLedgerStatus(val as 'Expected' | 'Invoiced' | 'Received')
                }
                className={CP_INPUT}
              >
                <option value="Expected">Expected</option>
                <option value="Invoiced">Invoiced</option>
                <option value="Received">Received</option>
              </SalonSelect>
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Amount Received (₹)</label>
              <input
                type="number"
                min={0}
                value={receivedAmount}
                onChange={(e) => setReceivedAmount(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          </div>

          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>GST Tax Invoice Ref</label>
            <input
              type="text"
              value={invoiceRef}
              onChange={(e) => setInvoiceRef(e.target.value)}
              placeholder="INV-CP-2026-104"
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>

          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Payment / Payout Reference Note</label>
            <input
              type="text"
              value={payoutRefNote}
              onChange={(e) => setPayoutRefNote(e.target.value)}
              placeholder="NEFT-HDFC20261192 · Settled after 5% TDS"
              className={CP_INPUT}
            />
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5">
          <div className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Brokerage Split Allocation (₹)</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Agency Net</label>
              <input
                type="number"
                min={0}
                value={agencyShareAmount}
                onChange={(e) => setAgencyShareAmount(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Advisor Share</label>
              <input
                type="number"
                min={0}
                value={advisorShareAmount}
                onChange={(e) => setAdvisorShareAmount(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Sub-Broker</label>
              <input
                type="number"
                min={0}
                value={subBrokerShareAmount}
                onChange={(e) => setSubBrokerShareAmount(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={(e) => onDelete(entry, e.currentTarget)}
          className="h-8 px-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1 hover:bg-rose-500/15 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete</span>
        </button>

        <div className="flex items-center gap-2">
          {ledgerStatus !== 'Received' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave('Received')}
              className={CP_SECONDARY_BTN}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Mark Received</span>
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className={CP_PRIMARY_BTN}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving' : 'Save Entry'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

// ── New Brokerage Entry Inspector (SalonPagedForm) ────────────────────────────

const BrokerLedgerFormInspector: React.FC<{
  staffList: DeveloperStaffMember[];
  subBrokers: EnrichedSubBroker[];
  onClose: () => void;
  onSaved: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ staffList, subBrokers, onClose, onSaved, showToast }) => {
  const [clientName, setClientName] = useState('');
  const [propertyTitle, setPropertyTitle] = useState('');
  const [dealValue, setDealValue] = useState('20000000');
  const [commissionPct, setCommissionPct] = useState('2');
  const [advisorSharePct, setAdvisorSharePct] = useState('30');
  const [subBrokerSharePct, setSubBrokerSharePct] = useState('0');
  const [subBrokerName, setSubBrokerName] = useState('');
  const [agentName, setAgentName] = useState(staffList[0]?.name || 'Rohan Deshmukh');
  const [ledgerStatus, setLedgerStatus] = useState<'Expected' | 'Invoiced' | 'Received'>('Expected');
  const [invoiceRef, setInvoiceRef] = useState('');
  const [saving, setSaving] = useState(false);

  const expectedFee = useMemo(() => {
    const val = Number(dealValue || 0);
    const pct = Number(commissionPct || 0);
    return Number.isFinite(val) && Number.isFinite(pct) ? Math.round(val * (pct / 100)) : 0;
  }, [dealValue, commissionPct]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!clientName.trim() || !propertyTitle.trim()) {
      showToast('Client name and property title are required.', 'error');
      return;
    }
    try {
      setSaving(true);
      await apiClient('/api/real-estate/broker/operations/finance/ledger', {
        method: 'POST',
        body: JSON.stringify({
          clientName: clientName.trim(),
          propertyTitle: propertyTitle.trim(),
          dealValue: Number(dealValue || 15000000),
          commissionPercentage: Number(commissionPct || 2),
          advisorSharePct: Number(advisorSharePct || 30),
          subBrokerSharePct: Number(subBrokerSharePct || 0),
          subBrokerName: subBrokerName.trim() || undefined,
          agentName: agentName.trim() || 'Rohan Deshmukh',
          ledgerStatus,
          invoiceRef: invoiceRef.trim() || undefined
        })
      });
      showToast(`Added brokerage ledger entry for ${clientName.trim()}.`);
      await onSaved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to create brokerage ledger entry.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'comm-deal',
      content: (
        <div className="space-y-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Buyer / Client Name *</label>
            <input
              type="text"
              required
              data-field-label="Buyer Name"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Aarav Mehta"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Property / Project Title *</label>
            <input
              type="text"
              required
              data-field-label="Property Title"
              value={propertyTitle}
              onChange={(e) => setPropertyTitle(e.target.value)}
              placeholder="Oberoi Enigma · Unit 1802"
              className={CP_INPUT}
            />
          </div>
        </div>
      )
    },
    {
      id: 'comm-splits',
      content: (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Agreement Value (₹)</label>
              <input
                type="number"
                min={100000}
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
                min={0.1}
                max={25}
                value={commissionPct}
                onChange={(e) => setCommissionPct(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Advisor %</label>
              <input
                type="number"
                min={0}
                max={100}
                value={advisorSharePct}
                onChange={(e) => setAdvisorSharePct(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Sub-Broker %</label>
              <input
                type="number"
                min={0}
                max={100}
                value={subBrokerSharePct}
                onChange={(e) => setSubBrokerSharePct(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Status</label>
              <SalonSelect
                value={ledgerStatus}
                onValueChange={(val) => setLedgerStatus(val as typeof ledgerStatus)}
                className={CP_INPUT}
              >
                <option value="Expected">Expected</option>
                <option value="Invoiced">Invoiced</option>
                <option value="Received">Received</option>
              </SalonSelect>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Advisor</label>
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
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Co-Broker (Optional)</label>
              {subBrokers.length > 0 ? (
                <SalonSelect
                  value={subBrokerName}
                  onValueChange={setSubBrokerName}
                  className={CP_INPUT}
                >
                  <option value="">Direct (No Co-Broker)</option>
                  {subBrokers.map((sb) => (
                    <option key={sb._id} value={sb.agencyName}>
                      {sb.agencyName}
                    </option>
                  ))}
                </SalonSelect>
              ) : (
                <input
                  type="text"
                  value={subBrokerName}
                  onChange={(e) => setSubBrokerName(e.target.value)}
                  placeholder="Optional partner name"
                  className={CP_INPUT}
                />
              )}
            </div>
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Invoice Ref (Optional)</label>
            <input
              type="text"
              value={invoiceRef}
              onChange={(e) => setInvoiceRef(e.target.value)}
              placeholder="INV-CP-2026-109"
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>
        </div>
      )
    }
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <BrokerPagedPanelHeader
        title="Add Brokerage Entry"
        subtitle={`Expected Brokerage ${formatMoney(expectedFee, 'INR')}`}
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey="create-ledger-entry"
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Save Entry"
        submittingLabel="Saving"
        isSubmitting={saving}
        submitButtonClassName="bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

// ── Main Lightweight Finance & Brokerage Workspace (Phase B4) ─────────────────

interface BrokerCommissionsViewProps {
  showKpiWidgets?: boolean;
}

export const BrokerCommissionsView: React.FC<BrokerCommissionsViewProps> = ({
  showKpiWidgets: controlledWidgets
}) => {
  const { toast, showToast, clearToast } = useReToast();
  const { visible: showKpiWidgets, toggle: toggleWidgets } =
    useBrokerWidgetsVisibility(controlledWidgets);

  const [activeTab, setActiveTab] = useState<FinanceTab>('ledger');
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [subBrokers, setSubBrokers] = useState<EnrichedSubBroker[]>([]);
  const [staffList, setStaffList] = useState<DeveloperStaffMember[]>([]);
  const [kpis, setKpis] = useState({
    totalExpected: 0,
    totalInvoiced: 0,
    totalReceived: 0,
    pendingSubBrokerPayouts: 0
  });
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [advisorFilter, setAdvisorFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'recent' | 'amount_desc' | 'unpaid_first'>('recent');
  const [page, setPage] = useState(1);

  const [openSections, setOpenSections] = useState({
    status: true,
    advisor: false,
    sort: true
  });

  const [inspector, setInspector] = useState<FinanceInspectorMode>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'ledger' | 'sub_broker';
    id: string;
    label: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Split Calculator interactive state
  const [calcDealId, setCalcDealId] = useState<string>('');
  const [calcDealValue, setCalcDealValue] = useState<string>('22500000');
  const [calcCommissionPct, setCalcCommissionPct] = useState<string>('2');
  const [calcAdvisorPct, setCalcAdvisorPct] = useState<string>('30');
  const [calcSubBrokerPct, setCalcSubBrokerPct] = useState<string>('20');
  const [calcIncludeGst, setCalcIncludeGst] = useState<boolean>(true);
  const [calcDeductTds, setCalcDeductTds] = useState<boolean>(true);
  const [applyingSplit, setApplyingSplit] = useState(false);

  const isInspectorOpen = inspector !== null;
  const filterController = useBrokerFilterController(
    'tharo_broker_finance_filters_open',
    true,
    isInspectorOpen,
    'broker-os-workspace'
  );

  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: 'table',
    isFilterRailDocked: filterController.isInlineDocked && activeTab !== 'calculator',
    isRightInspectorOpen: isInspectorOpen,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 68,
    gridCardHeight: 205,
    maxGridCols: 3
  });

  const fetchFinance = useCallback(
    async (showSpinner = true) => {
      try {
        if (showSpinner) setLoading(true);
        const [ledgerRes, sbRes, staffRes] = await Promise.all([
          apiClient<{
            success: boolean;
            entries: LedgerEntry[];
            kpis: typeof kpis;
          }>('/api/real-estate/broker/operations/finance/ledger'),
          apiClient<{ success: boolean; subBrokers: EnrichedSubBroker[] }>(
            '/api/real-estate/broker/operations/finance/sub-brokers'
          ),
          apiClient<{ staff?: DeveloperStaffMember[] }>(
            '/api/real-estate/leads/staff?vertical=broker_os'
          ).catch(() => ({ staff: [] as DeveloperStaffMember[] }))
        ]);

        if (ledgerRes?.entries) {
          setEntries(ledgerRes.entries);
          if (!calcDealId && ledgerRes.entries.length > 0) {
            const first = ledgerRes.entries[0];
            setCalcDealId(first._id);
            setCalcDealValue(String(first.dealValue || 22500000));
            setCalcCommissionPct(String(first.commissionPercentage ?? 2));
          }
        }
        if (ledgerRes?.kpis) setKpis(ledgerRes.kpis);
        if (sbRes?.subBrokers) setSubBrokers(sbRes.subBrokers);
        if (staffRes?.staff) setStaffList(staffRes.staff);
      } catch (err) {
        showToast(extractErrorMessage(err, 'Unable to load brokerage finance ledger.'), 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast, calcDealId]
  );

  useEffect(() => {
    void Promise.resolve().then(() => fetchFinance(true));
  }, [fetchFinance]);

  useEffect(() => {
    const handleSync = () => {
      void fetchFinance(false);
    };
    window.addEventListener('tharo:broker_data_updated', handleSync);
    window.addEventListener('tharo:metadata_updated', handleSync);
    window.addEventListener('salon-data-updated', handleSync);
    return () => {
      window.removeEventListener('tharo:broker_data_updated', handleSync);
      window.removeEventListener('tharo:metadata_updated', handleSync);
      window.removeEventListener('salon-data-updated', handleSync);
    };
  }, [fetchFinance]);

  const advisorOptions = useMemo(() => {
    const set = new Set<string>();
    staffList.forEach((s) => set.add(s.name));
    entries.forEach((e) => {
      if (e.agentName) set.add(e.agentName);
    });
    return Array.from(set).sort();
  }, [staffList, entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = entries.filter((e) => {
      if (statusFilter !== 'all' && (e.ledgerStatus || 'Expected') !== statusFilter) {
        return false;
      }
      if (advisorFilter !== 'all' && e.agentName !== advisorFilter) return false;
      if (q) {
        const hay = `${e.dealNumber} ${e.clientName} ${e.propertyTitle || ''} ${e.agentName} ${e.invoiceRef || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortOrder === 'amount_desc') {
        return (b.expectedAmount ?? b.grossCommission) - (a.expectedAmount ?? a.grossCommission);
      }
      if (sortOrder === 'unpaid_first') {
        const rank = (s?: string) => (s === 'Expected' ? 0 : s === 'Invoiced' ? 1 : 2);
        return rank(a.ledgerStatus) - rank(b.ledgerStatus);
      }
      return 0;
    });

    return list;
  }, [entries, statusFilter, advisorFilter, searchQuery, sortOrder]);

  const filteredSubBrokers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return subBrokers;
    return subBrokers.filter((s) =>
      `${s.agencyName} ${s.contactPerson} ${s.subBrokerCode} ${s.reraNumber || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [subBrokers, searchQuery]);

  const paginatedEntries = useMemo(
    () => paginateSalonItems(filteredEntries, page, dynamicPageSize).pagedItems,
    [filteredEntries, page, dynamicPageSize]
  );
  const paginatedSubBrokers = useMemo(
    () => paginateSalonItems(filteredSubBrokers, page, dynamicPageSize).pagedItems,
    [filteredSubBrokers, page, dynamicPageSize]
  );

  // Calculator math
  const splitBreakdown = useMemo(() => {
    const dv = Math.max(0, Number(calcDealValue || 0));
    const commPct = Math.max(0, Number(calcCommissionPct || 0));
    const advisorPct = Math.min(100, Math.max(0, Number(calcAdvisorPct || 0)));
    const subBrokerPct = Math.min(
      Math.max(0, 100 - advisorPct),
      Math.max(0, Number(calcSubBrokerPct || 0))
    );
    const agencyPct = Math.max(0, 100 - advisorPct - subBrokerPct);

    const grossCommission = Math.round(dv * (commPct / 100));
    const gst18 = calcIncludeGst ? Math.round(grossCommission * 0.18) : 0;
    const tds5 = calcDeductTds ? Math.round(grossCommission * 0.05) : 0;
    const netInvoiceReceivable = grossCommission + gst18 - tds5;

    const agencyAmount = Math.round(grossCommission * (agencyPct / 100));
    const advisorAmount = Math.round(grossCommission * (advisorPct / 100));
    const subBrokerAmount = Math.round(grossCommission * (subBrokerPct / 100));

    return {
      grossCommission,
      gst18,
      tds5,
      netInvoiceReceivable,
      agencyPct,
      advisorPct,
      subBrokerPct,
      agencyAmount,
      advisorAmount,
      subBrokerAmount
    };
  }, [
    calcDealValue,
    calcCommissionPct,
    calcAdvisorPct,
    calcSubBrokerPct,
    calcIncludeGst,
    calcDeductTds
  ]);

  const handleApplyCalculatorSplit = async () => {
    if (!calcDealId) {
      showToast('Select a deal entry from the ledger to apply this split.', 'error');
      return;
    }
    try {
      setApplyingSplit(true);
      await apiClient(`/api/real-estate/broker/operations/finance/ledger/${calcDealId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          dealValue: Number(calcDealValue || 0),
          commissionPercentage: Number(calcCommissionPct || 2),
          expectedAmount: splitBreakdown.grossCommission,
          agencyShareAmount: splitBreakdown.agencyAmount,
          advisorShareAmount: splitBreakdown.advisorAmount,
          subBrokerShareAmount: splitBreakdown.subBrokerAmount
        })
      });
      showToast('Applied calculated brokerage split to the selected deal.');
      void fetchFinance(false);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to apply split to ledger.'), 'error');
    } finally {
      setApplyingSplit(false);
    }
  };

  const handleExportCaCsv = () => {
    const headers = [
      'Deal Number',
      'Client',
      'Property',
      'Advisor',
      'Deal Value (INR)',
      'Brokerage (%)',
      'Expected Brokerage (INR)',
      'GST 18% (INR)',
      'TDS 5% 194H (INR)',
      'Received (INR)',
      'Status',
      'Invoice Ref',
      'Agency Share (INR)',
      'Advisor Share (INR)',
      'Sub-Broker Share (INR)',
      'Payout Reference'
    ];
    const rows = filteredEntries.map((e) => {
      const exp = e.expectedAmount ?? e.grossCommission;
      return [
        e.dealNumber,
        e.clientName,
        e.propertyTitle || '',
        e.agentName,
        e.dealValue,
        e.commissionPercentage ?? 2,
        exp,
        Math.round(exp * 0.18),
        Math.round(exp * 0.05),
        e.receivedAmount ?? 0,
        e.ledgerStatus || 'Expected',
        e.invoiceRef || '',
        e.agencyShareAmount ?? e.brokerageRetention ?? 0,
        e.advisorShareAmount ?? e.agentPayout ?? 0,
        e.subBrokerShareAmount ?? 0,
        e.payoutRefNote || ''
      ];
    });
    exportSafeCsv('cp-brokerage-ca-ledger.csv', headers, rows);
    showToast(`Exported ${rows.length} CA-ready brokerage rows to CSV.`);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const endpoint =
        deleteTarget.kind === 'ledger'
          ? `/api/real-estate/broker/operations/finance/ledger/${deleteTarget.id}`
          : `/api/real-estate/broker/operations/finance/sub-brokers/${deleteTarget.id}`;
      await apiClient(endpoint, { method: 'DELETE' });
      showToast(`Deleted ${deleteTarget.label}.`);
      setDeleteTarget(null);
      setInspector(null);
      void fetchFinance(false);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to delete finance record.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) + (advisorFilter !== 'all' ? 1 : 0);

  const resetFilters = () => {
    setStatusFilter('all');
    setAdvisorFilter('all');
    setSearchQuery('');
    setPage(1);
  };

  const inspectorPanelKey =
    inspector?.kind === 'ledger_detail'
      ? `ledger-${inspector.entry._id}`
      : inspector?.kind === 'ledger_form'
      ? 'ledger-form'
      : inspector?.kind === 'sub_broker_detail'
      ? `sb-${inspector.subBroker._id}`
      : inspector?.kind === 'sub_broker_form'
      ? 'sb-form'
      : 'closed';

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <BrokerModuleActionHeader
          title="Finance & Brokerage"
          showKpiWidgets={showKpiWidgets}
          onToggleKpiWidgets={toggleWidgets}
        />

        <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden lg:overflow-hidden lg:flex lg:flex-col px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4 space-y-3 lg:space-y-0 scrollbar-none @container">
          <ReToastBanner toast={toast} onClose={clearToast} />

          <BrokerKpiStrip visible={showKpiWidgets} columns={4}>
            <BrokerKpiCard
              label="Expected Brokerage"
              value={formatCompactMoney(kpis.totalExpected, 'INR')}
              subtext={`${entries.length} deal commission records`}
              icon={<IndianRupee className="w-4 h-4 text-teal-700 dark:text-teal-300" />}
              onClick={() => {
                setStatusFilter('all');
                setActiveTab('ledger');
                setPage(1);
              }}
              isActive={activeTab === 'ledger' && statusFilter === 'all'}
            />
            <BrokerKpiCard
              label="Invoiced"
              value={formatCompactMoney(kpis.totalInvoiced, 'INR')}
              subtext="GST invoices raised to builders"
              valueClassName="text-sky-600 dark:text-sky-400"
              icon={<ReceiptIndianRupee className="w-4 h-4 text-sky-600 dark:text-sky-400" />}
              onClick={() => {
                setStatusFilter('Invoiced');
                setActiveTab('ledger');
                setPage(1);
              }}
              isActive={statusFilter === 'Invoiced'}
            />
            <BrokerKpiCard
              label="Received"
              value={formatCompactMoney(kpis.totalReceived, 'INR')}
              subtext="Cleared in bank account"
              valueClassName="text-emerald-600 dark:text-emerald-400"
              icon={<CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
              onClick={() => {
                setStatusFilter('Received');
                setActiveTab('ledger');
                setPage(1);
              }}
              isActive={statusFilter === 'Received'}
            />
            <BrokerKpiCard
              label="Pending Sub-Broker Payouts"
              value={formatCompactMoney(kpis.pendingSubBrokerPayouts, 'INR')}
              subtext={`${subBrokers.length} registered co-brokers`}
              valueClassName="text-amber-600 dark:text-amber-400"
              icon={<Users className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
              onClick={() => {
                setActiveTab('sub_brokers');
                setPage(1);
              }}
              isActive={activeTab === 'sub_brokers'}
            />
          </BrokerKpiStrip>

          <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0">
            {activeTab === 'ledger' && (
              <BrokerAdaptiveFilterDrawer
                mode={filterController.mode}
                isDockedOpen={filterController.isDockedOpen}
                isOverlayOpen={filterController.isOverlayOpen}
                onCloseOverlay={filterController.closeOverlay}
                ariaLabel="Finance Ledger Filters"
              >
                <div className="flex flex-col h-full min-h-0 overflow-hidden">
                  <div className="p-3 pb-2 shrink-0 flex items-center justify-between gap-2">
                    <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white">
                      Filters
                    </h3>
                    <div className="flex items-center gap-1 shrink-0">
                      {(activeFilterCount > 0 || searchQuery.trim() !== '') && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                      {filterController.mode !== 'overlay' && (
                        <button
                          type="button"
                          onClick={filterController.toggleFilters}
                          aria-label="Collapse filters"
                          data-tahoe-tooltip="Collapse Filters"
                          className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <PanelLeftClose className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pb-3 space-y-2.5 scrollbar-none">
                    <BrokerFilterDisclosureSection
                      title="Ledger Status"
                      isOpen={openSections.status}
                      onToggle={() => setOpenSections((p) => ({ ...p, status: !p.status }))}
                      summary={statusFilter !== 'all' ? statusFilter : undefined}
                    >
                      {['all', 'Expected', 'Invoiced', 'Received'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => {
                            setStatusFilter(st);
                            setPage(1);
                          }}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl text-left text-[12px] transition cursor-pointer ${
                            statusFilter === st
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                              : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          {st === 'all' ? 'All Entries' : st}
                        </button>
                      ))}
                    </BrokerFilterDisclosureSection>

                    <BrokerFilterDisclosureSection
                      title="Advisor"
                      isOpen={openSections.advisor}
                      onToggle={() => setOpenSections((p) => ({ ...p, advisor: !p.advisor }))}
                      summary={advisorFilter !== 'all' ? advisorFilter : undefined}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setAdvisorFilter('all');
                          setPage(1);
                        }}
                        className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl text-left text-[12px] transition cursor-pointer ${
                          advisorFilter === 'all'
                            ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                            : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        All Advisors
                      </button>
                      {advisorOptions.map((name) => (
                        <button
                          key={name}
                          type="button"
                          onClick={() => {
                            setAdvisorFilter(name);
                            setPage(1);
                          }}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl text-left text-[12px] whitespace-normal break-words transition cursor-pointer ${
                            advisorFilter === name
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                              : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          {name}
                        </button>
                      ))}
                    </BrokerFilterDisclosureSection>

                    <BrokerFilterDisclosureSection
                      title="Sort"
                      isOpen={openSections.sort}
                      onToggle={() => setOpenSections((p) => ({ ...p, sort: !p.sort }))}
                      summary={
                        sortOrder === 'amount_desc'
                          ? 'Highest Amount'
                          : sortOrder === 'unpaid_first'
                          ? 'Unpaid First'
                          : 'Newest'
                      }
                    >
                      {(
                        [
                          { value: 'recent', label: 'Newest First' },
                          { value: 'amount_desc', label: 'Highest Expected' },
                          { value: 'unpaid_first', label: 'Expected / Invoiced First' }
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setSortOrder(opt.value)}
                          className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl text-left text-[12px] transition cursor-pointer ${
                            sortOrder === opt.value
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                              : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </BrokerFilterDisclosureSection>
                  </div>
                </div>
              </BrokerAdaptiveFilterDrawer>
            )}

            <div className="flex-1 min-w-0 w-full @container space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3">
              <BrokerToolbarBar nowrap compactThreshold={860} className="shrink-0">
                <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                  {activeTab === 'ledger' && !filterController.isInlineDocked && (
                    <BrokerFiltersToggleButton
                      isOpen={filterController.isFilterVisible}
                      activeCount={activeFilterCount}
                      onClick={filterController.toggleFilters}
                    />
                  )}
                  <BrokerSegmentedControl<FinanceTab>
                    layoutId="broker-finance-subpage"
                    ariaLabel="Finance sections"
                    equalWidth={false}
                    value={activeTab}
                    onChange={(next) => {
                      setActiveTab(next);
                      setPage(1);
                    }}
                    options={[
                      { value: 'ledger', label: 'Brokerage Ledger' },
                      {
                        value: 'calculator',
                        label: 'Split Calculator',
                        icon: <Calculator className="w-3.5 h-3.5" />
                      },
                      { value: 'sub_brokers', label: 'Sub-Broker Payouts' }
                    ]}
                  />
                  {activeTab !== 'calculator' && (
                    <BrokerToolbarSearch
                      value={searchQuery}
                      onChange={(val) => {
                        setSearchQuery(val);
                        setPage(1);
                      }}
                      placeholder={
                        activeTab === 'sub_brokers'
                          ? 'Search agency, RERA or contact'
                          : 'Search deal #, buyer or invoice ref'
                      }
                      compact={filterController.isSearchCompact}
                    />
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0 ml-auto">
                  {activeTab !== 'calculator' && (
                    <BrokerListPagination
                      page={page}
                      totalItems={
                        activeTab === 'sub_brokers'
                          ? filteredSubBrokers.length
                          : filteredEntries.length
                      }
                      pageSize={dynamicPageSize}
                      onPageChange={setPage}
                    />
                  )}

                  <BrokerToolbarOverflowMenu
                    items={[
                      {
                        id: 'refresh-finance',
                        label: 'Refresh Ledger',
                        icon: <RefreshCw className="w-3.5 h-3.5" />,
                        onClick: () => void fetchFinance(true)
                      },
                      {
                        id: 'export-ca-csv',
                        label: 'Export CA CSV',
                        icon: <Download className="w-3.5 h-3.5" />,
                        onClick: handleExportCaCsv
                      }
                    ]}
                  />

                  <BrokerToolbarPrimaryButton
                    icon={<Plus className="w-3.5 h-3.5" />}
                    label={activeTab === 'sub_brokers' ? 'Add Sub-Broker' : 'Add Entry'}
                    mobileLabel="Add"
                    onClick={() =>
                      setInspector(
                        activeTab === 'sub_brokers'
                          ? { kind: 'sub_broker_form' }
                          : { kind: 'ledger_form' }
                      )
                    }
                  />
                </div>
              </BrokerToolbarBar>

              <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#14151a]/90 backdrop-blur-xl shadow-2xs overflow-hidden">
                <BrokerCrossfade viewKey={activeTab} className="flex-1 min-h-0 flex flex-col">
                  {loading ? (
                    <div className="p-4 space-y-2.5">
                      {[1, 2, 3, 4].map((n) => (
                        <div
                          key={n}
                          className="h-14 rounded-xl bg-slate-100/70 dark:bg-white/[0.04] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : activeTab === 'sub_brokers' ? (
                    <BrokerSubBrokersView
                      embedded
                      subBrokers={paginatedSubBrokers}
                      loading={loading}
                      selectedSubBrokerId={
                        inspector?.kind === 'sub_broker_detail'
                          ? inspector.subBroker._id
                          : null
                      }
                      onInspectSubBroker={(sb) =>
                        setInspector({ kind: 'sub_broker_detail', subBroker: sb })
                      }
                      onCreateSubBroker={() => setInspector({ kind: 'sub_broker_form' })}
                    />
                  ) : activeTab === 'calculator' ? (
                    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5">
                      <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-4">
                        {/* Left Inputs */}
                        <div className="md:col-span-7 p-4 rounded-2xl bg-slate-50/85 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <Percent className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                              <span>Interactive Split &amp; Indian Tax Calculator</span>
                            </h3>
                          </div>

                          <div className={CP_FIELD_CELL}>
                            <label className={CP_LABEL}>Select Deal from Ledger</label>
                            <SalonSelect
                              value={calcDealId}
                              onValueChange={(id) => {
                                setCalcDealId(id);
                                const hit = entries.find((e) => e._id === id);
                                if (hit) {
                                  setCalcDealValue(String(hit.dealValue || 20000000));
                                  setCalcCommissionPct(String(hit.commissionPercentage ?? 2));
                                }
                              }}
                              className={CP_INPUT}
                            >
                              <option value="">Manual Calculation (No Deal Linked)</option>
                              {entries.map((e) => (
                                <option key={e._id} value={e._id}>
                                  {e.dealNumber} · {e.clientName} ({formatCompactMoney(e.dealValue, 'INR')})
                                </option>
                              ))}
                            </SalonSelect>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div className={CP_FIELD_CELL}>
                              <label className={CP_LABEL}>Deal Agreement Value (₹)</label>
                              <input
                                type="number"
                                min={100000}
                                value={calcDealValue}
                                onChange={(e) => setCalcDealValue(e.target.value)}
                                className={`${CP_INPUT} tabular-nums`}
                              />
                            </div>
                            <div className={CP_FIELD_CELL}>
                              <label className={CP_LABEL}>Brokerage Rate (%)</label>
                              <input
                                type="number"
                                step="0.25"
                                min={0.1}
                                max={25}
                                value={calcCommissionPct}
                                onChange={(e) => setCalcCommissionPct(e.target.value)}
                                className={`${CP_INPUT} tabular-nums`}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2.5">
                            <div className={CP_FIELD_CELL}>
                              <label className={CP_LABEL}>Agency Retention %</label>
                              <div className="h-9 px-3 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.06] flex items-center text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                                {splitBreakdown.agencyPct}%
                              </div>
                            </div>
                            <div className={CP_FIELD_CELL}>
                              <label className={CP_LABEL}>Advisor Split %</label>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={calcAdvisorPct}
                                onChange={(e) => setCalcAdvisorPct(e.target.value)}
                                className={`${CP_INPUT} tabular-nums`}
                              />
                            </div>
                            <div className={CP_FIELD_CELL}>
                              <label className={CP_LABEL}>Sub-Broker Split %</label>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={calcSubBrokerPct}
                                onChange={(e) => setCalcSubBrokerPct(e.target.value)}
                                className={`${CP_INPUT} tabular-nums`}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <button
                              type="button"
                              onClick={() => setCalcIncludeGst((v) => !v)}
                              className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer ${
                                calcIncludeGst
                                  ? 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                                  : 'border-slate-200/80 dark:border-white/12 bg-white dark:bg-white/[0.04] text-slate-600 dark:text-zinc-300'
                              }`}
                            >
                              <span>Include +18% GST Invoice</span>
                              <span>{calcIncludeGst ? 'On' : 'Off'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setCalcDeductTds((v) => !v)}
                              className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer ${
                                calcDeductTds
                                  ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                  : 'border-slate-200/80 dark:border-white/12 bg-white dark:bg-white/[0.04] text-slate-600 dark:text-zinc-300'
                              }`}
                            >
                              <span>Deduct 5% TDS (Sec 194H)</span>
                              <span>{calcDeductTds ? 'On' : 'Off'}</span>
                            </button>
                          </div>
                        </div>

                        {/* Right Live Breakdown */}
                        <div className="md:col-span-5 p-4 rounded-2xl bg-slate-900 dark:bg-[#0f1116] text-white space-y-3 flex flex-col justify-between">
                          <div className="space-y-2.5">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                              Net Invoice &amp; Payout Summary (INR)
                            </div>
                            <div className="text-2xl font-bold tabular-nums">
                              {formatMoney(splitBreakdown.grossCommission, 'INR')}
                            </div>
                            <div className="text-xs text-zinc-400">
                              Gross Brokerage before GST &amp; TDS
                            </div>

                            <div className="pt-2 border-t border-white/10 space-y-1.5 text-xs tabular-nums">
                              <div className="flex justify-between">
                                <span className="text-zinc-400">+ 18% GST Billed</span>
                                <span className="text-sky-300">
                                  {formatMoney(splitBreakdown.gst18, 'INR')}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-zinc-400">- 5% TDS (Sec 194H)</span>
                                <span className="text-rose-300">
                                  {formatMoney(splitBreakdown.tds5, 'INR')}
                                </span>
                              </div>
                              <div className="flex justify-between font-semibold text-emerald-300 pt-1 border-t border-white/10">
                                <span>Net Bank Receivable</span>
                                <span>{formatMoney(splitBreakdown.netInvoiceReceivable, 'INR')}</span>
                              </div>
                            </div>

                            <div className="pt-2 border-t border-white/10 space-y-1.5 text-xs tabular-nums">
                              <div className="flex justify-between">
                                <span className="text-zinc-400">
                                  Agency Retention ({splitBreakdown.agencyPct}%)
                                </span>
                                <span>{formatMoney(splitBreakdown.agencyAmount, 'INR')}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-zinc-400">
                                  Advisor Share ({splitBreakdown.advisorPct}%)
                                </span>
                                <span>{formatMoney(splitBreakdown.advisorAmount, 'INR')}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-zinc-400">
                                  Sub-Broker Payout ({splitBreakdown.subBrokerPct}%)
                                </span>
                                <span>{formatMoney(splitBreakdown.subBrokerAmount, 'INR')}</span>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!calcDealId || applyingSplit}
                            onClick={() => void handleApplyCalculatorSplit()}
                            className="w-full h-9 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {applyingSplit ? 'Applying' : 'Apply Split to Deal Commission'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : filteredEntries.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center p-6">
                      <ReEmptyState
                        icon={<IndianRupee className="w-5 h-5" />}
                        title="No brokerage entries found"
                        description="Record expected developer brokerage or convert a Site Visit to auto-create your deal ledger entry."
                        action={
                          <button
                            type="button"
                            onClick={() => setInspector({ kind: 'ledger_form' })}
                            className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            + Add Brokerage Entry
                          </button>
                        }
                      />
                    </div>
                  ) : (
                    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
                      <table
                        data-tahoe-grid-table="true"
                        className="w-full text-xs border-collapse"
                      >
                        <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#191b22]/95 backdrop-blur-md text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                          <tr>
                            <th className="py-2.5 px-3 text-center">Deal &amp; Client</th>
                            <th className="hidden @[560px]:table-cell py-2.5 px-3 text-center">
                              Deal Value &amp; Rate
                            </th>
                            <th className="hidden @[680px]:table-cell py-2.5 px-3 text-center">
                              Expected vs Received (₹)
                            </th>
                            <th className="hidden @[860px]:table-cell py-2.5 px-3 text-center">
                              Splits &amp; Invoice Ref
                            </th>
                            <th className="hidden @[480px]:table-cell py-2.5 px-3 text-center">
                              Status
                            </th>
                            <th className="py-2.5 px-3 text-center">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {paginatedEntries.map((entry) => {
                            const expected = entry.expectedAmount ?? entry.grossCommission;
                            const received = entry.receivedAmount ?? 0;
                            const st = entry.ledgerStatus || 'Expected';
                            const isSelected =
                              inspector?.kind === 'ledger_detail' &&
                              inspector.entry._id === entry._id;

                            return (
                              <tr
                                key={entry._id}
                                onClick={() =>
                                  setInspector({ kind: 'ledger_detail', entry })
                                }
                                className={`cursor-pointer transition ${
                                  isSelected
                                    ? 'bg-teal-500/[0.08] dark:bg-teal-500/[0.12]'
                                    : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.04]'
                                }`}
                              >
                                <td className="py-2.5 px-3 text-left align-middle">
                                  <div className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                    {entry.propertyTitle || entry.clientName}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                                    {entry.dealNumber} · {entry.clientName} · {entry.agentName}
                                  </div>
                                  <div className="@[680px]:hidden mt-1 space-y-0.5 text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                                    <div>
                                      Expected: {formatMoney(expected, 'INR')} · Received:{' '}
                                      {formatMoney(received, 'INR')}
                                    </div>
                                  </div>
                                </td>

                                <td className="hidden @[560px]:table-cell py-2.5 px-3 text-center align-middle tabular-nums">
                                  <div className="font-medium text-slate-900 dark:text-zinc-100">
                                    {formatCompactMoney(entry.dealValue, 'INR')}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                    Rate: {entry.commissionPercentage ?? 2}%
                                  </div>
                                </td>

                                <td className="hidden @[680px]:table-cell py-2.5 px-3 text-center align-middle tabular-nums">
                                  <div className="font-semibold text-slate-900 dark:text-white">
                                    {formatMoney(expected, 'INR')}
                                  </div>
                                  <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                                    Recd: {formatMoney(received, 'INR')}
                                  </div>
                                </td>

                                <td className="hidden @[860px]:table-cell py-2.5 px-3 text-center align-middle tabular-nums">
                                  <div className="text-[11px] text-slate-700 dark:text-zinc-300">
                                    Ag {formatCompactMoney(entry.agencyShareAmount ?? 0, 'INR')} · Adv{' '}
                                    {formatCompactMoney(entry.advisorShareAmount ?? 0, 'INR')}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                    {entry.invoiceRef || 'Invoice pending'}
                                  </div>
                                </td>

                                <td className="hidden @[480px]:table-cell py-2.5 px-3 text-center align-middle">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                                      LEDGER_BADGE[st] || LEDGER_BADGE.Expected
                                    }`}
                                  >
                                    {st}
                                  </span>
                                </td>

                                <td
                                  className="py-2.5 px-3 text-center align-middle"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                                    <BrokerIconButton
                                      label="Inspect & Actions"
                                      onClick={() =>
                                        setInspector({ kind: 'ledger_detail', entry })
                                      }
                                    >
                                      <ListChecks className="w-3.5 h-3.5" />
                                    </BrokerIconButton>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </BrokerCrossfade>
              </div>
            </div>

            <BrokerSplitInspector
              isOpen={isInspectorOpen}
              panelKey={inspectorPanelKey}
              onClose={() => setInspector(null)}
              ariaLabel="Finance Inspector"
              surface="slate"
              size="standard"
            >
              {inspector?.kind === 'ledger_detail' && (
                <BrokerLedgerDetailInspector
                  entry={inspector.entry}
                  onClose={() => setInspector(null)}
                  onUpdated={(updated) => {
                    setEntries((prev) =>
                      prev.map((item) => (item._id === updated._id ? updated : item))
                    );
                    setInspector({ kind: 'ledger_detail', entry: updated });
                    void fetchFinance(false);
                  }}
                  onDelete={(entry, anchorEl) =>
                    setDeleteTarget({
                      kind: 'ledger',
                      id: entry._id,
                      label: `brokerage entry ${entry.dealNumber}`,
                      anchorEl
                    })
                  }
                  showToast={showToast}
                />
              )}

              {inspector?.kind === 'ledger_form' && (
                <BrokerLedgerFormInspector
                  staffList={staffList}
                  subBrokers={subBrokers}
                  onClose={() => setInspector(null)}
                  onSaved={() => fetchFinance(false)}
                  showToast={showToast}
                />
              )}

              {inspector?.kind === 'sub_broker_detail' && (
                <BrokerSubBrokerDetailInspector
                  subBroker={inspector.subBroker}
                  onClose={() => setInspector(null)}
                  onUpdated={() => {
                    setInspector(null);
                    void fetchFinance(false);
                  }}
                  onDelete={(sb, anchorEl) =>
                    setDeleteTarget({
                      kind: 'sub_broker',
                      id: sb._id,
                      label: sb.agencyName,
                      anchorEl
                    })
                  }
                  showToast={showToast}
                />
              )}

              {inspector?.kind === 'sub_broker_form' && (
                <BrokerSubBrokerFormInspector
                  onClose={() => setInspector(null)}
                  onSaved={() => fetchFinance(false)}
                  showToast={showToast}
                />
              )}
            </BrokerSplitInspector>
          </div>
        </div>

        <ReConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete Finance Record?"
          description={
            deleteTarget
              ? `Permanently delete ${deleteTarget.label} from Finance?`
              : ''
          }
          confirmLabel="Delete"
          destructive
          loading={deleting}
          anchorEl={deleteTarget?.anchorEl || null}
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </MotionConfig>
  );
};
