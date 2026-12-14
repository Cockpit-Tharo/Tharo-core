import { ZodTypeAny } from 'zod';
import { IStagedActionStep, IStagedStepPreviewField, IExecutedStepRecord } from '../PipoStagedAction';

export type PipoV2Vertical = 'broker_os' | 'salon';

export type PipoBrokerDomain =
  | 'COCKPIT_TRIAGE'
  | 'CLIENTS_CRM'
  | 'REQUIREMENTS_MATCH'
  | 'CP_TAGS_PARTNERS'
  | 'PROPERTIES_STOCK'
  | 'VISITS_TASKS'
  | 'DEALS_LEGAL'
  | 'FINANCE_POST_HANDOVER'
  | 'GROWTH_WHATSAPP'
  | 'NAVIGATION';

export type PipoSalonDomain =
  | 'SALON_COCKPIT'
  | 'SALON_SCHEDULE'
  | 'SALON_WAITLIST'
  | 'SALON_CLIENTS'
  | 'SALON_SERVICES'
  | 'SALON_POS_INVOICES'
  | 'SALON_EXPENSES'
  | 'SALON_STAFF_PAYROLL'
  | 'SALON_INVENTORY'
  | 'SALON_LOYALTY_FORMS'
  | 'SALON_WHATSAPP_GROWTH'
  | 'SALON_NAVIGATION';

export type PipoDomain = PipoBrokerDomain | PipoSalonDomain;

export type BrokerRole = 'advisor' | 'manager' | 'finance' | 'principal';
export type PipoRole = BrokerRole;
export type RiskTier = 'T0' | 'T1' | 'T2' | 'T3';

export interface BrokerToolContext {
  tenantId: string;
  userId: string;
  userName?: string;
  userRole: BrokerRole;
  rawJwtRole?: string;
  branchId: string;
  vertical?: PipoV2Vertical;
  sessionId?: string;
  activeSubTab?: string;
  selectedEntityType?: string;
  selectedEntityId?: string;
  /** Outputs from earlier steps in the same multi-step DAG execution */
  stepOutputs?: Record<string, Record<string, any>>;
}

export type PipoToolContext = BrokerToolContext;

export interface PipoClarificationOption {
  label: string;
  value: string;
  tone?: 'primary' | 'danger' | 'neutral';
  patchStepId?: string;
  patchField?: string;
}

export interface PipoClarificationPayload {
  question: string;
  kind: 'yes_no' | 'choice' | 'missing_fields';
  missingFields?: string[];
  options: PipoClarificationOption[];
}

export interface ToolPrepareResult {
  /** Validated & entity-resolved arguments ready for deterministic execution */
  resolvedArgs: Record<string, any>;
  /** Human-readable fields rendered in the Preview Card */
  previewFields: IStagedStepPreviewField[];
  /** Non-blocking amber warnings (conflict, expiry, duplicate, etc.) */
  preFlightWarnings: string[];
  /** Custom title/subtitle for this step in the preview card */
  title?: string;
  subtitle?: string;
  /** Deep-link sub-tab in Channel Partner OS */
  deepLinkTab?: string;
  /** If an entity matched multiple records, pause and return clickable disambiguation chips */
  disambiguation?: {
    fieldKey: string;
    entityType: string;
    prompt: string;
    candidates: Array<{ id: string; label: string; subtitle?: string }>;
  };
  /** If mandatory info is missing (never hallucinate!), ask the user cleanly */
  missingInfoPrompt?: string;
  missingFields?: string[];
  /** Suggested quick-reply chips for missing info */
  quickReplies?: string[];
  /** Optional rich interactive Yes/No or choice clarification tiles */
  clarification?: PipoClarificationPayload;
}

export interface ToolUndoSubOp {
  operation: 'DELETE' | 'RESTORE';
  modelName: string;
  documentId: string;
  beforeSnapshot?: Record<string, any> | null;
}

export interface ToolUndoDescriptor {
  operation: 'DELETE' | 'RESTORE' | 'NONE';
  modelName?: string;
  documentId?: string;
  beforeSnapshot?: Record<string, any> | null;
  extraOps?: ToolUndoSubOp[];
}

export interface ToolExecuteResult {
  success: boolean;
  summary: string;
  /** Grounded factual payload for read tools / preview rendering */
  data?: any;
  /** Key-value outputs exposed to downstream DAG steps via {{step_N.key}} */
  outputs?: Record<string, any>;
  affectedModel?: string;
  affectedId?: string;
  deepLinkTab?: string;
  /** Structured factual cards rendered in PipoAIDrawer (for T0 read tools) */
  cards?: Array<{
    title: string;
    subtitle?: string;
    badge?: string;
    metrics?: Array<{ label: string; value: string }>;
    deepLinkTab?: string;
    entityId?: string;
  }>;
  /** Follow-up prompt chips */
  suggestedPrompts?: string[];
  /** Server-side persistent undo instructions (never for external sends) */
  undo?: ToolUndoDescriptor;
  error?: string;
}

export interface BrokerToolDefinition {
  name: string;
  vertical?: PipoV2Vertical;
  domain: PipoDomain;
  title: string;
  description: string;
  riskTier: RiskTier;
  minRole: BrokerRole;
  undoSupported: boolean;
  deepLinkTab?: string;
  /** Concise parameter & example guide injected into Domain Handbook for Gemini 3.1 Flash-Lite */
  handbookHint: string;
  /** Zod schema validating sanitized input arguments */
  inputSchema: ZodTypeAny;
  /** Optional entity resolution & pre-flight check run BEFORE staging a write preview */
  prepare?: (args: any, ctx: BrokerToolContext) => Promise<ToolPrepareResult>;
  /** Deterministic executor — runs immediately for T0, or on Confirm for T1/T2/T3 */
  execute: (args: any, ctx: BrokerToolContext) => Promise<ToolExecuteResult>;
}

export interface PlannedRawStep {
  stepId: string;
  toolName: string;
  args: Record<string, any>;
  dependsOnStepIds?: string[];
  rationale?: string;
}

export interface PipoV2ResponsePayload {
  success: boolean;
  v2: true;
  responseType:
    | 'READ_RESULT'
    | 'STAGED_PREVIEW'
    | 'NEED_DISAMBIGUATION'
    | 'NEED_INFO'
    | 'PERMISSION_DENIED'
    | 'OFF_TOPIC'
    | 'NAVIGATION'
    | 'EXECUTED_RECEIPT'
    | 'ERROR';
  transcript: string;
  sessionId: string;
  action: string;
  summary: string;
  message: string;
  domains?: PipoDomain[];
  confidence: number;
  requiresConfirmation: boolean;
  /** Populated when responseType === 'STAGED_PREVIEW' */
  stagedAction?: {
    stagedActionId: string;
    planTitle: string;
    planSummary: string;
    riskTier: 'T1' | 'T2' | 'T3';
    timerMode: 'AUTO_COUNTDOWN' | 'MANUAL_ONLY';
    countdownSeconds: number;
    expiresAt: string;
    steps: IStagedActionStep[];
  };
  /** Populated when responseType === 'NEED_DISAMBIGUATION' */
  disambiguation?: {
    stepId: string;
    fieldKey: string;
    entityType: string;
    prompt: string;
    candidates: Array<{ id: string; label: string; subtitle?: string }>;
  };
  /** Populated when responseType === 'NEED_INFO' so the UI can show clickable Yes/No or choice tiles */
  clarification?: PipoClarificationPayload;
  /** Populated when responseType === 'READ_RESULT' */
  cards?: ToolExecuteResult['cards'];
  data?: any;
  /** Populated when responseType === 'NAVIGATION' */
  navigateTo?: {
    subTab: string;
    entityId?: string;
    label: string;
  };
  /** Populated after execution */
  executionResults?: IExecutedStepRecord[];
  suggestedActions?: string[];
  creditsCharged: number;
  walletBalanceAfter?: number;
  monthlyRemaining?: number;
  topUpBalance?: number;
  latencyMs: number;
}
