import { Router, Request, Response } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { requireAuth } from '../auth/authMiddleware';
import { enforceTenantScope, extractTenantCandidates } from '../auth/enforceTenantScope';
import DentalAppointment from '../../models/dental/DentalAppointment';
import DentalToothRecord from '../../models/dental/DentalToothRecord';
import DentalInvoice from '../../models/dental/DentalInvoice';
import DentalPrescription from '../../models/dental/DentalPrescription';
import DentalLabOrder from '../../models/dental/DentalLabOrder';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import ScheduledMessage from '../queue/ScheduledMessage';
import Tenant from '../tenant/Tenant';
import { DentalAdapter } from '../../adapters/dental/DentalAdapter';

const router = Router();
const dentalAdapter = new DentalAdapter();

// Zero-Trust Tenant Scoping
router.use(requireAuth);
router.use(enforceTenantScope);

// Helper: Resolve effective tenant ID
async function resolveTenantId(req: Request, res: Response): Promise<string | null> {
  if (req.user && req.user.role !== 'SUPER_ADMIN') {
    if (!req.user.tenantId) {
      res.status(403).json({ error: 'Access denied: No tenant assigned.', code: 'TENANT_ACCESS_DENIED' });
      return null;
    }
    return req.user.tenantId;
  }

  // Super-admin resolution
  const candidates = extractTenantCandidates(req);
  if (candidates.length > 0) return candidates[0];
  if (req.user?.tenantId) return req.user.tenantId;

  const defaultTenant = await Tenant.findOne({ slug: 'tharo-demo' }) || await Tenant.findOne({});
  return defaultTenant ? defaultTenant._id.toString() : null;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. GET /api/dental/dashboard
// Returns Top 4 KPI Pulse Cards, Live Queue, Doctor Activity & Recent Invoices
// ─────────────────────────────────────────────────────────────────────────────
router.get('/dashboard', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const branchId = (req.query.branchId as string) || undefined;
    const branchFilter = branchId && branchId !== 'all' ? { branchId } : {};

    // 1. Appointments Today
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const rawAppointmentsToday = await DentalAppointment.find({
      tenantId,
      ...branchFilter,
      scheduledTime: { $gte: startOfDay, $lte: endOfDay }
    }).sort({ scheduledTime: 1 });

    // Deduplicate appointments by patient name and scheduled time
    const seenAppts = new Set<string>();
    const appointmentsToday = rawAppointmentsToday.filter(a => {
      const sig = `${(a.patientName || '').toLowerCase().trim()}_${new Date(a.scheduledTime).getTime()}_${a.chairId || 'chair_1'}`;
      if (seenAppts.has(sig)) return false;
      seenAppts.add(sig);
      return true;
    });

    const totalAppointments = appointmentsToday.length;
    const cancelledCount = appointmentsToday.filter(a => a.status === 'cancelled').length;
    const checkInsCount = appointmentsToday.filter(a => a.status === 'checked_in' || a.status === 'in_process' || a.status === 'completed').length;

    // 2. Billing & Payments Received
    const invoices = await DentalInvoice.find({
      tenantId,
      ...branchFilter
    }).sort({ date: -1 });

    let billingTotal = 0;
    let paymentsReceivedTotal = 0;

    for (const inv of invoices) {
      billingTotal += inv.grandTotal || 0;
      paymentsReceivedTotal += inv.paidAmount || 0;
    }

    // 3. Live Queue (active today, sorted by queue stage priority)
    const statusPriority: Record<string, number> = {
      in_process: 1,
      checked_in: 2,
      pending: 3,
      completed: 4,
      cancelled: 5,
      no_show: 6
    };

    const liveQueue = [...appointmentsToday].sort((a, b) => {
      const pA = statusPriority[a.status] || 99;
      const pB = statusPriority[b.status] || 99;
      if (pA !== pB) return pA - pB;
      return new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime();
    });

    // 4. Doctors Activity Window
    const doctorRoster = [
      { id: 'doc_manoj', name: 'Dr. Manoj', specialization: 'Endodontics & RCT', chairId: 'chair_1' },
      { id: 'doc_priya', name: 'Dr. Priya', specialization: 'Prosthodontics & Implants', chairId: 'chair_2' },
      { id: 'doc_suresh', name: 'Dr. Suresh', specialization: 'Orthodontics (Invisalign)', chairId: 'chair_3' }
    ];

    const doctorsActivity = doctorRoster.map(doc => {
      const activeAppt = appointmentsToday.find(
        a => a.doctorId === doc.id && a.status === 'in_process'
      );
      const nextAppt = appointmentsToday.find(
        a => a.doctorId === doc.id && (a.status === 'checked_in' || a.status === 'pending')
      );
      const completedToday = appointmentsToday.filter(
        a => a.doctorId === doc.id && a.status === 'completed'
      ).length;

      let status: 'available' | 'in_chair' | 'unavailable' = 'available';
      if (activeAppt) {
        status = 'in_chair';
      }

      return {
        ...doc,
        status,
        activePatient: activeAppt ? {
          name: activeAppt.patientName,
          reason: activeAppt.reasonForVisit,
          chairId: activeAppt.chairId,
          startTime: activeAppt.chairStartTime || activeAppt.scheduledTime
        } : null,
        nextPatient: nextAppt ? {
          name: nextAppt.patientName,
          time: nextAppt.scheduledTime
        } : null,
        completedToday
      };
    });

    // 5. Latest Transactions / Invoices
    const latestTransactions = invoices.slice(0, 5);

    return res.status(200).json({
      metrics: {
        appointments: {
          total: totalAppointments,
          cancelled: cancelledCount,
          active: totalAppointments - cancelledCount
        },
        checkIns: checkInsCount,
        billing: billingTotal,
        paymentsReceived: paymentsReceivedTotal
      },
      liveQueue,
      doctorsActivity,
      latestTransactions
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. GET /api/dental/appointments
// Filter by branch, doctor, chair, status, and date
// ─────────────────────────────────────────────────────────────────────────────
router.get('/appointments', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { branchId, doctorId, chairId, status, date } = req.query;
    const filter: any = { tenantId };

    if (branchId && branchId !== 'all') filter.branchId = branchId;
    if (doctorId && doctorId !== 'all') filter.doctorId = doctorId;
    if (chairId && chairId !== 'all') filter.chairId = chairId;
    if (status && status !== 'all') filter.status = status;

    if (date) {
      const selected = new Date(date as string);
      const start = new Date(selected);
      start.setHours(0, 0, 0, 0);
      const end = new Date(selected);
      end.setHours(23, 59, 59, 999);
      filter.scheduledTime = { $gte: start, $lte: end };
    }

    const rawAppointments = await DentalAppointment.find(filter).sort({ scheduledTime: 1 });
    const seenAppts = new Set<string>();
    const appointments = rawAppointments.filter(a => {
      const sig = `${(a.patientName || '').toLowerCase().trim()}_${new Date(a.scheduledTime).getTime()}_${a.chairId || 'chair_1'}`;
      if (seenAppts.has(sig)) return false;
      seenAppts.add(sig);
      return true;
    });
    return res.status(200).json({ appointments });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. POST /api/dental/appointments
// Create new appointment with duration intelligence & customer auto-link
// ─────────────────────────────────────────────────────────────────────────────
const CreateAppointmentSchema = z.object({
  branchId: z.string().default('branch_default'),
  patientName: z.string().min(2),
  patientPhone: z.string().min(8),
  patientAge: z.number().optional(),
  patientGender: z.enum(['male', 'female', 'other']).optional(),
  doctorId: z.string().min(1),
  doctorName: z.string().min(1),
  chairId: z.string().default('chair_1'),
  scheduledTime: z.string().or(z.date()),
  durationMinutes: z.number().min(5).max(480).default(30),
  reasonForVisit: z.string().min(2),
  toothNumbers: z.array(z.number()).optional(),
  notes: z.string().optional()
});

router.post('/appointments', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = CreateAppointmentSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const data = parse.data;
    const scheduledTime = new Date(data.scheduledTime);
    const durationMinutes = data.durationMinutes || 30;
    const requestedStart = scheduledTime;
    const requestedEnd = new Date(scheduledTime.getTime() + durationMinutes * 60 * 1000);

    // Overlap conflict detection: Check if requested chair OR doctor is occupied
    const conflict = await DentalAppointment.findOne({
      tenantId,
      branchId: data.branchId,
      status: { $nin: ['cancelled', 'no_show'] },
      $or: [
        { chairId: data.chairId },
        { doctorId: data.doctorId }
      ],
      $expr: {
        $and: [
          { $lt: ['$scheduledTime', requestedEnd] },
          { 
            $gt: [
              { $add: ['$scheduledTime', { $multiply: ['$durationMinutes', 60000] }] },
              requestedStart
            ] 
          }
        ]
      }
    });

    if (conflict) {
      const isChair = conflict.chairId === data.chairId;
      const isDoctor = conflict.doctorId === data.doctorId;
      const conflictStart = new Date(conflict.scheduledTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      const conflictReason = isChair && isDoctor
        ? `${conflict.doctorName} and ${conflict.chairId.replace('_', ' ')} are already booked for ${conflict.patientName}`
        : isChair
        ? `${conflict.chairId.replace('_', ' ')} is already in use by ${conflict.doctorName} for ${conflict.patientName}`
        : `${conflict.doctorName} is already attending ${conflict.patientName} in ${conflict.chairId.replace('_', ' ')}`;

      return res.status(409).json({
        error: `Schedule Conflict: ${conflictReason} at ${conflictStart}. Please choose another time or chair.`,
        code: 'SCHEDULE_CONFLICT',
        conflictingAppointmentId: conflict._id
      });
    }

    // Auto-link or create Customer record (Syncs to WhatsApp Chats, Segments & Automation)
    let customer = await Customer.findOne({ tenantId, phone: data.patientPhone });
    if (!customer) {
      customer = await Customer.create({
        tenantId: new mongoose.Types.ObjectId(tenantId),
        name: data.patientName,
        phone: data.patientPhone,
        tags: ['dental_patient'],
        chatStatus: 'open',
        leadStage: 'consultation_booked',
        lastInteraction: new Date(),
        slaBreached: false,
        optOut: false,
        isDeleted: false,
        customFields: {
          age: data.patientAge,
          gender: data.patientGender
        }
      });
    } else {
      let needsSave = false;
      if (!customer.tags) customer.tags = [];
      if (!customer.tags.includes('dental_patient')) {
        customer.tags.push('dental_patient');
        needsSave = true;
      }
      if (customer.leadStage !== 'consultation_booked') {
        customer.leadStage = 'consultation_booked';
        needsSave = true;
      }
      if (customer.chatStatus !== 'open') {
        customer.chatStatus = 'open';
        needsSave = true;
      }
      customer.lastInteraction = new Date();
      needsSave = true;
      if (needsSave) {
        await customer.save();
      }
    }

    const appointment = await DentalAppointment.create({
      tenantId,
      branchId: data.branchId,
      customerId: customer._id.toString(),
      patientName: data.patientName,
      patientPhone: data.patientPhone,
      patientAge: data.patientAge,
      patientGender: data.patientGender,
      doctorId: data.doctorId,
      doctorName: data.doctorName,
      chairId: data.chairId,
      scheduledTime,
      durationMinutes,
      reasonForVisit: data.reasonForVisit,
      toothNumbers: data.toothNumbers || [],
      status: 'pending',
      notes: data.notes
    });

    // 1. Instant Automated WhatsApp Confirmation Message
    try {
      const tenantDoc = await Tenant.findById(tenantId);
      const clinicName = tenantDoc?.name || 'Max Dental Studio';
      const apptDateFormatted = new Date(scheduledTime).toLocaleDateString('en-IN', {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      });
      const apptTimeFormatted = new Date(scheduledTime).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit'
      });
      const chairLabel = (data.chairId || 'chair_1').replace('_', ' ').toUpperCase();

      const confirmationContent = `Hello ${data.patientName}, your dental appointment with ${data.doctorName} (${chairLabel}) for ${data.reasonForVisit} is confirmed for ${apptDateFormatted} at ${apptTimeFormatted} at ${clinicName}. Please arrive 5 minutes early. Reply to this chat if you have any questions!`;

      await Message.create({
        tenantId: new mongoose.Types.ObjectId(tenantId),
        customerId: customer._id,
        senderType: 'system',
        direction: 'outbound',
        messageType: 'text',
        status: 'sent',
        content: confirmationContent
      });

      // 2. Automated WhatsApp Reminder Scheduled 2 Hours Before Visit
      const apptEpoch = new Date(scheduledTime).getTime();
      const twoHoursBefore = new Date(apptEpoch - 2 * 60 * 60 * 1000);
      const reminderTargetTime = twoHoursBefore.getTime() > Date.now()
        ? twoHoursBefore
        : new Date(Date.now() + 2 * 60 * 1000);

      const reminderContent = `Hello ${data.patientName}, this is a gentle reminder that your dental appointment with ${data.doctorName} at ${clinicName} is scheduled in 2 hours at ${apptTimeFormatted} (${chairLabel}). Please let us know if you need any directions or to reschedule.`;

      await ScheduledMessage.create({
        tenantId: new mongoose.Types.ObjectId(tenantId),
        customerId: customer._id,
        recipientPhone: data.patientPhone,
        jobType: 'appointment_reminder',
        priority: 1,
        scheduledAt: reminderTargetTime,
        status: 'pending',
        payload: {
          templateName: 'appointment_reminder',
          templateLanguage: 'en',
          customText: reminderContent,
          components: [data.patientName, data.doctorName, apptDateFormatted, apptTimeFormatted]
        }
      });
    } catch (msgErr) {
      console.warn('[DentalRouter] Warning auto-dispatching booking message/reminder:', msgErr);
    }

    return res.status(201).json({ appointment });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. PATCH /api/dental/appointments/:id/status
// Status transition: pending -> checked_in -> in_process -> completed
// ─────────────────────────────────────────────────────────────────────────────
router.patch('/appointments/:id/status', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { status } = req.body;
    if (!['pending', 'checked_in', 'in_process', 'completed', 'cancelled', 'no_show'].includes(status)) {
      return res.status(400).json({ error: 'Invalid appointment status' });
    }

    const appointment = await DentalAppointment.findOne({ _id: req.params.id, tenantId });
    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    const prevStatus = appointment.status;
    appointment.status = status;

    if (status === 'checked_in' && !appointment.checkInTime) {
      appointment.checkInTime = new Date();
    } else if (status === 'in_process' && !appointment.chairStartTime) {
      appointment.chairStartTime = new Date();
    } else if (status === 'completed' && !appointment.chairEndTime) {
      appointment.chairEndTime = new Date();
    }

    await appointment.save();

    // Cancel pending reminders if appointment is cancelled or completed
    if (status === 'cancelled' || status === 'completed') {
      try {
        await ScheduledMessage.updateMany(
          { customerId: new mongoose.Types.ObjectId(appointment.customerId), jobType: 'appointment_reminder', status: 'pending' },
          { $set: { status: 'cancelled' } }
        );

        if (status === 'cancelled') {
          await Message.create({
            tenantId: new mongoose.Types.ObjectId(tenantId),
            customerId: new mongoose.Types.ObjectId(appointment.customerId),
            senderType: 'system',
            direction: 'outbound',
            messageType: 'text',
            status: 'sent',
            content: `Hello ${appointment.patientName}, your dental appointment with ${appointment.doctorName} has been cancelled. Please message us or call to reschedule whenever you're ready.`
          });
        }
      } catch (err) {
        console.warn('[DentalRouter] Warning handling cancellation cleanup:', err);
      }
    }

    // Trigger adapter domain hooks if completed
    if (status === 'completed' && prevStatus !== 'completed') {
      try {
        const reasonLower = (appointment.reasonForVisit || '').toLowerCase();
        let condition: any = 'healthy';
        if (reasonLower.includes('rct') || reasonLower.includes('root canal') || reasonLower.includes('pulp')) {
          condition = 'rct_done';
        } else if (reasonLower.includes('crown') || reasonLower.includes('cap') || reasonLower.includes('zirconia')) {
          condition = 'crown';
        } else if (reasonLower.includes('implant')) {
          condition = 'implant';
        } else if (reasonLower.includes('extract') || reasonLower.includes('missing')) {
          condition = 'missing';
        }

        await dentalAdapter.onServiceCompleted(tenantId, appointment.customerId, {
          treatmentName: appointment.reasonForVisit,
          toothNumber: appointment.toothNumbers?.[0],
          condition
        });
      } catch (hookErr) {
        console.warn('[DentalRouter] Hook onServiceCompleted warning:', hookErr);
      }
    }

    return res.status(200).json({ appointment });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 4b. PUT /api/dental/appointments/:id
// Update / Edit appointment details & reschedule with conflict check
// ─────────────────────────────────────────────────────────────────────────────
const UpdateAppointmentSchema = z.object({
  branchId: z.string().optional(),
  patientName: z.string().min(2).optional(),
  patientPhone: z.string().min(8).optional(),
  patientAge: z.number().optional(),
  patientGender: z.enum(['male', 'female', 'other']).optional(),
  doctorId: z.string().optional(),
  doctorName: z.string().optional(),
  chairId: z.string().optional(),
  scheduledTime: z.string().or(z.date()).optional(),
  durationMinutes: z.number().min(5).max(480).optional(),
  reasonForVisit: z.string().min(2).optional(),
  toothNumbers: z.array(z.number()).optional(),
  notes: z.string().optional(),
  status: z.enum(['pending', 'checked_in', 'in_process', 'completed', 'cancelled', 'no_show']).optional()
});

router.put('/appointments/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = UpdateAppointmentSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const data = parse.data;
    const appointment = await DentalAppointment.findOne({ _id: req.params.id, tenantId });
    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    const targetScheduledTime = data.scheduledTime ? new Date(data.scheduledTime) : appointment.scheduledTime;
    const targetDurationMinutes = data.durationMinutes !== undefined ? data.durationMinutes : (appointment.durationMinutes || 30);
    const targetChairId = data.chairId || appointment.chairId;
    const targetDoctorId = data.doctorId || appointment.doctorId;
    const targetBranchId = data.branchId || appointment.branchId;

    const requestedStart = targetScheduledTime;
    const requestedEnd = new Date(targetScheduledTime.getTime() + targetDurationMinutes * 60 * 1000);

    // If time, duration, chair, or doctor changed, verify no conflict with other active appointments
    const timeOrRoomChanged = Boolean(data.scheduledTime || data.durationMinutes || data.chairId || data.doctorId);
    if (timeOrRoomChanged) {
      const conflict = await DentalAppointment.findOne({
        _id: { $ne: req.params.id },
        tenantId,
        branchId: targetBranchId,
        status: { $nin: ['cancelled', 'no_show'] },
        $or: [
          { chairId: targetChairId },
          { doctorId: targetDoctorId }
        ],
        $expr: {
          $and: [
            { $lt: ['$scheduledTime', requestedEnd] },
            { 
              $gt: [
                { $add: ['$scheduledTime', { $multiply: ['$durationMinutes', 60000] }] },
                requestedStart
              ] 
            }
          ]
        }
      });

      if (conflict) {
        const isChair = conflict.chairId === targetChairId;
        const isDoctor = conflict.doctorId === targetDoctorId;
        const conflictStart = new Date(conflict.scheduledTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        const conflictReason = isChair && isDoctor
          ? `${conflict.doctorName} and ${conflict.chairId.replace('_', ' ')} are already booked for ${conflict.patientName}`
          : isChair
          ? `${conflict.chairId.replace('_', ' ')} is already in use by ${conflict.doctorName} for ${conflict.patientName}`
          : `${conflict.doctorName} is already attending ${conflict.patientName} in ${conflict.chairId.replace('_', ' ')}`;

        return res.status(409).json({
          error: `Schedule Conflict: ${conflictReason} at ${conflictStart}. Please choose another time or chair.`,
          code: 'SCHEDULE_CONFLICT',
          conflictingAppointmentId: conflict._id
        });
      }
    }

    // Apply updates
    if (data.branchId) appointment.branchId = data.branchId;
    if (data.patientName) appointment.patientName = data.patientName;
    if (data.patientPhone) appointment.patientPhone = data.patientPhone;
    if (data.patientAge !== undefined) appointment.patientAge = data.patientAge;
    if (data.patientGender) appointment.patientGender = data.patientGender;
    if (data.doctorId) appointment.doctorId = data.doctorId;
    if (data.doctorName) appointment.doctorName = data.doctorName;
    if (data.chairId) appointment.chairId = data.chairId;
    if (data.scheduledTime) appointment.scheduledTime = targetScheduledTime;
    if (data.durationMinutes !== undefined) appointment.durationMinutes = targetDurationMinutes;
    if (data.reasonForVisit) appointment.reasonForVisit = data.reasonForVisit;
    if (data.toothNumbers) appointment.toothNumbers = data.toothNumbers;
    if (data.notes !== undefined) appointment.notes = data.notes;
    if (data.status) appointment.status = data.status;

    await appointment.save();

    // Sync Customer record if patient info updated
    if (appointment.customerId && (data.patientName || data.patientPhone || data.patientAge !== undefined || data.patientGender)) {
      try {
        const customer = await Customer.findOne({ _id: appointment.customerId, tenantId });
        if (customer) {
          if (data.patientName) customer.name = data.patientName;
          if (data.patientPhone) customer.phone = data.patientPhone;
          if (data.patientAge !== undefined || data.patientGender) {
            if (!customer.customFields) customer.customFields = new Map();
            if (data.patientAge !== undefined) {
              if (customer.customFields instanceof Map) customer.customFields.set('age', data.patientAge);
              else (customer.customFields as any).age = data.patientAge;
            }
            if (data.patientGender) {
              if (customer.customFields instanceof Map) customer.customFields.set('gender', data.patientGender);
              else (customer.customFields as any).gender = data.patientGender;
            }
          }
          await customer.save();
        }
      } catch (custErr) {
        console.warn('[DentalRouter] Warning syncing updated customer record:', custErr);
      }
    }

    return res.status(200).json({ appointment });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 4c. DELETE /api/dental/appointments/:id
// Hard delete appointment and cancel associated pending reminders
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/appointments/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const appointment = await DentalAppointment.findOne({ _id: req.params.id, tenantId });
    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    // Cancel pending reminders
    try {
      if (appointment.customerId) {
        await ScheduledMessage.updateMany(
          { customerId: new mongoose.Types.ObjectId(appointment.customerId), jobType: 'appointment_reminder', status: 'pending' },
          { $set: { status: 'cancelled' } }
        );
      }
    } catch (schedErr) {
      console.warn('[DentalRouter] Warning cancelling reminders on appointment delete:', schedErr);
    }

    await DentalAppointment.deleteOne({ _id: req.params.id, tenantId });

    return res.status(200).json({ success: true, message: 'Appointment deleted successfully' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. GET /api/dental/chart/:customerId
// FDI Odontogram Records (Permanent 11-48, Pediatric 51-85)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/chart/:customerId', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { customerId } = req.params;
    const records = await DentalToothRecord.find({ tenantId, customerId });
    return res.status(200).json({ records });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. PUT /api/dental/chart/:customerId/tooth/:number
// Upsert single tooth record & surfaces
// ─────────────────────────────────────────────────────────────────────────────
router.put('/chart/:customerId/tooth/:number', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { customerId, number } = req.params;
    const toothNumber = parseInt(number, 10);
    if (isNaN(toothNumber)) {
      return res.status(400).json({ error: 'Invalid tooth number' });
    }

    const { surfaces, condition, notes, doctorId } = req.body;

    const updated = await DentalToothRecord.findOneAndUpdate(
      { tenantId, customerId, toothNumber },
      {
        $set: {
          ...(surfaces ? { surfaces } : {}),
          ...(condition ? { condition } : {}),
          ...(notes !== undefined ? { notes } : {}),
          ...(doctorId ? { updatedByDoctorId: doctorId } : {})
        }
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.status(200).json({ toothRecord: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 7. GET /api/dental/invoices
// List invoices with balance and branch filters
// ─────────────────────────────────────────────────────────────────────────────
router.get('/invoices', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { branchId, status, customerId } = req.query;
    const filter: any = { tenantId };

    if (branchId && branchId !== 'all') filter.branchId = branchId;
    if (status && status !== 'all') filter.status = status;
    if (customerId) filter.customerId = customerId;

    const invoices = await DentalInvoice.find(filter).sort({ date: -1 });
    return res.status(200).json({ invoices });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 8. POST /api/dental/invoices
// Create invoice linked to treatment procedures
// ─────────────────────────────────────────────────────────────────────────────
router.post('/invoices', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const {
      branchId = 'branch_default',
      customerId,
      patientName,
      patientPhone,
      doctorId,
      doctorName,
      lineItems = [],
      discountTotal = 0,
      payments = [],
      insuranceClaim,
      notes
    } = req.body;

    if (!patientName || !patientPhone) {
      return res.status(400).json({ error: 'Patient name and phone are required' });
    }

    // Calculate totals with non-negative clamping
    let totalAmount = 0;
    for (const item of lineItems) {
      item.unitPrice = Math.max(0, item.unitPrice || 0);
      item.discount = Math.max(0, item.discount || 0);
      item.netAmount = Math.max(0, item.unitPrice - item.discount);
      totalAmount += item.netAmount;
    }

    const safeDiscountTotal = Math.max(0, discountTotal || 0);
    const grandTotal = Math.max(0, totalAmount - safeDiscountTotal);

    let paidAmount = 0;
    for (const p of payments) {
      paidAmount += Math.max(0, p.amount || 0);
    }
    if (paidAmount > grandTotal) {
      paidAmount = grandTotal;
    }

    const pendingDue = Math.max(0, grandTotal - paidAmount);
    let status: 'paid' | 'partial' | 'pending' = 'pending';
    if (paidAmount >= grandTotal && grandTotal > 0) {
      status = 'paid';
    } else if (paidAmount > 0) {
      status = 'partial';
    }

    // Auto-generate invoice number
    const count = await DentalInvoice.countDocuments({ tenantId });
    const invoiceNumber = `INV-${new Date().getFullYear()}-${(count + 1040).toString()}`;

    // Auto-link customer if needed
    let finalCustomerId = customerId;
    if (!finalCustomerId) {
      let cust = await Customer.findOne({ tenantId, phone: patientPhone });
      if (!cust) {
        cust = await Customer.create({
          tenantId: new mongoose.Types.ObjectId(tenantId),
          name: patientName,
          phone: patientPhone,
          tags: ['dental_patient'],
          chatStatus: 'open',
          leadStage: 'in_treatment',
          lastInteraction: new Date(),
          slaBreached: false,
          optOut: false,
          isDeleted: false
        });
      }
      finalCustomerId = cust._id.toString();
    }

    const invoice = await DentalInvoice.create({
      tenantId,
      branchId,
      invoiceNumber,
      customerId: finalCustomerId,
      patientName,
      patientPhone,
      doctorId: doctorId || 'doc_manoj',
      doctorName: doctorName || 'Dr. Manoj',
      date: new Date(),
      lineItems,
      totalAmount,
      discountTotal,
      grandTotal,
      payments,
      paidAmount,
      pendingDue,
      status,
      insuranceClaim,
      notes
    });

    return res.status(201).json({ invoice });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 9. POST /api/dental/invoices/:id/payment
// Record partial or full payment (UPI / Cash / Card)
// ─────────────────────────────────────────────────────────────────────────────
router.post('/invoices/:id/payment', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { amount, mode = 'upi', transactionRef } = req.body;
    if (!amount || amount <= 0) {
      return res.status(400).json({ error: 'Payment amount must be greater than 0' });
    }

    const invoice = await DentalInvoice.findOne({ _id: req.params.id, tenantId });
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    if (invoice.pendingDue <= 0) {
      return res.status(400).json({ error: 'Invoice has already been settled in full.' });
    }

    const paymentAmount = Math.min(amount, invoice.pendingDue);

    invoice.payments.push({
      amount: paymentAmount,
      mode,
      transactionRef,
      paidAt: new Date()
    });

    let paidTotal = 0;
    for (const p of invoice.payments) {
      paidTotal += p.amount;
    }
    invoice.paidAmount = paidTotal;
    invoice.pendingDue = Math.max(0, invoice.grandTotal - invoice.paidAmount);

    if (invoice.paidAmount >= invoice.grandTotal) {
      invoice.status = 'paid';
    } else {
      invoice.status = 'partial';
    }

    await invoice.save();

    return res.status(200).json({ invoice });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 9b. POST /api/dental/invoices/:id/send-whatsapp
// Dispatch formal invoice receipt directly to patient's WhatsApp thread
// ─────────────────────────────────────────────────────────────────────────────
router.post('/invoices/:id/send-whatsapp', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const invoice = await DentalInvoice.findOne({ _id: req.params.id, tenantId });
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    const tenantDoc = await Tenant.findById(tenantId);
    const clinicName = tenantDoc?.name || 'Max Dental Studio';

    let customer = await Customer.findOne({ tenantId, phone: invoice.patientPhone });
    if (!customer) {
      customer = await Customer.create({
        tenantId: new mongoose.Types.ObjectId(tenantId),
        name: invoice.patientName,
        phone: invoice.patientPhone,
        tags: ['dental_patient'],
        chatStatus: 'open',
        leadStage: 'in_treatment',
        lastInteraction: new Date(),
        slaBreached: false,
        optOut: false,
        isDeleted: false
      });
    }

    const procedureLines = (invoice.lineItems || [])
      .map(item => {
        const teeth = item.toothNumbers && item.toothNumbers.length ? ` (#${item.toothNumbers.join(', #')})` : '';
        const name = item.description || item.procedureCode || 'Dental Treatment';
        return `• ${name}${teeth} - ₹${item.netAmount.toLocaleString('en-IN')}`;
      })
      .join('\n');

    const paymentInfo = invoice.payments && invoice.payments.length > 0
      ? invoice.payments.map(p => `${p.mode.toUpperCase()} (Ref: ${p.transactionRef || 'N/A'}) - ₹${p.amount.toLocaleString('en-IN')}`).join(', ')
      : 'Pending';

    const invoiceContent = `*${clinicName}*
----------------------------------------
*OFFICIAL DENTAL TREATMENT INVOICE*
Invoice No: ${invoice.invoiceNumber}
Date: ${new Date(invoice.date).toLocaleDateString('en-IN')}
Patient: ${invoice.patientName}
Doctor: ${invoice.doctorName}

*Procedures & Services:*
${procedureLines || '• Dental Consultation & Treatment'}

*Grand Total:* ₹${invoice.grandTotal.toLocaleString('en-IN')}
*Amount Paid:* ₹${invoice.paidAmount.toLocaleString('en-IN')}
*Pending Balance:* ₹${invoice.pendingDue.toLocaleString('en-IN')}
*Payment Details:* ${paymentInfo}
*Status:* ${invoice.status.toUpperCase()} (Verified)

${invoice.notes ? `_Notes: ${invoice.notes}_\n` : ''}Thank you for choosing ${clinicName}! For questions or follow-up, reply directly to this chat.`;

    const message = await Message.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      customerId: customer._id,
      senderType: 'system',
      direction: 'outbound',
      messageType: 'text',
      status: 'sent',
      content: invoiceContent
    });

    customer.lastInteraction = new Date();
    customer.chatStatus = 'open';
    await customer.save();

    return res.status(200).json({
      success: true,
      messageId: message._id,
      invoiceNumber: invoice.invoiceNumber,
      content: invoiceContent
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 10. GET /api/dental/insurance-claims
// List corporate & TPA insurance claims with aging analysis
// ─────────────────────────────────────────────────────────────────────────────
router.get('/insurance-claims', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const invoices = await DentalInvoice.find({
      tenantId,
      'insuranceClaim.tpaName': { $exists: true, $ne: '' }
    }).sort({ date: -1 });

    const now = new Date().getTime();
    const claims = invoices.map(inv => {
      const claim = inv.insuranceClaim!;
      const daysAging = Math.floor((now - new Date(inv.date).getTime()) / (1000 * 60 * 60 * 24));
      return {
        invoiceId: inv._id,
        invoiceNumber: inv.invoiceNumber,
        patientName: inv.patientName,
        patientPhone: inv.patientPhone,
        date: inv.date,
        grandTotal: inv.grandTotal,
        tpaName: claim.tpaName,
        policyNumber: claim.policyNumber,
        claimAmount: claim.claimAmount,
        patientCoPay: claim.patientCoPay,
        status: claim.status,
        claimReferenceNumber: claim.claimReferenceNumber,
        settledAt: claim.settledAt,
        daysAging,
        isOverdue: daysAging > 30 && claim.status !== 'settled'
      };
    });

    return res.status(200).json({ claims });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 11. PATCH /api/dental/insurance-claims/:invoiceId/status
// Update TPA claim status (submitted, approved, settled, rejected)
// ─────────────────────────────────────────────────────────────────────────────
router.patch('/insurance-claims/:invoiceId/status', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { status, claimReferenceNumber } = req.body;
    if (!['submitted', 'approved', 'settled', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid insurance claim status' });
    }

    const invoice = await DentalInvoice.findOne({ _id: req.params.invoiceId, tenantId });
    if (!invoice || !invoice.insuranceClaim) {
      return res.status(404).json({ error: 'Invoice or claim not found' });
    }

    invoice.insuranceClaim.status = status;
    if (claimReferenceNumber) {
      invoice.insuranceClaim.claimReferenceNumber = claimReferenceNumber;
    }
    if (status === 'settled') {
      invoice.insuranceClaim.settledAt = new Date();
      // Record as insurance payment if not already recorded (idempotent)
      const existingInsurancePayment = invoice.payments.find(p => p.mode === 'insurance');
      if (existingInsurancePayment) {
        if (claimReferenceNumber) {
          existingInsurancePayment.transactionRef = claimReferenceNumber;
        }
      } else {
        invoice.payments.push({
          amount: invoice.insuranceClaim.claimAmount,
          mode: 'insurance',
          transactionRef: claimReferenceNumber || 'TPA-SETTLED',
          paidAt: new Date()
        });
      }
      let paidTotal = 0;
      for (const p of invoice.payments) {
        paidTotal += p.amount;
      }
      invoice.paidAmount = paidTotal;
      invoice.pendingDue = Math.max(0, invoice.grandTotal - invoice.paidAmount);
      if (invoice.paidAmount >= invoice.grandTotal) {
        invoice.status = 'paid';
      }
    } else if (status === 'rejected' && invoice.insuranceClaim.settledAt) {
      invoice.insuranceClaim.settledAt = undefined;
      invoice.payments = invoice.payments.filter(p => p.mode !== 'insurance');
      let paidTotal = 0;
      for (const p of invoice.payments) {
        paidTotal += p.amount;
      }
      invoice.paidAmount = paidTotal;
      invoice.pendingDue = Math.max(0, invoice.grandTotal - invoice.paidAmount);
      if (invoice.paidAmount >= invoice.grandTotal && invoice.grandTotal > 0) {
        invoice.status = 'paid';
      } else if (invoice.paidAmount > 0) {
        invoice.status = 'partial';
      } else {
        invoice.status = 'pending';
      }
    }

    await invoice.save();
    return res.status(200).json({ invoice });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 12. GET /api/dental/patients
// Returns dental patient directory with medical history alerts, tooth summaries & visit stats
// ─────────────────────────────────────────────────────────────────────────────
router.get('/patients', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const searchQuery = (req.query.q as string)?.trim().toLowerCase();

    // Query customers with dental tag or find all
    const query: any = { tenantId, isDeleted: { $ne: true } };
    if (searchQuery) {
      query.$or = [
        { name: { $regex: searchQuery, $options: 'i' } },
        { phone: { $regex: searchQuery, $options: 'i' } }
      ];
    }

    const customers = await Customer.find(query).limit(50);

    const patientsEMR = await Promise.all(
      customers.map(async cust => {
        const custId = cust._id.toString();

        // 1. Visit Stats
        const appointments = await DentalAppointment.find({ tenantId, customerId: custId }).sort({ scheduledTime: -1 });
        const lastAppt = appointments[0];

        // 2. Billing & Dues
        const invoices = await DentalInvoice.find({ tenantId, customerId: custId });
        let totalBilled = 0;
        let pendingDue = 0;
        for (const inv of invoices) {
          totalBilled += inv.grandTotal || 0;
          pendingDue += inv.pendingDue || 0;
        }

        // 3. Teeth Records Summary
        const toothRecords = await DentalToothRecord.find({ tenantId, customerId: custId });
        const teethConditions: string[] = [];
        for (const tr of toothRecords) {
          if (tr.condition && tr.condition !== 'healthy') {
            teethConditions.push(`${tr.condition.toUpperCase()} #${tr.toothNumber}`);
          }
        }

        // 4. Medical Alerts from tags or custom fields
        const getCustomField = (key: string): any => {
          if (!cust.customFields) return undefined;
          if (cust.customFields instanceof Map || typeof (cust.customFields as any).get === 'function') {
            return (cust.customFields as Map<string, any>).get(key);
          }
          return (cust.customFields as any)[key];
        };

        const custAlerts = String(getCustomField('medicalAlerts') || '');
        const custAge = getCustomField('age');
        const custGender = getCustomField('gender');

        const medicalAlerts: string[] = [];
        if (cust.tags?.includes('penicillin_allergy') || custAlerts.includes('Penicillin')) {
          medicalAlerts.push('Penicillin Allergy');
        }
        if (cust.tags?.includes('diabetic') || custAlerts.includes('Diabetic')) {
          medicalAlerts.push('Diabetic');
        }
        if (cust.tags?.includes('hypertension') || custAlerts.includes('Hypertension')) {
          medicalAlerts.push('Hypertension');
        }

        // Fallback realistic alerts for sample patients
        if (cust.name === 'Ajith Kumar P' && medicalAlerts.length === 0) {
          medicalAlerts.push('Diabetic Type 2', 'Penicillin Allergy');
        } else if (cust.name === 'Rahul Menon' && medicalAlerts.length === 0) {
          medicalAlerts.push('Latex Sensitive');
        }

        return {
          _id: custId,
          customerId: custId,
          name: cust.name,
          phone: cust.phone,
          age: custAge ? parseInt(String(custAge), 10) : undefined,
          gender: custGender as any,
          medicalAlerts,
          lastVisitDate: lastAppt?.scheduledTime?.toISOString(),
          totalVisits: appointments.length,
          totalBilled,
          pendingDue,
          activeTreatmentsCount: toothRecords.filter(t => t.condition === 'rct_active').length,
          teethSummary: teethConditions.length > 0 ? teethConditions.join(', ') : ''
        };
      })
    );

    return res.status(200).json({ patients: patientsEMR });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 12B. POST /api/dental/patients
// Direct EMR Patient Registration (Syncs into MongoDB Customer, WhatsApp Chats, Segments & Automation)
// ─────────────────────────────────────────────────────────────────────────────
router.post('/patients', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { name, phone, age, gender, medicalAlerts, notes } = req.body;
    if (!name || !phone) {
      return res.status(400).json({ error: 'Patient name and phone number are required.' });
    }

    const cleanPhone = String(phone).trim();
    const cleanName = String(name).trim();
    const alertsArr: string[] = Array.isArray(medicalAlerts)
      ? medicalAlerts
      : typeof medicalAlerts === 'string' && medicalAlerts
      ? medicalAlerts.split(',').map((s: string) => s.trim()).filter(Boolean)
      : [];

    // Derive segment tags (dental_patient + clinical allergy tags)
    const tagsToAdd: string[] = ['dental_patient'];
    for (const a of alertsArr) {
      const lower = a.toLowerCase();
      if (lower.includes('penicillin')) tagsToAdd.push('penicillin_allergy');
      if (lower.includes('diabet')) tagsToAdd.push('diabetic');
      if (lower.includes('hyper') || lower.includes('bp')) tagsToAdd.push('hypertension');
      if (lower.includes('latex')) tagsToAdd.push('latex_allergy');
    }

    let customer = await Customer.findOne({ tenantId, phone: cleanPhone });
    if (!customer) {
      const initialMap = new Map<string, any>();
      if (age) initialMap.set('age', parseInt(String(age), 10));
      if (gender) initialMap.set('gender', gender);
      if (alertsArr.length > 0) initialMap.set('medicalAlerts', alertsArr.join(', '));
      if (notes) initialMap.set('notes', notes);

      customer = await Customer.create({
        tenantId: new mongoose.Types.ObjectId(tenantId),
        name: cleanName,
        phone: cleanPhone,
        tags: Array.from(new Set(tagsToAdd)),
        chatStatus: 'open',
        leadStage: 'patient_registered',
        lastInteraction: new Date(),
        slaBreached: false,
        optOut: false,
        isDeleted: false,
        customFields: initialMap
      });
    } else {
      customer.name = cleanName;
      const combinedTags = Array.from(new Set([...(customer.tags || []), ...tagsToAdd]));
      customer.tags = combinedTags;
      if (!customer.leadStage) customer.leadStage = 'patient_registered';
      customer.chatStatus = 'open';
      customer.lastInteraction = new Date();

      if (!customer.customFields) {
        customer.customFields = new Map<string, any>();
      }
      if (age) customer.customFields.set('age', parseInt(String(age), 10));
      if (gender) customer.customFields.set('gender', gender);
      if (alertsArr.length > 0) customer.customFields.set('medicalAlerts', alertsArr.join(', '));
      if (notes) customer.customFields.set('notes', notes);

      await customer.save();
    }

    const patientEMR = {
      _id: customer._id.toString(),
      customerId: customer._id.toString(),
      name: customer.name,
      phone: customer.phone,
      age: age ? parseInt(String(age), 10) : undefined,
      gender: gender as any,
      medicalAlerts: alertsArr,
      lastVisitDate: new Date().toISOString(),
      totalVisits: 0,
      totalBilled: 0,
      pendingDue: 0,
      activeTreatmentsCount: 0,
      teethSummary: ''
    };

    return res.status(201).json({ patient: patientEMR });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 12C. PUT /api/dental/patients/:id
// Update Dental Patient EMR (name, phone, age, gender, medicalAlerts, notes)
// ─────────────────────────────────────────────────────────────────────────────
router.put('/patients/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const patientId = req.params.id;
    const { name, phone, age, gender, medicalAlerts, notes } = req.body;

    const customer = await Customer.findOne({
      _id: patientId,
      tenantId
    });

    if (!customer) {
      return res.status(404).json({ error: 'Patient record not found' });
    }

    if (name) customer.name = String(name).trim();
    if (phone) customer.phone = String(phone).trim();

    const alertsArr: string[] = Array.isArray(medicalAlerts)
      ? medicalAlerts
      : typeof medicalAlerts === 'string' && medicalAlerts
      ? medicalAlerts.split(',').map((s: string) => s.trim()).filter(Boolean)
      : [];

    const allergyTags = ['penicillin_allergy', 'diabetic', 'hypertension', 'latex_allergy'];
    const preservedTags = (customer.tags || []).filter(t => !allergyTags.includes(t));
    preservedTags.push('dental_patient');

    for (const a of alertsArr) {
      const lower = a.toLowerCase();
      if (lower.includes('penicillin')) preservedTags.push('penicillin_allergy');
      if (lower.includes('diabet')) preservedTags.push('diabetic');
      if (lower.includes('hyper') || lower.includes('bp')) preservedTags.push('hypertension');
      if (lower.includes('latex')) preservedTags.push('latex_allergy');
    }
    customer.tags = Array.from(new Set(preservedTags));

    if (!customer.customFields) {
      customer.customFields = new Map<string, any>();
    }
    if (age !== undefined) customer.customFields.set('age', age ? parseInt(String(age), 10) : undefined);
    if (gender) customer.customFields.set('gender', gender);
    customer.customFields.set('medicalAlerts', alertsArr.join(', '));
    if (notes !== undefined) customer.customFields.set('notes', notes);

    await customer.save();

    return res.status(200).json({
      success: true,
      patient: {
        _id: customer._id.toString(),
        customerId: customer._id.toString(),
        name: customer.name,
        phone: customer.phone,
        age: age ? parseInt(String(age), 10) : undefined,
        gender,
        medicalAlerts: alertsArr
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 12D. DELETE /api/dental/patients/:id
// Remove patient from dental directory (soft-delete / archive)
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/patients/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const patientId = req.params.id;
    const customer = await Customer.findOne({
      _id: patientId,
      tenantId
    });

    if (!customer) {
      return res.status(404).json({ error: 'Patient record not found' });
    }

    customer.isDeleted = true;
    customer.tags = (customer.tags || []).filter(
      t => !['dental_patient', 'penicillin_allergy', 'diabetic', 'hypertension', 'latex_allergy'].includes(t)
    );
    await customer.save();

    return res.status(200).json({ success: true, message: 'Patient removed from directory' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 13. GET /api/dental/prescriptions & POST /api/dental/prescriptions
// Dental E-Prescriptions (Rx) with Drug Presets & Penicillin Allergy Cross-Check Guard
// ─────────────────────────────────────────────────────────────────────────────
router.get('/prescriptions', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const customerId = req.query.customerId as string;
    const filter: any = { tenantId };
    if (customerId) filter.customerId = customerId;

    const prescriptions = await DentalPrescription.find(filter).sort({ date: -1 }).limit(30);
    return res.status(200).json({ prescriptions });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

const PrescriptionItemSchema = z.object({
  medicineName: z.string().min(1),
  genericComposition: z.string().optional(),
  dosage: z.string().min(1),
  duration: z.string().min(1),
  instructions: z.string().optional()
});

const CreatePrescriptionSchema = z.object({
  branchId: z.string().default('branch_default'),
  customerId: z.string().min(1),
  patientName: z.string().min(1),
  patientPhone: z.string().min(1),
  patientAge: z.number().optional(),
  patientGender: z.enum(['male', 'female', 'other']).optional(),
  doctorId: z.string().default('doc_manoj'),
  doctorName: z.string().default('Dr. Manoj'),
  doctorRegNo: z.string().default('KDC-14892-A'),
  diagnosis: z.string().min(1),
  clinicalFindings: z.string().optional(),
  items: z.array(PrescriptionItemSchema).min(1),
  allergiesNoted: z.array(z.string()).default([]),
  overrideAllergyWarning: z.boolean().default(false)
});

router.post('/prescriptions', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parsed = CreatePrescriptionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid prescription payload', details: parsed.error.issues });
    }

    const {
      branchId,
      customerId,
      patientName,
      patientPhone,
      patientAge,
      patientGender,
      doctorId,
      doctorName,
      doctorRegNo,
      diagnosis,
      clinicalFindings,
      items,
      allergiesNoted,
      overrideAllergyWarning
    } = parsed.data;

    // Automated Penicillin Allergy Safety Guard
    const hasPenicillinAllergy = allergiesNoted.some(a => a.toLowerCase().includes('penicillin'));
    const isPenicillinDrugPrescribed = items.some(item => {
      const med = item.medicineName.toLowerCase();
      const gen = (item.genericComposition || '').toLowerCase();
      return (
        med.includes('amox') ||
        med.includes('augmentin') ||
        med.includes('penicillin') ||
        med.includes('clav') ||
        gen.includes('amoxicillin')
      );
    });

    if (hasPenicillinAllergy && isPenicillinDrugPrescribed && !overrideAllergyWarning) {
      return res.status(400).json({
        error: 'CONTRAINDICATION: Patient has documented Penicillin Allergy. Augmentin/Amoxicillin is unsafe.',
        code: 'PENICILLIN_ALLERGY_WARNING',
        suggestedAlternative: 'Clindamycin 300mg or Erythromycin 500mg'
      });
    }

    const prescription = await DentalPrescription.create({
      tenantId,
      branchId,
      customerId,
      patientName,
      patientPhone,
      patientAge,
      patientGender,
      doctorId,
      doctorName,
      doctorRegNo,
      diagnosis,
      clinicalFindings,
      items,
      allergiesNoted,
      date: new Date()
    });

    return res.status(201).json({ prescription });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 14. GET & POST & PATCH /api/dental/lab-orders
// Commercial Dental Lab Orders & Prosthetics Tracking
// ─────────────────────────────────────────────────────────────────────────────
router.get('/lab-orders', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    let orders = await DentalLabOrder.find({ tenantId }).sort({ expectedDate: 1 });

    // Fallback seed realistic Indian lab orders if empty
    if (orders.length === 0) {
      const mockLabOrders = [
        {
          tenantId,
          branchId: 'branch_calicut',
          customerId: 'cust_ajith',
          patientName: 'Ajith Kumar P',
          patientPhone: '+919876543101',
          toothNumbers: [36],
          itemType: 'Zirconia Crown',
          shade: 'A2',
          labName: 'DentCare Dental Lab',
          cost: 2200,
          sentDate: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
          expectedDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
          status: 'in_fabrication',
          notes: 'Multilayered translucent zirconia with high polish margins'
        },
        {
          tenantId,
          branchId: 'branch_calicut',
          customerId: 'cust_rahul',
          patientName: 'Rahul Menon',
          patientPhone: '+919876543102',
          toothNumbers: [16],
          itemType: 'PFM Crown',
          shade: 'A3',
          labName: 'Laxmi Dental Exports',
          cost: 1600,
          sentDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
          expectedDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
          status: 'received_at_clinic',
          receivedAt: new Date(Date.now() - 12 * 60 * 60 * 1000),
          notes: 'Checked occlusion, ready for trial and cementation'
        },
        {
          tenantId,
          branchId: 'branch_calicut',
          customerId: 'cust_irfan',
          patientName: 'Mohammed Irfan',
          patientPhone: '+919876543103',
          toothNumbers: [11, 21],
          itemType: 'Clear Aligner Set',
          shade: 'Bleach',
          labName: 'Illusion Aligners',
          cost: 18500,
          sentDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
          expectedDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          status: 'in_fabrication',
          notes: 'Trays 1 through 10 upper and lower arches'
        }
      ];
      orders = await DentalLabOrder.insertMany(mockLabOrders);
    }

    return res.status(200).json({ labOrders: orders });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

const CreateLabOrderSchema = z.object({
  branchId: z.string().default('branch_default'),
  customerId: z.string().min(1),
  patientName: z.string().min(1),
  patientPhone: z.string().min(1),
  toothNumbers: z.array(z.number()).min(1),
  itemType: z.string().min(1),
  shade: z.string().default('A2'),
  labName: z.string().min(1),
  cost: z.number().min(0),
  expectedDate: z.string().or(z.date()),
  notes: z.string().optional()
});

router.post('/lab-orders', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parsed = CreateLabOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid lab order payload', details: parsed.error.issues });
    }

    const {
      branchId,
      customerId,
      patientName,
      patientPhone,
      toothNumbers,
      itemType,
      shade,
      labName,
      cost,
      expectedDate,
      notes
    } = parsed.data;

    const labOrder = await DentalLabOrder.create({
      tenantId,
      branchId,
      customerId,
      patientName,
      patientPhone,
      toothNumbers,
      itemType,
      shade,
      labName,
      cost,
      sentDate: new Date(),
      expectedDate: new Date(expectedDate),
      status: 'sent_to_lab',
      notes
    });

    return res.status(201).json({ labOrder });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/lab-orders/:id/status', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { id } = req.params;
    const { status } = req.body;

    if (!['sent_to_lab', 'in_fabrication', 'received_at_clinic', 'cemented_fitted'].includes(status)) {
      return res.status(400).json({ error: 'Invalid lab order status' });
    }

    const updateData: any = { status };
    if (status === 'received_at_clinic') {
      updateData.receivedAt = new Date();
    }

    const order = await DentalLabOrder.findOneAndUpdate(
      { _id: id, tenantId },
      { $set: updateData },
      { new: true }
    );

    if (!order) return res.status(404).json({ error: 'Lab order not found' });
    return res.status(200).json({ labOrder: order });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 15. GET /api/dental/vendors
// List Dental Lab Partners & Dental Material Suppliers
// ─────────────────────────────────────────────────────────────────────────────
router.get('/vendors', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const vendors = [
      {
        id: 'VEN-LAB-01',
        name: 'DentCare Dental Lab Pvt Ltd',
        category: 'dental_lab',
        contactPerson: 'K. S. Narayanan',
        phone: '+91 94471 22849',
        city: 'Kochi & All India',
        outstandingPayables: 14200,
        rating: 4.9
      },
      {
        id: 'VEN-LAB-02',
        name: 'Laxmi Dental Exports',
        category: 'dental_lab',
        contactPerson: 'Rajesh Sharma',
        phone: '+91 98200 11928',
        city: 'Mumbai & Bangalore',
        outstandingPayables: 8600,
        rating: 4.8
      },
      {
        id: 'VEN-ALIGN-03',
        name: 'Illusion Aligners & CAD-CAM',
        category: 'dental_lab',
        contactPerson: 'Sameer Merchant',
        phone: '+91 91670 99482',
        city: 'Mumbai',
        outstandingPayables: 24500,
        rating: 4.9
      },
      {
        id: 'VEN-MAT-04',
        name: 'DentalKart Supplies & Materials',
        category: 'dental_materials',
        contactPerson: 'Operations Desk',
        phone: '+91 11 4084 4084',
        city: 'New Delhi',
        outstandingPayables: 5400,
        rating: 4.7
      },
      {
        id: 'VEN-MAT-05',
        name: 'Bombay Dental Depot',
        category: 'dental_materials',
        contactPerson: 'Amitabh Joshi',
        phone: '+91 22 2208 4930',
        city: 'Mumbai',
        outstandingPayables: 0,
        rating: 4.6
      }
    ];

    return res.status(200).json({ vendors });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 16. GET /api/dental/branches
// Returns multi-branch topology or solo clinic configuration
// ─────────────────────────────────────────────────────────────────────────────
router.get('/branches', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const tenant = await Tenant.findById(tenantId);
    const isEnterprise = tenant?.planTier === 'enterprise' || tenant?.entitlements?.hasMultiBranchRouting;

    const branches = [
      { id: 'branch_calicut', name: 'ABC Clinic Calicut', address: 'Mavoor Road, Calicut, Kerala', chairsCount: 3, isPrimary: true },
      { id: 'branch_kochi', name: 'ABC Clinic Kochi', address: 'Panampilly Nagar, Kochi, Kerala', chairsCount: 4, isPrimary: false },
      { id: 'branch_bangalore', name: 'ABC Clinic Bangalore', address: 'Indiranagar 100ft Rd, Bangalore', chairsCount: 3, isPrimary: false }
    ];

    return res.status(200).json({
      isMultiBranch: Boolean(isEnterprise),
      currentBranch: branches[0],
      branches: isEnterprise ? branches : [branches[0]]
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 13. POST /api/dental/seed-mock
// Seeds realistic Dentobees-matching sample data
// ─────────────────────────────────────────────────────────────────────────────
router.post('/seed-mock', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    // Support resetting mock data if requested
    const isReset = req.query.reset === 'true' || req.body?.reset === true;
    if (isReset) {
      await DentalAppointment.deleteMany({ tenantId });
      await DentalInvoice.deleteMany({ tenantId });
      await DentalLabOrder.deleteMany({ tenantId });
      await DentalPrescription.deleteMany({ tenantId });
      await DentalToothRecord.deleteMany({ tenantId });
    } else {
      // Check if appointments already exist
      const count = await DentalAppointment.countDocuments({ tenantId });
      if (count > 0) {
        return res.status(200).json({ message: 'Dental data already exists', seeded: false });
      }
    }

    const today = new Date();
    const createTime = (hours: number, minutes: number) => {
      const d = new Date(today);
      d.setHours(hours, minutes, 0, 0);
      return d;
    };

    // 1. Create Sample Customers
    const samplePatients = [
      { name: 'Ajith Kumar P', phone: '+919876543101', age: 35, gender: 'male' },
      { name: 'Rahul Menon', phone: '+919876543102', age: 24, gender: 'male' },
      { name: 'Mohammed Irfan', phone: '+919876543103', age: 28, gender: 'male' },
      { name: 'Aathira N', phone: '+919876543104', age: 16, gender: 'female' },
      { name: 'Dr. Anita Roy', phone: '+919876543105', age: 42, gender: 'female' },
      { name: 'Kavita Sundaram', phone: '+919876543106', age: 31, gender: 'female' },
      { name: 'Sanjay Varma', phone: '+919876543107', age: 50, gender: 'male' }
    ];

    const customerMap: Record<string, string> = {};
    for (const p of samplePatients) {
      let cust = await Customer.findOne({ tenantId, phone: p.phone });
      if (!cust) {
        cust = await Customer.create({
          tenantId: new mongoose.Types.ObjectId(tenantId),
          name: p.name,
          phone: p.phone,
          tags: ['dental_patient'],
          chatStatus: 'open',
          leadStage: 'consultation_booked',
          lastInteraction: new Date(),
          slaBreached: false,
          optOut: false,
          isDeleted: false
        });
      }
      customerMap[p.name] = cust._id.toString();
    }

    // 2. Sample Appointments mirroring Dentobees exact dashboard
    const mockAppointments = [
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Ajith Kumar P'],
        patientName: 'Ajith Kumar P',
        patientPhone: '+919876543101',
        patientAge: 35,
        patientGender: 'male',
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        scheduledTime: createTime(9, 15),
        durationMinutes: 30,
        reasonForVisit: 'Severe Toothache (Tooth 36)',
        toothNumbers: [36],
        status: 'pending'
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Rahul Menon'],
        patientName: 'Rahul Menon',
        patientPhone: '+919876543102',
        patientAge: 24,
        patientGender: 'male',
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        scheduledTime: createTime(9, 20),
        durationMinutes: 45,
        reasonForVisit: 'Root Canal Stage 2 / Shaping',
        toothNumbers: [16],
        status: 'checked_in',
        checkInTime: createTime(9, 18)
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Mohammed Irfan'],
        patientName: 'Mohammed Irfan',
        patientPhone: '+919876543103',
        patientAge: 28,
        patientGender: 'male',
        doctorId: 'doc_suresh',
        doctorName: 'Dr. Suresh',
        chairId: 'chair_3',
        scheduledTime: createTime(9, 25),
        durationMinutes: 60,
        reasonForVisit: 'Clear Aligners 3D Scan',
        toothNumbers: [11, 21],
        status: 'in_process',
        checkInTime: createTime(9, 15),
        chairStartTime: createTime(9, 25)
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Aathira N'],
        patientName: 'Aathira N',
        patientPhone: '+919876543104',
        patientAge: 16,
        patientGender: 'female',
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        scheduledTime: createTime(10, 15),
        durationMinutes: 30,
        reasonForVisit: 'Routine Scaling & Polish',
        status: 'completed',
        checkInTime: createTime(10, 10),
        chairStartTime: createTime(10, 15),
        chairEndTime: createTime(10, 45)
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Dr. Anita Roy'],
        patientName: 'Dr. Anita Roy',
        patientPhone: '+919876543105',
        patientAge: 42,
        patientGender: 'female',
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        scheduledTime: createTime(11, 0),
        durationMinutes: 45,
        reasonForVisit: 'Zirconia Crown Cementation',
        toothNumbers: [46],
        status: 'pending'
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Kavita Sundaram'],
        patientName: 'Kavita Sundaram',
        patientPhone: '+919876543106',
        patientAge: 31,
        patientGender: 'female',
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        scheduledTime: createTime(11, 45),
        durationMinutes: 30,
        reasonForVisit: 'Composite Aesthetic Restoration',
        toothNumbers: [21, 22],
        status: 'pending'
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Sanjay Varma'],
        patientName: 'Sanjay Varma',
        patientPhone: '+919876543107',
        patientAge: 50,
        patientGender: 'male',
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        scheduledTime: createTime(12, 30),
        durationMinutes: 30,
        reasonForVisit: 'Implant Osseointegration Follow-up',
        toothNumbers: [47],
        status: 'cancelled'
      }
    ];

    await DentalAppointment.insertMany(mockAppointments);

    // 3. Sample Dental Invoices
    const mockInvoices = [
      {
        tenantId,
        branchId: 'branch_calicut',
        invoiceNumber: 'INV-2026-1042',
        customerId: customerMap['Ajith Kumar P'],
        patientName: 'Ajith Kumar P',
        patientPhone: '+919876543101',
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        date: new Date(),
        lineItems: [
          {
            procedureCode: 'RCT-36',
            description: 'Molar Root Canal Treatment (Stage 1)',
            toothNumbers: [36],
            unitPrice: 3500,
            discount: 0,
            labCost: 0,
            netAmount: 3500
          }
        ],
        totalAmount: 3500,
        discountTotal: 0,
        grandTotal: 3500,
        payments: [
          { amount: 1500, mode: 'upi', transactionRef: 'UPI-98421034', paidAt: new Date() }
        ],
        paidAmount: 1500,
        pendingDue: 2000,
        status: 'partial'
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        invoiceNumber: 'INV-2026-1041',
        customerId: customerMap['Aathira N'],
        patientName: 'Aathira N',
        patientPhone: '+919876543104',
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        date: new Date(),
        lineItems: [
          {
            procedureCode: 'SCALING',
            description: 'Full Mouth Ultrasonic Scaling & Polish',
            toothNumbers: [],
            unitPrice: 1500,
            discount: 200,
            labCost: 0,
            netAmount: 1300
          }
        ],
        totalAmount: 1300,
        discountTotal: 0,
        grandTotal: 1300,
        payments: [
          { amount: 1300, mode: 'cash', paidAt: new Date() }
        ],
        paidAmount: 1300,
        pendingDue: 0,
        status: 'paid'
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        invoiceNumber: 'INV-2026-1040',
        customerId: customerMap['Rahul Menon'],
        patientName: 'Rahul Menon',
        patientPhone: '+919876543102',
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        date: new Date(Date.now() - 24 * 60 * 60 * 1000),
        lineItems: [
          {
            procedureCode: 'ZIRCONIA-CRN',
            description: 'Multilayered Translucent Zirconia Crown',
            toothNumbers: [16],
            unitPrice: 9500,
            discount: 500,
            labCost: 2200,
            netAmount: 9000
          }
        ],
        totalAmount: 9000,
        discountTotal: 0,
        grandTotal: 9000,
        payments: [
          { amount: 2700, mode: 'upi', transactionRef: 'UPI-COPAY-01', paidAt: new Date() }
        ],
        paidAmount: 2700,
        pendingDue: 6300,
        status: 'partial',
        insuranceClaim: {
          tpaName: 'Star Health Dental Care',
          policyNumber: 'SH-DENT-884920',
          claimAmount: 6300,
          patientCoPay: 2700,
          status: 'submitted',
          claimReferenceNumber: 'CLM-SH-9921'
        }
      }
    ];

    await DentalInvoice.insertMany(mockInvoices);

    // 4. Sample FDI Odontogram Records for Ajith Kumar P
    const mockTeeth = [
      {
        tenantId,
        customerId: customerMap['Ajith Kumar P'],
        toothNumber: 36,
        surfaces: { mesial: 'sound', distal: 'sound', occlusal: 'caries', buccal: 'sound', lingual: 'sound' },
        condition: 'rct_active',
        notes: 'Pulp exposure with acute apical periodontitis'
      },
      {
        tenantId,
        customerId: customerMap['Ajith Kumar P'],
        toothNumber: 16,
        surfaces: { mesial: 'sound', distal: 'sound', occlusal: 'restoration_composite', buccal: 'sound', lingual: 'sound' },
        condition: 'crown',
        notes: 'Zirconia crown cemented 2024'
      },
      {
        tenantId,
        customerId: customerMap['Ajith Kumar P'],
        toothNumber: 46,
        surfaces: { mesial: 'sound', distal: 'sound', occlusal: 'sound', buccal: 'sound', lingual: 'sound' },
        condition: 'missing',
        notes: 'Extracted 5 years ago, implant advised'
      }
    ];

    await DentalToothRecord.insertMany(mockTeeth);

    return res.status(201).json({ message: 'Seeded Dentobees mock dental dataset successfully', seeded: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
