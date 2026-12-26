'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Tenant, TemplateComponent, TemplateVariableSlot } from '@/types';
import { apiClient } from '@/lib/api';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import {
  getAutomateDefaultParamsForTemplate,
  inferSalonTemplateSlots,
} from '@/components/salon/shared/salonTemplateAutoFill';
import {
  WorkflowNodeData,
  WorkflowNodeConfig,
  InteractiveButtonConfig,
  ListRowConfig,
  SwitchRouteConfig,
  CustomEventDefinition,
  CATEGORY_SINGULAR,
  getPaletteNodesForVertical,
  getPaletteDef
} from './AutomationTypes';
import { WorkflowDiagnosticIssue } from './AutomationValidator';
import { NodeIconBadge } from './NodeIconBadge';
import { VariablePickerPopover } from './VariablePickerPopover';
import { AlertCircle, Check, X, Copy, Trash2, Plus } from 'lucide-react';
import styles from './AutomationStudio.module.css';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';

export interface ApprovedTemplateOption {
  name: string;
  displayName?: string;
  language: string;
  category?: string;
  status?: 'APPROVED' | 'PENDING' | 'REJECTED' | 'PAUSED' | 'DISABLED';
  bodyVariableCount?: number;
  components?: TemplateComponent[];
  variableSlots?: TemplateVariableSlot[];
  defaultTriggerEvent?: string;
  plainTextBody?: string;
}

export interface WorkspaceAgentOption {
  _id: string;
  name: string;
  role?: string;
}

export interface BroadcastGroupOption {
  _id: string;
  name: string;
  type?: string;
  memberCount?: number;
}

interface NodeInspectorPanelProps {
  node: WorkflowNodeData;
  tenant: Tenant | null;
  activeVertical?: string | null;
  activeTriggerContext?: { eventType: string; label: string } | null;
  activeWorkflow?: { id?: string | null; hookSecret?: string | null } | null;
  nodeDiagnostic?: WorkflowDiagnosticIssue;
  templates?: ApprovedTemplateOption[];
  tenantTags?: string[];
  tenantAgents?: WorkspaceAgentOption[];
  broadcastGroups?: BroadcastGroupOption[];
  customEvents?: CustomEventDefinition[];
  onCreateTemplateForTrigger?: (
    nodeId: string,
    triggerCtx: { eventType: string; label: string } | null
  ) => void;
  onChangeNode: (updated: WorkflowNodeData) => void;
  onDuplicateNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onClose: () => void;
}

const INSPECTOR_SPRING = { type: 'spring' as const, stiffness: 440, damping: 38, mass: 0.85 };

export const NodeInspectorPanel: React.FC<NodeInspectorPanelProps> = ({
  node,
  tenant,
  activeVertical,
  activeTriggerContext = null,
  activeWorkflow,
  nodeDiagnostic,
  templates: templatesProp,
  tenantTags: tenantTagsProp,
  tenantAgents: tenantAgentsProp,
  broadcastGroups: broadcastGroupsProp,
  customEvents: customEventsProp,
  onCreateTemplateForTrigger,
  onChangeNode,
  onDuplicateNode,
  onDeleteNode,
  onClose
}) => {
  const [fetchedTemplates, setFetchedTemplates] = useState<ApprovedTemplateOption[]>([]);
  const [fetchedTags, setFetchedTags] = useState<string[]>([]);
  const [fetchedAgents, setFetchedAgents] = useState<WorkspaceAgentOption[]>([]);
  const [fetchedBroadcastGroups, setFetchedBroadcastGroups] = useState<BroadcastGroupOption[]>([]);
  const [fetchedCustomEvents, setFetchedCustomEvents] = useState<CustomEventDefinition[]>([]);

  const templates = templatesProp ?? fetchedTemplates;
  const tenantTags = tenantTagsProp ?? fetchedTags;
  const tenantAgents = tenantAgentsProp ?? fetchedAgents;
  const broadcastGroups = broadcastGroupsProp ?? fetchedBroadcastGroups;
  const customEvents = customEventsProp ?? fetchedCustomEvents;

  useEffect(() => {
    if (!tenant) return;
    const needsTemplates = templatesProp === undefined;
    const needsTags = tenantTagsProp === undefined;
    const needsAgents = tenantAgentsProp === undefined;
    const needsGroups = broadcastGroupsProp === undefined;
    const needsEvents = customEventsProp === undefined;
    if (!needsTemplates && !needsTags && !needsAgents && !needsGroups && !needsEvents) return;

    let active = true;

    if (needsTemplates) {
      apiClient(`/api/tenants/${tenant.slug}/templates?status=APPROVED`)
        .then((res) => {
          if (!active) return;
          const list: Array<{ name: string; language?: string; category?: string }> = Array.isArray(
            res.templates
          )
            ? res.templates
            : [];
          setFetchedTemplates(
            list.map((t) => ({
              name: t.name,
              language: t.language || 'en',
              category: t.category
            }))
          );
        })
        .catch(() => {
          if (active) setFetchedTemplates([]);
        });
    }

    if (needsTags) {
      apiClient(`/api/customers/tags?tenantId=${tenant.id}`)
        .then((res) => {
          if (!active) return;
          const raw: Array<string | { name?: string }> = Array.isArray(res.tags) ? res.tags : [];
          setFetchedTags(
            raw.map((t) => (typeof t === 'string' ? t : t.name || '')).filter(Boolean)
          );
        })
        .catch(() => {
          if (active) setFetchedTags([]);
        });
    }

    if (needsAgents) {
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
          setFetchedAgents(
            raw
              .filter((a) => (a._id || a.id) && a.name)
              .map((a) => ({ _id: String(a._id || a.id), name: String(a.name), role: a.role }))
          );
        })
        .catch(() => {
          if (active) setFetchedAgents([]);
        });
    }

    if (needsGroups) {
      apiClient('/api/broadcast-groups')
        .then((res) => {
          if (!active) return;
          const raw: Array<{ _id?: string; name?: string; type?: string; memberCount?: number }> =
            Array.isArray(res.groups) ? res.groups : [];
          setFetchedBroadcastGroups(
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
          if (active) setFetchedBroadcastGroups([]);
        });
    }

    if (needsEvents) {
      apiClient('/api/custom-events')
        .then((res) => {
          if (!active) return;
          setFetchedCustomEvents(Array.isArray(res.events) ? res.events : []);
        })
        .catch(() => {
          if (active) setFetchedCustomEvents([]);
        });
    }

    return () => {
      active = false;
    };
  }, [tenant, templatesProp, tenantTagsProp, tenantAgentsProp, broadcastGroupsProp, customEventsProp]);

  const setConfig = (patch: Partial<WorkflowNodeConfig>) => {
    onChangeNode({
      ...node,
      config: {
        ...(node.config || {}),
        ...patch
      }
    });
  };

  const insertVariable = (fieldKey: string, token: string) => {
    const existing = String(node.config?.[fieldKey] || '');
    setConfig({ [fieldKey]: `${existing}${existing && !existing.endsWith(' ') ? ' ' : ''}${token}` });
  };

  const [copiedHookField, setCopiedHookField] = useState<'secret' | 'url' | null>(null);
  const def = getPaletteDef(node.type, tenant?.vertical);
  const isSalonVertical = tenant?.vertical === 'salon';
  const verticalTriggers = getPaletteNodesForVertical(tenant?.vertical).filter(
    (p) => p.category === 'trigger'
  );
  const cfg = node.config || {};
  const inputCls =
    'w-full px-3 py-2 text-[12.5px] rounded-xl bg-white/90 dark:bg-[#141418]/90 border border-slate-200/90 dark:border-white/[0.12] text-slate-900 dark:text-zinc-100 outline-none focus:border-slate-400 dark:focus:border-white/25 transition';
  const labelCls = 'block text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400 mb-1.5';

  return (
    <motion.aside
      initial={{ x: 340, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 340, opacity: 0 }}
      transition={INSPECTOR_SPRING}
      onPointerDown={(e) => e.stopPropagation()}
      className={`fixed md:absolute top-16 md:top-3 right-3 bottom-3 w-[340px] max-w-[calc(100vw-1.5rem)] z-30 rounded-3xl flex flex-col overflow-hidden salon-tahoe-drawer-glass`}
    >
      {/* Inspector Header (Desktop controls grouped cleanly at top) */}
      <div className="px-4 pt-4 pb-3 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <NodeIconBadge type={node.type} size="md" />
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold text-slate-900 dark:text-white leading-tight break-words">
              {def.label}
            </h3>
            <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
              {CATEGORY_SINGULAR[node.category] || 'Step'} Configuration
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onDuplicateNode(node.id)}
            aria-label="Duplicate node"
            data-tahoe-tooltip="Duplicate node"
            className="w-7 h-7 rounded-xl flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteNode(node.id)}
            aria-label="Delete node"
            data-tahoe-tooltip="Delete node"
            className="w-7 h-7 rounded-xl flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            data-tahoe-tooltip="Close inspector"
            className="w-7 h-7 rounded-xl flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className={`flex-1 overflow-y-auto px-4 pb-5 space-y-4 ${styles.customScroll}`}>
        {nodeDiagnostic && (
          <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium leading-snug flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>{nodeDiagnostic.message}</span>
          </div>
        )}

        {node.category === 'trigger' && (
          <div>
            <label className={labelCls}>Trigger Type</label>
            <SalonSelect
              hoverHighlightTone="default"
              aria-label="Trigger Type"
              value={node.type}
              onValueChange={(nextType) => {
                const nextDef = getPaletteDef(nextType, tenant?.vertical);
                onChangeNode({
                  ...node,
                  type: nextDef.type,
                  category: 'trigger',
                  label: nextDef.label,
                  config: JSON.parse(JSON.stringify(nextDef.defaultConfig)),
                });
              }}
              className={inputCls}
            >
              {verticalTriggers.map((tDef) => (
                <option key={tDef.type} value={tDef.type}>
                  {tDef.label}
                </option>
              ))}
            </SalonSelect>
          </div>
        )}

        <div>
          <label className={labelCls}>Step Name</label>
          <input
            type="text"
            value={node.label}
            onChange={(e) => onChangeNode({ ...node, label: e.target.value })}
            className={inputCls}
            placeholder="Step title shown on canvas"
          />
        </div>

        {/* TRIGGERS */}
        {node.type === 'trigger_ctwa' && (
          <>
            <div>
              <label className={labelCls}>Ad Campaign Filter</label>
              <input
                type="text"
                value={cfg.campaign || ''}
                onChange={(e) => setConfig({ campaign: e.target.value })}
                placeholder="All Campaigns or partial campaign name"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Specific Meta Ad ID (optional)</label>
              <input
                type="text"
                value={cfg.adId || ''}
                onChange={(e) => setConfig({ adId: e.target.value })}
                placeholder="e.g. 120214598234"
                className={inputCls}
              />
            </div>
          </>
        )}

        {node.type === 'trigger_inactive' && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Silent Hours</label>
                <input
                  type="number"
                  min={1}
                  value={cfg.inactiveHours ?? 24}
                  onChange={(e) => setConfig({ inactiveHours: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Cooldown (Days)</label>
                <input
                  type="number"
                  min={1}
                  value={cfg.cooldownDays ?? 7}
                  onChange={(e) => setConfig({ cooldownDays: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Only Contacts With Label (optional)</label>
              <input
                type="text"
                value={cfg.requiredTag || ''}
                onChange={(e) => setConfig({ requiredTag: e.target.value })}
                placeholder="e.g. inquiry"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Exclude Contacts With Label</label>
              <input
                type="text"
                value={cfg.excludeTag || ''}
                onChange={(e) => setConfig({ excludeTag: e.target.value })}
                placeholder="e.g. won, opted-out"
                className={inputCls}
              />
            </div>
          </>
        )}

        {node.type === 'trigger_keyword' && (
          <>
            <div>
              <label className={labelCls}>Match Rule</label>
              <SalonSelect hoverHighlightTone="default"
                value={cfg.matchMode || 'contains'}
                onChange={(e) => setConfig({ matchMode: e.target.value })}
                className={inputCls}
              >
                <option value="contains">Contains Phrase</option>
                <option value="word">Whole Word Match</option>
                <option value="starts_with">Starts With Phrase</option>
                <option value="exact">Exact Match</option>
              </SalonSelect>
            </div>
            <div>
              <label className={labelCls}>Keywords (comma-separated)</label>
              <textarea
                rows={3}
                value={cfg.keywords || ''}
                onChange={(e) => setConfig({ keywords: e.target.value })}
                placeholder="price, fee, consultation, cost"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Exclude Phrases (comma-separated)</label>
              <input
                type="text"
                value={cfg.excludeKeywords || ''}
                onChange={(e) => setConfig({ excludeKeywords: e.target.value })}
                placeholder="stop, unsubscribe, test"
                className={inputCls}
              />
            </div>
            <div
              onClick={() => setConfig({ caseSensitive: !Boolean(cfg.caseSensitive) })}
              className="flex items-center justify-between gap-2 text-[12px] text-slate-700 dark:text-zinc-300 cursor-pointer select-none py-0.5"
            >
              <span>Case-sensitive matching</span>
              <TahoeSwitch
                checked={Boolean(cfg.caseSensitive)}
                onChange={(next) => setConfig({ caseSensitive: next })}
                label="Case-sensitive matching"
                size="mini"
                accent="emerald"
              />
            </div>
          </>
        )}

        {node.type === 'trigger_message' && (
          <div>
            <label className={labelCls}>Trigger Scope</label>
            <SalonSegmentedControl
              layoutId="automate-inspector-trigger-scope"
              ariaLabel="Trigger scope"
              compact={false}
              equalWidth
              className="w-full"
              value={cfg.onlyFirstMessage === false ? 'every' : 'first'}
              onChange={(val) => setConfig({ onlyFirstMessage: val !== 'every' })}
              options={[
                { value: 'first', label: 'First Inbound' },
                { value: 'every', label: 'Every Message' }
              ]}
            />
          </div>
        )}

        {node.type === 'trigger_interactive_reply' && (
          <div>
            <label className={labelCls}>Expected Button / List IDs (comma-separated)</label>
            <input
              type="text"
              value={cfg.replyIds || ''}
              onChange={(e) => setConfig({ replyIds: e.target.value })}
              placeholder="btn_book, btn_pricing (blank for any interactive reply)"
              className={inputCls}
            />
            <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
              Matches button IDs, list row IDs, or exact button labels tapped by the customer.
            </p>
          </div>
        )}

        {node.type === 'trigger_new_contact' && (
          <div>
            <label className={labelCls}>Contact Creation Source</label>
            <SalonSelect
              hoverHighlightTone="default"
              aria-label="Contact Creation Source"
              value={cfg.sourceChannel || 'all'}
              onValueChange={(val) => setConfig({ sourceChannel: val })}
              className={inputCls}
            >
              <option value="all">All Sources</option>
              <option value="whatsapp">WhatsApp First Inbound</option>
              <option value="manual">Manual CRM Creation</option>
              <option value="web">Website Chat Widget</option>
              <option value="csv">CSV Import</option>
            </SalonSelect>
          </div>
        )}

        {node.type === 'trigger_conversation_assigned' && (
          <div className="space-y-3">
            {tenantAgents.length > 0 && (
              <div>
                <label className={labelCls}>Filter Assigned Teammate (Optional)</label>
                <SalonSelect
                  hoverHighlightTone="default"
                  aria-label="Filter Assigned Teammate"
                  value={cfg.assignedTo || ''}
                  onValueChange={(val) => setConfig({ assignedTo: val })}
                  className={inputCls}
                >
                  <option value="">Any Teammate</option>
                  {tenantAgents.map((agent) => (
                    <option key={agent._id} value={agent._id}>
                      {agent.name}
                    </option>
                  ))}
                </SalonSelect>
              </div>
            )}
            <div>
              <label className={labelCls}>Filter Team Queue (Optional)</label>
              <input
                type="text"
                value={cfg.chatQueue || ''}
                onChange={(e) => setConfig({ chatQueue: e.target.value })}
                placeholder="Blank for any queue (e.g. sales_desk)"
                className={inputCls}
              />
            </div>
          </div>
        )}

        {node.type === 'trigger_tag_added' && (
          <div>
            <label className={labelCls}>Required Label Name</label>
            <input
              type="text"
              value={cfg.tagName || ''}
              onChange={(e) => setConfig({ tagName: e.target.value })}
              placeholder="e.g. hot-lead (blank for any label)"
              className={inputCls}
            />
            {tenantTags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {tenantTags.slice(0, 8).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setConfig({ tagName: tag })}
                    className="px-2 py-1 text-[11px] font-medium rounded-lg bg-black/5 dark:bg-white/10 text-slate-700 dark:text-zinc-200 hover:bg-[#008069]/15 cursor-pointer"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {node.type === 'trigger_payment' && (
          <div>
            <label className={labelCls}>Minimum Amount (INR)</label>
            <input
              type="number"
              min={0}
              value={cfg.minAmount ?? 0}
              onChange={(e) => setConfig({ minAmount: Number(e.target.value) })}
              className={inputCls}
            />
          </div>
        )}

        {node.type === 'trigger_manual' && (
          <div className="p-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] text-[12px] text-slate-600 dark:text-zinc-300 leading-relaxed">
            Runs whenever a team member launches this workflow from the Contacts bulk bar or directly inside a customer Chats sidebar.
          </div>
        )}

        {(node.type === 'trigger_repeat_weekly' || node.type === 'repeat_weekly') && (
          <div className="space-y-3">
            <div>
              <label className={labelCls}>Weekdays</label>
              <div className="grid grid-cols-7 gap-1">
                {[
                  { d: 0, lbl: 'Sun' },
                  { d: 1, lbl: 'Mon' },
                  { d: 2, lbl: 'Tue' },
                  { d: 3, lbl: 'Wed' },
                  { d: 4, lbl: 'Thu' },
                  { d: 5, lbl: 'Fri' },
                  { d: 6, lbl: 'Sat' }
                ].map((item) => {
                  const activeDays = Array.isArray(cfg.weekdays) ? cfg.weekdays : [1, 3, 5];
                  const isOn = activeDays.includes(item.d);
                  return (
                    <button
                      key={item.d}
                      type="button"
                      onClick={() => {
                        const next = isOn
                          ? activeDays.filter((x) => x !== item.d)
                          : [...activeDays, item.d].sort((a, b) => a - b);
                        setConfig({ weekdays: next });
                      }}
                      className={`h-7 rounded-lg text-[10.5px] font-semibold cursor-pointer transition ${
                        isOn
                          ? 'bg-[#008069] text-white'
                          : 'bg-black/5 dark:bg-white/10 text-slate-600 dark:text-zinc-400'
                      }`}
                    >
                      {item.lbl}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Run Time</label>
                <SalonTimePicker
                  value={cfg.timeHHMM || '10:00'}
                  onChange={(e) => setConfig({ timeHHMM: e.target.value })}
                  className={inputCls}
                  aria-label="Weekly schedule time"
                />
              </div>
              <div>
                <label className={labelCls}>Timezone</label>
                <SalonSelect
                  hoverHighlightTone="default"
                  value={cfg.timezone || 'Asia/Kolkata'}
                  onChange={(e) => setConfig({ timezone: e.target.value })}
                  className={inputCls}
                >
                  {[
                    'Asia/Kolkata',
                    'Asia/Dubai',
                    'Asia/Singapore',
                    'Europe/London',
                    'America/New_York',
                    'America/Los_Angeles',
                    'UTC',
                    ...(cfg.timezone &&
                    ![
                      'Asia/Kolkata',
                      'Asia/Dubai',
                      'Asia/Singapore',
                      'Europe/London',
                      'America/New_York',
                      'America/Los_Angeles',
                      'UTC'
                    ].includes(cfg.timezone)
                      ? [cfg.timezone]
                      : [])
                  ].map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </SalonSelect>
              </div>
            </div>

            <div>
              <label className={labelCls}>Broadcast Group Filter (optional)</label>
              {broadcastGroups.length > 0 ? (
                <SalonSelect
                  hoverHighlightTone="default"
                  value={cfg.broadcastGroupId || ''}
                  onChange={(e) => setConfig({ broadcastGroupId: e.target.value })}
                  className={inputCls}
                >
                  <option value="">All Matching Contacts</option>
                  {broadcastGroups.map((g) => (
                    <option key={g._id} value={g._id}>
                      {g.name}
                    </option>
                  ))}
                </SalonSelect>
              ) : (
                <input
                  type="text"
                  value={cfg.broadcastGroupId || ''}
                  onChange={(e) => setConfig({ broadcastGroupId: e.target.value })}
                  placeholder="Optional Broadcast Group ID"
                  className={inputCls}
                />
              )}
            </div>

            <div>
              <label className={labelCls}>Tag Filter (optional, comma-separated)</label>
              <input
                type="text"
                value={cfg.tagFilter || ''}
                onChange={(e) => setConfig({ tagFilter: e.target.value })}
                placeholder="e.g. vip, follow-up"
                className={inputCls}
              />
              {tenantTags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tenantTags.slice(0, 8).map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        const existing = String(cfg.tagFilter || '')
                          .split(',')
                          .map((t) => t.trim())
                          .filter(Boolean);
                        if (!existing.includes(tag)) {
                          setConfig({ tagFilter: [...existing, tag].join(', ') });
                        }
                      }}
                      className="px-2 py-1 text-[11px] font-medium rounded-lg bg-black/5 dark:bg-white/10 text-slate-700 dark:text-zinc-200 hover:bg-[#008069]/15 cursor-pointer"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {(node.type === 'trigger_custom_event' || node.type === 'custom_event') && (
          <div className="space-y-3">
            {customEvents.length > 0 && (
              <div>
                <label className={labelCls}>Registered Custom Event</label>
                <SalonSelect
                  hoverHighlightTone="default"
                  value={
                    customEvents.some((ev) => ev.key === cfg.customEventKey)
                      ? cfg.customEventKey || ''
                      : ''
                  }
                  onChange={(e) => {
                    if (e.target.value) setConfig({ customEventKey: e.target.value });
                  }}
                  className={inputCls}
                >
                  <option value="">Choose from registry</option>
                  {customEvents.map((ev) => (
                    <option key={ev._id} value={ev.key}>
                      {ev.name} ({ev.key})
                    </option>
                  ))}
                </SalonSelect>
              </div>
            )}
            <div>
              <label className={labelCls}>Custom Event Key</label>
              <input
                type="text"
                value={cfg.customEventKey || ''}
                onChange={(e) => setConfig({ customEventKey: e.target.value })}
                placeholder="e.g. consultation_completed"
                className={`${inputCls} font-mono`}
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
                Starts automatically whenever this key is fired via API, Custom Events Registry, or another workflow.
              </p>
            </div>
          </div>
        )}

        {(node.type === 'appointment_booked' ||
          node.type === 'appointment_noshow' ||
          node.type === 'appointment_completed' ||
          node.type === 'low_stock' ||
          node.type === 'claim_overdue') && (
          <div className="space-y-3">
            <div>
              <label className={labelCls}>Branch Filter (optional)</label>
              <input
                type="text"
                value={cfg.branchId || ''}
                onChange={(e) => setConfig({ branchId: e.target.value })}
                placeholder="Leave blank or enter all for every branch"
                className={inputCls}
              />
            </div>
            {(node.type === 'appointment_booked' ||
              node.type === 'appointment_noshow' ||
              node.type === 'appointment_completed') && (
              <>
                <div>
                  <label className={labelCls}>
                    {isSalonVertical
                      ? 'Stylist / Therapist Filter (optional)'
                      : 'Doctor / Specialist Filter (optional)'}
                  </label>
                  <input
                    type="text"
                    value={cfg.doctorName || ''}
                    onChange={(e) => setConfig({ doctorName: e.target.value })}
                    placeholder={
                      isSalonVertical
                        ? 'e.g. Zoya Khan (blank for any)'
                        : 'e.g. Dr. Mehta (blank for any)'
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Service Category (optional)</label>
                  <input
                    type="text"
                    value={cfg.serviceCategory || ''}
                    onChange={(e) => setConfig({ serviceCategory: e.target.value })}
                    placeholder={
                      isSalonVertical
                        ? 'e.g. Hair Color, Keratin'
                        : 'e.g. Root Canal, Consultation'
                    }
                    className={inputCls}
                  />
                </div>
              </>
            )}
            {node.type === 'low_stock' && (
              <div>
                <label className={labelCls}>Minimum Stock Ratio (0.1 – 1.0)</label>
                <input
                  type="number"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={cfg.minStockRatio ?? 0.25}
                  onChange={(e) => setConfig({ minStockRatio: Number(e.target.value) })}
                  className={`${inputCls} tabular-nums`}
                />
              </div>
            )}
            {node.type === 'claim_overdue' && (
              <div>
                <label className={labelCls}>Overdue Threshold (Days)</label>
                <input
                  type="number"
                  min={1}
                  value={cfg.thresholdDays ?? 30}
                  onChange={(e) => setConfig({ thresholdDays: Number(e.target.value) })}
                  className={`${inputCls} tabular-nums`}
                />
              </div>
            )}
          </div>
        )}

        {node.category === 'trigger' && node.type !== 'trigger_manual' && (
          <div
            onClick={() => setConfig({ preventReentryWhileActive: !Boolean(cfg.preventReentryWhileActive) })}
            className="flex items-center justify-between gap-2 text-[12px] text-slate-700 dark:text-zinc-300 cursor-pointer select-none pt-1"
          >
            <span>Skip if contact already has an active run</span>
            <TahoeSwitch
              checked={Boolean(cfg.preventReentryWhileActive)}
              onChange={(next) => setConfig({ preventReentryWhileActive: next })}
              label="Skip if contact already has an active run"
              size="mini"
              accent="emerald"
            />
          </div>
        )}

        {/* MESSAGING & AI */}
        {node.type === 'send_text' && (
          <>
            <div>
              <label className={labelCls}>WhatsApp Message Text</label>
              <textarea
                rows={4}
                value={cfg.message || ''}
                onChange={(e) => setConfig({ message: e.target.value })}
                placeholder="Write a personalized WhatsApp message"
                className={inputCls}
              />
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {['{{name}}', '{{first_name}}', '{{phone}}', '{{email}}'].map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() => insertVariable('message', tok)}
                    className="px-2 py-1 text-[11px] font-medium rounded-lg bg-black/5 dark:bg-white/10 text-slate-700 dark:text-zinc-300 hover:bg-[#008069]/15 cursor-pointer"
                  >
                    {tok}
                  </button>
                ))}
                <VariablePickerPopover tenantId={tenant?.id} onInsert={(tok) => insertVariable('message', tok)} />
              </div>
            </div>
            {tenant?.channels && tenant.channels.length > 0 && (
              <div>
                <label className={labelCls}>Dispatch Line</label>
                <SalonSelect hoverHighlightTone="default"
                  value={cfg.channelId || ''}
                  onChange={(e) => setConfig({ channelId: e.target.value })}
                  className={inputCls}
                >
                  <option value="">Workspace Default Line</option>
                  {tenant.channels.map((ch) => (
                    <option key={ch.channelId} value={ch.channelId}>
                      {ch.label} ({ch.displayPhoneNumber})
                    </option>
                  ))}
                </SalonSelect>
              </div>
            )}
            <div>
              <label className={labelCls}>24h Closed Fallback Template (optional)</label>
              {templates.length > 0 ? (
                <SalonSelect hoverHighlightTone="default"
                  value={cfg.fallbackTemplateName || ''}
                  onChange={(e) => {
                    const picked = templates.find((t) => t.name === e.target.value);
                    setConfig({
                      fallbackTemplateName: e.target.value,
                      fallbackTemplateLanguage: picked?.language || 'en'
                    });
                  }}
                  className={inputCls}
                >
                  <option value="">None (send only if 24h open)</option>
                  {templates.map((t) => (
                    <option key={t.name} value={t.name}>
                      {t.name} ({t.language})
                    </option>
                  ))}
                </SalonSelect>
              ) : (
                <input
                  type="text"
                  value={cfg.fallbackTemplateName || ''}
                  onChange={(e) => setConfig({ fallbackTemplateName: e.target.value })}
                  placeholder="Optional approved template name"
                  className={inputCls}
                />
              )}
            </div>
          </>
        )}

        {node.type === 'send_media' && (
          <>
            <div>
              <label className={labelCls}>Attachment Format</label>
              <SalonSelect hoverHighlightTone="default"
                value={cfg.mediaType || 'image'}
                onChange={(e) => setConfig({ mediaType: e.target.value })}
                className={inputCls}
              >
                <option value="image">Image (JPG / PNG)</option>
                <option value="video">Video (MP4)</option>
                <option value="document">Document (PDF Brochure)</option>
              </SalonSelect>
            </div>
            <div>
              <label className={labelCls}>Hosted Media URL</label>
              <input
                type="url"
                value={cfg.mediaUrl || ''}
                onChange={(e) => setConfig({ mediaUrl: e.target.value })}
                placeholder="https://cdn.example.com/brochure.pdf"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Caption</label>
              <textarea
                rows={2}
                value={cfg.caption || ''}
                onChange={(e) => setConfig({ caption: e.target.value })}
                placeholder="Optional caption below media"
                className={inputCls}
              />
            </div>
          </>
        )}

        {node.type === 'send_template' && (() => {
          const isSalonVertical = activeVertical === 'salon' || tenant?.vertical === 'salon';
          const selectedTplObj = templates.find((t) => t.name === cfg.templateName) || null;
          const inferredSlots =
            isSalonVertical && selectedTplObj
              ? inferSalonTemplateSlots({
                  name: selectedTplObj.name,
                  category: (selectedTplObj.category as 'UTILITY' | 'MARKETING' | 'AUTHENTICATION') || 'UTILITY',
                  components: selectedTplObj.components || [],
                  bodyVariableCount: selectedTplObj.bodyVariableCount || 0,
                  variableSlots: selectedTplObj.variableSlots,
                })
              : [];
          const bodyPreviewText =
            selectedTplObj?.components?.find((c) => c.type === 'BODY')?.text ||
            selectedTplObj?.plainTextBody ||
            '';
          const currentParams: string[] =
            Array.isArray(cfg.templateParams) && cfg.templateParams.length > 0
              ? cfg.templateParams
              : inferredSlots.length > 0
              ? inferredSlots.map((s) => s.automateToken)
              : ['{{name}}'];
          const isPendingApproval = selectedTplObj?.status === 'PENDING';

          return (
            <>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400">
                    Meta Template
                  </label>
                  {isSalonVertical && onCreateTemplateForTrigger && (
                    <button
                      type="button"
                      onClick={() => onCreateTemplateForTrigger(node.id, activeTriggerContext)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Create for Trigger</span>
                    </button>
                  )}
                </div>

                {templates.length > 0 ? (
                  <SalonSelect
                    hoverHighlightTone="default"
                    value={cfg.templateName || ''}
                    onChange={(e) => {
                      const picked = templates.find((t) => t.name === e.target.value);
                      const autoParams =
                        isSalonVertical && picked
                          ? getAutomateDefaultParamsForTemplate({
                              name: picked.name,
                              category:
                                (picked.category as 'UTILITY' | 'MARKETING' | 'AUTHENTICATION') ||
                                'UTILITY',
                              components: picked.components || [],
                              bodyVariableCount: picked.bodyVariableCount || 0,
                              variableSlots: picked.variableSlots,
                            })
                          : [];
                      setConfig({
                        templateName: e.target.value,
                        language: picked?.language || cfg.language || 'en',
                        ...(autoParams.length > 0 ? { templateParams: autoParams } : {}),
                      });
                    }}
                    className={inputCls}
                  >
                    <option value="">Select template</option>
                    {templates.map((t) => (
                      <option key={t.name} value={t.name}>
                        {t.displayName || t.name} ({t.language})
                        {t.status === 'PENDING' ? ' · Pending Meta Approval' : ''}
                      </option>
                    ))}
                  </SalonSelect>
                ) : (
                  <input
                    type="text"
                    value={cfg.templateName || ''}
                    onChange={(e) => setConfig({ templateName: e.target.value })}
                    placeholder="Exact Meta template name"
                    className={inputCls}
                  />
                )}

                {isPendingApproval && (
                  <div className="mt-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[10.5px] text-amber-800 dark:text-amber-300 leading-snug">
                    <span className="font-semibold">Pending Meta Approval:</span> Bound to this trigger now; built-in Salon lifecycle fallback stays active until Meta approves it.
                  </div>
                )}

                {isSalonVertical && bodyPreviewText && (
                  <div className="mt-2 p-2.5 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 text-[11px] text-slate-600 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                    {bodyPreviewText}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400">
                    Template Variables ({currentParams.length})
                  </label>
                  {currentParams.length < 10 && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfig({ templateParams: [...currentParams, ''] });
                      }}
                      className="flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Param</span>
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {currentParams.map((param, pIdx) => {
                    const slotInfo = inferredSlots.find((s) => s.index === pIdx + 1);
                    return (
                      <div key={pIdx} className="space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums truncate">
                            {slotInfo ? `{{${pIdx + 1}}} · ${slotInfo.label}` : `Variable {{${pIdx + 1}}}`}
                          </span>
                          <VariablePickerPopover
                            tenantId={tenant?.id}
                            activeVertical={activeVertical || tenant?.vertical}
                            onInsert={(token) => {
                              const next = [...currentParams];
                              next[pIdx] = token;
                              setConfig({ templateParams: next });
                            }}
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={param}
                            onChange={(e) => {
                              const prev = [...currentParams];
                              prev[pIdx] = e.target.value;
                              setConfig({ templateParams: prev });
                            }}
                            placeholder={slotInfo?.automateToken || `Variable {{${pIdx + 1}}}`}
                            className={inputCls}
                          />
                          {pIdx > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setConfig({
                                  templateParams: currentParams.filter((_, idx) => idx !== pIdx),
                                });
                              }}
                              aria-label={`Remove variable ${pIdx + 1}`}
                              data-tahoe-tooltip="Remove variable"
                              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          );
        })()}

        {node.type === 'send_interactive' && (
          <>
            <div>
              <label className={labelCls}>Header Text (optional)</label>
              <input
                type="text"
                value={cfg.headerText || ''}
                onChange={(e) => setConfig({ headerText: e.target.value })}
                placeholder="Welcome header"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Message Body</label>
              <textarea
                rows={3}
                value={cfg.bodyText || ''}
                onChange={(e) => setConfig({ bodyText: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Footer Text (optional)</label>
              <input
                type="text"
                value={cfg.footerText || ''}
                onChange={(e) => setConfig({ footerText: e.target.value })}
                placeholder="Tap one option below"
                className={inputCls}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400">
                  Quick Reply Buttons (max 3)
                </label>
                {(!Array.isArray(cfg.buttons) || cfg.buttons.length < 3) && (
                  <button
                    type="button"
                    onClick={() => {
                      const prev = Array.isArray(cfg.buttons) ? cfg.buttons : [];
                      setConfig({
                        buttons: [
                          ...prev,
                          { id: `btn_${prev.length}`, title: `Option ${prev.length + 1}` }
                        ]
                      });
                    }}
                    className="flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Button</span>
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {(Array.isArray(cfg.buttons) ? cfg.buttons : []).map(
                  (btn: InteractiveButtonConfig, idx: number) => (
                    <div key={btn.id || idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        maxLength={20}
                        value={btn.title || ''}
                        onChange={(e) => {
                          const list = Array.isArray(cfg.buttons) ? cfg.buttons : [];
                          const updated = [...list];
                          updated[idx] = { ...btn, title: e.target.value };
                          setConfig({ buttons: updated });
                        }}
                        placeholder={`Button ${idx + 1} (max 20 chars)`}
                        className={inputCls}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const list = Array.isArray(cfg.buttons) ? cfg.buttons : [];
                          setConfig({ buttons: list.filter((_, i) => i !== idx) });
                        }}
                        aria-label={`Remove button ${idx + 1}`}
                        data-tahoe-tooltip="Remove button"
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )
                )}
              </div>
            </div>
          </>
        )}

        {node.type === 'send_list' && (
          <>
            <div>
              <label className={labelCls}>Message Body</label>
              <textarea
                rows={3}
                value={cfg.bodyText || ''}
                onChange={(e) => setConfig({ bodyText: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Footer Text (optional)</label>
              <input
                type="text"
                value={cfg.footerText || ''}
                onChange={(e) => setConfig({ footerText: e.target.value })}
                placeholder="Tap one option below"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Drawer Button Title</label>
              <input
                type="text"
                maxLength={20}
                value={cfg.buttonTitle || 'View Options'}
                onChange={(e) => setConfig({ buttonTitle: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Menu Section Title</label>
              <input
                type="text"
                value={cfg.sectionTitle || 'Services'}
                onChange={(e) => setConfig({ sectionTitle: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400">
                  List Items
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const prev = Array.isArray(cfg.rows) ? cfg.rows : [];
                    setConfig({
                      rows: [
                        ...prev,
                        { id: `row_${prev.length}`, title: `Service ${prev.length + 1}`, description: '' }
                      ]
                    });
                  }}
                  className="flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Item</span>
                </button>
              </div>
              <div className="space-y-2">
                {(Array.isArray(cfg.rows) ? cfg.rows : []).map((row: ListRowConfig, idx: number) => (
                  <div key={row.id || idx} className="p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={row.title || ''}
                        onChange={(e) => {
                          const list = Array.isArray(cfg.rows) ? cfg.rows : [];
                          const updated = [...list];
                          updated[idx] = { ...row, title: e.target.value };
                          setConfig({ rows: updated });
                        }}
                        placeholder="Option title"
                        className={inputCls}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const list = Array.isArray(cfg.rows) ? cfg.rows : [];
                          setConfig({ rows: list.filter((_, i) => i !== idx) });
                        }}
                        aria-label={`Remove item ${idx + 1}`}
                        data-tahoe-tooltip="Remove item"
                        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={row.description || ''}
                      onChange={(e) => {
                        const list = Array.isArray(cfg.rows) ? cfg.rows : [];
                        const updated = [...list];
                        updated[idx] = { ...row, description: e.target.value };
                        setConfig({ rows: updated });
                      }}
                      placeholder="Short description"
                      className={inputCls}
                    />
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {(node.type === 'ai_response' || node.type === 'ai_reply') && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>AI Model</label>
                <SalonSelect hoverHighlightTone="default"
                  value={cfg.model || 'llama-3.3-70b-versatile'}
                  onChange={(e) => setConfig({ model: e.target.value })}
                  className={inputCls}
                >
                  <option value="llama-3.3-70b-versatile">Llama 3.3 70B</option>
                  <option value="llama-3.1-8b-instant">Llama 3.1 8B Fast</option>
                  <option value="gpt-4o-mini">OpenAI GPT-4o Mini</option>
                </SalonSelect>
              </div>
              <div>
                <label className={labelCls}>Max Tokens</label>
                <input
                  type="number"
                  min={50}
                  max={1024}
                  value={cfg.maxTokens ?? 300}
                  onChange={(e) => setConfig({ maxTokens: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400">
                  Creativity (Temperature)
                </label>
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300 tabular-nums">
                  {Number(cfg.temperature ?? 0.4).toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={Number(cfg.temperature ?? 0.4)}
                onChange={(e) => setConfig({ temperature: Number(e.target.value) })}
                className="w-full accent-[#008069]"
              />
            </div>
            <div>
              <label className={labelCls}>AI System Instructions</label>
              <textarea
                rows={4}
                value={cfg.systemPrompt || ''}
                onChange={(e) => setConfig({ systemPrompt: e.target.value })}
                placeholder="Instructions for how the AI concierge should reply in this step"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Step Knowledge Context (optional)</label>
              <textarea
                rows={2}
                value={cfg.knowledgeOverride || ''}
                onChange={(e) => setConfig({ knowledgeOverride: e.target.value })}
                placeholder="Temporary pricing or offer notes for this step"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Fallback Text (if AI disabled or rate-limited)</label>
              <textarea
                rows={2}
                value={cfg.fallbackText || ''}
                onChange={(e) => setConfig({ fallbackText: e.target.value })}
                className={inputCls}
              />
            </div>
          </>
        )}

        {/* LOGIC & TIMING */}
        {node.type === 'condition' && (
          <>
            <div>
              <label className={labelCls}>Evaluation Rule</label>
              <SalonSelect hoverHighlightTone="default"
                value={cfg.conditionRule || 'advance_paid'}
                onChange={(e) => {
                  const nextRule = e.target.value;
                  if (nextRule === 'time_of_day') {
                    setConfig({
                      conditionRule: 'time_of_day',
                      startTime: cfg.startTime || '18:00',
                      endTime: cfg.endTime || '09:00',
                      timezone: cfg.timezone || 'Asia/Kolkata',
                      value: `${cfg.startTime || '18:00'}-${cfg.endTime || '09:00'}`
                    });
                  } else {
                    setConfig({
                      conditionRule: nextRule,
                      ...(cfg.operator ? {} : { operator: 'equals' })
                    });
                  }
                }}
                className={inputCls}
              >
                <option value="advance_paid">Advance / Razorpay Paid</option>
                <option value="window_24h">24h Customer Session Active</option>
                <option value="has_tag">Contact Has Specific Label</option>
                <option value="last_message">Inbound Message Text</option>
                <option value="leadStage">CRM Lead Stage</option>
                <option value="chatStatus">Chat Ticket Status</option>
                <option value="chatQueue">Assigned Team Queue</option>
                <option value="time_of_day">Time of Day Window</option>
                <option value="inactive_hours">Inactive Hours Threshold</option>
                <option value="customField">Contact Custom Field</option>
              </SalonSelect>
            </div>
            {cfg.conditionRule === 'time_of_day' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className={labelCls}>Start Time (24h)</label>
                    <input
                      type="text"
                      value={cfg.startTime || '18:00'}
                      onChange={(e) =>
                        setConfig({
                          startTime: e.target.value,
                          value: `${e.target.value}-${cfg.endTime || '09:00'}`
                        })
                      }
                      placeholder="18:00"
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>End Time (24h)</label>
                    <input
                      type="text"
                      value={cfg.endTime || '09:00'}
                      onChange={(e) =>
                        setConfig({
                          endTime: e.target.value,
                          value: `${cfg.startTime || '18:00'}-${e.target.value}`
                        })
                      }
                      placeholder="09:00"
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Timezone (IANA)</label>
                  <SalonSelect
                    hoverHighlightTone="default"
                    aria-label="Timezone"
                    value={cfg.timezone || 'Asia/Kolkata'}
                    onValueChange={(tz) => setConfig({ timezone: tz })}
                    className={inputCls}
                  >
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                    <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                    <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
                    <option value="Europe/London">Europe/London (GMT/BST)</option>
                    <option value="America/New_York">America/New_York (ET)</option>
                    <option value="UTC">UTC</option>
                  </SalonSelect>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Supports overnight windows such as 18:00 to 09:00 for out-of-hours replies.
                </p>
              </div>
            )}
            {cfg.conditionRule === 'has_tag' && (
              <div>
                <label className={labelCls}>Label Name</label>
                <input
                  type="text"
                  value={cfg.tagName || String(cfg.value || '')}
                  onChange={(e) => setConfig({ tagName: e.target.value, value: e.target.value })}
                  placeholder="e.g. vip"
                  className={inputCls}
                />
              </div>
            )}
            {cfg.conditionRule === 'customField' && (
              <div>
                <label className={labelCls}>Custom Field Name</label>
                <input
                  type="text"
                  value={cfg.customFieldKey || cfg.field || ''}
                  onChange={(e) => setConfig({ customFieldKey: e.target.value, field: e.target.value })}
                  placeholder="e.g. budget_range, preferred_city"
                  className={inputCls}
                />
              </div>
            )}
            {(cfg.conditionRule === 'last_message' ||
              cfg.conditionRule === 'leadStage' ||
              cfg.conditionRule === 'chatStatus' ||
              cfg.conditionRule === 'chatQueue' ||
              cfg.conditionRule === 'inactive_hours' ||
              cfg.conditionRule === 'customField') && (
              <>
                {cfg.conditionRule !== 'inactive_hours' && (
                  <div>
                    <label className={labelCls}>Operator</label>
                    <SalonSelect hoverHighlightTone="default"
                      value={cfg.operator || 'equals'}
                      onChange={(e) => setConfig({ operator: e.target.value })}
                      className={inputCls}
                    >
                      <option value="equals">Equals Exactly</option>
                      <option value="not_equals">Not Equals</option>
                      <option value="contains">Contains</option>
                      {cfg.conditionRule === 'last_message' && (
                        <option value="not_contains">Does Not Contain</option>
                      )}
                      {cfg.conditionRule === 'customField' && (
                        <option value="exists">Is Present / Non-Empty</option>
                      )}
                    </SalonSelect>
                  </div>
                )}
                <div>
                  <label className={labelCls}>
                    {cfg.conditionRule === 'inactive_hours' ? 'Hours Threshold' : 'Match Value'}
                  </label>
                  <input
                    type={cfg.conditionRule === 'inactive_hours' ? 'number' : 'text'}
                    value={String(cfg.value || '')}
                    onChange={(e) => setConfig({ value: e.target.value })}
                    placeholder={
                      cfg.conditionRule === 'leadStage'
                        ? 'qualified / won / consultation_booked'
                        : cfg.conditionRule === 'inactive_hours'
                        ? '24'
                        : 'Expected value'
                    }
                    className={inputCls}
                  />
                </div>
              </>
            )}
          </>
        )}

        {node.type === 'multi_switch' && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400">
                Keyword Branches
              </label>
              <button
                type="button"
                onClick={() => {
                  const prev = Array.isArray(cfg.routes) ? cfg.routes : [];
                  setConfig({
                    routes: [
                      ...prev,
                      { id: `route_${prev.length}`, label: `Route ${prev.length + 1}`, keyword: '' }
                    ]
                  });
                }}
                className="flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Route</span>
              </button>
            </div>
            <div className="space-y-2.5">
              {(Array.isArray(cfg.routes) ? cfg.routes : []).map(
                (r: SwitchRouteConfig, idx: number) => (
                  <div key={r.id || idx} className="p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={r.label || ''}
                        onChange={(e) => {
                          const list = Array.isArray(cfg.routes) ? cfg.routes : [];
                          const updated = [...list];
                          updated[idx] = { ...r, label: e.target.value };
                          setConfig({ routes: updated });
                        }}
                        placeholder="Port label (e.g. Pricing)"
                        className={inputCls}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const list = Array.isArray(cfg.routes) ? cfg.routes : [];
                          setConfig({ routes: list.filter((_, i) => i !== idx) });
                        }}
                        aria-label={`Remove route ${idx + 1}`}
                        data-tahoe-tooltip="Remove route"
                        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={r.keyword || ''}
                      onChange={(e) => {
                        const list = Array.isArray(cfg.routes) ? cfg.routes : [];
                        const updated = [...list];
                        updated[idx] = { ...r, keyword: e.target.value };
                        setConfig({ routes: updated });
                      }}
                    placeholder="Comma keywords: price, cost, fee"
                    className={inputCls}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {node.type === 'working_hours' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Open Time</label>
                <SalonTimePicker
                  value={cfg.startTime || '09:00'}
                  onChange={(e) => setConfig({ startTime: e.target.value })}
                  className={inputCls}
                  aria-label="Open time"
                />
              </div>
              <div>
                <label className={labelCls}>Close Time</label>
                <SalonTimePicker
                  value={cfg.endTime || '20:00'}
                  onChange={(e) => setConfig({ endTime: e.target.value })}
                  className={inputCls}
                  aria-label="Close time"
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Active Weekdays</label>
              <div className="grid grid-cols-7 gap-1">
                {[
                  { d: 0, lbl: 'S' },
                  { d: 1, lbl: 'M' },
                  { d: 2, lbl: 'T' },
                  { d: 3, lbl: 'W' },
                  { d: 4, lbl: 'T' },
                  { d: 5, lbl: 'F' },
                  { d: 6, lbl: 'S' }
                ].map((item) => {
                  const activeDays = Array.isArray(cfg.daysOfWeek)
                    ? cfg.daysOfWeek
                    : [1, 2, 3, 4, 5, 6];
                  const isOn = activeDays.includes(item.d);
                  return (
                    <button
                      key={item.d}
                      type="button"
                      onClick={() => {
                        const next = isOn
                          ? activeDays.filter((x) => x !== item.d)
                          : [...activeDays, item.d];
                        setConfig({ daysOfWeek: next });
                      }}
                      className={`h-7 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                        isOn
                          ? 'bg-[#008069] text-white'
                          : 'bg-black/5 dark:bg-white/10 text-slate-600 dark:text-zinc-400'
                      }`}
                    >
                      {item.lbl}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label className={labelCls}>Timezone</label>
              <input
                type="text"
                value={cfg.timezone || 'Asia/Kolkata'}
                onChange={(e) => setConfig({ timezone: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>
        )}

        {(node.type === 'time_delay' || node.type === 'delay') && (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={labelCls}>Duration</label>
              <input
                type="number"
                min={1}
                value={cfg.duration ?? 15}
                onChange={(e) => setConfig({ duration: Number(e.target.value) })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Unit</label>
              <SalonSelect hoverHighlightTone="default"
                value={cfg.unit || 'minutes'}
                onChange={(e) => setConfig({ unit: e.target.value })}
                className={inputCls}
              >
                <option value="seconds">Seconds</option>
                <option value="minutes">Minutes</option>
                <option value="hours">Hours</option>
                <option value="days">Days</option>
              </SalonSelect>
            </div>
          </div>
        )}

        {node.type === 'wait_reply' && (
          <>
            <div>
              <label className={labelCls}>Timeout Minutes (0 for unlimited)</label>
              <input
                type="number"
                min={0}
                value={cfg.timeoutMinutes ?? 60}
                onChange={(e) => setConfig({ timeoutMinutes: Number(e.target.value) })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Save Customer Reply Into Profile Field</label>
              <input
                type="text"
                value={cfg.saveReplyAs || ''}
                onChange={(e) => setConfig({ saveReplyAs: e.target.value })}
                placeholder="e.g. preferred_slot, budget_range"
                className={inputCls}
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
                Stores the reply on the contact custom attributes and makes {'{{your_key}}'} available to downstream nodes.
              </p>
            </div>
          </>
        )}

        {node.type === 'wait_till' && (
          <div>
            <label className={labelCls}>Target Resume Date & Time</label>
            <div className="grid grid-cols-2 gap-2">
              <SalonDatePicker
                value={String(cfg.targetDateTime || '').split('T')[0] || ''}
                onChange={(e) =>
                  setConfig({
                    targetDateTime: e.target.value
                      ? `${e.target.value}T${String(cfg.targetDateTime || '').split('T')[1] || '09:00'}`
                      : ''
                  })
                }
                className={inputCls}
                aria-label="Resume date"
              />
              <SalonTimePicker
                value={String(cfg.targetDateTime || '').split('T')[1] || '09:00'}
                onChange={(e) =>
                  setConfig({
                    targetDateTime: `${String(cfg.targetDateTime || '').split('T')[0] || new Date().toISOString().split('T')[0]}T${e.target.value}`
                  })
                }
                className={inputCls}
                aria-label="Resume time"
              />
            </div>
          </div>
        )}

        {node.type === 'stop_flow' && (
          <div className="p-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] text-[12px] text-slate-600 dark:text-zinc-300">
            Cleanly closes the active branch run and records completion in Workflow Run history.
          </div>
        )}

        {/* CRM & ACTIONS */}
        {node.type === 'add_tag' && (
          <>
            <div>
              <label className={labelCls}>Label Operation</label>
              <SalonSegmentedControl
                layoutId="automate-inspector-tag-op"
                ariaLabel="Label operation"
                compact={false}
                equalWidth
                className="w-full"
                value={cfg.action === 'remove' ? 'remove' : 'add'}
                onChange={(val) => setConfig({ action: val })}
                options={[
                  { value: 'add', label: 'Apply Label' },
                  { value: 'remove', label: 'Remove Label' }
                ]}
              />
            </div>
            <div>
              <label className={labelCls}>Label(s) (comma-separated)</label>
              <input
                type="text"
                value={cfg.tagName || ''}
                onChange={(e) => setConfig({ tagName: e.target.value })}
                placeholder="e.g. qualified-lead, vip"
                className={inputCls}
              />
              {tenantTags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tenantTags.slice(0, 8).map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setConfig({ tagName: tag })}
                      className="px-2 py-1 text-[11px] font-medium rounded-lg bg-black/5 dark:bg-white/10 text-slate-700 dark:text-zinc-200 hover:bg-[#008069]/15 cursor-pointer"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {node.type === 'remove_tag' && (
          <div>
            <label className={labelCls}>Label(s) to Remove (comma-separated)</label>
            <input
              type="text"
              value={cfg.tagName || ''}
              onChange={(e) => setConfig({ tagName: e.target.value })}
              placeholder="e.g. cold-lead, pending-followup"
              className={inputCls}
            />
            {tenantTags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {tenantTags.slice(0, 8).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setConfig({ tagName: tag })}
                    className="px-2 py-1 text-[11px] font-medium rounded-lg bg-black/5 dark:bg-white/10 text-slate-700 dark:text-zinc-200 hover:bg-[#008069]/15 cursor-pointer"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {node.type === 'update_custom_field' && (
          <div className="space-y-3">
            <div>
              <label className={labelCls}>Custom Field Key</label>
              <input
                type="text"
                value={cfg.customFieldKey || ''}
                onChange={(e) => setConfig({ customFieldKey: e.target.value })}
                placeholder="e.g. followupStatus, preferred_branch"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Field Value</label>
              <input
                type="text"
                value={cfg.customFieldValue || ''}
                onChange={(e) => setConfig({ customFieldValue: e.target.value })}
                placeholder="e.g. Mumbai or {{incomingText}}"
                className={inputCls}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {['{{name}}', '{{first_name}}', '{{incomingText}}'].map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() => insertVariable('customFieldValue', tok)}
                    className="px-2 py-1 text-[11px] font-medium rounded-lg bg-black/5 dark:bg-white/10 text-slate-700 dark:text-zinc-300 hover:bg-[#008069]/15 cursor-pointer"
                  >
                    {tok}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {node.type === 'add_to_broadcast_group' && (
          <div>
            <label className={labelCls}>Target Broadcast Group</label>
            {broadcastGroups.length > 0 ? (
              <SalonSelect
                hoverHighlightTone="default"
                value={cfg.broadcastGroupId || ''}
                onChange={(e) => setConfig({ broadcastGroupId: e.target.value })}
                className={inputCls}
              >
                <option value="">Select broadcast group</option>
                {broadcastGroups.map((g) => (
                  <option key={g._id} value={g._id}>
                    {g.name}
                    {typeof g.memberCount === 'number' ? ` (${g.memberCount})` : ''}
                  </option>
                ))}
              </SalonSelect>
            ) : (
              <input
                type="text"
                value={cfg.broadcastGroupId || ''}
                onChange={(e) => setConfig({ broadcastGroupId: e.target.value })}
                placeholder="Broadcast Group ID"
                className={`${inputCls} font-mono`}
              />
            )}
            <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
              Adds the contact into the selected static broadcast list without duplicates.
            </p>
          </div>
        )}

        {node.type === 'close_conversation' && (
          <div className="space-y-3">
            <div>
              <label className={labelCls}>Update Lead Stage (optional)</label>
              <SalonSelect
                hoverHighlightTone="default"
                value={cfg.leadStage || ''}
                onChange={(e) => setConfig({ leadStage: e.target.value })}
                className={inputCls}
              >
                <option value="">Keep Unchanged</option>
                <option value="new_lead">New Lead</option>
                <option value="qualified">Qualified</option>
                <option value="consultation_booked">Consultation Booked</option>
                <option value="proposal_sent">Proposal Sent</option>
                <option value="won">Won / Converted</option>
                <option value="lost">Lost</option>
              </SalonSelect>
            </div>
            <div>
              <label className={labelCls}>Resolution Internal Note (optional)</label>
              <textarea
                rows={3}
                value={cfg.resolutionNote || ''}
                onChange={(e) => setConfig({ resolutionNote: e.target.value })}
                placeholder="Optional internal team note logged when resolving conversation"
                className={inputCls}
              />
            </div>
          </div>
        )}

        {node.type === 'fire_custom_event' && (
          <div className="space-y-3">
            {customEvents.length > 0 && (
              <div>
                <label className={labelCls}>Registered Custom Event</label>
                <SalonSelect
                  hoverHighlightTone="default"
                  value={
                    customEvents.some((ev) => ev.key === cfg.customEventKey)
                      ? cfg.customEventKey || ''
                      : ''
                  }
                  onChange={(e) => {
                    if (e.target.value) setConfig({ customEventKey: e.target.value });
                  }}
                  className={inputCls}
                >
                  <option value="">Choose from registry</option>
                  {customEvents.map((ev) => (
                    <option key={ev._id} value={ev.key}>
                      {ev.name} ({ev.key})
                    </option>
                  ))}
                </SalonSelect>
              </div>
            )}
            <div>
              <label className={labelCls}>Custom Event Key</label>
              <input
                type="text"
                value={cfg.customEventKey || ''}
                onChange={(e) => setConfig({ customEventKey: e.target.value })}
                placeholder="e.g. lead_qualified"
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className={labelCls}>Event Properties JSON (optional)</label>
              <textarea
                rows={3}
                value={
                  typeof cfg.properties === 'string'
                    ? cfg.properties
                    : cfg.properties
                    ? JSON.stringify(cfg.properties, null, 2)
                    : ''
                }
                onChange={(e) => setConfig({ properties: e.target.value })}
                placeholder='{"tier": "vip", "amount": 2500}'
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>
        )}

        {(node.type === 'update_status' || node.type === 'update_stage') && (
          <>
            <div>
              <label className={labelCls}>Target Chat Status</label>
              <SalonSelect hoverHighlightTone="default"
                value={cfg.chatStatus || ''}
                onChange={(e) => setConfig({ chatStatus: e.target.value })}
                className={inputCls}
              >
                <option value="">Keep Unchanged</option>
                <option value="open">Open</option>
                <option value="awaiting_reply">Awaiting Reply</option>
                <option value="resolved">Resolved</option>
                <option value="expired">Expired</option>
              </SalonSelect>
            </div>
            <div>
              <label className={labelCls}>CRM Pipeline Lead Stage</label>
              <SalonSelect hoverHighlightTone="default"
                value={cfg.leadStage || ''}
                onChange={(e) => setConfig({ leadStage: e.target.value })}
                className={inputCls}
              >
                <option value="">Keep Unchanged</option>
                <option value="new_lead">New Lead</option>
                <option value="qualified">Qualified</option>
                <option value="consultation_booked">Consultation Booked</option>
                <option value="proposal_sent">Proposal Sent</option>
                <option value="won">Won / Converted</option>
                <option value="lost">Lost</option>
              </SalonSelect>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Custom Field Key</label>
                <input
                  type="text"
                  value={cfg.customFieldKey || ''}
                  onChange={(e) => setConfig({ customFieldKey: e.target.value })}
                  placeholder="e.g. source_city"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Custom Field Value</label>
                <input
                  type="text"
                  value={cfg.customFieldValue || ''}
                  onChange={(e) => setConfig({ customFieldValue: e.target.value })}
                  placeholder="Mumbai or {{incomingText}}"
                  className={inputCls}
                />
              </div>
            </div>
            <div
              onClick={() => setConfig({ clearSlaBreach: !Boolean(cfg.clearSlaBreach) })}
              className="flex items-center justify-between gap-2 text-[12px] text-slate-700 dark:text-zinc-300 cursor-pointer select-none py-0.5"
            >
              <span>Clear SLA breach warning flag</span>
              <TahoeSwitch
                checked={Boolean(cfg.clearSlaBreach)}
                onChange={(next) => setConfig({ clearSlaBreach: next })}
                label="Clear SLA breach warning flag"
                size="mini"
                accent="emerald"
              />
            </div>
          </>
        )}

        {node.type === 'assign_agent' && (
          <>
            <div>
              <label className={labelCls}>Assignment Mode</label>
              <SalonSegmentedControl
                layoutId="automate-inspector-assign-mode"
                ariaLabel="Assignment Mode"
                compact={false}
                equalWidth
                className="w-full"
                value={
                  cfg.assignMode === 'round_robin' || cfg.assignMode === 'queue_only'
                    ? cfg.assignMode
                    : 'specific'
                }
                onChange={(val) =>
                  setConfig({
                    assignMode: val as 'specific' | 'round_robin' | 'queue_only',
                    ...(val === 'round_robin' ? { assignedTo: '' } : {})
                  })
                }
                options={[
                  { value: 'round_robin', label: 'Round Robin' },
                  { value: 'specific', label: 'Specific' },
                  { value: 'queue_only', label: 'Queue' }
                ]}
              />
            </div>

            {cfg.assignMode === 'round_robin' && (
              <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] text-[11px] text-slate-600 dark:text-zinc-300 leading-relaxed">
                Automatically rotates new assignments evenly across active workspace staff via Round Robin.
              </div>
            )}

            {(!cfg.assignMode || cfg.assignMode === 'specific') && tenantAgents.length > 0 && (
              <div>
                <label className={labelCls}>Assign Specific Staff Member</label>
                <SalonSelect hoverHighlightTone="default"
                  value={cfg.assignedTo || ''}
                  onChange={(e) => setConfig({ assignedTo: e.target.value })}
                  className={inputCls}
                >
                  <option value="">Select staff member</option>
                  {tenantAgents.map((agent) => (
                    <option key={agent._id} value={agent._id}>
                      {agent.name}
                    </option>
                  ))}
                </SalonSelect>
              </div>
            )}
            <div>
              <label className={labelCls}>Team Queue Name</label>
              <input
                type="text"
                value={cfg.chatQueue || ''}
                onChange={(e) => setConfig({ chatQueue: e.target.value })}
                placeholder="sales_desk"
                className={inputCls}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {['sales_desk', 'appointments_desk', 'billing_desk', 'triage_desk'].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setConfig({ chatQueue: q })}
                    className="px-2 py-1 text-[11px] font-medium rounded-lg bg-black/5 dark:bg-white/10 text-slate-700 dark:text-zinc-200 hover:bg-[#008069]/15 cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className={labelCls}>Pause Bot (CoEx Mute Minutes)</label>
              <input
                type="number"
                min={0}
                value={cfg.botMuteMinutes ?? 0}
                onChange={(e) => setConfig({ botMuteMinutes: Number(e.target.value) })}
                className={inputCls}
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
                Set e.g. 60 to mute automated AI replies while human staff handles the chat.
              </p>
            </div>
          </>
        )}

        {node.type === 'internal_note' && (
          <div>
            <label className={labelCls}>Internal Team Note</label>
            <textarea
              rows={3}
              value={cfg.note || ''}
              onChange={(e) => setConfig({ note: e.target.value })}
              placeholder="Private team timeline note"
              className={inputCls}
            />
          </div>
        )}

        {(node.type === 'payment_razorpay' || node.type === 'payment_link') && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Amount (INR)</label>
                <input
                  type="number"
                  min={1}
                  value={cfg.amount || '1500'}
                  onChange={(e) => setConfig({ amount: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Expiry (Hours)</label>
                <input
                  type="number"
                  min={1}
                  value={cfg.expireInHours ?? 48}
                  onChange={(e) => setConfig({ expireInHours: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Payment Description</label>
              <input
                type="text"
                value={cfg.description || ''}
                onChange={(e) => setConfig({ description: e.target.value })}
                placeholder={isSalonVertical ? 'Booking Advance' : 'Consultation Advance'}
                className={inputCls}
              />
            </div>
            <div
              onClick={() => setConfig({ notifyViaWhatsApp: cfg.notifyViaWhatsApp === false })}
              className="flex items-center justify-between gap-2 text-[12px] text-slate-700 dark:text-zinc-300 cursor-pointer select-none py-0.5"
            >
              <span>Send payment link automatically via WhatsApp</span>
              <TahoeSwitch
                checked={cfg.notifyViaWhatsApp !== false}
                onChange={(next) => setConfig({ notifyViaWhatsApp: next })}
                label="Send payment link automatically via WhatsApp"
                size="mini"
                accent="emerald"
              />
            </div>
          </>
        )}

        {(node.type === 'capi_milestone' || node.type === 'capi_event') && (
          <>
            <div>
              <label className={labelCls}>Meta Conversions API Event</label>
              <SalonSelect hoverHighlightTone="default"
                value={cfg.eventName || 'Lead'}
                onChange={(e) => setConfig({ eventName: e.target.value })}
                className={inputCls}
              >
                <option value="Lead">Lead</option>
                <option value="Schedule">Schedule</option>
                <option value="Contact">Contact</option>
                <option value="CompleteRegistration">CompleteRegistration</option>
                <option value="Purchase">Purchase</option>
              </SalonSelect>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Value</label>
                <input
                  type="number"
                  min={0}
                  value={cfg.value ?? 1500}
                  onChange={(e) => setConfig({ value: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Currency</label>
                <SalonSelect hoverHighlightTone="default"
                  value={cfg.currency || 'INR'}
                  onChange={(e) => setConfig({ currency: e.target.value })}
                  className={inputCls}
                >
                  <option value="INR">INR</option>
                  <option value="AED">AED</option>
                  <option value="USD">USD</option>
                </SalonSelect>
              </div>
            </div>
            <div>
              <label className={labelCls}>
                {isSalonVertical ? 'Service / Package Name (optional)' : 'Content / Treatment Name (optional)'}
              </label>
              <input
                type="text"
                value={cfg.contentName || ''}
                onChange={(e) => setConfig({ contentName: e.target.value })}
                placeholder={isSalonVertical ? 'e.g. Keratin & Hair Spa' : 'e.g. Implant Consultation'}
                className={inputCls}
              />
            </div>
          </>
        )}

        {node.type === 'webhook_http' && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className={labelCls}>Method</label>
                <SalonSelect hoverHighlightTone="default"
                  value={cfg.method || 'POST'}
                  onChange={(e) => setConfig({ method: e.target.value })}
                  className={inputCls}
                >
                  <option value="POST">POST</option>
                  <option value="PUT">PUT</option>
                  <option value="PATCH">PATCH</option>
                  <option value="GET">GET</option>
                </SalonSelect>
              </div>
              <div className="col-span-2">
                <label className={labelCls}>HTTPS Endpoint URL</label>
                <input
                  type="url"
                  value={cfg.url || ''}
                  onChange={(e) => setConfig({ url: e.target.value })}
                  placeholder="https://api.yourcrm.com/hooks"
                  className={inputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Custom Headers JSON (optional)</label>
              <textarea
                rows={2}
                value={cfg.headersJson || ''}
                onChange={(e) => setConfig({ headersJson: e.target.value })}
                placeholder='{"Authorization": "Bearer ..."}'
                className={inputCls}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400">
                  Custom Body JSON Template (optional)
                </label>
                <VariablePickerPopover
                  tenantId={tenant?.id}
                  onInsert={(tok) => insertVariable('customBodyJson', tok)}
                />
              </div>
              <textarea
                rows={3}
                value={cfg.customBodyJson || ''}
                onChange={(e) => setConfig({ customBodyJson: e.target.value })}
                placeholder='{"lead": "{{name}}", "phone": "{{phone}}"}'
                className={inputCls}
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
                Leave empty to send default customer, labels, and workflow variables JSON (DNS + SSRF hardened, redirects blocked).
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Response Variable (optional)</label>
                <input
                  type="text"
                  value={String(cfg.responseVariable ?? cfg.saveResponseAs ?? '')}
                  onChange={(e) =>
                    setConfig({
                      responseVariable: e.target.value,
                      saveResponseAs: e.target.value
                    })
                  }
                  placeholder="crmApi"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Retries on Error</label>
                <SalonSelect hoverHighlightTone="default"
                  value={String(cfg.retries ?? 0)}
                  onChange={(e) => setConfig({ retries: Number(e.target.value) })}
                  className={inputCls}
                >
                  <option value="0">0 retries</option>
                  <option value="1">1 retry (300ms)</option>
                  <option value="2">2 retries (backoff)</option>
                </SalonSelect>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Use <span className="font-mono">{`{{vars.${String(cfg.responseVariable || cfg.saveResponseAs || '<name>').trim() || '<name>'}}}`}</span> in downstream steps (syntax: <span className="font-mono">{'{{vars.<name>}}'}</span>).
            </p>
          </>
        )}

        {/* Phase 5 Non-CRM Trigger Inspectors */}
        {node.type === 'trigger_attribute_changed' && (
          <div>
            <label className={labelCls}>Attribute Key (Optional Filter)</label>
            <input
              type="text"
              value={String(cfg.attributeKey || '')}
              onChange={(e) => setConfig({ attributeKey: e.target.value })}
              placeholder="e.g. membership_tier (blank for any attribute)"
              className={`${inputCls} font-mono`}
            />
          </div>
        )}

        {node.type === 'trigger_template_delivered' && (
          <div>
            <label className={labelCls}>Template Name (Optional Filter)</label>
            <input
              type="text"
              value={String(cfg.templateName || '')}
              onChange={(e) => setConfig({ templateName: e.target.value })}
              placeholder="e.g. appointment_reminder"
              className={`${inputCls} font-mono`}
            />
          </div>
        )}

        {node.type === 'trigger_flow_submitted' && (
          <div>
            <label className={labelCls}>Meta Flow ID (Optional Filter)</label>
            <input
              type="text"
              value={String(cfg.flowId || '')}
              onChange={(e) => setConfig({ flowId: e.target.value })}
              placeholder="Blank triggers on any WhatsApp Flow"
              className={`${inputCls} font-mono`}
            />
          </div>
        )}

        {node.type === 'trigger_google_sheets_row' && (
          <div className="space-y-3">
            <div>
              <label className={labelCls}>Google Spreadsheet ID</label>
              <input
                type="text"
                value={String(cfg.spreadsheetId || '')}
                onChange={(e) => setConfig({ spreadsheetId: e.target.value })}
                placeholder="1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className={labelCls}>Sheet Tab Name</label>
              <input
                type="text"
                value={String(cfg.sheetName || 'Sheet1')}
                onChange={(e) => setConfig({ sheetName: e.target.value })}
                placeholder="Sheet1"
                className={inputCls}
              />
            </div>
          </div>
        )}

        {node.type === 'trigger_inbound_webhook' && (() => {
          const resolvedHookSecret =
            typeof cfg.hookSecret === 'string' && cfg.hookSecret.trim()
              ? cfg.hookSecret.trim()
              : activeWorkflow?.hookSecret || '';
          const resolvedWorkflowId = activeWorkflow?.id || '';
          const hookPath =
            resolvedWorkflowId && resolvedHookSecret
              ? `/api/workflows/hook/${resolvedWorkflowId}/${resolvedHookSecret}`
              : '';
          const handleCopyHook = (field: 'secret' | 'url', text: string) => {
            if (!text || typeof navigator === 'undefined' || !navigator.clipboard) return;
            void navigator.clipboard.writeText(text).then(() => {
              setCopiedHookField(field);
              window.setTimeout(() => {
                setCopiedHookField((curr) => (curr === field ? null : curr));
              }, 1600);
            });
          };
          return (
            <div className="p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 space-y-2 text-[11px]">
              <div className="font-semibold text-slate-800 dark:text-zinc-200">
                Inbound Webhook Secret Trigger
              </div>
              {hookPath ? (
                <>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">
                        Server-Generated hookSecret
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyHook('secret', resolvedHookSecret)}
                        className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                      >
                        {copiedHookField === 'secret' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedHookField === 'secret' ? 'Copied' : 'Copy secret'}</span>
                      </button>
                    </div>
                    <div className="px-2 py-1 rounded-lg bg-white/80 dark:bg-black/30 border border-slate-200/70 dark:border-white/10 font-mono text-[10.5px] text-slate-800 dark:text-zinc-200 break-all select-all">
                      {resolvedHookSecret}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">
                        POST Endpoint
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyHook('url', hookPath)}
                        className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                      >
                        {copiedHookField === 'url' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedHookField === 'url' ? 'Copied' : 'Copy path'}</span>
                      </button>
                    </div>
                    <div className="px-2 py-1 rounded-lg bg-white/80 dark:bg-black/30 border border-slate-200/70 dark:border-white/10 font-mono text-[10px] text-slate-700 dark:text-zinc-300 break-all select-all">
                      {hookPath}
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-slate-600 dark:text-zinc-400 leading-relaxed">
                  Save workflow to auto-generate a constant-time{' '}
                  <span className="font-mono">hookSecret</span>. External callers POST JSON with{' '}
                  <span className="font-mono">phone</span> to{' '}
                  <span className="font-mono">/api/workflows/hook/&lt;workflowId&gt;/&lt;hookSecret&gt;</span>.
                </p>
              )}
            </div>
          );
        })()}

        {/* Phase 5 WhatsApp Rich Messaging & Utilities */}
        {node.type === 'send_whatsapp_flow' && (
          <div className="space-y-3">
            <div>
              <label className={labelCls}>Meta Flow ID</label>
              <input
                type="text"
                value={String(cfg.flowId || '')}
                onChange={(e) => setConfig({ flowId: e.target.value })}
                placeholder="Flow ID from WhatsApp Manager"
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className={labelCls}>Prompt Body Text</label>
              <textarea
                rows={2}
                value={String(cfg.bodyText || '')}
                onChange={(e) => setConfig({ bodyText: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Flow CTA Button</label>
              <input
                type="text"
                maxLength={20}
                value={String(cfg.buttonTitle || 'Open Form')}
                onChange={(e) => setConfig({ buttonTitle: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>
        )}

        {(node.type === 'send_carousel' || node.type === 'send_catalogue' || node.type === 'send_interactive_cta') && (
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400">Card Body Copy</label>
                <VariablePickerPopover tenantId={tenant?.id} onInsert={(tok) => insertVariable('bodyText', tok)} />
              </div>
              <textarea
                rows={2}
                value={String(cfg.bodyText || '')}
                onChange={(e) => setConfig({ bodyText: e.target.value })}
                className={inputCls}
              />
            </div>
            {node.type === 'send_catalogue' && (
              <div>
                <label className={labelCls}>Thumbnail Product SKU (Optional)</label>
                <input
                  type="text"
                  value={String(cfg.thumbnailProductId || '')}
                  onChange={(e) => setConfig({ thumbnailProductId: e.target.value })}
                  className={inputCls}
                />
              </div>
            )}
            {node.type === 'send_interactive_cta' && (
              <>
                <div>
                  <label className={labelCls}>Button Label (max 20 chars)</label>
                  <input
                    type="text"
                    maxLength={20}
                    value={String(cfg.buttonTitle || 'Open Link')}
                    onChange={(e) => setConfig({ buttonTitle: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Destination URL</label>
                  <input
                    type="url"
                    value={String(cfg.url || '')}
                    onChange={(e) => setConfig({ url: e.target.value })}
                    placeholder="https://app.tharo.tech/book"
                    className={inputCls}
                  />
                </div>
              </>
            )}
          </div>
        )}

        {node.type === 'send_location' && (
          <div className="space-y-3">
            <div>
              <label className={labelCls}>Location Title</label>
              <input
                type="text"
                value={String(cfg.locationName || '')}
                onChange={(e) => setConfig({ locationName: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Street Address</label>
              <input
                type="text"
                value={String(cfg.address || '')}
                onChange={(e) => setConfig({ address: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Latitude</label>
                <input
                  type="number"
                  step="any"
                  value={Number(cfg.latitude ?? 19.076)}
                  onChange={(e) => setConfig({ latitude: Number(e.target.value) })}
                  className={`${inputCls} tabular-nums`}
                />
              </div>
              <div>
                <label className={labelCls}>Longitude</label>
                <input
                  type="number"
                  step="any"
                  value={Number(cfg.longitude ?? 72.8777)}
                  onChange={(e) => setConfig({ longitude: Number(e.target.value) })}
                  className={`${inputCls} tabular-nums`}
                />
              </div>
            </div>
          </div>
        )}

        {node.type === 'pass_tool_call_response' && (
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400">Response Template</label>
                <VariablePickerPopover tenantId={tenant?.id} onInsert={(tok) => insertVariable('responseTemplate', tok)} />
              </div>
              <textarea
                rows={2}
                value={String(cfg.responseTemplate || '')}
                onChange={(e) => setConfig({ responseTemplate: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Output Variable Name</label>
              <input
                type="text"
                value={String(cfg.outputVar || 'toolResponse')}
                onChange={(e) => setConfig({ outputVar: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>
        )}

        {node.type === 'format_date' && (
          <div className="space-y-3">
            <div>
              <label className={labelCls}>Input Date Value / Variable</label>
              <input
                type="text"
                value={String(cfg.inputValue || '')}
                onChange={(e) => setConfig({ inputValue: e.target.value })}
                placeholder="Blank uses current date"
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Output Format</label>
                <SalonSelect
                  value={String(cfg.format || 'DD-MM-YYYY')}
                  onChange={(e) => setConfig({ format: e.target.value })}
                  className={inputCls}
                >
                  <option value="DD-MM-YYYY">DD-MM-YYYY</option>
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  <option value="ISO">ISO 8601</option>
                </SalonSelect>
              </div>
              <div>
                <label className={labelCls}>Output Var</label>
                <input
                  type="text"
                  value={String(cfg.outputVar || 'formattedDate')}
                  onChange={(e) => setConfig({ outputVar: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
            </div>
          </div>
        )}

        {node.type === 'format_mobile_number' && (
          <div className="space-y-3">
            <div>
              <label className={labelCls}>Input Phone / Variable</label>
              <input
                type="text"
                value={String(cfg.inputValue || '{{phone}}')}
                onChange={(e) => setConfig({ inputValue: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Output Var</label>
              <input
                type="text"
                value={String(cfg.outputVar || 'formattedPhone')}
                onChange={(e) => setConfig({ outputVar: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>
        )}

        {node.type === 'google_sheets_action' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Operation</label>
                <SalonSelect
                  value={String(cfg.operation || 'append_row')}
                  onChange={(e) => setConfig({ operation: e.target.value })}
                  className={inputCls}
                >
                  <option value="append_row">Append Row</option>
                  <option value="lookup_row">Lookup Row</option>
                  <option value="update_row">Update Row</option>
                </SalonSelect>
              </div>
              <div>
                <label className={labelCls}>Sheet Tab Name</label>
                <input
                  type="text"
                  value={String(cfg.sheetName || 'Leads')}
                  onChange={(e) => setConfig({ sheetName: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-400">Row Column Values JSON</label>
                <VariablePickerPopover tenantId={tenant?.id} onInsert={(tok) => insertVariable('rowJson', tok)} />
              </div>
              <textarea
                rows={3}
                value={String(cfg.rowJson || '{}')}
                onChange={(e) => setConfig({ rowJson: e.target.value })}
                placeholder='{"name": "{{name}}", "phone": "{{phone}}"}'
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>
        )}

        {node.type === 'remove_attribute' && (
          <div>
            <label className={labelCls}>Custom Attribute Key to Remove</label>
            <input
              type="text"
              value={String(cfg.customFieldKey || '')}
              onChange={(e) => setConfig({ customFieldKey: e.target.value })}
              placeholder="e.g. promo_code"
              className={`${inputCls} font-mono`}
            />
          </div>
        )}

        {/* Phase 5 Tharo OS Vertical Super-Nodes */}
        {node.type === 'collect_payment' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Payment Gateway</label>
                <SalonSelect
                  value={String(cfg.provider || 'cashfree')}
                  onChange={(e) => setConfig({ provider: e.target.value })}
                  className={inputCls}
                >
                  <option value="cashfree">Cashfree (UPI / Card)</option>
                  <option value="upi">Direct NPCI UPI Intent</option>
                  <option value="razorpay">Razorpay Link</option>
                  <option value="stripe">Stripe Checkout</option>
                </SalonSelect>
              </div>
              <div>
                <label className={labelCls}>Amount (INR)</label>
                <input
                  type="text"
                  value={String(cfg.amount || '999')}
                  onChange={(e) => setConfig({ amount: e.target.value })}
                  className={`${inputCls} tabular-nums`}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Payment Purpose</label>
              <input
                type="text"
                value={String(cfg.description || 'Booking Advance')}
                onChange={(e) => setConfig({ description: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>
        )}

        {node.type === 'book_slot_action' && (
          <div className="space-y-3">
            <div>
              <label className={labelCls}>Service / Consultation Name</label>
              <input
                type="text"
                value={String(cfg.serviceName || 'Consultation')}
                onChange={(e) => setConfig({ serviceName: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelCls}>Staff / Doctor</label>
                <input
                  type="text"
                  value={String(cfg.staffName || 'Assigned Specialist')}
                  onChange={(e) => setConfig({ staffName: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Slot Offset (Hours)</label>
                <input
                  type="number"
                  min={1}
                  value={Number(cfg.offsetHours ?? 24)}
                  onChange={(e) => setConfig({ offsetHours: Number(e.target.value) || 24 })}
                  className={`${inputCls} tabular-nums`}
                />
              </div>
            </div>
          </div>
        )}

        {node.type === 'send_gst_invoice_pdf' && (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={labelCls}>Invoice Item</label>
              <input
                type="text"
                value={String(cfg.itemName || 'Service')}
                onChange={(e) => setConfig({ itemName: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Gross Total (INR)</label>
              <input
                type="text"
                value={String(cfg.amount || '999')}
                onChange={(e) => setConfig({ amount: e.target.value })}
                className={`${inputCls} tabular-nums`}
              />
            </div>
          </div>
        )}

        {node.type === 'branch_router' && (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={labelCls}>Branch ID</label>
              <input
                type="text"
                value={String(cfg.branchId || 'main')}
                onChange={(e) => setConfig({ branchId: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>WhatsApp Phone ID</label>
              <input
                type="text"
                value={String(cfg.channelId || '')}
                onChange={(e) => setConfig({ channelId: e.target.value })}
                placeholder="Optional channel override"
                className={inputCls}
              />
            </div>
          </div>
        )}

        {node.type === 'send_review_request' && (
          <div>
            <label className={labelCls}>Google Review Link Override (Optional)</label>
            <input
              type="url"
              value={String(cfg.reviewUrl || '')}
              onChange={(e) => setConfig({ reviewUrl: e.target.value })}
              placeholder="Defaults to workspace Google Reviews link"
              className={inputCls}
            />
          </div>
        )}
      </div>
    </motion.aside>
  );
};
