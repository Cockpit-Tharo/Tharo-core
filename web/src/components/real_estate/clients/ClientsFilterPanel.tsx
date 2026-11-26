'use client';

import React, { useState } from 'react';
import { PanelLeftClose, X } from 'lucide-react';
import type { DeveloperStaffMember } from '@/types/realEstate';
import {
  BrokerFilterDisclosureSection,
  type BrokerFilterWorkspaceMode,
} from '../broker/BrokerFilterPrimitives';
import { CLIENT_STAGES } from './clientHelpers';

const ACTIVE_ROW_CLS =
  'bg-white/90 dark:bg-white/[0.11] text-emerald-700 dark:text-emerald-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]';
const INACTIVE_ROW_CLS =
  'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]';

export interface ClientsFilterPanelProps {
  mode: BrokerFilterWorkspaceMode;
  section: 'database' | 'lead';
  isCpOs: boolean;
  onCloseDrawer: () => void;
  leadStatusFilter: 'all' | 'not_in_leads' | 'in_leads';
  onLeadStatusChange: (val: 'all' | 'not_in_leads' | 'in_leads') => void;
  contactStatusFilter: 'all' | 'in_contacts' | 'not_in_contacts';
  onContactStatusChange: (val: 'all' | 'in_contacts' | 'not_in_contacts') => void;
  deskScope: 'my' | 'team';
  onDeskScopeChange: (val: 'my' | 'team') => void;
  assignedFilter: string;
  onAssignedChange: (val: string) => void;
  staffList: DeveloperStaffMember[];
  stageFilter: string;
  onStageChange: (val: string) => void;
  callModeFilter: string;
  onCallModeChange: (val: string) => void;
  ratingFilter: string;
  onRatingChange: (val: string) => void;
  segmentFilter: string;
  onSegmentChange: (val: string) => void;
  allSegmentOptions: string[];
  batchFilter: string;
  onBatchChange: (val: string) => void;
  batches: string[];
  activeFilterCount: number;
  onResetAll: () => void;
}

/**
 * Adaptive Tahoe left filter drawer for Clients (`Database` and `Leads`),
 * strictly obeying progressive disclosure (Section #1 open by default) and
 * zero internal search inputs.
 */
export const ClientsFilterPanel: React.FC<ClientsFilterPanelProps> = ({
  mode,
  section,
  isCpOs,
  onCloseDrawer,
  leadStatusFilter,
  onLeadStatusChange,
  contactStatusFilter,
  onContactStatusChange,
  deskScope,
  onDeskScopeChange,
  assignedFilter,
  onAssignedChange,
  staffList,
  stageFilter,
  onStageChange,
  callModeFilter,
  onCallModeChange,
  ratingFilter,
  onRatingChange,
  segmentFilter,
  onSegmentChange,
  allSegmentOptions,
  batchFilter,
  onBatchChange,
  batches,
  activeFilterCount,
  onResetAll,
}) => {
  const [openSections, setOpenSections] = useState({
    primary: true,
    stage: false,
    callState: false,
    rating: false,
    segment: false,
    batch: false,
  });

  const toggle = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderFilterRow = (label: string, isActive: boolean, onClick: () => void) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      className={`w-full px-2.5 py-1.5 rounded-xl text-left text-[12px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
        isActive ? ACTIVE_ROW_CLS : INACTIVE_ROW_CLS
      }`}
    >
      <span className="whitespace-normal break-words leading-snug">{label}</span>
    </button>
  );

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      {/* Header with context-aware close control */}
      <div className="px-3.5 pt-3 pb-2 flex items-center justify-between gap-2 shrink-0">
        <span className="text-[12px] font-bold text-slate-900 dark:text-white tracking-tight">
          Filters
        </span>
        <div className="flex items-center gap-1.5">
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={onResetAll}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold text-teal-700 hover:bg-white/70 dark:text-teal-300 dark:hover:bg-white/10 transition cursor-pointer"
            >
              Clear
            </button>
          )}
          {mode === 'docked' && (
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label="Hide filters drawer"
              data-tahoe-tooltip="Hide Filters"
              className="h-7 w-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          )}
          {mode === 'mobile' && (
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label="Close filters drawer"
              className="h-7 w-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable disclosure sections */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2.5 pb-3 space-y-2.5">
        {section === 'database' ? (
          <BrokerFilterDisclosureSection
            title="Lead & Contacts Status"
            isOpen={openSections.primary}
            onToggle={() => toggle('primary')}
            summary={
              leadStatusFilter === 'not_in_leads'
                ? 'Not in Leads'
                : leadStatusFilter === 'in_leads'
                ? 'In Leads'
                : contactStatusFilter === 'not_in_contacts'
                ? 'Not in Contacts'
                : 'All'
            }
          >
            <div className="space-y-0.5">
              {renderFilterRow('All Universal Contacts', leadStatusFilter === 'all' && contactStatusFilter === 'all', () => {
                onLeadStatusChange('all');
                onContactStatusChange('all');
              })}
              {renderFilterRow('Not in Leads Yet', leadStatusFilter === 'not_in_leads', () =>
                onLeadStatusChange(leadStatusFilter === 'not_in_leads' ? 'all' : 'not_in_leads')
              )}
              {renderFilterRow('Already in Leads', leadStatusFilter === 'in_leads', () =>
                onLeadStatusChange(leadStatusFilter === 'in_leads' ? 'all' : 'in_leads')
              )}
              <div className="my-1.5 border-t border-slate-300/60 dark:border-white/[0.08]" />
              {renderFilterRow('In Contacts', contactStatusFilter === 'in_contacts', () =>
                onContactStatusChange(contactStatusFilter === 'in_contacts' ? 'all' : 'in_contacts')
              )}
              {renderFilterRow('Not in Contacts', contactStatusFilter === 'not_in_contacts', () =>
                onContactStatusChange(
                  contactStatusFilter === 'not_in_contacts' ? 'all' : 'not_in_contacts'
                )
              )}
            </div>
          </BrokerFilterDisclosureSection>
        ) : (
          <>
            <BrokerFilterDisclosureSection
              title="Desk & Advisor"
              isOpen={openSections.primary}
              onToggle={() => toggle('primary')}
              summary={
                deskScope === 'my'
                  ? 'My Desk'
                  : assignedFilter === 'all'
                  ? 'All Team'
                  : assignedFilter === 'unassigned'
                  ? 'Unassigned'
                  : assignedFilter
              }
            >
              <div className="grid grid-cols-2 gap-1 px-1 pb-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onDeskScopeChange('my');
                    onAssignedChange('all');
                  }}
                  className={`h-7 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer ${
                    deskScope === 'my'
                      ? ACTIVE_ROW_CLS
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  My Desk
                </button>
                <button
                  type="button"
                  onClick={() => onDeskScopeChange('team')}
                  className={`h-7 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer ${
                    deskScope === 'team'
                      ? ACTIVE_ROW_CLS
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  All Team
                </button>
              </div>
              {deskScope === 'team' && (
                <div className="space-y-0.5 pt-0.5">
                  {renderFilterRow('All Advisors', assignedFilter === 'all', () =>
                    onAssignedChange('all')
                  )}
                  {renderFilterRow('Unassigned Only', assignedFilter === 'unassigned', () =>
                    onAssignedChange('unassigned')
                  )}
                  {staffList.map((s) =>
                    renderFilterRow(s.name, assignedFilter === s.name, () =>
                      onAssignedChange(assignedFilter === s.name ? 'all' : s.name)
                    )
                  )}
                </div>
              )}
            </BrokerFilterDisclosureSection>

            <BrokerFilterDisclosureSection
              title="Pipeline Stage"
              isOpen={openSections.stage}
              onToggle={() => toggle('stage')}
              summary={stageFilter === 'all' ? 'All' : stageFilter}
            >
              {renderFilterRow('All Stages', stageFilter === 'all', () => onStageChange('all'))}
              {CLIENT_STAGES.map((st) =>
                renderFilterRow(st, stageFilter === st, () =>
                  onStageChange(stageFilter === st ? 'all' : st)
                )
              )}
            </BrokerFilterDisclosureSection>

            <BrokerFilterDisclosureSection
              title="Call & SLA State"
              isOpen={openSections.callState}
              onToggle={() => toggle('callState')}
              summary={
                callModeFilter === 'all'
                  ? 'All'
                  : callModeFilter === 'overdue'
                  ? 'Overdue'
                  : callModeFilter === 'tat_breached'
                  ? '15m Breached'
                  : callModeFilter === 'twilio'
                  ? 'Twilio'
                  : callModeFilter === 'manual'
                  ? 'Manual'
                  : callModeFilter === 'called'
                  ? 'Called'
                  : 'Uncalled'
              }
            >
              {[
                { id: 'all', label: 'All Call States' },
                { id: 'overdue', label: 'Overdue Follow-Up' },
                ...(isCpOs ? [{ id: 'tat_breached', label: '15m TAT Breached' }] : []),
                { id: 'twilio', label: 'Twilio Transcribed' },
                { id: 'manual', label: 'Manual Called' },
                { id: 'called', label: 'Any Call Logged' },
                { id: 'uncalled', label: 'Not Called Yet' },
              ].map((opt) =>
                renderFilterRow(opt.label, callModeFilter === opt.id, () =>
                  onCallModeChange(callModeFilter === opt.id ? 'all' : opt.id)
                )
              )}
            </BrokerFilterDisclosureSection>

            <BrokerFilterDisclosureSection
              title="Priority Rating"
              isOpen={openSections.rating}
              onToggle={() => toggle('rating')}
              summary={ratingFilter === 'all' ? 'All' : ratingFilter}
            >
              {['all', 'Hot', 'Warm', 'Cold'].map((r) =>
                renderFilterRow(r === 'all' ? 'All Ratings' : r, ratingFilter === r, () =>
                  onRatingChange(ratingFilter === r ? 'all' : r)
                )
              )}
            </BrokerFilterDisclosureSection>
          </>
        )}

        <BrokerFilterDisclosureSection
          title="Segments"
          isOpen={openSections.segment}
          onToggle={() => toggle('segment')}
          summary={segmentFilter === 'all' ? 'All' : segmentFilter}
        >
          {renderFilterRow('All Segments', segmentFilter === 'all', () => onSegmentChange('all'))}
          {allSegmentOptions.map((seg) =>
            renderFilterRow(seg, segmentFilter === seg, () =>
              onSegmentChange(segmentFilter === seg ? 'all' : seg)
            )
          )}
        </BrokerFilterDisclosureSection>

        <BrokerFilterDisclosureSection
          title="Import Batches"
          isOpen={openSections.batch}
          onToggle={() => toggle('batch')}
          summary={batchFilter === 'all' ? 'All' : batchFilter}
        >
          {renderFilterRow('All Batches', batchFilter === 'all', () => onBatchChange('all'))}
          {batches.map((b) =>
            renderFilterRow(b, batchFilter === b, () =>
              onBatchChange(batchFilter === b ? 'all' : b)
            )
          )}
        </BrokerFilterDisclosureSection>
      </div>
    </div>
  );
};
