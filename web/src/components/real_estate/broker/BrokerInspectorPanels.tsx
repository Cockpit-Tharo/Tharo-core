'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import {
  Sparkles,
  Copy,
  Check,
  Send,
  ShieldCheck,
  FileText,
  DollarSign,
  Download,
  Building2
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateDeal, RealEstateProperty } from '@/types/realEstate';
import styles from './BrokerOS.module.css';
import {
  useBrokerInspector,
  BrokerInspectorShell,
  INSPECTOR_SPRING
} from './BrokerInspectorContext';

interface ParsedGroupResult {
  intent?: string;
  bhk?: string;
  locality?: string;
  budgetDisplay?: string;
  contactPhone?: string;
  furnishing?: string;
  confidenceScore?: number;
}

type InspectorProperty = Partial<RealEstateProperty> & {
  builtUpAreaSqFt?: number;
};

type InspectorDeal = Partial<RealEstateDeal>;

interface SplitLockRecord {
  agreementHash?: string;
  status?: string;
  partnerBrokerName?: string;
  splitRatio?: string;
}

export function formatINR(val: number): string {
  if (!val || isNaN(val)) return '₹0';
  if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
  if (val >= 100000) return `₹${(val / 100000).toFixed(2)} L`;
  if (val >= 1000) return `₹${(val / 1000).toFixed(1)}k`;
  return `₹${val.toLocaleString('en-IN')}`;
}

// ── 1. WHATSAPP GROUP PARSER PANEL ──────────────────────────────────────────

interface WhatsAppGroupParserPanelProps {
  onSuccess?: (parsedData: ParsedGroupResult) => void;
  onClose: () => void;
}

export const WhatsAppGroupParserPanel: React.FC<WhatsAppGroupParserPanelProps> = ({
  onSuccess,
  onClose
}) => {
  const [rawText, setRawText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [result, setResult] = useState<ParsedGroupResult | null>(null);
  const [copied, setCopied] = useState(false);

  const handleParse = async () => {
    if (!rawText.trim()) return;
    try {
      setParsing(true);
      const res = await apiClient<{ parsed?: ParsedGroupResult }>('/api/real-estate/broker/parse-group-text', {
        method: 'POST',
        body: JSON.stringify({ rawText })
      });
      if (res?.parsed) {
        setResult(res.parsed);
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to parse message');
    } finally {
      setParsing(false);
    }
  };

  const handleCopy = () => {
    if (!result) return;
    const text = `Parsed ${result.intent}: ${result.bhk} in ${result.locality} (${result.budgetDisplay}) - Contact: ${result.contactPhone || 'N/A'}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAddToCRM = () => {
    if (result) onSuccess?.(result);
    onClose();
  };

  return (
    <BrokerInspectorShell
      title="WhatsApp Group Parser"
      subtitle="Extract structured leads & stock from unformatted chat notes"
      icon={
        <div className={`${styles.squircleSolid} bg-amber-500 text-white shadow-sm shadow-amber-500/20`}>
          <Sparkles className="w-4 h-4" />
        </div>
      }
      onClose={onClose}
    >
      <div className="space-y-3.5">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
            Forwarded WhatsApp Message
          </label>
          <textarea
            rows={5}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Paste raw WhatsApp text from broker group..."
            className="w-full p-3 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-xl focus:outline-none focus:ring-1 focus:ring-amber-500 text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 resize-none transition-all"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setRawText(
                'Direct Inventory: 2BHK Lodha Parkside Worli, 880 sqft carpet, higher floor sea view, 4.25 Cr all inclusive negotiable, key in hand with me. CP welcome 50:50 split. 9819098765'
              );
            }}
            className="text-[11.5px] text-amber-600 dark:text-amber-400 hover:underline font-medium"
          >
            Load Sample
          </button>
          <button
            type="button"
            onClick={handleParse}
            disabled={parsing || !rawText.trim()}
            className={`px-3.5 py-1.5 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium text-xs rounded-lg hover:opacity-90 transition-opacity disabled:opacity-40 ${styles.stationaryHover}`}
          >
            {parsing ? 'Extracting...' : 'Parse Message'}
          </button>
        </div>

        {result && (
          <div className="p-3.5 rounded-xl bg-black/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                Extracted Intelligence
              </span>
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                {result.confidenceScore}% Confidence
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-[11px] text-slate-400 dark:text-zinc-500 block">Intent</span>
                <span className="font-medium text-slate-900 dark:text-zinc-100">{result.intent}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 dark:text-zinc-500 block">BHK / Type</span>
                <span className="font-medium text-slate-900 dark:text-zinc-100">{result.bhk}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 dark:text-zinc-500 block">Budget</span>
                <span className="font-medium text-slate-900 dark:text-zinc-100">{result.budgetDisplay}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 dark:text-zinc-500 block">Locality</span>
                <span className="font-medium text-slate-900 dark:text-zinc-100">{result.locality}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 dark:text-zinc-500 block">Furnishing</span>
                <span className="font-medium text-slate-900 dark:text-zinc-100">{result.furnishing}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 dark:text-zinc-500 block">Contact</span>
                <span className="font-medium text-slate-900 dark:text-zinc-100">{result.contactPhone || 'N/A'}</span>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-200/60 dark:border-white/10">
              <button
                type="button"
                onClick={handleCopy}
                className={`px-2.5 py-1.5 border border-slate-200 dark:border-white/15 text-slate-700 dark:text-zinc-200 text-xs font-medium rounded-lg hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-1.5 transition-colors ${styles.stationaryHover}`}
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                Copy
              </button>
              <button
                type="button"
                onClick={handleAddToCRM}
                className={`px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors ${styles.stationaryHover}`}
              >
                <Send className="w-3.5 h-3.5" />
                Add to CRM
              </button>
            </div>
          </div>
        )}
      </div>
    </BrokerInspectorShell>
  );
};

// ── 2. AUTO-BRANDED BROCHURE PANEL ──────────────────────────────────────────

interface AutoBrandedBrochurePanelProps {
  property?: InspectorProperty;
  onClose: () => void;
}

export const AutoBrandedBrochurePanel: React.FC<AutoBrandedBrochurePanelProps> = ({
  property,
  onClose
}) => {
  const [brokerFirm, setBrokerFirm] = useState('Apex Realty Advisory LLC');
  const [brokerPhone, setBrokerPhone] = useState('+91 98200 12345');
  const [brokerRera, setBrokerRera] = useState('MH-RERA-A51800012345');
  const [copied, setCopied] = useState(false);

  const propTitle = property?.title || 'Skyline Elysium Luxury 3BHK';
  const propCity = property?.city || 'Mumbai';
  const propPrice = property?.price ? formatINR(property.price) : '₹4.85 Cr';
  const legalVerifiedCount = Array.isArray(property?.legalDocuments)
    ? property.legalDocuments.filter((d: { status: string }) => d.status === 'Verified').length
    : 0;
  const legalTotalCount = Array.isArray(property?.legalDocuments) ? property.legalDocuments.length : 0;
  const complianceSummaryLine = [
    property?.isOcReceived ? 'OC Verified (0% GST Ready)' : '',
    property?.circleRatePerSqFt
      ? `Circle Rate Benchmark: ₹${Number(property.circleRatePerSqFt).toLocaleString('en-IN')}/sq.ft`
      : '',
    legalTotalCount > 0 ? `Legal Vault Clearance: ${legalVerifiedCount}/${legalTotalCount} Verified` : ''
  ]
    .filter(Boolean)
    .join(' | ');
  const publicCardUrl = property?.propertyCode
    ? typeof window !== 'undefined'
      ? `${window.location.origin}/p/property/${property.propertyCode}`
      : `/p/property/${property.propertyCode}`
    : '';
  const vastuLine = property?.vastu?.complianceScore
    ? `Vastu Shastra Rating: ${property.vastu.complianceScore}/100 (${property.vastu.grade || 'Certified Orientation'})\n` +
      (complianceSummaryLine ? `${complianceSummaryLine}\n` : '')
    : complianceSummaryLine
    ? `${complianceSummaryLine}\n`
    : '';

  const shareableText = `*Exclusive Property Presentation*\n\n` +
    `*${propTitle}*\n` +
    `Location: ${propCity}\n` +
    `Price: ${propPrice} (All-Inclusive)\n` +
    `Configuration: ${property?.bedrooms || 3} BHK | ${property?.builtUpAreaSqFt || 1450} sq.ft\n` +
    vastuLine +
    (publicCardUrl ? `Interactive Property Data Card: ${publicCardUrl}\n\n` : '\n') +
    `*Presented by:*\n` +
    `${brokerFirm}\n` +
    `RERA Registered Broker: ${brokerRera}\n` +
    `Direct Consultation: ${brokerPhone}\n\n` +
    `_Builder direct contact numbers have been masked. For private site visit and verified inventory sheet, reply to this message._`;

  const handleCopy = () => {
    navigator.clipboard.writeText(shareableText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleWhatsApp = () => {
    const encoded = encodeURIComponent(shareableText);
    window.open(`https://wa.me/?text=${encoded}`, '_blank');
  };

  return (
    <BrokerInspectorShell
      title="Auto-Branded Collateral"
      subtitle="Builder contact stripped, stamped with your agency credentials"
      icon={
        <div className={`${styles.squircleSolid} bg-indigo-600 text-white shadow-sm shadow-indigo-600/20`}>
          <Building2 className="w-4 h-4" />
        </div>
      }
      onClose={onClose}
    >
      <div className="space-y-4">
        {/* Contact Stripping Notice */}
        <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-[11.5px] text-amber-900 dark:text-amber-200 leading-relaxed">
            <span className="font-semibold block">Builder Contact Stripping Active</span>
            Direct developer sales phone numbers and emails are masked to prevent client bypass.
          </div>
        </div>

        <div className="space-y-2.5">
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-zinc-400 block mb-1">
              Agency Name
            </label>
            <input
              type="text"
              value={brokerFirm}
              onChange={(e) => setBrokerFirm(e.target.value)}
              className="w-full p-2.5 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-lg text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-zinc-400 block mb-1">
              Consultant Phone
            </label>
            <input
              type="text"
              value={brokerPhone}
              onChange={(e) => setBrokerPhone(e.target.value)}
              className="w-full p-2.5 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-lg text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-zinc-400 block mb-1">
              RERA Registration ID
            </label>
            <input
              type="text"
              value={brokerRera}
              onChange={(e) => setBrokerRera(e.target.value)}
              className="w-full p-2.5 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-lg text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Live Stamped Preview */}
        <div className="p-3.5 rounded-xl bg-black/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 space-y-2.5">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 dark:border-white/10">
            <span className="font-semibold text-xs text-slate-900 dark:text-zinc-100">
              {propTitle}
            </span>
            <span className="text-indigo-600 dark:text-indigo-400 font-bold text-xs">
              {propPrice}
            </span>
          </div>
          <p className="text-[11.5px] text-slate-600 dark:text-zinc-300 leading-relaxed">
            Configuration: {property?.bedrooms || 3} BHK | Carpet: {property?.builtUpAreaSqFt || 1450} sqft | {propCity}
          </p>
          {(property?.vastu?.complianceScore || property?.propertyCode) && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
              {property?.vastu?.complianceScore && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold border border-amber-500/25">
                  Vastu Certified: {property.vastu.complianceScore}/100
                </span>
              )}
              {property?.propertyCode && (
                <a
                  href={`/p/property/${encodeURIComponent(property.propertyCode)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-indigo-600 dark:text-indigo-400 font-semibold underline"
                >
                  Open /p/property/{property.propertyCode}
                </a>
              )}
            </div>
          )}
          <div className="pt-2 border-t border-dashed border-slate-200/60 dark:border-white/10 flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
            <div>
              <span className="font-medium text-slate-900 dark:text-zinc-100 block">{brokerFirm}</span>
              <span>RERA: {brokerRera}</span>
            </div>
            <span className="text-slate-900 dark:text-zinc-100 font-medium">{brokerPhone}</span>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={handleCopy}
            className={`px-3 py-1.5 border border-slate-200 dark:border-white/15 text-slate-700 dark:text-zinc-200 text-xs font-medium rounded-lg hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-1.5 transition-colors ${styles.stationaryHover}`}
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            Copy Copy
          </button>
          <button
            type="button"
            onClick={handleWhatsApp}
            className={`px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors ${styles.stationaryHover}`}
          >
            <Send className="w-3.5 h-3.5" />
            Share WhatsApp
          </button>
        </div>
      </div>
    </BrokerInspectorShell>
  );
};

// ── 3. DIGITAL SPLIT LOCK PANEL ─────────────────────────────────────────────

interface DigitalSplitLockPanelProps {
  deal?: InspectorDeal;
  onLocked?: (lockRecord: SplitLockRecord) => void;
  onClose: () => void;
}

export const DigitalSplitLockPanel: React.FC<DigitalSplitLockPanelProps> = ({
  deal,
  onLocked,
  onClose
}) => {
  const [partnerBrokerName, setPartnerBrokerName] = useState('Kapadia Realtors');
  const [partnerReraId, setPartnerReraId] = useState('MH-RERA-A51900098765');
  const [splitRatio, setSplitRatio] = useState('50:50');
  const [locking, setLocking] = useState(false);
  const [lockRecord, setLockRecord] = useState<SplitLockRecord | null>(null);

  const handleLock = async () => {
    if (!partnerBrokerName || !partnerReraId) return;
    try {
      setLocking(true);
      const res = await apiClient<{ lockRecord?: SplitLockRecord }>('/api/real-estate/broker/lock-split', {
        method: 'POST',
        body: JSON.stringify({
          dealId: deal?._id,
          dealNumber: deal?.dealNumber || 'DL-2026-001',
          clientName: deal?.clientName || 'Aditi Sharma',
          propertyTitle: deal?.propertyOrUnitTitle || 'Skyline Elysium A-1002',
          partnerBrokerName,
          partnerReraId,
          splitRatio
        })
      });
      if (res?.lockRecord) {
        setLockRecord(res.lockRecord);
        onLocked?.(res.lockRecord);
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to lock digital split');
    } finally {
      setLocking(false);
    }
  };

  return (
    <BrokerInspectorShell
      title="Digital Co-Broking Split Lock"
      subtitle="Cryptographic timestamped split confirmation before client visit"
      icon={
        <div className={`${styles.squircleSolid} bg-sky-600 text-white shadow-sm shadow-sky-600/20`}>
          <ShieldCheck className="w-4 h-4" />
        </div>
      }
      onClose={onClose}
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
          Generates an immutable digital agreement before introducing clients to eliminate commission disputes.
        </p>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-zinc-400 block mb-1">
              Partner Broker Firm Name
            </label>
            <input
              type="text"
              value={partnerBrokerName}
              onChange={(e) => setPartnerBrokerName(e.target.value)}
              placeholder="e.g. Kapadia Realtors"
              className="w-full p-2.5 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-lg text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-zinc-400 block mb-1">
              Partner RERA Registration ID
            </label>
            <input
              type="text"
              value={partnerReraId}
              onChange={(e) => setPartnerReraId(e.target.value)}
              placeholder="e.g. MH-RERA-A51900098765"
              className="w-full p-2.5 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-lg text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-zinc-400 block mb-1.5">
              Commission Split Ratio
            </label>
            <div className="grid grid-cols-3 gap-2">
              {['50:50', '60:40', '70:30'].map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setSplitRatio(ratio)}
                  className={`py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    splitRatio === ratio
                      ? 'bg-sky-500/15 border-sky-500 text-sky-600 dark:text-sky-400 font-semibold'
                      : 'border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>
        </div>

        {lockRecord && (
          <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl space-y-2">
            <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
              <Check className="w-3.5 h-3.5" />
              <span>Split Lock Executed</span>
            </div>
            <div className="text-[11px] text-slate-700 dark:text-zinc-300 space-y-1">
              <div>Hash: {lockRecord.agreementHash?.slice(0, 18)}...</div>
              <div>Status: {lockRecord.status}</div>
              <div>Partner: {lockRecord.partnerBrokerName}</div>
              <div>Split: {lockRecord.splitRatio}</div>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className={`px-3 py-1.5 border border-slate-200 dark:border-white/15 text-slate-700 dark:text-zinc-200 text-xs font-medium rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors ${styles.stationaryHover}`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleLock}
            disabled={locking || !partnerBrokerName || !partnerReraId}
            className={`px-3.5 py-1.5 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium rounded-lg hover:opacity-90 transition-opacity disabled:opacity-40 ${styles.stationaryHover}`}
          >
            {locking ? 'Locking...' : 'Lock Split Now'}
          </button>
        </div>
      </div>
    </BrokerInspectorShell>
  );
};

// ── 4. DEAL EXPENSE PANEL ───────────────────────────────────────────────────

interface DealExpensePanelProps {
  dealNumber: string;
  onAdded?: () => void;
  onClose: () => void;
}

export const DealExpensePanel: React.FC<DealExpensePanelProps> = ({
  dealNumber,
  onAdded,
  onClose
}) => {
  const [category, setCategory] = useState<'Fuel/Travel' | 'Client Dining' | 'Site Branding' | 'Legal/Documentation' | 'Other'>('Fuel/Travel');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!amount || !description) return;
    try {
      setSaving(true);
      await apiClient('/api/real-estate/broker/add-deal-expense', {
        method: 'POST',
        body: JSON.stringify({
          dealNumber,
          category,
          description,
          amount: Number(amount)
        })
      });
      onAdded?.();
      onClose();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to log expense');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BrokerInspectorShell
      title="Log Deal Expense"
      subtitle={`Attach receipts to deal ${dealNumber} for true net profit calculations`}
      icon={
        <div className={`${styles.squircleSolid} bg-emerald-600 text-white shadow-sm shadow-emerald-600/20`}>
          <DollarSign className="w-4 h-4" />
        </div>
      }
      onClose={onClose}
    >
      <div className="space-y-3.5">
        <div>
          <label className="text-xs font-medium text-slate-600 dark:text-zinc-400 block mb-1">
            Category
          </label>
          <select
            value={category}
            onChange={(e) =>
              setCategory(
                e.target.value as
                  | 'Fuel/Travel'
                  | 'Client Dining'
                  | 'Site Branding'
                  | 'Legal/Documentation'
                  | 'Other'
              )
            }
            className="w-full p-2.5 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-lg text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          >
            <option value="Fuel/Travel">Fuel / Travel (Client Escort)</option>
            <option value="Client Dining">Client Dining / Hospitality</option>
            <option value="Site Branding">Site Branding / Standee</option>
            <option value="Legal/Documentation">Legal / Title Search / Notary</option>
            <option value="Other">Other Ancillary Expense</option>
          </select>
        </div>

        <div>
          <label className="text-xs font-medium text-slate-600 dark:text-zinc-400 block mb-1">
            Amount (₹ INR)
          </label>
          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="e.g. 4500"
            className="w-full p-2.5 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-lg text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
        </div>

        <div>
          <label className="text-xs font-medium text-slate-600 dark:text-zinc-400 block mb-1">
            Description
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Cab and fuel for 3 weekend client visits"
            className="w-full p-2.5 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-lg text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className={`px-3 py-1.5 border border-slate-200 dark:border-white/15 text-slate-700 dark:text-zinc-200 text-xs font-medium rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors ${styles.stationaryHover}`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !amount || !description}
            className={`px-3.5 py-1.5 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium rounded-lg hover:opacity-90 transition-opacity disabled:opacity-40 ${styles.stationaryHover}`}
          >
            {saving ? 'Logging...' : 'Save Expense'}
          </button>
        </div>
      </div>
    </BrokerInspectorShell>
  );
};

// ── 5. TALLY EXPORT PANEL ───────────────────────────────────────────────────

interface TallyExportPanelProps {
  onClose: () => void;
}

export const TallyExportPanel: React.FC<TallyExportPanelProps> = ({ onClose }) => {
  const [loading, setLoading] = useState(false);
  const [xmlData, setXmlData] = useState<string | null>(null);
  const [voucherCount, setVoucherCount] = useState(0);

  const handleFetchTallyXml = async () => {
    try {
      setLoading(true);
      const res = await apiClient('/api/real-estate/broker/export-tally', {
        method: 'POST'
      });
      if (res?.xmlContent) {
        setXmlData(res.xmlContent);
        setVoucherCount(res.voucherCount || 0);
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to generate Tally XML');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    if (!xmlData) return;
    const blob = new Blob([xmlData], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Tally_Prime_Brokerage_Vouchers_${new Date().toISOString().slice(0, 10)}.xml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <BrokerInspectorShell
      title="Tally Prime / Zoho Books Export"
      subtitle="GST 18% sales vouchers & Section 194H TDS journal vouchers"
      icon={
        <div className={`${styles.squircleSolid} bg-slate-700 text-white shadow-sm shadow-slate-700/20`}>
          <FileText className="w-4 h-4" />
        </div>
      }
      onClose={onClose}
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
          Generates standardized XML vouchers with dual-entry accounting: Sales Vouchers (Brokerage with Output CGST/SGST 9%) and Journal Vouchers (TDS Section 194H).
        </p>

        {!xmlData ? (
          <div className="p-6 text-center space-y-3 border border-dashed border-slate-200/80 dark:border-white/15 rounded-xl">
            <FileText className="w-7 h-7 text-slate-400 mx-auto" />
            <p className="text-xs text-slate-600 dark:text-zinc-400">
              Ready to compile financial year brokerage invoices and TDS ledgers.
            </p>
            <button
              type="button"
              onClick={handleFetchTallyXml}
              disabled={loading}
              className={`px-3.5 py-1.5 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium rounded-lg hover:opacity-90 transition-opacity disabled:opacity-40 ${styles.stationaryHover}`}
            >
              {loading ? 'Compiling...' : 'Generate Tally XML'}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-900 dark:text-zinc-100">
                {voucherCount} Vouchers Compiled
              </span>
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                Tally Prime 9.0 Ready
              </span>
            </div>
            <pre className="p-3 bg-black/10 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-zinc-300 rounded-xl text-[10.5px] max-h-48 overflow-y-auto leading-tight">
              {xmlData.slice(0, 500)}...
            </pre>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleDownload}
                className={`px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors ${styles.stationaryHover}`}
              >
                <Download className="w-3.5 h-3.5" />
                Download XML File
              </button>
            </div>
          </div>
        )}
      </div>
    </BrokerInspectorShell>
  );
};

// ── BROKER INSPECTOR CONTAINER (DESKTOP ASIDE + MOBILE SHEET) ───────────────

export const BrokerInspectorContainer: React.FC = () => {
  const { activePanel, contextData, closeInspector } = useBrokerInspector();
  const dragControls = useDragControls();

  const [isMounted, setIsMounted] = useState(false);
  const [isDesktopLg, setIsDesktopLg] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const syncBreakpoint = () => setIsDesktopLg(mq.matches);
    const id = window.requestAnimationFrame(() => {
      setIsMounted(true);
      syncBreakpoint();
    });
    mq.addEventListener('change', syncBreakpoint);
    return () => {
      window.cancelAnimationFrame(id);
      mq.removeEventListener('change', syncBreakpoint);
    };
  }, []);

  const renderActivePanel = () => {
    switch (activePanel) {
      case 'parser':
        return <WhatsAppGroupParserPanel onClose={closeInspector} />;
      case 'brochure':
        return <AutoBrandedBrochurePanel property={contextData?.property} onClose={closeInspector} />;
      case 'split_lock':
        return (
          <DigitalSplitLockPanel
            deal={contextData?.deal}
            onLocked={contextData?.onLocked}
            onClose={closeInspector}
          />
        );
      case 'expense':
        return (
          <DealExpensePanel
            dealNumber={contextData?.dealNumber || 'DL-2026-001'}
            onAdded={contextData?.onAdded}
            onClose={closeInspector}
          />
        );
      case 'tally':
        return <TallyExportPanel onClose={closeInspector} />;
      default:
        return null;
    }
  };

  const isOpen = activePanel !== null;

  // Desktop lg+ Non-Blocking Side Split Inspector (ZERO full-screen dark scrim)
  if (isDesktopLg) {
    return (
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.aside
            key="broker-right-inspector"
            aria-label="Broker Inspector Panel"
            initial={{ width: 0, opacity: 0, marginLeft: 0 }}
            animate={{ width: 'auto', opacity: 1, marginLeft: 16 }}
            exit={{ width: 0, opacity: 0, marginLeft: 0 }}
            transition={INSPECTOR_SPRING}
            className="hidden lg:block shrink-0 overflow-hidden sticky top-0 z-30"
          >
            <motion.div
              initial={{ x: 28, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 28, opacity: 0 }}
              transition={INSPECTOR_SPRING}
              className="w-[380px] xl:w-[420px] max-h-[calc(100dvh-5.5rem)] flex flex-col rounded-2xl bg-white/90 dark:bg-[#14151a]/90 backdrop-blur-2xl border border-slate-200/90 dark:border-white/15 shadow-[0_12px_36px_rgba(15,23,42,0.08)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.42)] overflow-hidden"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activePanel || 'empty'}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  className="flex flex-col flex-1 min-h-0 max-h-[calc(100dvh-5.5rem)] overflow-hidden"
                >
                  {renderActivePanel()}
                </motion.div>
              </AnimatePresence>
            </motion.div>
          </motion.aside>
        )}
      </AnimatePresence>
    );
  }

  // Mobile < lg: Apple HIG Bottom Sheet via Portal
  if (!isMounted || typeof document === 'undefined') return null;
  const portalTarget = document.getElementById('tharo-bento-viewport') || document.body;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="broker-mobile-sheet"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={closeInspector}
          className="fixed inset-0 z-[100] lg:hidden bg-black/25 backdrop-blur-[2px] flex items-end justify-center p-0"
        >
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={INSPECTOR_SPRING}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.45 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 500) {
                closeInspector();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[86dvh] flex flex-col rounded-t-[24px] rounded-b-none bg-white/96 dark:bg-[#14151a]/96 backdrop-blur-xl border-t border-x border-slate-200/90 dark:border-white/15 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]"
          >
            {/* Apple HIG Sheet Grabber */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="pt-2.5 pb-1 flex justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none"
              aria-hidden="true"
            >
              <div className="w-9 h-1 rounded-full bg-slate-300 dark:bg-white/25" />
            </div>
            <div className="flex flex-col flex-1 min-h-0 max-h-[calc(86dvh-1.75rem)] overflow-hidden">
              {renderActivePanel()}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    portalTarget
  );
};
