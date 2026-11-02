/**
 * Automated Verification Script for System Logging, PII Redaction, and Error Resolution
 * Run with: npx ts-node src/scripts/testSystemLogging.ts
 */

import { redactSensitiveData, maskPhoneNumber, maskName } from '../core/logging/sanitizer';
import { translateErrorToResolution, generateIncidentReferenceCode } from '../core/logging/errorTaxonomy';
import { systemLogService } from '../core/logging/systemLogService';

function runAssertions() {
  console.log('[TEST] Starting System Logging & Redaction Verification...\n');
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, desc: string) {
    if (condition) {
      console.log(`[PASS] ${desc}`);
      passed++;
    } else {
      console.error(`[FAIL] ${desc}`);
      failed++;
    }
  }

  // ── 1. SANITIZER & REDACTION TESTS ─────────────────────────────────────────
  console.log('--- 1. Sanitizer & Redaction Tests ---');

  const maskedPhone = maskPhoneNumber('+919876543210');
  assert(maskedPhone === '+91 9876 ***10', `Phone masking: expected "+91 9876 ***10", got "${maskedPhone}"`);

  const maskedName = maskName('Ramesh Kumar');
  assert(maskedName === 'R**** K****', `Name masking: expected "R**** K****", got "${maskedName}"`);

  const dirtyPayload = {
    password: 'superSecretPassword123!',
    accessToken: 'EAAG982341908234908234',
    customerPhone: '+919876543210',
    patientName: 'Ananya Sen',
    metadata: {
      headers: {
        authorization: 'Bearer EAAG982341908234908234'
      },
      clinicCity: 'Calicut'
    }
  };

  const sanitized = redactSensitiveData(dirtyPayload);
  assert(sanitized.password === '***', 'Password key was redacted to "***"');
  assert(sanitized.accessToken === '***', 'Access token key was redacted to "***"');
  assert(sanitized.customerPhone === '+91 9876 ***10', 'Phone key was masked');
  assert(sanitized.patientName === 'A**** S****', 'Patient name key was masked');
  assert(sanitized.metadata.headers.authorization === '***', 'Nested auth header was redacted');
  assert(sanitized.metadata.clinicCity === 'Calicut', 'Safe non-sensitive data preserved');

  // ── 2. ERROR TRANSLATION & SAFE FALLBACK TESTS ─────────────────────────────
  console.log('\n--- 2. Error Translation & Resolution Tests ---');

  // Meta Billing Error (131031)
  const metaBillingError = {
    response: {
      status: 400,
      data: {
        error: {
          message: 'Account has been locked due to payment method failure',
          code: 131031
        }
      }
    }
  };
  const resolvedBilling = translateErrorToResolution(metaBillingError);
  assert(
    resolvedBilling.clientResolution.friendlyTitle === 'WhatsApp Billing Card Declined',
    `Meta 131031 title translated to "${resolvedBilling.clientResolution.friendlyTitle}"`
  );
  assert(
    resolvedBilling.clientResolution.actionCta?.actionType === 'OPEN_META_BILLING',
    'Meta 131031 assigned direct billing CTA'
  );
  assert(
    resolvedBilling.technical.code === 131031,
    'Technical diagnostics preserved exact upstream error code'
  );

  // Meta 24-Hour Window Expired (131045)
  const meta24hError = {
    response: {
      status: 400,
      data: {
        error: {
          message: 'Message failed to send because more than 24 hours have passed since the customer last replied',
          code: 131045
        }
      }
    }
  };
  const resolved24h = translateErrorToResolution(meta24hError);
  assert(
    resolved24h.clientResolution.friendlyTitle === '24-Hour Reply Window Closed',
    `Meta 131045 title translated to "${resolved24h.clientResolution.friendlyTitle}"`
  );
  assert(
    resolved24h.clientResolution.actionCta?.actionType === 'OPEN_TEMPLATES',
    'Meta 131045 assigned template picker CTA'
  );

  // MongoDB Duplicate Key Error (E11000)
  const mongoDupError = new Error('E11000 duplicate key error collection: tharo.customers index: phone_1 dup key: { phone: "+919876543101" }');
  const resolvedMongo = translateErrorToResolution(mongoDupError);
  assert(
    resolvedMongo.clientResolution.friendlyTitle === 'Patient Record Already Exists',
    `MongoDB duplicate key translated to "${resolvedMongo.clientResolution.friendlyTitle}"`
  );
  assert(
    !resolvedMongo.clientResolution.plainExplanation.includes('E11000'),
    'Zero developer jargon in client explanation'
  );

  // Universal Graceful Fallback (Uncaught / Random 500 error)
  const unknownError = new TypeError("Cannot read properties of undefined (reading 'split')");
  const resolvedFallback = translateErrorToResolution(unknownError);
  assert(
    resolvedFallback.clientResolution.friendlyTitle === 'Temporary System Hiccup',
    `Uncaught error translated to safe fallback title "${resolvedFallback.clientResolution.friendlyTitle}"`
  );
  assert(
    resolvedFallback.clientResolution.incidentReferenceCode.startsWith('Ref: TH-'),
    `Generated human-friendly incident reference: "${resolvedFallback.clientResolution.incidentReferenceCode}"`
  );
  assert(
    !resolvedFallback.clientResolution.plainExplanation.includes('TypeError'),
    'Zero JavaScript technical jargon shown to client on fallback'
  );

  // ── 3. NON-BLOCKING LOGGER CALL TEST ───────────────────────────────────────
  console.log('\n--- 3. Non-Blocking Logger Execution Test ---');

  let loggerFailed = false;
  try {
    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'SYSTEM',
      action: 'SYSTEM_TEST_EVENT',
      summary: 'Automated test verification event',
      details: { testRun: true }
    });
    systemLogService.logError(
      'CHANNELS',
      'SIMULATED_TEST_ERROR',
      'Simulated delivery test error',
      metaBillingError,
      { details: { simulated: true } }
    );
  } catch (err) {
    loggerFailed = true;
  }
  assert(!loggerFailed, 'Logger executed asynchronously without throwing');

  console.log(`\n========================================`);
  console.log(`Results: ${passed} passed, ${failed} failed.`);
  console.log(`========================================`);

  if (failed > 0) {
    process.exit(1);
  }
}

runAssertions();
