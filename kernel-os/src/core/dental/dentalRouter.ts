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
import DentalBranch from '../../models/dental/DentalBranch';
import DentalStaff from '../../models/dental/DentalStaff';
import DentalRole from '../../models/dental/DentalRole';
import DentalService from '../../models/dental/DentalService';
import DentalInventoryItem from '../../models/dental/DentalInventoryItem';
import DentalExpense from '../../models/dental/DentalExpense';
import DentalAttendance from '../../models/dental/DentalAttendance';
import DentalPayroll from '../../models/dental/DentalPayroll';
import DentalConsentForm from '../../models/dental/DentalConsentForm';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import ScheduledMessage from '../queue/ScheduledMessage';
import Tenant from '../tenant/Tenant';
import { DentalAdapter } from '../../adapters/dental/DentalAdapter';
import { systemLogService } from '../logging';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';

const router = Router();
const dentalAdapter = new DentalAdapter();

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC ENDPOINTS (Zero-Auth Required)
// For 2a (Existing Clinic Website Integration) & 2b (Public Booking Webpage)
// ─────────────────────────────────────────────────────────────────────────────

// 0a. GET /api/dental/public/clinic-info
// Returns clinic profile, operating hours, doctors, and available slot windows for public booking template
router.get('/public/clinic-info', async (req: Request, res: Response) => {
  try {
    const slug = (req.query.slug as string) || (req.query.clinic as string) || 'calicut-dental';
    const tenant = await Tenant.findOne({ slug: 'tharo-demo' }) || await Tenant.findOne({});
    const tenantId = tenant ? tenant._id.toString() : 'default_tenant';

    const branch = await DentalBranch.findOne({ tenantId, isActive: true }).lean() || {
      name: 'ABC Dental Clinic & Implant Center',
      tagline: 'Painless Dentistry & Digital Smile Design',
      address: 'Mavoor Road, Near Central Mall, Calicut, Kerala - 673004',
      phone: '+91 98765 43210',
      workingHours: 'Mon - Sat: 09:00 AM - 08:00 PM (Sun: On Call)',
      chairsCount: 3
    };

    return res.status(200).json({
      success: true,
      clinic: {
        slug,
        name: (branch as any).name || 'ABC Dental Clinic & Implant Center',
        tagline: 'Painless Dentistry & Digital Smile Design',
        address: (branch as any).address || 'Mavoor Road, Near Central Mall, Calicut, Kerala - 673004',
        phone: (branch as any).phone || '+91 98765 43210',
        workingHours: (branch as any).workingHours || 'Mon - Sat: 09:00 AM - 08:00 PM',
        doctors: [
          { name: 'Dr. Manoj', specialty: 'Oral Surgery & RCT', room: 'Operatory 1' },
          { name: 'Dr. Saachi', specialty: 'Cosmetic & Restorative Dentistry', room: 'Operatory 2' },
          { name: 'Dr. Saara', specialty: 'Aligners & Orthodontics', room: 'Operatory 3' }
        ],
        availableSlots: [
          { id: 'morning', label: 'Morning Slot', window: '09:00 AM - 12:00 PM', description: 'Routine cleanings, x-rays & general consultations' },
          { id: 'afternoon', label: 'Afternoon Slot', window: '12:00 PM - 04:00 PM', description: 'Detailed restorative procedures & aligner scans' },
          { id: 'evening', label: 'Evening Slot', window: '04:00 PM - 08:00 PM', description: 'Convenient after-work hours for working professionals' }
        ],
        commonServices: (await (async () => {
          const srvs = await DentalService.find({ tenantId, isActive: true }).sort({ isPopular: -1, price: 1 }).lean();
          if (srvs && srvs.length > 0) return srvs.map((s: any) => s.name);
          return [
            'Routine Teeth Cleaning & Prophylaxis',
            'Single Sitting Root Canal Treatment (RCT)',
            'Clear Aligners & Invisible Braces',
            'Dental Implant (Titanium Fixture + Abutment)',
            'Wisdom Tooth Surgical Disimpaction',
            'Monolithic Zirconia Crown',
            'Composite Aesthetic Restoration (Tooth Colored)',
            'Comprehensive Oral Exam & Digital RVG X-Ray'
          ];
        })()),
        services: (await (async () => {
          const srvs = await DentalService.find({ tenantId, isActive: true }).sort({ isPopular: -1, price: 1 }).lean();
          if (srvs && srvs.length > 0) return srvs;
          return [
            { name: 'Routine Teeth Cleaning & Prophylaxis', category: 'Hygiene & Scaling', durationMinutes: 30, price: 1200, isPopular: true },
            { name: 'Single Sitting Root Canal Treatment (RCT)', category: 'Endodontics', durationMinutes: 60, price: 4500, isPopular: true },
            { name: 'Monolithic Zirconia Crown', category: 'Prosthodontics', durationMinutes: 45, price: 6500, isPopular: true },
            { name: 'Composite Aesthetic Restoration (Tooth Colored)', category: 'Restorative', durationMinutes: 30, price: 1500, isPopular: false },
            { name: 'Wisdom Tooth Surgical Disimpaction', category: 'Oral Surgery', durationMinutes: 45, price: 4500, isPopular: true },
            { name: 'Dental Implant (Titanium Fixture + Abutment)', category: 'Surgery & Implants', durationMinutes: 60, price: 25000, isPopular: true },
            { name: 'Clear Aligners & Invisible Braces', category: 'Orthodontics', durationMinutes: 45, price: 55000, isPopular: true },
            { name: 'Comprehensive Oral Exam & Digital RVG X-Ray', category: 'General & Consultation', durationMinutes: 20, price: 500, isPopular: true }
          ];
        })())
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to retrieve clinic info', details: err.message });
  }
});

// 0b. POST /api/dental/public/slot-request
// External slot inquiry intake from clinic website (2a) or standalone booking webpage (2b)
const PublicSlotRequestSchema = z.object({
  tenantSlug: z.string().optional(),
  branchId: z.string().optional().default('branch_calicut'),
  patientName: z.string().min(2, 'Patient full name is required'),
  patientPhone: z.string().min(8, 'Valid WhatsApp phone is required'),
  patientAge: z.number().optional().default(28),
  patientGender: z.enum(['male', 'female', 'other']).optional().default('female'),
  preferredDate: z.string().min(8, 'Preferred date is required'),
  preferredSlot: z.enum(['morning', 'afternoon', 'evening']),
  service: z.string().min(2, 'Desired treatment / service is required'),
  notes: z.string().optional(),
  source: z.enum(['external', 'website', 'whatsapp', 'phone', 'walkin']).optional().default('website')
});

router.post('/public/slot-request', async (req: Request, res: Response) => {
  try {
    const parse = PublicSlotRequestSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const data = parse.data;
    const tenant = await Tenant.findOne({ slug: 'tharo-demo' }) || await Tenant.findOne({});
    const tenantId = tenant ? tenant._id.toString() : 'default_tenant';

    // Map slot to default sorting time:
    // Morning -> 10:00 AM, Afternoon -> 02:00 PM, Evening -> 05:30 PM
    const timeForSlot = data.preferredSlot === 'morning' ? '10:00:00' : data.preferredSlot === 'afternoon' ? '14:00:00' : '17:30:00';
    const scheduledTime = new Date(`${data.preferredDate}T${timeForSlot}`);

    // Clean phone number format
    let cleanPhone = data.patientPhone.trim();
    if (!cleanPhone.startsWith('+')) cleanPhone = '+91' + cleanPhone.replace(/^0+/, '');

    // Auto-create or link Customer record in WhatsApp CRM
    let customer = await Customer.findOne({ tenantId, phone: cleanPhone });
    if (!customer) {
      customer = await Customer.create({
        tenantId: new mongoose.Types.ObjectId(tenantId),
        name: data.patientName.trim(),
        phone: cleanPhone,
        tags: ['dental_patient', 'inbound_lead', 'slot_requested'],
        chatStatus: 'open',
        leadStage: 'consultation_booked',
        lastInteraction: new Date(),
        slaBreached: false,
        optOut: false,
        isDeleted: false,
        customFields: {
          age: data.patientAge,
          gender: data.patientGender,
          inboundSource: data.source || 'website',
          preferredSlot: data.preferredSlot
        }
      });
    }

    // Create the appointment with status 'requested' and slotAssigned false
    const appointment = await DentalAppointment.create({
      tenantId,
      branchId: data.branchId || 'branch_calicut',
      customerId: customer._id.toString(),
      patientName: data.patientName.trim(),
      patientPhone: cleanPhone,
      patientAge: data.patientAge,
      patientGender: data.patientGender,
      doctorId: 'doc_manoj',
      doctorName: 'Dr. Manoj',
      chairId: 'chair_1',
      scheduledTime,
      durationMinutes: 30,
      reasonForVisit: data.service,
      toothNumbers: [],
      status: 'requested',
      preferredSlot: data.preferredSlot,
      slotAssigned: false,
      source: data.source || 'website',
      notes: data.notes
    });

    const slotLabel = data.preferredSlot.charAt(0).toUpperCase() + data.preferredSlot.slice(1);
    const dateFormatted = scheduledTime.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' });

    // Outbound WhatsApp acknowledgment message to patient
    try {
      await Message.create({
        tenantId: new mongoose.Types.ObjectId(tenantId),
        customerId: customer._id,
        senderType: 'system',
        direction: 'outbound',
        messageType: 'text',
        status: 'sent',
        content: `Hello ${data.patientName}, thank you for choosing our dental clinic! We have received your appointment request for ${data.service} on ${dateFormatted} (${slotLabel} slot). Our reception team will review real-time clinic operatory slots and WhatsApp you your confirmed timing and attending doctor shortly.`
      });
    } catch (msgErr) {
      console.warn('[DentalRouter] Warning sending slot request WhatsApp acknowledgment:', msgErr);
    }

    // Broadcast real-time event to receptionist dashboard
    try {
      await broadcastRealtimeEvent(tenantId, 'appointment:slot_requested', {
        appointmentId: appointment._id,
        patientName: appointment.patientName,
        preferredSlot: data.preferredSlot,
        service: data.service,
        source: data.source
      });
    } catch (e) {}

    // Audit log
    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'CLINICAL',
      action: 'SLOT_REQUEST_RECEIVED',
      summary: `External appointment slot request received from ${data.patientName} for ${data.service} (${slotLabel} slot on ${dateFormatted}) via ${data.source}.`,
      tenantId,
      req,
      details: {
        appointmentId: appointment._id,
        patientName: data.patientName,
        patientPhone: cleanPhone,
        preferredSlot: data.preferredSlot,
        preferredDate: data.preferredDate,
        service: data.service,
        source: data.source
      },
      target: {
        type: 'appointment',
        id: appointment._id.toString(),
        name: data.patientName
      }
    });

    return res.status(201).json({
      success: true,
      appointmentId: appointment._id,
      message: 'Appointment request received successfully. Our reception team will confirm your timing on WhatsApp shortly.',
      appointment: {
        id: appointment._id,
        patientName: appointment.patientName,
        preferredSlot: appointment.preferredSlot,
        preferredDate: data.preferredDate,
        service: appointment.reasonForVisit,
        status: appointment.status
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to process slot request', details: err.message });
  }
});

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
  if (!defaultTenant) {
    res.status(404).json({ error: 'No tenant found in system. Please initialize or seed demo environment.', code: 'NO_TENANT_FOUND' });
    return null;
  }
  return defaultTenant._id.toString();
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
  status: z.enum(['requested', 'pending', 'confirmed', 'booked', 'checked_in', 'in_process', 'completed', 'cancelled', 'no_show']).optional().default('pending'),
  preferredSlot: z.enum(['morning', 'afternoon', 'evening']).optional(),
  slotAssigned: z.boolean().optional(),
  source: z.enum(['whatsapp', 'external', 'website', 'phone', 'walkin']).optional(),
  notes: z.string().optional()
});

// POST /api/dental/appointments/send-booking-link
// Allows receptionist to directly send the public booking link to a patient via WhatsApp
router.post('/appointments/send-booking-link', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { patientName, patientPhone, clinicSlug } = req.body;
    if (!patientPhone || patientPhone.trim().length < 8) {
      return res.status(400).json({ error: 'Valid phone number is required' });
    }

    let cleanPhone = patientPhone.replace(/[^0-9+]/g, '').trim();
    if (cleanPhone.startsWith('+')) {
      // Valid international format
    } else if (cleanPhone.startsWith('91') && cleanPhone.length === 12) {
      cleanPhone = '+' + cleanPhone;
    } else {
      cleanPhone = '+91' + cleanPhone.replace(/^0+/, '');
    }

    const name = patientName && patientName.trim() ? patientName.trim() : 'Patient';
    const slug = clinicSlug || 'calicut-dental';
    const baseUrl = process.env.PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:3000';
    const bookingUrl = `${baseUrl}/book/${slug}`;

    // Auto-create or link Customer record in CRM
    let customer = await Customer.findOne({ tenantId, phone: cleanPhone });
    if (!customer) {
      customer = await Customer.create({
        tenantId: new mongoose.Types.ObjectId(tenantId),
        name,
        phone: cleanPhone,
        tags: ['dental_patient', 'link_sent'],
        chatStatus: 'open',
        leadStage: 'new_inquiry',
        lastInteraction: new Date(),
        slaBreached: false,
        optOut: false,
        isDeleted: false
      });
    } else {
      if (name !== 'Patient' && (!customer.name || customer.name === 'Patient' || customer.name === customer.phone)) {
        customer.name = name;
      }
      if (!customer.tags.includes('link_sent')) {
        customer.tags.push('link_sent');
      }
      customer.lastInteraction = new Date();
      await customer.save();
    }

    const messageText = `Hello ${name}, thank you for contacting our dental clinic! Please use the link below to select your preferred date, timing slot (Morning, Afternoon, or Evening), and treatment:\n\n${bookingUrl}\n\nOur reception team will review real-time operatory chair slots and WhatsApp you your confirmed doctor and timing shortly!`;

    // Dispatch WhatsApp message via SmartInterceptor with fallback to recorded message thread
    let wamid = `wamid.booking_${Date.now()}`;
    let isDispatchedViaSmart = false;

    try {
      const smartResult = await sendWhatsAppSmartMessage({
        tenantId: tenantId.toString(),
        customerId: customer._id.toString(),
        customText: messageText,
        senderRole: 'agent'
      });
      if (smartResult && smartResult.wamid) {
        wamid = smartResult.wamid;
        isDispatchedViaSmart = true;
      }
    } catch (smartErr: any) {
      console.warn('[DentalRouter] SmartInterceptor notice:', smartErr.message);
    }

    if (!isDispatchedViaSmart) {
      try {
        const savedMsg = await Message.create({
          tenantId: new mongoose.Types.ObjectId(tenantId),
          customerId: customer._id,
          senderType: 'agent',
          direction: 'outbound',
          messageType: 'text',
          status: 'sent',
          content: messageText,
          whatsappMessageId: wamid
        });

        customer.lastMessageSentAt = new Date();
        customer.lastInteraction = new Date();
        await customer.save();

        await broadcastRealtimeEvent(tenantId.toString(), 'message:new', {
          customer: { id: customer._id, name: customer.name, phone: customer.phone },
          message: savedMsg
        });
      } catch (msgErr: any) {
        console.error('[DentalRouter] Error saving booking link message:', msgErr.message);
      }
    }

    // Broadcast customer update so chats view list updates preview & timestamp
    await broadcastRealtimeEvent(tenantId.toString(), 'customer:updated', {
      customerId: customer._id,
      customer
    });

    // Major Event Audit Log
    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'CLINICAL',
      vertical: 'dental',
      action: 'BOOKING_LINK_DISPATCHED',
      summary: `Receptionist sent public booking link to ${name} (${cleanPhone}) via WhatsApp.`,
      tenantId,
      req,
      details: {
        patientName: name,
        patientPhone: cleanPhone,
        bookingUrl
      },
      target: {
        type: 'customer',
        id: customer._id.toString(),
        name
      }
    });

    return res.status(200).json({
      success: true,
      message: `Booking link dispatched to ${name} (${cleanPhone})`,
      bookingUrl,
      customer: {
        id: customer._id,
        name: customer.name,
        phone: customer.phone
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to send booking link', details: err.message });
  }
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
      status: data.status || 'pending',
      preferredSlot: data.preferredSlot,
      slotAssigned: data.slotAssigned !== undefined ? data.slotAssigned : (data.status !== 'requested'),
      source: data.source || 'whatsapp',
      notes: data.notes
    });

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

    // 1. Instant Automated WhatsApp Confirmation Message
    try {
      const tenantDoc = await Tenant.findById(tenantId);
      const clinicName = tenantDoc?.name || 'Max Dental Studio';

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

    // 3. System Event Audit Log (Milestone Tracking)
    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'CLINICAL',
      action: 'APPOINTMENT_BOOKED',
      summary: `Appointment booked for ${data.patientName} with ${data.doctorName} (${chairLabel}) on ${apptDateFormatted} at ${apptTimeFormatted} for ${data.reasonForVisit}. Confirmation WhatsApp message dispatched.`,
      tenantId,
      req,
      details: {
        appointmentId: appointment._id,
        patientName: data.patientName,
        patientPhone: data.patientPhone,
        doctorName: data.doctorName,
        chairId: data.chairId,
        scheduledTime,
        durationMinutes,
        reasonForVisit: data.reasonForVisit,
        confirmationMessageDispatched: true
      },
      target: {
        type: 'appointment',
        id: appointment._id.toString(),
        name: data.patientName
      }
    });

    return res.status(201).json({ appointment });
  } catch (err: any) {
    systemLogService.logError(
      'CLINICAL',
      'APPOINTMENT_BOOKING_FAILED',
      `Failed to book dental appointment: ${err.message}`,
      {
        tenantId: (req as any).tenantId,
        req,
        error: err,
        target: {
          type: 'appointment',
          name: (req.body as any)?.patientName
        }
      }
    );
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

    const { status, completionAction, customMessage, followUpBooking } = req.body;
    if (!['requested', 'pending', 'confirmed', 'booked', 'checked_in', 'in_process', 'completed', 'cancelled', 'no_show'].includes(status)) {
      return res.status(400).json({ error: 'Invalid appointment status' });
    }

    const appointment = await DentalAppointment.findOne({ _id: req.params.id, tenantId });
    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    const prevStatus = appointment.status;
    appointment.status = status;
    if (status === 'confirmed' || status === 'booked') {
      appointment.slotAssigned = true;
    }

    if (status === 'checked_in' && !appointment.checkInTime) {
      appointment.checkInTime = new Date();
    } else if (status === 'in_process' && !appointment.chairStartTime) {
      appointment.chairStartTime = new Date();
    } else if (status === 'completed' && !appointment.chairEndTime) {
      appointment.chairEndTime = new Date();
    }

    await appointment.save();

    // Outbound WhatsApp booking confirmation upon booking confirmation
    if ((status === 'confirmed' || status === 'booked') && prevStatus !== 'confirmed' && prevStatus !== 'booked') {
      try {
        const apptDate = appointment.scheduledTime ? new Date(appointment.scheduledTime).toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' }) : 'today';
        const apptTime = appointment.scheduledTime ? new Date(appointment.scheduledTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '';
        await Message.create({
          tenantId: new mongoose.Types.ObjectId(tenantId),
          customerId: new mongoose.Types.ObjectId(appointment.customerId),
          senderType: 'system',
          direction: 'outbound',
          messageType: 'text',
          status: 'sent',
          content: customMessage || `Hello ${appointment.patientName}, your dental appointment with ${appointment.doctorName} on ${apptDate} at ${apptTime} is confirmed. Please arrive 10 mins prior. Reply here if you need directions.`
        });
      } catch (err) {
        console.warn('[DentalRouter] Warning sending booking confirmation:', err);
      }
    }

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

    // Trigger completion actions and adapter domain hooks if completed
    if (status === 'completed' && prevStatus !== 'completed') {
      if (completionAction === 'review_and_thank_you') {
        try {
          await Message.create({
            tenantId: new mongoose.Types.ObjectId(tenantId),
            customerId: new mongoose.Types.ObjectId(appointment.customerId),
            senderType: 'system',
            direction: 'outbound',
            messageType: 'text',
            status: 'sent',
            content: customMessage || `Dear ${appointment.patientName}, thank you for visiting our dental clinic today! Dr. ${appointment.doctorName} was pleased to care for you. If you had a comfortable visit, we would deeply appreciate your 5-star review: https://g.page/r/dental-review?tharo. Keep smiling!`
          });
        } catch (err) {
          console.warn('[DentalRouter] Warning sending review request:', err);
        }
      } else if (completionAction === 'thank_you_only') {
        try {
          await Message.create({
            tenantId: new mongoose.Types.ObjectId(tenantId),
            customerId: new mongoose.Types.ObjectId(appointment.customerId),
            senderType: 'system',
            direction: 'outbound',
            messageType: 'text',
            status: 'sent',
            content: customMessage || `Dear ${appointment.patientName}, thank you for choosing our clinic today! Please follow any post-treatment care instructions given by Dr. ${appointment.doctorName}. Feel free to message us here if you have any questions or sensitivity. Have a great day!`
          });
        } catch (err) {
          console.warn('[DentalRouter] Warning sending thank you message:', err);
        }
      } else if (completionAction === 'schedule_followup') {
        try {
          await Message.create({
            tenantId: new mongoose.Types.ObjectId(tenantId),
            customerId: new mongoose.Types.ObjectId(appointment.customerId),
            senderType: 'system',
            direction: 'outbound',
            messageType: 'text',
            status: 'sent',
            content: customMessage || `Dear ${appointment.patientName}, your dental follow-up visit has been scheduled. Keep smiling!`
          });
        } catch (err) {
          console.warn('[DentalRouter] Warning sending follow-up confirmation message:', err);
        }
      }

      // Schedule follow-up visit if requested
      if (followUpBooking && followUpBooking.date) {
        try {
          const followUpTimeStr = followUpBooking.time || '11:00';
          const scheduledDateTime = new Date(`${followUpBooking.date}T${followUpTimeStr}:00`);
          const newFollowUp = await DentalAppointment.create({
            tenantId,
            branchId: appointment.branchId || 'branch_default',
            customerId: appointment.customerId,
            patientName: appointment.patientName,
            patientPhone: appointment.patientPhone,
            patientAge: appointment.patientAge,
            patientGender: appointment.patientGender,
            doctorId: followUpBooking.doctorId || appointment.doctorId,
            doctorName: followUpBooking.doctorName || appointment.doctorName,
            chairId: followUpBooking.chairId || appointment.chairId || 'chair_1',
            scheduledTime: scheduledDateTime,
            durationMinutes: 30,
            reasonForVisit: followUpBooking.reason || `Follow-up: ${appointment.reasonForVisit || 'Routine Checkup'}`,
            status: 'confirmed',
            slotAssigned: true,
            source: 'followup'
          });

          broadcastRealtimeEvent(`tenant-${tenantId}`, 'appointment:created', {
            appointment: newFollowUp
          });
        } catch (fErr) {
          console.warn('[DentalRouter] Warning creating follow-up appointment:', fErr);
        }
      }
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

    systemLogService.logMajorEvent({
      level: status === 'cancelled' ? 'WARN' : 'INFO',
      category: 'CLINICAL',
      action: 'APPOINTMENT_STATUS_UPDATED',
      summary: `Appointment status for ${appointment.patientName} updated from ${prevStatus} to ${status}.`,
      tenantId,
      req,
      details: {
        appointmentId: appointment._id,
        patientName: appointment.patientName,
        doctorName: appointment.doctorName,
        chairId: appointment.chairId,
        previousStatus: prevStatus,
        newStatus: status
      },
      target: {
        type: 'appointment',
        id: appointment._id.toString(),
        name: appointment.patientName
      }
    });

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
  status: z.enum(['requested', 'pending', 'confirmed', 'booked', 'checked_in', 'in_process', 'completed', 'cancelled', 'no_show']).optional(),
  preferredSlot: z.enum(['morning', 'afternoon', 'evening']).optional(),
  slotAssigned: z.boolean().optional(),
  source: z.enum(['whatsapp', 'external', 'website', 'phone', 'walkin']).optional(),
  sendWhatsAppConfirmation: z.boolean().optional()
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
    if (data.preferredSlot) appointment.preferredSlot = data.preferredSlot;
    if (data.slotAssigned !== undefined) appointment.slotAssigned = data.slotAssigned;
    if (data.source) appointment.source = data.source;

    const prevStatus = appointment.status;
    const wasSlotAssigned = appointment.slotAssigned;
    if (data.status) appointment.status = data.status;
    if (data.slotAssigned === true && appointment.status === 'requested') {
      appointment.status = 'confirmed';
    }

    await appointment.save();

    // Auto-dispatch WhatsApp confirmation if slot was assigned or confirmed and sendWhatsAppConfirmation is not false
    if ((data.slotAssigned && !wasSlotAssigned) || (data.status === 'confirmed' && prevStatus !== 'confirmed')) {
      if (data.sendWhatsAppConfirmation !== false) {
        try {
          const apptDate = targetScheduledTime ? new Date(targetScheduledTime).toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' }) : 'today';
          const apptTime = targetScheduledTime ? new Date(targetScheduledTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '';
          const doc = data.doctorName || appointment.doctorName;
          const chair = (data.chairId || appointment.chairId || 'chair_1').replace('_', ' ').replace('chair', 'Operatory');
          await Message.create({
            tenantId: new mongoose.Types.ObjectId(tenantId),
            customerId: appointment.customerId ? new mongoose.Types.ObjectId(appointment.customerId) : undefined,
            senderType: 'system',
            direction: 'outbound',
            messageType: 'text',
            status: 'sent',
            content: `Hello ${appointment.patientName}, your dental appointment with ${doc} (${chair}) on ${apptDate} at ${apptTime} is confirmed. Please arrive 10 mins prior. Reply here if you need directions.`
          });
        } catch (msgErr) {
          console.warn('[DentalRouter] Warning sending slot allotment confirmation message:', msgErr);
        }
      }
    }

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

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'CLINICAL',
      action: 'APPOINTMENT_RESCHEDULED',
      summary: `Appointment for ${appointment.patientName} updated with ${appointment.doctorName}.`,
      tenantId,
      req,
      details: {
        appointmentId: appointment._id,
        patientName: appointment.patientName,
        doctorName: appointment.doctorName,
        chairId: appointment.chairId,
        scheduledTime: appointment.scheduledTime,
        durationMinutes: appointment.durationMinutes,
        reasonForVisit: appointment.reasonForVisit,
        status: appointment.status
      },
      target: {
        type: 'appointment',
        id: appointment._id.toString(),
        name: appointment.patientName
      }
    });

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

    systemLogService.logMajorEvent({
      level: 'WARN',
      category: 'CLINICAL',
      action: 'APPOINTMENT_DELETED',
      summary: `Appointment for ${appointment.patientName} was permanently removed.`,
      tenantId,
      req,
      details: {
        appointmentId: appointment._id,
        patientName: appointment.patientName,
        doctorName: appointment.doctorName
      },
      target: {
        type: 'appointment',
        id: appointment._id.toString(),
        name: appointment.patientName
      }
    });

    return res.status(200).json({ success: true, message: 'Appointment deleted successfully' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 4d. POST /api/dental/appointments/batch-delete
// Batch delete multiple appointments and cancel associated pending reminders
// ─────────────────────────────────────────────────────────────────────────────
router.post('/appointments/batch-delete', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids array is required and must not be empty' });
    }

    const objectIds = ids
      .filter((id: any) => typeof id === 'string' && mongoose.Types.ObjectId.isValid(id))
      .map((id: string) => new mongoose.Types.ObjectId(id));

    if (objectIds.length === 0) {
      return res.status(400).json({ error: 'No valid appointment IDs provided' });
    }

    const appointments = await DentalAppointment.find({ _id: { $in: objectIds }, tenantId });
    const customerIds = appointments.map(a => a.customerId).filter(Boolean);

    // Cancel pending reminders
    try {
      if (customerIds.length > 0) {
        await ScheduledMessage.updateMany(
          { customerId: { $in: customerIds }, jobType: 'appointment_reminder', status: 'pending' },
          { $set: { status: 'cancelled' } }
        );
      }
    } catch (schedErr) {
      console.warn('[DentalRouter] Warning cancelling reminders on batch delete:', schedErr);
    }

    const result = await DentalAppointment.deleteMany({ _id: { $in: objectIds }, tenantId });

    systemLogService.logMajorEvent({
      level: 'WARN',
      category: 'CLINICAL',
      vertical: 'dental',
      action: 'APPOINTMENTS_BATCH_DELETED',
      summary: `Batch permanently deleted ${result.deletedCount} appointments.`,
      tenantId,
      req,
      details: {
        count: result.deletedCount,
        ids
      }
    });

    return res.status(200).json({
      success: true,
      deletedCount: result.deletedCount,
      message: `Successfully deleted ${result.deletedCount} appointments`
    });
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

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'BILLING',
      action: 'INVOICE_GENERATED',
      summary: `Invoice ${invoiceNumber} created for ${patientName} (${doctorName || 'Dr. Manoj'}). Grand Total: ₹${grandTotal.toLocaleString('en-IN')}, Status: ${status}.`,
      tenantId,
      req,
      details: {
        invoiceId: invoice._id,
        invoiceNumber,
        patientName,
        grandTotal,
        paidAmount,
        pendingDue,
        status
      },
      target: {
        type: 'invoice',
        id: invoice._id.toString(),
        name: invoiceNumber
      }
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

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'BILLING',
      action: 'PAYMENT_RECORDED',
      summary: `Payment of ₹${Number(amount).toLocaleString('en-IN')} (${String(mode).toUpperCase()}) recorded for invoice ${invoice.invoiceNumber} (${invoice.patientName}).`,
      tenantId,
      req,
      details: {
        invoiceId: invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        amount: Number(amount),
        mode,
        transactionRef,
        newStatus: invoice.status
      },
      target: {
        type: 'invoice',
        id: invoice._id.toString(),
        name: invoice.invoiceNumber
      }
    });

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

    systemLogService.logMajorEvent({
      level: 'INFO',
      category: 'CLINICAL',
      action: 'INVOICE_DISPATCHED_WHATSAPP',
      summary: `Official invoice ${invoice.invoiceNumber} dispatched via WhatsApp to ${invoice.patientName} (${invoice.patientPhone}).`,
      tenantId,
      req,
      details: {
        invoiceId: invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        patientName: invoice.patientName,
        patientPhone: invoice.patientPhone,
        grandTotal: invoice.grandTotal
      },
      target: {
        type: 'invoice',
        id: invoice._id.toString(),
        name: invoice.invoiceNumber
      }
    });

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
// 9c. DELETE /api/dental/invoices/:id
// Hard delete dental invoice
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/invoices/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const invoice = await DentalInvoice.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    return res.status(200).json({ success: true, message: 'Invoice deleted successfully' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 9d. POST /api/dental/invoices/batch-delete
// Batch delete dental invoices
// ─────────────────────────────────────────────────────────────────────────────
router.post('/invoices/batch-delete', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids array is required and must not be empty' });
    }

    const objectIds = ids
      .filter((id: any) => typeof id === 'string' && mongoose.Types.ObjectId.isValid(id))
      .map((id: string) => new mongoose.Types.ObjectId(id));

    const result = await DentalInvoice.deleteMany({ _id: { $in: objectIds }, tenantId });
    return res.status(200).json({ success: true, count: result.deletedCount, message: `Successfully deleted ${result.deletedCount} invoices` });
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
// Remove patient from dental directory with selectable related data cleanup
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/patients/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const patientId = req.params.id;
    if (!mongoose.Types.ObjectId.isValid(patientId)) {
      return res.status(400).json({ error: 'Invalid patient ID format' });
    }

    const objectId = new mongoose.Types.ObjectId(patientId);
    const deleteBilling = req.body?.deleteBilling === true || req.query?.deleteBilling === 'true';
    const deleteConditions = req.body?.deleteConditions === true || req.query?.deleteConditions === 'true';
    const deleteAppointments = req.body?.deleteAppointments === true || req.query?.deleteAppointments === 'true';
    const deletePrescriptions = req.body?.deletePrescriptions === true || req.query?.deletePrescriptions === 'true';
    const deleteLabOrders = req.body?.deleteLabOrders === true || req.query?.deleteLabOrders === 'true';

    const customer = await Customer.findOne({ _id: objectId, tenantId });
    if (!customer) {
      return res.status(404).json({ error: 'Patient record not found' });
    }

    const customerIdStr = customer._id.toString();
    const customerPhone = customer.phone;

    customer.isDeleted = true;
    customer.tags = (customer.tags || []).filter(
      t => !['dental_patient', 'penicillin_allergy', 'diabetic', 'hypertension', 'latex_allergy'].includes(t)
    );
    await customer.save();

    const counts: Record<string, number> = { patients: 1 };

    if (deleteConditions) {
      const resCond = await DentalToothRecord.deleteMany({ tenantId, customerId: customerIdStr });
      counts.conditions = resCond.deletedCount || 0;
    }

    if (deleteBilling) {
      const orFilters: any[] = [{ customerId: customerIdStr }];
      if (customerPhone) orFilters.push({ patientPhone: customerPhone });
      const resInv = await DentalInvoice.deleteMany({ tenantId, $or: orFilters });
      counts.invoices = resInv.deletedCount || 0;
    }

    if (deleteAppointments) {
      const orFilters: any[] = [{ customerId: customerIdStr }];
      if (customerPhone) orFilters.push({ patientPhone: customerPhone });
      const resAppt = await DentalAppointment.deleteMany({ tenantId, $or: orFilters });
      counts.appointments = resAppt.deletedCount || 0;
    }

    if (deletePrescriptions) {
      const orFilters: any[] = [{ customerId: customerIdStr }];
      if (customerPhone) orFilters.push({ patientPhone: customerPhone });
      const resRx = await DentalPrescription.deleteMany({ tenantId, $or: orFilters });
      counts.prescriptions = resRx.deletedCount || 0;
    }

    if (deleteLabOrders) {
      const orFilters: any[] = [{ customerId: customerIdStr }];
      if (customerPhone) orFilters.push({ patientPhone: customerPhone });
      const resLab = await DentalLabOrder.deleteMany({ tenantId, $or: orFilters });
      counts.labOrders = resLab.deletedCount || 0;
    }

    systemLogService.logMajorEvent({
      level: 'WARN',
      category: 'CLINICAL',
      vertical: 'dental',
      action: 'PATIENT_DELETED_WITH_OPTIONS',
      summary: `Removed patient ${customer.name || customerIdStr} from directory.`,
      tenantId,
      req,
      details: { patientId: customerIdStr, counts, options: { deleteBilling, deleteConditions, deleteAppointments, deletePrescriptions, deleteLabOrders } }
    });

    return res.status(200).json({ success: true, message: 'Patient removed from directory', counts });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 12E. POST /api/dental/patients/batch-delete
// Remove multiple patients from dental directory with selectable related data cleanup
// ─────────────────────────────────────────────────────────────────────────────
router.post('/patients/batch-delete', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { ids, deleteBilling, deleteConditions, deleteAppointments, deletePrescriptions, deleteLabOrders } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids array is required and must not be empty' });
    }

    const objectIds = ids
      .filter((id: any) => typeof id === 'string' && mongoose.Types.ObjectId.isValid(id))
      .map((id: string) => new mongoose.Types.ObjectId(id));

    if (objectIds.length === 0) {
      return res.status(400).json({ error: 'No valid patient IDs provided' });
    }

    const customers = await Customer.find({ _id: { $in: objectIds }, tenantId });
    const idStrings = customers.map(c => c._id.toString());
    const phoneStrings = customers.map(c => c.phone).filter(Boolean);

    await Customer.updateMany(
      { _id: { $in: objectIds }, tenantId },
      {
        $set: { isDeleted: true },
        $pull: { tags: { $in: ['dental_patient', 'penicillin_allergy', 'diabetic', 'hypertension', 'latex_allergy'] } }
      }
    );

    const counts: Record<string, number> = { patients: objectIds.length };

    if (deleteConditions && idStrings.length > 0) {
      const resCond = await DentalToothRecord.deleteMany({ tenantId, customerId: { $in: idStrings } });
      counts.conditions = resCond.deletedCount || 0;
    }

    if (deleteBilling) {
      const orFilters: any[] = [];
      if (idStrings.length > 0) orFilters.push({ customerId: { $in: idStrings } });
      if (phoneStrings.length > 0) orFilters.push({ patientPhone: { $in: phoneStrings } });
      if (orFilters.length > 0) {
        const resInv = await DentalInvoice.deleteMany({ tenantId, $or: orFilters });
        counts.invoices = resInv.deletedCount || 0;
      }
    }

    if (deleteAppointments) {
      const orFilters: any[] = [];
      if (idStrings.length > 0) orFilters.push({ customerId: { $in: idStrings } });
      if (phoneStrings.length > 0) orFilters.push({ patientPhone: { $in: phoneStrings } });
      if (orFilters.length > 0) {
        const resAppt = await DentalAppointment.deleteMany({ tenantId, $or: orFilters });
        counts.appointments = resAppt.deletedCount || 0;
      }
    }

    if (deletePrescriptions) {
      const orFilters: any[] = [];
      if (idStrings.length > 0) orFilters.push({ customerId: { $in: idStrings } });
      if (phoneStrings.length > 0) orFilters.push({ patientPhone: { $in: phoneStrings } });
      if (orFilters.length > 0) {
        const resRx = await DentalPrescription.deleteMany({ tenantId, $or: orFilters });
        counts.prescriptions = resRx.deletedCount || 0;
      }
    }

    if (deleteLabOrders) {
      const orFilters: any[] = [];
      if (idStrings.length > 0) orFilters.push({ customerId: { $in: idStrings } });
      if (phoneStrings.length > 0) orFilters.push({ patientPhone: { $in: phoneStrings } });
      if (orFilters.length > 0) {
        const resLab = await DentalLabOrder.deleteMany({ tenantId, $or: orFilters });
        counts.labOrders = resLab.deletedCount || 0;
      }
    }

    systemLogService.logMajorEvent({
      level: 'WARN',
      category: 'CLINICAL',
      vertical: 'dental',
      action: 'PATIENTS_BATCH_DELETED',
      summary: `Batch removed ${objectIds.length} patients from directory with options.`,
      tenantId,
      req,
      details: { count: objectIds.length, ids, counts, options: { deleteBilling, deleteConditions, deleteAppointments, deletePrescriptions, deleteLabOrders } }
    });

    return res.status(200).json({ success: true, count: objectIds.length, counts, message: `Successfully removed ${objectIds.length} patients` });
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
// 13b. DELETE /api/dental/prescriptions/:id
// Hard delete dental prescription
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/prescriptions/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const prescription = await DentalPrescription.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!prescription) {
      return res.status(404).json({ error: 'Prescription not found' });
    }

    return res.status(200).json({ success: true, message: 'Prescription deleted successfully' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 13c. POST /api/dental/prescriptions/batch-delete
// Batch delete dental prescriptions
// ─────────────────────────────────────────────────────────────────────────────
router.post('/prescriptions/batch-delete', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids array is required and must not be empty' });
    }

    const objectIds = ids
      .filter((id: any) => typeof id === 'string' && mongoose.Types.ObjectId.isValid(id))
      .map((id: string) => new mongoose.Types.ObjectId(id));

    const result = await DentalPrescription.deleteMany({ _id: { $in: objectIds }, tenantId });
    return res.status(200).json({
      success: true,
      count: result.deletedCount,
      message: `Successfully deleted ${result.deletedCount} prescriptions`
    });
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
// 14b. DELETE /api/dental/lab-orders/:id
// Hard delete dental lab order
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/lab-orders/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const order = await DentalLabOrder.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!order) {
      return res.status(404).json({ error: 'Lab order not found' });
    }

    return res.status(200).json({ success: true, message: 'Lab order deleted successfully' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 14c. POST /api/dental/lab-orders/batch-delete
// Batch delete dental lab orders
// ─────────────────────────────────────────────────────────────────────────────
router.post('/lab-orders/batch-delete', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids array is required and must not be empty' });
    }

    const objectIds = ids
      .filter((id: any) => typeof id === 'string' && mongoose.Types.ObjectId.isValid(id))
      .map((id: string) => new mongoose.Types.ObjectId(id));

    const result = await DentalLabOrder.deleteMany({ _id: { $in: objectIds }, tenantId });
    return res.status(200).json({
      success: true,
      count: result.deletedCount,
      message: `Successfully deleted ${result.deletedCount} lab orders`
    });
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
// Returns multi-branch topology, subscription limits & active clinic branches
// ─────────────────────────────────────────────────────────────────────────────
router.get('/branches', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const tenant = await Tenant.findById(tenantId);
    const planTier = tenant?.planTier || 'standard_pro';
    const isEnterprise = planTier === 'enterprise';
    const isPro = Boolean(tenant?.entitlements?.hasMultiBranchRouting || isEnterprise);
    const isMultiBranch = isPro || isEnterprise;
    const branchLimit = isEnterprise ? 15 : isPro ? 3 : 1;

    // Check existing branches in database
    let dbBranches = await DentalBranch.find({ tenantId, isActive: true }).sort({ isPrimary: -1, createdAt: 1 }).lean();

    // Auto-seed default branches if none exist
    if (!dbBranches || dbBranches.length === 0) {
      const defaultSeeds = [
        {
          tenantId,
          branchId: 'branch_calicut',
          name: 'ABC Clinic Calicut',
          code: 'CAL-01',
          type: 'Flagship',
          address: 'Mavoor Road, Calicut, Kerala',
          city: 'Calicut',
          state: 'Kerala',
          phone: '+91 98765 43210',
          branchManager: 'Dr. Aryan Mehta',
          chairsCount: 3,
          isPrimary: true,
          isActive: true
        },
        {
          tenantId,
          branchId: 'branch_kochi',
          name: 'ABC Clinic Kochi',
          code: 'KOC-02',
          type: 'Satellite',
          address: 'Panampilly Nagar, Kochi, Kerala',
          city: 'Kochi',
          state: 'Kerala',
          phone: '+91 98765 43211',
          branchManager: 'Dr. Priya Sharma',
          chairsCount: 4,
          isPrimary: false,
          isActive: true
        },
        {
          tenantId,
          branchId: 'branch_bangalore',
          name: 'ABC Clinic Bangalore',
          code: 'BLR-03',
          type: 'Specialist',
          address: 'Indiranagar 100ft Rd, Bangalore, Karnataka',
          city: 'Bangalore',
          state: 'Karnataka',
          phone: '+91 98765 43212',
          branchManager: 'Dr. Anil Verma',
          chairsCount: 3,
          isPrimary: false,
          isActive: true
        }
      ];

      await DentalBranch.insertMany(defaultSeeds);
      dbBranches = await DentalBranch.find({ tenantId, isActive: true }).sort({ isPrimary: -1, createdAt: 1 }).lean();
    }

    // Format for frontend
    const formatted = dbBranches.map((b: any) => ({
      id: b.branchId,
      branchId: b.branchId,
      name: b.name,
      code: b.code || '',
      type: b.type || 'Satellite',
      address: b.address,
      city: b.city || '',
      state: b.state || '',
      phone: b.phone || '',
      branchManager: b.branchManager || '',
      chairsCount: b.chairsCount || 3,
      workingHours: b.workingHours || 'Mon-Sat: 09:00 AM - 08:00 PM',
      isPrimary: Boolean(b.isPrimary),
      isActive: Boolean(b.isActive)
    }));

    const visibleBranches = isMultiBranch ? formatted : [formatted[0]];
    const canAddBranch = isMultiBranch && formatted.length < branchLimit;

    return res.status(200).json({
      isMultiBranch,
      planTier: isEnterprise ? 'ENTERPRISE' : isPro ? 'PRO' : 'STARTER',
      branchLimit,
      canAddBranch,
      branchesCount: formatted.length,
      currentBranch: formatted.find((b: any) => b.isPrimary) || formatted[0],
      branches: visibleBranches
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 16B. POST /api/dental/branches
// Creates a new clinic branch subject to subscription entitlements
// ─────────────────────────────────────────────────────────────────────────────
const BranchCreateSchema = z.object({
  name: z.string().min(2, 'Branch name must be at least 2 characters'),
  code: z.string().optional(),
  type: z.enum(['Flagship', 'Satellite', 'Specialist', 'Express']).default('Satellite'),
  address: z.string().min(5, 'Address must be at least 5 characters'),
  city: z.string().optional(),
  state: z.string().optional(),
  pincode: z.string().optional(),
  country: z.string().default('India'),
  phone: z.string().optional(),
  alternatePhone: z.string().optional(),
  email: z.string().email().optional().or(z.literal('')),
  branchManager: z.string().optional(),
  chairsCount: z.number().min(1).default(3),
  workingHours: z.string().default('Mon-Sat: 09:00 AM - 08:00 PM'),
  weeklyHolidays: z.string().default('Sunday'),
  emergencyContact: z.string().optional(),
  legalEntityName: z.string().optional(),
  gstin: z.string().optional(),
  pan: z.string().optional(),
  clinicRegNumber: z.string().optional(),
  stateLicenceNumber: z.string().optional(),
  taxState: z.string().optional(),
  documents: z.array(z.object({
    name: z.string(),
    url: z.string(),
    type: z.string(),
    uploadedAt: z.string().optional().or(z.date().optional())
  })).optional(),
  isPrimary: z.boolean().default(false)
});

router.post('/branches', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const tenant = await Tenant.findById(tenantId);
    const planTier = tenant?.planTier || 'standard_pro';
    const isEnterprise = planTier === 'enterprise';
    const isPro = Boolean(tenant?.entitlements?.hasMultiBranchRouting || isEnterprise);
    const isMultiBranch = isPro || isEnterprise;
    const branchLimit = isEnterprise ? 15 : isPro ? 3 : 1;

    // 1. Subscription check: Basic cannot create additional branches
    if (!isMultiBranch) {
      return res.status(403).json({
        error: 'Multi-branch management requires an eligible subscription (Pro or Enterprise).',
        code: 'PLAN_UPGRADE_REQUIRED',
        currentPlan: 'STARTER',
        requiredPlan: 'PRO',
        branchLimit: 1,
        upgradeRequired: true
      });
    }

    // 2. Limit check: verify count doesn't exceed plan limit
    const existingCount = await DentalBranch.countDocuments({ tenantId, isActive: true });
    if (existingCount >= branchLimit) {
      return res.status(403).json({
        error: `Your subscription allows up to ${branchLimit} branches. You are currently using ${existingCount}/${branchLimit}. Please upgrade to Enterprise for additional branches.`,
        code: 'BRANCH_LIMIT_REACHED',
        currentPlan: isEnterprise ? 'ENTERPRISE' : 'PRO',
        branchLimit,
        existingCount,
        upgradeRequired: true
      });
    }

    const parse = BranchCreateSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const data = parse.data;

    // Generate unique branchId
    const slugName = data.name.toLowerCase().replace(/[^a-z0-9]/g, '_').substring(0, 20);
    const branchId = `branch_${slugName}_${Date.now().toString(36)}`;

    // Check duplicate name
    const existing = await DentalBranch.findOne({ tenantId, name: { $regex: new RegExp(`^${data.name}$`, 'i') }, isActive: true });
    if (existing) {
      return res.status(409).json({ error: 'A branch with this name already exists in your organisation.' });
    }

    // If marked primary, unset other primaries
    if (data.isPrimary) {
      await DentalBranch.updateMany({ tenantId }, { isPrimary: false });
    }

    const newBranch = await DentalBranch.create({
      tenantId,
      branchId,
      ...data
    });

    return res.status(201).json({
      message: 'Branch created successfully.',
      branch: {
        id: newBranch.branchId,
        branchId: newBranch.branchId,
        name: newBranch.name,
        code: newBranch.code || '',
        type: newBranch.type,
        address: newBranch.address,
        city: newBranch.city || '',
        state: newBranch.state || '',
        phone: newBranch.phone || '',
        branchManager: newBranch.branchManager || '',
        chairsCount: newBranch.chairsCount,
        isPrimary: newBranch.isPrimary,
        isActive: newBranch.isActive
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 16C. PUT /api/dental/branches/:id
// Updates an existing clinic branch
// ─────────────────────────────────────────────────────────────────────────────
router.put('/branches/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const branch = await DentalBranch.findOne({ tenantId, branchId: req.params.id, isActive: true });
    if (!branch) {
      return res.status(404).json({ error: 'Branch not found.' });
    }

    const parse = BranchCreateSchema.partial().safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    if (parse.data.isPrimary) {
      await DentalBranch.updateMany({ tenantId }, { isPrimary: false });
    }

    Object.assign(branch, parse.data);
    await branch.save();

    return res.status(200).json({
      message: 'Branch updated successfully.',
      branch: {
        id: branch.branchId,
        branchId: branch.branchId,
        name: branch.name,
        code: branch.code || '',
        type: branch.type,
        address: branch.address,
        city: branch.city || '',
        state: branch.state || '',
        phone: branch.phone || '',
        branchManager: branch.branchManager || '',
        chairsCount: branch.chairsCount,
        isPrimary: branch.isPrimary,
        isActive: branch.isActive
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 16D. DELETE /api/dental/branches/:id
// Archives/deactivates a branch (retaining historical data integrity)
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/branches/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const branch = await DentalBranch.findOne({ tenantId, branchId: req.params.id, isActive: true });
    if (!branch) {
      return res.status(404).json({ error: 'Branch not found.' });
    }

    if (branch.isPrimary) {
      return res.status(400).json({ error: 'Cannot deactivate the primary flagship branch. Please assign another branch as primary first.' });
    }

    branch.isActive = false;
    await branch.save();

    return res.status(200).json({ message: 'Branch deactivated successfully.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 17A. GET /api/dental/staff : Complete Staff Directory
// ─────────────────────────────────────────────────────────────────────────────
router.get('/staff', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    let staffMembers = await DentalStaff.find({ tenantId }).sort({ createdAt: 1 }).lean();

    // Auto-seed standard clinic staff if none exist
    if (!staffMembers || staffMembers.length === 0) {
      const defaultStaff = [
        {
          tenantId,
          staffId: 'STF-001',
          name: 'Dr. Aryan Mehta',
          email: 'aryan@tharo.tech',
          mobile: '+91 98765 43210',
          employeeId: 'EMP-ADM-01',
          roleId: 'role_super_admin',
          roleName: 'Super Admin',
          branchId: 'all',
          branchName: 'All Branches',
          designation: 'Chief Medical & Operations Lead',
          accountStatus: 'Active',
          invitationStatus: 'Accepted',
          accountAccess: true,
          additionalPrivileges: ['View All Branches', 'Create Branches', 'Invite Administrators']
        },
        {
          tenantId,
          staffId: 'STF-002',
          name: 'Dr. Priya Sharma',
          email: 'priya.sharma@dentobees.com',
          mobile: '+91 98765 43211',
          employeeId: 'EMP-DOC-02',
          roleId: 'role_clinic_admin',
          roleName: 'Clinic Admin',
          branchId: 'branch_calicut',
          branchName: 'ABC Clinic Calicut',
          designation: 'Senior Orthodontist & Branch Lead',
          accountStatus: 'Active',
          invitationStatus: 'Accepted',
          accountAccess: true,
          additionalPrivileges: ['Manage Branch Access', 'Delegate Permissions']
        },
        {
          tenantId,
          staffId: 'STF-003',
          name: 'Riya Mehta',
          email: 'riya.reception@dentobees.com',
          mobile: '+91 98765 43214',
          employeeId: 'EMP-REC-03',
          roleId: 'role_receptionist',
          roleName: 'Receptionist',
          branchId: 'branch_calicut',
          branchName: 'ABC Clinic Calicut',
          designation: 'Head Front-Desk Executive',
          accountStatus: 'Active',
          invitationStatus: 'Accepted',
          accountAccess: true
        },
        {
          tenantId,
          staffId: 'STF-004',
          name: 'Karan Patel',
          email: 'karan.patel@dentobees.com',
          mobile: '+91 98765 43215',
          employeeId: 'EMP-ACC-04',
          roleId: 'role_accountant',
          roleName: 'Accountant',
          branchId: 'all',
          branchName: 'All Branches',
          designation: 'Finance & Ledger Controller',
          accountStatus: 'Active',
          invitationStatus: 'Accepted',
          accountAccess: true,
          additionalPrivileges: ['Approve Refunds', 'Access Financial Reports']
        },
        {
          tenantId,
          staffId: 'STF-005',
          name: 'Dr. Anil Verma',
          email: 'anil.verma@dentobees.com',
          mobile: '+91 98765 43212',
          employeeId: 'EMP-DOC-05',
          roleId: 'role_branch_admin',
          roleName: 'Branch Admin',
          branchId: 'branch_bangalore',
          branchName: 'ABC Clinic Bangalore',
          designation: 'Prosthodontist & Clinic Manager',
          accountStatus: 'Active',
          invitationStatus: 'Accepted',
          accountAccess: true,
          additionalPrivileges: ['Manage Branch Access']
        }
      ];

      await DentalStaff.insertMany(defaultStaff);
      staffMembers = await DentalStaff.find({ tenantId }).sort({ createdAt: 1 }).lean();
    }

    return res.status(200).json({ staff: staffMembers });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 17B. POST /api/dental/staff : Create Staff Member
// ─────────────────────────────────────────────────────────────────────────────
const StaffCreateSchema = z.object({
  name: z.string().min(2, 'Name is required'),
  email: z.string().email('Valid email is required'),
  mobile: z.string().optional(),
  employeeId: z.string().optional(),
  roleId: z.string().default('role_custom'),
  roleName: z.string().default('Staff'),
  branchId: z.string().default('all'),
  branchName: z.string().default('All Branches'),
  designation: z.string().optional(),
  accountStatus: z.enum(['Active', 'Pending Invitation', 'Suspended', 'Deactivated']).default('Active'),
  accountAccess: z.boolean().default(true),
  permissions: z.record(z.record(z.boolean())).optional(),
  additionalPrivileges: z.array(z.string()).optional()
});

router.post('/staff', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = StaffCreateSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const data = parse.data;
    const existing = await DentalStaff.findOne({ tenantId, email: data.email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ error: 'A staff member with this email already exists in your organisation.' });
    }

    const staffCount = await DentalStaff.countDocuments({ tenantId });
    const staffId = `STF-${String(staffCount + 1).padStart(3, '0')}`;

    const newStaff = await DentalStaff.create({
      tenantId,
      staffId,
      ...data
    });

    return res.status(201).json({ message: 'Staff member added successfully.', staff: newStaff });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 17C. PUT /api/dental/staff/:id : Update Staff Member
// ─────────────────────────────────────────────────────────────────────────────
router.put('/staff/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const staff = await DentalStaff.findOne({
      tenantId,
      $or: [{ staffId: req.params.id }, { _id: mongoose.isValidObjectId(req.params.id) ? req.params.id : undefined }]
    });

    if (!staff) {
      return res.status(404).json({ error: 'Staff member not found.' });
    }

    const parse = StaffCreateSchema.partial().safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    Object.assign(staff, parse.data);
    await staff.save();

    return res.status(200).json({ message: 'Staff member updated successfully.', staff });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 17D. DELETE /api/dental/staff/:id : Remove / Deactivate Staff
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/staff/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const staff = await DentalStaff.findOne({
      tenantId,
      $or: [{ staffId: req.params.id }, { _id: mongoose.isValidObjectId(req.params.id) ? req.params.id : undefined }]
    });

    if (!staff) {
      return res.status(404).json({ error: 'Staff member not found.' });
    }

    staff.accountStatus = 'Deactivated';
    staff.accountAccess = false;
    await staff.save();

    return res.status(200).json({ message: 'Staff access removed successfully.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 17E. POST /api/dental/staff/invite : Invite Administrator / Staff Member
// ─────────────────────────────────────────────────────────────────────────────
router.post('/staff/invite', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { name, email, mobile, roleName, roleId, branchId, branchName, additionalPrivileges } = req.body;
    if (!name || !email) {
      return res.status(400).json({ error: 'Name and email are required for sending an invitation.' });
    }

    const inviteToken = `inv_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 9)}`;
    const staffCount = await DentalStaff.countDocuments({ tenantId });
    const staffId = `STF-${String(staffCount + 1).padStart(3, '0')}`;

    const newStaff = await DentalStaff.create({
      tenantId,
      staffId,
      name,
      email: email.toLowerCase(),
      mobile: mobile || '',
      roleId: roleId || 'role_super_admin',
      roleName: roleName || 'Super Admin',
      branchId: branchId || 'all',
      branchName: branchName || 'All Branches',
      accountStatus: 'Pending Invitation',
      invitationStatus: 'Pending',
      inviteToken,
      accountAccess: true,
      additionalPrivileges: additionalPrivileges || []
    });

    return res.status(201).json({
      message: `Invitation generated successfully for ${name}. Verification link generated.`,
      inviteToken,
      inviteUrl: `https://tharo.tech/auth/invite?token=${inviteToken}`,
      staff: newStaff
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 18A. GET /api/dental/roles : Custom & System Roles
// ─────────────────────────────────────────────────────────────────────────────
router.get('/roles', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    let roles = await DentalRole.find({ tenantId, isActive: true }).sort({ createdAt: 1 }).lean();

    // Auto-seed default clinical roles if none exist
    if (!roles || roles.length === 0) {
      const defaultRoles = [
        {
          tenantId,
          roleId: 'role_super_admin',
          name: 'Super Admin',
          description: 'Unrestricted clinic-wide authority across all 16 modules, financials, and multi-branch infrastructure.',
          roleScope: 'Organisation',
          branchScope: 'All Branches',
          assignedCount: 1,
          isSystemDefault: true,
          additionalPrivileges: [
            'View All Branches', 'Create Branches', 'Edit Branches', 'Manage Branch Access',
            'Invite Administrators', 'Invite Staff', 'Assign Roles', 'Delegate Permissions',
            'Approve Refunds', 'Approve Discounts', 'Export Patient Data', 'Access Financial Reports', 'Manage Clinic Settings'
          ]
        },
        {
          tenantId,
          roleId: 'role_clinic_admin',
          name: 'Clinic Admin',
          description: 'Day-to-day operations lead managing appointments, staff schedules, billing, and front-desk workflows.',
          roleScope: 'Branch',
          branchScope: 'All Branches',
          assignedCount: 1,
          isSystemDefault: true,
          additionalPrivileges: ['Manage Branch Access', 'Delegate Permissions', 'Approve Discounts']
        },
        {
          tenantId,
          roleId: 'role_dentist',
          name: 'Dentist / Doctor',
          description: 'Clinical EMR charts, odontograms, prescription generation, diagnosis, and patient care management.',
          roleScope: 'Branch',
          branchScope: 'All Branches',
          assignedCount: 1,
          isSystemDefault: true,
          additionalPrivileges: ['Export Patient Data']
        },
        {
          tenantId,
          roleId: 'role_receptionist',
          name: 'Receptionist',
          description: 'Front-desk operations, patient check-in, queue status, WhatsApp appointment booking, and customer triage.',
          roleScope: 'Branch',
          branchScope: 'Assigned Branch',
          assignedCount: 1,
          isSystemDefault: true
        },
        {
          tenantId,
          roleId: 'role_accountant',
          name: 'Accountant',
          description: 'Financial ledgers, GST invoices, payment reconciliation, doctor payouts, and expense management.',
          roleScope: 'Organisation',
          branchScope: 'All Branches',
          assignedCount: 1,
          isSystemDefault: true,
          additionalPrivileges: ['Approve Refunds', 'Access Financial Reports']
        }
      ];

      await DentalRole.insertMany(defaultRoles);
      roles = await DentalRole.find({ tenantId, isActive: true }).sort({ createdAt: 1 }).lean();
    }

    return res.status(200).json({ roles });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 18B. POST /api/dental/roles : Create Custom Role
// ─────────────────────────────────────────────────────────────────────────────
const RoleCreateSchema = z.object({
  name: z.string().min(2, 'Role name must be at least 2 characters'),
  description: z.string().optional(),
  roleScope: z.enum(['Organisation', 'Branch', 'Custom']).default('Organisation'),
  branchScope: z.string().default('All Branches'),
  permissions: z.record(z.record(z.boolean())).optional(),
  additionalPrivileges: z.array(z.string()).optional()
});

router.post('/roles', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const parse = RoleCreateSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    const data = parse.data;
    const roleId = `role_${data.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now().toString(36)}`;

    const newRole = await DentalRole.create({
      tenantId,
      roleId,
      ...data,
      isSystemDefault: false,
      isActive: true
    });

    return res.status(201).json({ message: 'Role created successfully.', role: newRole });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 18C. PUT /api/dental/roles/:id : Update Role
// ─────────────────────────────────────────────────────────────────────────────
router.put('/roles/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const role = await DentalRole.findOne({
      tenantId,
      $or: [{ roleId: req.params.id }, { _id: mongoose.isValidObjectId(req.params.id) ? req.params.id : undefined }]
    });

    if (!role) {
      return res.status(404).json({ error: 'Role not found.' });
    }

    const parse = RoleCreateSchema.partial().safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: parse.error.flatten().fieldErrors });
    }

    Object.assign(role, parse.data);
    await role.save();

    return res.status(200).json({ message: 'Role updated successfully.', role });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 18D. DELETE /api/dental/roles/:id : Delete Role Safely
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/roles/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const role = await DentalRole.findOne({
      tenantId,
      $or: [{ roleId: req.params.id }, { _id: mongoose.isValidObjectId(req.params.id) ? req.params.id : undefined }]
    });

    if (!role) {
      return res.status(404).json({ error: 'Role not found.' });
    }

    if (role.isSystemDefault) {
      return res.status(400).json({ error: 'System default roles cannot be deleted. You can edit their permissions instead.' });
    }

    role.isActive = false;
    await role.save();

    return res.status(200).json({ message: 'Role deleted successfully.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 19. SERVICES MANAGEMENT (CRUD)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/services', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    let services = await DentalService.find({ tenantId }).sort({ category: 1, name: 1 }).lean();
    if (!services || services.length === 0) {
      const defaultServices = [
        {
          tenantId,
          name: 'Routine Teeth Cleaning & Prophylaxis',
          category: 'Hygiene & Scaling',
          code: 'D1110',
          description: 'Full-mouth ultrasonic scaling, plaque removal, and fluoride polish.',
          durationMinutes: 30,
          price: 1200,
          costPrice: 80,
          commissionRate: 20,
          isActive: true,
          isPopular: true
        },
        {
          tenantId,
          name: 'Single Sitting Root Canal Treatment (RCT)',
          category: 'Endodontics',
          code: 'D3330',
          description: 'Rotary biomechanical prep, apex locator measurement, and bio-ceramic obturation.',
          durationMinutes: 60,
          price: 4500,
          costPrice: 400,
          commissionRate: 25,
          isActive: true,
          isPopular: true
        },
        {
          tenantId,
          name: 'Monolithic Zirconia Crown',
          category: 'Prosthodontics',
          code: 'D2740',
          description: 'CAD/CAM milled multilayer high-translucency zirconia crown with 10-year warranty.',
          durationMinutes: 45,
          price: 6500,
          costPrice: 2200,
          commissionRate: 15,
          isActive: true,
          isPopular: true
        },
        {
          tenantId,
          name: 'Composite Aesthetic Restoration (Tooth Colored)',
          category: 'Restorative',
          code: 'D2391',
          description: 'Nano-hybrid composite resin filling with shade matching and light curing.',
          durationMinutes: 30,
          price: 1500,
          costPrice: 120,
          commissionRate: 20,
          isActive: true,
          isPopular: false
        },
        {
          tenantId,
          name: 'Wisdom Tooth Surgical Disimpaction',
          category: 'Oral Surgery',
          code: 'D7240',
          description: 'Surgical extraction of bony impacted third molar under local anesthesia.',
          durationMinutes: 45,
          price: 4500,
          costPrice: 350,
          commissionRate: 30,
          isActive: true,
          isPopular: true
        },
        {
          tenantId,
          name: 'Dental Implant (Titanium Fixture + Abutment)',
          category: 'Surgery & Implants',
          code: 'D6010',
          description: 'Osseointegrated grade-4 titanium implant placement with surgical stent.',
          durationMinutes: 60,
          price: 25000,
          costPrice: 8500,
          commissionRate: 20,
          isActive: true,
          isPopular: true
        },
        {
          tenantId,
          name: 'Clear Aligners Initial Assessment & 3D Scan',
          category: 'Orthodontics',
          code: 'D8080',
          description: 'Intraoral 3D digital scanner mapping and orthodontic treatment simulation.',
          durationMinutes: 45,
          price: 2500,
          costPrice: 200,
          commissionRate: 15,
          isActive: true,
          isPopular: true
        },
        {
          tenantId,
          name: 'Complete Clear Aligners Treatment (Dual Arch)',
          category: 'Orthodontics',
          code: 'D8090',
          description: 'Custom set of transparent aligner trays with monitoring visits included.',
          durationMinutes: 45,
          price: 55000,
          costPrice: 22000,
          commissionRate: 18,
          isActive: true,
          isPopular: true
        },
        {
          tenantId,
          name: 'Comprehensive Oral Exam & Digital RVG X-Ray',
          category: 'General & Consultation',
          code: 'D0150',
          description: 'Full dental examination, periodontal pocket screening, and digital sensor X-ray.',
          durationMinutes: 20,
          price: 500,
          costPrice: 30,
          commissionRate: 15,
          isActive: true,
          isPopular: true
        },
        {
          tenantId,
          name: 'In-Office Laser Teeth Whitening',
          category: 'Cosmetic Dentistry',
          code: 'D9972',
          description: 'Single-session 38% hydrogen peroxide light-activated bleaching up to 6 shades lighter.',
          durationMinutes: 60,
          price: 7500,
          costPrice: 1200,
          commissionRate: 20,
          isActive: true,
          isPopular: false
        }
      ];
      await DentalService.insertMany(defaultServices);
      services = await DentalService.find({ tenantId }).sort({ category: 1, name: 1 }).lean();
    }
    return res.status(200).json({ success: true, services });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/services', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { name, category, code, description, durationMinutes, price, costPrice, commissionRate, isActive, isPopular } = req.body;
    if (!name || !price) {
      return res.status(400).json({ error: 'Service name and price are required.' });
    }

    const service = await DentalService.create({
      tenantId,
      name: name.trim(),
      category: category || 'General & Consultation',
      code: code ? code.trim() : undefined,
      description: description ? description.trim() : undefined,
      durationMinutes: Number(durationMinutes) || 30,
      price: Number(price),
      costPrice: Number(costPrice) || 0,
      commissionRate: Number(commissionRate) || 15,
      isActive: isActive !== false,
      isPopular: !!isPopular
    });

    return res.status(201).json({ success: true, service });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/services/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const updated = await DentalService.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      { $set: req.body },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ error: 'Dental service not found.' });
    }

    return res.status(200).json({ success: true, service: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/services/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const deleted = await DentalService.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) {
      return res.status(404).json({ error: 'Dental service not found.' });
    }

    return res.status(200).json({ success: true, message: 'Service deleted successfully.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 20. INVENTORY MANAGEMENT (Consumables, Supplies, Expiries)
// ─────────────────────────────────────────────────────────────────────────────
router.get('/inventory', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const branchId = (req.query.branchId as string) || 'branch_calicut';
    let items = await DentalInventoryItem.find({ tenantId }).sort({ category: 1, name: 1 }).lean();

    if (!items || items.length === 0) {
      const defaultInventory = [
        {
          tenantId,
          branchId,
          name: 'Filtek Z350 XT Universal Composite (A2)',
          category: 'restorative',
          sku: '3M-FLT-A2',
          currentStock: 14,
          minAlertThreshold: 4,
          unit: 'syringes',
          costPerUnit: 1450,
          supplierName: '3M Healthcare India',
          batchNumber: '3M-2026-08',
          expiryDate: new Date('2027-08-30'),
          location: 'Operatory 1 Cabinet A'
        },
        {
          tenantId,
          branchId,
          name: 'Lignocaine 2% with Adrenaline (Lignox 2%)',
          category: 'anesthetic',
          sku: 'IND-LIG-30ML',
          currentStock: 3,
          minAlertThreshold: 6,
          unit: 'boxes (50 vials)',
          costPerUnit: 480,
          supplierName: 'Indoco Remedies Ltd',
          batchNumber: 'IND-9921',
          expiryDate: new Date('2026-12-15'),
          location: 'Operatory 1 Refrigerator'
        },
        {
          tenantId,
          branchId,
          name: 'ProTaper Gold Rotary Files Assorted (SX-F3)',
          category: 'endodontic',
          sku: 'DEN-PTG-25MM',
          currentStock: 8,
          minAlertThreshold: 3,
          unit: 'packs (6 files)',
          costPerUnit: 2100,
          supplierName: 'Dentsply Sirona India',
          batchNumber: 'DS-4412',
          expiryDate: new Date('2028-05-20'),
          location: 'Central Sterilization'
        },
        {
          tenantId,
          branchId,
          name: 'Alginate Impression Powder (Cavex ColorChange)',
          category: 'impression',
          sku: 'CAV-ALG-500G',
          currentStock: 12,
          minAlertThreshold: 4,
          unit: 'bags (500g)',
          costPerUnit: 650,
          supplierName: 'Cavex Holland',
          batchNumber: 'CVX-1082',
          expiryDate: new Date('2027-04-10'),
          location: 'Storage Room B'
        },
        {
          tenantId,
          branchId,
          name: 'Grade-4 Titanium Dental Implants (4.2 x 10mm)',
          category: 'surgical',
          sku: 'OSST-TS3-4210',
          currentStock: 2,
          minAlertThreshold: 4,
          unit: 'fixtures',
          costPerUnit: 7800,
          supplierName: 'Osstem Dental Implants',
          batchNumber: 'OSS-9901',
          expiryDate: new Date('2029-01-01'),
          location: 'Surgical Operatory Stent Box'
        },
        {
          tenantId,
          branchId,
          name: 'Disposable Nitrile Examination Gloves (Medium)',
          category: 'ppe_disposable',
          sku: 'NITR-MED-100',
          currentStock: 18,
          minAlertThreshold: 5,
          unit: 'boxes (100 pcs)',
          costPerUnit: 340,
          supplierName: 'SurgiCare India',
          batchNumber: 'SC-8812',
          expiryDate: new Date('2028-11-15'),
          location: 'Sterilization Stock Rack'
        },
        {
          tenantId,
          branchId,
          name: 'Self-Etch Dental Adhesive (Single Bond Universal)',
          category: 'restorative',
          sku: '3M-SBU-5ML',
          currentStock: 4,
          minAlertThreshold: 2,
          unit: 'vials (5ml)',
          costPerUnit: 2600,
          supplierName: '3M Healthcare India',
          batchNumber: '3M-5511',
          expiryDate: new Date('2027-02-28'),
          location: 'Operatory 2 Cabinet B'
        },
        {
          tenantId,
          branchId,
          name: 'Bio-Ceramic Root Canal Sealer (Bio-C Sealer)',
          category: 'endodontic',
          sku: 'ANG-BCS-2G',
          currentStock: 1,
          minAlertThreshold: 3,
          unit: 'premixed syringe',
          costPerUnit: 3200,
          supplierName: 'Angelus Dental',
          batchNumber: 'ANG-7744',
          expiryDate: new Date('2026-11-28'),
          location: 'Endo Tray Rack'
        }
      ];
      await DentalInventoryItem.insertMany(defaultInventory);
      items = await DentalInventoryItem.find({ tenantId }).sort({ category: 1, name: 1 }).lean();
    }

    return res.status(200).json({ success: true, items });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/inventory', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { name, category, sku, currentStock, minAlertThreshold, unit, costPerUnit, supplierName, batchNumber, expiryDate, location } = req.body;
    if (!name || currentStock === undefined || !costPerUnit) {
      return res.status(400).json({ error: 'Item name, stock quantity, and unit cost are required.' });
    }

    const item = await DentalInventoryItem.create({
      tenantId,
      branchId: req.body.branchId || 'branch_calicut',
      name: name.trim(),
      category: category || 'restorative',
      sku: sku ? sku.trim() : undefined,
      currentStock: Number(currentStock) || 0,
      minAlertThreshold: Number(minAlertThreshold) || 5,
      unit: unit || 'boxes',
      costPerUnit: Number(costPerUnit),
      supplierName: supplierName ? supplierName.trim() : undefined,
      batchNumber: batchNumber ? batchNumber.trim() : undefined,
      expiryDate: expiryDate ? new Date(expiryDate) : undefined,
      location: location ? location.trim() : undefined
    });

    return res.status(201).json({ success: true, item });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/inventory/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { stockChange, ...rest } = req.body;
    const updateQuery: any = { $set: rest };
    if (typeof stockChange === 'number') {
      updateQuery.$inc = { currentStock: stockChange };
      updateQuery.$set.lastRestockedAt = new Date();
    }

    const updated = await DentalInventoryItem.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      updateQuery,
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ error: 'Inventory item not found.' });
    }

    return res.status(200).json({ success: true, item: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/inventory/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const deleted = await DentalInventoryItem.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) {
      return res.status(404).json({ error: 'Inventory item not found.' });
    }

    return res.status(200).json({ success: true, message: 'Item deleted.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 21. CLINIC EXPENSES & OVERHEAD LEDGER
// ─────────────────────────────────────────────────────────────────────────────
router.get('/expenses', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    let expenses = await DentalExpense.find({ tenantId }).sort({ date: -1 }).lean();
    if (!expenses || expenses.length === 0) {
      const defaultExpenses = [
        {
          tenantId,
          branchId: 'branch_calicut',
          title: 'DentCare Dental Lab (Crown & Bridge Invoices)',
          category: 'lab_bills',
          amount: 8600,
          vendorName: 'DentCare Dental Lab Pvt Ltd',
          date: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
          paymentMode: 'bank_transfer',
          invoiceRef: 'LAB-INV-8821',
          notes: 'Settlement for 3 Zirconia crowns and 1 PFM bridge'
        },
        {
          tenantId,
          branchId: 'branch_calicut',
          title: '3M Healthcare India - Restorative Consumables',
          category: 'materials_stock',
          amount: 14200,
          vendorName: '3M Healthcare Dental Division',
          date: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
          paymentMode: 'upi',
          invoiceRef: '3M-INV-4412',
          notes: 'Composite syringes, bonding agents, polishing discs'
        },
        {
          tenantId,
          branchId: 'branch_calicut',
          title: 'Autoclave B-Class Annual Maintenance (AMC)',
          category: 'equipment_maintenance',
          amount: 6500,
          vendorName: 'W&H BioClave Medical Services',
          date: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
          paymentMode: 'bank_transfer',
          invoiceRef: 'WH-AMC-2026',
          notes: 'Quarterly vacuum seal replacement & chamber validation'
        },
        {
          tenantId,
          branchId: 'branch_calicut',
          title: 'Clinic Commercial Electricity Bill (KSEB)',
          category: 'rent_utilities',
          amount: 9850,
          vendorName: 'Kerala State Electricity Board',
          date: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
          paymentMode: 'upi',
          invoiceRef: 'KSEB-99120',
          isRecurring: true,
          notes: 'Monthly clinic consumption including 3 chairs and air conditioning'
        },
        {
          tenantId,
          branchId: 'branch_calicut',
          title: 'Bio-Hazardous Biomedical Waste Disposal Fee',
          category: 'rent_utilities',
          amount: 3200,
          vendorName: 'IMAGE Bio-Medical Waste Agency',
          date: new Date(Date.now() - 18 * 24 * 60 * 60 * 1000),
          paymentMode: 'upi',
          invoiceRef: 'IMG-WASTE-10',
          isRecurring: true,
          notes: 'Sharps, infectious clinical waste and extracted tooth disposal'
        }
      ];
      await DentalExpense.insertMany(defaultExpenses);
      expenses = await DentalExpense.find({ tenantId }).sort({ date: -1 }).lean();
    }

    return res.status(200).json({ success: true, expenses });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/expenses', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { title, category, amount, vendorName, date, paymentMode, invoiceRef, receiptUrl, isRecurring, notes } = req.body;
    if (!title || !amount) {
      return res.status(400).json({ error: 'Expense title and amount are required.' });
    }

    const expense = await DentalExpense.create({
      tenantId,
      branchId: req.body.branchId || 'branch_calicut',
      title: title.trim(),
      category: category || 'materials_stock',
      amount: Number(amount),
      vendorName: vendorName ? vendorName.trim() : undefined,
      date: date ? new Date(date) : new Date(),
      paymentMode: paymentMode || 'upi',
      invoiceRef: invoiceRef ? invoiceRef.trim() : undefined,
      receiptUrl,
      isRecurring: !!isRecurring,
      notes: notes ? notes.trim() : undefined
    });

    return res.status(201).json({ success: true, expense });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/expenses/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const deleted = await DentalExpense.findOneAndDelete({ _id: req.params.id, tenantId });
    if (!deleted) {
      return res.status(404).json({ error: 'Expense record not found.' });
    }

    return res.status(200).json({ success: true, message: 'Expense deleted.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 22. STAFF ATTENDANCE & SHIFT CLOCK-IN/OUT
// ─────────────────────────────────────────────────────────────────────────────
router.get('/attendance', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const dateStr = (req.query.date as string) || new Date().toISOString().split('T')[0];
    let records = await DentalAttendance.find({ tenantId, date: dateStr }).lean();

    if (!records || records.length === 0) {
      const defaultAttendance = [
        {
          tenantId,
          branchId: 'branch_calicut',
          staffId: 'doc_manoj',
          staffName: 'Dr. Manoj',
          role: 'Oral Surgeon & Implantologist',
          date: dateStr,
          checkInTime: '08:55',
          checkOutTime: '17:45',
          totalHours: 8.8,
          status: 'present',
          notes: 'Operatory 1 full surgical queue'
        },
        {
          tenantId,
          branchId: 'branch_calicut',
          staffId: 'doc_priya',
          staffName: 'Dr. Priya',
          role: 'Prosthodontist & Aesthetic Dentist',
          date: dateStr,
          checkInTime: '09:05',
          checkOutTime: '18:10',
          totalHours: 9.1,
          status: 'present',
          notes: 'Crown cementations & veneer consultations'
        },
        {
          tenantId,
          branchId: 'branch_calicut',
          staffId: 'doc_suresh',
          staffName: 'Dr. Suresh',
          role: 'Orthodontist & Aligner Specialist',
          date: dateStr,
          checkInTime: '09:30',
          checkOutTime: '18:00',
          totalHours: 8.5,
          status: 'present',
          notes: 'Consultant visit day'
        },
        {
          tenantId,
          branchId: 'branch_calicut',
          staffId: 'staff_anitha',
          staffName: 'Anitha R (Senior Dental Nurse)',
          role: 'Dental Assistant / Sterilization Lead',
          date: dateStr,
          checkInTime: '08:45',
          checkOutTime: '18:15',
          totalHours: 9.5,
          status: 'present',
          notes: 'Morning autoclave validation completed'
        },
        {
          tenantId,
          branchId: 'branch_calicut',
          staffId: 'staff_deepa',
          staffName: 'Deepa V (Front Desk Executive)',
          role: 'Receptionist & Triage',
          date: dateStr,
          checkInTime: '08:50',
          checkOutTime: '18:00',
          totalHours: 9.2,
          status: 'present',
          notes: 'Patient WhatsApp check-in management'
        }
      ];
      await DentalAttendance.insertMany(defaultAttendance);
      records = await DentalAttendance.find({ tenantId, date: dateStr }).lean();
    }

    return res.status(200).json({ success: true, records, date: dateStr });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/attendance/clock', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { staffId, staffName, role, date, checkInTime, checkOutTime, status, notes } = req.body;
    if (!staffId || !date) {
      return res.status(400).json({ error: 'staffId and date are required.' });
    }

    const totalHours = checkInTime && checkOutTime ? 8.5 : 0;
    const record = await DentalAttendance.findOneAndUpdate(
      { tenantId, staffId, date },
      {
        $set: {
          staffName,
          role,
          checkInTime,
          checkOutTime,
          status: status || 'present',
          totalHours,
          notes
        }
      },
      { upsert: true, new: true }
    );

    return res.status(200).json({ success: true, record });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 23. PAYROLL & DOCTOR COMMISSIONS
// ─────────────────────────────────────────────────────────────────────────────
router.get('/payroll', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const monthStr = (req.query.month as string) || new Date().toISOString().slice(0, 7);
    let records = await DentalPayroll.find({ tenantId, month: monthStr }).lean();

    if (!records || records.length === 0) {
      const defaultPayroll = [
        {
          tenantId,
          staffId: 'doc_manoj',
          staffName: 'Dr. Manoj',
          role: 'Chief Oral Surgeon & RCT Lead',
          month: monthStr,
          baseSalary: 65000,
          procedureCommissions: 28500, // Computed from 6 Implants & 12 RCTs
          bonus: 5000,
          deductions: 3500, // TDS / PF
          netPayout: 95000,
          status: 'paid',
          payoutDate: new Date(),
          paymentMode: 'bank_transfer',
          transactionRef: 'NEFT-HDFC-992144'
        },
        {
          tenantId,
          staffId: 'doc_priya',
          staffName: 'Dr. Priya',
          role: 'Consultant Prosthodontist',
          month: monthStr,
          baseSalary: 55000,
          procedureCommissions: 22400, // 8 Zirconia Crowns & Aesthetic Veneers
          bonus: 4000,
          deductions: 2800,
          netPayout: 78600,
          status: 'pending_approval',
          paymentMode: 'bank_transfer'
        },
        {
          tenantId,
          staffId: 'doc_suresh',
          staffName: 'Dr. Suresh',
          role: 'Consultant Orthodontist',
          month: monthStr,
          baseSalary: 45000,
          procedureCommissions: 18200, // 4 Aligner Sets & Wire Tightenings
          bonus: 2500,
          deductions: 2200,
          netPayout: 63500,
          status: 'draft',
          paymentMode: 'bank_transfer'
        },
        {
          tenantId,
          staffId: 'staff_anitha',
          staffName: 'Anitha R',
          role: 'Senior Dental Assistant',
          month: monthStr,
          baseSalary: 24000,
          procedureCommissions: 0,
          bonus: 1500,
          deductions: 1200,
          netPayout: 24300,
          status: 'paid',
          payoutDate: new Date(),
          paymentMode: 'bank_transfer',
          transactionRef: 'IMPS-SBI-108221'
        },
        {
          tenantId,
          staffId: 'staff_deepa',
          staffName: 'Deepa V',
          role: 'Front Desk Executive',
          month: monthStr,
          baseSalary: 22000,
          procedureCommissions: 0,
          bonus: 1200,
          deductions: 1000,
          netPayout: 22200,
          status: 'paid',
          payoutDate: new Date(),
          paymentMode: 'bank_transfer',
          transactionRef: 'UPI-DEEPA-331'
        }
      ];
      await DentalPayroll.insertMany(defaultPayroll);
      records = await DentalPayroll.find({ tenantId, month: monthStr }).lean();
    }

    return res.status(200).json({ success: true, records, month: monthStr });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/payroll/:id/status', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { status, paymentMode, transactionRef } = req.body;
    const updated = await DentalPayroll.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      {
        $set: {
          status: status || 'paid',
          payoutDate: status === 'paid' ? new Date() : undefined,
          paymentMode: paymentMode || 'bank_transfer',
          transactionRef
        }
      },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ error: 'Payroll record not found.' });
    }

    return res.status(200).json({ success: true, payroll: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 24. DIGITAL CONSENT FORMS & E-SIGNATURES
// ─────────────────────────────────────────────────────────────────────────────
router.get('/forms', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    let forms = await DentalConsentForm.find({ tenantId }).sort({ createdAt: -1 }).lean();
    if (!forms || forms.length === 0) {
      const defaultForms = [
        {
          tenantId,
          patientName: 'Ajith Kumar P',
          patientPhone: '+919876543101',
          formType: 'rct_consent',
          title: 'Informed Consent for Root Canal Treatment (RCT)',
          doctorName: 'Dr. Manoj',
          content: 'I hereby authorize Dr. Manoj to perform Single-Sitting Endodontic Therapy (Root Canal Treatment) on Tooth 36. The benefits, risks including transient post-operative tenderness, instrument separation, and the absolute necessity of a protective crown after treatment have been explained to me in Malayalam/English.',
          status: 'signed',
          signedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
          dispatchedViaWhatsApp: true
        },
        {
          tenantId,
          patientName: 'Sandeep Kurup',
          patientPhone: '+919876543123',
          formType: 'surgical_extraction',
          title: 'Surgical Extraction / Wisdom Tooth Consent Form',
          doctorName: 'Dr. Manoj',
          content: 'I consent to the surgical removal / disimpaction of Tooth 48 under local anesthesia. Possible post-op complications like trismus, swelling, dry socket, and temporary inferior alveolar nerve paresthesia were explained in full detail.',
          status: 'signed',
          signedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
          dispatchedViaWhatsApp: true
        },
        {
          tenantId,
          patientName: 'Kavitha Nair',
          patientPhone: '+919876543103',
          formType: 'ortho_agreement',
          title: 'Clear Aligners Patient Agreement & Wear Protocol',
          doctorName: 'Dr. Suresh',
          content: 'I understand that success of clear aligner therapy requires wearing the trays for 22 hours per day, removing only during meals. Failure to wear trays as prescribed may necessitate refinement impressions with additional fabrication charges.',
          status: 'pending_signature',
          dispatchedViaWhatsApp: true
        },
        {
          tenantId,
          patientName: 'Rahul Menon',
          patientPhone: '+919876543102',
          formType: 'general_intake',
          title: 'New Patient Medical History & Systemic Conditions Intake',
          doctorName: 'Dr. Priya',
          content: 'I certify that I have disclosed all active medical conditions, including Hypertension, Diabetes, Bleeding Disorders, and Drug Allergies (Penicillin / NSAIDs).',
          status: 'signed',
          signedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
          dispatchedViaWhatsApp: false
        }
      ];
      await DentalConsentForm.insertMany(defaultForms);
      forms = await DentalConsentForm.find({ tenantId }).sort({ createdAt: -1 }).lean();
    }

    return res.status(200).json({ success: true, forms });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/forms', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { patientName, patientPhone, formType, title, doctorName, content, sendWhatsApp } = req.body;
    if (!patientName || !formType || !title) {
      return res.status(400).json({ error: 'Patient name, form type, and title are required.' });
    }

    const form = await DentalConsentForm.create({
      tenantId,
      patientName: patientName.trim(),
      patientPhone: patientPhone ? patientPhone.trim() : '+91 98765 43210',
      formType,
      title,
      doctorName: doctorName || 'Dr. Manoj',
      content: content || 'Clinical informed consent and agreement.',
      status: 'pending_signature',
      dispatchedViaWhatsApp: !!sendWhatsApp
    });

    return res.status(201).json({ success: true, form });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.patch('/forms/:id/sign', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req, res);
    if (!tenantId) return;

    const { signatureDataUrl } = req.body;
    const updated = await DentalConsentForm.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      {
        $set: {
          status: 'signed',
          signedAt: new Date(),
          signatureDataUrl
        }
      },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ error: 'Form not found.' });
    }

    return res.status(200).json({ success: true, form: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 13. POST /api/dental/seed-mock
// Seeds realistic complete week (Monday to Sunday) Dentobees-matching dataset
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
      // Check if appointments already exist with full week coverage
      const count = await DentalAppointment.countDocuments({ tenantId });
      if (count >= 20) {
        return res.status(200).json({ message: 'Dental week data already exists', seeded: false, count });
      }
      // If legacy seed had fewer than 20 appointments, clear and re-populate full week
      await DentalAppointment.deleteMany({ tenantId });
      await DentalInvoice.deleteMany({ tenantId });
      await DentalLabOrder.deleteMany({ tenantId });
      await DentalPrescription.deleteMany({ tenantId });
      await DentalToothRecord.deleteMany({ tenantId });
    }

    const now = new Date();
    const dayOfWeek = now.getDay(); // 0 is Sun, 1 is Mon...
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now);
    monday.setDate(now.getDate() + diffToMonday);
    monday.setHours(12, 0, 0, 0); // Midday anchor prevents DST and timezone shifts

    // Helper: generate slot with realistic dynamic status
    const createSlot = (
      dayOffset: number,
      hours: number,
      minutes: number,
      durationMinutes: number,
      forcedStatus?: 'pending' | 'checked_in' | 'in_process' | 'completed' | 'cancelled' | 'no_show'
    ) => {
      const scheduledTime = new Date(monday);
      scheduledTime.setDate(monday.getDate() + dayOffset);
      scheduledTime.setHours(hours, minutes, 0, 0);

      let status = forcedStatus;
      const diffMs = scheduledTime.getTime() - now.getTime();
      const diffMinutes = Math.round(diffMs / (60 * 1000));

      if (!status) {
        if (diffMinutes < -45) {
          status = 'completed';
        } else if (diffMinutes >= -45 && diffMinutes <= 20) {
          status = 'in_process';
        } else if (diffMinutes > 20 && diffMinutes <= 75) {
          status = 'checked_in';
        } else {
          status = 'pending';
        }
      }

      let checkInTime: Date | undefined;
      let chairStartTime: Date | undefined;
      let chairEndTime: Date | undefined;

      if (status === 'completed') {
        checkInTime = new Date(scheduledTime.getTime() - 12 * 60 * 1000);
        chairStartTime = scheduledTime;
        chairEndTime = new Date(scheduledTime.getTime() + durationMinutes * 60 * 1000);
      } else if (status === 'in_process') {
        checkInTime = new Date(scheduledTime.getTime() - 10 * 60 * 1000);
        chairStartTime = scheduledTime;
      } else if (status === 'checked_in') {
        checkInTime = new Date(scheduledTime.getTime() - 6 * 60 * 1000);
      }

      return {
        scheduledTime,
        durationMinutes,
        status,
        checkInTime,
        chairStartTime,
        chairEndTime
      };
    };

    // 1. Create 25 Sample Dental Patients
    const samplePatients = [
      { name: 'Ajith Kumar P', phone: '+919876543101', age: 35, gender: 'male' },
      { name: 'Rahul Menon', phone: '+919876543102', age: 24, gender: 'male' },
      { name: 'Mohammed Irfan', phone: '+919876543103', age: 28, gender: 'male' },
      { name: 'Aathira N', phone: '+919876543104', age: 16, gender: 'female' },
      { name: 'Dr. Anita Roy', phone: '+919876543105', age: 42, gender: 'female' },
      { name: 'Kavita Sundaram', phone: '+919876543106', age: 31, gender: 'female' },
      { name: 'Sanjay Varma', phone: '+919876543107', age: 50, gender: 'male' },
      { name: 'Ananya Nair', phone: '+919876543108', age: 27, gender: 'female' },
      { name: 'Gokul Das', phone: '+919876543109', age: 38, gender: 'male' },
      { name: 'Fatima Zahra', phone: '+919876543110', age: 29, gender: 'female' },
      { name: 'Vigneshwaran R', phone: '+919876543111', age: 33, gender: 'male' },
      { name: 'Deepa Krishnan', phone: '+919876543112', age: 45, gender: 'female' },
      { name: 'Karthik S', phone: '+919876543113', age: 22, gender: 'male' },
      { name: 'Sneha Pillai', phone: '+919876543114', age: 30, gender: 'female' },
      { name: 'Rajesh Nambiar', phone: '+919876543115', age: 52, gender: 'male' },
      { name: 'Neha Sharma', phone: '+919876543116', age: 26, gender: 'female' },
      { name: 'Arun Prasad', phone: '+919876543117', age: 34, gender: 'male' },
      { name: 'Meera Balan', phone: '+919876543118', age: 8, gender: 'female' },
      { name: 'Harish V', phone: '+919876543119', age: 48, gender: 'male' },
      { name: 'Lakshmi Ramaswamy', phone: '+919876543120', age: 61, gender: 'female' },
      { name: 'Vishnu Vardhan', phone: '+919876543121', age: 39, gender: 'male' },
      { name: 'Divya Mohan', phone: '+919876543122', age: 23, gender: 'female' },
      { name: 'Sandeep Kurup', phone: '+919876543123', age: 27, gender: 'male' },
      { name: 'Pooja Hegde', phone: '+919876543124', age: 32, gender: 'female' },
      { name: 'Vinod K', phone: '+919876543125', age: 44, gender: 'male' },
      { name: 'Ananya Sen', phone: '+919876543130', age: 29, gender: 'female' },
      { name: 'Vikram Malhotra', phone: '+919876543131', age: 36, gender: 'male' }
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

    // 2. Comprehensive Appointment Roster Across Complete Week + Inbound Slot Requests
    const mockAppointments = [
      // ── INBOUND SLOT REQUESTS (WhatsApp & External Booking Engine) ──────────
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Ananya Sen'],
        patientName: 'Ananya Sen',
        patientPhone: '+919876543130',
        patientAge: 29,
        patientGender: 'female' as const,
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        scheduledTime: new Date(Date.now() + 2 * 60 * 60 * 1000),
        durationMinutes: 30,
        status: 'requested' as const,
        preferredSlot: 'morning' as const,
        slotAssigned: false,
        source: 'whatsapp' as const,
        reasonForVisit: 'Teeth Scaling & Polishing (Morning Preferred)',
        notes: 'Requested via WhatsApp bot. Prefers morning slot between 10am-12pm.'
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Vikram Malhotra'],
        patientName: 'Vikram Malhotra',
        patientPhone: '+919876543131',
        patientAge: 36,
        patientGender: 'male' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        scheduledTime: new Date(Date.now() + 4 * 60 * 60 * 1000),
        durationMinutes: 45,
        status: 'requested' as const,
        preferredSlot: 'evening' as const,
        slotAssigned: false,
        source: 'whatsapp' as const,
        reasonForVisit: 'Severe Toothache Consultation (Evening Preferred)',
        notes: 'Inbound WhatsApp request. Available after 5:30 PM due to work.'
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Pooja Hegde'],
        patientName: 'Pooja Hegde',
        patientPhone: '+919876543124',
        patientAge: 32,
        patientGender: 'female' as const,
        doctorId: 'doc_suresh',
        doctorName: 'Dr. Suresh',
        chairId: 'chair_3',
        scheduledTime: new Date(Date.now() + 26 * 60 * 60 * 1000),
        durationMinutes: 45,
        status: 'requested' as const,
        preferredSlot: 'afternoon' as const,
        slotAssigned: false,
        source: 'external' as const,
        reasonForVisit: 'Clear Aligners Consultation (Afternoon Preferred)',
        notes: 'Web lead from clinic portal. Prefers afternoon 2:00 PM - 3:30 PM.'
      },
      // ── MONDAY (Day 0) ────────────────────────────────────────────────────────
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Ajith Kumar P'],
        patientName: 'Ajith Kumar P',
        patientPhone: '+919876543101',
        patientAge: 35,
        patientGender: 'male' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        ...createSlot(0, 9, 15, 30),
        reasonForVisit: 'Severe Toothache (Tooth 36)',
        toothNumbers: [36]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Rahul Menon'],
        patientName: 'Rahul Menon',
        patientPhone: '+919876543102',
        patientAge: 24,
        patientGender: 'male' as const,
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        ...createSlot(0, 9, 20, 45),
        reasonForVisit: 'Root Canal Stage 2 / Shaping',
        toothNumbers: [16]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Mohammed Irfan'],
        patientName: 'Mohammed Irfan',
        patientPhone: '+919876543103',
        patientAge: 28,
        patientGender: 'male' as const,
        doctorId: 'doc_suresh',
        doctorName: 'Dr. Suresh',
        chairId: 'chair_3',
        ...createSlot(0, 9, 25, 60),
        reasonForVisit: 'Clear Aligners 3D Scan',
        toothNumbers: [11, 21]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Aathira N'],
        patientName: 'Aathira N',
        patientPhone: '+919876543104',
        patientAge: 16,
        patientGender: 'female' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        ...createSlot(0, 10, 15, 30),
        reasonForVisit: 'Routine Scaling & Polish',
        toothNumbers: []
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Dr. Anita Roy'],
        patientName: 'Dr. Anita Roy',
        patientPhone: '+919876543105',
        patientAge: 42,
        patientGender: 'female' as const,
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        ...createSlot(0, 11, 0, 45),
        reasonForVisit: 'Zirconia Crown Cementation',
        toothNumbers: [46]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Kavita Sundaram'],
        patientName: 'Kavita Sundaram',
        patientPhone: '+919876543106',
        patientAge: 31,
        patientGender: 'female' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        ...createSlot(0, 11, 45, 30),
        reasonForVisit: 'Composite Aesthetic Restoration',
        toothNumbers: [21, 22]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Sanjay Varma'],
        patientName: 'Sanjay Varma',
        patientPhone: '+919876543107',
        patientAge: 50,
        patientGender: 'male' as const,
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        ...createSlot(0, 12, 30, 30, 'cancelled'),
        reasonForVisit: 'Implant Osseointegration Follow-up',
        toothNumbers: [47]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Ananya Nair'],
        patientName: 'Ananya Nair',
        patientPhone: '+919876543108',
        patientAge: 27,
        patientGender: 'female' as const,
        doctorId: 'doc_suresh',
        doctorName: 'Dr. Suresh',
        chairId: 'chair_3',
        ...createSlot(0, 15, 0, 45),
        reasonForVisit: 'Ceramic Braces Archwire Adjustment',
        toothNumbers: [13, 23]
      },

      // ── TUESDAY (Day 1) ───────────────────────────────────────────────────────
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Gokul Das'],
        patientName: 'Gokul Das',
        patientPhone: '+919876543109',
        patientAge: 38,
        patientGender: 'male' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        ...createSlot(1, 9, 30, 45),
        reasonForVisit: 'Pulpectomy Stage 1 & Canal Exploration',
        toothNumbers: [26]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Fatima Zahra'],
        patientName: 'Fatima Zahra',
        patientPhone: '+919876543110',
        patientAge: 29,
        patientGender: 'female' as const,
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        ...createSlot(1, 10, 30, 45),
        reasonForVisit: 'Porcelain Veneer Preparation',
        toothNumbers: [11, 21]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Vigneshwaran R'],
        patientName: 'Vigneshwaran R',
        patientPhone: '+919876543111',
        patientAge: 33,
        patientGender: 'male' as const,
        doctorId: 'doc_suresh',
        doctorName: 'Dr. Suresh',
        chairId: 'chair_3',
        ...createSlot(1, 11, 30, 30),
        reasonForVisit: 'Retainer Review & Post-Ortho Check',
        toothNumbers: []
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Deepa Krishnan'],
        patientName: 'Deepa Krishnan',
        patientPhone: '+919876543112',
        patientAge: 45,
        patientGender: 'female' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        ...createSlot(1, 14, 0, 30),
        reasonForVisit: 'Deep Cavity Glass Ionomer Restoration',
        toothNumbers: [45]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Karthik S'],
        patientName: 'Karthik S',
        patientPhone: '+919876543113',
        patientAge: 22,
        patientGender: 'male' as const,
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        ...createSlot(1, 15, 30, 60),
        reasonForVisit: 'Full Arch CBCT & Implant Planning',
        toothNumbers: [36]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Sneha Pillai'],
        patientName: 'Sneha Pillai',
        patientPhone: '+919876543114',
        patientAge: 30,
        patientGender: 'female' as const,
        doctorId: 'doc_suresh',
        doctorName: 'Dr. Suresh',
        chairId: 'chair_3',
        ...createSlot(1, 17, 0, 30),
        reasonForVisit: 'Night Guard Delivery for Bruxism',
        toothNumbers: []
      },

      // ── WEDNESDAY (Day 2) ─────────────────────────────────────────────────────
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Rajesh Nambiar'],
        patientName: 'Rajesh Nambiar',
        patientPhone: '+919876543115',
        patientAge: 52,
        patientGender: 'male' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        ...createSlot(2, 9, 0, 45),
        reasonForVisit: 'Periapical Abscess Drainage & Debridement',
        toothNumbers: [37]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Neha Sharma'],
        patientName: 'Neha Sharma',
        patientPhone: '+919876543116',
        patientAge: 26,
        patientGender: 'female' as const,
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        ...createSlot(2, 10, 0, 45),
        reasonForVisit: 'Post & Core Foundation Build-up',
        toothNumbers: [14]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Arun Prasad'],
        patientName: 'Arun Prasad',
        patientPhone: '+919876543117',
        patientAge: 34,
        patientGender: 'male' as const,
        doctorId: 'doc_suresh',
        doctorName: 'Dr. Suresh',
        chairId: 'chair_3',
        ...createSlot(2, 11, 15, 45),
        reasonForVisit: 'Aligner Tray 14 Delivery & Attachments',
        toothNumbers: [12, 22]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Meera Balan'],
        patientName: 'Meera Balan',
        patientPhone: '+919876543118',
        patientAge: 8,
        patientGender: 'female' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        ...createSlot(2, 14, 30, 30),
        reasonForVisit: 'Pediatric Fluoride Varnish & Sealants',
        toothNumbers: []
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Harish V'],
        patientName: 'Harish V',
        patientPhone: '+919876543119',
        patientAge: 48,
        patientGender: 'male' as const,
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        ...createSlot(2, 16, 0, 60),
        reasonForVisit: '3-Unit PFM Bridge Cementation',
        toothNumbers: [24, 25, 26]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Divya Mohan'],
        patientName: 'Divya Mohan',
        patientPhone: '+919876543122',
        patientAge: 23,
        patientGender: 'female' as const,
        doctorId: 'doc_suresh',
        doctorName: 'Dr. Suresh',
        chairId: 'chair_3',
        ...createSlot(2, 17, 15, 30),
        reasonForVisit: 'Orthodontic Elastic Bands Check',
        toothNumbers: []
      },

      // ── THURSDAY (Day 3) ──────────────────────────────────────────────────────
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Lakshmi Ramaswamy'],
        patientName: 'Lakshmi Ramaswamy',
        patientPhone: '+919876543120',
        patientAge: 61,
        patientGender: 'female' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        ...createSlot(3, 9, 30, 45),
        reasonForVisit: 'Re-Root Canal Therapy & GP Removal',
        toothNumbers: [16]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Vishnu Vardhan'],
        patientName: 'Vishnu Vardhan',
        patientPhone: '+919876543121',
        patientAge: 39,
        patientGender: 'male' as const,
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        ...createSlot(3, 10, 45, 45),
        reasonForVisit: 'Sinus Lift & Bone Graft Consultation',
        toothNumbers: [26]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Pooja Hegde'],
        patientName: 'Pooja Hegde',
        patientPhone: '+919876543124',
        patientAge: 32,
        patientGender: 'female' as const,
        doctorId: 'doc_suresh',
        doctorName: 'Dr. Suresh',
        chairId: 'chair_3',
        ...createSlot(3, 11, 45, 30),
        reasonForVisit: 'Teeth Whitening Shade Evaluation',
        toothNumbers: []
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Sandeep Kurup'],
        patientName: 'Sandeep Kurup',
        patientPhone: '+919876543123',
        patientAge: 27,
        patientGender: 'male' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        ...createSlot(3, 15, 0, 60),
        reasonForVisit: 'Wisdom Tooth Surgical Disimpaction',
        toothNumbers: [48]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Vinod K'],
        patientName: 'Vinod K',
        patientPhone: '+919876543125',
        patientAge: 44,
        patientGender: 'male' as const,
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        ...createSlot(3, 16, 30, 45),
        reasonForVisit: 'Crown Marginal Margin Polishing',
        toothNumbers: [35]
      },

      // ── FRIDAY (Day 4) ────────────────────────────────────────────────────────
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Ajith Kumar P'],
        patientName: 'Ajith Kumar P',
        patientPhone: '+919876543101',
        patientAge: 35,
        patientGender: 'male' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        ...createSlot(4, 9, 15, 45),
        reasonForVisit: 'RCT Obturation & Core Build-Up',
        toothNumbers: [36]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Rahul Menon'],
        patientName: 'Rahul Menon',
        patientPhone: '+919876543102',
        patientAge: 24,
        patientGender: 'male' as const,
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        ...createSlot(4, 10, 15, 60),
        reasonForVisit: 'Final Crown Preparation & Digital Scanner',
        toothNumbers: [16]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Mohammed Irfan'],
        patientName: 'Mohammed Irfan',
        patientPhone: '+919876543103',
        patientAge: 28,
        patientGender: 'male' as const,
        doctorId: 'doc_suresh',
        doctorName: 'Dr. Suresh',
        chairId: 'chair_3',
        ...createSlot(4, 11, 30, 45),
        reasonForVisit: 'Interproximal Reduction (IPR) & Aligner Set 2',
        toothNumbers: [11, 21]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Aathira N'],
        patientName: 'Aathira N',
        patientPhone: '+919876543104',
        patientAge: 16,
        patientGender: 'female' as const,
        doctorId: 'doc_suresh',
        doctorName: 'Dr. Suresh',
        chairId: 'chair_3',
        ...createSlot(4, 14, 0, 30),
        reasonForVisit: 'Space Maintainer Delivery & Check',
        toothNumbers: []
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Dr. Anita Roy'],
        patientName: 'Dr. Anita Roy',
        patientPhone: '+919876543105',
        patientAge: 42,
        patientGender: 'female' as const,
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        ...createSlot(4, 15, 30, 45),
        reasonForVisit: 'Occlusal Equilibrium & TMJ Assessment',
        toothNumbers: []
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Gokul Das'],
        patientName: 'Gokul Das',
        patientPhone: '+919876543109',
        patientAge: 38,
        patientGender: 'male' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        ...createSlot(4, 17, 0, 45),
        reasonForVisit: 'Endodontic Canal Medication Change',
        toothNumbers: [26]
      },

      // ── SATURDAY (Day 5) ──────────────────────────────────────────────────────
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Fatima Zahra'],
        patientName: 'Fatima Zahra',
        patientPhone: '+919876543110',
        patientAge: 29,
        patientGender: 'female' as const,
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        ...createSlot(5, 9, 30, 45),
        reasonForVisit: 'Veneer Try-In & Aesthetic Approval',
        toothNumbers: [11, 21]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Kavita Sundaram'],
        patientName: 'Kavita Sundaram',
        patientPhone: '+919876543106',
        patientAge: 31,
        patientGender: 'female' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        ...createSlot(5, 10, 30, 45),
        reasonForVisit: 'Direct Composite Inlay Polishing',
        toothNumbers: [21, 22]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Sanjay Varma'],
        patientName: 'Sanjay Varma',
        patientPhone: '+919876543107',
        patientAge: 50,
        patientGender: 'male' as const,
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        ...createSlot(5, 11, 45, 45),
        reasonForVisit: 'Implant Healing Cap Tightening',
        toothNumbers: [47]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Ananya Nair'],
        patientName: 'Ananya Nair',
        patientPhone: '+919876543108',
        patientAge: 27,
        patientGender: 'female' as const,
        doctorId: 'doc_suresh',
        doctorName: 'Dr. Suresh',
        chairId: 'chair_3',
        ...createSlot(5, 14, 0, 45),
        reasonForVisit: 'Clear Aligner Progress Tracking Scan',
        toothNumbers: [13, 23]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Vigneshwaran R'],
        patientName: 'Vigneshwaran R',
        patientPhone: '+919876543111',
        patientAge: 33,
        patientGender: 'male' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        ...createSlot(5, 15, 30, 30),
        reasonForVisit: 'Periodontal Maintenance Scaling',
        toothNumbers: []
      },

      // ── SUNDAY (Day 6) ────────────────────────────────────────────────────────
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Karthik S'],
        patientName: 'Karthik S',
        patientPhone: '+919876543113',
        patientAge: 22,
        patientGender: 'male' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        ...createSlot(6, 10, 0, 30),
        reasonForVisit: 'Emergency Dental Consultation',
        toothNumbers: [36]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Deepa Krishnan'],
        patientName: 'Deepa Krishnan',
        patientPhone: '+919876543112',
        patientAge: 45,
        patientGender: 'female' as const,
        doctorId: 'doc_suresh',
        doctorName: 'Dr. Suresh',
        chairId: 'chair_3',
        ...createSlot(6, 11, 0, 45),
        reasonForVisit: 'Aligners Delivery & Patient Guidance',
        toothNumbers: []
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Neha Sharma'],
        patientName: 'Neha Sharma',
        patientPhone: '+919876543116',
        patientAge: 26,
        patientGender: 'female' as const,
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        chairId: 'chair_2',
        ...createSlot(6, 12, 0, 30),
        reasonForVisit: 'Occlusal Contact Check & Polish',
        toothNumbers: [14]
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Arun Prasad'],
        patientName: 'Arun Prasad',
        patientPhone: '+919876543117',
        patientAge: 34,
        patientGender: 'male' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        chairId: 'chair_1',
        ...createSlot(6, 15, 0, 30),
        reasonForVisit: 'Desensitizing Treatment & Fluoride Application',
        toothNumbers: [12, 22]
      }
    ];

    await DentalAppointment.insertMany(mockAppointments);

    // 3. Sample Dental Invoices Across Week
    const mockInvoices = [
      {
        tenantId,
        branchId: 'branch_calicut',
        invoiceNumber: 'INV-2026-1040',
        customerId: customerMap['Rahul Menon'],
        patientName: 'Rahul Menon',
        patientPhone: '+919876543102',
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        date: new Date(monday.getTime() + 1 * 24 * 60 * 60 * 1000),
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
        date: new Date(monday.getTime()),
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
        invoiceNumber: 'INV-2026-1042',
        customerId: customerMap['Ajith Kumar P'],
        patientName: 'Ajith Kumar P',
        patientPhone: '+919876543101',
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        date: new Date(monday.getTime()),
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
        invoiceNumber: 'INV-2026-1043',
        customerId: customerMap['Fatima Zahra'],
        patientName: 'Fatima Zahra',
        patientPhone: '+919876543110',
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        date: new Date(monday.getTime() + 1 * 24 * 60 * 60 * 1000),
        lineItems: [
          {
            procedureCode: 'VENEER-MOCK',
            description: 'Porcelain Veneer Smile Design Mockup',
            toothNumbers: [11, 21],
            unitPrice: 4500,
            discount: 0,
            labCost: 1000,
            netAmount: 4500
          }
        ],
        totalAmount: 4500,
        discountTotal: 0,
        grandTotal: 4500,
        payments: [
          { amount: 4500, mode: 'upi', transactionRef: 'UPI-FZ-1092', paidAt: new Date() }
        ],
        paidAmount: 4500,
        pendingDue: 0,
        status: 'paid'
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        invoiceNumber: 'INV-2026-1044',
        customerId: customerMap['Mohammed Irfan'],
        patientName: 'Mohammed Irfan',
        patientPhone: '+919876543103',
        doctorId: 'doc_suresh',
        doctorName: 'Dr. Suresh',
        date: new Date(monday.getTime()),
        lineItems: [
          {
            procedureCode: 'ALIGNER-STG1',
            description: 'Clear Aligners Stage 1 Treatment Kit',
            toothNumbers: [11, 21],
            unitPrice: 45000,
            discount: 5000,
            labCost: 18000,
            netAmount: 40000
          }
        ],
        totalAmount: 40000,
        discountTotal: 0,
        grandTotal: 40000,
        payments: [
          { amount: 15000, mode: 'card', transactionRef: 'CARD-POS-8891', paidAt: new Date() }
        ],
        paidAmount: 15000,
        pendingDue: 25000,
        status: 'partial'
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        invoiceNumber: 'INV-2026-1045',
        customerId: customerMap['Gokul Das'],
        patientName: 'Gokul Das',
        patientPhone: '+919876543109',
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        date: new Date(monday.getTime() + 1 * 24 * 60 * 60 * 1000),
        lineItems: [
          {
            procedureCode: 'PULP-26',
            description: 'Emergency Pulpectomy & Canal Debridement',
            toothNumbers: [26],
            unitPrice: 2200,
            discount: 0,
            labCost: 0,
            netAmount: 2200
          }
        ],
        totalAmount: 2200,
        discountTotal: 0,
        grandTotal: 2200,
        payments: [
          { amount: 2200, mode: 'cash', paidAt: new Date() }
        ],
        paidAmount: 2200,
        pendingDue: 0,
        status: 'paid'
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        invoiceNumber: 'INV-2026-1046',
        customerId: customerMap['Dr. Anita Roy'],
        patientName: 'Dr. Anita Roy',
        patientPhone: '+919876543105',
        doctorId: 'doc_priya',
        doctorName: 'Dr. Priya',
        date: new Date(monday.getTime()),
        lineItems: [
          {
            procedureCode: 'ZIRCONIA-CRN',
            description: 'Zirconia Crown Final Cementation',
            toothNumbers: [46],
            unitPrice: 8500,
            discount: 0,
            labCost: 2000,
            netAmount: 8500
          }
        ],
        totalAmount: 8500,
        discountTotal: 0,
        grandTotal: 8500,
        payments: [
          { amount: 8500, mode: 'card', transactionRef: 'CARD-AR-9932', paidAt: new Date() }
        ],
        paidAmount: 8500,
        pendingDue: 0,
        status: 'paid'
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        invoiceNumber: 'INV-2026-1047',
        customerId: customerMap['Sandeep Kurup'],
        patientName: 'Sandeep Kurup',
        patientPhone: '+919876543123',
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        date: new Date(monday.getTime() + 3 * 24 * 60 * 60 * 1000),
        lineItems: [
          {
            procedureCode: 'DISIMPACT-48',
            description: 'Surgical Disimpaction of Mandibular 3rd Molar',
            toothNumbers: [48],
            unitPrice: 5500,
            discount: 500,
            labCost: 0,
            netAmount: 5000
          }
        ],
        totalAmount: 5000,
        discountTotal: 0,
        grandTotal: 5000,
        payments: [
          { amount: 5000, mode: 'upi', transactionRef: 'UPI-SK-7741', paidAt: new Date() }
        ],
        paidAmount: 5000,
        pendingDue: 0,
        status: 'paid'
      }
    ];

    await DentalInvoice.insertMany(mockInvoices);

    // 4. Sample FDI Odontogram Records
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
      },
      {
        tenantId,
        customerId: customerMap['Rahul Menon'],
        toothNumber: 16,
        surfaces: { mesial: 'caries', distal: 'sound', occlusal: 'caries', buccal: 'sound', lingual: 'sound' },
        condition: 'rct_active',
        notes: 'Root canal stage 2 shaping in progress'
      },
      {
        tenantId,
        customerId: customerMap['Fatima Zahra'],
        toothNumber: 11,
        surfaces: { mesial: 'sound', distal: 'sound', occlusal: 'sound', buccal: 'caries', lingual: 'sound' },
        condition: 'healthy',
        notes: 'Enamel hypoplasia on labial surface, veneer indicated'
      },
      {
        tenantId,
        customerId: customerMap['Gokul Das'],
        toothNumber: 26,
        surfaces: { mesial: 'sound', distal: 'sound', occlusal: 'caries', buccal: 'sound', lingual: 'sound' },
        condition: 'rct_active',
        notes: 'Deep dentinal caries with irreversible pulpitis'
      }
    ];

    await DentalToothRecord.insertMany(mockTeeth);

    // 5. Sample Dental Lab Orders
    const mockLabOrders = [
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Rahul Menon'],
        patientName: 'Rahul Menon',
        patientPhone: '+919876543102',
        toothNumbers: [16],
        itemType: 'Zirconia Crown',
        shade: 'A2',
        labName: 'DentCare Dental Lab',
        cost: 2200,
        sentDate: new Date(monday.getTime() - 2 * 24 * 60 * 60 * 1000),
        expectedDate: new Date(monday.getTime() + 3 * 24 * 60 * 60 * 1000),
        status: 'in_fabrication',
        notes: 'Translucent multilayer zirconia, verify occlusal clearance'
      },
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Mohammed Irfan'],
        patientName: 'Mohammed Irfan',
        patientPhone: '+919876543103',
        toothNumbers: [11, 21],
        itemType: 'Clear Aligner Set',
        shade: 'Bleach',
        labName: 'Illusion Aligners',
        cost: 18000,
        sentDate: new Date(monday.getTime()),
        expectedDate: new Date(monday.getTime() + 7 * 24 * 60 * 60 * 1000),
        status: 'sent_to_lab',
        notes: 'Upper & lower 18-step aligner series'
      }
    ];

    await DentalLabOrder.insertMany(mockLabOrders);

    // 6. Sample Dental Prescriptions
    const mockPrescriptions = [
      {
        tenantId,
        branchId: 'branch_calicut',
        customerId: customerMap['Ajith Kumar P'],
        patientName: 'Ajith Kumar P',
        patientPhone: '+919876543101',
        patientAge: 35,
        patientGender: 'male' as const,
        doctorId: 'doc_manoj',
        doctorName: 'Dr. Manoj',
        doctorRegNo: 'KDC-14892',
        diagnosis: 'Acute Periapical Abscess (Tooth 36)',
        clinicalFindings: 'Localized swelling, tenderness on percussion, cold test negative',
        allergiesNoted: ['Penicillin (mild rash reported)'],
        date: new Date(monday.getTime()),
        items: [
          {
            medicineName: 'Amoxicillin + Clavulanic Acid (Augmentin 625)',
            genericComposition: 'Amoxicillin 500mg + Clavulanic Acid 125mg',
            dosage: '1-0-1 (After Meals)',
            duration: '5 Days',
            instructions: 'Take after meals with plenty of water. Complete full course.'
          },
          {
            medicineName: 'Aceclofenac + Paracetamol (Zerodol-P)',
            genericComposition: 'Aceclofenac 100mg + Paracetamol 325mg',
            dosage: '1-0-1 (SOS for Pain)',
            duration: '3 Days',
            instructions: 'Take after food if toothache persists.'
          }
        ]
      }
    ];

    await DentalPrescription.insertMany(mockPrescriptions);

    systemLogService.logInfo(
      'CLINICAL',
      'CLINICAL_MOCK_SEEDED',
      `Full-week mock dental dataset seeded (${mockAppointments.length} appointments, ${mockInvoices.length} invoices, ${samplePatients.length} patients).`,
      {
        tenantId,
        req,
        details: {
          appointmentsCount: mockAppointments.length,
          invoicesCount: mockInvoices.length,
          patientsCount: samplePatients.length,
          isReset
        },
        target: {
          type: 'clinical_dataset',
          id: tenantId.toString()
        }
      }
    );

    return res.status(201).json({
      message: 'Seeded complete week Dentobees mock dental dataset successfully',
      seeded: true,
      appointmentsCount: mockAppointments.length,
      invoicesCount: mockInvoices.length,
      patientsCount: samplePatients.length
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
