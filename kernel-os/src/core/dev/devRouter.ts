import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import Tenant from '../tenant/Tenant';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import User from '../auth/User';
import { signAccessToken } from '../auth/authService';
import { processWebhookPayload } from '../webhook/webhookRouter';
import { handleCronDispatch } from '../queue/dispatchEngine';
import { normalizeDemoSize, DemoOsVertical } from '../tenant/Tenant';
import { seedDentalDataset } from '../seed/dentalSeed';
import { seedSalonDataset } from '../seed/salonSeed';
import { seedDeveloperDataset } from '../seed/developerSeed';
import { seedBrokerDataset } from '../seed/brokerSeed';

const devRouter = Router();

/**
 * 1. GET /api/dev/demo-token
 * Returns a ready-to-use JWT token for local testing without manual password prompt.
 */
devRouter.get('/demo-token', async (_req: Request, res: Response) => {
  try {
    let tenant = await Tenant.findOne({ slug: 'tharo-demo' });
    if (!tenant) {
      tenant = await Tenant.findOne({});
    }

    let user = await User.findOne({ role: 'SUPER_ADMIN' });
    if (!user) {
      const salt = await bcrypt.genSalt(10);
      const hash = await bcrypt.hash('TharoDev123!', salt);
      user = await User.create({
        name: 'Dev SuperAdmin',
        email: 'admin@tharo.io',
        passwordHash: hash,
        role: 'SUPER_ADMIN',
        tenantId: tenant ? tenant._id : undefined,
        isActive: true
      });
    }

    const effectiveTenantId = tenant ? tenant._id.toString() : (user.tenantId ? user.tenantId.toString() : null);
    if (!user.tenantId && tenant) {
      user.tenantId = tenant._id;
      await user.save();
    }

    const token = signAccessToken({
      userId: user._id.toString(),
      tenantId: effectiveTenantId,
      role: user.role,
      email: user.email,
      assignedQueues: user.assignedQueues || []
    });
    return res.status(200).json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      },
      tenant: tenant ? {
        id: tenant._id,
        slug: tenant.slug,
        name: tenant.name,
        vertical: tenant.vertical
      } : null
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * 2. POST /api/dev/seed-demo
 * 1-Click Environment Bootstrapper: seeds demo tenant, verified channel, customers & sample messages.
 */
devRouter.post('/seed-demo', async (_req: Request, res: Response) => {
  try {
    // 1. Create or update Demo Tenant
    let tenant = await Tenant.findOne({ slug: 'tharo-demo' });
    const isNewTenant = !tenant;
    if (!tenant) {
      tenant = await Tenant.create({
        name: 'Tharo Flagship Clinic & Salon',
        slug: 'tharo-demo',
        vertical: 'dental',
        planTier: 'enterprise',
        billingStatus: 'active',
        entitlements: {
          maxWhatsAppNumbers: 5,
          maxAgentSeats: 20,
          hasMultiBranchRouting: true,
          hasCustomDomainAdapter: true,
          hasVoiceTranscription: true
        },
        channels: [
          {
            channelId: 'main_desk',
            label: 'Main Clinic Line',
            wabaId: 'waba_tharo_demo_001',
            phoneNumberId: '100200300',
            displayPhoneNumber: '+919876543210',
            accessToken: 'EAADemoMetaAccessTokenForTesting123',
            qualityRating: 'GREEN',
            messagingLimitTier: 'TIER_10K',
            isDefault: true,
            assignedQueues: ['general', 'consultation']
          },
          {
            channelId: 'vip_concierge',
            label: 'VIP Concierge Desk',
            wabaId: 'waba_tharo_demo_001',
            phoneNumberId: '100200301',
            displayPhoneNumber: '+919876543211',
            accessToken: 'EAADemoMetaAccessTokenForTesting123',
            qualityRating: 'GREEN',
            messagingLimitTier: 'TIER_10K',
            isDefault: false,
            assignedQueues: ['vip', 'treatments']
          }
        ],
        wallet: {
          balance: 1450.50,
          currency: 'INR',
          autoRechargeEnabled: true,
          thresholdAlertPaise: 5000
        },
        settings: {
          slaThresholdMinutes: 30,
          autoAssignPolicy: 'round_robin',
          humanTakeoverMuteMinutes: 45,
          businessHours: {
            start: '09:00',
            end: '20:00',
            timezone: 'Asia/Kolkata'
          }
        },
        aiConfig: {
          enabled: true,
          provider: 'groq',
          model: 'llama-3.3-70b-versatile',
          temperature: 0.6,
          maxTokens: 250,
          knowledgeBaseText: 'Tharo Clinic operates Mon-Sat 9am-8pm. Dr. Saachi is Chief Orthodontist. Root canal costs ₹4,500. Invisible aligners consultation is free this month.'
        }
      });
    }

    // 2. Create Sample Customers (skip if existing tenant explicitly cleared Dental to 'no_data')
    const now = new Date();
    const dentalInNoData = !isNewTenant && (tenant as any)?.demoSeedState?.dental === 'no_data';

    let cust1 = dentalInNoData ? null : await Customer.findOne({ tenantId: tenant._id, phone: '+919811122233' });
    if (!dentalInNoData && !cust1) {
      cust1 = await Customer.create({
        tenantId: tenant._id,
        name: 'Ramesh Gupta',
        whatsappName: 'Ramesh G.',
        phone: '+919811122233',
        lastChannelPhoneNumberId: '100200300',
        channelLabel: 'Main Clinic Line',
        leadStage: 'consultation_booked',
        chatStatus: 'open',
        lastMessageReceivedAt: new Date(now.getTime() - 25 * 60 * 1000), // 25 mins ago (Window OPEN)
        lastInteraction: new Date(now.getTime() - 25 * 60 * 1000),
        customFields: new Map([
          ['vertical', 'dental'],
          ['plannedTreatment', 'Invisible Aligners (Invisalign)'],
          ['toothNumber', 'Upper Arch'],
          ['treatingDoctor', 'Dr. Saachi']
        ]),
        tags: ['vip', 'aligners-lead']
      });

      // Sample chat history for Ramesh
      await Message.create([
        {
          tenantId: tenant._id,
          customerId: cust1._id,
          phoneNumberId: '100200300',
          senderType: 'customer',
          senderName: 'Ramesh Gupta',
          direction: 'inbound',
          messageType: 'text',
          status: 'received',
          content: 'Hi, I saw your ad on Instagram. Do you provide invisible braces?',
          whatsappMessageId: 'wamid_demo_001',
          createdAt: new Date(now.getTime() - 40 * 60 * 1000)
        },
        {
          tenantId: tenant._id,
          customerId: cust1._id,
          phoneNumberId: '100200300',
          senderType: 'bot',
          senderName: 'AI Receptionist',
          direction: 'outbound',
          messageType: 'text',
          status: 'delivered',
          content: 'Hello Ramesh! Yes, we specialize in US-FDA approved invisible aligners. Our senior orthodontist Dr. Saachi is available for a 3D scan consultation.',
          whatsappMessageId: 'wamid_demo_002',
          createdAt: new Date(now.getTime() - 38 * 60 * 1000)
        },
        {
          tenantId: tenant._id,
          customerId: cust1._id,
          phoneNumberId: '100200300',
          senderType: 'customer',
          senderName: 'Ramesh Gupta',
          direction: 'inbound',
          messageType: 'audio',
          status: 'received',
          content: 'Audio note: "Can I book a consultation this Saturday morning around 11 AM?"',
          transcription: 'Can I book a consultation this Saturday morning around 11 AM?',
          whatsappMessageId: 'wamid_demo_003',
          createdAt: new Date(now.getTime() - 25 * 60 * 1000)
        }
      ]);
    }

    // Customer 2: SLA Breached customer (>30 mins without agent reply)
    let cust2 = dentalInNoData ? null : await Customer.findOne({ tenantId: tenant._id, phone: '+919822233344' });
    if (!dentalInNoData && !cust2) {
      cust2 = await Customer.create({
        tenantId: tenant._id,
        name: 'Priya Sharma',
        whatsappName: 'Priya S.',
        phone: '+919822233344',
        lastChannelPhoneNumberId: '100200300',
        channelLabel: 'Main Clinic Line',
        leadStage: 'new_inquiry',
        chatStatus: 'open',
        slaBreached: true,
        lastMessageReceivedAt: new Date(now.getTime() - 48 * 60 * 1000), // 48 mins ago
        lastInteraction: new Date(now.getTime() - 48 * 60 * 1000),
        customFields: new Map([
          ['vertical', 'dental'],
          ['urgency', 'high'],
          ['plannedTreatment', 'Root Canal Treatment (RCT)']
        ]),
        tags: ['emergency-pain']
      });

      await Message.create({
        tenantId: tenant._id,
        customerId: cust2._id,
        phoneNumberId: '100200300',
        senderType: 'customer',
        senderName: 'Priya Sharma',
        direction: 'inbound',
        messageType: 'text',
        status: 'received',
        content: 'I have severe tooth pain in my lower molar. Is any doctor available today?',
        whatsappMessageId: 'wamid_demo_004',
        createdAt: new Date(now.getTime() - 48 * 60 * 1000)
      });
    }

    // Customer 3: CoEx Muted customer (staff replied from phone app)
    let cust3 = dentalInNoData ? null : await Customer.findOne({ tenantId: tenant._id, phone: '+919833344455' });
    if (!dentalInNoData && !cust3) {
      cust3 = await Customer.create({
        tenantId: tenant._id,
        name: 'Amit Verma',
        whatsappName: 'Amit V.',
        phone: '+919833344455',
        lastChannelPhoneNumberId: '100200300',
        channelLabel: 'Main Clinic Line',
        leadStage: 'treatment_active',
        chatStatus: 'open',
        botMutedUntil: new Date(now.getTime() + 38 * 60 * 1000), // 38 mins remaining
        lastMessageReceivedAt: new Date(now.getTime() - 10 * 60 * 1000),
        lastInteraction: new Date(now.getTime() - 7 * 60 * 1000),
        customFields: new Map([
          ['vertical', 'dental'],
          ['treatingDoctor', 'Dr. Mehra'],
          ['toothNumber', '#18']
        ]),
        tags: ['active-patient']
      });

      await Message.create([
        {
          tenantId: tenant._id,
          customerId: cust3._id,
          phoneNumberId: '100200300',
          senderType: 'customer',
          senderName: 'Amit Verma',
          direction: 'inbound',
          messageType: 'text',
          status: 'received',
          content: 'Sir, medicine lene ke baad pain thoda kam hai par swelling hai.',
          whatsappMessageId: 'wamid_demo_005',
          createdAt: new Date(now.getTime() - 10 * 60 * 1000)
        },
        {
          tenantId: tenant._id,
          customerId: cust3._id,
          phoneNumberId: '100200300',
          senderType: 'coex_mobile_app',
          senderName: 'Doctor (Mobile WhatsApp)',
          direction: 'outbound',
          messageType: 'text',
          status: 'sent',
          content: 'Don’t worry Amit. Continue cold compress and take the Augmentin tab. Call me directly if swelling increases.',
          whatsappMessageId: 'wamid_demo_006',
          createdAt: new Date(now.getTime() - 7 * 60 * 1000)
        }
      ]);
    }

    return res.status(200).json({
      message: 'Demo environment successfully seeded.',
      tenant: {
        id: tenant._id,
        name: tenant.name,
        slug: tenant.slug,
        channels: tenant.channels.length,
        walletBalance: tenant.wallet.balance
      },
      customersSeeded: 3
    });
  } catch (err: any) {
    console.error('[Dev Seed Error]', err);
    return res.status(500).json({ error: err.message });
  }
});

/**
 * 3. POST /api/dev/simulate-inbound
 * Injects a synthetic Meta WhatsApp webhook event directly into the pipeline without needing a live Meta webhook tunnel.
 */
devRouter.post('/simulate-inbound', async (req: Request, res: Response) => {
  const {
    fromPhone = '+919811122233',
    customerName = 'Test User',
    phoneNumberId = '100200300',
    type = 'text',
    text = 'Hello!',
    interactive,
    isEcho = false,
    transcription
  } = req.body;

  const wamid = `wamid.sim_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

  let messagePayload: any = {
    from: fromPhone.replace(/[^0-9]/g, ''),
    id: wamid,
    timestamp: Math.floor(Date.now() / 1000).toString(),
    type,
    profile: { name: customerName }
  };

  if (isEcho) {
    messagePayload.is_echo = true;
  }

  if (type === 'text') {
    messagePayload.text = { body: text };
  } else if (type === 'interactive') {
    messagePayload.interactive = interactive || {
      type: 'button_reply',
      button_reply: { id: 'btn_confirm_demo', title: text || 'Confirm Booking' }
    };
  } else if (type === 'audio') {
    messagePayload.audio = { id: `audio_mock_${Date.now()}`, mime_type: 'audio/ogg' };
  }

  const webhookPayload = {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'waba_mock_001',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              metadata: {
                display_phone_number: '+919876543210',
                phone_number_id: phoneNumberId
              },
              contacts: [{ profile: { name: customerName }, wa_id: fromPhone.replace(/[^0-9]/g, '') }],
              messages: [messagePayload]
            }
          }
        ]
      }
    ]
  };

  try {
    await processWebhookPayload(webhookPayload);
    return res.status(200).json({
      success: true,
      simulatedWamid: wamid,
      type,
      fromPhone,
      message: 'Simulated webhook event ingested and processed successfully.'
    });
  } catch (err: any) {
    console.error('[Simulation Error]', err);
    return res.status(500).json({ error: err.message });
  }
});

/**
 * 4. POST /api/dev/trigger-cron
 * Manually triggers the 1-minute serverless queue dispatcher & SLA scanner without waiting for cron-job.org.
 */
devRouter.post('/trigger-cron', async (req: Request, res: Response) => {
  // Synthesize authorization header
  req.headers.authorization = `Bearer ${process.env.CRON_SECRET || 'kernel_cron_secret_123'}`;
  return handleCronDispatch(req, res);
});

/**
 * 5. GET /api/dev/demo-seed-state
 * Returns current persisted demo dataset tier ('no_data' | 'medium' | 'large') for each of the 4 OS verticals.
 */
devRouter.get('/demo-seed-state', async (_req: Request, res: Response) => {
  try {
    const tenant = (await Tenant.findOne({ slug: 'tharo-demo' }).lean()) || (await Tenant.findOne({}).lean());
    const state = (tenant as any)?.demoSeedState || {};
    return res.status(200).json({
      success: true,
      demoSeedState: {
        dental: normalizeDemoSize(state.dental, 'medium'),
        salon: normalizeDemoSize(state.salon, 'medium'),
        developer_os: normalizeDemoSize(state.developer_os, 'medium'),
        broker_os: normalizeDemoSize(state.broker_os, 'medium')
      }
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 6. POST /api/dev/seed-all-os
 * Sequentially seeds all 4 OS verticals with distinct, OS-isolated datasets at the requested size tier.
 */
devRouter.post('/seed-all-os', async (req: Request, res: Response) => {
  try {
    const size = normalizeDemoSize(req.body?.size ?? req.query.size, 'medium');
    let tenant = await Tenant.findOne({ slug: 'tharo-demo' });
    if (!tenant) {
      tenant = await Tenant.findOne({});
    }
    if (!tenant) {
      return res.status(404).json({ success: false, error: 'Demo tenant not found. Run /api/dev/seed-demo first.' });
    }
    const tenantId = tenant._id.toString();

    const results: Record<DemoOsVertical, any> = {
      dental: await seedDentalDataset(tenantId, size, true),
      salon: await seedSalonDataset(tenantId, size, true),
      developer_os: await seedDeveloperDataset(tenantId, size, true),
      broker_os: await seedBrokerDataset(tenantId, size, true)
    };

    return res.status(201).json({
      success: true,
      size,
      results,
      message: `All 4 OS datasets reset to ${size} tier cleanly.`
    });
  } catch (err: any) {
    console.error('[DevSeedAll] Error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

export default devRouter;
