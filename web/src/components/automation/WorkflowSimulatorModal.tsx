'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import { apiClient } from '@/lib/api';
import { WorkflowNodeData, WorkflowEdgeData, getErrorMessage } from './AutomationTypes';
import { X, Play, RotateCcw } from 'lucide-react';
import styles from './AutomationStudio.module.css';

interface ChatPreviewItem {
  direction: 'inbound' | 'outbound' | 'system';
  sender: string;
  text: string;
  buttons?: string[];
  nodeId: string;
}

interface WorkflowSimulatorModalProps {
  workflowId: string;
  workflowName: string;
  nodes: WorkflowNodeData[];
  edges: WorkflowEdgeData[];
  onHighlightNode: (nodeId: string | null) => void;
  onClose: () => void;
}

const SIM_SPRING = { type: 'spring' as const, stiffness: 440, damping: 38, mass: 0.85 };

export const WorkflowSimulatorModal: React.FC<WorkflowSimulatorModalProps> = ({
  workflowId,
  workflowName,
  nodes,
  edges,
  onHighlightNode,
  onClose
}) => {
  const [sampleName, setSampleName] = useState('Ananya Sharma');
  const [sampleText, setSampleText] = useState('Hi, what is the consultation price?');
  const [conditionResult, setConditionResult] = useState(true);
  const [workingHoursOpen, setWorkingHoursOpen] = useState(true);
  const [buttonIndex, setButtonIndex] = useState(0);
  const [chatPreview, setChatPreview] = useState<ChatPreviewItem[]>([]);
  const [isRunning, setIsRunning] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const onHighlightRef = useRef(onHighlightNode);
  const latestSimPayloadRef = useRef({
    nodes,
    edges,
    sampleName,
    sampleText,
    conditionResult,
    workingHoursOpen,
    buttonIndex
  });

  useEffect(() => {
    onHighlightRef.current = onHighlightNode;
    latestSimPayloadRef.current = {
      nodes,
      edges,
      sampleName,
      sampleText,
      conditionResult,
      workingHoursOpen,
      buttonIndex
    };
  });

  const executeSimulation = useCallback(
    async (overrideBtnIndex?: number) => {
      try {
        const res = await apiClient(`/api/workflows/${workflowId}/simulate`, {
          method: 'POST',
          body: JSON.stringify({
            nodes,
            edges,
            sampleName,
            sampleText,
            conditionResult,
            workingHoursOpen,
            buttonIndex: overrideBtnIndex ?? buttonIndex
          })
        });
        const preview: ChatPreviewItem[] = Array.isArray(res.chatPreview) ? res.chatPreview : [];
        setChatPreview(preview);
        const lastRealNode = [...preview].reverse().find((p) => p.nodeId && p.nodeId !== 'inbound-seed');
        onHighlightRef.current(lastRealNode ? lastRealNode.nodeId : null);
      } catch (err: unknown) {
        setErrorMsg(getErrorMessage(err, 'Simulation failed'));
      } finally {
        setIsRunning(false);
      }
    },
    [workflowId, nodes, edges, sampleName, sampleText, conditionResult, workingHoursOpen, buttonIndex]
  );

  const runSimulation = (overrideBtnIndex?: number) => {
    setIsRunning(true);
    setErrorMsg(null);
    void executeSimulation(overrideBtnIndex);
  };

  useEffect(() => {
    let active = true;
    const snap = latestSimPayloadRef.current;
    apiClient(`/api/workflows/${workflowId}/simulate`, {
      method: 'POST',
      body: JSON.stringify(snap)
    })
      .then((res) => {
        if (!active) return;
        const preview: ChatPreviewItem[] = Array.isArray(res.chatPreview) ? res.chatPreview : [];
        setChatPreview(preview);
        const lastRealNode = [...preview].reverse().find((p) => p.nodeId && p.nodeId !== 'inbound-seed');
        onHighlightRef.current(lastRealNode ? lastRealNode.nodeId : null);
      })
      .catch((err: unknown) => {
        if (active) setErrorMsg(getErrorMessage(err, 'Simulation failed'));
      })
      .finally(() => {
        if (active) setIsRunning(false);
      });

    return () => {
      active = false;
      onHighlightRef.current(null);
    };
  }, [workflowId]);

  const inputCls =
    'w-full px-3 py-1.5 text-[12px] rounded-xl bg-white/90 dark:bg-[#141418]/90 border border-slate-200/90 dark:border-white/[0.12] text-slate-900 dark:text-white outline-none';

  return (
    <motion.aside
      initial={{ x: 400, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 400, opacity: 0 }}
      transition={SIM_SPRING}
      onPointerDown={(e) => e.stopPropagation()}
      className={`fixed md:absolute top-16 md:top-3 right-3 bottom-3 w-[400px] max-w-[calc(100vw-1.5rem)] z-40 rounded-3xl flex flex-col overflow-hidden ${styles.glassPanel}`}
    >
      {/* Header */}
      <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
            Test Simulator
          </h3>
          <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 truncate">
            {workflowName} · {nodes.length} steps
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => runSimulation()}
            className="flex items-center gap-1 h-7 px-3 rounded-full bg-[#008069] hover:bg-[#006a56] text-white text-[11.5px] font-semibold cursor-pointer transition disabled:opacity-50"
          >
            <Play className="w-3 h-3" />
            <span>{isRunning ? 'Running...' : 'Run Trace'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onHighlightNode(null);
              onClose();
            }}
            title="Close simulator"
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Simulation Test Parameters */}
      <div className="px-4 pb-3 space-y-2.5 border-b border-slate-200/60 dark:border-white/[0.08]">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
              Test Contact
            </label>
            <input
              type="text"
              value={sampleName}
              onChange={(e) => setSampleName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
              Condition Outcome
            </label>
            <div className={`grid grid-cols-2 p-0.5 rounded-xl ${styles.segmentedTrack}`}>
              <button
                type="button"
                onClick={() => setConditionResult(true)}
                className={`py-1 text-[11px] font-medium rounded-[9px] cursor-pointer ${
                  conditionResult
                    ? `${styles.segmentedActivePill} text-slate-900 dark:text-white`
                    : 'text-slate-500 dark:text-zinc-400'
                }`}
              >
                True
              </button>
              <button
                type="button"
                onClick={() => setConditionResult(false)}
                className={`py-1 text-[11px] font-medium rounded-[9px] cursor-pointer ${
                  !conditionResult
                    ? `${styles.segmentedActivePill} text-slate-900 dark:text-white`
                    : 'text-slate-500 dark:text-zinc-400'
                }`}
              >
                False
              </button>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
            Simulated Inbound Message
          </label>
          <input
            type="text"
            value={sampleText}
            onChange={(e) => setSampleText(e.target.value)}
            className={inputCls}
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className={`flex-1 grid grid-cols-2 p-0.5 rounded-xl ${styles.segmentedTrack}`}>
            <button
              type="button"
              onClick={() => setWorkingHoursOpen(true)}
              className={`py-1 text-[11px] font-medium rounded-[9px] cursor-pointer ${
                workingHoursOpen
                  ? `${styles.segmentedActivePill} text-slate-900 dark:text-white`
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              Business Hours
            </button>
            <button
              type="button"
              onClick={() => setWorkingHoursOpen(false)}
              className={`py-1 text-[11px] font-medium rounded-[9px] cursor-pointer ${
                !workingHoursOpen
                  ? `${styles.segmentedActivePill} text-slate-900 dark:text-white`
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              After Hours
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setButtonIndex(0);
              runSimulation(0);
            }}
            title="Reset branch trace"
            className="p-1.5 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Preview Timeline */}
      <div className={`flex-1 overflow-y-auto px-4 py-4 space-y-2.5 ${styles.customScroll}`}>
        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[12px]">
            {errorMsg}
          </div>
        )}

        {chatPreview.map((item, idx) => {
          if (item.direction === 'system') {
            return (
              <div
                key={`${item.nodeId}-${idx}`}
                onMouseEnter={() => onHighlightNode(item.nodeId)}
                className="px-3 py-1.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] text-[11px] text-slate-600 dark:text-zinc-300 text-center cursor-pointer"
              >
                {item.text}
              </div>
            );
          }

          const isInbound = item.direction === 'inbound';
          return (
            <div
              key={`${item.nodeId}-${idx}`}
              onMouseEnter={() =>
                item.nodeId !== 'inbound-seed' ? onHighlightNode(item.nodeId) : undefined
              }
              className={`flex flex-col ${isInbound ? 'items-start' : 'items-end'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-snug shadow-sm ${
                  isInbound
                    ? 'bg-white dark:bg-[#23232b] text-slate-900 dark:text-zinc-100 border border-slate-200/80 dark:border-white/[0.08]'
                    : 'bg-[#008069] text-white'
                }`}
              >
                <div className="text-[10.5px] opacity-75 font-medium mb-0.5">{item.sender}</div>
                <p className="whitespace-pre-wrap">{item.text}</p>
              </div>

              {item.buttons && item.buttons.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5 justify-end max-w-[85%]">
                  {item.buttons.map((btnTitle, bIdx) => (
                    <button
                      key={`${btnTitle}-${bIdx}`}
                      type="button"
                      onClick={() => {
                        setButtonIndex(bIdx);
                        runSimulation(bIdx);
                      }}
                      className={`px-2.5 py-1 rounded-xl text-[11.5px] font-medium border transition cursor-pointer ${
                        buttonIndex === bIdx
                          ? 'bg-[#008069]/15 border-[#008069] text-[#008069] dark:text-emerald-400'
                          : 'bg-white/80 dark:bg-[#1c1c22] border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-200'
                      }`}
                    >
                      {btnTitle}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </motion.aside>
  );
};
