'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  GitBranch,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import type { WeddingCanvasTraceMap } from './WeddingWorkflowCanvas2D';
import {
  getWeddingNodeOutputHandles,
  getWeddingNodeSummaryText,
  getWeddingPaletteDef,
  renderWeddingNodeIcon,
  WEDDING_CATEGORY_LABELS,
  WEDDING_CATEGORY_SINGULAR,
  WEDDING_PALETTE_NODES,
  WeddingWorkflowDiagnosticIssue,
  WeddingWorkflowEdgeData,
  WeddingWorkflowNodeCategory,
  WeddingWorkflowNodeData,
  WeddingWorkflowNodeType,
} from './weddingWorkflowTypes';

export interface WeddingMobileVerticalFlowProps {
  nodes: WeddingWorkflowNodeData[];
  edges: WeddingWorkflowEdgeData[];
  selectedNodeIds: string[];
  diagnosticsByNode: Record<string, WeddingWorkflowDiagnosticIssue>;
  traceState?: WeddingCanvasTraceMap;
  isReadOnly?: boolean;
  onSelectNode: (nodeId: string | null) => void;
  onInspectNode: (nodeId: string) => void;
  onInsertStepAfter: (
    paletteType: WeddingWorkflowNodeType,
    afterNodeId: string | null,
    sourceHandle?: string,
    existingTargetId?: string | null
  ) => void;
  onConnectExistingStep?: (
    sourceId: string,
    sourceHandle: string,
    targetId: string,
    label?: string
  ) => void;
  onDeleteNode: (nodeId: string) => void;
}

interface InsertCtx {
  afterNodeId: string | null;
  sourceHandle: string;
  existingTargetId: string | null;
}

export const WeddingMobileVerticalFlow: React.FC<WeddingMobileVerticalFlowProps> = ({
  nodes,
  edges,
  selectedNodeIds,
  diagnosticsByNode,
  traceState,
  onSelectNode,
  onInspectNode,
  onInsertStepAfter,
  onConnectExistingStep,
  onDeleteNode,
}) => {
  const [insertCtx, setInsertCtx] = useState<InsertCtx | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerCategory, setPickerCategory] = useState<'all' | WeddingWorkflowNodeCategory>('all');
  const [branchMap, setBranchMap] = useState<Record<string, string>>({});

  const linearSteps = useMemo(() => {
    if (nodes.length === 0) return [];
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const incomingCount = new Map<string, number>();
    edges.forEach((e) => incomingCount.set(e.target, (incomingCount.get(e.target) || 0) + 1));

    const root =
      nodes.find((n) => n.category === 'trigger') ||
      nodes.find((n) => (incomingCount.get(n.id) || 0) === 0) ||
      nodes[0];

    const steps: Array<{
      node: WeddingWorkflowNodeData;
      activeHandle: string;
      nextTargetId: string | null;
      handles: Array<{ id: string; label: string }>;
    }> = [];
    const seen = new Set<string>();
    let cur: WeddingWorkflowNodeData | undefined = root;

    while (cur && !seen.has(cur.id)) {
      const currentNode: WeddingWorkflowNodeData = cur;
      seen.add(currentNode.id);
      const handles = getWeddingNodeOutputHandles(currentNode);
      const chosenHandle: string = branchMap[currentNode.id] || handles[0]?.id || 'default';
      const outEdges: WeddingWorkflowEdgeData[] = edges.filter((e) => e.source === currentNode.id);
      const matchedEdge: WeddingWorkflowEdgeData | undefined =
        outEdges.find((e) => (e.sourceHandle || 'default') === chosenHandle) || outEdges[0];
      const nextTargetId: string | null = matchedEdge?.target || null;

      steps.push({
        node: currentNode,
        activeHandle: chosenHandle,
        nextTargetId,
        handles,
      });
      cur = nextTargetId ? nodeMap.get(nextTargetId) : undefined;
    }

    // Append any disconnected steps so user can inspect or delete them cleanly on mobile
    for (const n of nodes) {
      if (!seen.has(n.id)) {
        steps.push({
          node: n,
          activeHandle: 'default',
          nextTargetId: null,
          handles: getWeddingNodeOutputHandles(n),
        });
      }
    }
    return steps;
  }, [nodes, edges, branchMap]);

  const filteredPalette = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return WEDDING_PALETTE_NODES.filter((def) => {
      if (insertCtx?.afterNodeId !== null && def.category === 'trigger') return false;
      if (insertCtx?.afterNodeId === null && def.category !== 'trigger') return false;
      if (pickerCategory !== 'all' && def.category !== pickerCategory) return false;
      if (!q) return true;
      return (
        def.label.toLowerCase().includes(q) ||
        def.subtitle.toLowerCase().includes(q)
      );
    });
  }, [pickerSearch, pickerCategory, insertCtx]);

  return (
    <div className="h-full overflow-y-auto px-4 pt-3 pb-28 space-y-2">
      {linearSteps.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-5 text-center space-y-3 mt-6">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
            Start with a Wedding Trigger
          </h4>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Tap below to choose when this workflow runs, then stack Logic and WhatsApp Actions vertically.
          </p>
          <button
            type="button"
            onClick={() =>
              setInsertCtx({ afterNodeId: null, sourceHandle: 'default', existingTargetId: null })
            }
            className="min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Trigger Step</span>
          </button>
        </div>
      ) : (
        linearSteps.map((step) => {
          const { node, activeHandle, nextTargetId, handles } = step;
          const def = getWeddingPaletteDef(node.type);
          const diag = diagnosticsByNode[node.id];
          const isSelected = selectedNodeIds.includes(node.id);
          const isPassed = traceState?.passedIds.includes(node.id);
          const isSkipped = traceState?.skippedIds.includes(node.id);
          const isFailed = traceState?.failedIds.includes(node.id);

          return (
            <div key={node.id} className="flex flex-col items-center">
              <div
                onClick={() => {
                  onSelectNode(node.id);
                  onInspectNode(node.id);
                }}
                className={`w-full rounded-2xl bg-white dark:bg-[#17181b] border p-3.5 space-y-2 transition cursor-pointer ${
                  isFailed || diag?.level === 'error'
                    ? 'border-rose-500 ring-1 ring-rose-500/40'
                    : isPassed
                    ? 'border-emerald-500 ring-1 ring-emerald-500/35'
                    : isSkipped
                    ? 'border-amber-500 ring-1 ring-amber-500/35'
                    : isSelected
                    ? 'border-teal-600 dark:border-[#80ef80] ring-1 ring-teal-600/30'
                    : 'border-slate-200/85 dark:border-white/10'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div
                      className={`w-9 h-9 rounded-xl ${def.accentBg} flex items-center justify-center shrink-0`}
                    >
                      {renderWeddingNodeIcon(node.type, 'w-4 h-4 text-white')}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                        {node.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                        {WEDDING_CATEGORY_SINGULAR[node.category]}
                      </div>
                    </div>
                  </div>
                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onInspectNode(node.id)}
                      aria-label={`Configure ${node.label}`}
                      className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-black/5 dark:text-zinc-300 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteNode(node.id)}
                      aria-label={`Delete ${node.label}`}
                      className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed break-words">
                  {getWeddingNodeSummaryText(node)}
                </p>

                {(diag || isPassed || isSkipped || isFailed) && (
                  <div
                    className={`rounded-xl px-2.5 py-1.5 text-[11px] font-medium flex items-center gap-1.5 ${
                      diag?.level === 'error' || isFailed
                        ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                        : isPassed
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {isPassed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{traceState?.byNodeMessage?.[node.id] || diag?.message || (isSkipped ? 'Step skipped by rule gate' : 'Step failed')}</span>
                  </div>
                )}

                {handles.length > 1 && (
                  <div
                    className="pt-1 flex items-center justify-between gap-2 border-t border-slate-200/70 dark:border-white/[0.08]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1">
                      <GitBranch className="w-3.5 h-3.5" />
                      <span>Viewing Branch</span>
                    </span>
                    <SalonSegmentedControl
                      layoutId={`mob-branch-${node.id}`}
                      ariaLabel="Select branch path"
                      compact
                      value={activeHandle}
                      onChange={(val) =>
                        setBranchMap((prev) => ({ ...prev, [node.id]: val }))
                      }
                      options={handles.map((h) => ({ value: h.id, label: h.label }))}
                    />
                  </div>
                )}
              </div>

              {/* Vertical Connector & Tap-to-Add Step Button */}
              <div className="w-px h-4 bg-slate-300 dark:bg-white/20" />
              <button
                type="button"
                onClick={() => {
                  setPickerSearch('');
                  setPickerCategory('all');
                  setInsertCtx({
                    afterNodeId: node.id,
                    sourceHandle: activeHandle,
                    existingTargetId: nextTargetId,
                  });
                }}
                className="min-h-[44px] px-4 rounded-full bg-white dark:bg-[#1c1c22] border border-slate-200/90 dark:border-white/15 shadow-xs text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer hover:border-teal-600"
              >
                <Plus className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>
                  Add Step {handles.length > 1 ? `(${activeHandle === 'true' ? 'True' : 'False'})` : ''}
                </span>
              </button>
              <div className="w-px h-4 bg-slate-300 dark:bg-white/20" />
            </div>
          );
        })
      )}

      {/* Mobile Tap-to-Add Step Sheet */}
      <AnimatePresence>
        {insertCtx && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 flex items-end"
            onClick={() => setInsertCtx(null)}
          >
            <motion.div
              initial={{ y: 400 }}
              animate={{ y: 0 }}
              exit={{ y: 400 }}
              transition={{ type: 'spring', stiffness: 420, damping: 36 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-h-[82dvh] rounded-t-[24px] bg-white dark:bg-[#14151a] border-t border-slate-200/80 dark:border-white/12 flex flex-col overflow-hidden pb-6"
            >
              <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {insertCtx.afterNodeId === null ? 'Choose Workflow Trigger' : 'Add Wedding Step'}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Tap any block to insert into flow
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInsertCtx(null)}
                  aria-label="Close block picker"
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-500 hover:bg-black/5 dark:text-zinc-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-4 pb-3 space-y-2 shrink-0">
                <div className="h-11 px-3 rounded-xl bg-slate-100 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 flex items-center gap-2">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="Search Wedding steps"
                    className="flex-1 min-w-0 bg-transparent text-base md:text-xs text-slate-900 dark:text-white outline-none"
                  />
                </div>

                {insertCtx.afterNodeId !== null && (
                  <SalonSegmentedControl
                    layoutId="mob-picker-cat"
                    ariaLabel="Filter step category"
                    compact
                    value={pickerCategory}
                    onChange={setPickerCategory}
                    options={[
                      { value: 'all', label: 'All' },
                      { value: 'logic', label: WEDDING_CATEGORY_LABELS.logic },
                      { value: 'action', label: WEDDING_CATEGORY_LABELS.action },
                    ]}
                  />
                )}
              </div>

              <div className="flex-1 overflow-y-auto px-4 space-y-2 pb-4">
                {insertCtx.afterNodeId !== null &&
                  onConnectExistingStep &&
                  nodes.some(
                    (n) =>
                      n.id !== insertCtx.afterNodeId &&
                      n.category !== 'trigger' &&
                      n.id !== insertCtx.existingTargetId
                  ) && (
                    <div className="pb-2 mb-1 border-b border-slate-200/75 dark:border-white/[0.08] space-y-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                        Connect to Existing Step
                      </div>
                      {nodes
                        .filter(
                          (n) =>
                            n.id !== insertCtx.afterNodeId &&
                            n.category !== 'trigger' &&
                            n.id !== insertCtx.existingTargetId
                        )
                        .map((targetNode) => (
                          <button
                            key={targetNode.id}
                            type="button"
                            onClick={() => {
                              const label =
                                insertCtx.sourceHandle === 'true'
                                  ? 'True'
                                  : insertCtx.sourceHandle === 'false'
                                  ? 'False'
                                  : undefined;
                              onConnectExistingStep(
                                insertCtx.afterNodeId!,
                                insertCtx.sourceHandle || 'default',
                                targetNode.id,
                                label
                              );
                              setInsertCtx(null);
                            }}
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-teal-600/8 dark:bg-[#80ef80]/10 border border-teal-600/25 dark:border-[#80ef80]/30 text-left flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="text-xs font-semibold text-teal-800 dark:text-[#80ef80] truncate">
                              Link → {targetNode.label}
                            </span>
                            <span className="text-[11px] text-teal-700 dark:text-[#80ef80]/80 shrink-0">
                              Connect
                            </span>
                          </button>
                        ))}
                    </div>
                  )}
                {filteredPalette.map((def) => (
                  <button
                    key={def.type}
                    type="button"
                    onClick={() => {
                      const ctx = insertCtx;
                      setInsertCtx(null);
                      onInsertStepAfter(
                        def.type,
                        ctx.afterNodeId,
                        ctx.sourceHandle,
                        ctx.existingTargetId
                      );
                    }}
                    className="w-full min-h-[52px] p-3 rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 text-left flex items-center gap-3 cursor-pointer"
                  >
                    <div
                      className={`w-9 h-9 rounded-xl ${def.accentBg} flex items-center justify-center shrink-0`}
                    >
                      {renderWeddingNodeIcon(def.type, 'w-4 h-4 text-white')}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        {def.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                        {def.subtitle}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
