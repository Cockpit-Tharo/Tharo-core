import twilio from 'twilio';

const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID || '';
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN || '';
const TWILIO_API_KEY = process.env.TWILIO_API_KEY || '';
const TWILIO_API_SECRET = process.env.TWILIO_API_SECRET || '';
const TWILIO_APP_SID = process.env.TWILIO_TWIML_APP_SID || '';
const DEFAULT_FROM_NUMBER = process.env.TWILIO_PHONE_NUMBER || '';

/**
 * Returns an authenticated Twilio REST Client
 */
export function getTwilioClient(): twilio.Twilio {
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN) {
    throw new Error('Twilio credentials missing. Set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN in environment.');
  }
  return twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
}

/**
 * Generate a WebRTC Voice Access Token for an in-browser agent.
 * Allows frontend (@twilio/voice-sdk) to make and receive calls directly in the browser.
 */
export function generateVoiceAccessToken(identity: string, tenantId: string): string {
  if (!TWILIO_ACCOUNT_SID || !TWILIO_API_KEY || !TWILIO_API_SECRET) {
    // If API Keys are not set, fallback to Account SID + Auth Token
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
  webhookBaseUrl: string;
}) {
  const client = getTwilioClient();
  const fromNumber = params.from || DEFAULT_FROM_NUMBER;

  if (!fromNumber) {
    throw new Error('No verified caller ID or Twilio phone number provided.');
  }

  const statusCallbackUrl = `${params.webhookBaseUrl}/api/telephony/status-callback?tenantId=${params.tenantId}&customerId=${params.customerId}`;

  const call = await client.calls.create({
    to: params.to,
    from: fromNumber,
    url: `${params.webhookBaseUrl}/api/telephony/twiml?to=${encodeURIComponent(params.to)}&tenantId=${params.tenantId}&customerId=${params.customerId}`,
    record: true,
    recordingChannels: 'dual', // Dual channel for crystal clear caller vs agent audio separation
    recordingStatusCallback: `${params.webhookBaseUrl}/api/telephony/recording-callback?tenantId=${params.tenantId}&customerId=${params.customerId}`,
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
    timeLimit: 3600 // 1 hour max safety cap
  });

  dial.number(options.to);
  return twiml.toString();
}
