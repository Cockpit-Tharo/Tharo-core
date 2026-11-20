'use client';

import React, { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Building2,
  Compass,
  Download,
  ExternalLink,
  PenTool,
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

  const isDeveloperOs = osMode === 'developer_os';
  const backUrl = isDeveloperOs ? '/?vertical=developer_os&tab=developer_os' : '/?vertical=broker_os&tab=broker_os';
  const backLabel = isDeveloperOs ? 'Back to Developer OS' : 'Back to Broker OS';
  const targetNoun = isDeveloperOs ? 'Project Unit' : 'Market Listing';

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

  const handleLoadTargetFloorPlan = () => {
    if (!selectedTarget?.floorPlanUrl) return;
    setUploadError(null);
    setSyncSuccessUrl(null);
    setSyncError(null);
    dispatch({
      type: 'LOAD_REMOTE_IMAGE',
      url: selectedTarget.floorPlanUrl,
      name: `${selectedTarget.code} Floor Plan`,
      clientName: selectedTarget.label,
      address: selectedTarget.subtitle,
      propertyType: isDeveloperOs ? 'Developer Unit' : 'Brokerage Listing',
    });
    setStudioMode('analysis');
  };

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
    const safeName = (selectedTarget?.code || state.imageName || 'vastuflow-analysis')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-');
    link.href = url;
    link.download = `${safeName}-vastu.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSyncToInventory = async () => {
    if (!isPhaseAtLeast(state.phase, Phase.ANALYZED)) return;
    if (!selectedTarget) {
      setSyncError(`Select a ${targetNoun} in the top studio bar first.`);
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
      setSyncSuccessUrl(resolvedUrl);
      setTargets((prev) =>
        prev.map((t) =>
          t.id === selectedTarget.id
            ? { ...t, complianceScore: res?.vastu?.complianceScore ?? compactPayload.harmonyOverview.overallSupportScore }
            : t
        )
      );
    } catch (err: unknown) {
      setSyncError(err instanceof Error ? err.message : 'Failed to sync Vastu compliance card.');
    } finally {
      setIsSyncingInventory(false);
    }
  };

  const hasSavedFloorPlan = Boolean(selectedTarget?.floorPlanUrl);
  const projectModalKey = `${selectedTarget?.id || 'none'}-${state.projectInfo.clientName}-${state.projectInfo.address}`;

  return (
    <div ref={workspaceRef} className="vastuflow-root">
      {/* ── Top Tharo OS Studio Bar ── */}
      <header
        data-testid="vastu-studio-bar"
        className="h-[52px] shrink-0 bg-[#1C1A15] text-[#FAFAF8] px-3 sm:px-5 flex items-center justify-between gap-3 border-b border-[#B8860B]/35 z-20"
      >
        {/* Left: Back to OS + Brand Pill */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => router.push(backUrl)}
            data-testid="vastu-back-btn"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/18 text-white text-[11px] font-medium transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{backLabel}</span>
            <span className="sm:hidden">Back</span>
          </button>

          <div className="hidden md:flex items-center gap-2 pl-2 border-l border-white/15 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#B8860B]/20 text-[#FDE68A] border border-[#B8860B]/40 text-[10px] font-semibold tracking-wide shrink-0">
              <Building2 className="w-3 h-3" />
              {isDeveloperOs ? 'Developer OS' : 'Broker OS'}
            </span>
            <span className="text-[12px] font-semibold tracking-tight text-white/95 truncate">
              VastuFlow Studio
            </span>
          </div>
        </div>

        {/* Center: Inventory / Listing Target Picker */}
        <div className="flex items-center gap-2 min-w-0 flex-1 max-w-xl justify-center">
          <div className="flex items-center gap-1.5 bg-white/8 border border-white/15 rounded-lg px-2 py-1 min-w-0 flex-1">
            <span className="text-[10px] uppercase tracking-wider text-amber-300/90 font-semibold shrink-0 hidden sm:inline">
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
              className="bg-transparent text-white text-[11px] font-medium outline-none min-w-0 flex-1 truncate cursor-pointer"
            >
              {isLoadingTargets ? (
                <option value="" className="text-slate-900">
                  Loading portfolio...
                </option>
              ) : targets.length === 0 ? (
                <option value="" className="text-slate-900">
                  No units/listings found
                </option>
              ) : (
                targets.map((t) => (
                  <option key={t.id} value={t.id} className="text-slate-900">
                    {t.label} · {t.code}
                    {typeof t.complianceScore === 'number' ? ` (${t.complianceScore}%)` : ''}
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              onClick={() => void loadTargets()}
              title="Refresh portfolio targets"
              className="p-1 text-white/70 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3 h-3 ${isLoadingTargets ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {hasSavedFloorPlan && (
            <button
              type="button"
              onClick={handleLoadTargetFloorPlan}
              data-testid="vastu-load-plan-btn"
              className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#B8860B] hover:bg-[#D4A017] text-white text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
            >
              <Download className="w-3 h-3" />
              Load Saved Plan
            </button>
          )}

          {selectedTarget?.publicUrl && (
            <a
              href={selectedTarget.publicUrl}
              target="_blank"
              rel="noreferrer"
              title="Preview public micro-listing data card"
              className="hidden xl:inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-amber-200 text-[11px] font-medium transition-colors shrink-0"
            >
              <ExternalLink className="w-3 h-3" />
              /p/ Card
            </a>
          )}
        </div>

        {/* Right: Mode Toggle + Project Info */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center rounded-lg bg-white/10 p-0.5 border border-white/15">
            <button
              type="button"
              onClick={() => setStudioMode('analysis')}
              data-testid="vastu-mode-analysis-btn"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                studioMode === 'analysis'
                  ? 'bg-[#B8860B] text-white shadow-xs'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Analyse Floor Plan</span>
              <span className="sm:hidden">Analyse</span>
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('map-builder')}
              data-testid="vastu-mode-builder-btn"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                studioMode === 'map-builder'
                  ? 'bg-[#B8860B] text-white shadow-xs'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Make Project</span>
              <span className="sm:hidden">Builder</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsProjectModalOpen(true)}
            title="Report metadata & project info"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-white/90 text-[11px] font-medium transition-colors cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Details</span>
          </button>
        </div>
      </header>

      {(isUploadingPlan || uploadError) && (
        <div
          className={`px-4 py-1.5 text-[11px] font-medium flex items-center justify-between ${
            uploadError ? 'bg-[#FCEAEA] text-[#A83232]' : 'bg-[#FDF5E0] text-[#8C6505]'
          }`}
        >
          <span>{uploadError || 'Converting floor plan document for Vastu geometry tracing...'}</span>
          {uploadError && (
            <button
              type="button"
              onClick={() => setUploadError(null)}
              className="underline text-[10px] font-semibold cursor-pointer"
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

      {/* ── Main Content Area ── */}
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
              syncLabel={selectedTarget ? `${selectedTarget.code}` : targetNoun}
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
  );
}
