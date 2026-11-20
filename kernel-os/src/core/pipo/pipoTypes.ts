export type PipoActionType =
  | 'CREATE_LEAD'
  | 'HOLD_SLOT'
  | 'UPDATE_STATUS'
  | 'ADD_NOTE'
  | 'STAGE_WHATSAPP'
  | 'DISPATCH_BROADCAST';

export interface PipoParsedEntities {
  customerName?: string;
  phone?: string;
  scheduledAt?: string;
  verticalFields?: Record<string, any>;
  status?: string;
  messageText?: string;
  notes?: string;
  templateName?: string;
  targetSegment?: string;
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
  affectedModel: 'Customer' | 'Appointment' | 'Message' | 'Tenant' | 'SalonClient' | 'SalonAppointment';
  affectedId?: string;
  undoToken?: string;
  stagedPayload?: any;
  requiresConfirmation?: boolean;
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
