import http from 'http';
import express from 'express';
import axios from 'axios';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Customer from '../core/messaging/Customer';
import Workflow from '../core/automation/Workflow';
import WorkflowRun from '../core/automation/WorkflowRun';
import workflowRouter from '../core/automation/workflowRouter';
import { signAccessToken } from '../core/auth/authService';
import { triggerWorkflowsForEvent } from '../core/automation/workflowEngine';
import { validateWorkflowGraph } from '../core/automation/workflowValidator';

async function runTests() {
  console.log('=== STARTING AUTOMATE UPGRADES TEST SUITE ===\n');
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
  let apiServer: http.Server | null = null;

  try {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    console.log('Connected to In-Memory MongoDB.\n');

    const tenant = await Tenant.create({
      name: 'Automate Upgrades Salon',
      slug: 'automate-upgrades-test',
      vertical: 'salon',
      settings: {
        leadRoundRobinCursor: 0,
        businessHours: { start: '09:00', end: '20:00', timezone: 'Asia/Kolkata' },
      },
    });

    const adminUser = await User.create({
      tenantId: tenant._id,
      email: 'admin-auto@test.local',
      passwordHash: 'hashed',
      name: 'Admin One',
      role: 'TENANT_ADMIN',
      isActive: true,
    });

    const agentA = await User.create({
      tenantId: tenant._id,
      email: 'agent-a@test.local',
      passwordHash: 'hashed',
      name: 'Agent Alpha',
      role: 'AGENT',
      isActive: true,
    });

    const cust1 = await Customer.create({
      tenantId: tenant._id,
      name: 'Kavya Nair',
      phone: '919876500111',
      tags: [],
    });

    const cust2 = await Customer.create({
      tenantId: tenant._id,
      name: 'Rohan Mehta',
      phone: '919876500222',
      tags: [],
    });

    // 1. Validation tests (time_of_day & assign_agent)
    console.log('--- 1. Pre-flight Validator Checks ---');
    const badTimeRes = validateWorkflowGraph(
      [
        {
          id: 'n_c',
          type: 'condition',
          category: 'logic',
          label: 'Bad Time Window',
          x: 0,
          y: 0,
          config: { conditionRule: 'time_of_day', startTime: '99', endTime: '09:00', timezone: 'Asia/Kolkata' },
        },
      ],
      []
    );
    assert(!badTimeRes.valid && badTimeRes.errors[0]?.code === 'INVALID_TIME_WINDOW', 'Validator catches malformed time_of_day HH:MM');

    const badTzRes = validateWorkflowGraph(
      [
        {
          id: 'n_c2',
          type: 'condition',
          category: 'logic',
          label: 'Bad TZ',
          x: 0,
          y: 0,
          config: { conditionRule: 'time_of_day', startTime: '18:00', endTime: '09:00', timezone: 'Mars/Olympus' },
        },
      ],
      []
    );
    assert(!badTzRes.valid && badTzRes.errors[0]?.code === 'INVALID_TIMEZONE', 'Validator catches invalid IANA timezone');

    const badAssignRes = validateWorkflowGraph(
      [
        {
          id: 'n_a1',
          type: 'assign_agent',
          category: 'crm',
          label: 'Empty Assign',
          x: 0,
          y: 0,
          config: { assignMode: 'specific', assignedTo: '', chatQueue: '' },
        },
      ],
      []
    );
    assert(!badAssignRes.valid && badAssignRes.errors[0]?.code === 'MISSING_ASSIGN_TARGET', 'Validator catches empty specific assign_agent');

    const rrValidRes = validateWorkflowGraph(
      [
        {
          id: 'n_a2',
          type: 'assign_agent',
          category: 'crm',
          label: 'RR Assign',
          x: 0,
          y: 0,
          config: { assignMode: 'round_robin' },
        },
      ],
      []
    );
    assert(rrValidRes.valid, 'Round-Robin assign_agent passes pre-flight validation without explicit user ID');

    // 2. API Pre-flight gate on POST /api/workflows when enabled: true
    console.log('\n--- 2. POST /api/workflows Pre-Flight Activation Gate ---');
    const app = express();
    app.use(express.json());
    app.use('/api/workflows', workflowRouter);
    apiServer = http.createServer(app);
    await new Promise<void>((resolve) => apiServer!.listen(0, '127.0.0.1', resolve));
    const addr = apiServer.address() as { port: number };
    const apiBase = `http://127.0.0.1:${addr.port}/api/workflows`;
    const adminToken = signAccessToken({
      userId: adminUser._id.toString(),
      tenantId: tenant._id.toString(),
      role: 'TENANT_ADMIN',
      email: adminUser.email,
    });

    let postRejected = false;
    try {
      await axios.post(
        apiBase,
        {
          name: 'Invalid Active Flow',
          enabled: true,
          nodes: [
            {
              id: 'n1',
              type: 'trigger_keyword',
              category: 'trigger',
              label: 'Keyword Trigger',
              x: 0,
              y: 0,
              config: { keywords: '' },
            },
          ],
          edges: [],
        },
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
    } catch (err: any) {
      postRejected = err?.response?.status === 400 && err?.response?.data?.validation?.errors?.length > 0;
    }
    assert(postRejected, 'POST /api/workflows blocks enabled=true when validation fails with HTTP 400');

    // 3. trigger_keyword whole-word matching ('word')
    console.log('\n--- 3. Whole-Word Match, New Triggers, time_of_day & Round-Robin Assign ---');
    await Workflow.create({
      tenantId: tenant._id,
      name: 'Whole Word Hi -> Add Tag',
      enabled: true,
      triggerType: 'keyword_match',
      nodes: [
        {
          id: 'tr_w',
          type: 'trigger_keyword',
          category: 'trigger',
          label: 'Keyword Match',
          x: 0,
          y: 0,
          config: { keywords: 'hi', matchMode: 'word' },
        },
        {
          id: 'act_w',
          type: 'add_tag',
          category: 'crm',
          label: 'Tag Greeted',
          x: 200,
          y: 0,
          config: { tagName: 'greeted-word' },
        },
      ],
      edges: [{ id: 'e_w1', source: 'tr_w', target: 'act_w', sourceHandle: 'default' }],
    });

    const partialFalseCount = await triggerWorkflowsForEvent(tenant._id.toString(), 'keyword_match', cust1, {
      incomingText: 'shipping update please',
    });
    assert(partialFalseCount === 0, 'matchMode="word" ignores "hi" inside "shipping"');

    const exactWordCount = await triggerWorkflowsForEvent(tenant._id.toString(), 'keyword_match', cust1, {
      incomingText: 'Hi, I need salon timing',
    });
    const refreshedCust1Word = await Customer.findById(cust1._id).lean();
    assert(
      exactWordCount === 1 && Boolean(refreshedCust1Word?.tags?.includes('greeted-word')),
      'matchMode="word" fires on standalone "Hi" and applies CRM tag'
    );

    // 4. trigger_interactive_reply
    await Workflow.create({
      tenantId: tenant._id,
      name: 'Button Reply -> Tag',
      enabled: true,
      triggerType: 'interactive_reply',
      nodes: [
        {
          id: 'tr_btn',
          type: 'trigger_interactive_reply',
          category: 'trigger',
          label: 'Button Reply',
          x: 0,
          y: 0,
          config: { replyIds: 'btn_pricing, btn_book' },
        },
        {
          id: 'act_btn',
          type: 'add_tag',
          category: 'crm',
          label: 'Tag Pricing',
          x: 200,
          y: 0,
          config: { tagName: 'btn-pricing-tapped' },
        },
      ],
      edges: [{ id: 'e_b1', source: 'tr_btn', target: 'act_btn', sourceHandle: 'default' }],
    });

    const wrongBtnCount = await triggerWorkflowsForEvent(tenant._id.toString(), 'interactive_reply', cust1, {
      interactiveId: 'btn_unrelated',
    });
    assert(wrongBtnCount === 0, 'trigger_interactive_reply ignores unmatched button IDs');

    const matchBtnCount = await triggerWorkflowsForEvent(tenant._id.toString(), 'interactive_reply', cust1, {
      interactiveId: 'btn_pricing',
    });
    const refreshedCust1Btn = await Customer.findById(cust1._id).lean();
    assert(
      matchBtnCount === 1 && Boolean(refreshedCust1Btn?.tags?.includes('btn-pricing-tapped')),
      'trigger_interactive_reply matches expected button ID cleanly'
    );

    // 5. trigger_new_contact + Round-Robin assign_agent + time_of_day condition
    await Workflow.create({
      tenantId: tenant._id,
      name: 'New Contact -> Time Check -> RR Assign',
      enabled: true,
      triggerType: 'new_contact_created',
      nodes: [
        {
          id: 'tr_nc',
          type: 'trigger_new_contact',
          category: 'trigger',
          label: 'New Contact',
          x: 0,
          y: 0,
          config: { sourceChannel: 'manual' },
        },
        {
          id: 'cond_tod',
          type: 'condition',
          category: 'logic',
          label: 'All Day Window',
          x: 200,
          y: 0,
          config: { conditionRule: 'time_of_day', startTime: '00:00', endTime: '23:59', timezone: 'Asia/Kolkata' },
        },
        {
          id: 'act_rr',
          type: 'assign_agent',
          category: 'crm',
          label: 'RR Assign',
          x: 400,
          y: 0,
          config: { assignMode: 'round_robin', chatQueue: 'sales_desk' },
        },
      ],
      edges: [
        { id: 'e_n1', source: 'tr_nc', target: 'cond_tod', sourceHandle: 'default' },
        { id: 'e_n2', source: 'cond_tod', target: 'act_rr', sourceHandle: 'true' },
      ],
    });

    const newContactRes = await triggerWorkflowsForEvent(tenant._id.toString(), 'new_contact_created', cust2, {
      sourceChannel: 'manual',
    });
    const refreshedCust2 = await Customer.findById(cust2._id).lean();
    assert(
      newContactRes === 1 &&
        refreshedCust2?.chatQueue === 'sales_desk' &&
        (String(refreshedCust2?.assignedTo) === adminUser._id.toString() ||
          String(refreshedCust2?.assignedTo) === agentA._id.toString()),
      'trigger_new_contact + time_of_day true branch + assign_agent round_robin assigns active staff'
    );

    // 6. trigger_conversation_assigned
    await Workflow.create({
      tenantId: tenant._id,
      name: 'On Assign -> Tag Assigned',
      enabled: true,
      triggerType: 'conversation_assigned',
      nodes: [
        {
          id: 'tr_ca',
          type: 'trigger_conversation_assigned',
          category: 'trigger',
          label: 'Assigned',
          x: 0,
          y: 0,
          config: {},
        },
        {
          id: 'act_ca',
          type: 'add_tag',
          category: 'crm',
          label: 'Tag Assigned',
          x: 200,
          y: 0,
          config: { tagName: 'agent-assigned' },
        },
      ],
      edges: [{ id: 'e_ca1', source: 'tr_ca', target: 'act_ca', sourceHandle: 'default' }],
    });

    const caCount = await triggerWorkflowsForEvent(tenant._id.toString(), 'conversation_assigned', cust2, {
      assignedTo: agentA._id.toString(),
    });
    const refreshedCust2AfterCa = await Customer.findById(cust2._id).lean();
    assert(
      caCount === 1 && Boolean(refreshedCust2AfterCa?.tags?.includes('agent-assigned')),
      'trigger_conversation_assigned fires cleanly on agent assignment'
    );

    const runCount = await WorkflowRun.countDocuments({ tenantId: tenant._id });
    assert(runCount >= 4, `Recorded ${runCount} WorkflowRun audit records cleanly`);

    console.log(`\n=== TEST SUITE FINISHED: ${passed} PASSED, ${failed} FAILED ===`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await new Promise<void>((resolve) => (apiServer ? apiServer.close(() => resolve()) : resolve()));
    await mongoose.disconnect().catch(() => {});
    if (mongod) await mongod.stop();
  }
}

runTests().catch((err) => {
  console.error('Fatal automation upgrades test error:', err);
  process.exit(1);
});
