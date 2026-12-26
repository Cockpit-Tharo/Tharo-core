export type TabType = 'chats' | 'contacts' | 'templates' | 'simulator' | 'calendar' | 'broadcast' | 'connectors' | 'automation' | 'suggestions' | 'profile' | 'dental' | 'salon' | 'real_estate' | 'developer_os' | 'broker_os' | 'wedding_os';

export interface Channel {
  channelId: string;
  wabaId?: string;
  phoneNumberId?: string;
  label: string;
  branchId?: string;
  displayPhoneNumber: string;
  qualityRating?: 'GREEN' | 'YELLOW' | 'RED';
  messagingLimitTier?: string;
  portfolioMessagingLimit?: string;
  portfolioMessagingLimitUpdatedAt?: string | null;
  verifiedName?: string | null;
  nameStatus?: string | null;
  pendingDisplayName?: string | null;
  newNameStatus?: string | null;
  displayNameApprovedAt?: string | null;
  marketingMessagesApiEnabled?: boolean;
  coexSyncMode?: 'all' | 'existing_customers_only';
  coexExcludedPhones?: string[];
  offboardedAt?: string | null;
  isDefault?: boolean;
  connectionMode?: 'cloud_api' | 'coex' | 'cloud_api_only' | 'coexistence';
  assignedAgentId?: string | null;
  throughputMps?: number;
  coexStatus?: 'active' | 'pending_qr' | 'disconnected';
  webhookSubscribed?: boolean;
  historySyncRequestedAt?: string | null;
  historySyncStatus?: 'not_requested' | 'pending' | 'in_progress' | 'completed' | 'declined' | 'failed';
  healthStatus?: 'active' | 'needs_reauth' | 'disconnected';
  lastAppActivityAt?: string | null;
  connectedAt?: string | null;
  status?: 'CONNECTED' | 'RESTRICTED' | 'RATE_LIMITED' | 'PAYMENT_ISSUE' | 'DISCONNECTED' | 'OFFBOARDED_RECONNECTING' | 'offboarded_reconnecting' | string;
  circuitBreakerReason?: string;
}

export interface TenantSettings {
  multiNumberEnabled?: boolean;
  allowMemberSelfConnectWhatsapp?: boolean;
  leadAssignmentEnabled?: boolean;
  chatVisibilityMode?: 'all_team' | 'assigned_and_collaborating' | 'assigned_and_unassigned' | 'channel_only';
  autoAssignPolicy?: 'round_robin' | 'manual' | 'skill_based';
  roundRobinOnlineOnly?: boolean;
  slaThresholdMinutes?: number;
  slaAutoReassignEnabled?: boolean;
  slaReassignMinutes?: number;
  missedCallWhatsappFallbackEnabled?: boolean;
  missedCallFallbackDelaySec?: number;
  quickReplyPresets?: Array<{ id: string; title: string; tone?: string; text: string }>;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  vertical: 'dental' | 'salon' | 'real_estate' | 'general';
  planTier: string;
  billingStatus?: 'active' | 'past_due' | 'cancelled' | string;
  subscriptionStatus?: 'trialing' | 'active' | 'past_due' | 'cancelled' | 'paused' | string;
  walletBalance: number;
  channelsCount: number;
  channels: Channel[];
  settings?: TenantSettings;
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
  phone?: string;
  bsuid?: string;
  whatsappUsername?: string;
  email?: string;
  tags: string[];
  chatStatus: 'open' | 'awaiting_reply' | 'resolved' | 'expired';
  leadStage: string;
  chatQueue?: string;
  slaBreached?: boolean;
  needsReply?: boolean;
  snoozedUntil?: string;
  snoozeReason?: string;
  ctwaFreeEntryPointExpiresAt?: string;
  sourceChannel?: 'whatsapp' | 'instagram' | 'web' | 'web_widget' | '99acres' | 'magicbricks' | 'housing' | 'google_ads' | 'meta_ads' | 'manual';
  instagramScopedId?: string;
  cxRisk?: {
    flagged: boolean;
    reason?: string;
    severity?: 'medium' | 'high' | 'critical';
    flaggedAt?: string;
  };
  optOut?: boolean;
  botMode?: 'pipo' | 'human';
  botMutedUntil?: string;
  aiAutoReplyDisabled?: boolean;
  lastMessageReceivedAt?: string;
  lastInteraction?: string;
  lastChannelPhoneNumberId?: string;
  channelLabel?: string;
  customFields?: Record<string, string>;
  assignedTo?:
    | string
    | {
        _id: string;
        id?: string;
        name?: string;
        email?: string;
        isOnline?: boolean;
        presenceStatus?: string;
        avatarBadge?: string;
        assignedChannelId?: string;
      }
    | null;
  collaborators?: Array<
    | string
    | {
        _id: string;
        id?: string;
        name: string;
        email?: string;
        isOnline?: boolean;
        presenceStatus?: string;
        avatarBadge?: string;
      }
  >;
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
  customerId?: string;
  groupId?: string;
  senderPhone?: string;
  phoneNumberId?: string;
  channelLabel?: string;
  senderId?: string;
  senderName?: string;
  senderType: 'customer' | 'agent' | 'ai' | 'bot' | 'system' | 'coex_mobile_app';
  direction: 'inbound' | 'outbound';
  isInternalNote: boolean;
  messageType: 'text' | 'image' | 'document' | 'audio' | 'video' | 'location' | 'template' | 'interactive' | 'button' | 'reaction' | 'contacts' | 'sticker';
  status: 'received' | 'pending' | 'sent' | 'delivered' | 'read' | 'failed';
  content: string;
  location?: {
    latitude: number;
    longitude: number;
    name?: string;
    address?: string;
  };
  transcription?: string;
  mediaUrl?: string;
  r2Key?: string;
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

export interface WhatsAppGroupParticipant {
  customerId?: string;
  phone: string;
  name: string;
  status: 'invited' | 'joined' | 'left';
  invitedAt?: string;
  joinedAt?: string;
}

export interface WhatsAppGroup {
  _id: string;
  tenantId: string;
  channelId?: string;
  phoneNumberId: string;
  channelLabel?: string;
  metaGroupId: string;
  subject: string;
  description?: string;
  inviteLink?: string;
  segmentTag?: string;
  status: 'active' | 'archived' | 'closed';
  maxParticipants: number;
  participants: WhatsAppGroupParticipant[];
  lastMessagePreview?: {
    content: string;
    senderName?: string;
    senderPhone?: string;
    direction: 'inbound' | 'outbound';
    createdAt: string;
  };
  lastInteraction?: string;
  lastMessageReceivedAt?: string;
  unreadCount?: number;
  createdAt: string;
}

export interface TemplateComponent {
  type: 'HEADER' | 'BODY' | 'FOOTER' | 'BUTTONS' | 'CAROUSEL' | 'LIMITED_TIME_OFFER';
  format?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'LOCATION';
  text?: string;
  add_security_recommendation?: boolean;
  code_expiration_minutes?: number;
  limited_time_offer?: {
    text: string;
    has_expiration?: boolean;
  };
  cards?: Array<{ components: Array<Record<string, unknown>> }>;
  buttons?: {
    type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE' | 'FLOW' | 'CATALOG' | 'MPM';
    text?: string;
    url?: string;
    phone_number?: string;
    example?: string[];
    flow_id?: string;
    flow_action?: string;
  }[];
}

export interface TemplateVariableSlot {
  index: number;
  role: string;
  label: string;
  automateToken: string;
  sampleValue?: string;
}

export interface MetaTemplate {
  _id: string;
  wabaId?: string;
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
  variableSlots?: TemplateVariableSlot[];
  defaultTriggerEvent?: string;
  requestedCategory?: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  previousCategory?: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  detectedIntentCategory?: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  categoryAutoAdjusted?: boolean;
  categoryWarning?: string;
  metaSubmissionStatus?: 'not_submitted' | 'scheduled' | 'submitted' | 'approved' | 'rejected' | 'reclassified';
  metaSubmissionError?: string;
  qualityScore?: 'GREEN' | 'YELLOW' | 'RED' | 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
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
