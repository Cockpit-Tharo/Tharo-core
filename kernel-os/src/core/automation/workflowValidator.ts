import dns from 'node:dns/promises';
import net from 'node:net';
import { IWorkflowEdge, IWorkflowNode } from './Workflow';

export interface WorkflowValidationIssue {
  nodeId?: string;
  nodeLabel?: string;
  level: 'error' | 'warning';
  code: string;
  message: string;
}

export interface WorkflowValidationResult {
  valid: boolean;
  errors: WorkflowValidationIssue[];
  warnings: WorkflowValidationIssue[];
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.azure.internal'
]);

export function isPrivateIpAddress(rawIp: string): boolean {
  let ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const zoneIdx = ip.indexOf('%');
  if (zoneIdx !== -1) ip = ip.slice(0, zoneIdx);

  // Check IPv4-mapped IPv6 addresses such as ::ffff:127.0.0.1 or ::ffff:7f00:1
  if (ip.startsWith('::ffff:')) {
    const tail = ip.slice(7);
    if (net.isIPv4(tail)) {
      ip = tail;
    } else {
      const hexParts = tail.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          ip = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
        }
      }
    }
  }

  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b, c] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 IETF protocol
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmark
    if (a >= 224) return true; // Multicast & reserved (>= 224.0.0.0)
    return false;
  }

  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    // fc00::/7 (Unique local IPv6: fc.. or fd..)
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true;
    // fe80::/10 (Link-local IPv6: fe8.. through feb..)
    if (/^fe[89ab]/.test(ip)) return true;
    // ff00::/8 multicast
    if (ip.startsWith('ff')) return true;
    return false;
  }

  return false;
}

export function isSafeExternalWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host) return false;
    if (
      BLOCKED_HOSTNAMES.has(host) ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    // Reject single-integer decimal or hex IP literals like http://2130706433 or http://0x7f000001
    if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
      return false;
    }
    if (net.isIP(host) && isPrivateIpAddress(host)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function assertSafeWebhookDns(rawUrl: string): Promise<URL> {
  if (!isSafeExternalWebhookUrl(rawUrl)) {
    throw new Error('Blocked unsafe, private, or local webhook URL.');
  }
  const parsed = new URL(rawUrl);
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isPrivateIpAddress(host)) {
      throw new Error('Blocked private IP target for webhook URL.');
    }
    return parsed;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error(`Could not resolve webhook hostname: ${host}`);
  }
  for (const rec of records) {
    if (isPrivateIpAddress(rec.address)) {
      throw new Error(`Blocked webhook URL resolving to private/internal IP (${rec.address}).`);
    }
  }
  return parsed;
}

export function validateNodeConfig(node: IWorkflowNode): WorkflowValidationIssue | null {
  const cfg = node.config || {};

  if (node.type === 'send_media' && !String(cfg.mediaUrl || '').trim()) {
    return {
      nodeId: node.id,
      nodeLabel: node.label,
      level: 'error',
      code: 'MISSING_MEDIA_URL',
      message: `Media step "${node.label}" requires a hosted Media URL.`
    };
  }

  if (node.type === 'send_template' && !String(cfg.templateName || '').trim()) {
    return {
      nodeId: node.id,
      nodeLabel: node.label,
      level: 'error',
      code: 'MISSING_TEMPLATE_NAME',
      message: `Template step "${node.label}" has no approved Meta template selected.`
    };
  }

  if (node.type === 'webhook_http') {
    const url = String(cfg.url || '').trim();
    if (!url) {
      return {
        nodeId: node.id,
        nodeLabel: node.label,
        level: 'error',
        code: 'MISSING_WEBHOOK_URL',
        message: `HTTP Webhook "${node.label}" requires an HTTPS endpoint URL.`
      };
    }
    if (!isSafeExternalWebhookUrl(url)) {
      return {
        nodeId: node.id,
        nodeLabel: node.label,
        level: 'error',
        code: 'UNSAFE_WEBHOOK_URL',
        message: `HTTP Webhook "${node.label}" cannot target localhost or private network IPs.`
      };
    }
    if (cfg.headersJson && String(cfg.headersJson).trim()) {
      try {
        JSON.parse(String(cfg.headersJson));
      } catch {
        return {
          nodeId: node.id,
          nodeLabel: node.label,
          level: 'error',
          code: 'INVALID_WEBHOOK_HEADERS_JSON',
          message: `HTTP Webhook "${node.label}" has malformed custom headers JSON.`
        };
      }
    }
    if (cfg.customBodyJson && String(cfg.customBodyJson).trim()) {
      try {
        JSON.parse(String(cfg.customBodyJson));
      } catch {
        return {
          nodeId: node.id,
          nodeLabel: node.label,
          level: 'error',
          code: 'INVALID_WEBHOOK_BODY_JSON',
          message: `HTTP Webhook "${node.label}" has malformed custom body JSON.`
        };
      }
    }
    const responseVarKey = cfg.responseVariable || cfg.saveResponseAs;
    if (responseVarKey && String(responseVarKey).trim()) {
      if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,47}$/.test(String(responseVarKey).trim())) {
        return {
          nodeId: node.id,
          nodeLabel: node.label,
          level: 'error',
          code: 'INVALID_WEBHOOK_VAR_KEY',
          message: `HTTP Webhook "${node.label}" response variable must use letters, digits, or underscores only.`
        };
      }
    }
  }

  if (node.type === 'trigger_keyword' && !String(cfg.keywords || '').trim()) {
    return {
      nodeId: node.id,
      nodeLabel: node.label,
      level: 'error',
      code: 'MISSING_KEYWORDS',
      message: `Keyword trigger "${node.label}" requires at least one keyword phrase.`
    };
  }

  if (node.type === 'add_tag' || node.type === 'remove_tag') {
    if (!String(cfg.tagName || cfg.tags || '').trim()) {
      return {
        nodeId: node.id,
        nodeLabel: node.label,
        level: 'error',
        code: 'MISSING_TAG_NAME',
        message: `Label step "${node.label}" requires a label name.`
      };
    }
  }

  if (node.type === 'update_custom_field' && !String(cfg.customFieldKey || cfg.fieldKey || cfg.key || '').trim()) {
    return {
      nodeId: node.id,
      nodeLabel: node.label,
      level: 'error',
      code: 'MISSING_CUSTOM_FIELD_KEY',
      message: `Custom field step "${node.label}" requires a field key.`
    };
  }

  if (node.type === 'add_to_broadcast_group' && !String(cfg.broadcastGroupId || cfg.groupId || '').trim()) {
    return {
      nodeId: node.id,
      nodeLabel: node.label,
      level: 'error',
      code: 'MISSING_BROADCAST_GROUP_ID',
      message: `Broadcast group step "${node.label}" requires a target broadcast group.`
    };
  }

  if (
    (node.type === 'fire_custom_event' || node.type === 'trigger_custom_event' || node.type === 'custom_event') &&
    !String(cfg.customEventKey || cfg.eventKey || '').trim()
  ) {
    return {
      nodeId: node.id,
      nodeLabel: node.label,
      level: 'error',
      code: 'MISSING_CUSTOM_EVENT_KEY',
      message: `Custom event step "${node.label}" requires an event key.`
    };
  }

  if (node.type === 'trigger_repeat_weekly' || node.type === 'repeat_weekly') {
    if (cfg.weekdays !== undefined && (!Array.isArray(cfg.weekdays) || cfg.weekdays.length === 0)) {
      return {
        nodeId: node.id,
        nodeLabel: node.label,
        level: 'error',
        code: 'MISSING_WEEKLY_SCHEDULE',
        message: `Weekly trigger "${node.label}" requires at least one weekday.`
      };
    }
    if (cfg.timeHHMM && !/^\d{1,2}:\d{2}$/.test(String(cfg.timeHHMM).trim())) {
      return {
        nodeId: node.id,
        nodeLabel: node.label,
        level: 'error',
        code: 'INVALID_WEEKLY_TIME',
        message: `Weekly trigger "${node.label}" requires time in HH:MM format.`
      };
    }
  }

  if (node.type === 'send_interactive') {
    const btns = Array.isArray(cfg.buttons) ? cfg.buttons : [];
    if (btns.length === 0 || btns.length > 3) {
      return {
        nodeId: node.id,
        nodeLabel: node.label,
        level: 'error',
        code: 'INVALID_INTERACTIVE_BUTTONS',
        message: `Interactive buttons step "${node.label}" requires 1 to 3 buttons.`
      };
    }
    if (btns.some((b: any) => !String(b?.title || '').trim() || String(b?.title || '').trim().length > 20)) {
      return {
        nodeId: node.id,
        nodeLabel: node.label,
        level: 'error',
        code: 'INVALID_BUTTON_TITLE',
        message: `Every button title in "${node.label}" must be 1 to 20 characters.`
      };
    }
  }

  if (node.type === 'send_list') {
    const rows = Array.isArray(cfg.rows) ? cfg.rows : [];
    if (rows.length === 0 || rows.length > 10) {
      return {
        nodeId: node.id,
        nodeLabel: node.label,
        level: 'error',
        code: 'INVALID_LIST_ROWS',
        message: `Interactive list step "${node.label}" requires 1 to 10 list options.`
      };
    }
  }

  if (node.type === 'condition' && String(cfg.conditionRule || '').toLowerCase() === 'time_of_day') {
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
      return {
        nodeId: node.id,
        nodeLabel: node.label,
        level: 'error',
        code: 'INVALID_TIME_WINDOW',
        message: `Time-of-day condition "${node.label}" requires valid Start and End times (HH:MM).`
      };
    }
    if (cfg.timezone && String(cfg.timezone).trim()) {
      try {
        new Intl.DateTimeFormat('en-GB', { timeZone: String(cfg.timezone).trim() });
      } catch {
        return {
          nodeId: node.id,
          nodeLabel: node.label,
          level: 'error',
          code: 'INVALID_TIMEZONE',
          message: `Condition "${node.label}" has an invalid IANA timezone (${cfg.timezone}).`
        };
      }
    }
  }

  if (node.type === 'assign_agent') {
    const mode = String(cfg.assignMode || '').toLowerCase();
    if (mode !== 'round_robin' && mode !== 'queue_only' && !String(cfg.assignedTo || '').trim() && !String(cfg.chatQueue || '').trim()) {
      return {
        nodeId: node.id,
        nodeLabel: node.label,
        level: 'error',
        code: 'MISSING_ASSIGN_TARGET',
        message: `Assign Agent step "${node.label}" needs Round Robin, a staff member, or a queue name.`
      };
    }
  }

  return null;
}

const LOOP_BREAK_TYPES = new Set(['time_delay', 'delay', 'wait_till', 'wait_reply']);

function nodeBreaksWorkflowLoop(
  node: IWorkflowNode | undefined,
  outgoingEdges: IWorkflowEdge[] = [],
  edgeTakenInCycle?: IWorkflowEdge
): boolean {
  if (!node) return false;
  if (LOOP_BREAK_TYPES.has(node.type)) return true;
  if (node.type === 'send_interactive') {
    const hasButtonBranches = outgoingEdges.some((e) => Boolean(e.sourceHandle));
    if (!hasButtonBranches) return false;
    // If an edge in the cycle exits via a default (un-handled) edge, it does not pause the loop.
    if (edgeTakenInCycle && !edgeTakenInCycle.sourceHandle) return false;
    return outgoingEdges.every((e) => Boolean(e.sourceHandle));
  }
  return false;
}

export function validateWorkflowGraph(
  nodes: IWorkflowNode[],
  edges: IWorkflowEdge[]
): WorkflowValidationResult {
  const errors: WorkflowValidationIssue[] = [];
  const warnings: WorkflowValidationIssue[] = [];

  if (!Array.isArray(nodes) || nodes.length === 0) {
    errors.push({
      level: 'error',
      code: 'EMPTY_WORKFLOW',
      message: 'Workflow has no steps yet.'
    });
    return { valid: false, errors, warnings };
  }

  const nodeMap = new Map<string, IWorkflowNode>();
  for (const n of nodes) nodeMap.set(n.id, n);

  const triggers = nodes.filter((n) => n.category === 'trigger');
  if (triggers.length === 0) {
    warnings.push({
      level: 'warning',
      code: 'NO_TRIGGER',
      message: 'Add a Trigger node so live events can automatically start this flow.'
    });
  } else if (triggers.length > 1) {
    triggers.slice(1).forEach((t) => {
      warnings.push({
        nodeId: t.id,
        nodeLabel: t.label,
        level: 'warning',
        code: 'MULTIPLE_TRIGGERS',
        message: `Multiple triggers detected on one canvas ("${t.label}"). Pick a start trigger in Test or split into separate tabs for independent analytics.`
      });
    });
  }

  // Per-node config checks
  for (const n of nodes) {
    const cfgErr = validateNodeConfig(n);
    if (cfgErr) errors.push(cfgErr);
  }

  // Edge integrity & adjacency build
  const outgoing = new Map<string, IWorkflowEdge[]>();
  for (const e of edges || []) {
    if (e.source === e.target) {
      errors.push({
        nodeId: e.source,
        nodeLabel: nodeMap.get(e.source)?.label,
        level: 'error',
        code: 'SELF_LOOP_EDGE',
        message: `Step "${nodeMap.get(e.source)?.label || e.source}" wires back into itself directly.`
      });
      continue;
    }
    if (!nodeMap.has(e.source) || !nodeMap.has(e.target)) {
      errors.push({
        level: 'error',
        code: 'DANGLING_EDGE',
        message: 'One or more connections reference a removed step.'
      });
      continue;
    }
    if (!outgoing.has(e.source)) outgoing.set(e.source, []);
    outgoing.get(e.source)!.push(e);
  }

  // Reachability from triggers (detect orphan nodes)
  if (triggers.length > 0) {
    const visited = new Set<string>();
    const queue = triggers.map((t) => t.id);
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);
      for (const edge of outgoing.get(id) || []) {
        if (!visited.has(edge.target)) queue.push(edge.target);
      }
    }
    for (const n of nodes) {
      if (!visited.has(n.id)) {
        warnings.push({
          nodeId: n.id,
          nodeLabel: n.label,
          level: 'warning',
          code: 'ORPHAN_NODE',
          message: `Step "${n.label}" is not connected to any Trigger.`
        });
      }
    }
  }

  // Unwired branch warnings on decision nodes
  for (const n of nodes) {
    const outs = outgoing.get(n.id) || [];
    if (n.type === 'condition' || n.type === 'working_hours') {
      const hasTrue = outs.some((e) => (e.sourceHandle || '').toLowerCase() === 'true');
      const hasFalse = outs.some((e) => (e.sourceHandle || '').toLowerCase() === 'false');
      if (!hasTrue || !hasFalse) {
        warnings.push({
          nodeId: n.id,
          nodeLabel: n.label,
          level: 'warning',
          code: 'UNWIRED_BRANCH',
          message: `"${n.label}" has an unwired ${!hasTrue ? 'True' : 'False'} branch.`
        });
      }
    }
  }

  // DFS cycle detection without any delay/wait break
  const state = new Map<string, 'visiting' | 'done'>();
  const stack: string[] = [];

  const edgeStack: IWorkflowEdge[] = [];

  const dfs = (nodeId: string) => {
    state.set(nodeId, 'visiting');
    stack.push(nodeId);
    for (const edge of outgoing.get(nodeId) || []) {
      const st = state.get(edge.target);
      if (st === 'visiting') {
        const cycleStart = stack.indexOf(edge.target);
        const cycleIds = stack.slice(cycleStart);
        const cycleEdges = [...edgeStack.slice(cycleStart), edge];
        const hasDelayBreak = cycleIds.some((id, idx) =>
          nodeBreaksWorkflowLoop(nodeMap.get(id), outgoing.get(id) || [], cycleEdges[idx])
        );
        if (!hasDelayBreak) {
          const targetNode = nodeMap.get(edge.target);
          errors.push({
            nodeId: edge.target,
            nodeLabel: targetNode?.label,
            level: 'error',
            code: 'INFINITE_LOOP_RISK',
            message: `Un-delayed loop back to "${targetNode?.label || edge.target}" would run infinitely. Add a Delay or Wait step inside the loop.`
          });
        }
      } else if (!st) {
        edgeStack.push(edge);
        dfs(edge.target);
        edgeStack.pop();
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
    warnings
  };
}
