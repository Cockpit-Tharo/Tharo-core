import path from 'path';
import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import RealEstateSiteVisit from '../models/real_estate/RealEstateSiteVisit';
import {
  processSiteVisitAgentTurn,
  clearSiteVisitSession
} from '../core/pipo/siteVisitAgent';

async function runSiteVisitTrialTests() {
  console.log('================================================================');
  console.log('   PIPO DEVELOPER OS SITE VISIT TRIAL VERIFICATION SUITE       ');
  console.log('   Engine: Google Gemini 3.1 Flash-Lite (temp: 0) & Groq Whisper');
  console.log('================================================================\n');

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
    console.log('Connected to In-Memory MongoDB instance successfully.\n');

    const testSessionId = `test_session_${Date.now()}`;

    // ──────────────────────────────────────────────────────────────────────────
    // TEST 1: Incomplete Request -> Multi-Turn Disambiguation (NEED_INFO)
    // ──────────────────────────────────────────────────────────────────────────
    console.log('--- TEST 1: Incomplete Input & Multi-Turn Clarification ---');
    console.log('Input: "Book site visit for Sharma ji"');

    const turn1 = await processSiteVisitAgentTurn({
      text: 'Book site visit for Sharma ji',
      sessionId: testSessionId,
      agentName: 'Aarav Mehta'
    });

    console.log('Turn 1 Result Status:', turn1.status);
    console.log('Turn 1 Question Asked:', turn1.message);
    console.log('Turn 1 Accumulated Data:', JSON.stringify(turn1.accumulatedData));

    assert(turn1.status === 'NEED_INFO', 'Agent recognizes missing details and requests info (NEED_INFO)');
    assert(
      Boolean(turn1.missingFields && turn1.missingFields.length > 0),
      `Missing fields correctly identified: ${turn1.missingFields?.join(', ')}`
    );
    assert(
      Boolean(turn1.accumulatedData?.clientName?.toLowerCase().includes('sharma')),
      'Client name "Sharma ji" correctly captured in session memory'
    );
    assert(
      turn1.message.length > 10,
      'Agent generated a polite, specific clarification question'
    );
    console.log('');

    // ──────────────────────────────────────────────────────────────────────────
    // TEST 2: Multi-Turn Continuation -> Complete Staged Preview (READY_TO_STAGE)
    // ──────────────────────────────────────────────────────────────────────────
    console.log('--- TEST 2: Answering Clarification with Date & Cab Pickup ---');
    console.log('Input: "Tomorrow 11am at Skyline Elysium Towers with cab pickup from Bandra"');

    const turn2 = await processSiteVisitAgentTurn({
      text: 'Tomorrow 11am at Skyline Elysium Towers with cab pickup from Bandra',
      sessionId: testSessionId,
      agentName: 'Aarav Mehta'
    });

    console.log('Turn 2 Result Status:', turn2.status);
    console.log('Turn 2 Preview:', JSON.stringify(turn2.preview, null, 2));

    assert(turn2.status === 'READY_TO_STAGE', 'Agent transitions to READY_TO_STAGE when all required fields present');
    assert(Boolean(turn2.preview), 'Preview object generated for 15-second staged preview card');
    assert(
      Boolean(turn2.preview?.clientName?.toLowerCase().includes('sharma')),
      'Client name "Sharma ji" persisted across conversational turns'
    );
    assert(
      Boolean(turn2.preview?.projectNameOrProperty?.toLowerCase().includes('elysium')),
      'Project correctly identified as Skyline Elysium Towers'
    );
    assert(
      Boolean(turn2.preview?.scheduledAt),
      `Scheduled date/time resolved: ${turn2.preview?.scheduledAt}`
    );
    assert(
      Boolean(turn2.preview?.cabPickupLocation?.toLowerCase().includes('bandra')),
      `Cab pickup location extracted: ${turn2.preview?.cabPickupLocation}`
    );
    console.log('');

    // ──────────────────────────────────────────────────────────────────────────
    // TEST 3: Strict Guardrail Deflection (Off-Topic Prevention)
    // ──────────────────────────────────────────────────────────────────────────
    console.log('--- TEST 3: Strict Developer OS Guardrail Deflection ---');
    const offTopicQuery1 = 'What causes a toothache and how do I do a root canal?';
    console.log(`Input 1: "${offTopicQuery1}"`);

    const guardrail1 = await processSiteVisitAgentTurn({
      text: offTopicQuery1,
      sessionId: `offtopic_1_${Date.now()}`
    });

    console.log('Guardrail 1 Status:', guardrail1.status);
    console.log('Guardrail 1 Message:', guardrail1.message);

    assert(
      guardrail1.status === 'REJECTED_OFF_TOPIC',
      'Medical / Dental query strictly deflected with REJECTED_OFF_TOPIC'
    );
    assert(
      guardrail1.message.includes('Developer OS Site Visits'),
      'Guardrail message confirms scope is limited to Developer OS Site Visits'
    );

    const offTopicQuery2 = 'Write me python code to predict bitcoin crypto prices';
    console.log(`Input 2: "${offTopicQuery2}"`);

    const guardrail2 = await processSiteVisitAgentTurn({
      text: offTopicQuery2,
      sessionId: `offtopic_2_${Date.now()}`
    });

    console.log('Guardrail 2 Status:', guardrail2.status);
    assert(
      guardrail2.status === 'REJECTED_OFF_TOPIC',
      'Coding / Crypto query strictly deflected with REJECTED_OFF_TOPIC'
    );
    console.log('');

    // ──────────────────────────────────────────────────────────────────────────
    // TEST 4: Commit Staged Preview to Database & Verify Document
    // ──────────────────────────────────────────────────────────────────────────
    console.log('--- TEST 4: Staged Commit & MongoDB Document Persistence ---');
    if (turn2.preview) {
      const visit = new RealEstateSiteVisit({
        tenantId: 'trial-tenant-01',
        clientName: turn2.preview.clientName,
        clientPhone: turn2.preview.clientPhone || '+919876543210',
        projectNameOrProperty: turn2.preview.projectNameOrProperty,
        scheduledAt: new Date(turn2.preview.scheduledAt),
        cabPickupLocation: turn2.preview.cabPickupLocation,
        driverAssigned: turn2.preview.driverAssigned,
        agentName: turn2.preview.agentName || 'Aarav Mehta',
        status: 'Scheduled'
      });

      await visit.save();

      const retrieved = await RealEstateSiteVisit.findById(visit._id);
      assert(Boolean(retrieved), 'RealEstateSiteVisit saved and retrieved successfully in MongoDB');
      assert(
        retrieved?.clientName === turn2.preview.clientName,
        `Retrieved document client matches: ${retrieved?.clientName}`
      );
      assert(
        retrieved?.status === 'Scheduled',
        `Site visit status initialized to Scheduled`
      );

      // Verify clean delete (Undo simulation)
      await RealEstateSiteVisit.findByIdAndDelete(visit._id);
      const afterUndo = await RealEstateSiteVisit.findById(visit._id);
      assert(afterUndo === null, 'Undo deletion successfully removes site visit document');
    }
    console.log('');

    // Cleanup session
    clearSiteVisitSession(testSessionId);

  } catch (error: any) {
    console.error('Test Suite encountered an unexpected error:', error);
    failed++;
  } finally {
    if (mongod) {
      await mongoose.disconnect();
      await mongod.stop();
    }
  }

  console.log('================================================================');
  console.log(`RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runSiteVisitTrialTests();
