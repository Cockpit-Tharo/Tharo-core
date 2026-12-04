'use client';

import React, { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import {
  WorkflowNodeData,
  WorkflowEdgeData,
  CATEGORY_SINGULAR,
  PALETTE_NODES,
  getNodeOutputHandles,
  getNodeSummaryText,
  getPaletteDef
} from './AutomationTypes';
import { NodeIconBadge } from './NodeIconBadge';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  MousePointer,
  Hand,
  Trash2,
  X,
  Map as MapIcon,
  AlertCircle,
  AlertTriangle
} from 'lucide-react';
import styles from './AutomationStudio.module.css';

export const NODE_WIDTH = 264;
const SINGLE_OUTPUT_Y = 38;
const INPUT_PORT_Y = 38;
const MULTI_PORT_START_Y = 104;
const MULTI_PORT_ROW_H = 24;

interface WorkflowCanvasProps {
  nodes: WorkflowNodeData[];
  edges: WorkflowEdgeData[];
  selectedNodeIds: string[];
  selectedEdgeId: string | null;
  highlightedNodeId?: string | null;
  diagnosticsByNode?: Record<string, { level: 'error' | 'warning'; message: string }>;
  simTraceState?: { executedIds: string[]; failedId?: string | null };
  onSelectNodes: (ids: string[]) => void;
  onInspectNode?: (nodeId: string | null) => void;
  onSelectEdge: (edgeId: string | null) => void;
  onMoveNodes: (positions: Record<string, { x: number; y: number }>, commitLabel?: string) => void;
  onDropPaletteNode: (paletteType: string, position: { x: number; y: number }) => void;
  onConnectEdge: (sourceId: string, sourceHandle: string, targetId: string, label?: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onDeleteEdge: (edgeId: string) => void;
  onUpdateEdgeLabel?: (edgeId: string, label: string) => void;
  fitViewNonce?: number;
  isDarkMode?: boolean;
  rightDrawerOffsetPx?: number;
}

function getOutputPortCoords(node: WorkflowNodeData, handleId?: string): { x: number; y: number } {
  const handles = getNodeOutputHandles(node);
  if (handles.length <= 1) {
    return { x: node.position.x + NODE_WIDTH, y: node.position.y + SINGLE_OUTPUT_Y };
  }
  const idx = Math.max(
    0,
    handles.findIndex((h) => h.id === handleId)
  );
  return {
    x: node.position.x + NODE_WIDTH,
    y: node.position.y + MULTI_PORT_START_Y + idx * MULTI_PORT_ROW_H
  };
}

function getInputPortCoords(node: WorkflowNodeData): { x: number; y: number } {
  return { x: node.position.x, y: node.position.y + INPUT_PORT_Y };
}

function buildBezierPath(x1: number, y1: number, x2: number, y2: number): { path: string; midX: number; midY: number } {
  const dx = Math.max(Math.abs(x2 - x1) * 0.52, 64);
  const path = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
  return {
    path,
    midX: (x1 + x2) / 2,
    midY: (y1 + y2) / 2
  };
}

export const WorkflowCanvas: React.FC<WorkflowCanvasProps> = ({
  nodes,
  edges,
  selectedNodeIds,
  selectedEdgeId,
  highlightedNodeId,
  diagnosticsByNode,
  simTraceState,
  onSelectNodes,
  onInspectNode,
  onSelectEdge,
  onMoveNodes,
  onDropPaletteNode,
  onConnectEdge,
  onDeleteNode,
  onDeleteEdge,
  onUpdateEdgeLabel,
  fitViewNonce = 0,
  isDarkMode = false,
  rightDrawerOffsetPx = 0
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 80, y: 60 });
  const [zoom, setZoom] = useState<number>(1);
  const panRef = useRef(pan);
  const zoomRef = useRef(zoom);
  const [toolMode, setToolMode] = useState<'select' | 'pan'>('select');
  const [showMinimap, setShowMinimap] = useState<boolean>(true);
  const [dropPreview, setDropPreview] = useState<{ x: number; y: number } | null>(null);

  // Live ephemeral drag state so node movement runs at 60fps before committing to parent history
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

  const [marqueeRect, setMarqueeRect] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [wirePreview, setWirePreview] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [hoverTargetNodeId, setHoverTargetNodeId] = useState<string | null>(null);

  const screenToCanvas = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom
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
      maxX = Math.max(maxX, n.position.x + NODE_WIDTH);
      maxY = Math.max(maxY, n.position.y + 150);
    }
    const contentW = Math.max(300, maxX - minX + 120);
    const contentH = Math.max(220, maxY - minY + 120);
    const nextZoom = Math.min(1, Math.max(0.45, Math.min(rect.width / contentW, rect.height / contentH) * 0.88));
    setZoom(Number(nextZoom.toFixed(2)));
    setPan({
      x: Math.round((rect.width - (maxX - minX) * nextZoom) / 2 - minX * nextZoom),
      y: Math.round((rect.height - (maxY - minY) * nextZoom) / 2 - minY * nextZoom)
    });
  }, [nodes]);

  useEffect(() => {
    panRef.current = pan;
    zoomRef.current = zoom;
  }, [pan, zoom]);

  useEffect(() => {
    if (fitViewNonce > 0) {
      handleFitView();
    }
  }, [fitViewNonce, handleFitView]);

  // Attach non-passive native wheel listener so Ctrl+Wheel / pinch zoom never zooms the browser page or logs passive-listener warnings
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
          y: Math.round(cy - worldY * nextZoom)
        };
        zoomRef.current = nextZoom;
        panRef.current = nextPan;
        setZoom(nextZoom);
        setPan(nextPan);
      } else {
        setPan((prev) => {
          const next = {
            x: Math.round(prev.x - e.deltaX),
            y: Math.round(prev.y - e.deltaY)
          };
          panRef.current = next;
          return next;
        });
      }
    };

    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleNativeWheel);
    };
  }, []);

  const handleBackgroundPointerDown = (e: React.PointerEvent) => {
    if (e.button === 1 || toolMode === 'pan' || e.altKey) {
      dragSessionRef.current = {
        type: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
        anchorPositions: {}
      };
      return;
    }

    if (e.button !== 0) return;
    onSelectEdge(null);
    const canvasPt = screenToCanvas(e.clientX, e.clientY);
    dragSessionRef.current = {
      type: 'marquee',
      startClientX: canvasPt.x,
      startClientY: canvasPt.y,
      startPanX: pan.x,
      startPanY: pan.y,
      anchorPositions: {}
    };
    setMarqueeRect({ x1: canvasPt.x, y1: canvasPt.y, x2: canvasPt.x, y2: canvasPt.y });
    if (!e.shiftKey) {
      onSelectNodes([]);
      onInspectNode?.(null);
    }
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: WorkflowNodeData) => {
    e.stopPropagation();
    if (e.button !== 0) return;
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
      wasShiftClick: e.shiftKey
    };
  };

  const handleOutputPortPointerDown = (
    e: React.PointerEvent,
    node: WorkflowNodeData,
    handleId: string,
    handleLabel: string
  ) => {
    e.stopPropagation();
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
      sourceLabel: handleLabel
    };
    setWirePreview({ x1: startPt.x, y1: startPt.y, x2: startPt.x + 24, y2: startPt.y });
  };

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session) return;

      if (session.type === 'pan') {
        setPan({
          x: Math.round(session.startPanX + (e.clientX - session.startClientX)),
          y: Math.round(session.startPanY + (e.clientY - session.startClientY))
        });
        return;
      }

      if (session.type === 'nodes') {
        const dx = (e.clientX - session.startClientX) / zoom;
        const dy = (e.clientY - session.startClientY) / zoom;
        const nextOffsets: Record<string, { x: number; y: number }> = {};
        for (const [id, anchor] of Object.entries(session.anchorPositions)) {
          nextOffsets[id] = {
            x: anchor.x + dx,
            y: anchor.y + dy
          };
        }
        setDragOffsets(nextOffsets);
        return;
      }

      if (session.type === 'marquee') {
        const pt = screenToCanvas(e.clientX, e.clientY);
        setMarqueeRect({ x1: session.startClientX, y1: session.startClientY, x2: pt.x, y2: pt.y });
        return;
      }

      if (session.type === 'connect' && session.sourceNodeId) {
        const srcNode = nodes.find((n) => n.id === session.sourceNodeId);
        if (!srcNode) return;
        const startPt = getOutputPortCoords(srcNode, session.sourceHandle);
        const pt = screenToCanvas(e.clientX, e.clientY);
        setWirePreview({ x1: startPt.x, y1: startPt.y, x2: pt.x, y2: pt.y });

        // Detect hover target node for snap magnetic highlight
        const hovered = nodes.find(
          (n) =>
            n.id !== session.sourceNodeId &&
            n.category !== 'trigger' &&
            pt.x >= n.position.x - 24 &&
            pt.x <= n.position.x + NODE_WIDTH &&
            pt.y >= n.position.y - 16 &&
            pt.y <= n.position.y + 150
        );
        setHoverTargetNodeId(hovered ? hovered.id : null);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session) return;
      dragSessionRef.current = null;

      if (session.type === 'nodes') {
        const rawDx = e.clientX - session.startClientX;
        const rawDy = e.clientY - session.startClientY;
        const dist = Math.hypot(rawDx, rawDy);
        const dx = rawDx / zoom;
        const dy = rawDy / zoom;
        if (dist > 4) {
          const snapped: Record<string, { x: number; y: number }> = {};
          for (const [id, anchor] of Object.entries(session.anchorPositions)) {
            snapped[id] = {
              x: Math.round((anchor.x + dx) / 20) * 20,
              y: Math.round((anchor.y + dy) / 20) * 20
            };
          }
          onMoveNodes(snapped, 'Move node');
        } else if (!session.wasShiftClick && session.clickedNodeId && onInspectNode) {
          onInspectNode(session.clickedNodeId);
        }
        setDragOffsets({});
      } else if (session.type === 'marquee') {
        const pt = screenToCanvas(e.clientX, e.clientY);
        const minX = Math.min(session.startClientX, pt.x);
        const maxX = Math.max(session.startClientX, pt.x);
        const minY = Math.min(session.startClientY, pt.y);
        const maxY = Math.max(session.startClientY, pt.y);
        if (maxX - minX > 10 || maxY - minY > 10) {
          const inside = nodes
            .filter(
              (n) =>
                n.position.x + NODE_WIDTH >= minX &&
                n.position.x <= maxX &&
                n.position.y + 100 >= minY &&
                n.position.y <= maxY
            )
            .map((n) => n.id);
          if (inside.length > 0) onSelectNodes(inside);
        }
        setMarqueeRect(null);
      } else if (session.type === 'connect' && session.sourceNodeId) {
        const pt = screenToCanvas(e.clientX, e.clientY);
        const target = nodes.find(
          (n) =>
            n.id !== session.sourceNodeId &&
            n.category !== 'trigger' &&
            pt.x >= n.position.x - 24 &&
            pt.x <= n.position.x + NODE_WIDTH &&
            pt.y >= n.position.y - 16 &&
            pt.y <= n.position.y + 160
        );
        if (target) {
          onConnectEdge(
            session.sourceNodeId,
            session.sourceHandle || 'default',
            target.id,
            session.sourceLabel || undefined
          );
        }
        setWirePreview(null);
        setHoverTargetNodeId(null);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [zoom, nodes, screenToCanvas, onMoveNodes, onSelectNodes, onInspectNode, onConnectEdge]);

  const handleDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('application/tharo-node-type')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const pt = screenToCanvas(e.clientX, e.clientY);
    setDropPreview({
      x: Math.round((pt.x - NODE_WIDTH / 2) / 20) * 20,
      y: Math.round((pt.y - 40) / 20) * 20
    });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDropPreview(null);
    const paletteType = e.dataTransfer.getData('application/tharo-node-type');
    if (!paletteType || !PALETTE_NODES.some((p) => p.type === paletteType)) return;
    const pt = screenToCanvas(e.clientX, e.clientY);
    onDropPaletteNode(paletteType, {
      x: Math.round((pt.x - NODE_WIDTH / 2) / 20) * 20,
      y: Math.round((pt.y - 40) / 20) * 20
    });
  };

  // Resolve live positions merging active dragOffsets
  const renderedNodes = useMemo(
    () =>
      nodes.map((n) =>
        dragOffsets[n.id] ? { ...n, position: dragOffsets[n.id] } : n
      ),
    [nodes, dragOffsets]
  );

  // Dynamic minimap viewBox derived from actual node bounds so wide/deep flows never clip
  const minimapViewBox = useMemo(() => {
    if (renderedNodes.length === 0) return '-100 -80 1500 900';
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of renderedNodes) {
      minX = Math.min(minX, n.position.x);
      minY = Math.min(minY, n.position.y);
      maxX = Math.max(maxX, n.position.x + NODE_WIDTH);
      maxY = Math.max(maxY, n.position.y + 150);
    }
    const padX = 140;
    const padY = 120;
    const vx = Math.floor(minX - padX);
    const vy = Math.floor(minY - padY);
    const vw = Math.max(900, Math.ceil(maxX - minX + padX * 2));
    const vh = Math.max(540, Math.ceil(maxY - minY + padY * 2));
    return `${vx} ${vy} ${vw} ${vh}`;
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
        x: (p1.x + p2.x) / 2 * zoom + pan.x,
        y: (p1.y + p2.y) / 2 * zoom + pan.y
      };
    }
  }

  const gridSpacing = Math.max(8, 20 * zoom);

  return (
    <div
      ref={containerRef}
      onPointerDown={handleBackgroundPointerDown}
      onDragOver={handleDragOver}
      onDragLeave={() => setDropPreview(null)}
      onDrop={handleDrop}
      className={`relative flex-1 h-full overflow-hidden select-none ${
        toolMode === 'pan' ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
      }`}
    >
      {/* Crisp Vector Dot Grid (Zero CSS gradients) */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none">
        <defs>
          <pattern
            id="tharo-canvas-grid"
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
        <rect width="100%" height="100%" fill="url(#tharo-canvas-grid)" />
      </svg>

      {/* World Transform Layer */}
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`
        }}
      >
        {/* Wire Layer */}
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
              Boolean(simTraceState?.executedIds.includes(edge.source)) &&
              Boolean(simTraceState?.executedIds.includes(edge.target));

            const edgeDisplayLabel =
              edge.label ||
              (edge.sourceHandle && edge.sourceHandle !== 'default'
                ? getNodeOutputHandles(src).find((h) => h.id === edge.sourceHandle)?.label
                : undefined);

            return (
              <g key={edge.id} className="pointer-events-auto cursor-pointer">
                {/* Wide invisible hit target for easy click selection */}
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
                      ? '#0284c7'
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

        {/* Drop Target Preview Ghost (Apple HIG drag-and-drop cue) */}
        {dropPreview && (
          <div
            className="absolute pointer-events-none rounded-2xl border-2 border-dashed border-[#008069] bg-[#008069]/[0.06]"
            style={{
              left: dropPreview.x,
              top: dropPreview.y,
              width: NODE_WIDTH,
              height: 92
            }}
          />
        )}

        {/* Placed Workflow Nodes (Opaque Content Layer) */}
        {renderedNodes.map((node) => {
          const isSelected = selectedNodeIds.includes(node.id);
          const isSimHighlight = highlightedNodeId === node.id;
          const isSimFailed = simTraceState?.failedId === node.id;
          const isSimExecuted = Boolean(simTraceState?.executedIds.includes(node.id));
          const diag = diagnosticsByNode?.[node.id];
          const isConnectTarget = hoverTargetNodeId === node.id;
          const outputs = getNodeOutputHandles(node);
          const def = getPaletteDef(node.type);
          const categoryText = CATEGORY_SINGULAR[node.category] || CATEGORY_SINGULAR[def.category];

          return (
            <div
              key={node.id}
              onPointerDown={(e) => handleNodePointerDown(e, node)}
              className={`group absolute rounded-2xl ${styles.workflowNode} ${
                isSimFailed || diag?.level === 'error'
                  ? 'ring-2 ring-rose-500'
                  : isSimHighlight
                  ? styles.workflowNodeSimActive
                  : isSimExecuted
                  ? 'ring-1 ring-sky-500/80'
                  : diag?.level === 'warning'
                  ? 'ring-1 ring-amber-500/75'
                  : isSelected
                  ? styles.workflowNodeSelected
                  : ''
              } ${isConnectTarget ? 'ring-2 ring-sky-500' : ''}`}
              style={{
                left: node.position.x,
                top: node.position.y,
                width: NODE_WIDTH
              }}
            >
              {/* Inline Diagnostic Icon (no decorative pills) */}
              {(diag || isSimFailed) && (
                <div
                  data-tahoe-tooltip={isSimFailed ? 'Failed during test trace' : diag?.message}
                  className={`absolute -top-2 -left-2 w-5 h-5 rounded-full bg-white dark:bg-[#23232b] border flex items-center justify-center shadow-sm z-20 ${
                    isSimFailed || diag?.level === 'error'
                      ? 'border-rose-300 text-rose-600 dark:border-rose-500/50 dark:text-rose-400'
                      : 'border-amber-300 text-amber-600 dark:border-amber-500/50 dark:text-amber-400'
                  }`}
                >
                  {isSimFailed || diag?.level === 'error' ? (
                    <AlertCircle className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3 h-3" />
                  )}
                </div>
              )}
              {/* Input Port (absent on triggers) */}
              {node.category !== 'trigger' && (
                <div
                  data-tahoe-tooltip="Connect wire to input"
                  className="absolute -left-[6px] w-3 h-3 rounded-[4px] bg-white dark:bg-[#2c2c34] border-2 border-slate-400 dark:border-zinc-500"
                  style={{ top: INPUT_PORT_Y - 6 }}
                />
              )}

              {/* Stationary Hover / Touch-Accessible Delete Button */}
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

              {/* Fixed Top Header + Preview Summary */}
              <div className="h-[86px] px-3.5 pt-3 pb-2.5 flex flex-col justify-between overflow-hidden">
                <div className="flex items-center gap-2.5">
                  <NodeIconBadge type={node.type} size="md" />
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
                  {getNodeSummaryText(node)}
                </p>
              </div>

              {/* Single Output Port (expanded transparent >= 24x24px hit area) */}
              {outputs.length === 1 && (
                <button
                  type="button"
                  aria-label={`Connect ${node.label} output to next step`}
                  data-tahoe-tooltip="Drag to connect next step"
                  onPointerDown={(e) =>
                    handleOutputPortPointerDown(e, node, outputs[0].id, outputs[0].label)
                  }
                  className="absolute -right-[6px] w-3 h-3 rounded-[4px] bg-[#008069] dark:bg-emerald-500 border-2 border-white dark:border-[#1c1c22] cursor-crosshair shadow-sm after:content-[''] after:absolute after:-inset-2"
                  style={{ top: SINGLE_OUTPUT_Y - 6 }}
                />
              )}

              {/* Multi-Branch Output Ports (expanded transparent 24x24px hit area) */}
              {outputs.length > 1 && (
                <div className="border-t border-slate-100 dark:border-white/[0.08] pt-1.5 pb-2 px-3.5 space-y-0">
                  {outputs.map((handle) => (
                    <div
                      key={handle.id}
                      className="relative h-6 flex items-center justify-between text-[11.5px] font-medium text-slate-700 dark:text-zinc-300"
                    >
                      <span className="truncate pr-3">{handle.label}</span>
                      <button
                        type="button"
                        aria-label={`Connect ${handle.label} branch`}
                        data-tahoe-tooltip={`Connect "${handle.label}" branch`}
                        onPointerDown={(e) =>
                          handleOutputPortPointerDown(e, node, handle.id, handle.label)
                        }
                        className="absolute -right-[20px] w-3 h-3 rounded-[4px] bg-[#008069] dark:bg-emerald-500 border-2 border-white dark:border-[#1c1c22] cursor-crosshair shadow-sm after:content-[''] after:absolute after:-inset-1.5"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {/* Marquee Selection Box */}
        {marqueeRect && (
          <div
            className="absolute pointer-events-none border border-[#008069] bg-[#008069]/10 rounded-md"
            style={{
              left: Math.min(marqueeRect.x1, marqueeRect.x2),
              top: Math.min(marqueeRect.y1, marqueeRect.y2),
              width: Math.abs(marqueeRect.x2 - marqueeRect.x1),
              height: Math.abs(marqueeRect.y2 - marqueeRect.y1)
            }}
          />
        )}
      </div>

      {/* Selected Edge Floating Liquid Glass Action Chip */}
      {selectedEdgeObj && selectedEdgeMidpoint && (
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

      {/* Floating Optical Liquid Glass HUD (Tool Mode, Zoom, Minimap) */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        style={
          {
            '--hud-right': `${rightDrawerOffsetPx > 0 ? rightDrawerOffsetPx + 20 : 96}px`
          } as React.CSSProperties
        }
        className="absolute bottom-24 md:bottom-4 left-4 md:left-auto md:right-[var(--hud-right)] transition-[right] duration-200 z-20 flex flex-col items-start md:items-end gap-2.5"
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
                    x1={s.position.x + NODE_WIDTH}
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
                  width={NODE_WIDTH}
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
            layoutId="automation-canvas-tool-mode"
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
                label: <MousePointer className="w-3.5 h-3.5" />
              },
              {
                value: 'pan',
                ariaLabel: 'Hand pan mode',
                title: 'Hand Pan mode',
                activeTextClassName: 'text-slate-900 dark:text-white',
                label: <Hand className="w-3.5 h-3.5" />
              }
            ]}
          />

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))}
            aria-label="Zoom out"
            data-tahoe-tooltip="Zoom out"
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-700 dark:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="Reset zoom to 100%"
            data-tahoe-tooltip="Reset zoom to 100%"
            className="px-1.5 text-[11.5px] font-semibold tabular-nums text-slate-700 dark:text-zinc-200 cursor-pointer"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.65, Number((z + 0.1).toFixed(2))))}
            aria-label="Zoom in"
            data-tahoe-tooltip="Zoom in"
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-700 dark:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFitView}
            aria-label="Fit workflow to viewport"
            data-tahoe-tooltip="Fit workflow to viewport"
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-700 dark:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowMinimap((m) => !m)}
            aria-label="Toggle minimap"
            aria-pressed={showMinimap}
            data-tahoe-tooltip={showMinimap ? 'Hide minimap' : 'Show minimap'}
            className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition ${
              showMinimap
                ? 'bg-slate-900/10 dark:bg-white/15 text-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Empty Canvas Guide (when blank workflow has 0 nodes) */}
      {nodes.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-6">
          <div className={`max-w-sm rounded-3xl p-6 text-center ${styles.glassPanel}`}>
            <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white mb-1.5">
              Start building your workflow
            </h3>
            <p className="text-[12.5px] leading-relaxed text-slate-600 dark:text-zinc-400">
              Drag any Trigger or Action from the left library onto the canvas, or click an item to place it automatically.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
