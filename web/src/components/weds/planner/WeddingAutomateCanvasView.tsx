'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  ClipboardCheck,
  ClipboardCopy,
  FolderOpen,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  Power,
  Redo2,
  Save,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  X,
  Zap,
} from 'lucide-react';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { readWeddingFunctionGroupsClient } from '@/weds/lib/functionGroups';
import { useActiveWeddingBundle } from './weddingTopBarShared';
import { WeddingReadOnlyGuard } from './WeddingFormControls';
import { WeddingCanvasTraceMap, WeddingWorkflowCanvas2D } from './WeddingWorkflowCanvas2D';
import { WeddingMobileVerticalFlow } from './WeddingMobileVerticalFlow';
import { WeddingWorkflowNodeInspector } from './WeddingWorkflowNodeInspector';
import { WeddingWorkflowLibraryDrawer } from './WeddingWorkflowLibraryDrawer';
import { WeddingWorkflowEventsDrawer } from './WeddingWorkflowEventsDrawer';
import styles from './WeddingAutomateCanvas.module.css';
import {
  computeWeddingAutoLayout,
  getWeddingPaletteDef,
  renderWeddingNodeIcon,
  validateWeddingWorkflowClient,
  WEDDING_CATEGORY_LABELS,
  WEDDING_PALETTE_NODES,
  WeddingStarterFlowOption,
  WeddingWorkflowEdgeData,
  WeddingWorkflowNodeCategory,
  WeddingWorkflowNodeData,
  WeddingWorkflowNodeType,
  WeddingWorkflowRecord,
  WeddingWorkflowRunRecord,
} from './weddingWorkflowTypes';

interface WeddingAutomateCanvasViewProps {
  isDarkMode?: boolean;
  isReadOnly?: boolean;
  onNavigateWeddingSubTab: (subTab: string) => void;
}

interface HistorySnapshot {
  label: string;
  nodes: WeddingWorkflowNodeData[];
  edges: WeddingWorkflowEdgeData[];
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function WeddingAutomateCanvasView({
  isDarkMode = false,
  isReadOnly = false,
  onNavigateWeddingSubTab,
}: WeddingAutomateCanvasViewProps) {
  const { wedding, ceremonies, templates, canEditActiveWedding } = useActiveWeddingBundle();
  const effectiveReadOnly = Boolean(
    isReadOnly || canEditActiveWedding === false || wedding?.myAccess === 'view'
  );
  const weddingId = wedding?._id ? String(wedding._id) : null;
  const venueTimezone = String(wedding?.venueTimezone || 'Asia/Kolkata');

  const [loading, setLoading] = useState(true);
  const [workflows, setWorkflows] = useState<WeddingWorkflowRecord[]>([]);
  const [starterFlows, setStarterFlows] = useState<WeddingStarterFlowOption[]>([]);
  const [activeWorkflowId, setActiveWorkflowId] = useState<string | null>(null);
  const [draftCache, setDraftCache] = useState<
    Record<
      string,
      {
        name: string;
        description: string;
        status: 'draft' | 'active' | 'paused';
        nodes: WeddingWorkflowNodeData[];
        edges: WeddingWorkflowEdgeData[];
        dirty: boolean;
      }
    >
  >({});

  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [inspectedNodeId, setInspectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [highlightedNodeId, setHighlightedNodeId] = useState<string | null>(null);
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [focusNodeNonce, setFocusNodeNonce] = useState(0);
  const [fitViewNonce, setFitViewNonce] = useState(0);
  const [serverDiagnostics, setServerDiagnostics] = useState<{
    errors: any[];
    warnings: any[];
  } | null>(null);

  const [paletteOpen, setPaletteOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [paletteSearch, setPaletteSearch] = useState('');
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryInitialTab, setLibraryInitialTab] = useState<'saved' | 'starters' | 'quick_rules'>('saved');
  const [eventsOpen, setEventsOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [mobileViewMode, setMobileViewMode] = useState<'steps' | 'canvas'>('steps');

  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);
  const historyRef = useRef<Record<string, { undo: HistorySnapshot[]; redo: HistorySnapshot[] }>>({});
  const prevWfRef = useRef<string | null>(null);
  const undoRef = useRef(undoStack);
  const redoRef = useRef(redoStack);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [traceState, setTraceState] = useState<WeddingCanvasTraceMap | undefined>(undefined);
  const [latestRun, setLatestRun] = useState<WeddingWorkflowRunRecord | null>(null);

  const showToast = useCallback((msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((prev) => (prev === msg ? null : prev)), 3600);
  }, []);

  const activeDraft = activeWorkflowId ? draftCache[activeWorkflowId] : undefined;
  const activeNodes = activeDraft?.nodes || [];
  const activeEdges = activeDraft?.edges || [];

  const hydrateWorkflow = useCallback((wf: WeddingWorkflowRecord) => {
    setDraftCache((prev) => ({
      ...prev,
      [wf._id]: {
        name: wf.name,
        description: wf.description || '',
        status: wf.status || 'draft',
        nodes: JSON.parse(JSON.stringify(wf.nodes || [])),
        edges: JSON.parse(JSON.stringify(wf.edges || [])),
        dirty: false,
      },
    }));
  }, []);

  const loadWorkflows = useCallback(
    async (selectFirstIfEmpty = true) => {
      if (!weddingId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const res = await weddingApiFetch(`/planner/weddings/${weddingId}/workflows`);
        const list: WeddingWorkflowRecord[] = Array.isArray(res?.workflows) ? res.workflows : [];
        const starters: WeddingStarterFlowOption[] = Array.isArray(res?.starterFlows)
          ? res.starterFlows
          : [];
        setWorkflows(list);
        setStarterFlows(starters);
        if (selectFirstIfEmpty && list.length > 0) {
          hydrateWorkflow(list[0]);
          setActiveWorkflowId((prev) => (prev && list.some((w) => w._id === prev) ? prev : list[0]._id));
          setTimeout(() => setFitViewNonce((n) => n + 1), 60);
        } else if (list.length === 0) {
          setActiveWorkflowId(null);
        }
      } catch (err: any) {
        showToast(err?.message || 'Unable to load workflows');
      } finally {
        setLoading(false);
      }
    },
    [weddingId, hydrateWorkflow, showToast]
  );

  useEffect(() => {
    void loadWorkflows(true);
  }, [loadWorkflows]);

  useEffect(() => {
    undoRef.current = undoStack;
    redoRef.current = redoStack;
  }, [undoStack, redoStack]);

  useEffect(() => {
    const prevId = prevWfRef.current;
    if (prevId === activeWorkflowId) return;
    if (prevId) {
      historyRef.current[prevId] = { undo: undoRef.current, redo: redoRef.current };
    }
    const next = activeWorkflowId ? historyRef.current[activeWorkflowId] : undefined;
    prevWfRef.current = activeWorkflowId;
    setUndoStack(next?.undo || []);
    setRedoStack(next?.redo || []);
    setTraceState(undefined);
    setLatestRun(null);
  }, [activeWorkflowId]);

  const clientDiagnostics = useMemo(
    () => validateWeddingWorkflowClient(activeNodes, activeEdges),
    [activeNodes, activeEdges]
  );

  const diagnostics = useMemo(() => {
    if (!serverDiagnostics) return clientDiagnostics;
    const seen = new Set(
      [...clientDiagnostics.errors, ...clientDiagnostics.warnings].map(
        (d) => `${d.code}:${d.nodeId || ''}:${d.message}`
      )
    );
    const errors = [...clientDiagnostics.errors];
    const warnings = [...clientDiagnostics.warnings];
    const byNodeId = { ...clientDiagnostics.byNodeId };
    for (const err of serverDiagnostics.errors || []) {
      const k = `${err.code || 'SERVER_ERROR'}:${err.nodeId || ''}:${err.message}`;
      if (!seen.has(k)) {
        seen.add(k);
        errors.push({ level: 'error', code: err.code || 'SERVER_ERROR', nodeId: err.nodeId, message: err.message });
      }
      if (err.nodeId) {
        byNodeId[err.nodeId] = { level: 'error', code: err.code || 'SERVER_ERROR', nodeId: err.nodeId, message: err.message };
      }
    }
    for (const warn of serverDiagnostics.warnings || []) {
      const k = `${warn.code || 'SERVER_WARN'}:${warn.nodeId || ''}:${warn.message}`;
      if (!seen.has(k)) {
        seen.add(k);
        warnings.push({ level: 'warning', code: warn.code || 'SERVER_WARN', nodeId: warn.nodeId, message: warn.message });
      }
      if (warn.nodeId && !byNodeId[warn.nodeId]) {
        byNodeId[warn.nodeId] = { level: 'warning', code: warn.code || 'SERVER_WARN', nodeId: warn.nodeId, message: warn.message };
      }
    }
    return { valid: errors.length === 0, errors, warnings, byNodeId };
  }, [clientDiagnostics, serverDiagnostics]);

  const commitGraphEdit = useCallback(
    (
      nextNodes: WeddingWorkflowNodeData[],
      nextEdges: WeddingWorkflowEdgeData[],
      label: string,
      pushHistory = true
    ) => {
      if (effectiveReadOnly || !activeWorkflowId || !activeDraft) return;
      setServerDiagnostics(null);
      if (pushHistory) {
        setUndoStack((prev) => [
          ...prev.slice(-29),
          {
            label,
            nodes: JSON.parse(JSON.stringify(activeDraft.nodes)),
            edges: JSON.parse(JSON.stringify(activeDraft.edges)),
          },
        ]);
        setRedoStack([]);
      }
      setDraftCache((prev) => ({
        ...prev,
        [activeWorkflowId]: {
          ...prev[activeWorkflowId],
          nodes: nextNodes,
          edges: nextEdges,
          dirty: true,
        },
      }));
    },
    [effectiveReadOnly, activeWorkflowId, activeDraft]
  );

  const handleUndo = useCallback(() => {
    if (!activeWorkflowId || !activeDraft || undoStack.length === 0) return;
    const snap = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [
      ...prev,
      {
        label: snap.label,
        nodes: JSON.parse(JSON.stringify(activeDraft.nodes)),
        edges: JSON.parse(JSON.stringify(activeDraft.edges)),
      },
    ]);
    setDraftCache((prev) => ({
      ...prev,
      [activeWorkflowId]: {
        ...prev[activeWorkflowId],
        nodes: snap.nodes,
        edges: snap.edges,
        dirty: true,
      },
    }));
    showToast(`Undid ${snap.label}`);
  }, [activeWorkflowId, activeDraft, undoStack, showToast]);

  const handleRedo = useCallback(() => {
    if (!activeWorkflowId || !activeDraft || redoStack.length === 0) return;
    const snap = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [
      ...prev,
      {
        label: snap.label,
        nodes: JSON.parse(JSON.stringify(activeDraft.nodes)),
        edges: JSON.parse(JSON.stringify(activeDraft.edges)),
      },
    ]);
    setDraftCache((prev) => ({
      ...prev,
      [activeWorkflowId]: {
        ...prev[activeWorkflowId],
        nodes: snap.nodes,
        edges: snap.edges,
        dirty: true,
      },
    }));
    showToast(`Redid ${snap.label}`);
  }, [activeWorkflowId, activeDraft, redoStack, showToast]);

  const handleCreateBlank = useCallback(async () => {
    if (!weddingId) return;
    try {
      const res = await weddingApiFetch(`/planner/weddings/${weddingId}/workflows`, {
        method: 'POST',
        body: JSON.stringify({ name: 'New Wedding Workflow' }),
      });
      if (res?.workflow) {
        setWorkflows((prev) => [res.workflow, ...prev]);
        hydrateWorkflow(res.workflow);
        setActiveWorkflowId(res.workflow._id);
        setLibraryOpen(false);
        setEventsOpen(false);
        setInspectedNodeId(null);
        setTimeout(() => setFitViewNonce((n) => n + 1), 60);
        showToast('Created blank Wedding workflow');
      }
    } catch (err: any) {
      showToast(err?.message || 'Unable to create workflow');
    }
  }, [weddingId, hydrateWorkflow, showToast]);

  const handleCloneStarter = useCallback(
    async (starterKey: string) => {
      if (!weddingId) return;
      try {
        const res = await weddingApiFetch(`/planner/weddings/${weddingId}/workflows`, {
          method: 'POST',
          body: JSON.stringify({ starterKey }),
        });
        if (res?.workflow) {
          setWorkflows((prev) => [res.workflow, ...prev]);
          hydrateWorkflow(res.workflow);
          setActiveWorkflowId(res.workflow._id);
          setEventsOpen(false);
          setInspectedNodeId(null);
          setTimeout(() => setFitViewNonce((n) => n + 1), 60);
          showToast(`Cloned "${res.workflow.name}" to canvas`);
        }
      } catch (err: any) {
        showToast(err?.message || 'Unable to clone Starter Flow');
      }
    },
    [weddingId, hydrateWorkflow, showToast]
  );

  const handleDuplicateWorkflow = useCallback(
    async (wf: WeddingWorkflowRecord) => {
      if (!weddingId) return;
      try {
        const res = await weddingApiFetch(`/planner/weddings/${weddingId}/workflows`, {
          method: 'POST',
          body: JSON.stringify({
            name: `${wf.name} (Copy)`,
            description: wf.description,
            category: wf.category,
            nodes: wf.nodes,
            edges: wf.edges,
          }),
        });
        if (res?.workflow) {
          setWorkflows((prev) => [res.workflow, ...prev]);
          hydrateWorkflow(res.workflow);
          setActiveWorkflowId(res.workflow._id);
          showToast(`Duplicated "${wf.name}"`);
        }
      } catch (err: any) {
        showToast(err?.message || 'Unable to duplicate workflow');
      }
    },
    [weddingId, hydrateWorkflow, showToast]
  );

  const handleSave = useCallback(
    async (statusOverride?: 'draft' | 'active' | 'paused') => {
      if (!weddingId || !activeWorkflowId || !activeDraft) return;
      setSaving(true);
      try {
        const res = await weddingApiFetch(
          `/planner/weddings/${weddingId}/workflows/${activeWorkflowId}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              name: activeDraft.name,
              description: activeDraft.description,
              status: statusOverride || activeDraft.status,
              nodes: activeDraft.nodes,
              edges: activeDraft.edges,
            }),
          }
        );
        if (res?.workflow) {
          setWorkflows((prev) =>
            prev.map((w) => (w._id === res.workflow._id ? res.workflow : w))
          );
          hydrateWorkflow(res.workflow);
          showToast(
            statusOverride === 'active'
              ? 'Workflow validated & activated'
              : statusOverride === 'paused'
              ? 'Workflow paused'
              : 'Workflow saved'
          );
        }
      } catch (err: any) {
        setDiagnosticsOpen(true);
        showToast(err?.message || 'Fix validation errors before saving');
      } finally {
        setSaving(false);
      }
    },
    [weddingId, activeWorkflowId, activeDraft, hydrateWorkflow, showToast]
  );

  const handleValidate = useCallback(async () => {
    if (!weddingId || !activeWorkflowId || !activeDraft) return;
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${weddingId}/workflows/${activeWorkflowId}/validate`,
        {
          method: 'POST',
          body: JSON.stringify({ nodes: activeDraft.nodes, edges: activeDraft.edges }),
        }
      );
      setServerDiagnostics({
        errors: Array.isArray(res?.errors) ? res.errors : [],
        warnings: Array.isArray(res?.warnings) ? res.warnings : [],
      });
      if (res?.valid) {
        showToast(
          res.warnings?.length > 0
            ? `Valid DAG (${res.warnings.length} note${res.warnings.length === 1 ? '' : 's'})`
            : 'Workflow validated cleanly — zero errors'
        );
        if (res.warnings?.length > 0) setDiagnosticsOpen(true);
      } else {
        setDiagnosticsOpen(true);
        const firstErr = res?.errors?.[0];
        if (firstErr?.nodeId) {
          setFocusNodeId(firstErr.nodeId);
          setFocusNodeNonce((n) => n + 1);
          setHighlightedNodeId(firstErr.nodeId);
        }
        showToast(firstErr?.message || 'Validation issues found');
      }
    } catch (err: any) {
      showToast(err?.message || 'Validation check failed');
    }
  }, [weddingId, activeWorkflowId, activeDraft, showToast]);

  const handleAutoLayout = useCallback(() => {
    if (!activeDraft || activeNodes.length === 0) return;
    const positions = computeWeddingAutoLayout(activeNodes, activeEdges);
    const next = activeNodes.map((n) => (positions[n.id] ? { ...n, position: positions[n.id] } : n));
    commitGraphEdit(next, activeEdges, 'Auto-Layout');
    setTimeout(() => setFitViewNonce((n) => n + 1), 40);
    showToast('Tidied DAG spacing');
  }, [activeDraft, activeNodes, activeEdges, commitGraphEdit, showToast]);

  const handleTestRun = useCallback(async () => {
    if (!weddingId || !activeWorkflowId || !activeDraft) return;
    setTesting(true);
    setLibraryOpen(false);
    setDiagnosticsOpen(false);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${weddingId}/workflows/${activeWorkflowId}/test-run`,
        {
          method: 'POST',
          body: JSON.stringify({
            mode: 'dry_run',
            nodes: activeDraft.nodes,
            edges: activeDraft.edges,
          }),
        }
      );
      const traces: Array<{ nodeId: string; status: string; message: string }> =
        res?.nodeTraces || [];
      const passedIds: string[] = [];
      const skippedIds: string[] = [];
      const failedIds: string[] = [];
      const byNodeMessage: Record<string, string> = {};
      for (const tr of traces) {
        byNodeMessage[tr.nodeId] = tr.message;
        if (tr.status === 'passed') passedIds.push(tr.nodeId);
        else if (tr.status === 'failed') failedIds.push(tr.nodeId);
        else skippedIds.push(tr.nodeId);
      }
      setTraceState({ passedIds, skippedIds, failedIds, byNodeMessage });
      if (res?.run) setLatestRun(res.run);
      setInspectedNodeId(null);
      setEventsOpen(true);
      showToast(
        `Dry-run complete: ${res?.sentCount ?? 0} ready · ${res?.skippedCount ?? 0} protected/skipped`
      );
    } catch (err: any) {
      setDiagnosticsOpen(true);
      showToast(err?.message || 'Test Run failed');
    } finally {
      setTesting(false);
    }
  }, [weddingId, activeWorkflowId, activeDraft, showToast]);

  const handleDeleteWorkflow = useCallback(
    async (wfId: string) => {
      if (!weddingId) return;
      try {
        await weddingApiFetch(`/planner/weddings/${weddingId}/workflows/${wfId}`, {
          method: 'DELETE',
        });
        const remaining = workflows.filter((w) => w._id !== wfId);
        setWorkflows(remaining);
        if (activeWorkflowId === wfId) {
          if (remaining[0]) {
            hydrateWorkflow(remaining[0]);
            setActiveWorkflowId(remaining[0]._id);
          } else {
            setActiveWorkflowId(null);
          }
        }
        showToast('Deleted workflow');
      } catch (err: any) {
        showToast(err?.message || 'Unable to delete workflow');
      }
    },
    [weddingId, workflows, activeWorkflowId, hydrateWorkflow, showToast]
  );

  const handleAddNodeAtPosition = useCallback(
    (type: WeddingWorkflowNodeType, position?: { x: number; y: number }) => {
      if (!activeDraft) return;
      const def = getWeddingPaletteDef(type);
      const lastNode = activeNodes[activeNodes.length - 1];
      const pos = position || {
        x: lastNode ? Math.round((lastNode.position.x + 320) / 20) * 20 : 100,
        y: lastNode ? lastNode.position.y : 180,
      };
      const newNode: WeddingWorkflowNodeData = {
        id: createId('n'),
        type: def.type,
        category: def.category,
        label: def.label,
        position: pos,
        data: { ...(def.defaultData || {}) },
      };
      const nextNodes = [...activeNodes, newNode];
      let nextEdges = activeEdges;
      if (!position && lastNode && def.category !== 'trigger') {
        nextEdges = [
          ...activeEdges,
          {
            id: createId('e'),
            source: lastNode.id,
            sourceHandle: lastNode.type === 'logic_if_branch' ? 'true' : 'default',
            target: newNode.id,
            targetHandle: 'default',
          },
        ];
      }
      commitGraphEdit(nextNodes, nextEdges, `Add ${def.label}`);
      setSelectedNodeIds([newNode.id]);
      setInspectedNodeId(newNode.id);
    },
    [activeDraft, activeNodes, activeEdges, commitGraphEdit]
  );

  const handleInsertMobileStepAfter = useCallback(
    (
      type: WeddingWorkflowNodeType,
      afterNodeId: string | null,
      sourceHandle = 'default',
      existingTargetId?: string | null
    ) => {
      if (!activeDraft) return;
      const def = getWeddingPaletteDef(type);
      const afterNode = afterNodeId ? activeNodes.find((n) => n.id === afterNodeId) : null;
      const newNode: WeddingWorkflowNodeData = {
        id: createId('n'),
        type: def.type,
        category: def.category,
        label: def.label,
        position: {
          x: afterNode ? afterNode.position.x + 320 : 100,
          y: afterNode ? afterNode.position.y : 180,
        },
        data: { ...(def.defaultData || {}) },
      };
      let nextEdges = [...activeEdges];
      if (afterNodeId) {
        if (existingTargetId) {
          nextEdges = nextEdges.filter(
            (e) =>
              !(
                e.source === afterNodeId &&
                e.target === existingTargetId &&
                (e.sourceHandle || 'default') === sourceHandle
              )
          );
          nextEdges.push({
            id: createId('e'),
            source: newNode.id,
            sourceHandle: newNode.type === 'logic_if_branch' ? 'true' : 'default',
            target: existingTargetId,
            targetHandle: 'default',
          });
        }
        nextEdges.push({
          id: createId('e'),
          source: afterNodeId,
          sourceHandle,
          target: newNode.id,
          targetHandle: 'default',
          ...(sourceHandle === 'true'
            ? { label: 'True' }
            : sourceHandle === 'false'
            ? { label: 'False' }
            : {}),
        });
      }
      commitGraphEdit([...activeNodes, newNode], nextEdges, `Insert ${def.label}`);
      setSelectedNodeIds([newNode.id]);
      setInspectedNodeId(newNode.id);
    },
    [activeDraft, activeNodes, activeEdges, commitGraphEdit]
  );

  const handleDeleteNodes = useCallback(
    (idsToDelete: string[]) => {
      if (!activeDraft || idsToDelete.length === 0) return;
      const idSet = new Set(idsToDelete);
      commitGraphEdit(
        activeNodes.filter((n) => !idSet.has(n.id)),
        activeEdges.filter((e) => !idSet.has(e.source) && !idSet.has(e.target)),
        idsToDelete.length > 1 ? 'Delete steps' : 'Delete step'
      );
      setSelectedNodeIds([]);
      if (inspectedNodeId && idSet.has(inspectedNodeId)) setInspectedNodeId(null);
    },
    [activeDraft, activeNodes, activeEdges, inspectedNodeId, commitGraphEdit]
  );

  const handleConnectEdge = useCallback(
    (sourceId: string, sourceHandle: string, targetId: string, label?: string) => {
      if (!activeDraft) return;
      if (sourceId === targetId) {
        showToast('Cannot connect a step to itself');
        return;
      }
      const srcNode = activeNodes.find((n) => n.id === sourceId);
      const tgtNode = activeNodes.find((n) => n.id === targetId);
      if (!srcNode || !tgtNode) return;
      if (tgtNode.category === 'trigger') {
        showToast('Triggers start the workflow and cannot receive incoming wires');
        return;
      }
      const cleanHandle = sourceHandle || 'default';
      const exists = activeEdges.some(
        (e) =>
          e.source === sourceId &&
          e.target === targetId &&
          (e.sourceHandle || 'default') === cleanHandle
      );
      if (exists) {
        showToast('These steps are already connected');
        return;
      }

      // Prevent DAG cycle (reachable target -> source)
      const visited = new Set<string>();
      const q = [targetId];
      let createsCycle = false;
      while (q.length > 0) {
        const cur = q.shift()!;
        if (cur === sourceId) {
          createsCycle = true;
          break;
        }
        if (visited.has(cur)) continue;
        visited.add(cur);
        for (const e of activeEdges) {
          if (e.source === cur && !visited.has(e.target)) {
            q.push(e.target);
          }
        }
      }
      if (createsCycle) {
        showToast('Connection blocked: loops are not allowed in workflows');
        return;
      }

      commitGraphEdit(
        activeNodes,
        [
          ...activeEdges,
          {
            id: createId('e'),
            source: sourceId,
            sourceHandle: cleanHandle,
            target: targetId,
            targetHandle: 'default',
            ...(label ? { label } : {}),
          },
        ],
        'Connect step'
      );
      showToast(`Connected ${srcNode.label} → ${tgtNode.label}`);
    },
    [activeDraft, activeNodes, activeEdges, commitGraphEdit, showToast]
  );

  const handleDuplicateSingleNode = useCallback(
    (nodeId: string) => {
      const orig = activeNodes.find((n) => n.id === nodeId);
      if (!orig) return;
      const copy: WeddingWorkflowNodeData = {
        ...orig,
        id: createId('n'),
        label: `${orig.label} (Copy)`,
        position: { x: orig.position.x + 40, y: orig.position.y + 40 },
        data: { ...(orig.data || {}) },
      };
      commitGraphEdit([...activeNodes, copy], activeEdges, `Duplicate ${orig.label}`);
      setSelectedNodeIds([copy.id]);
      setInspectedNodeId(copy.id);
    },
    [activeNodes, activeEdges, commitGraphEdit]
  );

  // Keyboard shortcuts (Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z, Cmd/Ctrl+S)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleSave]);

  const inspectedNode = inspectedNodeId
    ? activeNodes.find((n) => n.id === inspectedNodeId) || null
    : null;

  const filteredPalette = useMemo(() => {
    const q = paletteSearch.trim().toLowerCase();
    if (!q) return WEDDING_PALETTE_NODES;
    return WEDDING_PALETTE_NODES.filter(
      (p) =>
        p.label.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q)
    );
  }, [paletteSearch]);

  if (!weddingId) {
    return (
      <div className="h-full w-full flex items-center justify-center p-6">
        <div className="max-w-md rounded-3xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-6 text-center space-y-3 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Select a Wedding Workspace First
          </h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Visual automation workflows are scoped to an individual wedding workspace so guest data stays completely isolated.
          </p>
          <button
            type="button"
            onClick={() => onNavigateWeddingSubTab('weddings')}
            className="min-h-[44px] px-4 rounded-xl bg-[#008069] text-white text-xs font-semibold cursor-pointer"
          >
            Go to All Weddings
          </button>
        </div>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-tahoe-tooltip-scope="true"
        className={`relative w-full h-full flex flex-col overflow-y-auto overflow-x-hidden lg:overflow-hidden pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0 ${styles.studioShell} ${
          isDarkMode ? styles.studioShellDark : ''
        }`}
      >
        {/* Top Floating Optical Liquid Glass Studio Toolbar */}
        <header className="relative z-20 px-3 pt-3 pb-1 shrink-0">
          <div className="salon-tahoe-toolbar rounded-2xl p-2 flex items-center justify-between gap-2 flex-wrap">
            {/* Left Group: Library, + New, Events, Active Title & Status Toggle */}
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setEventsOpen(false);
                  setInspectedNodeId(null);
                  setLibraryInitialTab('saved');
                  setLibraryOpen((v) => !v);
                }}
                aria-label="Open Workflow Library"
                className={`min-h-[44px] md:min-h-[32px] h-11 md:h-8 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  libraryOpen
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-black/[0.04] dark:bg-[#17181b] text-slate-800 dark:text-zinc-100 hover:bg-black/[0.08] dark:hover:bg-[#1c1c22]'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Library</span>
              </button>

              {!effectiveReadOnly && (
                <button
                  type="button"
                  onClick={() => void handleCreateBlank()}
                  aria-label="New Workflow"
                  className="min-h-[44px] md:min-h-[32px] h-11 md:h-8 px-3 rounded-xl text-xs font-medium bg-black/[0.04] dark:bg-[#17181b] text-slate-700 dark:text-zinc-200 hover:bg-black/[0.08] dark:hover:bg-[#1c1c22] inline-flex items-center gap-1 cursor-pointer transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setLibraryOpen(false);
                  setInspectedNodeId(null);
                  setEventsOpen((v) => !v);
                }}
                aria-label="Workflow Events History"
                className={`min-h-[44px] md:min-h-[32px] h-11 md:h-8 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                  eventsOpen
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-black/[0.04] dark:bg-[#17181b] text-slate-700 dark:text-zinc-200 hover:bg-black/[0.08] dark:hover:bg-[#1c1c22]'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Events</span>
              </button>

              {activeDraft && (
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <input
                    type="text"
                    disabled={effectiveReadOnly}
                    value={activeDraft.name}
                    onChange={(e) => {
                      if (!activeWorkflowId || effectiveReadOnly) return;
                      setDraftCache((prev) => ({
                        ...prev,
                        [activeWorkflowId]: { ...activeDraft, name: e.target.value, dirty: true },
                      }));
                    }}
                    aria-label="Workflow title"
                    className="w-36 sm:w-52 min-h-[44px] md:min-h-[32px] h-11 md:h-8 px-2.5 text-base md:text-[13px] font-semibold rounded-xl bg-transparent hover:bg-black/[0.04] focus:bg-white dark:hover:bg-[#17181b] dark:focus:bg-[#14151a] text-slate-900 dark:text-white outline-none border border-transparent focus:border-slate-400 dark:focus:border-white/25 transition disabled:opacity-75"
                  />
                  <button
                    type="button"
                    disabled={effectiveReadOnly}
                    onClick={() =>
                      void handleSave(activeDraft.status === 'active' ? 'paused' : 'active')
                    }
                    className={`min-h-[44px] md:min-h-[32px] h-11 md:h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition disabled:opacity-50 ${
                      activeDraft.status === 'active'
                        ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400'
                        : 'bg-black/[0.04] dark:bg-[#17181b] text-slate-600 dark:text-zinc-300'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{activeDraft.status === 'active' ? 'Active' : activeDraft.status === 'paused' ? 'Paused' : 'Draft'}</span>
                  </button>
                  <div className="md:hidden">
                    <SalonSegmentedControl<'steps' | 'canvas'>
                      layoutId="wedding-automate-mobile-view"
                      ariaLabel="Mobile workflow view"
                      compact={false}
                      buttonClassName="min-h-[38px] px-3 text-xs"
                      value={mobileViewMode}
                      onChange={(mode) => {
                        setMobileViewMode(mode);
                        if (mode === 'canvas') {
                          setTimeout(() => setFitViewNonce((n) => n + 1), 40);
                        }
                      }}
                      options={[
                        { value: 'steps', label: 'Steps' },
                        { value: 'canvas', label: 'Canvas' },
                      ]}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Right Group: Undo, Redo, Validate, Auto-Layout, Test Run, Save */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {activeDraft && (
                <>
                  <button
                    type="button"
                    disabled={effectiveReadOnly || undoStack.length === 0}
                    onClick={handleUndo}
                    aria-label="Undo"
                    data-tahoe-tooltip="Undo (Cmd+Z)"
                    className="min-h-[44px] min-w-[44px] md:min-h-[32px] md:min-w-[32px] md:w-8 md:h-8 rounded-xl bg-black/[0.04] dark:bg-[#17181b] text-slate-700 dark:text-zinc-200 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={effectiveReadOnly || redoStack.length === 0}
                    onClick={handleRedo}
                    aria-label="Redo"
                    data-tahoe-tooltip="Redo (Cmd+Shift+Z)"
                    className="min-h-[44px] min-w-[44px] md:min-h-[32px] md:min-w-[32px] md:w-8 md:h-8 rounded-xl bg-black/[0.04] dark:bg-[#17181b] text-slate-700 dark:text-zinc-200 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                  >
                    <Redo2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleValidate()}
                    aria-label="Validate workflow"
                    data-tahoe-tooltip="Validate graph"
                    className={`min-h-[44px] md:min-h-[32px] h-11 md:h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      diagnostics.errors.length > 0
                        ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                        : 'bg-black/[0.04] dark:bg-[#17181b] text-slate-700 dark:text-zinc-200'
                    }`}
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Validate</span>
                  </button>
                  {!effectiveReadOnly && (
                    <button
                      type="button"
                      onClick={handleAutoLayout}
                      aria-label="Auto-Layout workflow"
                      data-tahoe-tooltip="Smart Arrange (Auto-Layout)"
                      className="hidden sm:inline-flex min-h-[32px] h-8 px-2.5 rounded-xl bg-black/[0.04] dark:bg-[#17181b] text-slate-700 dark:text-zinc-200 text-xs font-semibold items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Auto-Layout</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={effectiveReadOnly || testing}
                    onClick={() => void handleTestRun()}
                    className="min-h-[44px] md:min-h-[32px] h-11 md:h-8 px-3 rounded-xl bg-black/[0.05] dark:bg-[#17181b] hover:bg-black/[0.09] dark:hover:bg-[#1c1c22] text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{testing ? 'Running' : 'Test Run'}</span>
                  </button>
                  {!effectiveReadOnly && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave()}
                      className="min-h-[44px] md:min-h-[32px] h-11 md:h-8 px-3.5 rounded-xl bg-[#008069] hover:bg-[#006a56] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{saving ? 'Saving' : 'Save'}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {statusNotice && (
            <div className="absolute left-1/2 -translate-x-1/2 top-20 z-50 max-w-[min(420px,calc(100vw-2rem))] text-center px-3.5 py-1.5 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium shadow-lg pointer-events-none">
              {statusNotice}
            </div>
          )}

          {diagnosticsOpen && (diagnostics.errors.length > 0 || diagnostics.warnings.length > 0) && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute right-4 top-20 w-[340px] max-w-[calc(100vw-2rem)] z-50 rounded-2xl p-3.5 space-y-2 bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/15 shadow-xl"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white">
                  Workflow Validation Checks
                </h4>
                <button
                  type="button"
                  onClick={() => setDiagnosticsOpen(false)}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 hover:bg-black/5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="max-h-60 overflow-y-auto space-y-1.5">
                {[...diagnostics.errors, ...diagnostics.warnings].map((issue, idx) => (
                  <button
                    key={`${issue.code}-${idx}`}
                    type="button"
                    onClick={() => {
                      if (issue.nodeId) {
                        setSelectedNodeIds([issue.nodeId]);
                        setInspectedNodeId(issue.nodeId);
                        setFocusNodeId(issue.nodeId);
                        setFocusNodeNonce((n) => n + 1);
                        setHighlightedNodeId(issue.nodeId);
                        setEventsOpen(false);
                      }
                      setDiagnosticsOpen(false);
                    }}
                    className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/10 hover:border-[#008069] flex items-start gap-2 cursor-pointer"
                  >
                    {issue.level === 'error' ? (
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    )}
                    <span className="text-[11.5px] text-slate-700 dark:text-zinc-200">
                      {issue.message}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </header>

        {/* Main Workspace */}
        <div className="relative flex-1 flex min-h-0 lg:overflow-hidden">
          {/* Palette Toggle Pill (Desktop/Tablet) */}
          {!paletteOpen && activeDraft && (
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className={`hidden md:flex absolute top-3 left-3 z-20 items-center gap-1.5 h-9 px-3 rounded-2xl text-xs font-medium text-slate-800 dark:text-white cursor-pointer ${styles.glassPanel}`}
            >
              <PanelLeftOpen className="w-4 h-4" />
              <span>Blocks</span>
            </button>
          )}

          {/* Left Collapsible Building Blocks Palette */}
          {paletteOpen && activeDraft && (
            <aside className="hidden md:flex m-3 mr-0 flex-col w-[264px] z-20 rounded-3xl overflow-hidden shrink-0 bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 shadow-lg">
              <div className="px-3.5 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[13.5px] font-semibold text-slate-900 dark:text-white">
                    Wedding Blocks
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Drag onto canvas or click to add
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPaletteOpen(false)}
                  aria-label="Collapse palette"
                  className="w-7 h-7 rounded-xl flex items-center justify-center text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </div>

              <div className="px-3.5 pb-2.5">
                <div className="salon-tahoe-search-well h-8 px-2.5 rounded-xl flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={paletteSearch}
                    onChange={(e) => setPaletteSearch(e.target.value)}
                    placeholder="Filter blocks"
                    className="flex-1 min-w-0 bg-transparent text-xs text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
                  />
                  {paletteSearch && (
                    <button
                      type="button"
                      onClick={() => setPaletteSearch('')}
                      className="w-4 h-4 rounded-full bg-slate-300/80 dark:bg-white/15 flex items-center justify-center text-slate-600 cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className={`flex-1 overflow-y-auto px-3 pb-4 space-y-4 ${styles.customScroll}`}>
                {(['trigger', 'logic', 'action'] as WeddingWorkflowNodeCategory[]).map((cat) => {
                  const items = filteredPalette.filter((p) => p.category === cat);
                  if (items.length === 0) return null;
                  return (
                    <div key={cat} className="space-y-1.5">
                      <h3 className="px-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wide">
                        {WEDDING_CATEGORY_LABELS[cat]}
                      </h3>
                      <div className="space-y-1">
                        {items.map((def) => (
                          <div
                            key={def.type}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData('application/tharo-wedding-node-type', def.type);
                              e.dataTransfer.effectAllowed = 'copy';
                            }}
                            onClick={() => handleAddNodeAtPosition(def.type)}
                            className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-grab active:cursor-grabbing transition"
                          >
                            <div
                              className={`w-7 h-7 rounded-[7px] ${def.accentBg} flex items-center justify-center shrink-0 shadow-xs`}
                            >
                              {renderWeddingNodeIcon(def.type, 'w-3.5 h-3.5 text-white')}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-slate-800 dark:text-zinc-100 leading-snug break-words">
                                {def.label}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 leading-snug break-words">
                                {def.subtitle}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </aside>
          )}

          {/* Center Dot-Grid Canvas */}
          <div className="relative flex-1 min-h-0 lg:h-full lg:overflow-hidden">
            {loading ? (
              <div className="w-full h-full flex items-center justify-center text-xs text-slate-500 dark:text-zinc-400">
                Loading Wedding Automate Canvas...
              </div>
            ) : !activeDraft ? (
              <div className="w-full h-full flex items-center justify-center px-6">
                {/* Centered Empty State Card mirroring Salon OS 1:1 */}
                <div className="max-w-md rounded-3xl p-6 text-center space-y-3 bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 shadow-lg">
                  <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white">
                    No active workflow selected
                  </h3>
                  <p className="text-[12.5px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                    Open an existing automation from the Library, clone a Starter Flow, or start a fresh blank canvas.
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setLibraryInitialTab('starters');
                        setLibraryOpen(true);
                      }}
                      className="min-h-[44px] md:min-h-[36px] px-4 py-2 rounded-xl bg-black/5 dark:bg-white/10 text-xs font-semibold text-slate-800 dark:text-white cursor-pointer"
                    >
                      Open Library
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCreateBlank()}
                      className="min-h-[44px] md:min-h-[36px] px-4 py-2 rounded-xl bg-[#008069] hover:bg-[#006a56] text-white text-xs font-semibold cursor-pointer"
                    >
                      New Workflow
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className={`${mobileViewMode === 'steps' ? 'block' : 'hidden'} md:hidden h-full`}>
                  <WeddingMobileVerticalFlow
                    nodes={activeNodes}
                    edges={activeEdges}
                    selectedNodeIds={selectedNodeIds}
                    diagnosticsByNode={diagnostics.byNodeId}
                    traceState={traceState}
                    isReadOnly={effectiveReadOnly}
                    onSelectNode={(id) => {
                      setSelectedNodeIds(id ? [id] : []);
                      if (!id) setInspectedNodeId(null);
                    }}
                    onInspectNode={(id) => {
                      setInspectedNodeId(id);
                      setSelectedNodeIds([id]);
                      setEventsOpen(false);
                    }}
                    onInsertStepAfter={handleInsertMobileStepAfter}
                    onConnectExistingStep={handleConnectEdge}
                    onDeleteNode={(id) => handleDeleteNodes([id])}
                  />
                </div>

                <div className={`${mobileViewMode === 'canvas' ? 'block' : 'hidden'} md:block h-full`}>
                  <WeddingWorkflowCanvas2D
                    nodes={activeNodes}
                    edges={activeEdges}
                    selectedNodeIds={selectedNodeIds}
                    selectedEdgeId={selectedEdgeId}
                    highlightedNodeId={highlightedNodeId}
                    diagnosticsByNode={diagnostics.byNodeId}
                    traceState={traceState}
                    fitViewNonce={fitViewNonce}
                    focusNodeId={focusNodeId}
                    focusNodeNonce={focusNodeNonce}
                    readOnly={effectiveReadOnly}
                    isDarkMode={isDarkMode}
                    rightDrawerOffsetPx={
                      eventsOpen ? 412 : inspectedNode ? 376 : 0
                    }
                    onSelectNodes={(ids) => {
                      setSelectedNodeIds(ids);
                      if (ids.length === 0 || ids.length > 1) setInspectedNodeId(null);
                    }}
                    onInspectNode={(id) => {
                      setInspectedNodeId(id);
                      if (id) {
                        setSelectedNodeIds([id]);
                        setEventsOpen(false);
                      }
                    }}
                    onSelectEdge={setSelectedEdgeId}
                    onMoveNodes={(positions, label) => {
                      const next = activeNodes.map((n) =>
                        positions[n.id] ? { ...n, position: positions[n.id] } : n
                      );
                      commitGraphEdit(next, activeEdges, label || 'Move node');
                    }}
                    onDropPaletteNode={(type, pos) =>
                      handleAddNodeAtPosition(type as WeddingWorkflowNodeType, pos)
                    }
                    onConnectEdge={handleConnectEdge}
                    onDeleteNode={(id) => handleDeleteNodes([id])}
                    onDeleteNodes={handleDeleteNodes}
                    onDeleteEdge={(edgeId) => {
                      commitGraphEdit(
                        activeNodes,
                        activeEdges.filter((e) => e.id !== edgeId),
                        'Remove connection'
                      );
                      setSelectedEdgeId(null);
                    }}
                    onUpdateEdgeLabel={(edgeId, label) => {
                      commitGraphEdit(
                        activeNodes,
                        activeEdges.map((e) => (e.id === edgeId ? { ...e, label } : e)),
                        'Rename branch',
                        false
                      );
                    }}
                  />
                </div>
              </>
            )}

            <AnimatePresence>
              {libraryOpen && (
                <WeddingWorkflowLibraryDrawer
                  workflows={workflows}
                  starterFlows={starterFlows}
                  activeWorkflowId={activeWorkflowId}
                  initialTab={libraryInitialTab}
                  isReadOnly={effectiveReadOnly}
                  onSelectWorkflow={(wf) => {
                    hydrateWorkflow(wf);
                    setActiveWorkflowId(wf._id);
                    setSelectedNodeIds([]);
                    setInspectedNodeId(null);
                    setTimeout(() => setFitViewNonce((n) => n + 1), 60);
                  }}
                  onCreateBlank={() => void handleCreateBlank()}
                  onCloneStarter={(key) => void handleCloneStarter(key)}
                  onDuplicateWorkflow={(wf) => void handleDuplicateWorkflow(wf)}
                  onToggleWorkflowStatus={(wf) => {
                    hydrateWorkflow(wf);
                    setActiveWorkflowId(wf._id);
                    void weddingApiFetch(`/planner/weddings/${weddingId}/workflows/${wf._id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ status: wf.status === 'active' ? 'paused' : 'active' }),
                    }).then((res) => {
                      if (res?.workflow) {
                        setWorkflows((prev) =>
                          prev.map((w) => (w._id === res.workflow._id ? res.workflow : w))
                        );
                        hydrateWorkflow(res.workflow);
                      }
                    });
                  }}
                  onDeleteWorkflow={handleDeleteWorkflow}
                  onNavigateWeddingSubTab={onNavigateWeddingSubTab}
                  onClose={() => setLibraryOpen(false)}
                />
              )}

              {inspectedNode && activeDraft && !eventsOpen && (
                <WeddingWorkflowNodeInspector
                  node={inspectedNode}
                  ceremonies={ceremonies || []}
                  templates={templates || []}
                  functionGroups={readWeddingFunctionGroupsClient(wedding)}
                  venueTimezone={venueTimezone}
                  diagnostic={diagnostics.byNodeId[inspectedNode.id]}
                  isReadOnly={effectiveReadOnly}
                  onChangeNode={(updated) =>
                    commitGraphEdit(
                      activeNodes.map((n) => (n.id === updated.id ? updated : n)),
                      activeEdges,
                      `Configure ${updated.label}`,
                      false
                    )
                  }
                  onDuplicateNode={handleDuplicateSingleNode}
                  onDeleteNode={(id) => handleDeleteNodes([id])}
                  onClose={() => setInspectedNodeId(null)}
                />
              )}

              {eventsOpen && (
                <WeddingWorkflowEventsDrawer
                  weddingId={weddingId}
                  workflowId={activeWorkflowId}
                  workflowName={activeDraft?.name}
                  latestRunOverride={latestRun}
                  onFocusNode={(nodeId) => {
                    setHighlightedNodeId(nodeId);
                    setSelectedNodeIds([nodeId]);
                    setInspectedNodeId(nodeId);
                    setFocusNodeId(nodeId);
                    setFocusNodeNonce((n) => n + 1);
                    setEventsOpen(false);
                  }}
                  onClose={() => setEventsOpen(false)}
                />
              )}

              {selectedNodeIds.length > 1 && !effectiveReadOnly && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className={`absolute top-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-full ${styles.glassPanel}`}
                >
                  <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100 tabular-nums">
                    {selectedNodeIds.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDuplicateSingleNode(selectedNodeIds[0])}
                    className="px-2.5 py-1 rounded-full text-xs font-medium bg-black/5 dark:bg-white/10 text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ClipboardCopy className="w-3 h-3" />
                    <span>Clone First</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteNodes(selectedNodeIds)}
                    className="px-2.5 py-1 rounded-full text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                </div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
