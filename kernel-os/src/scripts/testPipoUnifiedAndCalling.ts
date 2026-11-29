import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Tenant from '../core/tenant/Tenant';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import MetaTemplate from '../core/templates/MetaTemplate';
import {
  CreditExhaustedError,
  PIPO_HARD_CAPS,
  ensureTenantCreditWalletsInitialized,
  debitPipoCredits,
  creditPipoCredits,
  activateOrRenewCallingDid,
  debitCallingCredits,
  creditCallingCredits,
  getDualWalletSummary
} from '../core/wallet/walletService';
import { executePipoCommand, revertPipoAction } from '../core/pipo/pipoExecutor';
import { transcribeAudioResilient } from '../core/voice/whisperService';
import { buildPlivoAnswerXml } from '../connectors/telephony/plivoService';
import {
  recordMetaWebhookPaymentIssue,
  recordMetaWebhookPricing
} from '../core/messaging/metaBillingService';
import { sendWhatsAppSmartMessage } from '../core/messaging/smartInterceptor';

async function runTests() {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  try {
    console.log('1. Creating test Tenant (salon) & verifying schema defaults...');
    const tenant = await Tenant.create({
      name: 'Tharo Unified Test Studio',
      slug: `test-unified-${Date.now()}`,
      planTier: 'standard_pro',
      vertical: 'salon',
      pipoUsage: { quota: 2500, used: 0 },
      pipoCredits: { planTierKey: 'growth_4999' },
      walletBalance: 500
    });

    const customer = await Customer.create({
      tenantId: tenant._id,
      name: 'Priya Sharma',
      phone: '+919876543210'
    });

    console.log('2. Verifying Message senderType="ai" enum acceptance...');
    const aiMsg = await Message.create({
      tenantId: tenant._id,
      customerId: customer._id,
      direction: 'outbound',
      senderType: 'ai',
      messageType: 'text',
      content: 'Hello Priya, your appointment slot is available tomorrow at 4 PM.'
    });
    assert.equal(aiMsg.senderType, 'ai');

    console.log('3. Verifying Wallet 1 (Pipo AI Credits): init, top-up, monthly-drain-first, rollover & race safety...');
    await ensureTenantCreditWalletsInitialized(tenant._id);
    const initialSummary = await getDualWalletSummary(tenant._id);
    assert.equal(initialSummary.pipoCredits.monthlyQuota, 2500);
    assert.equal(initialSummary.pipoCredits.monthlyRemaining, 2500);
    assert.equal(initialSummary.pipoCredits.topUpBalance, 0);

    // Add Top-Up Pack (pipo_499 -> 2,000 Cr)
    await creditPipoCredits({
      tenantId: tenant._id,
      credits: 2000,
      packPriceInr: 499,
      category: 'pipo_credit_pack',
      description: 'Test Top-Up 499'
    });

    // Debit 1,000 Cr -> MUST drain monthlyRemaining (2,500 -> 1,500) before touching topUpBalance (2,000)
    const afterFirstDebit = await debitPipoCredits({
      tenantId: tenant._id,
      credits: 1000,
      category: 'pipo_text_cmd',
      description: 'Test drain monthly first'
    });
    assert.equal(afterFirstDebit.monthlyRemaining, 1500);
    assert.equal(afterFirstDebit.topUpBalance, 2000);
    assert.equal(afterFirstDebit.balanceAfter, 3500);

    // Debit 2,000 Cr -> drains remaining 1,500 monthly + 500 top-up (leaving 0 monthly, 1,500 top-up)
    const afterSpillover = await debitPipoCredits({
      tenantId: tenant._id,
      credits: 2000,
      category: 'pipo_text_cmd',
      description: 'Test monthly spillover to top-up'
    });
    assert.equal(afterSpillover.monthlyRemaining, 0);
    assert.equal(afterSpillover.topUpBalance, 1500);

    // Simulate 30-day cycle rollover -> monthlyRemaining resets to 2,500 while preserving topUpBalance 1,500
    await Tenant.updateOne(
      { _id: tenant._id },
      { $set: { 'pipoCredits.cycleResetAt': new Date(Date.now() - 3600 * 1000) } }
    );
    const afterRolloverDebit = await debitPipoCredits({
      tenantId: tenant._id,
      credits: 100,
      category: 'pipo_text_cmd',
      description: 'Post cycle reset debit'
    });
    assert.equal(afterRolloverDebit.monthlyRemaining, 2400);
    assert.equal(afterRolloverDebit.topUpBalance, 1500);

    // Set Wallet 1 down to 5 Cr and race 10 concurrent 1-Cr debits -> at most 5 succeed, others throw CreditExhaustedError
    await Tenant.updateOne(
      { _id: tenant._id },
      { $set: { 'pipoCredits.monthlyRemaining': 5, 'pipoCredits.topUpBalance': 0 } }
    );
    const raceResults = await Promise.allSettled(
      Array.from({ length: 10 }, (_, idx) =>
        debitPipoCredits({
          tenantId: tenant._id,
          credits: 1,
          category: 'pipo_text_cmd',
          description: `Parallel debit ${idx}`
        })
      )
    );
    const fulfilledCount = raceResults.filter((r) => r.status === 'fulfilled').length;
    const rejectedCount = raceResults.filter((r) => r.status === 'rejected').length;
    assert.ok(fulfilledCount >= 1 && fulfilledCount <= 5);
    assert.ok(rejectedCount >= 5);
    const firstRejection = raceResults.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    assert.ok(firstRejection.reason instanceof CreditExhaustedError);
    assert.equal(firstRejection.reason.code, 'PIPO_CREDITS_EXHAUSTED');
    assert.equal(firstRejection.reason.statusCode, 402);

    const postRaceSummary = await getDualWalletSummary(tenant._id);
    assert.ok(postRaceSummary.pipoCredits.totalAvailable >= 0);

    // Explicitly verify 0-balance throws 402 PIPO_CREDITS_EXHAUSTED
    await Tenant.updateOne(
      { _id: tenant._id },
      { $set: { 'pipoCredits.monthlyRemaining': 0, 'pipoCredits.topUpBalance': 0 } }
    );
    await assert.rejects(
      () =>
        debitPipoCredits({
          tenantId: tenant._id,
          credits: 1,
          category: 'pipo_text_cmd',
          description: 'Exhausted Wallet 1 check'
        }),
      (err: unknown) => err instanceof CreditExhaustedError && err.code === 'PIPO_CREDITS_EXHAUSTED'
    );

    // Replenish Wallet 1 for Step 4 tests
    await creditPipoCredits({
      tenantId: tenant._id,
      credits: 2000,
      packPriceInr: 499,
      category: 'pipo_credit_pack',
      description: 'Restore Wallet 1'
    });

    console.log('4. Verifying Wallet 2 (Calling Credits): DID 840 Cr, pack, exhaustion & isolation...');
    const didResult = await activateOrRenewCallingDid({
      tenantId: tenant._id,
      phoneNumber: '+918045680001',
      didCount: 1,
      kycStatus: 'verified'
    });
    assert.equal(didResult.monthlyRemaining, 840);
    const didSummary = await getDualWalletSummary(tenant._id);
    assert.equal(didSummary.callingCredits.didActive, true);
    assert.equal(didSummary.callingCredits.monthlyQuota, 840);
    assert.equal(didSummary.callingCredits.monthlyRemaining, 840);

    await creditCallingCredits({
      tenantId: tenant._id,
      credits: 2400,
      packPriceInr: 499,
      category: 'calling_credit_pack',
      description: 'Add 2,400 Calling Cr'
    });

    // Debit 900 Calling Cr (drains 840 monthly first, 60 from topUpBalance -> 2,340 left)
    const afterCallDebit = await debitCallingCredits({
      tenantId: tenant._id,
      credits: 900,
      category: 'telephony_call',
      description: 'Plivo outbound 75 min test'
    });
    assert.equal(afterCallDebit.monthlyRemaining, 0);
    assert.equal(afterCallDebit.topUpBalance, 2340);

    // Drain Wallet 2 to 5 Cr -> next 12 Cr/min call must throw CALLING_CREDITS_EXHAUSTED (402)
    await Tenant.updateOne(
      { _id: tenant._id },
      { $set: { 'callingCredits.monthlyRemaining': 5, 'callingCredits.topUpBalance': 0 } }
    );
    let callingExhaustedThrown = false;
    try {
      await debitCallingCredits({
        tenantId: tenant._id,
        credits: 12,
        category: 'telephony_call',
        description: 'Should exhaust Wallet 2'
      });
    } catch (err) {
      if (err instanceof CreditExhaustedError && err.code === 'CALLING_CREDITS_EXHAUSTED') {
        callingExhaustedThrown = true;
        assert.equal(err.statusCode, 402);
      }
    }
    assert.equal(callingExhaustedThrown, true);

    // Confirm Wallet 1 is STILL operational even when Wallet 2 is exhausted!
    const wallet1WhileWallet2Empty = await debitPipoCredits({
      tenantId: tenant._id,
      credits: 1,
      category: 'pipo_text_cmd',
      description: 'Wallet 1 isolation verify'
    });
    assert.ok(wallet1WhileWallet2Empty.balanceAfter >= 1999);

    console.log('5. Verifying Soniox -> Groq Whisper backup failover path...');
    const prevSonioxKey = process.env.SONIOX_API_KEY;
    const prevGroqKey = process.env.GROQ_API_KEY;
    delete process.env.SONIOX_API_KEY;
    delete process.env.GROQ_API_KEY;
    const sttFallback = await transcribeAudioResilient(Buffer.from('test audio'), 'sample.mp3');
    assert.equal(sttFallback.providerUsed, 'dev_fallback');
    if (prevSonioxKey) process.env.SONIOX_API_KEY = prevSonioxKey;
    if (prevGroqKey) process.env.GROQ_API_KEY = prevGroqKey;

    console.log('6. Verifying Pipo Executor: <=25 DB query cap, Business Advisor, & MetaTemplate APPROVED gate...');
    await Customer.insertMany(
      Array.from({ length: 30 }, (_, idx) => ({
        tenantId: tenant._id,
        name: `Test Contact ${idx + 1}`,
        phone: `+919800000${String(idx + 10).padStart(3, '0')}`
      }))
    );

    const queryRes = await executePipoCommand(
      String(tenant._id),
      {
        action: 'QUERY_WORKSPACE',
        confidence: 0.99,
        requiresConfirmation: false,
        summaryText: 'Show workspace contacts',
        rawTranscript: 'Show all contacts in workspace',
        entities: { queryTopic: 'contacts' }
      },
      undefined,
      'clinic'
    );
    assert.equal(queryRes.success, true);
    assert.equal(queryRes.action, 'QUERY_WORKSPACE');
    assert.ok(queryRes.summary.includes('25'), `Expected <=25 cap in summary, got: ${queryRes.summary}`);
    assert.equal(PIPO_HARD_CAPS.MAX_QA_DB_ROWS, 25);

    const advisorRes = await executePipoCommand(
      String(tenant._id),
      {
        action: 'BUSINESS_ADVICE',
        confidence: 0.95,
        requiresConfirmation: false,
        summaryText: 'Business diagnostic',
        rawTranscript: 'Where are we losing leads and revenue?',
        entities: { queryTopic: 'revenue leakage' }
      },
      undefined,
      'clinic'
    );
    assert.equal(advisorRes.success, true);
    assert.equal(advisorRes.action, 'BUSINESS_ADVICE');
    assert.ok(Array.isArray(advisorRes.advisorCards) && advisorRes.advisorCards.length > 0);
    assert.ok(Array.isArray(advisorRes.suggestedActions) && advisorRes.suggestedActions.length > 0);

    // Test unapproved template block
    const unapprovedTemplateRes = await executePipoCommand(
      String(tenant._id),
      {
        action: 'STAGE_WHATSAPP',
        confidence: 0.95,
        requiresConfirmation: true,
        summaryText: 'Send reminder',
        rawTranscript: 'Send WhatsApp template missing_template to +919876543210',
        entities: { templateName: 'missing_template', phone: '+919876543210' }
      },
      undefined,
      'clinic'
    );
    assert.equal(unapprovedTemplateRes.success, false);
    assert.equal(unapprovedTemplateRes.errorCode, 'TEMPLATE_NOT_APPROVED');

    // Create APPROVED template -> must stage cleanly with requiresConfirmation: true
    await MetaTemplate.create({
      tenantId: tenant._id,
      wabaId: 'waba_test_123',
      metaTemplateId: 'tpl_12345',
      name: 'appointment_reminder_v2',
      language: 'en',
      category: 'UTILITY',
      status: 'APPROVED',
      plainTextBody: 'Hi {{1}}, your appointment is confirmed.'
    });

    const approvedTemplateRes = await executePipoCommand(
      String(tenant._id),
      {
        action: 'STAGE_WHATSAPP',
        confidence: 0.95,
        requiresConfirmation: true,
        summaryText: 'Staged reminder',
        rawTranscript: 'Send WhatsApp template appointment_reminder_v2 to +919876543210',
        entities: { templateName: 'appointment_reminder_v2', phone: '+919876543210' }
      },
      undefined,
      'clinic'
    );
    assert.equal(approvedTemplateRes.success, true);
    assert.equal(approvedTemplateRes.requiresConfirmation, true);
    assert.equal(approvedTemplateRes.stagedPayload?.templateName, 'appointment_reminder_v2');

    // Verify cross-tenant undo isolation via revertPipoAction(token, callerTenantId)
    const noteRes = await executePipoCommand(
      String(tenant._id),
      {
        action: 'CREATE_LEAD',
        confidence: 0.95,
        requiresConfirmation: false,
        summaryText: 'Create test lead for undo boundary check',
        rawTranscript: 'Add lead Ramesh +919811112222',
        entities: { customerName: 'Ramesh', phone: '+919811112222' }
      },
      undefined,
      'broker_os'
    );
    assert.equal(noteRes.success, true);
    assert.ok(noteRes.undoToken);
    const crossTenantUndo = await revertPipoAction(noteRes.undoToken!, new mongoose.Types.ObjectId().toString());
    assert.equal(crossTenantUndo.success, false);
    assert.ok(crossTenantUndo.message.includes('Forbidden'));
    const sameTenantUndo = await revertPipoAction(noteRes.undoToken!, String(tenant._id));
    assert.equal(sameTenantUndo.success, true);

    console.log('7. Verifying Plivo Answer XML & WhatsApp VoIP feature flag...');
    const xml = buildPlivoAnswerXml({
      to: '+919876543210',
      callerId: '+918045680001',
      recordingCallbackUrl: 'https://api.example.com/api/telephony/plivo/recording-callback?tenantId=t1'
    });
    assert.ok(xml.includes('recordSession="true"'));
    assert.ok(xml.includes('timeout="30"'));
    assert.notEqual(process.env.ENABLE_WHATSAPP_CALLING, 'true');

    console.log('8. Verifying Direct-to-Meta Billing & Webhook Pricing Telemetry...');
    // Ensure a zero INR wallet does NOT block sending an approved template (Meta bills business directly)
    await Tenant.updateOne(
      { _id: tenant._id },
      {
        $set: {
          'wallet.balance': 0,
          channels: [
            {
              channelId: 'ch_test_1',
              label: 'Main Line',
              wabaId: 'waba_test_123',
              phoneNumberId: 'pnid_test_123',
              displayPhoneNumber: '+919820000001',
              accessToken: 'mock_demo_token',
              status: 'CONNECTED'
            }
          ]
        }
      }
    );
    const metaCustomer = await Customer.create({
      tenantId: tenant._id,
      name: 'Vikram Direct Meta',
      phone: '+919876543210'
    });
    const sendRes = await sendWhatsAppSmartMessage({
      tenantId: String(tenant._id),
      customerId: String(metaCustomer._id),
      channelId: 'ch_test_1',
      templateName: 'appointment_reminder_v2',
      templateParams: ['Vikram']
    });
    assert.equal(sendRes.success, true);

    const billableMsg = await Message.findById(sendRes.messageId);
    assert.ok(billableMsg);
    const firstPricing = await recordMetaWebhookPricing({
      tenantId: tenant._id,
      messageId: billableMsg!._id,
      pricing: { billable: true, pricing_model: 'PMP', category: 'marketing', type: 'regular' }
    });
    assert.equal(firstPricing.recorded, true);
    assert.equal(firstPricing.estimatedCostInr, 0.78);

    // Duplicate read webhook must be idempotently skipped (never double-counted)
    const dupPricing = await recordMetaWebhookPricing({
      tenantId: tenant._id,
      messageId: billableMsg!._id,
      pricing: { billable: true, pricing_model: 'PMP', category: 'marketing', type: 'regular' }
    });
    assert.equal(dupPricing.recorded, false);

    // Free-tier message should increment cycleFreeTierCount with ₹0 cost
    const freeMsg = await Message.create({
      tenantId: tenant._id,
      customerId: billableMsg!.customerId,
      senderType: 'agent',
      direction: 'outbound',
      messageType: 'text',
      status: 'delivered',
      content: 'Free service reply'
    });
    const freePricing = await recordMetaWebhookPricing({
      tenantId: tenant._id,
      messageId: freeMsg._id,
      pricing: { billable: false, pricing_model: 'PMP', category: 'service', type: 'free_tier' }
    });
    assert.equal(freePricing.recorded, true);
    assert.equal(freePricing.estimatedCostInr, 0);

    await recordMetaWebhookPaymentIssue({
      tenantId: tenant._id,
      code: 131042,
      message: 'Meta Business eligibility payment issue'
    });

    const summaryAfterMeta = await getDualWalletSummary(tenant._id);
    assert.equal(summaryAfterMeta.metaBilling.mode, 'direct_to_meta');
    assert.equal(summaryAfterMeta.metaBilling.cycleBillableCount, 1);
    assert.equal(summaryAfterMeta.metaBilling.cycleFreeTierCount, 1);
    assert.equal(summaryAfterMeta.metaBilling.cycleCategoryCounts.marketing, 1);
    assert.equal(summaryAfterMeta.metaBilling.estimatedSpendInr, 0.78);
    assert.equal(summaryAfterMeta.metaBilling.paymentStatus, 'payment_issue');
    assert.equal(summaryAfterMeta.metaBilling.lastPaymentIssueCode, 131042);

    console.log('\nALL PIPO UNIFIED AI + DUAL-WALLET + PLIVO + DIRECT META BILLING ASSERTIONS PASSED!');
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

runTests().catch((err) => {
  console.error('Integration test failed:', err);
  process.exit(1);
});
