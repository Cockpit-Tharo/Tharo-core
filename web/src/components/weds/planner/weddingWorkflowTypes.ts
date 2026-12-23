'use client';

import React from 'react';
import {
  BedDouble,
  BellRing,
  Bot,
  CalendarClock,
  Clock,
  FileScan,
  Filter,
  GitBranch,
  HeartHandshake,
  MailCheck,
  MessageSquare,
  PlaneLanding,
  Send,
  Sparkles,
  Tag,
  Webhook,
} from 'lucide-react';

export type WeddingWorkflowNodeCategory = 'trigger' | 'logic' | 'action';
export type WeddingWorkflowCategory =
  | 'rsvp'
  | 'ceremonies'
  | 'logistics'
  | 'vendors_hosts'
  | 'post_wedding'
  | 'custom';

export type WeddingWorkflowNodeType =
  | 'trigger_rsvp_updated'
  | 'trigger_ceremony_offset'
  | 'trigger_missing_travel_or_id'
  | 'trigger_room_revealed'
  | 'trigger_ocr_extracted'
  | 'trigger_inbound_whatsapp'
  | 'trigger_daily_or_vendor_schedule'
  | 'trigger_post_wedding'
  | 'logic_if_branch'
  | 'logic_wait_delay'
  | 'logic_audience_filter'
  | 'action_send_whatsapp_template'
  | 'action_update_household_tag'
  | 'action_set_pipo_mode'
  | 'action_notify_planner_or_crew'
  | 'action_http_webhook';

export interface WeddingWorkflowNodeData {
  id: string;
  type: WeddingWorkflowNodeType;
  category: WeddingWorkflowNodeCategory;
  label: string;
  position: { x: number; y: number };
  data: Record<string, any>;
}

export interface WeddingWorkflowEdgeData {
  id: string;
  source: string;
  sourceHandle: string; // 'default' | 'true' | 'false'
  target: string;
  targetHandle: string;
  label?: string;
}

export interface WeddingWorkflowRecord {
  _id: string;
  name: string;
  description: string;
  category: WeddingWorkflowCategory;
  isStarterClone?: boolean;
  starterKey?: string;
  status: 'draft' | 'active' | 'paused';
  nodes: WeddingWorkflowNodeData[];
  edges: WeddingWorkflowEdgeData[];
  viewport?: { x: number; y: number; zoom: number };
  version?: number;
  stats?: {
    runsCount: number;
    sentCount: number;
    skippedCount: number;
    failedCount: number;
  };
  lastRunAt?: string | null;
  updatedAt?: string;
}

export interface WeddingStarterFlowOption {
  starterKey: string;
  name: string;
  description: string;
  category: WeddingWorkflowCategory;
  nodes: WeddingWorkflowNodeData[];
  edges: WeddingWorkflowEdgeData[];
}

export interface WeddingWorkflowNodeTraceItem {
  nodeId: string;
  nodeType: string;
  nodeLabel?: string;
  status: 'passed' | 'skipped' | 'failed';
  message: string;
  skipReason?: string;
  executedAt?: string;
}

export interface WeddingWorkflowRunRecord {
  _id: string;
  workflowId: string;
  workflowName: string;
  mode: 'live' | 'dry_run';
  triggerType: string;
  householdId?: string;
  householdName?: string;
  status: 'running' | 'completed' | 'partial' | 'skipped' | 'failed';
  nodeTraces: WeddingWorkflowNodeTraceItem[];
  sentCount: number;
  skippedCount: number;
  failedCount: number;
  startedAt: string;
  finishedAt?: string;
}

export interface WeddingNodePaletteDef {
  type: WeddingWorkflowNodeType;
  category: WeddingWorkflowNodeCategory;
  label: string;
  subtitle: string;
  accentBg: string;
  defaultData: Record<string, any>;
}

export const WEDDING_CATEGORY_LABELS: Record<WeddingWorkflowNodeCategory, string> = {
  trigger: 'Triggers',
  logic: 'Logic & Timing',
  action: 'Wedding Actions',
};

export const WEDDING_CATEGORY_SINGULAR: Record<WeddingWorkflowNodeCategory, string> = {
  trigger: 'Trigger',
  logic: 'Logic Step',
  action: 'Wedding Action',
};

export const WEDDING_VARIABLE_TOKENS: ReadonlyArray<{ token: string; label: string }> = [
  { token: '{{coupleNames}}', label: 'Couple Names' },
  { token: '{{householdName}}', label: 'Family Name' },
  { token: '{{salutation}}', label: 'Salutation' },
  { token: '{{ceremonyName}}', label: 'Ceremony' },
  { token: '{{venuePin}}', label: 'Venue' },
  { token: '{{portalLink}}', label: 'Invite Link' },
  { token: '{{albumUrl}}', label: 'Album Link' },
];

export const WEDDING_PALETTE_NODES: WeddingNodePaletteDef[] = [
  {
    type: 'trigger_rsvp_updated',
    category: 'trigger',
    label: 'RSVP Updated',
    subtitle: 'Fires when family selects Going, Maybe, or Unable',
    accentBg: 'bg-sky-600',
    defaultData: { rsvpFilter: 'any' },
  },
  {
    type: 'trigger_ceremony_offset',
    category: 'trigger',
    label: 'Ceremony Offset',
    subtitle: 'T-hours or days before ceremony in venue time',
    accentBg: 'bg-amber-600',
    defaultData: { ceremonyId: '', offsetHours: -24, scheduleTimeLocal: '09:00' },
  },
  {
    type: 'trigger_missing_travel_or_id',
    category: 'trigger',
    label: 'Missing Travel or ID',
    subtitle: 'Outstation/hotel stays missing ticket or ID proof',
    accentBg: 'bg-sky-700',
    defaultData: { checkKind: 'travel', offsetHours: -120, scheduleTimeLocal: '11:00' },
  },
  {
    type: 'trigger_room_revealed',
    category: 'trigger',
    label: 'Room Revealed',
    subtitle: 'Assigned room visible to guests',
    accentBg: 'bg-teal-600',
    defaultData: { requirePublishedRoom: true },
  },
  {
    type: 'trigger_ocr_extracted',
    category: 'trigger',
    label: 'Ticket / ID OCR Extracted',
    subtitle: 'AI OCR auto-fills or flags guest upload',
    accentBg: 'bg-indigo-600',
    defaultData: { ocrOutcome: 'any' },
  },
  {
    type: 'trigger_inbound_whatsapp',
    category: 'trigger',
    label: 'Inbound WhatsApp Message',
    subtitle: 'Text keyword or intent match (skips echoes)',
    accentBg: 'bg-emerald-600',
    defaultData: { keywords: '', matchMode: 'contains' },
  },
  {
    type: 'trigger_daily_or_vendor_schedule',
    category: 'trigger',
    label: 'Daily / Vendor Schedule',
    subtitle: '8 PM Host Digest or T-24h Caterer & Desk snapshots',
    accentBg: 'bg-amber-700',
    defaultData: { scheduleKind: 'host_daily_digest', scheduleTimeLocal: '20:00' },
  },
  {
    type: 'trigger_post_wedding',
    category: 'trigger',
    label: 'Post-Wedding Follow-Up',
    subtitle: 'Hours after Reception ends in venue time',
    accentBg: 'bg-rose-600',
    defaultData: { offsetHours: 18, scheduleTimeLocal: '11:00' },
  },
  {
    type: 'logic_if_branch',
    category: 'logic',
    label: 'If / Else Branch',
    subtitle: 'Split True / False by RSVP, side, VIP, ID, or Pipo',
    accentBg: 'bg-amber-500',
    defaultData: { conditionRule: 'rsvp_is', expectedValue: 'pending', ceremonyId: '' },
  },
  {
    type: 'logic_wait_delay',
    category: 'logic',
    label: 'Wait / Quiet Hours',
    subtitle: 'Wait duration or hold outside venue Quiet Hours',
    accentBg: 'bg-orange-600',
    defaultData: {
      mode: 'respect_quiet_hours',
      durationValue: 15,
      durationUnit: 'minutes',
      quietHoursEnabled: true,
      quietStartLocal: '22:00',
      quietEndLocal: '07:00',
    },
  },
  {
    type: 'logic_audience_filter',
    category: 'logic',
    label: 'Audience Filter',
    subtitle: 'Filter by ceremony, side, VIP, tags, or RSVP',
    accentBg: 'bg-yellow-600',
    defaultData: {
      rsvpStatus: 'all',
      side: 'all',
      ceremonyId: '',
      vipOnly: false,
      outstationOnly: false,
      tag: '',
    },
  },
  {
    type: 'action_send_whatsapp_template',
    category: 'action',
    label: 'Send WhatsApp Template',
    subtitle: 'Message Guests, Authorized Hosts, Caterer, or Desk',
    accentBg: 'bg-teal-700',
    defaultData: {
      recipientRole: 'guest_household',
      templateName: 'tharo_wedding_utility_v1',
      messageBody:
        'Namaste {{salutation}} {{householdName}}! Looking forward to celebrating {{coupleNames}} with you. View details: {{portalLink}}',
      respectPrivateVenues: true,
      respectRoomVisibility: true,
      requireAlbumUrl: false,
    },
  },
  {
    type: 'action_update_household_tag',
    category: 'action',
    label: 'Update Household Tag',
    subtitle: 'Add/remove tag or internal planner note',
    accentBg: 'bg-emerald-700',
    defaultData: { operation: 'add_tag', tag: 'VIP Care', note: '' },
  },
  {
    type: 'action_set_pipo_mode',
    category: 'action',
    label: 'Set Pipo Reply Mode',
    subtitle: 'Manual permanent Human handoff or Pipo 24x7',
    accentBg: 'bg-cyan-700',
    defaultData: { mode: 'human', reason: 'Manual desk follow-up' },
  },
  {
    type: 'action_notify_planner_or_crew',
    category: 'action',
    label: 'Notify Planner / Crew',
    subtitle: 'Emit live Planner/Host alert or Crew briefing ping',
    accentBg: 'bg-slate-700',
    defaultData: {
      audience: 'planner',
      title: 'Wedding Workflow Alert',
      message: 'Attention needed for {{householdName}}.',
    },
  },
  {
    type: 'action_http_webhook',
    category: 'action',
    label: 'Outbound Webhook',
    subtitle: 'SSRF-checked HTTPS JSON webhook',
    accentBg: 'bg-zinc-700',
    defaultData: { url: '', timeoutMs: 5000 },
  },
];

export function getWeddingPaletteDef(type: string): WeddingNodePaletteDef {
  return (
    WEDDING_PALETTE_NODES.find((n) => n.type === type) || WEDDING_PALETTE_NODES[0]
  );
}

const WEDDING_NODE_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  trigger_rsvp_updated: MailCheck,
  trigger_ceremony_offset: CalendarClock,
  trigger_missing_travel_or_id: PlaneLanding,
  trigger_room_revealed: BedDouble,
  trigger_ocr_extracted: FileScan,
  trigger_inbound_whatsapp: MessageSquare,
  trigger_daily_or_vendor_schedule: HeartHandshake,
  trigger_post_wedding: Sparkles,
  logic_if_branch: GitBranch,
  logic_wait_delay: Clock,
  logic_audience_filter: Filter,
  action_send_whatsapp_template: Send,
  action_update_household_tag: Tag,
  action_set_pipo_mode: Bot,
  action_notify_planner_or_crew: BellRing,
  action_http_webhook: Webhook,
};

export function renderWeddingNodeIcon(type: string, className = 'w-4 h-4 text-white') {
  const Icon = WEDDING_NODE_ICON_MAP[type] || Sparkles;
  return React.createElement(Icon, { className });
}

export function getWeddingNodeOutputHandles(
  node: WeddingWorkflowNodeData
): Array<{ id: string; label: string }> {
  if (node.type === 'logic_if_branch') {
    return [
      { id: 'true', label: 'True' },
      { id: 'false', label: 'False' },
    ];
  }
  return [{ id: 'default', label: 'Next' }];
}

export function getWeddingNodeSummaryText(node: WeddingWorkflowNodeData): string {
  const d = node.data || {};
  switch (node.type) {
    case 'trigger_rsvp_updated':
      return d.rsvpFilter && d.rsvpFilter !== 'any'
        ? `When RSVP becomes ${String(d.rsvpFilter)}`
        : 'Any family RSVP update (Going / Maybe / Unable)';
    case 'trigger_ceremony_offset': {
      const hrs = Number(d.offsetHours ?? -24);
      const label =
        Math.abs(hrs) >= 24 && Math.abs(hrs) % 24 === 0
          ? `${Math.abs(hrs) / 24}d`
          : `${Math.abs(hrs)}h`;
      return `${hrs < 0 ? `${label} before` : `${label} after`} ceremony · ${String(d.scheduleTimeLocal || '09:00')}`;
    }
    case 'trigger_missing_travel_or_id':
      return `${d.checkKind === 'id_proof' ? 'Missing Guest ID Proof' : 'Missing Travel Ticket'} · ${String(d.scheduleTimeLocal || '11:00')}`;
    case 'trigger_room_revealed':
      return 'Only when Room Visibility is visible to guests';
    case 'trigger_ocr_extracted':
      return `AI OCR outcome: ${String(d.ocrOutcome || 'any')}`;
    case 'trigger_inbound_whatsapp':
      return d.keywords ? `Matches: ${String(d.keywords)}` : 'Incoming guest WhatsApp text';
    case 'trigger_daily_or_vendor_schedule':
      return `${d.scheduleKind === 'vendor_snapshots' ? 'Caterer & Hotel Desk' : 'Daily Host Digest'} · ${String(d.scheduleTimeLocal || '20:00')}`;
    case 'trigger_post_wedding':
      return `${Number(d.offsetHours ?? 18)}h after Reception`;
    case 'logic_if_branch':
      return `If ${String(d.conditionRule || 'rsvp_is').replace(/_/g, ' ')} = ${String(d.expectedValue || 'true')}`;
    case 'logic_wait_delay':
      return d.mode === 'wait_duration'
        ? `Wait ${Number(d.durationValue || 15)} ${String(d.durationUnit || 'minutes')}`
        : `Hold during Quiet Hours (${String(d.quietStartLocal || '22:00')}–${String(d.quietEndLocal || '07:00')})`;
    case 'logic_audience_filter':
      return `RSVP: ${String(d.rsvpStatus || 'all')} · Side: ${String(d.side || 'all')}`;
    case 'action_send_whatsapp_template':
      return `To: ${String(d.recipientRole || 'guest_household').replace(/_/g, ' ')} · ${String(d.templateName || 'utility')}`;
    case 'action_update_household_tag':
      return d.tag ? `${d.operation === 'remove_tag' ? 'Remove' : 'Add'} "${String(d.tag)}"` : 'Update family tag or note';
    case 'action_set_pipo_mode':
      return d.mode === 'pipo'
        ? 'Restore Pipo 24x7 Concierge'
        : 'Switch permanently to Human (no auto-resume)';
    case 'action_notify_planner_or_crew':
      return `Alert ${String(d.audience || 'planner')}: ${String(d.title || 'Alert')}`;
    case 'action_http_webhook':
      return d.url ? `POST ${String(d.url)}` : 'Configure HTTPS webhook URL';
    default:
      return 'Configure step';
  }
}

export interface WeddingWorkflowDiagnosticIssue {
  level: 'error' | 'warning';
  code: string;
  nodeId?: string;
  message: string;
}

export function validateWeddingWorkflowClient(
  nodes: WeddingWorkflowNodeData[],
  edges: WeddingWorkflowEdgeData[]
): {
  valid: boolean;
  errors: WeddingWorkflowDiagnosticIssue[];
  warnings: WeddingWorkflowDiagnosticIssue[];
  byNodeId: Record<string, WeddingWorkflowDiagnosticIssue>;
} {
  const errors: WeddingWorkflowDiagnosticIssue[] = [];
  const warnings: WeddingWorkflowDiagnosticIssue[] = [];
  const byNodeId: Record<string, WeddingWorkflowDiagnosticIssue> = {};

  if (nodes.length > 40) {
    errors.push({
      level: 'error',
      code: 'WORKFLOW_NODE_LIMIT_EXCEEDED',
      message: 'Workflow cannot exceed 40 nodes.',
    });
  }

  const triggers = nodes.filter((n) => n.category === 'trigger');
  if (triggers.length === 0) {
    errors.push({
      level: 'error',
      code: 'TRIGGER_REQUIRED',
      message: 'Add 1 Trigger node to start this workflow.',
    });
  } else if (triggers.length > 1) {
    errors.push({
      level: 'error',
      code: 'MULTIPLE_TRIGGERS_NOT_ALLOWED',
      nodeId: triggers[1].id,
      message: 'Only 1 Trigger node is permitted per workflow.',
    });
  }

  // Cycle DFS
  const adj = new Map<string, string[]>();
  nodes.forEach((n) => adj.set(n.id, []));
  edges.forEach((e) => {
    if (adj.has(e.source) && adj.has(e.target)) adj.get(e.source)!.push(e.target);
  });
  const color = new Map<string, 0 | 1 | 2>();
  nodes.forEach((n) => color.set(n.id, 0));
  let hasCycle = false;
  let cycleNode: string | undefined;
  const dfs = (u: string) => {
    color.set(u, 1);
    for (const v of adj.get(u) || []) {
      const c = color.get(v) || 0;
      if (c === 1) {
        hasCycle = true;
        cycleNode = v;
        return;
      }
      if (c === 0) {
        dfs(v);
        if (hasCycle) return;
      }
    }
    color.set(u, 2);
  };
  for (const n of nodes) {
    if (color.get(n.id) === 0) {
      dfs(n.id);
      if (hasCycle) break;
    }
  }
  if (hasCycle) {
    errors.push({
      level: 'error',
      code: 'WORKFLOW_CYCLE_DETECTED',
      nodeId: cycleNode,
      message: 'Cycle detected: remove looping wire before saving.',
    });
  }

  // Reachability
  if (triggers.length === 1) {
    const reach = new Set<string>([triggers[0].id]);
    const q = [triggers[0].id];
    while (q.length > 0) {
      const c = q.shift()!;
      for (const nxt of adj.get(c) || []) {
        if (!reach.has(nxt)) {
          reach.add(nxt);
          q.push(nxt);
        }
      }
    }
    nodes.forEach((n) => {
      if (!reach.has(n.id)) {
        warnings.push({
          level: 'warning',
          code: 'ORPHAN_NODE_DISCONNECTED',
          nodeId: n.id,
          message: `"${n.label}" is disconnected from the Trigger.`,
        });
      }
    });
  }

  nodes.forEach((n) => {
    if (n.type === 'action_http_webhook') {
      const url = String(n.data?.url || '').trim();
      if (!url || !/^https:\/\//i.test(url)) {
        errors.push({
          level: 'error',
          code: 'UNSAFE_WEBHOOK_URL',
          nodeId: n.id,
          message: 'Outbound Webhook requires a valid public HTTPS URL.',
        });
      }
    }
  });

  [...warnings, ...errors].forEach((issue) => {
    if (issue.nodeId && (!byNodeId[issue.nodeId] || issue.level === 'error')) {
      byNodeId[issue.nodeId] = issue;
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    byNodeId,
  };
}

export function computeWeddingAutoLayout(
  nodes: WeddingWorkflowNodeData[],
  edges: WeddingWorkflowEdgeData[]
): Record<string, { x: number; y: number }> {
  if (nodes.length === 0) return {};
  const adj = new Map<string, string[]>();
  const inDeg = new Map<string, number>();
  nodes.forEach((n) => {
    adj.set(n.id, []);
    inDeg.set(n.id, 0);
  });
  edges.forEach((e) => {
    if (adj.has(e.source) && inDeg.has(e.target)) {
      adj.get(e.source)!.push(e.target);
      inDeg.set(e.target, (inDeg.get(e.target) || 0) + 1);
    }
  });

  const depth = new Map<string, number>();
  const q: string[] = [];
  nodes.forEach((n) => {
    if (n.category === 'trigger' || (inDeg.get(n.id) || 0) === 0) {
      depth.set(n.id, 0);
      q.push(n.id);
    }
  });
  if (q.length === 0 && nodes[0]) {
    depth.set(nodes[0].id, 0);
    q.push(nodes[0].id);
  }
  while (q.length > 0) {
    const cur = q.shift()!;
    const d = depth.get(cur) || 0;
    for (const nxt of adj.get(cur) || []) {
      const nextDepth = Math.max(depth.get(nxt) ?? 0, d + 1);
      if (!depth.has(nxt) || nextDepth > (depth.get(nxt) || 0)) {
        depth.set(nxt, nextDepth);
        q.push(nxt);
      }
    }
  }
  nodes.forEach((n) => {
    if (!depth.has(n.id)) depth.set(n.id, 0);
  });

  const cols = new Map<number, WeddingWorkflowNodeData[]>();
  nodes.forEach((n) => {
    const d = depth.get(n.id) || 0;
    const arr = cols.get(d) || [];
    arr.push(n);
    cols.set(d, arr);
  });

  const out: Record<string, { x: number; y: number }> = {};
  cols.forEach((colNodes, colIdx) => {
    colNodes.sort((a, b) => a.position.y - b.position.y);
    const totalH = colNodes.length * 160 - 40;
    const startY = Math.max(80, Math.round((460 - totalH) / 2 / 20) * 20);
    colNodes.forEach((n, rowIdx) => {
      out[n.id] = {
        x: Math.round((80 + colIdx * 340) / 20) * 20,
        y: Math.round((startY + rowIdx * 170) / 20) * 20,
      };
    });
  });
  return out;
}
