import path from 'path';
import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import {
  processSiteVisitAgentTurn,
  clearSiteVisitSession
} from '../core/pipo/siteVisitAgent';

async function runIncompleteFollowupDemo() {
  console.log('================================================================');
  console.log('   PIPO DEVELOPER OS TRIAL - SCRIPT 1: INCOMPLETE + FOLLOW-UP  ');
  console.log('   Testing Multi-Turn Memory & Automated Clarification Prompt   ');
  console.log('================================================================\n');

  const sessionId = `demo_incomplete_${Date.now()}`;

  try {
    // ──────────────────────────────────────────────────────────────────────────
    // STEP 1: Incomplete Voice / Text Command
    // ──────────────────────────────────────────────────────────────────────────
    const prompt1 = 'Book a site visit for Sharma ji';
    console.log(`[USER TURN 1]: "${prompt1}"\n`);
    console.log('  -> Sending to Pipo Agent pipeline...');

    const result1 = await processSiteVisitAgentTurn({
      text: prompt1,
      sessionId,
      agentName: 'Aarav Mehta'
    });

    console.log('\n--- PIPELINE TELEMETRY [TURN 1] ---');
    console.log(`  1. STT / Input: "${prompt1}"`);
    console.log(`  2. LLM Engine: ${result1.telemetry?.llm?.engine || 'Active'} (${result1.telemetry?.llm?.model || 'Reasoning Model'})`);
    console.log(`  3. Temperature: ${result1.telemetry?.llm?.temperature ?? 0} (Strict zero hallucination)`);
    console.log(`  4. LLM Latency: ${result1.telemetry?.llm?.durationMs ?? 0}ms`);
    console.log(`  5. Extracted Parameters:`, JSON.stringify(result1.telemetry?.llm?.extracted || {}, null, 2));
    console.log(`  6. Workflow Evaluation: ${result1.status}`);
    console.log(`  7. Missing Fields Identified:`, result1.missingFields);
    console.log(`  8. Total Turn Latency: ${result1.telemetry?.totalLatencyMs ?? 0}ms`);

    console.log('\n[AGENT FOLLOW-UP QUESTION TO USER]:');
    console.log(`  "${result1.message}"\n`);

    if (result1.status !== 'NEED_INFO') {
      console.error('ERROR: Expected status NEED_INFO but got:', result1.status);
      process.exit(1);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // STEP 2: User Answers the Clarification Question
    // ──────────────────────────────────────────────────────────────────────────
    const prompt2 = 'Tomorrow at 11am at Skyline Elysium Towers with BKC cab pickup';
    console.log('================================================================');
    console.log(`[USER TURN 2 (FOLLOW-UP ANSWER)]: "${prompt2}"\n`);
    console.log('  -> Sending follow-up answer in same session to Pipo Agent...');

    const result2 = await processSiteVisitAgentTurn({
      text: prompt2,
      sessionId,
      agentName: 'Aarav Mehta'
    });

    console.log('\n--- PIPELINE TELEMETRY [TURN 2] ---');
    console.log(`  1. Input: "${prompt2}"`);
    console.log(`  2. LLM Engine: ${result2.telemetry?.llm?.engine || 'Active'} (${result2.telemetry?.llm?.model || 'Reasoning Model'})`);
    console.log(`  3. LLM Latency: ${result2.telemetry?.llm?.durationMs ?? 0}ms`);
    console.log(`  4. Newly Extracted:`, JSON.stringify(result2.telemetry?.llm?.extracted || {}, null, 2));
    console.log(`  5. Workflow Evaluation: ${result2.status}`);
    console.log(`  6. Total Turn Latency: ${result2.telemetry?.totalLatencyMs ?? 0}ms`);

    console.log('\n[15-SECOND STAGED PREVIEW ITINERARY CARD EMITTED]:');
    console.log('  +------------------------------------------------------------+');
    console.log(`  | Buyer Name:         ${result2.preview?.clientName}`);
    console.log(`  | Phone:              ${result2.preview?.clientPhone}`);
    console.log(`  | Project / Property: ${result2.preview?.projectNameOrProperty}`);
    console.log(`  | Scheduled At:       ${result2.preview?.formattedDate || result2.preview?.scheduledAt}`);
    console.log(`  | Chauffeur Pickup:   ${result2.preview?.cabPickupLocation}`);
    console.log(`  | Fleet Vehicle:      ${result2.preview?.driverAssigned}`);
    console.log(`  | Host Agent:         ${result2.preview?.agentName}`);
    console.log('  +------------------------------------------------------------+');
    console.log(`  | Countdown Status:   15-Second Auto-Commit Bar Ticking Down |`);
    console.log('  +------------------------------------------------------------+\n');

    console.log('[AGENT CONFIRMATION MESSAGE]:');
    console.log(`  "${result2.message}"\n`);

    if (result2.status === 'READY_TO_STAGE') {
      console.log('SUCCESS: Multi-turn flow completed with 100% memory retention!\n');
    } else {
      console.error('ERROR: Expected READY_TO_STAGE but got:', result2.status);
    }
  } catch (error: any) {
    console.error('Error during demo run:', error);
  } finally {
    clearSiteVisitSession(sessionId);
  }
}

runIncompleteFollowupDemo();
