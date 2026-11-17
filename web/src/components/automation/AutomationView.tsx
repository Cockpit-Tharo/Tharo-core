'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { MotionConfig, AnimatePresence } from 'framer-motion';
import { Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import {
  WorkflowDocument,
  WorkflowNodeData,
  WorkflowEdgeData,
  PALETTE_NODES,
  CATEGORY_LABELS,
  NodeCategory,
  StarterWorkflowTemplate,
  WORKFLOW_CLIPBOARD_STORAGE_KEY,
  WORKFLOW_OPEN_TABS_KEY,
  WorkflowClipboardPayload,
  getPaletteDef,
  getErrorMessage,
  normalizeWorkflowNodes,
  serializeNodesForApi
} from './AutomationTypes';
import { NodeIconBadge } from './NodeIconBadge';
import { WorkflowCanvas } from './WorkflowCanvas';
import { NodeInspectorPanel } from './NodeInspectorPanel';
import { WorkflowsLibraryDrawer } from './WorkflowsLibraryDrawer';
import { WorkflowRunLogsDrawer } from './WorkflowRunLogsDrawer';
import { WorkflowSimulatorModal } from './WorkflowSimulatorModal';
import {
  FolderOpen,
  Plus,
  Save,
  Undo2,
  Redo2,
  Sparkles,
  Play,
  History,
  Power,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  ClipboardCopy,
  ClipboardPaste
} from 'lucide-react';
import styles from './AutomationStudio.module.css';

interface AutomationViewProps {
  tenant: Tenant | null;
  isDarkMode?: boolean;
}

interface HistorySnapshot {
  label: string;
  nodes: WorkflowNodeData[];
  edges: WorkflowEdgeData[];
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function inferTriggerType(nodes: WorkflowNodeData[]): string {
  const firstTrigger = nodes.find((n) => n.category === 'trigger');
  if (!firstTrigger) return 'keyword_match';
  const map: Record<string, string> = {
    trigger_ctwa: 'ctwa_lead',
    trigger_keyword: 'keyword_match',
    trigger_message: 'first_message',
    trigger_tag_added: 'tag_added',
    trigger_payment: 'payment_received',
    trigger_manual: 'manual'
  };
  return map[firstTrigger.type] || 'keyword_match';
}

function computeAutoLayout(
  nodes: WorkflowNodeData[],
  edges: WorkflowEdgeData[]
): Record<string, { x: number; y: number }> {
  if (nodes.length === 0) return {};

  const adj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  for (const n of nodes) {
    adj.set(n.id, []);
    inDegree.set(n.id, 0);
  }
  for (const e of edges) {
    if (adj.has(e.source) && inDegree.has(e.target)) {
      adj.get(e.source)!.push(e.target);
      inDegree.set(e.target, (inDegree.get(e.target) || 0) + 1);
    }
  }

  // BFS depth calculation starting from trigger nodes or zero-indegree roots
  const depth = new Map<string, number>();
  const queue: string[] = [];
  for (const n of nodes) {
    if (n.category === 'trigger' || (inDegree.get(n.id) || 0) === 0) {
      depth.set(n.id, 0);
      queue.push(n.id);
    }
  }
  if (queue.length === 0 && nodes[0]) {
    depth.set(nodes[0].id, 0);
    queue.push(nodes[0].id);
  }

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currDepth = depth.get(curr) || 0;
    for (const nextId of adj.get(curr) || []) {
      if (!depth.has(nextId)) {
        depth.set(nextId, currDepth + 1);
        queue.push(nextId);
      }
    }
  }

  for (const n of nodes) {
    if (!depth.has(n.id)) depth.set(n.id, 0);
  }

  // Group columns by depth
  const columns = new Map<number, WorkflowNodeData[]>();
  for (const n of nodes) {
    const d = depth.get(n.id) || 0;
    if (!columns.has(d)) columns.set(d, []);
    columns.get(d)!.push(n);
  }

  const positions: Record<string, { x: number; y: number }> = {};
  columns.forEach((colNodes, colIdx) => {
    colNodes.sort((a, b) => a.position.y - b.position.y);
    const totalH = colNodes.length * 160 - 40;
    const startY = Math.max(80, Math.round((460 - totalH) / 2 / 20) * 20);
    colNodes.forEach((n, rowIdx) => {
      positions[n.id] = {
        x: Math.round((80 + colIdx * 340) / 20) * 20,
        y: Math.round((startY + rowIdx * 170) / 20) * 20
      };
    });
  });

  return positions;
}

export const AutomationView: React.FC<AutomationViewProps> = ({ tenant, isDarkMode }) => {
  const [workflows, setWorkflows] = useState<WorkflowDocument[]>([]);
  const [openTabIds, setOpenTabIds] = useState<string[]>([]);
  const [activeWorkflowId, setActiveWorkflowId] = useState<string | null>(null);
  const [draftCache, setDraftCache] = useState<
    Record<
      string,
      {
        name: string;
        description: string;
        enabled: boolean;
        nodes: WorkflowNodeData[];
        edges: WorkflowEdgeData[];
        dirty: boolean;
      }
    >
  >({});

  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [highlightedNodeId, setHighlightedNodeId] = useState<string | null>(null);
  const [fitViewNonce, setFitViewNonce] = useState<number>(0);

  // Overlays & panels (collapsed by default on narrow viewports so canvas stays unobstructed)
  const [paletteOpen, setPaletteOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [paletteSearch, setPaletteSearch] = useState<string>('');
  const [libraryOpen, setLibraryOpen] = useState<boolean>(false);
  const [rightOverlay, setRightOverlay] = useState<'none' | 'simulator' | 'runs'>('none');

  // Undo / Redo per session
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((prev) => (prev === msg ? null : prev)), 3200);
  }, []);

  const activeDraft = activeWorkflowId ? draftCache[activeWorkflowId] : undefined;
  const activeNodes = activeDraft?.nodes || [];
  const activeEdges = activeDraft?.edges || [];

  const hydrateDraftFromDoc = useCallback((doc: WorkflowDocument) => {
    setDraftCache((prev) => ({
      ...prev,
      [doc._id]: {
        name: doc.name,
        description: doc.description || '',
        enabled: Boolean(doc.enabled),
        nodes: normalizeWorkflowNodes(doc.nodes || []),
        edges: JSON.parse(JSON.stringify(doc.edges || [])),
        dirty: false
      }
    }));
  }, []);

  const openWorkflowInTab = useCallback(
    (doc: WorkflowDocument) => {
      hydrateDraftFromDoc(doc);
      setOpenTabIds((prev) => {
        const next = prev.includes(doc._id) ? prev : [...prev, doc._id];
        if (typeof window !== 'undefined') {
          localStorage.setItem(WORKFLOW_OPEN_TABS_KEY, JSON.stringify(next));
        }
        return next;
      });
      setActiveWorkflowId(doc._id);
      setSelectedNodeIds([]);
      setSelectedEdgeId(null);
      setUndoStack([]);
      setRedoStack([]);
      setFitViewNonce((n) => n + 1);
    },
    [hydrateDraftFromDoc]
  );

  // Initial fetch
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      setIsLoading(true);
      try {
        const res = await apiClient('/api/workflows');
        const list: WorkflowDocument[] = Array.isArray(res.workflows) ? res.workflows : [];
        if (!mounted) return;
        setWorkflows(list);

        if (list.length > 0) {
          let initialTabs: string[] = [];
          if (typeof window !== 'undefined') {
            try {
              const saved = JSON.parse(localStorage.getItem(WORKFLOW_OPEN_TABS_KEY) || '[]');
              if (Array.isArray(saved)) {
                initialTabs = saved.filter((id) => list.some((w) => w._id === id));
              }
            } catch {
              initialTabs = [];
            }
          }
          if (initialTabs.length === 0) {
            initialTabs = [list[0]._id];
          }
          const cacheInit: typeof draftCache = {};
          for (const id of initialTabs) {
            const doc = list.find((w) => w._id === id);
            if (doc) {
              cacheInit[doc._id] = {
                name: doc.name,
                description: doc.description || '',
                enabled: Boolean(doc.enabled),
                nodes: normalizeWorkflowNodes(doc.nodes || []),
                edges: JSON.parse(JSON.stringify(doc.edges || [])),
                dirty: false
              };
            }
          }
          setDraftCache(cacheInit);
          setOpenTabIds(initialTabs);
          setActiveWorkflowId(initialTabs[0]);
          setTimeout(() => setFitViewNonce((n) => n + 1), 60);
        }
      } catch (err: unknown) {
        if (mounted) showToast(getErrorMessage(err, 'Could not load workflows'));
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    init();
    return () => {
      mounted = false;
    };
  }, [showToast]);

  const commitGraphEdit = useCallback(
    (
      nextNodes: WorkflowNodeData[],
      nextEdges: WorkflowEdgeData[],
      historyLabel: string,
      recordHistory = true
    ) => {
      if (!activeWorkflowId) return;
      if (recordHistory && activeDraft) {
        setUndoStack((prev) => [
          ...prev.slice(-29),
          {
            label: historyLabel,
            nodes: JSON.parse(JSON.stringify(activeDraft.nodes)),
            edges: JSON.parse(JSON.stringify(activeDraft.edges))
          }
        ]);
        setRedoStack([]);
      }
      setDraftCache((prev) => {
        const cur = prev[activeWorkflowId];
        if (!cur) return prev;
        return {
          ...prev,
          [activeWorkflowId]: {
            ...cur,
            nodes: nextNodes,
            edges: nextEdges,
            dirty: true
          }
        };
      });
    },
    [activeWorkflowId, activeDraft]
  );

  const handleUndo = useCallback(() => {
    if (!activeWorkflowId || !activeDraft || undoStack.length === 0) return;
    const prevSnapshot = undoStack[undoStack.length - 1];
    setRedoStack((r) => [
      ...r,
      {
        label: prevSnapshot.label,
        nodes: JSON.parse(JSON.stringify(activeDraft.nodes)),
        edges: JSON.parse(JSON.stringify(activeDraft.edges))
      }
    ]);
    setUndoStack((u) => u.slice(0, -1));
    setDraftCache((prev) => ({
      ...prev,
      [activeWorkflowId]: {
        ...activeDraft,
        nodes: prevSnapshot.nodes,
        edges: prevSnapshot.edges,
        dirty: true
      }
    }));
    showToast(`Undid ${prevSnapshot.label}`);
  }, [activeWorkflowId, activeDraft, undoStack, showToast]);

  const handleRedo = useCallback(() => {
    if (!activeWorkflowId || !activeDraft || redoStack.length === 0) return;
    const nextSnapshot = redoStack[redoStack.length - 1];
    setUndoStack((u) => [
      ...u,
      {
        label: nextSnapshot.label,
        nodes: JSON.parse(JSON.stringify(activeDraft.nodes)),
        edges: JSON.parse(JSON.stringify(activeDraft.edges))
      }
    ]);
    setRedoStack((r) => r.slice(0, -1));
    setDraftCache((prev) => ({
      ...prev,
      [activeWorkflowId]: {
        ...activeDraft,
        nodes: nextSnapshot.nodes,
        edges: nextSnapshot.edges,
        dirty: true
      }
    }));
    showToast(`Redid ${nextSnapshot.label}`);
  }, [activeWorkflowId, activeDraft, redoStack, showToast]);

  const handleSave = useCallback(async () => {
    if (!activeWorkflowId || !activeDraft) return;
    setIsSaving(true);
    try {
      const payload = {
        name: activeDraft.name.trim() || 'Untitled Workflow',
        description: activeDraft.description,
        triggerType: inferTriggerType(activeDraft.nodes),
        enabled: activeDraft.enabled,
        nodes: serializeNodesForApi(activeDraft.nodes),
        edges: activeDraft.edges
      };

      const isTempDraft = activeWorkflowId.startsWith('draft_');
      const res = isTempDraft
        ? await apiClient('/api/workflows', { method: 'POST', body: JSON.stringify(payload) })
        : await apiClient(`/api/workflows/${activeWorkflowId}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
          });

      const savedDoc: WorkflowDocument = res.workflow;
      if (isTempDraft) {
        setWorkflows((prev) => [savedDoc, ...prev]);
        setDraftCache((prev) => {
          const clone = { ...prev };
          delete clone[activeWorkflowId];
          clone[savedDoc._id] = {
            ...activeDraft,
            dirty: false
          };
          return clone;
        });
        setOpenTabIds((prev) => prev.map((id) => (id === activeWorkflowId ? savedDoc._id : id)));
        setActiveWorkflowId(savedDoc._id);
      } else {
        setWorkflows((prev) => prev.map((w) => (w._id === savedDoc._id ? savedDoc : w)));
        setDraftCache((prev) => ({
          ...prev,
          [savedDoc._id]: { ...activeDraft, dirty: false }
        }));
      }
      showToast('Workflow saved');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Save failed'));
    } finally {
      setIsSaving(false);
    }
  }, [activeWorkflowId, activeDraft, showToast]);

  const handleCreateBlank = async () => {
    const tempName = `Custom Workflow ${workflows.length + 1}`;
    const starterNodes: WorkflowNodeData[] = [
      {
        id: createId('n'),
        type: 'trigger_keyword',
        category: 'trigger',
        label: 'Keyword Intent Match',
        position: { x: 100, y: 180 },
        config: { keywords: 'hello, hi, pricing', matchMode: 'contains' }
      },
      {
        id: createId('n'),
        type: 'send_text',
        category: 'messaging',
        label: 'Send WhatsApp Text',
        position: { x: 420, y: 180 },
        config: { message: 'Hi {{first_name}}, thanks for reaching out. How can we assist you today?' }
      }
    ];
    const starterEdges: WorkflowEdgeData[] = [
      { id: createId('e'), source: starterNodes[0].id, target: starterNodes[1].id, sourceHandle: 'default' }
    ];

    try {
      const res = await apiClient('/api/workflows', {
        method: 'POST',
        body: JSON.stringify({
          name: tempName,
          description: 'Custom automated WhatsApp workflow',
          triggerType: 'keyword_match',
          enabled: false,
          nodes: serializeNodesForApi(starterNodes),
          edges: starterEdges
        })
      });
      const created: WorkflowDocument = res.workflow;
      setWorkflows((prev) => [created, ...prev]);
      openWorkflowInTab(created);
      showToast(`Created ${created.name}`);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Could not create workflow'));
    }
  };

  const handleCreateFromTemplate = async (tpl: StarterWorkflowTemplate) => {
    try {
      const res = await apiClient('/api/workflows', {
        method: 'POST',
        body: JSON.stringify({
          name: tpl.name,
          description: tpl.description,
          triggerType: tpl.triggerType,
          enabled: false,
          nodes: serializeNodesForApi(tpl.nodes),
          edges: tpl.edges
        })
      });
      const created: WorkflowDocument = res.workflow;
      setWorkflows((prev) => [created, ...prev]);
      openWorkflowInTab(created);
      showToast(`Added template: ${created.name}`);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to clone starter flow'));
    }
  };

  const handleDuplicateWorkflow = async (wfId: string) => {
    try {
      const res = await apiClient(`/api/workflows/${wfId}/duplicate`, { method: 'POST' });
      const created: WorkflowDocument = res.workflow;
      setWorkflows((prev) => [created, ...prev]);
      openWorkflowInTab(created);
      showToast(`Duplicated: ${created.name}`);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Could not duplicate workflow'));
    }
  };

  const handleDeleteWorkflow = async (wfId: string) => {
    try {
      await apiClient(`/api/workflows/${wfId}`, { method: 'DELETE' });
      const remaining = workflows.filter((w) => w._id !== wfId);
      setWorkflows(remaining);
      setOpenTabIds((prev) => prev.filter((id) => id !== wfId));
      setDraftCache((prev) => {
        const clone = { ...prev };
        delete clone[wfId];
        return clone;
      });
      if (activeWorkflowId === wfId) {
        const nextId = openTabIds.find((id) => id !== wfId) || remaining[0]?._id || null;
        if (nextId) {
          const nextDoc = remaining.find((w) => w._id === nextId);
          if (nextDoc && !draftCache[nextId]) hydrateDraftFromDoc(nextDoc);
          setActiveWorkflowId(nextId);
        } else {
          setActiveWorkflowId(null);
        }
      }
      showToast('Workflow deleted');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Delete failed'));
    }
  };

  const handleImportWorkflowJson = async (jsonText: string) => {
    try {
      const parsed = JSON.parse(jsonText);
      const rawNodes = Array.isArray(parsed.nodes) ? parsed.nodes : [];
      const rawEdges = Array.isArray(parsed.edges) ? parsed.edges : [];
      if (rawNodes.length === 0) {
        showToast('Imported JSON has no workflow nodes');
        return;
      }
      const normalized = normalizeWorkflowNodes(rawNodes);
      const res = await apiClient('/api/workflows', {
        method: 'POST',
        body: JSON.stringify({
          name: parsed.name || `Imported Workflow ${workflows.length + 1}`,
          description: parsed.description || 'Imported workflow graph',
          triggerType: parsed.triggerType || inferTriggerType(normalized),
          enabled: false,
          nodes: serializeNodesForApi(normalized),
          edges: rawEdges
        })
      });
      const created: WorkflowDocument = res.workflow;
      setWorkflows((prev) => [created, ...prev]);
      openWorkflowInTab(created);
      setLibraryOpen(false);
      showToast(`Imported ${created.name}`);
    } catch {
      showToast('Invalid workflow JSON format');
    }
  };

  const handleToggleEnabled = async (targetWf?: WorkflowDocument) => {
    const id = targetWf ? targetWf._id : activeWorkflowId;
    if (!id) return;
    const currentEnabled = targetWf
      ? targetWf.enabled
      : Boolean(activeDraft?.enabled);
    const nextEnabled = !currentEnabled;

    try {
      const res = await apiClient(`/api/workflows/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ enabled: nextEnabled })
      });
      const updated: WorkflowDocument = res.workflow;
      setWorkflows((prev) => prev.map((w) => (w._id === id ? updated : w)));
      setDraftCache((prev) =>
        prev[id] ? { ...prev, [id]: { ...prev[id], enabled: updated.enabled } } : prev
      );
      showToast(nextEnabled ? 'Workflow activated' : 'Workflow paused');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Status update failed'));
    }
  };

  const handleCloseTab = (e: React.MouseEvent, tabId: string) => {
    e.stopPropagation();
    const nextTabs = openTabIds.filter((id) => id !== tabId);
    setOpenTabIds(nextTabs);
    if (typeof window !== 'undefined') {
      localStorage.setItem(WORKFLOW_OPEN_TABS_KEY, JSON.stringify(nextTabs));
    }
    if (activeWorkflowId === tabId) {
      setActiveWorkflowId(nextTabs[0] || null);
      setSelectedNodeIds([]);
      setSelectedEdgeId(null);
    }
  };

  // Subgraph Copy & Paste across Open Workflow Tabs
  const handleCopySelection = useCallback(() => {
    if (!activeDraft || selectedNodeIds.length === 0) return;
    const selectedSet = new Set(selectedNodeIds);
    const copiedNodes = activeDraft.nodes.filter((n) => selectedSet.has(n.id));
    const copiedEdges = activeDraft.edges.filter(
      (e) => selectedSet.has(e.source) && selectedSet.has(e.target)
    );
    const payload: WorkflowClipboardPayload = {
      source: 'tharo-workflow-studio-v1',
      copiedAt: new Date().toISOString(),
      nodes: copiedNodes,
      edges: copiedEdges
    };
    const serialized = JSON.stringify(payload);
    if (typeof window !== 'undefined') {
      localStorage.setItem(WORKFLOW_CLIPBOARD_STORAGE_KEY, serialized);
    }
    navigator.clipboard?.writeText(serialized).catch(() => {});
    showToast(`Copied ${copiedNodes.length} ${copiedNodes.length === 1 ? 'node' : 'nodes'}`);
  }, [activeDraft, selectedNodeIds, showToast]);

  const handlePasteSelection = useCallback(() => {
    if (!activeDraft || typeof window === 'undefined') return;
    const raw = localStorage.getItem(WORKFLOW_CLIPBOARD_STORAGE_KEY);
    if (!raw) {
      showToast('Clipboard has no workflow nodes to paste');
      return;
    }
    try {
      const payload: WorkflowClipboardPayload = JSON.parse(raw);
      if (payload.source !== 'tharo-workflow-studio-v1' || !Array.isArray(payload.nodes) || payload.nodes.length === 0) {
        return;
      }
      const idMap = new Map<string, string>();
      const pastedNodes: WorkflowNodeData[] = payload.nodes.map((n) => {
        const freshId = createId('n');
        idMap.set(n.id, freshId);
        return {
          ...JSON.parse(JSON.stringify(n)),
          id: freshId,
          position: {
            x: Math.round((n.position.x + 60) / 20) * 20,
            y: Math.round((n.position.y + 60) / 20) * 20
          }
        };
      });
      const pastedEdges: WorkflowEdgeData[] = (payload.edges || [])
        .filter((e) => idMap.has(e.source) && idMap.has(e.target))
        .map((e) => ({
          ...e,
          id: createId('e'),
          source: idMap.get(e.source)!,
          target: idMap.get(e.target)!
        }));

      commitGraphEdit(
        [...activeDraft.nodes, ...pastedNodes],
        [...activeDraft.edges, ...pastedEdges],
        'Paste nodes'
      );
      setSelectedNodeIds(pastedNodes.map((n) => n.id));
      showToast(`Pasted ${pastedNodes.length} ${pastedNodes.length === 1 ? 'node' : 'nodes'}`);
    } catch {
      showToast('Could not read node clipboard');
    }
  }, [activeDraft, commitGraphEdit, showToast]);

  const handleDeleteNodes = useCallback(
    (idsToDelete: string[]) => {
      if (!activeDraft || idsToDelete.length === 0) return;
      const rmSet = new Set(idsToDelete);
      commitGraphEdit(
        activeDraft.nodes.filter((n) => !rmSet.has(n.id)),
        activeDraft.edges.filter((e) => !rmSet.has(e.source) && !rmSet.has(e.target)),
        idsToDelete.length > 1 ? 'Delete nodes' : 'Delete node'
      );
      setSelectedNodeIds((prev) => prev.filter((id) => !rmSet.has(id)));
    },
    [activeDraft, commitGraphEdit]
  );

  const handleDuplicateSingleNode = useCallback(
    (nodeId: string) => {
      if (!activeDraft) return;
      const orig = activeDraft.nodes.find((n) => n.id === nodeId);
      if (!orig) return;
      const clone: WorkflowNodeData = {
        ...JSON.parse(JSON.stringify(orig)),
        id: createId('n'),
        position: { x: orig.position.x + 40, y: orig.position.y + 80 }
      };
      commitGraphEdit([...activeDraft.nodes, clone], activeDraft.edges, 'Duplicate node');
      setSelectedNodeIds([clone.id]);
    },
    [activeDraft, commitGraphEdit]
  );

  // Global Keyboard Shortcuts
  const saveRef = useRef(handleSave);
  useEffect(() => {
    saveRef.current = handleSave;
  }, [handleSave]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      const isMod = e.metaKey || e.ctrlKey;
      if (isMod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveRef.current();
        return;
      }

      if (isEditingText) return;

      if (isMod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (isMod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (isMod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopySelection();
        return;
      }
      if (isMod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        handlePasteSelection();
        return;
      }
      if (isMod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (selectedNodeIds.length > 0) handleDuplicateSingleNode(selectedNodeIds[0]);
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedEdgeId && activeDraft) {
          e.preventDefault();
          commitGraphEdit(
            activeDraft.nodes,
            activeDraft.edges.filter((edge) => edge.id !== selectedEdgeId),
            'Remove wire'
          );
          setSelectedEdgeId(null);
        } else if (selectedNodeIds.length > 0) {
          e.preventDefault();
          handleDeleteNodes(selectedNodeIds);
        }
        return;
      }
      if (e.key === 'Escape') {
        if (selectedNodeIds.length > 0 || selectedEdgeId) {
          setSelectedNodeIds([]);
          setSelectedEdgeId(null);
        } else if (rightOverlay !== 'none') {
          setRightOverlay('none');
        } else if (libraryOpen) {
          setLibraryOpen(false);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    handleCopySelection,
    handlePasteSelection,
    handleDuplicateSingleNode,
    handleDeleteNodes,
    commitGraphEdit,
    selectedNodeIds,
    selectedEdgeId,
    activeDraft,
    rightOverlay,
    libraryOpen
  ]);

  const handleAddNodeAtPosition = (paletteType: string, pos?: { x: number; y: number }) => {
    if (!activeDraft) return;
    const def = getPaletteDef(paletteType);
    const rightmostX =
      activeDraft.nodes.reduce((max, n) => Math.max(max, n.position.x), 40) +
      (activeDraft.nodes.length > 0 ? 320 : 60);
    const newNode: WorkflowNodeData = {
      id: createId('n'),
      type: def.type,
      category: def.category,
      label: def.label,
      position: pos || { x: Math.round(rightmostX / 20) * 20, y: 180 },
      config: JSON.parse(JSON.stringify(def.defaultConfig))
    };

    // Smart auto-wire if single node was selected on click-to-add
    let nextEdges = activeDraft.edges;
    if (!pos && selectedNodeIds.length === 1 && newNode.category !== 'trigger') {
      const src = activeDraft.nodes.find((n) => n.id === selectedNodeIds[0]);
      if (src && src.type !== 'stop_flow') {
        nextEdges = [
          ...activeDraft.edges,
          { id: createId('e'), source: src.id, target: newNode.id, sourceHandle: 'default' }
        ];
      }
    }

    commitGraphEdit([...activeDraft.nodes, newNode], nextEdges, `Add ${def.label}`);
    setSelectedNodeIds([newNode.id]);
    setSelectedEdgeId(null);
    setRightOverlay('none');
  };

  const handleAutoLayout = () => {
    if (!activeDraft || activeDraft.nodes.length === 0) return;
    const positions = computeAutoLayout(activeDraft.nodes, activeDraft.edges);
    const arranged = activeDraft.nodes.map((n) =>
      positions[n.id] ? { ...n, position: positions[n.id] } : n
    );
    commitGraphEdit(arranged, activeDraft.edges, 'Auto-layout workflow');
    setFitViewNonce((n) => n + 1);
    showToast('Arranged workflow layout');
  };

  const filteredPalette = useMemo(() => {
    const q = paletteSearch.trim().toLowerCase();
    return PALETTE_NODES.filter(
      (p) => !q || p.label.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q)
    );
  }, [paletteSearch]);

  const singleSelectedNode =
    selectedNodeIds.length === 1
      ? activeNodes.find((n) => n.id === selectedNodeIds[0]) || null
      : null;

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`relative w-full h-full flex flex-col overflow-hidden ${styles.studioShell} ${
          isDarkMode ? styles.studioShellDark : ''
        }`}
      >
        {/* Top Floating Optical Liquid Glass Studio Bar */}
        <header className="relative z-20 px-3 pt-3 pb-1 shrink-0">
          <div
            className={`rounded-2xl px-3 py-2 flex items-center justify-between gap-2 flex-wrap ${styles.glassPanel}`}
          >
            {/* Left Cluster: Library, New, Open Tabs, Active Name */}
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setRightOverlay('none');
                  setSelectedNodeIds([]);
                  setLibraryOpen((v) => !v);
                }}
                className={`flex items-center gap-1.5 h-8 px-3 rounded-xl text-[12px] font-semibold cursor-pointer transition ${
                  libraryOpen
                    ? 'bg-[#008069] text-white'
                    : 'bg-black/[0.04] dark:bg-white/[0.08] text-slate-800 dark:text-zinc-100 hover:bg-black/[0.08] dark:hover:bg-white/[0.14]'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Library</span>
              </button>

              <button
                type="button"
                onClick={handleCreateBlank}
                title="Create new blank workflow"
                className="flex items-center gap-1 h-8 px-2.5 rounded-xl text-[12px] font-medium bg-black/[0.04] dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 hover:bg-black/[0.08] dark:hover:bg-white/[0.14] cursor-pointer transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New</span>
              </button>

              {/* Open Workflow Tabs (shown when switching multiple workflows) */}
              {openTabIds.length > 1 && (
                <div className={`hidden lg:flex items-center p-0.5 rounded-xl max-w-[380px] overflow-x-auto ${styles.segmentedTrack}`}>
                  {openTabIds.map((tabId) => {
                    const wf = workflows.find((w) => w._id === tabId);
                    const draft = draftCache[tabId];
                    const title = draft?.name || wf?.name || 'Workflow';
                    const isActive = tabId === activeWorkflowId;
                    return (
                      <div
                        key={tabId}
                        onClick={() => {
                          setActiveWorkflowId(tabId);
                          setSelectedNodeIds([]);
                          setSelectedEdgeId(null);
                          setFitViewNonce((n) => n + 1);
                        }}
                        className={`group flex items-center gap-1.5 h-7 px-2.5 rounded-[9px] text-[11.5px] font-medium cursor-pointer transition shrink-0 ${
                          isActive
                            ? `${styles.segmentedActivePill} text-slate-900 dark:text-white font-semibold`
                            : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <span className="max-w-[120px] truncate">{title}</span>
                        {draft?.dirty && (
                          <span className="text-[10px] text-amber-600 dark:text-amber-400">*</span>
                        )}
                        {openTabIds.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => handleCloseTab(e, tabId)}
                            className="opacity-60 hover:opacity-100 cursor-pointer"
                            title="Close tab"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Active Editable Title */}
              {activeDraft && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={activeDraft.name}
                    onChange={(e) => {
                      if (!activeWorkflowId) return;
                      setDraftCache((prev) => ({
                        ...prev,
                        [activeWorkflowId]: { ...activeDraft, name: e.target.value, dirty: true }
                      }));
                    }}
                    className="w-44 sm:w-52 px-2.5 py-1 text-[13px] font-semibold rounded-xl bg-transparent hover:bg-black/[0.04] focus:bg-white dark:hover:bg-white/[0.06] dark:focus:bg-[#141418] text-slate-900 dark:text-white outline-none border border-transparent focus:border-[#008069] transition"
                    aria-label="Workflow name"
                  />
                  {activeDraft.dirty && (
                    <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                      Unsaved
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Right Cluster: Edit History, Copy/Paste, Layout, Test, Runs, Power, Save */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                disabled={undoStack.length === 0}
                onClick={handleUndo}
                title={
                  undoStack.length > 0
                    ? `Undo: ${undoStack[undoStack.length - 1].label} (Cmd+Z)`
                    : 'Nothing to undo'
                }
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-700 dark:text-zinc-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.1] disabled:opacity-35 cursor-pointer transition"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={redoStack.length === 0}
                onClick={handleRedo}
                title={
                  redoStack.length > 0
                    ? `Redo: ${redoStack[redoStack.length - 1].label} (Cmd+Shift+Z)`
                    : 'Nothing to redo'
                }
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-700 dark:text-zinc-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.1] disabled:opacity-35 cursor-pointer transition"
              >
                <Redo2 className="w-4 h-4" />
              </button>

              {selectedNodeIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleCopySelection}
                  title="Copy selected subgraph (Cmd+C)"
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-700 dark:text-zinc-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.1] cursor-pointer transition"
                >
                  <ClipboardCopy className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={handlePasteSelection}
                title="Paste copied nodes (Cmd+V)"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-700 dark:text-zinc-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.1] cursor-pointer transition"
              >
                <ClipboardPaste className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleAutoLayout}
                title="Tidy canvas spacing left-to-right"
                className="flex items-center gap-1 h-8 px-2.5 rounded-xl text-[12px] font-medium text-slate-700 dark:text-zinc-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.1] cursor-pointer transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Tidy</span>
              </button>

              {activeWorkflowId && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setLibraryOpen(false);
                      setSelectedNodeIds([]);
                      setRightOverlay((v) => (v === 'simulator' ? 'none' : 'simulator'));
                    }}
                    className={`flex items-center gap-1 h-8 px-3 rounded-xl text-[12px] font-medium cursor-pointer transition ${
                      rightOverlay === 'simulator'
                        ? 'bg-sky-600 text-white'
                        : 'bg-black/[0.04] dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 hover:bg-black/[0.08] dark:hover:bg-white/[0.14]'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Test</span>
                  </button>

                  {!activeWorkflowId.startsWith('draft_') && (
                    <button
                      type="button"
                      onClick={() => {
                        setLibraryOpen(false);
                        setSelectedNodeIds([]);
                        setRightOverlay((v) => (v === 'runs' ? 'none' : 'runs'));
                      }}
                      className={`flex items-center gap-1 h-8 px-3 rounded-xl text-[12px] font-medium cursor-pointer transition ${
                        rightOverlay === 'runs'
                          ? 'bg-slate-800 text-white dark:bg-white dark:text-slate-900'
                          : 'bg-black/[0.04] dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 hover:bg-black/[0.08] dark:hover:bg-white/[0.14]'
                      }`}
                    >
                      <History className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Runs</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleToggleEnabled()}
                    className={`flex items-center gap-1.5 h-8 px-3 rounded-xl text-[12px] font-semibold cursor-pointer transition ${
                      activeDraft?.enabled
                        ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400'
                        : 'bg-black/[0.04] dark:bg-white/[0.08] text-slate-600 dark:text-zinc-400'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{activeDraft?.enabled ? 'Active' : 'Paused'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleSave}
                    className="flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-[#008069] hover:bg-[#006a56] text-white text-[12px] font-semibold cursor-pointer transition disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSaving ? 'Saving...' : 'Save'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Ephemeral Toast Status Feedback */}
          {statusNotice && (
            <div className="absolute left-1/2 -translate-x-1/2 top-16 z-50 max-w-[calc(100vw-2rem)] truncate px-3.5 py-1.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[12px] font-medium shadow-lg pointer-events-none">
              {statusNotice}
            </div>
          )}
        </header>

        {/* Main Canvas & Floating Drawers Workspace */}
        <div className="relative flex-1 flex overflow-hidden">
          {/* Palette Toggle Pill when collapsed */}
          {!paletteOpen && (
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              title="Open building blocks palette"
              className={`absolute top-3 left-3 z-20 flex items-center gap-1.5 h-9 px-3 rounded-2xl text-[12px] font-medium text-slate-800 dark:text-white cursor-pointer ${styles.glassPanel}`}
            >
              <PanelLeftOpen className="w-4 h-4" />
              <span>Blocks</span>
            </button>
          )}

          {/* Left Floating Liquid Glass Node Palette */}
          {paletteOpen && activeDraft && (
            <aside
              className={`fixed md:static top-24 md:top-auto left-3 bottom-3 md:m-3 md:mr-0 flex flex-col w-[264px] z-30 md:z-20 rounded-3xl overflow-hidden shrink-0 ${styles.glassPanel}`}
            >
              <div className="px-3.5 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[13.5px] font-semibold text-slate-900 dark:text-white">
                    Building Blocks
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Drag or click to add step
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPaletteOpen(false)}
                  title="Collapse palette"
                  className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </div>

              <div className="px-3.5 pb-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={paletteSearch}
                    onChange={(e) => setPaletteSearch(e.target.value)}
                    placeholder="Filter blocks..."
                    className="w-full pl-8 pr-2.5 py-1.5 text-[12px] rounded-xl bg-white/85 dark:bg-[#141418]/85 border border-slate-200/80 dark:border-white/[0.1] text-slate-900 dark:text-white outline-none"
                  />
                </div>
              </div>

              <div className={`flex-1 overflow-y-auto px-3 pb-4 space-y-4 ${styles.customScroll}`}>
                {(['trigger', 'messaging', 'logic', 'crm'] as NodeCategory[]).map((cat) => {
                  const items = filteredPalette.filter((p) => p.category === cat);
                  if (items.length === 0) return null;
                  return (
                    <div key={cat} className="space-y-1.5">
                      <h3 className="px-1 text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400">
                        {CATEGORY_LABELS[cat]}
                      </h3>
                      <div className="space-y-1">
                        {items.map((def) => (
                          <div
                            key={def.type}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData('application/tharo-node-type', def.type);
                              e.dataTransfer.effectAllowed = 'copy';
                            }}
                            onClick={() => handleAddNodeAtPosition(def.type)}
                            className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-white/90 dark:hover:bg-white/[0.08] cursor-grab active:cursor-grabbing transition"
                          >
                            <NodeIconBadge type={def.type} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="text-[12px] font-semibold text-slate-800 dark:text-zinc-100 truncate">
                                {def.label}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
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

          {/* Center Infinite Canvas */}
          <div className="relative flex-1 h-full overflow-hidden">
            {isLoading ? (
              <div className="w-full h-full flex items-center justify-center text-[13px] text-slate-500 dark:text-zinc-400">
                Loading Automation Studio...
              </div>
            ) : !activeDraft ? (
              <div className="w-full h-full flex items-center justify-center px-6">
                <div className={`max-w-md rounded-3xl p-6 text-center space-y-3 ${styles.glassPanel}`}>
                  <h3 className="text-[16px] font-semibold text-slate-900 dark:text-white">
                    No active workflow selected
                  </h3>
                  <p className="text-[12.5px] text-slate-600 dark:text-zinc-400">
                    Open an existing automation from the Library, clone a Starter Flow, or start a fresh blank canvas.
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setLibraryOpen(true)}
                      className="px-4 py-2 rounded-xl bg-black/5 dark:bg-white/10 text-[12.5px] font-semibold text-slate-800 dark:text-white cursor-pointer"
                    >
                      Open Library
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateBlank}
                      className="px-4 py-2 rounded-xl bg-[#008069] text-white text-[12.5px] font-semibold cursor-pointer"
                    >
                      New Workflow
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <WorkflowCanvas
                nodes={activeNodes}
                edges={activeEdges}
                selectedNodeIds={selectedNodeIds}
                selectedEdgeId={selectedEdgeId}
                highlightedNodeId={highlightedNodeId}
                fitViewNonce={fitViewNonce}
                onSelectNodes={(ids) => {
                  setSelectedNodeIds(ids);
                  if (ids.length > 0) setRightOverlay('none');
                }}
                onSelectEdge={(eid) => setSelectedEdgeId(eid)}
                onMoveNodes={(positions, label) => {
                  const next = activeNodes.map((n) =>
                    positions[n.id] ? { ...n, position: positions[n.id] } : n
                  );
                  commitGraphEdit(next, activeEdges, label || 'Move node');
                }}
                onDropPaletteNode={(type, pos) => handleAddNodeAtPosition(type, pos)}
                onConnectEdge={(sourceId, sourceHandle, targetId, label) => {
                  if (sourceId === targetId) return;
                  const alreadyExists = activeEdges.some(
                    (e) =>
                      e.source === sourceId &&
                      e.target === targetId &&
                      (e.sourceHandle || 'default') === (sourceHandle || 'default')
                  );
                  if (alreadyExists) return;
                  const newEdge: WorkflowEdgeData = {
                    id: createId('e'),
                    source: sourceId,
                    target: targetId,
                    sourceHandle: sourceHandle || 'default',
                    label: label || undefined
                  };
                  commitGraphEdit(activeNodes, [...activeEdges, newEdge], 'Connect step');
                }}
                onDeleteNode={(nodeId) => handleDeleteNodes([nodeId])}
                onDeleteEdge={(edgeId) => {
                  commitGraphEdit(
                    activeNodes,
                    activeEdges.filter((e) => e.id !== edgeId),
                    'Remove wire'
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
            )}

            {/* Overlays (strictly unobscured canvas behind floating glass drawers) */}
            <AnimatePresence>
              {libraryOpen && (
                <WorkflowsLibraryDrawer
                  workflows={workflows}
                  activeWorkflowId={activeWorkflowId}
                  onSelectWorkflow={(wf) => {
                    openWorkflowInTab(wf);
                    setLibraryOpen(false);
                  }}
                  onCreateBlank={handleCreateBlank}
                  onCreateFromTemplate={handleCreateFromTemplate}
                  onDuplicateWorkflow={handleDuplicateWorkflow}
                  onToggleEnabled={(wf) => handleToggleEnabled(wf)}
                  onDeleteWorkflow={handleDeleteWorkflow}
                  onImportWorkflowJson={handleImportWorkflowJson}
                  onClose={() => setLibraryOpen(false)}
                />
              )}

              {singleSelectedNode && activeDraft && rightOverlay === 'none' && (
                <NodeInspectorPanel
                  key={singleSelectedNode.id}
                  node={singleSelectedNode}
                  tenant={tenant}
                  onChangeNode={(updated) => {
                    commitGraphEdit(
                      activeNodes.map((n) => (n.id === updated.id ? updated : n)),
                      activeEdges,
                      `Configure ${updated.label}`,
                      false
                    );
                  }}
                  onDuplicateNode={handleDuplicateSingleNode}
                  onDeleteNode={(id) => handleDeleteNodes([id])}
                  onClose={() => setSelectedNodeIds([])}
                />
              )}

              {rightOverlay === 'simulator' && activeWorkflowId && activeDraft && (
                <WorkflowSimulatorModal
                  workflowId={activeWorkflowId}
                  workflowName={activeDraft.name}
                  nodes={activeNodes}
                  edges={activeEdges}
                  onHighlightNode={setHighlightedNodeId}
                  onClose={() => setRightOverlay('none')}
                />
              )}

              {rightOverlay === 'runs' && activeWorkflowId && !activeWorkflowId.startsWith('draft_') && activeDraft && (
                <WorkflowRunLogsDrawer
                  workflowId={activeWorkflowId}
                  workflowName={activeDraft.name}
                  onClose={() => setRightOverlay('none')}
                />
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
};
