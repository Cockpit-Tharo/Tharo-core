'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertCircle,
  Bot,
  ChevronDown,
  ChevronUp,
  Clock,
  GitBranch,
  Layers,
  MessageSquare,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import {
  CATEGORY_SINGULAR,
  NodeCategory,
  PALETTE_NODES,
  PaletteNodeDef,
  WorkflowEdgeData,
  WorkflowNodeData,
  getPaletteDef,
} from './AutomationTypes';
import { WorkflowDiagnosticIssue } from './AutomationValidator';

export interface MobileVerticalFlowCanvasProps {
  nodes: WorkflowNodeData[];
  edges: WorkflowEdgeData[];
  selectedNodeIds: string[];
  diagnosticsByNode: Record<string, WorkflowDiagnosticIssue>;
  isDarkMode: boolean;
  onSelectNode: (nodeId: string | null) => void;
  onInspectNode: (nodeId: string) => void;
  onChangeNode: (updated: WorkflowNodeData) => void;
  onInsertStepAfter: (
    paletteType: string,
    afterNodeId: string | null,
    sourceHandle?: string,
    existingTargetId?: string | null
  ) => void;
  onDeleteNode: (nodeId: string) => void;
}

interface InsertContext {
  afterNodeId: string | null;
  sourceHandle: string;
  existingTargetId: string | null;
  afterNodeCategory?: NodeCategory;
}

const SHEET_SPRING = { type: 'spring' as const, stiffness: 440, damping: 36, mass: 0.85 };

const FIELD_INPUT_CLASS =
  'w-full h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/90 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.10] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400/70 dark:focus:border-white/25';

function getCategoryStyles(category: NodeCategory) {
  switch (category) {
    case 'trigger':
      return {
        rail: 'bg-sky-500',
        badge: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
        icon: Zap,
      };
    case 'messaging':
      return {
        rail: 'bg-[#0f766e] dark:bg-teal-400',
        badge: 'bg-[#0f766e]/12 text-[#0f766e] dark:text-teal-300',
        icon: MessageSquare,
      };
    case 'logic':
      return {
        rail: 'bg-amber-500',
        badge: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
        icon: Clock,
      };
    case 'crm':
    default:
      return {
        rail: 'bg-emerald-500',
        badge: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
        icon: Layers,
      };
  }
}

function summarizeNodeConfig(node: WorkflowNodeData): string {
  const cfg = node.config || {};
  if (node.type === 'trigger_keyword') {
    return cfg.keywords ? `Matches: ${String(cfg.keywords)}` : 'Add trigger keywords';
  }
  if (node.type === 'trigger_message') {
    return cfg.onlyFirstMessage ? 'First message from contact' : 'Any incoming message';
  }
  if (node.type === 'trigger_interactive_reply') {
    return cfg.replyIds ? `Button / List IDs: ${String(cfg.replyIds)}` : 'Any button or list reply';
  }
  if (node.type === 'trigger_new_contact') {
    return cfg.sourceChannel && cfg.sourceChannel !== 'all'
      ? `Source: ${String(cfg.sourceChannel)}`
      : 'When a new contact is created';
  }
  if (node.type === 'trigger_conversation_assigned') {
    return cfg.chatQueue
      ? `Assigned to queue: ${String(cfg.chatQueue)}`
      : 'When assigned to any teammate';
  }
  if (node.type === 'trigger_ctwa') {
    return cfg.campaign ? `Ad campaign: ${String(cfg.campaign)}` : 'Click-to-WhatsApp ad';
  }
  if (node.type === 'trigger_tag_added') {
    return cfg.tagName ? `When tag "${String(cfg.tagName)}" added` : 'When label added to contact';
  }
  if (node.type === 'trigger_inactive') {
    return `After ${Number(cfg.inactiveHours || 24)}h of inactivity`;
  }
  if (node.type === 'trigger_repeat_weekly') {
    return `Weekly schedule at ${String(cfg.timeHHMM || '10:00')}`;
  }
  if (node.type === 'trigger_custom_event') {
    return cfg.customEventKey ? `Event: ${String(cfg.customEventKey)}` : 'Select custom event trigger';
  }
  if (node.type === 'send_text' && (cfg.message || cfg.text)) {
    return String(cfg.message || cfg.text);
  }
  if (node.type === 'send_template' && cfg.templateName) {
    return `Template: ${String(cfg.templateName)}`;
  }
  if (node.type === 'send_interactive' && (cfg.bodyText || cfg.message)) {
    const count = Array.isArray(cfg.buttons) ? cfg.buttons.length : 0;
    return `${String(cfg.bodyText || cfg.message)}${count ? ` (${count} buttons)` : ''}`;
  }
  if (node.type === 'ai_response') {
    return cfg.systemPrompt ? String(cfg.systemPrompt) : 'AI smart reply using workspace brain';
  }
  if (node.type === 'time_delay' || node.type === 'delay') {
    return `Wait ${Number(cfg.duration || 10)} ${String(cfg.unit || 'minutes')}`;
  }
  if (node.type === 'condition') {
    if (String(cfg.conditionRule || '') === 'time_of_day') {
      return `Time window: ${String(cfg.startTime || '18:00')}–${String(cfg.endTime || '09:00')} (${String(cfg.timezone || 'Asia/Kolkata')})`;
    }
    const subject = String(cfg.field || cfg.conditionRule || '').trim();
    return subject
      ? `If ${subject} ${String(cfg.operator || 'equals')} ${String(cfg.value ?? '')}`.trim()
      : 'Branch conversation by rule';
  }
  if (node.type === 'assign_agent') {
    if (cfg.assignMode === 'round_robin') {
      return `Round Robin${cfg.chatQueue ? ` · ${String(cfg.chatQueue)}` : ''}`;
    }
    if (cfg.assignMode === 'queue_only') {
      return cfg.chatQueue ? `Queue: ${String(cfg.chatQueue)}` : 'Assign to Team Queue';
    }
    if (cfg.assignedTo && cfg.chatQueue) {
      return `Specialist · ${String(cfg.chatQueue)}`;
    }
    return cfg.assignedTo
      ? 'Assign to specialist'
      : cfg.chatQueue
      ? `Queue: ${String(cfg.chatQueue)}`
      : 'Configure agent or Round Robin';
  }
  if ((node.type === 'add_tag' || node.type === 'remove_tag') && (cfg.tagName || cfg.tags)) {
    return `${node.type === 'add_tag' ? 'Add' : 'Remove'} tag: ${String(cfg.tagName || cfg.tags)}`;
  }
  if (node.type === 'webhook_http' && cfg.url) {
    return `${String(cfg.method || 'POST')} ${String(cfg.url)}`;
  }
  return getPaletteDef(node.type).subtitle || 'Tap to configure step';
}

function getSuggestedTypes(afterCategory?: NodeCategory, isEmpty?: boolean): string[] {
  if (isEmpty) {
    return [
      'trigger_message',
      'trigger_keyword',
      'trigger_interactive_reply',
      'trigger_new_contact',
    ];
  }
  switch (afterCategory) {
    case 'trigger':
      return ['send_text', 'ai_response', 'send_template', 'condition', 'time_delay'];
    case 'messaging':
      return ['time_delay', 'condition', 'assign_agent', 'add_tag', 'stop_flow'];
    case 'logic':
      return ['send_text', 'send_template', 'ai_response', 'assign_agent', 'add_tag'];
    case 'crm':
    default:
      return ['send_text', 'time_delay', 'send_template', 'stop_flow'];
  }
}

export const MobileVerticalFlowCanvas: React.FC<MobileVerticalFlowCanvasProps> = ({
  nodes,
  edges,
  selectedNodeIds,
  diagnosticsByNode,
  isDarkMode,
  onSelectNode,
  onInspectNode,
  onChangeNode,
  onInsertStepAfter,
  onDeleteNode,
}) => {
  const [insertCtx, setInsertCtx] = useState<InsertContext | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerCategory, setPickerCategory] = useState<'all' | NodeCategory>('all');
  const [branchSelectionMap, setBranchSelectionMap] = useState<Record<string, string>>({});
  // Store explicit toggles; when nodes.length === 1, first trigger defaults open smoothly
  const [toggledExpandMap, setToggledExpandMap] = useState<Record<string, boolean>>({});

  const triggerDefs = useMemo(
    () => PALETTE_NODES.filter((def) => def.category === 'trigger'),
    []
  );

  // Order workflow into a linear vertical path following active branches
  const { linearSteps, orphanNodes, nodeLabelById } = useMemo(() => {
    if (nodes.length === 0) {
      return {
        linearSteps: [],
        orphanNodes: [] as WorkflowNodeData[],
        nodeLabelById: new Map<string, string>(),
      };
    }

    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const labelMap = new Map(nodes.map((n) => [n.id, n.label]));
    const incomingCount = new Map<string, number>();
    for (const e of edges) {
      incomingCount.set(e.target, (incomingCount.get(e.target) || 0) + 1);
    }

    const rootNode: WorkflowNodeData =
      nodes.find((n) => n.category === 'trigger') ||
      nodes.find((n) => (incomingCount.get(n.id) || 0) === 0) ||
      nodes[0];

    const steps: Array<{
      node: WorkflowNodeData;
      outgoingEdges: WorkflowEdgeData[];
      activeEdge: WorkflowEdgeData | null;
    }> = [];
    const visited = new Set<string>();
    let current: WorkflowNodeData | undefined = rootNode;

    while (current && !visited.has(current.id)) {
      const curNode: WorkflowNodeData = current;
      const curId: string = curNode.id;
      visited.add(curId);
      const outEdges: WorkflowEdgeData[] = edges.filter((e) => e.source === curId);
      const preferredEdgeId: string | undefined = branchSelectionMap[curId];
      const activeEdge: WorkflowEdgeData | null =
        outEdges.find((e: WorkflowEdgeData) => e.id === preferredEdgeId) || outEdges[0] || null;

      steps.push({ node: curNode, outgoingEdges: outEdges, activeEdge });
      const nextTargetId: string | undefined = activeEdge?.target;
      current = nextTargetId ? nodeMap.get(nextTargetId) : undefined;
    }

    const orphans = nodes.filter((n) => !visited.has(n.id));
    return { linearSteps: steps, orphanNodes: orphans, nodeLabelById: labelMap };
  }, [nodes, edges, branchSelectionMap]);

  const suggestedDefs = useMemo(() => {
    const types = getSuggestedTypes(insertCtx?.afterNodeCategory, nodes.length === 0);
    return types
      .map((t) => PALETTE_NODES.find((p) => p.type === t))
      .filter((p): p is PaletteNodeDef => Boolean(p));
  }, [insertCtx, nodes.length]);

  const filteredPalette = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return PALETTE_NODES.filter((def) => {
      if (nodes.length > 0 && insertCtx?.afterNodeId !== null && def.category === 'trigger') {
        return false;
      }
      if (pickerCategory !== 'all' && def.category !== pickerCategory) return false;
      if (!q) return true;
      return (
        def.label.toLowerCase().includes(q) ||
        def.subtitle.toLowerCase().includes(q) ||
        def.type.toLowerCase().includes(q)
      );
    });
  }, [pickerSearch, pickerCategory, nodes.length, insertCtx]);

  const isCardExpanded = (node: WorkflowNodeData, idx: number) => {
    if (node.id in toggledExpandMap) return Boolean(toggledExpandMap[node.id]);
    // Auto-expand the initial Trigger bar on a fresh 1-step workflow
    return idx === 0 && nodes.length <= 1;
  };

  const toggleCardExpand = (node: WorkflowNodeData, idx: number) => {
    const currentlyOpen = isCardExpanded(node, idx);
    setToggledExpandMap((prev) => ({ ...prev, [node.id]: !currentlyOpen }));
    onSelectNode(node.id);
  };

  const handleSwapTriggerType = (node: WorkflowNodeData, nextType: string) => {
    const def = getPaletteDef(nextType);
    onChangeNode({
      ...node,
      type: def.type,
      category: 'trigger',
      label: def.label,
      config: JSON.parse(JSON.stringify(def.defaultConfig)),
    });
  };

  const openPicker = (ctx: InsertContext) => {
    setPickerSearch('');
    setPickerCategory(nodes.length === 0 ? 'trigger' : 'all');
    setInsertCtx(ctx);
  };

  const handlePickStep = (paletteType: string) => {
    if (!insertCtx) return;
    onInsertStepAfter(
      paletteType,
      insertCtx.afterNodeId,
      insertCtx.sourceHandle,
      insertCtx.existingTargetId
    );
    setInsertCtx(null);
  };

  const dotBgStyle: React.CSSProperties = {
    backgroundImage: isDarkMode
      ? 'radial-gradient(rgba(255, 255, 255, 0.14) 1px, transparent 1px)'
      : 'radial-gradient(rgba(15, 23, 42, 0.12) 1px, transparent 1px)',
    backgroundSize: '20px 20px',
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        style={dotBgStyle}
        className="relative h-full w-full overflow-y-auto overscroll-contain px-4 pt-6 pb-24 bg-[#f4f6fa] dark:bg-[#0c0d10]"
      >
        <div className="max-w-[360px] mx-auto w-full flex flex-col items-center">
          {nodes.length === 0 ? (
            <div className="w-full rounded-2xl border border-slate-200/85 dark:border-white/[0.11] bg-white/95 dark:bg-[#14161c]/95 p-5 text-center space-y-3 shadow-sm">
              <div className="w-10 h-10 rounded-2xl mx-auto bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <Zap className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Choose a trigger to begin
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                  Add your trigger step, then tap + underneath to build actions vertically
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  openPicker({
                    afterNodeId: null,
                    sourceHandle: 'default',
                    existingTargetId: null,
                  })
                }
                className="min-h-[44px] w-full rounded-xl bg-[#0f766e] hover:bg-[#0d655e] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <Plus className="w-4 h-4" />
                <span>Add Trigger</span>
              </button>
            </div>
          ) : (
            linearSteps.map(({ node, outgoingEdges, activeEdge }, idx) => {
              const cat = getCategoryStyles(node.category);
              const CatIcon = cat.icon;
              const expanded = isCardExpanded(node, idx);
              const isSelected = selectedNodeIds.includes(node.id);
              const nodeDiag = diagnosticsByNode[node.id];
              const hasError = nodeDiag?.level === 'error';
              const hasWarning = nodeDiag?.level === 'warning';
              const isTerminal = node.type === 'stop_flow';
              const cfg = node.config || {};

              return (
                <React.Fragment key={node.id}>
                  {/* Clean Linear Step Card */}
                  <div
                    className={`relative w-full rounded-2xl overflow-hidden border text-left transition shadow-sm ${
                      isSelected
                        ? 'border-slate-300 dark:border-white/25 bg-white dark:bg-[#161922]'
                        : 'border-slate-200/85 dark:border-white/[0.11] bg-white/95 dark:bg-[#14161c]/95'
                    }`}
                  >
                    {/* Left Category Rail */}
                    <span
                      aria-hidden="true"
                      className={`absolute left-0 top-0 bottom-0 w-[3.5px] ${cat.rail}`}
                    />

                    {/* Card Header (Tap to Expand / Collapse) */}
                    <button
                      type="button"
                      onClick={() => toggleCardExpand(node, idx)}
                      className="w-full pl-4 pr-3 py-3 flex items-center justify-between gap-2.5 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center ${cat.badge}`}
                        >
                          {node.type === 'ai_agent' ? (
                            <Bot className="w-4 h-4" />
                          ) : (
                            <CatIcon className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                              {CATEGORY_SINGULAR[node.category]}
                            </span>
                            {(hasError || hasWarning) && (
                              <span
                                className={`inline-flex items-center gap-1 text-[10.5px] font-semibold px-1.5 py-0.5 rounded-md ${
                                  hasError
                                    ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                                    : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                <AlertCircle className="w-3 h-3" />
                                <span>{hasError ? 'Setup needed' : 'Check'}</span>
                              </span>
                            )}
                          </div>
                          <div className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-snug whitespace-normal break-words">
                            {node.label}
                          </div>
                        </div>
                      </div>

                      <span className="w-8 h-8 rounded-xl inline-flex items-center justify-center text-slate-400 dark:text-zinc-400 shrink-0">
                        {expanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                    </button>

                    {/* Collapsed Summary Line */}
                    {!expanded && (
                      <div className="pl-4 pr-3.5 pb-3 pt-0.5 border-t border-slate-100/80 dark:border-white/[0.06] space-y-2">
                        <p className="pt-2 text-xs text-slate-600 dark:text-zinc-300 whitespace-normal break-words leading-relaxed">
                          {summarizeNodeConfig(node)}
                        </p>

                        {outgoingEdges.length > 1 && (
                          <div className="pt-1.5 flex items-center gap-1.5 flex-wrap">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400 mr-0.5">
                              <GitBranch className="w-3 h-3" />
                              <span>Branch:</span>
                            </span>
                            {outgoingEdges.map((edge, bIdx) => {
                              const active = activeEdge?.id === edge.id;
                              const label =
                                edge.label || edge.sourceHandle || `Branch ${bIdx + 1}`;
                              return (
                                <button
                                  key={edge.id}
                                  type="button"
                                  onClick={() =>
                                    setBranchSelectionMap((prev) => ({
                                      ...prev,
                                      [node.id]: edge.id,
                                    }))
                                  }
                                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                                    active
                                      ? 'bg-[#0f766e] text-white'
                                      : 'bg-slate-100 dark:bg-white/[0.07] text-slate-600 dark:text-zinc-300'
                                  }`}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Expanded Inline Config + More Options */}
                    {expanded && (
                      <div className="pl-4 pr-3.5 py-3 border-t border-slate-100 dark:border-white/[0.08] space-y-3">
                        {/* Inline Trigger Type Switcher */}
                        {node.category === 'trigger' && (
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                              Trigger type
                            </label>
                            <SalonSelect
                              aria-label="Trigger type"
                              value={node.type}
                              onValueChange={(val) => handleSwapTriggerType(node, val)}
                              className={FIELD_INPUT_CLASS}
                            >
                              {triggerDefs.map((tDef) => (
                                <option key={tDef.type} value={tDef.type}>
                                  {tDef.label}
                                </option>
                              ))}
                            </SalonSelect>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug pt-0.5">
                              {summarizeNodeConfig(node)}
                            </p>
                          </div>
                        )}

                        {/* Inline Quick Inputs per Common Node Types */}
                        {node.type === 'trigger_message' && (
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                              Message matching
                            </label>
                            <SalonSelect
                              aria-label="Message matching"
                              value={cfg.onlyFirstMessage ? 'first' : 'any'}
                              onValueChange={(val) =>
                                onChangeNode({
                                  ...node,
                                  config: { ...cfg, onlyFirstMessage: val === 'first' },
                                })
                              }
                              className={FIELD_INPUT_CLASS}
                            >
                              <option value="any">Any incoming message</option>
                              <option value="first">First message from contact</option>
                            </SalonSelect>
                          </div>
                        )}

                        {node.type === 'trigger_keyword' && (
                          <div className="space-y-2.5">
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                                Match rule
                              </label>
                              <SalonSelect
                                aria-label="Keyword match rule"
                                value={String(cfg.matchMode || 'contains')}
                                onValueChange={(val) =>
                                  onChangeNode({
                                    ...node,
                                    config: { ...cfg, matchMode: val },
                                  })
                                }
                                className={FIELD_INPUT_CLASS}
                              >
                                <option value="contains">Contains Phrase</option>
                                <option value="word">Whole Word Match</option>
                                <option value="starts_with">Starts With Phrase</option>
                                <option value="exact">Exact Match</option>
                              </SalonSelect>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                                Trigger keywords (comma-separated)
                              </label>
                              <input
                                type="text"
                                value={String(cfg.keywords || '')}
                                onChange={(e) =>
                                  onChangeNode({
                                    ...node,
                                    config: { ...cfg, keywords: e.target.value },
                                  })
                                }
                                placeholder="hello, pricing, book"
                                className={FIELD_INPUT_CLASS}
                              />
                            </div>
                          </div>
                        )}

                        {node.type === 'trigger_interactive_reply' && (
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                              Button / List IDs (blank = any reply)
                            </label>
                            <input
                              type="text"
                              value={String(cfg.replyIds || '')}
                              onChange={(e) =>
                                onChangeNode({
                                  ...node,
                                  config: { ...cfg, replyIds: e.target.value },
                                })
                              }
                              placeholder="btn_book, btn_pricing"
                              className={FIELD_INPUT_CLASS}
                            />
                          </div>
                        )}

                        {node.type === 'trigger_new_contact' && (
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                              Contact source filter
                            </label>
                            <SalonSelect
                              aria-label="Contact source filter"
                              value={String(cfg.sourceChannel || 'all')}
                              onValueChange={(val) =>
                                onChangeNode({
                                  ...node,
                                  config: { ...cfg, sourceChannel: val },
                                })
                              }
                              className={FIELD_INPUT_CLASS}
                            >
                              <option value="all">All Sources</option>
                              <option value="whatsapp">WhatsApp First Inbound</option>
                              <option value="manual">Manual CRM Creation</option>
                              <option value="web">Website Chat Widget</option>
                              <option value="csv">CSV Import</option>
                            </SalonSelect>
                          </div>
                        )}

                        {node.type === 'trigger_conversation_assigned' && (
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                              Team queue filter (optional)
                            </label>
                            <input
                              type="text"
                              value={String(cfg.chatQueue || '')}
                              onChange={(e) =>
                                onChangeNode({
                                  ...node,
                                  config: { ...cfg, chatQueue: e.target.value },
                                })
                              }
                              placeholder="Blank = any teammate assignment"
                              className={FIELD_INPUT_CLASS}
                            />
                          </div>
                        )}

                        {node.type === 'assign_agent' && (
                          <div className="space-y-2.5">
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                                Assignment mode
                              </label>
                              <SalonSegmentedControl
                                layoutId={`mobile-assign-${node.id}`}
                                ariaLabel="Assignment mode"
                                compact={false}
                                equalWidth
                                className="w-full"
                                value={
                                  cfg.assignMode === 'round_robin' || cfg.assignMode === 'queue_only'
                                    ? String(cfg.assignMode)
                                    : 'specific'
                                }
                                onChange={(val) =>
                                  onChangeNode({
                                    ...node,
                                    config: {
                                      ...cfg,
                                      assignMode: val as 'round_robin' | 'specific' | 'queue_only',
                                      ...(val !== 'specific' ? { assignedTo: '' } : {}),
                                    },
                                  })
                                }
                                options={[
                                  { value: 'round_robin', label: 'Round Robin' },
                                  { value: 'specific', label: 'Specific' },
                                  { value: 'queue_only', label: 'Queue' },
                                ]}
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                                Team queue name
                              </label>
                              <input
                                type="text"
                                value={String(cfg.chatQueue || '')}
                                onChange={(e) =>
                                  onChangeNode({
                                    ...node,
                                    config: { ...cfg, chatQueue: e.target.value },
                                  })
                                }
                                placeholder="sales_desk"
                                className={FIELD_INPUT_CLASS}
                              />
                            </div>
                          </div>
                        )}

                        {node.type === 'condition' && (
                          <div className="space-y-2">
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                                Branch rule
                              </label>
                              <SalonSelect
                                aria-label="Condition branch rule"
                                value={String(cfg.conditionRule || 'advance_paid')}
                                onValueChange={(nextRule) =>
                                  onChangeNode({
                                    ...node,
                                    config:
                                      nextRule === 'time_of_day'
                                        ? {
                                            ...cfg,
                                            conditionRule: 'time_of_day',
                                            startTime: String(cfg.startTime || '18:00'),
                                            endTime: String(cfg.endTime || '09:00'),
                                            timezone: String(cfg.timezone || 'Asia/Kolkata'),
                                            value: `${String(cfg.startTime || '18:00')}-${String(cfg.endTime || '09:00')}`,
                                          }
                                        : {
                                            ...cfg,
                                            conditionRule: nextRule,
                                            operator: String(cfg.operator || 'equals'),
                                          },
                                  })
                                }
                                className={FIELD_INPUT_CLASS}
                              >
                                <option value="advance_paid">Advance Payment Paid</option>
                                <option value="incomingText">Incoming Message Text</option>
                                <option value="time_of_day">Time of Day Window</option>
                                <option value="leadStage">Contact Lifecycle Stage</option>
                                <option value="tag">Contact Has Tag</option>
                                <option value="chatQueue">Assigned Team Queue</option>
                              </SalonSelect>
                            </div>
                            {String(cfg.conditionRule || '') === 'time_of_day' ? (
                              <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-1">
                                  <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                                    Start (24h HH:MM)
                                  </label>
                                  <input
                                    type="text"
                                    value={String(cfg.startTime || '18:00')}
                                    onChange={(e) => {
                                      const start = e.target.value;
                                      const end = String(cfg.endTime || '09:00');
                                      onChangeNode({
                                        ...node,
                                        config: {
                                          ...cfg,
                                          conditionRule: 'time_of_day',
                                          startTime: start,
                                          endTime: end,
                                          timezone: String(cfg.timezone || 'Asia/Kolkata'),
                                          value: `${start}-${end}`,
                                        },
                                      });
                                    }}
                                    placeholder="18:00"
                                    className={`${FIELD_INPUT_CLASS} tabular-nums`}
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                                    End (24h HH:MM)
                                  </label>
                                  <input
                                    type="text"
                                    value={String(cfg.endTime || '09:00')}
                                    onChange={(e) => {
                                      const start = String(cfg.startTime || '18:00');
                                      const end = e.target.value;
                                      onChangeNode({
                                        ...node,
                                        config: {
                                          ...cfg,
                                          conditionRule: 'time_of_day',
                                          startTime: start,
                                          endTime: end,
                                          timezone: String(cfg.timezone || 'Asia/Kolkata'),
                                          value: `${start}-${end}`,
                                        },
                                      });
                                    }}
                                    placeholder="09:00"
                                    className={`${FIELD_INPUT_CLASS} tabular-nums`}
                                  />
                                </div>
                              </div>
                            ) : String(cfg.conditionRule || 'advance_paid') !== 'advance_paid' ? (
                              <div className="space-y-1">
                                <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                                  Expected value
                                </label>
                                <input
                                  type="text"
                                  value={String(cfg.value || '')}
                                  onChange={(e) =>
                                    onChangeNode({
                                      ...node,
                                      config: { ...cfg, value: e.target.value },
                                    })
                                  }
                                  placeholder="Type expected value"
                                  className={FIELD_INPUT_CLASS}
                                />
                              </div>
                            ) : null}
                          </div>
                        )}

                        {(node.type === 'add_tag' || node.type === 'remove_tag') && (
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                              {node.type === 'remove_tag' ? 'Label to remove' : 'Label to apply'}
                            </label>
                            <input
                              type="text"
                              value={String(cfg.tagName || '')}
                              onChange={(e) =>
                                onChangeNode({
                                  ...node,
                                  config: { ...cfg, tagName: e.target.value },
                                })
                              }
                              placeholder="vip, qualified-lead"
                              className={FIELD_INPUT_CLASS}
                            />
                          </div>
                        )}

                        {(node.type === 'time_delay' || node.type === 'delay') && (
                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                                Duration
                              </label>
                              <input
                                type="number"
                                min={1}
                                value={Number(cfg.duration || 10)}
                                onChange={(e) =>
                                  onChangeNode({
                                    ...node,
                                    config: { ...cfg, duration: Math.max(1, Number(e.target.value) || 1) },
                                  })
                                }
                                className={`${FIELD_INPUT_CLASS} tabular-nums`}
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                                Unit
                              </label>
                              <SalonSelect
                                aria-label="Delay unit"
                                value={String(cfg.unit || 'minutes')}
                                onValueChange={(val) =>
                                  onChangeNode({
                                    ...node,
                                    config: { ...cfg, unit: val },
                                  })
                                }
                                className={FIELD_INPUT_CLASS}
                              >
                                <option value="minutes">Minutes</option>
                                <option value="hours">Hours</option>
                                <option value="days">Days</option>
                              </SalonSelect>
                            </div>
                          </div>
                        )}

                        {node.type === 'trigger_tag_added' && (
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                              Tag name
                            </label>
                            <input
                              type="text"
                              value={String(cfg.tagName || '')}
                              onChange={(e) =>
                                onChangeNode({
                                  ...node,
                                  config: { ...cfg, tagName: e.target.value },
                                })
                              }
                              placeholder="hot-lead"
                              className={FIELD_INPUT_CLASS}
                            />
                          </div>
                        )}

                        {node.type === 'send_text' && (
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 block">
                              WhatsApp message
                            </label>
                            <textarea
                              rows={3}
                              value={String(cfg.message ?? cfg.text ?? '')}
                              onChange={(e) =>
                                onChangeNode({
                                  ...node,
                                  config: { ...cfg, message: e.target.value },
                                })
                              }
                              placeholder="Type your automated message"
                              className="w-full px-3 py-2 rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/90 focus:bg-white dark:bg-white/[0.06] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none"
                            />
                          </div>
                        )}

                        {node.category !== 'trigger' &&
                          node.type !== 'send_text' &&
                          node.type !== 'assign_agent' &&
                          node.type !== 'condition' &&
                          node.type !== 'add_tag' &&
                          node.type !== 'remove_tag' &&
                          node.type !== 'time_delay' &&
                          node.type !== 'delay' && (
                          <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed whitespace-normal break-words">
                            {summarizeNodeConfig(node)}
                          </p>
                        )}

                        {/* Branch switcher inside expanded branching cards */}
                        {outgoingEdges.length > 1 && (
                          <div className="pt-1 flex items-center gap-1.5 flex-wrap">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400 mr-0.5">
                              <GitBranch className="w-3 h-3" />
                              <span>Branch:</span>
                            </span>
                            {outgoingEdges.map((edge, bIdx) => {
                              const active = activeEdge?.id === edge.id;
                              const label =
                                edge.label || edge.sourceHandle || `Branch ${bIdx + 1}`;
                              return (
                                <button
                                  key={edge.id}
                                  type="button"
                                  onClick={() =>
                                    setBranchSelectionMap((prev) => ({
                                      ...prev,
                                      [node.id]: edge.id,
                                    }))
                                  }
                                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                                    active
                                      ? 'bg-[#0f766e] text-white'
                                      : 'bg-slate-100 dark:bg-white/[0.07] text-slate-600 dark:text-zinc-300'
                                  }`}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Footer Actions: More Options + Delete */}
                        <div className="pt-1 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onInspectNode(node.id)}
                            className="h-8 px-3 rounded-xl bg-slate-100 dark:bg-white/[0.08] hover:bg-slate-200/80 dark:hover:bg-white/[0.14] text-[11.5px] font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer transition"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>More Options</span>
                          </button>

                          {nodes.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onDeleteNode(node.id)}
                              aria-label={`Delete ${node.label}`}
                              className="h-8 px-2.5 rounded-xl text-[11.5px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1 cursor-pointer transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Multi-Branch Navigator Strip for condition, timeout, button, and switch nodes */}
                  {outgoingEdges.length > 1 && (
                    <div className="w-full px-1 pt-1.5 flex items-center justify-center gap-1.5 flex-wrap">
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                        <GitBranch className="w-3 h-3" />
                        <span>Paths:</span>
                      </span>
                      {outgoingEdges.map((edge, bIdx) => {
                        const active = activeEdge?.id === edge.id;
                        const targetLabel = edge.target ? nodeLabelById.get(edge.target) : undefined;
                        const branchName =
                          edge.label || edge.sourceHandle || `Branch ${bIdx + 1}`;
                        return (
                          <button
                            key={edge.id}
                            type="button"
                            onClick={() =>
                              setBranchSelectionMap((prev) => ({
                                ...prev,
                                [node.id]: edge.id,
                              }))
                            }
                            className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold transition cursor-pointer inline-flex items-center gap-1 max-w-full ${
                              active
                                ? 'bg-[#0f766e] text-white shadow-2xs'
                                : 'bg-white/90 dark:bg-white/[0.07] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                            }`}
                          >
                            <span className="truncate">{branchName}</span>
                            {targetLabel && (
                              <span className="opacity-75 truncate max-w-[110px]">
                                → {targetLabel}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Clean Vertical Connector + Circular '+' Insertion Control */}
                  {!isTerminal && (
                    <div className="flex flex-col items-center">
                      <div className="w-[1.5px] h-4 bg-slate-300/90 dark:bg-white/20" />
                      <button
                        type="button"
                        onClick={() =>
                          openPicker({
                            afterNodeId: node.id,
                            sourceHandle: activeEdge?.sourceHandle || 'default',
                            existingTargetId: activeEdge?.target || null,
                            afterNodeCategory: node.category,
                          })
                        }
                        aria-label={`Add step after ${node.label}`}
                        className="w-11 h-11 flex items-center justify-center cursor-pointer group"
                      >
                        <span className="w-8 h-8 rounded-full border border-dashed border-slate-300 dark:border-white/25 bg-white/95 dark:bg-[#1c1c22] group-hover:border-[#0f766e] dark:group-hover:border-teal-400 group-hover:scale-105 text-slate-600 dark:text-zinc-200 group-hover:text-[#0f766e] dark:group-hover:text-teal-300 shadow-xs flex items-center justify-center transition">
                          <Plus className="w-4 h-4" />
                        </span>
                      </button>
                      {activeEdge && (
                        <div className="w-[1.5px] h-4 bg-slate-300/90 dark:bg-white/20" />
                      )}
                    </div>
                  )}
                </React.Fragment>
              );
            })
          )}

          {/* Unlinked Steps (if workflow has disconnected nodes) */}
          {orphanNodes.length > 0 && (
            <div className="w-full mt-5 pt-4 border-t border-slate-200/80 dark:border-white/10 space-y-2">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 px-1 tabular-nums">
                Other Steps ({orphanNodes.length})
              </div>
              {orphanNodes.map((node) => (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => {
                    onSelectNode(node.id);
                    onInspectNode(node.id);
                  }}
                  className="w-full p-3 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#14161c]/90 text-left flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                      {node.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                      {summarizeNodeConfig(node)}
                    </div>
                  </div>
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Mobile Step Picker Bottom Sheet (Unblurred Scrim + Sheet Spring) */}
        <AnimatePresence>
          {insertCtx && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setInsertCtx(null)}
                aria-hidden="true"
                className="fixed inset-0 z-[95] bg-black/[0.08]"
              />
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label="Add Workflow Step"
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={SHEET_SPRING}
                drag="y"
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.35 }}
                onDragEnd={(_e, info) => {
                  if (info.offset.y > 80 || info.velocity.y > 450) {
                    setInsertCtx(null);
                  }
                }}
                className="fixed left-0 right-0 bottom-0 z-[100] max-h-[82vh] flex flex-col rounded-t-[24px] bg-[#f8fafc]/98 dark:bg-[#14161c]/98 border-t border-x border-slate-200/90 dark:border-white/15 shadow-2xl overflow-hidden"
              >
                {/* Grabber */}
                <div className="pt-2.5 pb-1 flex justify-center shrink-0">
                  <span className="w-9 h-1 rounded-full bg-slate-300 dark:bg-white/20" />
                </div>

                {/* Sheet Header */}
                <div className="px-4 pb-3 flex items-center justify-between gap-2 shrink-0">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      {nodes.length === 0 ? 'Choose Trigger' : 'Add Next Step'}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Suggested steps appear first for quick setup
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInsertCtx(null)}
                    aria-label="Close step picker"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Search Well + Category Filter */}
                <div className="px-4 pb-3 space-y-2 shrink-0 border-b border-slate-200/75 dark:border-white/10">
                  <div className="relative salon-tahoe-search-well h-9 rounded-xl px-3 flex items-center gap-2">
                    <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      value={pickerSearch}
                      onChange={(e) => setPickerSearch(e.target.value)}
                      placeholder="Search step or action"
                      className="w-full bg-transparent text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                    />
                    {pickerSearch && (
                      <button
                        type="button"
                        onClick={() => setPickerSearch('')}
                        aria-label="Clear search"
                        className="w-4 h-4 rounded-full bg-slate-300/75 dark:bg-white/16 text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5 stroke-[2.5]" />
                      </button>
                    )}
                  </div>

                  {nodes.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'messaging', label: 'Messaging' },
                          { id: 'logic', label: 'Logic' },
                          { id: 'crm', label: 'CRM' },
                        ] as const
                      ).map((catTab) => (
                        <button
                          key={catTab.id}
                          type="button"
                          onClick={() => setPickerCategory(catTab.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer transition ${
                            pickerCategory === catTab.id
                              ? 'bg-[#0f766e] text-white'
                              : 'bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                          }`}
                        >
                          {catTab.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Scrollable Suggestions + Full Catalog */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {!pickerSearch && pickerCategory === 'all' && suggestedDefs.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold text-[#0f766e] dark:text-teal-300 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        <span>Suggested Next</span>
                      </div>
                      <div className="space-y-1.5">
                        {suggestedDefs.map((def) => {
                          const st = getCategoryStyles(def.category);
                          const Icon = st.icon;
                          return (
                            <button
                              key={`sug-${def.type}`}
                              type="button"
                              onClick={() => handlePickStep(def.type)}
                              className="w-full p-3 rounded-2xl bg-white dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 hover:border-[#0f766e]/40 text-left flex items-center gap-3 cursor-pointer transition"
                            >
                              <div
                                className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center ${st.badge}`}
                              >
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                  {def.label}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                                  {def.subtitle}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                      {pickerSearch || pickerCategory !== 'all' ? 'Matching Steps' : 'All Steps'}
                    </div>
                    {filteredPalette.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500 dark:text-zinc-400">
                        No matching workflow steps found
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {filteredPalette.map((def) => {
                          const st = getCategoryStyles(def.category);
                          const Icon = st.icon;
                          return (
                            <button
                              key={def.type}
                              type="button"
                              onClick={() => handlePickStep(def.type)}
                              className="w-full p-2.5 rounded-2xl bg-white/85 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] text-left flex items-center gap-3 cursor-pointer transition"
                            >
                              <div
                                className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center ${st.badge}`}
                              >
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                  {def.label}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                                  {def.subtitle}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
