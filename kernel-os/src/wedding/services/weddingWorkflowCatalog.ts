import type {
  IWeddingWorkflowEdge,
  IWeddingWorkflowNode,
  WeddingWorkflowCategory,
  WeddingWorkflowNodeCategory,
  WeddingWorkflowNodeType,
} from '../models/WeddingWorkflow';

export interface WeddingWorkflowNodeDef {
  type: WeddingWorkflowNodeType;
  category: WeddingWorkflowNodeCategory;
  label: string;
  subtitle: string;
  accentBg: string;
  defaultData: Record<string, any>;
}

export const WEDDING_WORKFLOW_NODE_CATALOG: WeddingWorkflowNodeDef[] = [
  // 8 Wedding Triggers
  {
    type: 'trigger_rsvp_updated',
    category: 'trigger',
    label: 'RSVP Updated',
    subtitle: 'When a family updates Going, Maybe, or Unable',
    accentBg: 'bg-sky-600',
    defaultData: { rsvpFilter: 'any' },
  },
  {
    type: 'trigger_ceremony_offset',
    category: 'trigger',
    label: 'Ceremony Offset',
    subtitle: 'T-hours or days before ceremony in venue clock',
    accentBg: 'bg-amber-600',
    defaultData: { ceremonyId: '', offsetHours: -24, scheduleTimeLocal: '09:00' },
  },
  {
    type: 'trigger_missing_travel_or_id',
    category: 'trigger',
    label: 'Missing Travel or ID',
    subtitle: 'Confirmed outstation/hotel stay missing ticket or ID',
    accentBg: 'bg-sky-700',
    defaultData: { checkKind: 'travel', offsetHours: -120, scheduleTimeLocal: '11:00' },
  },
  {
    type: 'trigger_room_revealed',
    category: 'trigger',
    label: 'Room Revealed',
    subtitle: 'When room assignment is visible to guests',
    accentBg: 'bg-teal-600',
    defaultData: { requirePublishedRoom: true },
  },
  {
    type: 'trigger_ocr_extracted',
    category: 'trigger',
    label: 'Ticket / ID OCR Extracted',
    subtitle: 'When AI OCR parses or flags guest upload',
    accentBg: 'bg-indigo-600',
    defaultData: { ocrOutcome: 'any' },
  },
  {
    type: 'trigger_inbound_whatsapp',
    category: 'trigger',
    label: 'Inbound WhatsApp Message',
    subtitle: 'Guest WhatsApp text keyword or intent match',
    accentBg: 'bg-emerald-600',
    defaultData: { keywords: '', matchMode: 'contains' },
  },
  {
    type: 'trigger_daily_or_vendor_schedule',
    category: 'trigger',
    label: 'Daily / Vendor Schedule',
    subtitle: '8 PM Host Digest or T-24h Caterer & Hotel schedule',
    accentBg: 'bg-amber-700',
    defaultData: { scheduleKind: 'host_daily_digest', scheduleTimeLocal: '20:00' },
  },
  {
    type: 'trigger_post_wedding',
    category: 'trigger',
    label: 'Post-Wedding Follow-Up',
    subtitle: 'Hours after Reception ends in venue timezone',
    accentBg: 'bg-rose-600',
    defaultData: { offsetHours: 18, scheduleTimeLocal: '11:00' },
  },

  // 3 Logic & Flow Control Nodes
  {
    type: 'logic_if_branch',
    category: 'logic',
    label: 'If / Else Branch',
    subtitle: 'Split True vs False path by family/wedding rule',
    accentBg: 'bg-amber-500',
    defaultData: { conditionRule: 'rsvp_is', expectedValue: 'pending', ceremonyId: '' },
  },
  {
    type: 'logic_wait_delay',
    category: 'logic',
    label: 'Wait / Quiet Hours Hold',
    subtitle: 'Wait duration or hold until venue Quiet Hours end',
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
    subtitle: 'Narrow batch by ceremony, side, VIP, tags, or RSVP',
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

  // 5 Wedding Action Nodes
  {
    type: 'action_send_whatsapp_template',
    category: 'action',
    label: 'Send WhatsApp Template',
    subtitle: 'Dispatch approved template to Guest, Host, Caterer or Desk',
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
    subtitle: 'Add/remove tag or append internal planner note',
    accentBg: 'bg-emerald-700',
    defaultData: { operation: 'add_tag', tag: 'VIP Care', note: '' },
  },
  {
    type: 'action_set_pipo_mode',
    category: 'action',
    label: 'Set Pipo Reply Mode',
    subtitle: 'Switch household thread to permanent Human or Pipo 24x7',
    accentBg: 'bg-cyan-700',
    defaultData: { mode: 'human', reason: 'Workflow handoff to planner desk' },
  },
  {
    type: 'action_notify_planner_or_crew',
    category: 'action',
    label: 'Notify Planner / Crew',
    subtitle: 'Push live dashboard alert or Ground Crew briefing ping',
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
    subtitle: 'SSRF-checked HTTPS JSON POST to external system',
    accentBg: 'bg-zinc-700',
    defaultData: { url: '', timeoutMs: 5000 },
  },
];

export function getWeddingNodeDef(type: string): WeddingWorkflowNodeDef | undefined {
  return WEDDING_WORKFLOW_NODE_CATALOG.find((n) => n.type === type);
}

export interface WeddingStarterFlowTemplate {
  starterKey: string;
  name: string;
  description: string;
  category: WeddingWorkflowCategory;
  nodes: IWeddingWorkflowNode[];
  edges: IWeddingWorkflowEdge[];
}

export const WEDDING_STARTER_WORKFLOWS: WeddingStarterFlowTemplate[] = [
  {
    starterKey: 'starter_rsvp_gentle_chaser',
    name: 'RSVP Gentle Chaser',
    description:
      'Checks pending families ahead of check-in, holds during venue Quiet Hours, and sends a warm RSVP portal nudge.',
    category: 'rsvp',
    nodes: [
      {
        id: 'n_trig_rsvp',
        type: 'trigger_ceremony_offset',
        category: 'trigger',
        label: 'Ceremony Offset (T-7d)',
        position: { x: 80, y: 180 },
        data: { ceremonyId: '', offsetHours: -168, scheduleTimeLocal: '10:30' },
      },
      {
        id: 'n_if_pending',
        type: 'logic_if_branch',
        category: 'logic',
        label: 'If RSVP == Pending',
        position: { x: 420, y: 160 },
        data: { conditionRule: 'rsvp_is', expectedValue: 'pending', ceremonyId: '' },
      },
      {
        id: 'n_wait_quiet',
        type: 'logic_wait_delay',
        category: 'logic',
        label: 'Quiet Hours Hold',
        position: { x: 760, y: 120 },
        data: {
          mode: 'respect_quiet_hours',
          quietHoursEnabled: true,
          quietStartLocal: '22:00',
          quietEndLocal: '07:00',
        },
      },
      {
        id: 'n_send_rsvp',
        type: 'action_send_whatsapp_template',
        category: 'action',
        label: 'Send RSVP Template',
        position: { x: 1100, y: 120 },
        data: {
          recipientRole: 'guest_household',
          templateName: 'tharo_wedding_utility_v1',
          messageBody:
            'Namaste {{salutation}} {{householdName}}! Kindly confirm your family RSVP for {{coupleNames}}: {{portalLink}}',
          respectPrivateVenues: true,
        },
      },
    ],
    edges: [
      { id: 'e_1', source: 'n_trig_rsvp', sourceHandle: 'default', target: 'n_if_pending', targetHandle: 'default' },
      { id: 'e_2', source: 'n_if_pending', sourceHandle: 'true', target: 'n_wait_quiet', targetHandle: 'default', label: 'True' },
      { id: 'e_3', source: 'n_wait_quiet', sourceHandle: 'default', target: 'n_send_rsvp', targetHandle: 'default' },
    ],
  },
  {
    starterKey: 'starter_ceremony_briefing',
    name: 'Ceremony Dress Code & Venue Briefing',
    description:
      'Filters strictly to confirmed invited households T-24h before each ceremony while shielding private ceremony addresses.',
    category: 'ceremonies',
    nodes: [
      {
        id: 'n_trig_cer',
        type: 'trigger_ceremony_offset',
        category: 'trigger',
        label: 'Ceremony T-24h',
        position: { x: 80, y: 180 },
        data: { ceremonyId: '', offsetHours: -24, scheduleTimeLocal: '09:00' },
      },
      {
        id: 'n_aud_inv',
        type: 'logic_audience_filter',
        category: 'logic',
        label: 'Audience Filter: Invited',
        position: { x: 420, y: 180 },
        data: { rsvpStatus: 'confirmed', side: 'all', ceremonyId: '' },
      },
      {
        id: 'n_send_brief',
        type: 'action_send_whatsapp_template',
        category: 'action',
        label: 'Send Briefing Template',
        position: { x: 760, y: 180 },
        data: {
          recipientRole: 'guest_household',
          templateName: 'tharo_wedding_utility_v1',
          messageBody:
            'Namaste {{householdName}}! {{ceremonyName}} starts soon at {{venuePin}}. Itinerary & attire: {{portalLink}}',
          respectPrivateVenues: true,
        },
      },
    ],
    edges: [
      { id: 'e_1', source: 'n_trig_cer', sourceHandle: 'default', target: 'n_aud_inv', targetHandle: 'default' },
      { id: 'e_2', source: 'n_aud_inv', sourceHandle: 'default', target: 'n_send_brief', targetHandle: 'default' },
    ],
  },
  {
    starterKey: 'starter_outstation_travel_ocr',
    name: 'Outstation Travel & OCR Nudge',
    description:
      'Targets confirmed outstation/NRI guests without flight or train arrival details T-5d prior so pickup clusters stay accurate.',
    category: 'logistics',
    nodes: [
      {
        id: 'n_trig_travel',
        type: 'trigger_missing_travel_or_id',
        category: 'trigger',
        label: 'Missing Travel T-5d',
        position: { x: 80, y: 180 },
        data: { checkKind: 'travel', offsetHours: -120, scheduleTimeLocal: '11:00' },
      },
      {
        id: 'n_if_out',
        type: 'logic_if_branch',
        category: 'logic',
        label: 'If Outstation Guest',
        position: { x: 420, y: 160 },
        data: { conditionRule: 'is_outstation', expectedValue: 'true' },
      },
      {
        id: 'n_send_travel',
        type: 'action_send_whatsapp_template',
        category: 'action',
        label: 'Send Ticket / OCR Nudge',
        position: { x: 760, y: 120 },
        data: {
          recipientRole: 'guest_household',
          templateName: 'tharo_wedding_utility_v1',
          messageBody:
            'Namaste {{householdName}}! Please share or reply with your arrival ticket photo for {{coupleNames}} transfers: {{portalLink}}',
        },
      },
    ],
    edges: [
      { id: 'e_1', source: 'n_trig_travel', sourceHandle: 'default', target: 'n_if_out', targetHandle: 'default' },
      { id: 'e_2', source: 'n_if_out', sourceHandle: 'true', target: 'n_send_travel', targetHandle: 'default', label: 'True' },
    ],
  },
  {
    starterKey: 'starter_masked_id_reminder',
    name: 'Guest ID Proof Reminder',
    description:
      'Prompts hotel-staying confirmed households missing Guest ID Proof T-3d ahead to upload via their encrypted Guest Portal.',
    category: 'logistics',
    nodes: [
      {
        id: 'n_trig_id',
        type: 'trigger_missing_travel_or_id',
        category: 'trigger',
        label: 'Missing Guest ID T-3d',
        position: { x: 80, y: 180 },
        data: { checkKind: 'id_proof', offsetHours: -72, scheduleTimeLocal: '12:00' },
      },
      {
        id: 'n_if_id_missing',
        type: 'logic_if_branch',
        category: 'logic',
        label: 'If Missing Guest ID Proof',
        position: { x: 420, y: 160 },
        data: { conditionRule: 'missing_id_proof', expectedValue: 'true' },
      },
      {
        id: 'n_send_id',
        type: 'action_send_whatsapp_template',
        category: 'action',
        label: 'Send Portal My Info Link',
        position: { x: 760, y: 120 },
        data: {
          recipientRole: 'guest_household',
          templateName: 'tharo_wedding_utility_v1',
          messageBody:
            'Namaste {{householdName}}! Please upload Guest ID Proof in My Info for smooth hotel check-in: {{portalLink}}',
        },
      },
    ],
    edges: [
      { id: 'e_1', source: 'n_trig_id', sourceHandle: 'default', target: 'n_if_id_missing', targetHandle: 'default' },
      { id: 'e_2', source: 'n_if_id_missing', sourceHandle: 'true', target: 'n_send_id', targetHandle: 'default', label: 'True' },
    ],
  },
  {
    starterKey: 'starter_room_reveal_alert',
    name: 'Room Visibility Reveal Alert',
    description:
      'Automatically sends room check-in instructions ONLY once Room Visibility is enabled for assigned families.',
    category: 'logistics',
    nodes: [
      {
        id: 'n_trig_room',
        type: 'trigger_room_revealed',
        category: 'trigger',
        label: 'Room Revealed',
        position: { x: 80, y: 180 },
        data: { requirePublishedRoom: true },
      },
      {
        id: 'n_send_room',
        type: 'action_send_whatsapp_template',
        category: 'action',
        label: 'Send Room & Check-In Template',
        position: { x: 420, y: 180 },
        data: {
          recipientRole: 'guest_household',
          templateName: 'tharo_wedding_utility_v1',
          messageBody:
            'Namaste {{householdName}}! Your stay & room pass for {{coupleNames}} are ready: {{portalLink}}',
          respectRoomVisibility: true,
        },
      },
    ],
    edges: [
      { id: 'e_1', source: 'n_trig_room', sourceHandle: 'default', target: 'n_send_room', targetHandle: 'default' },
    ],
  },
  {
    starterKey: 'starter_daily_host_digest',
    name: 'Daily 8 PM Host Celebration Digest',
    description:
      'Delivers nightly side-isolated RSVP & moderation summaries to authorized Hosts at 8 PM venue time (skips quiet days).',
    category: 'vendors_hosts',
    nodes: [
      {
        id: 'n_trig_digest',
        type: 'trigger_daily_or_vendor_schedule',
        category: 'trigger',
        label: 'Daily 20:00 (Venue Clock)',
        position: { x: 80, y: 180 },
        data: { scheduleKind: 'host_daily_digest', scheduleTimeLocal: '20:00' },
      },
      {
        id: 'n_send_host',
        type: 'action_send_whatsapp_template',
        category: 'action',
        label: 'Send Side-Isolated Host Digest',
        position: { x: 420, y: 180 },
        data: {
          recipientRole: 'authorized_hosts',
          templateName: 'tharo_wedding_utility_v1',
          messageBody:
            'Daily Host Digest for {{coupleNames}}: Confirmed families, pending requests & photos await in Host Lounge.',
          skipZeroDelta: true,
        },
      },
    ],
    edges: [
      { id: 'e_1', source: 'n_trig_digest', sourceHandle: 'default', target: 'n_send_host', targetHandle: 'default' },
    ],
  },
  {
    starterKey: 'starter_vendor_snapshots',
    name: 'Caterer & Hotel Desk T-24h/T-6h Snapshots',
    description:
      'Sends zero-PII catering headcounts and hotel arrival manifests at configured T-24h and T-6h checkpoints.',
    category: 'vendors_hosts',
    nodes: [
      {
        id: 'n_trig_vendor',
        type: 'trigger_daily_or_vendor_schedule',
        category: 'trigger',
        label: 'Vendor Snapshot Schedule',
        position: { x: 80, y: 180 },
        data: { scheduleKind: 'vendor_snapshots', scheduleTimeLocal: '10:00' },
      },
      {
        id: 'n_send_vendor',
        type: 'action_send_whatsapp_template',
        category: 'action',
        label: 'Send Caterer & Hotel Snapshots',
        position: { x: 420, y: 180 },
        data: {
          recipientRole: 'caterer_contact',
          snapshotTarget: 'all_enabled',
          templateName: 'tharo_wedding_utility_v1',
          messageBody:
            'Headcount & dietary matrix updated for {{coupleNames}}. Open live zero-PII manifest.',
        },
      },
    ],
    edges: [
      { id: 'e_1', source: 'n_trig_vendor', sourceHandle: 'default', target: 'n_send_vendor', targetHandle: 'default' },
    ],
  },
  {
    starterKey: 'starter_post_wedding_album',
    name: 'Post-Wedding Thank-You & Google Photos Album Blast',
    description:
      'Verifies Google Photos / Drive album URL is present after Reception before sending the thank-you & album message.',
    category: 'post_wedding',
    nodes: [
      {
        id: 'n_trig_post',
        type: 'trigger_post_wedding',
        category: 'trigger',
        label: 'Post-Wedding (T+18h)',
        position: { x: 80, y: 180 },
        data: { offsetHours: 18, scheduleTimeLocal: '11:00' },
      },
      {
        id: 'n_if_album',
        type: 'logic_if_branch',
        category: 'logic',
        label: 'If Official Album URL Set',
        position: { x: 420, y: 160 },
        data: { conditionRule: 'album_url_present', expectedValue: 'true' },
      },
      {
        id: 'n_send_album',
        type: 'action_send_whatsapp_template',
        category: 'action',
        label: 'Send Thank-You + Album Link',
        position: { x: 760, y: 120 },
        data: {
          recipientRole: 'guest_household',
          templateName: 'tharo_wedding_utility_v1',
          messageBody:
            'Thank you {{salutation}} {{householdName}} for gracing {{coupleNames}}! Open Google Photos / Drive Album: {{albumUrl}}',
          requireAlbumUrl: true,
        },
      },
    ],
    edges: [
      { id: 'e_1', source: 'n_trig_post', sourceHandle: 'default', target: 'n_if_album', targetHandle: 'default' },
      { id: 'e_2', source: 'n_if_album', sourceHandle: 'true', target: 'n_send_album', targetHandle: 'default', label: 'True' },
    ],
  },
];

export function cloneStarterWorkflowGraph(starterKey: string): WeddingStarterFlowTemplate | null {
  const found = WEDDING_STARTER_WORKFLOWS.find((s) => s.starterKey === starterKey);
  if (!found) return null;
  const suffix = Math.random().toString(36).slice(2, 7);
  const idMap = new Map<string, string>();
  const clonedNodes: IWeddingWorkflowNode[] = found.nodes.map((node, idx) => {
    const newId = `${node.id}_${suffix}_${idx}`;
    idMap.set(node.id, newId);
    return {
      ...node,
      id: newId,
      position: { ...node.position },
      data: { ...(node.data || {}) },
    };
  });
  const clonedEdges: IWeddingWorkflowEdge[] = found.edges.map((edge, idx) => ({
    ...edge,
    id: `${edge.id}_${suffix}_${idx}`,
    source: idMap.get(edge.source) || edge.source,
    target: idMap.get(edge.target) || edge.target,
  }));
  return {
    ...found,
    nodes: clonedNodes,
    edges: clonedEdges,
  };
}
