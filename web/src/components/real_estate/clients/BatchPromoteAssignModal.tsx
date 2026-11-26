'use client';

import React, { useMemo, useState } from 'react';
import { Users, Loader2, AlertTriangle } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { DeveloperStaffMember } from '@/types/realEstate';
import { ReModal } from '../shared/RealEstatePrimitives';
import { ReSelect } from '../shared/ReSelect';
import { extractErrorMessage } from '../shared/realEstateUtils';
import {
  CLEAN_BTN_PRIMARY,
  CLEAN_BTN_SECONDARY,
  CLEAN_INPUT_CLASS,
  CLIENT_STAGES,
  FIELD_LABEL_CLASS,
  PRESET_SEGMENTS
} from './clientHelpers';

export type BatchModalMode = 'promote' | 'assign' | 'segment';

interface BatchPromoteAssignModalProps {
  open: boolean;
  mode: BatchModalMode;
  vertical?: 'developer_os' | 'broker_os';
  selectedIds: string[];
  staffList: DeveloperStaffMember[];
  onClose: () => void;
  onCompleted: (message: string) => void;
}

export const BatchPromoteAssignModal: React.FC<BatchPromoteAssignModalProps> = ({
  open,
  mode,
  vertical = 'developer_os',
  selectedIds,
  staffList,
  onClose,
  onCompleted
}) => {
  const [assignmentMode, setAssignmentMode] = useState<'single' | 'round_robin' | 'unassign'>(
    mode === 'assign' ? 'single' : 'round_robin'
  );
  const [singleStaffName, setSingleStaffName] = useState(staffList[0]?.name || '');
  const [roundRobinNames, setRoundRobinNames] = useState<string[]>(
    staffList.slice(0, 2).map((s) => s.name)
  );
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [batchName, setBatchName] = useState('');
  const [stage, setStage] = useState<string>('New');
  const [segmentAction, setSegmentAction] = useState<'add' | 'remove' | 'replace'>('add');
  const [selectedSegments, setSelectedSegments] = useState<string[]>([]);
  const [customSegments, setCustomSegments] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedRoundRobinStaff = useMemo(
    () => staffList.filter((s) => roundRobinNames.includes(s.name)),
    [staffList, roundRobinNames]
  );

  const toggleStaff = (name: string) => {
    setRoundRobinNames((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  };

  const toggleSegment = (seg: string) => {
    setSelectedSegments((prev) =>
      prev.includes(seg) ? prev.filter((s) => s !== seg) : [...prev, seg]
    );
  };

  const allSegmentsToApply = useMemo(() => {
    const custom = customSegments
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return Array.from(new Set([...selectedSegments, ...custom]));
  }, [selectedSegments, customSegments]);

  const title =
    mode === 'promote'
      ? 'Send Database Contacts to Leads'
      : mode === 'assign'
      ? 'Assign Staff to Selected Leads'
      : 'Update Client Segments';

  const subtitle =
    mode === 'promote'
      ? `Promote ${selectedIds.length} selected contact(s) into active Leads and sync them with Chats`
      : mode === 'assign'
      ? `Route ${selectedIds.length} selected lead(s) to your sales team and update Chats ownership`
      : `Apply or remove segments on ${selectedIds.length} selected client(s) with automatic Chats label sync`;

  const handleSubmit = async () => {
    setErrorMsg(null);
    if (selectedIds.length === 0) return;

    if (mode !== 'segment') {
      if (assignmentMode === 'single' && !singleStaffName) {
        setErrorMsg('Choose a staff member to assign.');
        return;
      }
      if (assignmentMode === 'round_robin' && selectedRoundRobinStaff.length === 0) {
        setErrorMsg('Select at least one staff member for round-robin distribution.');
        return;
      }
    } else if (allSegmentsToApply.length === 0 && segmentAction !== 'replace') {
      setErrorMsg('Select or enter at least one segment.');
      return;
    }

    setIsSubmitting(true);
    try {
      const singleMember = staffList.find((s) => s.name === singleStaffName);

      if (mode === 'promote') {
        const res = await apiClient('/api/real-estate/leads/batch-promote', {
          method: 'POST',
          headers: { 'x-active-vertical': vertical },
          body: JSON.stringify({
            vertical,
            ids: selectedIds,
            batchName: batchName.trim() || undefined,
            stage,
            segments: allSegmentsToApply,
            assignmentMode: assignmentMode === 'unassign' ? 'unassigned' : assignmentMode,
            assignedAgent: singleMember
              ? { id: singleMember.id, name: singleMember.name }
              : undefined,
            roundRobinStaff: selectedRoundRobinStaff.map((s) => ({
              id: s.id,
              name: s.name,
              isOnline: s.isOnline
            })),
            onlineOnly
          })
        });
        window.dispatchEvent(new Event('tharo:metadata_updated'));
        onCompleted(
          `Moved ${res.promotedCount || selectedIds.length} contact(s) from Database to Leads and synced to Chats.`
        );
      } else if (mode === 'assign') {
        const res = await apiClient('/api/real-estate/leads/batch-assign', {
          method: 'POST',
          headers: { 'x-active-vertical': vertical },
          body: JSON.stringify({
            vertical,
            ids: selectedIds,
            assignmentMode,
            assignedAgent: singleMember
              ? { id: singleMember.id, name: singleMember.name }
              : undefined,
            roundRobinStaff: selectedRoundRobinStaff.map((s) => ({
              id: s.id,
              name: s.name,
              isOnline: s.isOnline
            })),
            onlineOnly
          })
        });
        window.dispatchEvent(new Event('tharo:metadata_updated'));
        onCompleted(`Updated staff assignment for ${res.updatedCount || selectedIds.length} lead(s).`);
      } else {
        const res = await apiClient('/api/real-estate/leads/batch-segment', {
          method: 'POST',
          headers: { 'x-active-vertical': vertical },
          body: JSON.stringify({
            vertical,
            ids: selectedIds,
            action: segmentAction,
            segments: allSegmentsToApply
          })
        });
        window.dispatchEvent(new Event('tharo:metadata_updated'));
        onCompleted(`Updated segments for ${res.updatedCount || selectedIds.length} client(s) and synced with Chats.`);
      }
      onClose();
    } catch (err: unknown) {
      setErrorMsg(extractErrorMessage(err, 'Batch operation failed.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ReModal
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className={CLEAN_BTN_SECONDARY}>
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className={CLEAN_BTN_PRIMARY}
          >
            {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {mode === 'promote'
                ? 'Send to Leads'
                : mode === 'assign'
                ? 'Apply Assignment'
                : 'Apply Segments'}
            </span>
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {mode !== 'segment' && (
          <div className="space-y-3">
            <div>
              <label className={FIELD_LABEL_CLASS}>Staff Assignment Strategy</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'round_robin', label: 'Round-Robin' },
                  { id: 'single', label: 'Single Staff' },
                  {
                    id: 'unassign',
                    label: mode === 'promote' ? 'Leave Unassigned' : 'Unassign All'
                  }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAssignmentMode(opt.id as 'round_robin' | 'single' | 'unassign')}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      assignmentMode === opt.id
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 dark:bg-[#18181d] dark:border-white/[0.1] dark:text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {assignmentMode === 'single' && (
              <div>
                <label className={FIELD_LABEL_CLASS}>Assign To Staff Member</label>
                <ReSelect
                  ariaLabel="Assign To Staff Member"
                  value={singleStaffName}
                  onChange={setSingleStaffName}
                  placeholder="Select staff member"
                  options={[
                    { value: '', label: 'Select staff member' },
                    ...staffList.map((staff) => ({
                      value: staff.name,
                      label: staff.role ? `${staff.name} (${staff.role})` : staff.name
                    }))
                  ]}
                  triggerClassName={CLEAN_INPUT_CLASS}
                />
              </div>
            )}

            {assignmentMode === 'round_robin' && (
              <div className="space-y-2">
                <label className={FIELD_LABEL_CLASS}>Select Staff Rotation Pool</label>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {staffList.map((staff) => {
                    const checked = roundRobinNames.includes(staff.name);
                    return (
                      <label
                        key={staff.id}
                        className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleStaff(staff.name)}
                            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <span className="font-medium text-slate-800 dark:text-zinc-200">
                            {staff.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {staff.isOnline !== undefined && (
                            <span
                              className={`text-[11px] font-medium ${
                                staff.isOnline
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-400 dark:text-zinc-500'
                              }`}
                            >
                              {staff.isOnline ? 'Online' : 'Offline'}
                            </span>
                          )}
                          {staff.role && (
                            <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {staff.role}
                            </span>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
                <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-zinc-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={onlineOnly}
                    onChange={(e) => setOnlineOnly(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Prioritize online staff only (falls back to full pool if none online)</span>
                </label>
                {selectedRoundRobinStaff.length > 0 && (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      {selectedIds.length} client(s) will rotate sequentially using your persistent Round-Robin queue across {selectedRoundRobinStaff.length} staff member(s).
                    </span>
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {mode === 'promote' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/80 dark:border-white/[0.08]">
            <div>
              <label className={FIELD_LABEL_CLASS}>Initial Lead Stage</label>
              <ReSelect
                ariaLabel="Initial Lead Stage"
                value={stage}
                onChange={setStage}
                options={CLIENT_STAGES.map((st) => ({ value: st, label: st }))}
                triggerClassName={CLEAN_INPUT_CLASS}
              />
            </div>
            <div>
              <label className={FIELD_LABEL_CLASS}>Batch Label (Optional)</label>
              <input
                type="text"
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
                placeholder="Keep existing or set new batch label"
                className={CLEAN_INPUT_CLASS}
              />
            </div>
          </div>
        )}

        {(mode === 'segment' || mode === 'promote') && (
          <div className="space-y-2.5 pt-2 border-t border-slate-200/80 dark:border-white/[0.08]">
            {mode === 'segment' && (
              <div>
                <label className={FIELD_LABEL_CLASS}>Segment Action</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'add', label: 'Add Segments' },
                    { id: 'remove', label: 'Remove' },
                    { id: 'replace', label: 'Replace All' }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSegmentAction(opt.id as 'add' | 'remove' | 'replace')}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        segmentAction === opt.id
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white border-slate-200 text-slate-700 dark:bg-[#18181d] dark:border-white/[0.1] dark:text-zinc-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className={FIELD_LABEL_CLASS}>
                {mode === 'promote' ? 'Tag Initial Segments (Synced to Chats)' : 'Segments (Synced to Chats)'}
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {PRESET_SEGMENTS.map((seg) => {
                  const active = selectedSegments.includes(seg);
                  return (
                    <button
                      key={seg}
                      type="button"
                      onClick={() => toggleSegment(seg)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 dark:bg-[#18181d] dark:border-white/[0.1] dark:text-zinc-300'
                      }`}
                    >
                      {seg}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={customSegments}
                onChange={(e) => setCustomSegments(e.target.value)}
                placeholder="Add custom segments separated by commas"
                className={CLEAN_INPUT_CLASS}
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50/70 dark:bg-rose-950/30 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>
    </ReModal>
  );
};
