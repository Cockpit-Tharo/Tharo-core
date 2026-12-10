import crypto from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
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

function requireDemoSeedSecret(req: Request, res: Response, next: NextFunction) {
  const expected = (process.env.DEMO_SEED_SECRET || '').trim();
  if (process.env.NODE_ENV === 'production' && !expected) {
    return res.status(404).json({ error: 'Route not found.' });
  }
  if (expected) {
    const supplied = String(req.headers['x-demo-seed-secret'] || '').trim();
    if (!supplied) {
      return res.status(401).json({ error: 'Missing x-demo-seed-secret header.' });
    }
    const a = Buffer.from(supplied, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(403).json({ error: 'Invalid x-demo-seed-secret header.' });
    }
  }
  return next();
}

function requireNonProdDevRouter(_req: Request, res: Response, next: NextFunction) {
  const env = process.env.NODE_ENV;
  if (env === 'production') {
    return res.status(404).json({ error: 'Route not found.' });
  }
  if (env !== 'development' && env !== 'test' && process.env.ENABLE_DEV_ROUTER !== 'true') {
    return res.status(404).json({ error: 'Route not found.' });
  }
  return next();
}

/**
 * 1. GET /api/dev/demo-token
 * Returns a ready-to-use JWT token for the isolated `tharo-demo` workspace (protected by DEMO_SEED_SECRET).
 */
devRouter.get('/demo-token', requireDemoSeedSecret, async (_req: Request, res: Response) => {
  try {
    const tenant = await Tenant.findOne({ slug: 'tharo-demo' });
    if (!tenant) {
      return res.status(404).json({
        error: 'Demo tenant "tharo-demo" not found. Run POST /api/dev/seed-demo first.'
      });
    }

    let user =
      (await User.findOne({ tenantId: tenant._id, email: 'admin@tharo.io' })) ||
      (await User.findOne({ tenantId: tenant._id, role: 'SUPER_ADMIN' })) ||
      (await User.findOne({ email: 'admin@tharo.io' }));
    if (!user) {
      const salt = await bcrypt.genSalt(10);
      const hash = await bcrypt.hash('TharoDev123!', salt);
      user = await User.create({
        name: 'Dev SuperAdmin',
        email: 'admin@tharo.io',
        passwordHash: hash,
        role: 'SUPER_ADMIN',
        tenantId: tenant._id,
        isActive: true
      });
    } else if (!user.tenantId && user.email === 'admin@tharo.io') {
      user.tenantId = tenant._id;
      await user.save();
    }

    const effectiveTenantId = tenant._id.toString();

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
devRouter.post('/seed-demo', requireDemoSeedSecret, async (_req: Request, res: Response) => {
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
            label: process.env.META_TEST_PHONE_NUMBER_ID ? 'Meta Sandbox Test Line' : 'Main Clinic Line',
            wabaId: process.env.META_TEST_WABA_ID || 'waba_tharo_demo_001',
            phoneNumberId: process.env.META_TEST_PHONE_NUMBER_ID || '100200300',
            displayPhoneNumber: process.env.META_TEST_DISPLAY_NUMBER || '+919876543210',
            accessToken: process.env.META_TEST_ACCESS_TOKEN || 'EAADemoMetaAccessTokenForTesting123',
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
devRouter.post('/simulate-inbound', requireNonProdDevRouter, async (req: Request, res: Response) => {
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
devRouter.post('/trigger-cron', requireNonProdDevRouter, async (req: Request, res: Response) => {
  // Synthesize authorization header
  req.headers.authorization = `Bearer ${process.env.CRON_SECRET || 'kernel_cron_secret_123'}`;
  return handleCronDispatch(req, res);
});

/**
 * 5. GET /api/dev/demo-seed-state
 * Returns current persisted demo dataset tier ('no_data' | 'medium' | 'large') for each of the 4 OS verticals.
 */
devRouter.get('/demo-seed-state', requireDemoSeedSecret, async (_req: Request, res: Response) => {
  try {
    const tenant = await Tenant.findOne({ slug: 'tharo-demo' }).lean();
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
devRouter.post('/seed-all-os', requireNonProdDevRouter, async (req: Request, res: Response) => {
  try {
    const size = normalizeDemoSize(req.body?.size ?? req.query.size, 'medium');
    const tenant = await Tenant.findOne({ slug: 'tharo-demo' });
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

/**
 * 7. POST /api/dev/seed-test-suite
 * Additive sandbox seeder that upserts a live test contact (default: Himank / +919167672850)
 * across all 4 vertical systems (Clinic OS, Salon OS, Developer OS, Broker OS) and optionally syncs
 * the 24-hour customer reply window.
 */
devRouter.post('/seed-test-suite', requireNonProdDevRouter, async (req: Request, res: Response) => {
  try {
    const name = String(req.body?.name || 'Himank').trim();
    const rawPhone = String(req.body?.phone || '+919167672850').trim();
    const digits = rawPhone.replace(/[^0-9]/g, '');
    const phone = rawPhone.startsWith('+')
      ? `+${digits}`
      : digits.length === 10
      ? `+91${digits}`
      : `+${digits}`;
    const gender = (req.body?.gender || 'male') as 'male' | 'female' | 'other';
    const dob = String(req.body?.dob || '14/08/2004').trim();
    const age = Number(req.body?.age || 22);
    const syncSessionWindow = req.body?.syncSessionWindow !== false;

    const tenant = await Tenant.findOne({ slug: 'tharo-demo' });
    if (!tenant) {
      return res.status(404).json({ error: 'Demo tenant "tharo-demo" not found to seed test suite.' });
    }
    const tenantId = tenant._id.toString();

    // 1. Core CRM Customer (+ optional live 24h session window sync)
    let customer = await Customer.findOne({ tenantId: tenant._id, phone });
    if (!customer) {
      customer = await Customer.create({
        tenantId: tenant._id,
        name,
        phone,
        tags: ['sandbox_test', 'dental_patient', 'Salon Client', 'Real Estate'],
        chatStatus: 'open',
        leadStage: 'consultation_booked',
        lastInteraction: new Date(),
        ...(syncSessionWindow ? { lastMessageReceivedAt: new Date() } : {}),
        slaBreached: false,
        optOut: false,
        customFields: new Map<string, any>([
          ['gender', gender],
          ['dob', dob],
          ['age', age]
        ])
      });
    } else {
      customer.name = name;
      if (syncSessionWindow) {
        customer.lastMessageReceivedAt = new Date();
      }
      customer.lastInteraction = new Date();
      customer.optOut = false;
      const cf = customer.customFields || new Map<string, any>();
      cf.set('gender', gender);
      cf.set('dob', dob);
      cf.set('age', age);
      customer.customFields = cf;
      await customer.save();
    }

    const mongooseMod = await import('mongoose');
    const tomorrowMorning = new Date(Date.now() + 24 * 60 * 60 * 1000);
    tomorrowMorning.setHours(11, 0, 0, 0);
    const tomorrowAfternoon = new Date(Date.now() + 24 * 60 * 60 * 1000);
    tomorrowAfternoon.setHours(15, 30, 0, 0);
    const tomorrowEvening = new Date(Date.now() + 24 * 60 * 60 * 1000);
    tomorrowEvening.setHours(17, 30, 0, 0);

    // Dynamically load vertical models cleanly
    const [
      { default: DentalAppointment },
      { default: DentalInvoice },
      { default: DentalConsentForm },
      { default: SalonClient },
      { default: SalonAppointment },
      { default: SalonWaitlist },
      { default: RealEstateLead },
      { default: RealEstateSiteVisit },
      { default: RealEstateLease }
    ] = await Promise.all([
      import('../../models/dental/DentalAppointment'),
      import('../../models/dental/DentalInvoice'),
      import('../../models/dental/DentalConsentForm'),
      import('../../models/salon/SalonClient'),
      import('../../models/salon/SalonAppointment'),
      import('../../models/salon/SalonWaitlist'),
      import('../../models/real_estate/RealEstateLead'),
      import('../../models/real_estate/RealEstateSiteVisit'),
      import('../../models/real_estate/RealEstateLease')
    ]);

    // 2. Clinic OS (Dental) Test Records
    let dentalAppt = await DentalAppointment.findOne({ tenantId, patientPhone: phone, status: { $in: ['booked', 'pending', 'confirmed', 'checked_in', 'in_process'] } });
    if (!dentalAppt) {
      dentalAppt = await DentalAppointment.create({
        tenantId,
        branchId: 'branch_default',
        customerId: customer._id.toString(),
        patientName: name,
        patientPhone: phone,
        patientAge: age,
        patientGender: gender,
        doctorId: 'doc_aarav',
        doctorName: 'Dr. Aarav Mehta',
        chairId: 'chair_1',
        scheduledTime: tomorrowMorning,
        durationMinutes: 30,
        reasonForVisit: 'Dental Consultation & Scaling',
        status: 'booked',
        slotAssigned: true,
        source: 'manual',
        notes: `DOB: ${dob}`
      });
    }

    let dentalInvoice = await DentalInvoice.findOne({ tenantId, patientPhone: phone });
    if (!dentalInvoice) {
      dentalInvoice = await DentalInvoice.create({
        tenantId,
        branchId: 'branch_default',
        customerId: customer._id.toString(),
        patientName: name,
        patientPhone: phone,
        invoiceNumber: `INV-TEST-${Date.now().toString().slice(-4)}`,
        doctorId: 'doc_aarav',
        doctorName: 'Dr. Aarav Mehta',
        items: [
          {
            procedureCode: 'CONS-01',
            description: 'Dental Consultation & Ultrasonic Scaling',
            quantity: 1,
            unitPrice: 1200,
            netAmount: 1200
          }
        ],
        subtotal: 1200,
        totalAmount: 1200,
        grandTotal: 1200,
        paidAmount: 0,
        paymentStatus: 'pending'
      });
    }

    let dentalForm = await DentalConsentForm.findOne({ tenantId, patientPhone: phone });
    if (!dentalForm) {
      dentalForm = await DentalConsentForm.create({
        tenantId,
        branchId: 'branch_default',
        customerId: customer._id.toString(),
        patientName: name,
        patientPhone: phone,
        doctorName: 'Dr. Aarav Mehta',
        title: 'Dental Procedure Informed Consent',
        content:
          'I hereby consent to undergo the recommended dental examination, scaling, or restorative procedure after reviewing risks, benefits, and aftercare guidance.',
        category: 'general_intake',
        status: 'pending_signature'
      });
    }

    // 3. Salon OS Test Records
    let salonClient = await SalonClient.findOne({ tenantId, phone });
    if (!salonClient) {
      salonClient = await SalonClient.create({
        tenantId,
        name,
        phone,
        gender,
        notes: `DOB: ${dob} | Sandbox Test Profile`
      });
    }

    let salonAppt = await SalonAppointment.findOne({ tenantId, clientPhone: phone, status: { $in: ['pending', 'booked', 'confirmed', 'checked_in', 'in_chair'] } });
    if (!salonAppt) {
      salonAppt = await SalonAppointment.create({
        tenantId,
        branchId: 'main',
        clientId: salonClient._id.toString(),
        clientName: name,
        clientPhone: phone,
        serviceName: 'Precision Haircut & Styling',
        serviceCategory: 'Haircuts & Styling',
        stylistName: 'Riya Kapoor',
        chairNumber: 'Station 2',
        scheduledTime: tomorrowAfternoon,
        endTime: new Date(tomorrowAfternoon.getTime() + 45 * 60000),
        durationMinutes: 45,
        price: 799,
        status: 'booked',
        source: 'manual',
        notes: `DOB: ${dob}`
      });
    }

    let salonWaitlist = await SalonWaitlist.findOne({ tenantId, clientPhone: phone });
    if (!salonWaitlist) {
      salonWaitlist = await SalonWaitlist.create({
        tenantId,
        clientName: name,
        clientPhone: phone,
        serviceName: 'Hair Spa & Scalp Therapy',
        stylistName: 'Riya Kapoor',
        requestedDate: tomorrowAfternoon.toISOString().split('T')[0],
        preferredTime: '04:00 PM',
        status: 'Waiting'
      });
    }

    // 4. Developer OS & Broker OS (Real Estate) Test Records
    let reDeveloperLead = await RealEstateLead.findOne({ tenantId, phone, preferredType: 'Apartment' });
    if (!reDeveloperLead) {
      reDeveloperLead = await RealEstateLead.create({
        tenantId,
        name,
        phone,
        budgetMin: 25000000,
        budgetMax: 35000000,
        preferredLocations: ['Worli', 'BKC'],
        preferredType: 'Apartment',
        interestedProject: 'Skyline Elysium',
        stage: 'Site Visit Scheduled',
        source: 'Meta Ads',
        assignedAgent: 'Aarav Mehta',
        notes: `Gender: ${gender} | DOB: ${dob} | Developer OS Test Lead`
      });
    }

    let reBrokerBuyer = await RealEstateLead.findOne({ tenantId, phone, preferredType: 'Penthouse' });
    if (!reBrokerBuyer) {
      reBrokerBuyer = await RealEstateLead.create({
        tenantId,
        name,
        phone,
        budgetMin: 40000000,
        budgetMax: 55000000,
        preferredLocations: ['Bandra West', 'Pali Hill'],
        preferredType: 'Penthouse',
        interestedProject: 'Lodha Parkside Resale',
        stage: 'Contacted',
        source: 'Channel Partner',
        assignedAgent: 'Kabir Sharma',
        notes: `Gender: ${gender} | DOB: ${dob} | Broker OS Buyer Requirement`
      });
    }

    let reSiteVisit = await RealEstateSiteVisit.findOne({ tenantId, clientPhone: phone, status: { $in: ['Scheduled', 'Booked', 'Confirmed', 'On Site', 'In Chair'] } });
    if (!reSiteVisit) {
      reSiteVisit = await RealEstateSiteVisit.create({
        tenantId,
        clientName: name,
        clientPhone: phone,
        agentName: 'Aarav Mehta',
        projectNameOrProperty: 'Skyline Elysium Experience Centre',
        scheduledAt: tomorrowEvening,
        status: 'Booked',
        driverAssigned: 'Mercedes V-Class · Chauffeur #12',
        cabPickupLocation: 'BKC Main Entrance',
        notes: `DOB: ${dob}`
      });
    }

    const leaseEnd = new Date(Date.now() + 45 * 24 * 60 * 60 * 1000);
    let reLease = await RealEstateLease.findOne({ tenantId, tenantPhone: phone });
    if (!reLease) {
      reLease = await RealEstateLease.create({
        tenantId,
        leaseNumber: `LSE-TEST-${Date.now().toString().slice(-4)}`,
        propertyTitle: 'Pali Hill Terrace Residence #402',
        ownerName: 'Rohan Malhotra',
        tenantName: name,
        tenantPhone: phone,
        monthlyRent: 135000,
        securityDeposit: 500000,
        escalationPercent: 7,
        leaseStartDate: new Date(Date.now() - 320 * 24 * 60 * 60 * 1000),
        leaseEndDate: leaseEnd,
        nextRentDueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        status: 'Active'
      });
    }

    void mongooseMod;

    return res.status(200).json({
      success: true,
      profile: { name, phone, gender, dob, age, syncSessionWindow },
      tenantId,
      customerId: customer._id.toString(),
      records: {
        dental: { appointmentId: dentalAppt._id, invoiceId: dentalInvoice._id, consentFormId: dentalForm._id },
        salon: { clientId: salonClient._id, appointmentId: salonAppt._id, waitlistId: salonWaitlist._id },
        developerAndBroker: {
          developerLeadId: reDeveloperLead._id,
          brokerLeadId: reBrokerBuyer._id,
          siteVisitId: reSiteVisit._id,
          leaseId: reLease._id
        }
      }
    });
  } catch (err: any) {
    console.error('[Dev Test Suite Seed Error]', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

export default devRouter;
