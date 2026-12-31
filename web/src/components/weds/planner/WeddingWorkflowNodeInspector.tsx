'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Copy, Trash2, X } from 'lucide-react';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import {
  openFunctionGroupsManager,
  type ClientFunctionGroup,
} from '@/weds/lib/functionGroups';
import { WeddingTahoeToggle } from './WeddingFormControls';
import {
  getWeddingPaletteDef,
  renderWeddingNodeIcon,
  WEDDING_CATEGORY_SINGULAR,
  WEDDING_VARIABLE_TOKENS,
  WeddingWorkflowDiagnosticIssue,
  WeddingWorkflowNodeData,
} from './weddingWorkflowTypes';

interface WeddingWorkflowNodeInspectorProps {
  node: WeddingWorkflowNodeData;
  ceremonies: any[];
  templates: any[];
  functionGroups?: Array<Pick<ClientFunctionGroup, 'groupId' | 'label'>>;
  venueTimezone: string;
  diagnostic?: WeddingWorkflowDiagnosticIssue;
  isReadOnly?: boolean;
  onChangeNode: (updated: WeddingWorkflowNodeData) => void;
  onDuplicateNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onClose: () => void;
}

const INPUT_CLS =
  'w-full min-h-[44px] md:min-h-0 h-11 md:h-9 px-3 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 text-base md:text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-slate-400 dark:focus:border-slate-500';

const SELECT_CLS =
  'w-full min-h-[44px] md:min-h-0 h-11 md:h-9 px-3 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 text-base md:text-xs text-slate-900 dark:text-zinc-100';

export const WeddingWorkflowNodeInspector: React.FC<WeddingWorkflowNodeInspectorProps> = ({
  node,
  ceremonies,
  templates,
  functionGroups = [],
  venueTimezone,
  diagnostic,
  isReadOnly = false,
  onChangeNode,
  onDuplicateNode,
  onDeleteNode,
  onClose,
}) => {
  const [localLabel, setLocalLabel] = useState(node.label);
  const [localData, setLocalData] = useState<Record<string, any>>(node.data || {});

  useEffect(() => {
    setLocalLabel(node.label);
    setLocalData(node.data || {});
  }, [node.id, node.label, node.data]);

  const def = getWeddingPaletteDef(node.type);

  const patchData = (patch: Record<string, any>) => {
    const next = { ...localData, ...patch };
    setLocalData(next);
    onChangeNode({
      ...node,
      label: localLabel,
      data: next,
    });
  };

  const commitLabel = (nextLabel: string) => {
    setLocalLabel(nextLabel);
    onChangeNode({
      ...node,
      label: nextLabel,
      data: localData,
    });
  };

  const appendVarToken = (token: string) => {
    const cur = String(localData.messageBody || '');
    patchData({ messageBody: cur ? `${cur} ${token}` : token });
  };

  return (
    <motion.aside
      initial={{ x: 360, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 360, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 440, damping: 38, mass: 0.85 }}
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed md:absolute top-16 md:top-3 right-3 bottom-20 md:bottom-3 w-[356px] max-w-[calc(100vw-1.5rem)] z-40 rounded-3xl flex flex-col overflow-hidden bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 shadow-xl"
    >
      {/* Header */}
      <div className="px-4 pt-4 pb-3 border-b border-slate-200/75 dark:border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-8 h-8 rounded-xl ${def.accentBg} flex items-center justify-center shrink-0`}>
            {renderWeddingNodeIcon(node.type, 'w-4 h-4 text-white')}
          </div>
          <div className="min-w-0">
            <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white truncate">
              {def.label}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              {WEDDING_CATEGORY_SINGULAR[node.category]}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close step inspector"
          className="min-h-[44px] min-w-[44px] md:min-h-[32px] md:min-w-[32px] md:w-8 md:h-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-black/5 dark:text-zinc-300 dark:hover:bg-white/10 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5 text-xs">
        {diagnostic && (
          <div
            className={`rounded-xl px-3 py-2 text-[11.5px] font-medium ${
              diagnostic.level === 'error'
                ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25'
                : 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/25'
            }`}
          >
            {diagnostic.message}
          </div>
        )}

        <label className="flex flex-col gap-1">
          <span className="font-semibold text-slate-700 dark:text-zinc-300">Step Label</span>
          <input
            type="text"
            value={localLabel}
            onChange={(e) => commitLabel(e.target.value)}
            maxLength={100}
            className={INPUT_CLS}
          />
        </label>

        {/* Trigger Configs */}
        {node.type === 'trigger_rsvp_updated' && (
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">RSVP Outcome Match</span>
            <SalonSelect
              value={String(localData.rsvpFilter || 'any')}
              onChange={(e) => patchData({ rsvpFilter: e.target.value })}
              className={SELECT_CLS}
            >
              <option value="any">Any RSVP Change</option>
              <option value="confirmed">Confirmed</option>
              <option value="pending">Pending</option>
              <option value="declined">Declined</option>
            </SalonSelect>
          </label>
        )}

        {node.type === 'trigger_ceremony_offset' && (
          <div className="space-y-3">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Target Ceremony</span>
              <SalonSelect
                value={String(localData.ceremonyId || '')}
                onChange={(e) => patchData({ ceremonyId: e.target.value })}
                className={SELECT_CLS}
              >
                <option value="">Next Upcoming Ceremony</option>
                {ceremonies.map((c: any) => (
                  <option key={String(c._id)} value={String(c._id)}>
                    {c.title}
                  </option>
                ))}
              </SalonSelect>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Offset Hours</span>
                <input
                  type="number"
                  value={Number(localData.offsetHours ?? -24)}
                  onChange={(e) => patchData({ offsetHours: Number(e.target.value) })}
                  className={`${INPUT_CLS} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Time ({venueTimezone})</span>
                <input
                  type="time"
                  value={String(localData.scheduleTimeLocal || '09:00')}
                  onChange={(e) => patchData({ scheduleTimeLocal: e.target.value })}
                  className={`${INPUT_CLS} tabular-nums`}
                />
              </label>
            </div>
          </div>
        )}

        {node.type === 'trigger_missing_travel_or_id' && (
          <div className="space-y-3">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Check Requirement</span>
              <SalonSelect
                value={String(localData.checkKind || 'travel')}
                onChange={(e) => patchData({ checkKind: e.target.value })}
                className={SELECT_CLS}
              >
                <option value="travel">Missing Domestic / NRI Flight or Train Ticket</option>
                <option value="id_proof">Missing Hotel Guest ID Proof</option>
              </SalonSelect>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Hours Before</span>
                <input
                  type="number"
                  value={Number(localData.offsetHours ?? -120)}
                  onChange={(e) => patchData({ offsetHours: Number(e.target.value) })}
                  className={`${INPUT_CLS} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Local Time</span>
                <input
                  type="time"
                  value={String(localData.scheduleTimeLocal || '11:00')}
                  onChange={(e) => patchData({ scheduleTimeLocal: e.target.value })}
                  className={`${INPUT_CLS} tabular-nums`}
                />
              </label>
            </div>
          </div>
        )}

        {node.type === 'trigger_ocr_extracted' && (
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">AI OCR Outcome</span>
            <SalonSelect
              value={String(localData.ocrOutcome || 'any')}
              onChange={(e) => patchData({ ocrOutcome: e.target.value })}
              className={SELECT_CLS}
            >
              <option value="any">Any OCR Processed Upload</option>
              <option value="auto_applied">High Confidence Auto-Applied</option>
              <option value="needs_review">Flagged for Planner Review</option>
            </SalonSelect>
          </label>
        )}

        {node.type === 'trigger_inbound_whatsapp' && (
          <div className="space-y-3">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Keywords (comma-separated)</span>
              <input
                type="text"
                value={String(localData.keywords || '')}
                onChange={(e) => patchData({ keywords: e.target.value })}
                placeholder="e.g. pickup, airport, dress, jain"
                className={INPUT_CLS}
              />
            </label>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Automatically ignores WhatsApp Business App echoes and audio notes.
            </p>
          </div>
        )}

        {node.type === 'trigger_daily_or_vendor_schedule' && (
          <div className="space-y-3">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Schedule Preset</span>
              <SalonSelect
                value={String(localData.scheduleKind || 'vendor_snapshots')}
                onChange={(e) => patchData({ scheduleKind: e.target.value })}
                className={SELECT_CLS}
              >
                <option value="vendor_snapshots">Caterer &amp; Hotel Desk Snapshots (T-24h / T-6h)</option>
                <option value="planner_daily">Planner Morning Operations Check</option>
              </SalonSelect>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Time ({venueTimezone})</span>
              <input
                type="time"
                value={String(localData.scheduleTimeLocal || '20:00')}
                onChange={(e) => patchData({ scheduleTimeLocal: e.target.value })}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </label>
          </div>
        )}

        {node.type === 'trigger_post_wedding' && (
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">Hours After Reception</span>
            <input
              type="number"
              min={1}
              max={720}
              value={Number(localData.offsetHours ?? 18)}
              onChange={(e) => patchData({ offsetHours: Number(e.target.value) })}
              className={`${INPUT_CLS} tabular-nums`}
            />
          </label>
        )}

        {/* Logic Nodes */}
        {node.type === 'logic_if_branch' && (
          <div className="space-y-3">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Condition Rule</span>
              <SalonSelect
                value={String(localData.conditionRule || 'rsvp_is')}
                onChange={(e) => patchData({ conditionRule: e.target.value })}
                className={SELECT_CLS}
              >
                <option value="rsvp_is">Household RSVP Status is</option>
                <option value="side_is">Wedding Side is</option>
                <option value="function_group_is">Function Group is</option>
                <option value="is_outstation">Domestic / NRI Guest</option>
                <option value="invited_to_ceremony">Invited to Selected Ceremony</option>
                <option value="has_travel_leg">Has Uploaded Travel Ticket</option>
                <option value="has_id_proof">Has Uploaded Guest ID Proof</option>
                <option value="missing_id_proof">Missing Guest ID Proof</option>
                <option value="has_room_assigned">Has Visible Room Assigned</option>
                <option value="pipo_mode_is">Pipo Reply Mode is (pipo / human)</option>
                <option value="outstation_pickup_needed">Needs Airport / Station Pickup</option>
              </SalonSelect>
            </label>

            {['rsvp_is', 'side_is', 'pipo_mode_is', 'function_group_is'].includes(
              String(localData.conditionRule || 'rsvp_is')
            ) && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700 dark:text-zinc-300">
                    {localData.conditionRule === 'function_group_is' ? 'Function Group' : 'Expected Value'}
                  </span>
                  {localData.conditionRule === 'function_group_is' && (
                    <button
                      type="button"
                      onClick={() => openFunctionGroupsManager()}
                      className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      Manage groups ↗
                    </button>
                  )}
                </div>
                <SalonSelect
                  value={String(localData.expectedValue || '')}
                  onChange={(e) => patchData({ expectedValue: e.target.value })}
                  className={SELECT_CLS}
                >
                  {localData.conditionRule === 'function_group_is' ? (
                    <>
                      <option value="">Select Function Group</option>
                      {functionGroups.map((g) => (
                        <option key={g.groupId} value={g.groupId}>
                          {g.label}
                        </option>
                      ))}
                      <option value="__unassigned__">Custom / Unassigned</option>
                    </>
                  ) : localData.conditionRule === 'side_is' ? (
                    <>
                      <option value="bride">Bride Side</option>
                      <option value="groom">Groom Side</option>
                    </>
                  ) : localData.conditionRule === 'pipo_mode_is' ? (
                    <>
                      <option value="pipo">Pipo 24x7</option>
                      <option value="human">Human Desk</option>
                    </>
                  ) : (
                    <>
                      <option value="pending">Pending</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="declined">Declined</option>
                    </>
                  )}
                </SalonSelect>
              </div>
            )}

            {localData.conditionRule === 'invited_to_ceremony' && (
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Ceremony Scope</span>
                <SalonSelect
                  value={String(localData.ceremonyId || '')}
                  onChange={(e) => patchData({ ceremonyId: e.target.value })}
                  className={SELECT_CLS}
                >
                  <option value="">Select Ceremony</option>
                  {ceremonies.map((c: any) => (
                    <option key={String(c._id)} value={String(c._id)}>
                      {c.title}
                    </option>
                  ))}
                </SalonSelect>
              </label>
            )}
          </div>
        )}

        {node.type === 'logic_wait_delay' && (
          <div className="space-y-3">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Hold Mode</span>
              <SalonSelect
                value={String(localData.mode || 'respect_quiet_hours')}
                onChange={(e) => patchData({ mode: e.target.value })}
                className={SELECT_CLS}
              >
                <option value="respect_quiet_hours">Hold Until Venue Quiet Hours End</option>
                <option value="wait_duration">Wait Fixed Duration</option>
              </SalonSelect>
            </label>
            {localData.mode === 'wait_duration' ? (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  value={Number(localData.durationValue ?? 15)}
                  onChange={(e) => patchData({ durationValue: Number(e.target.value) })}
                  className={`${INPUT_CLS} tabular-nums`}
                />
                <SalonSelect
                  value={String(localData.durationUnit || 'minutes')}
                  onChange={(e) => patchData({ durationUnit: e.target.value })}
                  className={SELECT_CLS}
                >
                  <option value="minutes">Minutes</option>
                  <option value="hours">Hours</option>
                  <option value="days">Days</option>
                </SalonSelect>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">Quiet Start</span>
                  <input
                    type="time"
                    value={String(localData.quietStartLocal || '22:00')}
                    onChange={(e) => patchData({ quietStartLocal: e.target.value })}
                    className={`${INPUT_CLS} tabular-nums`}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">Quiet End</span>
                  <input
                    type="time"
                    value={String(localData.quietEndLocal || '07:00')}
                    onChange={(e) => patchData({ quietEndLocal: e.target.value })}
                    className={`${INPUT_CLS} tabular-nums`}
                  />
                </label>
              </div>
            )}
          </div>
        )}

        {node.type === 'logic_audience_filter' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">RSVP</span>
                <SalonSelect
                  value={String(localData.rsvpStatus || 'all')}
                  onChange={(e) => patchData({ rsvpStatus: e.target.value })}
                  className={SELECT_CLS}
                >
                  <option value="all">All</option>
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                </SalonSelect>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Side</span>
                <SalonSelect
                  value={String(localData.side || 'all')}
                  onChange={(e) => patchData({ side: e.target.value })}
                  className={SELECT_CLS}
                >
                  <option value="all">Both Sides</option>
                  <option value="bride">Bride</option>
                  <option value="groom">Groom</option>
                </SalonSelect>
              </label>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Function Group</span>
                <button
                  type="button"
                  onClick={() => openFunctionGroupsManager()}
                  className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                >
                  Manage groups ↗
                </button>
              </div>
              <SalonSelect
                value={String(localData.functionGroupId || '')}
                onChange={(e) => patchData({ functionGroupId: e.target.value })}
                className={SELECT_CLS}
              >
                <option value="">All Function Groups</option>
                {functionGroups.map((g) => (
                  <option key={g.groupId} value={g.groupId}>
                    {g.label}
                  </option>
                ))}
                <option value="__unassigned__">Custom / Unassigned</option>
              </SalonSelect>
            </div>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Ceremony Scope</span>
              <SalonSelect
                value={String(localData.ceremonyId || '')}
                onChange={(e) => patchData({ ceremonyId: e.target.value })}
                className={SELECT_CLS}
              >
                <option value="">All Ceremonies</option>
                {ceremonies.map((c: any) => (
                  <option key={String(c._id)} value={String(c._id)}>
                    {c.title}
                  </option>
                ))}
              </SalonSelect>
            </label>
            <div className="pt-1 space-y-2">
              <WeddingTahoeToggle
                compact
                label="Domestic & NRI / Pickup Only"
                checked={Boolean(localData.outstationOnly)}
                onChange={(v) => patchData({ outstationOnly: v })}
              />
            </div>
          </div>
        )}

        {/* Action Nodes */}
        {node.type === 'action_send_whatsapp_template' && (
          <div className="space-y-3">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Recipient Role</span>
              <SalonSelect
                value={String(localData.recipientRole || 'guest_household')}
                onChange={(e) => patchData({ recipientRole: e.target.value })}
                className={SELECT_CLS}
              >
                <option value="guest_household">Guest Household</option>
                <option value="authorized_hosts">Authorized Hosts (Side-Isolated)</option>
                <option value="caterer_contact">Caterer Contact (Zero-PII Link)</option>
                <option value="hotel_desk_contact">Hotel Desk Contact (Scoped Link)</option>
              </SalonSelect>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Approved Template</span>
              <SalonSelect
                value={String(localData.templateName || 'tharo_wedding_utility_v1')}
                onChange={(e) => patchData({ templateName: e.target.value })}
                className={SELECT_CLS}
              >
                <option value="tharo_wedding_utility_v1">tharo_wedding_utility_v1 (Default)</option>
                {templates.map((t: any) => (
                  <option key={String(t._id || t.name)} value={String(t.name)}>
                    {t.name} ({t.language || 'en'})
                  </option>
                ))}
              </SalonSelect>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Message Preview Copy</span>
              <textarea
                rows={4}
                value={String(localData.messageBody || '')}
                onChange={(e) => patchData({ messageBody: e.target.value })}
                className="w-full p-3 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 text-base md:text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-slate-400"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                Insert Live Wedding Variable
              </span>
              <div className="flex flex-wrap gap-1.5">
                {WEDDING_VARIABLE_TOKENS.map((tok) => (
                  <button
                    key={tok.token}
                    type="button"
                    onClick={() => appendVarToken(tok.token)}
                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#1c1c22] hover:bg-teal-50 dark:hover:bg-teal-950/35 text-[11px] font-mono text-slate-700 dark:text-zinc-300 border border-slate-200/70 dark:border-white/10 cursor-pointer"
                  >
                    {tok.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {node.type === 'action_update_household_tag' && (
          <div className="space-y-3">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Operation</span>
              <SalonSelect
                value={String(localData.operation || 'add_tag')}
                onChange={(e) => patchData({ operation: e.target.value })}
                className={SELECT_CLS}
              >
                <option value="add_tag">Add Household Tag</option>
                <option value="remove_tag">Remove Household Tag</option>
              </SalonSelect>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Tag Name</span>
              <input
                type="text"
                value={String(localData.tag || '')}
                onChange={(e) => patchData({ tag: e.target.value })}
                placeholder="e.g. Airport Escort"
                className={INPUT_CLS}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Internal Planner Note (Optional)</span>
              <input
                type="text"
                value={String(localData.note || '')}
                onChange={(e) => patchData({ note: e.target.value })}
                placeholder="e.g. Needs wheelchair at gate"
                className={INPUT_CLS}
              />
            </label>
          </div>
        )}

        {node.type === 'action_set_pipo_mode' && (
          <div className="space-y-3">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Reply Handling Mode</span>
              <SalonSelect
                value={String(localData.mode || 'human')}
                onChange={(e) => patchData({ mode: e.target.value })}
                className={SELECT_CLS}
              >
                <option value="human">Human Desk (Permanent Until Re-Enabled)</option>
                <option value="pipo">Pipo 24x7 Concierge</option>
              </SalonSelect>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Handoff Reason</span>
              <input
                type="text"
                value={String(localData.reason || '')}
                onChange={(e) => patchData({ reason: e.target.value })}
                placeholder="Manual workflow escalation"
                className={INPUT_CLS}
              />
            </label>
          </div>
        )}

        {node.type === 'action_notify_planner_or_crew' && (
          <div className="space-y-3">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Target Team</span>
              <SalonSelect
                value={String(localData.audience || 'planner')}
                onChange={(e) => patchData({ audience: e.target.value })}
                className={SELECT_CLS}
              >
                <option value="planner">Planner Cockpit Alert</option>
                <option value="host">Host Lounge Alert</option>
                <option value="crew">Planner Desk Briefing Ping</option>
              </SalonSelect>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Alert Title</span>
              <input
                type="text"
                value={String(localData.title || '')}
                onChange={(e) => patchData({ title: e.target.value })}
                className={INPUT_CLS}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Alert Message</span>
              <textarea
                rows={3}
                value={String(localData.message || '')}
                onChange={(e) => patchData({ message: e.target.value })}
                className="w-full p-3 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 text-base md:text-xs text-slate-900 dark:text-zinc-100"
              />
            </label>
          </div>
        )}

        {node.type === 'action_http_webhook' && (
          <div className="space-y-3">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Public HTTPS Endpoint</span>
              <input
                type="url"
                value={String(localData.url || '')}
                onChange={(e) => patchData({ url: e.target.value })}
                placeholder="https://hooks.youragency.com/wedding"
                className={`${INPUT_CLS} font-mono`}
              />
            </label>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Private IPs, localhost, redirects, and plain HTTP URLs are blocked automatically.
            </p>
          </div>
        )}
      </div>

      {/* Sticky Footer */}
      <div className="px-4 py-3 border-t border-slate-200/75 dark:border-white/[0.08] flex items-center justify-between gap-2 shrink-0 bg-white dark:bg-[#14151a]">
        {!isReadOnly ? (
          <button
            type="button"
            onClick={() => onDuplicateNode(node.id)}
            className="min-h-[44px] md:min-h-[34px] px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Duplicate</span>
          </button>
        ) : (
          <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">Read-only view</span>
        )}
        <div className="flex items-center gap-2">
          {!isReadOnly && (
            <button
              type="button"
              onClick={() => onDeleteNode(node.id)}
              className="min-h-[44px] md:min-h-[34px] px-3 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] md:min-h-[34px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </motion.aside>
  );
};
