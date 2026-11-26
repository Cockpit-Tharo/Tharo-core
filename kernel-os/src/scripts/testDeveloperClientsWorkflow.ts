import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Tenant from '../core/tenant/Tenant';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import RealEstateLead from '../models/real_estate/RealEstateLead';
import RealEstateSiteVisit from '../models/real_estate/RealEstateSiteVisit';
import RealEstateDeal from '../models/real_estate/RealEstateDeal';
import CallRecord from '../models/telephony/CallRecord';
import WalletTransaction from '../core/wallet/WalletTransaction';
import {
  downloadTwilioRecording,
  processEndedCall
} from '../connectors/telephony/callProcessor';
import {
  buildCallQueueForTenant,
  computeDeveloperSalesAnalytics,
  registerLeadWithDeveloper
} from '../core/real_estate/developerClientsRouter';
import {
  allocateRoundRobinStaff,
  appendCallToLeadAndChat,
  normalizeSegmentsList,
  softDeleteLinkedContactsForLeads,
  syncCustomerToDeveloperDatabase,
  syncDeveloperLeadToCustomer,
  syncLeadFromDeal,
  syncLeadFromSiteVisit,
  syncUnlinkedContactsToDeveloperDatabase
} from '../core/real_estate/developerClientSyncService';

async function main() {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const uniqueTag = Date.now();
  const tenant = await Tenant.create({
    name: `Dev Clients QA ${uniqueTag}`,
    slug: `dev-clients-qa-${uniqueTag}`,
    vertical: 'real_estate',
    planTier: 'enterprise',
    wallet: { balance: 500, currency: 'INR', lowBalanceAlert: false }
  });
  const tenantId = tenant._id.toString();

  try {
    console.log('1. Testing atomic stateful Round-Robin cursor across 4 sequential single-lead calls...');
    const staffRoster = [
      { id: 'roster:Arjun', name: 'Arjun Deshmukh', isOnline: true },
      { id: 'roster:Priya', name: 'Priya Sethi', isOnline: false },
      { id: 'roster:Tariq', name: 'Tariq Al-Sayed', isOnline: true }
    ];
    const [r1] = await allocateRoundRobinStaff(tenantId, staffRoster, 1);
    const [r2] = await allocateRoundRobinStaff(tenantId, staffRoster, 1);
    const [r3] = await allocateRoundRobinStaff(tenantId, staffRoster, 1);
    const [r4] = await allocateRoundRobinStaff(tenantId, staffRoster, 1);
    assert.deepEqual(
      [r1.name, r2.name, r3.name, r4.name],
      ['Arjun Deshmukh', 'Priya Sethi', 'Tariq Al-Sayed', 'Arjun Deshmukh'],
      'Stateful Round-Robin must rotate cleanly across separate calls instead of resetting to index 0'
    );

    const onlineOnlyBatch = await allocateRoundRobinStaff(tenantId, staffRoster, 2, { onlineOnly: true });
    assert.ok(
      onlineOnlyBatch.every((s) => s.isOnline),
      'onlineOnly Round-Robin must prioritize online staff'
    );

    console.log('2. Testing 500-row bulk insert + bulkWrite update performance...');
    const startBulk = Date.now();
    const bulkRows = Array.from({ length: 500 }, (_, i) => ({
      tenantId,
      vertical: 'developer_os',
      recordType: 'database',
      batchId: 'BATCH-PERF-500',
      batchName: 'Perf Batch 500',
      segments: ['Expo Database'],
      name: `Bulk Contact ${i + 1}`,
      phone: `+919891${String(100000 + i)}`,
      country: 'IN',
      source: 'CSV Import'
    }));
    await RealEstateLead.insertMany(bulkRows, { ordered: false });
    const bulkDurationMs = Date.now() - startBulk;
    assert.ok(bulkDurationMs < 5000, `500-row insert should complete quickly (<5s), took ${bulkDurationMs}ms`);
    console.log(`   500-row insert completed in ${bulkDurationMs}ms`);

    console.log('3. Testing Database -> Leads promotion, Chats sync & manual call edit re-sync...');
    const dbLeadA = await RealEstateLead.create({
      tenantId,
      vertical: 'developer_os',
      recordType: 'database',
      batchId: 'BATCH-QA-1',
      batchName: 'QA Expo Batch',
      segments: ['Expo Database'],
      name: 'Meera Nair',
      phone: '+919890001101',
      email: 'meera.qa@example.in',
      country: 'IN',
      source: 'CSV Import',
      interestedProject: 'Skyline Elysium Towers',
      budgetMin: 50000000,
      budgetMax: 80000000,
      currency: 'INR'
    });
    const dbLeadB = await RealEstateLead.create({
      tenantId,
      vertical: 'developer_os',
      recordType: 'database',
      batchId: 'BATCH-QA-1',
      batchName: 'QA Expo Batch',
      segments: ['Expo Database'],
      name: 'Kabir Mehta',
      phone: '+919890001102',
      country: 'IN',
      source: 'Database Import',
      interestedProject: 'Crest Marina Residences',
      budgetMin: 60000000,
      budgetMax: 95000000,
      currency: 'INR'
    });

    const allocated = await allocateRoundRobinStaff(tenantId, staffRoster, 2);
    const promoteDocs = [dbLeadA, dbLeadB];
    for (let i = 0; i < promoteDocs.length; i++) {
      promoteDocs[i].recordType = 'lead';
      promoteDocs[i].promotedToLeadAt = new Date();
      promoteDocs[i].assignedAgentName = allocated[i].name;
      promoteDocs[i].segments = normalizeSegmentsList([...(promoteDocs[i].segments || []), 'High Budget']);
      await promoteDocs[i].save();
      await syncDeveloperLeadToCustomer(promoteDocs[i], { createIfMissing: true, syncTagsReplace: true });
    }

    const custA = await Customer.findOne({ tenantId: tenant._id, phone: '+919890001101' });
    const custB = await Customer.findOne({ tenantId: tenant._id, phone: '+919890001102' });
    assert.ok(custA && custB, 'Promoted leads must sync to Customer in Chats');
    assert.ok(custA.tags.includes('High Budget'));

    const manualCall = await CallRecord.create({
      tenantId: tenant._id,
      vertical: 'developer_os',
      leadId: dbLeadA._id,
      customerId: custA._id,
      phone: dbLeadA.phone,
      contactName: dbLeadA.name,
      mode: 'manual',
      channel: 'MANUAL_PHONE',
      direction: 'outbound',
      status: 'completed',
      outcome: 'Callback Requested',
      durationSeconds: 155,
      summary: 'Initial manual summary draft.',
      summaryBullets: ['Initial manual summary draft.'],
      sentiment: 'POSITIVE',
      suggestedSegments: ['Site Visit Ready'],
      actionItems: ['Share A-1404 brochure'],
      agentName: allocated[0].name
    });
    const manualSync = await appendCallToLeadAndChat({
      tenantId,
      callRecord: manualCall,
      lead: dbLeadA,
      addSegments: ['Site Visit Ready']
    });
    assert.equal(manualSync.lead?.callCount, 1);
    assert.equal((manualSync.message?.interactiveData as any)?.summary, 'Initial manual summary draft.');

    // Edit manual call summary and confirm same Chat Message updates in-place (no duplicate!)
    manualCall.summary = 'Edited summary: confirmed Saturday 11 AM lounge visit.';
    manualCall.summaryBullets = [manualCall.summary];
    await manualCall.save();
    const editSync = await appendCallToLeadAndChat({
      tenantId,
      callRecord: manualCall,
      lead: dbLeadA
    });
    const custAMsgs = await Message.find({ tenantId: tenant._id, customerId: custA._id, isInternalNote: true });
    assert.equal(custAMsgs.length, 1, 'Editing a manual call must update existing Chat note in-place');
    assert.equal(editSync.lead?.callCount, 1, 'Editing a manual call must NOT double-increment callCount');
    assert.equal(
      (custAMsgs[0].interactiveData as any)?.summary,
      'Edited summary: confirmed Saturday 11 AM lounge visit.'
    );

    console.log('4. Testing Twilio recording download transient 404 -> 200 retry resilience...');
    let fetchAttempts = 0;
    const dlResult = await downloadTwilioRecording(
      'https://api.twilio.com/2010-04-01/Accounts/AC123/Recordings/RE123',
      { accountSid: 'AC123', authToken: 'secret' },
      {
        retryDelaysMs: [10, 20],
        httpGet: async () => {
          fetchAttempts++;
          if (fetchAttempts <= 2) {
            const err: any = new Error('Not ready yet');
            err.response = { status: 404 };
            throw err;
          }
          return { data: Buffer.from('mock-audio-bytes') };
        }
      }
    );
    assert.equal(fetchAttempts, 3, 'Should retry after transient 404s until recording succeeds');
    assert.equal(dlResult.buffer.toString(), 'mock-audio-bytes');

    console.log('5. Testing Twilio deduplicated callbacks & unanswered no-answer fallback...');
    const callSid = `CA_QA_${uniqueTag}`;
    await processEndedCall({
      tenantId,
      callSid,
      from: '+911122334455',
      to: dbLeadB.phone,
      durationSeconds: 125,
      channel: 'TWILIO_PSTN',
      direction: 'outbound',
      status: 'completed',
      leadId: dbLeadB._id.toString(),
      customerId: custB._id.toString(),
      agentName: allocated[1].name
    });
    await processEndedCall({
      tenantId,
      callSid,
      from: '+911122334455',
      to: dbLeadB.phone,
      durationSeconds: 125,
      channel: 'TWILIO_PSTN',
      direction: 'outbound',
      status: 'completed',
      leadId: dbLeadB._id.toString(),
      customerId: custB._id.toString(),
      agentName: allocated[1].name,
      recordingUrl: 'https://example.invalid/recording.mp3',
      transcriptOverride:
        'Agent: Hello Kabir, confirming your budget of 8 Crore for Skyline Elysium Towers penthouse. Client: Yes, please book a site visit for tomorrow.'
    });

    const missedRes = await processEndedCall({
      tenantId,
      callSid: `CA_MISSED_${uniqueTag}`,
      from: '+911122334455',
      to: dbLeadB.phone,
      durationSeconds: 0,
      channel: 'TWILIO_PSTN',
      direction: 'outbound',
      status: 'no-answer',
      leadId: dbLeadB._id.toString(),
      customerId: custB._id.toString(),
      agentName: allocated[1].name
    });
    assert.ok(
      missedRes?.summaryParagraph?.includes('did not connect (no-answer)'),
      'Unanswered Twilio call must generate deterministic missed-call follow-up summary'
    );

    const refreshedLeadB = await RealEstateLead.findById(dbLeadB._id);
    const refreshedTenant = await Tenant.findById(tenant._id);
    const bCalls = await CallRecord.find({ tenantId: tenant._id, callSid });
    assert.equal(bCalls.length, 1);
    assert.equal(refreshedLeadB?.callCount, 2, '1 deduplicated completed call + 1 missed call = 2 calls');
    assert.ok(
      refreshedTenant && Math.abs(refreshedTenant.wallet.balance - (500 - 5.4 - 1.8)) < 0.05,
      `Expected idempotent wallet debits, got balance ${refreshedTenant?.wallet.balance}`
    );

    console.log('6. Testing Universal Database retention & Contacts <-> Universal Database bi-directional sync...');
    // Universal Database must still include promoted leads (dbLeadA, dbLeadB) PLUS non-promoted database rows
    const universalDocs = await RealEstateLead.find({
      tenantId,
      $or: [{ vertical: 'developer_os' }, { vertical: { $exists: false } }]
    }).lean();
    assert.ok(
      universalDocs.some((d: any) => String(d._id) === dbLeadA._id.toString()),
      'Promoted lead A must remain in the Universal Database'
    );
    assert.ok(
      universalDocs.some((d: any) => String(d._id) === dbLeadB._id.toString()),
      'Promoted lead B must remain in the Universal Database'
    );

    // Contact created in Contacts (`Customer`) must sync into Universal Database (`RealEstateLead`)
    const contactFromContactsPage = await Customer.create({
      tenantId: tenant._id,
      name: 'Ananya Rao (From Contacts)',
      phone: '+919890009988',
      email: 'ananya.contacts@example.in',
      tags: ['VIP', 'NRI Buyer'],
      chatStatus: 'open',
      leadStage: 'new_lead',
      lastInteraction: new Date(),
      customFields: new Map([['vertical', 'developer_os']])
    });
    const mirroredLead = await syncCustomerToDeveloperDatabase(contactFromContactsPage, {
      batchName: 'Contacts Sync'
    });
    assert.ok(mirroredLead, 'Contact created in Contacts must mirror into Developer Universal Database');
    assert.equal(mirroredLead.recordType, 'database');
    assert.ok(mirroredLead.segments?.includes('VIP'), 'Contact tags must mirror into Universal Database segments');

    // Unlinked Contact reconciliation check
    const unlinkedContact = await Customer.create({
      tenantId: tenant._id,
      name: 'Siddharth Joshi (Unlinked Contact)',
      phone: '+919890009977',
      tags: ['Broker Referral'],
      chatStatus: 'open',
      leadStage: 'new_lead',
      lastInteraction: new Date(),
      customFields: new Map([['vertical', 'developer_os']])
    });
    await syncUnlinkedContactsToDeveloperDatabase(tenantId);
    const syncedFromRecon = await RealEstateLead.findOne({
      tenantId,
      customerId: unlinkedContact._id.toString()
    });
    assert.ok(syncedFromRecon, 'Reconciliation must pull unlinked developer_os Contacts into Universal Database');

    console.log('7. Testing asymmetric delete rules & explicit Add to Contacts restore...');
    // 7a. Delete from Contacts -> MUST remain in Universal Database, NOT auto-resurrected on recon
    await Customer.updateOne(
      { _id: contactFromContactsPage._id },
      { $set: { isDeleted: true, deletedAt: new Date() } }
    );
    await RealEstateLead.updateOne({ _id: mirroredLead._id }, { $unset: { customerId: 1 } });

    const reconAfterContactDelete = await syncUnlinkedContactsToDeveloperDatabase(tenantId);
    const stillInDb = await RealEstateLead.findById(mirroredLead._id);
    const deletedCustCheck = await Customer.findById(contactFromContactsPage._id);
    assert.ok(stillInDb, 'Deleting from Contacts must NOT delete record from Universal Database');
    assert.equal(deletedCustCheck?.isDeleted, true, 'Reconciliation must NOT resurrect a deleted Contact');
    assert.equal(
      reconAfterContactDelete.activePhones.has('+919890009988'),
      false,
      'Deleted contact must report inContacts = false'
    );

    // 7b. Explicit "Add to Contacts" restores soft-deleted Contact cleanly without E11000 conflict
    const restoredCust = await syncDeveloperLeadToCustomer(stillInDb!, {
      createIfMissing: true,
      syncTagsReplace: false
    });
    assert.ok(restoredCust, 'Add to Contacts must restore linked Customer');
    assert.equal(restoredCust.isDeleted, false, 'Restored Contact must be active again');

    // 7c. Delete from Database -> MUST also soft-delete linked Contact
    const cascadedCount = await softDeleteLinkedContactsForLeads(tenantId, [stillInDb!]);
    await RealEstateLead.deleteOne({ _id: stillInDb!._id });
    const postDbDeleteCust = await Customer.findById(restoredCust._id);
    assert.equal(cascadedCount, 1, 'Deleting from Database must cascade-delete 1 linked Contact');
    assert.equal(postDbDeleteCust?.isDeleted, true, 'Linked Contact must be soft-deleted when Database row is deleted');

    console.log('8. Testing prioritized Call Queue (overdue -> due today -> new uncalled -> selected subset)...');
    const overdueLead = await RealEstateLead.create({
      tenantId,
      vertical: 'developer_os',
      recordType: 'lead',
      name: 'Overdue Queue Lead',
      phone: '+919890007701',
      country: 'IN',
      source: 'Meta Ads',
      stage: 'Contacted',
      assignedAgentName: 'Arjun Deshmukh',
      nextFollowUpAt: new Date(Date.now() - 3600 * 1000),
      callCount: 1
    });
    const dueTodayLead = await RealEstateLead.create({
      tenantId,
      vertical: 'developer_os',
      recordType: 'lead',
      name: 'Due Today Queue Lead',
      phone: '+919890007702',
      country: 'IN',
      source: 'Google Ads',
      stage: 'Contacted',
      assignedAgentName: 'Arjun Deshmukh',
      nextFollowUpAt: new Date(Date.now() + 30 * 60 * 1000),
      callCount: 1
    });
    const bookedExcluded = await RealEstateLead.create({
      tenantId,
      vertical: 'developer_os',
      recordType: 'lead',
      name: 'Booked Excluded Lead',
      phone: '+919890007703',
      country: 'IN',
      source: 'Referral',
      stage: 'Booked',
      assignedAgentName: 'Arjun Deshmukh',
      nextFollowUpAt: new Date(Date.now() - 3600 * 1000),
      callCount: 2
    });

    const teamQueueRes = await buildCallQueueForTenant({
      tenantId,
      scope: 'team',
      limit: 50
    });
    const overdueIdx = teamQueueRes.queue.findIndex((q: any) => String(q._id) === overdueLead._id.toString());
    const dueTodayIdx = teamQueueRes.queue.findIndex((q: any) => String(q._id) === dueTodayLead._id.toString());
    const bookedIdx = teamQueueRes.queue.findIndex((q: any) => String(q._id) === bookedExcluded._id.toString());
    assert.ok(overdueIdx !== -1 && dueTodayIdx !== -1, 'Overdue and due-today leads must be in queue');
    assert.ok(overdueIdx < dueTodayIdx, 'Overdue follow-up must rank before callback due today');
    assert.equal(bookedIdx, -1, 'Booked leads must be excluded from call queue');

    const selectedQueueRes = await buildCallQueueForTenant({
      tenantId,
      ids: [dueTodayLead._id.toString(), overdueLead._id.toString()]
    });
    assert.equal(selectedQueueRes.queue.length, 2);
    assert.equal(
      String(selectedQueueRes.queue[0]._id),
      dueTodayLead._id.toString(),
      'Call Selected subset must preserve caller-selected ID order'
    );

    console.log('9. Testing Site Visit & Deal auto-sync + Sales Team Pulse Analytics...');
    const createdVisit = await RealEstateSiteVisit.create({
      tenantId,
      vertical: 'developer_os',
      clientName: overdueLead.name,
      clientPhone: overdueLead.phone,
      agentName: 'Arjun Deshmukh',
      projectNameOrProperty: 'Skyline Elysium Experience Centre',
      scheduledAt: new Date(Date.now() + 86400000),
      status: 'Booked'
    });
    const syncedAfterVisit = await syncLeadFromSiteVisit({
      tenantId,
      leadId: overdueLead._id.toString(),
      clientPhone: createdVisit.clientPhone,
      projectNameOrProperty: createdVisit.projectNameOrProperty,
      agentName: createdVisit.agentName,
      scheduledAt: createdVisit.scheduledAt,
      status: createdVisit.status
    });
    assert.equal(syncedAfterVisit?.stage, 'Site Visit Scheduled');

    const syncedAfterComplete = await syncLeadFromSiteVisit({
      tenantId,
      leadId: overdueLead._id.toString(),
      clientPhone: createdVisit.clientPhone,
      projectNameOrProperty: createdVisit.projectNameOrProperty,
      agentName: createdVisit.agentName,
      status: 'Completed',
      feedbackNotes: 'Loved the sea-facing balcony layout.'
    });
    assert.equal(syncedAfterComplete?.stage, 'Visited');

    const createdDeal = await RealEstateDeal.create({
      tenantId,
      vertical: 'developer_os',
      dealNumber: `DL-QA-${uniqueTag}`,
      clientName: overdueLead.name,
      clientPhone: overdueLead.phone,
      agentName: 'Arjun Deshmukh',
      propertyOrUnitTitle: 'Skyline Elysium · Unit A-1204',
      dealType: 'Off-Plan Booking',
      dealValue: 52000000,
      commissionPercentage: 2,
      grossCommission: 1040000,
      currency: 'INR',
      stage: 'Token Received',
      tokenAmount: 750000,
      expectedCloseDate: new Date(Date.now() + 30 * 86400000)
    });
    const syncedAfterDeal = await syncLeadFromDeal({
      tenantId,
      leadId: overdueLead._id.toString(),
      clientPhone: createdDeal.clientPhone,
      dealNumber: createdDeal.dealNumber,
      propertyOrUnitTitle: createdDeal.propertyOrUnitTitle,
      dealStage: createdDeal.stage,
      dealValue: createdDeal.dealValue,
      tokenAmount: createdDeal.tokenAmount,
      agentName: createdDeal.agentName
    });
    assert.equal(syncedAfterDeal?.stage, 'Booked');
    assert.equal(syncedAfterDeal?.eoiAmount, 750000);

    const analytics = await computeDeveloperSalesAnalytics({ tenantId, range: '30d' });
    assert.ok(analytics.funnel.activeLeads >= 4, 'Sales analytics must count active leads');
    assert.ok(analytics.funnel.totalCalls >= 3, 'Sales analytics must aggregate calls');
    assert.equal(analytics.funnel.siteVisitsBooked, 1);
    assert.equal(analytics.funnel.dealsBooked, 1);
    const arjunMetric = analytics.repLeaderboard.find((r) => r.name === 'Arjun Deshmukh');
    assert.ok(arjunMetric && arjunMetric.bookedValue >= 52000000, 'Leaderboard must attribute booked deal value to Arjun Deshmukh');

    console.log('10. Testing Channel Partner OS (broker_os) vertical isolation, 15m TAT breach detection, and Call Queue...');
    const cpContact = await Customer.create({
      tenantId: tenant._id,
      name: 'Rohan Kulkarni CP Contact',
      phone: '+919820771001',
      email: 'rohan.cp@example.com',
      chatStatus: 'open',
      leadStage: 'new_lead',
      lastInteraction: new Date(),
      customFields: new Map([['vertical', 'broker_os']])
    });
    const cpSyncedLead = await syncCustomerToDeveloperDatabase(cpContact, { vertical: 'broker_os' });
    assert.ok(cpSyncedLead && cpSyncedLead.vertical === 'broker_os', 'Contact synced for broker_os must isolate to broker_os vertical');
    const cpSyncedLeadDoc = await RealEstateLead.findByIdAndUpdate(
      cpSyncedLead._id,
      { $set: { recordType: 'lead', stage: 'New' } },
      { new: true }
    );
    assert.ok(cpSyncedLeadDoc);

    const cpBreachedLead = await RealEstateLead.create({
      tenantId,
      vertical: 'broker_os',
      recordType: 'lead',
      stage: 'New',
      name: 'Meera Nair CP Priority',
      phone: '+919820771002',
      country: 'IN',
      source: 'MagicBricks',
      interestedProject: 'Skyline Elysium',
      assignedAgentName: 'Vikram Joshi'
    });
    await RealEstateLead.collection.updateOne(
      { _id: cpBreachedLead._id },
      { $set: { createdAt: new Date(Date.now() - 30 * 60000) } }
    );

    const devAnalyticsAfterCp = await computeDeveloperSalesAnalytics({
      tenantId,
      vertical: 'developer_os',
      range: '30d'
    });
    assert.equal(
      devAnalyticsAfterCp.funnel.activeLeads,
      analytics.funnel.activeLeads,
      'Channel Partner OS leads must not leak into Developer OS analytics'
    );

    const cpAnalyticsBeforeCall = await computeDeveloperSalesAnalytics({
      tenantId,
      vertical: 'broker_os',
      range: '30d'
    });
    assert.ok(
      cpAnalyticsBeforeCall.tatStats.currentlyBreachedCount >= 1,
      'CP analytics must detect currently breached uncalled leads past 15m TAT'
    );

    const cpQueueRes = await buildCallQueueForTenant({
      tenantId,
      vertical: 'broker_os'
    });
    assert.ok(cpQueueRes.counts.tatBreached >= 1, 'CP call queue must detect 15m TAT breached uncalled leads');
    const breachedIdx = cpQueueRes.queue.findIndex(
      (item: any) => String(item._id) === cpBreachedLead._id.toString()
    );
    const newUncalledIdx = cpQueueRes.queue.findIndex(
      (item: any) => item.queueBucket === 'new_uncalled'
    );
    assert.ok(breachedIdx >= 0, 'Breached CP lead must appear in CP call queue');
    assert.equal(cpQueueRes.queue[breachedIdx].queueBucket, 'tat_breached');
    if (newUncalledIdx >= 0) {
      assert.ok(
        breachedIdx < newUncalledIdx,
        'tat_breached leads must be prioritized ahead of new_uncalled leads'
      );
    }

    const cpCallRecord = await CallRecord.create({
      tenantId: tenant._id,
      vertical: 'broker_os',
      leadId: cpBreachedLead._id,
      phone: cpBreachedLead.phone,
      contactName: cpBreachedLead.name,
      mode: 'manual',
      channel: 'MANUAL_PHONE',
      direction: 'outbound',
      status: 'completed',
      outcome: 'Interested',
      durationSeconds: 185,
      agentName: 'Vikram Joshi',
      notes: 'Called back CP lead after 30m TAT breach.'
    });
    await appendCallToLeadAndChat({
      tenantId,
      callRecord: cpCallRecord,
      lead: await RealEstateLead.findById(cpBreachedLead._id)
    });
    const cpBreachedAfterCall = await RealEstateLead.findById(cpBreachedLead._id).lean<any>();
    assert.ok(cpBreachedAfterCall?.firstCallAt, 'First outbound call must record firstCallAt timestamp');
    assert.ok(
      typeof cpBreachedAfterCall?.firstCallTatMinutes === 'number' &&
        cpBreachedAfterCall.firstCallTatMinutes >= 25,
      `firstCallTatMinutes should reflect >=25m delay, got ${cpBreachedAfterCall?.firstCallTatMinutes}`
    );

    console.log('11. Testing Sell.do Developer Lead Registration First-to-Register Dedupe, Site Visit OTP, and CP Pulse Analytics...');
    const regPrimary = await registerLeadWithDeveloper({
      tenantId,
      leadId: cpBreachedLead._id.toString(),
      developerName: 'Skyline Infrastructure',
      projectName: 'Skyline Elysium',
      validityDays: 45,
      submittedVia: 'Tharo Developer Portal',
      channelPartnerName: 'Apex Advisory CP',
      actor: 'Vikram Joshi'
    });
    assert.equal(regPrimary.conflict, false);
    assert.equal(regPrimary.registration.status, 'Accepted');

    const cpDuplicateLead = await RealEstateLead.create({
      tenantId,
      vertical: 'broker_os',
      recordType: 'lead',
      stage: 'New',
      name: 'Meera Nair Duplicate Sub-Broker',
      phone: '+919820771002',
      country: 'IN',
      source: '99acres',
      interestedProject: 'Skyline Elysium',
      assignedAgentName: 'Sub-Broker Kunal'
    });
    const regDuplicate = await registerLeadWithDeveloper({
      tenantId,
      leadId: cpDuplicateLead._id.toString(),
      developerName: 'Skyline Infrastructure',
      projectName: 'Skyline Elysium',
      validityDays: 45,
      submittedVia: 'WhatsApp',
      channelPartnerName: 'Sub-Broker Kunal',
      actor: 'Sub-Broker Kunal'
    });
    assert.equal(regDuplicate.conflict, true, 'Second CP registration for same phone + project must flag duplicate conflict');
    assert.equal(regDuplicate.registration.status, 'Rejected - Duplicate');

    const cpVisit = await RealEstateSiteVisit.create({
      tenantId,
      vertical: 'broker_os',
      clientName: cpBreachedLead.name,
      clientPhone: cpBreachedLead.phone,
      agentName: 'Vikram Joshi',
      projectNameOrProperty: 'Skyline Elysium',
      scheduledAt: new Date(Date.now() + 86400000),
      status: 'Booked',
      visitProofOtp: '4829',
      channelPartnerName: 'Apex Advisory CP',
      registrationCode: regPrimary.registration.registrationCode
    });
    assert.equal(cpVisit.visitProofOtp, '4829');

    const cpAnalytics = await computeDeveloperSalesAnalytics({
      tenantId,
      vertical: 'broker_os',
      range: '30d'
    });
    assert.ok(cpAnalytics.tatStats, 'CP analytics must include 15m TAT stats');
    assert.ok(cpAnalytics.tatStats.totalFirstCalledCount >= 1, 'CP analytics must count first-called leads');
    assert.equal(cpAnalytics.tatStats.calledWithinTatCount, 0, '30m delayed lead must not count as called within 15m TAT');
    assert.ok(cpAnalytics.tatStats.avgFirstCallTatMinutes >= 25, 'CP analytics avgFirstCallTatMinutes must reflect delayed first call');
    assert.ok(cpAnalytics.developerRegistrations.total >= 2, 'CP analytics must aggregate developer registrations');
    assert.ok(cpAnalytics.developerRegistrations.accepted >= 1, 'CP analytics must count accepted registrations');
    assert.ok(cpAnalytics.developerRegistrations.rejected >= 1, 'CP analytics must count rejected duplicate registrations');

    console.log('All hardened Developer + Channel Partner Clients & Calling UX workflow assertions passed cleanly!');
  } finally {
    await Promise.all([
      CallRecord.deleteMany({ tenantId: tenant._id }),
      Message.deleteMany({ tenantId: tenant._id }),
      Customer.deleteMany({ tenantId: tenant._id }),
      RealEstateSiteVisit.deleteMany({ tenantId }),
      RealEstateDeal.deleteMany({ tenantId }),
      RealEstateLead.deleteMany({ tenantId }),
      WalletTransaction.deleteMany({ tenantId: tenant._id }),
      Tenant.deleteOne({ _id: tenant._id })
    ]);
    await mongoose.disconnect();
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error('Workflow verification failed:', err);
  process.exit(1);
});
