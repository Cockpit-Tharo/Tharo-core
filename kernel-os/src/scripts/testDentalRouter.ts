import express from 'express';
import http from 'http';
import axios from 'axios';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import dentalRouter from '../core/dental/dentalRouter';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import { signAccessToken } from '../core/auth/authService';

async function runRouterTests() {
  console.log('=== STARTING DENTAL EXPRESS ROUTER END-TO-END TESTS ===\n');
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
  let server: http.Server | null = null;

  try {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());

    // Create demo tenant
    const tenant = await Tenant.create({
      name: 'ABC Dental Calicut',
      slug: 'tharo-demo',
      vertical: 'dental',
      planTier: 'enterprise',
      billingStatus: 'active',
      entitlements: {
        maxWhatsAppNumbers: 5,
        maxAgentSeats: 20,
        hasMultiBranchRouting: true,
        hasCustomDomainAdapter: true,
        hasVoiceTranscription: true
      }
    });

    const app = express();
    app.use(express.json());
    app.use('/api/dental', dentalRouter);

    // Create signed JWT token
    const token = signAccessToken({
      userId: 'admin_123',
      role: 'SUPER_ADMIN',
      tenantId: tenant._id.toString(),
      email: 'admin@tharo.io'
    });

    // Start ephemeral server
    const port = 5928;
    server = app.listen(port);
    const client = axios.create({
      baseURL: `http://localhost:${port}/api/dental`,
      headers: { 
        'Authorization': `Bearer ${token}`,
        'x-tenant-id': tenant._id.toString() 
      }
    });

    // 1. GET /branches
    const branchesRes = await client.get('/branches');
    assert(branchesRes.status === 200, 'GET /branches returns 200 OK');
    assert(branchesRes.data.branches.length >= 1, 'Returns clinic branches list');

    // 2. POST /seed-mock
    const seedRes = await client.post('/seed-mock');
    assert(seedRes.status === 201, 'POST /seed-mock returns 201 Created');
    assert(seedRes.data.seeded === true, 'Seeded mock dental dataset successfully');

    // 3. GET /dashboard
    const dashRes = await client.get('/dashboard');
    assert(dashRes.status === 200, 'GET /dashboard returns 200 OK');
    assert(dashRes.data.metrics.appointments.total >= 5, 'Top KPI pulse cards computed with 5+ appointments');
    assert(dashRes.data.liveQueue.length >= 5, 'Live queue populated with appointments');
    assert(dashRes.data.doctorsActivity.length >= 3, 'Doctors activity window populated (Dr. Manoj, Dr. Priya, Dr. Suresh)');

    // 4. GET /appointments
    const apptsRes = await client.get('/appointments');
    assert(apptsRes.status === 200, 'GET /appointments returns 200 OK');
    assert(apptsRes.data.appointments.length >= 5, 'Appointments returned');

    // 5. POST /appointments
    const newApptRes = await client.post('/appointments', {
      branchId: 'branch_calicut',
      patientName: 'Sneha Nair',
      patientPhone: '+919876543299',
      patientAge: 27,
      patientGender: 'female',
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      chairId: 'chair_1',
      scheduledTime: new Date().toISOString(),
      durationMinutes: 30,
      reasonForVisit: 'Severe Molar Pain',
      toothNumbers: [46],
      notes: 'New patient intake'
    });
    assert(newApptRes.status === 201, 'POST /appointments creates new appointment');
    const createdAppt = newApptRes.data.appointment;
    assert(createdAppt.patientName === 'Sneha Nair', 'Patient name saved');
    assert(createdAppt.status === 'pending', 'Status initialized to pending');

    // Verify Automated WhatsApp Booking Confirmation Message Dispatched
    const confirmMsg = await Message.findOne({ customerId: createdAppt.customerId, direction: 'outbound' });
    assert(Boolean(confirmMsg), 'Instant WhatsApp booking confirmation message created in thread');
    assert(Boolean(confirmMsg?.content?.includes('confirmed')), 'Message states appointment is confirmed');
    assert(Boolean(confirmMsg?.content?.includes('Dr. Manoj')), 'Message includes assigned doctor');

    // Verify Automated WhatsApp 2-Hour Reminder Scheduled
    const reminderJob = await ScheduledMessage.findOne({
      customerId: createdAppt.customerId,
      jobType: 'appointment_reminder'
    });
    assert(Boolean(reminderJob), 'Automated 2-hour WhatsApp reminder scheduled in queue');
    assert(reminderJob?.status === 'pending', 'Reminder job status is pending');
    assert(reminderJob?.priority === 1, 'Reminder job priority is 1 (High priority transactional)');

    // 6. PATCH /appointments/:id/status
    const patchStatusRes = await client.patch(`/appointments/${createdAppt._id}/status`, {
      status: 'checked_in'
    });
    assert(patchStatusRes.status === 200, 'PATCH status returns 200 OK');
    assert(patchStatusRes.data.appointment.status === 'checked_in', 'Status changed to checked_in');

    // 6b. PUT /appointments/:id (Edit & Update CRUD operation)
    const putApptRes = await client.put(`/appointments/${createdAppt._id}`, {
      reasonForVisit: 'Deep Composite Restoration',
      notes: 'Patient requested numbing gel'
    });
    assert(putApptRes.status === 200, 'PUT /appointments/:id returns 200 OK');
    assert(putApptRes.data.appointment.reasonForVisit === 'Deep Composite Restoration', 'Updated reason for visit saved');
    assert(putApptRes.data.appointment.notes === 'Patient requested numbing gel', 'Updated notes saved');

    // 6c. Test Appointment Deletion (DELETE CRUD operation)
    const tempApptRes = await client.post('/appointments', {
      branchId: 'branch_calicut',
      patientName: 'Test Temp Patient',
      patientPhone: '+919876543201',
      doctorId: 'doc_suresh',
      doctorName: 'Dr. Suresh',
      chairId: 'chair_3',
      scheduledTime: new Date(Date.now() + 10 * 86400000).toISOString(),
      durationMinutes: 30,
      reasonForVisit: 'Quick Checkup'
    });
    assert(tempApptRes.status === 201, 'Created temp appointment for delete test');
    const tempId = tempApptRes.data.appointment._id;
    const deleteApptRes = await client.delete(`/appointments/${tempId}`);
    assert(deleteApptRes.status === 200, 'DELETE /appointments/:id returns 200 OK');
    assert(deleteApptRes.data.success === true, 'Delete success flag true');

    // 7. PUT & GET /chart/:customerId/tooth/:number
    const custId = createdAppt.customerId;
    const putToothRes = await client.put(`/chart/${custId}/tooth/46`, {
      surfaces: { mesial: 'sound', distal: 'sound', occlusal: 'caries', buccal: 'sound', lingual: 'sound' },
      condition: 'caries',
      notes: 'Deep occlusal pit caries',
      doctorId: 'doc_manoj'
    });
    assert(putToothRes.status === 200, 'PUT /chart/:customerId/tooth/46 updates tooth record');
    assert(putToothRes.data.toothRecord.toothNumber === 46, 'Tooth 46 saved');

    const getChartRes = await client.get(`/chart/${custId}`);
    assert(getChartRes.status === 200, 'GET /chart/:customerId returns 200 OK');
    assert(getChartRes.data.records.length >= 1, 'Tooth records retrieved for customer');

    // 8. POST & GET /invoices
    const createInvRes = await client.post('/invoices', {
      customerId: custId,
      patientName: 'Sneha Nair',
      patientPhone: '+919876543299',
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      lineItems: [
        {
          procedureCode: 'COMPOSITE',
          description: 'Aesthetic Light Cure Composite (Tooth 46)',
          toothNumbers: [46],
          unitPrice: 1800,
          discount: 200,
          labCost: 0,
          netAmount: 1600
        }
      ],
      discountTotal: 0,
      payments: [
        { amount: 1600, mode: 'upi', transactionRef: 'UPI-SNEHA-99' }
      ]
    });
    assert(createInvRes.status === 201, 'POST /invoices generates invoice');
    assert(createInvRes.data.invoice.grandTotal === 1600, 'Grand total computed');
    assert(createInvRes.data.invoice.status === 'paid', 'Status is paid after full UPI settlement');

    // 9. POST /invoices/:id/payment (partial payment test)
    const partialInvRes = await client.post('/invoices', {
      customerId: custId,
      patientName: 'Sneha Nair',
      patientPhone: '+919876543299',
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      lineItems: [
        {
          procedureCode: 'RCT',
          description: 'Molar Root Canal (Tooth 46)',
          toothNumbers: [46],
          unitPrice: 4500,
          discount: 0,
          labCost: 0,
          netAmount: 4500
        }
      ],
      payments: [
        { amount: 2000, mode: 'cash' }
      ]
    });
    const partialInv = partialInvRes.data.invoice;
    assert(partialInv.status === 'partial', 'Invoice status is partial');
    assert(partialInv.pendingDue === 2500, 'Pending due is ₹2,500');

    // Record second payment to clear dues
    const payRes = await client.post(`/invoices/${partialInv._id}/payment`, {
      amount: 2500,
      mode: 'upi',
      transactionRef: 'UPI-CLEAR-DUE'
    });
    assert(payRes.status === 200, 'POST /invoices/:id/payment succeeds');
    assert(payRes.data.invoice.pendingDue === 0, 'Pending due is now ₹0.00');
    assert(payRes.data.invoice.status === 'paid', 'Status updated to paid');

    // 9b. POST /invoices/:id/send-whatsapp
    const sendWaRes = await client.post(`/invoices/${partialInv._id}/send-whatsapp`, {});
    assert(sendWaRes.status === 200, 'POST /invoices/:id/send-whatsapp returns 200 OK');
    assert(sendWaRes.data.success === true, 'WhatsApp invoice receipt sent');
    assert(sendWaRes.data.content.includes(partialInv.invoiceNumber), 'Message content includes invoice number');

    // 10. GET & PATCH /insurance-claims
    const claimsRes = await client.get('/insurance-claims');
    assert(claimsRes.status === 200, 'GET /insurance-claims returns 200 OK');
    assert(claimsRes.data.claims.length >= 1, 'Insurance claims retrieved');
    const claim = claimsRes.data.claims[0];

    const patchClaimRes = await client.patch(`/insurance-claims/${claim.invoiceId}/status`, {
      status: 'settled',
      claimReferenceNumber: 'UTR-SETTLED-889'
    });
    assert(patchClaimRes.status === 200, 'PATCH /insurance-claims/:id/status updates claim to settled');
    assert(patchClaimRes.data.invoice.insuranceClaim.status === 'settled', 'Claim status marked settled in DB');

    // 11. Overlap Conflict Detection (Attempt double-booking on same chair & doctor)
    try {
      await client.post('/appointments', {
        branchId: 'branch_calicut',
        patientName: 'Anil Warrier',
        patientPhone: '+919876543300',
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        scheduledTime: createdAppt.scheduledTime, // Exact same time
        durationMinutes: 30,
        reasonForVisit: 'Crown Fitting'
      });
      assert(false, 'Should have failed with schedule conflict 409');
    } catch (conflictErr: any) {
      assert(conflictErr.response?.status === 409, 'Schedule conflict returns HTTP 409 Conflict');
      assert(conflictErr.response?.data?.code === 'SCHEDULE_CONFLICT', 'Error code is SCHEDULE_CONFLICT');
    }

    // 12. Negative Discount Clamping
    const negativeDiscRes = await client.post('/invoices', {
      customerId: custId,
      patientName: 'Test Clamping',
      patientPhone: '+919876543301',
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      lineItems: [
        {
          procedureCode: 'XRAY',
          description: 'IOPA X-Ray',
          unitPrice: 300,
          discount: 1000 // Exceeds unit price
        }
      ],
      discountTotal: 500 // Exceeds total
    });
    assert(negativeDiscRes.status === 201, 'POST /invoices with large discount accepted');
    assert(negativeDiscRes.data.invoice.lineItems[0].netAmount === 0, 'Line item netAmount clamped to 0');
    assert(negativeDiscRes.data.invoice.grandTotal === 0, 'Grand total clamped to 0');
    assert(negativeDiscRes.data.invoice.pendingDue === 0, 'Pending due clamped to 0');

    // 13. Idempotent Claim Settlement (Repeated PATCH 'settled' does not inject duplicate payments)
    const repeatClaimRes = await client.patch(`/insurance-claims/${claim.invoiceId}/status`, {
      status: 'settled',
      claimReferenceNumber: 'UTR-SETTLED-889-REPEAT'
    });
    assert(repeatClaimRes.status === 200, 'Repeated settled PATCH returns 200');
    const insurancePayments = repeatClaimRes.data.invoice.payments.filter((p: any) => p.mode === 'insurance');
    assert(insurancePayments.length === 1, 'Only exactly 1 insurance payment exists (idempotent)');

    // 14. Insurance Rejection Rollback
    const rejectClaimRes = await client.patch(`/insurance-claims/${claim.invoiceId}/status`, {
      status: 'rejected'
    });
    assert(rejectClaimRes.status === 200, 'PATCH /insurance-claims/:id/status to rejected returns 200');
    const rejectedPayments = rejectClaimRes.data.invoice.payments.filter((p: any) => p.mode === 'insurance');
    assert(rejectedPayments.length === 0, 'Insurance payment removed when claim is rejected');
    assert(rejectClaimRes.data.invoice.insuranceClaim.status === 'rejected', 'Claim status marked rejected');

    // 15. GET /patients (EMR directory with medical alerts and visit stats)
    const patientsRes = await client.get('/patients');
    assert(patientsRes.status === 200, 'GET /patients returns 200 OK');
    assert(patientsRes.data.patients.length >= 1, 'Patients EMR directory retrieved');
    const samplePatient = patientsRes.data.patients.find((p: any) => p.name === 'Ajith Kumar P');
    assert(Boolean(samplePatient), 'Sample patient Ajith Kumar P found in EMR');
    assert(samplePatient.medicalAlerts.includes('Penicillin Allergy'), 'Medical alert Penicillin Allergy recorded');
    assert(samplePatient.teethSummary.includes('36'), 'Teeth summary contains #36');

    // 15B. POST /patients (Direct Registration & Omnichannel WhatsApp Sync)
    const newPatientRes = await client.post('/patients', {
      name: 'Priya Nair',
      phone: '+919876543999',
      age: 29,
      gender: 'female',
      medicalAlerts: ['Penicillin Allergy', 'Latex Sensitive'],
      notes: 'Consultation for aligners'
    });
    assert(newPatientRes.status === 201, 'POST /patients creates patient');
    assert(newPatientRes.data.patient.name === 'Priya Nair', 'Patient name saved');
    assert(newPatientRes.data.patient.medicalAlerts.includes('Penicillin Allergy'), 'Allergies synced to patient');

    // Verify customer record created with tags for broadcast & automation
    const registeredCust = await Customer.findOne({ tenantId: tenant._id, phone: '+919876543999' });
    assert(Boolean(registeredCust), 'Customer record automatically created in MongoDB');
    assert(Boolean(registeredCust?.tags?.includes('dental_patient')), 'Tagged with dental_patient for broadcast segments');
    assert(Boolean(registeredCust?.tags?.includes('penicillin_allergy')), 'Tagged with penicillin_allergy');
    assert(registeredCust?.chatStatus === 'open', 'Chat status set to open for WhatsApp inbox visibility');
    assert(registeredCust?.leadStage === 'patient_registered', 'Lead stage set for automation trigger');

    // 16. POST /prescriptions with Penicillin Allergy Guard
    try {
      await client.post('/prescriptions', {
        customerId: custId,
        patientName: 'Ajith Kumar P',
        patientPhone: '+919876543101',
        diagnosis: 'Acute Pulpitis #36',
        allergiesNoted: ['Penicillin Allergy'],
        items: [
          {
            medicineName: 'Augmentin 625 (Amox-Clav)',
            genericComposition: 'Amoxicillin 500mg + Clavulanic Acid 125mg',
            dosage: '1-0-1 (After Meals)',
            duration: '5 Days'
          }
        ]
      });
      assert(false, 'Should have failed with penicillin allergy warning');
    } catch (allergyErr: any) {
      assert(allergyErr.response?.status === 400, 'Penicillin allergy returns HTTP 400 Bad Request');
      assert(allergyErr.response?.data?.code === 'PENICILLIN_ALLERGY_WARNING', 'Returns PENICILLIN_ALLERGY_WARNING code');
    }

    // 17. POST /prescriptions with override & GET /prescriptions
    const rxRes = await client.post('/prescriptions', {
      customerId: custId,
      patientName: 'Ajith Kumar P',
      patientPhone: '+919876543101',
      diagnosis: 'Acute Pulpitis #36',
      allergiesNoted: ['Penicillin Allergy'],
      overrideAllergyWarning: true,
      items: [
        {
          medicineName: 'Clindamycin 300mg',
          genericComposition: 'Clindamycin hydrochloride',
          dosage: '1-0-1 (After Meals)',
          duration: '5 Days'
        },
        {
          medicineName: 'Zerodol-SP',
          genericComposition: 'Aceclofenac + Paracetamol + Serratiopeptidase',
          dosage: '1-0-1 (SOS / Pain)',
          duration: '3 Days'
        }
      ]
    });
    assert(rxRes.status === 201, 'POST /prescriptions succeeds with valid payload');
    assert(rxRes.data.prescription.items.length === 2, 'Prescription saved with 2 medicines');

    const getRxRes = await client.get(`/prescriptions?customerId=${custId}`);
    assert(getRxRes.status === 200, 'GET /prescriptions returns 200 OK');
    assert(getRxRes.data.prescriptions.length >= 1, 'Prescription history retrieved');

    // 18. GET, POST & PATCH /lab-orders
    const labOrdersRes = await client.get('/lab-orders');
    assert(labOrdersRes.status === 200, 'GET /lab-orders returns 200 OK');
    assert(labOrdersRes.data.labOrders.length >= 1, 'Dental lab orders retrieved');

    const newLabRes = await client.post('/lab-orders', {
      customerId: custId,
      patientName: 'Ajith Kumar P',
      patientPhone: '+919876543101',
      toothNumbers: [36],
      itemType: 'Zirconia Crown',
      shade: 'A2',
      labName: 'DentCare Dental Lab',
      cost: 2400,
      expectedDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
    });
    assert(newLabRes.status === 201, 'POST /lab-orders creates lab order');
    assert(newLabRes.data.labOrder.status === 'sent_to_lab', 'Lab order status initialized to sent_to_lab');

    const patchLabRes = await client.patch(`/lab-orders/${newLabRes.data.labOrder._id}/status`, {
      status: 'received_at_clinic'
    });
    assert(patchLabRes.status === 200, 'PATCH /lab-orders/:id/status succeeds');
    assert(patchLabRes.data.labOrder.status === 'received_at_clinic', 'Lab order status updated to received_at_clinic');

    // 19. GET /vendors
    const vendorsRes = await client.get('/vendors');
    assert(vendorsRes.status === 200, 'GET /vendors returns 200 OK');
    assert(vendorsRes.data.vendors.length >= 3, 'Dental lab partners and material vendors listed');

    console.log(`\n=== ROUTER TEST SUITE COMPLETED: ${passed} PASSED, ${failed} FAILED ===`);
  } catch (err: any) {
    console.error('Fatal router test error:', err.response?.data || err.message);
    failed++;
  } finally {
    if (server) {
      server.close();
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    if (mongod) {
      await mongod.stop();
    }
    process.exit(failed > 0 ? 1 : 0);
  }
}

runRouterTests();
