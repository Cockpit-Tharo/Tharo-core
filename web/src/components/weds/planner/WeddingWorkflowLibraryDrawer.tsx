'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Copy,
  Layers,
  Plus,
  Power,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { WeddingAutomateView } from './WeddingAutomateView';
import { WeddingMetaPipeRow } from './WeddingCompactListRow';
import styles from './WeddingAutomateCanvas.module.css';
import type {
  WeddingStarterFlowOption,
  WeddingWorkflowCategory,
  WeddingWorkflowRecord,
} from './weddingWorkflowTypes';

interface WeddingWorkflowLibraryDrawerProps {
  workflows: WeddingWorkflowRecord[];
  starterFlows: WeddingStarterFlowOption[];
  activeWorkflowId: string | null;
  initialTab?: 'saved' | 'starters' | 'quick_rules';
  isReadOnly?: boolean;
  onSelectWorkflow: (wf: WeddingWorkflowRecord) => void;
  onCreateBlank: () => void;
  onCloneStarter: (starterKey: string) => void;
  onDuplicateWorkflow: (wf: WeddingWorkflowRecord) => void;
  onToggleWorkflowStatus: (wf: WeddingWorkflowRecord) => void;
  onDeleteWorkflow: (wfId: string) => Promise<void> | void;
  onNavigateWeddingSubTab: (subTab: string) => void;
  onClose: () => void;
}

const DRAWER_SPRING = { type: 'spring' as const, stiffness: 440, damping: 38, mass: 0.85 };

const STARTER_CATEGORY_LABELS: Record<'all' | WeddingWorkflowCategory, string> = {
  all: 'All',
  rsvp: 'RSVP',
  ceremonies: 'Ceremonies',
  logistics: 'Logistics',
  vendors_hosts: 'Hosts & Vendors',
  post_wedding: 'Post-Wedding',
  custom: 'Custom',
};

export const WeddingWorkflowLibraryDrawer: React.FC<WeddingWorkflowLibraryDrawerProps> = ({
  workflows,
  starterFlows,
  activeWorkflowId,
  initialTab = 'saved',
  isReadOnly = false,
  onSelectWorkflow,
  onCreateBlank,
  onCloneStarter,
  onDuplicateWorkflow,
  onToggleWorkflowStatus,
  onDeleteWorkflow,
  onNavigateWeddingSubTab,
  onClose,
}) => {
  const [viewTab, setViewTab] = useState<'saved' | 'starters' | 'quick_rules'>(initialTab);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [starterCategory, setStarterCategory] = useState<'all' | WeddingWorkflowCategory>('all');
  const [deleteConfirm, setDeleteConfirm] = useState<{
    id: string;
    name: string;
    anchorEl: HTMLElement | null;
  } | null>(null);

  const filteredSaved = workflows.filter((wf) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      wf.name.toLowerCase().includes(q) ||
      (wf.description || '').toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (statusFilter === 'active') return wf.status === 'active';
    if (statusFilter === 'paused') return wf.status !== 'active';
    return true;
  });

  const filteredStarters = starterFlows.filter(
    (s) => starterCategory === 'all' || s.category === starterCategory
  );

  return (
    <motion.aside
      initial={{ x: -380, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: -380, opacity: 0 }}
      transition={DRAWER_SPRING}
      onPointerDown={(e) => e.stopPropagation()}
      className={`fixed md:absolute top-16 md:top-3 left-3 bottom-20 md:bottom-3 z-40 rounded-3xl flex flex-col overflow-hidden bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 shadow-xl transition-[width] duration-200 ${
        viewTab === 'quick_rules'
          ? 'w-[min(980px,calc(100vw-1.5rem))]'
          : 'w-[392px] max-w-[calc(100vw-1.5rem)]'
      }`}
    >
      {/* Header */}
      <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
            Workflow Library
          </h3>
          <WeddingMetaPipeRow
            as="p"
            className="text-[11.5px] text-slate-500 dark:text-zinc-400 tabular-nums"
            segments={[
              `${workflows.length} saved`,
              `${starterFlows.length} Wedding Starters`,
              'Quick Rules',
            ]}
          />
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {!isReadOnly && (
            <button
              type="button"
              onClick={() => {
                onCreateBlank();
                onClose();
              }}
              className="min-h-[44px] md:min-h-[32px] h-11 md:h-8 px-3 rounded-xl bg-[#008069] hover:bg-[#006a56] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Blank</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close library"
            className="min-h-[44px] min-w-[44px] md:min-h-[32px] md:min-w-[32px] md:w-8 md:h-8 rounded-xl flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 3-Tab Segmented Switcher */}
      <div className="px-4 pb-3 shrink-0">
        <SalonSegmentedControl
          layoutId="wedding-automate-library-tab"
          ariaLabel="Wedding workflow library tabs"
          compact={false}
          equalWidth
          className="w-full"
          value={viewTab}
          onChange={setViewTab}
          options={[
            { value: 'saved', label: 'My Workflows' },
            { value: 'starters', label: 'Starter Flows' },
            { value: 'quick_rules', label: 'Quick Rules' },
          ]}
        />
      </div>

      {viewTab === 'saved' && (
        <>
          <div className="px-4 pb-3 space-y-2 shrink-0">
            <div className="salon-tahoe-search-well h-11 md:h-9 px-3 rounded-xl flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search saved workflows"
                aria-label="Search saved workflows"
                className="flex-1 min-w-0 bg-transparent text-base md:text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="w-5 h-5 rounded-full bg-slate-300/75 dark:bg-white/15 flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <SalonSegmentedControl
              layoutId="wedding-library-status-filter"
              ariaLabel="Filter workflows by status"
              compact
              equalWidth={false}
              className="w-fit"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'all', label: 'All' },
                { value: 'active', label: 'Active' },
                { value: 'paused', label: 'Paused / Draft' },
              ]}
            />
          </div>

          <div className={`flex-1 min-h-0 overflow-y-auto px-4 pb-5 space-y-2.5 ${styles.customScroll}`}>
            {filteredSaved.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  No saved visual workflows yet.
                </p>
                <button
                  type="button"
                  onClick={() => setViewTab('starters')}
                  className="min-h-[44px] md:min-h-[34px] px-3.5 rounded-xl bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Browse Wedding Starters</span>
                </button>
              </div>
            ) : (
              filteredSaved.map((wf) => {
                const isActive = wf._id === activeWorkflowId;
                const runs = wf.stats?.runsCount || 0;
                return (
                  <div
                    key={wf._id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      onSelectWorkflow(wf);
                      onClose();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectWorkflow(wf);
                        onClose();
                      }
                    }}
                    className={`rounded-2xl p-3.5 cursor-pointer transition border ${
                      isActive
                        ? 'bg-teal-50/75 dark:bg-[#1c1c22] border-teal-600 dark:border-[#80ef80] ring-1 ring-teal-600/30'
                        : 'bg-slate-50/85 dark:bg-[#17181b] border-slate-200/80 dark:border-white/10 hover:border-teal-500/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-slate-900 dark:text-white leading-snug break-words">
                          {wf.name}
                        </div>
                        <WeddingMetaPipeRow
                          className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums"
                          segments={[
                            <span
                              key="status"
                              className={
                                wf.status === 'active'
                                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                  : 'text-slate-500 dark:text-zinc-400 font-medium'
                              }
                            >
                              {wf.status === 'active'
                                ? 'Active'
                                : wf.status === 'paused'
                                ? 'Paused'
                                : 'Draft'}
                            </span>,
                            `${wf.nodes?.length || 0} steps`,
                            `${runs} ${runs === 1 ? 'run' : 'runs'}`,
                          ]}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleWorkflowStatus(wf);
                        }}
                        aria-label={wf.status === 'active' ? 'Pause workflow' : 'Activate workflow'}
                        className={`min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center cursor-pointer transition shrink-0 ${
                          wf.status === 'active'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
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
                      className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => onDuplicateWorkflow(wf)}
                        className="min-h-[36px] px-2.5 rounded-lg text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Duplicate</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) =>
                          setDeleteConfirm({
                            id: wf._id,
                            name: wf.name,
                            anchorEl: e.currentTarget,
                          })
                        }
                        aria-label={`Delete ${wf.name}`}
                        className="min-h-[36px] px-2.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {viewTab === 'starters' && (
        <>
          <div className="px-4 pb-3 overflow-x-auto scrollbar-none shrink-0">
            <div className="flex items-center gap-1.5">
              {(['all', 'rsvp', 'ceremonies', 'logistics', 'vendors_hosts', 'post_wedding'] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setStarterCategory(cat)}
                    className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer transition ${
                      starterCategory === cat
                        ? 'bg-[#008069] text-white'
                        : 'bg-slate-100 dark:bg-[#17181b] text-slate-600 dark:text-zinc-300 border border-slate-200/80 dark:border-white/10'
                    }`}
                  >
                    {STARTER_CATEGORY_LABELS[cat]}
                  </button>
                )
              )}
            </div>
          </div>

          <div className={`flex-1 min-h-0 overflow-y-auto px-4 pb-5 space-y-2.5 ${styles.customScroll}`}>
            {filteredStarters.map((tpl) => (
              <div
                key={tpl.starterKey}
                className="rounded-2xl p-3.5 bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white">
                      {tpl.name}
                    </h4>
                    <WeddingMetaPipeRow
                      as="p"
                      className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums"
                      segments={[
                        `${tpl.nodes.length} nodes`,
                        `${tpl.edges.length} connections`,
                      ]}
                    />
                  </div>
                  <Layers className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0" />
                </div>
                <p className="text-[11.5px] leading-relaxed text-slate-600 dark:text-zinc-400">
                  {tpl.description}
                </p>
                <div className="flex flex-wrap gap-1">
                  {tpl.nodes.map((n) => (
                    <span
                      key={n.id}
                      className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1c1c22] border border-slate-200/75 dark:border-white/10 text-[10.5px] text-slate-700 dark:text-zinc-300"
                    >
                      {n.label}
                    </span>
                  ))}
                </div>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      onCloneStarter(tpl.starterKey);
                      onClose();
                    }}
                    className="w-full min-h-[44px] md:min-h-[34px] rounded-xl bg-[#008069] hover:bg-[#006a56] text-white text-xs font-semibold cursor-pointer transition"
                  >
                    Clone to Canvas
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {viewTab === 'quick_rules' && (
        <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-4">
          <WeddingAutomateView isReadOnly={isReadOnly} onNavigateWeddingSubTab={onNavigateWeddingSubTab} />
        </div>
      )}

      <TahoeConfirmPopover
        open={Boolean(deleteConfirm)}
        anchorEl={deleteConfirm?.anchorEl}
        title={deleteConfirm ? `Delete "${deleteConfirm.name}"?` : ''}
        description="Removes this visual workflow and stops scheduled execution. Historical run logs stay intact."
        confirmLabel="Delete Workflow"
        tone="danger"
        onConfirm={async () => {
          if (!deleteConfirm) return;
          const id = deleteConfirm.id;
          setDeleteConfirm(null);
          await onDeleteWorkflow(id);
        }}
        onCancel={() => setDeleteConfirm(null)}
      />
    </motion.aside>
  );
};
