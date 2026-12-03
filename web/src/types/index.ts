export type TabType = 'chats' | 'contacts' | 'templates' | 'simulator' | 'calendar' | 'broadcast' | 'connectors' | 'automation' | 'suggestions' | 'dental' | 'salon' | 'real_estate' | 'developer_os' | 'broker_os';

export interface Channel {
  channelId: string;
  label: string;
  displayPhoneNumber: string;
  qualityRating?: 'GREEN' | 'YELLOW' | 'RED';
  messagingLimitTier?: string;
  isDefault?: boolean;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  vertical: 'dental' | 'salon' | 'real_estate' | 'general';
  planTier: string;
  walletBalance: number;
  channelsCount: number;
  channels: Channel[];
}

export interface IntentData {
  intent: string;
  label: string;
  confidence: number;
  priority: 'urgent' | 'high' | 'medium' | 'low';
}

export interface Customer {
  _id: string;
  tenantId: string;
  name: string;
  whatsappName?: string;
  phone: string;
  email?: string;
  tags: string[];
  chatStatus: 'open' | 'awaiting_reply' | 'resolved' | 'expired';
  leadStage: string;
  chatQueue?: string;
  slaBreached?: boolean;
  optOut?: boolean;
  lastMessageReceivedAt?: string;
  lastInteraction?: string;
  customFields?: Record<string, string>;
  assignedTo?: string | { _id: string; name?: string; email?: string };
  unreadCount?: number;
  lastMessagePreview?: {
    content: string;
    direction: 'inbound' | 'outbound';
    createdAt: string;
  } | null;
}

export interface Message {
  _id: string;
  tenantId: string;
  customerId: string;
  phoneNumberId?: string;
  channelLabel?: string;
  senderName?: string;
  senderType: 'customer' | 'agent' | 'bot' | 'system';
  direction: 'inbound' | 'outbound';
  isInternalNote: boolean;
  messageType: 'text' | 'image' | 'document' | 'audio' | 'video' | 'template' | 'interactive' | 'button';
  status: 'received' | 'sent' | 'delivered' | 'read' | 'failed';
  content: string;
  transcription?: string;
  mediaUrl?: string;
  mimeType?: string;
  fileName?: string;
  errorCode?: number;
  errorDetails?: string;
  interactiveData?: Record<string, any>;
  whatsappMessageId?: string;
  contextMessageId?: string;
  replyTo?: {
    messageId: string;
    content: string;
    senderName?: string;
    direction?: 'inbound' | 'outbound';
  };
  customerReaction?: string;
  agentReaction?: string;
  isDeleted?: boolean;
  intentData?: IntentData;
  createdAt: string;
}

export interface TemplateComponent {
  type: 'HEADER' | 'BODY' | 'FOOTER' | 'BUTTONS';
  format?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'LOCATION';
  text?: string;
  buttons?: {
    type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE';
    text: string;
    url?: string;
    phone_number?: string;
    example?: string[];
  }[];
}

export interface MetaTemplate {
  _id: string;
  name: string;
  displayName?: string;
  language: string;
  category: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  status: 'APPROVED' | 'PENDING' | 'REJECTED' | 'PAUSED' | 'DISABLED';
  bodyVariableCount: number;
  headerType?: string;
  hasButtons: boolean;
  components: TemplateComponent[];
  plainTextBody?: string;
  plainTextMenuPreview?: string;
  interactiveOptions?: Array<{
    index: number;
    type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE';
    label: string;
    actionId: string;
    url?: string;
    phoneNumber?: string;
  }>;
  libraryTemplateName?: string;
  libraryPack?: string;
  workflowKey?: string;
  isFixedSystemTemplate?: boolean;
  requestedCategory?: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  previousCategory?: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  detectedIntentCategory?: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  categoryAutoAdjusted?: boolean;
  categoryWarning?: string;
  metaSubmissionStatus?: 'not_submitted' | 'scheduled' | 'submitted' | 'approved' | 'rejected' | 'reclassified';
  metaSubmissionError?: string;
  qualityScore?: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
  rejectionReason?: string;
  syncedAt?: string;
}

export interface Snippet {
  _id: string;
  code: string;
  title: string;
  category?: string;
  content: string;
}

export interface AvailableSlot {
  slotStart: string;
  slotEnd: string;
  formattedTime: string;
  isAvailable: boolean;
  resourceId: string;
}
