import { WorkflowEdgeData, WorkflowNodeData } from './AutomationTypes';

export interface WorkflowDiagnosticIssue {
  nodeId?: string;
  nodeLabel?: string;
  level: 'error' | 'warning';
  code: string;
  message: string;
}

export interface WorkflowDiagnosticsReport {
  valid: boolean;
  errors: WorkflowDiagnosticIssue[];
  warnings: WorkflowDiagnosticIssue[];
  byNodeId: Record<string, WorkflowDiagnosticIssue>;
}

const LOOP_BREAK_TYPES = new Set([
  'time_delay',
  'delay',
  'wait_till',
  'wait_reply',
  'send_interactive'
]);

function isSafeWebhookUrlClient(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      !host ||
      host === 'localhost' ||
      host === '::1' ||
      host === '::' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal' ||
      /^\d+$/.test(host) ||
      /^0x[0-9a-f]+$/i.test(host) ||
      host.startsWith('0.') ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      /^fe[89ab]/.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function validateWorkflowClient(
  nodes: WorkflowNodeData[],
  edges: WorkflowEdgeData[]
): WorkflowDiagnosticsReport {
  const errors: WorkflowDiagnosticIssue[] = [];
  const warnings: WorkflowDiagnosticIssue[] = [];
  const byNodeId: Record<string, WorkflowDiagnosticIssue> = {};

  const recordIssue = (issue: WorkflowDiagnosticIssue) => {
    if (issue.level === 'error') errors.push(issue);
    else warnings.push(issue);

    if (issue.nodeId) {
      const existing = byNodeId[issue.nodeId];
      // Preserve error priority over warning on the same node card
      if (!existing || (existing.level === 'warning' && issue.level === 'error')) {
        byNodeId[issue.nodeId] = issue;
      }
    }
  };

  if (nodes.length === 0) {
    recordIssue({
      level: 'error',
      code: 'EMPTY_WORKFLOW',
      message: 'Workflow has no steps yet.'
    });
    return { valid: false, errors, warnings, byNodeId };
  }

  const nodeMap = new Map<string, WorkflowNodeData>();
  for (const n of nodes) nodeMap.set(n.id, n);

  const triggers = nodes.filter((n) => n.category === 'trigger');
  if (triggers.length === 0) {
    recordIssue({
      level: 'warning',
      code: 'NO_TRIGGER',
      message: 'Add a Trigger step so incoming events can start this workflow automatically.'
    });
  } else if (triggers.length > 1) {
    triggers.slice(1).forEach((t) => {
      recordIssue({
        nodeId: t.id,
        nodeLabel: t.label,
        level: 'warning',
        code: 'MULTIPLE_TRIGGERS',
        message: `Multiple triggers on one canvas ("${t.label}"). Pick which trigger to run in Test, or split into separate tabs for independent analytics.`
      });
    });
  }

  // Config checks per node
  for (const n of nodes) {
    const cfg = n.config || {};
    if (n.type === 'send_media' && !String(cfg.mediaUrl || '').trim()) {
      recordIssue({
        nodeId: n.id,
        nodeLabel: n.label,
        level: 'error',
        code: 'MISSING_MEDIA_URL',
        message: `Media step "${n.label}" is missing a hosted Media URL.`
      });
    } else if (n.type === 'send_template' && !String(cfg.templateName || '').trim()) {
      recordIssue({
        nodeId: n.id,
        nodeLabel: n.label,
        level: 'error',
        code: 'MISSING_TEMPLATE_NAME',
        message: `Template step "${n.label}" needs an approved Meta template selected.`
      });
    } else if (n.type === 'webhook_http') {
      const url = String(cfg.url || '').trim();
      if (!url) {
        recordIssue({
          nodeId: n.id,
          nodeLabel: n.label,
          level: 'error',
          code: 'MISSING_WEBHOOK_URL',
          message: `HTTP Webhook "${n.label}" requires an endpoint URL.`
        });
      } else if (!isSafeWebhookUrlClient(url)) {
        recordIssue({
          nodeId: n.id,
          nodeLabel: n.label,
          level: 'error',
          code: 'UNSAFE_WEBHOOK_URL',
          message: `HTTP Webhook "${n.label}" cannot target localhost or private IPs.`
        });
      }
      if (cfg.headersJson && String(cfg.headersJson).trim()) {
        try {
          JSON.parse(String(cfg.headersJson));
        } catch {
          recordIssue({
            nodeId: n.id,
            nodeLabel: n.label,
            level: 'error',
            code: 'INVALID_WEBHOOK_HEADERS_JSON',
            message: `HTTP Webhook "${n.label}" has invalid custom headers JSON.`
          });
        }
      }
      if (cfg.customBodyJson && String(cfg.customBodyJson).trim()) {
        try {
          JSON.parse(String(cfg.customBodyJson));
        } catch {
          recordIssue({
            nodeId: n.id,
            nodeLabel: n.label,
            level: 'error',
            code: 'INVALID_WEBHOOK_BODY_JSON',
            message: `HTTP Webhook "${n.label}" has invalid custom body JSON.`
          });
        }
      }
      if (cfg.saveResponseAs && String(cfg.saveResponseAs).trim()) {
        if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,47}$/.test(String(cfg.saveResponseAs).trim())) {
          recordIssue({
            nodeId: n.id,
            nodeLabel: n.label,
            level: 'error',
            code: 'INVALID_WEBHOOK_VAR_KEY',
            message: `HTTP Webhook "${n.label}" response variable must use letters, digits, or underscores.`
          });
        }
      }
    } else if (n.type === 'trigger_keyword' && !String(cfg.keywords || '').trim()) {
      recordIssue({
        nodeId: n.id,
        nodeLabel: n.label,
        level: 'error',
        code: 'MISSING_KEYWORDS',
        message: `Keyword trigger "${n.label}" requires at least one keyword phrase.`
      });
    } else if ((n.type === 'add_tag' || n.type === 'remove_tag') && !String(cfg.tagName || cfg.tags || '').trim()) {
      recordIssue({
        nodeId: n.id,
        nodeLabel: n.label,
        level: 'error',
        code: 'MISSING_TAG_NAME',
        message: `Label step "${n.label}" needs a label name.`
      });
    } else if (n.type === 'condition' && String(cfg.conditionRule || '').toLowerCase() === 'time_of_day') {
      let startStr = String(cfg.startTime || '').trim();
      let endStr = String(cfg.endTime || '').trim();
      if ((!startStr || !endStr) && typeof cfg.value === 'string' && cfg.value.includes('-')) {
        const parts = cfg.value.split('-').map((p: string) => p.trim());
        if (parts.length === 2) {
          startStr = parts[0];
          endStr = parts[1];
        }
      }
      if (!/^\d{1,2}:\d{2}$/.test(startStr) || !/^\d{1,2}:\d{2}$/.test(endStr)) {
        recordIssue({
          nodeId: n.id,
          nodeLabel: n.label,
          level: 'error',
          code: 'INVALID_TIME_WINDOW',
          message: `Time-of-day condition "${n.label}" requires valid Start and End times (HH:MM).`
        });
      }
    } else if (n.type === 'assign_agent') {
      const mode = String(cfg.assignMode || '').toLowerCase();
      if (mode !== 'round_robin' && mode !== 'queue_only' && !String(cfg.assignedTo || '').trim() && !String(cfg.chatQueue || '').trim()) {
        recordIssue({
          nodeId: n.id,
          nodeLabel: n.label,
          level: 'error',
          code: 'MISSING_ASSIGN_TARGET',
          message: `Assign Agent step "${n.label}" needs Round Robin, a staff member, or a queue name.`
        });
      }
    }
  }

  // Edge & reachability checks
  const outgoing = new Map<string, WorkflowEdgeData[]>();
  for (const e of edges) {
    if (e.source === e.target) {
      recordIssue({
        nodeId: e.source,
        nodeLabel: nodeMap.get(e.source)?.label,
        level: 'error',
        code: 'SELF_LOOP_EDGE',
        message: `Step "${nodeMap.get(e.source)?.label || e.source}" connects back into itself directly.`
      });
      continue;
    }
    if (!nodeMap.has(e.source) || !nodeMap.has(e.target)) {
      recordIssue({
        level: 'error',
        code: 'DANGLING_EDGE',
        message: 'A wire references a deleted step.'
      });
      continue;
    }
    if (!outgoing.has(e.source)) outgoing.set(e.source, []);
    outgoing.get(e.source)!.push(e);
  }

  if (triggers.length > 0) {
    const visited = new Set<string>();
    const queue = triggers.map((t) => t.id);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (visited.has(curr)) continue;
      visited.add(curr);
      for (const edge of outgoing.get(curr) || []) {
        if (!visited.has(edge.target)) queue.push(edge.target);
      }
    }
    for (const n of nodes) {
      if (!visited.has(n.id)) {
        recordIssue({
          nodeId: n.id,
          nodeLabel: n.label,
          level: 'warning',
          code: 'ORPHAN_NODE',
          message: `Step "${n.label}" is disconnected from all Triggers.`
        });
      }
    }
  }

  for (const n of nodes) {
    const outs = outgoing.get(n.id) || [];
    if (n.type === 'condition' || n.type === 'working_hours') {
      const hasTrue = outs.some((e) => (e.sourceHandle || '').toLowerCase() === 'true');
      const hasFalse = outs.some((e) => (e.sourceHandle || '').toLowerCase() === 'false');
      if (!hasTrue || !hasFalse) {
        recordIssue({
          nodeId: n.id,
          nodeLabel: n.label,
          level: 'warning',
          code: 'UNWIRED_BRANCH',
          message: `"${n.label}" has an unconnected ${!hasTrue ? 'True' : 'False'} branch.`
        });
      }
    }
  }

  // DFS un-delayed cycle check
  const state = new Map<string, 'visiting' | 'done'>();
  const stack: string[] = [];
  const dfs = (nodeId: string) => {
    state.set(nodeId, 'visiting');
    stack.push(nodeId);
    for (const edge of outgoing.get(nodeId) || []) {
      const st = state.get(edge.target);
      if (st === 'visiting') {
        const idx = stack.indexOf(edge.target);
        const loopSlice = stack.slice(idx);
        const hasBreak = loopSlice.some((id) => LOOP_BREAK_TYPES.has(nodeMap.get(id)?.type || ''));
        if (!hasBreak) {
          const tgt = nodeMap.get(edge.target);
          recordIssue({
            nodeId: edge.target,
            nodeLabel: tgt?.label,
            level: 'error',
            code: 'INFINITE_LOOP_RISK',
            message: `Un-delayed loop back to "${tgt?.label || edge.target}" would trigger an infinite loop. Add a Delay or Wait step.`
          });
        }
      } else if (!st) {
        dfs(edge.target);
      }
    }
    stack.pop();
    state.set(nodeId, 'done');
  };
  for (const n of nodes) {
    if (!state.has(n.id)) dfs(n.id);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    byNodeId
  };
}
