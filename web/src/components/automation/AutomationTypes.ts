export type NodeCategory = 'trigger' | 'messaging' | 'logic' | 'crm';

export interface InteractiveButtonConfig {
  id: string;
  title: string;
}

export interface ListRowConfig {
  id: string;
  title: string;
  description?: string;
}

export interface SwitchRouteConfig {
  id: string;
  label: string;
  keyword: string;
}

export interface WorkflowNodeConfig {
  campaign?: string;
  keywords?: string;
  matchMode?: string;
  onlyFirstMessage?: boolean;
  tagName?: string;
  tags?: string;
  minAmount?: number;
  allowManualEnrollment?: boolean;
  message?: string;
  text?: string;
  channelId?: string;
  mediaType?: string;
  mediaUrl?: string;
  caption?: string;
  templateName?: string;
  language?: string;
  templateParams?: string[];
  param1?: string;
  headerText?: string;
  bodyText?: string;
  footerText?: string;
  buttons?: InteractiveButtonConfig[];
  buttonTitle?: string;
  sectionTitle?: string;
  rows?: ListRowConfig[];
  systemPrompt?: string;
  model?: string;
  fallbackText?: string;
  conditionRule?: string;
  operator?: string;
  value?: string | number;
  field?: string;
  routes?: SwitchRouteConfig[];
  startTime?: string;
  endTime?: string;
  timezone?: string;
  duration?: number;
  unit?: string;
  timeoutMinutes?: number;
  targetDateTime?: string;
  action?: string;
  chatStatus?: string;
  chatQueue?: string;
  note?: string;
  amount?: string;
  description?: string;
  eventName?: string;
  url?: string;
  [key: string]: unknown;
}

export function getErrorMessage(err: unknown, fallback = 'Operation failed'): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err) return err;
  return fallback;
}

interface RawBackendNode {
  id?: string;
  type?: string;
  category?: string;
  label?: string;
  x?: number;
  y?: number;
  position?: { x?: number; y?: number };
  config?: WorkflowNodeConfig;
}

export function normalizeWorkflowNodes(rawNodes: unknown): WorkflowNodeData[] {
  if (!Array.isArray(rawNodes)) return [];
  const list = rawNodes as RawBackendNode[];
  const allCollapsedZero =
    list.length > 1 &&
    list.every((n) => {
      const rx = typeof n.position?.x === 'number' ? n.position.x : n.x ?? 0;
      const ry = typeof n.position?.y === 'number' ? n.position.y : n.y ?? 0;
      return rx === 0 && ry === 0;
    });

  return list.map((raw, idx) => {
    const def = getPaletteDef(String(raw.type || 'send_text'));
    const rawCat = raw.category === 'connectors' ? 'crm' : raw.category;
    const category: NodeCategory =
      rawCat === 'trigger' || rawCat === 'messaging' || rawCat === 'logic' || rawCat === 'crm'
        ? rawCat
        : def.category;
    const x = allCollapsedZero
      ? 80 + idx * 340
      : typeof raw.position?.x === 'number'
      ? raw.position.x
      : typeof raw.x === 'number'
      ? raw.x
      : 80 + idx * 340;
    const y = allCollapsedZero
      ? 180
      : typeof raw.position?.y === 'number'
      ? raw.position.y
      : typeof raw.y === 'number'
      ? raw.y
      : 180;

    return {
      id: String(raw.id || `n_${idx}`),
      type: String(raw.type || def.type),
      category,
      label: String(raw.label || def.label),
      position: { x, y },
      config: raw.config && typeof raw.config === 'object' ? JSON.parse(JSON.stringify(raw.config)) : {}
    };
  });
}

export function serializeNodesForApi(nodes: WorkflowNodeData[]) {
  return nodes.map((n) => ({
    id: n.id,
    type: n.type,
    label: n.label,
    category: n.category,
    x: n.position?.x ?? 0,
    y: n.position?.y ?? 0,
    config: n.config || {}
  }));
}

export interface WorkflowNodeData {
  id: string;
  type: string;
  category: NodeCategory;
  label: string;
  position: { x: number; y: number };
  config: WorkflowNodeConfig;
}

export interface WorkflowEdgeData {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  label?: string;
}

export interface WorkflowDocument {
  _id: string;
  name: string;
  description?: string;
  triggerType: string;
  enabled: boolean;
  nodes: WorkflowNodeData[];
  edges: WorkflowEdgeData[];
  executionStats?: {
    totalRuns: number;
    successfulRuns: number;
    failedRuns: number;
    lastRunAt?: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkflowRunStep {
  nodeId: string;
  nodeLabel: string;
  nodeType: string;
  status: 'executed' | 'waiting' | 'scheduled' | 'skipped' | 'failed';
  detail?: string;
  timestamp: string;
}

export interface WorkflowRunRecord {
  _id: string;
  workflowId: string;
  workflowName: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  triggerEvent: string;
  status: 'running' | 'waiting_reply' | 'scheduled_delay' | 'completed' | 'failed' | 'cancelled';
  currentNodeId?: string;
  resumeAt?: string;
  steps: WorkflowRunStep[];
  errorMessage?: string;
  startedAt: string;
  completedAt?: string;
}

export interface NodeOutputHandle {
  id: string;
  label: string;
  tone: 'neutral' | 'emerald' | 'rose' | 'sky' | 'amber' | 'slate';
}

export interface PaletteNodeDef {
  type: string;
  category: NodeCategory;
  label: string;
  subtitle: string;
  accentBg: string;
  defaultConfig: WorkflowNodeConfig;
}

export interface StarterWorkflowTemplate {
  id: string;
  name: string;
  description: string;
  triggerType: string;
  nodes: WorkflowNodeData[];
  edges: WorkflowEdgeData[];
}

export interface WorkflowClipboardPayload {
  source: 'tharo-workflow-studio-v1';
  copiedAt: string;
  nodes: WorkflowNodeData[];
  edges: WorkflowEdgeData[];
}

export const WORKFLOW_CLIPBOARD_STORAGE_KEY = 'tharo_workflow_node_clipboard_v1';
export const WORKFLOW_OPEN_TABS_KEY = 'tharo_workflow_open_tabs_v1';

export const CATEGORY_LABELS: Record<NodeCategory, string> = {
  trigger: 'Triggers',
  messaging: 'Messaging & AI',
  logic: 'Logic & Timing',
  crm: 'CRM & Actions'
};

export const CATEGORY_SINGULAR: Record<NodeCategory, string> = {
  trigger: 'Trigger',
  messaging: 'Messaging',
  logic: 'Logic',
  crm: 'Action'
};

export const PALETTE_NODES: PaletteNodeDef[] = [
  // Triggers (6)
  {
    type: 'trigger_ctwa',
    category: 'trigger',
    label: 'Meta Ad Lead Trigger',
    subtitle: 'Starts when a Click-to-WhatsApp ad opens chat',
    accentBg: 'bg-emerald-600',
    defaultConfig: { campaign: 'All Campaigns' }
  },
  {
    type: 'trigger_keyword',
    category: 'trigger',
    label: 'Keyword Intent Match',
    subtitle: 'Matches inbound text phrases or commands',
    accentBg: 'bg-emerald-600',
    defaultConfig: { keywords: 'price, fee, consultation, cost', matchMode: 'contains' }
  },
  {
    type: 'trigger_message',
    category: 'trigger',
    label: 'Inbound Message',
    subtitle: 'Runs on new customer message or first touch',
    accentBg: 'bg-emerald-600',
    defaultConfig: { onlyFirstMessage: true }
  },
  {
    type: 'trigger_tag_added',
    category: 'trigger',
    label: 'Contact Label Applied',
    subtitle: 'Fires when a CRM label is added to a contact',
    accentBg: 'bg-emerald-600',
    defaultConfig: { tagName: 'hot-lead' }
  },
  {
    type: 'trigger_payment',
    category: 'trigger',
    label: 'Payment Received',
    subtitle: 'Fires automatically when Razorpay confirms payment',
    accentBg: 'bg-emerald-600',
    defaultConfig: { minAmount: 0 }
  },
  {
    type: 'trigger_manual',
    category: 'trigger',
    label: 'Manual Segment Launch',
    subtitle: 'Run on demand from Contacts or Chats drawer',
    accentBg: 'bg-emerald-600',
    defaultConfig: { allowManualEnrollment: true }
  },

  // Messaging & AI (6)
  {
    type: 'send_text',
    category: 'messaging',
    label: 'Send WhatsApp Text',
    subtitle: 'Personalized message with customer variables',
    accentBg: 'bg-sky-600',
    defaultConfig: {
      message: 'Hi {{first_name}}, thanks for reaching out. How can our team assist you today?'
    }
  },
  {
    type: 'send_media',
    category: 'messaging',
    label: 'Send Media & Document',
    subtitle: 'Deliver brochure PDF, image, or video preview',
    accentBg: 'bg-sky-600',
    defaultConfig: { mediaType: 'image', mediaUrl: '', caption: 'Here are the requested details, {{first_name}}.' }
  },
  {
    type: 'send_template',
    category: 'messaging',
    label: 'Send Meta Template',
    subtitle: 'Approved HSM message for re-opening 24h window',
    accentBg: 'bg-sky-600',
    defaultConfig: { templateName: '', language: 'en', templateParams: ['{{name}}'] }
  },
  {
    type: 'send_interactive',
    category: 'messaging',
    label: 'Interactive Quick Buttons',
    subtitle: 'Up to 3 clickable buttons that branch execution',
    accentBg: 'bg-sky-600',
    defaultConfig: {
      headerText: '',
      bodyText: 'Hi {{first_name}}, please choose how you would like to proceed:',
      footerText: 'Tap a button below',
      buttons: [
        { id: 'btn_0', title: 'Book Slot' },
        { id: 'btn_1', title: 'View Pricing' }
      ]
    }
  },
  {
    type: 'send_list',
    category: 'messaging',
    label: 'Interactive List Menu',
    subtitle: 'Structured WhatsApp drawer with selectable services',
    accentBg: 'bg-sky-600',
    defaultConfig: {
      bodyText: 'Select the service you are looking for:',
      buttonTitle: 'Browse Services',
      sectionTitle: 'Services',
      rows: [
        { id: 'row_0', title: 'Consultation', description: 'Book a 1-on-1 session' },
        { id: 'row_1', title: 'Pricing Guide', description: 'Receive package details' }
      ]
    }
  },
  {
    type: 'ai_response',
    category: 'messaging',
    label: 'AI Smart Receptionist',
    subtitle: 'Generates contextual reply using your workspace knowledge',
    accentBg: 'bg-indigo-600',
    defaultConfig: {
      systemPrompt: 'Respond warmly and concisely, answer service pricing clearly, and invite the customer to book a time slot.',
      fallbackText: 'Thank you for your message, {{first_name}}. A specialist will follow up shortly.'
    }
  },

  // Logic & Timing (7)
  {
    type: 'condition',
    category: 'logic',
    label: 'True / False Branch',
    subtitle: 'Evaluate label, 24h window, payment, or message rule',
    accentBg: 'bg-amber-600',
    defaultConfig: { conditionRule: 'advance_paid', operator: 'equals', value: '' }
  },
  {
    type: 'multi_switch',
    category: 'logic',
    label: 'Multi-Route Switch',
    subtitle: 'Route keywords or button taps into separate tracks',
    accentBg: 'bg-amber-600',
    defaultConfig: {
      routes: [
        { id: 'route_0', label: 'Pricing', keyword: 'price, cost, fee, pricing' },
        { id: 'route_1', label: 'Booking', keyword: 'book, slot, appointment, visit' }
      ]
    }
  },
  {
    type: 'working_hours',
    category: 'logic',
    label: 'Working Hours Gate',
    subtitle: 'Split between live business hours and after-hours',
    accentBg: 'bg-amber-600',
    defaultConfig: { startTime: '09:00', endTime: '20:00', timezone: 'Asia/Kolkata' }
  },
  {
    type: 'time_delay',
    category: 'logic',
    label: 'Time Delay',
    subtitle: 'Pause execution smoothly via background scheduler',
    accentBg: 'bg-amber-600',
    defaultConfig: { duration: 15, unit: 'minutes' }
  },
  {
    type: 'wait_reply',
    category: 'logic',
    label: 'Wait For Customer Reply',
    subtitle: 'Pause until customer replies or timeout elapses',
    accentBg: 'bg-amber-600',
    defaultConfig: { timeoutMinutes: 60 }
  },
  {
    type: 'wait_till',
    category: 'logic',
    label: 'Wait Until Date & Time',
    subtitle: 'Schedule continuation at a specific timestamp',
    accentBg: 'bg-amber-600',
    defaultConfig: { targetDateTime: '' }
  },
  {
    type: 'stop_flow',
    category: 'logic',
    label: 'Exit Workflow',
    subtitle: 'End current branch cleanly and mark run completed',
    accentBg: 'bg-zinc-600',
    defaultConfig: {}
  },

  // CRM & Actions (7)
  {
    type: 'add_tag',
    category: 'crm',
    label: 'Add or Remove Label',
    subtitle: 'Tag contact profile for segmentation and broadcasts',
    accentBg: 'bg-rose-600',
    defaultConfig: { action: 'add', tagName: 'qualified-lead' }
  },
  {
    type: 'update_status',
    category: 'crm',
    label: 'Update Chat Status',
    subtitle: 'Set status to Open, Awaiting Reply, or Resolved',
    accentBg: 'bg-rose-600',
    defaultConfig: { chatStatus: 'awaiting_reply' }
  },
  {
    type: 'assign_agent',
    category: 'crm',
    label: 'Route to Team Queue',
    subtitle: 'Assign conversation to Billing, Sales, or Triage queue',
    accentBg: 'bg-rose-600',
    defaultConfig: { chatQueue: 'sales_desk' }
  },
  {
    type: 'internal_note',
    category: 'crm',
    label: 'Add Internal Staff Note',
    subtitle: 'Post private context inside team chat timeline',
    accentBg: 'bg-rose-600',
    defaultConfig: { note: 'Lead entered automated follow-up track.' }
  },
  {
    type: 'payment_razorpay',
    category: 'crm',
    label: 'Send Razorpay Payment Link',
    subtitle: 'Create and dispatch instant UPI/Card deposit link',
    accentBg: 'bg-rose-600',
    defaultConfig: { amount: '1500', description: 'Consultation Booking Advance' }
  },
  {
    type: 'capi_milestone',
    category: 'crm',
    label: 'Sync Meta CAPI Event',
    subtitle: 'Report Lead, Schedule, or Purchase back to Meta Ads',
    accentBg: 'bg-rose-600',
    defaultConfig: { eventName: 'Lead', value: 1500 }
  },
  {
    type: 'webhook_http',
    category: 'crm',
    label: 'HTTP Webhook Request',
    subtitle: 'Push customer payload to external CRM or Zapier',
    accentBg: 'bg-rose-600',
    defaultConfig: { url: 'https://hooks.example.com/tharo-event' }
  }
];

export function getPaletteDef(type: string): PaletteNodeDef {
  // Normalize legacy aliases cleanly
  const aliasMap: Record<string, string> = {
    delay: 'time_delay',
    ai_reply: 'ai_response',
    update_stage: 'update_status',
    payment_link: 'payment_razorpay',
    capi_event: 'capi_milestone'
  };
  const resolved = aliasMap[type] || type;
  return (
    PALETTE_NODES.find((p) => p.type === resolved) || {
      type,
      category: 'crm',
      label: type,
      subtitle: 'Custom workflow action',
      accentBg: 'bg-zinc-600',
      defaultConfig: {}
    }
  );
}

export function getNodeOutputHandles(node: WorkflowNodeData): NodeOutputHandle[] {
  const type = node.type;
  if (type === 'stop_flow') return [];

  if (type === 'condition' || type === 'working_hours') {
    return [
      { id: 'true', label: 'True', tone: 'emerald' },
      { id: 'false', label: 'False', tone: 'rose' }
    ];
  }

  if (type === 'wait_reply') {
    return [
      { id: 'replied', label: 'Replied', tone: 'sky' },
      { id: 'timeout', label: 'Timeout', tone: 'amber' }
    ];
  }

  if (type === 'send_interactive') {
    const buttons: Array<{ id?: string; title?: string }> = Array.isArray(node.config?.buttons)
      ? node.config.buttons.slice(0, 3)
      : [];
    if (buttons.length > 0) {
      return buttons.map((b, idx) => ({
        id: b.id || `btn_${idx}`,
        label: String(b.title || `Option ${idx + 1}`).slice(0, 18),
        tone: 'sky'
      }));
    }
  }

  if (type === 'multi_switch') {
    const routes: Array<{ id?: string; label?: string; keyword?: string }> = Array.isArray(node.config?.routes)
      ? node.config.routes
      : [];
    return [
      ...routes.map((r, idx) => ({
        id: r.id || `route_${idx}`,
        label: String(r.label || r.keyword || `Route ${idx + 1}`).slice(0, 18),
        tone: 'amber' as const
      })),
      { id: 'default', label: 'Fallback', tone: 'slate' }
    ];
  }

  return [{ id: 'default', label: '', tone: 'neutral' }];
}

export function getNodeSummaryText(node: WorkflowNodeData): string {
  const cfg = node.config || {};
  switch (node.type) {
    case 'trigger_ctwa':
      return cfg.campaign ? `Campaign: ${cfg.campaign}` : 'All Meta Ad campaigns';
    case 'trigger_keyword':
      return cfg.keywords ? `Matches: ${cfg.keywords}` : 'No keywords configured';
    case 'trigger_message':
      return cfg.onlyFirstMessage ? 'First inbound message only' : 'Every inbound message';
    case 'trigger_tag_added':
      return cfg.tagName ? `When labeled: ${cfg.tagName}` : 'Any newly applied label';
    case 'trigger_payment':
      return 'On confirmed Razorpay payment';
    case 'trigger_manual':
      return 'Launchable from Contacts & Chats';
    case 'send_text':
      return cfg.message || 'Configure WhatsApp reply message';
    case 'send_media':
      return cfg.mediaUrl ? `${cfg.mediaType || 'image'} attachment` : 'Set hosted media URL';
    case 'send_template':
      return cfg.templateName ? `Template: ${cfg.templateName}` : 'Select approved Meta template';
    case 'send_interactive': {
      const btns = Array.isArray(cfg.buttons) ? cfg.buttons.map((b) => b.title).filter(Boolean) : [];
      return btns.length > 0 ? `Buttons: ${btns.join(' / ')}` : cfg.bodyText || 'Configure interactive buttons';
    }
    case 'send_list':
      return cfg.buttonTitle ? `Menu button: ${cfg.buttonTitle}` : 'Configure WhatsApp list options';
    case 'ai_response':
      return cfg.systemPrompt || 'Uses tenant knowledge base and prompt';
    case 'condition':
      return cfg.conditionRule === 'window_24h'
        ? 'Check 24h WhatsApp session open'
        : cfg.conditionRule === 'has_tag'
        ? `Check contact has label "${cfg.tagName || cfg.value || ''}"`
        : cfg.conditionRule === 'advance_paid'
        ? 'Check advance deposit paid'
        : `Rule: ${cfg.conditionRule || 'custom'} ${cfg.operator || 'equals'} ${cfg.value || ''}`;
    case 'multi_switch': {
      const count = Array.isArray(cfg.routes) ? cfg.routes.length : 0;
      return `${count} keyword routes + fallback`;
    }
    case 'working_hours':
      return `${cfg.startTime || '09:00'} to ${cfg.endTime || '20:00'} (${cfg.timezone || 'Asia/Kolkata'})`;
    case 'time_delay':
    case 'delay':
      return `Wait ${cfg.duration || 15} ${cfg.unit || 'minutes'}`;
    case 'wait_reply':
      return cfg.timeoutMinutes ? `Timeout after ${cfg.timeoutMinutes} min` : 'Pause until next customer reply';
    case 'wait_till':
      return cfg.targetDateTime ? `Until ${new Date(cfg.targetDateTime).toLocaleString()}` : 'Set target date/time';
    case 'stop_flow':
      return 'Ends branch execution cleanly';
    case 'add_tag':
      return `${cfg.action === 'remove' ? 'Remove' : 'Add'} label: ${cfg.tagName || 'unconfigured'}`;
    case 'update_status':
    case 'update_stage':
      return `Set chat status: ${cfg.chatStatus || 'resolved'}`;
    case 'assign_agent':
      return cfg.chatQueue ? `Assign to queue: ${cfg.chatQueue}` : 'Select target team queue';
    case 'internal_note':
      return cfg.note || 'Internal team timeline alert';
    case 'payment_razorpay':
    case 'payment_link':
      return `INR ${cfg.amount || '1500'} — ${cfg.description || 'Deposit'}`;
    case 'capi_milestone':
    case 'capi_event':
      return `Event: ${cfg.eventName || 'Lead'} (INR ${cfg.value || 0})`;
    case 'webhook_http':
      return cfg.url || 'Configure POST endpoint URL';
    default:
      return node.label;
  }
}

export const STARTER_TEMPLATES: StarterWorkflowTemplate[] = [
  {
    id: 'starter_ctwa_concierge',
    name: 'Meta Ad Lead Concierge',
    description: 'Greets Instagram/Facebook ad leads with interactive options, qualifies booking intent, and sends deposit payment links.',
    triggerType: 'ctwa_lead',
    nodes: [
      {
        id: 'n_trigger',
        type: 'trigger_ctwa',
        category: 'trigger',
        label: 'Meta Ad Lead Trigger',
        position: { x: 80, y: 180 },
        config: { campaign: 'All Campaigns' }
      },
      {
        id: 'n_buttons',
        type: 'send_interactive',
        category: 'messaging',
        label: 'Interactive Quick Buttons',
        position: { x: 400, y: 180 },
        config: {
          headerText: 'Welcome to our clinic',
          bodyText: 'Hi {{first_name}}, thanks for messaging from our ad. How would you like to proceed?',
          footerText: 'Select one option below',
          buttons: [
            { id: 'btn_0', title: 'Book Consultation' },
            { id: 'btn_1', title: 'Request Pricing' }
          ]
        }
      },
      {
        id: 'n_pay',
        type: 'payment_razorpay',
        category: 'crm',
        label: 'Send Razorpay Payment Link',
        position: { x: 740, y: 80 },
        config: { amount: '500', description: 'Priority Consultation Booking' }
      },
      {
        id: 'n_ai',
        type: 'ai_response',
        category: 'messaging',
        label: 'AI Smart Receptionist',
        position: { x: 740, y: 280 },
        config: {
          systemPrompt: 'Explain consultation and treatment pricing transparently and invite them to pick a morning or evening slot.',
          fallbackText: 'Our coordinator will share full pricing details with you shortly.'
        }
      }
    ],
    edges: [
      { id: 'e_1', source: 'n_trigger', target: 'n_buttons', sourceHandle: 'default' },
      { id: 'e_2', source: 'n_buttons', target: 'n_pay', sourceHandle: 'btn_0', label: 'Book Consultation' },
      { id: 'e_3', source: 'n_buttons', target: 'n_ai', sourceHandle: 'btn_1', label: 'Request Pricing' }
    ]
  },
  {
    id: 'starter_after_hours',
    name: 'After-Hours Triage & Callback',
    description: 'Checks live clinic/office hours, routes daytime inquiries to AI receptionist, and queues overnight leads cleanly.',
    triggerType: 'first_message',
    nodes: [
      {
        id: 'n_in',
        type: 'trigger_message',
        category: 'trigger',
        label: 'Inbound Message',
        position: { x: 80, y: 180 },
        config: { onlyFirstMessage: true }
      },
      {
        id: 'n_hours',
        type: 'working_hours',
        category: 'logic',
        label: 'Working Hours Gate',
        position: { x: 380, y: 180 },
        config: { startTime: '09:00', endTime: '20:00', timezone: 'Asia/Kolkata' }
      },
      {
        id: 'n_day_ai',
        type: 'ai_response',
        category: 'messaging',
        label: 'AI Smart Receptionist',
        position: { x: 720, y: 80 },
        config: {
          systemPrompt: 'Answer the customer question quickly and offer immediate desk booking.',
          fallbackText: 'Thanks {{first_name}}, an advisor is reviewing your message now.'
        }
      },
      {
        id: 'n_night_msg',
        type: 'send_text',
        category: 'messaging',
        label: 'After-Hours Confirmation',
        position: { x: 720, y: 280 },
        config: {
          message: 'Hi {{first_name}}, our desk is closed for the evening (hours: 9 AM - 8 PM). We have reserved your inquiry for our morning team.'
        }
      },
      {
        id: 'n_tag',
        type: 'add_tag',
        category: 'crm',
        label: 'Tag Morning Callback',
        position: { x: 1040, y: 280 },
        config: { action: 'add', tagName: 'morning-callback' }
      }
    ],
    edges: [
      { id: 'e_h1', source: 'n_in', target: 'n_hours', sourceHandle: 'default' },
      { id: 'e_h2', source: 'n_hours', target: 'n_day_ai', sourceHandle: 'true', label: 'True' },
      { id: 'e_h3', source: 'n_hours', target: 'n_night_msg', sourceHandle: 'false', label: 'False' },
      { id: 'e_h4', source: 'n_night_msg', target: 'n_tag', sourceHandle: 'default' }
    ]
  },
  {
    id: 'starter_keyword_router',
    name: 'Keyword Intent & Queue Router',
    description: 'Inspects inbound phrases for pricing or booking intent, sends tailored responses, and assigns the right desk queue.',
    triggerType: 'keyword_match',
    nodes: [
      {
        id: 'n_kw',
        type: 'trigger_keyword',
        category: 'trigger',
        label: 'Keyword Intent Match',
        position: { x: 80, y: 200 },
        config: { keywords: 'price, fee, book, slot, appointment', matchMode: 'contains' }
      },
      {
        id: 'n_sw',
        type: 'multi_switch',
        category: 'logic',
        label: 'Multi-Route Switch',
        position: { x: 380, y: 200 },
        config: {
          routes: [
            { id: 'route_0', label: 'Pricing', keyword: 'price, fee, cost' },
            { id: 'route_1', label: 'Booking', keyword: 'book, slot, appointment' }
          ]
        }
      },
      {
        id: 'n_list',
        type: 'send_list',
        category: 'messaging',
        label: 'Interactive List Menu',
        position: { x: 720, y: 60 },
        config: {
          bodyText: 'Here is a breakdown of our consultation and treatment options:',
          buttonTitle: 'View Packages',
          sectionTitle: 'Packages',
          rows: [
            { id: 'row_0', title: 'Standard Consultation', description: 'INR 500 specialist review' },
            { id: 'row_1', title: 'Comprehensive Assessment', description: 'Full diagnostic scan & plan' }
          ]
        }
      },
      {
        id: 'n_queue',
        type: 'assign_agent',
        category: 'crm',
        label: 'Route to Bookings Desk',
        position: { x: 720, y: 240 },
        config: { chatQueue: 'appointments_desk' }
      },
      {
        id: 'n_fb',
        type: 'ai_response',
        category: 'messaging',
        label: 'AI Smart Receptionist',
        position: { x: 720, y: 400 },
        config: {
          systemPrompt: 'Help the customer politely and ask what date or question they have.',
          fallbackText: 'Let us know how we can assist you today, {{first_name}}.'
        }
      }
    ],
    edges: [
      { id: 'e_k1', source: 'n_kw', target: 'n_sw', sourceHandle: 'default' },
      { id: 'e_k2', source: 'n_sw', target: 'n_list', sourceHandle: 'route_0', label: 'Pricing' },
      { id: 'e_k3', source: 'n_sw', target: 'n_queue', sourceHandle: 'route_1', label: 'Booking' },
      { id: 'e_k4', source: 'n_sw', target: 'n_fb', sourceHandle: 'default', label: 'Fallback' }
    ]
  },
  {
    id: 'starter_payment_capi',
    name: 'Payment Receipt & Meta CAPI Feedback',
    description: 'Confirms confirmed Razorpay payments cleanly, tags VIP status, resolves the ticket, and trains Meta Ads CAPI.',
    triggerType: 'payment_received',
    nodes: [
      {
        id: 'n_paytrig',
        type: 'trigger_payment',
        category: 'trigger',
        label: 'Payment Received',
        position: { x: 80, y: 180 },
        config: { minAmount: 0 }
      },
      {
        id: 'n_tag_vip',
        type: 'add_tag',
        category: 'crm',
        label: 'Label Advance Paid',
        position: { x: 380, y: 180 },
        config: { action: 'add', tagName: 'advance-paid' }
      },
      {
        id: 'n_capi',
        type: 'capi_milestone',
        category: 'crm',
        label: 'Sync Meta CAPI Event',
        position: { x: 680, y: 180 },
        config: { eventName: 'Purchase', value: 1500 }
      },
      {
        id: 'n_status',
        type: 'update_status',
        category: 'crm',
        label: 'Mark Conversation Resolved',
        position: { x: 980, y: 180 },
        config: { chatStatus: 'resolved' }
      }
    ],
    edges: [
      { id: 'e_p1', source: 'n_paytrig', target: 'n_tag_vip', sourceHandle: 'default' },
      { id: 'e_p2', source: 'n_tag_vip', target: 'n_capi', sourceHandle: 'default' },
      { id: 'e_p3', source: 'n_capi', target: 'n_status', sourceHandle: 'default' }
    ]
  }
];
