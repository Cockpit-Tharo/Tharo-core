import twilio from 'twilio';

const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID || '';
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN || '';
const TWILIO_API_KEY = process.env.TWILIO_API_KEY || '';
const TWILIO_API_SECRET = process.env.TWILIO_API_SECRET || '';
const TWILIO_APP_SID = process.env.TWILIO_TWIML_APP_SID || '';
const DEFAULT_FROM_NUMBER = process.env.TWILIO_PHONE_NUMBER || '';

export interface TwilioCredentials {
  accountSid?: string;
  authToken?: string;
}

/**
 * Returns an authenticated Twilio REST Client, preferring per-tenant credentials over env.
 */
export function getTwilioClient(creds?: TwilioCredentials): twilio.Twilio {
  const accountSid = (creds?.accountSid || TWILIO_ACCOUNT_SID).trim();
  const authToken = (creds?.authToken || TWILIO_AUTH_TOKEN).trim();
  if (!accountSid || !authToken) {
    throw new Error('Twilio credentials missing. Configure Twilio Account SID and Auth Token in Connectors or environment.');
  }
  return twilio(accountSid, authToken);
}

/**
 * Generate a WebRTC Voice Access Token for an in-browser agent.
 * Allows frontend (@twilio/voice-sdk) to make and receive calls directly in the browser.
 */
export function generateVoiceAccessToken(identity: string, tenantId: string): string {
  if (!TWILIO_ACCOUNT_SID || !TWILIO_API_KEY || !TWILIO_API_SECRET) {
    const AccessToken = twilio.jwt.AccessToken;
    const VoiceGrant = AccessToken.VoiceGrant;

    const voiceGrant = new VoiceGrant({
      outgoingApplicationSid: TWILIO_APP_SID || 'AP_dummy_app_sid',
      incomingAllow: true
    });

    const token = new AccessToken(
      TWILIO_ACCOUNT_SID,
      TWILIO_API_KEY || TWILIO_ACCOUNT_SID,
      TWILIO_API_SECRET || TWILIO_AUTH_TOKEN,
      { identity: `${tenantId}:${identity}`, ttl: 3600 }
    );
    token.addGrant(voiceGrant);
    return token.toJwt();
  }

  const AccessToken = twilio.jwt.AccessToken;
  const VoiceGrant = AccessToken.VoiceGrant;

  const voiceGrant = new VoiceGrant({
    outgoingApplicationSid: TWILIO_APP_SID,
    incomingAllow: true
  });

  const token = new AccessToken(
    TWILIO_ACCOUNT_SID,
    TWILIO_API_KEY,
    TWILIO_API_SECRET,
    { identity: `${tenantId}:${identity}`, ttl: 3600 }
  );
  token.addGrant(voiceGrant);
  return token.toJwt();
}

/**
 * Initiates an Outbound PSTN Call bridging an agent with a customer phone.
 */
export async function makeOutboundCall(params: {
  to: string;
  from?: string;
  tenantId: string;
  customerId: string;
  leadId?: string;
  agentName?: string;
  accountSid?: string;
  authToken?: string;
  webhookBaseUrl: string;
}) {
  const client = getTwilioClient({
    accountSid: params.accountSid,
    authToken: params.authToken
  });
  const fromNumber = params.from || DEFAULT_FROM_NUMBER;

  if (!fromNumber) {
    throw new Error('No verified caller ID or Twilio phone number provided.');
  }

  const qs = new URLSearchParams({
    tenantId: params.tenantId,
    customerId: params.customerId || '',
    leadId: params.leadId || '',
    agentName: params.agentName || ''
  }).toString();

  const statusCallbackUrl = `${params.webhookBaseUrl}/api/telephony/status-callback?${qs}`;

  const call = await client.calls.create({
    to: params.to,
    from: fromNumber,
    url: `${params.webhookBaseUrl}/api/telephony/twiml?to=${encodeURIComponent(params.to)}&${qs}`,
    record: true,
    recordingChannels: 'dual',
    recordingStatusCallback: `${params.webhookBaseUrl}/api/telephony/recording-callback?${qs}`,
    statusCallback: statusCallbackUrl,
    statusCallbackEvent: ['completed', 'busy', 'no-answer', 'failed', 'canceled'],
    statusCallbackMethod: 'POST'
  });

  return {
    callSid: call.sid,
    status: call.status,
    to: call.to,
    from: call.from
  };
}

/**
 * Builds TwiML response for Twilio Webhook to dial out with dual-channel recording enabled.
 */
export function buildDialTwiML(options: {
  to: string;
  callerId: string;
  recordingCallbackUrl: string;
}): string {
  const VoiceResponse = twilio.twiml.VoiceResponse;
  const twiml = new VoiceResponse();

  const dial = twiml.dial({
    callerId: options.callerId,
    record: 'record-from-answer-dual',
    recordingStatusCallback: options.recordingCallbackUrl,
    recordingStatusCallbackMethod: 'POST',
    timeLimit: 3600
  });

  dial.number(options.to);
  return twiml.toString();
}
