'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  WorkflowDocument,
  StarterWorkflowTemplate,
  StarterTemplateCategory,
  filterStarterTemplatesForVertical
} from './AutomationTypes';
import {
  X,
  Search,
  Plus,
  Copy,
  Trash2,
  Power,
  Download,
  Upload,
  Layers,
  Check
} from 'lucide-react';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import styles from './AutomationStudio.module.css';

interface WorkflowsLibraryDrawerProps {
  workflows: WorkflowDocument[];
  activeWorkflowId: string | null;
  initialViewTab?: 'saved' | 'templates' | 'import';
  initialTemplateId?: string | null;
  activeVertical?: string | null;
  maxWorkflows?: number;
  onSelectWorkflow: (wf: WorkflowDocument) => void;
  onCreateBlank: () => void;
  onCreateFromTemplate: (tpl: StarterWorkflowTemplate) => void;
  onDuplicateWorkflow: (wfId: string) => void;
  onToggleEnabled: (wf: WorkflowDocument) => void;
  onDeleteWorkflow: (wfId: string) => void;
  onImportWorkflowJson: (jsonText: string) => void;
  onClose: () => void;
}

const DRAWER_SPRING = { type: 'spring' as const, stiffness: 440, damping: 38, mass: 0.85 };

export const WorkflowsLibraryDrawer: React.FC<WorkflowsLibraryDrawerProps> = ({
  workflows,
  activeWorkflowId,
  initialViewTab = 'saved',
  initialTemplateId = null,
  activeVertical,
  maxWorkflows,
  onSelectWorkflow,
  onCreateBlank,
  onCreateFromTemplate,
  onDuplicateWorkflow,
  onToggleEnabled,
  onDeleteWorkflow,
  onImportWorkflowJson,
  onClose
}) => {
  const [search, setSearch] = useState('');
  const [viewTab, setViewTab] = useState<'saved' | 'templates' | 'import'>(initialViewTab);
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'paused'>('all');
  const [templateCategory, setTemplateCategory] = useState<StarterTemplateCategory>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [importText, setImportText] = useState('');

  const filtered = workflows.filter((wf) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      wf.name.toLowerCase().includes(q) ||
      (wf.description || '').toLowerCase().includes(q) ||
      (wf.triggerType || '').toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (filterMode === 'active') return wf.enabled;
    if (filterMode === 'paused') return !wf.enabled;
    return true;
  });

  const handleCopyJson = async (wf: WorkflowDocument) => {
    const payload = JSON.stringify(
      {
        name: `${wf.name} (Copy)`,
        description: wf.description,
        triggerType: wf.triggerType,
        nodes: wf.nodes,
        edges: wf.edges
      },
      null,
      2
    );
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedId(wf._id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Fallback handled cleanly
    }
  };

  return (
    <motion.aside
      initial={{ x: -380, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: -380, opacity: 0 }}
      transition={DRAWER_SPRING}
      onPointerDown={(e) => e.stopPropagation()}
      className={`fixed md:absolute top-16 md:top-3 left-3 bottom-3 w-[380px] max-w-[calc(100vw-1.5rem)] z-40 rounded-3xl flex flex-col overflow-hidden salon-tahoe-drawer-glass`}
    >
      {/* Header */}
      <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
            Workflow Library
          </h3>
          <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
            {maxWorkflows && maxWorkflows > 0 && maxWorkflows < 9000
              ? `${workflows.length} of ${maxWorkflows} automations used`
              : `${workflows.length} saved ${workflows.length === 1 ? 'automation' : 'automations'}`}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onCreateBlank();
              onClose();
            }}
            className="flex items-center gap-1 h-8 px-2.5 rounded-xl bg-[#008069] hover:bg-[#006a56] text-white text-[11.5px] font-semibold cursor-pointer transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Blank</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            data-tahoe-tooltip="Close library"
            aria-label="Close library"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="px-4 pb-3">
        <SalonSegmentedControl
          layoutId="automation-library-mode"
          ariaLabel="Workflow library sections"
          compact={false}
          value={viewTab}
          onChange={setViewTab}
          options={[
            { value: 'saved', label: 'Saved Flows' },
            { value: 'templates', label: 'Starters' },
            { value: 'import', label: 'Import JSON' }
          ]}
        />
      </div>

      {viewTab === 'saved' && (
        <>
          <div className="px-4 pb-3 space-y-2">
            <div className="salon-tahoe-search-well h-8 px-2.5 rounded-xl flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search saved workflows"
                aria-label="Search saved workflows"
                className="flex-1 min-w-0 bg-transparent text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear workflow search"
                  className="w-4 h-4 rounded-full bg-slate-300/75 dark:bg-white/15 flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-400/60 dark:hover:bg-white/25 cursor-pointer shrink-0"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
            </div>

            <SalonSegmentedControl
              layoutId="automation-library-status"
              ariaLabel="Filter saved workflows by status"
              compact={false}
              equalWidth={false}
              className="w-fit"
              buttonClassName="px-3"
              value={filterMode}
              onChange={setFilterMode}
              options={[
                { value: 'all', label: 'All' },
                { value: 'active', label: 'Active' },
                { value: 'paused', label: 'Paused' }
              ]}
            />
          </div>

          <div className={`flex-1 overflow-y-auto px-4 pb-4 space-y-2.5 ${styles.customScroll}`}>
            {filtered.length === 0 ? (
              <div className="py-12 text-center text-[12.5px] text-slate-500 dark:text-zinc-400">
                No workflows match your filter
              </div>
            ) : (
              filtered.map((wf) => {
                const isActiveTab = wf._id === activeWorkflowId;
                const isConfirming = confirmDeleteId === wf._id;
                const runs = wf.executionStats?.totalRuns ?? 0;

                return (
                  <div
                    key={wf._id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectWorkflow(wf)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectWorkflow(wf);
                      }
                    }}
                    className={`rounded-2xl p-3.5 cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/50 ${
                      isActiveTab
                        ? 'bg-white dark:bg-[#23232b] ring-2 ring-[#008069] dark:ring-emerald-500 shadow-sm'
                        : 'bg-white/85 dark:bg-[#1c1c22]/90 border border-slate-200/70 dark:border-white/[0.08] hover:bg-white dark:hover:bg-[#222229]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-slate-900 dark:text-white leading-snug whitespace-normal break-words">
                          {wf.name}
                        </div>
                        <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                          <span
                            className={
                              wf.enabled
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-zinc-400'
                            }
                          >
                            {wf.enabled ? 'Active' : 'Paused'}
                          </span>
                          {' · '}
                          {wf.nodes?.length || 0} steps
                          {' · '}
                          {runs} {runs === 1 ? 'run' : 'runs'}
                        </div>
                      </div>

                      <button
                        type="button"
                        data-tahoe-tooltip={wf.enabled ? 'Pause workflow' : 'Activate workflow'}
                        aria-label={wf.enabled ? 'Pause workflow' : 'Activate workflow'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleEnabled(wf);
                        }}
                        className={`w-7 h-7 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 ${
                          wf.enabled
                            ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400'
                            : 'bg-black/5 dark:bg-white/10 text-slate-500 dark:text-zinc-400'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {wf.description && (
                      <p className="mt-1.5 text-[11.5px] text-slate-600 dark:text-zinc-400 line-clamp-2">
                        {wf.description}
                      </p>
                    )}

                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="mt-2.5 pt-2 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onDuplicateWorkflow(wf._id)}
                          title="Duplicate workflow"
                          className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Duplicate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyJson(wf)}
                          title="Copy workflow JSON for import"
                          className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        >
                          {copiedId === wf._id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-600">Copied</span>
                            </>
                          ) : (
                            <>
                              <Download className="w-3 h-3" />
                              <span>Export</span>
                            </>
                          )}
                        </button>
                      </div>

                      {isConfirming ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteWorkflow(wf._id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-rose-600 text-white cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(wf._id)}
                          title="Delete workflow"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {viewTab === 'templates' && (
        <>
          <div className="px-4 pb-3">
            <SalonSegmentedControl
              layoutId="automation-library-template-cat"
              ariaLabel="Starter gallery category"
              compact={false}
              value={templateCategory}
              onChange={setTemplateCategory}
              options={[
                { value: 'All', label: 'All' },
                { value: 'Acquisition', label: 'Leads' },
                { value: 'Appointments', label: 'Visits' },
                { value: 'Payments', label: 'Pay' },
                { value: 'CRM & Support', label: 'CRM' }
              ]}
            />
          </div>

          <div className={`flex-1 overflow-y-auto px-4 pb-5 space-y-2.5 ${styles.customScroll}`}>
            {filterStarterTemplatesForVertical(activeVertical).filter(
              (tpl) => templateCategory === 'All' || tpl.category === templateCategory
            ).map((tpl) => (
            <div
              key={tpl.id}
              className={`rounded-2xl p-3.5 bg-white/90 dark:bg-[#1c1c22]/90 border space-y-2 ${
                initialTemplateId === tpl.id
                  ? 'border-[#008069] dark:border-[#00a884]'
                  : 'border-slate-200/70 dark:border-white/[0.08]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white">
                    {tpl.name}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {tpl.nodes.length} steps · {tpl.edges.length} connections
                  </p>
                </div>
                <Layers className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0" />
              </div>
              <p className="text-[11.5px] leading-relaxed text-slate-600 dark:text-zinc-400">
                {tpl.description}
              </p>
              <button
                type="button"
                onClick={() => {
                  onCreateFromTemplate(tpl);
                  onClose();
                }}
                className="w-full py-1.5 rounded-xl bg-[#008069] hover:bg-[#006a56] text-white text-[12px] font-semibold cursor-pointer transition"
              >
                Use Starter Flow
              </button>
            </div>
          ))}
          </div>
        </>
      )}

      {viewTab === 'import' && (
        <div className="flex-1 flex flex-col px-4 pb-5 gap-3">
          <p className="text-[12px] leading-relaxed text-slate-600 dark:text-zinc-400">
            Paste workflow JSON exported from another workflow tab or workspace to clone all nodes and connections into a new saved workflow.
          </p>
          <textarea
            rows={10}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder='{"name": "Custom Flow", "nodes": [...], "edges": [...]}'
            className="flex-1 w-full p-3 text-[12px] rounded-2xl bg-white/90 dark:bg-[#141418]/90 border border-slate-200/80 dark:border-white/[0.1] text-slate-900 dark:text-white outline-none resize-none"
          />
          <button
            type="button"
            disabled={!importText.trim()}
            onClick={() => {
              onImportWorkflowJson(importText);
              setImportText('');
            }}
            className="flex items-center justify-center gap-1.5 w-full py-2 rounded-xl bg-[#008069] hover:bg-[#006a56] text-white text-[12.5px] font-semibold disabled:opacity-50 cursor-pointer transition"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import & Open Workflow</span>
          </button>
        </div>
      )}
    </motion.aside>
  );
};
