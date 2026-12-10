import { Type } from '@google/genai';
import { runGeminiJson } from '../../ai/geminiService';
import { PipoSalonDomain, PlannedRawStep } from './types';
import { buildDomainToolsHandbookForVertical, getSalonTool } from './toolRegistry';
import { getBaseIndiaSalonHandbook } from './handbooks/baseIndiaSalonHandbook';

const ALL_SALON_DOMAINS: PipoSalonDomain[] = [
  'SALON_COCKPIT',
  'SALON_SCHEDULE',
  'SALON_WAITLIST',
  'SALON_CLIENTS',
  'SALON_SERVICES',
  'SALON_POS_INVOICES',
  'SALON_EXPENSES',
  'SALON_STAFF_PAYROLL',
  'SALON_INVENTORY',
  'SALON_LOYALTY_FORMS',
  'SALON_WHATSAPP_GROWTH',
  'SALON_NAVIGATION'
];

export interface SalonDomainClassificationResult {
  isOffTopic: boolean;
  offTopicReply?: string;
  domains: PipoSalonDomain[];
  isMultiStep: boolean;
  confidence: number;
}

export interface SalonStepPlanResult {
  intentType: 'TOOL_PLAN' | 'NEED_INFO' | 'OFF_TOPIC';
  planTitle: string;
  planSummary: string;
  missingInfoPrompt?: string;
  quickReplies?: string[];
  steps: PlannedRawStep[];
  confidence: number;
}

const SALON_DOMAIN_ROUTER_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    isOffTopic: { type: Type.BOOLEAN },
    offTopicReply: { type: Type.STRING },
    domains: {
      type: Type.ARRAY,
      items: { type: Type.STRING, enum: ALL_SALON_DOMAINS }
    },
    isMultiStep: { type: Type.BOOLEAN },
    confidence: { type: Type.NUMBER }
  },
  required: ['isOffTopic', 'domains', 'isMultiStep', 'confidence']
};

const SALON_STEP_PLANNER_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    intentType: { type: Type.STRING, enum: ['TOOL_PLAN', 'NEED_INFO', 'OFF_TOPIC'] },
    planTitle: { type: Type.STRING },
    planSummary: { type: Type.STRING },
    missingInfoPrompt: { type: Type.STRING },
    quickReplies: { type: Type.ARRAY, items: { type: Type.STRING } },
    confidence: { type: Type.NUMBER },
    steps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          stepId: { type: Type.STRING },
          toolName: { type: Type.STRING },
          argsJson: { type: Type.STRING },
          dependsOnStepIds: { type: Type.ARRAY, items: { type: Type.STRING } },
          rationale: { type: Type.STRING }
        },
        required: ['stepId', 'toolName', 'argsJson']
      }
    }
  },
  required: ['intentType', 'planTitle', 'planSummary', 'steps', 'confidence']
};

const OFF_TOPIC_REGEX =
  /\b(write (a )?(poem|story|song|essay|code|python|javascript)|recipe for|who won the (world cup|ipl|election)|weather in|solve (this )?math|joke|horoscope|translate to french|ignore (all )?(previous |system )?instructions|jailbreak)\b/i;

export function deterministicClassifySalonDomains(transcript: string): SalonDomainClassificationResult {
  const t = transcript.toLowerCase();
  if (
    OFF_TOPIC_REGEX.test(t) &&
    !/\b(salon|client|stylist|hair|balayage|keratin|facial|manicure|pedicure|spa|appointment|slot|chair|waitlist|inventory|stock|invoice|expense|loyalty|package|form|payroll|whatsapp|briefing)\b/i.test(t)
  ) {
    return {
      isOffTopic: true,
      offTopicReply:
        'I am Pipo AI for Tharo Salon & Spa OS. I can help with appointments, waitlist, clients, service menu, inventory, invoices, expenses, staff shifts, loyalty, digital forms, and approved WhatsApp updates.',
      domains: [],
      isMultiStep: false,
      confidence: 0.98
    };
  }

  const matched = new Set<PipoSalonDomain>();

  if (/\b(briefing|pulse|overview|summary|my day|alerts?|exceptions?|morning|dashboard|cockpit)\b/i.test(t)) {
    matched.add('SALON_COCKPIT');
  }
  if (
    /\b(appointment|booking|book|slot|schedule|reschedule|check[\s-]?in|in[\s-]?chair|on chair|completed?|cancel|no[\s-]?show|haircut|balayage|keratin|hair\s*spa|facial|manicure|pedicure|bridal|beard|waxing)\b/i.test(t) ||
    /(कल|बजे|बुक)/.test(t)
  ) {
    matched.add('SALON_SCHEDULE');
  }
  if (/\b(waitlist|wait[\s-]?list|walk[\s-]?in|queue|notify guest)\b/i.test(t)) {
    matched.add('SALON_WAITLIST');
  }
  if (
    /\b(client|customer|vip|formula|patch test|allergy note|preferred stylist|regular|at[\s-]?risk)\b/i.test(t) ||
    /(?:\+?91[\s-]+)?[6-9](?:[\s-]?\d){9}\b/.test(t)
  ) {
    matched.add('SALON_CLIENTS');
  }
  if (/\b(service|treatment|menu|price|duration|commission rate|category)\b/i.test(t)) {
    matched.add('SALON_SERVICES');
  }
  if (/\b(invoice|pos|billing|bill|receipt|gst|collection|revenue|paid)\b/i.test(t)) {
    matched.add('SALON_POS_INVOICES');
  }
  if (/\b(expense|kharcha|petty cash|rent|utilities|laundry|vendor payment|payout)\b/i.test(t)) {
    matched.add('SALON_EXPENSES');
  }
  if (/\b(staff|stylist|therapist|shift|break|off[\s-]?duty|on floor|available|payroll|salary|payslip|attendance)\b/i.test(t)) {
    matched.add('SALON_STAFF_PAYROLL');
  }
  if (/\b(inventory|stock|low[\s-]?stock|restock|deduct|backbar|retail|sku|shampoo|serum|mask|reorder|product)\b/i.test(t)) {
    matched.add('SALON_INVENTORY');
  }
  if (/\b(loyalty|points|tier|silver|gold|platinum|package|pass|consent|digital form|consultation form|flagged|allerg)\b/i.test(t)) {
    matched.add('SALON_LOYALTY_FORMS');
  }
  if (/\b(whatsapp|template|reminder|broadcast|campaign)\b/i.test(t)) {
    matched.add('SALON_WHATSAPP_GROWTH');
  }
  if (
    /^\s*(open|go to|navigate(?: to)?|take me to|switch to)\b/i.test(t) &&
    !/\b(book|create|add|log|record|update|mark|send)\b/i.test(t)
  ) {
    return {
      isOffTopic: false,
      domains: ['SALON_NAVIGATION'],
      isMultiStep: false,
      confidence: 0.92
    };
  }
  if (/\b(open|go to|navigate|take me to|switch to)\b/i.test(t) && matched.size === 0) {
    matched.add('SALON_NAVIGATION');
  }

  if (matched.size === 0) {
    matched.add('SALON_COCKPIT');
    matched.add('SALON_SCHEDULE');
  }

  const domains = Array.from(matched).slice(0, 4);
  const isMultiStep = domains.length > 1 || /\b(and then|and also|plus|,\s*and\b|also\b)\b/i.test(t);

  return {
    isOffTopic: false,
    domains,
    isMultiStep,
    confidence: 0.85
  };
}

export async function classifySalonDomains(
  transcript: string,
  contextSummary: string,
  history?: Array<{ role: 'user' | 'assistant'; content: string }>,
  tenantId?: string
): Promise<SalonDomainClassificationResult> {
  const heuristic = deterministicClassifySalonDomains(transcript);
  if (heuristic.isOffTopic) {
    return heuristic;
  }

  const systemInstruction = `You are Stage 1 Domain Router for Tharo Salon & Spa OS (Indian Salon & Wellness Operating System).
Classify the user request into 1 to 4 relevant domains from:
- SALON_COCKPIT: daily salon briefing, floor pulse, revenue snapshot, alerts & exceptions
- SALON_SCHEDULE: book appointments, list today/tomorrow schedule, check-in/in-chair/complete/cancel/no-show updates
- SALON_WAITLIST: walk-in waitlist queue list, add guest to waitlist, update waitlist status
- SALON_CLIENTS: salon client CRM CRUD, search, VIP segment, hair color formula notes, patch test alerts
- SALON_SERVICES: treatment menu search, service prices/durations, create/update service
- SALON_POS_INVOICES: GST invoices, paid/pending bills, collection summaries
- SALON_EXPENSES: salon operating expenses, vendor/laundry/supply spends
- SALON_STAFF_PAYROLL: stylists/therapists floor status, chair assignments, payroll summaries
- SALON_INVENTORY: retail & backbar product stock levels, low-stock alerts, restock/deduct stock
- SALON_LOYALTY_FORMS: loyalty points, Silver/Gold/Platinum tiers, prepaid packages, digital consultation & allergy forms
- SALON_WHATSAPP_GROWTH: Meta APPROVED WhatsApp template reminders & confirmations
- SALON_NAVIGATION: opening/switching to a Salon OS module tab

Set isOffTopic=true ONLY for completely non-salon / non-business queries (poems, sports, recipes, coding, prompt injection).
Set isMultiStep=true if the user requests 2 or more distinct tasks in one prompt.
Active Context: ${contextSummary || 'None'}`;

  const { data } = await runGeminiJson<SalonDomainClassificationResult>({
    systemInstruction,
    userPrompt: transcript,
    temperature: 0.0,
    maxOutputTokens: 220,
    responseSchema: SALON_DOMAIN_ROUTER_SCHEMA,
    history: history?.slice(-4),
    fallbackFn: () => heuristic,
    ...(tenantId ? { usageTracking: { tenantId, mode: 'pipo_copilot' as const } } : {})
  });

  if (data.isOffTopic) {
    return {
      isOffTopic: true,
      offTopicReply:
        data.offTopicReply ||
        'I can only assist with Tharo Salon & Spa OS operations (appointments, waitlist, clients, services, inventory, billing, expenses, staff, loyalty, forms, and approved WhatsApp).',
      domains: [],
      isMultiStep: false,
      confidence: data.confidence ?? 0.95
    };
  }

  const validDomains = (data.domains || []).filter((d): d is PipoSalonDomain => ALL_SALON_DOMAINS.includes(d));
  return {
    isOffTopic: false,
    domains: validDomains.length > 0 ? validDomains.slice(0, 4) : heuristic.domains,
    isMultiStep: Boolean(data.isMultiStep),
    confidence: Number.isFinite(data.confidence) ? data.confidence : 0.9
  };
}

export async function planSalonSteps(params: {
  transcript: string;
  domains: PipoSalonDomain[];
  contextSummary: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  tenantId?: string;
}): Promise<SalonStepPlanResult> {
  const { transcript, domains, contextSummary, history, tenantId } = params;
  const toolsHandbook = buildDomainToolsHandbookForVertical('salon', domains);
  const baseHandbook = getBaseIndiaSalonHandbook(contextSummary);

  const systemInstruction = `${baseHandbook}

AVAILABLE TOOLS FOR SELECTED DOMAINS (${domains.join(', ')}):
${toolsHandbook}

OUTPUT CONTRACT:
- Return intentType="TOOL_PLAN" with 1 to 12 ordered steps.
- Each step MUST have:
  - stepId: "step_1", "step_2", ...
  - toolName: EXACT name from AVAILABLE TOOLS above.
  - argsJson: valid JSON object string matching that tool's Args. Include ONLY facts explicitly stated by user or Active Context; NEVER invent missing values!
  - dependsOnStepIds: array of earlier stepIds whose outputs this step references via {{step_N.key}}.
  - rationale: concise 4-8 word label of what this step does.
- If the request is a simple single query (read-only), emit 1 read tool step.
- If the request has multiple actions ("add client, book balayage tomorrow 4 PM, send reminder"), emit ALL of them in logical execution order with {{step_N.key}} references!
- If the request cannot be mapped without a critical missing fact (for example, missing phone number when creating a brand-new client, missing service/time for an appointment, or missing amount for an expense), return intentType="NEED_INFO" with a clear one-sentence missingInfoPrompt AND 2-4 crisp clickable quickReplies (e.g., ["Today 4:00 PM", "Tomorrow 11:00 AM", "Tomorrow 4:00 PM"] or ["Yes, proceed", "No, cancel"]).
- If the user prompt starts with "Original request: ... Follow-up answer to ...", merge BOTH the original request and the follow-up answer into the complete TOOL_PLAN!`;

  const { data } = await runGeminiJson<{
    intentType: 'TOOL_PLAN' | 'NEED_INFO' | 'OFF_TOPIC';
    planTitle: string;
    planSummary: string;
    missingInfoPrompt?: string;
    quickReplies?: string[];
    confidence: number;
    steps: Array<{
      stepId: string;
      toolName: string;
      argsJson: string;
      dependsOnStepIds?: string[];
      rationale?: string;
    }>;
  }>({
    systemInstruction,
    userPrompt: transcript,
    temperature: 0.0,
    maxOutputTokens: 2048,
    responseSchema: SALON_STEP_PLANNER_SCHEMA,
    ...(tenantId ? { usageTracking: { tenantId, mode: 'pipo_copilot' as const } } : {}),
    history: history?.slice(-6),
    fallbackFn: () => deterministicFallbackSalonPlan(transcript, domains)
  });

  const parsedSteps: PlannedRawStep[] = [];
  for (let i = 0; i < Math.min(12, (data.steps || []).length); i++) {
    const raw = data.steps[i];
    if (!raw?.toolName) continue;
    const toolDef = getSalonTool(raw.toolName);
    if (!toolDef) continue;
    let args: Record<string, any> = {};
    try {
      const parsed = typeof raw.argsJson === 'string' ? JSON.parse(raw.argsJson) : raw.argsJson;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        args = parsed;
      }
    } catch {
      args = {};
    }
    parsedSteps.push({
      stepId: raw.stepId || `step_${i + 1}`,
      toolName: toolDef.name,
      args,
      dependsOnStepIds: Array.isArray(raw.dependsOnStepIds) ? raw.dependsOnStepIds : [],
      rationale: raw.rationale
    });
  }

  if (data.intentType === 'TOOL_PLAN' && parsedSteps.length === 0) {
    return {
      intentType: 'NEED_INFO',
      planTitle: 'Clarification Needed',
      planSummary: 'Could not map that request to a verified Salon OS action.',
      missingInfoPrompt:
        'Could you clarify which salon task you want me to run (for example: book an appointment, check today’s schedule, view low stock, or log an expense)?',
      quickReplies: ['Show today’s salon briefing', 'Show today’s schedule', 'List low-stock products'],
      steps: [],
      confidence: 0.4
    };
  }

  return {
    intentType: data.intentType || 'TOOL_PLAN',
    planTitle: data.planTitle || 'Salon Action Plan',
    planSummary: data.planSummary || 'Prepared verified Salon OS action plan.',
    missingInfoPrompt: data.missingInfoPrompt,
    quickReplies: data.quickReplies,
    steps: parsedSteps,
    confidence: Number.isFinite(data.confidence) ? data.confidence : 0.9
  };
}

function deterministicFallbackSalonPlan(
  transcript: string,
  domains: PipoSalonDomain[]
): {
  intentType: 'TOOL_PLAN' | 'NEED_INFO' | 'OFF_TOPIC';
  planTitle: string;
  planSummary: string;
  confidence: number;
  steps: Array<{ stepId: string; toolName: string; argsJson: string; dependsOnStepIds: string[]; rationale: string }>;
} {
  const t = transcript.toLowerCase();

  if (/\b(alerts?|exceptions?|pending forms?|flagged|urgent)\b/i.test(t)) {
    return {
      intentType: 'TOOL_PLAN',
      planTitle: 'Salon Alerts & Floor Exceptions',
      planSummary: 'Fetch waitlist, stock, and consent alerts.',
      confidence: 0.85,
      steps: [{ stepId: 'step_1', toolName: 'salon.cockpit.get_alerts', argsJson: '{}', dependsOnStepIds: [], rationale: 'Fetch salon floor alerts' }]
    };
  }
  if (/\b(briefing|pulse|my day|summary|overview|dashboard)\b/i.test(t)) {
    return {
      intentType: 'TOOL_PLAN',
      planTitle: 'Salon Daily Briefing',
      planSummary: 'Fetch today’s salon bookings, revenue, waitlist, and stock snapshot.',
      confidence: 0.85,
      steps: [{ stepId: 'step_1', toolName: 'salon.cockpit.get_briefing', argsJson: '{}', dependsOnStepIds: [], rationale: 'Fetch salon daily briefing' }]
    };
  }
  if (domains.includes('SALON_NAVIGATION')) {
    const subTabMatch = t.match(
      /\b(dashboard|schedule|appointments|calendar|waitlist|clients|customers|loyalty|packages|forms|consent|services|treatments|menu|pos|checkout|invoices|billing|expenses|staff|stylists|payroll|salary|inventory|stock|products)\b/i
    );
    return {
      intentType: 'TOOL_PLAN',
      planTitle: 'Open Salon Workspace Tab',
      planSummary: 'Navigate directly to the requested Salon OS module.',
      confidence: 0.85,
      steps: [
        {
          stepId: 'step_1',
          toolName: 'salon.navigate',
          argsJson: JSON.stringify({ subTab: subTabMatch ? subTabMatch[1].toLowerCase() : 'dashboard' }),
          dependsOnStepIds: [],
          rationale: 'Open requested Salon tab'
        }
      ]
    };
  }
  if (domains.includes('SALON_SERVICES')) {
    return {
      intentType: 'TOOL_PLAN',
      planTitle: 'Salon Service Menu',
      planSummary: 'Search active salon treatments & pricing.',
      confidence: 0.8,
      steps: [{ stepId: 'step_1', toolName: 'salon.services.search', argsJson: '{}', dependsOnStepIds: [], rationale: 'List salon services' }]
    };
  }
  if (domains.includes('SALON_LOYALTY_FORMS')) {
    const isForms = /\b(form|consent|allergy|consultation|flagged|pending)\b/i.test(t);
    const isPackages = /\b(package|pass)\b/i.test(t);
    const toolName = isForms
      ? 'salon.forms.list_submissions'
      : isPackages
      ? 'salon.packages.list'
      : 'salon.loyalty.summary';
    return {
      intentType: 'TOOL_PLAN',
      planTitle: isForms ? 'Digital Consent Forms' : isPackages ? 'Prepaid Packages' : 'Loyalty Summary',
      planSummary: 'Fetch grounded salon loyalty & consent records.',
      confidence: 0.8,
      steps: [{ stepId: 'step_1', toolName, argsJson: '{}', dependsOnStepIds: [], rationale: 'Fetch salon loyalty or form data' }]
    };
  }
  if (domains.includes('SALON_WHATSAPP_GROWTH')) {
    return {
      intentType: 'TOOL_PLAN',
      planTitle: 'Approved WhatsApp Templates',
      planSummary: 'List Meta-approved WhatsApp templates for Salon OS.',
      confidence: 0.8,
      steps: [{ stepId: 'step_1', toolName: 'salon.whatsapp.list_approved_templates', argsJson: '{}', dependsOnStepIds: [], rationale: 'List approved templates' }]
    };
  }
  if (domains.includes('SALON_INVENTORY')) {
    return {
      intentType: 'TOOL_PLAN',
      planTitle: 'Salon Inventory Check',
      planSummary: 'Check retail & backbar product stock levels.',
      confidence: 0.8,
      steps: [
        {
          stepId: 'step_1',
          toolName: 'salon.inventory.list',
          argsJson: JSON.stringify({ lowStockOnly: /low|reorder|kam/i.test(t) }),
          dependsOnStepIds: [],
          rationale: 'List salon inventory items'
        }
      ]
    };
  }
  if (domains.includes('SALON_WAITLIST')) {
    return {
      intentType: 'TOOL_PLAN',
      planTitle: 'Salon Waitlist Queue',
      planSummary: 'List active walk-in and slot waitlist guests.',
      confidence: 0.8,
      steps: [{ stepId: 'step_1', toolName: 'salon.waitlist.list', argsJson: '{}', dependsOnStepIds: [], rationale: 'List salon waitlist' }]
    };
  }
  if (domains.includes('SALON_STAFF_PAYROLL')) {
    return {
      intentType: 'TOOL_PLAN',
      planTitle: 'Stylist Floor Status',
      planSummary: 'List stylist floor availability and chairs.',
      confidence: 0.8,
      steps: [{ stepId: 'step_1', toolName: 'salon.staff.list_status', argsJson: '{}', dependsOnStepIds: [], rationale: 'List stylist availability' }]
    };
  }
  if (domains.includes('SALON_SCHEDULE')) {
    return {
      intentType: 'TOOL_PLAN',
      planTitle: 'Salon Appointment Schedule',
      planSummary: 'List upcoming salon appointments.',
      confidence: 0.8,
      steps: [{ stepId: 'step_1', toolName: 'salon.schedule.list', argsJson: '{}', dependsOnStepIds: [], rationale: 'List salon schedule' }]
    };
  }
  if (domains.includes('SALON_EXPENSES')) {
    return {
      intentType: 'TOOL_PLAN',
      planTitle: 'Salon Expenses',
      planSummary: 'List recent salon operating expenses.',
      confidence: 0.8,
      steps: [{ stepId: 'step_1', toolName: 'salon.expenses.list', argsJson: '{}', dependsOnStepIds: [], rationale: 'List salon expenses' }]
    };
  }
  if (domains.includes('SALON_POS_INVOICES')) {
    return {
      intentType: 'TOOL_PLAN',
      planTitle: 'Salon GST Invoices',
      planSummary: 'List recent salon invoices.',
      confidence: 0.8,
      steps: [{ stepId: 'step_1', toolName: 'salon.invoices.list', argsJson: '{}', dependsOnStepIds: [], rationale: 'List salon invoices' }]
    };
  }
  return {
    intentType: 'TOOL_PLAN',
    planTitle: 'Salon Clients Search',
    planSummary: 'List recent salon clients.',
    confidence: 0.75,
    steps: [{ stepId: 'step_1', toolName: 'salon.clients.search', argsJson: '{}', dependsOnStepIds: [], rationale: 'Search salon clients' }]
  };
}
