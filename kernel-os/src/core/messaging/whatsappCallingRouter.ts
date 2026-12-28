import { Router, Request, Response, NextFunction } from 'express';
import axios from 'axios';
import mongoose from 'mongoose';
import { requireAuth, requireRole } from '../auth/authMiddleware';
import { enforceTenantScope } from '../auth/enforceTenantScope';
import Tenant from '../tenant/Tenant';
import Customer from './Customer';
import CallRecord from '../../models/telephony/CallRecord';
import { createSystemTimelineEvent } from './leadRoutingService';
import { resolveChannelAccessToken } from '../security/secretCrypto';

const router = Router();
const GRAPH_URL = `https://graph.facebook.com/${(process.env.META_GRAPH_API_VERSION || 'v24.0').trim() || 'v24.0'}`;

router.use(requireAuth);
router.use(enforceTenantScope);

function resolveTenantId(req: Request): string {
  if (req.user?.role === 'SUPER_ADMIN') {
    const requested =
      (req.query?.tenantId as string) ||
      (req.body?.tenantId as string) ||
      (req.headers?.['x-tenant-id'] as string);
    if (requested && mongoose.Types.ObjectId.isValid(requested)) return requested;
  }
  return req.user?.tenantId || '';
}

async function checkCallingEligibility(req: Request, res: Response, next: NextFunction) {
  try {
    if (process.env.ENABLE_WHATSAPP_CALLING === 'false') {
      return res.status(403).json({
        eligible: false,
        error: 'WhatsApp Business Calling API is disabled by server configuration.',
      });
    }
    const tenantId = resolveTenantId(req);
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ error: 'Valid tenantId is required.', eligible: false });
    }
    const tenant = await Tenant.findById(tenantId).select('channels settings').lean();
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found.', eligible: false });
    }

    const requestedChannelId = String(req.body?.channelId || req.body?.phoneNumberId || req.query?.channelId || '').trim();
    const channel: any = requestedChannelId
      ? tenant.channels?.find((c: any) => c.phoneNumberId === requestedChannelId || c.channelId === requestedChannelId)
      : tenant.channels?.find((c: any) => c.isDefault) || tenant.channels?.[0];

    const isEligible = Boolean(
      tenant.settings?.whatsappCallingEligible === true || channel?.whatsappCallingEligible === true
    );

    if (!isEligible) {
      return res.status(403).json({
        eligible: false,
        error: 'WhatsApp Business Calling API is disabled until Meta eligibility is activated on this tenant or channel.',
      });
    }

    (req as any).callingContext = { tenant, channel };
    return next();
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

// ── 1. GET /api/whatsapp-calling/eligibility ───────────────────────────────
router.get('/eligibility', async (req: Request, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) {
      return res.status(400).json({ error: 'Valid tenantId is required.' });
    }
    const tenant = await Tenant.findById(tenantId).select('channels settings').lean();
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const eligibleChannels = (tenant.channels || [])
      .filter((c: any) => Boolean(c.whatsappCallingEligible))
      .map((c: any) => ({ channelId: c.channelId, phoneNumberId: c.phoneNumberId, label: c.label }));

    return res.status(200).json({
      eligible: Boolean(tenant.settings?.whatsappCallingEligible) || eligibleChannels.length > 0,
      tenantEligible: Boolean(tenant.settings?.whatsappCallingEligible),
      eligibleChannels,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 2. POST /api/whatsapp-calling/call-permissions/request ─────────────────
router.post(
  '/call-permissions/request',
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN', 'MANAGER', 'AGENT'),
  checkCallingEligibility,
  async (req: Request, res: Response) => {
    try {
      const { tenant, channel } = (req as any).callingContext;
      const customerId = req.body.customerId;
      if (!customerId || !mongoose.Types.ObjectId.isValid(String(customerId))) {
        return res.status(400).json({ error: 'Valid customerId is required.' });
      }
      const customer = await Customer.findOne({ _id: customerId, tenantId: tenant._id, isDeleted: { $ne: true } });
      if (!customer) return res.status(404).json({ error: 'Customer not found.' });
      if (customer.optOut) {
        return res.status(403).json({ error: 'Customer has opted out of WhatsApp calls and messages.' });
      }
      if (customer.callPermissionGranted) {
        return res.status(200).json({
          success: true,
          alreadyGranted: true,
          messageId: null,
        });
      }
      const channelToken = resolveChannelAccessToken(channel);
      if (!channel?.phoneNumberId || !channelToken) {
        return res.status(400).json({ error: 'Eligible WhatsApp channel access token not found.' });
      }

      const cleanDigits = customer.phone ? customer.phone.replace(/[^0-9]/g, '') : '';
      const targetBsuid = !cleanDigits ? String(customer.bsuid || '').trim() : '';
      if (!cleanDigits && !targetBsuid) {
        return res.status(400).json({ error: 'Customer has neither a phone number nor a WhatsApp BSUID.' });
      }
      const isMockChannel =
        channelToken.startsWith('mock_') ||
        channelToken.includes('Demo') ||
        Boolean(channel.wabaId?.startsWith('waba_mock')) ||
        Boolean((tenant as any).isDemoTenant);

      let responseMessageId: string | null = null;
      let rawResponse: any = null;

      if (isMockChannel) {
        responseMessageId = `wamid.call_perm_mock_${Date.now()}`;
        rawResponse = { simulated: true, messages: [{ id: responseMessageId }] };
      } else {
        const graphRes = await axios.post(
          `${GRAPH_URL}/${channel.phoneNumberId}/messages`,
          {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            ...(cleanDigits ? { to: cleanDigits } : { recipient: targetBsuid }),
            type: 'interactive',
            interactive: {
              type: 'call_permission_request',
              body: {
                text:
                  typeof req.body.promptText === 'string' && req.body.promptText.trim()
                    ? req.body.promptText.trim()
                    : `Allow ${tenant.name || 'our team'} to call you directly on WhatsApp regarding your request?`,
              },
            },
          },
          {
            headers: { Authorization: `Bearer ${channelToken}` },
            timeout: 10000,
          }
        );
        responseMessageId = graphRes.data?.messages?.[0]?.id || null;
        rawResponse = graphRes.data;
      }

      await createSystemTimelineEvent({
        tenantId: tenant._id.toString(),
        customerId: customer._id.toString(),
        content: 'WhatsApp VoIP call permission request sent.',
      });

      return res.status(200).json({
        success: true,
        messageId: responseMessageId,
        raw: rawResponse,
      });
    } catch (err: any) {
      return res.status(err.response?.status || 500).json({
        error: err.response?.data?.error?.message || err.message,
      });
    }
  }
);

// ── 3. POST /api/whatsapp-calling/outbound ─────────────────────────────────
router.post(
  '/outbound',
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN', 'MANAGER', 'AGENT'),
  checkCallingEligibility,
  async (req: Request, res: Response) => {
    try {
      const { tenant, channel } = (req as any).callingContext;
      const { customerId, sdp } = req.body;
      if (!customerId || !mongoose.Types.ObjectId.isValid(String(customerId))) {
        return res.status(400).json({ error: 'Valid customerId is required.' });
      }
      const customer = await Customer.findOne({ _id: customerId, tenantId: tenant._id, isDeleted: { $ne: true } });
      if (!customer) return res.status(404).json({ error: 'Customer not found.' });
      if (customer.optOut) {
        return res.status(403).json({ error: 'Customer has opted out of WhatsApp calls and messages.' });
      }
      if (!customer.callPermissionGranted) {
        return res.status(403).json({
          error: 'Customer has not granted WhatsApp call permission. Request call permission before initiating an outbound call.',
        });
      }
      const channelToken = resolveChannelAccessToken(channel);
      if (!channel?.phoneNumberId || !channelToken) {
        return res.status(400).json({ error: 'Eligible WhatsApp channel access token not found.' });
      }

      const cleanDigits = customer.phone ? customer.phone.replace(/[^0-9]/g, '') : '';
      const targetBsuid = !cleanDigits ? String(customer.bsuid || '').trim() : '';
      if (!cleanDigits && !targetBsuid) {
        return res.status(400).json({ error: 'Customer has neither a phone number nor a WhatsApp BSUID.' });
      }
      const graphPayload: Record<string, any> = {
        messaging_product: 'whatsapp',
        ...(cleanDigits ? { to: cleanDigits } : { recipient: targetBsuid }),
        action: 'connect',
      };
      if (sdp) {
        graphPayload.session = { sdp_type: 'offer', sdp: String(sdp) };
      }

      const graphRes = await axios.post(
        `${GRAPH_URL}/${channel.phoneNumberId}/calls`,
        graphPayload,
        {
          headers: { Authorization: `Bearer ${channelToken}` },
          timeout: 12000,
        }
      );

      const metaCallId = graphRes.data?.calls?.[0]?.id || `wa_call_${Date.now()}`;
      const record = await CallRecord.create({
        tenantId: tenant._id,
        customerId: customer._id,
        phone: customer.phone,
        contactName: customer.name,
        agentName: req.user?.email?.split('@')[0] || 'Agent',
        direction: 'outbound',
        channel: 'WHATSAPP_CALLING',
        mode: 'whatsapp_voip',
        status: 'initiated',
        callSid: metaCallId,
      });

      return res.status(200).json({
        success: true,
        callId: metaCallId,
        callRecordId: record._id.toString(),
        raw: graphRes.data,
      });
    } catch (err: any) {
      return res.status(err.response?.status || 500).json({
        error: err.response?.data?.error?.message || err.message,
      });
    }
  }
);

// ── 4. POST /api/whatsapp-calling/accept : Accept Inbound WhatsApp Call ─────
router.post(
  '/accept',
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN', 'MANAGER', 'AGENT'),
  checkCallingEligibility,
  async (req: Request, res: Response) => {
    try {
      const { tenant, channel } = (req as any).callingContext;
      const callId = String(req.body?.callId || '').trim();
      const sdp = req.body?.sdp ? String(req.body.sdp) : '';
      if (!callId) {
        return res.status(400).json({ error: 'callId is required.' });
      }
      const channelToken = resolveChannelAccessToken(channel);
      if (!channel?.phoneNumberId || !channelToken) {
        return res.status(400).json({ error: 'Eligible WhatsApp channel access token not found.' });
      }

      const graphPayload: Record<string, any> = {
        messaging_product: 'whatsapp',
        call_id: callId,
        action: 'accept',
      };
      if (sdp) {
        graphPayload.session = { sdp_type: 'answer', sdp };
      }

      const graphRes = await axios.post(
        `${GRAPH_URL}/${channel.phoneNumberId}/calls`,
        graphPayload,
        {
          headers: { Authorization: `Bearer ${channelToken}` },
          timeout: 12000,
        }
      );

      await CallRecord.updateOne(
        { tenantId: tenant._id, callSid: callId },
        { $set: { status: 'in-progress', mode: 'whatsapp_voip' } }
      ).catch(() => {});

      return res.status(200).json({ success: true, callId, raw: graphRes.data });
    } catch (err: any) {
      return res.status(err.response?.status || 500).json({
        error: err.response?.data?.error?.message || err.message,
      });
    }
  }
);

// ── 5. POST /api/whatsapp-calling/end : Terminate WhatsApp Call ─────────────
router.post(
  '/end',
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN', 'MANAGER', 'AGENT'),
  checkCallingEligibility,
  async (req: Request, res: Response) => {
    try {
      const { tenant, channel } = (req as any).callingContext;
      const callId = String(req.body?.callId || '').trim();
      if (!callId) {
        return res.status(400).json({ error: 'callId is required.' });
      }
      const channelToken = resolveChannelAccessToken(channel);
      if (!channel?.phoneNumberId || !channelToken) {
        return res.status(400).json({ error: 'Eligible WhatsApp channel access token not found.' });
      }

      const graphRes = await axios.post(
        `${GRAPH_URL}/${channel.phoneNumberId}/calls`,
        {
          messaging_product: 'whatsapp',
          call_id: callId,
          action: 'terminate',
        },
        {
          headers: { Authorization: `Bearer ${channelToken}` },
          timeout: 12000,
        }
      );

      await CallRecord.updateOne(
        { tenantId: tenant._id, callSid: callId },
        { $set: { status: 'completed', mode: 'whatsapp_voip' } }
      ).catch(() => {});

      return res.status(200).json({ success: true, callId, raw: graphRes.data });
    } catch (err: any) {
      return res.status(err.response?.status || 500).json({
        error: err.response?.data?.error?.message || err.message,
      });
    }
  }
);

// ── 6. POST /api/whatsapp-calling/reconnect : Reconnect WhatsApp Call Leg ───
router.post(
  '/reconnect',
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN', 'MANAGER', 'AGENT'),
  checkCallingEligibility,
  async (req: Request, res: Response) => {
    try {
      const { channel } = (req as any).callingContext;
      const callId = String(req.body?.callId || '').trim();
      const sdp = req.body?.sdp ? String(req.body.sdp) : '';
      if (!callId) {
        return res.status(400).json({ error: 'callId is required.' });
      }
      const channelToken = resolveChannelAccessToken(channel);
      if (!channel?.phoneNumberId || !channelToken) {
        return res.status(400).json({ error: 'Eligible WhatsApp channel access token not found.' });
      }

      const graphPayload: Record<string, any> = {
        messaging_product: 'whatsapp',
        call_id: callId,
        action: 'reconnect',
      };
      if (sdp) {
        graphPayload.session = { sdp_type: 'offer', sdp };
      }

      const graphRes = await axios.post(
        `${GRAPH_URL}/${channel.phoneNumberId}/calls`,
        graphPayload,
        {
          headers: { Authorization: `Bearer ${channelToken}` },
          timeout: 12000,
        }
      );

      return res.status(200).json({ success: true, callId, raw: graphRes.data });
    } catch (err: any) {
      return res.status(err.response?.status || 500).json({
        error: err.response?.data?.error?.message || err.message,
      });
    }
  }
);

// ── 7. GET /api/whatsapp-calling/keep-alive : WebRTC / Calling Heartbeat ────
router.get('/keep-alive', checkCallingEligibility, async (req: Request, res: Response) => {
  try {
    const { channel } = (req as any).callingContext;
    const callId = typeof req.query?.callId === 'string' ? req.query.callId.trim() : undefined;

    return res.status(200).json({
      ok: true,
      status: 'alive',
      channelId: channel?.channelId || null,
      phoneNumberId: channel?.phoneNumberId || null,
      ...(callId ? { callId } : {}),
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 8. GET /api/whatsapp-calling/call-permissions/:customerId ───────────────
router.get(
  '/call-permissions/:customerId',
  checkCallingEligibility,
  async (req: Request, res: Response) => {
    try {
      const { tenant, channel } = (req as any).callingContext;
      const customerId = String(req.params.customerId || '').trim();
      if (!mongoose.Types.ObjectId.isValid(customerId)) {
        return res.status(400).json({ error: 'Valid customerId is required.' });
      }

      const customer = await Customer.findOne({
        _id: customerId,
        tenantId: tenant._id,
        isDeleted: { $ne: true },
      })
        .select('_id name phone optOut callPermissionGranted callPermissionUpdatedAt')
        .lean();

      if (!customer) {
        return res.status(404).json({ error: 'Customer not found.' });
      }

      let metaPermission: any = null;
      const token = resolveChannelAccessToken(channel);
      const isLive = Boolean(token && !token.startsWith('mock_') && !token.includes('Demo'));
      if (isLive && channel?.phoneNumberId) {
        try {
          const cleanDigits = String(customer.phone || '').replace(/\D/g, '');
          const graphRes = await axios.get(
            `${GRAPH_URL}/${channel.phoneNumberId}/call_permissions`,
            {
              params: { user_wa_id: cleanDigits },
              headers: { Authorization: `Bearer ${token}` },
              timeout: 8000,
            }
          );
          metaPermission = graphRes.data || null;
        } catch {
          // Graceful fallback to local customer permission state
        }
      }

      return res.status(200).json({
        customerId: customer._id.toString(),
        phone: customer.phone,
        optOut: Boolean(customer.optOut),
        callPermissionGranted: Boolean(customer.callPermissionGranted),
        callPermissionUpdatedAt: customer.callPermissionUpdatedAt || null,
        metaPermission,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

export default router;
