'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { TabType, Tenant, MetaTemplate } from '@/types';
import { apiClient } from '@/lib/api';
import { CreateTemplateModal } from '@/components/templates/CreateTemplateModal';
import {
  getAutomateDefaultParamsForTemplate,
  SALON_TRIGGER_META_MAP,
} from '@/components/salon/shared/salonTemplateAutoFill';
import {
  consumePendingStudioCommand,
  emitWorkspaceAction,
  getActiveWorkflowNextStep,
  StudioCommandPayload,
  WorkflowHealthItem,
} from '@/components/suggestions/useSuggestionsEngine';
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
  CustomEventDefinition,
  getPaletteNodesForVertical,
  getPaletteDef,
  getErrorMessage,
  normalizeWorkflowNodes,
  serializeNodesForApi
} from './AutomationTypes';
import { NodeIconBadge } from './NodeIconBadge';
import { WorkflowCanvas } from './WorkflowCanvas';
import { MobileVerticalFlowCanvas } from './MobileVerticalFlowCanvas';
import {
  NodeInspectorPanel,
  ApprovedTemplateOption,
  WorkspaceAgentOption,
  BroadcastGroupOption
} from './NodeInspectorPanel';
import { WorkflowsLibraryDrawer } from './WorkflowsLibraryDrawer';
import { WorkflowRunLogsDrawer } from './WorkflowRunLogsDrawer';
import { WorkflowSimulatorModal, SimulatorTraceState } from './WorkflowSimulatorModal';
import { validateWorkflowClient } from './AutomationValidator';
import { useAdaptiveWorkspaceLayout } from '@/hooks/useAdaptiveWorkspaceLayout';
import { useBranch } from '@/context/BranchContext';
import { SalonToolbarOverflowMenu } from '@/components/salon/shared/SalonToolbarPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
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
  ClipboardPaste,
  AlertCircle,
  AlertTriangle,
  Zap,
  Pencil,
  Trash2,
  RefreshCw,
  Send
} from 'lucide-react';
import styles from './AutomationStudio.module.css';

interface AutomationViewProps {
  tenant: Tenant | null;
  isDarkMode?: boolean;
  onNavigateTab?: (tab: TabType) => void;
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
  if (firstTrigger.type === 'trigger_message') {
    return firstTrigger.config?.onlyFirstMessage === false ? 'inbound_message' : 'first_message';
  }
  const map: Record<string, string> = {
    trigger_ctwa: 'ctwa_lead',
    trigger_keyword: 'keyword_match',
    trigger_interactive_reply: 'interactive_reply',
    trigger_new_contact: 'new_contact_created',
    trigger_conversation_assigned: 'conversation_assigned',
    trigger_tag_added: 'tag_added',
    trigger_payment: 'payment_received',
    trigger_manual: 'manual',
    trigger_inactive: 'trigger_inactive',
    trigger_repeat_weekly: 'repeat_weekly',
    repeat_weekly: 'repeat_weekly',
    trigger_custom_event: 'custom_event',
    custom_event: 'custom_event',
    appointment_booked: 'appointment_booked',
    appointment_confirmed: 'appointment_confirmed',
    appointment_rescheduled: 'appointment_rescheduled',
    appointment_cancelled: 'appointment_cancelled',
    followup_scheduled: 'followup_scheduled',
    waitlist_slot_open: 'waitlist_slot_open',
    client_created: 'client_created',
    appointment_noshow: 'appointment_noshow',
    appointment_completed: 'appointment_completed',
    low_stock: 'low_stock',
    claim_overdue: 'claim_overdue'
  };
  return map[firstTrigger.type] || 'keyword_match';
}

function inferTriggerConfig(
  nodes: WorkflowNodeData[],
  preservedHookSecret?: string | null
): Record<string, unknown> | undefined {
  const firstTrigger = nodes.find((n) => n.category === 'trigger');
  if (!firstTrigger) return undefined;
  const cfg = firstTrigger.config || {};
  if (firstTrigger.type === 'trigger_inbound_webhook') {
    const hookSecret =
      typeof cfg.hookSecret === 'string' && cfg.hookSecret.trim()
        ? cfg.hookSecret.trim()
        : preservedHookSecret || '';
    return hookSecret ? { ...cfg, hookSecret } : Object.keys(cfg).length > 0 ? cfg : undefined;
  }
  if (firstTrigger.type === 'trigger_repeat_weekly' || firstTrigger.type === 'repeat_weekly') {
    const weekdays = Array.isArray(cfg.weekdays)
      ? cfg.weekdays.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
      : [];
    return {
      weekdays,
      timeHHMM: String(cfg.timeHHMM || '10:00'),
      timezone: String(cfg.timezone || 'Asia/Kolkata'),
      ...(cfg.broadcastGroupId ? { broadcastGroupId: String(cfg.broadcastGroupId).trim() } : {}),
      ...(cfg.tagFilter ? { tagFilter: String(cfg.tagFilter).trim() } : {})
    };
  }
  if (firstTrigger.type === 'trigger_custom_event' || firstTrigger.type === 'custom_event') {
    return {
      customEventKey: String(cfg.customEventKey || '').trim().toLowerCase()
    };
  }
  return Object.keys(cfg).length > 0 ? cfg : undefined;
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

const EMPTY_NODES: WorkflowNodeData[] = [];
const EMPTY_EDGES: WorkflowEdgeData[] = [];

export const AutomationView: React.FC<AutomationViewProps> = ({
  tenant,
  isDarkMode,
  onNavigateTab,
}) => {
  const { activeVertical: branchVertical, maxAutomationWorkflows, canonicalPlanTier, openUpgradeModal } = useBranch();
  const [workflows, setWorkflows] = useState<WorkflowDocument[]>([]);
  const [workflowHealthMap, setWorkflowHealthMap] = useState<Record<string, WorkflowHealthItem>>({});
  const [testedWorkflowMap, setTestedWorkflowMap] = useState<Record<string, boolean>>({});
  const [libraryLaunchConfig, setLibraryLaunchConfig] = useState<{
    tab: 'saved' | 'templates' | 'import';
    templateId?: string | null;
  }>({ tab: 'saved', templateId: null });
  const [runLogsLaunchConfig, setRunLogsLaunchConfig] = useState<{
    runId?: string | null;
    statusFilter?: 'all' | 'completed' | 'waiting_reply' | 'scheduled_delay' | 'failed';
  }>({ runId: null, statusFilter: 'all' });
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
  const [inspectedNodeId, setInspectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [highlightedNodeId, setHighlightedNodeId] = useState<string | null>(null);
  const [fitViewNonce, setFitViewNonce] = useState<number>(0);

  // Overlays & panels (collapsed by default on mobile & tablet viewports so canvas stays unobstructed)
  const [paletteOpen, setPaletteOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const handleMq = (e: MediaQueryListEvent) => {
      if (!e.matches) {
        setPaletteOpen(false);
      }
    };
    mq.addEventListener('change', handleMq);
    return () => mq.removeEventListener('change', handleMq);
  }, []);
  const [paletteSearch, setPaletteSearch] = useState<string>('');
  const [libraryOpen, setLibraryOpen] = useState<boolean>(false);
  const [rightOverlay, setRightOverlay] = useState<'none' | 'simulator' | 'runs' | 'events'>('none');
  const [diagnosticsOpen, setDiagnosticsOpen] = useState<boolean>(false);

  // Custom Events Registry & Fire Test Drawer state
  const [customEventsTab, setCustomEventsTab] = useState<'registry' | 'fire'>('registry');
  const [eventsLoading, setEventsLoading] = useState<boolean>(false);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventNameInput, setEventNameInput] = useState<string>('');
  const [eventKeyInput, setEventKeyInput] = useState<string>('');
  const [eventKeyTouched, setEventKeyTouched] = useState<boolean>(false);
  const [eventDescInput, setEventDescInput] = useState<string>('');
  const [eventSchemaInput, setEventSchemaInput] = useState<string>('');
  const [savingEvent, setSavingEvent] = useState<boolean>(false);
  const [confirmDeleteEvent, setConfirmDeleteEvent] = useState<{
    id: string;
    name: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [fireEventKey, setFireEventKey] = useState<string>('');
  const [firePhone, setFirePhone] = useState<string>('');
  const [fireCustomerName, setFireCustomerName] = useState<string>('');
  const [firePropsJson, setFirePropsJson] = useState<string>('{}');
  const [firingEvent, setFiringEvent] = useState<boolean>(false);
  const [fireResultMsg, setFireResultMsg] = useState<string | null>(null);
  const [simTraceState, setSimTraceState] = useState<SimulatorTraceState>({
    executedIds: [],
    failedId: null
  });

  // Undo / Redo per session
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);
  const historyByWorkflowRef = useRef<
    Record<string, { undo: HistorySnapshot[]; redo: HistorySnapshot[] }>
  >({});
  const prevActiveWorkflowRef = useRef<string | null>(null);
  const undoStackRef = useRef<HistorySnapshot[]>([]);
  const redoStackRef = useRef<HistorySnapshot[]>([]);
  const [verticalNonce, setVerticalNonce] = useState(0);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [pendingCloseTab, setPendingCloseTab] = useState<{
    tabId: string;
    title: string;
    anchorEl: HTMLElement | null;
  } | null>(null);

  // Lifted inspector metadata (fetched once per tenant/vertical instead of every node click)
  const [inspectorTemplates, setInspectorTemplates] = useState<ApprovedTemplateOption[]>([]);
  const [inspectorTags, setInspectorTags] = useState<string[]>([]);
  const [inspectorAgents, setInspectorAgents] = useState<WorkspaceAgentOption[]>([]);
  const [inspectorBroadcastGroups, setInspectorBroadcastGroups] = useState<BroadcastGroupOption[]>([]);
  const [inspectorCustomEvents, setInspectorCustomEvents] = useState<CustomEventDefinition[]>([]);
  const [metadataNonce, setMetadataNonce] = useState(0);
  const [templateCreatorModal, setTemplateCreatorModal] = useState<{
    nodeId: string;
    triggerContext: { eventType: string; label: string } | null;
  } | null>(null);

  const { isToolbarCompact, workspaceWidth } = useAdaptiveWorkspaceLayout('automation-workspace', {
    isRightInspectorOpen: Boolean(inspectedNodeId || rightOverlay !== 'none'),
    isLeftFilterDockedOpen: paletteOpen
  });

  useEffect(() => {
    const onMetaUpdated = () => setMetadataNonce((n) => n + 1);
    window.addEventListener('tharo:metadata_updated', onMetaUpdated);
    return () => window.removeEventListener('tharo:metadata_updated', onMetaUpdated);
  }, []);

  useEffect(() => {
    if (!tenant) return;
    let active = true;

    const tplQuery =
      branchVertical === 'salon'
        ? `/api/tenants/${tenant.slug}/templates?vertical=salon`
        : `/api/tenants/${tenant.slug}/templates?status=APPROVED`;

    apiClient(tplQuery)
      .then((res) => {
        if (!active) return;
        const list: Array<Partial<MetaTemplate> & { name: string }> = Array.isArray(res.templates)
          ? res.templates
          : [];
        const usableList =
          branchVertical === 'salon'
            ? list.filter((t) => !t.status || t.status === 'APPROVED' || t.status === 'PENDING')
            : list;
        setInspectorTemplates(
          usableList.map((t) => ({
            name: t.name,
            displayName: t.displayName || t.name,
            language: t.language || 'en',
            category: t.category,
            status: t.status,
            bodyVariableCount: t.bodyVariableCount,
            components: t.components,
            variableSlots: t.variableSlots,
            defaultTriggerEvent: t.defaultTriggerEvent,
            plainTextBody: t.plainTextBody,
          }))
        );
      })
      .catch(() => {
        if (active) setInspectorTemplates([]);
      });

    apiClient(`/api/customers/tags?tenantId=${tenant.id}`)
      .then((res) => {
        if (!active) return;
        const raw: Array<string | { name?: string }> = Array.isArray(res.tags) ? res.tags : [];
        setInspectorTags(
          raw.map((t) => (typeof t === 'string' ? t : t.name || '')).filter(Boolean)
        );
      })
      .catch(() => {
        if (active) setInspectorTags([]);
      });

    apiClient('/api/agents')
      .then((res) => {
        if (!active) return;
        const raw: Array<{ _id?: string; id?: string; name?: string; role?: string }> = Array.isArray(
          res.agents
        )
          ? res.agents
          : Array.isArray(res.users)
          ? res.users
          : [];
        setInspectorAgents(
          raw
            .filter((a) => (a._id || a.id) && a.name)
            .map((a) => ({ _id: String(a._id || a.id), name: String(a.name), role: a.role }))
        );
      })
      .catch(() => {
        if (active) setInspectorAgents([]);
      });

    apiClient('/api/broadcast-groups')
      .then((res) => {
        if (!active) return;
        const raw: Array<{ _id?: string; name?: string; type?: string; memberCount?: number }> =
          Array.isArray(res.groups) ? res.groups : [];
        setInspectorBroadcastGroups(
          raw
            .filter((g) => g._id && g.name)
            .map((g) => ({
              _id: String(g._id),
              name: String(g.name),
              type: g.type,
              memberCount: g.memberCount
            }))
        );
      })
      .catch(() => {
        if (active) setInspectorBroadcastGroups([]);
      });

    apiClient('/api/custom-events')
      .then((res) => {
        if (!active) return;
        setInspectorCustomEvents(Array.isArray(res.events) ? res.events : []);
        setEventsError(null);
      })
      .catch(() => {
        if (active) setInspectorCustomEvents([]);
      });

    return () => {
      active = false;
    };
  }, [tenant, verticalNonce, metadataNonce]);

  const showToast = useCallback((msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice((prev) => (prev === msg ? null : prev)), 3200);
  }, []);

  const isSalonWorkflowQuotaCapped =
    branchVertical === 'salon' &&
    maxAutomationWorkflows > 0 &&
    maxAutomationWorkflows < 9000;
  const isAtSalonWorkflowLimit =
    isSalonWorkflowQuotaCapped && workflows.length >= maxAutomationWorkflows;

  const ensureSalonWorkflowQuotaOrUpgrade = useCallback((): boolean => {
    if (!isAtSalonWorkflowLimit) return true;
    const nextTier = canonicalPlanTier === 'basic' ? 'Salon Pro (up to 15 workflows)' : 'Salon Ultra (unlimited workflows)';
    openUpgradeModal(
      `You have reached your ${maxAutomationWorkflows}-workflow limit on this plan. Upgrade to ${nextTier} to add more automations.`
    );
    return false;
  }, [isAtSalonWorkflowLimit, canonicalPlanTier, maxAutomationWorkflows, openUpgradeModal]);

  const activeDraft = activeWorkflowId ? draftCache[activeWorkflowId] : undefined;
  const activeNodes = activeDraft?.nodes ?? EMPTY_NODES;
  const activeEdges = activeDraft?.edges ?? EMPTY_EDGES;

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
      setFitViewNonce((n) => n + 1);
    },
    [hydrateDraftFromDoc]
  );

  const refreshStudioHealth = useCallback(async () => {
    try {
      const hRes = await apiClient('/api/workflows/health');
      const items: WorkflowHealthItem[] = Array.isArray(hRes.workflows) ? hRes.workflows : [];
      const map: Record<string, WorkflowHealthItem> = {};
      for (const item of items) {
        map[item._id] = item;
      }
      setWorkflowHealthMap(map);
    } catch {
      // Safe silent fallback if health summary fails
    }
  }, []);

  const applyStudioCommand = useCallback(
    (cmd: StudioCommandPayload, workflowList: WorkflowDocument[]) => {
      if (cmd.workflowId) {
        const targetDoc = workflowList.find((w) => w._id === cmd.workflowId);
        if (targetDoc) {
          openWorkflowInTab(targetDoc);
        }
      }
      if (cmd.command === 'open_simulator') {
        setDiagnosticsOpen(false);
        setInspectedNodeId(null);
        setRightOverlay('simulator');
      } else if (cmd.command === 'open_logs') {
        setDiagnosticsOpen(false);
        setInspectedNodeId(null);
        setRunLogsLaunchConfig({
          runId: cmd.runId || null,
          statusFilter: cmd.runId ? 'failed' : 'all',
        });
        setRightOverlay('runs');
      } else if (cmd.command === 'open_library') {
        setLibraryLaunchConfig({
          tab: cmd.templateId ? 'templates' : 'saved',
          templateId: cmd.templateId || null,
        });
        setLibraryOpen(true);
      } else if (cmd.command === 'open_node' && cmd.nodeId) {
        setDiagnosticsOpen(false);
        setRightOverlay('none');
        setSelectedNodeIds([cmd.nodeId]);
        setInspectedNodeId(cmd.nodeId);
      } else if (cmd.command === 'open_workflow') {
        setDiagnosticsOpen(false);
        setRightOverlay('none');
      }
    },
    [openWorkflowInTab]
  );

  useEffect(() => {
    undoStackRef.current = undoStack;
    redoStackRef.current = redoStack;
  }, [undoStack, redoStack]);

  // Isolate Undo/Redo history per workflow so switching tabs never corrupts another graph
  useEffect(() => {
    const prevId = prevActiveWorkflowRef.current;
    if (prevId === activeWorkflowId) return;
    if (prevId) {
      historyByWorkflowRef.current[prevId] = {
        undo: undoStackRef.current,
        redo: redoStackRef.current
      };
    }
    const next = activeWorkflowId ? historyByWorkflowRef.current[activeWorkflowId] : undefined;
    prevActiveWorkflowRef.current = activeWorkflowId;
    setUndoStack(next?.undo || []);
    setRedoStack(next?.redo || []);
  }, [activeWorkflowId]);

  // Reload Studio when the active OS vertical changes
  useEffect(() => {
    const onVerticalChanged = () => setVerticalNonce((n) => n + 1);
    window.addEventListener('tharo:vertical_changed', onVerticalChanged);
    return () => window.removeEventListener('tharo:vertical_changed', onVerticalChanged);
  }, []);

  // Initial fetch + consume any queued deep-link command from Suggestions
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      setIsLoading(true);
      if (verticalNonce > 0) {
        historyByWorkflowRef.current = {};
        setDraftCache({});
        setOpenTabIds([]);
        setActiveWorkflowId(null);
        setInspectedNodeId(null);
        setSelectedNodeIds([]);
        if (typeof window !== 'undefined') localStorage.removeItem(WORKFLOW_OPEN_TABS_KEY);
      }
      try {
        const [wfRes] = await Promise.all([
          apiClient('/api/workflows'),
          refreshStudioHealth(),
        ]);
        const list: WorkflowDocument[] = Array.isArray(wfRes.workflows) ? wfRes.workflows : [];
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

        const pendingCmd = consumePendingStudioCommand();
        if (pendingCmd) {
          applyStudioCommand(pendingCmd, list);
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
  }, [showToast, refreshStudioHealth, applyStudioCommand, verticalNonce]);

  // Listen for live commands while Studio is already mounted
  useEffect(() => {
    const onStudioCommand = (evt: Event) => {
      const customEvt = evt as CustomEvent<StudioCommandPayload>;
      if (!customEvt.detail) return;
      consumePendingStudioCommand();
      applyStudioCommand(customEvt.detail, workflows);
    };
    window.addEventListener('tharo:automation_command', onStudioCommand);
    return () => window.removeEventListener('tharo:automation_command', onStudioCommand);
  }, [applyStudioCommand, workflows]);

  // Salon Templates -> Automate handoff: pre-wire a workflow (suggested trigger -> Send Template)
  const handleAttachTemplateFromLibrary = useCallback(
    async (payload: {
      templateName: string;
      displayName?: string;
      language?: string;
      triggerEvent?: string;
      templateParams?: string[];
    }) => {
      if (!ensureSalonWorkflowQuotaOrUpgrade()) return;
      const supportedTriggers = new Set([
        'appointment_booked',
        'appointment_confirmed',
        'appointment_rescheduled',
        'appointment_cancelled',
        'appointment_completed',
        'followup_scheduled',
        'appointment_noshow',
        'payment_received',
        'waitlist_slot_open',
        'client_created',
      ]);
      const chosenTrigger =
        payload.triggerEvent && supportedTriggers.has(payload.triggerEvent)
          ? payload.triggerEvent
          : 'appointment_booked';
      const triggerNodeType =
        chosenTrigger === 'payment_received' ? 'trigger_payment' : chosenTrigger;
      const triggerDef = getPaletteDef(triggerNodeType, branchVertical);
      const triggerId = createId('n');
      const templateNodeId = createId('n');
      const starterNodes: WorkflowNodeData[] = [
        {
          id: triggerId,
          type: triggerNodeType,
          category: 'trigger',
          label: triggerDef.label,
          position: { x: 140, y: 180 },
          config: { ...(triggerDef.defaultConfig || {}) },
        },
        {
          id: templateNodeId,
          type: 'send_template',
          category: 'messaging',
          label: 'Send Meta Template',
          position: { x: 460, y: 180 },
          config: {
            templateName: payload.templateName,
            language: payload.language || 'en',
            templateParams:
              Array.isArray(payload.templateParams) && payload.templateParams.length > 0
                ? payload.templateParams
                : ['{{name}}'],
          },
        },
      ];
      const starterEdges: WorkflowEdgeData[] = [
        {
          id: createId('e'),
          source: triggerId,
          target: templateNodeId,
          sourceHandle: 'default',
        },
      ];
      try {
        const res = await apiClient('/api/workflows', {
          method: 'POST',
          body: JSON.stringify({
            name: `${payload.displayName || payload.templateName} Flow`,
            description: `Auto-generated Salon trigger flow for ${payload.templateName}`,
            triggerType: chosenTrigger,
            enabled: false,
            nodes: serializeNodesForApi(starterNodes),
            edges: starterEdges,
          }),
        });
        const created: WorkflowDocument = res.workflow;
        setWorkflows((prev) => [created, ...prev]);
        openWorkflowInTab(created);
        setSelectedNodeIds([templateNodeId]);
        setInspectedNodeId(templateNodeId);
        showToast(`Created "${created.name}" — review trigger & enable when ready`);
      } catch (err: unknown) {
        showToast(getErrorMessage(err, 'Could not create template automation'));
      }
    },
    [branchVertical, ensureSalonWorkflowQuotaOrUpgrade, openWorkflowInTab, showToast]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const consumePendingAttach = () => {
      try {
        const raw = window.sessionStorage.getItem('tharo_salon_pending_automate_template_v1');
        if (!raw) return;
        window.sessionStorage.removeItem('tharo_salon_pending_automate_template_v1');
        const parsed = JSON.parse(raw);
        if (parsed?.templateName) {
          void handleAttachTemplateFromLibrary(parsed);
        }
      } catch {
        // Ignore malformed handoff payload
      }
    };
    if (!isLoading) {
      consumePendingAttach();
    }
    const onAttachEvt = () => consumePendingAttach();
    window.addEventListener('tharo:salon_attach_template', onAttachEvt);
    return () => window.removeEventListener('tharo:salon_attach_template', onAttachEvt);
  }, [isLoading, handleAttachTemplateFromLibrary]);

  // Broadcast whether Studio's right edge holds an active drawer/inspector so floating popup yields cleanly
  useEffect(() => {
    const occupied = rightOverlay !== 'none' || inspectedNodeId !== null;
    window.dispatchEvent(
      new CustomEvent('tharo:studio_right_panel', { detail: { occupied } })
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent('tharo:studio_right_panel', { detail: { occupied: false } })
      );
    };
  }, [rightOverlay, inspectedNodeId]);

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
      const existingWf = workflows.find((w) => w._id === activeWorkflowId);
      const preservedHookSecret =
        typeof existingWf?.triggerConfig?.hookSecret === 'string'
          ? existingWf.triggerConfig.hookSecret
          : null;
      const triggerConfig = inferTriggerConfig(activeDraft.nodes, preservedHookSecret);
      const payload = {
        name: activeDraft.name.trim() || 'Untitled Workflow',
        description: activeDraft.description,
        triggerType: inferTriggerType(activeDraft.nodes),
        ...(triggerConfig ? { triggerConfig } : {}),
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
      void refreshStudioHealth();
      emitWorkspaceAction('workflow_saved', {
        workflowId: savedDoc._id,
        targetName: savedDoc.name,
        enabled: savedDoc.enabled,
      });
    } catch (err: unknown) {
      if (
        activeDraft.enabled &&
        validateWorkflowClient(activeDraft.nodes, activeDraft.edges).errors.length > 0
      ) {
        setDiagnosticsOpen(true);
      }
      showToast(getErrorMessage(err, 'Save failed'));
    } finally {
      setIsSaving(false);
    }
  }, [activeWorkflowId, activeDraft, showToast, refreshStudioHealth]);

  const handleCreateBlank = async () => {
    if (!ensureSalonWorkflowQuotaOrUpgrade()) return;
    const tempName = `Custom Workflow ${workflows.length + 1}`;
    const starterNodes: WorkflowNodeData[] = [
      {
        id: createId('n'),
        type: 'trigger_message',
        category: 'trigger',
        label: 'Inbound Message',
        position: { x: 140, y: 180 },
        config: { onlyFirstMessage: false }
      }
    ];
    const starterEdges: WorkflowEdgeData[] = [];

    try {
      const res = await apiClient('/api/workflows', {
        method: 'POST',
        body: JSON.stringify({
          name: tempName,
          description: 'Custom automated WhatsApp workflow',
          triggerType: 'inbound_message',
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
    if (!ensureSalonWorkflowQuotaOrUpgrade()) return;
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
    if (!ensureSalonWorkflowQuotaOrUpgrade()) return;
    try {
      const res = await apiClient(`/api/workflows/${wfId}/duplicate`, { method: 'POST' });
      const created: WorkflowDocument = res.workflow;
      setWorkflows((prev) => [created, ...prev]);
      openWorkflowInTab(created);
      showToast(`Duplicated: ${created.name}`);
      void refreshStudioHealth();
      emitWorkspaceAction('workflow_duplicated', {
        workflowId: created._id,
        targetName: created.name,
      });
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
      void refreshStudioHealth();
      emitWorkspaceAction('workflow_deleted', { workflowId: wfId });
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Delete failed'));
    }
  };

  const handleImportWorkflowJson = async (jsonText: string) => {
    let parsed: {
      name?: string;
      description?: string;
      triggerType?: string;
      nodes?: unknown[];
      edges?: WorkflowEdgeData[];
    };
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      showToast('Invalid workflow JSON format');
      return;
    }

    const rawNodes = Array.isArray(parsed?.nodes) ? parsed.nodes : [];
    const rawEdges = Array.isArray(parsed?.edges) ? parsed.edges : [];
    if (rawNodes.length === 0) {
      showToast('Imported JSON has no workflow nodes');
      return;
    }
    if (!ensureSalonWorkflowQuotaOrUpgrade()) return;

    try {
      const normalized = normalizeWorkflowNodes(rawNodes);
      const triggerConfig = inferTriggerConfig(normalized);
      const res = await apiClient('/api/workflows', {
        method: 'POST',
        body: JSON.stringify({
          name: parsed.name || `Imported Workflow ${workflows.length + 1}`,
          description: parsed.description || 'Imported workflow graph',
          triggerType: parsed.triggerType || inferTriggerType(normalized),
          ...(triggerConfig ? { triggerConfig } : {}),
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
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to import workflow'));
    }
  };

  const handleToggleEnabled = async (targetWf?: WorkflowDocument) => {
    const id = targetWf ? targetWf._id : activeWorkflowId;
    if (!id) return;
    const currentEnabled = targetWf
      ? targetWf.enabled
      : Boolean(activeDraft?.enabled);
    const nextEnabled = !currentEnabled;

    if (nextEnabled && !targetWf && diagnostics.errors.length > 0) {
      setDiagnosticsOpen(true);
      showToast(diagnostics.errors[0].message);
      return;
    }

    try {
      const updateBody: Record<string, unknown> = { enabled: nextEnabled };
      if (!targetWf && activeDraft?.dirty) {
        const existingWf = workflows.find((w) => w._id === id);
        const preservedHookSecret =
          typeof existingWf?.triggerConfig?.hookSecret === 'string'
            ? existingWf.triggerConfig.hookSecret
            : null;
        const triggerConfig = inferTriggerConfig(activeDraft.nodes, preservedHookSecret);
        updateBody.name = activeDraft.name.trim() || 'Untitled Workflow';
        updateBody.description = activeDraft.description;
        updateBody.triggerType = inferTriggerType(activeDraft.nodes);
        if (triggerConfig) updateBody.triggerConfig = triggerConfig;
        updateBody.nodes = serializeNodesForApi(activeDraft.nodes);
        updateBody.edges = activeDraft.edges;
      }

      const res = await apiClient(`/api/workflows/${id}`, {
        method: 'PUT',
        body: JSON.stringify(updateBody)
      });
      const updated: WorkflowDocument = res.workflow;
      setWorkflows((prev) => prev.map((w) => (w._id === id ? updated : w)));
      setDraftCache((prev) =>
        prev[id]
          ? {
            ...prev,
            [id]: {
              ...prev[id],
              enabled: updated.enabled,
              dirty: !targetWf && activeDraft?.dirty ? false : prev[id].dirty
            }
          }
          : prev
      );
      showToast(nextEnabled ? 'Workflow saved and activated' : 'Workflow paused');
      void refreshStudioHealth();
      if (nextEnabled) {
        emitWorkspaceAction('workflow_activated', {
          workflowId: updated._id,
          targetName: updated.name,
          enabled: true,
        });
      }
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Status update failed'));
    }
  };

  const executeCloseTab = useCallback(
    (tabId: string) => {
      const nextTabs = openTabIds.filter((id) => id !== tabId);
      setOpenTabIds(nextTabs);
      if (typeof window !== 'undefined') {
        localStorage.setItem(WORKFLOW_OPEN_TABS_KEY, JSON.stringify(nextTabs));
      }
      if (activeWorkflowId === tabId) {
        setActiveWorkflowId(nextTabs[0] || null);
        setSelectedNodeIds([]);
        setSelectedEdgeId(null);
        setInspectedNodeId(null);
      }
      setPendingCloseTab(null);
    },
    [openTabIds, activeWorkflowId]
  );

  const handleCloseTab = (e: React.MouseEvent<HTMLButtonElement>, tabId: string) => {
    e.stopPropagation();
    const draft = draftCache[tabId];
    if (draft?.dirty) {
      const wf = workflows.find((w) => w._id === tabId);
      setPendingCloseTab({
        tabId,
        title: draft.name || wf?.name || 'Workflow',
        anchorEl: e.currentTarget
      });
      return;
    }
    executeCloseTab(tabId);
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
    navigator.clipboard?.writeText(serialized).catch(() => { });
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
      setInspectedNodeId((prev) => (prev && rmSet.has(prev) ? null : prev));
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

      if (e.key === 'Escape') {
        if (pendingCloseTab) {
          setPendingCloseTab(null);
        } else if (diagnosticsOpen) {
          setDiagnosticsOpen(false);
        } else if (inspectedNodeId) {
          setInspectedNodeId(null);
        } else if (selectedNodeIds.length > 0 || selectedEdgeId) {
          setSelectedNodeIds([]);
          setSelectedEdgeId(null);
        } else if (rightOverlay !== 'none') {
          setRightOverlay('none');
        } else if (libraryOpen) {
          setLibraryOpen(false);
        }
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
    inspectedNodeId,
    selectedEdgeId,
    activeDraft,
    rightOverlay,
    libraryOpen,
    diagnosticsOpen,
    pendingCloseTab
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

  const handleInsertMobileStepAfter = (
    paletteType: string,
    afterNodeId: string | null,
    sourceHandle = 'default',
    existingTargetId: string | null = null
  ) => {
    if (!activeDraft) return;
    const def = getPaletteDef(paletteType);
    const newNode: WorkflowNodeData = {
      id: createId('n'),
      type: def.type,
      category: def.category,
      label: def.label,
      position: { x: 80 + activeDraft.nodes.length * 320, y: 180 },
      config: JSON.parse(JSON.stringify(def.defaultConfig))
    };

    let nextEdges = [...activeDraft.edges];
    if (afterNodeId) {
      if (existingTargetId) {
        // Splice between afterNodeId and existingTargetId on the chosen branch
        nextEdges = nextEdges.filter(
          (e) =>
            !(
              e.source === afterNodeId &&
              e.target === existingTargetId &&
              (e.sourceHandle || 'default') === (sourceHandle || 'default')
            )
        );
        nextEdges.push(
          { id: createId('e'), source: afterNodeId, target: newNode.id, sourceHandle: sourceHandle || 'default' },
          { id: createId('e'), source: newNode.id, target: existingTargetId, sourceHandle: 'default' }
        );
      } else {
        nextEdges.push({
          id: createId('e'),
          source: afterNodeId,
          target: newNode.id,
          sourceHandle: sourceHandle || 'default'
        });
      }
    }

    const nextNodesRaw = [...activeDraft.nodes, newNode];
    const positions = computeAutoLayout(nextNodesRaw, nextEdges);
    const arranged = nextNodesRaw.map((n) => (positions[n.id] ? { ...n, position: positions[n.id] } : n));

    commitGraphEdit(arranged, nextEdges, `Add ${def.label}`);
    setSelectedNodeIds([newNode.id]);
    setSelectedEdgeId(null);
    setInspectedNodeId(newNode.id);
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

  const loadCustomEventsList = useCallback(async () => {
    setEventsLoading(true);
    setEventsError(null);
    try {
      const res = await apiClient<{ events?: CustomEventDefinition[] }>('/api/custom-events');
      setInspectorCustomEvents(Array.isArray(res.events) ? res.events : []);
    } catch (err: unknown) {
      setEventsError(getErrorMessage(err, 'Could not load custom events'));
    } finally {
      setEventsLoading(false);
    }
  }, []);

  const resetEventForm = () => {
    setEditingEventId(null);
    setEventNameInput('');
    setEventKeyInput('');
    setEventKeyTouched(false);
    setEventDescInput('');
    setEventSchemaInput('');
  };

  const handleSaveCustomEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = eventNameInput.trim();
    const trimmedKey = eventKeyInput.trim();
    if (!trimmedName) {
      setEventsError('Event name is required');
      return;
    }
    let parsedSchema: Record<string, unknown> = {};
    if (eventSchemaInput.trim()) {
      try {
        const parsed = JSON.parse(eventSchemaInput);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          parsedSchema = parsed;
        } else {
          setEventsError('Properties schema must be a JSON object');
          return;
        }
      } catch {
        setEventsError('Invalid properties schema JSON');
        return;
      }
    }

    setSavingEvent(true);
    setEventsError(null);
    try {
      const body = {
        name: trimmedName,
        key: trimmedKey || trimmedName.toLowerCase().replace(/[^a-z0-9_.-]/g, '_'),
        description: eventDescInput.trim(),
        propertiesSchema: parsedSchema
      };
      if (editingEventId) {
        await apiClient(`/api/custom-events/${editingEventId}`, {
          method: 'PUT',
          body: JSON.stringify(body)
        });
        showToast('Custom event updated');
      } else {
        await apiClient('/api/custom-events', {
          method: 'POST',
          body: JSON.stringify(body)
        });
        showToast('Custom event registered');
      }
      resetEventForm();
      await loadCustomEventsList();
      window.dispatchEvent(new Event('tharo:metadata_updated'));
    } catch (err: unknown) {
      setEventsError(getErrorMessage(err, 'Failed to save custom event'));
    } finally {
      setSavingEvent(false);
    }
  };

  const handleDeleteCustomEvent = async (eventId: string) => {
    setEventsError(null);
    try {
      await apiClient(`/api/custom-events/${eventId}`, { method: 'DELETE' });
      if (editingEventId === eventId) resetEventForm();
      showToast('Custom event deleted');
      await loadCustomEventsList();
      window.dispatchEvent(new Event('tharo:metadata_updated'));
    } catch (err: unknown) {
      setEventsError(getErrorMessage(err, 'Failed to delete custom event'));
    }
  };

  const handleFireCustomEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = fireEventKey.trim();
    if (!key) {
      setEventsError('Enter or select an event key to fire');
      return;
    }
    let parsedProps: Record<string, unknown> = {};
    if (firePropsJson.trim()) {
      try {
        const parsed = JSON.parse(firePropsJson);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          parsedProps = parsed;
        } else {
          setEventsError('Properties payload must be a JSON object');
          return;
        }
      } catch {
        setEventsError('Invalid properties JSON payload');
        return;
      }
    }

    setFiringEvent(true);
    setEventsError(null);
    setFireResultMsg(null);
    try {
      const res = await apiClient<{ eventKey?: string; workflowsTriggered?: number }>(
        '/api/custom-events/fire',
        {
          method: 'POST',
          body: JSON.stringify({
            eventKey: key,
            ...(firePhone.trim() ? { phone: firePhone.trim() } : {}),
            ...(fireCustomerName.trim() ? { customerName: fireCustomerName.trim() } : {}),
            properties: parsedProps
          })
        }
      );
      const count = Number(res.workflowsTriggered || 0);
      setFireResultMsg(
        `Fired "${res.eventKey || key}" — triggered ${count} ${count === 1 ? 'workflow' : 'workflows'}`
      );
      await loadCustomEventsList();
      void refreshStudioHealth();
    } catch (err: unknown) {
      setEventsError(getErrorMessage(err, 'Failed to fire custom event'));
    } finally {
      setFiringEvent(false);
    }
  };

  const filteredPalette = useMemo(() => {
    const q = paletteSearch.trim().toLowerCase();
    return getPaletteNodesForVertical(tenant?.vertical).filter(
      (p) => !q || p.label.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q)
    );
  }, [paletteSearch, tenant?.vertical]);

  const activeWorkflowDoc = activeWorkflowId
    ? workflows.find((w) => w._id === activeWorkflowId) || null
    : null;

  const diagnostics = validateWorkflowClient(activeNodes, activeEdges);

  const inspectedNode = inspectedNodeId
    ? activeNodes.find((n) => n.id === inspectedNodeId) || null
    : null;

  const activeWorkflowGuidance =
    activeWorkflowId && activeDraft
      ? getActiveWorkflowNextStep({
        workflowId: activeWorkflowId,
        enabled: activeDraft.enabled,
        dirty: activeDraft.dirty,
        errorCount: diagnostics.errors.length,
        firstErrorNodeId: diagnostics.errors[0]?.nodeId,
        firstErrorMessage: diagnostics.errors[0]?.message,
        testedPassed: Boolean(testedWorkflowMap[activeWorkflowId]),
        health: workflowHealthMap[activeWorkflowId],
      })
      : null;

  const activeRecentFailures = activeWorkflowId
    ? (workflowHealthMap[activeWorkflowId]?.failedLast24h ?? 0)
    : 0;

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="automation-workspace"
        data-tahoe-tooltip-scope="true"
        className={`relative w-full h-full flex flex-col overflow-hidden ${styles.studioShell} ${isDarkMode ? styles.studioShellDark : ''
          }`}
      >
        {/* Top Floating Optical Liquid Glass Studio Bar */}
        <header className="relative z-20 px-3 pt-3 pb-1 shrink-0">
          <div className="salon-tahoe-toolbar rounded-2xl p-2 flex items-center justify-between gap-2 flex-wrap">
            {/* Left Cluster: Library, New, Open Tabs, Active Name */}
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setRightOverlay('none');
                  setSelectedNodeIds([]);
                  setInspectedNodeId(null);
                  setLibraryOpen((v) => !v);
                }}
                aria-label="Toggle workflow library"
                data-tahoe-tooltip="Workflow Library"
                className={`flex items-center gap-1.5 h-8 px-3 rounded-xl text-[12px] font-semibold cursor-pointer transition ${libraryOpen
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                  : 'bg-black/[0.04] dark:bg-white/[0.08] text-slate-800 dark:text-zinc-100 hover:bg-black/[0.08] dark:hover:bg-white/[0.14]'
                  }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Library</span>
              </button>

              <button
                type="button"
                onClick={handleCreateBlank}
                aria-label="Create new blank workflow"
                data-tahoe-tooltip="Create new blank workflow"
                className="flex items-center gap-1 h-8 px-2.5 rounded-xl text-[12px] font-medium bg-black/[0.04] dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 hover:bg-black/[0.08] dark:hover:bg-white/[0.14] cursor-pointer transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setLibraryOpen(false);
                  setDiagnosticsOpen(false);
                  setSelectedNodeIds([]);
                  setInspectedNodeId(null);
                  setRightOverlay((v) => (v === 'events' ? 'none' : 'events'));
                }}
                aria-label="Custom Events Registry"
                data-tahoe-tooltip="Custom Events Registry & Fire Test"
                className={`flex items-center gap-1 h-8 px-2.5 rounded-xl text-[12px] font-semibold cursor-pointer transition ${
                  rightOverlay === 'events'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                    : 'bg-black/[0.04] dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 hover:bg-black/[0.08] dark:hover:bg-white/[0.14]'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Events</span>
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
                        className={`group flex items-center gap-1 h-7 pl-2.5 pr-1 rounded-[9px] text-[11.5px] font-medium transition shrink-0 ${isActive
                          ? `${styles.segmentedActivePill} text-slate-900 dark:text-white font-semibold`
                          : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveWorkflowId(tabId);
                            setSelectedNodeIds([]);
                            setSelectedEdgeId(null);
                            setInspectedNodeId(null);
                            setFitViewNonce((n) => n + 1);
                          }}
                          className="flex items-center gap-1 cursor-pointer text-left focus:outline-none"
                        >
                          <span className="max-w-[120px] truncate">{title}</span>
                          {draft?.dirty && (
                            <span
                              aria-label="Unsaved changes"
                              className="text-[10px] text-amber-600 dark:text-amber-400"
                            >
                              *
                            </span>
                          )}
                        </button>
                        {openTabIds.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => handleCloseTab(e, tabId)}
                            aria-label={`Close ${title} tab`}
                            data-tahoe-tooltip="Close tab"
                            className="w-5 h-5 rounded-md flex items-center justify-center opacity-60 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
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
                    className="w-40 sm:w-52 px-2.5 py-1 text-[13px] font-semibold rounded-xl bg-transparent hover:bg-black/[0.04] focus:bg-white dark:hover:bg-white/[0.06] dark:focus:bg-[#141418] text-slate-900 dark:text-white outline-none border border-transparent focus:border-slate-400 dark:focus:border-white/25 transition"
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
              <SalonToolbarOverflowMenu
                compact={isToolbarCompact || workspaceWidth < 1140}
                hoverHighlightTone="default"
                label="Canvas editing tools"
                items={[
                  {
                    id: 'undo',
                    label: 'Undo',
                    title:
                      undoStack.length > 0
                        ? `Undo: ${undoStack[undoStack.length - 1].label} (Cmd+Z)`
                        : 'Nothing to undo',
                    icon: <Undo2 className="w-3.5 h-3.5" />,
                    disabled: undoStack.length === 0,
                    onClick: handleUndo
                  },
                  {
                    id: 'redo',
                    label: 'Redo',
                    title:
                      redoStack.length > 0
                        ? `Redo: ${redoStack[redoStack.length - 1].label} (Cmd+Shift+Z)`
                        : 'Nothing to redo',
                    icon: <Redo2 className="w-3.5 h-3.5" />,
                    disabled: redoStack.length === 0,
                    onClick: handleRedo
                  },
                  {
                    id: 'copy',
                    label: 'Copy Selection',
                    title: 'Copy selected subgraph (Cmd+C)',
                    icon: <ClipboardCopy className="w-3.5 h-3.5" />,
                    hidden: selectedNodeIds.length === 0,
                    onClick: handleCopySelection
                  },
                  {
                    id: 'paste',
                    label: 'Paste Nodes',
                    title: 'Paste copied nodes (Cmd+V)',
                    icon: <ClipboardPaste className="w-3.5 h-3.5" />,
                    onClick: handlePasteSelection
                  },
                  {
                    id: 'tidy',
                    label: 'Tidy Layout',
                    title: 'Tidy canvas spacing left-to-right',
                    icon: <Sparkles className="w-3.5 h-3.5" />,
                    onClick: handleAutoLayout
                  }
                ]}
              />

              {activeWorkflowId && (
                <>
                  {(diagnostics.errors.length > 0 || diagnostics.warnings.length > 0) && (
                    <button
                      type="button"
                      onClick={() => setDiagnosticsOpen((v) => !v)}
                      aria-label="Inspect pre-flight workflow checks"
                      data-tahoe-tooltip="Inspect pre-flight workflow checks"
                      className={`flex items-center gap-1 h-8 px-2.5 rounded-xl text-[11.5px] font-medium tabular-nums cursor-pointer transition ${diagnostics.errors.length > 0
                        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                        : 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
                        }`}
                    >
                      {diagnostics.errors.length > 0 ? (
                        <AlertCircle className="w-3.5 h-3.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {diagnostics.errors.length > 0
                          ? `${diagnostics.errors.length} ${diagnostics.errors.length === 1 ? 'error' : 'errors'}`
                          : `${diagnostics.warnings.length} ${diagnostics.warnings.length === 1 ? 'note' : 'notes'}`}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setLibraryOpen(false);
                      setDiagnosticsOpen(false);
                      setSelectedNodeIds([]);
                      setRightOverlay((v) => (v === 'simulator' ? 'none' : 'simulator'));
                    }}
                    aria-label="Test workflow in simulator"
                    data-tahoe-tooltip="Simulate workflow"
                    className={`flex items-center gap-1 h-8 px-3 rounded-xl text-[12px] font-medium cursor-pointer transition ${rightOverlay === 'simulator'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                      : 'bg-black/[0.04] dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 hover:bg-black/[0.08] dark:hover:bg-white/[0.14]'
                      }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Test</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLibraryOpen(false);
                      setDiagnosticsOpen(false);
                      setSelectedNodeIds([]);
                      setRunLogsLaunchConfig({
                        runId: workflowHealthMap[activeWorkflowId]?.lastFailedRunId || null,
                        statusFilter: activeRecentFailures > 0 ? 'failed' : 'all',
                      });
                      setRightOverlay((v) => (v === 'runs' ? 'none' : 'runs'));
                    }}
                    aria-label="View workflow run logs"
                    data-tahoe-tooltip="Workflow run logs"
                    className={`flex items-center gap-1 h-8 px-3 rounded-xl text-[12px] font-medium cursor-pointer transition ${rightOverlay === 'runs'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                      : 'bg-black/[0.04] dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 hover:bg-black/[0.08] dark:hover:bg-white/[0.14]'
                      }`}
                  >
                    <History className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Runs</span>
                    {activeRecentFailures > 0 && (
                      <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                        ({activeRecentFailures})
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleEnabled()}
                    aria-label={activeDraft?.enabled ? 'Pause workflow' : 'Activate workflow'}
                    data-tahoe-tooltip={activeDraft?.enabled ? 'Pause workflow' : 'Activate workflow'}
                    className={`flex items-center gap-1.5 h-8 px-3 rounded-xl text-[12px] font-semibold cursor-pointer transition ${activeDraft?.enabled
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
                    data-tahoe-tooltip="Save workflow (Cmd+S)"
                    className="flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-[#008069] hover:bg-[#006a56] text-white text-[12px] font-semibold cursor-pointer transition disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSaving ? 'Saving' : 'Save'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Quiet Contextual Next-Step Strip Linked to Suggestions Engine (Desktop & Tablet) */}
          {activeWorkflowGuidance && (
            <div
              data-testid="studio-next-step-strip"
              className="hidden md:flex px-2.5 pt-1.5 items-center justify-between gap-3 text-[12px]"
            >
              <span
                className={`whitespace-normal break-words font-medium ${activeWorkflowGuidance.tone === 'error'
                  ? 'text-rose-600 dark:text-rose-400'
                  : activeWorkflowGuidance.tone === 'ready' || activeWorkflowGuidance.tone === 'live'
                    ? 'text-[#008069] dark:text-[#00a884]'
                    : 'text-slate-600 dark:text-zinc-400'
                  }`}
              >
                Next step: {activeWorkflowGuidance.summary}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (activeWorkflowGuidance.actionKind === 'focus_node') {
                    if (activeWorkflowGuidance.nodeId) {
                      setSelectedNodeIds([activeWorkflowGuidance.nodeId]);
                      setInspectedNodeId(activeWorkflowGuidance.nodeId);
                      setRightOverlay('none');
                    } else {
                      setDiagnosticsOpen(true);
                    }
                  } else if (activeWorkflowGuidance.actionKind === 'save') {
                    void handleSave();
                  } else if (activeWorkflowGuidance.actionKind === 'open_logs') {
                    setDiagnosticsOpen(false);
                    setInspectedNodeId(null);
                    setRunLogsLaunchConfig({
                      runId: activeWorkflowGuidance.runId || null,
                      statusFilter: 'failed',
                    });
                    setRightOverlay('runs');
                  } else if (activeWorkflowGuidance.actionKind === 'open_simulator') {
                    setDiagnosticsOpen(false);
                    setInspectedNodeId(null);
                    setRightOverlay('simulator');
                  } else if (activeWorkflowGuidance.actionKind === 'activate') {
                    void handleToggleEnabled();
                  } else if (activeWorkflowGuidance.actionKind === 'open_contacts') {
                    if (onNavigateTab) onNavigateTab('contacts');
                    else setRightOverlay('runs');
                  }
                }}
                className="shrink-0 h-7 px-2.5 rounded-lg font-semibold text-[#008069] dark:text-[#00a884] hover:bg-[#008069]/10 dark:hover:bg-[#00a884]/15 transition-colors cursor-pointer"
              >
                {activeWorkflowGuidance.actionLabel}
              </button>
            </div>
          )}

          {/* Ephemeral Toast Status Feedback */}
          {statusNotice && (
            <div className="absolute left-1/2 -translate-x-1/2 top-20 z-50 max-w-[min(420px,calc(100vw-2rem))] whitespace-normal break-words text-center px-3.5 py-1.5 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[12px] font-medium shadow-lg pointer-events-none">
              {statusNotice}
            </div>
          )}

          {/* Pre-Flight Diagnostics Floating Glass Popover */}
          {diagnosticsOpen && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className={`absolute right-4 top-20 w-[340px] max-w-[calc(100vw-2rem)] z-50 rounded-2xl p-3.5 space-y-2.5 ${styles.glassPanel}`}
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white">
                  Workflow Checks
                </h4>
                <button
                  type="button"
                  onClick={() => setDiagnosticsOpen(false)}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className={`max-h-60 overflow-y-auto space-y-1.5 ${styles.customScroll}`}>
                {[...diagnostics.errors, ...diagnostics.warnings].map((issue, idx) => (
                  <button
                    key={`${issue.code}-${idx}`}
                    type="button"
                    onClick={() => {
                      if (issue.nodeId) {
                        setSelectedNodeIds([issue.nodeId]);
                        setInspectedNodeId(issue.nodeId);
                        setRightOverlay('none');
                      }
                      setDiagnosticsOpen(false);
                    }}
                    className="w-full text-left p-2.5 rounded-xl bg-white/80 dark:bg-[#1c1c22]/85 border border-slate-200/70 dark:border-white/[0.08] hover:border-[#008069] flex items-start gap-2 cursor-pointer transition"
                  >
                    {issue.level === 'error' ? (
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <span className="text-[11.5px] leading-snug text-slate-700 dark:text-zinc-200">
                      {issue.message}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </header>

        {/* Main Canvas & Floating Drawers Workspace */}
        <div className="relative flex-1 flex overflow-hidden">
          {/* Palette Toggle Pill when collapsed (Desktop & Tablet only — phones use '+' on cards) */}
          {!paletteOpen && (
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              title="Open building blocks palette"
              className={`hidden md:flex absolute top-3 left-3 z-20 items-center gap-1.5 h-9 px-3 rounded-2xl text-[12px] font-medium text-slate-800 dark:text-white cursor-pointer ${styles.glassPanel}`}
            >
              <PanelLeftOpen className="w-4 h-4" />
              <span>Blocks</span>
            </button>
          )}

          {/* Left Floating Liquid Glass Node Palette */}
          {paletteOpen && activeDraft && (
            <aside
              className={`fixed md:static top-24 md:top-auto left-3 bottom-3 md:m-3 md:mr-0 flex flex-col w-[264px] z-30 md:z-20 rounded-3xl overflow-hidden shrink-0 salon-tahoe-drawer-glass`}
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
                  aria-label="Collapse palette"
                  data-tahoe-tooltip="Collapse palette"
                  className="w-7 h-7 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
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
                    aria-label="Filter building blocks"
                    className="flex-1 min-w-0 bg-transparent text-[12px] text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
                  />
                  {paletteSearch && (
                    <button
                      type="button"
                      onClick={() => setPaletteSearch('')}
                      aria-label="Clear block search"
                      className="w-4 h-4 rounded-full bg-slate-300/80 dark:bg-white/15 flex items-center justify-center text-slate-600 dark:text-zinc-200 hover:bg-slate-400/80 cursor-pointer shrink-0"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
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
                              <div className="text-[12px] font-semibold text-slate-800 dark:text-zinc-100 leading-snug break-words">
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
              <>
                {/* Phone-only Fixed Vertical Linear Flow Builder (< 768px) */}
                <div className="block md:hidden h-full">
                  <MobileVerticalFlowCanvas
                    nodes={activeNodes}
                    edges={activeEdges}
                    selectedNodeIds={selectedNodeIds}
                    diagnosticsByNode={diagnostics.byNodeId}
                    isDarkMode={Boolean(isDarkMode)}
                    onSelectNode={(nodeId) => {
                      setSelectedNodeIds(nodeId ? [nodeId] : []);
                      if (!nodeId) setInspectedNodeId(null);
                    }}
                    onInspectNode={(nodeId) => {
                      setInspectedNodeId(nodeId);
                      setSelectedNodeIds([nodeId]);
                      setRightOverlay('none');
                    }}
                    onChangeNode={(updated) => {
                      commitGraphEdit(
                        activeNodes.map((n) => (n.id === updated.id ? updated : n)),
                        activeEdges,
                        `Configure ${updated.label}`,
                        false
                      );
                    }}
                    onInsertStepAfter={handleInsertMobileStepAfter}
                    onDeleteNode={(nodeId) => {
                      if (inspectedNodeId === nodeId) setInspectedNodeId(null);
                      handleDeleteNodes([nodeId]);
                    }}
                  />
                </div>

                {/* Desktop & Tablet 2D Interactive Canvas (>= 768px) */}
                <div className="hidden md:block h-full">
                  <WorkflowCanvas
                    nodes={activeNodes}
                    edges={activeEdges}
                    selectedNodeIds={selectedNodeIds}
                    selectedEdgeId={selectedEdgeId}
                    highlightedNodeId={highlightedNodeId}
                    diagnosticsByNode={diagnostics.byNodeId}
                    simTraceState={simTraceState}
                    fitViewNonce={fitViewNonce}
                    isDarkMode={isDarkMode}
                    rightDrawerOffsetPx={
                      rightOverlay === 'simulator' || rightOverlay === 'events'
                        ? 400
                        : rightOverlay === 'runs'
                        ? 380
                        : inspectedNode
                        ? 340
                        : 0
                    }
                    onSelectNodes={(ids) => {
                      setSelectedNodeIds(ids);
                      if (ids.length === 0 || ids.length > 1) setInspectedNodeId(null);
                      if (ids.length > 0) setRightOverlay('none');
                    }}
                    onInspectNode={(nodeId) => {
                      setInspectedNodeId(nodeId);
                      if (nodeId) {
                        setSelectedNodeIds([nodeId]);
                        setRightOverlay('none');
                      }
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
                </div>
              </>
            )}

            {/* Overlays (strictly unobscured canvas behind floating glass drawers) */}
            <AnimatePresence>
              {libraryOpen && (
                <WorkflowsLibraryDrawer
                  key={`${libraryLaunchConfig.tab}_${libraryLaunchConfig.templateId || 'all'}`}
                  workflows={workflows}
                  activeWorkflowId={activeWorkflowId}
                  initialViewTab={libraryLaunchConfig.tab}
                  initialTemplateId={libraryLaunchConfig.templateId}
                  activeVertical={tenant?.vertical || branchVertical}
                  maxWorkflows={isSalonWorkflowQuotaCapped ? maxAutomationWorkflows : undefined}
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
                  onClose={() => {
                    setLibraryOpen(false);
                    setLibraryLaunchConfig({ tab: 'saved', templateId: null });
                  }}
                />
              )}

              {inspectedNode && activeDraft && rightOverlay === 'none' && (() => {
                const activeTriggerNode = activeNodes.find((n) => n.category === 'trigger');
                const activeTriggerEvent = inferTriggerType(activeNodes);
                const triggerLabel =
                  SALON_TRIGGER_META_MAP[activeTriggerEvent]?.label ||
                  activeTriggerNode?.label ||
                  activeTriggerEvent;
                return (
                <NodeInspectorPanel
                  node={inspectedNode}
                  tenant={tenant}
                  activeVertical={branchVertical}
                  activeTriggerContext={
                    activeTriggerNode
                      ? { eventType: activeTriggerEvent, label: triggerLabel }
                      : null
                  }
                  activeWorkflow={{
                    id: activeWorkflowDoc?._id || activeWorkflowId,
                    hookSecret:
                      typeof activeWorkflowDoc?.triggerConfig?.hookSecret === 'string'
                        ? activeWorkflowDoc.triggerConfig.hookSecret
                        : null,
                  }}
                  nodeDiagnostic={diagnostics.byNodeId[inspectedNode.id]}
                  templates={inspectorTemplates}
                  tenantTags={inspectorTags}
                  tenantAgents={inspectorAgents}
                  broadcastGroups={inspectorBroadcastGroups}
                  customEvents={inspectorCustomEvents}
                  onCreateTemplateForTrigger={(nodeId, triggerCtx) => {
                    setTemplateCreatorModal({ nodeId, triggerContext: triggerCtx });
                  }}
                  onChangeNode={(updated) => {
                    commitGraphEdit(
                      activeNodes.map((n) => (n.id === updated.id ? updated : n)),
                      activeEdges,
                      `Configure ${updated.label}`,
                      false
                    );
                  }}
                  onDuplicateNode={handleDuplicateSingleNode}
                  onDeleteNode={(id) => {
                    setInspectedNodeId(null);
                    handleDeleteNodes([id]);
                  }}
                  onClose={() => setInspectedNodeId(null)}
                />
                );
              })()}

              {/* Multi-Select Floating Contextual Bar */}
              {selectedNodeIds.length > 1 && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className={`absolute top-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-full ${styles.glassPanel}`}
                >
                  <span className="text-[12px] font-semibold text-slate-800 dark:text-zinc-100 tabular-nums">
                    {selectedNodeIds.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={handleCopySelection}
                    className="px-2.5 py-1 rounded-full text-[11.5px] font-medium bg-black/5 dark:bg-white/10 text-slate-800 dark:text-zinc-100 hover:bg-black/10 dark:hover:bg-white/15 cursor-pointer"
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteNodes(selectedNodeIds)}
                    className="px-2.5 py-1 rounded-full text-[11.5px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              )}

              {rightOverlay === 'simulator' && activeWorkflowId && activeDraft && (
                <WorkflowSimulatorModal
                  workflowId={activeWorkflowId}
                  workflowName={activeDraft.name}
                  nodes={activeNodes}
                  edges={activeEdges}
                  onHighlightNode={setHighlightedNodeId}
                  onTraceUpdate={setSimTraceState}
                  onSimulationOutcome={(wfId, passed) =>
                    setTestedWorkflowMap((prev) => ({ ...prev, [wfId]: passed }))
                  }
                  onFocusNode={(nodeId) => {
                    setRightOverlay('none');
                    setSelectedNodeIds([nodeId]);
                    setInspectedNodeId(nodeId);
                  }}
                  onClose={() => setRightOverlay('none')}
                />
              )}

              {rightOverlay === 'runs' && activeWorkflowId && activeDraft && (
                <WorkflowRunLogsDrawer
                  key={`${activeWorkflowId}_${runLogsLaunchConfig.runId || 'all'}`}
                  workflowId={activeWorkflowId}
                  workflowName={activeDraft.name}
                  initialRunId={runLogsLaunchConfig.runId}
                  initialStatusFilter={runLogsLaunchConfig.statusFilter || 'all'}
                  onRunsChanged={() => void refreshStudioHealth()}
                  onFocusNode={(nodeId) => {
                    setRightOverlay('none');
                    setSelectedNodeIds([nodeId]);
                    setInspectedNodeId(nodeId);
                  }}
                  onClose={() => {
                    setRightOverlay('none');
                    setRunLogsLaunchConfig({ runId: null, statusFilter: 'all' });
                  }}
                />
              )}

              {rightOverlay === 'events' && (
                <motion.aside
                  initial={{ x: 400, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: 400, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 440, damping: 38, mass: 0.85 }}
                  onPointerDown={(e) => e.stopPropagation()}
                  className="fixed md:absolute top-16 md:top-3 right-3 bottom-3 w-[400px] max-w-[calc(100vw-1.5rem)] z-40 rounded-3xl flex flex-col overflow-hidden bg-[#eef1f6]/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/10 shadow-xl"
                >
                  <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">
                        Custom Events
                      </h3>
                      <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
                        Register event keys and fire test triggers
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void loadCustomEventsList()}
                        data-tahoe-tooltip="Refresh custom events"
                        aria-label="Refresh custom events"
                        className="w-7 h-7 rounded-xl flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${eventsLoading ? 'animate-spin' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRightOverlay('none')}
                        data-tahoe-tooltip="Close custom events"
                        aria-label="Close custom events"
                        className="w-7 h-7 rounded-xl flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="px-4 pb-3">
                    <SalonSegmentedControl
                      layoutId="automation-custom-events-tab"
                      ariaLabel="Custom events mode"
                      compact={false}
                      equalWidth
                      className="w-full"
                      value={customEventsTab}
                      onChange={setCustomEventsTab}
                      options={[
                        { value: 'registry', label: 'Registry' },
                        { value: 'fire', label: 'Fire Test' }
                      ]}
                    />
                  </div>

                  <div className={`flex-1 overflow-y-auto px-4 pb-5 space-y-3 ${styles.customScroll}`}>
                    {eventsError && (
                      <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-[11.5px]">
                        {eventsError}
                      </div>
                    )}

                    {customEventsTab === 'registry' ? (
                      <>
                        <form
                          onSubmit={handleSaveCustomEvent}
                          className="p-3.5 rounded-2xl bg-white/90 dark:bg-[#1c1c22]/90 border border-slate-200/70 dark:border-white/[0.08] space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12px] font-semibold text-slate-900 dark:text-white">
                              {editingEventId ? 'Edit Custom Event' : 'Register New Event'}
                            </span>
                            {editingEventId && (
                              <button
                                type="button"
                                onClick={resetEventForm}
                                className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                              >
                                Cancel Edit
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                                Display Name
                              </label>
                              <input
                                type="text"
                                value={eventNameInput}
                                onChange={(e) => {
                                  const nextName = e.target.value;
                                  setEventNameInput(nextName);
                                  if (!eventKeyTouched && !editingEventId) {
                                    setEventKeyInput(
                                      nextName.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '_')
                                    );
                                  }
                                }}
                                placeholder="Consultation Done"
                                className="w-full px-2.5 py-1.5 text-[12px] rounded-xl bg-white/85 dark:bg-[#141418]/90 border border-slate-200/90 dark:border-white/[0.12] text-slate-900 dark:text-zinc-100 outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                                Event Key
                              </label>
                              <input
                                type="text"
                                value={eventKeyInput}
                                onChange={(e) => {
                                  setEventKeyTouched(true);
                                  setEventKeyInput(e.target.value);
                                }}
                                placeholder="consultation_done"
                                className="w-full px-2.5 py-1.5 text-[12px] font-mono rounded-xl bg-white/85 dark:bg-[#141418]/90 border border-slate-200/90 dark:border-white/[0.12] text-slate-900 dark:text-zinc-100 outline-none"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                              Description (optional)
                            </label>
                            <input
                              type="text"
                              value={eventDescInput}
                              onChange={(e) => setEventDescInput(e.target.value)}
                              placeholder="Fired after specialist marks visit complete"
                              className="w-full px-2.5 py-1.5 text-[12px] rounded-xl bg-white/85 dark:bg-[#141418]/90 border border-slate-200/90 dark:border-white/[0.12] text-slate-900 dark:text-zinc-100 outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                              Properties Schema JSON (optional)
                            </label>
                            <textarea
                              rows={2}
                              value={eventSchemaInput}
                              onChange={(e) => setEventSchemaInput(e.target.value)}
                              placeholder='{"plan": "string", "amount": "number"}'
                              className="w-full px-2.5 py-1.5 text-[12px] font-mono rounded-xl bg-white/85 dark:bg-[#141418]/90 border border-slate-200/90 dark:border-white/[0.12] text-slate-900 dark:text-zinc-100 outline-none"
                            />
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={savingEvent}
                              className="h-8 px-3.5 rounded-xl bg-[#008069] hover:bg-[#006a56] text-white text-[12px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              {savingEvent
                                ? 'Saving'
                                : editingEventId
                                ? 'Update Event'
                                : 'Register Event'}
                            </button>
                          </div>
                        </form>

                        <div className="space-y-2">
                          {eventsLoading ? (
                            <div className="py-8 text-center text-[12px] text-slate-500 dark:text-zinc-400">
                              Loading custom events
                            </div>
                          ) : inspectorCustomEvents.length === 0 ? (
                            <div className="py-8 text-center text-[12px] text-slate-500 dark:text-zinc-400 px-3">
                              No custom events registered yet. Add one above to trigger workflows via API or automation steps
                            </div>
                          ) : (
                            inspectorCustomEvents.map((ev) => (
                              <div
                                key={ev._id}
                                className="p-3 rounded-2xl bg-white/90 dark:bg-[#1c1c22]/90 border border-slate-200/70 dark:border-white/[0.08] space-y-1.5"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="text-[12.5px] font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                      {ev.name}
                                    </div>
                                    <div className="text-[11px] font-mono text-[#008069] dark:text-emerald-400 break-all">
                                      {ev.key}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setFireEventKey(ev.key);
                                        setFireResultMsg(null);
                                        setEventsError(null);
                                        setCustomEventsTab('fire');
                                      }}
                                      data-tahoe-tooltip="Fire test event"
                                      aria-label={`Fire test for ${ev.name}`}
                                      className="h-7 px-2 rounded-lg bg-[#008069]/10 hover:bg-[#008069]/20 text-[#008069] dark:text-emerald-400 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Send className="w-3 h-3" />
                                      <span>Fire</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingEventId(ev._id);
                                        setEventNameInput(ev.name);
                                        setEventKeyInput(ev.key);
                                        setEventKeyTouched(true);
                                        setEventDescInput(ev.description || '');
                                        setEventSchemaInput(
                                          ev.propertiesSchema &&
                                            Object.keys(ev.propertiesSchema).length > 0
                                            ? JSON.stringify(ev.propertiesSchema, null, 2)
                                            : ''
                                        );
                                      }}
                                      data-tahoe-tooltip="Edit custom event"
                                      aria-label={`Edit ${ev.name}`}
                                      className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) =>
                                        setConfirmDeleteEvent({
                                          id: ev._id,
                                          name: ev.name,
                                          anchorEl: e.currentTarget
                                        })
                                      }
                                      data-tahoe-tooltip="Delete custom event"
                                      aria-label={`Delete ${ev.name}`}
                                      className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                                {ev.description && (
                                  <p className="text-[11px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words">
                                    {ev.description}
                                  </p>
                                )}
                                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 flex items-center justify-between tabular-nums pt-0.5">
                                  <span>Triggered: {ev.triggerCount ?? 0}</span>
                                  <span>
                                    {ev.lastFiredAt
                                      ? `Last: ${new Date(ev.lastFiredAt).toLocaleString()}`
                                      : 'Never fired'}
                                  </span>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </>
                    ) : (
                      <form
                        onSubmit={handleFireCustomEvent}
                        className="p-3.5 rounded-2xl bg-white/90 dark:bg-[#1c1c22]/90 border border-slate-200/70 dark:border-white/[0.08] space-y-3"
                      >
                        {inspectorCustomEvents.length > 0 && (
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                              Registered Event
                            </label>
                            <SalonSelect
                              hoverHighlightTone="default"
                              value={
                                inspectorCustomEvents.some((ev) => ev.key === fireEventKey)
                                  ? fireEventKey
                                  : ''
                              }
                              onChange={(e) => {
                                if (e.target.value) setFireEventKey(e.target.value);
                              }}
                              className="w-full px-2.5 py-1.5 text-[12px] rounded-xl bg-white/85 dark:bg-[#141418]/90 border border-slate-200/90 dark:border-white/[0.12] text-slate-900 dark:text-zinc-100"
                            >
                              <option value="">Choose registered event</option>
                              {inspectorCustomEvents.map((ev) => (
                                <option key={ev._id} value={ev.key}>
                                  {ev.name} ({ev.key})
                                </option>
                              ))}
                            </SalonSelect>
                          </div>
                        )}

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                            Event Key
                          </label>
                          <input
                            type="text"
                            value={fireEventKey}
                            onChange={(e) => setFireEventKey(e.target.value)}
                            placeholder="e.g. consultation_completed"
                            className="w-full px-2.5 py-1.5 text-[12px] font-mono rounded-xl bg-white/85 dark:bg-[#141418]/90 border border-slate-200/90 dark:border-white/[0.12] text-slate-900 dark:text-zinc-100 outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                              Contact Phone (optional)
                            </label>
                            <input
                              type="text"
                              value={firePhone}
                              onChange={(e) => setFirePhone(e.target.value)}
                              placeholder="+91 98765 43210"
                              className="w-full px-2.5 py-1.5 text-[12px] rounded-xl bg-white/85 dark:bg-[#141418]/90 border border-slate-200/90 dark:border-white/[0.12] text-slate-900 dark:text-zinc-100 outline-none tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                              Contact Name (optional)
                            </label>
                            <input
                              type="text"
                              value={fireCustomerName}
                              onChange={(e) => setFireCustomerName(e.target.value)}
                              placeholder="Ananya Sharma"
                              className="w-full px-2.5 py-1.5 text-[12px] rounded-xl bg-white/85 dark:bg-[#141418]/90 border border-slate-200/90 dark:border-white/[0.12] text-slate-900 dark:text-zinc-100 outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                            Event Properties JSON
                          </label>
                          <textarea
                            rows={4}
                            value={firePropsJson}
                            onChange={(e) => setFirePropsJson(e.target.value)}
                            placeholder='{"plan": "Gold", "amount": 2500}'
                            className="w-full px-2.5 py-1.5 text-[12px] font-mono rounded-xl bg-white/85 dark:bg-[#141418]/90 border border-slate-200/90 dark:border-white/[0.12] text-slate-900 dark:text-zinc-100 outline-none"
                          />
                        </div>

                        {fireResultMsg && (
                          <div className="p-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/25 text-emerald-800 dark:text-emerald-300 text-[11.5px] font-medium tabular-nums">
                            {fireResultMsg}
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={firingEvent}
                          className="w-full h-9 rounded-xl bg-[#008069] hover:bg-[#006a56] text-white text-[12.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{firingEvent ? 'Firing Event' : 'Fire Custom Event'}</span>
                        </button>
                      </form>
                    )}
                  </div>
                </motion.aside>
              )}
            </AnimatePresence>

            {templateCreatorModal && tenant?.slug && (
              <CreateTemplateModal
                tenantSlug={tenant.slug}
                triggerContext={templateCreatorModal.triggerContext}
                onClose={() => setTemplateCreatorModal(null)}
                onSuccess={(res) => {
                  const targetNodeId = templateCreatorModal.nodeId;
                  setTemplateCreatorModal(null);
                  setMetadataNonce((n) => n + 1);
                  window.dispatchEvent(new CustomEvent('tharo:metadata_updated'));
                  const createdTpl = res?.template;
                  if (createdTpl?.name) {
                    const mappedParams = getAutomateDefaultParamsForTemplate(createdTpl);
                    setInspectorTemplates((prev) => {
                      const nextOpt: ApprovedTemplateOption = {
                        name: createdTpl.name,
                        displayName: createdTpl.displayName || createdTpl.name,
                        language: createdTpl.language || 'en',
                        category: createdTpl.category,
                        status: createdTpl.status,
                        bodyVariableCount: createdTpl.bodyVariableCount,
                        components: createdTpl.components,
                        variableSlots: createdTpl.variableSlots,
                        defaultTriggerEvent: createdTpl.defaultTriggerEvent,
                        plainTextBody: createdTpl.plainTextBody,
                      };
                      const exists = prev.some((t) => t.name === nextOpt.name);
                      return exists
                        ? prev.map((t) => (t.name === nextOpt.name ? nextOpt : t))
                        : [nextOpt, ...prev];
                    });
                    const targetNode = activeNodes.find((n) => n.id === targetNodeId);
                    if (targetNode) {
                      commitGraphEdit(
                        activeNodes.map((n) =>
                          n.id === targetNodeId
                            ? {
                                ...n,
                                config: {
                                  ...n.config,
                                  templateName: createdTpl.name,
                                  language: createdTpl.language || 'en',
                                  templateParams:
                                    mappedParams.length > 0 ? mappedParams : ['{{name}}'],
                                },
                              }
                            : n
                        ),
                        activeEdges,
                        `Bind template ${createdTpl.name}`,
                        true
                      );
                    }
                    showToast(
                      createdTpl.status === 'PENDING'
                        ? `Created "${createdTpl.displayName || createdTpl.name}" (Pending Meta Approval) & bound to node`
                        : `Created "${createdTpl.displayName || createdTpl.name}" & auto-mapped variables`
                    );
                  }
                }}
              />
            )}

            <TahoeConfirmPopover
              open={Boolean(confirmDeleteEvent)}
              title="Delete Custom Event?"
              description={
                confirmDeleteEvent
                  ? `Remove "${confirmDeleteEvent.name}" from the event registry? Existing workflows will keep their trigger key.`
                  : ''
              }
              confirmLabel="Delete Event"
              tone="danger"
              accentTheme="teal"
              anchorEl={confirmDeleteEvent?.anchorEl ?? null}
              onCancel={() => setConfirmDeleteEvent(null)}
              onConfirm={async () => {
                if (!confirmDeleteEvent) return;
                const targetId = confirmDeleteEvent.id;
                setConfirmDeleteEvent(null);
                await handleDeleteCustomEvent(targetId);
              }}
            />

            <TahoeConfirmPopover
              open={Boolean(pendingCloseTab)}
              title="Close unsaved workflow?"
              description={
                pendingCloseTab
                  ? `"${pendingCloseTab.title}" has unsaved changes. Closing this tab will keep the last saved version in your library.`
                  : ''
              }
              confirmLabel="Close Tab"
              cancelLabel="Keep Editing"
              tone="warning"
              anchorEl={pendingCloseTab?.anchorEl || null}
              onConfirm={() => {
                if (pendingCloseTab) executeCloseTab(pendingCloseTab.tabId);
              }}
              onCancel={() => setPendingCloseTab(null)}
            />
          </div>
        </div>
      </div>
    </MotionConfig>
  );
};
