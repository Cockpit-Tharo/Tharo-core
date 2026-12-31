import axios from 'axios';
import { Types } from 'mongoose';
import {
  getCeremonyModel,
  getHouseholdModel,
  getMessageJobModel,
  getRoomModel,
  getWeddingAgencyModel,
  getWeddingModelDef,
  getWeddingUserModel,
  getWeddingWorkflowModel,
  getWeddingWorkflowRunModel,
} from '../models';
import type {
  IWeddingWorkflow,
  IWeddingWorkflowEdge,
  IWeddingWorkflowNode,
  WeddingWorkflowCategory,
  WeddingWorkflowStatus,
} from '../models/WeddingWorkflow';
import type { IWeddingWorkflowNodeTrace } from '../models/WeddingWorkflowRun';
import {
  emitWeddingDomainEvent,
  isSafeOutboundWebhookUrl,
} from '../adapters/events/WeddingEventBus';
import { acquireLock, releaseLock } from '../../core/resilience/redisClient';
import { resolveCountryIso2 } from '../utils/phoneUtils';
import { readHouseholdFunctionGroupId } from '../utils/functionGroups';
import {
  buildGuestPortalUrl,
  dispatchDueWeddingMessageJobs,
  resolveEffectiveWabaForWedding,
  resolveHouseholdWhatsAppRecipients,
  runDailyHostDigestSweep,
  triggerVendorSnapshotDispatch,
} from './messagingOrchestrator';
import { handOffHouseholdToHuman } from '../../core/pipo/wedding/weddingGuestConciergeService';
import { isWithinQuietHours } from './weddingAutomationService';
import {
  cloneStarterWorkflowGraph,
  getWeddingNodeDef,
  WEDDING_STARTER_WORKFLOWS,
  WEDDING_WORKFLOW_NODE_CATALOG,
} from './weddingWorkflowCatalog';

export interface WorkflowValidationIssue {
  level: 'error' | 'warning';
  code: string;
  nodeId?: string;
  message: string;
}

export interface WorkflowValidationResult {
  valid: boolean;
  errors: WorkflowValidationIssue[];
  warnings: WorkflowValidationIssue[];
}

export const MAX_WEDDING_WORKFLOW_NODES = 40;

const VALID_TRIGGER_TYPES = new Set(
  WEDDING_WORKFLOW_NODE_CATALOG.filter((n) => n.category === 'trigger').map((n) => n.type)
);

/**
 * Validates DAG structure (exact 1 Trigger, <=40 nodes, cycle-free DFS), ceremony tenant scoping,
 * and SSRF outbound webhook safety.
 */
export async function validateWeddingWorkflowGraph(input: {
  agencyId: string;
  weddingId: string;
  nodes: IWeddingWorkflowNode[];
  edges: IWeddingWorkflowEdge[];
}): Promise<WorkflowValidationResult> {
  const errors: WorkflowValidationIssue[] = [];
  const warnings: WorkflowValidationIssue[] = [];
  const nodes = Array.isArray(input.nodes) ? input.nodes : [];
  const edges = Array.isArray(input.edges) ? input.edges : [];

  if (nodes.length > MAX_WEDDING_WORKFLOW_NODES) {
    errors.push({
      level: 'error',
      code: 'WORKFLOW_NODE_LIMIT_EXCEEDED',
      message: `Workflow cannot exceed ${MAX_WEDDING_WORKFLOW_NODES} nodes.`,
    });
  }

  const nodeMap = new Map<string, IWeddingWorkflowNode>();
  const triggers: IWeddingWorkflowNode[] = [];
  for (const node of nodes) {
    if (!node || !node.id || !node.type) {
      errors.push({
        level: 'error',
        code: 'INVALID_NODE_SHAPE',
        nodeId: node?.id,
        message: 'Every workflow node requires id and type.',
      });
      continue;
    }
    if (nodeMap.has(node.id)) {
      errors.push({
        level: 'error',
        code: 'DUPLICATE_NODE_ID',
        nodeId: node.id,
        message: `Duplicate node ID "${node.id}".`,
      });
      continue;
    }
    const def = getWeddingNodeDef(node.type);
    if (!def) {
      errors.push({
        level: 'error',
        code: 'UNKNOWN_NODE_TYPE',
        nodeId: node.id,
        message: `Unknown wedding node type "${node.type}".`,
      });
      continue;
    }
    nodeMap.set(node.id, node);
    if (def.category === 'trigger' || VALID_TRIGGER_TYPES.has(node.type)) {
      triggers.push(node);
    }
  }

  if (triggers.length === 0) {
    errors.push({
      level: 'error',
      code: 'TRIGGER_REQUIRED',
      message: 'Every workflow requires exactly 1 Trigger node.',
    });
  } else if (triggers.length > 1) {
    errors.push({
      level: 'error',
      code: 'MULTIPLE_TRIGGERS_NOT_ALLOWED',
      nodeId: triggers[1].id,
      message: 'Only 1 Trigger node is permitted per workflow.',
    });
  }

  // Adjacency + edge integrity
  const adj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  for (const id of nodeMap.keys()) {
    adj.set(id, []);
    inDegree.set(id, 0);
  }
  for (const edge of edges) {
    if (!edge?.source || !edge?.target || !nodeMap.has(edge.source) || !nodeMap.has(edge.target)) {
      errors.push({
        level: 'error',
        code: 'DANGLING_EDGE',
        message: 'Edge references a missing source or target node.',
      });
      continue;
    }
    if (edge.source === edge.target) {
      errors.push({
        level: 'error',
        code: 'WORKFLOW_CYCLE_DETECTED',
        nodeId: edge.source,
        message: 'Self-loop cycles are not allowed.',
      });
      continue;
    }
    adj.get(edge.source)!.push(edge.target);
    inDegree.set(edge.target, (inDegree.get(edge.target) || 0) + 1);
  }

  // 3-color DFS cycle detection across the entire graph (0=unvisited, 1=visiting, 2=done)
  const color = new Map<string, 0 | 1 | 2>();
  for (const id of nodeMap.keys()) color.set(id, 0);

  let cycleDetected = false;
  let cycleNodeId: string | undefined;
  const dfsCycle = (u: string) => {
    color.set(u, 1);
    for (const v of adj.get(u) || []) {
      const c = color.get(v) || 0;
      if (c === 1) {
        cycleDetected = true;
        cycleNodeId = v;
        return;
      }
      if (c === 0) {
        dfsCycle(v);
        if (cycleDetected) return;
      }
    }
    color.set(u, 2);
  };
  for (const id of nodeMap.keys()) {
    if (color.get(id) === 0) {
      dfsCycle(id);
      if (cycleDetected) break;
    }
  }
  if (cycleDetected) {
    errors.push({
      level: 'error',
      code: 'WORKFLOW_CYCLE_DETECTED',
      nodeId: cycleNodeId,
      message: 'Workflow graph contains a cycle or infinite loop.',
    });
  }

  // Reachability from trigger -> flag disconnected orphan nodes
  if (triggers.length === 1) {
    const reachable = new Set<string>();
    const q = [triggers[0].id];
    while (q.length > 0) {
      const cur = q.shift()!;
      if (reachable.has(cur)) continue;
      reachable.add(cur);
      for (const nxt of adj.get(cur) || []) {
        if (!reachable.has(nxt)) q.push(nxt);
      }
    }
    for (const node of nodes) {
      if (node.id !== triggers[0].id && !reachable.has(node.id)) {
        warnings.push({
          level: 'warning',
          code: 'ORPHAN_NODE_DISCONNECTED',
          nodeId: node.id,
          message: `"${node.label || node.type}" is disconnected from the Trigger and will not run.`,
        });
      }
    }
  }

  // Scope & required-config checks (ceremonies, action payloads, webhook SSRF)
  const ceremonyIdsToCheck: string[] = [];
  for (const node of nodes) {
    const data = node.data || {};
    if (data.ceremonyId && String(data.ceremonyId).trim()) {
      ceremonyIdsToCheck.push(String(data.ceremonyId).trim());
    }
    if (node.type === 'logic_if_branch' && data.conditionRule === 'invited_to_ceremony') {
      if (!String(data.ceremonyId || '').trim()) {
        errors.push({
          level: 'error',
          code: 'CEREMONY_REQUIRED',
          nodeId: node.id,
          message: 'Select a target Ceremony for the "Invited to Ceremony" branch rule.',
        });
      }
    }
    if (node.type === 'action_send_whatsapp_template') {
      if (!String(data.messageBody || '').trim() && !String(data.templateName || '').trim()) {
        errors.push({
          level: 'error',
          code: 'TEMPLATE_OR_MESSAGE_REQUIRED',
          nodeId: node.id,
          message: 'Send WhatsApp Template node requires a template or message body.',
        });
      }
    }
    if (node.type === 'action_update_household_tag') {
      const op = String(data.operation || 'add_tag');
      if (op === 'append_note' ? !String(data.note || data.tag || '').trim() : !String(data.tag || '').trim()) {
        errors.push({
          level: 'error',
          code: 'TAG_VALUE_REQUIRED',
          nodeId: node.id,
          message: 'Update Household Tag node requires a tag label or note.',
        });
      }
    }
    if (node.type === 'action_notify_planner_or_crew') {
      if (!String(data.title || '').trim() && !String(data.message || '').trim()) {
        errors.push({
          level: 'error',
          code: 'NOTIFICATION_MESSAGE_REQUIRED',
          nodeId: node.id,
          message: 'Notify Planner Team node requires an alert title or message.',
        });
      }
    }
    if (node.type === 'action_http_webhook') {
      const rawUrl = String(data.url || '').trim();
      if (!rawUrl) {
        errors.push({
          level: 'error',
          code: 'WEBHOOK_URL_REQUIRED',
          nodeId: node.id,
          message: 'Outbound Webhook node requires a valid HTTPS URL.',
        });
      } else {
        const safe = await isSafeOutboundWebhookUrl(rawUrl).catch(() => false);
        if (!safe) {
          errors.push({
            level: 'error',
            code: 'UNSAFE_WEBHOOK_URL',
            nodeId: node.id,
            message: 'Outbound Webhook URL must be a public HTTPS endpoint (SSRF blocked).',
          });
        }
      }
    }
  }

  if (ceremonyIdsToCheck.length > 0) {
    const Ceremony = getCeremonyModel();
    for (const cid of ceremonyIdsToCheck) {
      if (!Types.ObjectId.isValid(cid)) {
        errors.push({
          level: 'error',
          code: 'INVALID_CEREMONY_SCOPE',
          message: `Invalid ceremony reference "${cid}".`,
        });
        continue;
      }
      const exists = await Ceremony.exists({
        _id: cid,
        agencyId: input.agencyId,
        weddingId: input.weddingId,
      });
      if (!exists) {
        errors.push({
          level: 'error',
          code: 'INVALID_CEREMONY_SCOPE',
          message: 'Referenced ceremony does not belong to this wedding.',
        });
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export async function listWeddingWorkflows(input: {
  agencyId: string;
  weddingId: string;
}) {
  const Workflow = getWeddingWorkflowModel();
  const workflows = await Workflow.find({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
  })
    .sort({ updatedAt: -1 })
    .lean();
  return {
    workflows,
    starterFlows: WEDDING_STARTER_WORKFLOWS,
    nodeCatalog: WEDDING_WORKFLOW_NODE_CATALOG,
  };
}

export async function createWeddingWorkflow(input: {
  agencyId: string;
  weddingId: string;
  userName?: string;
  name?: string;
  description?: string;
  category?: WeddingWorkflowCategory;
  starterKey?: string;
  nodes?: IWeddingWorkflowNode[];
  edges?: IWeddingWorkflowEdge[];
}) {
  const Workflow = getWeddingWorkflowModel();

  let name = String(input.name || '').trim().slice(0, 120);
  let description = String(input.description || '').trim().slice(0, 400);
  let category: WeddingWorkflowCategory = input.category || 'custom';
  let isStarterClone = false;
  let starterKey: string | undefined;
  let nodes: IWeddingWorkflowNode[] = Array.isArray(input.nodes) ? input.nodes : [];
  let edges: IWeddingWorkflowEdge[] = Array.isArray(input.edges) ? input.edges : [];

  if (input.starterKey) {
    const cloned = cloneStarterWorkflowGraph(String(input.starterKey));
    if (!cloned) {
      const err: any = new Error(`Unknown Wedding starterKey "${input.starterKey}".`);
      err.status = 400;
      err.code = 'UNKNOWN_STARTER_FLOW';
      throw err;
    }
    name = name || cloned.name;
    description = description || cloned.description;
    category = input.category || cloned.category;
    isStarterClone = true;
    starterKey = cloned.starterKey;
    nodes = cloned.nodes;
    edges = cloned.edges;
  } else if (nodes.length === 0) {
    nodes = [
      {
        id: `n_trig_${Date.now().toString(36)}`,
        type: 'trigger_rsvp_updated',
        category: 'trigger',
        label: 'RSVP Updated',
        position: { x: 100, y: 180 },
        data: { rsvpFilter: 'any' },
      },
    ];
    name = name || 'Untitled Wedding Workflow';
  }

  const validation = await validateWeddingWorkflowGraph({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    nodes,
    edges,
  });
  if (!validation.valid) {
    const firstErr = validation.errors[0];
    const err: any = new Error(firstErr.message);
    err.status = 400;
    err.code = firstErr.code;
    err.validation = validation;
    throw err;
  }

  const created = await Workflow.create({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    name: name || 'Untitled Wedding Workflow',
    description,
    category,
    isStarterClone,
    ...(starterKey ? { starterKey } : {}),
    status: 'draft',
    nodes,
    edges,
    updatedBy: input.userName || 'Planner',
  });

  return {
    workflow: created.toObject(),
    validation,
  };
}

export async function updateWeddingWorkflow(input: {
  agencyId: string;
  weddingId: string;
  workflowId: string;
  userName?: string;
  name?: string;
  description?: string;
  category?: WeddingWorkflowCategory;
  status?: WeddingWorkflowStatus;
  nodes?: IWeddingWorkflowNode[];
  edges?: IWeddingWorkflowEdge[];
  viewport?: { x: number; y: number; zoom: number };
}) {
  if (!Types.ObjectId.isValid(input.workflowId)) {
    const err: any = new Error('Workflow not found.');
    err.status = 404;
    throw err;
  }
  const Workflow = getWeddingWorkflowModel();
  const wf = await Workflow.findOne({
    _id: input.workflowId,
    agencyId: input.agencyId,
    weddingId: input.weddingId,
  });
  if (!wf) {
    const err: any = new Error('Workflow not found.');
    err.status = 404;
    throw err;
  }

  const nextNodes = Array.isArray(input.nodes) ? input.nodes : wf.nodes;
  const nextEdges = Array.isArray(input.edges) ? input.edges : wf.edges;

  const validation = await validateWeddingWorkflowGraph({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    nodes: nextNodes,
    edges: nextEdges,
  });
  if (!validation.valid) {
    const firstErr = validation.errors[0];
    const err: any = new Error(firstErr.message);
    err.status = 400;
    err.code = firstErr.code;
    err.validation = validation;
    throw err;
  }

  if (input.name !== undefined) {
    const cleanName = String(input.name || '').trim().slice(0, 120);
    if (!cleanName) {
      const err: any = new Error('Workflow name cannot be empty.');
      err.status = 400;
      throw err;
    }
    wf.name = cleanName;
  }
  if (input.description !== undefined) {
    wf.description = String(input.description || '').trim().slice(0, 400);
  }
  if (input.category !== undefined) {
    wf.category = input.category;
  }
  if (input.status !== undefined && ['draft', 'active', 'paused'].includes(input.status)) {
    wf.status = input.status;
  }
  if (Array.isArray(input.nodes)) {
    wf.nodes = nextNodes;
    wf.markModified('nodes');
  }
  if (Array.isArray(input.edges)) {
    wf.edges = nextEdges;
    wf.markModified('edges');
  }
  if (input.viewport && typeof input.viewport === 'object') {
    wf.viewport = {
      x: Number(input.viewport.x || 80),
      y: Number(input.viewport.y || 60),
      zoom: Math.max(0.25, Math.min(2, Number(input.viewport.zoom || 1))),
    };
  }
  wf.version = Number(wf.version || 1) + 1;
  if (input.userName) wf.updatedBy = input.userName;

  await wf.save();
  return {
    workflow: wf.toObject(),
    validation,
  };
}

export async function deleteWeddingWorkflow(input: {
  agencyId: string;
  weddingId: string;
  workflowId: string;
}) {
  if (!Types.ObjectId.isValid(input.workflowId)) {
    const err: any = new Error('Workflow not found.');
    err.status = 404;
    throw err;
  }
  const Workflow = getWeddingWorkflowModel();
  const deleted = await Workflow.findOneAndDelete({
    _id: input.workflowId,
    agencyId: input.agencyId,
    weddingId: input.weddingId,
  }).lean();
  if (!deleted) {
    const err: any = new Error('Workflow not found.');
    err.status = 404;
    throw err;
  }
  return { deleted: true, workflowId: String(deleted._id) };
}

function evaluateWorkflowCondition(params: {
  rule: string;
  expectedValue?: string;
  ceremonyId?: string;
  wedding: any;
  household: any;
  rooms: any[];
}): boolean {
  const { rule, expectedValue = '', ceremonyId, wedding, household, rooms } = params;
  const val = String(expectedValue || '').trim().toLowerCase();
  const members: any[] = Array.isArray(household?.members) ? household.members : [];
  const targetCerId = ceremonyId || '';

  switch (rule) {
    case 'rsvp_is': {
      const { normalizeRsvpStatus } = require('../utils/weddingStatusCanonical');
      return normalizeRsvpStatus(household?.rsvpStatus) === normalizeRsvpStatus(val || 'pending');
    }
    case 'side_is':
      return (
        String(household?.side || '').toLowerCase() === val ||
        household?.side === 'both'
      );
    case 'is_outstation':
      return household?.guestOrigin === 'outstation' || household?.guestOrigin === 'nri' || household?.needsPickup === 'yes';
    case 'function_group_is': {
      const hhGroupId = readHouseholdFunctionGroupId(household).toLowerCase();
      if (!val || val === '__unassigned__') return !hhGroupId;
      return hhGroupId === val;
    }
    case 'invited_to_ceremony':
      if (!targetCerId) return true;
      return members.some((m) =>
        (m.invitedCeremonyIds || []).some((cid: any) => String(cid) === String(targetCerId))
      );
    case 'has_travel_leg':
      return members.some((m) => Array.isArray(m.travelLegs) && m.travelLegs.length > 0);
    case 'missing_travel':
      return !members.some((m) => Array.isArray(m.travelLegs) && m.travelLegs.length > 0);
    case 'has_id_proof':
      return members.some((m) => Boolean(m.idDocKey));
    case 'missing_id_proof': {
      const stays =
        household?.needsRoom === 'yes' ||
        ((household?.needsRoom === 'unknown' || !household?.needsRoom) && household?.guestOrigin !== 'local') ||
        rooms.length > 0;
      if (!stays) return false;
      const attending = members.filter((m) =>
        (m.ceremonyRsvps || []).some((r: any) => r.status === 'attending')
      );
      const checkList = attending.length > 0 ? attending : members;
      return checkList.some((m) => !m.idDocKey);
    }
    case 'has_room_assigned':
      return rooms.some((r) => r.visibility === 'published' || r.visibility === 'checked_in');
    case 'pipo_mode_is':
      return String(household?.pipoChatMode || 'pipo').toLowerCase() === (val || 'pipo');
    case 'album_url_present':
      return Boolean(String(wedding?.officialAlbumUrl || '').trim());
    default:
      return true;
  }
}

function renderWorkflowMessageVariables(params: {
  template: string;
  wedding: any;
  household: any;
  ceremony?: any;
  hidePrivateVenue?: boolean;
}): string {
  const cNames = params.wedding?.coupleNames
    ? `${params.wedding.coupleNames.partner1 || ''} & ${params.wedding.coupleNames.partner2 || ''}`.trim()
    : params.wedding?.title || 'Wedding Celebration';
  const hhName = params.household?.householdName || 'Family';
  const salutation = params.household?.salutation || '';
  const cerName = params.ceremony?.title || 'Ceremony';
  const venuePin = params.hidePrivateVenue
    ? 'Shared after confirmation inside your invite'
    : params.ceremony?.venueName || params.wedding?.venueName || params.wedding?.venueCity || '';
  const portalLink = params.household?.accessToken
    ? buildGuestPortalUrl(params.wedding, params.household.accessToken)
    : '';
  const albumUrl = String(params.wedding?.officialAlbumUrl || '').trim();

  return String(params.template || '')
    .replace(/\{\{\s*coupleNames\s*\}\}|\{\{\s*couple_names\s*\}\}/g, cNames)
    .replace(/\{\{\s*householdName\s*\}\}|\{\{\s*household_name\s*\}\}/g, hhName)
    .replace(/\{\{\s*salutation\s*\}\}/g, salutation)
    .replace(/\{\{\s*ceremonyName\s*\}\}|\{\{\s*ceremony_title\s*\}\}/g, cerName)
    .replace(/\{\{\s*venuePin\s*\}\}|\{\{\s*venue_name\s*\}\}/g, venuePin)
    .replace(/\{\{\s*portalLink\s*\}\}|\{\{\s*portal_link\s*\}\}/g, portalLink)
    .replace(/\{\{\s*albumUrl\s*\}\}/g, albumUrl)
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function resolveBranchOrderAndNext(
  node: IWeddingWorkflowNode,
  edges: IWeddingWorkflowEdge[],
  branchHandle?: string
): string[] {
  const outgoing = edges.filter((e) => e.source === node.id);
  if (node.type === 'logic_if_branch' && branchHandle) {
    return outgoing
      .filter((e) => (e.sourceHandle || 'default').toLowerCase() === branchHandle.toLowerCase())
      .map((e) => e.target);
  }
  return outgoing.map((e) => e.target);
}

/**
 * Safely executes a Wedding Visual Workflow DAG on either a specific household
 * or matched batch audience, supporting both `dry_run` test simulation and `live` execution.
 */
export async function executeWeddingWorkflow(input: {
  agencyId: string;
  weddingId: string;
  workflow: IWeddingWorkflow | any;
  mode: 'live' | 'dry_run';
  householdId?: string;
  now?: Date;
  runWindowKey?: string;
  triggerPayload?: Record<string, any>;
}) {
  const Workflow = getWeddingWorkflowModel();
  const Run = getWeddingWorkflowRunModel();
  const Wedding = getWeddingModelDef();
  const Ceremony = getCeremonyModel();
  const Household = getHouseholdModel();
  const Room = getRoomModel();
  const MessageJob = getMessageJobModel();
  const WeddingUser = getWeddingUserModel();

  const now = input.now || new Date();
  const wf = input.workflow;
  const nodes: IWeddingWorkflowNode[] = Array.isArray(wf.nodes) ? wf.nodes : [];
  const edges: IWeddingWorkflowEdge[] = Array.isArray(wf.edges) ? wf.edges : [];
  const triggerNode = nodes.find((n) => VALID_TRIGGER_TYPES.has(n.type));
  if (!triggerNode) {
    const err: any = new Error('Workflow has no Trigger node.');
    err.status = 400;
    err.code = 'TRIGGER_REQUIRED';
    throw err;
  }

  const wedding = await Wedding.findOne({
    _id: input.weddingId,
    agencyId: input.agencyId,
  }).lean();
  if (!wedding) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }

  const [agency, ceremonies, householdsAll, roomsAll] = await Promise.all([
    getWeddingAgencyModel().findById(wedding.agencyId).lean(),
    Ceremony.find({ weddingId: wedding._id }).sort({ startTime: 1 }).lean(),
    input.householdId
      ? Household.find({ _id: input.householdId, weddingId: wedding._id, agencyId: wedding.agencyId }).lean()
      : Household.find({ weddingId: wedding._id, agencyId: wedding.agencyId }).sort({ createdAt: 1 }).limit(100).lean(),
    Room.find({ weddingId: wedding._id, agencyId: wedding.agencyId })
      .select('_id visibility assignedHouseholdId roomNumber hotelName')
      .lean(),
  ]);
  const senderResolved = agency ? resolveEffectiveWabaForWedding(agency, wedding) : null;

  const targetCerId = String(triggerNode.data?.ceremonyId || '').trim();
  const targetCeremony =
    (targetCerId ? ceremonies.find((c: any) => String(c._id) === targetCerId) : null) ||
    ceremonies.find((c: any) => c.state !== 'completed') ||
    ceremonies[0] ||
    null;

  const isHostDigestTrigger =
    triggerNode.type === 'trigger_daily_or_vendor_schedule' &&
    triggerNode.data?.scheduleKind === 'host_daily_digest';
  const isVendorTrigger =
    triggerNode.type === 'trigger_daily_or_vendor_schedule' &&
    triggerNode.data?.scheduleKind === 'vendor_snapshots';

  const sampleHouseholds: any[] =
    householdsAll.length > 0
      ? input.mode === 'dry_run' && !input.householdId
        ? householdsAll.slice(0, 1)
        : householdsAll
      : [
          {
            _id: undefined,
            householdName: 'Sample Guest Family',
            salutation: 'Shri',
            side: 'bride',
            rsvpStatus: 'pending',
            guestOrigin: 'outstation',
            needsPickup: 'no',
            customTags: [],
            whatsappOptOut: false,
            pipoChatMode: 'pipo',
            members: [],
          },
        ];

  const runWindowKey =
    input.runWindowKey ||
    `${input.mode}_${now.toISOString().slice(0, 13)}_${Math.random().toString(36).slice(2, 7)}`;

  const tz = String(wedding.venueTimezone || 'Asia/Kolkata');
  const roomsByHh = new Map<string, any[]>();
  for (const r of roomsAll) {
    if (!r.assignedHouseholdId) continue;
    const key = String(r.assignedHouseholdId);
    const list = roomsByHh.get(key) || [];
    list.push(r);
    roomsByHh.set(key, list);
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const traces: IWeddingWorkflowNodeTrace[] = [];
  let sentCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  let quietHoursHalted = false;
  let totalHouseholdsProcessed = 0;
  const defaultCountry = resolveCountryIso2(wedding.venueCountry);

  // Vendor or Host Digest wedding-level runs execute once (not per household)
  const householdsToEvaluate =
    isHostDigestTrigger || isVendorTrigger ? sampleHouseholds.slice(0, 1) : sampleHouseholds;

  for (const hh of householdsToEvaluate) {
    totalHouseholdsProcessed += 1;
    const hhRooms = hh?._id ? roomsByHh.get(String(hh._id)) || [] : [];
    const visited = new Set<string>();
    const queue: string[] = [triggerNode.id];

    while (queue.length > 0) {
      const curId = queue.shift()!;
      if (visited.has(curId)) continue;
      visited.add(curId);
      const node = nodeMap.get(curId);
      if (!node) continue;

      if (node.category === 'trigger') {
        traces.push({
          nodeId: node.id,
          nodeType: node.type,
          nodeLabel: node.label,
          status: 'passed',
          message: `Trigger matched (${hh.householdName})`,
          executedAt: new Date(),
        });
        queue.push(...resolveBranchOrderAndNext(node, edges));
        continue;
      }

      if (node.type === 'logic_audience_filter') {
        const { normalizeRsvpStatus } = require('../utils/weddingStatusCanonical');
        const d = node.data || {};
        let matched = true;
        if (d.rsvpStatus && d.rsvpStatus !== 'all') {
          if (normalizeRsvpStatus(hh.rsvpStatus) !== normalizeRsvpStatus(String(d.rsvpStatus))) matched = false;
        }
        if (d.side && d.side !== 'all') {
          if (hh.side !== d.side && hh.side !== 'both') matched = false;
        }
        if (d.outstationOnly && hh.guestOrigin === 'local' && hh.needsPickup !== 'yes') matched = false;
        if (d.functionGroupId) {
          const hhGroupId = readHouseholdFunctionGroupId(hh);
          const wantedFg = String(d.functionGroupId).trim();
          if (wantedFg === '__unassigned__') {
            if (hhGroupId) matched = false;
          } else if (hhGroupId !== wantedFg) {
            matched = false;
          }
        }
        if (d.tag) {
          const tags = Array.isArray(hh.customTags) ? hh.customTags.map(String) : [];
          if (!tags.includes(String(d.tag))) matched = false;
        }
        if (d.ceremonyId && hh?._id) {
          const members: any[] = Array.isArray(hh.members) ? hh.members : [];
          const invited = members.some((m) =>
            (m.invitedCeremonyIds || []).some((cid: any) => String(cid) === String(d.ceremonyId))
          );
          if (!invited) matched = false;
        }

        if (!matched) {
          skippedCount += 1;
          traces.push({
            nodeId: node.id,
            nodeType: node.type,
            nodeLabel: node.label,
            status: 'skipped',
            skipReason: 'audience_filtered_out',
            message: `${hh.householdName} excluded by audience filter`,
            executedAt: new Date(),
          });
          continue;
        }
        traces.push({
          nodeId: node.id,
          nodeType: node.type,
          nodeLabel: node.label,
          status: 'passed',
          message: `${hh.householdName} matched audience filter`,
          executedAt: new Date(),
        });
        queue.push(...resolveBranchOrderAndNext(node, edges));
        continue;
      }

      if (node.type === 'logic_if_branch') {
        const passed = evaluateWorkflowCondition({
          rule: String(node.data?.conditionRule || 'rsvp_is'),
          expectedValue: String(node.data?.expectedValue || ''),
          ceremonyId: String(node.data?.ceremonyId || targetCerId || ''),
          wedding,
          household: hh,
          rooms: hhRooms,
        });
        const branch = passed ? 'true' : 'false';
        traces.push({
          nodeId: node.id,
          nodeType: node.type,
          nodeLabel: node.label,
          status: 'passed',
          message: `Condition evaluated to ${branch.toUpperCase()} for ${hh.householdName}`,
          executedAt: new Date(),
        });
        queue.push(...resolveBranchOrderAndNext(node, edges, branch));
        continue;
      }

      if (node.type === 'logic_wait_delay') {
        const quietCfg = {
          enabled: node.data?.quietHoursEnabled !== false,
          startLocal: String(node.data?.quietStartLocal || '22:00'),
          endLocal: String(node.data?.quietEndLocal || '07:00'),
        };
        if (isWithinQuietHours(now, tz, quietCfg)) {
          skippedCount += 1;
          quietHoursHalted = true;
          traces.push({
            nodeId: node.id,
            nodeType: node.type,
            nodeLabel: node.label,
            status: 'skipped',
            skipReason: 'quiet_hours',
            message: `Held inside venue Quiet Hours (${quietCfg.startLocal}-${quietCfg.endLocal} ${tz})`,
            executedAt: new Date(),
          });
          // Do not execute downstream sends during quiet hours
          continue;
        }
        traces.push({
          nodeId: node.id,
          nodeType: node.type,
          nodeLabel: node.label,
          status: 'passed',
          message: `Delay / Quiet Hours check passed (${tz})`,
          executedAt: new Date(),
        });
        queue.push(...resolveBranchOrderAndNext(node, edges));
        continue;
      }

      if (node.type === 'action_update_household_tag') {
        const tag = String(node.data?.tag || '').trim();
        const note = String(node.data?.note || '').trim();
        const op = String(node.data?.operation || 'add_tag');
        if (input.mode === 'live' && hh?._id) {
          if (op === 'remove_tag' && tag) {
            await Household.updateOne({ _id: hh._id }, { $pull: { customTags: tag } });
          } else if (tag) {
            await Household.updateOne({ _id: hh._id }, { $addToSet: { customTags: tag } });
          }
          if (note) {
            await Household.updateOne({ _id: hh._id }, { $set: { internalNotes: note.slice(0, 400) } });
          }
        }
        traces.push({
          nodeId: node.id,
          nodeType: node.type,
          nodeLabel: node.label,
          status: 'passed',
          message:
            input.mode === 'dry_run'
              ? `[Dry Run] Would update tag "${tag || note}" on ${hh.householdName}`
              : `Updated household tag "${tag || note}" on ${hh.householdName}`,
          executedAt: new Date(),
        });
        queue.push(...resolveBranchOrderAndNext(node, edges));
        continue;
      }

      if (node.type === 'action_set_pipo_mode') {
        const targetMode = node.data?.mode === 'pipo' ? 'pipo' : 'human';
        const reason = String(node.data?.reason || 'Switched by Wedding Workflow');
        if (input.mode === 'live' && hh?._id) {
          if (targetMode === 'human') {
            // 100% permanent manual Human handoff (zero auto-resume)
            await handOffHouseholdToHuman({
              agencyId: String(wedding.agencyId),
              weddingId: String(wedding._id),
              householdId: String(hh._id),
              reason,
              actorRole: 'system',
              actorName: 'Wedding Automate Workflow',
            });
          } else {
            await Household.updateOne(
              { _id: hh._id },
              {
                $set: { pipoChatMode: 'pipo' },
                $unset: { pipoHandedOffReason: 1, pipoHandedOffAt: 1 },
              }
            );
            await emitWeddingDomainEvent({
              agencyId: String(wedding.agencyId),
              weddingId: String(wedding._id),
              eventName: 'chat.pipo_mode_changed',
              audience: 'planner',
              data: {
                householdId: String(hh._id),
                householdName: hh.householdName,
                pipoChatMode: 'pipo',
                reason,
              },
            }).catch(() => null);
          }
        }
        traces.push({
          nodeId: node.id,
          nodeType: node.type,
          nodeLabel: node.label,
          status: 'passed',
          message:
            input.mode === 'dry_run'
              ? `[Dry Run] Would switch ${hh.householdName} to ${targetMode.toUpperCase()} mode`
              : `Switched ${hh.householdName} permanently to ${targetMode.toUpperCase()} mode`,
          executedAt: new Date(),
        });
        queue.push(...resolveBranchOrderAndNext(node, edges));
        continue;
      }

      if (node.type === 'action_notify_planner_or_crew') {
        const msg = renderWorkflowMessageVariables({
          template: String(node.data?.message || node.data?.title || 'Wedding alert'),
          wedding,
          household: hh,
          ceremony: targetCeremony,
        });
        if (input.mode === 'live') {
          await emitWeddingDomainEvent({
            agencyId: String(wedding.agencyId),
            weddingId: String(wedding._id),
            eventName: 'workflow.alert',
            audience: node.data?.audience === 'crew' ? 'crew' : node.data?.audience === 'host' ? 'host' : 'planner',
            data: {
              workflowId: String(wf._id),
              title: String(node.data?.title || 'Workflow Notification'),
              message: msg,
              householdId: hh?._id ? String(hh._id) : undefined,
            },
          }).catch(() => null);
        }
        traces.push({
          nodeId: node.id,
          nodeType: node.type,
          nodeLabel: node.label,
          status: 'passed',
          message:
            input.mode === 'dry_run'
              ? `[Dry Run] Would notify ${node.data?.audience || 'planner'}: ${msg}`
              : `Dispatched alert to ${node.data?.audience || 'planner'}`,
          executedAt: new Date(),
        });
        queue.push(...resolveBranchOrderAndNext(node, edges));
        continue;
      }

      if (node.type === 'action_http_webhook') {
        const url = String(node.data?.url || '').trim();
        const safe = url ? await isSafeOutboundWebhookUrl(url).catch(() => false) : false;
        if (!safe) {
          failedCount += 1;
          traces.push({
            nodeId: node.id,
            nodeType: node.type,
            nodeLabel: node.label,
            status: 'failed',
            skipReason: 'unsafe_webhook_url',
            message: 'Blocked outbound webhook URL by SSRF safety guard.',
            executedAt: new Date(),
          });
          continue;
        }
        if (input.mode === 'live') {
          try {
            await axios.post(
              url,
              {
                workflowId: String(wf._id),
                weddingId: String(wedding._id),
                householdId: hh?._id ? String(hh._id) : null,
                householdName: hh?.householdName || null,
                triggeredAt: now.toISOString(),
                triggerPayload: input.triggerPayload || {},
              },
              { timeout: 5000, maxRedirects: 0 }
            );
          } catch (err: any) {
            failedCount += 1;
            traces.push({
              nodeId: node.id,
              nodeType: node.type,
              nodeLabel: node.label,
              status: 'failed',
              message: `Webhook failed: ${err?.message || 'Request error'}`,
              executedAt: new Date(),
            });
            continue;
          }
        }
        traces.push({
          nodeId: node.id,
          nodeType: node.type,
          nodeLabel: node.label,
          status: 'passed',
          message:
            input.mode === 'dry_run'
              ? `[Dry Run] SSRF verified; would POST JSON to ${url}`
              : `Webhook POST delivered to ${url}`,
          executedAt: new Date(),
        });
        queue.push(...resolveBranchOrderAndNext(node, edges));
        continue;
      }

      if (node.type === 'action_send_whatsapp_template') {
        const recipientRole = String(node.data?.recipientRole || 'guest_household');

        // Sender offboarded guard
        if (senderResolved?.connectionStatus === 'offboarded_reconnecting') {
          skippedCount += 1;
          traces.push({
            nodeId: node.id,
            nodeType: node.type,
            nodeLabel: node.label,
            status: 'skipped',
            skipReason: 'sender_offboarded',
            message: 'WhatsApp sender is offboarded_reconnecting — skipped safely',
            executedAt: new Date(),
          });
          continue;
        }

        // Venue timezone Quiet Hours guard
        const quietCfg = {
          enabled: true,
          startLocal: '22:00',
          endLocal: '07:00',
        };
        if (input.mode === 'live' && isWithinQuietHours(now, tz, quietCfg)) {
          skippedCount += 1;
          traces.push({
            nodeId: node.id,
            nodeType: node.type,
            nodeLabel: node.label,
            status: 'skipped',
            skipReason: 'quiet_hours',
            message: `Skipped during quiet hours (${tz})`,
            executedAt: new Date(),
          });
          continue;
        }

        if (recipientRole === 'authorized_hosts') {
          if (input.mode === 'dry_run') {
            const hostsCount = await WeddingUser.countDocuments({
              agencyId: wedding.agencyId,
              role: 'host',
              allowedWeddingIds: wedding._id,
              isActive: { $ne: false },
            });
            traces.push({
              nodeId: node.id,
              nodeType: node.type,
              nodeLabel: node.label,
              status: 'passed',
              message: `[Dry Run] Would send side-isolated host digest to ${hostsCount} authorized hosts`,
              executedAt: new Date(),
            });
            sentCount += hostsCount > 0 ? hostsCount : 1;
          } else {
            skippedCount += 1;
            traces.push({
              nodeId: node.id,
              nodeType: node.type,
              nodeLabel: node.label,
              status: 'skipped',
              skipReason: 'retired_feature',
              message: 'Daily Host Digest is retired and disabled.',
              executedAt: new Date(),
            });
          }
          queue.push(...resolveBranchOrderAndNext(node, edges));
          continue;
        }

        if (recipientRole === 'caterer_contact' || recipientRole === 'hotel_desk_contact') {
          if (input.mode === 'dry_run') {
            traces.push({
              nodeId: node.id,
              nodeType: node.type,
              nodeLabel: node.label,
              status: 'passed',
              message: `[Dry Run] Would dispatch zero-PII ${recipientRole} snapshot`,
              executedAt: new Date(),
            });
            sentCount += 1;
          } else {
            const target =
              recipientRole === 'hotel_desk_contact' ? 'hotel_desk_t24' : 'caterer_t24';
            try {
              await triggerVendorSnapshotDispatch({
                agencyId: String(wedding.agencyId),
                weddingId: String(wedding._id),
                target,
              });
              sentCount += 1;
              traces.push({
                nodeId: node.id,
                nodeType: node.type,
                nodeLabel: node.label,
                status: 'passed',
                message: `Dispatched zero-PII ${target} snapshot`,
                executedAt: new Date(),
              });
            } catch (snapErr: any) {
              skippedCount += 1;
              traces.push({
                nodeId: node.id,
                nodeType: node.type,
                nodeLabel: node.label,
                status: 'skipped',
                skipReason: 'vendor_phone_unset',
                message: snapErr?.message || 'Vendor contact unavailable',
                executedAt: new Date(),
              });
            }
          }
          queue.push(...resolveBranchOrderAndNext(node, edges));
          continue;
        }

        // Guest household guards
        if (hh.whatsappOptOut) {
          skippedCount += 1;
          traces.push({
            nodeId: node.id,
            nodeType: node.type,
            nodeLabel: node.label,
            status: 'skipped',
            skipReason: 'opted_out',
            message: `${hh.householdName} opted out of WhatsApp`,
            executedAt: new Date(),
          });
          continue;
        }

        if (node.data?.requireAlbumUrl && !String(wedding.officialAlbumUrl || '').trim()) {
          skippedCount += 1;
          traces.push({
            nodeId: node.id,
            nodeType: node.type,
            nodeLabel: node.label,
            status: 'skipped',
            skipReason: 'missing_album_url',
            message: 'Skipped: official Google Photos / Drive Album URL not set',
            executedAt: new Date(),
          });
          continue;
        }

        if (
          (node.data?.respectRoomVisibility !== false && triggerNode.type === 'trigger_room_revealed') ||
          node.data?.requireVisibleRoom
        ) {
          const hasVisibleRoom = hhRooms.some(
            (r) => r.visibility === 'published' || r.visibility === 'checked_in'
          );
          if (!hasVisibleRoom) {
            skippedCount += 1;
            traces.push({
              nodeId: node.id,
              nodeType: node.type,
              nodeLabel: node.label,
              status: 'skipped',
              skipReason: 'room_visibility_off',
              message: `Skipped: Room Visibility is OFF for ${hh.householdName}`,
              executedAt: new Date(),
            });
            continue;
          }
        }

        const ceremonyIdForMsg = String(node.data?.ceremonyId || targetCerId || '').trim();
        const cerObj =
          (ceremonyIdForMsg
            ? ceremonies.find((c: any) => String(c._id) === ceremonyIdForMsg)
            : targetCeremony) || null;
        if (ceremonyIdForMsg && cerObj && hh?._id) {
          const members: any[] = Array.isArray(hh.members) ? hh.members : [];
          const invited = members.some((m) =>
            (m.invitedCeremonyIds || []).some((cid: any) => String(cid) === String(cerObj._id))
          );
          if (!invited) {
            skippedCount += 1;
            traces.push({
              nodeId: node.id,
              nodeType: node.type,
              nodeLabel: node.label,
              status: 'skipped',
              skipReason: 'uninvited_ceremony',
              message: `Skipped: ${hh.householdName} is not invited to private ceremony "${cerObj.title}"`,
              executedAt: new Date(),
            });
            continue;
          }
        }

        const hidePrivateVenue = Boolean(
          node.data?.respectPrivateVenues !== false &&
            (cerObj?.isPrivate ||
              (wedding.rsvpConfig as any)?.hidePrivateVenueDetails ||
              (wedding as any).hidePrivateVenueDetails)
        );
        const bodyText = renderWorkflowMessageVariables({
          template: String(
            node.data?.messageBody ||
              'Namaste {{salutation}} {{householdName}}! View details for {{coupleNames}}: {{portalLink}}'
          ),
          wedding,
          household: hh,
          ceremony: cerObj,
          hidePrivateVenue,
        });

        if (input.mode === 'dry_run') {
          sentCount += 1;
          traces.push({
            nodeId: node.id,
            nodeType: node.type,
            nodeLabel: node.label,
            status: 'passed',
            message: `[Dry Run] Ready for ${hh.householdName}: "${bodyText.slice(0, 120)}"`,
            executedAt: new Date(),
          });
          queue.push(...resolveBranchOrderAndNext(node, edges));
          continue;
        }

        if (!hh?._id) continue;
        const recipients = resolveHouseholdWhatsAppRecipients(hh, { defaultCountry });
        if (recipients.length === 0) {
          skippedCount += 1;
          traces.push({
            nodeId: node.id,
            nodeType: node.type,
            nodeLabel: node.label,
            status: 'skipped',
            skipReason: 'no_valid_phone',
            message: `Skipped: no valid WhatsApp phone on ${hh.householdName}`,
            executedAt: new Date(),
          });
          continue;
        }

        const portalLink = buildGuestPortalUrl(wedding, hh.accessToken);
        for (const rec of recipients) {
          const idem = `wf:${String(wf._id)}:${String(hh._id)}:${rec.phoneE164}:${runWindowKey}`;
          const exists = await MessageJob.exists({ idempotencyKey: idem });
          if (exists) {
            skippedCount += 1;
            traces.push({
              nodeId: node.id,
              nodeType: node.type,
              nodeLabel: node.label,
              status: 'skipped',
              skipReason: 'already_sent',
              message: `Idempotent skip for ${rec.phoneE164} in window ${runWindowKey}`,
              executedAt: new Date(),
            });
            continue;
          }
          await MessageJob.create({
            agencyId: wedding.agencyId,
            weddingId: wedding._id,
            householdId: hh._id,
            ...(rec.memberId && !rec.isPrimary ? { memberId: rec.memberId } : {}),
            ...(cerObj?._id ? { ceremonyId: cerObj._id } : {}),
            recipientPhoneE164: rec.phoneE164,
            recipientName: rec.recipientName || hh.householdName,
            idempotencyKey: idem,
            triggerType: 'auto',
            autoStage: 'automation_rule',
            templateCategory: 'utility_template',
            templateName: String(node.data?.templateName || 'tharo_wedding_utility_v1'),
            resolvedBody: bodyText,
            templateVariables: [bodyText],
            portalLink,
            scheduledFor: now,
            priority: 3,
            status: 'queued',
            isDemoSimulated: Boolean(wedding.isDemo),
          });
          sentCount += 1;
        }
        traces.push({
          nodeId: node.id,
          nodeType: node.type,
          nodeLabel: node.label,
          status: 'passed',
          message: `Queued WhatsApp template for ${hh.householdName}`,
          executedAt: new Date(),
        });
        queue.push(...resolveBranchOrderAndNext(node, edges));
      }
    }
  }

  if (input.mode === 'live' && sentCount > 0) {
    await dispatchDueWeddingMessageJobs(Math.max(25, sentCount), String(wedding._id)).catch(() => null);
  }

  const runStatus =
    failedCount > 0 && sentCount === 0
      ? 'failed'
      : failedCount > 0
      ? 'partial'
      : sentCount > 0
      ? 'completed'
      : quietHoursHalted || skippedCount > 0
      ? 'skipped'
      : 'completed';

  const runKey = `${input.mode}_${runWindowKey}_${totalHouseholdsProcessed}_${Date.now()}`;
  const runDoc = await Run.create({
    agencyId: wedding.agencyId,
    weddingId: wedding._id,
    workflowId: wf._id,
    workflowName: wf.name,
    runKey,
    mode: input.mode,
    triggerType: triggerNode.type,
    ...(householdsToEvaluate.length === 1 && householdsToEvaluate[0]?._id
      ? {
          householdId: householdsToEvaluate[0]._id,
          householdName: householdsToEvaluate[0].householdName,
        }
      : {}),
    status: runStatus,
    nodeTraces: traces.slice(0, 120),
    sentCount,
    skippedCount,
    failedCount,
    startedAt: now,
    finishedAt: new Date(),
  });

  if (input.mode === 'live') {
    await Workflow.updateOne(
      { _id: wf._id },
      {
        $set: { lastRunAt: now },
        $inc: {
          'stats.runsCount': 1,
          'stats.sentCount': sentCount,
          'stats.skippedCount': skippedCount,
          'stats.failedCount': failedCount,
        },
      }
    ).catch(() => null);
  }

  return {
    run: runDoc.toObject(),
    nodeTraces: traces,
    sentCount,
    skippedCount,
    failedCount,
    status: runStatus,
  };
}

export async function runWeddingWorkflowScheduledSweep(now = new Date()): Promise<{
  scannedWorkflows: number;
  runsCreated: number;
  sentCount: number;
  skippedCount: number;
  failedCount: number;
}> {
  const lockToken = await acquireLock('lock:wedding:workflows:sweep', 50).catch(() => 'local');
  if (!lockToken) {
    return { scannedWorkflows: 0, runsCreated: 0, sentCount: 0, skippedCount: 0, failedCount: 0 };
  }

  try {
    const Workflow = getWeddingWorkflowModel();
    const Wedding = getWeddingModelDef();
    const activeWorkflows = await Workflow.find({ status: 'active' }).limit(40).lean();
    let runsCreated = 0;
    let sentCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    const windowHourKey = now.toISOString().slice(0, 13);

    for (const wf of activeWorkflows) {
      const wed = await Wedding.findById(wf.weddingId)
        .select('isDemo status venueTimezone')
        .lean();
      if (!wed || wed.isDemo || wed.status === 'archived') continue;

      const triggerNode = (wf.nodes || []).find((n) => VALID_TRIGGER_TYPES.has(n.type));
      if (!triggerNode) continue;
      if (
        ![
          'trigger_ceremony_offset',
          'trigger_missing_travel_or_id',
          'trigger_daily_or_vendor_schedule',
          'trigger_post_wedding',
        ].includes(triggerNode.type)
      ) {
        continue;
      }

      if (triggerNode.data?.scheduleTimeLocal) {
        const targetHour = Number(String(triggerNode.data.scheduleTimeLocal).split(':')[0]);
        if (Number.isFinite(targetHour)) {
          try {
            const currentHour = Number(
              new Intl.DateTimeFormat('en-GB', {
                hour: '2-digit',
                hour12: false,
                timeZone: wed.venueTimezone || 'Asia/Kolkata',
              }).format(now)
            );
            if (currentHour !== targetHour) continue;
          } catch {
            // Fall through safely if timezone is unexpected
          }
        }
      }

      const out = await executeWeddingWorkflow({
        agencyId: String(wf.agencyId),
        weddingId: String(wf.weddingId),
        workflow: wf,
        mode: 'live',
        now,
        runWindowKey: `sched_${windowHourKey}`,
      }).catch(() => null);
      if (out) {
        runsCreated += 1;
        sentCount += out.sentCount;
        skippedCount += out.skippedCount;
        failedCount += out.failedCount;
      }
    }

    return {
      scannedWorkflows: activeWorkflows.length,
      runsCreated,
      sentCount,
      skippedCount,
      failedCount,
    };
  } finally {
    if (lockToken !== 'local') {
      await releaseLock('lock:wedding:workflows:sweep', lockToken).catch(() => null);
    }
  }
}

export async function listWeddingWorkflowRuns(input: {
  agencyId: string;
  weddingId: string;
  workflowId?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  const Run = getWeddingWorkflowRunModel();
  const limit = Math.max(1, Math.min(100, Number(input.limit || 25)));
  const page = Math.max(1, Number(input.page || 1));

  const query: Record<string, any> = {
    agencyId: input.agencyId,
    weddingId: input.weddingId,
  };
  if (input.workflowId) {
    if (!Types.ObjectId.isValid(input.workflowId)) {
      return { runs: [], totalCount: 0, page, limit };
    }
    query.workflowId = input.workflowId;
  }
  if (input.status && ['running', 'completed', 'partial', 'skipped', 'failed'].includes(input.status)) {
    query.status = input.status;
  }

  const [runs, totalCount] = await Promise.all([
    Run.find(query)
      .sort({ startedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Run.countDocuments(query),
  ]);

  return { runs, totalCount, page, limit };
}
