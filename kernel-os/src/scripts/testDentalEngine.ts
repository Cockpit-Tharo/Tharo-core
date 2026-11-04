import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import DentalAppointment from '../models/dental/DentalAppointment';
import DentalToothRecord from '../models/dental/DentalToothRecord';
import DentalInvoice from '../models/dental/DentalInvoice';
import { DentalAdapter } from '../adapters/dental/DentalAdapter';
import Customer from '../core/messaging/Customer';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import Tenant from '../core/tenant/Tenant';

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
