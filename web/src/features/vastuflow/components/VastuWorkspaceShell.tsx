'use client';

import React, { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MotionConfig } from 'framer-motion';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  RefreshCw,
  Settings2,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { Phase, isPhaseAtLeast } from '@/features/vastuflow/state/phase';
import { createEmptyProject, projectReducer } from '@/features/vastuflow/state/project-state';
import { computePolygonArea } from '@/features/vastuflow/core/geometry/polygon';
import { Point } from '@/features/vastuflow/core/geometry/types';
import { computeLifeBenefitProfile } from '@/features/vastuflow/core/vastu/benefits';
import { buildCompactVastuPayload, buildFullVastuExportJSON } from '@/features/vastuflow/lib/export-json';
import { generateReport } from '@/features/vastuflow/lib/pdf-export';
import { pdfToImageUrl } from '@/features/vastuflow/lib/pdf-to-image';
import StepBar from './StepBar';
import ToolPanel from './ToolPanel';
import CanvasArea from './CanvasArea';
import AnalysisPanel from './AnalysisPanel';
import ProjectInfoModal from './ProjectInfoModal';
import MapBuilder, { MapFurniture, MapText, MapWall } from './map-builder/MapBuilder';
import '@/features/vastuflow/styles/vastuflow.css';
import '@/features/vastuflow/styles/map-builder.css';

export interface VastuTargetOption {
  id: string;
  targetType: 'unit' | 'property';
  code: string;
  label: string;
  subtitle: string;
  projectName?: string;
  projectSlug?: string;
  floorPlanUrl?: string;
  complianceScore?: number | null;
  publicUrl: string;
}

export interface VastuWorkspaceShellProps {
  osMode: 'developer_os' | 'broker_os';
  initialMode?: 'analysis' | 'map-builder';
  initialTargetId?: string;
  autoLoadPlan?: boolean;
  returnTo?: string;
}

function formatBytesLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'Digital Plan';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function VastuWorkspaceShell({
  osMode,
  initialMode = 'analysis',
  initialTargetId = '',
  autoLoadPlan = false,
  returnTo = '',
}: VastuWorkspaceShellProps) {
  const router = useRouter();
  const [state, dispatch] = useReducer(projectReducer, undefined, createEmptyProject);
  const [studioMode, setStudioMode] = useState<'analysis' | 'map-builder'>(initialMode);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [isUploadingPlan, setIsUploadingPlan] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [targets, setTargets] = useState<VastuTargetOption[]>([]);
  const [isLoadingTargets, setIsLoadingTargets] = useState(true);
  const [selectedTargetId, setSelectedTargetId] = useState<string>(initialTargetId);

  const [isSyncingInventory, setIsSyncingInventory] = useState(false);
  const [syncSuccessUrl, setSyncSuccessUrl] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const autoLoadedRef = useRef(false);

  const isDeveloperOs = osMode === 'developer_os';
  const safeReturnTo =
    returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '';
  const backUrl =
    safeReturnTo ||
    (isDeveloperOs ? '/?vertical=developer_os&tab=developer_os' : '/?vertical=broker_os&tab=broker_os');
  const backLabel = safeReturnTo
    ? 'Listing Form'
    : isDeveloperOs
    ? 'Developer OS'
    : 'Channel Partner OS';
  const targetNoun = isDeveloperOs ? 'Unit' : 'Property';

  // Inherit system or app theme seamlessly (zero internal theme switch)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const applyTheme = () => {
      const saved = window.localStorage.getItem('tharo_theme');
      const prefersDark =
        saved === 'dark' ||
        (!saved && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.classList.toggle('dark', prefersDark);
    };

    applyTheme();
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    window.addEventListener('storage', applyTheme);
    mql.addEventListener('change', applyTheme);
    return () => {
      window.removeEventListener('storage', applyTheme);
      mql.removeEventListener('change', applyTheme);
    };
  }, []);

  const applyTargetsList = useCallback((list: VastuTargetOption[]) => {
    setTargets(list);
    setSelectedTargetId((prev) => {
      if (prev && list.some((t) => t.id === prev || t.code === prev)) {
        const match = list.find((t) => t.id === prev || t.code === prev);
        return match ? match.id : prev;
      }
      if (initialTargetId) {
        const initMatch = list.find((t) => t.id === initialTargetId || t.code === initialTargetId);
        if (initMatch) return initMatch.id;
      }
      return list[0]?.id || '';
    });
  }, [initialTargetId]);

  const loadTargets = useCallback(async () => {
    setIsLoadingTargets(true);
    try {
      const res = await apiClient(`/api/real-estate/vastu/targets?vertical=${encodeURIComponent(osMode)}`);
      const list = Array.isArray(res?.targets) ? (res.targets as VastuTargetOption[]) : [];
      applyTargetsList(list);
    } catch {
      setTargets([]);
    } finally {
      setIsLoadingTargets(false);
    }
  }, [osMode, applyTargetsList]);

  useEffect(() => {
    let cancelled = false;
    apiClient(`/api/real-estate/vastu/targets?vertical=${encodeURIComponent(osMode)}`)
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.targets) ? (res.targets as VastuTargetOption[]) : [];
        applyTargetsList(list);
      })
      .catch(() => {
        if (!cancelled) setTargets([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingTargets(false);
      });
    return () => {
      cancelled = true;
    };
  }, [osMode, applyTargetsList]);

  const selectedTarget = targets.find((t) => t.id === selectedTargetId) || null;

  const handleLoadFile = useCallback(async (file: File) => {
    setUploadError(null);
    setSyncSuccessUrl(null);
    setSyncError(null);
    setIsUploadingPlan(true);

    try {
      let dataUrl: string;
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        dataUrl = await pdfToImageUrl(file);
      } else {
        dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Could not read the selected image file.'));
          reader.readAsDataURL(file);
        });
      }

      if (!dataUrl) {
        throw new Error('Selected file could not be decoded.');
      }

      if (state.phase !== Phase.IDLE) {
        dispatch({ type: 'RESET' });
      }
      dispatch({
        type: 'LOAD_REMOTE_IMAGE',
        url: dataUrl,
        name: file.name,
        size: formatBytesLabel(file.size),
        clientName: selectedTarget?.label || state.projectInfo.clientName || '',
        address: selectedTarget?.subtitle || state.projectInfo.address || '',
        propertyType: isDeveloperOs ? 'Developer Unit' : 'Brokerage Listing',
      });
      setStudioMode('analysis');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load floor plan file.';
      setUploadError(msg);
    } finally {
      setIsUploadingPlan(false);
    }
  }, [isDeveloperOs, selectedTarget, state.phase, state.projectInfo.address, state.projectInfo.clientName]);

  const handleLoadTargetFloorPlan = useCallback(async () => {
    if (!selectedTarget?.floorPlanUrl) return;
    setUploadError(null);
    setSyncSuccessUrl(null);
    setSyncError(null);
    const planUrl = selectedTarget.floorPlanUrl;
    if (/\.pdf($|\?)/i.test(planUrl)) {
      setIsUploadingPlan(true);
      try {
        const resp = await fetch(planUrl);
        if (!resp.ok) throw new Error('Could not load saved PDF floor plan');
        const blob = await resp.blob();
        const file = new File([blob], `${selectedTarget.code || 'floor-plan'}.pdf`, {
          type: 'application/pdf',
        });
        await handleLoadFile(file);
        return;
      } catch (err: unknown) {
        setUploadError(err instanceof Error ? err.message : 'Failed to load PDF floor plan');
      } finally {
        setIsUploadingPlan(false);
      }
      return;
    }

    dispatch({
      type: 'LOAD_REMOTE_IMAGE',
      url: planUrl,
      name: `${selectedTarget.code} Floor Plan`,
      clientName: selectedTarget.label,
      address: selectedTarget.subtitle,
      propertyType: isDeveloperOs ? 'Developer Unit' : 'Brokerage Listing',
    });
    setStudioMode('analysis');
  }, [handleLoadFile, isDeveloperOs, selectedTarget]);

  useEffect(() => {
    if (!autoLoadPlan || autoLoadedRef.current) return;
    if (isLoadingTargets || !selectedTarget?.floorPlanUrl) return;
    if (state.phase !== Phase.IDLE) return;
    autoLoadedRef.current = true;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void handleLoadTargetFloorPlan();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [autoLoadPlan, handleLoadTargetFloorPlan, isLoadingTargets, selectedTarget, state.phase]);

  const handleCanvasClick = useCallback(
    (p: Point) => {
      if (state.phase === Phase.ALIGNED && state.scaleDrawing) {
        dispatch({ type: 'SET_SCALE_POINT', point: p });
        return;
      }
      if (state.phase === Phase.TRACING && !state.polygonClosed) {
        dispatch({ type: 'ADD_VERTEX', point: p });
      }
    },
    [state.phase, state.polygonClosed, state.scaleDrawing]
  );

  const handleMapAnalyze = useCallback(
    (polygon: Point[], walls: MapWall[], furniture: MapFurniture[], texts: MapText[]) => {
      dispatch({ type: 'SKIP_TO_TRACE', walls, furniture, texts });
      polygon.forEach((pt) => dispatch({ type: 'ADD_VERTEX', point: pt }));
      if (polygon.length >= 3) {
        dispatch({ type: 'CLOSE_POLYGON' });
      }
      setSyncSuccessUrl(null);
      setSyncError(null);
      setStudioMode('analysis');
    },
    []
  );

  const handleDownloadReport = async () => {
    if (!isPhaseAtLeast(state.phase, Phase.ANALYZED)) return;
    const svgEl = workspaceRef.current?.querySelector('.canvas-area svg') as SVGSVGElement | null;
    if (!svgEl) return;

    const profile = computeLifeBenefitProfile(state);
    const scaleSq = state.scaleRatio > 0 ? state.scaleRatio * state.scaleRatio : 0;

    await generateReport({
      floorPlan: {
        name: state.projectInfo.clientName || selectedTarget?.label || state.imageName || 'Floor Plan',
        type: state.projectInfo.propertyType || 'Residential',
        location: state.projectInfo.address || selectedTarget?.subtitle || 'Tharo Real Estate OS',
        fileName: state.imageName || 'floor-plan',
        fileSize: state.imageSize || 'Digital Plan',
        imageUrl: state.image,
        clientName: state.projectInfo.clientName || selectedTarget?.label || 'Property Buyer',
        consultantName:
          state.projectInfo.consultantName ||
          (isDeveloperOs ? 'Developer Sales & Design Team' : 'Principal Brokerage Advisory'),
      },
      analysis: {
        overallScore: profile.overallSupportScore,
        evaluations: state.zoneResults.map((z) => ({
          direction: z.direction,
          roomType: z.direction,
          roomLabel: z.direction,
          score: z.score,
          areaPercent: z.areaPercent,
          status: z.status,
          remark: z.remark,
        })),
        placedItems: state.placedItems.map((item) => ({
          id: item.id,
          type: item.type,
          customName: item.customName,
          zone: item.zone,
          devta: item.devta,
          status: item.status,
        })),
        sectorOverlaps: state.sectorOverlaps,
        deviationCount: state.deviationCount,
        summary: state.analysisSummary,
        zoneResults: state.zoneResults.map((z) => ({
          direction: z.direction,
          areaReal: scaleSq > 0 ? z.areaPixel * scaleSq : z.areaPixel,
        })),
        devtaAreas: state.devtaZones.map((dz) => ({
          name: dz.devta,
          type: dz.type,
          areaReal:
            dz.polygons.reduce((acc, p) => acc + computePolygonArea(p), 0) * (scaleSq > 0 ? scaleSq : 1),
        })),
        lifeBenefits: profile,
      },
      generatedAt: new Date().toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }),
      svgElement: svgEl,
    });
  };

  const handleExportJSON = () => {
    if (!isPhaseAtLeast(state.phase, Phase.ANALYZED)) return;
    const exportPayload = buildFullVastuExportJSON(state);
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = (selectedTarget?.code || state.imageName || 'floor-plan-analysis')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-');
    link.href = url;
    link.download = `${safeName}-layout.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSyncToInventory = async () => {
    if (!isPhaseAtLeast(state.phase, Phase.ANALYZED)) return;
    if (!selectedTarget) {
      setSyncError(`Select a ${targetNoun.toLowerCase()} in the toolbar first`);
      return;
    }

    setSyncError(null);
    setSyncSuccessUrl(null);
    setIsSyncingInventory(true);

    try {
      const compactPayload = buildCompactVastuPayload(state);
      const fullSnapshot = buildFullVastuExportJSON(state);
      const floorPlanDataUrl =
        state.image && state.image.startsWith('data:image/') && state.image.length < 1500000
          ? state.image
          : selectedTarget.floorPlanUrl;
      const res = await apiClient('/api/real-estate/vastu/sync', {
        method: 'POST',
        body: JSON.stringify({
          targetType: selectedTarget.targetType,
          targetId: selectedTarget.id,
          vertical: osMode,
          ...(floorPlanDataUrl ? { floorPlanDataUrl } : {}),
          compactPayload,
          fullSnapshot,
        }),
      });

      const resolvedUrl = res?.publicUrl || selectedTarget.publicUrl;
      const savedScore =
        res?.vastu?.complianceScore ?? compactPayload.harmonyOverview.overallSupportScore;
      setSyncSuccessUrl(resolvedUrl);
      setTargets((prev) =>
        prev.map((t) =>
          t.id === selectedTarget.id
            ? { ...t, complianceScore: savedScore }
            : t
        )
      );

      if (safeReturnTo && typeof window !== 'undefined') {
        const dest = new URL(safeReturnTo, window.location.origin);
        dest.searchParams.set('vastuSynced', '1');
        if (typeof savedScore === 'number') {
          dest.searchParams.set('vastuScore', String(savedScore));
        }
        router.push(`${dest.pathname}${dest.search}`);
      }
    } catch (err: unknown) {
      setSyncError(err instanceof Error ? err.message : 'Failed to save layout score');
    } finally {
      setIsSyncingInventory(false);
    }
  };

  const hasSavedFloorPlan = Boolean(selectedTarget?.floorPlanUrl);
  const projectModalKey = `${selectedTarget?.id || 'none'}-${state.projectInfo.clientName}-${state.projectInfo.address}`;

  return (
    <MotionConfig reducedMotion="user">
      <div ref={workspaceRef} className="vastuflow-root">
        {/* ── Unified macOS Tahoe Functional Header Toolbar ── */}
        <header
          data-testid="vastu-studio-bar"
          className="h-[52px] shrink-0 bg-white/85 dark:bg-[#121216]/85 backdrop-blur-xl text-slate-900 dark:text-zinc-100 px-3 sm:px-5 flex items-center justify-between gap-3 border-b border-slate-200/80 dark:border-white/[0.08] z-20"
        >
          {/* Leading: Back Chevron + Concise Window Title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => router.push(backUrl)}
              data-testid="vastu-back-btn"
              aria-label={`Return to ${backLabel}`}
              title={`Return to ${backLabel}`}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-100/90 hover:bg-slate-200/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <h1 className="text-[14px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
              Floor Plan Studio
            </h1>
          </div>

          {/* Center: Unit / Property Target Selector + Contextual Document Actions */}
          <div className="flex items-center gap-2 min-w-0 flex-1 max-w-xl justify-center">
            <div className="flex items-center gap-2 bg-slate-100/80 dark:bg-[#1c1c22] border border-slate-200/90 dark:border-white/10 rounded-lg px-2.5 h-8 min-w-0 flex-1">
              <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 shrink-0 hidden sm:inline">
                {targetNoun}:
              </span>
              <select
                aria-label={`Select ${targetNoun}`}
                data-testid="vastu-target-select"
                value={selectedTargetId}
                disabled={isLoadingTargets || targets.length === 0}
                onChange={(e) => {
                  setSelectedTargetId(e.target.value);
                  setSyncSuccessUrl(null);
                  setSyncError(null);
                }}
                className="bg-transparent text-slate-900 dark:text-zinc-100 text-[12px] font-medium outline-none min-w-0 flex-1 truncate cursor-pointer"
              >
                {isLoadingTargets ? (
                  <option value="" className="bg-white dark:bg-[#18181d] text-slate-900 dark:text-zinc-100">
                    Loading portfolio
                  </option>
                ) : targets.length === 0 ? (
                  <option value="" className="bg-white dark:bg-[#18181d] text-slate-900 dark:text-zinc-100">
                    No units or properties found
                  </option>
                ) : (
                  targets.map((t) => (
                    <option
                      key={t.id}
                      value={t.id}
                      className="bg-white dark:bg-[#18181d] text-slate-900 dark:text-zinc-100"
                    >
                      {t.label} / {t.code}
                      {typeof t.complianceScore === 'number' ? ` (${t.complianceScore}%)` : ''}
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                onClick={() => void loadTargets()}
                title="Refresh list"
                aria-label="Refresh portfolio list"
                className="inline-flex items-center justify-center w-6 h-6 rounded-md text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100 transition-colors cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingTargets ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {hasSavedFloorPlan && (
              <button
                type="button"
                onClick={handleLoadTargetFloorPlan}
                data-testid="vastu-load-plan-btn"
                className="hidden lg:inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-100 text-[12px] font-medium transition-colors cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Load Plan
              </button>
            )}

            {selectedTarget?.publicUrl && (
              <a
                href={selectedTarget.publicUrl}
                target="_blank"
                rel="noreferrer"
                title="Open public card"
                className="hidden xl:inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-[12px] font-medium transition-colors shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Public Card
              </a>
            )}
          </div>

          {/* Trailing: Uniform Text Segmented Switch + Project Details */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              role="tablist"
              aria-label="Studio workspace mode"
              className="grid grid-cols-2 items-center rounded-xl bg-slate-100/90 dark:bg-white/[0.08] p-0.5 border border-slate-200/80 dark:border-white/[0.1]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={studioMode === 'analysis'}
                onClick={() => setStudioMode('analysis')}
                data-testid="vastu-mode-analysis-btn"
                className={`px-3 h-7 rounded-lg text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  studioMode === 'analysis'
                    ? 'bg-white dark:bg-[#232329] text-slate-900 dark:text-zinc-100 shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                Check Plan
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={studioMode === 'map-builder'}
                onClick={() => setStudioMode('map-builder')}
                data-testid="vastu-mode-builder-btn"
                className={`px-3 h-7 rounded-lg text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  studioMode === 'map-builder'
                    ? 'bg-white dark:bg-[#232329] text-slate-900 dark:text-zinc-100 shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                Draw Map
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsProjectModalOpen(true)}
              title="Project and report details"
              className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-[12px] font-medium transition-colors cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Details</span>
            </button>
          </div>
        </header>

        {(isUploadingPlan || uploadError) && (
          <div
            className={`px-4 py-2 text-[12px] font-medium flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 ${
              uploadError
                ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
            }`}
          >
            <span>{uploadError || 'Preparing floor plan document for geometry tracing'}</span>
            {uploadError && (
              <button
                type="button"
                onClick={() => setUploadError(null)}
                className="text-[12px] font-semibold underline cursor-pointer"
              >
                Dismiss
              </button>
            )}
          </div>
        )}

        {/* Hidden File Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf,.pdf"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleLoadFile(f);
            e.target.value = '';
          }}
        />

        {/* ── Main Workspace Content ── */}
        {studioMode === 'map-builder' ? (
          <MapBuilder
            onExit={() => setStudioMode('analysis')}
            onAnalyze={handleMapAnalyze}
          />
        ) : (
          <>
            <StepBar phase={state.phase} />
            <div className="workspace">
              <ToolPanel
                state={state}
                dispatch={dispatch}
                onFileSelect={() => fileInputRef.current?.click()}
                onFileDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) void handleLoadFile(dropped);
                }}
                onStartTracing={() => dispatch({ type: 'START_TRACING' })}
              />
              <CanvasArea state={state} dispatch={dispatch} onCanvasClick={handleCanvasClick} />
              <AnalysisPanel
                state={state}
                dispatch={dispatch}
                onDownloadReport={() => void handleDownloadReport()}
                onExportJSON={handleExportJSON}
                onSyncToInventory={() => void handleSyncToInventory()}
                isSyncingInventory={isSyncingInventory}
                syncSuccessUrl={syncSuccessUrl}
                syncError={syncError}
                syncLabel={selectedTarget ? selectedTarget.code : targetNoun}
                hasReturnTo={Boolean(safeReturnTo)}
              />
            </div>
          </>
        )}

        <ProjectInfoModal
          key={projectModalKey}
          isOpen={isProjectModalOpen}
          onClose={() => setIsProjectModalOpen(false)}
          currentInfo={state.projectInfo}
          onSave={(info) => dispatch({ type: 'SET_PROJECT_INFO', info })}
        />
      </div>
    </MotionConfig>
  );
}
