'use client';

import React, { useMemo } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { DeveloperStaffMember, RealEstateLead } from '@/types/realEstate';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { BrokerPagedPanelHeader } from '../broker/BrokerExplorerPagedPanels';
import {
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN,
} from '../broker/BrokerTahoePrimitives';
import { ReSelect } from '../shared/ReSelect';
import { CLIENT_SOURCES } from './clientHelpers';

export interface NewClientFormState {
  name: string;
  phone: string;
  email: string;
  interestedProject: string;
  budgetMin: string;
  budgetMax: string;
  currency: 'INR' | 'AED';
  country: 'IN' | 'AE' | 'GLOBAL';
  source: string;
  assignedAgentName: string;
  autoAssignRoundRobin: boolean;
  addToContacts: boolean;
  segmentsText: string;
  notes: string;
}

interface ClientAddPagedPanelProps {
  section: 'database' | 'lead';
  form: NewClientFormState;
  setForm: React.Dispatch<React.SetStateAction<NewClientFormState>>;
  staffList: DeveloperStaffMember[];
  duplicateConflict: RealEstateLead | null;
  onClearDuplicate: () => void;
  isSubmitting: boolean;
  onSubmit: (duplicateStrategy: 'reject' | 'merge') => Promise<void>;
  onOpenExisting: (lead: RealEstateLead) => void;
  onClose: () => void;
}

export const ClientAddPagedPanel: React.FC<ClientAddPagedPanelProps> = ({
  section,
  form,
  setForm,
  staffList,
  duplicateConflict,
  onClearDuplicate,
  isSubmitting,
  onSubmit,
  onOpenExisting,
  onClose,
}) => {
  const sourceOptions = useMemo(
    () => CLIENT_SOURCES.map((src) => ({ value: src, label: src })),
    []
  );

  const staffOptions = useMemo(
    () => [
      { value: '', label: 'Unassigned' },
      ...staffList.map((s) => ({ value: s.name, label: s.name })),
    ],
    [staffList]
  );

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'identity',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Client Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Full name"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Phone / WhatsApp *</label>
            <input
              type="tel"
              required
              data-salon-phone="true"
              value={form.phone}
              onChange={(e) => {
                onClearDuplicate();
                setForm((p) => ({ ...p, phone: e.target.value }));
              }}
              placeholder="+919820112233"
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'contact-project',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              placeholder="client@example.com"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Interested Project</label>
            <input
              type="text"
              value={form.interestedProject}
              onChange={(e) => setForm((p) => ({ ...p, interestedProject: e.target.value }))}
              placeholder="e.g. Skyline Elysium Towers"
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'budget-source',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Budget Min</label>
            <input
              type="number"
              min={0}
              value={form.budgetMin}
              onChange={(e) => setForm((p) => ({ ...p, budgetMin: e.target.value }))}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Budget Max</label>
            <input
              type="number"
              min={0}
              value={form.budgetMax}
              onChange={(e) => setForm((p) => ({ ...p, budgetMax: e.target.value }))}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Currency</label>
            <ReSelect
              value={form.currency}
              onChange={(val) =>
                setForm((p) => ({ ...p, currency: val === 'AED' ? 'AED' : 'INR' }))
              }
              options={[
                { value: 'INR', label: 'INR (₹)' },
                { value: 'AED', label: 'AED' },
              ]}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Source</label>
            <ReSelect
              value={form.source}
              onChange={(val) => setForm((p) => ({ ...p, source: val }))}
              options={sourceOptions}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'routing',
      content:
        section === 'database' ? (
          <label className="flex items-center gap-2 p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.addToContacts}
              onChange={(e) => setForm((p) => ({ ...p, addToContacts: e.target.checked }))}
              className="rounded border-slate-300 text-emerald-600 focus:ring-0"
            />
            <span>Also add to Contacts (uncheck for Database only)</span>
          </label>
        ) : (
          <div className="space-y-2.5">
            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoAssignRoundRobin}
                onChange={(e) =>
                  setForm((p) => ({ ...p, autoAssignRoundRobin: e.target.checked }))
                }
                className="rounded border-slate-300 text-emerald-600 focus:ring-0"
              />
              <span>Auto-assign advisor via persistent Round-Robin</span>
            </label>
            {!form.autoAssignRoundRobin && (
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Assign Advisor</label>
                <ReSelect
                  value={form.assignedAgentName}
                  onChange={(val) => setForm((p) => ({ ...p, assignedAgentName: val }))}
                  options={staffOptions}
                />
              </div>
            )}
          </div>
        ),
    },
    {
      id: 'segments-notes',
      content: (
        <div className="space-y-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Segments (comma separated)</label>
            <input
              type="text"
              value={form.segmentsText}
              onChange={(e) => setForm((p) => ({ ...p, segmentsText: e.target.value }))}
              placeholder="High Budget, Site Visit Ready"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Unit preferences or conversation context"
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
  ];

  const topBanner = duplicateConflict ? (
    <div className="px-3 py-2.5 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs space-y-2">
      <div className="flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div className="min-w-0">
          <div className="font-semibold">Duplicate phone detected</div>
          <div className="text-[11px] leading-snug whitespace-normal break-words">
            {duplicateConflict.name} ({duplicateConflict.phone}) already exists in{' '}
            {duplicateConflict.recordType === 'database' ? 'Database' : 'Leads'}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 pl-6 flex-wrap">
        <button
          type="button"
          onClick={() => void onSubmit('merge')}
          className={CP_PRIMARY_BTN}
        >
          Merge &amp; Update
        </button>
        <button
          type="button"
          onClick={() => onOpenExisting(duplicateConflict)}
          className={CP_SECONDARY_BTN}
        >
          Open Existing
        </button>
      </div>
    </div>
  ) : undefined;

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <BrokerPagedPanelHeader
        title={section === 'database' ? 'Add Contact to Database' : 'Add New Lead'}
        subtitle={
          section === 'database'
            ? 'Save prospect for batch segmentation & promotion'
            : 'Create active lead synced automatically with Chats'
        }
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`client-add-${section}`}
        topBanner={topBanner}
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit('reject');
        }}
        onCancel={onClose}
        submitLabel={section === 'database' ? 'Save to Database' : 'Create Lead'}
        submittingLabel="Saving"
        isSubmitting={isSubmitting}
        submitIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};
