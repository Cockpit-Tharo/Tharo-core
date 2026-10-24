import { Router, Request, Response } from 'express';
import { requireAuth } from '../../core/auth/authMiddleware';
import Tenant from '../../core/tenant/Tenant';
import Customer from '../../core/messaging/Customer';
import { generateVoiceAccessToken, makeOutboundCall, buildDialTwiML } from './twilioService';
import { processEndedCall } from './callProcessor';
import { parseWhatsAppCallWebhook } from './whatsAppCallingService';
import { THARO_CALL_RATES } from './types';

const router = Router();

/**
 * GET /api/telephony/rates
 * Returns active retail rate card for outbound and inbound calls.
 */
router.get('/rates', (_req: Request, res: Response) => {
  return res.json({ rates: THARO_CALL_RATES });
});

/**
 * POST /api/telephony/token
 * Generates temporary WebRTC capability token for in-browser calling.
 */
router.post('/token', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant ID required.' });
    }
    const identity = req.user?.userId || 'agent_browser';

    const token = generateVoiceAccessToken(identity, tenantId);
    return res.json({ token, identity });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/telephony/call
 * Click-to-Call endpoint triggered from frontend CustomerDrawer.
 */
router.post('/call', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant ID required.' });
    }
    const { customerId, toPhone } = req.body;

    if (!toPhone) {
      return res.status(400).json({ error: 'Destination phone number (toPhone) is required.' });
    }

    // 1. Guard: Check Tenant Wallet Balance
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found.' });
    }

    if (tenant.wallet.balance < 10) {
      return res.status(402).json({
        error: 'Insufficient Calling Balance',
        balance: tenant.wallet.balance,
        message: 'Your calling wallet balance is below ₹10. Please top up to place outbound calls.'
      });
    }

    const webhookBaseUrl = process.env.PUBLIC_BACKEND_URL || `${req.protocol}://${req.get('host')}`;

    const callResult = await makeOutboundCall({
      to: toPhone,
      from: tenant.channels?.[0]?.displayPhoneNumber,
      tenantId,
      customerId: customerId || '',
      webhookBaseUrl
    });

    return res.json({
      success: true,
      callSid: callResult.callSid,
      status: callResult.status
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/telephony/twiml
 * TwiML Webhook called by Twilio when an outbound call connects.
 */
router.post('/twiml', (req: Request, res: Response) => {
  const to = req.query.to as string || req.body.To;
  const callerId = req.body.From || process.env.TWILIO_PHONE_NUMBER || '';
  const tenantId = req.query.tenantId as string || '';
  const customerId = req.query.customerId as string || '';

  const webhookBaseUrl = process.env.PUBLIC_BACKEND_URL || `${req.protocol}://${req.get('host')}`;
  const recordingCallbackUrl = `${webhookBaseUrl}/api/telephony/recording-callback?tenantId=${tenantId}&customerId=${customerId}`;

  const twiml = buildDialTwiML({
    to,
    callerId,
    recordingCallbackUrl
  });

  res.type('text/xml');
  return res.send(twiml);
});

/**
 * POST /api/telephony/recording-callback
 * Called when Twilio finishes processing call audio recording.
 */
router.post('/recording-callback', async (req: Request, res: Response) => {
  try {
    const { RecordingUrl, CallSid, RecordingDuration } = req.body;
    const tenantId = req.query.tenantId as string;
    const durationSeconds = RecordingDuration ? parseInt(RecordingDuration, 10) : 60;

    console.log(`[Telephony] Recording ready for Call ${CallSid}: ${RecordingUrl}`);

    // Trigger post-call processing with audio URL
    if (tenantId && RecordingUrl) {
      await processEndedCall({
        tenantId,
        callSid: CallSid,
        from: req.body.From || '',
        to: req.body.To || '',
        durationSeconds,
        channel: 'TWILIO_PSTN',
        direction: 'outbound',
        recordingUrl: RecordingUrl,
        recordingSid: req.body.RecordingSid,
        status: 'completed'
      });
    }

    return res.status(200).send('<Response/>');
  } catch (err: any) {
    console.error('[Telephony Recording Callback Error]:', err.message);
    return res.status(200).send('<Response/>');
  }
});

/**
 * POST /api/telephony/status-callback
 * Webhook called by Twilio when call lifecycle completes.
 */
router.post('/status-callback', async (req: Request, res: Response) => {
  try {
    const { CallSid, CallDuration, CallStatus, From, To } = req.body;
    const tenantId = req.query.tenantId as string;
    const durationSeconds = CallDuration ? parseInt(CallDuration, 10) : 0;

    console.log(`[Telephony Status] Call ${CallSid} ended with status: ${CallStatus}, duration: ${durationSeconds}s`);

    if (tenantId && durationSeconds > 0) {
      await processEndedCall({
        tenantId,
        callSid: CallSid,
        from: From || '',
        to: To || '',
        durationSeconds,
        channel: 'TWILIO_PSTN',
        direction: 'outbound',
        status: CallStatus
      });
    }

    return res.status(200).send('<Response/>');
  } catch (err: any) {
    console.error('[Telephony Status Callback Error]:', err.message);
    return res.status(200).send('<Response/>');
  }
});

/**
 * POST /api/telephony/whatsapp/webhook
 * Handles incoming Meta WhatsApp Business Calling API events.
 */
router.post('/whatsapp/webhook', async (req: Request, res: Response) => {
  try {
    const event = parseWhatsAppCallWebhook(req.body);
    if (!event) {
      return res.status(200).json({ status: 'ignored' });
    }

    console.log(`[WhatsApp Calling Webhook] Inbound call event: ${event.status} from ${event.from}`);

    if (event.status === 'ended' && event.duration) {
      // Find tenant matching business phone number
      const tenant = await Tenant.findOne({ 'channels.displayPhoneNumber': event.to });
      if (tenant) {
        await processEndedCall({
          tenantId: tenant._id.toString(),
          callSid: event.id,
          from: event.from,
          to: event.to,
          durationSeconds: event.duration,
          channel: 'WHATSAPP_CALLING',
          direction: event.direction,
          status: 'completed'
        });
      }
    }

    return res.status(200).json({ status: 'ok' });
  } catch (err: any) {
    console.error('[WhatsApp Calling Webhook Error]:', err.message);
    return res.status(200).json({ status: 'error' });
  }
});

/**
 * GET /api/telephony/config
 * Returns active telephony configuration status
 */
router.get('/config', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    const tenant = tenantId ? await Tenant.findById(tenantId) : null;
    const telConfig = tenant?.integrations?.telephony;

    const hasTwilio = Boolean(telConfig?.twilioAccountSid || process.env.TWILIO_ACCOUNT_SID);

    return res.json({
      success: true,
      twilioConfigured: hasTwilio,
      accountSidMasked: telConfig?.twilioAccountSid ? `${telConfig.twilioAccountSid.slice(0, 6)}••••` : (process.env.TWILIO_ACCOUNT_SID ? 'Configured (Env)' : ''),
      phoneNumber: telConfig?.twilioPhoneNumber || process.env.TWILIO_PHONE_NUMBER || '+1 (555) 019-2831',
      whatsappVoipEnabled: true
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /api/telephony/config
 * Saves merchant Twilio credentials
 */
router.put('/config', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

    const { twilioAccountSid, twilioAuthToken, twilioPhoneNumber } = req.body;
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    if (!tenant.integrations) {
      tenant.integrations = {};
    }

    tenant.integrations.telephony = {
      enabled: Boolean(twilioAccountSid && twilioAuthToken),
      twilioAccountSid: twilioAccountSid?.trim(),
      twilioAuthToken: twilioAuthToken?.trim(),
      twilioPhoneNumber: twilioPhoneNumber?.trim()
    };

    await tenant.save();

    return res.json({
      success: true,
      message: 'Telephony & Twilio credentials saved successfully.'
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
