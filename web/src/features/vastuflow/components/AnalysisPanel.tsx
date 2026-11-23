'use client';

import React, { useMemo, useState } from 'react';
import { Check, ExternalLink, X } from 'lucide-react';
import AreaAnalysisModal from './AreaAnalysisModal';
import { ProjectState, ProjectAction } from '@/features/vastuflow/state/project-state';
import { Phase, isPhaseAtLeast } from '@/features/vastuflow/state/phase';
import {
  VASTU_FOCUS_OPTIONS,
  VastuFocusId,
  computeLifeBenefitProfile,
  getClientPlacementDisplay,
  getClientZoneDisplay,
} from '@/features/vastuflow/core/vastu/benefits';

interface AnalysisPanelProps {
  state: ProjectState;
  dispatch: React.Dispatch<ProjectAction>;
  onDownloadReport?: () => void;
  onExportJSON?: () => void;
  onSyncToInventory?: () => void;
  isSyncingInventory?: boolean;
  syncSuccessUrl?: string | null;
  syncError?: string | null;
  syncLabel?: string;
  hasReturnTo?: boolean;
}

export default function AnalysisPanel({
  state,
  dispatch,
  onDownloadReport,
  onExportJSON,
  onSyncToInventory,
  isSyncingInventory = false,
  syncSuccessUrl,
  syncError,
  syncLabel,
  hasReturnTo = false,
}: AnalysisPanelProps) {
  const { phase, zoneResults, analysisSummary, activeTab, placedItems, selectedFocus } = state;
  const hasAnalysis = isPhaseAtLeast(phase, Phase.ANALYZED);

  const [isGraphModalOpen, setIsGraphModalOpen] = useState(false);
  const [overlaySubView, setOverlaySubView] = useState<'benefits' | 'zones'>('benefits');
  const [expandedPillarId, setExpandedPillarId] = useState<string | null>(null);

  const benefitProfile = useMemo(
    () => (hasAnalysis ? computeLifeBenefitProfile(state) : null),
    [hasAnalysis, state]
  );

  const displayScore = benefitProfile ? benefitProfile.overallSupportScore : state.overallScore;
  const circumference = 2 * Math.PI * 27;
  const dashArray = hasAnalysis
    ? `${(displayScore / 100) * circumference} ${circumference}`
    : `0 ${circumference}`;
  const scoreColor =
    displayScore >= 75 ? 'var(--good)' : displayScore >= 60 ? 'var(--accent-gold)' : 'var(--warning)';

  const orderedPillars = useMemo(() => {
    if (!benefitProfile) return [];
    if (selectedFocus === 'overview') return benefitProfile.pillars;
    return [...benefitProfile.pillars].sort((a, b) =>
      a.id === selectedFocus ? -1 : b.id === selectedFocus ? 1 : 0
    );
  }, [benefitProfile, selectedFocus]);

  return (
    <aside className="analysis-panel" aria-label="Layout harmony report">
      <div className="analysis-header">
        <div className="analysis-title">Layout Harmony Report</div>
        <div className="analysis-subtitle">
          {hasAnalysis
            ? `${zoneResults.length} directional zones · ${
                state.scaleRatio > 0
                  ? `${(state.polygonArea * state.scaleRatio * state.scaleRatio).toFixed(0)} ${state.scaleUnit === 'meters' ? 'sq m' : 'sq ft'}`
                  : `${state.polygonArea.toFixed(0)} px²`
              }`
            : 'Outline the floor plan perimeter to view zone scores'}
        </div>

        {hasAnalysis && (
          <div className="mt-3">
            <label className="block text-[11.5px] font-medium text-slate-600 dark:text-zinc-300 mb-1">
              Buyer Priority Focus
            </label>
            <select
              value={selectedFocus}
              onChange={(e) => {
                const next = e.target.value as VastuFocusId;
                dispatch({ type: 'SET_FOCUS', focus: next });
                if (next !== 'overview') {
                  setExpandedPillarId(next);
                  setOverlaySubView('benefits');
                }
              }}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-zinc-900 text-xs font-medium text-slate-900 dark:text-zinc-100 outline-none focus:border-emerald-500 cursor-pointer"
            >
              {VASTU_FOCUS_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {activeTab === 'overlay' ? (
        <>
          {/* Score Ring */}
          <div className="score-ring-wrap">
            <div className="score-ring">
              <svg viewBox="0 0 64 64">
                <circle cx="32" cy="32" r="27" stroke="var(--border-bright)" strokeWidth="5" fill="none" />
                {hasAnalysis && (
                  <circle
                    cx="32"
                    cy="32"
                    r="27"
                    stroke={scoreColor}
                    strokeWidth="5"
                    fill="none"
                    strokeDasharray={dashArray}
                    strokeLinecap="round"
                    style={{ transition: 'stroke-dasharray 0.5s ease' }}
                  />
                )}
              </svg>
              <div className="score-ring-label">
                <span className="score-num">{hasAnalysis ? displayScore : '--'}</span>
                <span className="score-denom">%</span>
              </div>
            </div>
            <div className="score-meta">
              <div className="score-house">
                {hasAnalysis && benefitProfile ? benefitProfile.overallGrade : 'Awaiting Outline'}
              </div>
              <div className="score-address">
                {hasAnalysis
                  ? analysisSummary
                  : 'Complete the floor outline to calculate harmony across all 16 directional sectors.'}
              </div>
              {hasAnalysis && benefitProfile && (
                <div className="score-status">
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {benefitProfile.harmoniousZoneCount} / {benefitProfile.totalZoneCount} balanced
                  </span>
                </div>
              )}
            </div>
          </div>

          {hasAnalysis && (
            <div className="p-2 border-b border-slate-200/80 dark:border-white/[0.08]">
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200/80 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setOverlaySubView('benefits')}
                  className={`py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                    overlaySubView === 'benefits'
                      ? 'bg-white dark:bg-[#232329] text-slate-900 dark:text-zinc-100 shadow-xs font-semibold'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                  }`}
                >
                  Benefits
                </button>
                <button
                  type="button"
                  onClick={() => setOverlaySubView('zones')}
                  className={`py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                    overlaySubView === 'zones'
                      ? 'bg-white dark:bg-[#232329] text-slate-900 dark:text-zinc-100 shadow-xs font-semibold'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                  }`}
                >
                  16 Zones
                </button>
              </div>
            </div>
          )}

          <div className="zone-table-wrap">
            {!hasAnalysis ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                No geometry calculated yet. Trace the unit boundary on the canvas and click Finish Outline to view results.
              </div>
            ) : overlaySubView === 'benefits' && benefitProfile ? (
              <div className="p-3 space-y-2.5">
                {orderedPillars.map((pillar) => {
                  const isFocused = selectedFocus === pillar.id;
                  const isExpanded = isFocused || expandedPillarId === pillar.id;
                  const barColor =
                    pillar.supportScore >= 85
                      ? 'var(--good)'
                      : pillar.supportScore >= 70
                        ? 'var(--good-soft)'
                        : 'var(--warning)';

                  return (
                    <div
                      key={pillar.id}
                      onClick={() =>
                        setExpandedPillarId((prev) => (prev === pillar.id ? null : pillar.id))
                      }
                      className={`rounded-xl border p-3 cursor-pointer transition-colors ${
                        isFocused
                          ? 'border-emerald-500 bg-emerald-500/8'
                          : 'border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-zinc-900/60 hover:bg-slate-100/70 dark:hover:bg-zinc-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                          {pillar.label}
                        </span>
                        <span
                          className="text-xs font-semibold tabular-nums"
                          style={{ color: barColor }}
                        >
                          {pillar.supportScore}%
                        </span>
                      </div>

                      <div className="h-1.5 rounded-sm bg-slate-200 dark:bg-zinc-800 mt-2 overflow-hidden">
                        <div
                          className="h-full rounded-sm transition-all duration-300"
                          style={{
                            width: `${pillar.supportScore}%`,
                            background: barColor,
                          }}
                        />
                      </div>

                      <div className="text-[11.5px] text-slate-600 dark:text-zinc-300 mt-2 leading-snug">
                        {pillar.benefits[0]}
                      </div>

                      {isExpanded && (
                        <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 dark:border-white/10 space-y-1.5">
                          {pillar.benefits.slice(1).map((b, idx) => (
                            <div
                              key={idx}
                              className="flex items-start gap-1.5 text-[11.5px] text-slate-700 dark:text-zinc-200 leading-snug"
                            >
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                              <span>{b}</span>
                            </div>
                          ))}
                          {pillar.enhancementTips.length > 0 && (
                            <div className="text-[11.5px] text-emerald-700 dark:text-emerald-300 leading-snug pt-0.5">
                              <strong>Tip:</strong> {pillar.enhancementTips[0]}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-zinc-900/70 p-3 text-[11.5px] text-slate-600 dark:text-zinc-300 space-y-1.5 leading-snug">
                  <div>
                    <strong className="text-slate-900 dark:text-zinc-100">Center (Brahmasthan):</strong>{' '}
                    {benefitProfile.brahmasthan.isOpen ? 'Open & Balanced' : 'Active Hub'} (
                    {benefitProfile.brahmasthan.percentOfTotal}%)
                  </div>
                  <div>
                    <strong className="text-slate-900 dark:text-zinc-100">Main Entrance:</strong>{' '}
                    {benefitProfile.entrance.detected
                      ? `${benefitProfile.entrance.directionLabel} · ${benefitProfile.entrance.clientStatus}`
                      : 'Place Entrance in the Place Items tab'}
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="zone-table-header">
                  <span>Dir</span>
                  <span>Area</span>
                  <span>Score</span>
                  <span>Status</span>
                </div>
                {zoneResults.map((z, i) => {
                  const zDisp = getClientZoneDisplay(z.status);
                  return (
                    <div className="zone-row" key={i}>
                      <div className="zone-dir">{z.direction}</div>
                      <div className="zone-room">{z.areaPercent.toFixed(1)}%</div>
                      <div className="zone-score" style={{ color: zDisp.color }}>
                        {z.score.toFixed(1)}
                      </div>
                      <div>
                        <span className={`badge ${zDisp.badgeClass}`}>{zDisp.label}</span>
                      </div>
                    </div>
                  );
                })}
                <div className="p-3.5">
                  <button
                    type="button"
                    onClick={() => setIsGraphModalOpen(true)}
                    className="btn-report btn-report-secondary"
                  >
                    View Area Balance Chart
                  </button>
                </div>
              </>
            )}
          </div>

          <AreaAnalysisModal
            isOpen={isGraphModalOpen}
            onClose={() => setIsGraphModalOpen(false)}
            zoneResults={zoneResults}
            scaleUnit={state.scaleUnit}
          />
        </>
      ) : (
        <>
          <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/[0.08]">
            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
              Room & Feature Alignment
            </div>
            <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">
              Every placed fixture shows its directional zone and practical adjustment tips.
            </div>
          </div>

          <div className="zone-table-wrap">
            <div
              className="zone-table-header"
              style={{ gridTemplateColumns: '1fr 1fr 48px', padding: '8px 14px' }}
            >
              <span>Item</span>
              <span>Zone & Status</span>
              <span className="text-right">Remove</span>
            </div>
            {placedItems.length > 0 ? (
              placedItems.map((item) => {
                const conf = getClientPlacementDisplay(item.status);
                return (
                  <div
                    key={item.id}
                    className="zone-row"
                    style={{ gridTemplateColumns: '1fr 1fr 48px', padding: '10px 14px' }}
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate pr-2">
                      {item.type === 'Custom' ? item.customName || 'Custom Item' : item.type}
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap text-[11.5px]">
                        <span className="font-medium text-slate-700 dark:text-zinc-300">
                          {item.zone}
                        </span>
                        <span className="font-semibold" style={{ color: conf.color }}>
                          {conf.label}
                        </span>
                      </div>
                      {item.devta && (
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                          Sector: {item.devta}
                        </div>
                      )}
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => dispatch({ type: 'REMOVE_PLACED_ITEM', id: item.id })}
                        title="Remove item"
                        aria-label={`Remove ${item.type}`}
                        className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-500/10 dark:text-zinc-400 dark:hover:text-rose-400 transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                No items placed yet. Choose rooms or fixtures on the left panel and click inside the canvas.
              </div>
            )}
          </div>
        </>
      )}

      {/* Report & Sync Footer (Single primary emerald action, neutral secondary actions) */}
      <div className="report-footer space-y-2">
        {onSyncToInventory && (
          <button
            type="button"
            className="btn-report"
            onClick={onSyncToInventory}
            disabled={!hasAnalysis || isSyncingInventory}
          >
            {isSyncingInventory
              ? 'Saving Score...'
              : hasReturnTo
              ? `Save Score & Return to ${syncLabel || 'Listing'}`
              : `Save Card to ${syncLabel || 'Listing'}`}
          </button>
        )}

        {syncError && (
          <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/25 text-rose-700 dark:text-rose-300 text-[11.5px]">
            {syncError}
          </div>
        )}

        {syncSuccessUrl && (
          <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11.5px] flex items-center justify-between gap-2">
            <span className="font-semibold inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" /> Saved to listing
            </span>
            <a
              href={syncSuccessUrl}
              target="_blank"
              rel="noreferrer"
              className="font-semibold inline-flex items-center gap-1 underline"
            >
              Open <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className="btn-report btn-report-secondary"
            onClick={onDownloadReport}
            disabled={!hasAnalysis}
          >
            PDF Report
          </button>
          <button
            type="button"
            className="btn-report btn-report-secondary"
            onClick={onExportJSON}
            disabled={!hasAnalysis}
          >
            Export JSON
          </button>
        </div>
      </div>
    </aside>
  );
}
