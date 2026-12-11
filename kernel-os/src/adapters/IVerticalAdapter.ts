/**
 * Universal Contract Interface for Pluggable Industry Domain Engines
 * Any new industry (Dental, Salon, Real Estate, Retail, Gym, Auto) must implement this interface.
 */

export interface ICustomFieldDefinition {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'date' | 'boolean';
  options?: string[]; // For 'select' type
  placeholder?: string;
  required?: boolean;
}

export interface IPipelineStageDefinition {
  id: string;
  label: string;
  color: string; // Tailwind color tag (e.g. 'bg-blue-500/20 text-blue-400')
  autoTriggerTemplate?: string; // Optional WhatsApp template to trigger on entering stage
  order: number;
}

export interface IIntentParseResult {
  intent: string;
  confidence: number;
  extractedEntities: Record<string, any>;
  suggestedReply?: string;
  targetStage?: string; // Optional stage transition requested by the adapter
}

export interface IVerticalAdapter {
  readonly verticalId:
    | 'dental'
    | 'salon'
    | 'clinic'
    | 'real_estate'
    | 'developer_os'
    | 'broker_os'
    | 'wedding'
    | 'retail'
    | 'general';
  readonly displayName: string;

  /**
   * 1. Returns custom fields rendered in the 360° CRM Drawer for this vertical
   */
  getCustomFieldDefinitions(): ICustomFieldDefinition[];

  /**
   * 2. Returns Kanban pipeline stages for this vertical
   */
  getPipelineStages(): IPipelineStageDefinition[];

  /**
   * 3. Domain Hook: Triggered when an appointment/deal/service is marked as completed
   */
  onServiceCompleted(tenantId: string, customerId: string, serviceData: any): Promise<void>;

  /**
   * 4. Natural Language Parser: Extracts vertical-specific intent and entities from incoming message text
   */
  parseInboundIntent(text: string, context?: any): Promise<IIntentParseResult>;

  /**
   * 5. Interactive Hook: Triggered when customer clicks a WhatsApp quick reply button, list menu item, or completes a Flow
   */
  onInteractiveReply?(params: {
    tenantId: string;
    customerId: string;
    actionId: string;
    title: string;
    payload?: any;
    session?: any;
  }): Promise<void | IIntentParseResult>;

  /**
   * 6. Conversational Flow Step Hook: Advances a multi-step session state machine
   */
  onSessionStep?(params: {
    session: any;
    input: { text?: string; actionId?: string; payload?: any };
    customer: any;
    tenant: any;
  }): Promise<{ nextStep?: string; complete?: boolean; reply?: any }>;

  /**
   * 7. Stage Lifecycle Hook: Triggered when a customer transitions between pipeline stages
   */
  onStageChanged?(params: {
    tenantId: string;
    customerId: string;
    fromStage: string;
    toStage: string;
  }): Promise<void>;

  /**
   * 8. Media Intake Hook: Triggered when customer sends an image, document (e.g. X-ray, floor plan), or video
   */
  onMediaReceived?(params: {
    tenantId: string;
    customerId: string;
    mediaType: string;
    mediaUrl: string;
    mimeType?: string;
    caption?: string;
  }): Promise<void>;
}

