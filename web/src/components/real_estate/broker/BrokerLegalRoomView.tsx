'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sliders
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  CostSheetBreakdown,
  LegalDocAssetCategory,
  LegalDocumentItem,
  RealEstateDeal,
  RealEstateProperty,
  RealEstateSettings,
  TenPointChecklistItem
} from '@/types/realEstate';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { ReToastBanner, useReToast } from '../shared/RealEstatePrimitives';
import { escapeHtml, extractErrorMessage, formatCompactMoney, formatMoney, openPrintableHtml } from '../shared/realEstateUtils';
import { BrokerSegmentedControl, CP_INPUT } from './BrokerTahoePrimitives';

interface BrokerLegalRoomViewProps {
  onOpenSettings?: () => void;
  embedded?: boolean;
}

type LegalTab = 'vault' | 'checklist' | 'roi';
type TargetKind = 'deal' | 'property';

const DOC_STATUS_OPTIONS = [
  { value: 'Pending', label: 'Pending' },
  { value: 'Verified', label: 'Verified' },
  { value: 'Issue Flagged', label: 'Issue Flagged' },
  { value: 'N/A', label: 'Not Applicable' }
];

const DEFAULT_TEN_POINTS: Array<{ pointKey: string; title: string }> = [
  { pointKey: 'location_eval', title: '1. Location Past, Present, Future, Water Supply & Drainage Verified' },
  { pointKey: 'pricing_circle_rate', title: '2. Agreement Value, Circle Rate Floor & All-In Tax Transparency Verified' },
  { pointKey: 'carpet_area', title: '3. Usable RERA Carpet Area Verified vs Super Built-Up Claim' },
  { pointKey: 'developer_track', title: '4. Developer Past Delivery Track Record & Ongoing Projects Audited' },
  { pointKey: 'rera_status', title: '5. State RERA Portal Registration & 70/30 Escrow Status Verified' },
  { pointKey: 'legal_papers', title: '6. Title Deed, Chain of Title, Sale Deed, EC, Mutation, Khatauni / 7/12 & Tax Clear' },
  { pointKey: 'approvals_noc', title: '7. Layout Sanction, CC, OC & Bank / Society NOCs Verified' },
  { pointKey: 'construction_quality', title: '8. Structural Quality, Waterproofing, Electrical & Plumbing Snag Audit' },
  { pointKey: 'possession_maintenance', title: '9. Possession Timeline, Advance Maintenance Corpus & Society Handover Clarified' },
  { pointKey: 'exit_resale_roi', title: '10. 5 / 10 / 20-Year Exit Liquidity, Rental Yield & Resale ROI Assessed' }
];

const INPUT_CLASS =
  'w-full px-3 py-2 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400 dark:focus:border-white/30 transition-colors tabular-nums';

function mapDealOrPropertyCategory(
  kind: TargetKind,
  deal?: RealEstateDeal | null,
  prop?: RealEstateProperty | null
): LegalDocAssetCategory {
  if (kind === 'deal' && deal) {
    if (deal.dealCategory === 'Plot / Land') return 'Plot / Land';
    if (deal.dealCategory === 'Commercial') return 'Commercial';
    if (deal.dealCategory === 'Rental' || deal.dealType === 'Lease') return 'Rental';
    if (deal.dealCategory === 'Resale') return 'Resale Direct';
    return 'Primary Developer';
  }
  if (kind === 'property' && prop) {
    if (prop.propertyType === 'Plot' || prop.propertyType === 'Agricultural Land') return 'Plot / Land';
    if (prop.propertyType === 'Office' || prop.propertyType === 'Retail' || prop.propertyType === 'Warehouse' || prop.propertyType === 'Industrial') {
      return 'Commercial';
    }
    if (prop.listingType === 'Rent' || prop.inventoryCategory === 'Rental') return 'Rental';
    if (prop.inventoryCategory === 'Primary Developer' || prop.listingType === 'Off-Plan') return 'Primary Developer';
    return 'Resale Direct';
  }
  return 'Resale Direct';
}

export const BrokerLegalRoomView: React.FC<BrokerLegalRoomViewProps> = ({
  onOpenSettings,
  embedded = false
}) => {
  const { toast, showToast, clearToast } = useReToast();
  const [activeTab, setActiveTab] = useState<LegalTab>('vault');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [nowMs] = useState(() => Date.now());

  const [settings, setSettings] = useState<RealEstateSettings | null>(null);
  const [tenPointTemplate, setTenPointTemplate] = useState<Array<{ pointKey: string; title: string }>>(DEFAULT_TEN_POINTS);
  const [deals, setDeals] = useState<RealEstateDeal[]>([]);
  const [properties, setProperties] = useState<RealEstateProperty[]>([]);

  const [targetKind, setTargetKind] = useState<TargetKind>('deal');
  const [selectedId, setSelectedId] = useState<string>('');
  const [docCategoryOverride, setDocCategoryOverride] = useState<LegalDocAssetCategory>('Resale Direct');

  const [docsDraft, setDocsDraft] = useState<LegalDocumentItem[]>([]);
  const [checklistDraft, setChecklistDraft] = useState<TenPointChecklistItem[]>([]);

  // Commercial vs Residential Yield & Exit ROI Estimator State (INR)
  const [roiPriceInr, setRoiPriceInr] = useState(15000000);
  const [roiAreaSqFt, setRoiAreaSqFt] = useState(1250);
  const [roiCircleRatePerSqFt, setRoiCircleRatePerSqFt] = useState(0);
  const [roiResYieldPct, setRoiResYieldPct] = useState(2.5);
  const [roiComYieldPct, setRoiComYieldPct] = useState(7.5);
  const [roiAppreciationPct, setRoiAppreciationPct] = useState(8.5);
  const [roiYears, setRoiYears] = useState<5 | 10 | 20>(10);
  const [roiIsOc, setRoiIsOc] = useState(false);
  const [roiTaxEstimate, setRoiTaxEstimate] = useState<CostSheetBreakdown | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      setLoading(true);
      const [setRes, dealRes, propRes] = await Promise.all([
        apiClient<{
          success: boolean;
          settings: RealEstateSettings;
          tenPointTemplate?: Array<{ pointKey: string; title: string }>;
        }>('/api/real-estate/settings'),
        apiClient<{ success: boolean; deals: RealEstateDeal[] }>('/api/real-estate/deals'),
        apiClient<{ success: boolean; properties: RealEstateProperty[] }>('/api/real-estate/properties')
      ]);

      if (setRes?.settings) {
        setSettings(setRes.settings);
        setRoiResYieldPct(setRes.settings.investmentBenchmarks.residentialRentalYieldPct ?? 2.5);
        setRoiComYieldPct(setRes.settings.investmentBenchmarks.commercialRentalYieldPct ?? 7.5);
        setRoiAppreciationPct(setRes.settings.investmentBenchmarks.defaultAnnualAppreciationPct ?? 8.5);
      }
      if (setRes?.tenPointTemplate?.length) setTenPointTemplate(setRes.tenPointTemplate);
      if (dealRes?.deals) setDeals(dealRes.deals);
      if (propRes?.properties) setProperties(propRes.properties);

      setSelectedId((prev) => {
        if (prev) return prev;
        if (dealRes?.deals?.[0]?._id) {
          setTargetKind('deal');
          return dealRes.deals[0]._id;
        }
        if (propRes?.properties?.[0]?._id) {
          setTargetKind('property');
          return propRes.properties[0]._id;
        }
        return '';
      });
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to load KYC & Legal workspace'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchAll());
  }, [fetchAll]);

  useEffect(() => {
    const handleSync = () => {
      void fetchAll();
    };
    window.addEventListener('tharo:broker_data_updated', handleSync);
    return () => window.removeEventListener('tharo:broker_data_updated', handleSync);
  }, [fetchAll]);

  useEffect(() => {
    const onSettingsUpdated = (e: Event) => {
      const detail = (e as CustomEvent<RealEstateSettings>).detail;
      if (detail) {
        setSettings(detail);
        setRoiResYieldPct(detail.investmentBenchmarks.residentialRentalYieldPct ?? 2.5);
        setRoiComYieldPct(detail.investmentBenchmarks.commercialRentalYieldPct ?? 7.5);
        setRoiAppreciationPct(detail.investmentBenchmarks.defaultAnnualAppreciationPct ?? 8.5);
      }
    };
    window.addEventListener('tharo:re-settings-updated', onSettingsUpdated);
    return () => window.removeEventListener('tharo:re-settings-updated', onSettingsUpdated);
  }, []);

  const selectedDeal = useMemo(
    () => (targetKind === 'deal' ? deals.find((d) => d._id === selectedId) || null : null),
    [deals, selectedId, targetKind]
  );

  const selectedProperty = useMemo(
    () => (targetKind === 'property' ? properties.find((p) => p._id === selectedId) || null : null),
    [properties, selectedId, targetKind]
  );

  // Synchronize draft checklist whenever target record or settings load
  useEffect(() => {
    if (!settings) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      const category = mapDealOrPropertyCategory(targetKind, selectedDeal, selectedProperty);
      setDocCategoryOverride(category);

      const existingDocs =
        targetKind === 'deal' ? selectedDeal?.legalChecklist : selectedProperty?.legalDocuments;
      if (existingDocs && existingDocs.length > 0) {
        setDocsDraft(existingDocs);
      } else {
        const templateDocs = settings.legalDocumentTemplates.filter((t) => t.category === category);
        setDocsDraft(
          templateDocs.map((t) => ({
            docKey: t.docKey,
            label: t.label,
            category: t.category,
            status: 'Pending',
            required: t.required
          }))
        );
      }

      const existingChecklist =
        targetKind === 'deal' ? selectedDeal?.tenPointChecklist : selectedProperty?.tenPointChecklist;
      if (existingChecklist && existingChecklist.length > 0) {
        setChecklistDraft(existingChecklist);
      } else {
        setChecklistDraft(
          tenPointTemplate.map((pt) => ({
            pointKey: pt.pointKey,
            title: pt.title,
            verified: false,
            notes: ''
          }))
        );
      }

      if (selectedDeal) {
        setRoiPriceInr(selectedDeal.dealValue || 15000000);
      } else if (selectedProperty) {
        setRoiPriceInr(selectedProperty.price || 15000000);
        setRoiAreaSqFt(selectedProperty.carpetAreaSqFt || selectedProperty.builtUpAreaSqFt || 1250);
        setRoiCircleRatePerSqFt(selectedProperty.circleRatePerSqFt || 0);
        setRoiIsOc(Boolean(selectedProperty.isOcReceived));
      }
    });
    return () => {
      active = false;
    };
  }, [selectedDeal, selectedProperty, settings, targetKind, tenPointTemplate]);

  const handleLoadCategoryTemplate = (cat: LegalDocAssetCategory) => {
    setDocCategoryOverride(cat);
    if (!settings) return;
    const templateDocs = settings.legalDocumentTemplates.filter((t) => t.category === cat);
    const byKey = new Map(docsDraft.map((d) => [d.docKey, d]));
    setDocsDraft(
      templateDocs.map((t) => {
        const existing = byKey.get(t.docKey);
        return (
          existing || {
            docKey: t.docKey,
            label: t.label,
            category: t.category,
            status: 'Pending',
            required: t.required
          }
        );
      })
    );
  };

  const handleSaveCompliance = async () => {
    if (!selectedId) return;
    try {
      setSaving(true);
      if (targetKind === 'deal') {
        const res = await apiClient<{ success: boolean; deal: RealEstateDeal }>(
          `/api/real-estate/deals/${selectedId}/compliance`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              legalChecklist: docsDraft,
              tenPointChecklist: checklistDraft
            })
          }
        );
        if (res?.deal) {
          setDeals((prev) => prev.map((d) => (d._id === res.deal._id ? res.deal : d)));
          showToast('Saved deal legal due-diligence and 10-point checklist');
        }
      } else {
        const res = await apiClient<{ success: boolean; property: RealEstateProperty }>(
          `/api/real-estate/properties/${selectedId}/legal-docs`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              legalDocuments: docsDraft,
              tenPointChecklist: checklistDraft
            })
          }
        );
        if (res?.property) {
          setProperties((prev) => prev.map((p) => (p._id === res.property._id ? res.property : p)));
          showToast('Saved listing legal due-diligence and 10-point checklist');
        }
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save legal checklist'), 'error');
    } finally {
      setSaving(false);
    }
  };

  // Fetch India statutory cost breakdown for the ROI Estimator
  useEffect(() => {
    if (activeTab !== 'roi') return;
    const area = Math.max(100, roiAreaSqFt || 1000);
    const rate = Math.max(100, Math.round(roiPriceInr / area));
    const timer = setTimeout(() => {
      apiClient<{ success: boolean; costSheet: CostSheetBreakdown }>('/api/real-estate/calculate-cost-sheet', {
        method: 'POST',
        body: JSON.stringify({
          carpetAreaSqFt: area,
          baseRatePerSqFt: rate,
          floor: 1,
          circleRatePerSqFt: roiCircleRatePerSqFt,
          isOcReceived: roiIsOc
        })
      })
        .then((res) => {
          if (res?.costSheet) setRoiTaxEstimate(res.costSheet);
        })
        .catch(() => {
          // Non-fatal preview fallback
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [activeTab, roiAreaSqFt, roiCircleRatePerSqFt, roiIsOc, roiPriceInr]);

  const docProgress = useMemo(() => {
    const reqDocs = docsDraft.filter((d) => d.required);
    const verified = reqDocs.filter((d) => d.status === 'Verified' || d.status === 'N/A').length;
    const flagged = docsDraft.filter((d) => d.status === 'Issue Flagged').length;
    return { total: reqDocs.length, verified, flagged };
  }, [docsDraft]);

  const tokenStats = useMemo(() => {
    if (!selectedDeal || !selectedDeal.tokenExpiresAt) return null;
    const diffDays = Math.ceil((new Date(selectedDeal.tokenExpiresAt).getTime() - nowMs) / 86400000);
    return {
      diffDays,
      expiresLabel: new Date(selectedDeal.tokenExpiresAt).toLocaleDateString('en-IN')
    };
  }, [selectedDeal, nowMs]);

  const preBbaCapStats = useMemo(() => {
    if (!selectedDeal || !settings) return null;
    const capPct = settings.complianceRules.preBbaBookingCapPct || 10;
    const paid = selectedDeal.totalPaid || 0;
    const paidPct = selectedDeal.dealValue > 0 ? Number(((paid / selectedDeal.dealValue) * 100).toFixed(1)) : 0;
    const exceeds = selectedDeal.bbaStatus !== 'Executed' && paidPct > capPct;
    return { capPct, paid, paidPct, exceeds };
  }, [selectedDeal, settings]);

  const roiProjection = useMemo(() => {
    const upfrontAllIn = roiTaxEstimate?.grandTotal || roiPriceInr;
    const resAnnualRent = Math.round(roiPriceInr * (roiResYieldPct / 100));
    const comAnnualRent = Math.round(roiPriceInr * (roiComYieldPct / 100));
    const appreciationFactor = Math.pow(1 + roiAppreciationPct / 100, roiYears);
    const futureCapitalValue = Math.round(roiPriceInr * appreciationFactor);
    const resTotalReturn = futureCapitalValue - upfrontAllIn + resAnnualRent * roiYears;
    const comTotalReturn = futureCapitalValue - upfrontAllIn + comAnnualRent * roiYears;
    return {
      upfrontAllIn,
      resAnnualRent,
      comAnnualRent,
      futureCapitalValue,
      resTotalReturn,
      comTotalReturn,
      resTotalPct: upfrontAllIn > 0 ? ((resTotalReturn / upfrontAllIn) * 100).toFixed(1) : '0.0',
      comTotalPct: upfrontAllIn > 0 ? ((comTotalReturn / upfrontAllIn) * 100).toFixed(1) : '0.0'
    };
  }, [roiAppreciationPct, roiComYieldPct, roiPriceInr, roiResYieldPct, roiTaxEstimate, roiYears]);

  const handlePrintDueDiligence = () => {
    const titleName =
      selectedDeal ? `${selectedDeal.dealNumber} · ${selectedDeal.clientName}` : selectedProperty?.title || 'Property Clearance';
    const docRows = docsDraft
      .map(
        (d) => `
        <tr>
          <td>${escapeHtml(d.label)}</td>
          <td>${d.required ? 'Mandatory' : 'Optional'}</td>
          <td><strong>${escapeHtml(d.status)}</strong></td>
          <td>${escapeHtml(d.referenceNo || '-')}</td>
        </tr>`
      )
      .join('');
    const checkRows = checklistDraft
      .map((c) => `<li><strong>[${c.verified ? 'CLEARED' : 'PENDING'}]</strong> ${escapeHtml(c.title)}</li>`)
      .join('');
    const ok = openPrintableHtml(
      `Indian Legal Due-Diligence Pack: ${titleName}`,
      `<div class="doc-header">
        <div>
          <div class="doc-brand">Indian Property Legal Due-Diligence Report</div>
          <div class="doc-sub">Subject: ${escapeHtml(titleName)} (${escapeHtml(docCategoryOverride)})</div>
        </div>
        <div class="doc-meta">
          <div>Generated: ${escapeHtml(new Date().toLocaleDateString('en-IN'))}</div>
          <div>Mandatory Verified: <strong>${docProgress.verified}/${docProgress.total}</strong></div>
        </div>
      </div>
      <div class="section-title">1. Legal Papers & Statutory Clearances</div>
      <table><thead><tr><th>Document</th><th>Rule</th><th>Status</th><th>Reference #</th></tr></thead><tbody>${docRows}</tbody></table>
      <div class="section-title">2. 10-Point Property Buying Readiness Checklist</div>
      <ol style="font-size:12px; line-height:1.7;">${checkRows}</ol>`
    );
    if (!ok) showToast('Popup blocked: allow popups to print Legal Clearance Pack', 'info');
  };

  const targetOptions = useMemo(() => {
    if (targetKind === 'deal') {
      return deals.map((d) => ({
        value: d._id,
        label: `${d.dealNumber} · ${d.clientName}`,
        sublabel: `${d.propertyOrUnitTitle} · ${formatCompactMoney(d.dealValue, 'INR')}`
      }));
    }
    return properties.map((p) => ({
      value: p._id,
      label: p.title,
      sublabel: `${p.propertyType} · ${p.city} · ${formatCompactMoney(p.price, 'INR')}`
    }));
  }, [deals, properties, targetKind]);

  return (
    <div className={embedded ? 'p-4 space-y-4 @container overflow-y-auto overscroll-contain flex-1 min-h-0' : 'p-4 sm:p-6 space-y-5 @container'}>
      {/* Header */}
      <div className={`flex ${embedded ? 'flex-wrap items-center justify-between gap-2' : 'flex-col @[820px]:flex-row @[820px]:items-center justify-between gap-4'}`}>
        {embedded ? (
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0" />
              <span>Legal &amp; KYC Vault</span>
            </h2>
          </div>
        ) : (
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-slate-700 dark:text-zinc-200 shrink-0" />
              <span>KYC &amp; Indian Legal Due-Diligence Room</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Verify Title Deed, Sale Deed, EC, Mutation, Khatauni / 7-12, Property Tax, Token windows and 10-point buyer readiness
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#1C1C22] hover:border-slate-300 dark:hover:border-white/25 text-xs font-medium text-slate-700 dark:text-zinc-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Compliance &amp; Tax Rules</span>
            </button>
          )}
          <button
            type="button"
            onClick={handlePrintDueDiligence}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#1C1C22] hover:border-slate-300 dark:hover:border-white/25 text-xs font-medium text-slate-700 dark:text-zinc-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Report</span>
          </button>
          <button
            type="button"
            disabled={saving || !selectedId}
            onClick={handleSaveCompliance}
            className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-black dark:hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving' : 'Save Clearance'}</span>
          </button>
        </div>
      </div>

      {/* Record Selector & Segmented Tabs */}
      <div className="rounded-2xl bg-white/90 dark:bg-[#1C1C22]/90 border border-slate-200/80 dark:border-white/10 p-4 space-y-4">
        <div className="flex flex-col @[840px]:flex-row @[840px]:items-center justify-between gap-3">
          <BrokerSegmentedControl<LegalTab>
            layoutId={embedded ? 'broker-legal-embedded-tabs' : 'broker-legal-room-tabs'}
            ariaLabel="Legal and KYC sections"
            equalWidth={false}
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: 'vault', label: 'Legal Documents Vault', icon: <FileCheck2 className="w-3.5 h-3.5" /> },
              { value: 'checklist', label: '10-Point Buying Checklist', icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
              { value: 'roi', label: 'Yield & Exit ROI Estimator', icon: <Calculator className="w-3.5 h-3.5" /> }
            ]}
          />

          {activeTab !== 'roi' && (
            <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1 justify-end">
              <div className="w-40 shrink-0">
                <SalonSelect
                  value={targetKind}
                  onValueChange={(val) => {
                    const nextKind = val as TargetKind;
                    setTargetKind(nextKind);
                    setSelectedId(nextKind === 'deal' ? deals[0]?._id || '' : properties[0]?._id || '');
                  }}
                  className={CP_INPUT}
                >
                  <option value="deal">Active Deals ({deals.length})</option>
                  <option value="property">Listings ({properties.length})</option>
                </SalonSelect>
              </div>
              <div className="min-w-[220px] flex-1 max-w-sm">
                <SalonSelect
                  value={selectedId}
                  onValueChange={setSelectedId}
                  className={CP_INPUT}
                >
                  <option value="">Select deal or listing</option>
                  {targetOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </SalonSelect>
              </div>
            </div>
          )}
        </div>

        {/* Summary KPI Metrics (Zero Pills / Zero Dots) */}
        <div className="grid grid-cols-2 @[720px]:grid-cols-4 gap-3 pt-3 border-t border-slate-200/70 dark:border-white/[0.08] text-xs tabular-nums">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Mandatory Papers Verified</div>
            <div className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
              {docProgress.verified} / {docProgress.total}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Flagged Issues</div>
            <div className={`text-base font-semibold mt-0.5 ${docProgress.flagged > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
              {docProgress.flagged}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Token Hold Window</div>
            <div className="text-base font-semibold text-slate-900 dark:text-white mt-0.5 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>
                {tokenStats
                  ? tokenStats.diffDays < 0
                    ? `Expired (${Math.abs(tokenStats.diffDays)}d ago)`
                    : `${tokenStats.diffDays}d remaining`
                  : `Default ${settings?.complianceRules.tokenValidityDays || 30}d rule`}
              </span>
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">RERA Pre-BBA Collection</div>
            <div className={`text-base font-semibold mt-0.5 ${preBbaCapStats?.exceeds ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-white'}`}>
              {preBbaCapStats
                ? `${preBbaCapStats.paidPct}% (Cap ${preBbaCapStats.capPct}%)`
                : `Cap ${settings?.complianceRules.preBbaBookingCapPct || 10}%`}
            </div>
          </div>
        </div>

        {(preBbaCapStats?.exceeds || (tokenStats && tokenStats.diffDays < 0)) && (
          <div className="p-3 rounded-xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              {preBbaCapStats?.exceeds && (
                <div>
                  Collected {preBbaCapStats.paidPct}% without Executed BBA (exceeds {preBbaCapStats.capPct}% RERA Section 13 cap)
                </div>
              )}
              {tokenStats && tokenStats.diffDays < 0 && (
                <div>
                  Token block period expired on {tokenStats.expiresLabel} — renew token or release unit hold
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>Loading Indian legal records</span>
        </div>
      ) : activeTab === 'vault' ? (
        <div className="rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Document Due-Diligence Matrix
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Switch checklist template cleanly based on property type before Agreement Execution
              </p>
            </div>
            <div className="w-60 shrink-0">
              <SalonSelect
                value={docCategoryOverride}
                onValueChange={(val) => handleLoadCategoryTemplate(val as LegalDocAssetCategory)}
                className={CP_INPUT}
              >
                <option value="Primary Developer">Primary Developer (RERA/CC/OC)</option>
                <option value="Resale Direct">Resale Direct (Sale Deed/EC)</option>
                <option value="Plot / Land">Plot / Land (Title/7-12/Khatauni)</option>
                <option value="Commercial">Commercial (OC/Fire NOC/EC)</option>
                <option value="Rental">Rental (Leave &amp; License)</option>
              </SalonSelect>
            </div>
          </div>

          <div className="space-y-2.5">
            {docsDraft.map((doc, idx) => (
              <div
                key={`${doc.docKey}-${idx}`}
                className="p-3.5 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#121216] grid grid-cols-1 @[780px]:grid-cols-12 gap-3 items-center text-xs"
              >
                <div className="@[780px]:col-span-4 min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                    {doc.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                    {doc.required ? 'Mandatory clearance' : 'Optional check'}
                    {doc.verifiedAt ? ` · Verified ${new Date(doc.verifiedAt).toLocaleDateString('en-IN')}` : ''}
                  </div>
                </div>

                <div className="@[780px]:col-span-3">
                  <input
                    type="text"
                    placeholder="Ref # (e.g. Sub-Registrar / Cert No)"
                    value={doc.referenceNo || ''}
                    onChange={(e) => {
                      const next = [...docsDraft];
                      next[idx] = { ...doc, referenceNo: e.target.value };
                      setDocsDraft(next);
                    }}
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="@[780px]:col-span-3">
                  <input
                    type="url"
                    placeholder="Document / Scan Link (URL)"
                    value={doc.documentUrl || ''}
                    onChange={(e) => {
                      const next = [...docsDraft];
                      next[idx] = { ...doc, documentUrl: e.target.value };
                      setDocsDraft(next);
                    }}
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="@[780px]:col-span-2">
                  <SalonSelect
                    value={doc.status}
                    onValueChange={(val) => {
                      const next = [...docsDraft];
                      next[idx] = {
                        ...doc,
                        status: val as LegalDocumentItem['status'],
                        verifiedAt: val === 'Verified' ? new Date().toISOString() : doc.verifiedAt
                      };
                      setDocsDraft(next);
                    }}
                    className={CP_INPUT}
                  >
                    {DOC_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </SalonSelect>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : activeTab === 'checklist' ? (
        <div className="rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-white/[0.08]">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                10-Point Property Buying &amp; Advisory Sign-Off
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Standard pre-closing client walkthrough before Token or Sale Deed registration
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200 tabular-nums shrink-0">
              {checklistDraft.filter((c) => c.verified).length} / {checklistDraft.length} Completed
            </span>
          </div>

          <div className="space-y-2.5">
            {checklistDraft.map((pt, idx) => (
              <div
                key={pt.pointKey}
                className="p-3 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#121216] flex flex-col @[720px]:flex-row @[720px]:items-center gap-3 text-xs"
              >
                <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                  <input
                    type="checkbox"
                    checked={pt.verified}
                    onChange={(e) => {
                      const next = [...checklistDraft];
                      next[idx] = { ...pt, verified: e.target.checked };
                      setChecklistDraft(next);
                    }}
                    className="w-4 h-4 rounded border-slate-300 dark:border-white/20 accent-slate-900 dark:accent-zinc-100 cursor-pointer shrink-0"
                  />
                  <span className={`font-medium ${pt.verified ? 'text-slate-900 dark:text-white' : 'text-slate-700 dark:text-zinc-300'}`}>
                    {pt.title}
                  </span>
                </label>
                <input
                  type="text"
                  placeholder="Inspection / locality notes"
                  value={pt.notes || ''}
                  onChange={(e) => {
                    const next = [...checklistDraft];
                    next[idx] = { ...pt, notes: e.target.value };
                    setChecklistDraft(next);
                  }}
                  className={`${INPUT_CLASS} @[720px]:w-72 shrink-0`}
                />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 @[880px]:grid-cols-12 gap-4">
          <div className="@[880px]:col-span-5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 p-4 space-y-3.5 text-xs">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Indian Acquisition &amp; Exit Inputs (INR)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 dark:text-zinc-400 mb-1">Property Value (₹)</label>
                <input
                  type="number"
                  min={100000}
                  value={roiPriceInr}
                  onChange={(e) => setRoiPriceInr(Number(e.target.value))}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-zinc-400 mb-1">Carpet Area (sq.ft)</label>
                <input
                  type="number"
                  min={100}
                  value={roiAreaSqFt}
                  onChange={(e) => setRoiAreaSqFt(Number(e.target.value))}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-zinc-400 mb-1">Circle Rate (₹ / sq.ft)</label>
                <input
                  type="number"
                  min={0}
                  value={roiCircleRatePerSqFt}
                  onChange={(e) => setRoiCircleRatePerSqFt(Number(e.target.value))}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-zinc-400 mb-1">Annual Appreciation (%/yr)</label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={35}
                  value={roiAppreciationPct}
                  onChange={(e) => setRoiAppreciationPct(Number(e.target.value))}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-zinc-400 mb-1">Residential Yield (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={20}
                  value={roiResYieldPct}
                  onChange={(e) => setRoiResYieldPct(Number(e.target.value))}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-zinc-400 mb-1">Commercial Yield (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={25}
                  value={roiComYieldPct}
                  onChange={(e) => setRoiComYieldPct(Number(e.target.value))}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.08]">
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={roiIsOc}
                  onChange={(e) => setRoiIsOc(e.target.checked)}
                  className="w-4 h-4 rounded accent-slate-900 dark:accent-zinc-100 cursor-pointer"
                />
                <span>OC Received (0% GST Ready-to-Move)</span>
              </label>

              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#121216]">
                {([5, 10, 20] as const).map((yrs) => (
                  <button
                    key={yrs}
                    type="button"
                    onClick={() => setRoiYears(yrs)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                      roiYears === yrs
                        ? 'bg-white dark:bg-[#24242B] text-slate-900 dark:text-white font-semibold'
                        : 'text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    {yrs} Yr
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="@[880px]:col-span-7 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 p-4 space-y-4 text-xs tabular-nums">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Residential vs Commercial Comparison ({roiYears}-Year Exit)
              </h2>
              {roiTaxEstimate && (
                <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                  State Profile: {roiTaxEstimate.statePresetUsed} · {roiIsOc ? '0% OC GST' : `${roiTaxEstimate.effectiveGstPct}% GST`}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#121216] space-y-2">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Residential Asset ({roiResYieldPct}% Yield)
                </div>
                <div className="flex justify-between text-slate-600 dark:text-zinc-300">
                  <span>All-In Acquisition Cost</span>
                  <span className="font-medium text-slate-900 dark:text-white">{formatMoney(roiProjection.upfrontAllIn, 'INR')}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-zinc-300">
                  <span>Annual Rental Cashflow</span>
                  <span className="font-medium text-slate-900 dark:text-white">{formatMoney(roiProjection.resAnnualRent, 'INR')}/yr</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-zinc-300">
                  <span>{roiYears}Y Cumulative Rent</span>
                  <span className="font-medium text-slate-900 dark:text-white">{formatMoney(roiProjection.resAnnualRent * roiYears, 'INR')}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-zinc-300">
                  <span>Projected Resale Exit</span>
                  <span className="font-medium text-slate-900 dark:text-white">{formatMoney(roiProjection.futureCapitalValue, 'INR')}</span>
                </div>
                <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex justify-between font-semibold text-slate-900 dark:text-white">
                  <span>Net {roiYears}Y Gain ({roiProjection.resTotalPct}%)</span>
                  <span>{formatCompactMoney(roiProjection.resTotalReturn, 'INR')}</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#121216] space-y-2">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Commercial Asset ({roiComYieldPct}% Yield)
                </div>
                <div className="flex justify-between text-slate-600 dark:text-zinc-300">
                  <span>All-In Acquisition Cost</span>
                  <span className="font-medium text-slate-900 dark:text-white">{formatMoney(roiProjection.upfrontAllIn, 'INR')}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-zinc-300">
                  <span>Annual Rental Cashflow</span>
                  <span className="font-medium text-slate-900 dark:text-white">{formatMoney(roiProjection.comAnnualRent, 'INR')}/yr</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-zinc-300">
                  <span>{roiYears}Y Cumulative Rent</span>
                  <span className="font-medium text-slate-900 dark:text-white">{formatMoney(roiProjection.comAnnualRent * roiYears, 'INR')}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-zinc-300">
                  <span>Projected Resale Exit</span>
                  <span className="font-medium text-slate-900 dark:text-white">{formatMoney(roiProjection.futureCapitalValue, 'INR')}</span>
                </div>
                <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex justify-between font-semibold text-slate-900 dark:text-white">
                  <span>Net {roiYears}Y Gain ({roiProjection.comTotalPct}%)</span>
                  <span>{formatCompactMoney(roiProjection.comTotalReturn, 'INR')}</span>
                </div>
              </div>
            </div>

            {roiTaxEstimate && (roiTaxEstimate.circleRateDelta || 0) > 0 && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                Ready Reckoner Floor active: Stamp Duty computed on Circle Rate {formatCompactMoney(roiTaxEstimate.circleRateFloor || 0, 'INR')} (+{formatCompactMoney(roiTaxEstimate.circleRateDelta || 0, 'INR')} above agreement price)
              </p>
            )}
          </div>
        </div>
      )}

      <ReToastBanner toast={toast} onClose={clearToast} />
    </div>
  );
};
