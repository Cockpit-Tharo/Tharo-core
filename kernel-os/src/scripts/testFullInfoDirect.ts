import path from 'path';
import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import {
  processSiteVisitAgentTurn,
  clearSiteVisitSession
} from '../core/pipo/siteVisitAgent';

async function runFullInfoDirectDemo() {
  console.log('================================================================');
  console.log('   PIPO DEVELOPER OS TRIAL - SCRIPT 2: ONE-SHOT FULL INFO      ');
  console.log('   Testing Instant Entity Extraction & Direct 15s Staging Card ');
  console.log('================================================================\n');

  const sessionId = `demo_full_${Date.now()}`;

  try {
    const fullPrompt =
      'Schedule a site visit for Rohan Verma tomorrow at 4 PM at Skyline Elysium Towers with chauffeur pickup from Worli Sea Face';

    console.log(`[USER VOICE / TEXT COMMAND]:\n  "${fullPrompt}"\n`);
    console.log('  -> Processing through Pipo Voice & Reasoning pipeline...');

    const result = await processSiteVisitAgentTurn({
      text: fullPrompt,
      sessionId,
      agentName: 'Aarav Mehta'
    });

    console.log('\n--- PIPELINE TELEMETRY ---');
    console.log(`  1. STT / Raw Input: "${fullPrompt}"`);
    console.log(`  2. LLM Engine: ${result.telemetry?.llm?.engine || 'Active'} (${result.telemetry?.llm?.model || 'Reasoning Model'})`);
    console.log(`  3. Temperature: ${result.telemetry?.llm?.temperature ?? 0} (Strict zero hallucination)`);
    console.log(`  4. LLM Latency: ${result.telemetry?.llm?.durationMs ?? 0}ms`);
    console.log(`  5. Extracted Parameters:`, JSON.stringify(result.telemetry?.llm?.extracted || {}, null, 2));
    console.log(`  6. Workflow Evaluation: ${result.status}`);
    console.log(`  7. Missing Fields: ${result.missingFields && result.missingFields.length > 0 ? result.missingFields.join(', ') : 'None (0 missing)'}`);
    console.log(`  8. Total Pipeline Latency: ${result.telemetry?.totalLatencyMs ?? 0}ms`);

    console.log('\n[15-SECOND STAGED PREVIEW ITINERARY CARD EMITTED IMMEDIATELY]:');
    console.log('  +------------------------------------------------------------+');
    console.log(`  | Buyer Name:         ${result.preview?.clientName}`);
    console.log(`  | Phone:              ${result.preview?.clientPhone}`);
    console.log(`  | Project / Property: ${result.preview?.projectNameOrProperty}`);
    console.log(`  | Scheduled At:       ${result.preview?.formattedDate || result.preview?.scheduledAt}`);
    console.log(`  | Chauffeur Pickup:   ${result.preview?.cabPickupLocation}`);
    console.log(`  | Fleet Vehicle:      ${result.preview?.driverAssigned}`);
    console.log(`  | Host Agent:         ${result.preview?.agentName}`);
    console.log('  +------------------------------------------------------------+');
    console.log(`  | Action:             Auto-scheduling in 15s or [Proceed Now]|`);
    console.log('  +------------------------------------------------------------+\n');

    console.log('[AGENT CONFIRMATION MESSAGE]:');
    console.log(`  "${result.message}"\n`);

    if (result.status === 'READY_TO_STAGE') {
      console.log('SUCCESS: All site visit parameters extracted in a single pass with 0 follow-up queries required!\n');
    } else {
      console.error('ERROR: Expected READY_TO_STAGE but got:', result.status);
    }
  } catch (error: any) {
    console.error('Error during demo run:', error);
  } finally {
    clearSiteVisitSession(sessionId);
  }
}

runFullInfoDirectDemo();
