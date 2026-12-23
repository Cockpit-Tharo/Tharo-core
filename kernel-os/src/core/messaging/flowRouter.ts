import { Router, Request, Response } from 'express';
import axios from 'axios';
import mongoose from 'mongoose';
import { requireAuth } from '../auth/authMiddleware';
import { enforceTenantScope } from '../auth/enforceTenantScope';
import Tenant, { IWhatsAppChannel } from '../tenant/Tenant';
import Customer from './Customer';
import Message from './Message';
import WhatsAppFlow, { IFlowField } from './WhatsAppFlow';
import { sendWhatsAppSmartMessage } from './smartInterceptor';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { systemLogService } from '../logging';
import { resolveChannelAccessToken } from '../security/secretCrypto';

const router = Router();
const GRAPH_URL = `https://graph.facebook.com/${(process.env.META_GRAPH_API_VERSION || 'v24.0').trim() || 'v24.0'}`;

router.use(requireAuth);
router.use(enforceTenantScope);

type FlowVertical = 'dental' | 'salon' | 'developer_os' | 'broker_os' | 'general';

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

function normalizeFlowVertical(raw?: string | null): FlowVertical {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'dental' || v === 'salon' || v === 'developer_os' || v === 'broker_os') {
    return v;
  }
  if (v === 'real_estate') return 'developer_os';
  return 'general';
}

function resolveChannel(tenant: any, channelId?: string): IWhatsAppChannel | undefined {
  if (channelId) {
    const found = tenant.channels?.find((c: IWhatsAppChannel) => c.channelId === channelId);
    if (found) return found;
  }
  return tenant.channels?.find((c: IWhatsAppChannel) => c.isDefault) || tenant.channels?.[0];
}

function isSimulatedChannel(channel?: IWhatsAppChannel): boolean {
  const token = resolveChannelAccessToken(channel);
  return (
    !token ||
    token.includes('Demo') ||
    token.startsWith('mock_')
  );
}

function getDefaultFlowPresets(vertical: FlowVertical): Array<{
  flowType: 'booking' | 'intake' | 'feedback' | 'site_visit' | 'custom';
  name: string;
  description: string;
  headerText: string;
  bodyText: string;
  footerText: string;
  ctaLabel: string;
  screenId: string;
  fields: IFlowField[];
}> {
  if (vertical === 'salon') {
    return [
      {
        flowType: 'booking',
        name: 'Salon Appointment & Stylist Booking',
        description: 'Native in-chat slot & service selection for haircuts, color, and spa rituals.',
        headerText: 'Book Your Salon Visit',
        bodyText: 'Choose your preferred service, stylist preference, and date inside WhatsApp without leaving chat.',
        footerText: 'Instant slot confirmation',
        ctaLabel: 'Book Appointment',
        screenId: 'SALON_BOOKING',
        fields: [
          {
            key: 'service',
            label: 'Treatment / Service',
            type: 'select',
            required: true,
            options: ['Haircut & Blowdry', 'Keratin Ritual', 'Balayage Color', 'Bridal Consultation', 'Aroma Facial'],
          },
          { key: 'preferred_date', label: 'Preferred Date', type: 'date', required: true },
          {
            key: 'time_slot',
            label: 'Preferred Time Window',
            type: 'select',
            required: true,
            options: ['10:00 AM - 12:30 PM', '12:30 PM - 03:30 PM', '03:30 PM - 06:30 PM', '06:30 PM - 08:30 PM'],
          },
          { key: 'stylist_note', label: 'Stylist / Hair Notes', type: 'textarea', required: false, placeholder: 'Optional preference' },
        ],
      },
      {
        flowType: 'intake',
        name: 'Hair & Skin Consultation Intake',
        description: 'Pre-visit scalp sensitivity, allergy, and color history check.',
        headerText: 'Pre-Visit Consultation',
        bodyText: 'Share any scalp sensitivities or past chemical treatments so your stylist can prepare before arrival.',
        footerText: 'Private salon intake form',
        ctaLabel: 'Fill Intake Form',
        screenId: 'SALON_INTAKE',
        fields: [
          {
            key: 'scalp_type',
            label: 'Scalp / Skin Type',
            type: 'select',
            required: true,
            options: ['Normal', 'Dry / Sensitive', 'Oily', 'Color-Treated'],
          },
          {
            key: 'allergy_history',
            label: 'Known Dye / Product Allergies',
            type: 'text',
            required: false,
            placeholder: 'e.g. Ammonia sensitivity or None',
          },
          { key: 'last_color_months', label: 'Months Since Last Chemical Service', type: 'number', required: false },
        ],
      },
    ];
  }

  if (vertical === 'dental') {
    return [
      {
        flowType: 'intake',
        name: 'Patient Dental Intake & Chief Complaint',
        description: 'Collect medical history, allergies, and symptoms natively in WhatsApp before chair arrival.',
        headerText: 'Patient Digital Intake',
        bodyText: 'Complete your quick pre-consultation form in 30 seconds so our doctor has your chart ready.',
        footerText: 'HIPAA / Clinical confidentiality',
        ctaLabel: 'Start Intake',
        screenId: 'DENTAL_INTAKE',
        fields: [
          {
            key: 'chief_complaint',
            label: 'Primary Concern',
            type: 'select',
            required: true,
            options: ['Toothache / Sensitivity', 'Routine Cleaning & Polish', 'Clear Aligners / Braces', 'Implant / Crown Consultation', 'Pediatric Visit'],
          },
          { key: 'pain_level', label: 'Pain Level (1-10)', type: 'number', required: false },
          { key: 'medical_allergies', label: 'Drug Allergies / Conditions', type: 'textarea', required: false, placeholder: 'Diabetes, BP, penicillin allergy, or None' },
          { key: 'preferred_date', label: 'Preferred Visit Date', type: 'date', required: true },
        ],
      },
      {
        flowType: 'booking',
        name: 'Dental Consultation Slot Picker',
        description: 'In-chat booking request with preferred doctor specialty and time window.',
        headerText: 'Book Dental Consultation',
        bodyText: 'Pick your preferred consultation date and timing directly in WhatsApp.',
        footerText: 'Clinic confirmation follows',
        ctaLabel: 'Choose Slot',
        screenId: 'DENTAL_BOOKING',
        fields: [
          {
            key: 'specialty',
            label: 'Consultation Type',
            type: 'select',
            required: true,
            options: ['General Dentistry', 'Orthodontics / Aligners', 'Endodontics (RCT)', 'Implantology'],
          },
          { key: 'visit_date', label: 'Preferred Date', type: 'date', required: true },
          {
            key: 'slot_window',
            label: 'Preferred Slot',
            type: 'select',
            required: true,
            options: ['Morning (9:30 AM - 12:30 PM)', 'Afternoon (2:00 PM - 5:00 PM)', 'Evening (5:00 PM - 8:00 PM)'],
          },
        ],
      },
    ];
  }

  if (vertical === 'developer_os' || vertical === 'broker_os') {
    return [
      {
        flowType: 'site_visit',
        name: 'Property Site Visit & Buyer Brief',
        description: 'Capture unit configuration, budget band, and preferred site visit date inside WhatsApp.',
        headerText: 'Schedule Property Site Visit',
        bodyText: 'Select your preferred configuration, budget range, and visit date for a guided walkthrough.',
        footerText: 'Priority advisor assigned',
        ctaLabel: 'Book Site Visit',
        screenId: 'RE_SITE_VISIT',
        fields: [
          {
            key: 'configuration',
            label: 'Unit Configuration',
            type: 'select',
            required: true,
            options: ['2 BHK', '3 BHK', '4 BHK', 'Duplex / Penthouse', 'Commercial / Plot'],
          },
          {
            key: 'budget_band',
            label: 'Budget Range',
            type: 'select',
            required: true,
            options: ['Under ₹1.5 Cr', '₹1.5 Cr - ₹3 Cr', '₹3 Cr - ₹6 Cr', '₹6 Cr+'],
          },
          { key: 'visit_date', label: 'Preferred Visit Date', type: 'date', required: true },
          { key: 'notes', label: 'Preferred Location / Tower', type: 'text', required: false },
        ],
      },
    ];
  }

  return [
    {
      flowType: 'booking',
      name: 'Quick Appointment & Callback Request',
      description: 'Structured WhatsApp intake form to qualify leads and schedule callbacks.',
      headerText: 'Schedule Callback / Visit',
      bodyText: 'Tell us your preferred date and requirement right inside WhatsApp.',
      footerText: 'Fast team response',
      ctaLabel: 'Open Form',
      screenId: 'GENERAL_BOOKING',
      fields: [
        { key: 'topic', label: 'Requirement', type: 'text', required: true, placeholder: 'How can we help?' },
        { key: 'preferred_date', label: 'Preferred Date', type: 'date', required: true },
        { key: 'notes', label: 'Additional Details', type: 'textarea', required: false },
      ],
    },
  ];
}

function formatFlowSummary(flowName: string, data: Record<string, any>): string {
  const entries = Object.entries(data || {}).filter(
    ([k, v]) => k !== 'flow_token' && v !== undefined && v !== null && String(v).trim() !== ''
  );
  if (entries.length === 0) return `[WhatsApp Flow Completed] ${flowName}`;
  const formatted = entries
    .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${Array.isArray(v) ? v.join(', ') : String(v)}`)
    .join(' · ');
  return `[Flow Submission · ${flowName}] ${formatted}`;
}

// ── 1. GET /api/flows : List tenant flows (auto-seeds starter presets per vertical) ──
router.get('/', async (req: Request, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    const tId = new mongoose.Types.ObjectId(tenantId);
    const tenant = await Tenant.findById(tId).select('vertical').lean();
    const requestedVert = normalizeFlowVertical(
      (req.query.vertical as string) || (req.headers['x-active-vertical'] as string) || (tenant as any)?.vertical
    );

    const existingCount = await WhatsAppFlow.countDocuments({
      tenantId: tId,
      vertical: requestedVert,
      isDeleted: { $ne: true },
    });

    if (existingCount === 0) {
      const presets = getDefaultFlowPresets(requestedVert);
      await WhatsAppFlow.insertMany(
        presets.map((p, idx) => ({
          tenantId: tId,
          vertical: requestedVert,
          flowType: p.flowType,
          name: p.name,
          description: p.description,
          metaFlowId: `flow_${requestedVert}_${idx + 1}_${Date.now().toString(36)}`,
          screenId: p.screenId,
          headerText: p.headerText,
          bodyText: p.bodyText,
          footerText: p.footerText,
          ctaLabel: p.ctaLabel,
          fields: p.fields,
          status: 'PUBLISHED',
        }))
      );
    }

    const flows = await WhatsAppFlow.find({
      tenantId: tId,
      vertical: requestedVert,
      isDeleted: { $ne: true },
    })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({ flows, vertical: requestedVert });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to load WhatsApp Flows.' });
  }
});

// ── 2. POST /api/flows : Create a custom WhatsApp Flow ──────────────────────
router.post('/', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot create WhatsApp Flows.' });
  }

  try {
    const tenantId = resolveTenantId(req);
    const tId = new mongoose.Types.ObjectId(tenantId);
    const tenant = await Tenant.findById(tId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const name = String(req.body?.name || '').trim().slice(0, 120);
    const bodyText = String(req.body?.bodyText || '').trim().slice(0, 1024);
    const headerText = String(req.body?.headerText || '').trim().slice(0, 60);
    const footerText = String(req.body?.footerText || '').trim().slice(0, 60);
    const ctaLabel = String(req.body?.ctaLabel || 'Open Form').trim().slice(0, 20);
    const description = String(req.body?.description || '').trim().slice(0, 400);
    const flowType = ['booking', 'intake', 'feedback', 'site_visit', 'custom'].includes(req.body?.flowType)
      ? req.body.flowType
      : 'custom';
    const vertical = normalizeFlowVertical(
      req.body?.vertical || (req.headers['x-active-vertical'] as string) || tenant.vertical
    );
    const rawFields: any[] = Array.isArray(req.body?.fields) ? req.body.fields : [];
    const fields: IFlowField[] = rawFields
      .filter((f) => f && String(f.label || '').trim())
      .slice(0, 12)
      .map((f, idx) => ({
        key:
          String(f.key || f.label)
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '') || `field_${idx + 1}`,
        label: String(f.label).trim().slice(0, 80),
        type: ['text', 'textarea', 'select', 'date', 'phone', 'number'].includes(f.type) ? f.type : 'text',
        required: f.required !== false,
        placeholder: f.placeholder ? String(f.placeholder).trim().slice(0, 80) : undefined,
        options: Array.isArray(f.options)
          ? f.options.map((o: any) => String(o).trim()).filter(Boolean).slice(0, 10)
          : undefined,
      }));

    if (!name || !bodyText) {
      return res.status(400).json({ error: 'Flow name and prompt message are required.' });
    }

    let metaFlowId = String(req.body?.metaFlowId || '').trim() || `flow_${Date.now().toString(36)}`;
    let status: 'DRAFT' | 'PUBLISHED' = 'PUBLISHED';

    const channel = resolveChannel(tenant, req.body?.channelId);
    if (req.body?.publishToMeta && channel?.wabaId && !isSimulatedChannel(channel)) {
      try {
        const metaRes = await axios.post(
          `${GRAPH_URL}/${channel.wabaId}/flows`,
          {
            name,
            categories: [flowType === 'booking' || flowType === 'site_visit' ? 'APPOINTMENT_BOOKING' : 'LEAD_GENERATION'],
          },
          {
            headers: {
              Authorization: `Bearer ${resolveChannelAccessToken(channel)}`,
              'Content-Type': 'application/json',
            },
            timeout: 12000,
          }
        );
        if (metaRes.data?.id) {
          metaFlowId = String(metaRes.data.id);
        }
      } catch (metaErr: any) {
        status = 'DRAFT';
        console.warn('[WhatsApp Flows] Meta Graph Flow registration fell back to draft:', metaErr?.message);
      }
    }

    const flow = await WhatsAppFlow.create({
      tenantId: tId,
      vertical,
      flowType,
      name,
      description,
      metaFlowId,
      screenId: String(req.body?.screenId || 'INIT').trim().slice(0, 40) || 'INIT',
      headerText: headerText || undefined,
      bodyText,
      footerText: footerText || undefined,
      ctaLabel: ctaLabel || 'Open Form',
      fields,
      status,
    });

    await broadcastRealtimeEvent(tenantId, 'flow:created', { flow });

    return res.status(201).json({ flow });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to create WhatsApp Flow.' });
  }
});

// ── 3. DELETE /api/flows/:id : Archive a custom flow ────────────────────────
router.delete('/:id', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot delete WhatsApp Flows.' });
  }

  try {
    const tenantId = resolveTenantId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid Flow ID.' });
    }
    const deleted = await WhatsAppFlow.findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(req.params.id),
        tenantId: new mongoose.Types.ObjectId(tenantId),
        isDeleted: { $ne: true },
      },
      { $set: { isDeleted: true, status: 'DEPRECATED' } },
      { new: true }
    );
    if (!deleted) return res.status(404).json({ error: 'WhatsApp Flow not found.' });
    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to delete WhatsApp Flow.' });
  }
});

// ── 4. POST /api/flows/:id/send : Dispatch Flow into Customer 1:1 Chat ──────
router.post('/:id/send', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot send WhatsApp Flows.' });
  }

  try {
    const tenantId = resolveTenantId(req);
    const tId = new mongoose.Types.ObjectId(tenantId);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid Flow ID.' });
    }
    const customerId = String(req.body?.customerId || '');
    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return res.status(400).json({ error: 'Valid customerId is required.' });
    }

    const flow = await WhatsAppFlow.findOne({
      _id: new mongoose.Types.ObjectId(req.params.id),
      tenantId: tId,
      isDeleted: { $ne: true },
    });
    if (!flow) return res.status(404).json({ error: 'WhatsApp Flow not found.' });

    const customer = await Customer.findOne({
      _id: new mongoose.Types.ObjectId(customerId),
      tenantId: tId,
      isDeleted: { $ne: true },
    }).lean();
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const flowToken = `tharo_flow_${flow._id.toString()}_${customer._id.toString()}_${Date.now()}`;
    const dispatchRes = await sendWhatsAppSmartMessage({
      tenantId,
      customerId: customer._id.toString(),
      channelId: req.body?.channelId,
      senderRole: 'agent',
      interactive: {
        type: 'flow',
        headerText: flow.headerText || flow.name,
        bodyText: flow.bodyText,
        footerText: flow.footerText,
        action: {
          flowId: flow.metaFlowId,
          flowCta: flow.ctaLabel || 'Open Form',
          flowToken,
          flowActionPayload: {
            screen: flow.screenId || 'INIT',
            data: {
              flowDbId: flow._id.toString(),
              flowName: flow.name,
              fieldsCount: flow.fields?.length || 0,
            },
          },
        },
      },
    });

    flow.lastSentAt = new Date();
    await flow.save();

    if (dispatchRes?.messageId) {
      await Message.findOneAndUpdate(
        { _id: dispatchRes.messageId, tenantId: tId },
        {
          $set: {
            'interactiveData.flowId': flow._id.toString(),
            'interactiveData.metaFlowId': flow.metaFlowId,
            'interactiveData.flowName': flow.name,
            'interactiveData.flowFields': flow.fields,
            'interactiveData.ctaLabel': flow.ctaLabel,
          },
        }
      );
    }

    return res.status(200).json({
      success: true,
      flowToken,
      dispatch: dispatchRes,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Failed to dispatch WhatsApp Flow.' });
  }
});

// ── 5. POST /api/flows/:id/simulate-submit : Simulate Customer nfm_reply ────
router.post('/:id/simulate-submit', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot simulate submissions.' });
  }

  try {
    const tenantId = resolveTenantId(req);
    const tId = new mongoose.Types.ObjectId(tenantId);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid Flow ID.' });
    }
    const customerId = String(req.body?.customerId || '');
    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return res.status(400).json({ error: 'Valid customerId is required.' });
    }

    const flow = await WhatsAppFlow.findOne({
      _id: new mongoose.Types.ObjectId(req.params.id),
      tenantId: tId,
      isDeleted: { $ne: true },
    });
    if (!flow) return res.status(404).json({ error: 'WhatsApp Flow not found.' });

    const customer = await Customer.findOne({
      _id: new mongoose.Types.ObjectId(customerId),
      tenantId: tId,
      isDeleted: { $ne: true },
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found.' });

    const submittedData: Record<string, any> =
      req.body?.responses && typeof req.body.responses === 'object' ? req.body.responses : {};

    // Save extracted fields directly onto Customer customFields
    if (!customer.customFields) customer.customFields = new Map();
    for (const [k, v] of Object.entries(submittedData)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        customer.customFields.set(k, v);
      }
    }
    customer.lastMessageReceivedAt = new Date();
    customer.lastInteraction = new Date();
    customer.chatStatus = 'open';
    await customer.save();

    const summaryContent = formatFlowSummary(flow.name, submittedData);
    const msg = await Message.create({
      tenantId: tId,
      customerId: customer._id,
      phoneNumberId: customer.lastChannelPhoneNumberId || undefined,
      channelLabel: customer.channelLabel || undefined,
      senderType: 'customer',
      senderName: customer.name || customer.phone,
      direction: 'inbound',
      messageType: 'interactive',
      status: 'received',
      content: summaryContent,
      whatsappMessageId: `wamid.flow_sim_${Date.now()}`,
      interactiveData: {
        actionId: 'flow_submission',
        actionTitle: flow.name,
        flowId: flow._id.toString(),
        flowName: flow.name,
        flowResponse: submittedData,
      },
    });

    flow.submissionCount = (flow.submissionCount || 0) + 1;
    flow.lastSubmissionAt = new Date();
    await flow.save();

    systemLogService.logInfo('CHANNELS', 'WHATSAPP_FLOW_SUBMITTED', `${customer.name} submitted "${flow.name}"`, {
      tenantId: tId,
      target: { type: 'customer', id: customer._id.toString(), name: customer.name },
      details: { flowId: flow._id.toString(), flowName: flow.name, responses: submittedData },
    });

    await broadcastRealtimeEvent(tenantId, 'message:new', {
      customer: { id: customer._id, name: customer.name, phone: customer.phone },
      message: msg,
    });
    await broadcastRealtimeEvent(tenantId, 'flow:submitted', {
      flowId: flow._id.toString(),
      flowName: flow.name,
      customerId: customer._id.toString(),
      customerName: customer.name,
      phone: customer.phone,
      responses: submittedData,
      messageId: msg._id.toString(),
    });

    return res.status(200).json({ message: msg, flow, responses: submittedData });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to record flow submission.' });
  }
});

// ── 6. GET /api/flows/submissions : Recent flow submissions ─────────────────
router.get('/submissions', async (req: Request, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    const tId = new mongoose.Types.ObjectId(tenantId);
    const rows = await Message.find({
      tenantId: tId,
      'interactiveData.actionId': 'flow_submission',
      isDeleted: { $ne: true },
    })
      .populate('customerId', 'name phone')
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();

    return res.status(200).json({ submissions: rows });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to load flow submissions.' });
  }
});

export default router;
