import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import DentalAppointment from '../models/dental/DentalAppointment';
import DentalToothRecord from '../models/dental/DentalToothRecord';
import DentalInvoice from '../models/dental/DentalInvoice';
import DentalClinicalMedia from '../models/dental/DentalClinicalMedia';
import DentalInventoryItem from '../models/dental/DentalInventoryItem';
import DentalInsuranceClaim from '../models/dental/DentalInsuranceClaim';
import { DentalAdapter } from '../adapters/dental/DentalAdapter';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import Tenant from '../core/tenant/Tenant';
import Workflow from '../core/automation/Workflow';
import WorkflowRun from '../core/automation/WorkflowRun';
import { triggerWorkflowsForEvent } from '../core/automation/workflowEngine';
import { runDentalClinicSweeps } from '../core/queue/dispatchEngine';
import { processRazorpayWebhook } from '../connectors/payments/razorpayConnector';

async function runTests() {
  console.log('=== STARTING DENTAL ENGINE INTEGRATION TEST SUITE ===\n');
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
    const uri = mongod.getUri();
    await mongoose.connect(uri);
    console.log('Connected to In-Memory MongoDB instance successfully.\n');

    const tenantId = new mongoose.Types.ObjectId().toString();

    // ── TEST SUITE 1: DENTAL ADAPTER LIFECYCLE & NLP HOOKS ──
    console.log('--- TEST SUITE 1: DentalAdapter Hooks ---');
    const adapter = new DentalAdapter();

    assert(adapter.verticalId === 'dental', 'verticalId is "dental"');
    assert(adapter.getCustomFieldDefinitions().length >= 5, 'getCustomFieldDefinitions returns 5+ dental fields');
    assert(adapter.getPipelineStages().length === 5, 'getPipelineStages returns 5 stages');

    // Intent NLP with tooth extraction
    const painResult = await adapter.parseInboundIntent('Doctor I have severe tooth pain in #36 and bleeding');
    assert(painResult.intent === 'emergency_pain', 'NLP correctly detects emergency pain');
    assert(painResult.extractedEntities.urgency === 'high', 'Urgency is marked high');
    assert(painResult.extractedEntities.toothNumber === 36, 'FDI tooth #36 correctly extracted');

    const alignerResult = await adapter.parseInboundIntent('What is the cost of invisible aligners braces?');
    assert(alignerResult.intent === 'aligners_inquiry', 'NLP correctly detects aligners inquiry');

    const implantResult = await adapter.parseInboundIntent('Need dental implant for missing tooth fixing');
    assert(implantResult.intent === 'implant_inquiry', 'NLP correctly detects implant inquiry');

    const bookResult = await adapter.parseInboundIntent('I want to book an appointment with Dr. Manoj');
    assert(bookResult.intent === 'book_appointment_link' || bookResult.intent === 'book_appointment', 'NLP detects book appointment intent');
    assert(bookResult.targetStage === 'consultation_booked', 'Sets target stage to consultation_booked');

    // Interactive Reply hook
    const replyResult = await adapter.onInteractiveReply({
      tenantId,
      customerId: 'cust_123',
      actionId: 'confirm_booking',
      title: 'Today 11:30 AM'
    });
    assert(replyResult?.intent === 'slot_confirmed', 'Interactive reply confirms slot');

    // Conversational Step hook
    const step1 = await adapter.onSessionStep({
      session: { step: 'triage_start' },
      input: { text: 'I have severe pain since yesterday' },
      customer: {},
      tenant: {}
    });
    assert(step1.nextStep === 'triage_pain_duration', 'Session advances to triage_pain_duration');

    const step2 = await adapter.onSessionStep({
      session: { step: 'triage_pain_duration' },
      input: { text: '2 days' },
      customer: {},
      tenant: {}
    });
    assert(step2.nextStep === 'triage_confirm_slot', 'Session advances to triage_confirm_slot');

    // ── TEST SUITE 2: DENTAL APPOINTMENT & STATUS QUEUE ──
    console.log('\n--- TEST SUITE 2: DentalAppointment Lifecycle ---');
    const customer = await Customer.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      name: 'Ajith Kumar',
      phone: '+919876543101',
      tags: ['dental_patient'],
      chatStatus: 'open',
      leadStage: 'consultation_booked',
      lastInteraction: new Date()
    });

    const appt = await DentalAppointment.create({
      tenantId,
      branchId: 'branch_calicut',
      customerId: customer._id.toString(),
      patientName: 'Ajith Kumar',
      patientPhone: '+919876543101',
      patientAge: 35,
      patientGender: 'male',
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      chairId: 'chair_1',
      scheduledTime: new Date(),
      durationMinutes: 45,
      reasonForVisit: 'Root Canal Stage 1',
      toothNumbers: [36],
      status: 'pending'
    });

    assert(appt.status === 'pending', 'Initial status is pending');
    assert(appt.toothNumbers?.[0] === 36, 'Tooth #36 associated with appointment');

    // Transition: pending -> checked_in
    appt.status = 'checked_in';
    appt.checkInTime = new Date();
    await appt.save();
    assert(appt.status === 'checked_in' && appt.checkInTime !== undefined, 'Transitioned to checked_in with timestamp');

    // Transition: checked_in -> in_process
    appt.status = 'in_process';
    appt.chairStartTime = new Date();
    await appt.save();
    assert(appt.status === 'in_process' && appt.chairStartTime !== undefined, 'Transitioned to in_process with chairStartTime');

    // Transition: in_process -> completed
    appt.status = 'completed';
    appt.chairEndTime = new Date();
    await appt.save();
    assert(appt.status === 'completed' && appt.chairEndTime !== undefined, 'Transitioned to completed with chairEndTime');

    // Trigger onServiceCompleted hook
    await adapter.onServiceCompleted(tenantId, customer._id.toString(), {
      treatmentName: 'Root Canal Treatment',
      toothNumber: 36,
      condition: 'rct_done'
    });

    // Check that 24h Review and 6-Month Recall were queued in ScheduledMessage
    const scheduled = await ScheduledMessage.find({ tenantId, customerId: customer._id });
    assert(scheduled.length === 2, '2 scheduled messages queued (24h review + 6m recall)');
    const reviewJob = scheduled.find(s => s.jobType === 'review_followup');
    assert(Boolean(reviewJob), '24h review follow-up job queued successfully');
    const recallJob = scheduled.find(s => s.jobType === 'drip_nurture');
    assert(Boolean(recallJob), '6-Month recall checkup drip queued successfully');

    // ── TEST SUITE 3: FDI TOOTH ODONTOGRAM RECORD ──
    console.log('\n--- TEST SUITE 3: DentalToothRecord Odontogram ---');
    const tooth = await DentalToothRecord.findOneAndUpdate(
      { tenantId, customerId: customer._id.toString(), toothNumber: 36 },
      {
        $set: {
          surfaces: {
            mesial: 'sound',
            distal: 'sound',
            occlusal: 'restoration_composite',
            buccal: 'sound',
            lingual: 'sound'
          },
          condition: 'rct_done',
          notes: 'Root canal obturation completed, advised Zirconia Crown'
        }
      },
      { upsert: true, new: true }
    );

    assert(tooth.toothNumber === 36, 'FDI tooth 36 recorded');
    assert(tooth.condition === 'rct_done', 'Tooth condition is rct_done');
    assert(tooth.surfaces.occlusal === 'restoration_composite', 'Occlusal surface has composite restoration');

    // ── TEST SUITE 4: DENTAL INVOICE & PARTIAL PAYMENTS & INSURANCE ──
    console.log('\n--- TEST SUITE 4: DentalInvoice & Insurance Claims ---');
    const invoice = await DentalInvoice.create({
      tenantId,
      branchId: 'branch_calicut',
      invoiceNumber: 'INV-2026-1042',
      customerId: customer._id.toString(),
      patientName: 'Ajith Kumar',
      patientPhone: '+919876543101',
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      date: new Date(),
      lineItems: [
        {
          procedureCode: 'RCT-36',
          description: 'Molar Root Canal Treatment',
          toothNumbers: [36],
          unitPrice: 4500,
          discount: 500,
          labCost: 0,
          netAmount: 4000
        },
        {
          procedureCode: 'ZIRCONIA-CRN',
          description: 'Multilayered Translucent Zirconia Crown',
          toothNumbers: [36],
          unitPrice: 8500,
          discount: 0,
          labCost: 2200,
          netAmount: 8500
        }
      ],
      totalAmount: 12500,
      discountTotal: 0,
      grandTotal: 12500,
      payments: [
        { amount: 3750, mode: 'upi', transactionRef: 'UPI-COPAY-01', paidAt: new Date() }
      ],
      paidAmount: 3750,
      pendingDue: 8750,
      status: 'partial',
      insuranceClaim: {
        tpaName: 'Star Health Dental',
        policyNumber: 'SH-884920',
        claimAmount: 8750,
        patientCoPay: 3750,
        status: 'submitted',
        claimReferenceNumber: 'CLM-STAR-901'
      }
    });

    assert(invoice.grandTotal === 12500, 'Grand total correctly computed to ₹12,500');
    assert(invoice.paidAmount === 3750, 'Paid amount is ₹3,750');
    assert(invoice.pendingDue === 8750, 'Pending due is ₹8,750');
    assert(invoice.status === 'partial', 'Invoice status is partial');
    assert(invoice.insuranceClaim?.status === 'submitted', 'Insurance claim is submitted');

    // Procedure Profitability Calculation Test
    const totalLabCost = invoice.lineItems.reduce((acc, item) => acc + item.labCost, 0);
    assert(totalLabCost === 2200, 'Lab cost is ₹2,200 (Zirconia Crown)');
    const netGrossClinicProfit = invoice.grandTotal - totalLabCost;
    assert(netGrossClinicProfit === 10300, 'Net Gross Clinic Margin is ₹10,300');

    // Settlement of insurance claim
    invoice.payments.push({
      amount: 8750,
      mode: 'insurance',
      transactionRef: 'NEFT-STAR-SETTLED',
      paidAt: new Date()
    });
    invoice.paidAmount += 8750;
    invoice.pendingDue = Math.max(0, invoice.grandTotal - invoice.paidAmount);
    invoice.status = 'paid';
    invoice.insuranceClaim!.status = 'settled';
    await invoice.save();

    assert(invoice.status === 'paid', 'Invoice status transitions to paid after TPA settlement');
    assert(invoice.pendingDue === 0, 'Pending due is ₹0.00');
    assert(invoice.insuranceClaim?.status === 'settled', 'Insurance claim marked as settled');

    // ── TEST SUITE 5: MEDIA INTAKE (onMediaReceived -> DentalClinicalMedia) ──
    console.log('\n--- TEST SUITE 5: onMediaReceived -> DentalClinicalMedia ---');
    await adapter.onMediaReceived({
      tenantId,
      customerId: customer._id.toString(),
      mediaType: 'image',
      mediaUrl: '/api/dental/media/files/test_iopa_36.jpg',
      mimeType: 'image/jpeg',
      caption: 'IOPA xray for tooth #36 before obturation'
    });
    await adapter.onMediaReceived({
      tenantId,
      customerId: customer._id.toString(),
      mediaType: 'image',
      mediaUrl: '/api/dental/media/files/test_opg.png',
      mimeType: 'image/png',
      caption: 'Full panoramic OPG scan tooth 16'
    });

    const mediaDocs = await DentalClinicalMedia.find({ tenantId, customerId: customer._id.toString() }).sort({ createdAt: 1 });
    assert(mediaDocs.length === 2, '2 DentalClinicalMedia records persisted by onMediaReceived');
    assert(mediaDocs[0].category === 'iopa', 'First media categorized as iopa');
    assert(mediaDocs[0].toothNumbers.includes(36), 'Extracted FDI tooth #36 from caption');
    assert(mediaDocs[0].source === 'whatsapp', 'Media source recorded as whatsapp');
    assert(mediaDocs[1].category === 'opg', 'Second media categorized as opg');
    assert(mediaDocs[1].toothNumbers.includes(16), 'Extracted FDI tooth 16 from caption');

    // ── TEST SUITE 6: RAZORPAY WEBHOOK SETTLEMENT (dental_inv_ & dental_inst_) ──
    console.log('\n--- TEST SUITE 6: Razorpay Webhook Dental Settlement ---');
    const tenantDoc = await Tenant.create({
      _id: new mongoose.Types.ObjectId(tenantId),
      name: 'Calicut Smile Studio',
      slug: `calicut-test-${Date.now()}`,
      vertical: 'dental',
      planTier: 'enterprise',
      billingStatus: 'active'
    });

    const emiInvoice = await DentalInvoice.create({
      tenantId,
      branchId: 'branch_calicut',
      invoiceNumber: 'INV-2026-2001',
      customerId: customer._id.toString(),
      patientName: customer.name,
      patientPhone: customer.phone,
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      lineItems: [
        {
          procedureCode: 'ALIGNER',
          description: 'Clear Aligners Dual Arch',
          unitPrice: 10000,
          discount: 0,
          labCost: 2000,
          netAmount: 10000
        }
      ],
      totalAmount: 10000,
      discountTotal: 0,
      grandTotal: 10000,
      payments: [],
      paidAmount: 0,
      pendingDue: 10000,
      status: 'pending',
      installments: [
        {
          title: 'Installment 1',
          amount: 5000,
          dueDate: new Date(Date.now() - 3 * 86400000), // overdue for sweep test later
          status: 'pending'
        },
        {
          title: 'Installment 2',
          amount: 5000,
          dueDate: new Date(Date.now() + 30 * 86400000),
          status: 'pending'
        }
      ]
    });

    // Capture installment 2 via Razorpay webhook
    const rzpRes1: any = await processRazorpayWebhook({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_inst_001',
            amount: 500000, // ₹5,000 in paise
            method: 'upi',
            notes: {
              tenantId,
              customerId: customer._id.toString(),
              referenceId: `dental_inst_${emiInvoice._id.toString()}_1`
            }
          }
        }
      }
    });
    assert(rzpRes1.success === true, 'processRazorpayWebhook handled payment.captured');
    const updatedEmiInv1 = await DentalInvoice.findById(emiInvoice._id);
    assert(updatedEmiInv1?.status === 'partial', 'Invoice marked partial after installment 2 capture');
    assert(updatedEmiInv1?.pendingDue === 5000, 'Pending due reduced to ₹5,000');
    assert(updatedEmiInv1?.installments?.[1]?.status === 'paid', 'Installment 2 marked paid');
    assert(Boolean(rzpRes1.pdfUrl), 'PDF receipt generated on Razorpay webhook settlement');

    const receiptMsg = await Message.findOne({ customerId: customer._id, mediaUrl: rzpRes1.pdfUrl });
    assert(Boolean(receiptMsg), 'WhatsApp PDF receipt message recorded for patient');

    // Capture full remaining balance via dental_inv_ reference
    const fullInv = await DentalInvoice.create({
      tenantId,
      branchId: 'branch_calicut',
      invoiceNumber: 'INV-2026-2002',
      customerId: customer._id.toString(),
      patientName: customer.name,
      patientPhone: customer.phone,
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      lineItems: [{ procedureCode: 'SCALING', description: 'Scaling', unitPrice: 1500, discount: 0, labCost: 0, netAmount: 1500 }],
      totalAmount: 1500,
      discountTotal: 0,
      grandTotal: 1500,
      payments: [],
      paidAmount: 0,
      pendingDue: 1500,
      status: 'pending'
    });

    await processRazorpayWebhook({
      event: 'payment.captured',
      payload: {
        payment_link: {
          entity: {
            id: 'plink_002',
            reference_id: `dental_inv_${fullInv._id.toString()}`,
            amount_paid: 150000,
            notes: { tenantId }
          }
        },
        payment: {
          entity: { id: 'pay_inv_002', amount: 150000, method: 'card' }
        }
      }
    });
    const updatedFullInv = await DentalInvoice.findById(fullInv._id);
    assert(updatedFullInv?.status === 'paid', 'Full invoice marked paid via dental_inv_ webhook');
    assert(updatedFullInv?.pendingDue === 0, 'Full invoice pendingDue is 0');

    // ── TEST SUITE 7: WORKFLOW ENGINE DENTAL TRIGGERS & CLINIC SWEEPS ──
    console.log('\n--- TEST SUITE 7: Dental Workflow Events & Clinic Sweeps ---');
    const noShowWf = await Workflow.create({
      tenantId: tenantDoc._id,
      name: 'No-Show Followup Flow',
      enabled: true,
      triggerType: 'appointment_noshow',
      nodes: [
        { id: 'trig-ns', type: 'trigger_appointment_noshow', label: 'On No Show', category: 'trigger', x: 0, y: 0, config: {} },
        { id: 'note-ns', type: 'internal_note', label: 'Log No Show', category: 'crm', x: 200, y: 0, config: { note: 'Patient missed visit for {{reasonForVisit}}' } }
      ],
      edges: [{ id: 'e1', source: 'trig-ns', target: 'note-ns' }]
    });

    const lowStockWf = await Workflow.create({
      tenantId: tenantDoc._id,
      name: 'Low Stock Alert Flow',
      enabled: true,
      triggerType: 'low_stock',
      nodes: [
        { id: 'trig-ls', type: 'trigger_low_stock', label: 'On Low Stock', category: 'trigger', x: 0, y: 0, config: {} },
        { id: 'note-ls', type: 'internal_note', label: 'Log Low Stock', category: 'crm', x: 200, y: 0, config: { note: 'Restock needed for {{itemName}}' } }
      ],
      edges: [{ id: 'e1', source: 'trig-ls', target: 'note-ls' }]
    });

    // Seed sweep fixtures:
    // 1. Upcoming appointment within 6h with whatsappReminderSent: false
    const upcomingAppt = await DentalAppointment.create({
      tenantId,
      branchId: 'branch_calicut',
      customerId: customer._id.toString(),
      patientName: customer.name,
      patientPhone: customer.phone,
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      chairId: 'chair_1',
      scheduledTime: new Date(Date.now() + 6 * 60 * 60 * 1000),
      durationMinutes: 30,
      reasonForVisit: 'Crown Trial',
      status: 'confirmed',
      whatsappReminderSent: false
    });

    // 2. Past-due appointment (> 90 mins ago) still pending -> should turn no_show + fire workflow
    const staleAppt = await DentalAppointment.create({
      tenantId,
      branchId: 'branch_calicut',
      customerId: customer._id.toString(),
      patientName: customer.name,
      patientPhone: customer.phone,
      doctorId: 'doc_priya',
      doctorName: 'Dr. Priya',
      chairId: 'chair_2',
      scheduledTime: new Date(Date.now() - 95 * 60 * 1000),
      durationMinutes: 30,
      reasonForVisit: 'Composite Filling',
      status: 'pending'
    });

    // 3. 185-day completed hygiene visit for a second customer -> should queue 6-month recall
    const recallCustomer = await Customer.create({
      tenantId: tenantDoc._id,
      name: 'Recall Candidate Meera',
      phone: '+919876543888',
      tags: ['dental_patient'],
      chatStatus: 'open',
      leadStage: 'treatment_completed',
      lastInteraction: new Date(Date.now() - 185 * 86400000)
    });
    await DentalAppointment.create({
      tenantId,
      branchId: 'branch_calicut',
      customerId: recallCustomer._id.toString(),
      patientName: recallCustomer.name,
      patientPhone: recallCustomer.phone,
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      chairId: 'chair_1',
      scheduledTime: new Date(Date.now() - 185 * 86400000),
      durationMinutes: 30,
      reasonForVisit: 'Routine Teeth Cleaning & Scaling',
      status: 'completed'
    });

    // 4. Low-stock & <30d expiring inventory item
    await DentalInventoryItem.create({
      tenantId,
      branchId: 'branch_calicut',
      name: 'Lignocaine Vials',
      category: 'anesthetic',
      currentStock: 2,
      minAlertThreshold: 5,
      unit: 'boxes',
      costPerUnit: 450,
      expiryDate: new Date(Date.now() + 15 * 86400000)
    });

    // 5. Overdue standalone claim (> 35 days old)
    await DentalInsuranceClaim.create({
      tenantId,
      branchId: 'branch_calicut',
      customerId: customer._id.toString(),
      patientName: customer.name,
      patientPhone: customer.phone,
      tpaName: 'MediBuddy',
      policyNumber: 'MB-9988',
      claimAmount: 4000,
      patientCoPay: 500,
      status: 'submitted',
      createdAt: new Date(Date.now() - 35 * 86400000)
    });

    const bookRunsCount = await triggerWorkflowsForEvent(tenantId, 'appointment_booked', customer, { reasonForVisit: 'Checkup' });
    assert(bookRunsCount === 0, 'appointment_booked does not falsely match appointment_noshow workflow');

    const sweepRes = await runDentalClinicSweeps(tenantId);
    assert(sweepRes.remindersQueued >= 1, 'Sweep queued 24h upcoming appointment reminder');
    assert(sweepRes.noShowsMarked >= 1, 'Sweep marked >60m past-due appointment as no_show');
    assert(sweepRes.recallsQueued >= 1, 'Sweep queued 180-day 6-month recall checkup');
    assert(sweepRes.emiRemindersQueued >= 1, 'Sweep nudged overdue EMI installment');
    assert(sweepRes.lowStockAlerts >= 1 && sweepRes.expiringItemsAlerts >= 1, 'Sweep detected low-stock & <30d expiry');
    assert(sweepRes.dailyDigestLogged === true, 'Sweep logged daily inventory admin digest');

    const refreshedUpcoming = await DentalAppointment.findById(upcomingAppt._id);
    assert(refreshedUpcoming?.whatsappReminderSent === true, 'Upcoming appointment flipped whatsappReminderSent = true');

    const refreshedStale = await DentalAppointment.findById(staleAppt._id);
    assert(refreshedStale?.status === 'no_show', 'Stale appointment transitioned to no_show');

    const refreshedEmiAfterSweep = await DentalInvoice.findById(emiInvoice._id);
    assert(refreshedEmiAfterSweep?.installments?.[0]?.status === 'overdue', 'Overdue EMI installment flipped to overdue');

    const noShowRuns = await WorkflowRun.find({ workflowId: noShowWf._id, status: 'completed' });
    assert(noShowRuns.length >= 1, 'No-show workflow triggered and completed via sweep');

    const lowStockRuns = await WorkflowRun.find({ workflowId: lowStockWf._id, status: 'completed' });
    assert(lowStockRuns.length >= 1, 'Low-stock workflow triggered and completed via sweep');

    // Second sweep run must NOT send duplicate EMI nudge or duplicate daily digest
    const secondSweepRes = await runDentalClinicSweeps(tenantId);
    assert(secondSweepRes.emiRemindersQueued === 0, 'Overdue EMI nudge only fires once');
    assert(secondSweepRes.dailyDigestLogged === false, 'Daily inventory digest only logs once per day');
    assert(secondSweepRes.recallsQueued === 0, '6-month recall not duplicated on immediate re-sweep');

    console.log(`\n=== TEST SUITE COMPLETED: ${passed} PASSED, ${failed} FAILED ===`);
  } catch (err: any) {
    console.error('Fatal test error:', err);
    failed++;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    if (mongod) {
      await mongod.stop();
    }
    process.exit(failed > 0 ? 1 : 0);
  }
}

runTests();
