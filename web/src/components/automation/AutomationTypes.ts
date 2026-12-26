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
  adId?: string;
  caseSensitive?: boolean;
  excludeKeywords?: string;
  inactiveHours?: number;
  cooldownDays?: number;
  requiredTag?: string;
  excludeTag?: string;
  fallbackTemplateName?: string;
  fallbackTemplateLanguage?: string;
  temperature?: number;
  maxTokens?: number;
  knowledgeOverride?: string;
  daysOfWeek?: number[];
  saveReplyAs?: string;
  leadStage?: string;
  clearSlaBreach?: boolean;
  customFieldKey?: string;
  customFieldValue?: string;
  assignedTo?: string;
  botMuteMinutes?: number;
  expireInHours?: number;
  notifyViaWhatsApp?: boolean;
  currency?: string;
  contentName?: string;
  method?: string;
  headersJson?: string;
  customBodyJson?: string;
  saveResponseAs?: string;
  retries?: number;
  preventReentryWhileActive?: boolean;
  branchId?: string;
  doctorName?: string;
  serviceCategory?: string;
  thresholdDays?: number;
  minStockRatio?: number;
  weekdays?: number[];
  timeHHMM?: string;
  broadcastGroupId?: string;
  tagFilter?: string;
  customEventKey?: string;
  responseVariable?: string;
  resolutionNote?: string;
  properties?: string | Record<string, unknown>;
  assignMode?: 'specific' | 'round_robin' | 'queue_only';
  replyIds?: string;
  sourceChannel?: string;
  provider?: string;
  flowId?: string;
  thumbnailProductId?: string;
  locationName?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  spreadsheetId?: string;
  sheetName?: string;
  operation?: string;
  rowJson?: string;
  inputValue?: string;
  format?: string;
  outputVar?: string;
  hookSecret?: string;
  attributeKey?: string;
  serviceName?: string;
  staffName?: string;
  offsetHours?: number;
  itemName?: string;
  reviewUrl?: string;
  routeHandle?: string;
  responseTemplate?: string;
  sendToCustomer?: boolean;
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
  triggerConfig?: Record<string, unknown>;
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

export interface CustomEventDefinition {
  _id: string;
  name: string;
  key: string;
  description?: string;
  propertiesSchema?: Record<string, unknown>;
  triggerCount?: number;
  lastFiredAt?: string;
  createdAt?: string;
}

export interface WorkflowFunnelStep {
  nodeId: string;
  nodeLabel: string;
  nodeType: string;
  enteredCount: number;
  completedCount: number;
  failedCount: number;
  waitingCount: number;
  dropOffRate: number;
  avgDurationMs: number;
}

export interface WorkflowRunStep {
  nodeId: string;
  nodeLabel: string;
  nodeType: string;
  status: 'executed' | 'waiting' | 'scheduled' | 'skipped' | 'failed';
  detail?: string;
  errorDetail?: string;
  durationMs?: number;
  variablesSnapshot?: Record<string, unknown>;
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
  variables?: Record<string, unknown>;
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

export type StarterTemplateCategory =
  | 'All'
  | 'Acquisition'
  | 'Appointments'
  | 'Payments'
  | 'CRM & Support';

export interface StarterWorkflowTemplate {
  id: string;
  name: string;
  category: Exclude<StarterTemplateCategory, 'All'>;
  verticals?: string[];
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
  // Triggers (7)
  {
    type: 'trigger_ctwa',
    category: 'trigger',
    label: 'Meta Ad Lead Trigger',
    subtitle: 'Starts when a Click-to-WhatsApp ad opens chat',
    accentBg: 'bg-emerald-600',
    defaultConfig: { campaign: 'All Campaigns', adId: '' }
  },
  {
    type: 'trigger_inactive',
    category: 'trigger',
    label: 'Inactivity Lead Recall',
    subtitle: 'Wakes dormant leads after N hours of silence',
    accentBg: 'bg-emerald-600',
    defaultConfig: { inactiveHours: 24, cooldownDays: 7, requiredTag: '', excludeTag: 'won' }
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
    defaultConfig: { onlyFirstMessage: false }
  },
  {
    type: 'trigger_interactive_reply',
    category: 'trigger',
    label: 'Button / List Reply',
    subtitle: 'Runs when customer taps a WhatsApp button or list option',
    accentBg: 'bg-emerald-600',
    defaultConfig: { replyIds: '' }
  },
  {
    type: 'trigger_new_contact',
    category: 'trigger',
    label: 'New Contact Created',
    subtitle: 'Fires when a new lead or contact is added to CRM',
    accentBg: 'bg-emerald-600',
    defaultConfig: { sourceChannel: 'all' }
  },
  {
    type: 'trigger_conversation_assigned',
    category: 'trigger',
    label: 'Conversation Assigned',
    subtitle: 'Fires when a chat is assigned to an agent or queue',
    accentBg: 'bg-emerald-600',
    defaultConfig: { assignedTo: '', chatQueue: '' }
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
  {
    type: 'trigger_repeat_weekly',
    category: 'trigger',
    label: 'Repeat Weekly Schedule',
    subtitle: 'Runs automatically on selected weekdays and time',
    accentBg: 'bg-emerald-600',
    defaultConfig: {
      weekdays: [1, 3, 5],
      timeHHMM: '10:00',
      timezone: 'Asia/Kolkata',
      broadcastGroupId: '',
      tagFilter: ''
    }
  },
  {
    type: 'trigger_custom_event',
    category: 'trigger',
    label: 'Custom Event Trigger',
    subtitle: 'Fires when a registered custom event is emitted',
    accentBg: 'bg-emerald-600',
    defaultConfig: { customEventKey: '' }
  },
  {
    type: 'appointment_booked',
    category: 'trigger',
    label: 'Dental Appointment Booked',
    subtitle: 'Starts when a patient visit slot is confirmed or booked',
    accentBg: 'bg-teal-600',
    defaultConfig: { branchId: 'all', doctorName: '' }
  },
  {
    type: 'appointment_confirmed',
    category: 'trigger',
    label: 'Appointment Confirmed',
    subtitle: 'Fires when a booking status is confirmed by client or desk',
    accentBg: 'bg-teal-600',
    defaultConfig: { branchId: 'all' }
  },
  {
    type: 'appointment_rescheduled',
    category: 'trigger',
    label: 'Appointment Rescheduled',
    subtitle: 'Fires when an appointment date or time slot is moved',
    accentBg: 'bg-teal-600',
    defaultConfig: { branchId: 'all' }
  },
  {
    type: 'appointment_cancelled',
    category: 'trigger',
    label: 'Appointment Cancelled',
    subtitle: 'Fires when a scheduled appointment is cancelled',
    accentBg: 'bg-teal-600',
    defaultConfig: { branchId: 'all' }
  },
  {
    type: 'followup_scheduled',
    category: 'trigger',
    label: 'Follow-Up Scheduled',
    subtitle: 'Fires when a follow-up visit is booked after completion',
    accentBg: 'bg-teal-600',
    defaultConfig: { branchId: 'all' }
  },
  {
    type: 'waitlist_slot_open',
    category: 'trigger',
    label: 'Waitlist Slot Open',
    subtitle: 'Fires when a waitlisted client is notified of an opening',
    accentBg: 'bg-teal-600',
    defaultConfig: { branchId: 'all' }
  },
  {
    type: 'client_created',
    category: 'trigger',
    label: 'New Salon Client Added',
    subtitle: 'Fires when a new client profile is created in Salon CRM',
    accentBg: 'bg-teal-600',
    defaultConfig: { branchId: 'all' }
  },
  {
    type: 'appointment_noshow',
    category: 'trigger',
    label: 'Appointment No-Show',
    subtitle: 'Fires when a scheduled chair visit is marked no-show',
    accentBg: 'bg-teal-600',
    defaultConfig: { branchId: 'all' }
  },
  {
    type: 'appointment_completed',
    category: 'trigger',
    label: 'Treatment Visit Completed',
    subtitle: 'Fires after a dental procedure or chair visit completes',
    accentBg: 'bg-teal-600',
    defaultConfig: { branchId: 'all', serviceCategory: '' }
  },
  {
    type: 'low_stock',
    category: 'trigger',
    label: 'Consumable Low Stock Alert',
    subtitle: 'Triggers when clinic inventory hits restock threshold',
    accentBg: 'bg-teal-600',
    defaultConfig: { branchId: 'all' }
  },
  {
    type: 'claim_overdue',
    category: 'trigger',
    label: 'Insurance Claim Overdue',
    subtitle: 'Triggers when a TPA claim ages beyond 30 days unsettled',
    accentBg: 'bg-teal-600',
    defaultConfig: { branchId: 'all', thresholdDays: 30 }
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
    type: 'remove_tag',
    category: 'crm',
    label: 'Remove Label',
    subtitle: 'Strip specific CRM labels from the contact profile',
    accentBg: 'bg-rose-600',
    defaultConfig: { tagName: '' }
  },
  {
    type: 'update_custom_field',
    category: 'crm',
    label: 'Update Custom Field',
    subtitle: 'Set a custom contact profile field and workflow variable',
    accentBg: 'bg-rose-600',
    defaultConfig: { customFieldKey: '', customFieldValue: '' }
  },
  {
    type: 'add_to_broadcast_group',
    category: 'crm',
    label: 'Add to Broadcast Group',
    subtitle: 'Enroll contact into a static broadcast recipient group',
    accentBg: 'bg-rose-600',
    defaultConfig: { broadcastGroupId: '' }
  },
  {
    type: 'close_conversation',
    category: 'crm',
    label: 'Close Conversation',
    subtitle: 'Resolve chat, clear SLA alert, and log optional note',
    accentBg: 'bg-rose-600',
    defaultConfig: { leadStage: '', resolutionNote: '' }
  },
  {
    type: 'fire_custom_event',
    category: 'crm',
    label: 'Fire Custom Event',
    subtitle: 'Emit a custom event to trigger downstream workflows',
    accentBg: 'bg-rose-600',
    defaultConfig: { customEventKey: '', properties: '' }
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
    label: 'Assign Agent / Team Queue',
    subtitle: 'Route via Round Robin, specific teammate, or desk queue',
    accentBg: 'bg-rose-600',
    defaultConfig: { assignMode: 'round_robin', chatQueue: 'sales_desk' }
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
    subtitle: 'Push customer payload to Zapier, Pabbly, or REST APIs',
    accentBg: 'bg-rose-600',
    defaultConfig: { url: 'https://hooks.example.com/tharo-event' }
  },
  // Phase 5 Triggers (Zero External CRMs)
  {
    type: 'trigger_conversation_opened',
    category: 'trigger',
    label: 'On Open Conversation',
    subtitle: 'Fires when a chat conversation opens or reopens',
    accentBg: 'bg-emerald-600',
    defaultConfig: {}
  },
  {
    type: 'trigger_conversation_closed',
    category: 'trigger',
    label: 'On Close Conversation',
    subtitle: 'Fires when an agent resolves/closes a chat',
    accentBg: 'bg-emerald-600',
    defaultConfig: {}
  },
  {
    type: 'trigger_first_daily_message',
    category: 'trigger',
    label: 'On First Daily Message',
    subtitle: 'Fires on the first customer message of each day',
    accentBg: 'bg-emerald-600',
    defaultConfig: {}
  },
  {
    type: 'trigger_no_keyword_match',
    category: 'trigger',
    label: 'No Keyword Match',
    subtitle: 'Fallback trigger when inbound text matches no keyword bot',
    accentBg: 'bg-emerald-600',
    defaultConfig: {}
  },
  {
    type: 'trigger_attribute_changed',
    category: 'trigger',
    label: 'On Attribute Changed',
    subtitle: 'Fires when a custom contact attribute is updated',
    accentBg: 'bg-emerald-600',
    defaultConfig: { attributeKey: '' }
  },
  {
    type: 'trigger_template_delivered',
    category: 'trigger',
    label: 'On Template Delivered',
    subtitle: 'Fires on Meta delivery receipt for a template',
    accentBg: 'bg-emerald-600',
    defaultConfig: { templateName: '' }
  },
  {
    type: 'trigger_sla_breached',
    category: 'trigger',
    label: 'On SLA Breached',
    subtitle: 'Fires when unread conversation exceeds SLA threshold',
    accentBg: 'bg-amber-600',
    defaultConfig: {}
  },
  {
    type: 'trigger_incoming_call',
    category: 'trigger',
    label: 'On Incoming Call',
    subtitle: 'Fires on missed or connected WhatsApp/IVR call',
    accentBg: 'bg-emerald-600',
    defaultConfig: {}
  },
  {
    type: 'trigger_flow_submitted',
    category: 'trigger',
    label: 'On WhatsApp Flow Submit',
    subtitle: 'Fires when customer completes a native WhatsApp Flow',
    accentBg: 'bg-emerald-600',
    defaultConfig: { flowId: '' }
  },
  {
    type: 'trigger_order_received',
    category: 'trigger',
    label: 'On Catalog Order Received',
    subtitle: 'Fires when a customer submits a WhatsApp cart order',
    accentBg: 'bg-emerald-600',
    defaultConfig: {}
  },
  {
    type: 'trigger_google_sheets_row',
    category: 'trigger',
    label: 'Google Sheets: On New Row',
    subtitle: 'Fires when a new Google Sheet row triggers via sync',
    accentBg: 'bg-emerald-600',
    defaultConfig: { spreadsheetId: '', sheetName: 'Sheet1' }
  },
  {
    type: 'trigger_inbound_webhook',
    category: 'trigger',
    label: 'On Inbound Webhook',
    subtitle: 'Generates secure webhook endpoint with constant-time secret',
    accentBg: 'bg-emerald-600',
    defaultConfig: {}
  },
  // Phase 5 Messaging & Utilities
  {
    type: 'send_whatsapp_flow',
    category: 'messaging',
    label: 'Send WhatsApp Flow',
    subtitle: 'Launch native multi-screen intake or booking Flow',
    accentBg: 'bg-teal-600',
    defaultConfig: { flowId: '', bodyText: 'Tap below to fill details', buttonTitle: 'Open Form' }
  },
  {
    type: 'send_carousel',
    category: 'messaging',
    label: 'Send Carousel Cards',
    subtitle: 'Horizontal swipeable cards with images and CTAs',
    accentBg: 'bg-teal-600',
    defaultConfig: { bodyText: 'Explore featured options', cards: [] }
  },
  {
    type: 'send_catalogue',
    category: 'messaging',
    label: 'Send Meta Catalog',
    subtitle: 'Share interactive WhatsApp product catalog storefront',
    accentBg: 'bg-teal-600',
    defaultConfig: { bodyText: 'Browse our catalog', thumbnailProductId: '' }
  },
  {
    type: 'send_interactive_cta',
    category: 'messaging',
    label: 'Send CTA URL Button',
    subtitle: 'Send interactive card with branded action link button',
    accentBg: 'bg-teal-600',
    defaultConfig: { bodyText: 'Tap below to continue', buttonTitle: 'Open Link', url: 'https://app.tharo.tech' }
  },
  {
    type: 'send_location',
    category: 'messaging',
    label: 'Send Location Pin',
    subtitle: 'Share business map coordinates and address card',
    accentBg: 'bg-teal-600',
    defaultConfig: { locationName: 'Main Studio', address: '', latitude: 19.076, longitude: 72.8777 }
  },
  {
    type: 'pass_tool_call_response',
    category: 'logic',
    label: 'Pass Tool Call Response',
    subtitle: 'Store and optionally forward AI/API tool output',
    accentBg: 'bg-indigo-600',
    defaultConfig: { responseTemplate: '{{vars.webhook}}', outputVar: 'toolResponse', sendToCustomer: true }
  },
  {
    type: 'format_date',
    category: 'logic',
    label: 'Format Date',
    subtitle: 'Normalize dates into DD-MM-YYYY or YYYY-MM-DD',
    accentBg: 'bg-indigo-600',
    defaultConfig: { inputValue: '', format: 'DD-MM-YYYY', outputVar: 'formattedDate' }
  },
  {
    type: 'format_mobile_number',
    category: 'logic',
    label: 'Format Mobile Number',
    subtitle: 'Clean & normalize phone numbers to +E.164 format',
    accentBg: 'bg-indigo-600',
    defaultConfig: { inputValue: '{{phone}}', outputVar: 'formattedPhone' }
  },
  {
    type: 'google_sheets_action',
    category: 'crm',
    label: 'Google Sheets Action',
    subtitle: 'Append, lookup, or update rows in connected Sheet',
    accentBg: 'bg-emerald-700',
    defaultConfig: { operation: 'append_row', sheetName: 'Leads', rowJson: '{}', outputVar: 'sheetResult' }
  },
  {
    type: 'ring_call',
    category: 'crm',
    label: 'Ring WhatsApp Call',
    subtitle: 'Initiate VoIP call (requires calling eligibility)',
    accentBg: 'bg-rose-600',
    defaultConfig: {}
  },
  {
    type: 'opt_out_contact',
    category: 'crm',
    label: 'Opt Out Contact',
    subtitle: 'Mark contact as opted-out (STOP / DND)',
    accentBg: 'bg-rose-600',
    defaultConfig: {}
  },
  {
    type: 'remove_attribute',
    category: 'crm',
    label: 'Remove Contact Attribute',
    subtitle: 'Delete a custom field key from contact profile',
    accentBg: 'bg-rose-600',
    defaultConfig: { customFieldKey: '' }
  },
  // Tharo OS Vertical Super-Nodes
  {
    type: 'collect_payment',
    category: 'crm',
    label: 'Collect Payment (Cashfree / UPI)',
    subtitle: 'Create Cashfree, Razorpay, Stripe, or UPI payment link',
    accentBg: 'bg-amber-600',
    defaultConfig: { provider: 'cashfree', amount: '999', description: 'Booking Advance', notifyViaWhatsApp: true }
  },
  {
    type: 'book_slot_action',
    category: 'crm',
    label: 'Book Appointment / Visit Slot',
    subtitle: 'Auto-create booking across active vertical calendar',
    accentBg: 'bg-amber-600',
    defaultConfig: { serviceName: 'Consultation', staffName: 'Assigned Specialist', offsetHours: 24 }
  },
  {
    type: 'send_gst_invoice_pdf',
    category: 'crm',
    label: 'Send GST Invoice PDF',
    subtitle: 'Generate 18% GST tax invoice PDF & send on WhatsApp',
    accentBg: 'bg-amber-600',
    defaultConfig: { amount: '999', itemName: 'Service' }
  },
  {
    type: 'branch_router',
    category: 'logic',
    label: 'Branch / Location Router',
    subtitle: 'Assign contact to branch & route edge conditionally',
    accentBg: 'bg-indigo-600',
    defaultConfig: { branchId: 'main', channelId: '', routeHandle: '' }
  },
  {
    type: 'send_review_request',
    category: 'crm',
    label: 'Send Google Review Request',
    subtitle: 'Dispatch verified review link after service completion',
    accentBg: 'bg-amber-600',
    defaultConfig: { reviewUrl: '' }
  }
];

const SALON_ONLY_TRIGGER_TYPES = new Set([
  'appointment_confirmed',
  'appointment_rescheduled',
  'appointment_cancelled',
  'followup_scheduled',
  'waitlist_slot_open',
  'client_created',
]);

export function getPaletteNodesForVertical(vertical?: string | null): PaletteNodeDef[] {
  if (vertical !== 'salon') {
    return PALETTE_NODES.filter((node) => !SALON_ONLY_TRIGGER_TYPES.has(node.type));
  }
  return PALETTE_NODES.filter((node) => node.type !== 'claim_overdue').map((node) => {
    switch (node.type) {
      case 'appointment_booked':
        return {
          ...node,
          label: 'Salon Appointment Booked',
          subtitle: 'Starts when a client service booking is created',
        };
      case 'appointment_confirmed':
        return {
          ...node,
          label: 'Appointment Confirmed',
          subtitle: 'Fires when a booking is marked confirmed',
        };
      case 'appointment_rescheduled':
        return {
          ...node,
          label: 'Appointment Rescheduled',
          subtitle: 'Fires when an appointment time is changed',
        };
      case 'appointment_cancelled':
        return {
          ...node,
          label: 'Appointment Cancelled',
          subtitle: 'Fires when a booking is cancelled',
        };
      case 'followup_scheduled':
        return {
          ...node,
          label: 'Follow-Up Scheduled',
          subtitle: 'Fires when a follow-up appointment is scheduled on visit completion',
        };
      case 'waitlist_slot_open':
        return {
          ...node,
          label: 'Waitlist Slot Open',
          subtitle: 'Fires when a waitlisted client is alerted of an open slot',
        };
      case 'client_created':
        return {
          ...node,
          label: 'New Client Added',
          subtitle: 'Fires when a new client profile is created in Salon CRM',
        };
      case 'appointment_noshow':
        return {
          ...node,
          label: 'No-Show Booking Recovery',
          subtitle: 'Fires when a scheduled salon appointment is marked no-show',
        };
      case 'appointment_completed':
        return {
          ...node,
          label: 'Service Visit Completed',
          subtitle: 'Fires after a salon service or chair session completes',
        };
      case 'low_stock':
        return {
          ...node,
          label: 'Salon Inventory Low Stock',
          subtitle: 'Triggers when retail or backbar stock drops below threshold',
        };
      default:
        return node;
    }
  });
}

export function getPaletteDef(type: string, vertical?: string | null): PaletteNodeDef {
  // Normalize legacy aliases cleanly
  const aliasMap: Record<string, string> = {
    delay: 'time_delay',
    ai_reply: 'ai_response',
    update_stage: 'update_status',
    payment_link: 'payment_razorpay',
    capi_event: 'capi_milestone',
    trigger_appointment_booked: 'appointment_booked',
    trigger_appointment_confirmed: 'appointment_confirmed',
    trigger_appointment_rescheduled: 'appointment_rescheduled',
    trigger_appointment_cancelled: 'appointment_cancelled',
    trigger_followup_scheduled: 'followup_scheduled',
    trigger_waitlist_slot_open: 'waitlist_slot_open',
    trigger_client_created: 'client_created',
    trigger_appointment_noshow: 'appointment_noshow',
    trigger_appointment_completed: 'appointment_completed',
    trigger_low_stock: 'low_stock',
    trigger_claim_overdue: 'claim_overdue',
    repeat_weekly: 'trigger_repeat_weekly',
    custom_event: 'trigger_custom_event',
    interactive_reply: 'trigger_interactive_reply',
    new_contact_created: 'trigger_new_contact',
    conversation_assigned: 'trigger_conversation_assigned',
    first_inbound_message: 'trigger_message',
    new_message_received: 'trigger_message'
  };
  const resolved = aliasMap[type] || type;
  const scopedPalette = getPaletteNodesForVertical(vertical);
  return (
    scopedPalette.find((p) => p.type === resolved) ||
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

export function filterStarterTemplatesForVertical(vertical?: string | null): StarterWorkflowTemplate[] {
  const normalizedVertical = (vertical || '').trim().toLowerCase();
  const visible = STARTER_TEMPLATES.filter((tpl) => {
    if (!tpl.verticals || tpl.verticals.length === 0 || tpl.verticals.includes('all')) {
      return true;
    }
    return normalizedVertical ? tpl.verticals.includes(normalizedVertical) : true;
  });
  if (!normalizedVertical) {
    return visible;
  }
  return [...visible].sort((a, b) => {
    const aSpecific = Boolean(a.verticals?.includes(normalizedVertical));
    const bSpecific = Boolean(b.verticals?.includes(normalizedVertical));
    if (aSpecific === bSpecific) return 0;
    return aSpecific ? -1 : 1;
  });
}

export const DENTAL_AUTOMATION_TRIGGERS: PaletteNodeDef[] = PALETTE_NODES.filter((node) =>
  [
    'appointment_booked',
    'appointment_noshow',
    'appointment_completed',
    'low_stock',
    'claim_overdue'
  ].includes(node.type)
);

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
    case 'trigger_interactive_reply':
      return cfg.replyIds ? `Button / List IDs: ${cfg.replyIds}` : 'Any button or list reply';
    case 'trigger_new_contact':
      return cfg.sourceChannel && cfg.sourceChannel !== 'all'
        ? `Source: ${cfg.sourceChannel}`
        : 'When any new contact is created';
    case 'trigger_conversation_assigned':
      return cfg.chatQueue
        ? `Assigned to queue: ${cfg.chatQueue}`
        : cfg.assignedTo
        ? 'Assigned to selected staff'
        : 'When assigned to any teammate';
    case 'trigger_tag_added':
      return cfg.tagName ? `When labeled: ${cfg.tagName}` : 'Any newly applied label';
    case 'trigger_payment':
      return cfg.minAmount && Number(cfg.minAmount) > 0
        ? `Payments >= INR ${cfg.minAmount}`
        : 'On confirmed Razorpay payment';
    case 'trigger_inactive':
      return `After ${cfg.inactiveHours || 24}h of inactivity`;
    case 'trigger_manual':
      return 'Launchable from Contacts & Chats';
    case 'trigger_repeat_weekly':
    case 'repeat_weekly': {
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const days =
        Array.isArray(cfg.weekdays) && cfg.weekdays.length > 0
          ? cfg.weekdays.map((d) => dayNames[Number(d)] ?? String(d)).join(', ')
          : 'No days selected';
      return `${days} at ${cfg.timeHHMM || '10:00'} (${cfg.timezone || 'Asia/Kolkata'})`;
    }
    case 'trigger_custom_event':
    case 'custom_event':
      return cfg.customEventKey ? `Event: ${cfg.customEventKey}` : 'Select custom event key';
    case 'appointment_booked':
      return cfg.doctorName ? `Booked with ${cfg.doctorName}` : 'On new appointment booking';
    case 'appointment_confirmed':
      return 'When appointment status is confirmed';
    case 'appointment_rescheduled':
      return 'When appointment date or time changes';
    case 'appointment_cancelled':
      return 'When appointment is cancelled';
    case 'followup_scheduled':
      return 'When a follow-up visit is booked';
    case 'waitlist_slot_open':
      return 'When waitlisted client is notified';
    case 'client_created':
      return 'When a new client profile is added';
    case 'appointment_noshow':
      return 'On missed chair appointment';
    case 'appointment_completed':
      return cfg.serviceCategory ? `Completed: ${cfg.serviceCategory}` : 'On procedure completion';
    case 'low_stock':
      return 'When consumable stock falls below threshold';
    case 'claim_overdue':
      return `TPA claim pending > ${cfg.thresholdDays || 30} days`;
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
        : cfg.conditionRule === 'time_of_day'
        ? `Time window ${cfg.startTime || cfg.value || '18:00-09:00'} (${cfg.timezone || 'Asia/Kolkata'})`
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
      return cfg.saveReplyAs
        ? `Save reply as "${cfg.saveReplyAs}"`
        : cfg.timeoutMinutes
        ? `Timeout after ${cfg.timeoutMinutes} min`
        : 'Pause until next customer reply';
    case 'wait_till':
      return cfg.targetDateTime ? `Until ${new Date(cfg.targetDateTime).toLocaleString()}` : 'Set target date/time';
    case 'stop_flow':
      return 'Ends branch execution cleanly';
    case 'add_tag':
      return `${cfg.action === 'remove' ? 'Remove' : 'Add'} label: ${cfg.tagName || 'unconfigured'}`;
    case 'remove_tag':
      return cfg.tagName || cfg.tags ? `Remove label: ${cfg.tagName || cfg.tags}` : 'Configure label to remove';
    case 'update_custom_field':
      return cfg.customFieldKey
        ? `${cfg.customFieldKey} = ${cfg.customFieldValue ?? ''}`
        : 'Set custom field key and value';
    case 'add_to_broadcast_group':
      return cfg.broadcastGroupId ? `Group: ${cfg.broadcastGroupId}` : 'Select broadcast group';
    case 'close_conversation':
      return cfg.leadStage ? `Resolve chat · Stage: ${cfg.leadStage}` : 'Resolve chat and clear SLA';
    case 'fire_custom_event':
      return cfg.customEventKey ? `Fire: ${cfg.customEventKey}` : 'Configure custom event key';
    case 'update_status':
    case 'update_stage':
      return cfg.leadStage
        ? `Stage: ${cfg.leadStage}${cfg.chatStatus ? ` · ${cfg.chatStatus}` : ''}`
        : `Set chat status: ${cfg.chatStatus || 'resolved'}`;
    case 'assign_agent':
      if (cfg.assignMode === 'round_robin') {
        return `Round Robin${cfg.chatQueue ? ` · ${cfg.chatQueue}` : ''}`;
      }
      return cfg.chatQueue
        ? `Assign: ${cfg.chatQueue}${cfg.botMuteMinutes ? ` (mute ${cfg.botMuteMinutes}m)` : ''}`
        : cfg.assignedTo
        ? 'Assign to staff member'
        : 'Select target agent or Round Robin';
    case 'internal_note':
      return cfg.note || 'Internal team timeline alert';
    case 'payment_razorpay':
    case 'payment_link':
      return `INR ${cfg.amount || '1500'} · ${cfg.description || 'Deposit'}`;
    case 'capi_milestone':
    case 'capi_event':
      return `Event: ${cfg.eventName || 'Lead'} (${cfg.currency || 'INR'} ${cfg.value || 0})`;
    case 'webhook_http':
      return cfg.url ? `${cfg.method || 'POST'} ${cfg.url}` : 'Configure HTTP webhook URL';
    default:
      return node.label;
  }
}

export const STARTER_TEMPLATES: StarterWorkflowTemplate[] = [
  {
    id: 'starter_ctwa_concierge',
    name: 'Meta Ad Lead Concierge',
    category: 'Acquisition',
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
    category: 'CRM & Support',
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
    category: 'CRM & Support',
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
    category: 'Payments',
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
        config: { eventName: 'Purchase', value: 1500, currency: 'INR' }
      },
      {
        id: 'n_status',
        type: 'update_status',
        category: 'crm',
        label: 'Mark Conversation Resolved',
        position: { x: 980, y: 180 },
        config: { chatStatus: 'resolved', leadStage: 'won' }
      }
    ],
    edges: [
      { id: 'e_p1', source: 'n_paytrig', target: 'n_tag_vip', sourceHandle: 'default' },
      { id: 'e_p2', source: 'n_tag_vip', target: 'n_capi', sourceHandle: 'default' },
      { id: 'e_p3', source: 'n_capi', target: 'n_status', sourceHandle: 'default' }
    ]
  },
  {
    id: 'starter_post_visit_review',
    name: 'Post-Visit Feedback & Google Review',
    category: 'Appointments',
    description: 'Waits 2 hours after a visit-completed label, checks satisfaction via quick buttons, and either sends a Google Review link or alerts manager.',
    triggerType: 'tag_added',
    nodes: [
      {
        id: 'n_rv_tr',
        type: 'trigger_tag_added',
        category: 'trigger',
        label: 'Visit Completed Label',
        position: { x: 80, y: 180 },
        config: { tagName: 'visit-completed' }
      },
      {
        id: 'n_rv_dl',
        type: 'time_delay',
        category: 'logic',
        label: 'Wait 2 Hours',
        position: { x: 380, y: 180 },
        config: { duration: 2, unit: 'hours' }
      },
      {
        id: 'n_rv_btn',
        type: 'send_interactive',
        category: 'messaging',
        label: 'Ask Experience Rating',
        position: { x: 680, y: 180 },
        config: {
          bodyText: 'Hi {{first_name}}, thank you for visiting us today. How was your overall experience?',
          footerText: 'Tap one button below',
          buttons: [
            { id: 'btn_0', title: 'Great Experience' },
            { id: 'btn_1', title: 'Needs Improvement' }
          ]
        }
      },
      {
        id: 'n_rv_good',
        type: 'send_text',
        category: 'messaging',
        label: 'Send Google Review Link',
        position: { x: 1020, y: 80 },
        config: {
          message: 'Thank you so much, {{first_name}}. Would you mind sharing a quick review on Google? It helps our clinic tremendously.'
        }
      },
      {
        id: 'n_rv_esc',
        type: 'assign_agent',
        category: 'crm',
        label: 'Escalate to Care Manager',
        position: { x: 1020, y: 280 },
        config: { chatQueue: 'care_escalation', botMuteMinutes: 60 }
      }
    ],
    edges: [
      { id: 'e_rv1', source: 'n_rv_tr', target: 'n_rv_dl', sourceHandle: 'default' },
      { id: 'e_rv2', source: 'n_rv_dl', target: 'n_rv_btn', sourceHandle: 'default' },
      { id: 'e_rv3', source: 'n_rv_btn', target: 'n_rv_good', sourceHandle: 'btn_0', label: 'Great Experience' },
      { id: 'e_rv4', source: 'n_rv_btn', target: 'n_rv_esc', sourceHandle: 'btn_1', label: 'Needs Improvement' }
    ]
  },
  {
    id: 'starter_salon_booking_intake',
    name: 'Salon Stylist & Slot Intake',
    category: 'Appointments',
    verticals: ['salon'],
    description: 'Guides salon inquiries through services, captures preferred day/time directly into customer profile fields, and assigns reception.',
    triggerType: 'keyword_match',
    nodes: [
      {
        id: 'n_sl_tr',
        type: 'trigger_keyword',
        category: 'trigger',
        label: 'Hair & Beauty Inquiry',
        position: { x: 80, y: 180 },
        config: { keywords: 'haircut, facial, balayage, keratin, manicure, pedicure', matchMode: 'contains' }
      },
      {
        id: 'n_sl_ask',
        type: 'send_text',
        category: 'messaging',
        label: 'Ask Preferred Time Slot',
        position: { x: 380, y: 180 },
        config: {
          message: 'Hi {{first_name}}, we would love to host you. Reply with your preferred day and time window (for example: Saturday 4 PM).'
        }
      },
      {
        id: 'n_sl_wait',
        type: 'wait_reply',
        category: 'logic',
        label: 'Capture Preferred Slot',
        position: { x: 680, y: 180 },
        config: { timeoutMinutes: 120, saveReplyAs: 'preferred_slot' }
      },
      {
        id: 'n_sl_crm',
        type: 'update_status',
        category: 'crm',
        label: 'Set Booking Requested',
        position: { x: 1000, y: 100 },
        config: { chatStatus: 'awaiting_reply', leadStage: 'consultation_booked' }
      },
      {
        id: 'n_sl_nudge',
        type: 'send_text',
        category: 'messaging',
        label: 'Send Gentle Follow-Up',
        position: { x: 1000, y: 260 },
        config: {
          message: 'Hi {{first_name}}, let us know whenever you are ready to reserve your salon chair.'
        }
      }
    ],
    edges: [
      { id: 'e_sl1', source: 'n_sl_tr', target: 'n_sl_ask', sourceHandle: 'default' },
      { id: 'e_sl2', source: 'n_sl_ask', target: 'n_sl_wait', sourceHandle: 'default' },
      { id: 'e_sl3', source: 'n_sl_wait', target: 'n_sl_crm', sourceHandle: 'replied', label: 'Replied' },
      { id: 'e_sl4', source: 'n_sl_wait', target: 'n_sl_nudge', sourceHandle: 'timeout', label: 'Timeout' }
    ]
  },
  {
    id: 'starter_re_site_visit',
    name: 'Real Estate Brochure & Site Visit',
    category: 'Acquisition',
    verticals: ['real_estate', 'developer_os', 'broker_os'],
    description: 'Sends project PDF brochure to property leads, qualifies budget/unit preference, notifies external CRM webhook, and routes sales desk.',
    triggerType: 'ctwa_lead',
    nodes: [
      {
        id: 'n_re_tr',
        type: 'trigger_ctwa',
        category: 'trigger',
        label: 'Property Campaign Lead',
        position: { x: 80, y: 180 },
        config: { campaign: 'All Campaigns' }
      },
      {
        id: 'n_re_pdf',
        type: 'send_media',
        category: 'messaging',
        label: 'Send Project Brochure',
        position: { x: 380, y: 180 },
        config: {
          mediaType: 'document',
          mediaUrl: 'https://cdn.example.com/project-brochure.pdf',
          caption: 'Hi {{first_name}}, attached is the floor plan and pricing brochure. What budget range are you evaluating?'
        }
      },
      {
        id: 'n_re_wait',
        type: 'wait_reply',
        category: 'logic',
        label: 'Capture Budget Range',
        position: { x: 680, y: 180 },
        config: { timeoutMinutes: 240, saveReplyAs: 'budget_range' }
      },
      {
        id: 'n_re_hook',
        type: 'webhook_http',
        category: 'crm',
        label: 'Push Qualified Lead to CRM',
        position: { x: 980, y: 180 },
        config: { method: 'POST', url: 'https://hooks.example.com/property-leads' }
      }
    ],
    edges: [
      { id: 'e_re1', source: 'n_re_tr', target: 'n_re_pdf', sourceHandle: 'default' },
      { id: 'e_re2', source: 'n_re_pdf', target: 'n_re_wait', sourceHandle: 'default' },
      { id: 'e_re3', source: 'n_re_wait', target: 'n_re_hook', sourceHandle: 'replied', label: 'Replied' }
    ]
  },
  {
    id: 'starter_inactive_winback',
    name: '24-Hour Inactive Lead Win-Back',
    category: 'Acquisition',
    description: 'Automatically re-engages silent leads after 24 hours, checking session window and sending an approved template if closed.',
    triggerType: 'inactive',
    nodes: [
      {
        id: 'n_wb_tr',
        type: 'trigger_inactive',
        category: 'trigger',
        label: '24h Inactivity Recall',
        position: { x: 80, y: 180 },
        config: { inactiveHours: 24, cooldownDays: 7, excludeTag: 'won' }
      },
      {
        id: 'n_wb_cond',
        type: 'condition',
        category: 'logic',
        label: 'Check 24h Session Open',
        position: { x: 380, y: 180 },
        config: { conditionRule: 'window_24h' }
      },
      {
        id: 'n_wb_txt',
        type: 'send_text',
        category: 'messaging',
        label: 'Send Quick Check-In',
        position: { x: 720, y: 80 },
        config: { message: 'Hi {{first_name}}, checking in to see if you had any questions about our slots this week.' }
      },
      {
        id: 'n_wb_tpl',
        type: 'send_template',
        category: 'messaging',
        label: 'Send Approved Template',
        position: { x: 720, y: 280 },
        config: { templateName: '', language: 'en', templateParams: ['{{name}}'] }
      }
    ],
    edges: [
      { id: 'e_wb1', source: 'n_wb_tr', target: 'n_wb_cond', sourceHandle: 'default' },
      { id: 'e_wb2', source: 'n_wb_cond', target: 'n_wb_txt', sourceHandle: 'true', label: 'True' },
      { id: 'e_wb3', source: 'n_wb_cond', target: 'n_wb_tpl', sourceHandle: 'false', label: 'False' }
    ]
  },
  {
    id: 'starter_deposit_recovery',
    name: 'Pending Deposit Payment Recovery',
    category: 'Payments',
    description: 'Waits 6 hours after payment-pending tag is added, checks payment status, and sends a fresh Razorpay deposit link if unpaid.',
    triggerType: 'tag_added',
    nodes: [
      {
        id: 'n_dp_tr',
        type: 'trigger_tag_added',
        category: 'trigger',
        label: 'Payment Pending Label',
        position: { x: 80, y: 180 },
        config: { tagName: 'payment-pending' }
      },
      {
        id: 'n_dp_dl',
        type: 'time_delay',
        category: 'logic',
        label: 'Wait 6 Hours',
        position: { x: 380, y: 180 },
        config: { duration: 6, unit: 'hours' }
      },
      {
        id: 'n_dp_cond',
        type: 'condition',
        category: 'logic',
        label: 'Verify Payment Status',
        position: { x: 680, y: 180 },
        config: { conditionRule: 'advance_paid' }
      },
      {
        id: 'n_dp_stop',
        type: 'stop_flow',
        category: 'logic',
        label: 'Exit Already Paid',
        position: { x: 1000, y: 80 },
        config: {}
      },
      {
        id: 'n_dp_pay',
        type: 'payment_razorpay',
        category: 'crm',
        label: 'Resend Razorpay Link',
        position: { x: 1000, y: 280 },
        config: { amount: '1000', description: 'Priority Slot Reservation', expireInHours: 24, notifyViaWhatsApp: true }
      }
    ],
    edges: [
      { id: 'e_dp1', source: 'n_dp_tr', target: 'n_dp_dl', sourceHandle: 'default' },
      { id: 'e_dp2', source: 'n_dp_dl', target: 'n_dp_cond', sourceHandle: 'default' },
      { id: 'e_dp3', source: 'n_dp_cond', target: 'n_dp_stop', sourceHandle: 'true', label: 'True' },
      { id: 'e_dp4', source: 'n_dp_cond', target: 'n_dp_pay', sourceHandle: 'false', label: 'False' }
    ]
  },
  {
    id: 'starter_vip_nurture',
    name: 'VIP Offer Reply & CAPI Schedule',
    category: 'Payments',
    description: 'Uses AI receptionist to answer promotional replies, marks contact as VIP, and syncs a Schedule conversion to Meta Ads.',
    triggerType: 'keyword_match',
    nodes: [
      {
        id: 'n_vp_tr',
        type: 'trigger_keyword',
        category: 'trigger',
        label: 'Offer Reply Keywords',
        position: { x: 80, y: 180 },
        config: { keywords: 'offer, discount, interested, voucher', matchMode: 'contains' }
      },
      {
        id: 'n_vp_ai',
        type: 'ai_response',
        category: 'messaging',
        label: 'AI Concierge Answer',
        position: { x: 380, y: 180 },
        config: {
          systemPrompt: 'Explain our current consultation offer clearly and offer two convenient booking times.',
          fallbackText: 'Thank you for your interest, {{first_name}}. A coordinator will send your offer details shortly.'
        }
      },
      {
        id: 'n_vp_tag',
        type: 'add_tag',
        category: 'crm',
        label: 'Apply VIP Interested',
        position: { x: 680, y: 180 },
        config: { action: 'add', tagName: 'vip-interested' }
      },
      {
        id: 'n_vp_capi',
        type: 'capi_milestone',
        category: 'crm',
        label: 'Sync Meta Schedule',
        position: { x: 980, y: 180 },
        config: { eventName: 'Schedule', value: 1000, currency: 'INR' }
      }
    ],
    edges: [
      { id: 'e_vp1', source: 'n_vp_tr', target: 'n_vp_ai', sourceHandle: 'default' },
      { id: 'e_vp2', source: 'n_vp_ai', target: 'n_vp_tag', sourceHandle: 'default' },
      { id: 'e_vp3', source: 'n_vp_tag', target: 'n_vp_capi', sourceHandle: 'default' }
    ]
  },
  {
    id: 'starter_human_escalation',
    name: 'Urgent Escalation & CoEx Handoff',
    category: 'CRM & Support',
    description: 'Detects urgent support phrases, pauses automated AI replies for 60 minutes, logs an internal staff alert, and routes priority queue.',
    triggerType: 'keyword_match',
    nodes: [
      {
        id: 'n_es_tr',
        type: 'trigger_keyword',
        category: 'trigger',
        label: 'Urgent Support Phrase',
        position: { x: 80, y: 180 },
        config: { keywords: 'urgent, manager, complaint, billing issue, refund', matchMode: 'contains' }
      },
      {
        id: 'n_es_assign',
        type: 'assign_agent',
        category: 'crm',
        label: 'Route Triage & Mute Bot',
        position: { x: 380, y: 180 },
        config: { chatQueue: 'triage_desk', botMuteMinutes: 60 }
      },
      {
        id: 'n_es_note',
        type: 'internal_note',
        category: 'crm',
        label: 'Log Urgent Escalation Note',
        position: { x: 680, y: 180 },
        config: { note: 'Priority escalation triggered by customer keyword. Bot paused for 60m.' }
      },
      {
        id: 'n_es_ack',
        type: 'send_text',
        category: 'messaging',
        label: 'Reassure Customer',
        position: { x: 980, y: 180 },
        config: { message: 'Hi {{first_name}}, we have prioritized your conversation for a senior team member who will reply shortly.' }
      }
    ],
    edges: [
      { id: 'e_es1', source: 'n_es_tr', target: 'n_es_assign', sourceHandle: 'default' },
      { id: 'e_es2', source: 'n_es_assign', target: 'n_es_note', sourceHandle: 'default' },
      { id: 'e_es3', source: 'n_es_note', target: 'n_es_ack', sourceHandle: 'default' }
    ]
  },
  {
    id: 'starter_two_stage_qualifier',
    name: 'Multi-Step Intake Qualification',
    category: 'Acquisition',
    description: 'Asks city and service requirement sequentially via Wait for Reply, saves custom fields on the contact, and updates pipeline stage.',
    triggerType: 'first_message',
    nodes: [
      {
        id: 'n_qs_tr',
        type: 'trigger_message',
        category: 'trigger',
        label: 'First Inbound Contact',
        position: { x: 80, y: 180 },
        config: { onlyFirstMessage: true }
      },
      {
        id: 'n_qs_q1',
        type: 'send_text',
        category: 'messaging',
        label: 'Ask Location / Branch',
        position: { x: 380, y: 180 },
        config: { message: 'Welcome {{first_name}}. Which city or neighborhood branch works best for you?' }
      },
      {
        id: 'n_qs_w1',
        type: 'wait_reply',
        category: 'logic',
        label: 'Save Preferred Location',
        position: { x: 680, y: 180 },
        config: { timeoutMinutes: 180, saveReplyAs: 'preferred_city' }
      },
      {
        id: 'n_qs_up',
        type: 'update_status',
        category: 'crm',
        label: 'Advance Stage to Qualified',
        position: { x: 980, y: 180 },
        config: { chatStatus: 'open', leadStage: 'qualified', clearSlaBreach: true }
      }
    ],
    edges: [
      { id: 'e_qs1', source: 'n_qs_tr', target: 'n_qs_q1', sourceHandle: 'default' },
      { id: 'e_qs2', source: 'n_qs_q1', target: 'n_qs_w1', sourceHandle: 'default' },
      { id: 'e_qs3', source: 'n_qs_w1', target: 'n_qs_up', sourceHandle: 'replied', label: 'Replied' }
    ]
  },
  {
    id: 'starter_dental_appt_confirmation',
    name: 'Dental Appointment Confirmation & Prep',
    category: 'Appointments',
    verticals: ['dental', 'clinic'],
    description: 'Confirms booked dental slots automatically with clinic branch instructions and pre-visit guidance.',
    triggerType: 'appointment_booked',
    nodes: [
      {
        id: 'n_da_tr',
        type: 'appointment_booked',
        category: 'trigger',
        label: 'Dental Appointment Booked',
        position: { x: 80, y: 180 },
        config: { branchId: 'all' }
      },
      {
        id: 'n_da_msg',
        type: 'send_text',
        category: 'messaging',
        label: 'Send Appointment Confirmation',
        position: { x: 400, y: 180 },
        config: {
          message: 'Hi {{first_name}}, your dental appointment is confirmed. Please arrive 10 minutes early for digital intake.'
        }
      }
    ],
    edges: [{ id: 'e_da1', source: 'n_da_tr', target: 'n_da_msg', sourceHandle: 'default' }]
  },
  {
    id: 'starter_dental_noshow_recovery',
    name: 'Dental No-Show Reschedule Recovery',
    category: 'Appointments',
    verticals: ['dental', 'clinic'],
    description: 'Follows up automatically when a patient misses their chair slot and offers instant rescheduling buttons.',
    triggerType: 'appointment_noshow',
    nodes: [
      {
        id: 'n_dn_tr',
        type: 'appointment_noshow',
        category: 'trigger',
        label: 'Appointment No-Show',
        position: { x: 80, y: 180 },
        config: { branchId: 'all' }
      },
      {
        id: 'n_dn_dl',
        type: 'time_delay',
        category: 'logic',
        label: 'Wait 1 Hour',
        position: { x: 380, y: 180 },
        config: { duration: 1, unit: 'hours' }
      },
      {
        id: 'n_dn_btn',
        type: 'send_interactive',
        category: 'messaging',
        label: 'Offer Reschedule Window',
        position: { x: 680, y: 180 },
        config: {
          bodyText: 'Hi {{first_name}}, we missed you at the clinic today. Would you like to reschedule your dental visit?',
          footerText: 'Choose a slot preference',
          buttons: [
            { id: 'btn_0', title: 'Rebook Slot' },
            { id: 'btn_1', title: 'Call Reception' }
          ]
        }
      }
    ],
    edges: [
      { id: 'e_dn1', source: 'n_dn_tr', target: 'n_dn_dl', sourceHandle: 'default' },
      { id: 'e_dn2', source: 'n_dn_dl', target: 'n_dn_btn', sourceHandle: 'default' }
    ]
  },
  {
    id: 'starter_dental_post_visit_care',
    name: 'Post-Treatment Care & Recall',
    category: 'Appointments',
    verticals: ['dental', 'clinic'],
    description: 'Sends post-procedure aftercare instructions after treatment completion and tags patient for routine recall.',
    triggerType: 'appointment_completed',
    nodes: [
      {
        id: 'n_dc_tr',
        type: 'appointment_completed',
        category: 'trigger',
        label: 'Treatment Visit Completed',
        position: { x: 80, y: 180 },
        config: { branchId: 'all' }
      },
      {
        id: 'n_dc_dl',
        type: 'time_delay',
        category: 'logic',
        label: 'Wait 2 Hours',
        position: { x: 380, y: 180 },
        config: { duration: 2, unit: 'hours' }
      },
      {
        id: 'n_dc_msg',
        type: 'send_text',
        category: 'messaging',
        label: 'Send Post-Op Instructions',
        position: { x: 680, y: 180 },
        config: {
          message: 'Hi {{first_name}}, thank you for visiting today. Reply anytime if you experience tenderness or need follow-up guidance.'
        }
      }
    ],
    edges: [
      { id: 'e_dc1', source: 'n_dc_tr', target: 'n_dc_dl', sourceHandle: 'default' },
      { id: 'e_dc2', source: 'n_dc_dl', target: 'n_dc_msg', sourceHandle: 'default' }
    ]
  },
  {
    id: 'starter_dental_low_stock_alert',
    name: 'Consumable Low Stock Procurement Alert',
    category: 'CRM & Support',
    verticals: ['dental', 'clinic'],
    description: 'Routes low clinical consumable alerts to the inventory procurement desk and logs a restock note.',
    triggerType: 'low_stock',
    nodes: [
      {
        id: 'n_ls_tr',
        type: 'low_stock',
        category: 'trigger',
        label: 'Consumable Low Stock Alert',
        position: { x: 80, y: 180 },
        config: { branchId: 'all' }
      },
      {
        id: 'n_ls_assign',
        type: 'assign_agent',
        category: 'crm',
        label: 'Route Inventory Desk',
        position: { x: 380, y: 180 },
        config: { chatQueue: 'inventory_desk' }
      },
      {
        id: 'n_ls_note',
        type: 'internal_note',
        category: 'crm',
        label: 'Log Reorder Alert',
        position: { x: 680, y: 180 },
        config: { note: 'Consumable dropped at or below alert threshold. Raise supplier PO or inter-branch transfer.' }
      }
    ],
    edges: [
      { id: 'e_ls1', source: 'n_ls_tr', target: 'n_ls_assign', sourceHandle: 'default' },
      { id: 'e_ls2', source: 'n_ls_assign', target: 'n_ls_note', sourceHandle: 'default' }
    ]
  },
  {
    id: 'starter_dental_claim_overdue',
    name: 'TPA Claim Overdue Escalation',
    category: 'Payments',
    verticals: ['dental', 'clinic'],
    description: 'Escalates overdue insurance claims past 30 days to the billing desk with a tracking note.',
    triggerType: 'claim_overdue',
    nodes: [
      {
        id: 'n_co_tr',
        type: 'claim_overdue',
        category: 'trigger',
        label: 'Insurance Claim Overdue',
        position: { x: 80, y: 180 },
        config: { branchId: 'all', thresholdDays: 30 }
      },
      {
        id: 'n_co_assign',
        type: 'assign_agent',
        category: 'crm',
        label: 'Route TPA Billing Desk',
        position: { x: 380, y: 180 },
        config: { chatQueue: 'billing_tpa_desk' }
      },
      {
        id: 'n_co_note',
        type: 'internal_note',
        category: 'crm',
        label: 'Log Escalation Note',
        position: { x: 680, y: 180 },
        config: { note: 'TPA insurance claim exceeded 30-day aging window. Follow up with insurer UTR desk.' }
      }
    ],
    edges: [
      { id: 'e_co1', source: 'n_co_tr', target: 'n_co_assign', sourceHandle: 'default' },
      { id: 'e_co2', source: 'n_co_assign', target: 'n_co_note', sourceHandle: 'default' }
    ]
  },
  {
    id: 'starter_welcome_first_touch',
    name: 'Welcome First-Touch & Auto-Tag',
    category: 'Acquisition',
    description: 'Greets first-time inbound WhatsApp contacts automatically and tags them as a new inquiry.',
    triggerType: 'first_message',
    nodes: [
      {
        id: 'n_wf_tr',
        type: 'trigger_message',
        category: 'trigger',
        label: 'Inbound Message',
        position: { x: 80, y: 180 },
        config: { onlyFirstMessage: true }
      },
      {
        id: 'n_wf_msg',
        type: 'send_text',
        category: 'messaging',
        label: 'Send Welcome Reply',
        position: { x: 400, y: 180 },
        config: {
          message: 'Hi {{first_name}}! Welcome to our desk — how can we help you today?'
        }
      },
      {
        id: 'n_wf_tag',
        type: 'add_tag',
        category: 'crm',
        label: 'Add New Inquiry Label',
        position: { x: 720, y: 180 },
        config: { tagName: 'new-inquiry' }
      }
    ],
    edges: [
      { id: 'e_wf1', source: 'n_wf_tr', target: 'n_wf_msg', sourceHandle: 'default' },
      { id: 'e_wf2', source: 'n_wf_msg', target: 'n_wf_tag', sourceHandle: 'default' }
    ]
  },
  {
    id: 'starter_lead_qualifier_rr',
    name: 'Lead Qualifier & Round-Robin Assign',
    category: 'CRM & Support',
    description: 'Detects pricing/booking keywords (whole-word), acknowledges the lead, waits 10 min, and assigns active staff via Round Robin.',
    triggerType: 'keyword_match',
    nodes: [
      {
        id: 'n_lq_tr',
        type: 'trigger_keyword',
        category: 'trigger',
        label: 'Keyword Intent Match',
        position: { x: 80, y: 180 },
        config: { keywords: 'price, pricing, quote, book', matchMode: 'word' }
      },
      {
        id: 'n_lq_msg',
        type: 'send_text',
        category: 'messaging',
        label: 'Send Quick Acknowledgement',
        position: { x: 380, y: 180 },
        config: {
          message: 'Thanks {{first_name}}! Sharing our confirmed options and connecting a specialist right away.'
        }
      },
      {
        id: 'n_lq_wait',
        type: 'time_delay',
        category: 'logic',
        label: 'Wait 10 Minutes',
        position: { x: 680, y: 180 },
        config: { duration: 10, unit: 'minutes' }
      },
      {
        id: 'n_lq_assign',
        type: 'assign_agent',
        category: 'crm',
        label: 'Round-Robin Specialist Assign',
        position: { x: 980, y: 180 },
        config: { assignMode: 'round_robin', chatQueue: 'sales_desk' }
      }
    ],
    edges: [
      { id: 'e_lq1', source: 'n_lq_tr', target: 'n_lq_msg', sourceHandle: 'default' },
      { id: 'e_lq2', source: 'n_lq_msg', target: 'n_lq_wait', sourceHandle: 'default' },
      { id: 'e_lq3', source: 'n_lq_wait', target: 'n_lq_assign', sourceHandle: 'default' }
    ]
  }
];
