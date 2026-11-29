export type PipoActionType =
  | 'CREATE_LEAD'
  | 'HOLD_SLOT'
  | 'UPDATE_STATUS'
  | 'ADD_NOTE'
  | 'STAGE_WHATSAPP'
  | 'DISPATCH_BROADCAST'
  | 'QUERY_WORKSPACE'
  | 'BUSINESS_ADVICE'
  | 'MOVE_STAGE'
  | 'ASSIGN_ADVISOR'
  | 'SCHEDULE_SITE_VISIT'
  | 'LOG_CALL_NOTE'
  | 'REJECT_OFF_TOPIC';

export interface PipoParsedEntities {
  customerName?: string;
  phone?: string;
  scheduledAt?: string;
  verticalFields?: Record<string, any>;
  status?: string;
  stage?: string;
  messageText?: string;
  notes?: string;
  templateName?: string;
  targetSegment?: string;
  projectName?: string;
  advisorName?: string;
  queryTopic?: string;
}

export interface PipoParsedCommand {
  action: PipoActionType;
  confidence: number;
  summaryText: string;
  rawTranscript: string;
  entities: PipoParsedEntities;
  requiresConfirmation: boolean;
}

export interface PipoExecutionResult {
  success: boolean;
  action: PipoActionType;
  summary: string;
  affectedModel:
    | 'Customer'
    | 'Appointment'
    | 'Message'
    | 'Tenant'
    | 'SalonClient'
    | 'SalonAppointment'
    | 'RealEstateLead'
    | 'RealEstateSiteVisit'
    | 'WorkspaceQuery';
  affectedId?: string;
  undoToken?: string;
  stagedPayload?: any;
  requiresConfirmation?: boolean;
  advisorCards?: Array<{ title: string; metric?: string; detail: string }>;
  suggestedActions?: Array<{ label: string; prompt: string; actionType?: string }>;
  errorCode?: string;
  availableTemplates?: string[];
  creditsCharged?: number;
  walletBalanceAfter?: number;
  monthlyRemaining?: number;
  topUpBalance?: number;
}

export interface IPipoAuditLog {
  tenantId: string;
  userId?: string;
  audioDurationSeconds?: number;
  rawTranscript: string;
  parsedAction: PipoActionType;
  entities: Record<string, any>;
  latencyMs: number;
  success: boolean;
  undone: boolean;
  createdAt: Date;
}
