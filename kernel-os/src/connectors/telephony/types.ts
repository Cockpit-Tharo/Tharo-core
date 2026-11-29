export type SupportedCallCountry = 'IN' | 'UK' | 'SG' | 'AE' | 'OTHER';

export interface ICountryCallRate {
  countryCode: SupportedCallCountry;
  label: string;
  inboundWhatsAppRatePerMin: number;
  outboundWhatsAppRatePerMin: number;
  outboundPstnRatePerMin: number;
}

export const CALLING_WALLET_RATES = {
  WEBRTC_CREDITS_PER_MIN: 12,
  SIM_BRIDGE_CREDITS_PER_MIN: 15,
  UPLOAD_PIPO_CREDITS_PER_MIN: 3,
  DID_MONTHLY_FEE_INR: 279,
  DID_SETUP_FEE_INR: 400,
  DID_INCLUDED_MONTHLY_CREDITS: 840, // 70 minutes included
  TWILIO_FALLBACK_INR_PER_MIN: 5.50
} as const;

export const THARO_CALL_RATES: Record<SupportedCallCountry, ICountryCallRate & { dialPrefix: string }> = {
  IN: {
    countryCode: 'IN',
    label: 'India (+91 · Plivo WebRTC 12 Cr/min)',
    inboundWhatsAppRatePerMin: 0.0,
    outboundWhatsAppRatePerMin: 0.3885,
    outboundPstnRatePerMin: 2.0,
    dialPrefix: '+91'
  },
  UK: {
    countryCode: 'UK',
    label: 'United Kingdom (+44)',
    inboundWhatsAppRatePerMin: 0.0,
    outboundWhatsAppRatePerMin: 0.7257,
    outboundPstnRatePerMin: 2.8,
    dialPrefix: '+44'
  },
  SG: {
    countryCode: 'SG',
    label: 'Singapore (+65)',
    inboundWhatsAppRatePerMin: 0.0,
    outboundWhatsAppRatePerMin: 0.8356,
    outboundPstnRatePerMin: 5.5,
    dialPrefix: '+65'
  },
  AE: {
    countryCode: 'AE',
    label: 'Dubai / UAE (+971)',
    inboundWhatsAppRatePerMin: 0.0,
    outboundWhatsAppRatePerMin: 0.9309,
    outboundPstnRatePerMin: 35.0,
    dialPrefix: '+971'
  },
  OTHER: {
    countryCode: 'OTHER',
    label: 'International (Rest of World)',
    inboundWhatsAppRatePerMin: 0.0,
    outboundWhatsAppRatePerMin: 0.9676,
    outboundPstnRatePerMin: 15.0,
    dialPrefix: '+'
  }
};

export type TelephonyChannel =
  | 'PLIVO_WEBRTC'
  | 'PLIVO_SIM_BRIDGE'
  | 'TWILIO_PSTN'
  | 'WHATSAPP_CALLING'
  | 'MANUAL_PHONE'
  | 'MANUAL_UPLOAD';

export interface IInitiateCallPayload {
  tenantId: string;
  customerId: string;
  toPhone: string;
  fromPhone?: string;
  agentId?: string;
  channel?: TelephonyChannel;
}

export interface ICallEndedPayload {
  tenantId: string;
  callSid: string;
  from: string;
  to: string;
  durationSeconds: number;
  channel: TelephonyChannel;
  direction: 'inbound' | 'outbound';
  recordingUrl?: string;
  recordingSid?: string;
  status: 'completed' | 'busy' | 'no-answer' | 'failed' | 'canceled';
  customerId?: string;
  leadId?: string;
  agentId?: string;
  agentName?: string;
  transcriptOverride?: string;
  outcome?: string;
  vertical?: 'developer_os' | 'broker_os' | 'salon' | 'dental' | 'general';
}

export interface ICallAIAnalysisResult {
  transcript: string;
  summaryParagraph: string;
  summaryBullets: string[];
  sentiment: 'POSITIVE' | 'NEUTRAL' | 'FRUSTRATED' | 'HIGH_BUYING_INTENT' | 'URGENT_ESCALATION';
  suggestedLeadStage?: string;
  suggestedSegments: string[];
  detectedBudget?: string;
  detectedProject?: string;
  nextFollowUpSuggestion?: string;
  actionItems: string[];
}
