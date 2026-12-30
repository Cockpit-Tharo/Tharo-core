'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Hand,
  Map as MapIcon,
  Maximize2,
  MousePointer,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import styles from './WeddingAutomateCanvas.module.css';
import {
  getWeddingNodeOutputHandles,
  getWeddingNodeSummaryText,
  getWeddingPaletteDef,
  renderWeddingNodeIcon,
  WEDDING_CATEGORY_SINGULAR,
  WEDDING_PALETTE_NODES,
  WeddingWorkflowDiagnosticIssue,
  WeddingWorkflowEdgeData,
  WeddingWorkflowNodeData,
} from './weddingWorkflowTypes';

export const WEDDING_NODE_WIDTH = 264;
const SINGLE_OUTPUT_Y = 38;
const INPUT_PORT_Y = 38;
const MULTI_PORT_START_Y = 104;
const MULTI_PORT_ROW_H = 24;

export interface WeddingCanvasTraceMap {
  passedIds: string[];
  skippedIds: string[];
  failedIds: string[];
  byNodeMessage?: Record<string, string>;
}

interface WeddingWorkflowCanvas2DProps {
  nodes: WeddingWorkflowNodeData[];
  edges: WeddingWorkflowEdgeData[];
  selectedNodeIds: string[];
  selectedEdgeId: string | null;
  highlightedNodeId?: string | null;
  diagnosticsByNode?: Record<string, WeddingWorkflowDiagnosticIssue>;
  traceState?: WeddingCanvasTraceMap;
  onSelectNodes: (ids: string[]) => void;
  onInspectNode?: (nodeId: string | null) => void;
  onSelectEdge: (edgeId: string | null) => void;
  onMoveNodes: (positions: Record<string, { x: number; y: number }>, commitLabel?: string) => void;
  onDropPaletteNode: (paletteType: string, position: { x: number; y: number }) => void;
  onConnectEdge: (sourceId: string, sourceHandle: string, targetId: string, label?: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onDeleteNodes?: (nodeIds: string[]) => void;
  onDeleteEdge: (edgeId: string) => void;
  onUpdateEdgeLabel?: (edgeId: string, label: string) => void;
  fitViewNonce?: number;
  focusNodeId?: string | null;
  focusNodeNonce?: number;
  readOnly?: boolean;
  isDarkMode?: boolean;
  rightDrawerOffsetPx?: number;
}

function getOutputPortCoords(
  node: WeddingWorkflowNodeData,
  handleId?: string
): { x: number; y: number } {
  const handles = getWeddingNodeOutputHandles(node);
  if (handles.length <= 1) {
    return { x: node.position.x + WEDDING_NODE_WIDTH, y: node.position.y + SINGLE_OUTPUT_Y };
  }
  const idx = Math.max(
    0,
    handles.findIndex((h) => h.id === handleId)
  );
  return {
    x: node.position.x + WEDDING_NODE_WIDTH,
    y: node.position.y + MULTI_PORT_START_Y + idx * MULTI_PORT_ROW_H,
  };
}

function getInputPortCoords(node: WeddingWorkflowNodeData): { x: number; y: number } {
  return { x: node.position.x, y: node.position.y + INPUT_PORT_Y };
}

function buildBezierPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): { path: string; midX: number; midY: number } {
  const dx = Math.max(Math.abs(x2 - x1) * 0.52, 64);
  return {
    path: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`,
    midX: (x1 + x2) / 2,
    midY: (y1 + y2) / 2,
  };
}

export const WeddingWorkflowCanvas2D: React.FC<WeddingWorkflowCanvas2DProps> = ({
  nodes,
  edges,
  selectedNodeIds,
  selectedEdgeId,
  highlightedNodeId,
  diagnosticsByNode,
  traceState,
  onSelectNodes,
  onInspectNode,
  onSelectEdge,
  onMoveNodes,
  onDropPaletteNode,
  onConnectEdge,
  onDeleteNode,
  onDeleteNodes,
  onDeleteEdge,
  onUpdateEdgeLabel,
  fitViewNonce = 0,
  focusNodeId = null,
  focusNodeNonce = 0,
  readOnly = false,
  isDarkMode = false,
  rightDrawerOffsetPx = 0,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 80, y: 60 });
  const [zoom, setZoom] = useState<number>(1);
  const panRef = useRef(pan);
  const zoomRef = useRef(zoom);
  const pinchStateRef = useRef<{
    dist: number;
    zoom: number;
    worldX: number;
    worldY: number;
  } | null>(null);
  const [toolMode, setToolMode] = useState<'select' | 'pan'>('select');
  const [showMinimap, setShowMinimap] = useState<boolean>(true);
  const [dropPreview, setDropPreview] = useState<{ x: number; y: number } | null>(null);
  const [dragOffsets, setDragOffsets] = useState<Record<string, { x: number; y: number }>>({});

  const dragSessionRef = useRef<{
    type: 'nodes' | 'pan' | 'marquee' | 'connect';
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
    anchorPositions: Record<string, { x: number; y: number }>;
    clickedNodeId?: string;
    wasShiftClick?: boolean;
    sourceNodeId?: string;
    sourceHandle?: string;
    sourceLabel?: string;
  } | null>(null);

  const [marqueeRect, setMarqueeRect] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const [wirePreview, setWirePreview] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const [hoverTargetNodeId, setHoverTargetNodeId] = useState<string | null>(null);
  const [pendingConnect, setPendingConnect] = useState<{
    sourceNodeId: string;
    sourceHandle: string;
    sourceLabel: string;
  } | null>(null);
  const lastPortPointerRef = useRef<number>(0);

  const screenToCanvas = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan.x, pan.y, zoom]
  );

  const handleFitView = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || nodes.length === 0) {
      setPan({ x: 80, y: 60 });
      setZoom(1);
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of nodes) {
      minX = Math.min(minX, n.position.x);
      minY = Math.min(minY, n.position.y);
      maxX = Math.max(maxX, n.position.x + WEDDING_NODE_WIDTH);
      maxY = Math.max(maxY, n.position.y + 150);
    }
    const availableW = Math.max(240, rect.width - rightDrawerOffsetPx);
    const contentW = Math.max(300, maxX - minX + 120);
    const contentH = Math.max(220, maxY - minY + 120);
    const nextZoom = Math.min(
      1,
      Math.max(0.45, Math.min(availableW / contentW, rect.height / contentH) * 0.88)
    );
    setZoom(Number(nextZoom.toFixed(2)));
    setPan({
      x: Math.round((availableW - (maxX - minX) * nextZoom) / 2 - minX * nextZoom),
      y: Math.round((rect.height - (maxY - minY) * nextZoom) / 2 - minY * nextZoom),
    });
  }, [nodes, rightDrawerOffsetPx]);

  useEffect(() => {
    panRef.current = pan;
    zoomRef.current = zoom;
  }, [pan, zoom]);

  useEffect(() => {
    if (fitViewNonce > 0) handleFitView();
  }, [fitViewNonce, handleFitView]);

  useEffect(() => {
    if (!focusNodeId || focusNodeNonce <= 0) return;
    const rect = containerRef.current?.getBoundingClientRect();
    const target = nodes.find((n) => n.id === focusNodeId);
    if (!rect || !target) return;
    const curZoom = Math.max(0.65, zoomRef.current);
    const availableW = Math.max(240, rect.width - rightDrawerOffsetPx);
    const nextPan = {
      x: Math.round(availableW / 2 - (target.position.x + WEDDING_NODE_WIDTH / 2) * curZoom),
      y: Math.round(rect.height / 2 - (target.position.y + 60) * curZoom),
    };
    zoomRef.current = curZoom;
    panRef.current = nextPan;
    setZoom(curZoom);
    setPan(nextPan);
  }, [focusNodeId, focusNodeNonce, nodes, rightDrawerOffsetPx]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        const curZoom = zoomRef.current;
        const curPan = panRef.current;
        const factor = e.deltaY < 0 ? 1.08 : 0.92;
        const nextZoom = Math.min(1.65, Math.max(0.35, Number((curZoom * factor).toFixed(2))));
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        const worldX = (cx - curPan.x) / curZoom;
        const worldY = (cy - curPan.y) / curZoom;
        const nextPan = {
          x: Math.round(cx - worldX * nextZoom),
          y: Math.round(cy - worldY * nextZoom),
        };
        zoomRef.current = nextZoom;
        panRef.current = nextPan;
        setZoom(nextZoom);
        setPan(nextPan);
      } else {
        setPan((prev) => {
          const next = {
            x: Math.round(prev.x - e.deltaX),
            y: Math.round(prev.y - e.deltaY),
          };
          panRef.current = next;
          return next;
        });
      }
    };
    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleNativeWheel);
  }, []);

  const findConnectTarget = useCallback(
    (clientX: number, clientY: number, sourceNodeId: string) => {
      if (typeof document !== 'undefined') {
        const hitEl = document.elementFromPoint(clientX, clientY);
        const hitPort = hitEl?.closest?.('[data-input-port-node-id]') as HTMLElement | null;
        const hitPortId = hitPort?.getAttribute('data-input-port-node-id');
        if (hitPortId) {
          const portTarget = nodes.find(
            (n) => n.id === hitPortId && n.id !== sourceNodeId && n.category !== 'trigger'
          );
          if (portTarget) return portTarget;
        }
        const hitCard = hitEl?.closest?.('[data-workflow-node-id]') as HTMLElement | null;
        const hitCardId = hitCard?.getAttribute('data-workflow-node-id');
        if (hitCardId) {
          const cardTarget = nodes.find(
            (n) => n.id === hitCardId && n.id !== sourceNodeId && n.category !== 'trigger'
          );
          if (cardTarget) return cardTarget;
        }
      }
      const pt = screenToCanvas(clientX, clientY);
      return (
        nodes.find((n) => {
          if (n.id === sourceNodeId || n.category === 'trigger') return false;
          const nodeHeight = getWeddingNodeOutputHandles(n).length > 1 ? 185 : 140;
          return (
            pt.x >= n.position.x - 36 &&
            pt.x <= n.position.x + WEDDING_NODE_WIDTH + 12 &&
            pt.y >= n.position.y - 20 &&
            pt.y <= n.position.y + nodeHeight
          );
        }) || null
      );
    },
    [nodes, screenToCanvas]
  );

  const handleBackgroundPointerDown = (e: React.PointerEvent) => {
    if (pendingConnect) {
      setPendingConnect(null);
      setWirePreview(null);
      setHoverTargetNodeId(null);
      return;
    }
    if (e.button === 1 || toolMode === 'pan' || e.altKey) {
      dragSessionRef.current = {
        type: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
        anchorPositions: {},
      };
      return;
    }
    if (e.button !== 0) return;
    onSelectEdge(null);
    const pt = screenToCanvas(e.clientX, e.clientY);
    dragSessionRef.current = {
      type: 'marquee',
      startClientX: pt.x,
      startClientY: pt.y,
      startPanX: pan.x,
      startPanY: pan.y,
      anchorPositions: {},
    };
    setMarqueeRect({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
    if (!e.shiftKey) {
      onSelectNodes([]);
      onInspectNode?.(null);
    }
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: WeddingWorkflowNodeData) => {
    e.stopPropagation();
    if (e.button !== 0) return;

    if (pendingConnect) {
      onConnectEdge(
        pendingConnect.sourceNodeId,
        pendingConnect.sourceHandle || 'default',
        node.id,
        pendingConnect.sourceLabel || undefined
      );
      setPendingConnect(null);
      setWirePreview(null);
      setHoverTargetNodeId(null);
      return;
    }

    onSelectEdge(null);

    let nextSelected = selectedNodeIds;
    if (e.shiftKey) {
      nextSelected = selectedNodeIds.includes(node.id)
        ? selectedNodeIds.filter((id) => id !== node.id)
        : [...selectedNodeIds, node.id];
      onSelectNodes(nextSelected);
    } else if (!selectedNodeIds.includes(node.id)) {
      nextSelected = [node.id];
      onSelectNodes(nextSelected);
    }

    if (readOnly) {
      dragSessionRef.current = {
        type: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
        anchorPositions: {},
      };
      return;
    }

    const anchors: Record<string, { x: number; y: number }> = {};
    for (const id of nextSelected) {
      const target = nodes.find((n) => n.id === id);
      if (target) anchors[id] = { x: target.position.x, y: target.position.y };
    }
    if (!anchors[node.id]) {
      anchors[node.id] = { x: node.position.x, y: node.position.y };
    }

    dragSessionRef.current = {
      type: 'nodes',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
      anchorPositions: anchors,
      clickedNodeId: node.id,
      wasShiftClick: e.shiftKey,
    };
  };

  const handleOutputPortPointerDown = (
    e: React.PointerEvent,
    node: WeddingWorkflowNodeData,
    handleId: string,
    handleLabel: string
  ) => {
    e.stopPropagation();
    if (readOnly || e.button !== 0) return;
    lastPortPointerRef.current = Date.now();

    if (
      pendingConnect &&
      pendingConnect.sourceNodeId === node.id &&
      pendingConnect.sourceHandle === handleId
    ) {
      setPendingConnect(null);
      setWirePreview(null);
      setHoverTargetNodeId(null);
      return;
    }

    const startPt = getOutputPortCoords(node, handleId);
    dragSessionRef.current = {
      type: 'connect',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
      anchorPositions: {},
      sourceNodeId: node.id,
      sourceHandle: handleId,
      sourceLabel: handleLabel,
    };
    setWirePreview({ x1: startPt.x, y1: startPt.y, x2: startPt.x + 24, y2: startPt.y });
  };

  const handleOutputPortClick = (
    e: React.MouseEvent,
    node: WeddingWorkflowNodeData,
    handleId: string,
    handleLabel: string
  ) => {
    e.stopPropagation();
    if (readOnly) return;
    // Ignore trailing synthetic click generated by a pointer tap/drag we just handled
    if (Date.now() - lastPortPointerRef.current < 350) return;
    if (
      pendingConnect &&
      pendingConnect.sourceNodeId === node.id &&
      pendingConnect.sourceHandle === handleId
    ) {
      setPendingConnect(null);
      setWirePreview(null);
      setHoverTargetNodeId(null);
      return;
    }
    const startPt = getOutputPortCoords(node, handleId);
    setPendingConnect({
      sourceNodeId: node.id,
      sourceHandle: handleId || 'default',
      sourceLabel: handleLabel || '',
    });
    setWirePreview({ x1: startPt.x, y1: startPt.y, x2: startPt.x + 32, y2: startPt.y });
  };

  const latestRef = useRef({
    zoom,
    nodes,
    pendingConnect,
    screenToCanvas,
    findConnectTarget,
    onMoveNodes,
    onSelectNodes,
    onInspectNode,
    onConnectEdge,
  });
  latestRef.current = {
    zoom,
    nodes,
    pendingConnect,
    screenToCanvas,
    findConnectTarget,
    onMoveNodes,
    onSelectNodes,
    onInspectNode,
    onConnectEdge,
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (e.target as HTMLElement | null)?.isContentEditable
      ) {
        return;
      }
      if (e.key === 'Escape' && pendingConnect) {
        setPendingConnect(null);
        setWirePreview(null);
        setHoverTargetNodeId(null);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && !readOnly) {
        if (selectedEdgeId) {
          e.preventDefault();
          onDeleteEdge(selectedEdgeId);
        } else if (selectedNodeIds.length > 0) {
          e.preventDefault();
          if (onDeleteNodes) {
            onDeleteNodes(selectedNodeIds);
          } else if (selectedNodeIds[0]) {
            onDeleteNode(selectedNodeIds[0]);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingConnect, readOnly, selectedEdgeId, selectedNodeIds, onDeleteEdge, onDeleteNode, onDeleteNodes]);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const state = latestRef.current;
      const session = dragSessionRef.current;

      if (!session && state.pendingConnect) {
        const srcNode = state.nodes.find((n) => n.id === state.pendingConnect!.sourceNodeId);
        if (!srcNode) return;
        const startPt = getOutputPortCoords(srcNode, state.pendingConnect.sourceHandle);
        const pt = state.screenToCanvas(e.clientX, e.clientY);
        setWirePreview({ x1: startPt.x, y1: startPt.y, x2: pt.x, y2: pt.y });
        const hovered = state.findConnectTarget(e.clientX, e.clientY, state.pendingConnect.sourceNodeId);
        setHoverTargetNodeId(hovered ? hovered.id : null);
        return;
      }

      if (!session) return;

      if (session.type === 'pan') {
        setPan({
          x: Math.round(session.startPanX + (e.clientX - session.startClientX)),
          y: Math.round(session.startPanY + (e.clientY - session.startClientY)),
        });
        return;
      }

      if (session.type === 'nodes') {
        const dx = (e.clientX - session.startClientX) / state.zoom;
        const dy = (e.clientY - session.startClientY) / state.zoom;
        const nextOffsets: Record<string, { x: number; y: number }> = {};
        for (const [id, anchor] of Object.entries(session.anchorPositions)) {
          nextOffsets[id] = { x: anchor.x + dx, y: anchor.y + dy };
        }
        setDragOffsets(nextOffsets);
        return;
      }

      if (session.type === 'marquee') {
        const pt = state.screenToCanvas(e.clientX, e.clientY);
        setMarqueeRect({ x1: session.startClientX, y1: session.startClientY, x2: pt.x, y2: pt.y });
        return;
      }

      if (session.type === 'connect' && session.sourceNodeId) {
        const srcNode = state.nodes.find((n) => n.id === session.sourceNodeId);
        if (!srcNode) return;
        const startPt = getOutputPortCoords(srcNode, session.sourceHandle);
        const pt = state.screenToCanvas(e.clientX, e.clientY);
        setWirePreview({ x1: startPt.x, y1: startPt.y, x2: pt.x, y2: pt.y });

        const hovered = state.findConnectTarget(e.clientX, e.clientY, session.sourceNodeId);
        setHoverTargetNodeId(hovered ? hovered.id : null);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const state = latestRef.current;
      const session = dragSessionRef.current;
      if (!session) return;
      dragSessionRef.current = null;

      if (session.type === 'nodes') {
        const rawDx = e.clientX - session.startClientX;
        const rawDy = e.clientY - session.startClientY;
        const dist = Math.hypot(rawDx, rawDy);
        const dx = rawDx / state.zoom;
        const dy = rawDy / state.zoom;
        if (dist > 4) {
          const snapped: Record<string, { x: number; y: number }> = {};
          for (const [id, anchor] of Object.entries(session.anchorPositions)) {
            snapped[id] = {
              x: Math.round((anchor.x + dx) / 20) * 20,
              y: Math.round((anchor.y + dy) / 20) * 20,
            };
          }
          state.onMoveNodes(snapped, 'Move node');
        } else if (!session.wasShiftClick && session.clickedNodeId && state.onInspectNode) {
          state.onInspectNode(session.clickedNodeId);
        }
        setDragOffsets({});
      } else if (session.type === 'marquee') {
        const pt = state.screenToCanvas(e.clientX, e.clientY);
        const minX = Math.min(session.startClientX, pt.x);
        const maxX = Math.max(session.startClientX, pt.x);
        const minY = Math.min(session.startClientY, pt.y);
        const maxY = Math.max(session.startClientY, pt.y);
        if (maxX - minX > 10 || maxY - minY > 10) {
          const inside = state.nodes
            .filter(
              (n) =>
                n.position.x + WEDDING_NODE_WIDTH >= minX &&
                n.position.x <= maxX &&
                n.position.y + 100 >= minY &&
                n.position.y <= maxY
            )
            .map((n) => n.id);
          if (inside.length > 0) state.onSelectNodes(inside);
        }
        setMarqueeRect(null);
      } else if (session.type === 'connect' && session.sourceNodeId) {
        const dragDist = Math.hypot(
          e.clientX - session.startClientX,
          e.clientY - session.startClientY
        );
        if (dragDist <= 5) {
          setPendingConnect({
            sourceNodeId: session.sourceNodeId,
            sourceHandle: session.sourceHandle || 'default',
            sourceLabel: session.sourceLabel || '',
          });
          setHoverTargetNodeId(null);
          return;
        }
        const target = state.findConnectTarget(e.clientX, e.clientY, session.sourceNodeId);
        if (target) {
          state.onConnectEdge(
            session.sourceNodeId,
            session.sourceHandle || 'default',
            target.id,
            session.sourceLabel || undefined
          );
        }
        setPendingConnect(null);
        setWirePreview(null);
        setHoverTargetNodeId(null);
      }
    };

    const onPointerCancel = () => {
      dragSessionRef.current = null;
      setDragOffsets({});
      setMarqueeRect(null);
      if (!latestRef.current.pendingConnect) setWirePreview(null);
      setHoverTargetNodeId(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
    };
  }, []);

  const handleDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('application/tharo-wedding-node-type')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const pt = screenToCanvas(e.clientX, e.clientY);
    setDropPreview({
      x: Math.round((pt.x - WEDDING_NODE_WIDTH / 2) / 20) * 20,
      y: Math.round((pt.y - 40) / 20) * 20,
    });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDropPreview(null);
    if (readOnly) return;
    const paletteType = e.dataTransfer.getData('application/tharo-wedding-node-type');
    if (!paletteType || !WEDDING_PALETTE_NODES.some((p) => p.type === paletteType)) return;
    const pt = screenToCanvas(e.clientX, e.clientY);
    onDropPaletteNode(paletteType, {
      x: Math.round((pt.x - WEDDING_NODE_WIDTH / 2) / 20) * 20,
      y: Math.round((pt.y - 40) / 20) * 20,
    });
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
      const midY = (t1.clientY + t2.clientY) / 2 - rect.top;
      pinchStateRef.current = {
        dist: Math.max(10, dist),
        zoom: zoomRef.current,
        worldX: (midX - panRef.current.x) / zoomRef.current,
        worldY: (midY - panRef.current.y) / zoomRef.current,
      };
      dragSessionRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStateRef.current) {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const ratio = dist / pinchStateRef.current.dist;
      const nextZoom = Math.min(
        1.65,
        Math.max(0.35, Number((pinchStateRef.current.zoom * ratio).toFixed(2)))
      );
      const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
      const midY = (t1.clientY + t2.clientY) / 2 - rect.top;
      const nextPan = {
        x: Math.round(midX - pinchStateRef.current.worldX * nextZoom),
        y: Math.round(midY - pinchStateRef.current.worldY * nextZoom),
      };
      zoomRef.current = nextZoom;
      panRef.current = nextPan;
      setZoom(nextZoom);
      setPan(nextPan);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      pinchStateRef.current = null;
    }
  };

  const renderedNodes = useMemo(
    () =>
      nodes.map((n) => (dragOffsets[n.id] ? { ...n, position: dragOffsets[n.id] } : n)),
    [nodes, dragOffsets]
  );

  const minimapViewBox = useMemo(() => {
    if (renderedNodes.length === 0) return '-100 -80 1500 900';
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of renderedNodes) {
      minX = Math.min(minX, n.position.x);
      minY = Math.min(minY, n.position.y);
      maxX = Math.max(maxX, n.position.x + WEDDING_NODE_WIDTH);
      maxY = Math.max(maxY, n.position.y + 150);
    }
    const padX = 140;
    const padY = 120;
    return `${Math.floor(minX - padX)} ${Math.floor(minY - padY)} ${Math.max(900, Math.ceil(maxX - minX + padX * 2))} ${Math.max(540, Math.ceil(maxY - minY + padY * 2))}`;
  }, [renderedNodes]);

  const selectedEdgeObj = selectedEdgeId ? edges.find((e) => e.id === selectedEdgeId) : null;
  let selectedEdgeMidpoint: { x: number; y: number } | null = null;
  if (selectedEdgeObj) {
    const src = renderedNodes.find((n) => n.id === selectedEdgeObj.source);
    const tgt = renderedNodes.find((n) => n.id === selectedEdgeObj.target);
    if (src && tgt) {
      const p1 = getOutputPortCoords(src, selectedEdgeObj.sourceHandle);
      const p2 = getInputPortCoords(tgt);
      selectedEdgeMidpoint = {
        x: ((p1.x + p2.x) / 2) * zoom + pan.x,
        y: ((p1.y + p2.y) / 2) * zoom + pan.y,
      };
    }
  }

  const gridSpacing = Math.max(8, 20 * zoom);

  return (
    <div
      ref={containerRef}
      onPointerDown={handleBackgroundPointerDown}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onDragOver={handleDragOver}
      onDragLeave={() => setDropPreview(null)}
      onDrop={handleDrop}
      className={`relative flex-1 h-full overflow-hidden select-none touch-none ${
        toolMode === 'pan' ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
      }`}
    >
      {/* Crisp Vector Dot Grid */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none">
        <defs>
          <pattern
            id="tharo-wedding-canvas-grid"
            width={gridSpacing}
            height={gridSpacing}
            patternUnits="userSpaceOnUse"
            x={((pan.x % gridSpacing) + gridSpacing) % gridSpacing}
            y={((pan.y % gridSpacing) + gridSpacing) % gridSpacing}
          >
            <circle
              cx={gridSpacing / 2}
              cy={gridSpacing / 2}
              r={Math.max(0.85, 1.1 * zoom)}
              fill="var(--studio-grid-dot)"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#tharo-wedding-canvas-grid)" />
      </svg>

      {/* World Transform Layer */}
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
      >
        <svg className="overflow-visible pointer-events-none absolute top-0 left-0 w-px h-px">
          {edges.map((edge) => {
            const src = renderedNodes.find((n) => n.id === edge.source);
            const tgt = renderedNodes.find((n) => n.id === edge.target);
            if (!src || !tgt) return null;

            const start = getOutputPortCoords(src, edge.sourceHandle);
            const end = getInputPortCoords(tgt);
            const { path, midX, midY } = buildBezierPath(start.x, start.y, end.x, end.y);
            const isSel = selectedEdgeId === edge.id;
            const isTraced =
              Boolean(traceState?.passedIds.includes(edge.source)) &&
              Boolean(traceState?.passedIds.includes(edge.target));
            const edgeDisplayLabel =
              edge.label ||
              (edge.sourceHandle && edge.sourceHandle !== 'default'
                ? getWeddingNodeOutputHandles(src).find((h) => h.id === edge.sourceHandle)?.label
                : undefined);

            return (
              <g key={edge.id} className="pointer-events-auto cursor-pointer">
                <path
                  d={path}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={16}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelectNodes([]);
                    onSelectEdge(edge.id);
                  }}
                />
                <path
                  d={path}
                  fill="none"
                  stroke={
                    isSel
                      ? 'var(--edge-stroke-selected)'
                      : isTraced
                      ? '#10b981'
                      : 'var(--edge-stroke)'
                  }
                  strokeWidth={isSel || isTraced ? 2.5 : 1.75}
                  strokeLinecap="round"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelectNodes([]);
                    onSelectEdge(edge.id);
                  }}
                />
                {edgeDisplayLabel && (
                  <g
                    transform={`translate(${midX}, ${midY})`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSelectNodes([]);
                      onSelectEdge(edge.id);
                    }}
                  >
                    <rect
                      x={-Math.max(26, edgeDisplayLabel.length * 3.8 + 10)}
                      y={-11}
                      width={Math.max(52, edgeDisplayLabel.length * 7.6 + 20)}
                      height={22}
                      rx={6}
                      fill={isSel ? '#008069' : isDarkMode ? '#1c1d24' : '#ffffff'}
                      stroke={isSel ? '#008069' : isDarkMode ? 'rgba(255,255,255,0.16)' : '#cbd5e1'}
                      strokeWidth={1}
                    />
                    <text
                      x={0}
                      y={3.5}
                      textAnchor="middle"
                      fontSize={10.5}
                      fontWeight={600}
                      fill={isSel ? '#ffffff' : isDarkMode ? '#e4e4e7' : '#334155'}
                    >
                      {edgeDisplayLabel}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {wirePreview && (
            <path
              d={buildBezierPath(wirePreview.x1, wirePreview.y1, wirePreview.x2, wirePreview.y2).path}
              fill="none"
              stroke="#008069"
              strokeWidth={2}
              strokeDasharray="6 5"
            />
          )}
        </svg>

        {dropPreview && (
          <div
            className="absolute pointer-events-none rounded-2xl border-2 border-dashed border-[#008069] bg-[#008069]/[0.06]"
            style={{
              left: dropPreview.x,
              top: dropPreview.y,
              width: WEDDING_NODE_WIDTH,
              height: 92,
            }}
          />
        )}

        {renderedNodes.map((node) => {
          const isSelected = selectedNodeIds.includes(node.id);
          const isFocused = highlightedNodeId === node.id;
          const isPassed = Boolean(traceState?.passedIds.includes(node.id));
          const isSkipped = Boolean(traceState?.skippedIds.includes(node.id));
          const isFailed = Boolean(traceState?.failedIds.includes(node.id));
          const diag = diagnosticsByNode?.[node.id];
          const isConnectTarget = hoverTargetNodeId === node.id;
          const outputs = getWeddingNodeOutputHandles(node);
          const def = getWeddingPaletteDef(node.type);
          const categoryText =
            WEDDING_CATEGORY_SINGULAR[node.category] || WEDDING_CATEGORY_SINGULAR[def.category];

          return (
            <div
              key={node.id}
              data-workflow-node-id={node.id}
              onPointerDown={(e) => handleNodePointerDown(e, node)}
              className={`group absolute rounded-2xl ${styles.workflowNode} ${
                isFailed || diag?.level === 'error'
                  ? 'ring-2 ring-rose-500'
                  : isSkipped
                  ? styles.workflowNodeSkipped
                  : isPassed
                  ? styles.workflowNodeTraced
                  : diag?.level === 'warning'
                  ? 'ring-1 ring-amber-500/75'
                  : isSelected || isFocused
                  ? styles.workflowNodeSelected
                  : ''
              } ${
                isConnectTarget
                  ? 'ring-2 ring-sky-500'
                  : pendingConnect &&
                    pendingConnect.sourceNodeId !== node.id &&
                    node.category !== 'trigger'
                  ? 'ring-1 ring-[#008069]/60 dark:ring-[#80ef80]/60'
                  : ''
              }`}
              style={{
                left: node.position.x,
                top: node.position.y,
                width: WEDDING_NODE_WIDTH,
              }}
            >
              {(diag || isPassed || isSkipped || isFailed) && (
                <div
                  data-tahoe-tooltip={
                    traceState?.byNodeMessage?.[node.id] || diag?.message || 'Status'
                  }
                  className={`absolute -top-2 -left-2 w-5 h-5 rounded-full bg-white dark:bg-[#23232b] border flex items-center justify-center shadow-sm z-20 ${
                    isFailed || diag?.level === 'error'
                      ? 'border-rose-300 text-rose-600 dark:border-rose-500/50 dark:text-rose-400'
                      : isPassed
                      ? 'border-emerald-300 text-emerald-600 dark:border-emerald-500/50 dark:text-emerald-400'
                      : 'border-amber-300 text-amber-600 dark:border-amber-500/50 dark:text-amber-400'
                  }`}
                >
                  {isFailed || diag?.level === 'error' ? (
                    <AlertCircle className="w-3.5 h-3.5" />
                  ) : isPassed ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3 h-3" />
                  )}
                </div>
              )}

              {node.category !== 'trigger' && (
                <button
                  type="button"
                  data-input-port-node-id={node.id}
                  aria-label={`Connect wire into ${node.label}`}
                  data-tahoe-tooltip={
                    pendingConnect ? 'Tap to connect wire here' : 'Input port'
                  }
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    lastPortPointerRef.current = Date.now();
                    if (pendingConnect) {
                      onConnectEdge(
                        pendingConnect.sourceNodeId,
                        pendingConnect.sourceHandle || 'default',
                        node.id,
                        pendingConnect.sourceLabel || undefined
                      );
                      setPendingConnect(null);
                      setWirePreview(null);
                      setHoverTargetNodeId(null);
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (Date.now() - lastPortPointerRef.current < 350) return;
                    if (pendingConnect) {
                      onConnectEdge(
                        pendingConnect.sourceNodeId,
                        pendingConnect.sourceHandle || 'default',
                        node.id,
                        pendingConnect.sourceLabel || undefined
                      );
                      setPendingConnect(null);
                      setWirePreview(null);
                      setHoverTargetNodeId(null);
                    }
                  }}
                  className={`absolute -left-[6px] w-3 h-3 rounded-[4px] border-2 z-20 pointer-events-auto touch-none cursor-crosshair transition after:content-[''] after:absolute after:-inset-3 ${
                    isConnectTarget || (pendingConnect && pendingConnect.sourceNodeId !== node.id)
                      ? 'bg-[#008069] dark:bg-[#80ef80] border-white dark:border-[#17181b] scale-125'
                      : 'bg-white dark:bg-[#2c2c34] border-slate-400 dark:border-zinc-500 hover:border-[#008069]'
                  }`}
                  style={{ top: INPUT_PORT_Y - 6 }}
                />
              )}

              {!readOnly && (
                <button
                  type="button"
                  aria-label={`Delete ${node.label}`}
                  data-tahoe-tooltip="Delete node"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteNode(node.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity duration-150 absolute -top-2 -right-2 w-6 h-6 rounded-full bg-white dark:bg-[#2a2a32] border border-slate-200 dark:border-white/15 shadow-sm flex items-center justify-center text-slate-500 hover:text-rose-600 dark:text-zinc-300 dark:hover:text-rose-400 cursor-pointer z-20 after:content-[''] after:absolute after:-inset-1.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              <div className="h-[86px] px-3.5 pt-3 pb-2.5 flex flex-col justify-between overflow-hidden">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-8 h-8 rounded-[9px] ${def.accentBg} flex items-center justify-center shrink-0 shadow-sm`}
                  >
                    {renderWeddingNodeIcon(node.type, 'w-4 h-4 text-white')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {node.label}
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                      {categoryText}
                    </div>
                  </div>
                </div>
                <p className="text-[11.5px] leading-snug text-slate-600 dark:text-zinc-400 truncate">
                  {getWeddingNodeSummaryText(node)}
                </p>
              </div>

              {outputs.length === 1 && (
                <button
                  type="button"
                  aria-label={`Connect ${node.label} output`}
                  data-tahoe-tooltip="Drag or tap to connect next step"
                  onPointerDown={(e) =>
                    handleOutputPortPointerDown(e, node, outputs[0].id, '')
                  }
                  onClick={(e) => handleOutputPortClick(e, node, outputs[0].id, '')}
                  className="absolute -right-[6px] w-3 h-3 rounded-[4px] bg-[#008069] dark:bg-emerald-500 border-2 border-white dark:border-[#17181b] cursor-crosshair shadow-sm z-20 pointer-events-auto touch-none after:content-[''] after:absolute after:-inset-3"
                  style={{ top: SINGLE_OUTPUT_Y - 6 }}
                />
              )}

              {outputs.length > 1 && (
                <div className="border-t border-slate-100 dark:border-white/[0.08] pt-1.5 pb-2 px-3.5 space-y-0">
                  {outputs.map((handle) => (
                    <div
                      key={handle.id}
                      className="relative h-6 flex items-center justify-between text-[11.5px] font-medium text-slate-700 dark:text-zinc-300"
                    >
                      <span className="truncate pr-3 pointer-events-none">{handle.label}</span>
                      <button
                        type="button"
                        aria-label={`Connect ${handle.label} branch`}
                        data-tahoe-tooltip={`Drag or tap "${handle.label}" branch`}
                        onPointerDown={(e) =>
                          handleOutputPortPointerDown(e, node, handle.id, handle.label)
                        }
                        onClick={(e) =>
                          handleOutputPortClick(e, node, handle.id, handle.label)
                        }
                        className="absolute -right-[20px] w-3 h-3 rounded-[4px] bg-[#008069] dark:bg-emerald-500 border-2 border-white dark:border-[#17181b] cursor-crosshair shadow-sm z-20 pointer-events-auto touch-none after:content-[''] after:absolute after:-inset-x-3 after:-inset-y-1.5"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {marqueeRect && (
          <div
            className="absolute pointer-events-none border border-[#008069] bg-[#008069]/10 rounded-md"
            style={{
              left: Math.min(marqueeRect.x1, marqueeRect.x2),
              top: Math.min(marqueeRect.y1, marqueeRect.y2),
              width: Math.abs(marqueeRect.x2 - marqueeRect.x1),
              height: Math.abs(marqueeRect.y2 - marqueeRect.y1),
            }}
          />
        )}
      </div>

      {pendingConnect && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium text-slate-800 dark:text-zinc-100 ${styles.glassPanel}`}
        >
          <span className="w-2 h-2 rounded-full bg-[#008069] dark:bg-[#80ef80] animate-pulse shrink-0" />
          <span>Tap any highlighted step or input port to connect</span>
          <button
            type="button"
            onClick={() => {
              setPendingConnect(null);
              setWirePreview(null);
              setHoverTargetNodeId(null);
            }}
            className="ml-1 px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 text-[11px] font-semibold cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {selectedEdgeObj && selectedEdgeMidpoint && !readOnly && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute -translate-x-1/2 -translate-y-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full ${styles.glassPanel}`}
          style={{ left: selectedEdgeMidpoint.x, top: selectedEdgeMidpoint.y }}
        >
          {onUpdateEdgeLabel && (
            <input
              type="text"
              value={selectedEdgeObj.label || ''}
              onChange={(e) => onUpdateEdgeLabel(selectedEdgeObj.id, e.target.value)}
              placeholder="Branch label"
              className="w-24 text-[11px] bg-transparent text-slate-900 dark:text-white outline-none border-b border-slate-300 dark:border-white/20 px-1"
            />
          )}
          <button
            type="button"
            onClick={() => onDeleteEdge(selectedEdgeObj.id)}
            className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Remove</span>
          </button>
        </div>
      )}

      {/* Floating Optical Liquid Glass HUD */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        style={
          {
            '--hud-right': `${rightDrawerOffsetPx > 0 ? rightDrawerOffsetPx + 20 : 28}px`,
          } as React.CSSProperties
        }
        className="absolute bottom-20 md:bottom-4 left-4 md:left-auto md:right-[var(--hud-right)] transition-[right] duration-200 z-20 flex flex-col items-start md:items-end gap-2.5"
      >
        {showMinimap && nodes.length > 0 && (
          <div
            className={`w-[152px] h-[96px] rounded-2xl p-2 overflow-hidden relative ${styles.glassPanel}`}
            data-tahoe-tooltip="Workflow overview"
          >
            <svg viewBox={minimapViewBox} className="w-full h-full">
              {edges.map((e) => {
                const s = renderedNodes.find((n) => n.id === e.source);
                const t = renderedNodes.find((n) => n.id === e.target);
                if (!s || !t) return null;
                return (
                  <line
                    key={e.id}
                    x1={s.position.x + WEDDING_NODE_WIDTH}
                    y1={s.position.y + 38}
                    x2={t.position.x}
                    y2={t.position.y + 38}
                    stroke="#64748b"
                    strokeWidth={8}
                    strokeOpacity={0.45}
                  />
                );
              })}
              {renderedNodes.map((n) => (
                <rect
                  key={n.id}
                  x={n.position.x}
                  y={n.position.y}
                  width={WEDDING_NODE_WIDTH}
                  height={92}
                  rx={16}
                  fill={selectedNodeIds.includes(n.id) ? '#008069' : '#64748b'}
                  fillOpacity={selectedNodeIds.includes(n.id) ? 0.95 : 0.45}
                />
              ))}
            </svg>
          </div>
        )}

        <div className={`flex items-center gap-1.5 px-2 py-1.5 rounded-full ${styles.glassPanel}`}>
          <SalonSegmentedControl<'select' | 'pan'>
            layoutId="wedding-automate-canvas-tool-mode"
            ariaLabel="Canvas interaction tool"
            compact={false}
            equalWidth={false}
            value={toolMode}
            onChange={setToolMode}
            className="rounded-full"
            buttonClassName="w-7 h-[26px] px-0 rounded-full"
            options={[
              {
                value: 'select',
                ariaLabel: 'Select and marquee mode',
                title: 'Select & Marquee mode',
                activeTextClassName: 'text-slate-900 dark:text-white',
                label: <MousePointer className="w-3.5 h-3.5" />,
              },
              {
                value: 'pan',
                ariaLabel: 'Hand pan mode',
                title: 'Hand Pan mode',
                activeTextClassName: 'text-slate-900 dark:text-white',
                label: <Hand className="w-3.5 h-3.5" />,
              },
            ]}
          />

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))}
            aria-label="Zoom out"
            data-tahoe-tooltip="Zoom out"
            className="w-8 h-8 md:w-7 md:h-7 rounded-full flex items-center justify-center text-slate-700 dark:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="Reset zoom to 100%"
            data-tahoe-tooltip="Reset zoom"
            className="px-1.5 text-[11.5px] font-semibold tabular-nums text-slate-700 dark:text-zinc-200 cursor-pointer"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.65, Number((z + 0.1).toFixed(2))))}
            aria-label="Zoom in"
            data-tahoe-tooltip="Zoom in"
            className="w-8 h-8 md:w-7 md:h-7 rounded-full flex items-center justify-center text-slate-700 dark:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFitView}
            aria-label="Fit workflow to viewport"
            data-tahoe-tooltip="Fit to viewport"
            className="w-8 h-8 md:w-7 md:h-7 rounded-full flex items-center justify-center text-slate-700 dark:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowMinimap((m) => !m)}
            aria-label="Toggle minimap"
            aria-pressed={showMinimap}
            data-tahoe-tooltip={showMinimap ? 'Hide minimap' : 'Show minimap'}
            className={`w-8 h-8 md:w-7 md:h-7 rounded-full flex items-center justify-center cursor-pointer transition ${
              showMinimap
                ? 'bg-slate-900/10 dark:bg-white/15 text-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {nodes.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-6">
          <div className={`max-w-sm rounded-3xl p-6 text-center ${styles.glassPanel}`}>
            <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white mb-1.5">
              Start building your workflow
            </h3>
            <p className="text-[12.5px] leading-relaxed text-slate-600 dark:text-zinc-400">
              Drag any Trigger, Logic step, or Wedding Action from the left palette onto the canvas, or click a block to place it automatically.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
