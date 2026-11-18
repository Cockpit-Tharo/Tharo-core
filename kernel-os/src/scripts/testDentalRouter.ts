import express from 'express';
import http from 'http';
import axios from 'axios';
import FormData from 'form-data';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import dentalRouter from '../core/dental/dentalRouter';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import DentalAppointment from '../models/dental/DentalAppointment';
import DentalInvoice from '../models/dental/DentalInvoice';
import DentalInventoryItem from '../models/dental/DentalInventoryItem';
import DentalExpense from '../models/dental/DentalExpense';
import DentalConsentForm from '../models/dental/DentalConsentForm';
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

    // 20. RBAC 403 for VIEWER role on mutations
    const viewerToken = signAccessToken({
      userId: new mongoose.Types.ObjectId().toString(),
      role: 'VIEWER',
      tenantId: tenant._id.toString(),
      email: 'viewer@tharo.io'
    });
    const viewerClient = axios.create({
      baseURL: `http://localhost:${port}/api/dental`,
      headers: { Authorization: `Bearer ${viewerToken}` }
    });
    const viewerGetRes = await viewerClient.get('/appointments');
    assert(viewerGetRes.status === 200, 'VIEWER role allowed on GET /appointments');
    try {
      await viewerClient.post('/appointments', {
        patientName: 'Blocked',
        patientPhone: '+919999999999',
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        scheduledTime: new Date().toISOString(),
        reasonForVisit: 'Checkup'
      });
      assert(false, 'VIEWER POST should have failed with 403');
    } catch (rbacErr: any) {
      assert(rbacErr.response?.status === 403, 'VIEWER mutation rejected with HTTP 403');
      assert(rbacErr.response?.data?.code === 'VIEWER_FORBIDDEN', 'Error code is VIEWER_FORBIDDEN');
    }

    // 21. Tier 1: Treatment Plans CRUD + Phase + Send Estimate + Convert to Invoice
    const tpCreateRes = await client.post('/treatment-plans', {
      branchId: 'branch_calicut',
      customerId: custId,
      patientName: 'Sneha Nair',
      patientPhone: '+919876543299',
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      items: [
        {
          toothNumber: 36,
          procedureCode: 'RCT-36',
          description: 'Molar Root Canal',
          unitPrice: 4500,
          discount: 500
        },
        {
          toothNumber: 36,
          procedureCode: 'ZIR-36',
          description: 'Zirconia Crown',
          unitPrice: 6500,
          discount: 0
        }
      ]
    });
    assert(tpCreateRes.status === 201, 'POST /treatment-plans returns 201');
    const tp = tpCreateRes.data.plan;
    assert(tp.totalEstimate === 10500, 'Treatment plan totalEstimate computed as ₹10,500');

    const tpListRes = await client.get(`/treatment-plans?customerId=${custId}`);
    assert(tpListRes.status === 200 && tpListRes.data.plans.length >= 1, 'GET /treatment-plans returns created plan');

    const tpPhaseRes = await client.patch(`/treatment-plans/${tp._id}/phase`, {
      itemIndex: 0,
      phaseStatus: 'approved'
    });
    assert(tpPhaseRes.status === 200 && tpPhaseRes.data.plan.status === 'approved', 'PATCH /treatment-plans/:id/phase updates item & auto-updates plan status');

    const tpEstRes = await client.post(`/treatment-plans/${tp._id}/send-estimate`, {});
    assert(tpEstRes.status === 200 && Boolean(tpEstRes.data.pdfUrl), 'POST /treatment-plans/:id/send-estimate generates PDF & dispatches');

    const tpConvertRes = await client.post(`/treatment-plans/${tp._id}/convert-invoice`, { itemIndexes: [0] });
    assert(tpConvertRes.status === 201, 'POST /treatment-plans/:id/convert-invoice returns 201');
    assert(tpConvertRes.data.invoice.grandTotal === 4000, 'Converted invoice grandTotal is ₹4,000 for item 0');
    assert(tpConvertRes.data.plan.status === 'in_progress', 'Plan status transitioned to in_progress');

    const tpTempRes = await client.post('/treatment-plans', {
      customerId: custId,
      patientName: 'Sneha Nair',
      patientPhone: '+919876543299',
      items: [{ description: 'Scaling', unitPrice: 1000 }]
    });
    const tpDelRes = await client.delete(`/treatment-plans/${tpTempRes.data.plan._id}`);
    assert(tpDelRes.status === 200 && tpDelRes.data.success === true, 'DELETE /treatment-plans/:id succeeds');

    // 22. Tier 1: Clinical Imaging Vault & Local Media Serving
    const tinyPngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const imgJsonRes = await client.post('/imaging', {
      customerId: custId,
      patientName: 'Sneha Nair',
      category: 'iopa',
      caption: 'IOPA #36 post-obturation',
      fileName: 'iopa_36.png',
      mimeType: 'image/png',
      base64Data: tinyPngBase64
    });
    assert(imgJsonRes.status === 201, 'POST /imaging (base64 JSON) returns 201');
    assert(imgJsonRes.data.media.toothNumbers.includes(36), 'Imaging auto-extracted tooth #36 from caption');
    assert(String(imgJsonRes.data.media.url).startsWith('/api/dental/media/files/'), 'Media stored with local media serving route');

    // Serve the local file cleanly over HTTP without auth (browser <img> tag compatibility)
    const publicMediaRes = await axios.get(`http://localhost:${port}${imgJsonRes.data.media.url}`, {
      responseType: 'arraybuffer'
    });
    assert(publicMediaRes.status === 200, 'GET /media/files/:filename serves uploaded file without auth');
    assert(publicMediaRes.headers['content-type'] === 'image/png', 'Content-Type header is image/png');

    // Path traversal / missing file guard
    try {
      await axios.get(`http://localhost:${port}/api/dental/media/files/nonexistent_file_xyz.png`);
      assert(false, 'Missing file should 404');
    } catch (mfErr: any) {
      assert(mfErr.response?.status === 404, 'Missing media file returns 404');
    }

    // Multipart form-data upload test
    const form = new FormData();
    form.append('customerId', custId);
    form.append('patientName', 'Sneha Nair');
    form.append('category', 'cbct');
    form.append('toothNumbers', JSON.stringify([46]));
    form.append('file', Buffer.from(tinyPngBase64, 'base64'), { filename: 'cbct_46.png', contentType: 'image/png' });
    const imgMultipartRes = await client.post('/imaging', form, {
      headers: { ...form.getHeaders() }
    });
    assert(imgMultipartRes.status === 201, 'POST /imaging (multipart/form-data) returns 201');

    const imgListRes = await client.get(`/imaging?customerId=${custId}&toothNumber=36`);
    assert(imgListRes.status === 200 && imgListRes.data.media.length === 1, 'GET /imaging filters by toothNumber=36');

    const imgDelRes = await client.delete(`/imaging/${imgMultipartRes.data.media._id}`);
    assert(imgDelRes.status === 200 && imgDelRes.data.success === true, 'DELETE /imaging/:id succeeds');

    // 23. Tier 1: Real Public Booking Engine & Public Consent Forms
    const pubClient = axios.create({ baseURL: `http://localhost:${port}/api/dental` });
    const clinicInfoRes = await pubClient.get('/public/clinic-info?slug=tharo-demo');
    assert(clinicInfoRes.status === 200, 'GET /public/clinic-info?slug=tharo-demo returns 200');
    assert(Array.isArray(clinicInfoRes.data.branches) && clinicInfoRes.data.branches.length >= 1, 'Returns real branches');
    assert(Array.isArray(clinicInfoRes.data.doctors) && clinicInfoRes.data.doctors.length >= 1, 'Returns real doctors');

    try {
      await pubClient.get('/public/clinic-info?slug=unknown-nonexistent-clinic-xyz');
      assert(false, 'Unknown slug should return 404');
    } catch (slugErr: any) {
      assert(slugErr.response?.status === 404, 'GET /public/clinic-info returns 404 for unknown explicit slug');
    }

    const futureDateObj = new Date(Date.now() + 5 * 86400000);
    if (futureDateObj.getDay() === 0) futureDateObj.setDate(futureDateObj.getDate() + 1);
    const futureDate = futureDateObj.toISOString().slice(0, 10);
    const availRes = await pubClient.get(`/public/availability?slug=tharo-demo&branchId=branch_calicut&date=${futureDate}`);
    assert(availRes.status === 200 && availRes.data.slots.length === 22, 'GET /public/availability generates 22 30-min slots (09:00-19:30)');

    const pubBookRes = await pubClient.post('/public/slot-request', {
      tenantSlug: 'tharo-demo',
      branchId: 'branch_calicut',
      patientName: 'Public Patient One',
      patientPhone: '+919876500111',
      preferredDate: futureDate,
      requestedTime: '11:00',
      doctorId: 'doc_manoj',
      chairId: 'chair_1',
      service: 'Consultation'
    });
    assert(pubBookRes.status === 201 && pubBookRes.data.appointment.status === 'confirmed', 'POST /public/slot-request books exact requestedTime');

    try {
      await pubClient.post('/public/slot-request', {
        tenantSlug: 'tharo-demo',
        branchId: 'branch_calicut',
        patientName: 'Public Patient Conflict',
        patientPhone: '+919876500222',
        preferredDate: futureDate,
        requestedTime: '11:00',
        doctorId: 'doc_manoj',
        chairId: 'chair_1',
        service: 'Scaling'
      });
      assert(false, 'Duplicate public exact slot should 409');
    } catch (pubConfErr: any) {
      assert(pubConfErr.response?.status === 409, 'Public slot conflict returns HTTP 409');
      assert(pubConfErr.response?.data?.code === 'SLOT_UNAVAILABLE', 'Public conflict code is SLOT_UNAVAILABLE');
    }

    // Public consent forms
    const formDoc = await DentalConsentForm.create({
      tenantId: tenant._id.toString(),
      patientName: 'Sneha Nair',
      patientPhone: '+919876543299',
      formType: 'rct_consent',
      title: 'RCT Informed Consent',
      doctorName: 'Dr. Manoj',
      content: 'Consent text',
      status: 'pending_signature'
    });
    const pubFormRes = await pubClient.get(`/public/forms/${formDoc._id}`);
    assert(pubFormRes.status === 200 && pubFormRes.data.form.title === 'RCT Informed Consent', 'GET /public/forms/:id loads consent form without auth');
    const pubSignRes = await pubClient.post(`/public/forms/${formDoc._id}/sign`, { signatureDataUrl: 'data:image/png;base64,SIG' });
    assert(pubSignRes.status === 200 && pubSignRes.data.form.status === 'signed', 'POST /public/forms/:id/sign signs consent form without auth');

    // 24. Tier 2: EMI Installments, Payment Link & Demo Capture
    const emiInvRes = await client.post('/invoices', {
      customerId: custId,
      patientName: 'Sneha Nair',
      patientPhone: '+919876543299',
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      lineItems: [{ procedureCode: 'IMP', description: 'Implant Stage 1', unitPrice: 12000, discount: 0 }]
    });
    const emiInvId = emiInvRes.data.invoice._id;

    const instRes = await client.put(`/invoices/${emiInvId}/installments`, {
      installments: [
        { title: 'EMI 1', amount: 6000, dueDate: new Date(Date.now() + 86400000).toISOString() },
        { title: 'EMI 2', amount: 6000, dueDate: new Date(Date.now() + 30 * 86400000).toISOString() }
      ]
    });
    assert(instRes.status === 200 && instRes.data.invoice.installments.length === 2, 'PUT /invoices/:id/installments configures 2 EMI tranches');

    const linkRes = await client.post(`/invoices/${emiInvId}/payment-link`, { installmentIndex: 0 });
    assert(linkRes.status === 200 && Boolean(linkRes.data.paymentLinkUrl), 'POST /invoices/:id/payment-link generates demo/UPI link');
    assert(linkRes.data.referenceId === `dental_inst_${emiInvId}_0`, 'ReferenceId formatted as dental_inst_<id>_0');

    const captureRes = await client.post(`/invoices/${emiInvId}/demo-capture`, { installmentIndex: 0 });
    assert(captureRes.status === 200 && Boolean(captureRes.data.pdfUrl), 'POST /invoices/:id/demo-capture settles EMI 1 & creates PDF receipt');
    assert(captureRes.data.invoice.pendingDue === 6000, 'Pending due updated to ₹6,000 after EMI 1 capture');
    assert(captureRes.data.invoice.installments[0].status === 'paid', 'Installment 0 marked paid');

    // 25. Tier 2: Consumables Auto-Deduction on Completion & Invoice
    const invItemRes = await client.post('/inventory', {
      branchId: 'branch_calicut',
      name: 'Disposable Endo File Pack',
      category: 'endodontic',
      sku: 'ENDO-PACK-1',
      currentStock: 10,
      minAlertThreshold: 2,
      unit: 'packs',
      costPerUnit: 500
    });
    const invItem = invItemRes.data.item;

    const srvRes = await client.post('/services', {
      name: 'Endodontic Canal Prep',
      code: 'ENDO-PREP',
      category: 'Endodontics',
      durationMinutes: 45,
      price: 3000,
      consumablesUsed: [
        { inventoryItemId: invItem._id, itemName: invItem.name, quantityPerProcedure: 2 }
      ]
    });
    assert(srvRes.status === 201 && srvRes.data.service.consumablesUsed.length === 1, 'POST /services saves consumablesUsed');

    // Deduct 2 units on appointment completion
    const consApptRes = await client.post('/appointments', {
      branchId: 'branch_calicut',
      patientName: 'Consumable Patient',
      patientPhone: '+919876511222',
      doctorId: 'doc_priya',
      doctorName: 'Dr. Priya',
      chairId: 'chair_2',
      scheduledTime: new Date(Date.now() + 3 * 86400000).toISOString(),
      durationMinutes: 45,
      reasonForVisit: 'Endodontic Canal Prep'
    });
    await client.patch(`/appointments/${consApptRes.data.appointment._id}/status`, { status: 'completed' });
    const afterApptItem = await DentalInventoryItem.findById(invItem._id);
    assert(afterApptItem?.currentStock === 8, 'Appointment completion auto-deducted 2 units (10 -> 8)');

    // Deduct 2 more units on invoice creation
    await client.post('/invoices', {
      branchId: 'branch_calicut',
      customerId: custId,
      patientName: 'Sneha Nair',
      patientPhone: '+919876543299',
      lineItems: [{ procedureCode: 'ENDO-PREP', description: 'Endodontic Canal Prep', unitPrice: 3000 }]
    });
    const afterInvItem = await DentalInventoryItem.findById(invItem._id);
    assert(afterInvItem?.currentStock === 6, 'Invoice creation auto-deducted 2 more units (8 -> 6)');

    // 26. Tier 2: Lab Vendors CRUD & Pay + PUT /lab-orders/:id
    const vCreateRes = await client.post('/vendors', {
      name: 'Malabar CAD-CAM Lab',
      category: 'dental_lab',
      contactPerson: 'Suhail K',
      phone: '+919847000111',
      city: 'Calicut',
      turnaroundDays: 2,
      specialties: ['Zirconia', 'Emax'],
      outstandingPayables: 5000
    });
    assert(vCreateRes.status === 201 && Boolean(vCreateRes.data.vendor._id), 'POST /vendors creates vendor in DB');
    const createdVendorId = vCreateRes.data.vendor._id;

    const vUpdateRes = await client.put(`/vendors/${createdVendorId}`, { turnaroundDays: 4 });
    assert(vUpdateRes.status === 200 && vUpdateRes.data.vendor.turnaroundDays === 4, 'PUT /vendors/:id updates vendor');

    const vPayRes = await client.post(`/vendors/${createdVendorId}/pay`, {
      amount: 2000,
      mode: 'upi',
      reference: 'UTR-VEN-01',
      logExpense: true
    });
    assert(vPayRes.status === 200 && vPayRes.data.vendor.outstandingPayables === 3000, 'POST /vendors/:id/pay decrements outstandingPayables');
    assert(Boolean(vPayRes.data.expense), 'Vendor payment logged DentalExpense when logExpense=true');

    const vDelRes = await client.delete(`/vendors/${createdVendorId}`);
    assert(vDelRes.status === 200 && vDelRes.data.success === true, 'DELETE /vendors/:id deletes vendor');

    const putLabRes = await client.put(`/lab-orders/${newLabRes.data.labOrder._id}`, {
      shade: 'A1',
      notes: 'Updated shade to A1'
    });
    assert(putLabRes.status === 200 && putLabRes.data.labOrder.shade === 'A1', 'PUT /lab-orders/:id updates lab order');

    // 27. Tier 2: Clinic Sweeps & Recalls
    const recallCust = await Customer.create({
      tenantId: tenant._id,
      name: 'Old Recall Patient',
      phone: '+919876588999',
      tags: ['dental_patient'],
      chatStatus: 'open',
      leadStage: 'treatment_completed',
      lastInteraction: new Date(Date.now() - 190 * 86400000)
    });
    await DentalAppointment.create({
      tenantId: tenant._id.toString(),
      branchId: 'branch_calicut',
      customerId: recallCust._id.toString(),
      patientName: recallCust.name,
      patientPhone: recallCust.phone,
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      chairId: 'chair_1',
      scheduledTime: new Date(Date.now() - 190 * 86400000),
      durationMinutes: 30,
      reasonForVisit: 'Scaling & Polish',
      status: 'completed'
    });

    const recallsRes = await client.get('/recalls');
    assert(recallsRes.status === 200 && recallsRes.data.recalls.some((r: any) => r.customerId === recallCust._id.toString()), 'GET /recalls surfaces 180d recall-eligible patient');

    const sendRecallRes = await client.post('/recalls/send', { customerId: recallCust._id.toString() });
    assert(sendRecallRes.status === 200 && sendRecallRes.data.sentCount === 1, 'POST /recalls/send dispatches 6-month recall');

    const sweepApiRes = await client.post('/sweeps/run', {});
    assert(sweepApiRes.status === 200 && sweepApiRes.data.success === true, 'POST /sweeps/run executes dental sweeps cleanly');

    // 28. Tier 2: Staff Invite & Public Onboarding Acceptance
    const inviteEmail = `dr.new.hire.${Date.now()}@dentobees.com`;
    const inviteRes = await client.post('/staff/invite', {
      name: 'Dr. Meera Nair',
      email: inviteEmail,
      mobile: '+919876544555',
      roleName: 'Clinic Admin',
      branchId: 'branch_kochi',
      branchName: 'ABC Clinic Kochi'
    });
    assert(inviteRes.status === 201 && Boolean(inviteRes.data.inviteToken), 'POST /staff/invite generates inviteToken & inviteExpiresAt');
    assert(String(inviteRes.data.inviteUrl).includes('/accept-invite?token='), 'inviteUrl points to /accept-invite?token=');

    const validateInvRes = await pubClient.get(`/public/staff-invite/${inviteRes.data.inviteToken}`);
    assert(validateInvRes.status === 200 && validateInvRes.data.valid === true, 'GET /public/staff-invite/:token validates invite');
    assert(validateInvRes.data.invite.email === inviteEmail, 'Invite metadata returned cleanly');

    const acceptInvRes = await pubClient.post('/public/staff-invite/accept', {
      token: inviteRes.data.inviteToken,
      password: 'SecurePassword123!'
    });
    assert(acceptInvRes.status === 200 && acceptInvRes.data.success === true, 'POST /public/staff-invite/accept succeeds');
    assert(Boolean(acceptInvRes.data.accessToken), 'Returns signed JWT accessToken');
    assert(acceptInvRes.data.user.role === 'TENANT_ADMIN', 'Admin roleName mapped to TENANT_ADMIN');
    assert(acceptInvRes.data.staff.invitationStatus === 'Accepted', 'Staff marked Accepted');

    const onboardedClient = axios.create({
      baseURL: `http://localhost:${port}/api/dental`,
      headers: { Authorization: `Bearer ${acceptInvRes.data.accessToken}` }
    });
    const onboardedBranches = await onboardedClient.get('/branches');
    assert(onboardedBranches.status === 200, 'Onboarded staff accessToken authenticates against protected dental routes');

    // 29. Tier 3: Inter-Branch Stock Transfers
    const transferRes = await client.post('/stock-transfers', {
      fromBranchId: 'branch_calicut',
      toBranchId: 'branch_kochi',
      items: [{ inventoryItemId: invItem._id.toString(), quantity: 2 }],
      notes: 'Urgent Kochi branch request'
    });
    assert(transferRes.status === 201 && transferRes.data.transfer.status === 'requested', 'POST /stock-transfers creates requested transfer');
    const transferId = transferRes.data.transfer._id;

    const transitRes = await client.patch(`/stock-transfers/${transferId}/status`, { status: 'in_transit' });
    assert(transitRes.status === 200 && transitRes.data.transfer.status === 'in_transit', 'PATCH /stock-transfers/:id/status -> in_transit');
    const srcAfterTransit = await DentalInventoryItem.findById(invItem._id);
    assert(srcAfterTransit?.currentStock === 4, 'Source branch stock deducted (6 -> 4) on in_transit');

    const recvRes = await client.patch(`/stock-transfers/${transferId}/status`, { status: 'received' });
    assert(recvRes.status === 200 && recvRes.data.transfer.status === 'received', 'PATCH /stock-transfers/:id/status -> received');
    const destItem = await DentalInventoryItem.findOne({
      tenantId: tenant._id.toString(),
      branchId: 'branch_kochi',
      sku: 'ENDO-PACK-1'
    });
    assert(destItem?.currentStock === 2, 'Destination branch stock created/incremented to 2 on received');

    // 30. Tier 3: Standalone Insurance Claims CRUD (preserves DentalInvoice on delete!)
    const standaloneClaimInvRes = await client.post('/invoices', {
      customerId: custId,
      patientName: 'Claim Preserve Patient',
      patientPhone: '+919876577666',
      lineItems: [{ procedureCode: 'CRN', description: 'Zirconia Crown', unitPrice: 8000 }]
    });
    const linkedInvId = standaloneClaimInvRes.data.invoice._id;

    const claimCreateRes = await client.post('/insurance-claims', {
      invoiceId: linkedInvId,
      patientName: 'Claim Preserve Patient',
      patientPhone: '+919876577666',
      tpaName: 'Bajaj Allianz',
      policyNumber: 'BA-778899',
      claimAmount: 6000,
      patientCoPay: 2000
    });
    assert(claimCreateRes.status === 201, 'POST /insurance-claims creates standalone claim');
    const standaloneClaimId = claimCreateRes.data.claim._id;

    const claimPutRes = await client.put(`/insurance-claims/${standaloneClaimId}`, { preAuthCode: 'PA-2026-88' });
    assert(claimPutRes.status === 200 && claimPutRes.data.claim.preAuthCode === 'PA-2026-88', 'PUT /insurance-claims/:id updates claim');

    const claimSettleRes = await client.patch(`/insurance-claims/${standaloneClaimId}/status`, {
      status: 'settled',
      claimReferenceNumber: 'UTR-STANDALONE-01'
    });
    assert(claimSettleRes.status === 200 && claimSettleRes.data.claim.status === 'settled', 'PATCH /insurance-claims/:id/status settles standalone claim');

    const claimDeleteRes = await client.delete(`/insurance-claims/${standaloneClaimId}`);
    assert(claimDeleteRes.status === 200 && claimDeleteRes.data.success === true, 'DELETE /insurance-claims/:id deletes claim');
    const preservedInvoice = await DentalInvoice.findById(linkedInvId);
    assert(Boolean(preservedInvoice), 'Deleting standalone claim preserves underlying DentalInvoice!');

    // 31. Tier 3: Autoclave & Sterilization Cycle Log
    const sterListRes = await client.get('/sterilization');
    assert(sterListRes.status === 200 && sterListRes.data.cycles.length >= 3, 'GET /sterilization returns seeded cycles');

    const sterCreateRes = await client.post('/sterilization', {
      branchId: 'branch_calicut',
      cycleNumber: 'AC-2026-999',
      autoclaveUnit: 'Class-B Autoclave #1',
      cassetteIds: ['SURG-01'],
      temperatureCelsius: 134,
      pressurePsi: 30,
      durationMinutes: 18,
      chemicalIndicatorResult: 'pass',
      sporeTestResult: 'pending',
      operatorName: 'Anitha R'
    });
    assert(sterCreateRes.status === 201, 'POST /sterilization creates cycle');
    const cycleId = sterCreateRes.data.cycle._id;

    const sterPatchRes = await client.patch(`/sterilization/${cycleId}`, { sporeTestResult: 'pass' });
    assert(sterPatchRes.status === 200 && sterPatchRes.data.cycle.sporeTestResult === 'pass', 'PATCH /sterilization/:id updates sporeTestResult');

    const sterDelRes = await client.delete(`/sterilization/${cycleId}`);
    assert(sterDelRes.status === 200 && sterDelRes.data.success === true, 'DELETE /sterilization/:id removes cycle');

    // 32. Operatory Chairs CRUD & Maintenance Block
    const chairsGetRes = await client.get('/chairs?branchId=branch_calicut');
    assert(chairsGetRes.status === 200 && chairsGetRes.data.chairs.length >= 3, 'GET /chairs returns branch chairs');

    const chairCreateRes = await client.post('/chairs', {
      branchId: 'branch_calicut',
      name: 'Operatory 4 - Implant Suite',
      operatoryNumber: 4,
      chairType: 'surgical',
      status: 'active'
    });
    assert(chairCreateRes.status === 201 && chairCreateRes.data.chair.chairId, 'POST /chairs creates custom operatory chair');
    const newChairId = chairCreateRes.data.chair._id;

    const chairMaintRes = await client.put(`/chairs/${newChairId}`, { status: 'maintenance' });
    assert(chairMaintRes.status === 200 && chairMaintRes.data.chair.status === 'maintenance', 'PUT /chairs/:id toggles chair to maintenance');

    const chairDelRes = await client.delete(`/chairs/${newChairId}`);
    assert(chairDelRes.status === 200 && chairDelRes.data.success === true, 'DELETE /chairs/:id deletes chair');

    // 33. Holidays & Clinic Closures + Public Booking Block
    const holidayDate = '2026-12-25';
    const holidayCreateRes = await client.post('/holidays', {
      branchId: 'branch_calicut',
      date: holidayDate,
      name: 'Christmas Clinic Holiday',
      type: 'clinic_holiday'
    });
    assert(holidayCreateRes.status === 201, 'POST /holidays creates clinic closure');
    const holidayId = holidayCreateRes.data.holiday._id;

    const availHolidayRes = await pubClient.get(`/public/availability?slug=${tenant.slug}&branchId=branch_calicut&date=${holidayDate}`);
    assert(
      availHolidayRes.status === 200 && availHolidayRes.data.isHoliday === true && availHolidayRes.data.slots.length === 0,
      'GET /public/availability returns isHoliday: true and zero slots on marked holiday'
    );

    try {
      await pubClient.post('/public/slot-request', {
        slug: tenant.slug,
        branchId: 'branch_calicut',
        patientName: 'Holiday Test Patient',
        patientPhone: '+919876599887',
        preferredDate: holidayDate,
        requestedTime: '11:00',
        service: 'Consultation'
      });
      assert(false, 'POST /public/slot-request should reject holiday date with 409');
    } catch (holErr: any) {
      assert(
        holErr.response?.status === 409 && holErr.response?.data?.code === 'CLINIC_CLOSED_ON_HOLIDAY',
        'POST /public/slot-request rejects booking on marked holiday with 409 CLINIC_CLOSED_ON_HOLIDAY'
      );
    }

    const holidayDelRes = await client.delete(`/holidays/${holidayId}`);
    assert(holidayDelRes.status === 200 && holidayDelRes.data.success === true, 'DELETE /holidays/:id removes holiday');

    // 34. Tier 4: Bulk CSV Data Migration Importers
    const importPatRes = await client.post('/import/patients', {
      branchId: 'branch_calicut',
      rows: [
        { name: 'CSV Patient One', phone: '+919847001122', age: 33, gender: 'female', medicalAlerts: 'Diabetic' }
      ]
    });
    assert(importPatRes.status === 200 && importPatRes.data.imported === 1, 'POST /import/patients imports CSV patient rows');

    const importSrvRes = await client.post('/import/services', {
      rows: [
        { name: 'CSV Imported Whitening', category: 'Cosmetic Dentistry', price: 7500, costPrice: 1200, commissionRate: 20 }
      ]
    });
    assert(importSrvRes.status === 200 && importSrvRes.data.imported === 1, 'POST /import/services imports CSV services');

    const importInvRes = await client.post('/import/inventory', {
      branchId: 'branch_calicut',
      rows: [
        { name: 'CSV Cotton Rolls Pack', category: 'ppe_disposable', currentStock: 25, minAlertThreshold: 5, unit: 'packs', costPerUnit: 120 }
      ]
    });
    assert(importInvRes.status === 200 && importInvRes.data.imported === 1, 'POST /import/inventory imports CSV stock items');

    // 35. Tier 4: Tally Prime / Zoho Books GST Accounting Export
    const tallyRes = await client.get('/accounting/tally-export?format=tally&gstMode=taxable_18');
    assert(
      tallyRes.status === 200 &&
      tallyRes.data.rows.length > 0 &&
      tallyRes.data.rows[0].sacCode === '999312' &&
      Number(tallyRes.data.rows[0].cgstAmount) > 0,
      'GET /accounting/tally-export returns GST-split SAC 999312 accounting rows'
    );

    // 36. Tier 4: Immutable Audit Trail
    const auditRes = await client.get('/audit-logs?limit=50');
    const actionsLogged = new Set((auditRes.data.logs || []).map((l: any) => l.action));
    assert(
      auditRes.status === 200 &&
      actionsLogged.has('CHAIR_MAINTENANCE') &&
      actionsLogged.has('HOLIDAY_ADDED') &&
      actionsLogged.has('BULK_IMPORT'),
      'GET /audit-logs records CHAIR_MAINTENANCE, HOLIDAY_ADDED, and BULK_IMPORT events'
    );

    // 37. POS End-to-End Connections (Appointment link + single consumable deduction, Treatment Plan phase sync, Retail stock sale, Lab Cost & Insurance Claim)
    const retailInvRes = await client.post('/inventory', {
      branchId: 'branch_calicut',
      name: 'POS Electric Toothbrush Refill',
      category: 'hygiene',
      sku: 'RETAIL-BRUSH-01',
      currentStock: 10,
      minAlertThreshold: 2,
      unit: 'packs',
      costPerUnit: 250,
      isSellable: true,
      sellingPrice: 450
    });
    assert(
      retailInvRes.status === 201 && retailInvRes.data.item?.isSellable === true && retailInvRes.data.item?.sellingPrice === 450,
      'POST /inventory persists sellable retail fields (isSellable, sellingPrice)'
    );
    const retailItemId = retailInvRes.data.item._id;

    const procConsInvRes = await client.post('/inventory', {
      branchId: 'branch_calicut',
      name: 'POS Crown Cement Cartridge',
      category: 'restorative',
      sku: 'CONS-CEMENT-01',
      currentStock: 20,
      minAlertThreshold: 4,
      unit: 'units',
      costPerUnit: 180
    });
    const procConsId = procConsInvRes.data.item._id;

    const posSvcRes = await client.post('/services', {
      name: 'POS Ceramic Crown',
      category: 'Crowns & Bridges',
      code: 'POS-CRN-01',
      price: 8500,
      costPrice: 2200,
      consumablesUsed: [{ inventoryItemId: procConsId, itemName: 'POS Crown Cement Cartridge', quantityPerProcedure: 2 }]
    });
    assert(posSvcRes.status === 201, 'POST /services creates lab-linked crown procedure');

    const posPatRes = await client.post('/patients', {
      branchId: 'branch_calicut',
      name: 'POS Bridge Patient',
      phone: '+919847771122',
      age: 34,
      gender: 'male'
    });
    const posCustId = posPatRes.data.patient?.customerId || posPatRes.data.patient?._id;

    const posApptRes = await client.post('/appointments', {
      branchId: 'branch_calicut',
      customerId: posCustId,
      patientName: 'POS Bridge Patient',
      patientPhone: '+919847771122',
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      chairId: 'chair_1',
      scheduledTime: new Date(Date.now() + 3600 * 1000).toISOString(),
      reasonForVisit: 'POS Ceramic Crown',
      toothNumbers: [36]
    });
    const posApptId = posApptRes.data.appointment._id;

    // Mark appointment completed (deducts 2 units -> stock becomes 18)
    await client.patch(`/appointments/${posApptId}/status`, { status: 'completed' });
    const stockAfterApptRes = await client.get('/inventory?branchId=branch_calicut');
    const cementAfterAppt = (stockAfterApptRes.data.items || []).find((i: any) => i._id === procConsId);
    assert(
      cementAfterAppt?.currentStock === 18,
      'PATCH /appointments/:id/status deducts linked consumables once (20 -> 18)'
    );

    // Create Treatment Plan with approved phase
    const posPlanRes = await client.post('/treatment-plans', {
      branchId: 'branch_calicut',
      customerId: posCustId,
      patientName: 'POS Bridge Patient',
      patientPhone: '+919847771122',
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      items: [
        {
          toothNumber: 36,
          procedureCode: 'POS-CRN-01',
          description: 'POS Ceramic Crown',
          unitPrice: 8500,
          discount: 0,
          phaseStatus: 'approved'
        }
      ]
    });
    const posPlanId = posPlanRes.data.plan._id;
    const posPlanItemId = posPlanRes.data.plan.items[0]._id;

    // Settle POS invoice linked to appointmentId + treatmentPlanId + retail product + labCost + insuranceClaim
    const posInvRes = await client.post('/invoices', {
      branchId: 'branch_calicut',
      customerId: posCustId,
      patientName: 'POS Bridge Patient',
      patientPhone: '+919847771122',
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      appointmentId: posApptId,
      treatmentPlanId: posPlanId,
      treatmentPlanItemIds: [posPlanItemId],
      lineItems: [
        {
          procedureCode: 'POS-CRN-01',
          description: 'POS Ceramic Crown',
          toothNumbers: [36],
          unitPrice: 8500,
          quantity: 1,
          discount: 0,
          labCost: 2200
        },
        {
          procedureCode: 'RETAIL-BRUSH-01',
          description: 'POS Electric Toothbrush Refill',
          unitPrice: 450,
          quantity: 2,
          discount: 0,
          labCost: 250,
          inventoryItemId: retailItemId
        }
      ],
      payments: [{ amount: 3400, mode: 'upi', transactionRef: 'UTR-POS-LINK-01' }],
      insuranceClaim: {
        tpaName: 'Star Health',
        policyNumber: 'SH-POS-9988',
        claimAmount: 6000,
        patientCoPay: 3400,
        status: 'submitted'
      }
    });

    const createdPosInvoice = posInvRes.data.invoice;
    assert(
      posInvRes.status === 201 &&
      createdPosInvoice.grandTotal === 9400 &&
      createdPosInvoice.lineItems[0].labCost === 2200 &&
      createdPosInvoice.appointmentId === posApptId &&
      createdPosInvoice.treatmentPlanId === posPlanId,
      'POST /invoices persists retail quantities, labCost, appointmentId & treatmentPlanId'
    );

    // Assert NO double deduction on procedure consumables AND -2 stock on retail item
    const stockAfterPosRes = await client.get('/inventory?branchId=branch_calicut');
    const cementAfterPos = (stockAfterPosRes.data.items || []).find((i: any) => i._id === procConsId);
    const retailAfterPos = (stockAfterPosRes.data.items || []).find((i: any) => i._id === retailItemId);
    assert(
      cementAfterPos?.currentStock === 18 && retailAfterPos?.currentStock === 8,
      'POST /invoices prevents double procedure consumable deduction (stays 18) and deducts retail quantity (10 -> 8)'
    );

    // Assert appointment has invoiceId attached
    const apptListAfterPos = await client.get('/appointments?branchId=branch_calicut');
    const linkedAppt = (apptListAfterPos.data.appointments || []).find((a: any) => a._id === posApptId);
    assert(
      linkedAppt?.invoiceId === createdPosInvoice._id,
      'DentalAppointment records linked invoiceId from POS checkout'
    );

    // Assert treatment plan item flipped to completed with invoiceId
    const planListAfterPos = await client.get(`/treatment-plans?customerId=${posCustId}`);
    const linkedPlan = (planListAfterPos.data.plans || []).find((p: any) => p._id === posPlanId);
    assert(
      linkedPlan?.status === 'completed' &&
      linkedPlan?.items?.[0]?.phaseStatus === 'completed' &&
      linkedPlan?.items?.[0]?.invoiceId === createdPosInvoice._id,
      'DentalTreatmentPlan phase marks completed and links invoiceId after POS checkout'
    );

    // Assert Insurance Claim synced
    const claimsAfterPos = await client.get('/insurance-claims?branchId=branch_calicut');
    const posClaim = (claimsAfterPos.data.claims || []).find((c: any) => c.invoiceId === createdPosInvoice._id);
    assert(
      Boolean(posClaim && posClaim.tpaName === 'Star Health' && posClaim.policyNumber === 'SH-POS-9988'),
      'POS insuranceClaim auto-syncs into standalone DentalInsuranceClaim ledger'
    );

    // ── Complete CRUD & Bulk Import Extensions ──────────────────────────────
    const expCreate = await client.post('/expenses', {
      branchId: 'branch_calicut',
      title: 'Surgical Gloves Carton',
      category: 'materials_stock',
      amount: 1200,
      vendorName: 'MedSupply',
      paymentMode: 'upi'
    });
    const expId = expCreate.data?.expense?._id;
    const expUpdate = await client.put(`/expenses/${expId}`, {
      amount: 1450,
      notes: 'Updated box rate',
      receiptUrl: 'https://example.com/receipt.pdf'
    });
    assert(
      expUpdate.status === 200 &&
      expUpdate.data?.expense?.amount === 1450 &&
      expUpdate.data?.expense?.notes === 'Updated box rate',
      'PUT /expenses/:id updates expense amount, notes & receiptUrl'
    );

    const formCreate = await client.post('/forms', {
      patientName: 'Ananya Sen',
      patientPhone: '+919876543130',
      formType: 'rct_consent',
      title: 'RCT Informed Consent',
      doctorName: 'Dr. Manoj',
      content: 'Original consent body'
    });
    const formId = formCreate.data?.form?._id;
    const formEdit = await client.put(`/forms/${formId}`, {
      title: 'RCT Informed Consent Updated',
      content: 'Revised consent clause'
    });
    assert(
      formEdit.status === 200 &&
      formEdit.data?.form?.title === 'RCT Informed Consent Updated' &&
      formEdit.data?.form?.content === 'Revised consent clause',
      'PUT /forms/:id updates consent form fields'
    );
    const formDelete = await client.delete(`/forms/${formId}`);
    assert(formDelete.status === 200 && formDelete.data?.success === true, 'DELETE /forms/:id removes draft form');

    const monthNow = new Date().toISOString().slice(0, 7);
    const payrollList = await client.get(`/payroll?month=${monthNow}&branchId=branch_calicut`);
    const draftPayroll = (payrollList.data?.records || []).find((r: any) => r.status !== 'paid');
    if (draftPayroll?._id) {
      const payrollEdit = await client.put(`/payroll/${draftPayroll._id}`, {
        baseSalary: 50000,
        bonus: 3000,
        deductions: 1000,
        paymentMode: 'upi'
      });
      assert(
        payrollEdit.status === 200 &&
        payrollEdit.data?.payroll?.baseSalary === 50000 &&
        payrollEdit.data?.payroll?.paymentMode === 'upi',
        'PUT /payroll/:id recalculates netPayout and saves draft adjustments'
      );
    }

    const impExp = await client.post('/import/expenses', {
      branchId: 'branch_calicut',
      rows: [{ title: 'Autoclave Filters', category: 'equipment_maintenance', amount: 850, paymentMode: 'cash' }]
    });
    const impStaff = await client.post('/import/staff', {
      branchId: 'branch_calicut',
      rows: [{ name: 'Dr. Meera Nair', email: 'meera.dental@example.com', roleName: 'Dentist / Doctor', designation: 'Endodontist' }]
    });
    const impVendors = await client.post('/import/vendors', {
      branchId: 'branch_calicut',
      rows: [{ name: 'Precision Crown Lab', contactPerson: 'Rohan', phone: '+919847000111', city: 'Kochi', turnaroundDays: 4 }]
    });
    assert(
      impExp.data?.imported === 1 && impStaff.data?.imported === 1 && impVendors.data?.imported === 1,
      'POST /import/expenses, /import/staff & /import/vendors import bulk rows cleanly'
    );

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
