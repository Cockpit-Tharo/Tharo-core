'use client';

import React from 'react';
import {
  AlertTriangle,
  Check,
  Crop,
  RotateCcw,
  Ruler,
  SkipForward,
  Undo2,
  Upload,
} from 'lucide-react';
import { ProjectState, ProjectAction } from '@/features/vastuflow/state/project-state';
import { Phase, isPhaseAtLeast } from '@/features/vastuflow/state/phase';
import PlacementPanel from './PlacementPanel';

interface ToolPanelProps {
  state: ProjectState;
  dispatch: React.Dispatch<ProjectAction>;
  onFileSelect?: () => void;
  onFileDrop?: (e: React.DragEvent) => void;
  onStartTracing?: () => void;
}

export default function ToolPanel({
  state,
  dispatch,
  onFileSelect,
  onFileDrop,
  onStartTracing,
}: ToolPanelProps) {
  const {
    phase,
    imageName,
    imageSize,
    rotation,
    scaleRatio,
    polygon,
    polygonValid,
    validationError,
    activeTab,
  } = state;

  return (
    <aside className="tool-panel" aria-label="Floor plan tools">
      {/* Floor Plan Upload */}
      <div className="panel-section">
        <div className="panel-section-title">Floor Plan</div>
        {imageName ? (
          <div className="upload-success">
            <div className="upload-thumb">
              {state.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={state.image}
                  alt="Loaded floor plan"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Upload className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="upload-name truncate">{imageName}</div>
              <div className="upload-meta">{imageSize}</div>
              <div className="status-loaded">
                <Check className="w-3.5 h-3.5" />
                <span>Ready</span>
              </div>
            </div>
          </div>
        ) : (
          <div
            className="upload-dropzone"
            onClick={onFileSelect}
            onDrop={onFileDrop}
            onDragOver={(e) => e.preventDefault()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onFileSelect?.();
              }
            }}
          >
            <Upload className="w-5 h-5 mx-auto mb-2 text-emerald-600 dark:text-emerald-400" />
            <p className="font-medium text-slate-700 dark:text-zinc-200">
              Drop floor plan or <span className="text-emerald-600 dark:text-emerald-400 font-semibold">browse</span>
            </p>
            <span className="block text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
              JPG, PNG, or PDF. You can also trace directly on canvas
            </span>
          </div>
        )}

        {phase === Phase.IDLE && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onStartTracing}
            style={{ marginTop: 10 }}
          >
            <SkipForward className="w-3.5 h-3.5" />
            Skip to Tracing
          </button>
        )}
      </div>

      {/* Alignment (IMAGE_LOADED) */}
      {phase === Phase.IMAGE_LOADED && (
        <div className="panel-section active-section">
          <div className="panel-section-title">Orient Floor Plan</div>
          <div className="trace-hint">
            Align <strong>North toward the top</strong> of the canvas before setting size or tracing walls.
          </div>

          {!state.cropMode ? (
            <>
              <div className="info-row">
                <span className="info-label">Rotation</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min="0"
                    max="360"
                    step="0.5"
                    aria-label="Rotation angle in degrees"
                    value={(rotation ?? 0).toFixed(1)}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (Number.isFinite(v)) {
                        dispatch({ type: 'SET_ROTATION', degrees: Math.max(0, Math.min(360, v)) });
                      }
                    }}
                    className="w-14 px-2 py-1 rounded-md border border-slate-200 dark:border-white/12 bg-white dark:bg-zinc-900 text-xs text-right tabular-nums text-slate-900 dark:text-zinc-100"
                  />
                  <span className="text-xs text-slate-500 dark:text-zinc-400">deg</span>
                </div>
              </div>

              <input
                type="range"
                min="0"
                max="360"
                step="0.5"
                aria-label="Rotate floor plan"
                value={rotation ?? 0}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) dispatch({ type: 'SET_ROTATION', degrees: v });
                }}
                className="w-full h-1.5 mb-3"
              />

              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => dispatch({ type: 'START_CROP' })}
              >
                <Crop className="w-3.5 h-3.5" />
                Crop Margins
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => dispatch({ type: 'CONFIRM_ALIGNMENT' })}
              >
                <Check className="w-3.5 h-3.5" />
                Confirm Orientation
              </button>
            </>
          ) : (
            <>
              <div className="trace-hint">
                <strong>Drag</strong> across the canvas to select the floor plan bounds, then apply.
              </div>

              {state.cropRect && state.cropRect.w > 4 && state.cropRect.h > 4 && (
                <div className="info-row">
                  <span className="info-label">Selection</span>
                  <span className="info-value">
                    {Math.round(state.cropRect.w)} x {Math.round(state.cropRect.h)} px
                  </span>
                </div>
              )}

              <button
                type="button"
                className="btn btn-primary"
                disabled={!state.cropRect || state.cropRect.w < 8 || state.cropRect.h < 8}
                onClick={() => {
                  if (!state.image || !state.cropRect) return;
                  const img = new window.Image();
                  img.onload = () => {
                    const r = state.cropRect!;
                    const SVG_W = 840;
                    const SVG_H = 800;
                    const imgW = img.naturalWidth;
                    const imgH = img.naturalHeight;

                    const scale = Math.min(SVG_W / imgW, SVG_H / imgH);
                    const rendW = imgW * scale;
                    const rendH = imgH * scale;
                    const xOff = (SVG_W - rendW) / 2;
                    const yOff = (SVG_H - rendH) / 2;

                    const srcX = Math.max(0, (r.x - xOff) / scale);
                    const srcY = Math.max(0, (r.y - yOff) / scale);
                    const srcW = Math.min(r.w / scale, imgW - srcX);
                    const srcH = Math.min(r.h / scale, imgH - srcY);

                    if (srcW < 2 || srcH < 2) return;

                    const canvas = document.createElement('canvas');
                    canvas.width = Math.round(srcW);
                    canvas.height = Math.round(srcH);
                    const ctx = canvas.getContext('2d')!;
                    ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, canvas.width, canvas.height);
                    const url = canvas.toDataURL('image/png');
                    dispatch({ type: 'APPLY_CROP', url });
                  };
                  img.src = state.image;
                }}
              >
                <Check className="w-3.5 h-3.5" />
                Apply Crop
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => dispatch({ type: 'CANCEL_CROP' })}
              >
                Cancel
              </button>
            </>
          )}
        </div>
      )}

      {/* Scale Setup (ALIGNED) */}
      {phase === Phase.ALIGNED && (
        <div className="panel-section active-section">
          <div className="panel-section-title">Scale Reference (Optional)</div>
          <div className="trace-hint">
            Measure any known wall length to display exact room area. Directional Vastu checks work without scale too.
          </div>

          {!state.scaleDrawing && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => dispatch({ type: 'START_TRACING' })}
            >
              <SkipForward className="w-3.5 h-3.5" />
              Skip to Outline Flat
            </button>
          )}

          {!state.scaleLineStart && !state.scaleLineEnd && !state.scaleDrawing && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => dispatch({ type: 'START_SCALE_DRAW' })}
            >
              <Ruler className="w-3.5 h-3.5" />
              Measure Wall Length
            </button>
          )}

          {state.scaleDrawing && !state.scaleLineStart && (
            <div className="trace-hint">
              Click the <strong>start corner</strong> of a wall on the canvas.
            </div>
          )}
          {state.scaleDrawing && state.scaleLineStart && !state.scaleLineEnd && (
            <div className="trace-hint">
              Click the <strong>end corner</strong> of that wall.
            </div>
          )}

          {state.scaleLineStart && state.scaleLineEnd && state.scalePixelDistance > 0 && (
            <>
              <div className="info-row" style={{ marginTop: 10 }}>
                <span className="info-label">Measured Length</span>
                <span className="info-value">{state.scalePixelDistance.toFixed(0)} px</span>
              </div>

              <div className="mt-2">
                <label className="block text-[11.5px] font-medium text-slate-600 dark:text-zinc-300 mb-1.5">
                  Actual Wall Dimension
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0.01"
                    step="0.1"
                    value={state.scaleRealDistance || ''}
                    placeholder="e.g. 10"
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      dispatch({ type: 'SET_REAL_DISTANCE', distance: Number.isFinite(v) ? v : 0 });
                    }}
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-zinc-900 text-xs text-slate-900 dark:text-zinc-100"
                  />
                  <select
                    value={state.scaleUnit}
                    onChange={(e) =>
                      dispatch({ type: 'SET_SCALE_UNIT', unit: e.target.value as 'feet' | 'meters' })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-zinc-900 text-xs text-slate-900 dark:text-zinc-100 cursor-pointer"
                  >
                    <option value="feet">Feet</option>
                    <option value="meters">Meters</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => dispatch({ type: 'CLEAR_SCALE_LINE' })}
              >
                <Undo2 className="w-3.5 h-3.5" />
                Remeasure Wall
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={state.scaleRealDistance <= 0}
                onClick={() => dispatch({ type: 'CONFIRM_SCALE' })}
              >
                Save Scale and Continue
              </button>
            </>
          )}
        </div>
      )}

      {/* Scaled Ready */}
      {phase === Phase.SCALED && (
        <div className="panel-section active-section">
          <div className="panel-section-title">Outline Boundary</div>
          <div className="trace-hint">
            Wall scale saved. Trace the outer perimeter corners of the unit to compute zones.
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => dispatch({ type: 'START_TRACING' })}
          >
            Start Outlining
          </button>
        </div>
      )}

      {/* Tracing Active */}
      {phase === Phase.TRACING && (
        <div className="panel-section active-section">
          <div className="panel-section-title">Outline Perimeter</div>
          <div className="point-badge">
            {polygon.length} {polygon.length === 1 ? 'corner marked' : 'corners marked'}
          </div>
          <div className="trace-hint">
            Click each outer wall corner around the unit.
            <div className="mt-1.5 text-[11px] text-slate-600 dark:text-zinc-300">
              {polygon.length < 3
                ? 'Mark at least 3 corners to close the boundary.'
                : 'Ready to compute zones when finished.'}
            </div>
          </div>

          {!polygonValid && validationError && (
            <div className="trace-hint border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}

          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => dispatch({ type: 'UNDO_VERTEX' })}
            disabled={polygon.length === 0}
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo Last Corner
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => dispatch({ type: 'CLOSE_POLYGON' })}
            disabled={polygon.length < 3}
          >
            <Check className="w-3.5 h-3.5" />
            Finish Outline
          </button>
        </div>
      )}

      {/* Analysis Tabs: Overlay & Items */}
      {isPhaseAtLeast(phase, Phase.ANALYZED) && (
        <>
          <div className="p-2 border-b border-slate-200/80 dark:border-white/[0.08]">
            <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200/80 dark:border-white/[0.08]">
              <button
                type="button"
                className={`py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                  activeTab === 'overlay'
                    ? 'bg-white dark:bg-[#232329] text-slate-900 dark:text-zinc-100 shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
                onClick={() => dispatch({ type: 'SET_ACTIVE_TAB', tab: 'overlay' })}
              >
                Overlay
              </button>
              <button
                type="button"
                className={`py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                  activeTab === 'items'
                    ? 'bg-white dark:bg-[#232329] text-slate-900 dark:text-zinc-100 shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
                onClick={() => dispatch({ type: 'SET_ACTIVE_TAB', tab: 'items' })}
              >
                Place Items
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {activeTab === 'overlay' && (
              <>
                <div className="panel-section">
                  <div className="panel-section-title">Layout Summary</div>
                  <div className="point-badge">
                    <Check className="w-3.5 h-3.5" />
                    <span>{state.overallScore}/100 Score</span>
                  </div>
                  <div className="trace-hint">{state.analysisSummary}</div>
                  <div className="space-y-1.5 text-[11.5px] text-slate-600 dark:text-zinc-300 tabular-nums">
                    <div className="flex justify-between">
                      <span>Floor Area</span>
                      <span className="font-medium text-slate-900 dark:text-zinc-100">
                        {state.scaleRatio > 0
                          ? `${(state.polygonArea * state.scaleRatio * state.scaleRatio).toFixed(1)} ${state.scaleUnit === 'meters' ? 'sq m' : 'sq ft'}`
                          : `${state.polygonArea.toFixed(0)} px²`}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Center Coordinate</span>
                      <span className="font-medium text-slate-900 dark:text-zinc-100">
                        ({state.centroid?.x.toFixed(0)}, {state.centroid?.y.toFixed(0)})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Harmonious Zones</span>
                      <span className="font-medium text-slate-900 dark:text-zinc-100">
                        {16 - state.deviationCount} / 16
                      </span>
                    </div>
                  </div>
                  {state.layers.devtas && (
                    <label className="flex items-center gap-2 mt-3 text-[11.5px] text-slate-600 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={state.showRitualOfferings}
                        onChange={() => dispatch({ type: 'TOGGLE_RITUAL_OFFERINGS' })}
                        className="rounded border-slate-300 dark:border-zinc-700 accent-emerald-600"
                      />
                      <span>Show reference notes in Devta grid</span>
                    </label>
                  )}
                </div>

                <div className="panel-section">
                  <div className="panel-section-title">Shakti Chakra Overlay</div>
                  <div className="info-row">
                    <span className="info-label">Overlay Scale</span>
                    <span className="info-value">{state.chakraScale.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="2.0"
                    step="0.05"
                    aria-label="Chakra scale"
                    value={state.chakraScale}
                    onChange={(e) =>
                      dispatch({ type: 'SET_CHAKRA_SCALE', scale: parseFloat(e.target.value) })
                    }
                    className="w-full h-1.5 mb-3"
                  />

                  <div className="info-row">
                    <span className="info-label">Zone Rotation</span>
                    <span className="info-value">{state.chakraRotation.toFixed(0)} deg</span>
                  </div>
                  <input
                    type="range"
                    min="-180"
                    max="180"
                    step="1"
                    aria-label="Chakra rotation"
                    value={state.chakraRotation}
                    onChange={(e) =>
                      dispatch({ type: 'SET_CHAKRA_ROTATION', degrees: parseInt(e.target.value, 10) })
                    }
                    className="w-full h-1.5 mb-3"
                  />

                  <div className="info-row" style={{ marginBottom: 0 }}>
                    <span className="info-label">Entrance Degree</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        max="360"
                        step="1"
                        placeholder="0-360"
                        aria-label="Entrance degree"
                        value={state.pointerDegree ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          const degree = val === '' ? null : parseInt(val, 10);
                          dispatch({ type: 'SET_POINTER_DEGREE', degree });
                        }}
                        className="w-16 px-2 py-1 rounded-md border border-slate-200 dark:border-white/12 bg-white dark:bg-zinc-900 text-xs text-right tabular-nums text-slate-900 dark:text-zinc-100"
                      />
                      <span className="text-xs text-slate-500 dark:text-zinc-400">deg</span>
                    </div>
                  </div>
                </div>

                <div className="panel-section">
                  <div className="panel-section-title">Calibration</div>
                  <div className="info-row">
                    <span className="info-label">Plan Rotation</span>
                    <span className="info-value">{(rotation ?? 0).toFixed(1)} deg</span>
                  </div>
                  <div className="info-row" style={{ marginBottom: 0 }}>
                    <span className="info-label">Scale Factor</span>
                    <span className="info-value">
                      {scaleRatio > 0 ? `${scaleRatio.toFixed(4)} ${state.scaleUnit}/px` : 'Not set'}
                    </span>
                  </div>
                </div>
              </>
            )}

            {activeTab === 'items' && <PlacementPanel state={state} dispatch={dispatch} />}
          </div>
        </>
      )}

      {isPhaseAtLeast(phase, Phase.TRACING) && !isPhaseAtLeast(phase, Phase.ANALYZED) && (
        <div className="panel-section">
          <div className="panel-section-title">Calibration</div>
          <div className="info-row">
            <span className="info-label">Plan Rotation</span>
            <span className="info-value">{(rotation ?? 0).toFixed(1)} deg</span>
          </div>
          <div className="info-row" style={{ marginBottom: 0 }}>
            <span className="info-label">Scale Factor</span>
            <span className="info-value">
              {scaleRatio > 0 ? `${scaleRatio.toFixed(4)} ${state.scaleUnit}/px` : 'Not set'}
            </span>
          </div>
        </div>
      )}

      {isPhaseAtLeast(phase, Phase.ANALYZED) && (
        <div className="panel-section">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => dispatch({ type: 'RESET' })}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Plan
          </button>
        </div>
      )}
    </aside>
  );
}
