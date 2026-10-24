export type SupportedCallCountry = 'IN' | 'UK' | 'SG' | 'AE' | 'OTHER';

export interface ICountryCallRate {
  countryCode: SupportedCallCountry;
  label: string;
  inboundWhatsAppRatePerMin: number; // 0 INR (100% Free)
  outboundPstnRatePerMin: number;    // INR per minute (with minimal transparent markup)
  dialPrefix: string;
}

/**
 * Tharo Retail Call Rate Card (INR per billed minute)
 * Inbound WhatsApp: ₹0.00 / min worldwide
 * Outbound PSTN: Pure carrier pass-through + minimal ~15-20% convenience markup (covers AI & storage)
 */
export const THARO_CALL_RATES: Record<SupportedCallCountry, ICountryCallRate> = {
  IN: {
    countryCode: 'IN',
    label: 'India (+91)',
    inboundWhatsAppRatePerMin: 0.00,
    outboundPstnRatePerMin: 1.80,
    dialPrefix: '+91'
  },
  UK: {
    countryCode: 'UK',
    label: 'United Kingdom (+44)',
    inboundWhatsAppRatePerMin: 0.00,
    outboundPstnRatePerMin: 2.80,
    dialPrefix: '+44'
  },
  SG: {
    countryCode: 'SG',
    label: 'Singapore (+65)',
    inboundWhatsAppRatePerMin: 0.00,
    outboundPstnRatePerMin: 5.50,
    dialPrefix: '+65'
  },
  AE: {
    countryCode: 'AE',
    label: 'Dubai / UAE (+971)',
    inboundWhatsAppRatePerMin: 0.00,
    outboundPstnRatePerMin: 35.00,
    dialPrefix: '+971'
  },
  OTHER: {
    countryCode: 'OTHER',
    label: 'International (Rest of World)',
    inboundWhatsAppRatePerMin: 0.00,
    outboundPstnRatePerMin: 15.00,
    dialPrefix: '+'
  }
};

export interface IInitiateCallPayload {
  tenantId: string;
  customerId: string;
  toPhone: string;
  fromPhone?: string;
  agentId?: string;
  channel?: 'TWILIO_PSTN' | 'WHATSAPP_CALLING';
}

export interface ICallEndedPayload {
  tenantId: string;
  callSid: string;
  from: string;
  to: string;
  durationSeconds: number;
  channel: 'TWILIO_PSTN' | 'WHATSAPP_CALLING';
  direction: 'inbound' | 'outbound';
  recordingUrl?: string;
  recordingSid?: string;
  status: 'completed' | 'busy' | 'no-answer' | 'failed' | 'canceled';
}

export interface ICallAIAnalysisResult {
  transcript: string;
  summaryBullets: string[];
  sentiment: 'POSITIVE' | 'NEUTRAL' | 'FRUSTRATED' | 'HIGH_BUYING_INTENT' | 'URGENT_ESCALATION';
  suggestedLeadStage?: string;
  actionItems: string[];
}
