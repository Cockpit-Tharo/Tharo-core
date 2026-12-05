import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import SavedInboxView from '../core/messaging/SavedInboxView';
import UnmaskAuditLog from '../core/logging/UnmaskAuditLog';
import BroadcastGroup from '../core/campaign/BroadcastGroup';
import BroadcastCampaign from '../core/campaign/BroadcastCampaign';
import MetaTemplate from '../core/templates/MetaTemplate';
import CustomEvent from '../core/automation/CustomEvent';
import Workflow from '../core/automation/Workflow';
import WorkflowRun from '../core/automation/WorkflowRun';
import { redactSensitiveText } from '../core/messaging/leadRoutingService';
import { validateLocationPayload } from '../core/messaging/mediaAndTypingHelper';
import {
  createBroadcastGroup,
  resolveAudience,
  createCampaign,
  approveCampaign,
  rejectCampaign,
  personalizeParams,
  getTemplateCategoryRateInr,
} from '../core/campaign/broadcastService';
import {
  fireCustomEvent,
  simulateWorkflowGraph,
} from '../core/automation/workflowEngine';
import {
  generateMagicReplies,
  generateChatAiSummary,
  polishAgentDraft,
} from '../core/ai/aiCopilotService';
import {
  CreditExhaustedError,
  ensureTenantCreditWalletsInitialized,
} from '../core/wallet/walletService';

async function runTests() {
  console.log('=== STARTING DOUBLETICK SYNC INTEGRATION TEST SUITE ===\n');
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, msg: string) => {
    if (condition) {
      console.log(`  [PASS]: ${msg}`);
      passed++;
    } else {
      console.error(`  [FAIL]: ${msg}`);
      failed++;
    }
  };

  let mongod: MongoMemoryServer | null = null;
  try {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    console.log('Connected to In-Memory MongoDB.\n');

    // 1. Setup Tenant, Users, MetaTemplate & Customers
    const tenant = await Tenant.create({
      name: 'Aura Sync Studio',
      slug: `aura-sync-${Date.now()}`,
      activeVertical: 'salon',
      ownerEmail: 'owner@aurasync.test',
      channels: [
        {
          channelId: 'ch_main_1',
          phoneNumberId: '100200300400',
          displayPhoneNumber: '+919900112233',
          wabaId: 'waba_999',
          accessToken: 'mock_token_dev',
          label: 'Main Salon Desk',
          isDefault: true,
          status: 'CONNECTED',
          webhookVerifyToken: 'verify_test',
        },
      ],
      settings: {
        campaignRequireApproval: true,
        businessHours: {
          timezone: 'Asia/Kolkata',
          start: '09:00',
          end: '21:00',
        },
      },
      widgetConfig: {
        enabled: true,
        accentColor: '#0f766e',
        welcomeText: 'Chat with Aura Salon!',
        position: 'bottom-right',
      },
    });
    await ensureTenantCreditWalletsInitialized(tenant._id);

    const adminUser = await User.create({
      tenantId: tenant._id,
      name: 'Owner Admin',
      email: 'admin@aurasync.test',
      passwordHash: 'hash',
      role: 'TENANT_ADMIN',
    });

    const agentUser = await User.create({
      tenantId: tenant._id,
      name: 'Desk Agent',
      email: 'agent@aurasync.test',
      passwordHash: 'hash',
      role: 'AGENT',
    });

    await MetaTemplate.create({
      tenantId: tenant._id,
      metaTemplateId: 'meta_tpl_999',
      wabaId: 'waba_999',
      name: 'salon_offer_util',
      language: 'en',
      category: 'UTILITY',
      status: 'APPROVED',
      bodyText: 'Hi {{1}} from {{2}}!',
      bodyVariableCount: 2,
      components: [{ type: 'BODY', text: 'Hi {{1}} from {{2}}!' }],
    });

    const custWeb = await Customer.create({
      tenantId: tenant._id,
      name: 'Riya Sharma',
      phone: '+919876500001',
      sourceChannel: 'web',
      leadStage: 'qualified',
      tags: ['VIP'],
      customFields: new Map([
        ['city', 'Pune'],
        ['tier', 'Gold'],
      ]),
      assignedTo: agentUser._id,
    });

    const custWa = await Customer.create({
      tenantId: tenant._id,
      name: 'Arjun Verma',
      phone: '+919876500002',
      sourceChannel: 'whatsapp',
      leadStage: 'new_lead',
      tags: ['OldTag'],
      customFields: new Map([['city', 'Mumbai']]),
    });

    assert(custWeb.sourceChannel === 'web', 'Customer accepts sourceChannel: "web" for widget capture');

    // 2. PII Redaction & Unmask Audit Log + Saved Inbox Views
    const samplePii = 'My Aadhaar is 4234 5678 9012, PAN is ABCDE1234F, bank acct 12345678901234.';
    const red = redactSensitiveText(samplePii);
    assert(
      !red.redacted.includes('4234 5678 9012') &&
        !red.redacted.includes('ABCDE1234F') &&
        !red.redacted.includes('12345678901234') &&
        red.maskedCount >= 3,
      'Zero-AI regex PII redactor masks Aadhaar, PAN, and bank account numbers'
    );

    const logEntry = await UnmaskAuditLog.create({
      tenantId: tenant._id,
      userId: agentUser._id,
      userName: agentUser.name,
      customerId: custWeb._id,
      fieldType: 'message',
      reason: 'Verify KYC before invoice',
      ip: '127.0.0.1',
    });
    assert(Boolean(logEntry._id), 'UnmaskAuditLog persists audit trail record');

    const savedView = await SavedInboxView.create({
      tenantId: tenant._id,
      name: 'Pune Qualified VIPs',
      filters: { selectedLabel: 'VIP', ownershipFilter: 'all' },
      isShared: true,
      createdBy: adminUser._id,
    });
    assert(savedView.name === 'Pune Qualified VIPs', 'SavedInboxView persists shared filter preset');

    // 3. Location Validation
    const locOk = validateLocationPayload({ latitude: 18.5204, longitude: 73.8567, name: 'Studio' });
    assert(locOk.latitude === 18.5204 && locOk.name === 'Studio', 'validateLocationPayload accepts valid coords');
    let locRejected = false;
    try {
      validateLocationPayload({ latitude: 190, longitude: 73 });
    } catch {
      locRejected = true;
    }
    assert(locRejected, 'validateLocationPayload rejects out-of-range latitude');

    // 4. Broadcast Groups (Static + Dynamic Rules) & Category Pricing
    const staticGroup = await createBroadcastGroup(tenant._id.toString(), {
      name: 'Static Launch Cohort',
      type: 'static',
      customerIds: [custWeb._id.toString()],
      createdBy: adminUser._id.toString(),
    });
    const dynamicGroup = await createBroadcastGroup(tenant._id.toString(), {
      name: 'Pune Qualified Leads',
      type: 'dynamic',
      dynamicRules: {
        match: 'all',
        conditions: [
          { field: 'city', operator: 'equals', value: 'Pune' },
          { field: 'leadStage', operator: 'equals', value: 'qualified' },
        ],
      },
      createdBy: adminUser._id.toString(),
    });

    const staticAudience = await resolveAudience(tenant._id.toString(), {
      excludeOptedOut: true,
      broadcastGroupId: String(staticGroup._id),
    });
    const dynamicAudience = await resolveAudience(tenant._id.toString(), {
      excludeOptedOut: true,
      broadcastGroupId: String(dynamicGroup._id),
    });
    assert(
      staticAudience.length === 1 && String(staticAudience[0].customerId) === custWeb._id.toString(),
      'Static BroadcastGroup resolves exact member IDs'
    );
    assert(
      dynamicAudience.length === 1 && String(dynamicAudience[0].customerId) === custWeb._id.toString(),
      'Dynamic BroadcastGroup evaluates customFields.city & leadStage rules'
    );

    const renderedParams = personalizeParams(['{{first_name}}', '{{customFields.tier}}'], custWeb);
    assert(
      renderedParams[0] === 'Riya' && renderedParams[1] === 'Gold',
      'personalizeParams interpolates custom fields & first_name'
    );
    assert(
      getTemplateCategoryRateInr('UTILITY') === 0.4 && getTemplateCategoryRateInr('MARKETING') === 0.85,
      'Category pricing matches Utility 0.40 / Marketing 0.85 INR'
    );

    // 5. Campaign Maker-Checker Workflow
    const agentCampaign = await createCampaign({
      tenantId: tenant._id.toString(),
      createdBy: agentUser._id.toString(),
      creatorRole: 'AGENT',
      name: 'Agent Promo Needs Approval',
      templateName: 'salon_offer_util',
      templateLanguage: 'en',
      broadcastGroupId: String(dynamicGroup._id),
      segmentFilters: { excludeOptedOut: true, broadcastGroupId: String(dynamicGroup._id) },
      scheduledAt: new Date(Date.now() + 60_000),
    });
    assert(
      agentCampaign.status === 'pending_approval',
      'Maker-Checker holds AGENT-submitted campaign in pending_approval'
    );

    const rejectedCamp = await rejectCampaign(
      String(agentCampaign._id),
      tenant._id.toString(),
      adminUser._id.toString(),
      'Adjust copy first'
    );
    assert(rejectedCamp.status === 'rejected', 'Admin rejectCampaign marks status rejected');

    const agentCampaign2 = await createCampaign({
      tenantId: tenant._id.toString(),
      createdBy: agentUser._id.toString(),
      creatorRole: 'AGENT',
      name: 'Agent Promo Approved',
      templateName: 'salon_offer_util',
      templateLanguage: 'en',
      broadcastGroupId: String(staticGroup._id),
      segmentFilters: { excludeOptedOut: true, broadcastGroupId: String(staticGroup._id) },
      scheduledAt: new Date(Date.now() + 60_000),
    });
    const approvedCamp = await approveCampaign(
      String(agentCampaign2._id),
      tenant._id.toString(),
      adminUser._id.toString()
    );
    assert(
      approvedCamp.status === 'scheduled' || approvedCamp.status === 'completed' || approvedCamp.status === 'running',
      'Admin approveCampaign transitions pending_approval -> active scheduled dispatch'
    );

    // 6. Custom Events + Bot Studio Nodes (remove_tag, update_custom_field, add_to_broadcast_group, close_conversation)
    const customEvt = await CustomEvent.create({
      tenantId: tenant._id,
      name: 'Consultation Completed',
      key: 'consultation_completed',
      description: 'Fires when consultation wraps up',
    });
    assert(customEvt.key === 'consultation_completed', 'CustomEvent schema creates unique event key');

    const wf = await Workflow.create({
      tenantId: tenant._id,
      name: 'Post-Consult Lifecycle Bot',
      triggerType: 'custom_event',
      triggerConfig: { customEventKey: 'consultation_completed' },
      enabled: true,
      nodes: [
        { id: 't1', type: 'trigger_custom_event', category: 'trigger', x: 0, y: 0, label: 'Trigger', config: { customEventKey: 'consultation_completed' } },
        { id: 'n1', type: 'remove_tag', category: 'crm', x: 150, y: 0, label: 'Remove OldTag', config: { tag: 'OldTag' } },
        { id: 'n2', type: 'update_custom_field', category: 'crm', x: 300, y: 0, label: 'Set Followup', config: { fieldKey: 'followupStatus', fieldValue: 'completed' } },
        { id: 'n3', type: 'add_to_broadcast_group', category: 'crm', x: 450, y: 0, label: 'Add Group', config: { broadcastGroupId: String(staticGroup._id) } },
        { id: 'n4', type: 'close_conversation', category: 'crm', x: 600, y: 0, label: 'Close Chat', config: {} },
      ],
      edges: [
        { id: 'e1', source: 't1', target: 'n1' },
        { id: 'e2', source: 'n1', target: 'n2' },
        { id: 'e3', source: 'n2', target: 'n3' },
        { id: 'e4', source: 'n3', target: 'n4' },
      ],
    });

    const fireRes = await fireCustomEvent(tenant._id.toString(), 'consultation_completed', {
      customerId: custWa._id.toString(),
      properties: { doctor: 'Dr. Shah' },
    });
    // Wait briefly for async execution step writes
    await new Promise((r) => setTimeout(r, 250));
    const updatedWa = await Customer.findById(custWa._id).lean();
    const updatedStaticGroup = await BroadcastGroup.findById(staticGroup._id).lean();
    const wfRunCount = await WorkflowRun.countDocuments({ workflowId: wf._id });
    assert(fireRes.workflowsTriggered === 1 && wfRunCount >= 1, 'fireCustomEvent triggers matching custom_event workflow');
    assert(!updatedWa?.tags.includes('OldTag'), 'Workflow remove_tag node removes OldTag');
    assert(
      updatedWa?.customFields instanceof Map
        ? updatedWa.customFields.get('followupStatus') === 'completed'
        : (updatedWa?.customFields as any)?.followupStatus === 'completed',
      'Workflow update_custom_field sets customFields.followupStatus'
    );
    assert(
      (updatedStaticGroup?.customerIds || []).some((id: any) => String(id) === custWa._id.toString()),
      'Workflow add_to_broadcast_group appends contact to static list'
    );
    assert(updatedWa?.chatStatus === 'resolved', 'Workflow close_conversation resolves chatStatus');

    // 7. Bot Studio webhook_http vars downstream simulation
    const sim = simulateWorkflowGraph(
      [
        { id: 's1', type: 'trigger_first_message', category: 'trigger', x: 0, y: 0, label: 'Start', config: {} },
        { id: 's2', type: 'webhook_http', category: 'connectors', x: 200, y: 0, label: 'Call API', config: { url: 'https://api.example.com/status', responseVariable: 'crmApi' } },
        { id: 's3', type: 'send_text', category: 'messaging', x: 400, y: 0, label: 'Reply', config: { message: 'CRM check: {{vars.crmApi.status}}' } },
      ],
      [
        { id: 'se1', source: 's1', target: 's2' },
        { id: 'se2', source: 's2', target: 's3' },
      ],
      { sampleName: 'Riya' }
    );
    assert(
      sim.steps.length === 3 && sim.chatPreview.some((m) => m.text.includes('CRM check: ok')),
      'simulateWorkflowGraph simulates webhook_http downstream variable interpolation'
    );

    // 8. Zero-Token Deterministic Default vs Pipo-Gated On-Demand AI Summary & Polish
    await Message.create({
      tenantId: tenant._id,
      customerId: custWeb._id,
      direction: 'inbound',
      senderType: 'customer',
      messageType: 'text',
      status: 'received',
      content: 'Hi, do you have a haircut slot available tomorrow evening?',
    });

    const beforeTenant = await Tenant.findById(tenant._id).lean();
    const beforeCredits = beforeTenant?.pipoCredits?.monthlyRemaining || 0;

    const detMagic = await generateMagicReplies({
      tenant,
      customer: custWeb,
      mode: 'deterministic',
    });
    const afterDetTenant = await Tenant.findById(tenant._id).lean();
    assert(
      detMagic.provider === 'deterministic' &&
        detMagic.creditsCharged === 0 &&
        afterDetTenant?.pipoCredits?.monthlyRemaining === beforeCredits,
      'Default generateMagicReplies consumes ZERO Pipo credits'
    );

    const summaryRes = await generateChatAiSummary({
      tenantId: tenant._id.toString(),
      userId: agentUser._id.toString(),
      customerId: custWeb._id.toString(),
    });
    const polishRes = await polishAgentDraft({
      tenantId: tenant._id.toString(),
      userId: agentUser._id.toString(),
      customerId: custWeb._id.toString(),
      draft: 'hi pls send payment asap thx',
      tone: 'professional',
    });
    const afterPipoTenant = await Tenant.findById(tenant._id).lean();
    assert(
      summaryRes.creditsUsed >= 1 &&
        Boolean(summaryRes.overview) &&
        polishRes.creditsUsed >= 1 &&
        polishRes.polishedDraft.toLowerCase().includes('please'),
      'On-demand generateChatAiSummary and polishAgentDraft debit credits cleanly and return structured outputs'
    );
    assert(
      (afterPipoTenant?.pipoCredits?.monthlyRemaining || 0) < beforeCredits,
      'Pipo wallet balance decreases only on explicit summary/polish invocation'
    );

    // Verify 402 CreditExhaustedError when wallet depleted
    await Tenant.updateOne(
      { _id: tenant._id },
      { $set: { 'pipoCredits.monthlyRemaining': 0, 'pipoCredits.topUpBalance': 0 } }
    );
    let threwCreditExhausted = false;
    try {
      await generateChatAiSummary({
        tenantId: tenant._id.toString(),
        userId: agentUser._id.toString(),
        customerId: custWeb._id.toString(),
      });
    } catch (err: any) {
      threwCreditExhausted = err instanceof CreditExhaustedError || err?.statusCode === 402;
    }
    assert(threwCreditExhausted, 'On-demand Pipo AI summary throws CreditExhaustedError (402) when credits are 0');

    console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
    if (failed > 0) process.exitCode = 1;
  } catch (err) {
    console.error('Fatal test suite error:', err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect().catch(() => {});
    if (mongod) await mongod.stop().catch(() => {});
  }
}

void runTests();
